-- The learning-system connection (lti.js). Adds to schema.sql and schema-courses.sql. Times are milliseconds since 1970.
-- One row for each institution that has registered the tool.
CREATE TABLE IF NOT EXISTS lti_platforms (issuer TEXT NOT NULL, client_id TEXT NOT NULL, deployment_id TEXT NOT NULL DEFAULT '', auth_url TEXT NOT NULL, token_url TEXT NOT NULL, jwks_url TEXT NOT NULL, PRIMARY KEY (issuer, client_id));
-- a launch in progress, and the one-use code handed to the page (also the picker's memory of where to send its answer)
CREATE TABLE IF NOT EXISTS lti_states (hash TEXT PRIMARY KEY, issuer TEXT NOT NULL, client_id TEXT NOT NULL, nonce TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS lti_codes (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, data TEXT NOT NULL, expires INTEGER NOT NULL);
-- a week an instructor added to a course, answers included, and where each student's mark for it goes
CREATE TABLE IF NOT EXISTS lti_picks (id TEXT PRIMARY KEY, issuer TEXT NOT NULL, owner_id TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS lti_grades (course TEXT NOT NULL, user_id TEXT NOT NULL, issuer TEXT NOT NULL, client_id TEXT NOT NULL, subject TEXT NOT NULL, lineitem TEXT NOT NULL, PRIMARY KEY (course, user_id));
-- the practice learning system (lti-demo.js)
CREATE TABLE IF NOT EXISTS lti_demo (run TEXT NOT NULL, kind TEXT NOT NULL, key TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (run, kind, key));
