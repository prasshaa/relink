# Architecture

Relink is a concept prototype, not a Google product. The public demo is a static site. The same rules run in the browser. A separate Node process exposes the same rules as a local MCP server. Nothing calls Google.

## What runs where

```mermaid
flowchart LR
  subgraph browser [Static site]
    UI[React UI]
    Router[Rules router]
    Gemini[Gemini 3.5 Flash Lite optional]
    Guard[Output check]
    Store[In-memory store]
    UI --> Router
    UI --> Gemini
    Gemini --> Guard
    UI --> Store
    Router --> Store
    Gemini --> Store
  end
  subgraph node [Local Node only]
    MCP[MCP stdio server]
    Audit[data/audit.log]
    Eval[npm run eval:llm]
    MCP --> Store2[Same store module]
    Eval --> Gemini
    Store2 --> Audit
  end
  Fixtures[src/data/mock.json]
  Store --> Fixtures
  Store2 --> Fixtures
```

The browser bundle does not start the MCP server and does not write `data/audit.log`. The Node entry does both. The functions are the same module: `src/domain/store.ts`.

The public Pages bundle does not call Gemini unless the viewer turns on model mode and pastes a key into `sessionStorage`. `vite build` does not embed `VITE_GEMINI_API_KEY`. The Pages workflow does not read a key.

## Aurora handoff

```mermaid
sequenceDiagram
  actor User
  participant UI as React UI
  participant Router as Rules router
  participant Tools as Store tools
  participant Policy as Re-check inside createHandoff
  participant Data as Fixture store
  participant Audit as Audit rows
  User->>UI: Prepare handoff
  UI->>Router: runCopilot phrase
  Router->>Tools: inspect_link_status
  Tools->>Data: read Aurora Merchant Center facts
  Tools-->>Router: path A, Priya approves
  Router->>Tools: prepare_link_request
  Tools->>Data: read version, no catalog write
  Tools-->>UI: proposal, requiresApproval true
  User->>UI: Confirm
  UI->>Policy: create_handoff confirm true
  Policy->>Data: actor, account, product, version, not already pending
  Policy->>Audit: append row in memory
  Policy-->>UI: Handoff created. No Merchant Center request exists yet.
  User->>UI: Simulate approval
  UI->>Data: local relationship becomes Active
  Note over Data: Simulated. No Google call.
```

This is the public-demo path. The router is a string match in `src/copilot/route.ts`. If the viewer turns on model mode and supplies a key, the same Confirm button still calls `create_handoff`. The model sequence is in [COPILOT.md](COPILOT.md).

## Layers

| Layer | Files | Job |
| --- | --- | --- |
| Fixtures | `src/data/mock.json`, `src/domain/catalog.ts` | Named accounts plus 27 generated fillers |
| Types | `src/domain/types.ts`, `src/domain/time.ts` | Enums and the sample date 2026-11-26 |
| Derivation | `src/domain/engine.ts` | Eligibility stays as stored. Relationship, operational state, utilization, evidence, effective access, and Merchant Center path are computed |
| Policy and tools | `src/domain/store.ts` | Proposals, handoffs, idempotency, re-checks, simulated propose/accept |
| Intent router | `src/copilot/route.ts` | Default and fallback. Maps two demo phrases to tool calls |
| Optional model | `src/copilot/gemini.ts`, `src/copilot/answer.ts`, `src/copilot/prompt.ts`, `src/copilot/guard.ts`, `src/copilot/declarations.ts` | Gemini 3.5 Flash Lite function calling when a key is present. The id is `GEMINI_MODEL`. Output check blocks false claims that a Google request exists |
| Tool schemas | `src/tools/schema.ts`, `src/tools/invoke.ts` | Zod inputs for MCP and for the Gemini declarations |
| MCP entry | `src/mcp/stdio.ts` | Local stdio server. Writes the audit file |
| Optional HTTP | `src/server/main.ts` | Same store behind JSON. The static UI does not call it |
| Audit file | `src/node/audit-file.ts` | Node-only append to `data/audit.log` |
| UI | `src/ui/App.tsx`, `src/ui/main.tsx`, `src/ui/index.css`, `src/ui/components/ui/` | Google Ads-style screens. Holds one store in a ref |
| Evals | `src/evals/run.ts`, `src/evals/llm-cases.ts`, `src/evals/llm-run.ts`, `test/engine.test.ts` | Twelve rules cases. Optional Gemini cases are not in CI |
| Screenshots | `scripts/screenshots.mjs` | Playwright, only if that package is installed locally |

## Tech stack

Versions are the ones in `package.json` for this repo.

| Piece | Name | Version | Where |
| --- | --- | --- | --- |
| Language | TypeScript | 5.7.2 | All of `src/` |
| Runtime | Node.js | 22 or newer | MCP, evals, tests, the build |
| UI | React | 19.0.0 | `src/ui` |
| UI kit | Hand-built controls on Tailwind | Tailwind 3.4.16 | Buttons, tables, drawer. Radix is only the Slot helper (`@radix-ui/react-slot` 1.1.2) plus `class-variance-authority` 0.7.1 |
| Bundler | Vite | 6.0.3 | `vite.config.ts`, `base: "./"` so Pages subpaths work |
| React plugin | `@vitejs/plugin-react` | 4.3.4 | JSX |
| Dev runner | tsx | 4.19.2 | `npm run mcp`, `npm run eval` |
| Tests | Vitest | 3.0.0 | `test/engine.test.ts` |
| Schemas | Zod | 3.24.2 | MCP tool inputs |
| MCP | `@modelcontextprotocol/sdk` | 1.22.0 | `src/mcp/stdio.ts` only |
| LLM | Gemini API, `gemini-3.5-flash-lite` | REST, no SDK | Optional. New API keys 404 on `gemini-2.5-flash`, so the id lives in `GEMINI_MODEL` and can be swapped there. Called from the browser only with a viewer key, or from `npm run eval:llm` with `GEMINI_API_KEY`. Not called by the Pages build |

Playwright is used by the screenshot script when present. It is not a dependency of the demo.

## How a page gets its numbers

`createStore()` clones the catalog. `view()` calls `deriveAll`. The React tree renders that object. A click that changes a link calls `simulatePropose`, `simulateAccept`, or `simulateApproval` on the same store, then `view()` again. Refreshing the browser reloads the fixtures. There is no database.
