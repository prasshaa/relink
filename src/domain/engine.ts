import { daysBetween } from "./time.js";
import type {
  Account,
  Campaign,
  Catalog,
  Eligibility,
  Evidence,
  Manager,
  Operational,
  PathId,
  Person,
  Product,
  ProductFact,
  Relationship,
  Role,
  Utilization,
} from "./types.js";

export type Dimension<T extends string> = { value: T; label: string; evidence: Evidence; source: string };

export type DerivedProduct = {
  accountId: string;
  accountName: string;
  product: Product;
  eligibility: Dimension<Eligibility>;
  relationship: Dimension<Relationship>;
  operational: Dimension<Operational>;
  utilization: Dimension<Utilization>;
  nextStep: string;
  externalId?: string;
  pendingDays: number | null;
  agencyOwnerId?: string;
  agencyOwnerName?: string;
  events: { date: string; text: string }[];
  version: number;
  evidenceUnknown: boolean;
  unknownReason?: string;
  filler: boolean;
};

const ELIGIBILITY_LABEL: Record<Eligibility, string> = {
  RECOMMENDED: "Recommended",
  CONTEXT_DEPENDENT: "Context-dependent",
  NOT_RELEVANT: "Not relevant",
  UNSUPPORTED: "Unsupported",
};

const RELATIONSHIP_LABEL: Record<Relationship, string> = {
  NOT_LINKED: "Not linked",
  INVITATION_PENDING_SENT: "Invitation pending (sent)",
  INVITATION_PENDING_RECEIVED: "Invitation pending",
  ACTIVE: "Active",
  AUTO_LINKED_BM: "Auto-linked (Business Manager)",
  REJECTED: "Rejected",
  REMOVED: "Removed",
};

const OPERATIONAL_LABEL: Record<Operational, string> = {
  HEALTHY: "Healthy",
  NEEDS_ATTENTION: "Needs attention",
  FAILED: "Failed",
  AWAITING_DATA: "Awaiting data",
  UNKNOWN: "Unknown",
  NOT_APPLICABLE: "Not applicable",
};

const UTILIZATION_LABEL: Record<Utilization, string> = {
  NOT_ACTIVATED: "Not activated",
  ACTIVATED: "Activated",
  IN_USE: "In use",
  NOT_OBSERVABLE: "Not observable",
  NOT_APPLICABLE: "Not applicable",
};

export function person(catalog: Catalog, id: string | undefined): Person | undefined {
  return catalog.people.find((item) => item.id === id);
}

export function account(catalog: Catalog, id: string): Account | undefined {
  return catalog.accounts.find((item) => item.id === id);
}

export function manager(catalog: Catalog, id: string): Manager | undefined {
  return catalog.managers.find((item) => item.id === id);
}

export function productFact(catalog: Catalog, accountId: string, product: Product): ProductFact | undefined {
  return catalog.products.find((item) => item.accountId === accountId && item.product === product);
}

function dim<T extends string>(value: T, label: string, evidence: Evidence, source: string): Dimension<T> {
  return { value, label, evidence, source };
}

export function deriveProduct(catalog: Catalog, fact: ProductFact): DerivedProduct {
  const owner = account(catalog, fact.accountId);
  const operational = deriveOperational(fact);
  const utilization = deriveUtilization(catalog, fact, operational.value);
  const pendingDays = fact.invitation?.createdOn && fact.relationship.startsWith("INVITATION_PENDING") ? daysBetween(fact.invitation.createdOn) : null;
  const derived: DerivedProduct = {
    accountId: fact.accountId,
    accountName: owner?.name ?? fact.accountId,
    product: fact.product,
    eligibility: dim(fact.eligibility, ELIGIBILITY_LABEL[fact.eligibility], fact.eligibilityEvidence, fact.eligibilitySource),
    relationship: dim(fact.relationship, RELATIONSHIP_LABEL[fact.relationship], fact.relationshipEvidence, fact.relationshipSource),
    operational,
    utilization,
    nextStep: "",
    externalId: fact.externalId,
    pendingDays,
    agencyOwnerId: owner?.agencyOwnerId,
    agencyOwnerName: person(catalog, owner?.agencyOwnerId)?.name,
    events: fact.events,
    version: fact.version,
    evidenceUnknown: Boolean(fact.evidenceUnknown),
    unknownReason: fact.unknownReason,
    filler: Boolean(owner?.filler),
  };
  derived.nextStep = nextStep(derived);
  return derived;
}

