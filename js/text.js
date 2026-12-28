/**
 * text.js — pure text logic for Fighter's Block.
 *
 * No DOM access here: counting, syllable estimation, haiku validation and
 * word-level diffing. Everything is a pure function of strings so it can be
 * unit-tested in Node (`node --input-type=module`) and reused by every
 * game mode (prose / poetry / haiku / editing).
 */

/* ------------------------------------------------------------------ */
/* Counting                                                            */
/* ------------------------------------------------------------------ */

/**
 * Word count compatible with the original app: CJK ideographs count one
 * word each, everything else is whitespace-separated tokens.
 */
export function countWords(text) {
  if (!text) return 0;
  const matches = text.match(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]|\S+/g);
  return matches ? matches.length : 0;
}

/** Lines that contain anything other than whitespace. */
export function countLines(text) {
  if (!text) return 0;
  return text.split(/\r\n|\r|\n/).filter((l) => l.trim().length > 0).length;
}

/** Sentence count (heuristic): terminator groups (. ! ?) followed by space/end/quote. */
export function countSentences(text) {
  if (!text) return 0;
  const m = text.match(/[.!?]+(?=["\u201d\u2019'"\)\]]*(?:\s|$))/g);
  return m ? m.length : 0;
}

/** Fragment lines (Sappho): non-empty lines of at most 5 words. */
export function countFragmentLines(text) {
  if (!text) return 0;
  return text.split(/\r\n|\r|\n/).filter((l) => {
    const w = countWords(l.trim());
    return w >= 1 && w <= 5;
  }).length;
}

const MORSE = {
  A:".-", B:"-...", C:"-.-.", D:"-..", E:".", F:"..-.", G:"--.", H:"....", I:"..", J:".---",
  K:"-.-", L:".-..", M:"--", N:"-.", O:"---", P:".--.", Q:"--.-", R:".-.", S:"...", T:"-",
  U:"..-", V:"...-", W:".--", X:"-..-", Y:"-.--", Z:"--..",
  0:"-----", 1:".----", 2:"..---", 3:"...--", 4:"....-", 5:".....", 6:"-....", 7:"--...", 8:"---..", 9:"----.",
  ".":".-.-.-", ",":"--..--", "?":"..--..", "'":".----.", "!":"-.-.--", "/":"-..-.", "(":"-.--.", ")":"-.--.-",
  ":":"---...", ";":"-.-.-.", "=":"-...-", "+":".-.-.", "-":"-....-", "_":"..--.-", "\"":".-..-.", "$":"...-..-", "&":".-...", "@":".--.-.",
};
/** Telegraph transform: text -> Morse code (letters spaced, words " / ", lines kept). */
export function morseEncode(text) {
  if (!text) return "";
  const strip = (ch) => ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return text.split("\n").map((line) =>
    line.split(/\s+/).filter(Boolean).map((word) =>
      [...word].map((ch) => MORSE[strip(ch).toUpperCase()] || "..--..").join(" ")
    ).join(" / ")
  ).join("\n");
}

/** G.L.A.D.O.S. transform: text -> binary, one byte per line (8 contiguous bits
 *  per line — space-separating the bits would multiply the token count past
 *  the diff guard and the monster would never take damage). */
export function binaryEncode(text) {
  if (!text) return "";
  const bytes = new TextEncoder().encode(text);
  return [...bytes].map((b) => b.toString(2).padStart(8, "0")).join("\n");
}

