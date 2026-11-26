import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { answerCopilot } from "../copilot/answer.js";
import { createStore } from "../domain/store.js";
import { persistAudit } from "../node/audit-file.js";
import { TODAY } from "../domain/time.js";
import type { Product } from "../domain/types.js";
import { invokeTool } from "../tools/invoke.js";
import type { ToolName } from "../tools/schema.js";

const port = Number(process.env.PORT ?? 43123);
const dist = path.resolve("dist");
const store = createStore({ onAudit: persistAudit });

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await route(url, req, res);
      return;
    }
    await serveStatic(url.pathname, res);
  } catch (error) {
    send(res, 500, { ok: false, message: error instanceof Error ? error.message : "Server error" });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Relink console  http://127.0.0.1:${port}`);
  console.log(`Data            simulated catalog, as of ${TODAY}`);
});

async function route(url: URL, req: IncomingMessage, res: ServerResponse) {
  if (req.method === "GET" && url.pathname === "/api/health") {
    send(res, 200, { ok: true, source: "mock", asOf: TODAY, banner: "Concept prototype, not a Google product" });
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/state") {
    send(res, 200, store.view());
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/tool") {
    const body = await readBody(req);
    const name = String(body.name ?? "") as ToolName;
    const result = await invokeTool(store, name, (body.args ?? {}) as Record<string, unknown>);
    send(res, 200, { result, state: store.view() });
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/copilot") {
    const body = await readBody(req);
    const answer = await answerCopilot(store, String(body.utterance ?? ""), {
      apiKey: process.env.GEMINI_API_KEY,
      actorId: String(body.actorId ?? "ravi"),
    });
    send(res, 200, { ...answer, state: store.view() });
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/simulate") {
    const body = await readBody(req);
    const step = body.step === "propose" || body.step === "accept" ? body.step : "both";
    const payload = {
      accountId: String(body.accountId ?? ""),
      product: String(body.product ?? "MERCHANT_CENTER") as Product,
      actorId: String(body.actorId ?? "ravi"),
    };
    const result = step === "propose" ? store.simulatePropose(payload) : step === "accept" ? store.simulateAccept(payload) : store.simulateApproval(payload);
    send(res, result.ok ? 200 : 400, { result, state: store.view() });
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/reminder") {
    const body = await readBody(req);
    const result = store.sendReminder({
      accountId: String(body.accountId ?? "acc-lotus"),
      product: "MERCHANT_CENTER",
      actorId: String(body.actorId ?? "meera"),
    });
    send(res, 200, { result, state: store.view() });
    return;
  }
  send(res, 404, { ok: false, message: "No such API." });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 200_000) throw new Error("Request body is too large.");
    chunks.push(buffer);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

async function serveStatic(pathname: string, res: ServerResponse) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const file = safeJoin(dist, requested);
  if (!file) {
    send(res, 400, { ok: false, message: "Bad path." });
    return;
  }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error("missing");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": contentType(file), "content-length": body.length });
    res.end(body);
  } catch {
    const index = path.join(dist, "index.html");
    const body = await readFile(index);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(body);
  }
}

function safeJoin(root: string, requested: string): string | null {
  const file = path.normalize(path.join(root, requested));
  if (!file.startsWith(root)) return null;
  return file;
}

function contentType(file: string): string {
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}
