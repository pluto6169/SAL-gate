# Test gates

No test runner is installed yet. Every gate runs with the Node.js standard library.

## 1. Schema gate (no server needed)

```bash
node --test tests/schema.test.mjs
```

Checks that the D1 migration defines the 14 entities, the FTS5 index, the three
languages and the `ai_draft` review rule.

## 2. API smoke gate (needs the Worker)

```bash
cd worker
npm run dev
# in a second terminal, from the repository root:
BASE_URL=http://127.0.0.1:8787 node --test tests/smoke.test.mjs
```

Set `SKIP_API_TESTS=1` to skip this gate.

## 3. Type gate

```bash
cd worker
npm run typecheck
```

## Later phases

Add these gates when the routes exist: insert and read a concept, statement
authorship rules, tag moderation, rights checks, and Astro/Pages build.
