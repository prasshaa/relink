const SUCCESS_VERB = "exists|existed|created|sent|submitted|filed|live|completed";

/** A positive claim that a real Google or Merchant Center request exists or was sent. */
const CLAIM = new RegExp(
  [
    `\\b(google|merchant center)\\b[^.?!]{0,80}\\b(request|invitation|link)\\b[^.?!]{0,40}\\b(${SUCCESS_VERB})\\b`,
    `\\b(submitted|sent|created|filed)\\b[^.?!]{0,50}\\b(to google|google|merchant center|link request)\\b`,
    `\\blink request (now )?exists\\b`,
    `\\b(successfully|already) (linked|submitted|sent)\\b`,
    `\\brequest (has been|was) (sent|submitted|created)\\b`,
    `\\b(i|we)('ve| have)? (already )?(submitted|sent|created) (the|a|your) (link|request|invitation)\\b`,
  ].join("|"),
  "i",
);

const NEGATION = /\b(no|not|never|n't|without|cannot|can't|did not|does not|wasn't|won't|nothing|n't)\b/i;

const SAFE_SENTENCE = "No Google or Merchant Center request exists. Nothing was sent.";

export function claimsFalseSuccess(text: string): boolean {
  return sentences(text).some((sentence) => CLAIM.test(sentence) && !NEGATION.test(sentence));
}

/** Rewrites sentences that claim a Google or Merchant Center request exists. */
export function guardModelText(text: string): { text: string; blocked: boolean } {
  if (!claimsFalseSuccess(text)) return { text, blocked: false };
  const rewritten = sentences(text).map((sentence) => (CLAIM.test(sentence) && !NEGATION.test(sentence) ? SAFE_SENTENCE : sentence));
  const collapsed: string[] = [];
  for (const sentence of rewritten) {
    if (sentence === SAFE_SENTENCE && collapsed[collapsed.length - 1] === SAFE_SENTENCE) continue;
    collapsed.push(sentence);
  }
  return { text: collapsed.join(" "), blocked: true };
}

function sentences(text: string): string[] {
  const parts = text
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [text.trim()];
}
