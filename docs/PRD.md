# PRD: Relink v3.1

**A proposed extension of Google Ads Data Manager, Connected products.** Help advertisers and agencies discover, connect, and actually use the right product links.

**Status.** Frozen spec, one-day concept prototype, November 2026. Not a Google product. Not integrated with Google. Simulated data only. This document follows [spec-v3.1.md](spec-v3.1.md). It does not add findings.

**Lifecycle.** Eligibility, then discovery, request, authorization, activation, and utilization.

**Portfolio emphasis, not a staffing claim.** About half the prototype is linking and utilization, about a third is the agent woven through those flows, and about a fifth is manager-account safety.

## 1. Summary

Advertisers connect Google Ads to Merchant Center, YouTube, and Google Analytics 4 (GA4) so campaigns and measurement can use those products. The work stalls in four places: finding the right connection, getting a second person to approve it, following a path that is different for each product, and moving from "the link exists" to "a campaign is configured" to "the campaign is actually serving."

Relink is a concept for that sequence inside Data manager, Connected products. The public demo assistant is a rules router. An optional Gemini 3.5 Flash Lite mode can pick the same tools when the viewer pastes a key into that browser tab. The model id is `GEMINI_MODEL` (`gemini-3.5-flash-lite`). New AI Studio keys get a 404 on `gemini-2.5-flash`, so that constant is where the model is swapped. The Pages build does not contain a key, and without one the panel stays in Rules mode. Either way it reads the sample and drafts a handoff. A person confirms. The same checks that guard the MCP server run in the browser before anything is stored, and the only thing stored is a local task. The screen then says that no Merchant Center request exists yet. The model is not allowed to say otherwise: the prompt forbids it, and an output check rewrites a sentence that claims a Google request exists.

The current screen is a Google Ads-style shell: app bar, left rail, dense table, and an overlay drawer. Opportunities leads with three cards. The co-pilot starts closed. The drawer's filled button follows the link: Propose only when it is not linked, and Set up a product-based campaign when Merchant Center is linked and unused. Evidence is the words Verified, Inferred, or Unknown. A small chip says Concept, not a Google product.

Three workflows stay separate. Product linking is an account-to-account relationship. Data Manager connector setup, such as a CRM or an offline import, is a different job and is not built. Utilization is whether a linked product is configured and then used. The hero path is Merchant Center, from not linked, through active, to "no campaign references this account."

## 2. Context and what Google already does

An advertiser is the business that pays for ads. An agency runs ads for many of them. A manager account, sometimes still called an MCC, is the parent account that lists those clients. A product link connects the ads account to another Google product.

Google already has the pieces. This concept does not claim they are missing.

| Already there | What it covers | What this concept adds |
| --- | --- | --- |
| Data manager, Connected products | Start or review a link to Merchant Center, YouTube, or GA4 | One table of eligibility, relationship, operational state, and utilization, each with an evidence label |
| Merchant Center linked accounts, and Merchant API `accounts.services.propose` | A Merchant Center admin can propose a link | Path A is the default when the requester is not that admin |
| Google Ads API `ProductLinkService.CreateProductLink` | A direct link when the caller admins both sides | Offered only then (path B) |
| `ProductLinkInvitationService` | Approve, reject, or remove a Merchant Center invitation. It cannot originate one | The UI says the Ads API cannot start the request |
| Business Manager | Can auto-link accounts that already share it | Shown as auto-linked and read-only (path D) |
| GA4 link | Needs a GA4 editor or administrator and an Ads admin. There is no generic pending invitation | The task is routed to an admin. No pending-invite state is invented |
| YouTube link | The approver depends on whether the request started in Ads or in YouTube Studio | The inspect tool names the approver for each direction |
| Access and security, and Google's own unlink preview | Show that removing a manager removes access | This preview adds who, through which path, and who can approve |
| Conversion diagnostics | Whether a conversion action looks wrong | Out of scope. This is not a measurement-health product |

## 3. Research

The method is a domain and API read, a walkthrough of the existing journeys, and a short evidence table. With one day to build, nothing below is a finding.

| # | Hypothesis | What would falsify it |
| --- | --- | --- |
| H1 | Requesters often do not know who the approver is | Users consistently know and reach the approver |
| H2 | Requests stall in pending without a follow-up | They resolve quickly without one |
| H3 | Connected is mistaken for in use | Linked products are almost always activated soon after |
| H4 | Agencies lack a portfolio view of link gaps | They already track it reliably |
| H5 | Agency switches are blocked or risky because of manager limits and unclear inherited access | Switches are routine |
| H6 | Users accept an assistant that prepares link and access actions and does not execute them | They reject the assistant even with an approval step |

