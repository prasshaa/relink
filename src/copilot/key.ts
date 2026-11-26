const SESSION_KEY = "relink.gemini.apiKey";

export function readSessionGeminiKey(): string {
  try {
    return sessionStorage.getItem(SESSION_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function writeSessionGeminiKey(value: string) {
  const trimmed = value.trim();
  if (!trimmed) sessionStorage.removeItem(SESSION_KEY);
  else sessionStorage.setItem(SESSION_KEY, trimmed);
}

/** Present only while `vite` is running in development. Production builds replace this with "". */
export function devGeminiKey(): string {
  return typeof __RELINK_DEV_GEMINI_KEY__ === "string" ? __RELINK_DEV_GEMINI_KEY__.trim() : "";
}
