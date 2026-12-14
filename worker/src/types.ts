import type { AiRunner } from "./lib/rag";

export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  AI?: Ai;
  RAG_FAKE_AI?: string;
  ASSETS?: Fetcher;
  ENVIRONMENT?: string;
  OWNER_TOKEN?: string;
}
