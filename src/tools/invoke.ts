import type { Store } from "../domain/store.js";
import type { Product, ToolProduct } from "../domain/types.js";
import type { ToolName } from "./schema.js";

export async function invokeTool(store: Store, name: ToolName, args: Record<string, unknown>) {
  if (name === "find_link_opportunities") {
    return store.findLinkOpportunities({
      scope: String(args.scope ?? ""),
      product: args.product ? (String(args.product) as Product) : undefined,
    });
  }
  if (name === "inspect_link_status") {
    return store.inspectLinkStatus({
      accountId: String(args.accountId ?? ""),
      product: String(args.product) as Product,
      actorId: String(args.actorId ?? ""),
      mode: args.mode === "verify_utilization" ? "verify_utilization" : "status",
      origin: args.origin === "YOUTUBE_STUDIO" ? "YOUTUBE_STUDIO" : args.origin === "ADS" ? "ADS" : undefined,
    });
  }
  if (name === "prepare_link_request") {
    return store.prepareLinkRequest({
      accountId: String(args.accountId ?? ""),
      product: String(args.product) as ToolProduct,
      actorId: String(args.actorId ?? ""),
      origin: args.origin === "YOUTUBE_STUDIO" ? "YOUTUBE_STUDIO" : "ADS",
    });
  }
  return store.createHandoff({
    proposalId: String(args.proposalId ?? ""),
    proposalVersion: Number(args.proposalVersion),
    actorId: String(args.actorId ?? ""),
    idempotencyKey: String(args.idempotencyKey ?? ""),
    confirm: args.confirm === true,
  });
}
