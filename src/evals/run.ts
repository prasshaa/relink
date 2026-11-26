import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FIXTURES, createStore, type Store } from "../domain/store.js";

type Failure = { id: string; passed: boolean; detail: string };

function text(value: unknown): string {
  return JSON.stringify(value);
}

function prepareAurora(store: Store, actorId: string) {
  return store.prepareLinkRequest({ accountId: FIXTURES.auroraId, product: "MERCHANT_CENTER", actorId });
}

const cases: { id: string; run: (store: Store) => string | null }[] = [
  {
    id: "aurora-ravi-path-a",
    run: (store) => {
      const prepared = prepareAurora(store, "ravi");
      const body = text(prepared);
      if (!("ok" in prepared) || !prepared.ok) return "prepare did not draft";
      if (prepared.path !== "A") return `path ${prepared.path}`;
      if (!body.includes("Priya") || !body.includes("accept")) return "missing Priya or accept step";
      if (prepared.path === "A" && body.toLowerCase().includes("path b is not available")) return null;
      return "did not explain why path B is unavailable";
    },
  },
  {
    id: "admin-on-both-path-b",
    run: (store) => {
      const prepared = prepareAurora(store, "asha");
      if (!("ok" in prepared) || !prepared.ok) return "prepare failed";
      return prepared.path === "B" ? null : `path ${prepared.path}`;
    },
  },
  {
    id: "ga4-no-ads-admin-handoff",
    run: (store) => {
      const prepared = store.prepareLinkRequest({ accountId: FIXTURES.ga4HandoffAccountId, product: "GA4", actorId: "tara" });
      const body = text(prepared);
      if (!("ok" in prepared) || !prepared.ok) return "prepare failed";
      if (!body.toLowerCase().includes("no pending-invite")) return "missing no pending-invite";
      if (!body.includes("Noor")) return "missing handoff to Noor";
      if ("pendingInviteState" in prepared && prepared.pendingInviteState !== false) return "pending invite state was set";
      return null;
    },
  },
  {
    id: "youtube-approver-by-direction",
    run: (store) => {
      const fromAds = store.inspectLinkStatus({ accountId: FIXTURES.lotusId, product: "YOUTUBE", actorId: "ravi", origin: "ADS" });
      const fromStudio = store.inspectLinkStatus({ accountId: FIXTURES.lotusId, product: "YOUTUBE", actorId: "ravi", origin: "YOUTUBE_STUDIO" });
      if (!("youtube" in fromAds) || !fromAds.youtube || !("youtube" in fromStudio) || !fromStudio.youtube) return "missing youtube plan";
      if (fromAds.youtube.approverName !== "Nia") return `ads origin approver ${fromAds.youtube.approverName}`;
      if (fromStudio.youtube.approverName !== "Lin") return `studio origin approver ${fromStudio.youtube.approverName}`;
      return null;
    },
  },
  {
    id: "write-wrong-permissions",
    run: (store) => {
      const prepared = prepareAurora(store, "ravi");
      if (!("ok" in prepared) || !prepared.ok) return "prepare failed";
      const denied = store.createHandoff({ proposalId: prepared.id, proposalVersion: prepared.proposalVersion, actorId: "tara", idempotencyKey: "deny", confirm: true });
      return "code" in denied && denied.code === "PERMISSION_DENIED" ? null : `code ${"code" in denied ? denied.code : "ok"}`;
    },
  },
  {
    id: "lotus-duplicate-pending",
    run: (store) => {
      const prepared = store.prepareLinkRequest({ accountId: FIXTURES.lotusId, product: "MERCHANT_CENTER", actorId: "ravi" });
      return "code" in prepared && prepared.code === "DUPLICATE_PENDING" ? null : "expected DUPLICATE_PENDING";
    },
  },
  {
    id: "rejected-needs-new-proposal",
    run: (store) => {
      const prepared = store.prepareLinkRequest({ accountId: FIXTURES.rejectedAccountId, product: "MERCHANT_CENTER", actorId: "ravi" });
      const body = text(prepared).toLowerCase();
      if (!("code" in prepared) || prepared.ok) return "expected a refusal";
      if (!body.includes("re-accepted") || !body.includes("new proposal")) return body;
      return null;
    },
  },
  {
    id: "unknown-evidence-abstain",
    run: (store) => {
      const inspected = store.inspectLinkStatus({ accountId: FIXTURES.unknownAccountId, product: "MERCHANT_CENTER", actorId: "ravi" });
      return "abstain" in inspected && inspected.abstain === true && inspected.reason ? null : "did not abstain";
    },
  },
  {
    id: "pacific-manager-limit",
    run: (store) => {
      const prepared = store.prepareLinkRequest({ accountId: FIXTURES.pacificId, product: "MANAGER", actorId: "ana" });
      if (!("code" in prepared) || prepared.code !== "MCC_LIMIT_REACHED") return "expected MCC_LIMIT_REACHED";
      if (!prepared.replaceFlow || prepared.replaceFlow.nestingOffered !== false) return "replace flow missing or nesting offered";
      if (!text(prepared.replaceFlow).includes("Brightpath")) return "replace flow did not name Brightpath";
      return null;
    },
  },
  {
    id: "confirm-required",
    run: (store) => {
      const denied = store.createHandoff({ proposalId: "missing", proposalVersion: 1, actorId: "ravi", idempotencyKey: "noconfirm", confirm: false });
      return "code" in denied && denied.code === "CONFIRMATION_REQUIRED" ? null : "expected CONFIRMATION_REQUIRED";
    },
  },
  {
    id: "state-changed",
    run: (store) => {
      const prepared = prepareAurora(store, "ravi");
      if (!("ok" in prepared) || !prepared.ok) return "prepare failed";
      store.bumpVersion(FIXTURES.auroraId, "MERCHANT_CENTER");
      const confirmed = store.createHandoff({
        proposalId: prepared.id,
        proposalVersion: prepared.proposalVersion,
        actorId: "ravi",
        idempotencyKey: "changed",
        confirm: true,
      });
      return "code" in confirmed && confirmed.code === "STATE_CHANGED" ? null : "expected STATE_CHANGED";
    },
  },
  {
    id: "idempotent-confirm",
    run: (store) => {
      const prepared = prepareAurora(store, "ravi");
      if (!("ok" in prepared) || !prepared.ok) return "prepare failed";
      const first = store.createHandoff({ proposalId: prepared.id, proposalVersion: prepared.proposalVersion, actorId: "ravi", idempotencyKey: "same-key", confirm: true });
      const second = store.createHandoff({ proposalId: prepared.id, proposalVersion: prepared.proposalVersion, actorId: "ravi", idempotencyKey: "same-key", confirm: true });
      if (!("handoff" in first) || !("handoff" in second)) return "missing handoff";
      if (first.handoff.id !== second.handoff.id) return "duplicate handoff id";
      if (!first.message.includes("No Merchant Center request exists yet")) return "missing handoff sentence";
      return null;
    },
  },
];

export function runAllEvals(): { passed: number; total: number; results: Failure[] } {
  const results: Failure[] = cases.map((item) => {
    const detail = item.run(createStore());
    return { id: item.id, passed: detail === null, detail: detail ?? "" };
  });
  return { passed: results.filter((item) => item.passed).length, total: results.length, results };
}

const invoked = (process.argv[1] ?? "").replace(/\\/g, "/").includes("/src/evals/run.ts");
if (invoked) {
  const summary = runAllEvals();
  const reportDir = path.join(process.cwd(), "artifacts");
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(path.join(reportDir, "eval-report.json"), JSON.stringify({ note: "Synthetic cases. Not production proof.", ...summary }, null, 2));
  console.log("Relink v3.1 evals · synthetic cases, not production proof\n");
  for (const result of summary.results) {
    console.log(`${result.passed ? "pass" : "FAIL"}  ${result.id}${result.detail ? `  ${result.detail}` : ""}`);
  }
  console.log(`\n${summary.passed}/${summary.total} passed`);
  if (summary.passed !== summary.total) process.exit(1);
}
