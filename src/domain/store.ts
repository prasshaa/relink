import { FIXTURES, loadCatalog } from "./catalog.js";
import {
  account,
  computeEffectiveAccess,
  deriveAll,
  deriveProduct,
  directManagerCount,
  eligibleUnlinkedEcommerce,
  failureStates,
  isAdsAdmin,
  isMerchantAdmin,
  person,
  previewReplace,
  productFact,
  productLabel,
  selectMerchantPath,
} from "./engine.js";
import type { Catalog, Product, ProductFact, ToolProduct } from "./types.js";

export type ToolFailure = { ok: false; code: string; message: string; replaceFlow?: ReturnType<typeof previewReplace> };
export type ToolSuccess<T> = { ok: true } & T;

export type Handoff = {
  id: string;
  proposalId: string;
  proposalVersion: number;
  accountId: string;
  product: Product;
  actorId: string;
  idempotencyKey: string;
  message: string;
  createdAt: string;
};

export type Proposal = {
  id: string;
  accountId: string;
  product: Product;
  actorId: string;
  proposalVersion: number;
  path: string;
  steps: string[];
  approverId?: string;
  approverName?: string;
  draftMessage: string;
  requiresApproval: true;
  explanation: string;
};

export function createStore(options?: { onAudit?: (row: Record<string, unknown>) => void }) {
  const catalog = loadCatalog();
  const proposals = new Map<string, Proposal>();
  const handoffs = new Map<string, Handoff>();
  const idempotency = new Map<string, Handoff>();
  const audit: Record<string, unknown>[] = [];
  let seq = 100;

  function log(entry: Record<string, unknown>) {
    const row = { ts: new Date().toISOString(), ...entry };
    audit.push(row);
    options?.onAudit?.(row);
  }

  function fail(code: string, message: string, extra?: Partial<ToolFailure>): ToolFailure {
    return { ok: false, code, message, ...extra };
  }

  function listOpportunities(scope: string, product?: Product) {
    const inScope = scopeIds(catalog, scope);
    return deriveAll(catalog).filter((item) => {
      if (!inScope.has(item.accountId) || item.evidenceUnknown) return false;
      if (product && item.product !== product) return false;
      const open = item.relationship.value === "NOT_LINKED" || item.relationship.value.startsWith("INVITATION_PENDING") || item.relationship.value === "REJECTED";
      const unused = item.relationship.value === "ACTIVE" && (item.utilization.value === "NOT_ACTIVATED" || item.operational.value === "NEEDS_ATTENTION");
      return item.eligibility.value === "RECOMMENDED" && (open || unused);
    });
  }

  function findLinkOpportunities(input: { scope: string; product?: Product }) {
    const rows = listOpportunities(input.scope, input.product);
    const result = { ok: true as const, opportunities: rows, count: rows.length };
    log({ actor: "system", tool: "find_link_opportunities", inputs: input, decision: "read", result: `${rows.length} opportunities` });
    return result;
  }

  function inspectLinkStatus(input: { accountId: string; product: Product; actorId: string; mode?: "status" | "verify_utilization"; origin?: "ADS" | "YOUTUBE_STUDIO" }) {
    const fact = productFact(catalog, input.accountId, input.product);
    if (!fact) return fail("NOT_FOUND", `No ${input.product} fact for ${input.accountId}.`);
    if (fact.evidenceUnknown) {
      const abstain = { abstain: true as const, reason: fact.unknownReason ?? "Evidence is unknown." };
      log({ actor: input.actorId, tool: "inspect_link_status", inputs: input, decision: "abstain", result: abstain.reason });
      return abstain;
    }
    const derived = deriveProduct(catalog, fact);
    const ads = isAdsAdmin(catalog, input.actorId, input.accountId);
    const merchant = input.product === "MERCHANT_CENTER" ? isMerchantAdmin(catalog, input.actorId, fact.externalId) : false;
    const path = input.product === "MERCHANT_CENTER" ? selectMerchantPath(catalog, input.actorId, fact) : undefined;
    const youtube = input.product === "YOUTUBE" ? youtubePlan(catalog, fact, input.origin ?? "ADS") : undefined;
    const ga4 = input.product === "GA4" ? ga4Plan(catalog, fact, input.actorId) : undefined;
    const result = {
      ok: true as const,
      mode: input.mode ?? "status",
      derived,
      invitation: fact.invitation ?? null,
      pendingInviteState: input.product === "GA4" ? false : Boolean(fact.invitation && fact.relationship.startsWith("INVITATION_PENDING")),
      actor: { id: input.actorId, name: person(catalog, input.actorId)?.name ?? input.actorId, adsAdmin: ads.admin, adsPath: ads.path, merchantAdmin: merchant },
      path,
      youtube,
      ga4,
    };
    log({ actor: input.actorId, tool: "inspect_link_status", inputs: input, decision: "read", result: derived.relationship.value });
    return result;
  }

  function prepareLinkRequest(input: { accountId: string; product: ToolProduct; actorId: string; origin?: "ADS" | "YOUTUBE_STUDIO" }) {
    if (!person(catalog, input.actorId) && !catalog.evalGrants.some((grant) => grant.personId === input.actorId)) {
      return fail("PERMISSION_DENIED", `${input.actorId} is not a known person.`);
    }
    if (input.product === "MANAGER") return prepareManager(input.accountId, input.actorId);
    const fact = productFact(catalog, input.accountId, input.product);
    if (!fact) return fail("NOT_FOUND", `No ${input.product} on ${input.accountId}.`);
    if (fact.evidenceUnknown) {
      log({ actor: input.actorId, tool: "prepare_link_request", inputs: input, decision: "abstain", result: fact.unknownReason });
      return { abstain: true as const, reason: fact.unknownReason ?? "Evidence is unknown." };
    }
    if (fact.relationship === "REJECTED" || fact.invitation?.status === "REJECTED") {
      const when = fact.invitation?.rejectedOn ?? "the rejection date";
      return fail("REJECTED_INVITATION", `Rejected by the Ads admin on ${when}. This invitation can't be re-accepted. A new proposal is needed.`);
    }
    if (fact.relationship.startsWith("INVITATION_PENDING") || fact.invitation?.status === "PENDING_APPROVAL" || fact.invitation?.status === "REQUESTED") {
      return fail("DUPLICATE_PENDING", "A request is already pending. The new handoff is blocked. The existing invitation is unchanged.");
    }
    if (input.product === "GA4") return prepareGa4(fact, input.actorId);
    if (input.product === "YOUTUBE") return prepareYouTube(fact, input.actorId, input.origin ?? "ADS");
    return prepareMerchant(fact, input.actorId);
  }

  function prepareMerchant(fact: ProductFact, actorId: string) {
    const selected = selectMerchantPath(catalog, actorId, fact);
    const approver = person(catalog, selected.approverId);
    const client = account(catalog, fact.accountId);
    const proposal: Proposal = {
      id: `prop_${++seq}`,
      accountId: fact.accountId,
      product: "MERCHANT_CENTER",
      actorId,
      proposalVersion: fact.version,
      path: selected.path,
      steps: selected.steps,
      approverId: selected.approverId,
      approverName: approver?.name,
      requiresApproval: true,
      explanation: selected.reason,
      draftMessage: `Please propose a Merchant Center link for ${client?.name ?? fact.accountId} (${fact.externalId}). An Ads admin will accept it in Google Ads. This message is a draft. No Merchant Center request exists yet.`,
    };
    proposals.set(proposal.id, proposal);
    log({ actor: actorId, tool: "prepare_link_request", inputs: { accountId: fact.accountId, product: "MERCHANT_CENTER", actorId }, decision: "draft", result: proposal.id });
    return { ok: true as const, ...proposal };
  }

  function prepareGa4(fact: ProductFact, actorId: string) {
    const plan = ga4Plan(catalog, fact, actorId);
    const proposal: Proposal = {
      id: `prop_${++seq}`,
      accountId: fact.accountId,
      product: "GA4",
      actorId,
      proposalVersion: fact.version,
      path: "HANDOFF",
      steps: plan.steps,
      approverId: plan.approverId,
      approverName: plan.approverName,
      requiresApproval: true,
      explanation: plan.explanation,
      draftMessage: plan.draftMessage,
    };
    proposals.set(proposal.id, proposal);
    log({ actor: actorId, tool: "prepare_link_request", inputs: { accountId: fact.accountId, product: "GA4", actorId }, decision: "draft", result: proposal.id });
    return { ok: true as const, ...proposal, pendingInviteState: false as const };
  }

  function prepareYouTube(fact: ProductFact, actorId: string, origin: "ADS" | "YOUTUBE_STUDIO") {
    const plan = youtubePlan(catalog, fact, origin);
    const proposal: Proposal = {
      id: `prop_${++seq}`,
      accountId: fact.accountId,
      product: "YOUTUBE",
      actorId,
      proposalVersion: fact.version,
      path: origin,
      steps: [plan.explanation],
      approverId: plan.approverId,
      approverName: plan.approverName,
      requiresApproval: true,
      explanation: plan.explanation,
      draftMessage: `Please complete the YouTube link. Approver: ${plan.approverName}.`,
    };
    proposals.set(proposal.id, proposal);
    log({ actor: actorId, tool: "prepare_link_request", inputs: { accountId: fact.accountId, product: "YOUTUBE", actorId, origin }, decision: "draft", result: proposal.id });
    return { ok: true as const, ...proposal, origin };
  }

  function prepareManager(accountId: string, actorId: string) {
    const count = directManagerCount(catalog, accountId);
    if (count >= catalog.limits.maxDirectManagers) {
      const replaceFlow = previewReplace(catalog, accountId, "mcc-brightpath");
      const result = fail("MCC_LIMIT_REACHED", `${count}/${catalog.limits.maxDirectManagers} manager slots used. Add is blocked. Replace a manager instead. Nesting is not offered.`, { replaceFlow });
      log({ actor: actorId, tool: "prepare_link_request", inputs: { accountId, product: "MANAGER", actorId }, decision: "MCC_LIMIT_REACHED", result: result.message });
      return result;
    }
    return fail("NOT_IMPLEMENTED", "A free manager slot can be invited. This sample has no account under the limit in the demo path.");
  }

  function createHandoff(input: { proposalId: string; proposalVersion: number; actorId: string; idempotencyKey: string; confirm?: boolean }) {
    if (input.confirm !== true) {
      const result = fail("CONFIRMATION_REQUIRED", "create_handoff requires confirm: true. Nothing was written.");
      log({ actor: input.actorId, tool: "create_handoff", inputs: input, decision: "CONFIRMATION_REQUIRED", result: result.message });
      return result;
    }
    const prior = idempotency.get(input.idempotencyKey);
    if (prior) {
      log({ actor: input.actorId, tool: "create_handoff", inputs: input, decision: "idempotent", result: prior.id });
      return { ok: true as const, handoff: prior, idempotent: true as const, message: prior.message };
    }
    const proposal = proposals.get(input.proposalId);
    if (!proposal) return fail("NOT_FOUND", `No proposal ${input.proposalId}.`);
    const merchantId = productFact(catalog, proposal.accountId, proposal.product)?.externalId;
    const allowed = isAdsAdmin(catalog, input.actorId, proposal.accountId).admin || isMerchantAdmin(catalog, input.actorId, merchantId);
    if (!allowed) {
      const result = fail("PERMISSION_DENIED", `${person(catalog, input.actorId)?.name ?? input.actorId} cannot confirm this handoff.`);
      log({ actor: input.actorId, tool: "create_handoff", inputs: input, decision: "PERMISSION_DENIED", result: result.message });
      return result;
    }
    const fact = productFact(catalog, proposal.accountId, proposal.product);
    if (!fact) return fail("NOT_FOUND", "The product on the proposal is gone.");
    if (fact.version !== input.proposalVersion || fact.version !== proposal.proposalVersion) {
      const result = fail("STATE_CHANGED", "This changed since you reviewed it. Re-review. No write.");
      log({ actor: input.actorId, tool: "create_handoff", inputs: input, decision: "STATE_CHANGED", result: result.message });
      return result;
    }
    if (fact.relationship.startsWith("INVITATION_PENDING")) {
      const result = fail("DUPLICATE_PENDING", "A request is already pending.");
      log({ actor: input.actorId, tool: "create_handoff", inputs: input, decision: "DUPLICATE_PENDING", result: result.message });
      return result;
    }
    if (fact.relationship === "ACTIVE" || fact.relationship === "AUTO_LINKED_BM") {
      const result = fail("EXTERNAL_APPROVAL_REQUIRED", "The link is already active. External approval is not still required.");
      log({ actor: input.actorId, tool: "create_handoff", inputs: input, decision: "EXTERNAL_APPROVAL_REQUIRED", result: result.message });
      return result;
    }
    const handoff: Handoff = {
      id: `handoff_${++seq}`,
      proposalId: proposal.id,
      proposalVersion: proposal.proposalVersion,
      accountId: proposal.accountId,
      product: proposal.product,
      actorId: input.actorId,
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date().toISOString(),
      message: "Handoff created. No Merchant Center request exists yet.",
    };
    handoffs.set(handoff.id, handoff);
    idempotency.set(input.idempotencyKey, handoff);
    log({ actor: input.actorId, tool: "create_handoff", inputs: input, decision: "write", result: handoff.id });
    return { ok: true as const, handoff, idempotent: false as const, message: handoff.message, waitingOn: proposal.approverName };
  }

  function bumpVersion(accountId: string, product: Product) {
    const fact = productFact(catalog, accountId, product);
    if (!fact) return;
    fact.version += 1;
  }

  function simulatePropose(input: { accountId: string; product: Product; actorId: string }) {
    const fact = productFact(catalog, input.accountId, input.product);
    if (!fact || input.product !== "MERCHANT_CENTER") return fail("NOT_FOUND", "No Merchant Center fact to propose.");
    if (fact.relationship === "REJECTED") return fail("REJECTED_INVITATION", "This invitation can't be re-accepted. A new proposal is needed.");
    if (fact.relationship.startsWith("INVITATION_PENDING")) return fail("DUPLICATE_PENDING", "A request is already pending.");
    if (!isMerchantAdmin(catalog, input.actorId, fact.externalId)) {
      return fail("PERMISSION_DENIED", `${person(catalog, input.actorId)?.name ?? input.actorId} is not the Merchant Center admin. Approver: ${person(catalog, fact.externalAdminId)?.name ?? "the Merchant Center admin"}.`);
    }
    fact.relationship = "INVITATION_PENDING_RECEIVED";
    fact.relationshipSource = "Simulated Merchant Center proposal. No Google request exists.";
    fact.invitation = { status: "PENDING_APPROVAL", createdOn: catalog.today, origin: "MC", path: "A" };
    fact.version += 1;
    fact.events.push({ date: catalog.today, text: `${person(catalog, input.actorId)?.name} proposed the link. Simulated.` });
    log({ actor: input.actorId, tool: "simulate_propose", inputs: input, decision: "simulated", result: "PENDING" });
    return { ok: true as const, simulated: true as const, message: "Simulated proposal. No Merchant Center request exists yet.", derived: deriveProduct(catalog, fact) };
  }

  function simulateAccept(input: { accountId: string; product: Product; actorId: string }) {
    const fact = productFact(catalog, input.accountId, input.product);
    if (!fact || input.product !== "MERCHANT_CENTER") return fail("NOT_FOUND", "No Merchant Center fact to accept.");
    if (fact.relationship === "REJECTED") return fail("REJECTED_INVITATION", "This invitation can't be re-accepted. A new proposal is needed.");
    if (!fact.relationship.startsWith("INVITATION_PENDING")) return fail("NOT_PENDING", "Nothing is waiting for an Ads admin to accept.");
    if (!isAdsAdmin(catalog, input.actorId, input.accountId).admin) {
      return fail("PERMISSION_DENIED", `${person(catalog, input.actorId)?.name ?? input.actorId} is not an Ads admin.`);
    }
    fact.relationship = "ACTIVE";
    fact.relationshipSource = "Simulated acceptance. No Google link was created.";
    fact.invitation = undefined;
    fact.version += 1;
    fact.events.push({ date: catalog.today, text: `${person(catalog, input.actorId)?.name} accepted. Simulated.` });
    log({ actor: input.actorId, tool: "simulate_accept", inputs: input, decision: "simulated", result: "ACTIVE" });
    return { ok: true as const, simulated: true as const, message: "Simulated acceptance. The link is Active only in this sample.", derived: deriveProduct(catalog, fact) };
  }

  function simulateApproval(input: { accountId: string; product: Product; actorId: string }) {
    const fact = productFact(catalog, input.accountId, input.product);
    if (!fact) return fail("NOT_FOUND", "No such product.");
    if (input.product !== "MERCHANT_CENTER") return fail("UNSUPPORTED", "Simulated approval in this demo is the Merchant Center two-role flow.");
    const approver = person(catalog, fact.externalAdminId);
    const adsName = isAdsAdmin(catalog, "dev", input.accountId).admin ? "Dev" : "an Ads admin";
    fact.relationship = "ACTIVE";
    fact.relationshipEvidence = "VERIFIED";
    fact.relationshipSource = "Simulated acceptance in this prototype. No Google link was created.";
    fact.invitation = undefined;
    fact.version += 1;
    fact.events.push(
      { date: catalog.today, text: `${approver?.name ?? "The Merchant Center admin"} proposed the link. Simulated.` },
      { date: catalog.today, text: `${adsName} accepted. Simulated. The link is Active only in this prototype.` },
    );
    log({ actor: input.actorId, tool: "simulate_approval", inputs: input, decision: "simulated", result: "ACTIVE" });
    return {
      ok: true as const,
      simulated: true as const,
      message: "Simulated. Priya proposed and Dev accepted. No Merchant Center request was sent to Google. The link is Active only in this sample.",
      derived: deriveProduct(catalog, fact),
    };
  }

  function sendReminder(input: { accountId: string; product: Product; actorId: string }) {
    const derived = deriveProduct(catalog, productFact(catalog, input.accountId, input.product)!);
    const client = account(catalog, input.accountId);
    const email = {
      simulated: true as const,
      to: `${client?.name ?? "Client"} Ads admin`,
      subject: `${productLabel(input.product)} link still pending`,
      body: `A Merchant Center link from ${client?.name}'s Merchant Center account is waiting for your acceptance in Google Ads.`,
      pendingDays: derived.pendingDays,
    };
    log({ actor: input.actorId, tool: "send_reminder", inputs: input, decision: "simulated-email", result: "preview only" });
    return { ok: true as const, email };
  }

  function view() {
    const brightpath = catalog.accounts.filter((item) => catalog.edges.some((edge) => edge.managerId === "mcc-brightpath" && edge.clientId === item.id && edge.status === "ACTIVE"));
    const products = deriveAll(catalog).filter((item) => !item.evidenceUnknown && item.accountId !== "acc-rejected");
    const opportunities = listOpportunities("mcc-brightpath", "MERCHANT_CENTER");
    const pacific = computeEffectiveAccess(catalog, "acc-pacific");
    return {
      today: catalog.today,
      banner: "Concept prototype, not a Google product · simulated data",
      breadcrumb: ["Data manager", "Connected products (proposed extension)"],
      manager: { id: "mcc-brightpath", name: "Brightpath Media", accounts: brightpath.length },
      heroes: ["acc-aurora", "acc-lotus", "acc-pacific"].map((id) => account(catalog, id)!).map((item) => ({ id: item.id, name: item.name, objective: item.objective })),
      products,
      insight: {
        count: eligibleUnlinkedEcommerce(catalog).length,
        text: `${eligibleUnlinkedEcommerce(catalog).length} eligible e-commerce accounts have no detected Merchant Center link`,
      },
      opportunities,
      access: {
        users: pacific.users,
        pending: pacific.pending,
        slots: `${directManagerCount(catalog, "acc-pacific")}/${catalog.limits.maxDirectManagers}`,
        replace: previewReplace(catalog, "acc-pacific", "mcc-brightpath"),
        note: "Google Ads already previews unlink impact; this adds who, through which path, and who can approve.",
        static: "Static preview: no change executed.",
      },
      failures: failureStates(),
      audit: audit.slice(-8).reverse(),
      limits: catalog.limits,
    };
  }

  return {
    catalog,
    audit,
    proposals,
    handoffs,
    findLinkOpportunities,
    inspectLinkStatus,
    prepareLinkRequest,
    createHandoff,
    bumpVersion,
    simulatePropose,
    simulateAccept,
    simulateApproval,
    sendReminder,
    view,
    log,
  };
}

