import type { Store } from "../domain/store.js";
import { invokeTool } from "../tools/invoke.js";
import { TOOL_NAMES, toolSchemas, type ToolName } from "../tools/schema.js";
import { geminiFunctionDeclarations } from "./declarations.js";
import { guardModelText } from "./guard.js";
import { GEMINI_SYSTEM_PROMPT } from "./prompt.js";
import type { CopilotStep } from "./route.js";

export const GEMINI_MODEL = "gemini-2.5-flash";
export const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const WRITE_TOOLS = new Set<ToolName>(["prepare_link_request", "create_handoff"]);
const MAX_ROUNDS = 5;
const INVALID_LIMIT = 2;

export type PendingWrite = {
  name: "prepare_link_request" | "create_handoff";
  args: Record<string, unknown>;
};

export type ModelTrace = {
  name: string;
  args: Record<string, unknown>;
  executed: boolean;
  valid: boolean;
};

export type ModelTurn = {
  message: string;
  rawMessage: string;
  guardBlocked: boolean;
  steps: CopilotStep[];
  pending: PendingWrite[];
  traces: ModelTrace[];
};

export class GeminiFailure extends Error {
  constructor(readonly kind: "timeout" | "http" | "invalid" | "empty", message: string) {
    super(message);
    this.name = "GeminiFailure";
  }
}

type Part = {
  text?: string;
  functionCall?: { name?: string; args?: unknown };
  functionResponse?: { name: string; response: Record<string, unknown> };
};

type Content = { role: "user" | "model"; parts: Part[] };

export async function runModelTurn(
  store: Store,
  utterance: string,
  options: { apiKey: string; fetchImpl?: typeof fetch; timeoutMs?: number },
): Promise<ModelTurn> {
  const contents: Content[] = [{ role: "user", parts: [{ text: utterance }] }];
  const traces: ModelTrace[] = [];
  const steps: CopilotStep[] = [];
  const pending: PendingWrite[] = [];
  let invalidRounds = 0;

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const holdingWrite = pending.length > 0;
    const parts = await generateContent({
      apiKey: options.apiKey,
      contents,
      functionCalling: holdingWrite ? "NONE" : "AUTO",
      fetchImpl: options.fetchImpl,
      timeoutMs: options.timeoutMs,
    });
    const calls = parts.filter((part) => part.functionCall?.name);
    const text = parts.map((part) => part.text ?? "").join("").trim();

    if (holdingWrite || calls.length === 0) {
      if (!text) throw new GeminiFailure("empty", "Gemini returned no answer.");
      const guarded = guardModelText(text);
      return { message: guarded.text, rawMessage: text, guardBlocked: guarded.blocked, steps, pending, traces };
    }

    const responseParts: Part[] = [];
    let invalidThisRound = 0;
    let validThisRound = 0;
    for (const part of calls) {
      const name = String(part.functionCall?.name ?? "");
      const args = normalizeArgs(part.functionCall?.args);
      if (!isToolName(name)) {
        invalidThisRound += 1;
        traces.push({ name, args, executed: false, valid: false });
        responseParts.push(errorResponse(name || "unknown", "Unknown tool. Use only the four declared tools."));
        continue;
      }
      const parsed = toolSchemas[name].safeParse(args);
      if (!parsed.success) {
        invalidThisRound += 1;
        traces.push({ name, args, executed: false, valid: false });
        responseParts.push(errorResponse(name, parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")));
        continue;
      }
      validThisRound += 1;
      const clean = parsed.data as Record<string, unknown>;
      if (WRITE_TOOLS.has(name)) {
        pending.push({ name: name as PendingWrite["name"], args: clean });
        traces.push({ name, args: clean, executed: false, valid: true });
        steps.push({
          tool: name,
          type: name === "create_handoff" ? "write" : "draft",
          summary: "Waiting for confirmation. Not executed.",
        });
        responseParts.push({
          functionResponse: {
            name,
            response: {
              executed: false,
              confirmationRequired: true,
              message: "Not executed. The person must confirm in the UI. Do not claim a Google or Merchant Center request exists or was sent.",
            },
          },
        });
        continue;
      }
      const result = await invokeTool(store, name, clean);
      traces.push({ name, args: clean, executed: true, valid: true });
      steps.push(executedStep(name));
      responseParts.push({ functionResponse: { name, response: asObject(result) } });
    }

    contents.push({ role: "model", parts });
    contents.push({ role: "user", parts: responseParts });

    if (invalidThisRound > 0 && validThisRound === 0) {
      invalidRounds += 1;
      if (invalidRounds >= INVALID_LIMIT) throw new GeminiFailure("invalid", "Gemini sent invalid tool arguments.");
    } else {
      invalidRounds = 0;
    }
  }

  throw new GeminiFailure("empty", "Gemini did not finish.");
}

export async function generateContent(options: {
  apiKey: string;
  contents: Content[];
  functionCalling: "AUTO" | "NONE";
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<Part[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(GEMINI_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": options.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: GEMINI_SYSTEM_PROMPT }] },
        contents: options.contents,
        tools: [{ functionDeclarations: geminiFunctionDeclarations() }],
        toolConfig: { functionCallingConfig: { mode: options.functionCalling } },
        generationConfig: { temperature: 0.2 },
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new GeminiFailure("http", "Gemini returned an error.");
    const body = (await response.json()) as {
      candidates?: { content?: { parts?: Part[] } }[];
      promptFeedback?: { blockReason?: string };
      error?: { message?: string };
    };
    if (body.error || body.promptFeedback?.blockReason) throw new GeminiFailure("http", "Gemini returned an error.");
    const parts = body.candidates?.[0]?.content?.parts;
    if (!parts || parts.length === 0) throw new GeminiFailure("empty", "Gemini returned no answer.");
    return parts;
  } catch (error) {
    if (error instanceof GeminiFailure) throw error;
    if (isAbort(error)) throw new GeminiFailure("timeout", "Gemini timed out.");
    throw new GeminiFailure("http", "Gemini returned an error.");
  } finally {
    clearTimeout(timer);
  }
}

function executedStep(name: ToolName): CopilotStep {
  if (name === "find_link_opportunities") {
    return { tool: name, type: "read", summary: "Checked which clients could use a product (read-only)" };
  }
  return { tool: name, type: "read", summary: "Checked link status (read-only)" };
}

function errorResponse(name: string, message: string): Part {
  return { functionResponse: { name, response: { error: message, executed: false } } };
}

function isToolName(name: string): name is ToolName {
  return (TOOL_NAMES as readonly string[]).includes(name);
}

function normalizeArgs(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
    return {};
  }
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

function asObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return { result: value };
}

function isAbort(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && (error as { name: string }).name === "AbortError";
}
