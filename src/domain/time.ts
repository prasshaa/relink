/** Sample clock. Every age and window in the prototype is measured from this date. */
export const TODAY = "2026-11-26";

export function daysBetween(from: string, to = TODAY): number {
  const start = Date.parse(`${from.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}
