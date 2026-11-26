# Relink user guide

Relink is a concept prototype, not a Google product. The chip in the top bar says so. Every company is simulated. Nothing you click creates a real Merchant Center, GA4, YouTube, or manager link.

You are Ravi at Brightpath Media, an agency manager account with 30 clients. The sample date is 26 November 2026.

## Run it

```bash
npm install
npm run demo
```

Open http://127.0.0.1:43123. `npm test` and `npm run eval` need no key.

## Screens

The left rail is Overview, Campaigns, Connected products, Opportunities, Access and security, and Co-pilot. Overview and Campaigns only point you back here. The top bar is the account picker and a small chip: Concept, not a Google product.

**Opportunities** opens first. Three cards sit above the table: Aurora Retail is not linked, Lotus Tea has been waiting 9 days, and Pacific Bikes is linked but no Shopping campaign uses the catalogue. Those rows carry a Recommended chip. The other accounts stay behind "Show 11 other accounts." Status is a dot and a word: Linked, Pending, or Not linked. Evidence in the words Verified, Inferred, or Unknown is on Connected products. Add filter narrows the table.

**Connected products** is one client, chosen from the account picker. Click a row. A drawer covers the page. It says what happened, what is happening in plain language, and one main action. Propose only if nothing is linked. If Merchant Center is linked and unused, the main button is Set up product-based campaign. Technical field names sit under Evidence.

**Access and security** is a static picture of Pacific Bikes. Three managers already point at it. Replacing Brightpath would remove Ravi, Meera, Sam, and Tara. Ana, Kiran, and reports-svc would stay. The page does not move anyone.

**Notification** and **Reminder email** are fake and labelled SIMULATED. Opening them shows Lotus Tea and changes nothing.

The **co-pilot** is closed until you open it from the rail, Ask co-pilot, or Prepare handoff. On the public demo it is a rules checklist. Model mode calls Gemini 3.5 Flash Lite if you paste your own key for this tab; without a key it says Rules mode. The model id is `GEMINI_MODEL`. New API keys cannot call `gemini-2.5-flash` (the API returns 404), so the constant is the place to swap it. How I got this names that mode and lists the steps. Confirm saves a local handoff. The line "No Merchant Center request exists yet" is the point.

## Tasks

**See who needs Merchant Center.** On Opportunities, choose Ask co-pilot. The answer names Aurora, Lotus Tea, and Pacific Bikes.

**Prepare Aurora.** Choose Prepare handoff. The panel opens. Read that Priya has to propose and an Ads admin accepts. Confirm. Then Simulate approval. Priya proposes and Dev accepts inside the sample. Aurora's Merchant Center shows Linked, and the next gap is that no Shopping campaign uses it.

**Walk both roles without the co-pilot.** Open Aurora Merchant Center. View as Priya and choose Propose. View as Dev and choose Accept. Both are marked simulated. If an invitation is already pending, Propose is blocked. A rejected invitation cannot be accepted again.

**Remind Lotus Tea.** Send reminder. Read the email. Review in Google Ads opens the link and does not accept it.

**Check a switch.** Open Access. Read who would lose Brightpath. There is no control that nests the reporting manager under the owner manager.

## If the page is stale

Stop the demo and run `npm run demo` again. The sample reloads from the mock when the server starts.
