import raw from "../data/mock.json" with { type: "json" };
import type { Account, Campaign, Catalog, ManagerEdge, ProductFact } from "./types.js";

const NAMES = [
  "Alden Goods",
  "Birch Supply",
  "Cedar Home",
  "Dune Outfit",
  "Elm Market",
  "Fern & Co",
  "Grove Goods",
  "Harbor Thread",
  "Ivy Supply",
  "Juniper Shop",
  "Kelp Studio",
  "Lark Retail",
  "Moss & Co",
  "Northline",
  "Orchard Cart",
  "Pebble Shop",
  "Quill Goods",
  "Reed Market",
  "Sable Store",
  "North Spa",
  "Umber Clinic",
  "Vale Dental",
  "Wren Legal",
  "Yarrow Studio",
  "Zephyr Gym",
  "Aster Cafe",
  "Bramble Inn",
];

type Raw = Omit<Catalog, "accounts" | "edges" | "campaigns" | "products"> & {
  accounts: Account[];
  edges: ManagerEdge[];
  campaigns: Campaign[];
  products: ProductFact[];
};

export function loadCatalog(): Catalog {
  const seed = structuredClone(raw) as Raw;
  const catalog: Catalog = {
    today: seed.today,
    limits: seed.limits,
    people: seed.people,
    managers: seed.managers,
    accounts: seed.accounts.map((account) => ({ ...account })),
    edges: seed.edges.map((edge) => ({ ...edge })),
    campaigns: seed.campaigns.map((campaign) => ({ ...campaign })),
    products: seed.products.map((product) => ({ ...product, events: product.events.map((event) => ({ ...event })), invitation: product.invitation ? { ...product.invitation } : undefined })),
    evalGrants: seed.evalGrants.map((grant) => ({ ...grant })),
  };
  addFillers(catalog);
  addFixtures(catalog);
  return catalog;
}

function addFillers(catalog: Catalog): void {
  for (let index = 1; index <= 27; index += 1) {
    const id = `acc-f${String(index).padStart(2, "0")}`;
    const name = NAMES[index - 1] ?? `Filler ${index}`;
    const linked = index >= 12 && index <= 19;
    const local = index >= 20;
    const account: Account = {
      id,
      name,
      vertical: local ? "LOCAL_SERVICES" : "ECOMMERCE",
      objective: local ? "Local services. No product catalog." : "E-commerce. Search.",
      directUsers: index === 20 ? [{ personId: "noor", role: "ADMIN" }] : [{ personId: "dev", role: "ADMIN" }],
      agencyOwnerId: index % 2 === 0 ? "meera" : "ravi",
      filler: true,
    };
    catalog.accounts.push(account);
    catalog.edges.push({ managerId: "mcc-brightpath", clientId: id, owner: false, status: "ACTIVE" });
    catalog.campaigns.push({
      id: `cmp-${id}-search`,
      accountId: id,
      name: `${name} search`,
      type: "SEARCH",
      enabled: true,
      impressions30d: 1000 + index,
    });
    const merchantId = `9${String(index).padStart(3, "0")}xxxx`;
    if (linked) {
      catalog.campaigns.push({
        id: `cmp-${id}-shop`,
        accountId: id,
        name: `${name} shopping`,
        type: "SHOPPING",
        enabled: true,
        merchantId,
        impressions30d: 500 + index,
      });
    }
    catalog.products.push(merchantFact(id, linked, local, merchantId));
    catalog.products.push(ga4Fact(id, index));
    catalog.products.push({
      accountId: id,
      product: "YOUTUBE",
      eligibility: "NOT_RELEVANT",
      eligibilityReason: "No video objective.",
      eligibilityEvidence: "VERIFIED",
      eligibilitySource: "No video campaign.",
      relationship: "NOT_LINKED",
      relationshipEvidence: "VERIFIED",
      relationshipSource: "No YouTube product_link.",
      events: [],
      version: 1,
    });
  }
}