export function deriveOperational(fact: ProductFact): Dimension<Operational> {
  if (fact.evidenceUnknown) return dim("UNKNOWN", OPERATIONAL_LABEL.UNKNOWN, "UNKNOWN", fact.unknownReason ?? "Evidence is unknown.");
  if (fact.relationship !== "ACTIVE" && fact.relationship !== "AUTO_LINKED_BM") {
    return dim("NOT_APPLICABLE", OPERATIONAL_LABEL.NOT_APPLICABLE, "VERIFIED", "No active link, so there is nothing to measure yet.");
  }
  if (fact.product === "GA4" && fact.awaitingData) {
    return dim("AWAITING_DATA", OPERATIONAL_LABEL.AWAITING_DATA, "VERIFIED", "The property is new and no conversions have been recorded yet.");
  }
  if (fact.product === "GA4" && fact.conversions30d === 0 && (fact.baselineWeekly ?? 0) > 0) {
    return dim(
      "NEEDS_ATTENTION",
      OPERATIONAL_LABEL.NEEDS_ATTENTION,
      "INFERRED",
      `0 conversions ${fact.dropWindow} versus about ${fact.baselineWeekly} a week before. Site migration logged ${fact.migrationOn}.`,
    );
  }
  if (fact.product === "YOUTUBE") {
    return dim("UNKNOWN", OPERATIONAL_LABEL.UNKNOWN, "UNKNOWN", "A YouTube link does not show whether a video ad used it.");
  }
  return dim("HEALTHY", OPERATIONAL_LABEL.HEALTHY, "VERIFIED", fact.relationshipSource);
}

export function deriveUtilization(catalog: Catalog, fact: ProductFact, operational: Operational): Dimension<Utilization> {
  if (fact.relationship !== "ACTIVE" && fact.relationship !== "AUTO_LINKED_BM") {
    return dim("NOT_APPLICABLE", UTILIZATION_LABEL.NOT_APPLICABLE, "VERIFIED", "Utilization starts after the link is active.");
  }
  if (fact.product === "MERCHANT_CENTER") {
    const merchantId = fact.externalId;
    const matching = catalog.campaigns.filter((campaign) => campaign.accountId === fact.accountId && campaign.enabled && campaign.merchantId === merchantId);
    if (matching.length === 0) {
      return dim(
        "NOT_ACTIVATED",
        UTILIZATION_LABEL.NOT_ACTIVATED,
        "VERIFIED",
        `No enabled campaign has campaign.shopping_setting.merchant_id = ${merchantId}.`,
      );
    }
    if (matching.some((campaign) => campaign.impressions30d > 0)) {
      return dim("IN_USE", UTILIZATION_LABEL.IN_USE, "VERIFIED", "A campaign that references this Merchant Center account served impressions in the last 30 days.");
    }
    return dim("ACTIVATED", UTILIZATION_LABEL.ACTIVATED, "VERIFIED", "A campaign references this Merchant Center account. It has no impressions in the last 30 days.");
  }
  if (fact.product === "GA4") {
    if (!fact.conversionEnabled || !fact.primaryForGoal) {
      return dim("NOT_ACTIVATED", UTILIZATION_LABEL.NOT_ACTIVATED, "VERIFIED", "No enabled GA4 conversion action is primary for a goal.");
    }
    if ((fact.conversions30d ?? 0) > 0) {
      return dim("IN_USE", UTILIZATION_LABEL.IN_USE, "VERIFIED", `${fact.conversions30d} conversions in 30 days on a primary purchase action.`);
    }
    if (operational === "AWAITING_DATA") {
      return dim("NOT_OBSERVABLE", UTILIZATION_LABEL.NOT_OBSERVABLE, "VERIFIED", "The action exists, and no conversions have arrived yet.");
    }
    return dim("ACTIVATED", UTILIZATION_LABEL.ACTIVATED, "VERIFIED", "The purchase action is enabled and primary_for_goal. Conversions in the latest window are zero, so it is configured, not in use.");
  }
  return dim("NOT_OBSERVABLE", UTILIZATION_LABEL.NOT_OBSERVABLE, "UNKNOWN", "Channel permissions and segment use are not visible on this link.");
}

