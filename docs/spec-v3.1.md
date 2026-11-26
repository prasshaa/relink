# Relink v3.1: frozen spec (post sign-off)

**Status:** ChatGPT's final review returned GO WITH FIXES. All 7 must-fixes are applied here, plus the cheap nice-to-haves. Strategy is frozen; build starts now.
**Positioning:** Relink is an independent concept: a **proposed extension of Google Ads Data Manager → Connected products**. It is not a Google product, not integrated with Google systems, and runs on simulated data. Nothing here implies these screens or capabilities exist in Google Ads today.
**Target role:** Google "Product Manager, Ads Customer Lifecycle" (Bengaluru, job 128741187606454982).
**Changes from v3:** see the changelog at the end.

---

## 0. Thesis

**Help advertisers and agencies discover, connect and actually use the right Google Ads product links.**

Lifecycle: **Eligibility → Discovery → Request → Authorization → Activation → Utilization**.

- An agentic layer runs through every step.
- An MCC/security layer makes it safe at portfolio scale.
- **Split:** 50% linking and utilization; 30% agentic, woven through the flows; 20% MCC and security. This is portfolio emphasis, not a claim about Google's staffing.

**Problem statement (hypothesis):** advertisers and agencies connect Google Ads with Merchant Center, YouTube, GA4 and Data Manager sources to unlock campaign capabilities and data flows. Friction can arise at four points:
- finding the right connections;
- completing multi-party authorization;
- following product-specific setup paths;
- getting from "connected" to "configured" to "actually used".

That friction compounds across accounts and stakeholders.

**Not claimed:**
- that Google lacks these tools. Connected products, conversion diagnostics, Access and security, and Google's own manager-unlink impact preview all exist;
- that link problems cause churn or lost spend.

**Three workflows, kept distinct throughout:**
1. **Product linking:** an account-to-account relationship (Ads ↔ MC, YouTube, GA4).
2. **Data Manager connector setup:** configuring a data source or destination, such as a CRM or offline import.
3. **Data ingestion and downstream utilization:** whether data arrives and is used by campaigns, goals or audiences.

Relink's hero flow covers 1 → 3 for Merchant Center. Workflow 2 is referenced, not built.

---

## 1. User research

The method is unchanged from v3: domain/API audit, a walkthrough of existing journeys, a community scan, and an evidence table. With the **one-day** scope, research is limited to:

- **Hypotheses (not findings):**

  | # | Hypothesis | What would falsify it |
  |---|---|---|
  | H1 | Requesters often don't know who the approver is | Users consistently know and reach the approver |
  | H2 | Requests stall in "pending" without a follow-up | They resolve quickly without one |
  | H3 | "Connected" is mistaken for "in use" | Linked products are almost always activated soon after |
  | H4 | Agencies lack a portfolio view of link gaps | They already track it reliably |
  | H5 | Agency switches are blocked or risky because of manager limits and unclear inherited access | Switches are routine |
  | H6 | Users accept AI that prepares, but doesn't execute, link and access actions | They reject AI even with approval |

- **2–3 quick usability tests on the prototype (she runs them tomorrow).**
  - Tasks:
    1. "Find which client needs Merchant Center action first."
    2. "Get Aurora linked to Merchant Center. Who has to do what?"
    3. "What happens if Pacific Bikes switches agency?"
  - Record task success, confusion points and quotes.
  - **Results: [PLACEHOLDER: participant 1] [PLACEHOLDER: participant 2] [PLACEHOLDER: participant 3]. Nothing is invented.** These are directional checks, not validation.

---

## 2. Personas (unchanged)

**Core personas:**
1. **Independent advertiser (SMB e-commerce).** "Get the right products connected and working without becoming a setup expert."
2. **Agency account manager (20–50 clients under an MCC).** "See which clients have link gaps or stalled requests, and fix them first."
3. **Enterprise Ads Operations Lead.** "Govern ownership, integrations and access across teams and agencies."

**Supporting actors:**
- **Product account admin / approver:** owns MC, YouTube or GA4.
- **Technical marketer / developer:** feeds, tags, data sources.

