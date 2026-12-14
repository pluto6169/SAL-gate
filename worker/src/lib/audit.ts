import type { Env } from "../types";

export type EntityType =
  | "concept"
  | "label"
  | "statement"
  | "agent"
  | "source"
  | "relation"
  | "knowledge_scheme"
  | "knowledge_node"
  | "concept_placement"
  | "license"
  | "rights_assessment"
  | "tag"
  | "concept_tag"
  | "relation_type"
  | "user"
  | "user_favorite"
  | "user_note"
  | "user_collection";

export interface RevisionInput {
  entityType: EntityType;
  entityId: number;
  summary: string;
  actorAgentId?: number | null;
  before?: unknown;
  after?: unknown;
}

export async function recordRevision(env: Env, input: RevisionInput): Promise<void> {
  const row = await env.DB.prepare(
    "SELECT COALESCE(MAX(revision_no), 0) AS n FROM revisions WHERE entity_type = ? AND entity_id = ?"
  )
    .bind(input.entityType, input.entityId)
    .first<{ n: number }>();

  const revisionNo = Number(row?.n ?? 0) + 1;

  await env.DB.prepare(
    `INSERT INTO revisions (entity_type, entity_id, revision_no, actor_agent_id,
                            summary, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      input.entityType,
      input.entityId,
      revisionNo,
      input.actorAgentId ?? null,
      input.summary,
      input.before === undefined ? null : JSON.stringify(input.before),
      input.after === undefined ? null : JSON.stringify(input.after)
    )
    .run();
}

export interface ReviewEventInput {
  entityType: EntityType;
  entityId: number;
  reviewerAgentId: number;
  eventType: "submitted" | "approved" | "changes_requested" | "rejected" | "withdrawn";
  note?: string | null;
}

export async function recordReviewEvent(env: Env, input: ReviewEventInput): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO review_events (entity_type, entity_id, reviewer_agent_id, event_type, note)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(
      input.entityType,
      input.entityId,
      input.reviewerAgentId,
      input.eventType,
      input.note ?? null
    )
    .run();
}