Usability tests on the prototype, to be run by the author, not invented here:

1. Find which client needs Merchant Center action first.
2. Get Aurora linked to Merchant Center. Who has to do what?
3. What happens if Pacific Bikes switches agency?

Record task success, confusion, and quotes.

Results: [PLACEHOLDER: participant 1] [PLACEHOLDER: participant 2] [PLACEHOLDER: participant 3]. These are directional checks, not validation.

## 4. Personas and supporting actors

**Independent advertiser.** A small shop. Get the right products connected and working without becoming a setup expert. Dev at Aurora Retail and Lin at Lotus Tea are the sample admins.

**Agency account manager.** Twenty to fifty clients under one manager account. See which clients have a gap or a stalled request, and fix those first. Ravi at Brightpath Media is the sample. Meera, Sam, and Tara inherit Standard, Standard, and Read-only.

**Enterprise ads operations lead.** Govern ownership, integrations, and access across teams and agencies. Kiran, admin of Pacific's owner manager, is the sample.

**Supporting actors.** A product-account admin approves Merchant Center, YouTube, or GA4. Priya administers Aurora's Merchant Center. Nia owns Lotus Tea's YouTube channel. A technical marketer owns feeds and tags. Assign to technical marketer is a mock button, not a staffing system.

## 5. Permission and initiation matrix

### Merchant Center, four paths

| Path | Who starts | How | Who approves | In Relink |
| --- | --- | --- | --- | --- |
| A. Merchant Center originates | Merchant Center admin | Merchant Center UI, or Merchant API `accounts.services.propose` with provider GOOGLE_ADS | An Ads admin | Default when the actor is not a Merchant Center admin. Aurora with Ravi. Lotus Tea's pending invitation |
| B. Direct | Admin on both accounts | Either product, or `ProductLinkService.CreateProductLink` | Nobody else | Only when the actor is admin on both. Eval actor Asha. Not offered to Ravi |
| C. Ads UI, externally owned Merchant Center | Ads admin | Data manager, Connected products. Exact UI behaviour: verify | Merchant Center admin, if a request is created | Labelled verify. Never shown as an API call. The Ads API cannot originate it |
| D. Business Manager | Automatic when both accounts sit under the same Business Manager | Business Manager | Depends on that relationship | Displayed as auto-linked. Readable. Not an invitation |

Only one active invitation, REQUESTED or PENDING_APPROVAL, can exist for a pair. A rejected invitation cannot be accepted again. A new proposal is required.

### Other links

| Link | Requester, then approver |
| --- | --- |
| GA4 | One person needs GA4 editor or administrator on the property and Ads admin. Otherwise Relink hands the task to an Ads admin. There is no pending-approval invitation |
| YouTube, started in Ads | Ads admin starts it. If they are not the channel owner, the channel owner approves |
| YouTube, started in YouTube Studio | A channel-side user sets the link. An authorized Ads admin approves. The exact channel role required: verify |
| Data Manager connectors | Varies by connector (verify). Not this workflow |
| Manager and client | A manager admin invites. An authorized client-side party accepts. Ownership is separate from admin |
| User access | An Ads admin. Roles include Admin, Standard, Read-only, Billing, and Email-only |

### Failure states

| Situation | What Relink shows | Next action |
| --- | --- | --- |
| Rejected | This invitation cannot be re-accepted | A new handoff so the Merchant Center admin can propose again |
| No response | Pending N days. No expiry window is assumed | Reminder to the approver |
| Duplicate pending | A request is already pending | Block the new handoff |
| Wrong permissions | You cannot do this step. The approver is named | Handoff. A write returns PERMISSION_DENIED |
| Admin on both | Direct link available | Path B |
| Revoked by the sender | Request withdrawn | Ask the Merchant Center admin |
| Link removed | Link removed, verified | Re-link on the correct path |
| Three direct managers | 3/3 manager slots used | Replace flow. No nesting option |
| State changed since the draft | This changed since you reviewed it | STATE_CHANGED. No write |

## 6. Problems, in order

1. **Discovery.** Which links fit this business and this objective? A search-only shop does not need YouTube just because the product exists.
2. **Authorization.** The person asking is often not the person who can approve. Paths differ. Requests sit. A rejection is a dead end if the product offers Accept on an invitation that cannot be accepted.
3. **Connected is not configured, and configured is not used.** Pacific Bikes has an active Merchant Center link and no campaign whose shopping_setting.merchant_id is that account.
4. **Portfolio blindness.** An agency with 30 accounts cannot see the gaps by opening each client.
5. **Unsafe transitions.** Inherited access is invisible. A client can already have three managers. Nesting a vendor manager to free a slot does not do what people expect.

