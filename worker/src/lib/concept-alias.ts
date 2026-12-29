// Merged (deprecated) concept IDs -> surviving preferred concept ID.
// Keep in sync with docs/COLLISIONS.md. These redirects are served before the
// snapshot lookup so old links keep working even if the deprecated concept is
// later removed from the published snapshot.
export const CONCEPT_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  "SAL-CON-000001": "SAL-CON-000062",
  "SAL-CON-000100": "SAL-CON-000302",
  "SAL-CON-000359": "SAL-CON-000250",
  "SAL-CON-000780": "SAL-CON-000232"
});

export type ConceptAliasLang = "ar" | "en" | "fr";

export function conceptAliasTarget(publicId: string): string | null {
  return Object.prototype.hasOwnProperty.call(CONCEPT_ALIASES, publicId)
    ? CONCEPT_ALIASES[publicId] ?? null
    : null;
}

export function conceptAliasPath(publicId: string, lang: ConceptAliasLang = "ar"): string | null {
  const target = conceptAliasTarget(publicId);
  if (!target) return null;
  return lang === "ar" ? `/c/${target}` : `/${lang}/c/${target}`;
}
