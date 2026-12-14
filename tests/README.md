# Test gates

No test runner is installed. Every gate runs with the Node.js standard library.

## 1. Schema gate (no server needed)

```bash
node --test tests/schema.test.mjs
```

Checks both migrations: the 14 entities, the FTS5 index, the three languages,
the `ai_draft` rule, tags, review lifecycle columns and publication guards.

## 2. API gates (need the Worker)

Terminal 1, from the repository root:

```bash
cd worker && npm run dev
```

Terminal 2, from the repository root:

```bash
node --test tests/schema.test.mjs tests/smoke.test.mjs tests/workflow.test.mjs tests/search.test.mjs
```

`node --test tests/` does not work on Node 24: it treats the folder as a file.

`smoke.test.mjs` checks `/api/health` and `/api/health/db`.
`workflow.test.mjs` runs the full path: create, submit, approve, publish, read.
`search.test.mjs` checks Arabic normalization, hidden drafts and bad queries.

Admin routes need a bearer token. Local development reads it from
`worker/.dev.vars` (gitignored):

```
OWNER_TOKEN=local-test-token
```

The workflow test uses the same value. Override it with `OWNER_TOKEN` and
`BASE_URL` environment variables. Set `SKIP_API_TESTS=1` to skip both API gates.

## 3. Type gate

```bash
cd worker
npm run typecheck
```

## Later phases

Add gates for search ranking, rights checks, citation rendering, and rate
limits.