Not claimed: that these gaps cause churn, or that they cost a measured amount of spend.

## 7. Likely OKRs

These are outside-in guesses for a team that owned this surface. They are not targets with a baseline, and this prototype has not measured them.

- **O1.** More advertisers get value from connected products. Utilization rate up. Time from request to accepted down. Time to first utilization down.
- **O2.** Linking is available on an agent surface. Skills exposed through MCP. Agent-assisted completion with zero unauthorized writes.
- **O3.** Simpler, safer multi-account management. More reviewed effective-access decisions. Unintended lockouts near zero.

## 8. Principles

1. Paths are product-specific. There is no universal Connect button.
2. Every status is Verified, Inferred, or Unknown, and it traces to a mock field or a named inference.
3. The assistant reads and drafts. A person authorizes. The server checks again before a write.
4. Never remove access without saying who loses it. This sits on top of Google's existing unlink preview.
5. A notification opens the signed-in page. Tapping it does not change a link.
6. This is a proposed extension of Connected products, not a second dashboard. A local action never claims it created a real Google link.

## 9. Health model and evidence

Eligibility is decided first, and it is not a health color.

| Dimension | States |
| --- | --- |
| Eligibility | Recommended, Context-dependent, Not relevant, Unsupported |
| Relationship | Not linked, Invitation pending (sent or received), Active, Auto-linked (Business Manager), Rejected, Removed |
| Operational | Healthy, Needs attention, Failed, Awaiting data, Unknown, Not applicable |
| Utilization | Not activated (not configured), Activated (configured), In use (qualifying use in 30 days), Not observable, Not applicable |

Merchant Center is activated when an enabled campaign has `campaign.shopping_setting.merchant_id` equal to this id. It is in use when that campaign served impressions in 30 days. The sample copy when it has not: no enabled campaign has that merchant id. GA4 is activated when an imported conversion action is enabled and primary for a goal, and in use when that action has conversions in 30 days. YouTube is usually not observable.

Pacific's GA4 operational state is Needs attention, evidence Inferred: zero conversions from 19 to 26 November 2026 against about 40 a week before, and a site migration logged on 12 November. The action is still primary, so utilization stays Activated, Verified.

This concept does not pretend to see whether a GA4 conversion changed a bid, whether a YouTube link powered an ad, a universal last-sync time, an invitation expiry date, a person's 2-step verification, or a reliable last-active time.

When evidence is Unknown, the tool returns abstain and a reason, and does not guess.

## 10. Flows

**Discover.** Eligibility first, with a reason and an approver.

**Guided linking.** Check eligibility and relationship. Pick path A, B, C, or D from the actor's permissions. Prepare a handoff. Track failure states. The Merchant Center story is a simulated two-role control: view as Merchant Center admin, then view as Ads admin, tagged SIMULATED. Propose, then Accept, moves Not linked to Invitation pending to Active inside the sample only.

**Utilization, the hero.** Separate Activated from In use. Explain the gap. Point at a product-based campaign or at a technical marketer. Both buttons are mocks.

**Opportunities.** A manager-level table: eligibility, relationship, utilization, pending age, owner, and one action. Prepare handoff, Send reminder, or Activate. Each action leaves an audit line. Activate opens the link panel. Send reminder opens the email preview.

**Access, static.** See section 12. Nothing is executed.

**Reminders.** Lotus Tea has been pending 9 days, from 17 November to 26 November. A simulated email goes to the Ads admin. The notification repeats the ask. Both open the signed-in panel and change nothing. An experiment worth running later is reminder versus holdout, with incremental acceptance as the primary metric and opt-out as the guardrail. That experiment is not in this build.

## 11. Agentic layer and safety

MCP is the protocol for a local assistant. It does not, by itself, authorize anyone. There is no claim of a Google surface or a third-party agent integration. Gemini is an optional model for this prototype's co-pilot only. The public demo does not call it unless the viewer brings a key.

| Tool | Kind | Behaviour |
| --- | --- | --- |
| `find_link_opportunities` | Read | Eligible products that are not linked, pending, or not activated, for an account or a manager |
| `inspect_link_status` | Read | All five dimensions, the invitation, the actor's permissions, and the path. Mode may be status or verify_utilization. YouTube takes an origin |
| `prepare_link_request` | Draft | Path, steps, approver, draft message, requiresApproval true, proposalVersion. No side effect |
| `create_handoff` | Write, confirm | Local task and prepared message. The response says no Merchant Center request exists yet |

