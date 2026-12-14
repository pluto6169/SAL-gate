# Review admin — design note (branch feat/review-admin)

Existing: admin API behind requireOwner; UI is forms + flat newest-100 list.
Missing for review: queue, edits (PATCH), approve-concept, return-for-edits,
source picker per concept, relation suggestions, collision screen, mobile flow.
Importer v2 untouched. Local DB test-polluted (1394 concepts); remote 854 + 55 sources.
Live OWNER_TOKEN differs from local .dev.vars (local rejected 401 live). Never print tokens.

Rules: approve != publish; publish only with explicit confirm for approved concept;
accepted suggestions created draft only; no deletion of published/reviewed records;
no bulk export; owner-only.

New backend worker/src/routes/admin-review.ts under /api/admin/review/* after requireOwner:
1. GET /queue?filter&q&offset&limit — drafts, priority collision>no_source>missing_relations>oldest; counters for all filters.
2. GET /concept/:public_id — editor payload (labels, statements+evidence, relations, tags, all sources, relation types).
3. PATCH /concept/:public_id — autosave labels/statements/tags; only unpublished; approved/published rows immutable (409).
4. POST /concept/:public_id/approve — submit+approve all pending/draft labels & statements, review events, editorial reviewed.
5. POST /concept/:public_id/return {reason} — approved/in_review back to pending/draft; 409 if published; changes_requested event with reason.
6. POST /concept/:public_id/publish {confirm:true, public_id} — publish approved labels + non-ai_draft statements, then lifecycle; 409 checklist otherwise.
7. GET /concept/:public_id/suggestions — same parent, shared source, shared tag, atlas distance-2, label overlap; reason_ar each; exclude existing/dismissed.
8. POST /relations/suggestion — create draft relation only. POST /suggestions/dismiss — persist dismissal.
9. POST /concept/:public_id/evidence + DELETE /evidence/:id — source link; needs_locator warning for context without locator.
10. GET /collisions + POST /collisions/:lang/:normalized/decision — merge = queued flag only (no destructive merge without Pluto ruling); keep_separate + note persists.

Migration 0009 additive: collision_decisions, relation_suggestions_dismissed.

Frontend web/admin: queue view (filter chips+counters, search, cards), editor view
(lang tabs ar/en/fr, preferred/alternatives/definition/scope note, autosave debounce
800ms + Ctrl+S + saved indicator + undo snapshot, sources picker, suggestions,
approve/return/publish actions), collisions view. Keyboard: rows are buttons,
tabs arrow-navigable, Esc back. Mobile: sticky action bar, 44px targets.

Testing: local wrangler dev + curl (401 unauth, queue, autosave on real local draft,
publish gate 409 before approve, publish throwaway local concept only after approve,
suggestion accept=draft, dismiss persists, collision decision persists) +
Playwright screenshots queue/editor/collisions 390 + 1440.
Live: deploy after local pass; read-only verification; no live publish in tests.
