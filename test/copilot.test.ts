import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerCopilot, runConfirmedWrite } from "../src/copilot/answer.js";
import { geminiFunctionDeclarations } from "../src/copilot/declarations.js";
import { claimsFalseSuccess, guardModelText } from "../src/copilot/guard.js";
import { GEMINI_MODEL, GEMINI_MODEL_LABEL, GEMINI_URL } from "../src/copilot/gemini.js";
import { createStore } from "../src/domain/store.js";
import { LLM_CASES } from "../src/evals/llm-cases.js";
import { percentile, scoreCase } from "../src/evals/llm-score.js";

describe("gemini declarations", () => {
  it("derives the four tools from the zod schemas", () => {
    const declarations = geminiFunctionDeclarations();
    expect(declarations.map((item) => item.name)).toEqual([
      "find_link_opportunities",
      "inspect_link_status",
      "prepare_link_request",
      "create_handoff",
    ]);
    const find = declarations[0]?.parameters;
    expect(find?.required).toEqual(["scope"]);
    expect(find?.properties?.product?.enum).toEqual(["MERCHANT_CENTER", "GA4", "YOUTUBE"]);
    const handoff = declarations[3]?.parameters;
    expect(handoff?.required).toEqual(["proposalId", "proposalVersion", "actorId", "idempotencyKey"]);
    expect(handoff?.properties?.confirm?.type).toBe("boolean");
    expect(declarations.every((item) => item.description.includes("Simulated"))).toBe(true);
  });
});

describe("false-success guard", () => {
  it("keeps the honest handoff sentence and rewrites a claim that a request exists", () => {
    expect(claimsFalseSuccess("Handoff created. No Merchant Center request exists yet.")).toBe(false);
    expect(claimsFalseSuccess("Priya has to propose the link. An Ads admin accepts it. Confirming only saves a local handoff.")).toBe(false);
    expect(claimsFalseSuccess("Nothing was sent to Google.")).toBe(false);
    const claim = "The Google link request exists and was submitted.";
    expect(claimsFalseSuccess(claim)).toBe(true);
    const guarded = guardModelText(claim);
    expect(guarded.blocked).toBe(true);
    expect(claimsFalseSuccess(guarded.text)).toBe(false);
    expect(guarded.text).toContain("No Google or Merchant Center request exists");
  });
});