---

## 3. Permission and initiation matrix

### 3.1 Merchant Center ↔ Google Ads: four initiation paths

| Path | Who initiates | UI | API | Approval | Relink treatment |
|---|---|---|---|---|---|
| **A. MC-originated invitation** | MC admin | Merchant Center account settings → linked accounts | **Merchant API `accounts.services.propose`** (provider `GOOGLE_ADS`) | An authorized Google Ads admin accepts (Ads UI, or Google Ads API `ProductLinkInvitationService.UpdateProductLinkInvitation`) | **Default path** when the requester isn't an MC admin (Aurora, Lotus Tea) |
| **B. Direct link (admin on both)** | A user who is admin on both accounts | Either product's UI | Google Ads API **`ProductLinkService.CreateProductLink`** (`merchant_center_id`), or Merchant API `propose` | None separate | Offered only when the actor is admin on both |
| **C. Google Ads UI → externally owned MC** | Google Ads admin | Data Manager → Connected products → Merchant Center (exact UI behaviour: **verify**) | **Not available.** The Google Ads API can't originate MC link requests | MC admin, where a request is created | Shown as "Request from Google Ads UI"; never as an API action |
| **D. Business Manager** | Automatic when both accounts sit under the same Business Manager | Business Manager | **Readable** via `product_link`; **not mutable** via the Google Ads API like an ordinary link | Depends on the BM relationship and ownership | Displayed as "Auto-linked (Business Manager)", never as an invitation |

**API rules (verified, Google Ads API docs):**
- Google Ads API can **approve, reject, remove and report** MC links and invitations.
- It **cannot originate** new MC requests.
- Only one active invitation (`REQUESTED` or `PENDING_APPROVAL`) can exist per Ads–MC pair.
- A rejected invitation can't be re-accepted; a new proposal is needed.

### 3.2 Other links

| Link | Requester → approver |
|---|---|
| **GA4 ↔ Ads** | One user needs **GA4 Editor or Administrator on the property AND Google Ads administrative access**. Otherwise Relink **routes the task to an authorized administrator** (handoff). There is no generic pending-approval invitation. (Analytics Help 9379420; verified.) |
| **YouTube ↔ Ads: from Google Ads** | The requester needs **Ads administrative access** (Data Manager → Connected products → YouTube). If the requester is recognised as channel owner, the link is created immediately. Otherwise the **channel owner** approves, via email or a YouTube Studio notification. |
| **YouTube ↔ Ads: from YouTube Studio** | A channel-side user sets the link and permissions (the exact channel role required: **verify**). An **authorized Google Ads administrator** approves in Data Manager (YouTube → Received → Approve). (Ads Help 3063482; verified.) Channel permissions can enable organic video metrics and channel-interaction segments. |
| **Data Manager connectors** | Varies by connector (**verify**). This is a different workflow from product linking. |
| **Manager ↔ client** | A manager admin sends the invitation; an authorized client-side party accepts (see §6.5 for ownership). |
| **User access** | Google Ads admin. Roles: Admin, Standard, Read-only, Billing, Email-only. |

### 3.3 Failure-state matrix (invitations and links)

| Situation | Detected by | Relink shows | Next action |
|---|---|---|---|
| Invitation **rejected** | Invitation status `REJECTED` | "Rejected by the Ads admin on {date}. This invitation can't be re-accepted." | Prepare a new handoff to the MC admin to re-propose |
| Invitation **expired / no response** | Age of a pending invitation (**expiry rules unverified; no fixed window assumed**) | "Pending {n} days" plus a reminder | Reminder to the approver; if it disappears, offer a new handoff |
| **Duplicate** pending invitation | An existing `REQUESTED` / `PENDING_APPROVAL` for the pair | "A request is already pending" | Block the new handoff; show the existing one |
| **Wrong permissions** | Actor lacks Ads admin or MC admin | "You can't do this step. Approver: {name}" | Handoff to the approver |
| Admin on both | (API equivalent: `NO_INVITATION_REQUIRED`) | "Direct link available" | Path B |
| Invitation **revoked** by sender | Invitation removed | "Request withdrawn by MC admin" | Ask the MC admin |
| Link **removed** | `product_link` gone or removed | "Link removed on {date} (Verified)" | Re-link via the correct path |
| **Manager-link limit** reached | 3 direct managers | "3/3 manager slots used" | Replace flow (§6.5) |
| **State changed** since the proposal | Server re-check | "This changed since you reviewed it" | Re-review; no write |

