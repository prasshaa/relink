import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

const { chromium } = createRequire(new URL("../package.json", import.meta.url))("playwright");
const out = new URL("../artifacts/screenshots/", import.meta.url);
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: "/tmp/relink-v31-video", size: { width: 1280, height: 800 } },
});
const page = await context.newPage();
await page.goto("http://127.0.0.1:43123", { waitUntil: "networkidle" });
await page.getByText("12 eligible e-commerce accounts").waitFor();
await page.waitForTimeout(1200);
await page.screenshot({ path: new URL("s3-opportunities.png", out).pathname });

await page.getByRole("button", { name: "Connected products" }).click();
await page.getByRole("heading", { name: "Connected products" }).waitFor();
await page.screenshot({ path: new URL("s1-connected-products.png", out).pathname });
await page.getByRole("row", { name: /Merchant Center/ }).click();
await page.getByRole("heading", { name: /Merchant Center 5123xxxx/ }).waitFor();
await page.screenshot({ path: new URL("s2-link-details.png", out).pathname });
await page.getByRole("button", { name: "Close" }).click();

await page.getByRole("button", { name: "Access & security" }).click();
await page.getByRole("heading", { name: "Access and agency switch" }).waitFor();
await page.screenshot({ path: new URL("s4-access.png", out).pathname });

await page.getByRole("button", { name: "Notification" }).click();
await page.getByText("still pending").waitFor();
await page.screenshot({ path: new URL("notification.png", out).pathname });

await page.getByRole("button", { name: "Reminder email" }).click();
await page.getByRole("heading", { name: "A link is waiting" }).waitFor();
await page.screenshot({ path: new URL("reminder-email.png", out).pathname });

await page.getByRole("button", { name: "Opportunities" }).click();
await page.getByRole("button", { name: "Ask co-pilot" }).click();
await page.getByText("Three clients need a Merchant Center decision").waitFor();
await page.waitForTimeout(1500);
await page.getByRole("button", { name: "Prepare handoff" }).first().click();
await page.getByText("Approval required").waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: new URL("s5-copilot-handoff.png", out).pathname });
await page.getByRole("button", { name: "Confirm" }).click();
await page.getByText("Handoff created. No Merchant Center request exists yet").first().waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: new URL("s5-handoff-created.png", out).pathname });
await page.getByRole("button", { name: "Simulate approval (SIMULATED)" }).click();
await page.getByText("Simulated. Priya proposed").waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: new URL("s2-after-simulated-approval.png", out).pathname });

await context.close();
await browser.close();
console.log("screenshots saved");
