import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";

/** Node-only audit sink. The browser store keeps the same rows in memory and does not write a file. */
export function persistAudit(row: Record<string, unknown>): void {
  const file = process.env.RELINK_AUDIT ?? path.join(process.cwd(), "data", "audit.log");
  mkdirSync(path.dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(row)}\n`);
}
