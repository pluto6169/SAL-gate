-- SAL Gate - source metadata from the official live pages (author, year,
-- publisher, identifier, source_type). Author and publisher are stored as
-- agents (FK author_agent_id / publisher_agent_id), so this migration first
-- creates the verified publisher/author agents, then updates the 54 published
-- sources by public_id only. Fields that could not be verified on the source
-- page stay null (see the task report).
--
-- Agents are matched by display_name, so the migration is safe on a database
-- where the same agent already exists. No public_id is changed.

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'International Organization for Standardization (ISO)', 'international organization for standardization (iso)'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'International Organization for Standardization (ISO)');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'World Wide Web Consortium (W3C)', 'world wide web consortium (w3c)'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'UNESCO', 'unesco'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'UNESCO');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Library of Congress Network Development and MARC Standards Office', 'library of congress network development and marc standards office'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Library of Congress Network Development and MARC Standards Office');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Library of Congress', 'library of congress'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Library of Congress');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'IFLA ISBD Review Group', 'ifla isbd review group'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'IFLA ISBD Review Group');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'International Federation of Library Associations and Institutions (IFLA)', 'international federation of library associations and institutions (ifla)'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'International Federation of Library Associations and Institutions (IFLA)');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Dublin Core Metadata Initiative', 'dublin core metadata initiative'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Dublin Core Metadata Initiative');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Bibliothèque nationale de France (BnF)', 'bibliothèque nationale de france (bnf)'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Bibliothèque nationale de France (BnF)');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'person', 'Joan M. Reitz', 'joan m. reitz'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Joan M. Reitz');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Libraries Unlimited', 'libraries unlimited'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Libraries Unlimited');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Open Archives Initiative', 'open archives initiative'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Open Archives Initiative');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'International DOI Foundation', 'international doi foundation'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'International DOI Foundation');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'ORCID', 'orcid'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'ORCID');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Elsevier', 'elsevier'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Elsevier');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Clarivate', 'clarivate'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Clarivate');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Google', 'google'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Google');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'OCLC', 'oclc'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'OCLC');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'UDC Consortium', 'udc consortium'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'UDC Consortium');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'person', 'T. Berners-Lee et al.', 't. berners-lee et al.'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'T. Berners-Lee et al.');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'person', 'Daniel Atherton et al.', 'daniel atherton et al.'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Daniel Atherton et al.');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'National Institute of Standards and Technology (NIST)', 'national institute of standards and technology (nist)'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'National Institute of Standards and Technology (NIST)');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'person', 'Chloe Autio et al.', 'chloe autio et al.'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Chloe Autio et al.');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Independent International Scientific Panel on AI', 'independent international scientific panel on ai'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Independent International Scientific Panel on AI');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Google Cloud', 'google cloud'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Google Cloud');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Harvard T.H. Chan School of Public Health', 'harvard t.h. chan school of public health'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Harvard T.H. Chan School of Public Health');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Apple', 'apple'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Apple');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'NVIDIA Corporation', 'nvidia corporation'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'NVIDIA Corporation');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Digital Preservation Coalition', 'digital preservation coalition'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Digital Preservation Coalition');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'IIIF Consortium', 'iiif consortium'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'IIIF Consortium');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Coalition for Content Provenance and Authenticity (C2PA)', 'coalition for content provenance and authenticity (c2pa)'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Coalition for Content Provenance and Authenticity (C2PA)');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'CASRAI', 'casrai'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'CASRAI');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'University of Oxford', 'university of oxford'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'University of Oxford');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'University of Cambridge', 'university of cambridge'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'University of Cambridge');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'person', 'Mark D. Wilkinson et al.', 'mark d. wilkinson et al.'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Mark D. Wilkinson et al.');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'Springer Science and Business Media LLC', 'springer science and business media llc'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Springer Science and Business Media LLC');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'person', 'Dawei Lin et al.', 'dawei lin et al.'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'Dawei Lin et al.');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'CoreTrustSeal', 'coretrustseal'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'CoreTrustSeal');

INSERT INTO agents (public_id, agent_type, display_name, display_name_normalized)
SELECT 'SAL-AGT-' || printf('%06d', COALESCE(MAX(CAST(SUBSTR(public_id, 9) AS INTEGER)), 0) + 1),
       'organization', 'RFC Editor', 'rfc editor'
FROM agents
WHERE NOT EXISTS (SELECT 1 FROM agents WHERE display_name = 'RFC Editor');

UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'International Organization for Standardization (ISO)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'International Organization for Standardization (ISO)'), year = 2017, identifier = 'ISO 5127:2017', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000001';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), year = 2009, identifier = 'http://www.w3.org/TR/2009/REC-skos-reference-20090818/', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000002';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), year = 2009, identifier = 'http://www.w3.org/TR/2009/NOTE-skos-primer-20090818/', source_type = 'report', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000003';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'UNESCO'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'UNESCO'), source_type = 'dataset', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000004';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress Network Development and MARC Standards Office'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000005';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress Network Development and MARC Standards Office'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), year = 1999, source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000006';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'IFLA ISBD Review Group'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'International Federation of Library Associations and Institutions (IFLA)'), year = 2011, source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000007';
UPDATE sources SET source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000008';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Dublin Core Metadata Initiative'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Dublin Core Metadata Initiative'), year = 2020, identifier = 'http://dublincore.org/specifications/dublin-core/dcmi-terms/2020-01-20/', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000009';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Bibliothèque nationale de France (BnF)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Bibliothèque nationale de France (BnF)'), source_type = 'dataset', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000010';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Bibliothèque nationale de France (BnF)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Bibliothèque nationale de France (BnF)'), source_type = 'dataset', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000011';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000012';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Joan M. Reitz'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Libraries Unlimited'), year = 2004, source_type = 'book', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000013';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000014';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000015';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Library of Congress'), year = 2015, source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000016';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'International Organization for Standardization (ISO)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'International Organization for Standardization (ISO)'), year = 2025, identifier = 'ISO 14721:2025', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000017';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Open Archives Initiative'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Open Archives Initiative'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000019';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'International DOI Foundation'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'International DOI Foundation'), year = 2025, identifier = '10.1000/182', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000020';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'ORCID'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'ORCID'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000021';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Elsevier'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Elsevier'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000022';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Elsevier'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Elsevier'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000023';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Clarivate'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Clarivate'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000024';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Google'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Google'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000025';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'OCLC'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'OCLC'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000026';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'UDC Consortium'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'UDC Consortium'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000027';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'T. Berners-Lee et al.'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'RFC Editor'), year = 2005, identifier = 'RFC 3986', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000028';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Daniel Atherton et al.'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'National Institute of Standards and Technology (NIST)'), year = 2023, identifier = '10.6028/NIST.AI.100-3', source_type = 'report', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000029';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Chloe Autio et al.'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'National Institute of Standards and Technology (NIST)'), year = 2024, identifier = '10.6028/NIST.AI.600-1', source_type = 'report', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000030';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'National Institute of Standards and Technology (NIST)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'National Institute of Standards and Technology (NIST)'), year = 2023, source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000031';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'UNESCO'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'UNESCO'), year = 2021, source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000032';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Independent International Scientific Panel on AI'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Independent International Scientific Panel on AI'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000033';
UPDATE sources SET source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000034';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Google Cloud'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Google'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000035';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Google'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Google'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000036';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Harvard T.H. Chan School of Public Health'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Harvard T.H. Chan School of Public Health'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000037';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Apple'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Apple'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000038';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'NVIDIA Corporation'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'NVIDIA Corporation'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000039';
UPDATE sources SET source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000040';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Digital Preservation Coalition'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Digital Preservation Coalition'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000041';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'IIIF Consortium'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'IIIF Consortium'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000042';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), year = 2013, identifier = 'http://www.w3.org/TR/2013/REC-prov-o-20130430/', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000043';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'World Wide Web Consortium (W3C)'), year = 2017, identifier = 'https://www.w3.org/TR/2017/REC-annotation-model-20170223/', source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000044';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Coalition for Content Provenance and Authenticity (C2PA)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Coalition for Content Provenance and Authenticity (C2PA)'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000045';
UPDATE sources SET source_type = 'report', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000046';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'CASRAI'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'CASRAI'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000047';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'University of Oxford'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'University of Oxford'), source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000048';
UPDATE sources SET source_type = 'report', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000049';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'University of Cambridge'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'University of Cambridge'), source_type = 'report', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000050';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Mark D. Wilkinson et al.'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Springer Science and Business Media LLC'), year = 2016, identifier = '10.1038/sdata.2016.18', source_type = 'journal_article', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000051';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Dawei Lin et al.'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Springer Science and Business Media LLC'), year = 2020, identifier = '10.1038/s41597-020-0486-7', source_type = 'journal_article', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000052';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'CoreTrustSeal'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'CoreTrustSeal'), year = 2026, source_type = 'website', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000053';
UPDATE sources SET author_agent_id = (SELECT id FROM agents WHERE display_name = 'Coalition for Content Provenance and Authenticity (C2PA)'), publisher_agent_id = (SELECT id FROM agents WHERE display_name = 'Coalition for Content Provenance and Authenticity (C2PA)'), source_type = 'standard', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000054';
UPDATE sources SET source_type = 'report', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE public_id = 'SAL-SRC-000055';