export function nextStep(item: DerivedProduct): string {
  if (item.eligibility.value === "NOT_RELEVANT" || item.eligibility.value === "UNSUPPORTED") return "Not recommended";
  if (item.product === "MERCHANT_CENTER" && item.relationship.value === "NOT_LINKED") return "Prepare handoff";
  if (item.relationship.value === "REJECTED") return "New proposal";
  if (item.relationship.value.startsWith("INVITATION_PENDING")) return "Send reminder";
  if (item.product === "MERCHANT_CENTER" && item.utilization.value === "NOT_ACTIVATED") return "Activate";
  if (item.operational.value === "NEEDS_ATTENTION") return "Review";
  if (item.eligibility.value === "CONTEXT_DEPENDENT" && item.relationship.value === "NOT_LINKED") return "Why?";
  if (item.utilization.value === "IN_USE") return "In use";
  return "Review";
}

export function deriveAll(catalog: Catalog): DerivedProduct[] {
  return catalog.products.map((fact) => deriveProduct(catalog, fact));
}

export type AccessRow = {
  personId: string;
  name: string;
  role: Role;
  path: string;
  viaManagerId?: string;
  direct: boolean;
};

export function computeEffectiveAccess(catalog: Catalog, accountId: string): {
  users: AccessRow[];
  pending: { managerId: string; managerName: string }[];
} {
  const client = account(catalog, accountId);
  const users: AccessRow[] = [];
  for (const direct of client?.directUsers ?? []) {
    const who = person(catalog, direct.personId);
    users.push({ personId: direct.personId, name: who?.name ?? direct.personId, role: direct.role, path: "Direct", direct: true });
  }
  for (const edge of catalog.edges.filter((item) => item.clientId === accountId && item.status === "ACTIVE")) {
    const node = manager(catalog, edge.managerId);
    for (const member of node?.users ?? []) {
      users.push({
        personId: member.personId,
        name: person(catalog, member.personId)?.name ?? member.personId,
        role: member.role,
        path: `Via ${node?.name ?? edge.managerId}`,
        viaManagerId: edge.managerId,
        direct: false,
      });
    }
  }
  const pending = catalog.edges
    .filter((item) => item.clientId === accountId && item.status === "PENDING")
    .map((item) => ({ managerId: item.managerId, managerName: manager(catalog, item.managerId)?.name ?? item.managerId }));
  return { users, pending };
}

export function isAdsAdmin(catalog: Catalog, personId: string, accountId: string): { admin: boolean; path: string } {
  const grant = catalog.evalGrants.find((item) => item.personId === personId && item.adsAccountId === accountId && item.adsRole === "ADMIN");
  if (grant) return { admin: true, path: grant.note };
  const access = computeEffectiveAccess(catalog, accountId);
  const hit = access.users.find((row) => row.personId === personId && row.role === "ADMIN");
  if (!hit) return { admin: false, path: "No admin path" };
  return { admin: true, path: hit.direct ? "direct user" : hit.path };
}

export function isMerchantAdmin(catalog: Catalog, personId: string, merchantId: string | undefined): boolean {
  if (!merchantId) return false;
  if (catalog.evalGrants.some((item) => item.personId === personId && item.merchantId === merchantId && item.merchantRole === "ADMIN")) return true;
  return catalog.products.some((item) => item.product === "MERCHANT_CENTER" && item.externalId === merchantId && item.externalAdminId === personId);
}

export type McPath = {
  path: PathId;
  reason: string;
  approverId?: string;
  steps: string[];
};

export function selectMerchantPath(catalog: Catalog, personId: string, fact: ProductFact): McPath {
  if (fact.relationship === "AUTO_LINKED_BM") {
    return { path: "D", reason: "Both accounts sit under the same Business Manager. This link is read-only here.", steps: ["No invitation is created."] };
  }
  const ads = isAdsAdmin(catalog, personId, fact.accountId);
  const mc = isMerchantAdmin(catalog, personId, fact.externalId);
  const approver = person(catalog, fact.externalAdminId);
  const adsNames = adsAdminNames(catalog, fact.accountId);
  if (ads.admin && mc) {
    return {
      path: "B",
      reason: `${person(catalog, personId)?.name ?? personId} is an admin on the ads account and on Merchant Center ${fact.externalId}. A direct link is available. No separate invitation.`,
      approverId: personId,
      steps: ["Create the link directly. No second person has to accept."],
    };
  }
  return {
    path: "A",
    reason: `${person(catalog, personId)?.name ?? personId} is ${ads.admin ? `an Ads admin (${ads.path})` : "not an Ads admin"} and is not a Merchant Center admin, so path B is not available. Path A: ${approver?.name ?? "the Merchant Center admin"} proposes, and an Ads admin accepts. Path C, a request from the Ads UI, is labelled verify. The Google Ads API cannot originate that request.`,
    approverId: fact.externalAdminId,
    steps: [
      `${approver?.name ?? "The Merchant Center admin"} proposes the link from Merchant Center (Merchant API accounts.services.propose, or the Merchant Center UI).`,
      `An Ads admin (${adsNames}) accepts in Google Ads.`,
    ],
  };
}

