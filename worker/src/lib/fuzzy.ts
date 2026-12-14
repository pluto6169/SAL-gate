// Fuzzy (approximate) search layer: local scoring only, no external service.
//
// Budget (how the numbers were chosen):
//   * FUZZY_TIME_BUDGET_MS = 150 ms for this layer alone. The exact FTS layer
//     normally answers in well under 50 ms, so 150 ms keeps the whole request
//     comfortably inside a fast page response while still allowing many
//     candidates. The deadline is checked during scoring; when it expires we
//     return whatever was collected so far instead of searching forever.
//   * Candidate rows are capped per kind (labels 300 + tags 150 + statements
//     350 = at most 800 rows total). A row is scored by comparing each of its
//     words against each query token (at most 4 tokens are fuzzy-scored), so
//     the worst case is a few tens of thousands of bounded distance
//     computations on short words. The time deadline above is the real guard;
//     the row cap only bounds memory and the D1 payload.
//   * Distance: optimal-string-alignment (Levenshtein + adjacent
//     transposition) with a per-token maximum. Substitution of visually or
//     phonetically confusable letters costs 0.5 instead of 1, and a length
//     difference larger than the maximum rejects the pair before any DP.

// The fuzzy layer must stop after this many milliseconds.
export const FUZZY_TIME_BUDGET_MS = 150;

// Hard caps on candidate rows fetched from D1 (see budget note above).
export const FUZZY_MAX_LABEL_ROWS = 300;
export const FUZZY_MAX_TAG_ROWS = 150;
export const FUZZY_MAX_STATEMENT_ROWS = 350;
export const FUZZY_MAX_ROWS =
  FUZZY_MAX_LABEL_ROWS + FUZZY_MAX_TAG_ROWS + FUZZY_MAX_STATEMENT_ROWS;

// Query guard rails: long or wordy input is rejected before any search runs.
export const MAX_QUERY_CHARS = 120;
export const MAX_QUERY_TOKENS = 8;
// Only the first few tokens take part in fuzzy scoring; exact FTS still sees
// every token. This bounds the comparisons per candidate row.
export const FUZZY_TOKEN_LIMIT = 4;

// Letters users commonly swap by sound or shape. Applies to normalized text,
// where hamza/alef, ya/alef-maqsura and ta-marbuta/ha are already unified.
const CONFUSABLE_GROUPS: string[] = [
  "تط", // ta / tta
  "دض", // dal / dad
  "ذزظ", // dhal / zay / za
  "سصث", // sin / sad / tha (very close in speech)
  "حه", // ha / hah
  "عغ", // ayn / ghayn
  "ckq", // k-sounds in Latin text
  "iy", // i / y
  "uv", // u / v
  "sz", // s / z
  "fj", // f / j
  "gj" // g / j
];

const CONFUSABLE_GROUP_OF = new Map<string, number>();
CONFUSABLE_GROUPS.forEach((group, index) => {
  for (const character of group) CONFUSABLE_GROUP_OF.set(character, index);
});

function substitutionCost(left: string, right: string): number {
  if (left === right) return 0;
  const group = CONFUSABLE_GROUP_OF.get(left);
  return group !== undefined && group === CONFUSABLE_GROUP_OF.get(right) ? 0.5 : 1;
}

// Maximum edit distance allowed for a query token of this length.
export function maxDistanceFor(token: string): number {
  const length = [...token].length;
  if (length <= 3) return 1;
  if (length <= 7) return 2;
  return 3;
}

function wordVariants(word: string): string[] {
  const variants = new Set<string>([word]);
  const strippedPrefixes: string[] = [];
  if (word.startsWith("ال") && [...word].length > 4) strippedPrefixes.push(word.slice(2));
  const first = [...word][0];
  if (first && "وبفلك".includes(first) && [...word].length >= 5) {
    const withoutClitic = word.slice(1);
    strippedPrefixes.push(withoutClitic);
    if (withoutClitic.startsWith("ال") && [...withoutClitic].length > 4) {
      strippedPrefixes.push(withoutClitic.slice(2));
    }
  }
  for (const variant of strippedPrefixes) {
    if ([...variant].length >= 3) variants.add(variant);
  }
  return [...variants];
}

// Bounded edit distance (returns Infinity when the true distance is larger
// than `maximum`). Operates on Unicode code points, not UTF-16 units.
export function editDistance(
  leftRaw: string,
  rightRaw: string,
  maximum: number
): number {
  const left = [...leftRaw];
  const right = [...rightRaw];
  if (Math.abs(left.length - right.length) > maximum) return Number.POSITIVE_INFINITY;

  let previous: number[] = Array.from({ length: right.length + 1 }, (_, index) => index);
  let current: number[] = new Array<number>(right.length + 1).fill(0);

  for (let i = 1; i <= left.length; i += 1) {
    current[0] = i;
    let rowMinimum = current[0];
    const leftChar = left[i - 1] ?? "";
    for (let j = 1; j <= right.length; j += 1) {
      const rightChar = right[j - 1] ?? "";
      let best = Math.min(
        previous[j]! + 1, // delete from left
        current[j - 1]! + 1, // insert into left
        previous[j - 1]! + substitutionCost(leftChar, rightChar)
      );
      // Adjacent transposition ("قلب حروف") costs a single edit.
      if (
        i > 1 &&
        j > 1 &&
        left[i - 2] === rightChar &&
        leftChar === right[j - 2]
      ) {
        best = Math.min(best, previous[j - 2]! + 1);
      }
      current[j] = best;
      if (best < rowMinimum) rowMinimum = best;
    }
    if (rowMinimum > maximum) return Number.POSITIVE_INFINITY;
    [previous, current] = [current, previous];
  }

  const distance = previous[right.length] ?? Number.POSITIVE_INFINITY;
  return distance <= maximum ? distance : Number.POSITIVE_INFINITY;
}

// Best distance between a candidate word and a query token, trying the
// Arabic prefix variants of both sides (ال / و / ب / ف / ل / ك).
export function bestWordDistance(word: string, queryToken: string): number {
  const maximum = maxDistanceFor(queryToken);
  let best = Number.POSITIVE_INFINITY;
  for (const wordVariant of wordVariants(word)) {
    for (const tokenVariant of wordVariants(queryToken)) {
      const distance = editDistance(wordVariant, tokenVariant, maximum);
      if (distance < best) best = distance;
      if (best === 0) return 0;
    }
  }
  return best;
}

// Clean a query into tokens the same way the exact layer does: letters and
// digits only, whitespace separated.
export function queryTokens(normalized: string): string[] {
  return normalized
    .split(" ")
    .map((token) => token.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((token) => token.length > 0);
}

// Words of a candidate text, in normalized form, for scoring.
export function textWords(normalizedText: string): string[] {
  return normalizedText
    .split(/\s+/)
    .map((token) => token.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((token) => token.length > 0);
}

// Best matching display word (original spelling) for a normalized word in a
// text: the first original token whose normalized form matches.
export function displayWordFor(
  originalText: string,
  normalizedWord: string,
  normalize: (value: string) => string
): string {
  for (const token of originalText.split(/\s+/)) {
    const cleaned = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (cleaned && normalize(cleaned) === normalizedWord) return cleaned;
  }
  return normalizedWord;
}
