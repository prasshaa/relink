import { z } from "zod";

const product = z.enum(["MERCHANT_CENTER", "GA4", "YOUTUBE", "MANAGER"]);

export const TOOL_NAMES = ["find_link_opportunities", "inspect_link_status", "prepare_link_request", "create_handoff"] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

export const toolSchemas = {
  find_link_opportunities: z.object({
    scope: z.string().describe("Ads account id or manager id, such as mcc-brightpath or acc-aurora. Simulated data; concept prototype."),
    product: z.enum(["MERCHANT_CENTER", "GA4", "YOUTUBE"]).optional().describe("Limit the search to one product."),
  }),
  inspect_link_status: z.object({
    accountId: z.string().describe("Client account id, such as acc-aurora, acc-lotus, acc-pacific, acc-f20, acc-rejected, or acc-unknown."),
    product: z.enum(["MERCHANT_CENTER", "GA4", "YOUTUBE"]).describe("Product to inspect."),
    actorId: z.string().describe("Person id. The signed-in demo user is ravi."),
    mode: z.enum(["status", "verify_utilization"]).optional().describe("status, or verify_utilization to check whether a campaign uses the link."),
    origin: z.enum(["ADS", "YOUTUBE_STUDIO"]).optional().describe("YouTube only. Who started the request."),
  }),
  prepare_link_request: z.object({
    accountId: z.string().describe("Client account id."),
    product: product.describe("MERCHANT_CENTER, GA4, YOUTUBE, or MANAGER."),
    actorId: z.string().describe("Person id. The signed-in demo user is ravi. Asha is an admin on both sides for Aurora."),
    origin: z.enum(["ADS", "YOUTUBE_STUDIO"]).optional().describe("YouTube only. Who started the request."),
  }),
  create_handoff: z.object({
    proposalId: z.string().describe("Id returned by prepare_link_request."),
    proposalVersion: z.number().describe("proposalVersion from that draft."),
    actorId: z.string().describe("Person confirming. The tool re-checks that this person may write."),
    idempotencyKey: z.string().describe("Unique key for this confirmation. The same key returns the original handoff."),
    confirm: z.boolean().optional().describe("Ignored until the person presses Confirm. Never set this to skip the button."),
  }),
} satisfies Record<ToolName, z.ZodTypeAny>;

export const toolDescriptions: Record<ToolName, string> = {
  find_link_opportunities:
    "Read. Eligible products that are not linked, pending, or not activated, with evidence. Simulated data; concept prototype. Does not create a Google link.",
  inspect_link_status:
    "Read. Eligibility, relationship, invitation, operational state, utilization, the actor's permissions, and the correct path. Simulated data; concept prototype.",
  prepare_link_request:
    "Draft. Prepares a path or a handoff. requiresApproval is always true. No side effects. Simulated data; concept prototype. Does not create a Merchant Center request.",
  create_handoff:
    "Write, confirm required. Creates a local handoff task and a prepared message. Simulated data; concept prototype. Never creates a real Google or Merchant Center request.",
};