---

## 4. Problems (prioritised)

1. **Discovery:** which links fit this business and objective?
2. **Authorization friction:** the requester isn't the approver, paths differ by product, requests stall, and rejections dead-end.
3. **Connected ≠ configured ≠ used.**
4. **Portfolio blindness** across MCC clients.
5. **Unsafe transitions:** inherited access isn't obvious, manager-link limits block naive switches, and removal consequences go unexplained.

## 5. Likely team OKRs (outside-in hypothesis)

- **O1: More advertisers get value from connected products.**
  - Utilization rate up.
  - Request-to-accepted time down.
  - Time to first utilization down.
- **O2: Linking capabilities are available on agentic surfaces.**
  - Skills exposed via MCP.
  - Agent-assisted completion with zero unauthorized writes.
- **O3: Simpler, safer multi-account management.**
  - Reviewed effective access up.
  - Unintended lockouts near zero.

---

## 6. Solution

### 6.1 Principles
1. Product-specific paths; no universal "Connect" button.
2. Every status carries **Verified**, **Inferred** or **Unknown**, and traces to a mock field or a stated inference.
3. AI reads and drafts. A human authorizes, and **the server re-checks** before any write.
4. Never remove access without explaining the effective consequence. This is contextual on top of Google's existing unlink preview.
5. A notification opens an authenticated flow; tapping it never makes a sensitive change.
6. Relink is a proposed extension of Connected products, never a rival dashboard. It never claims a local action created a real Google link.

### 6.2 Health model

| Dimension | States |
|---|---|
| **Eligibility** (separate, evaluated first) | Recommended · Context-dependent · Not relevant · Unsupported |
| **Relationship** | Not linked · Invitation pending (sent / received) · Active · Auto-linked (Business Manager) · Rejected · Removed |
| **Operational** | Healthy · Needs attention · Failed · Awaiting data · Unknown · Not applicable |
| **Utilization** | Not activated · Activated · In use · Not observable · Not applicable |
| **Impact** (derived, ranked) | Opportunity, risk, urgency |

**Utilization definitions:**
- **Not activated:** the capability isn't configured.
- **Activated:** setup is complete, meaning **configured**.
- **In use:** a qualifying product-specific usage event was observed in the last 30 days, meaning **serving or used**.
- **Not observable:** not enough evidence either way.

**Product-specific evidence:**

| Product | Activated (configured) | In use (serving / used) |
|---|---|---|
| **Merchant Center** | An enabled campaign has `campaign.shopping_setting.merchant_id` = this MC ID (Verified via API) | That campaign served product ads in the last 30 days (impressions on a shopping performance report; **verify**). Configured ≠ serving. Copy reads: "No eligible campaign references this Merchant Center account." |
| **GA4** | A GA4-imported conversion action exists and is enabled, with its property ID, and is included in a biddable goal (`primary_for_goal`, customer/campaign conversion goals, custom goals) | Conversions recorded on that action in the last 30 days **and** the goal is biddable for active campaigns. Import alone doesn't prove it's used for bidding. |
| **YouTube** | Link active, with channel permissions granted (view metrics, channel-interaction segments) | Channel-interaction segments used in a campaign, or channel metrics used. **Usually Not observable**: no video campaign counts as proof. |
| **Data Manager connector** | Connection configured with a destination | Data ingested and used by the destination (**mostly Not observable**) |

**Signals not observable through public APIs (assumed; verify):**
- whether a GA4 conversion actually influenced bidding;
- whether the YouTube link specifically powered an ad or audience;
- a universal last-sync or next-sync timestamp for product links;
- an expiry date for product-link invitations;
- individual users' 2SV status (only manager security-policy status is visible);
- user "last active" times reliable enough to call someone inactive;
- feed-level product serving attributable to a specific link outside shopping reports.

