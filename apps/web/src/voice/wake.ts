/**
 * Wake word: "Nonna". ASR spells it many ways (Nona, Nonnah, Nana, Nonnie, "Non a", "No na"...).
 * We accept it at the start of an utterance, optionally after a greeting ("hey nonna", "ok nona").
 */

const GREETINGS = new Set(["hey", "hi", "hello", "ok", "okay", "oh", "um", "uh", "so", "a", "yo"]);

/** Single-token spellings. */
const WAKE_TOKENS = new Set([
  "nonna",
  "nona",
  "nonnah",
  "nonah",
  "nonnas",
  "nonnie",
  "nonny",
  "noni",
  "nonni",
  "nana",
  "nanna",
  "nonne",
  "nonnaa",
]);

/** Two-token spellings that the recognizer splits ("nana ee", "nan e", "nan ni"). */
const WAKE_PAIRS = new Set(["non a", "non na", "no na", "no nah", "nah na", "non nah", "noh na"]);

function levenshtein(a: string, b: string): number {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0] ?? 0;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j] ?? 0;
      dp[j] = Math.min((dp[j] ?? 0) + 1, (dp[j - 1] ?? 0) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length] ?? 0;
}

function isWakeToken(t: string): boolean {
  if (WAKE_TOKENS.has(t)) return true;
  // Fuzzy: "nonnna", "nonah" etc. Must start with "n" to avoid "donna"/"mama" style false hits.
  return t.length >= 4 && t.length <= 6 && t.startsWith("n") && levenshtein(t, "nonna") <= 1;
}

export interface WakeMatch {
  woke: boolean;
  /** Text with the wake word (and greeting) removed, original casing/punctuation kept. */
  rest: string;
}

/**
 * Tokenise keeping char offsets into the original string so we can strip exactly the matched prefix.
 */
function tokens(text: string): { word: string; end: number }[] {
  const out: { word: string; end: number }[] = [];
  const re = /[A-Za-zÀ-ɏ']+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ word: m[0].toLowerCase().replace(/'/g, ""), end: m.index + m[0].length });
  return out;
}

export function matchWake(text: string): WakeMatch {
  const toks = tokens(text);
  let i = 0;
  // Skip up to two leading greetings/fillers.
  while (i < 2 && i < toks.length && GREETINGS.has(toks[i]?.word ?? "")) i++;
  const t0 = toks[i];
  if (!t0) return { woke: false, rest: text.trim() };
  let end = -1;
  const t1 = toks[i + 1];
  if (t1 && WAKE_PAIRS.has(`${t0.word} ${t1.word}`)) end = t1.end;
  else if (isWakeToken(t0.word)) end = t0.end;
  if (end < 0) return { woke: false, rest: text.trim() };
  const rest = text
    .slice(end)
    .replace(/^[\s,.!?;:\-–—]+/, "")
    .trim();
  return { woke: true, rest: rest.length > 0 ? rest.charAt(0).toUpperCase() + rest.slice(1) : "" };
}
