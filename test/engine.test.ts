import { describe, expect, it } from "vitest";
import { computeEffectiveAccess, directManagerCount, eligibleUnlinkedEcommerce, shoppingWithoutMerchant } from "../src/domain/engine.js";
import { FIXTURES, createStore } from "../src/domain/store.js";
import { runAllEvals } from "../src/evals/run.js";

describe("effective access and limits", () => {
  it("computes Pacific Bikes access from the three managers", () => {
    const store = createStore();
    const access = computeEffectiveAccess(store.catalog, FIXTURES.pacificId);
    const byId = Object.fromEntries(access.users.map((row) => [row.personId, row]));
    expect(byId.ana).toMatchObject({ role: "ADMIN", direct: true });
    expect(byId.kiran).toMatchObject({ role: "ADMIN", viaManagerId: "mcc-owner" });
    expect(byId.ravi).toMatchObject({ role: "ADMIN", viaManagerId: "mcc-brightpath" });
    expect(byId.meera).toMatchObject({ role: "STANDARD", viaManagerId: "mcc-brightpath" });
    expect(byId.sam).toMatchObject({ role: "STANDARD", viaManagerId: "mcc-brightpath" });
    expect(byId.tara).toMatchObject({ role: "READ_ONLY", viaManagerId: "mcc-brightpath" });
    expect(byId["reports-svc"]).toMatchObject({ role: "READ_ONLY", viaManagerId: "mcc-reporting" });
    expect(access.users.map((row) => row.personId).sort()).toEqual(["ana", "kiran", "meera", "ravi", "reports-svc", "sam", "tara"]);
    expect(access.pending.map((row) => row.managerId)).toEqual(["mcc-agencyb"]);
    expect(directManagerCount(store.catalog, FIXTURES.pacificId)).toBe(store.catalog.limits.maxDirectManagers);
    expect(store.catalog.limits).toMatchObject({ maxDirectManagers: 3, maxManagerAboveManager: 1, maxDepth: 5, maxPendingManagerInvitations: 20 });
  });

  it("derives Pacific Merchant Center as not activated from the campaign field", () => {
    const store = createStore();
    const row = store.view().products.find((item) => item.accountId === FIXTURES.pacificId && item.product === "MERCHANT_CENTER");
    expect(row?.utilization.value).toBe("NOT_ACTIVATED");
    expect(row?.utilization.evidence).toBe("VERIFIED");
    expect(row?.utilization.source).toContain("merchant_id = 5123xxxx");
    const ga4 = store.view().products.find((item) => item.accountId === FIXTURES.pacificId && item.product === "GA4");
    expect(ga4?.operational.value).toBe("NEEDS_ATTENTION");
    expect(ga4?.operational.evidence).toBe("INFERRED");
  });

  it("keeps filler accounts consistent with the portfolio insight", () => {
    const store = createStore();
    const brightpath = store.catalog.edges.filter((edge) => edge.managerId === "mcc-brightpath" && edge.status === "ACTIVE");
    expect(brightpath).toHaveLength(30);
    expect(eligibleUnlinkedEcommerce(store.catalog)).toHaveLength(12);
    expect(shoppingWithoutMerchant(store.catalog)).toEqual([]);
    const shopping = store.catalog.campaigns.filter((campaign) => campaign.type === "SHOPPING");
    expect(shopping.length).toBeGreaterThan(0);
    for (const campaign of shopping) {
      const linked = store.catalog.products.some(
        (product) => product.accountId === campaign.accountId && product.product === "MERCHANT_CENTER" && product.relationship === "ACTIVE" && product.externalId === campaign.merchantId,
      );
      expect(linked).toBe(true);
    }
  });
});

describe("write safety", () => {
  it("refuses an unconfirmed write, a stale version, and a repeated key", () => {
    const summary = runAllEvals();
    const failed = summary.results.filter((result) => !result.passed);
    expect(failed, JSON.stringify(failed, null, 2)).toEqual([]);
  });
});
