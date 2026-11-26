import { z } from "zod";

const product = z.enum(["MERCHANT_CENTER", "GA4", "YOUTUBE", "MANAGER"]);

export const TOOL_NAMES = ["find_link_opportunities", "inspect_link_status", "prepare_link_request", "create_handoff"] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

export const toolSchemas = {
  find_link_opportunities: z.object({
    scope: z.string().describe("Ads account id or manager id. Simulated data; concept prototype."),
    product: z.enum(["MERCHANT_CENTER", "GA4", "YOUTUBE"]).optional(),
  }),
  inspect_link_status: z.object({
    accountId: z.string(),
    product: z.enum(["MERCHANT_CENTER", "GA4", "YOUTUBE"]),
    actorId: z.string(),
    mode: z.enum(["status", "verify_utilization"]).optional(),
    origin: z.enum(["ADS", "YOUTUBE_STUDIO"]).optional().describe("YouTube only. Who started the request."),
  }),
  prepare_link_request: z.object({
    accountId: z.string(),
    product,
    actorId: z.string(),
    origin: z.enum(["ADS", "YOUTUBE_STUDIO"]).optional(),
  }),
  create_handoff: z.object({
    proposalId: z.string(),
    proposalVersion: z.number(),
    actorId: z.string(),
    idempotencyKey: z.string(),
    confirm: z.boolean().optional(),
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