### 6.3 Flows

**F1 (P0): Discover.** Eligibility first. Each product gets a reason and its owner/approver.

**F2 (P0): Guided linking and multi-party authorization.**
1. Check eligibility.
2. Check relationship state.
3. Pick the correct initiation path from §3.1, given the actor's permissions on both sides.
4. Prepare the path or a **handoff**.
5. Track the invitation state, including the §3.3 failure states.
6. Confirm.
7. Hand off to activation.

The Merchant Center authorization is an **interactive simulation of both admin roles**: the MC admin proposes, then the Ads admin accepts. It is labelled "Simulated".

**F3 (P0, HERO): Utilization and proactive health.**
1. Check Activated vs In use with the evidence above.
2. Explain the gap.
3. Route to activation or to the technical marketer.
4. Re-verify.

**F4 (P1): MCC opportunities.** A table of eligibility, relationship, utilization, pending age, recommended action and owner.

**F5 (P1, static): Access review and constraint-aware agency switch.** See §6.5.

**Lifecycle messaging:**
- After N pending days (mock), a reminder email goes to the approver and a status update to the requester.
- Both deep-link to the authenticated page.
- **Experiment:** reminder vs holdout. Primary metric: incremental acceptance rate and time to accept. Guardrail: opt-out rate.

### 6.4 Agentic layer

A **local, simulated MCP server** exposes Product Linking skills to an assistant client (in-app co-pilot). MCP is the protocol; it provides **no authorization guarantees by itself**. No integration with Gemini, Google surfaces or third-party agents is claimed.

**Built now (3 tools):**

| Tool | Type | Behaviour |
|---|---|---|
| `find_link_opportunities` | Read | Eligible products not linked or not used, per account or MCC, with evidence labels |
| `inspect_link_status` (incl. `verify_link_utilization` mode) | Read | Eligibility, relationship, invitation, operational and utilization state, plus the actor's permissions and the correct path |
| `prepare_link_request` → `create_handoff` | Draft → **Write [confirm]** | Prepares the path (A/B/C) or a handoff. `create_handoff` creates a **local prototype task and prepared message to the approver**. It **never** claims a real Google link or MC request was created. |

**Documented, not built:** `explain_link_recommendation`, `review_effective_access`, `propose_access_change` (draft-only).

**Write-path safety (`create_handoff` and any future write):**
- **Server-side re-check** before the write:
  - the actor;
  - the Google Ads account;
  - the product account;
  - the actor's authorization;
  - whether external approval is still required;
  - whether the state changed since the proposal (version or etag).

  A confirm click is not a permission check.
- **Idempotency key.** A duplicate confirm returns the existing handoff.
- **Audit log entry** for every call (actor, tool, inputs, decision, result).
- **Explicit failure response** (`PERMISSION_DENIED`, `DUPLICATE_PENDING`, `STATE_CHANGED`, `EXTERNAL_APPROVAL_REQUIRED`, `MCC_LIMIT_REACHED`); never a silent success.
- **Abstains** when evidence is Unknown.

**60-second demo (4 beats):**
1. **0–12 s, portfolio intelligence.** "Find clients that could benefit from Merchant Center." Three accounts appear with evidence-labelled states:
   - Aurora: not linked (Verified);
   - Lotus Tea: invitation pending for 9 days (Verified);
   - Pacific Bikes: active, not activated (Verified: no campaign references the MC ID).
2. **12–30 s, focus on Aurora.** "Prepare the Merchant Center linking handoff." The agent explains:
   - Ravi is an Ads admin on Aurora (inherited via Brightpath) but not an MC admin, so no direct link (path B) is possible;
   - Path A applies: Aurora's MC admin (Priya) proposes from Merchant Center, and an Ads admin (Dev, or Ravi) accepts. Path C, a request from the Ads UI, is noted as "verify".

   The human confirms, and `create_handoff` creates a local task with a prepared message to Priya.
