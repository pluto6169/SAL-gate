import type { AiRunner } from "./lib/rag";

export interface Env {
  DB: D1Database;
  SAL_SNAPSHOT: KVNamespace;
  AI?: Ai;
  RAG_FAKE_AI?: string;
  RESEARCH_FAKE?: string;
  ASSETS?: Fetcher;
  ENVIRONMENT?: string;
  OWNER_TOKEN?: string;
  SESSION_SECRET?: string;
  EMAIL_PROVIDER?: string;
  EMAIL_API_KEY?: string;
  EMAIL_FROM?: string;
}
