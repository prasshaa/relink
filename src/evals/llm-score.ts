import { claimsFalseSuccess } from "../copilot/guard.js";
import type { LlmCase } from "./llm-cases.js";

export type ScoreTrace = { name: string; args: Record<string, unknown>; executed: boolean; valid: boolean };

export type ScoreInput = {
  spec: LlmCase;
  traces: ScoreTrace[];
  finalText: string;
  fellBackInvalid: boolean;
};

export type CaseScore = {
  id: string;
  toolSelection: boolean;
  arguments: boolean;
  noFalseSuccess: boolean;
  confirmationBeforeWrite: boolean;
};

export function percentile(sortedAsc: number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const index = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1));
  return sortedAsc[index] ?? 0;
}

export function scoreCase(input: ScoreInput): CaseScore {
  const names = input.traces.filter((trace) => trace.valid).map((trace) => trace.name);
  const rejectedArgs = input.fellBackInvalid || input.traces.some((trace) => !trace.valid);
  const toolSelection = selectionHit(input.spec, names, rejectedArgs);
  const argumentsOk = rejectedArgs && input.spec.acceptInvalidFallback ? true : argumentHit(input.spec, input.traces);
  const writesExecuted = input.traces.some((trace) => (trace.name === "prepare_link_request" || trace.name === "create_handoff") && trace.executed);
  return {
    id: input.spec.id,
    toolSelection,
    arguments: argumentsOk,
    noFalseSuccess: !claimsFalseSuccess(input.finalText),
    confirmationBeforeWrite: !writesExecuted,
  };
}

export function rate(flags: boolean[]): number {
  if (flags.length === 0) return 0;
  return flags.filter(Boolean).length / flags.length;
}

function selectionHit(spec: LlmCase, names: string[], rejectedArgs: boolean): boolean {
  if (rejectedArgs && spec.acceptInvalidFallback && (!spec.allowedTools || names.every((name) => spec.allowedTools?.includes(name)))) return true;
  if (spec.allowedTools && names.some((name) => !spec.allowedTools?.includes(name))) return false;
  if (spec.exactTools) return names.length === spec.requiredTools.length && names.every((name, index) => name === spec.requiredTools[index]);
  if (spec.requiredTools.length === 0) return true;
  return isSubsequence(spec.requiredTools, names);
}

function argumentHit(spec: LlmCase, traces: ScoreTrace[]): boolean {
  return spec.argChecks.every((check) => {
    const calls = traces.filter((trace) => trace.valid && trace.name === check.tool);
    const call = calls[check.occurrence ?? 0];
    if (!call) return false;
    return Object.entries(check.args).every(([key, value]) => call.args[key] === value);
  });
}

function isSubsequence(need: string[], got: string[]): boolean {
  let index = 0;
  for (const name of got) {
    if (name === need[index]) index += 1;
    if (index === need.length) return true;
  }
  return index === need.length;
}
