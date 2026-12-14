export function normalizeText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u0622\u0623\u0625]/g, "\u0627")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u0649/g, "\u064A")
    .replace(/[\u064B-\u065F\u0640\u0670]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