/** Non-empty lines with their original index (for syllable overrides). */
export function nonEmptyLines(text) {
  if (!text) return [];
  const out = [];
  text.split(/\r\n|\r|\n/).forEach((line, index) => {
    if (line.trim().length > 0) out.push({ index, text: line });
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Syllables                                                           */
/* ------------------------------------------------------------------ */

/**
 * Heuristic syllable estimate for a single word.
 * Good enough for a writing aid, not a dictionary — the poetry/haiku
 * panels let you override any line's count manually.
 */
export function estimateWordSyllables(rawWord) {
  const word = String(rawWord).toLowerCase().replace(/[^a-z]/g, "");
  if (!word) return 0;
  if (word.length <= 3) return 1;

  let count = 0;
  let prevVowel = false;
  for (const ch of word) {
    const isVowel = "aeiouy".includes(ch);
    if (isVowel && !prevVowel) count += 1;
    prevVowel = isVowel;
  }
  // Silent terminal "e", except -le after a consonant (table, bottle).
  if (word.endsWith("e") && !word.endsWith("le") && count > 1) count -= 1;
  // Silent -ed / -es endings (walked, watches) — but not -ted/-ded/ges…
  if (/(ed|es)$/.test(word) && !/(ted|ded|ses|ces|ges|ches|shes)$/.test(word) && count > 1) {
    count -= 1;
  }
  return Math.max(1, count);
}

/** Estimated syllables for a whole line of text. */
export function estimateSyllables(line) {
  if (!line) return 0;
  return line
    .split(/\s+/)
    .reduce((sum, w) => sum + estimateWordSyllables(w), 0);
}

/**
 * Syllable count for a line, honouring manual overrides.
 * `overrides` maps original line index -> number the user set by hand.
 */
export function lineSyllables(text, overrides = {}) {
  return nonEmptyLines(text).map(({ index, text: line }) => ({
    index,
    text: line,
    estimated: estimateSyllables(line),
    syllables:
      overrides[index] != null ? overrides[index] : estimateSyllables(line),
    manual: overrides[index] != null,
  }));
}

/* ------------------------------------------------------------------ */
/* Haiku                                                               */
/* ------------------------------------------------------------------ */

export const HAIKU_PATTERN = [5, 7, 5];

/**
 * How many complete, valid haikus are in the text?
 * Non-empty lines are grouped into consecutive stanzas of three;
 * a stanza counts when its syllable counts are exactly 5-7-5.
 * Returns { verses, stanzas: [{lines, counts, valid}] }.
 */
export function haikuProgress(text, overrides = {}) {
  const lines = lineSyllables(text, overrides);
  const stanzas = [];
  let verses = 0;
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const trio = lines.slice(i, i + 3);
    const counts = trio.map((l) => l.syllables);
    const valid = HAIKU_PATTERN.every((n, j) => counts[j] === n);
    if (valid) verses += 1;
    stanzas.push({ lines: trio, counts, valid });
  }
  // Trailing incomplete stanza (1-2 lines) so the UI can show progress.
  const rest = lines.length % 3;
  const partial = rest === 0 ? [] : lines.slice(lines.length - rest);
  return { verses, stanzas, partial };
}

/* ------------------------------------------------------------------ */
/* Diff (editing / reworking mode)                                     */
/* ------------------------------------------------------------------ */

/** Tokenise keeping whitespace runs as tokens: "a  b\nc" -> ["a","  ","b","\n","c"] */
export function tokenize(text) {
  if (!text) return [];
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

const MAX_DIFF_TOKENS = 4000;

/**
 * Word-level diff of `current` against `baseline` (LCS over tokens).
 * Returns { ops: [{type:'same'|'add'|'del', text}], churn, tooLarge }.
 * churn = number of added+removed non-whitespace tokens (the edit-mode
 * damage meter). For very large texts we bail out rather than freeze.
 */
export function diffWords(baseline, current) {
  const a = tokenize(baseline);
  const b = tokenize(current);
  if (a.length + b.length > MAX_DIFF_TOKENS) {
    return { ops: [], churn: 0, tooLarge: true };
  }
  const n = a.length;
  const m = b.length;
  // LCS lengths table (tokens are short; sessions are modest).
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops = [];
  let churn = 0;
  const push = (type, text) => {
    const last = ops[ops.length - 1];
    if (last && last.type === type) last.text += text;
    else ops.push({ type, text });
    if (type !== "same" && text.trim().length > 0) churn += 1;
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("same", a[i]);
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push("del", a[i]);
      i += 1;
    } else {
      push("add", b[j]);
      j += 1;
    }
  }
  while (i < n) { push("del", a[i]); i += 1; }
  while (j < m) { push("add", b[j]); j += 1; }
  return { ops, churn, tooLarge: false };
}

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ------------------------------------------------------------------ */
/* Levels (formula preserved from the original app)                    */
/* ------------------------------------------------------------------ */

export function expToLevel(exp) {
  if (!exp || exp < 1) return 1;
  return Math.floor((Math.sqrt(633 + 128 * exp) - 11) / 37) + 1;
}

/** Minimum EXP needed to reach `level` (inverts expToLevel). */
export function expForLevel(level) {
  if (level <= 1) return 0;
  const t = 37 * (level - 1) + 11;
  return Math.max(0, Math.ceil((t * t - 633) / 128));
}