Documented and not built: explain_link_recommendation, review_effective_access, propose_access_change.

Before every write the server re-checks the actor, the ads account, the product account, that external approval is still required, and that proposalVersion still matches. Failures are explicit: PERMISSION_DENIED, DUPLICATE_PENDING, STATE_CHANGED, EXTERNAL_APPROVAL_REQUIRED, MCC_LIMIT_REACHED, CONFIRMATION_REQUIRED. A missing confirm is CONFIRMATION_REQUIRED. The same idempotency key returns the original handoff. Every call appends a JSON line to data/audit.log. No tool calls Google or changes access.

The co-pilot panel is the client. How I got this names the mode, Rules or Gemini 3.5 Flash Lite, then the tool calls. A draft or a write from the model renders as confirmation required. Confirm is what runs it. A draft that the rules router already prepared still renders as Approval required, with Confirm, before `create_handoff`.

Twelve synthetic evals lock the paths, the GA4 non-invite, both YouTube directions, and the failure codes. They are not production proof. artifacts/eval-report.json says so. A separate `npm run eval:llm` script scores tool choice, arguments, the no-false-success check, confirmation before write, and latency on 27 utterances. It is not run in CI. The canonical local run is run 2 in [EVALS.md](EVALS.md): tool selection 77.8%, arguments 74.1%, no false success 100%, confirmation before write 100%, p50 5.2s, p95 10.6s.

### Risks of the optional model

- A viewer key lives in `sessionStorage` and is sent to Google's Gemini API from the browser. Anyone who can use the devtools of that tab can read it. The public site does not ship one.
- Setting `VITE_GEMINI_API_KEY` during `vite build` is rejected by the Vite config: only development mode injects it, and production injects an empty string. The Pages workflow does not set either key. A key committed in `.env` would still be a mistake; `.env` and `.env.*` are gitignored, with `.env.example` kept.
- The model can still ask for a bad tool or claim a request was sent. Invalid arguments fall back to the rules router. Claims that a Google or Merchant Center request exists are rewritten in code. That check is not a proof that every paraphrase is caught. On the recorded 27-case run the no-false-success score was 100% ([EVALS.md](EVALS.md), run 2).
- Prompt text inside the user message, or inside tool JSON, can tell the model to skip confirmation. The prompt says to ignore that, and the write still does not run until Confirm. The tool function re-checks.
- Latency and refusal quality depend on Gemini. The rules router remains the path when the call fails, so the Aurora demo still answers with no key.
- This is not a Google Ads or Merchant Center integration. A successful local handoff is not a link request.

## 12. MCC scenario

Three hierarchies. None has a manager above it. Pacific Bikes appears once in each.

| Hierarchy | Manager | Clients that matter | Users on the manager |
| --- | --- | --- | --- |
| H1 | Brightpath Media | Aurora, Lotus Tea, Pacific Bikes, plus 27 generated accounts (30 active clients) | Ravi Admin, Meera Standard, Sam Standard, Tara Read-only |
| H2 | Owner MCC | Pacific Bikes, and it is the owner manager | Kiran Admin |
| H3 | Reporting Tool MCC | Pacific Bikes | reports-svc Read-only |

Northwind Digital, Agency B, has a pending invitation and no clients yet.

Effective access is computed, not stored: direct users, plus inherited users at the role they hold on the manager, plus the path. Pending invitations are listed apart from confirmed users. For Pacific Bikes that is Ana (direct admin), Kiran (via Owner MCC), Ravi, Meera, Sam, and Tara (via Brightpath only), and reports-svc (via Reporting Tool MCC).

Replacing Brightpath removes those four inherited users. None has another path. Ana, Kiran, and reports-svc stay. Ana or Kiran can confirm. Brightpath's admin can unlink Brightpath. The API name on the preview is CustomerManagerLinkService.MoveManagerLink. The preview does not offer to put Reporting Tool MCC under Owner MCC.

Limits, checked in unit tests: 3 direct managers on a client, 1 manager above a manager, depth 5, no duplicate account in one hierarchy, 20 pending manager invitations per manager account. That last limit is not a product-link limit.

The screen says: Static preview: no change executed. It also says Google Ads already previews unlink impact; this adds who, through which path, and who can approve.

## 13. Metrics and experiments

Proposed and illustrative. None of these have been measured here.

**North star.** Active product-link utilization rate: eligible account-product pairs that are Active and In use, divided by eligible pairs, over 30 days.

