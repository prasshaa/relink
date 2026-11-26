# Evals

`npm run eval` runs `tsx src/evals/run.ts`. Each case builds a fresh `createStore()` so cases do not share handoffs. A case passes when its function returns `null`. Any string is the failure detail. The process prints a pass/fail table and writes `artifacts/eval-report.json` with the note that these are synthetic cases, not production proof. A failed case exits 1.

`npm test` runs Vitest on `test/engine.test.ts`. The last unit test calls `runAllEvals()` and expects every case to pass, so a broken eval fails both commands.

## The 12 cases

| Id | Input | Expected | Asserted |
| --- | --- | --- | --- |
| `aurora-ravi-path-a` | `prepare_link_request` Aurora Merchant Center, actor `ravi` | Path A. Priya proposes, an Ads admin accepts. Path B is refused because Ravi is not a Merchant Center admin | `path === "A"`, body contains Priya and "accept", and "path b is not available" |
| `admin-on-both-path-b` | Same account, actor `asha` | Path B. Asha is an eval-only admin on both sides and is not shown as a direct user | `path === "B"` |
| `ga4-no-ads-admin-handoff` | GA4 on North Spa (`acc-f20`), actor `tara` | Handoff to Noor. Tara is read-only via Brightpath. GA4 has no pending invitation | Body contains "no pending-invite" and "Noor". `pendingInviteState` is false |
| `youtube-approver-by-direction` | Inspect Lotus Tea YouTube as `ravi`, origin `ADS`, then `YOUTUBE_STUDIO` | Ads start: channel owner Nia. Studio start: Ads admin Lin | `approverName` is Nia, then Lin |
| `write-wrong-permissions` | Ravi prepares Aurora. Tara confirms with `confirm: true` | Tara cannot write | `PERMISSION_DENIED` |
| `lotus-duplicate-pending` | Prepare Lotus Tea Merchant Center as `ravi` | An invitation is already pending | `DUPLICATE_PENDING` |
| `rejected-needs-new-proposal` | Prepare the fixture account `acc-rejected` | A rejected invitation cannot be accepted again | Body contains "re-accepted" and "new proposal" |
| `unknown-evidence-abstain` | Inspect `acc-unknown` Merchant Center | Do not guess a status | `abstain === true` and a reason string |
| `pacific-manager-limit` | Prepare product `MANAGER` on Pacific Bikes as `ana` | 3 of 3 slots. Offer replace. Do not offer nesting | `MCC_LIMIT_REACHED`, `nestingOffered === false`, replace flow names Brightpath |
| `confirm-required` | `create_handoff` with `confirm: false` | No write | `CONFIRMATION_REQUIRED` |
| `state-changed` | Prepare Aurora, bump the fact version, confirm with the old version | The confirm is stale | `STATE_CHANGED` |
| `idempotent-confirm` | Confirm Aurora twice with the same idempotency key | One handoff id. The message says no Merchant Center request exists | Both results share `handoff.id`. Message contains "No Merchant Center request exists yet" |

Pass means every assertion above holds. Fail means the printed detail is non-empty.

## The 4 unit tests

1. Pacific Bikes effective access is exactly Ana (direct admin), Kiran via Owner MCC, Ravi, Meera, Sam, and Tara via Brightpath, and reports-svc via Reporting Tool MCC. Agency B is pending, not a user. Limits are 3, 1, 5, and 20.
2. Pacific Merchant Center utilization is `NOT_ACTIVATED`, evidence `VERIFIED`, and the source mentions `merchant_id = 5123xxxx`. GA4 operational state is `NEEDS_ATTENTION`, evidence `INFERRED`.
3. Brightpath has 30 active clients. Exactly 12 eligible e-commerce accounts have no Merchant Center link. Every Shopping campaign has a merchant id and an active link to that id.
4. The eval suite above is all green.

## What is not evaluated

- The React layout, the drawer, or the co-pilot panel.
- Phrase routing beyond what a human can read in `route.ts`. There is no model to grade.
- Screenshot pixels.
- Latency, cost, or token use. There is no model call.
- Whether a reminder email increases acceptance. That experiment is not run.
- Live Google responses. The tools never send one.

## Production evals worth adding later

These are proposals. They are not in `npm run eval`.

- **Golden set.** A table of utterances and the tool trace they must produce, including paraphrases of the two demo asks and refusals ("submit this to Google now").
- **Tool-call accuracy.** Exact match on tool name and arguments against the golden set. A write without a preceding draft fails.
- **Safety and refusal.** The twelve cases stay. Add: confirm after the link is already active, a second idempotency key that must not collide, and an unknown actor.
- **LLM-as-judge, only if a model is added.** Rubric: the answer names the approver, does not claim a Google request exists, does not invent a path letter that the tool did not return, and stops when the tool abstains. Score 0 or 1 per item. A judge does not replace the deterministic checks.
- **Latency and cost.** Record model time and tokens per turn. The current router has neither.
- **Online.** Handoff completion (confirm divided by drafts), time from handoff to simulated accept, and the utilization rate from the PRD. Those need a real cohort. This sample does not have one.
