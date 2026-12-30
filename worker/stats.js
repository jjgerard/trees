// What the owner's dashboard shows (dashboard.html): photos read, accounts and classes, and visits to the site.
import { licence, isClass, classSize, poolOf, allowance } from './accounts.js';

const DAYS = 30, DAY = 864e5, TOP = 50;
const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;
const one = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).first();
const iso = t => new Date(t).toISOString().slice(0, 10);
const lastDays = () => Array.from({ length: DAYS }, (_, i) => iso(Date.now() - (DAYS - 1 - i) * DAY));
const series = (days, rows) => { const by = new Map(rows.map(r => [r.day, r.n])); return days.map(day => ({ day, n: by.get(day) || 0 })); };
// a part that is not set up yet (a missing table, say) says so instead of taking the whole page down
const part = async make => { try { return await make(); } catch (e) { console.log(e.message); return { error: e.message }; } };

async function photos(env, days) {
  const month = iso(Date.now()).slice(0, 7);
  const rows = await all(env, 'SELECT day, kind, count AS n FROM reads WHERE day >= ?', days[0]);
  const sum = key => rows.reduce((m, r) => m.set(r[key], (m.get(r[key]) || 0) + r.n), new Map());
  // monthly plans count by month and class places by day; the classes' shared pools are listed with the classes
  const users = await all(env, `SELECT u.id, u.email, u.verified, u.credits, SUM(g.count) AS used FROM usage g JOIN users u ON u.id = g.user_id
    WHERE g.period = ? OR g.period LIKE ? GROUP BY u.id HAVING used > 0 ORDER BY used DESC LIMIT ${TOP}`, month, month + '-%');
  const accounts = [];
  for (const u of users) {
    const l = await licence(env, u);
    accounts.push({ email: u.email, plan: l.free ? 'free' : l.plan, used: u.used, limit: l.plan && !isClass(l.plan) ? allowance(env, l.plan) : null, credits: u.credits });
  }
  return { days: series(days, [...sum('day')].map(([day, n]) => ({ day, n }))), kinds: Object.fromEntries(sum('kind')), accounts };
}

async function people(env, days) {
  const since = Date.parse(days[0]);
  const { n: total } = await one(env, 'SELECT COUNT(*) AS n FROM users');
  const joined = await all(env, "SELECT date(created / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM users WHERE created >= ? GROUP BY day", since);

  const classes = [];
  const owners = await all(env, `SELECT u.id, u.email, u.verified FROM users u
    WHERE u.id IN (SELECT owner_id FROM classes) OR u.id IN (SELECT user_id FROM subscriptions WHERE plan LIKE 'class%')`);
  for (const u of owners) {
    const l = await licence(env, u);
    if (!isClass(l.plan)) continue;
    const pool = poolOf(env, u, l);
    const { n } = await one(env, 'SELECT COUNT(*) AS n FROM members WHERE owner_id = ?', u.id);
    const used = (await one(env, 'SELECT count FROM usage WHERE user_id = ? AND period = ?', u.id, pool.period))?.count || 0;
    classes.push({ email: u.email, free: l.free, students: n, seats: classSize(env, l.plan).seats, used, limit: pool.limit, until: l.free ? null : l.until });
  }

  const monthly = await all(env, "SELECT plan, COUNT(*) AS n FROM subscriptions WHERE status = 'ACTIVE' GROUP BY plan");
  const sold = await all(env, "SELECT COALESCE(plan, 'pack') AS plan, COUNT(*) AS n FROM orders WHERE status = 'PAID' GROUP BY 1");
  return { total, days: series(days, joined), classes, monthly, sold };
}

async function online(env) {
  return { courses: await all(env, `SELECT c.title, u.email,
      (SELECT COUNT(*) FROM enrolments e WHERE e.course = c.id) AS students,
      (SELECT COUNT(*) FROM attempts a WHERE a.course = c.id) AS answers,
      (SELECT MAX(a.updated) FROM attempts a WHERE a.course = c.id) AS active
    FROM courses c LEFT JOIN users u ON u.id = c.owner_id ORDER BY students DESC, c.updated DESC LIMIT ${TOP}`) };
}

// Cloudflare Web Analytics, the same counts its own dashboard has (see README.md for the three settings)
async function visits(env, days) {
  const { CF_API_TOKEN: key, CF_ACCOUNT_ID: account, CF_SITE_TAG: site } = env;
  if (!key || !account || !site) return { off: true };
  const pick = 'rumPageloadEventsAdaptiveGroups';
  // only the site's own addresses: copies being tried out on someone's computer are counted by Cloudflare too
  const hosts = (env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim().replace(/^https?:\/\//, '')).filter(Boolean);
  const filter = 'filter: { siteTag: $site, date_geq: $since, date_leq: $until, requestHost_in: $hosts }';
  const query = `query ($account: string!, $site: string!, $since: Date!, $until: Date!, $hosts: [string!]) { viewer { accounts(filter: { accountTag: $account }) {
    days: ${pick}(limit: 100, ${filter}) { count sum { visits } dimensions { date } }
    where: ${pick}(limit: 1000, ${filter}) { count sum { visits } dimensions { date countryName } }
    countries: ${pick}(limit: 10, ${filter}, orderBy: [sum_visits_DESC]) { count sum { visits } dimensions { countryName } }
  } } }`;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { account, site, since: days[0], until: days.at(-1), hosts } }) });
  const d = await r.json();
  const got = d.data?.viewer?.accounts?.[0];
  if (d.errors?.length || !got) throw new Error(d.errors?.[0]?.message || 'Cloudflare sent no figures (' + r.status + ')');
  return {
    days: series(days, got.days.map(g => ({ day: g.dimensions.date, n: g.sum.visits }))),
    views: got.days.reduce((n, g) => n + g.count, 0),
    where: got.where.map(g => ({ day: g.dimensions.date, country: g.dimensions.countryName || 'Unknown', visits: g.sum.visits, views: g.count })),
    countries: got.countries.map(g => ({ country: g.dimensions.countryName || 'Unknown', visits: g.sum.visits, views: g.count })),
  };
}

export async function stats(env) {
  const days = lastDays();
  const [p, a, o, v] = await Promise.all([part(() => photos(env, days)), part(() => people(env, days)), part(() => online(env)), part(() => visits(env, days))]);
  return { made: Date.now(), photos: p, people: a, online: o, visits: v };
}
