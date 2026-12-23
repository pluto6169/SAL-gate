// Hypatia knowledge trust policy (Pluto decision, 2026-12-23).
//
// Default deny with an explicit transitional exception for existing content:
//   Gate 1 (published concept) and Gate 6 (index sync) block use.
//   Gates 2 (human review event) and 3 (exact evidence) classify the statement.
//   Gates 4 (complete source) and 5 (allowed rights) block any NEW use that
//   depends on rights (translation, long quotation, new embeddings). The
//   transitional exception lets existing published text be retrieved with a
//   visible warning on every answer; it ends when sources and rights are done.
//   Excluded content (deprecated/archived concepts) is always forbidden.

export type TrustState = "verified" | "needs_evidence" | "unverified" | "excluded";
export type RagTrustState = TrustState | "navigation";
export type UiLang = "ar" | "en" | "fr";

export interface TrustInput {
  conceptPublished: boolean;
  humanReviewed: boolean;
  hasExactEvidence: boolean;
  sourceComplete: boolean;
  rightsAllowed: boolean;
  indexSynced: boolean;
}

export interface TrustEvaluation {
  state: TrustState;
  gates: TrustInput;
  /** Gates 2 and 3 do not block retrieval; they classify the statement. */
  classificationOnly: boolean;
  /** Existing content may be indexed under the transitional exception (warning shown). */
  eligibleTransitional: boolean;
  /** New embeddings, translations and long quotations need gates 4 and 5. */
  allowsNewRightsUse: boolean;
  /** Full default-deny eligibility when the transitional exception ends. */
  eligibleStrict: boolean;
}

export function evaluateTrust(input: TrustInput): TrustEvaluation {
  const allGates =
    input.conceptPublished &&
    input.humanReviewed &&
    input.hasExactEvidence &&
    input.sourceComplete &&
    input.rightsAllowed &&
    input.indexSynced;
  let state: TrustState;
  if (!input.conceptPublished) state = "excluded";
  else if (allGates) state = "verified";
  else if (input.humanReviewed && !input.hasExactEvidence) state = "needs_evidence";
  else state = "unverified";
  const gates45 = input.sourceComplete && input.rightsAllowed;
  return {
    state,
    gates: input,
    classificationOnly: true,
    eligibleTransitional: input.conceptPublished && input.indexSynced,
    allowsNewRightsUse: gates45,
    eligibleStrict: input.conceptPublished && input.indexSynced && gates45
  };
}

/** Snapshot fallback has no rights/source tables: it can only yield needs_evidence/unverified. */
export function deriveSnapshotTrust(statements: Array<{
  authorship?: unknown;
  authorship_type?: unknown;
  reviewed_at?: unknown;
  reviewer_agent_type?: unknown;
}>): TrustState {
  const humanReviewed = statements.some(
    (st) => Boolean(st.reviewed_at) && String(st.reviewer_agent_type ?? "") === "person"
  );
  if (humanReviewed) return "needs_evidence";
  return "unverified";
}

export const TRUST_LABEL: Record<UiLang, Record<RagTrustState, { label: string; desc: string }>> = {
  ar: {
    verified: { label: "موثّق", desc: "استوفى البوابات الست: مفهوم منشور، مراجعة بشرية، دليل دقيق، مصدر مكتمل، حقوق مسموحة، وفهرس متزامن." },
    needs_evidence: { label: "قيد المراجعة — يحتاج دليلًا", desc: "راجعه بشري، لكن الدليل الدقيق غير مكتمل. لم يُعدّ موثّقًا بعد." },
    unverified: { label: "غير مؤكد — لم يُراجَع بشريًا", desc: "بيان منشور لم يستوفِ بوابات الثقة. لم يُراجَع بشريًا بعد ولا يُعتمد عليه كدليل نهائي." },
    excluded: { label: "مستبعد", desc: "مفهوم غير منشور أو ملغى؛ ممنوع استخدامه في إجابات هيباتيا." },
    navigation: { label: "تسمية للتنقل", desc: "تسمية مفهوم للمساعدة في الوصول إلى الصفحة، وليست دليلًا واقعيًا." }
  },
  en: {
    verified: { label: "Verified", desc: "Meets all six gates: published concept, human review, exact evidence, complete source, allowed rights and a synced index." },
    needs_evidence: { label: "Under review — needs evidence", desc: "Human-reviewed, but exact evidence is incomplete. It is not verified yet." },
    unverified: { label: "Unverified — not human-reviewed", desc: "Published statement that does not meet the trust gates. It has not been human-reviewed and is not final evidence." },
    excluded: { label: "Excluded", desc: "Unpublished or deprecated concept; never used in Hypatia answers." },
    navigation: { label: "Navigation label", desc: "Concept label for navigation only; not factual evidence." }
  },
  fr: {
    verified: { label: "Vérifié", desc: "Satisfait aux six portes : concept publié, révision humaine, preuve exacte, source complète, droits autorisés et index synchronisé." },
    needs_evidence: { label: "En révision — preuve requise", desc: "Relu par un humain, mais la preuve exacte est incomplète. Pas encore vérifié." },
    unverified: { label: "Non vérifié — pas de relecture humaine", desc: "Énoncé publié qui ne satisfait pas aux portes de confiance. Non relu par un humain et non probant." },
    excluded: { label: "Exclu", desc: "Concept non publié ou obsolète ; jamais utilisé dans les réponses d'Hypatie." },
    navigation: { label: "Libellé de navigation", desc: "Libellé pour la navigation uniquement ; pas une preuve factuelle." }
  }
};

export function trustWarning(lang: UiLang, states: RagTrustState[]): string | null {
  const unique = [...new Set(states)];
  const weak = unique.filter((s) => s === "unverified" || s === "needs_evidence");
  if (!weak.length) return null;
  const hasUnverified = weak.includes("unverified");
  const hasNeeds = weak.includes("needs_evidence");
  if (lang === "en") {
    return hasUnverified
      ? "Warning: this answer uses unpublished-trust data that has not been human-reviewed and is not confirmed (transitional exception). Check the linked sources before citing."
      : "Warning: this answer uses content under review that still needs exact evidence; it has not been human-reviewed and is not confirmed.";
  }
  if (lang === "fr") {
    return hasUnverified
      ? "Avertissement : cette réponse utilise des données non vérifiées et non relues par un humain (exception transitoire). Vérifiez les sources liées avant de citer."
      : "Avertissement : cette réponse utilise un contenu en révision qui manque de preuve exacte ; il n'est pas vérifié.";
  }
  return hasUnverified
    ? "تحذير: هذه الإجابة تستخدم بيانات غير مؤكدة ولم تُراجَع بشريًا بعد (استثناء انتقالي مؤقت). راجع المصادر المرتبطة قبل الاقتباس."
    : "تحذير: هذه الإجابة تستخدم بيانات قيد المراجعة وتحتاج دليلًا دقيقًا؛ لم تُراجَع بشريًا بعد ولم تُعدّ موثّقة.";
}
