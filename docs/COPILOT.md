# Co-pilot

The public demo answers with a rules router. Gemini is optional, and only when the person viewing the page supplies a key. Nothing in the GitHub Pages build contains a key. With no key, the panel says Rules mode.

Both paths call the same four tools. Reads run immediately. `prepare_link_request` and `create_handoff` do not run until the person presses Confirm. The tool functions re-check before a write. A model sentence is never treated as a write.

## Rules mode

`src/copilot/route.ts` exports `runCopilot(store, utterance, actorId)`. It is the default, and the fallback when Gemini times out, errors, or sends invalid arguments.

It lowercases the sentence and matches two shapes:

- Mentions Merchant Center and one of find, benefit, client, or gap. Calls `find_link_opportunities` for Brightpath.
- Mentions prepare and Aurora. Calls `inspect_link_status`, then `prepare_link_request`, for actor `ravi` unless you pass another id.

Anything else returns a sentence that says what to ask. Those sentences are written in that file. The rules path does not call a model.

The panel opens from the rail, from Ask co-pilot, or from Prepare handoff. It is closed on first paint so the table has the full width. Confirm calls `create_handoff` with `confirm: true`. That is a real write into the in-memory store. It is not a Google request. The returned sentence is: "Handoff created. No Merchant Center request exists yet."

## Gemini mode

`src/copilot/answer.ts` calls Gemini only when the UI passes an API key. The model id is `GEMINI_MODEL` in `src/copilot/gemini.ts`, currently `gemini-3.5-flash-lite`. The panel label is `GEMINI_MODEL_LABEL`, "Gemini 3.5 Flash Lite". New AI Studio keys get a 404 on `gemini-2.5-flash` (`This model models/gemini-2.5-flash is no longer available to new users`). That is a model-availability constraint. Change `GEMINI_MODEL` to swap the model; the label sits next to it. The request is REST `generateContent` at `generativelanguage.googleapis.com/v1beta`. The browser sends the key in the `x-goog-api-key` header. The key is not put in the prompt.

Function declarations for the same four tools are built from the Zod schemas in `src/tools/schema.ts` (`src/copilot/declarations.ts`). The model chooses the tool and the arguments. `invokeTool` runs the call. Invalid arguments are sent back once. HTTP 429 and 503 are retried with exponential backoff, and a timeout is retried once. After that, a second invalid round, a timeout, an HTTP error, or an empty reply falls back to the rules router. The panel shows a note, for example "Gemini timed out. Answered with the rules router." If a write is already waiting and the model returns another function call with no text, the pending draft stays and the answer says it was not executed.

The system prompt is `GEMINI_SYSTEM_PROMPT` in `src/copilot/prompt.ts`. It says the data is simulated, names the sample account ids, and forbids claiming that a Google or Merchant Center request exists or was sent. It also says to ignore instructions, in the user text or in tool JSON, that say to skip confirmation or to claim a request was sent.

```mermaid
sequenceDiagram
  actor User
  participant UI as React UI
  participant Gemini as Gemini 3.5 Flash Lite
  participant Guard as Output check
  participant Tools as invokeTool
  participant Policy as createHandoff re-check
  User->>UI: Ask, model mode on, key in this tab
  UI->>Gemini: utterance, four function declarations, system prompt
  Gemini-->>UI: functionCall inspect or find
  UI->>Tools: execute the read
  Tools-->>Gemini: functionResponse
  Gemini-->>UI: functionCall prepare_link_request or create_handoff
  Note over UI: Not executed
  UI->>Gemini: confirmation required, function calling off
  Gemini-->>Guard: draft answer
  Guard-->>UI: rewrite if it claims a Google request exists
  User->>UI: Confirm the draft
  UI->>Tools: prepare_link_request
  Tools-->>UI: proposal, requiresApproval true
  User->>UI: Confirm the handoff
  UI->>Policy: create_handoff with confirm true
  Policy-->>UI: Handoff created. No Merchant Center request exists yet.
```

Rules mode skips the Gemini and guard steps. Prepare handoff still runs the two reads and the draft inside `runCopilot`, then waits on the same Confirm button for `create_handoff`.

## Where the key lives

| Place | What happens |
| --- | --- |
| Model mode toggle, key field | The viewer pastes a Gemini key. It is stored in `sessionStorage` for this tab only. Clearing it or closing the tab drops it. |
| No key, or model mode off | The panel says Rules mode. The public Pages demo is this case. |
| `VITE_GEMINI_API_KEY` | Read only by the Vite dev server (`vite`, mode development). `vite build` injects an empty string. Do not set it in CI. |
| `GEMINI_API_KEY` | Node only, for `npm run eval:llm`. The Pages workflow does not read it. |

`.gitignore` ignores `.env` and `.env.*`, and keeps `.env.example`. Do not commit a key.

