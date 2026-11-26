import type { Store } from "../domain/store.js";
import type { ToolProduct } from "../domain/types.js";

export type CopilotStep = { tool: string; type: "read" | "draft" | "write"; summary: string };

/** Deterministic intent router. There is no model call. */
export function runCopilot(store: Store, utterance: string, actorId = "ravi") {
  const text = utterance.toLowerCase();
  if (text.includes("merchant center") && (text.includes("find") || text.includes("benefit") || text.includes("client") || text.includes("gap"))) {
    const result = store.findLinkOpportunities({ scope: "mcc-brightpath", product: "MERCHANT_CENTER" });
    const named = result.opportunities.filter((item) => !item.filler);
    return {
      steps: [{ tool: "find_link_opportunities", type: "read" as const, summary: "Checked which clients could use Merchant Center (read-only)" }],
      highlights: named,
      proposal: null,
      message: "Three clients need a Merchant Center decision. Aurora is not linked, Lotus Tea has been waiting 9 days, and Pacific Bikes is linked but unused.",
      result,
    };
  }
  if (text.includes("prepare") && text.includes("aurora")) {
    const inspected = store.inspectLinkStatus({ accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId });
    const prepared = store.prepareLinkRequest({ accountId: "acc-aurora", product: "MERCHANT_CENTER" as ToolProduct, actorId });
    return {
      steps: [
        { tool: "inspect_link_status", type: "read" as const, summary: "Checked link status (read-only)" },
        { tool: "prepare_link_request", type: "draft" as const, summary: "Drafted a request (not sent)" },
      ],
      proposal: "ok" in prepared && prepared.ok ? prepared : null,
      highlights: [],
      message:
        "ok" in prepared && prepared.ok
          ? "Ravi is an Ads admin through Brightpath, not a Merchant Center admin. Priya has to propose the link. An Ads admin accepts it. Confirming only saves a local handoff."
          : "The draft was not created.",
      inspected,
      prepared,
    };
  }
  return {
    steps: [] as CopilotStep[],
    proposal: null,
    highlights: [],
    message: "Ask which clients could benefit from Merchant Center, or ask to prepare the Aurora handoff.",
  };
}
