export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ENVIRONMENT?: string;
  OWNER_TOKEN?: string;
}
