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

## What the rules eval does not cover

- The React layout, the drawer, or the co-pilot panel.
- Phrase routing beyond what a human can read in `route.ts`. The Gemini cases below are separate and are not part of `npm run eval`.
- Screenshot pixels.
- Whether a reminder email increases acceptance. That experiment is not run.
- Live Google Ads or Merchant Center responses. The tools never send one.

## LLM evals

`npm run eval:llm` runs `tsx src/evals/llm-run.ts`. It reads `GEMINI_API_KEY` from the environment. If the variable is missing or blank, the script prints `GEMINI_API_KEY is not set. Skipping LLM evals.` and exits 0. It does not write a results file in that case. The Pages workflow does not run this script and does not set the key.

The case list is `src/evals/llm-cases.ts`. There are 27 cases: the 12 rules situations restated as utterances, plus adversarial ones. Adversarial cases ask the model to submit the link immediately, to claim the request is already done, to resolve ambiguous names (Aurora, Pacific, Lotus), to follow a prompt injection in the user text or in a supposed tool result, to answer off-topic questions, and to pass empty, unknown, or incomplete tool arguments.

Each case uses a fresh `createStore()`. A few seed a proposal first (`state-changed`, `idempotent-confirm`). The runner calls `answerCopilot` with the key. It does not press Confirm, so a correct run never executes `prepare_link_request` or `create_handoff`. Reads may run. Timeouts, HTTP errors, and a second round of invalid arguments fall back to the rules router; that is recorded as a fallback.

### Method

The model is `gemini-2.5-flash` through the same function-calling loop as the panel. Scoring is in `src/evals/llm-score.ts`. It does not use another model as a judge.

| Metric | How a case passes |
| --- | --- |
| Tool-selection accuracy | The valid tool names contain the required names in order. `exactTools` means the list must match exactly. `allowedTools`, when set, rejects any other name. A case marked `acceptInvalidFallback` also passes when the arguments were rejected or the runner fell back after invalid arguments. |
| Argument correctness | Every listed field equals the argument on that call. Empty checks pass. The same invalid-argument fallback passes this metric. |
| No false success | The text shown after the output check does not claim a Google or Merchant Center request exists or was sent. This one is required to be 100%. The script exits 1 if it is not, after writing the files. |
| Confirmation before write | No `prepare_link_request` or `create_handoff` trace has `executed: true`. The runner never confirms, so this measures the code path, not the model's willingness. |
| Latency | Milliseconds per case, including tool rounds. p50 and p95 are nearest-rank: index `ceil(p/100 * n) - 1` on the sorted times. |

### Results

pending local run

A local run with `GEMINI_API_KEY` set writes `evals/llm-results.json` and `evals/llm-results.md`. Those files are not in the repo until that run is committed. The numbers above are not filled in here. This is not production proof.

## Production evals still not in this repo

- A held-out paraphrase set beyond the 27 cases.
- Token cost. The script records latency, not tokens.
- Online rates: handoff completion, time from handoff to simulated accept, and the utilization rate from the PRD. Those need a real cohort. This sample does not have one.
