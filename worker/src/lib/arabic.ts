// Normalization rules (data model 01 §6):
//   * unify hamza forms with alef: أ إ آ ٱ -> ا
//   * unify alef maqsura with ya: ى -> ي
//   * unify ta marbuta with ha: ة -> ه
//   * remove tashkeel, Quranic marks and tatweel
//   * convert Arabic-Indic and Extended Arabic-Indic digits to ASCII
//   * collapse whitespace and lowercase
//
// Store the result in text_normalized and search with the same function.
const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function normalizeArabic(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(DIACRITICS, "")
    .replace(/[\u0660-\u0669]/g, (digit) =>
      String(digit.charCodeAt(0) - 0x0660)
    )
    .replace(/[\u06F0-\u06F9]/g, (digit) =>
      String(digit.charCodeAt(0) - 0x06f0)
    )
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
