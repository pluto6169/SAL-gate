#!/usr/bin/env bash
# SAL Gate — bulk publish of imported ai_draft content (documented, idempotent)
#
# AUTHORIZED by the owner (Pluto) in writing: publish the imported content
# live, as-is. authorship_type stays 'ai_draft' forever — this script never
# rewrites it. Published ai_draft statements carry the recording reviewer
# (migration 0010 guard requires reviewer + reviewed_at), resolved exactly
# like the review panel: agent "مستورد القاموس v2" if present, else the
# first agent.
#
# Idempotent: every UPDATE is guarded (status/published_at/lifecycle), so a
# re-run after completion changes 0 rows and only adds a ledger row.
# Changed counts come from before/after snapshots (wrangler --json does not
# reliably report meta.changes for UPDATEs).
#
# Usage (from worker/, Git Bash on Windows):
#   bash scripts/bulk-publish.sh --remote          # live publish
#   bash scripts/bulk-publish.sh --local           # local sanity run
#   bash scripts/bulk-publish.sh --remote --dry-run
# Requires wrangler auth (same as `npx wrangler d1 execute`).

set -euo pipefail

MODE=""
DRY=0
for a in "$@"; do
  case "$a" in
    --remote) MODE="--remote" ;;
    --local)  MODE="--local" ;;
    --dry-run) DRY=1 ;;
  esac
done
if [ -z "$MODE" ]; then
  echo "Usage: bash scripts/bulk-publish.sh (--remote|--local) [--dry-run]" >&2
  exit 2
fi

runjson() {
  npx wrangler d1 execute sal-gate "$MODE" --json --command "$1" 2>/dev/null
}
sql() {
  runjson "$1" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const r=j[0];if(!r.success){console.error('SQL FAILED');process.exit(1)};console.log(JSON.stringify(r.results?.[0]??{}))})"
}
esc() { printf "%s" "$1" | sed "s/'/''/g"; }
field() { # $1=json $2=key
  printf "%s" "$1" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);console.log(j['$2']??0)})"
}

# --- reviewer agent (same rule as the review panel) ---
REVIEWER=$(sql "SELECT id FROM agents WHERE display_name = 'مستورد القاموس v2' ORDER BY id LIMIT 1" \
  | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).id??'')}catch{console.log('')}})")
if [ -z "$REVIEWER" ] || [ "$REVIEWER" = "null" ]; then
  REVIEWER=$(sql "SELECT id FROM agents ORDER BY id LIMIT 1" \
    | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log(JSON.parse(s).id??'')}catch{console.log('')}})")
fi
if [ -z "$REVIEWER" ] || [ "$REVIEWER" = "null" ] || [ "$REVIEWER" = "undefined" ]; then
  echo "No agent exists to record as reviewer — aborting, nothing changed." >&2
  exit 1
fi

NOW=$(date -u +"%Y-%m-%dT%H:%M:%S.000Z")
BATCH="bulk_publish_$(echo "$NOW" | tr ':.' '--')"
CHECKSUM="bulk_publish:$NOW"
SNAPSHOT="(SELECT COUNT(*) FROM concepts WHERE lifecycle_state = 'published') AS concepts_published, (SELECT COUNT(*) FROM labels WHERE status = 'approved' AND published_at IS NOT NULL) AS labels_published, (SELECT COUNT(*) FROM statements WHERE status = 'approved' AND published_at IS NOT NULL) AS statements_published, (SELECT COUNT(*) FROM statements WHERE authorship_type = 'ai_draft') AS statements_ai_draft, (SELECT COUNT(*) FROM relations WHERE status = 'approved') AS relations_approved"

BEFORE=$(sql "SELECT $SNAPSHOT")
echo "before: $BEFORE"

if [ "$DRY" = 0 ]; then
  sql "INSERT INTO import_batches (batch_id, phase, checksum, source_release, status, dry_run, counters_json, actor_agent_id) VALUES ('$BATCH', 'bulk_publish', '$(esc "$CHECKSUM")', 'owner-authorized-2026-12-14', 'running', 0, '$(esc "{\"reviewer_agent_id\":$REVIEWER,\"before\":$BEFORE}")', $REVIEWER)" >/dev/null
fi

if [ "$DRY" = 1 ]; then
  echo "dry-run: 0 changes executed"
else
  # 1) labels -> approved + published (reviewer recorded)
  sql "UPDATE labels SET status = 'approved', submitted_at = COALESCE(submitted_at, '$NOW'), reviewed_by_agent_id = COALESCE(reviewed_by_agent_id, $REVIEWER), reviewed_at = COALESCE(reviewed_at, '$NOW'), published_at = COALESCE(published_at, '$NOW'), updated_at = '$NOW' WHERE status IN ('pending', 'draft', 'in_review') OR published_at IS NULL" >/dev/null
  # 2) statements -> approved + published (reviewer recorded; authorship untouched)
  sql "UPDATE statements SET status = 'approved', submitted_at = COALESCE(submitted_at, '$NOW'), reviewed_by_agent_id = COALESCE(reviewed_by_agent_id, $REVIEWER), reviewed_at = COALESCE(reviewed_at, '$NOW'), published_at = COALESCE(published_at, '$NOW'), updated_at = '$NOW' WHERE status IN ('draft', 'in_review') OR published_at IS NULL" >/dev/null
  # 3) relations -> approved (the value tree/atlas treat as published)
  sql "UPDATE relations SET status = 'approved' WHERE status = 'draft'" >/dev/null
  # 4) concepts -> published (publication_date + version like single publish does)
  sql "UPDATE concepts SET lifecycle_state = 'published', publication_date = COALESCE(publication_date, '$NOW'), version_identifier = COALESCE(version_identifier, '1'), updated_at = '$NOW' WHERE lifecycle_state IN ('draft', 'in_review')" >/dev/null
fi

AFTER=$(sql "SELECT $SNAPSHOT")
echo "after:  $AFTER"

if [ "$DRY" = 0 ]; then
  DCON=$(( $(field "$AFTER" concepts_published) - $(field "$BEFORE" concepts_published) ))
  DLAB=$(( $(field "$AFTER" labels_published) - $(field "$BEFORE" labels_published) ))
  DSTM=$(( $(field "$AFTER" statements_published) - $(field "$BEFORE" statements_published) ))
  DREL=$(( $(field "$AFTER" relations_approved) - $(field "$BEFORE" relations_approved) ))
  echo "changed: concepts=$DCON labels=$DLAB statements=$DSTM relations=$DREL"
  COUNTERS="{\"reviewer_agent_id\":$REVIEWER,\"changed\":{\"concepts\":$DCON,\"labels\":$DLAB,\"statements\":$DSTM,\"relations\":$DREL},\"before\":$BEFORE,\"after\":$AFTER}"
  sql "UPDATE import_batches SET status = 'completed', counters_json = '$(esc "$COUNTERS")', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE batch_id = '$BATCH' AND phase = 'bulk_publish'" >/dev/null
  echo "recorded: $BATCH"
fi
