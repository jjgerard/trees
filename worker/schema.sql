-- Accounts for the paid photo features (Cloudflare D1). Times are milliseconds since 1970.
-- An account is one way of signing in: `subject` is the permanent Microsoft or Google id (never their email), or the address a code was sent to.
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, provider TEXT NOT NULL, subject TEXT NOT NULL, email TEXT NOT NULL, verified INTEGER NOT NULL, created INTEGER NOT NULL, UNIQUE (provider, subject));
-- a sign-in in progress (kind 'state'), then the one-use code handed back to the site (kind 'code')
CREATE TABLE IF NOT EXISTS logins (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, provider TEXT, nonce TEXT, challenge TEXT NOT NULL, user_id TEXT, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL, sent INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, status TEXT NOT NULL, paid_until INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS subscriptions_user ON subscriptions (user_id);
