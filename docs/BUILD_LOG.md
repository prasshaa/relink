# Build log

This is the order the prototype was shaped, and the decisions that stuck. It is not a diary and it has no schedule.

## Product

The first concept answered "why is this conversion missing?" That overlaps Goals and Tag Assistant, which already ship. The concept moved to new-client setup, then to a single question: can this client's numbers be trusted? That version used a badge, a freshness strip, and a one-click repair.

A later review froze a different product. Relink is a proposed extension of Data manager, Connected products. The job is discover, connect, and actually use a product link. Eligibility, relationship, operational state, and utilization are separate. Evidence is Verified, Inferred, or Unknown. A handoff is a local task. The screen must say that no Merchant Center request exists yet.

The measurement-health badge, the freshness strip, the discrepancy explainer, and the one-click repair were removed so they would not be mistaken for this product.

## Data

Three independent manager hierarchies, not one nested tree. Pacific Bikes sits in Brightpath, in an owner manager, and in a reporting vendor. That is 3 of 3 slots. Agency B is only a pending invitation. Nesting the reporting manager under the owner was rejected: it does not free a slot safely.

Fillers are generated so the sentence "12 eligible e-commerce accounts have no Merchant Center link" is a count, not a caption. Shopping campaigns are not created without a merchant id.

Asha exists only so an eval can show path B. She is not on the account picker.

## Linking rules

Four Merchant Center paths. Path A is the default when the actor is not a Merchant Center admin. Path B only when they admin both sides. Path C is labelled verify and is not an API call. Path D is in the selector for a Business Manager link. The hero sample does not include one.

GA4 has no pending invitation. YouTube's approver depends on whether the request started in Ads or in YouTube Studio.

## Agent

The co-pilot was never given a model. A phrase router calls the same functions the MCP server exposes. That keeps the demo runnable with no key and makes the evals exact. The tradeoff is that only the scripted phrases work. Swapping in a model means replacing the router and leaving the write checks in place.

Writes re-check the actor, the version, duplicates, and `confirm: true`. The same idempotency key returns the first handoff. Unknown evidence abstains.

## UI

An early console was too dense and too technical. A later pass copied the current Google Ads frame: app bar, rail, dense table, overlay drawer, quiet prototype chip. The co-pilot starts closed so the table is full width. Tool names and the path letter sit under "How I got this." The drawer's filled button follows the state: propose only when nothing is linked, set up a campaign when Merchant Center is linked and unused.

Campaign setup and "assign a marketer" confirm in a dialog and stop. They are labelled simulated.

## Demo shape

The page used to need a Node server for every click. The public demo is now the Vite build. Relative asset paths let it sit under a GitHub Pages project path. The MCP server stays a Node entry for local clients. Pages deploys from `main` only.
