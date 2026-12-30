-- Accounts for the paid photo features (Cloudflare D1). Times are milliseconds since 1970.
-- An account is one way of signing in: `subject` is the permanent Microsoft or Google id (never their email), or the address a code was sent to.
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, provider TEXT NOT NULL, subject TEXT NOT NULL, email TEXT NOT NULL, verified INTEGER NOT NULL, created INTEGER NOT NULL, credits INTEGER NOT NULL DEFAULT 0, UNIQUE (provider, subject));
-- a sign-in in progress (kind 'state'), then the one-use code handed back to the site (kind 'code')
CREATE TABLE IF NOT EXISTS logins (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, provider TEXT, nonce TEXT, challenge TEXT NOT NULL, user_id TEXT, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS codes (email TEXT PRIMARY KEY, hash TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL, sent INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan TEXT NOT NULL, status TEXT NOT NULL, paid_until INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS subscriptions_user ON subscriptions (user_id);
-- an instructor's licence covers their students: one invitation code per instructor, and who has used it
CREATE TABLE IF NOT EXISTS classes (owner_id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS members (user_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, joined INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS members_owner ON members (owner_id);
-- things paid for once: a bundle of photos (plan is null) or a semester's licence; given out when PayPal says the money is taken
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, photos INTEGER NOT NULL, plan TEXT, status TEXT NOT NULL, created INTEGER NOT NULL);
-- photos read per person: per day ('2027-03-09') or per month ('2027-03'), whichever their plan counts
CREATE TABLE IF NOT EXISTS usage (user_id TEXT NOT NULL, period TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (user_id, period));
-- photos read per day and kind ('tree', 'gloss', 'ipa', 'rules'), for the owner's dashboard; not tied to anyone
CREATE TABLE IF NOT EXISTS reads (day TEXT NOT NULL, kind TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, kind));