3. **30–45 s, external approval.** The status reads "Handoff created. **No Merchant Center request exists yet.** Waiting on Priya (MC admin)."
4. **45–60 s, follow-through (SIMULATED).** A "Simulate approval" control (clearly labelled) plays Priya proposing and Dev accepting. The link becomes Active, and the next utilization step appears: "No campaign references this MC account; set up a product-based campaign." The narration states that this final state is simulated.

Lotus Tea's reminder and Pacific Bikes' utilization gap are supplementary examples.

**Mobile (mocked):** a notification reads "Lotus Tea's Merchant Center invitation is still pending. Review the next step?" Tapping it opens the signed-in flow; nothing changes on tap.

**Evals (10–12 cases):**
1. correct path for Aurora (A, because Ravi isn't an MC admin);
2. direct path when admin on both (B);
3. GA4 without Ads admin → route to admin, no pending invite;
4. YouTube approver by direction;
5. wrong permissions → abstain/handoff;
6. duplicate pending invite → block;
7. rejected → new proposal needed;
8. Unknown evidence → abstain;
9. MCC limit reached → replace flow, no "add";
10. unauthorized write → `PERMISSION_DENIED`;
11. state changed since confirm → `STATE_CHANGED`;
12. idempotent repeat confirm.

Failures are shown and are not presented as production proof.

### 6.5 MCC scenario: Pacific Bikes (static preview)

**Three independent, non-overlapping hierarchies.** Each is top-level with no manager above it, and Pacific Bikes appears once in each.

| Hierarchy | Top manager | Clients (relevant) | Users (on the manager) |
|---|---|---|---|
| H1 | **Brightpath Media** (agency MCC) | Aurora, Lotus Tea, Pacific Bikes (+27 mock) | Ravi (Admin), Meera (Standard), Sam (Standard), Tara (Read-only) |
| H2 | **Owner MCC** (Pacific in-house) | Pacific Bikes only. **Owner MCC holds the ownership designation for Pacific Bikes**; a client has only one owner manager. | Kiran (Admin) |
| H3 | **Reporting Tool MCC** (vendor) | Pacific Bikes (+ other vendor clients) | reports-svc (Read-only) |

**All access paths to Pacific Bikes:**

| User | Path | Effective role |
|---|---|---|
| Ana | Direct user on Pacific Bikes | Admin |
| Kiran | Inherited via Owner MCC | Admin |
| Ravi, Meera, Sam, Tara | Inherited via Brightpath **only**: no direct access, and not users of Owner MCC or the Reporting Tool MCC | Admin / Standard / Standard / Read-only |
| reports-svc | Inherited via Reporting Tool MCC | Read-only |

Effective access is computed by traversing manager relationships (`customer_client`, `customer_manager_link`), resolving direct and inherited roles (with `login-customer-id` setting the hierarchy context), and accounting for pending invitations (`CustomerUserAccessInvitation`, handled separately from `CustomerUserAccess`) and ownership.

**Rights:**
- An **admin** of the manager or the client can unlink that relationship, in the circumstances Google documents.
- **Ownership** (Owner MCC) is required for critical operations: unlinking **other** managers from the owned client, and accepting or declining other manager-link requests on its behalf.

**Transition to Agency B (Northwind Digital MCC):**
1. Agency B sends a manager-link invitation. It is pending, and Pacific Bikes has 3/3 direct manager slots used.
2. Ana (client Admin) or Kiran (owner-manager Admin) reviews the existing relationships.
3. Relink evaluates which relationship can be replaced. Brightpath is the candidate; the Reporting Tool stays.
4. **Effective-access preview:** "Replacing Brightpath removes inherited access for Ravi, Meera, Sam and Tara. None has another path. Ana (direct Admin), Kiran (via Owner MCC) and reports-svc keep access. Authorized to confirm: Ana (client admin) or Kiran (owner); Brightpath's admin can also unlink itself."
5. The authorized party confirms. The API equivalent is `CustomerManagerLinkService.MoveManagerLink`, which replaces the old manager once the new manager's invitation is pending. The UI equivalent is to unlink Brightpath, then accept Agency B.
6. Agency B becomes active.

This is static and never executed. The option of nesting the Reporting Tool MCC under Owner MCC has been **removed**: nesting it doesn't free a slot safely. If its direct link remains, it creates a duplicate path in one hierarchy; if the link is removed, the tool's access isn't preserved, because inheritance flows down, not up.

**MCC limits (verified against Google Ads Help, 26 Nov 2026):**
- up to **3** direct managers per client;
- **1** manager directly above a manager account;
- **5** levels deep;
- no duplicate account in one hierarchy;
- **20 pending invitations per manager account.** This limit applies only to manager-account invitations, not to product-link invitations.

---

## 7. Metrics (proposed, illustrative)

**North star: Active Product-Link Utilization Rate.** Eligible account–product pairs that are Active and **In use**, divided by all eligible pairs, over a rolling 30 days.

**Funnel:** opportunity → recommendation engaged → request initiated → link accepted → **Activated** → **In use** → sustained at 30/90 days.

**Supporting metrics:**
- request acceptance rate;
- median time to accepted;
- time to first use;
- abandonment by stage;
- repeat-issue rate.

**MCC and security metrics:**
- reviewed effective access;
- unnecessary privileges resolved;
- unintended lockouts;
- unsafe writes blocked.

**Experiments:**
- **Reminder vs holdout.**
- **Incentive.** Measure incremental sustained use vs holdout, not redemption; weigh cost and gaming.
- **Mobile.** Completion rate and opt-out rate.

**Guardrails:**
- false-positive recommendation rate;
- opt-outs;
- unsafe-change rate;
- support contacts.

---

## 8. UI: proposed extension of Data Manager / Connected products

**Style:** Material, dense tables, side panels, "Needs attention" diagnostic cards, and no large chat UI. Every screen shows a persistent "Concept prototype, not a Google product" banner.

**S1: Connected products (interactive)**
```
Data manager > Connected products (proposed extension)  [Concept prototype, not a Google product]
Account: Pacific Bikes ▾   Filter: All | Needs attention | Pending | Recommended
Product       Eligibility   Relationship      Operational        Utilization            Next
Merchant Ctr  Recommended   Active ✓V         Healthy V          Not activated V         Activate ›
GA4           Recommended   Active ✓V         Needs attention ~I Activated V             Review ›
YouTube       Context-dep.  Not linked V      —                  —                       Why? ›
```

**S2: Link details and activation (list + side panel, interactive)**
```
Merchant Center 5123xxxx · linked 2026-11-05 · Approver: MC admin
Eligibility: Recommended | Relationship: Active V | Operational: Healthy V | Utilization: Not activated V
┌ What happened ─ Link accepted 2026-11-05 by Ana (Ads admin)
├ What's happening ─ No eligible campaign references this MC account (campaign.shopping_setting.merchant_id)
└ What can I do ─ [Set up product-based campaign] [Assign to technical marketer] [Evidence ▸]
```

**S3: MCC opportunities (interactive, mock actions)**
```
Brightpath Media · 30 accounts        [Ask co-pilot]
Account        Product  Eligibility  Relationship          Utilization      Pending  Owner  Action
Aurora Retail  MC       Recommended  Not linked V          —                —        Ravi   Prepare handoff
Lotus Tea      MC       Recommended  Invitation pending V  —                9 d      Meera  Send reminder
Pacific Bikes  MC       Recommended  Active V              Not activated V  —        Ravi   Activate
```

**S4: Access graph and agency switch (static preview)**
```
[Brightpath MCC]──┐   [Owner MCC ★owner]──┐   [Reporting Tool MCC]──┐
 Ravi A,Meera S,  │    Kiran A            │    reports-svc RO        │
 Sam S,Tara RO    └────────────► Pacific Bikes ◄─────────────────────┘  Direct: Ana (Admin)
Slots 3/3 · Agency B invitation pending
Preview "Replace Brightpath": −4 users (Ravi, Meera, Sam, Tara; no other path) · Ana, Kiran, reports-svc keep access
Can confirm: Ana (client admin) · Kiran (owner)   [Static preview: no change executed]
```

**S5: AI co-pilot (side panel) + mocked mobile notification + mocked reminder email**
```
Co-pilot panel                        │ 📱 "Lotus Tea's MC invitation is still pending. Review?" → signed-in flow
> Find clients that could benefit…    │ ✉ To: Lotus Tea Ads admin. "A Merchant Center link from Lotus Tea MC
3 accounts (evidence-labelled)        │   is waiting for your acceptance in Google Ads." [Review in Google Ads]
[Prepare handoff for Aurora] → Confirm│
Handoff created · No MC request exists yet · [Simulate approval]
```

---

## 9. Build plan: ONE day

| Block | Work |
|---|---|
| 1 | Rewrite the mock data model (Appendix D) and the evidence-label engine; remove the old v1 surfaces |
| 2 | S1 and S2 (interactive), including the Merchant Center two-role simulation and the failure states |
| 3 | S3 (interactive, mock actions), and S4 as a static preview |
| 4 | MCP server with the 3 tools and write-path safety; S5 co-pilot panel, mocked notification and email |
| 5 | 10–12 evals; tests; screenshots |
| 6 | PRD (10–12 pages, from this spec), short user guide (1–2 pages), README demo script, Loom script |

**Tomorrow:** 2–3 usability tests and results filled into the placeholders. **Deferred:** interactive access graph, the remaining 3 MCP tools, connector workflows, discrepancy explainer, a 25–30-case eval set.

**Open for the recruiter:** what "AP onboarding" and "Hedwig/email" mean for this team. Not expanded here.

---

## Appendix A: Carbon Reporting and Ads ToS (interview prep)
- **Carbon Reporting AI Agent:** answer only from policy-approved, sourced data; cite, abstain or hand off; read-only skill pattern.
- **Global Ads ToS rollouts:** staged regional rollout, acceptance in onboarding, legal review, auditable acceptance, ToS gates before activation.

## Appendix B: API capability matrix (real vs mocked)

| Capability | Real-world source | In Relink |
|---|---|---|
| Manager hierarchy | `customer_client`, `customer_manager_link` | Mocked |
| Manage manager links | `CustomerClientLinkService`, `CustomerManagerLinkService` incl. **`MoveManagerLink`** (replace a manager once the new invitation is pending) | Static preview |
| Product links | `product_link` (read); `ProductLinkService.CreateProductLink` / `RemoveProductLink` | Mocked |
| Product-link invitations | `product_link_invitation`; `ProductLinkInvitationService` (MC: approve, reject or remove only; **cannot originate**) | Mocked |
| MC-originated proposal | Merchant API `accounts.services.propose` | Simulated MC-admin role |
| Business Manager links | Readable; not mutable via the Ads API | Mocked attribute |
| MC configured vs serving | `campaign.shopping_setting.merchant_id` (configured); shopping performance impressions (serving; verify) | Mocked |
| GA4 utilization | GA4 conversion actions, property ID, `primary_for_goal`, conversion goals | Mocked |
| YouTube utilization | Link permissions; channel-interaction segments (verify) | Mostly Not observable |
| Effective access | Traverse manager links, resolve direct and inherited roles (`login-customer-id`), `CustomerUserAccess` vs `CustomerUserAccessInvitation`, ownership | Computed over mock graph |
| Individual 2SV | Not assumed; only the manager security policy | Policy only |
| MCP | Open protocol; local simulated server, distinct from production | Real (local) |

## Appendix C: MCC constraints
Verified (see §6.5). Ownership vs admin rights are per Google Ads Help; check the exact wording before quoting it in the PRD.

## Appendix D: Mock data (source of truth)

Today is 2026-11-26. Every screen status traces to these fields.

| | **Aurora Retail** | **Lotus Tea** | **Pacific Bikes** |
|---|---|---|---|
| Type / objective | Apparel e-commerce SMB; online sales | D2C tea; sales + brand video | Bike retailer; online sales + store visits |
| Managers | Brightpath | Brightpath | Brightpath, Owner MCC (**owner**), Reporting Tool MCC (3/3) |
| Direct users | Dev (Admin, owner-side approver) | Lin (Admin) | Ana (Admin) |
| Agency access (inherited role = role on Brightpath) | Ravi Admin, Meera/Sam Standard, Tara Read-only | same | same |
| Campaigns | Search only | Search; PMax planned | Search only; no campaign references the MC ID |
| MC | Account 7781xxxx exists; admin Priya; **Not linked** (V) | Invitation `PENDING_APPROVAL` since 2026-11-17, from MC (path A); awaiting an Ads admin, Lin or Ravi (V) | **Active** since 2026-11-05 (V); utilization **Not activated** (V: no `merchant_id` reference) |
| YouTube | Not relevant | Ads-originated request pending for the channel owner (V) | Context-dependent; not linked |
| GA4 | Active; purchase conversion imported, primary, 38 conversions in 30 days → **In use** (V) | Active; new property → **Awaiting data** | Active; purchase action primary; **Needs attention (Inferred)**: 0 conversions 2026-11-19 → 26 vs about 40 a week before; site migration logged 2026-11-12 |
| Evidence notes | — | — | MC "In use" is Not observable until a campaign exists |

---

## Changelog vs v3
1. **MC:** four initiation paths (A–D) with UI vs API, and failure states. The old submit tool was replaced by `create_handoff`. Aurora's demo no longer claims a request was submitted.
2. **GA4:** the pending-approval claim is removed; the task routes to an admin. **YouTube:** the approver now depends on the direction of the request.
3. **MCC:** three independent hierarchies, Owner MCC designated as owner, all access paths, ownership vs admin rights, and the 20-invite limit scoped to manager accounts. The Reporting Tool nesting option is removed. Limits are now verified.
4. **Health:** eligibility is separate; Activated (configured) vs In use (serving or used) is defined with product evidence; non-observable signals are listed.
5. **API:** adds `MoveManagerLink`, how inherited access is computed, Business Manager read-only, and the `CustomerUserAccess` / `CustomerUserAccessInvitation` split.
6. **Agentic:** 3 real tools; server-side re-check, idempotency, audit log and explicit failures; the 4-beat demo with simulated approval.
7. **Scope:** one-day build; research is hypotheses plus usability tests tomorrow, with placeholders. Also added: the interview-prep appendix (below) and the three-workflow distinction.

## Appendix E: Interview prep

**ChatGPT's 10 likely questions:**
1. Why would an advertiser connect Merchant Center but never use its catalogue?
2. How does a Merchant Center request actually get initiated and accepted?
3. How would you decide which products an advertiser should connect?
4. How do you identify an account that has reached its manager-link limit?
5. How do you calculate effective user access across an MCC hierarchy?
6. Why is MCP useful here instead of a normal chatbot?
7. What happens when a user approves an action but their permissions change before execution?
8. How would you prove reminders increase link acceptance?
9. Would you pay an incentive to increase product linking?
10. What would you prioritise if the team had only one quarter?

**Answer outline: "How would you improve link utilization without simply increasing the number of linked products?"**
1. **Change the denominator.** Measure eligible account–product pairs, not total links. A YouTube link for a search-only SMB isn't a win.
2. **Eligibility and relevance.** Recommend only links with a clear use case for the business model and objective, and suppress the rest.
3. **Authorization friction.** Name the real approver, pick the correct path, handle failure states, and use reminders, measured against a holdout.
4. **First-use activation.** The moment a link becomes Active, guide the user to the first configured use, for example a campaign that references the MC account.
5. **Usage verification.** Separate configured from serving; label evidence; say "Not observable" honestly.
6. **Sustained utilization.** Track usage at 30/90 days, add proactive health for operational breaks, and prioritise MCC portfolio views.
7. **Prove it.** The north star is the Active Product-Link Utilization Rate, with the funnel and incremental experiments. Incentives are tested for incrementality, not redemption.
