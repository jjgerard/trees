-- Online courses (courses.js). Adds to schema.sql and leaves its tables alone. Times are milliseconds since 1970.
-- `body` is the whole course as JSON, answers included; it is never sent to students as it stands.
CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL, code TEXT NOT NULL UNIQUE, body TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS courses_owner ON courses (owner_id);
CREATE TABLE IF NOT EXISTS enrolments (course TEXT NOT NULL, user_id TEXT NOT NULL, name TEXT NOT NULL, number TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY (course, user_id));
CREATE INDEX IF NOT EXISTS enrolments_user ON enrolments (user_id);
CREATE TABLE IF NOT EXISTS attempts (course TEXT NOT NULL, user_id TEXT NOT NULL, question TEXT NOT NULL, hash TEXT NOT NULL, entry TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY (course, user_id, question));
-- every answer a student has checked, for their teacher (`attempts` keeps only where each question has got to)
CREATE TABLE IF NOT EXISTS attempt_log (course TEXT NOT NULL, user_id TEXT NOT NULL, question TEXT NOT NULL, hash TEXT NOT NULL, answer TEXT NOT NULL, pass INTEGER NOT NULL, notes TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS attempt_log_who ON attempt_log (course, user_id, question);