function adsAdminNames(catalog: Catalog, accountId: string): string {
  const names = computeEffectiveAccess(catalog, accountId)
    .users.filter((row) => row.role === "ADMIN")
    .map((row) => row.name);
  return names.join(" or ") || "an Ads admin";
}

export function eligibleUnlinkedEcommerce(catalog: Catalog): DerivedProduct[] {
  return deriveAll(catalog).filter((item) => {
    const client = account(catalog, item.accountId);
    return (
      item.product === "MERCHANT_CENTER" &&
      client?.vertical === "ECOMMERCE" &&
      item.eligibility.value === "RECOMMENDED" &&
      item.relationship.value === "NOT_LINKED" &&
      catalog.edges.some((edge) => edge.clientId === item.accountId && edge.managerId === "mcc-brightpath" && edge.status === "ACTIVE")
    );
  });
}

export function shoppingWithoutMerchant(catalog: Catalog): Campaign[] {
  return catalog.campaigns.filter((campaign) => campaign.type === "SHOPPING" && !campaign.merchantId);
}

export function directManagerCount(catalog: Catalog, accountId: string): number {
  return catalog.edges.filter((edge) => edge.clientId === accountId && edge.status === "ACTIVE").length;
}

export function previewReplace(catalog: Catalog, accountId: string, removeManagerId: string) {
  const access = computeEffectiveAccess(catalog, accountId);
  const kept = access.users.filter((row) => row.viaManagerId !== removeManagerId);
  const lost = access.users.filter((row) => row.viaManagerId === removeManagerId && !kept.some((rowKept) => rowKept.personId === row.personId));
  const node = manager(catalog, removeManagerId);
  return {
    removeManagerId,
    removeManagerName: node?.name ?? removeManagerId,
    lost: lost.map((row) => ({ personId: row.personId, name: row.name, role: row.role })),
    kept: kept.map((row) => ({ personId: row.personId, name: row.name, role: row.role, path: row.path })),
    canConfirm: [
      "Ana (client admin)",
      "Kiran (owner manager admin)",
      `${person(catalog, "ravi")?.name ?? "Ravi"} (Brightpath admin can unlink Brightpath)`,
    ],
    nestingOffered: false,
    api: "CustomerManagerLinkService.MoveManagerLink",
  };
}

export type FailureState = { id: string; situation: string; shows: string; next: string };

export function failureStates(): FailureState[] {
  return [
    { id: "rejected", situation: "Invitation rejected", shows: "Rejected by the Ads admin. This invitation can't be re-accepted.", next: "Prepare a new handoff so the Merchant Center admin can propose again." },
    { id: "pending", situation: "No response", shows: "Pending age is shown. No expiry date is assumed.", next: "Send a reminder to the approver." },
    { id: "duplicate", situation: "Duplicate pending invitation", shows: "A request is already pending.", next: "Block the new handoff and show the existing one." },
    { id: "permissions", situation: "Wrong permissions", shows: "You can't do this step. The approver is named.", next: "Hand off to the approver." },
    { id: "both", situation: "Admin on both", shows: "Direct link available.", next: "Path B." },
    { id: "revoked", situation: "Invitation revoked", shows: "Request withdrawn by the Merchant Center admin.", next: "Ask the Merchant Center admin." },
    { id: "removed", situation: "Link removed", shows: "Link removed (Verified).", next: "Re-link on the correct path." },
    { id: "limit", situation: "Manager-link limit", shows: "3/3 manager slots used.", next: "Replace a manager. Do not nest one." },
    { id: "changed", situation: "State changed", shows: "This changed since you reviewed it.", next: "Re-review. No write." },
  ];
}

export function productLabel(product: Product): string {
  if (product === "MERCHANT_CENTER") return "Merchant Center";
  if (product === "GA4") return "GA4";
  return "YouTube";
}