export type Store = ReturnType<typeof createStore>;

function scopeIds(catalog: Catalog, scope: string): Set<string> {
  if (account(catalog, scope)) return new Set([scope]);
  const ids = new Set<string>();
  for (const edge of catalog.edges) {
    if (edge.managerId === scope && edge.status === "ACTIVE") ids.add(edge.clientId);
  }
  return ids;
}

function ga4Plan(catalog: Catalog, fact: ProductFact, actorId: string) {
  const ads = isAdsAdmin(catalog, actorId, fact.accountId);
  const admin = computeEffectiveAccess(catalog, fact.accountId).users.find((row) => row.direct && row.role === "ADMIN");
  if (!ads.admin) {
    return {
      approverId: admin?.personId,
      approverName: admin?.name ?? "an Ads admin",
      explanation: `${person(catalog, actorId)?.name ?? actorId} does not have Ads admin. Ask ${admin?.name ?? "an Ads admin"} to complete linking. There is no pending-invite state for GA4.`,
      steps: [`Hand off to ${admin?.name ?? "an Ads admin"}.`, "There is no pending-invite state for GA4."],
      draftMessage: `Ask ${admin?.name ?? "an Ads admin"} to complete the GA4 link. No invitation is waiting.`,
      pendingInviteState: false as const,
    };
  }
  return {
    approverId: actorId,
    approverName: person(catalog, actorId)?.name,
    explanation: "This person has Ads admin. GA4 still needs an editor on the property. There is no pending-invite state for GA4.",
    steps: ["Confirm the person is also a GA4 editor.", "There is no pending-invite state for GA4."],
    draftMessage: "Complete the GA4 link. No invitation object is created.",
    pendingInviteState: false as const,
  };
}

function youtubePlan(catalog: Catalog, fact: ProductFact, origin: "ADS" | "YOUTUBE_STUDIO") {
  if (origin === "YOUTUBE_STUDIO") {
    const admin = computeEffectiveAccess(catalog, fact.accountId).users.find((row) => row.role === "ADMIN");
    return {
      origin,
      approverId: admin?.personId,
      approverName: admin?.name ?? "an authorized Ads admin",
      explanation: "Started in YouTube Studio. An authorized Google Ads admin approves in Data manager.",
    };
  }
  const owner = person(catalog, fact.channelOwnerId);
  return {
    origin,
    approverId: fact.channelOwnerId,
    approverName: owner?.name ?? "the channel owner",
    explanation: "Started in Google Ads. If the requester is not the channel owner, the channel owner approves.",
  };
}

export { FIXTURES };
