import type { Store } from "../domain/store.js";
import { invokeTool } from "../tools/invoke.js";
import { GeminiFailure, GEMINI_MODEL_LABEL, runModelTurn, type ModelTrace, type PendingWrite } from "./gemini.js";
import { guardModelText } from "./guard.js";
import { runCopilot, type CopilotStep } from "./route.js";

export type { PendingWrite, ModelTrace };

export type CopilotProposal = {
  id: string;
  proposalVersion: number;
  path: string;
  steps: string[];
  approverName?: string;
  draftMessage: string;
  explanation: string;
  accountId: string;
  product: string;
};

export type CopilotTurn = {
  mode: "rules" | "gemini";
  modeLabel: "Rules" | typeof GEMINI_MODEL_LABEL;
  steps: CopilotStep[];
  proposal: CopilotProposal | null;
  message: string;
  note?: string;
  pending: PendingWrite[];
  traces: ModelTrace[];
  guardBlocked: boolean;
};

const FALLBACK: Record<GeminiFailure["kind"], string> = {
  timeout: "Gemini timed out. Answered with the rules router.",
  http: "Gemini returned an error. Answered with the rules router.",
  invalid: "Gemini sent invalid tool arguments. Answered with the rules router.",
  empty: "Gemini returned no answer. Answered with the rules router.",
};

export async function answerCopilot(
  store: Store,
  utterance: string,
  options?: { apiKey?: string; actorId?: string; fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<CopilotTurn> {
  const actorId = options?.actorId ?? "ravi";
  const apiKey = options?.apiKey?.trim() ?? "";
  if (!apiKey) return rulesTurn(store, utterance, actorId);
  try {
    const model = await runModelTurn(store, utterance, {
      apiKey,
      fetchImpl: options?.fetchImpl,
      timeoutMs: options?.timeoutMs,
    });
    return {
      mode: "gemini",
      modeLabel: GEMINI_MODEL_LABEL,
      steps: model.steps,
      proposal: null,
      message: model.message,
      pending: model.pending,
      traces: model.traces,
      guardBlocked: model.guardBlocked,
    };
  } catch (error) {
    const kind = error instanceof GeminiFailure ? error.kind : "http";
    const rules = rulesTurn(store, utterance, actorId);
    return { ...rules, note: FALLBACK[kind] };
  }
}

export async function runConfirmedWrite(store: Store, pending: PendingWrite): Promise<{
  ok: boolean;
  proposal: CopilotProposal | null;
  message: string;
  handoffMessage: string | null;
  step: CopilotStep;
}> {
  if (pending.name === "prepare_link_request") {
    const result = await invokeTool(store, pending.name, pending.args);
    const proposal = asProposal(result);
    const raw = proposal
      ? `${proposal.explanation} Confirming the handoff only saves a local task. No Merchant Center request exists yet.`
      : messageOf(result);
    return {
      ok: proposal !== null || isFailure(result),
      proposal,
      message: guardModelText(raw).text,
      handoffMessage: null,
      step: { tool: pending.name, type: "draft", summary: "Drafted a request (not sent)" },
    };
  }
  const result = await invokeTool(store, "create_handoff", { ...pending.args, confirm: true });
  const raw = messageOf(result);
  const message = guardModelText(raw).text;
  const ok = typeof result === "object" && result !== null && "ok" in result && result.ok === true;
  return {
    ok,
    proposal: null,
    message,
    handoffMessage: message,
    step: { tool: "create_handoff", type: "write", summary: "Saved a local handoff (not sent to Google)" },
  };
}

function rulesTurn(store: Store, utterance: string, actorId: string): CopilotTurn {
  const body = runCopilot(store, utterance, actorId);
  return {
    mode: "rules",
    modeLabel: "Rules",
    steps: body.steps,
    proposal: asProposal(body.proposal),
    message: guardModelText(body.message).text,
    pending: [],
    traces: body.steps.map((step) => ({ name: step.tool, args: {}, executed: true, valid: true })),
    guardBlocked: false,
  };
}

function asProposal(value: unknown): CopilotProposal | null {
  if (!isRecord(value) || value.ok !== true || typeof value.id !== "string") return null;
  return {
    id: value.id,
    proposalVersion: Number(value.proposalVersion),
    path: typeof value.path === "string" ? value.path : "",
    steps: Array.isArray(value.steps) ? value.steps.map(String) : [],
    approverName: typeof value.approverName === "string" ? value.approverName : undefined,
    draftMessage: typeof value.draftMessage === "string" ? value.draftMessage : "",
    explanation: typeof value.explanation === "string" ? value.explanation : "",
    accountId: typeof value.accountId === "string" ? value.accountId : "",
    product: typeof value.product === "string" ? value.product : "",
  };
}

function messageOf(value: unknown): string {
  if (isRecord(value) && typeof value.message === "string") return value.message;
  if (isRecord(value) && typeof value.reason === "string") return value.reason;
  return "No Merchant Center request exists yet.";
}

function isFailure(value: unknown): boolean {
  return isRecord(value) && (typeof value.code === "string" || value.abstain === true);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}