function merchantFact(accountId: string, linked: boolean, local: boolean, merchantId: string): ProductFact {
  if (local) {
    return {
      accountId,
      product: "MERCHANT_CENTER",
      eligibility: "NOT_RELEVANT",
      eligibilityReason: "No product catalog.",
      eligibilityEvidence: "VERIFIED",
      eligibilitySource: "Vertical is local services.",
      relationship: "NOT_LINKED",
      relationshipEvidence: "VERIFIED",
      relationshipSource: "No Merchant Center account detected.",
      events: [],
      version: 1,
    };
  }
  if (!linked) {
    return {
      accountId,
      product: "MERCHANT_CENTER",
      eligibility: "RECOMMENDED",
      eligibilityReason: "E-commerce account with no detected Merchant Center link.",
      eligibilityEvidence: "VERIFIED",
      eligibilitySource: "Vertical is e-commerce. No product_link.",
      relationship: "NOT_LINKED",
      relationshipEvidence: "VERIFIED",
      relationshipSource: "No product_link and no invitation.",
      events: [],
      version: 1,
    };
  }
  return {
    accountId,
    product: "MERCHANT_CENTER",
    eligibility: "RECOMMENDED",
    eligibilityReason: "E-commerce account.",
    eligibilityEvidence: "VERIFIED",
    eligibilitySource: "Vertical is e-commerce.",
    relationship: "ACTIVE",
    relationshipEvidence: "VERIFIED",
    relationshipSource: `product_link to ${merchantId} is active.`,
    externalId: merchantId,
    externalAdminId: "dev",
    events: [{ date: "2026-10-01", text: "Link active." }],
    version: 1,
  };
}

function ga4Fact(accountId: string, index: number): ProductFact {
  if (index === 20) {
    return {
      accountId,
      product: "GA4",
      eligibility: "RECOMMENDED",
      eligibilityReason: "The business advertises and has no analytics link yet.",
      eligibilityEvidence: "VERIFIED",
      eligibilitySource: "No GA4 product_link.",
      relationship: "NOT_LINKED",
      relationshipEvidence: "VERIFIED",
      relationshipSource: "No GA4 product_link. There is no pending invitation for GA4.",
      events: [],
      version: 1,
    };
  }
  return {
    accountId,
    product: "GA4",
    eligibility: "RECOMMENDED",
    eligibilityReason: "Advertising account.",
    eligibilityEvidence: "VERIFIED",
    eligibilitySource: "Account is live.",
    relationship: "ACTIVE",
    relationshipEvidence: "VERIFIED",
    relationshipSource: "GA4 product_link is active.",
    externalId: `properties/2${String(index).padStart(3, "0")}`,
    conversionEnabled: true,
    primaryForGoal: true,
    conversions30d: 10 + index,
    events: [],
    version: 1,
  };
}

function addFixtures(catalog: Catalog): void {
  catalog.accounts.push({
    id: "acc-rejected",
    name: "Rejected Outfitters",
    vertical: "ECOMMERCE",
    objective: "Fixture for a rejected invitation. Not in the Brightpath count.",
    directUsers: [{ personId: "owen", role: "ADMIN" }],
  });
  catalog.products.push({
    accountId: "acc-rejected",
    product: "MERCHANT_CENTER",
    eligibility: "RECOMMENDED",
    eligibilityReason: "E-commerce.",
    eligibilityEvidence: "VERIFIED",
    eligibilitySource: "Fixture account.",
    relationship: "REJECTED",
    relationshipEvidence: "VERIFIED",
    relationshipSource: "product_link_invitation status REJECTED on 2026-11-02.",
    externalId: "4400xxxx",
    externalAdminId: "owen",
    invitation: { status: "REJECTED", createdOn: "2026-10-28", origin: "MC", path: "A", rejectedOn: "2026-11-02" },
    events: [{ date: "2026-11-02", text: "Rejected by the Ads admin." }],
    version: 2,
  });
  catalog.accounts.push({
    id: "acc-unknown",
    name: "Unknown Evidence Co",
    vertical: "ECOMMERCE",
    objective: "Fixture whose Merchant Center evidence is unknown.",
    directUsers: [{ personId: "dev", role: "ADMIN" }],
  });
  catalog.products.push({
    accountId: "acc-unknown",
    product: "MERCHANT_CENTER",
    eligibility: "RECOMMENDED",
    eligibilityReason: "Could not be checked.",
    eligibilityEvidence: "UNKNOWN",
    eligibilitySource: "The Merchant Center account id was not returned.",
    relationship: "NOT_LINKED",
    relationshipEvidence: "UNKNOWN",
    relationshipSource: "product_link read returned no evidence.",
    evidenceUnknown: true,
    unknownReason: "Merchant Center evidence is unknown for this account. No status was guessed.",
    events: [],
    version: 1,
  });
}

export const FIXTURES = {
  rejectedAccountId: "acc-rejected",
  unknownAccountId: "acc-unknown",
  ga4HandoffAccountId: "acc-f20",
  brightpathId: "mcc-brightpath",
  pacificId: "acc-pacific",
  auroraId: "acc-aurora",
  lotusId: "acc-lotus",
} as const;