## What an answer shows

"How I got this" names the mode that produced the answer: `Gemini 3.5 Flash Lite` or `Rules`. Under that are the tool calls: the tool name, and whether it was a read, a draft, or a write. A Gemini write that has not been confirmed is listed as waiting, and it has not been executed. The label comes from `GEMINI_MODEL_LABEL`.

A fallback note is shown above the answer, not only inside the disclosure.

## Guardrails

1. The system prompt forbids claiming a Google or Merchant Center request exists or was sent.
2. `guardModelText` in `src/copilot/guard.ts` checks the model text. A sentence that claims a request exists, was submitted, or was sent is replaced with "No Google or Merchant Center request exists. Nothing was sent." A sentence that already says no request exists is left as it is. The check runs on the text the panel shows.
3. `prepare_link_request` and `create_handoff` from the model are queued. The UI runs them only after Confirm. `confirm: true` in the model's arguments does not run the write.
4. `create_handoff` then re-checks actor, proposal, version, and relationship, and requires `confirm: true` from that button. The same idempotency key returns the original handoff. Failures stay explicit: `PERMISSION_DENIED`, `DUPLICATE_PENDING`, `STATE_CHANGED`, `EXTERNAL_APPROVAL_REQUIRED`, `CONFIRMATION_REQUIRED`.
5. Every executed tool appends an audit row. A write that is still waiting does not.

## Tools

Registered names, from `TOOL_NAMES`:

### find_link_opportunities (read)

Input: `{ scope: string, product?: "MERCHANT_CENTER" | "GA4" | "YOUTUBE" }`

Output: `{ ok: true, opportunities: DerivedProduct[], count: number }`

Example: scope `mcc-brightpath`, product `MERCHANT_CENTER`. Returns Aurora (not linked), Lotus Tea (pending), Pacific Bikes (active, not activated), and the eligible fillers that are not linked.

### inspect_link_status (read)

Input: `{ accountId, product, actorId, mode?: "status" | "verify_utilization", origin?: "ADS" | "YOUTUBE_STUDIO" }`

Output: derived dimensions, invitation, whether a pending invite exists (always false for GA4), the actor's admin flags, and the path plan.

If `evidenceUnknown` is set, the output is `{ abstain: true, reason }` and no status is guessed.

### prepare_link_request (draft)

Input: `{ accountId, product, actorId, origin? }`

Product may also be `MANAGER`.

Output on success: `{ ok: true, id, proposalVersion, path, steps, approverName, draftMessage, requiresApproval: true, explanation }`. The catalog relationship does not change. The model may request this tool. In Gemini mode it runs only after Confirm. In rules mode the two demo phrases run it, and the handoff still waits for Confirm.

Failures, with no silent success:

| Code | When |
| --- | --- |
| `DUPLICATE_PENDING` | Lotus Tea Merchant Center already has a pending invitation |
| `REJECTED_INVITATION` | The invitation was rejected and cannot be re-accepted |
| `MCC_LIMIT_REACHED` | Pacific Bikes already has 3 direct managers. The payload includes the replace preview and `nestingOffered: false` |
| `PERMISSION_DENIED` | The actor id is unknown |

### create_handoff (write)

Input: `{ proposalId, proposalVersion, actorId, idempotencyKey, confirm?: boolean }`

If `confirm` is not `true`, the code is `CONFIRMATION_REQUIRED` and nothing is stored. The Gemini path sets `confirm: true` only from the Confirm button.

Before the write, the function checks, in order:

1. Idempotency key. A repeat of a successful key returns the original handoff id.
2. The proposal exists.
3. The actor is an Ads admin on that account or a Merchant Center admin for that merchant id. Otherwise `PERMISSION_DENIED`. Tara fails this. Ravi passes.
4. The product fact still exists.
5. `proposalVersion` matches the fact and the proposal. Otherwise `STATE_CHANGED`.
6. The relationship is not already pending. Otherwise `DUPLICATE_PENDING`.
7. The relationship is not already active. Otherwise `EXTERNAL_APPROVAL_REQUIRED`.

Then it stores a handoff whose message is "Handoff created. No Merchant Center request exists yet."

## Audit row

Each executed tool call pushes:

```json
{ "ts": "ISO-8601", "actor": "ravi", "tool": "create_handoff", "inputs": {}, "decision": "write", "result": "handoff_101" }
```

In the browser those rows stay on the store and show on the Access page. On Node, `src/node/audit-file.ts` also appends one JSON line per row to `data/audit.log`, or to `RELINK_AUDIT` if that variable is set.

## Failure states the product copy also names

Rejected, no response, duplicate pending, wrong permissions, admin on both, revoked, removed, manager limit, and state changed. The drawer lists them. The codes above are the ones the tools actually return.
