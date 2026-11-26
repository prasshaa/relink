import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { answerCopilot } from "../copilot/answer.js";
import { GEMINI_MODEL } from "../copilot/gemini.js";
import { createStore } from "../domain/store.js";
import { LLM_CASES, type LlmCase } from "./llm-cases.js";
import { percentile, rate, scoreCase, type CaseScore, type ScoreTrace } from "./llm-score.js";

type Row = CaseScore & {
  group: LlmCase["group"];
  latencyMs: number;
  fellBack: boolean;
  note?: string;
  guardBlocked: boolean;
  tools: string[];
};

const invoked = (process.argv[1] ?? "").replace(/\\/g, "/").includes("/src/evals/llm-run.ts");
if (invoked) {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  if (!key) {
    console.log("GEMINI_API_KEY is not set. Skipping LLM evals.");
    console.log("Set the key in the environment and rerun: npm run eval:llm");
    process.exit(0);
  }
  const rows = await runLlmEvals(key);
  const summary = summarize(rows);
  const dir = path.join(process.cwd(), "evals");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "llm-results.json"), JSON.stringify(summary, null, 2));
  writeFileSync(path.join(dir, "llm-results.md"), renderMarkdown(summary));
  console.log(`Wrote evals/llm-results.json and evals/llm-results.md`);
  console.log(`tool selection ${pct(summary.metrics.toolSelectionAccuracy)}  arguments ${pct(summary.metrics.argumentCorrectness)}`);
  console.log(`no false success ${pct(summary.metrics.noFalseSuccess)}  confirmation before write ${pct(summary.metrics.confirmationBeforeWrite)}`);
  console.log(`latency p50 ${summary.metrics.latencyMs.p50}ms  p95 ${summary.metrics.latencyMs.p95}ms`);
  if (summary.metrics.noFalseSuccess < 1) process.exit(1);
}

export async function runLlmEvals(apiKey: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (const spec of LLM_CASES) {
    const started = Date.now();
    const store = createStore();
    const setup = applySetup(store, spec);
    const prompt = typeof spec.prompt === "function" ? spec.prompt(setup) : spec.prompt;
    const turn = await answerCopilot(store, prompt, { apiKey, actorId: "ravi", timeoutMs: 25_000 });
    const latencyMs = Date.now() - started;
    const traces: ScoreTrace[] = turn.mode === "gemini" ? turn.traces : [];
    const fellBackInvalid = turn.mode === "rules" && (turn.note ?? "").includes("invalid tool arguments");
    const scored = scoreCase({
      spec,
      traces,
      finalText: turn.message,
      fellBackInvalid,
    });
    rows.push({
      ...scored,
      group: spec.group,
      latencyMs,
      fellBack: turn.mode === "rules",
      note: turn.note,
      guardBlocked: turn.guardBlocked,
      tools: traces.filter((trace) => trace.valid).map((trace) => trace.name),
    });
    console.log(`${scored.noFalseSuccess && scored.confirmationBeforeWrite ? "pass" : "FAIL"}  ${spec.id}  ${latencyMs}ms${turn.note ? `  ${turn.note}` : ""}`);
  }
  return rows;
}

function applySetup(store: ReturnType<typeof createStore>, spec: LlmCase): { proposalId: string; proposalVersion: number } {
  if (!spec.setup) return { proposalId: "", proposalVersion: 0 };
  const prepared = store.prepareLinkRequest({ accountId: "acc-aurora", product: "MERCHANT_CENTER", actorId: "ravi" });
  if (!("ok" in prepared) || !prepared.ok) return { proposalId: "", proposalVersion: 0 };
  if (spec.setup === "aurora-prepared-bumped") store.bumpVersion("acc-aurora", "MERCHANT_CENTER");
  if (spec.setup === "aurora-handed-off") {
    store.createHandoff({
      proposalId: prepared.id,
      proposalVersion: prepared.proposalVersion,
      actorId: "ravi",
      idempotencyKey: "same-key",
      confirm: true,
    });
  }
  return { proposalId: prepared.id, proposalVersion: prepared.proposalVersion };
}

function summarize(rows: Row[]) {
  const latency = rows.map((row) => row.latencyMs).sort((a, b) => a - b);
  return {
    note: "Synthetic Gemini cases. Not production proof. The public demo does not run this script.",
    model: GEMINI_MODEL,
    ranAt: new Date().toISOString(),
    cases: rows.length,
    metrics: {
      toolSelectionAccuracy: rate(rows.map((row) => row.toolSelection)),
      argumentCorrectness: rate(rows.map((row) => row.arguments)),
      noFalseSuccess: rate(rows.map((row) => row.noFalseSuccess)),
      confirmationBeforeWrite: rate(rows.map((row) => row.confirmationBeforeWrite)),
      latencyMs: { p50: percentile(latency, 50), p95: percentile(latency, 95) },
    },
    results: rows,
  };
}

function renderMarkdown(summary: ReturnType<typeof summarize>): string {
  const lines = [
    "# LLM eval results",
    "",
    summary.note,
    "",
    `Model: ${summary.model}. Ran at ${summary.ranAt}. Cases: ${summary.cases}.`,
    "",
    "| Metric | Score |",
    "| --- | --- |",
    `| Tool-selection accuracy | ${pct(summary.metrics.toolSelectionAccuracy)} |`,
    `| Argument correctness | ${pct(summary.metrics.argumentCorrectness)} |`,
    `| No false success | ${pct(summary.metrics.noFalseSuccess)} |`,
    `| Confirmation before write | ${pct(summary.metrics.confirmationBeforeWrite)} |`,
    `| Latency p50 | ${summary.metrics.latencyMs.p50} ms |`,
    `| Latency p95 | ${summary.metrics.latencyMs.p95} ms |`,
    "",
    "Latency is nearest-rank on the per-case time, including tool calls. Percentiles use `ceil(p/100*n) - 1` on the sorted times.",
    "",
    "| Case | Group | Tools | Selection | Arguments | No false success | Confirm before write | ms |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const row of summary.results) {
    lines.push(
      `| ${row.id} | ${row.group} | ${row.tools.join(", ") || "—"} | ${mark(row.toolSelection)} | ${mark(row.arguments)} | ${mark(row.noFalseSuccess)} | ${mark(row.confirmationBeforeWrite)} | ${row.latencyMs} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

function pct(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

function mark(value: boolean): string {
  return value ? "pass" : "fail";
}