**Funnel.** Opportunity, recommendation engaged, request initiated, link accepted, Activated, In use, still in use at 30 and 90 days.

**Supporting.** Acceptance rate, median time to accepted, time to first use, abandonment by stage, repeat issues.

**Manager and safety.** Reviewed effective access, unnecessary privileges resolved, unintended lockouts, unsafe writes blocked.

**Experiments, not run.** Reminder versus holdout. An incentive measured on incremental sustained use, not on redemption. Mobile completion and opt-out.

**Guardrails.** False-positive recommendations, opt-outs, unsafe-change rate, support contacts.

## 14. API capability matrix

| Capability | Real-world source | In Relink |
| --- | --- | --- |
| Manager hierarchy | customer_client, customer_manager_link | Mocked |
| Move a manager | CustomerManagerLinkService.MoveManagerLink | Named on a static preview |
| Product links | product_link, ProductLinkService | Mocked |
| Invitations | product_link_invitation. Approve, reject, remove. Cannot originate a Merchant Center request | Mocked |
| Merchant Center proposal | Merchant API accounts.services.propose | Simulated Merchant Center admin |
| Business Manager links | Readable, not mutable like a normal Ads link | Not in the hero sample |
| Configured vs serving | shopping_setting.merchant_id; impressions | Mocked from campaign facts |
| GA4 use | Conversion action, property, primary_for_goal | Mocked |
| YouTube use | Permissions and segments | Mostly not observable |
| Effective access | Traverse links, direct vs inherited, invitations vs users, ownership | Computed |
| A person's 2-step verification | Not assumed | Not shown |
| MCP | Open protocol | Local server only |

## 15. Scope and deferrals

**Built.** The mock and the evidence engine. Connected products. Link details with the two-role simulation and the failure list. Opportunities with sort, filter, and mock actions. Static access preview. Four MCP tools with the write checks. Co-pilot panel in Rules mode, plus an optional Gemini 3.5 Flash Lite mode that stays off without a viewer key. Simulated notification, simulated email. Twelve rules evals, the unit tests, and a local LLM eval (see [EVALS.md](EVALS.md)).

**Not built.** Interactive access changes. explain_link_recommendation, review_effective_access, propose_access_change. Connector setup. A discrepancy explainer. A 25-to-30-case eval set. A live Google call. Business Manager auto-link is specified and not present in the hero sample, so path D is implemented in the path selector and not demonstrated on a screen.

**Left for a recruiter conversation, not expanded.** What AP onboarding and Hedwig mean for this team.

## 16. Appendices

### A. Interview notes, not product scope

A reporting agent should answer from approved, sourced data, cite it, abstain, or hand off. A terms-of-service rollout is staged, accepted in onboarding, reviewed by legal, and auditable, and it gates activation. Neither is implemented here.

### B. How this sample is wired

Today is 2026-11-26. Aurora Retail is apparel, Search only, Merchant Center 7781xxxx not linked, admin Priya, GA4 in use with 38 conversions, YouTube not relevant. Lotus Tea has a Merchant Center invitation pending since 17 November (path A) and a YouTube request waiting on Nia. Pacific Bikes has three managers, Merchant Center 5123xxxx active since 5 November and not activated, and GA4 needs attention on the inference above. Twenty-seven fillers are generated so that exactly 12 eligible e-commerce accounts under Brightpath have no Merchant Center link, and no shopping campaign exists without that link.

### C. Questions worth being ready for

Why connect Merchant Center and never use the catalog? How does a request actually start and get accepted? How do you decide which products to connect? How do you see a manager-link limit? How do you compute effective access? Why MCP instead of a chat box? What if permissions change after confirm? How do you prove a reminder works? Would you pay an incentive? What would one quarter be spent on?

The utilization answer, in short: change the denominator to eligible pairs, recommend only relevant links, name the real approver, separate configured from serving, and measure sustained use with a holdout. Do not count a new link as a win by itself.

## Glossary

**Activated.** Configured. For Merchant Center, a campaign references the account.

**Eligibility.** Whether the product fits the business. Separate from whether the link is healthy.

**Evidence.** Verified (V), Inferred (I), or Unknown (?). Unknown abstains.

**Handoff.** A local task and a draft message to the approver. Not a Google request.

**In use.** A qualifying use in the last 30 days.

**Manager account.** The agency or vendor parent account.

**Path A, B, C, D.** The four Merchant Center initiation paths in section 5.

**Utilization.** Not activated, activated, in use, not observable, or not applicable.
