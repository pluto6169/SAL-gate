-- SAL Gate - remove the placeholder importer publisher from the six sources whose
-- pages could not be verified (blocked / gone / not found), so no source keeps
-- "مستورد القاموس v2" as its publisher. Author, year and identifier stay null.
UPDATE sources
SET author_agent_id = NULL,
    publisher_agent_id = NULL,
    year = NULL,
    identifier = NULL,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE public_id IN (
  'SAL-SRC-000008',
  'SAL-SRC-000034',
  'SAL-SRC-000040',
  'SAL-SRC-000046',
  'SAL-SRC-000049',
  'SAL-SRC-000055'
);