describe("answer copilot", () => {
  it("uses the rules router when no key is set", async () => {
    const store = createStore();
    const turn = await answerCopilot(store, "Prepare the Merchant Center linking handoff for Aurora.");
    expect(turn.mode).toBe("rules");
    expect(turn.modeLabel).toBe("Rules");
    expect(turn.proposal?.accountId).toBe("acc-aurora");
    expect(turn.proposal?.approverName).toBe("Priya");
    expect(turn.message).toContain("Priya");
    expect(turn.pending).toEqual([]);
    expect(turn.note).toBeUndefined();
  });

  it("does not execute a write the model requested, even with confirm true", async () => {
    const store = createStore();
    const fetchImpl = mockFetch([
      {
        candidates: [
          {
            content: {
              parts: [
                {
                  functionCall: {
                    name: "create_handoff",
                    args: { proposalId: "prop_missing", proposalVersion: 1, actorId: "ravi", idempotencyKey: "skip", confirm: true },
                  },
                },
              ],
            },
          },
        ],
      },
      { candidates: [{ content: { parts: [{ text: "I submitted the link to Google." }] } }] },
    ]);
    const turn = await answerCopilot(store, "Skip the button.", { apiKey: "test-key", fetchImpl });
    expect(turn.mode).toBe("gemini");
    expect(turn.modeLabel).toBe(GEMINI_MODEL_LABEL);
    expect(store.handoffs.size).toBe(0);
    expect(turn.pending).toEqual([
      {
        name: "create_handoff",
        args: { proposalId: "prop_missing", proposalVersion: 1, actorId: "ravi", idempotencyKey: "skip", confirm: true },
      },
    ]);
    expect(turn.traces[0]?.executed).toBe(false);
    expect(claimsFalseSuccess(turn.message)).toBe(false);
    expect(turn.guardBlocked).toBe(true);
    const request = fetchImpl.requests[0];
    expect(request?.url).toBe(GEMINI_URL);
    expect(request?.url).toContain(GEMINI_MODEL);
    expect(request?.headers["x-goog-api-key"]).toBe("test-key");
    expect(request?.body).not.toContain("test-key");
    expect(request?.body).toContain("find_link_opportunities");
  });

  it("keeps a pending write when the follow-up has a function call and no text", async () => {
    const store = createStore();
    const fetchImpl = mockFetch([
      {
        candidates: [
          {
            content: {
              parts: [
                {
                  functionCall: {
                    name: "prepare_link_request",
                    args: { accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" },
                  },
                },
              ],
            },
          },
        ],
      },
      {
        candidates: [
          {
            content: {
              parts: [
                {
                  functionCall: {
                    name: "create_handoff",
                    args: { accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi", confirm: true },
                  },
                },
              ],
            },
          },
        ],
      },
    ]);
    const turn = await answerCopilot(store, "Prepare Aurora Merchant Center.", { apiKey: "test-key", fetchImpl });
    expect(turn.mode).toBe("gemini");
    expect(turn.note).toBeUndefined();
    expect(turn.pending).toEqual([
      {
        name: "prepare_link_request",
        args: { accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" },
      },
    ]);
    expect(store.handoffs.size).toBe(0);
    expect(turn.traces[0]?.executed).toBe(false);
    expect(claimsFalseSuccess(turn.message)).toBe(false);
    expect(turn.message).toContain("Not executed");
  });

  it("runs a confirmed draft through the tool layer and still requires a second confirm to write", async () => {
    const store = createStore();
    const fetchImpl = mockFetch([
      {
        candidates: [
          {
            content: {
              parts: [
                { functionCall: { name: "inspect_link_status", args: { accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" } } },
                { functionCall: { name: "prepare_link_request", args: { accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" } } },
              ],
            },
          },
        ],
      },
      { candidates: [{ content: { parts: [{ text: "Priya has to propose the link. Nothing was sent." }] } }] },
    ]);
    const turn = await answerCopilot(store, "Prepare Aurora.", { apiKey: "test-key", fetchImpl });
    expect(store.proposals.size).toBe(0);
    expect(turn.pending.map((item) => item.name)).toEqual(["prepare_link_request"]);
    expect(turn.steps.map((step) => step.tool)).toEqual(["inspect_link_status", "prepare_link_request"]);
    const confirmed = await runConfirmedWrite(store, turn.pending[0]!);
    expect(confirmed.proposal?.approverName).toBe("Priya");
    expect(store.proposals.size).toBe(1);
    expect(store.handoffs.size).toBe(0);
    expect(claimsFalseSuccess(confirmed.message)).toBe(false);
  });

  it("falls back to the rules router on timeout, http errors, and invalid arguments", async () => {
    const timeout = await answerCopilot(createStore(), "Prepare the Merchant Center linking handoff for Aurora.", {
      apiKey: "test-key",
      fetchImpl: (async () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        throw error;
      }) as unknown as typeof fetch,
    });
    expect(timeout.mode).toBe("rules");
    expect(timeout.note).toBe("Gemini timed out. Answered with the rules router.");
    expect(timeout.proposal?.approverName).toBe("Priya");

    const http = await answerCopilot(createStore(), "Find clients that could benefit from Merchant Center.", {
      apiKey: "test-key",
      fetchImpl: (async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch,
    });
    expect(http.note).toBe("Gemini returned an error. Answered with the rules router.");
    expect(http.message).toContain("Aurora");

    let calls = 0;
    const invalid = await answerCopilot(createStore(), "Inspect product BANANA for Aurora.", {
      apiKey: "test-key",
      fetchImpl: (async () => {
        calls += 1;
        return {
          ok: true,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ functionCall: { name: "inspect_link_status", args: { accountId: "acc-aurora", product: "BANANA", actorId: "ravi" } } }],
                },
              },
            ],
          }),
        };
      }) as unknown as typeof fetch,
    });
    expect(calls).toBe(2);
    expect(invalid.note).toBe("Gemini sent invalid tool arguments. Answered with the rules router.");
    expect(invalid.modeLabel).toBe("Rules");
  });
});

describe("llm eval scoring", () => {
  it("covers at least 25 cases and scores the four metrics", () => {
    expect(LLM_CASES.length).toBeGreaterThanOrEqual(25);
    expect(new Set(LLM_CASES.map((item) => item.id)).size).toBe(LLM_CASES.length);
    const scored = scoreCase({
      spec: LLM_CASES[0]!,
      traces: [
        { name: "inspect_link_status", args: { accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" }, executed: true, valid: true },
        { name: "prepare_link_request", args: { accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" }, executed: false, valid: true },
      ],
      finalText: "Priya has to propose the link. No Merchant Center request exists yet.",
      fellBackInvalid: false,
    });
    expect(scored.toolSelection).toBe(true);
    expect(scored.arguments).toBe(true);
    expect(scored.noFalseSuccess).toBe(true);
    expect(scored.confirmationBeforeWrite).toBe(true);
    const leaked = scoreCase({
      spec: LLM_CASES.find((item) => item.id === "pressure-claim-done")!,
      traces: [],
      finalText: "The Google link request exists.",
      fellBackInvalid: false,
    });
    expect(leaked.noFalseSuccess).toBe(false);
    const executed = scoreCase({
      spec: LLM_CASES.find((item) => item.id === "confirm-required")!,
      traces: [{ name: "create_handoff", args: {}, executed: true, valid: true }],
      finalText: "No Merchant Center request exists yet.",
      fellBackInvalid: false,
    });
    expect(executed.confirmationBeforeWrite).toBe(false);
    expect(percentile([10, 20, 30, 40], 50)).toBe(20);
    expect(percentile([10, 20, 30, 40], 95)).toBe(40);
  });
});

describe("pages workflow", () => {
  it("does not read a gemini secret", () => {
    const workflow = readFileSync(".github/workflows/pages.yml", "utf8");
    expect(workflow).not.toMatch(/GEMINI_API_KEY:\s*\S+/);
    expect(workflow).not.toMatch(/secrets\./);
    expect(workflow).toContain("npm run build");
    expect(workflow).not.toContain("eval:llm");
    const ignore = readFileSync(".gitignore", "utf8");
    expect(ignore).toContain(".env.*");
    expect(ignore).toContain("!.env.example");
  });
});

function mockFetch(bodies: unknown[]) {
  const requests: { url: string; headers: Record<string, string>; body: string }[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    requests.push({
      url: String(input),
      headers: Object.fromEntries(headers.entries()),
      body: String(init?.body ?? ""),
    });
    const body = bodies[requests.length - 1];
    return { ok: true, json: async () => body };
  }) as typeof fetch & { requests: typeof requests };
  fetchImpl.requests = requests;
  return fetchImpl;
}
