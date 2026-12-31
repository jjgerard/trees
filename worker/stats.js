// What the owner's dashboard shows (dashboard.html): photos read, accounts and classes, and visits to the site.
import { licence, isClass, classSize, poolOf, allowance } from './accounts.js';

const DAY = 864e5, TOP = 50;
// accounts made by trying out the built-in practice learning system (lti-demo.js): not people, so not counted
const PRACTICE = "(u.provider = 'lti' AND u.subject LIKE '%/lti/demo|%')";
const KEPT = 180, WIDEST = 90;                                   // days Cloudflare keeps, and the most it gives at once
const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;
const one = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).first();
const iso = t => new Date(t).toISOString().slice(0, 10);
const daysFrom = (start, n) => Array.from({ length: n }, (_, i) => iso(start + i * DAY));
// The dates asked for (the last 30 days if none, or nonsense), and as many days just before them to compare with
function period(body) {
  const today = Date.parse(iso(Date.now()));
  const date = v => (/^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(v) : NaN);
  let to = date(body.to), from = date(body.from);
  if (!(to <= today)) to = today;
  if (!(from <= to)) from = to - 29 * DAY;
  from = Math.max(from, today - KEPT * DAY, to - (WIDEST - 1) * DAY);
  to = Math.max(to, from);
  const n = Math.round((to - from) / DAY) + 1;
  return { days: daysFrom(from, n), before: daysFrom(from - n * DAY, n) };
}
const series = (days, rows) => { const by = new Map(rows.map(r => [r.day, r.n])); return days.map(day => ({ day, n: by.get(day) || 0 })); };
// a part that is not set up yet (a missing table, say) says so instead of taking the whole page down
const part = async make => { try { return await make(); } catch (e) { console.log(e.message); return { error: e.message }; } };

async function photos(env, { days, before }) {
  const month = iso(Date.now()).slice(0, 7);
  const rows = await all(env, 'SELECT day, kind, count AS n FROM reads WHERE day >= ? AND day <= ?', days[0], days.at(-1));
  const { n: earlier } = await one(env, 'SELECT COALESCE(SUM(count), 0) AS n FROM reads WHERE day >= ? AND day < ?', before[0], days[0]);
  const sum = key => rows.reduce((m, r) => m.set(r[key], (m.get(r[key]) || 0) + r.n), new Map());
  // monthly plans count by month and class places by day; the classes' shared pools are listed with the classes
  const users = await all(env, `SELECT u.id, u.email, u.verified, u.credits, SUM(g.count) AS used FROM usage g JOIN users u ON u.id = g.user_id
    WHERE g.period = ? OR g.period LIKE ? GROUP BY u.id HAVING used > 0 ORDER BY used DESC LIMIT ${TOP}`, month, month + '-%');
  const accounts = [];
  for (const u of users) {
    const l = await licence(env, u);
    accounts.push({ email: u.email, plan: l.free ? 'free' : l.plan, used: u.used, limit: l.plan && !isClass(l.plan) ? allowance(env, l.plan) : null, credits: u.credits });
  }
  return { before: earlier, days: series(days, [...sum('day')].map(([day, n]) => ({ day, n }))), kinds: Object.fromEntries(sum('kind')), accounts };
}

async function people(env, { days, before }) {
  const since = Date.parse(days[0]);
  const { n: total } = await one(env, `SELECT COUNT(*) AS n FROM users u WHERE NOT ${PRACTICE}`);
  const { n: practice } = await one(env, `SELECT COUNT(*) AS n FROM users u WHERE ${PRACTICE}`);
  // online classes are optional, so their tables may not be there
  const tally = async sql => { try { return new Map((await all(env, sql)).map(r => [r.id, r.n])); } catch { return new Map(); } };
  const joined = await tally('SELECT user_id AS id, COUNT(*) AS n FROM enrolments GROUP BY user_id');
  const published = await tally('SELECT owner_id AS id, COUNT(*) AS n FROM courses GROUP BY owner_id');
  const accounts = [];
  for (const u of await all(env, `SELECT u.id, u.email, u.verified, u.provider, u.created, u.credits FROM users u WHERE NOT ${PRACTICE} ORDER BY u.created DESC LIMIT 200`)) {
    const l = await licence(env, u);
    accounts.push({ email: u.email, via: u.provider, created: u.created, plan: l.free ? 'free' : l.plan, credits: u.credits, joined: joined.get(u.id) || 0, published: published.get(u.id) || 0 });
  }
  const signups = await all(env, `SELECT date(u.created / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM users u WHERE u.created >= ? AND u.created < ? AND NOT ${PRACTICE} GROUP BY day`, since, Date.parse(days.at(-1)) + DAY);
  const { n: earlier } = await one(env, `SELECT COUNT(*) AS n FROM users u WHERE u.created >= ? AND u.created < ? AND NOT ${PRACTICE}`, Date.parse(before[0]), since);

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
  return { total, practice, accounts, before: earlier, days: series(days, signups), classes, monthly, sold };
}

async function online(env) {
  return { courses: await all(env, `SELECT c.title, u.email,
      (SELECT COUNT(*) FROM enrolments e WHERE e.course = c.id) AS students,
      (SELECT COUNT(*) FROM attempts a WHERE a.course = c.id) AS answers,
      (SELECT MAX(a.updated) FROM attempts a WHERE a.course = c.id) AS active
    FROM courses c LEFT JOIN users u ON u.id = c.owner_id WHERE u.id IS NULL OR NOT ${PRACTICE} ORDER BY students DESC, c.updated DESC LIMIT ${TOP}`) };
}

// Cloudflare Web Analytics. What the page can filter by, and what Cloudflare calls each:
const FIELDS = { countries: 'countryName', pages: 'requestPath', referrers: 'refererHost', devices: 'deviceType', browsers: 'userAgentBrowser', systems: 'userAgentOs' };
const text = v => JSON.stringify(String(v).slice(0, 300));          // a JSON string is a GraphQL string

// The sites that carry the counting code, and where each is served. Copies being tried out on someone's computer are
// counted too, so only these addresses are asked for. To add a site, give it a line here.
const HOST = 'jjgerard.github.io/';
const SITES = { LingOnline: ['lingonline.org/', HOST + 'trees/'],
  ...Object.fromEntries(['ai-teaching-use-cases', 'animal-language', 'games', 'language-atlas', 'northern-ireland', 'research-toolkit',
    'shapes', 'timetables', 'trial-and-error'].map(name => [name, [HOST + name + '/']])) };
const split = address => { const i = address.indexOf('/'); return [address.slice(0, i), address.slice(i)]; };
const siteOf = (host, path) => Object.keys(SITES).find(name => SITES[name].some(a => { const [h, p] = split(a); return h === host && path.startsWith(p); }));
// every site, or just the one chosen
function ours(chosen) {
  const addresses = Object.hasOwn(SITES, chosen || '') ? SITES[chosen] : Object.values(SITES).flat();
  return '{ OR: [' + addresses.map(a => { const [host, path] = split(a); return `{ requestHost: ${text(host)}, requestPath_like: ${text(path + '%')} }`; }).join(', ') + '] }';
}

// -> { hourly, now, before (totals), series, earlier (the period before, point for point), countries, pages, ... }
async function visits(env, { days, before }, { filters = {}, bots = false }) {
  const { CF_API_TOKEN: key, CF_ACCOUNT_ID: account, CF_SITE_TAG: site } = env;
  if (!key || !account || !site) return { off: true };
  const hourly = days.length <= 7, pick = 'rumPageloadEventsAdaptiveGroups';
  const where = span => {
    const and = [ours(filters?.sites), `{ siteTag: ${text(site)} }`, `{ date_geq: ${text(span[0])}, date_leq: ${text(span.at(-1))} }`];
    if (!bots) and.push('{ userAgentBrowser_neq: "ChromeHeadless" }');
    for (const [name, field] of Object.entries(FIELDS)) if (typeof filters?.[name] === 'string') and.push(`{ ${field}: ${text(filters[name])} }`);
    return `filter: { AND: [${and.join(', ')}] }`;
  };
  const at = hourly ? 'datetimeHour' : 'date';
  const ask = (name, span, dimension, limit, order) => `${name}: ${pick}(limit: ${limit}, ${where(span)}${order ? `, orderBy: [${order}]` : ''}) { count sum { visits }${dimension ? ` dimensions { ${dimension} }` : ''} }`;
  const query = `query { viewer { accounts(filter: { accountTag: ${text(account)} }) {
    ${ask('series', days, at, 5000)} ${ask('earlier', before, at, 5000)}
    ${ask('sites', days, 'requestHost requestPath', 5000)}
    ${Object.entries(FIELDS).map(([name, field]) => ask(name, days, field, 25, name === 'pages' ? 'count_DESC' : 'sum_visits_DESC')).join(' ')}
  } } }`;
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) });
  const d = await r.json();
  const got = d.data?.viewer?.accounts?.[0];
  if (d.errors?.length || !got) throw new Error(d.errors?.[0]?.message || 'Cloudflare sent no figures (' + r.status + ')');

  const points = (span, groups) => {
    const slots = hourly ? span.flatMap(day => Array.from({ length: 24 }, (_, h) => `${day}T${String(h).padStart(2, '0')}:00:00Z`)) : span;
    const by = new Map(groups.map(g => [g.dimensions[at], g]));
    return slots.map(t => ({ t, visits: by.get(t)?.sum.visits || 0, views: by.get(t)?.count || 0 }));
  };
  const series = points(days, got.series), earlier = points(before, got.earlier);
  const totals = list => list.reduce((n, p) => ({ visits: n.visits + p.visits, views: n.views + p.views }), { visits: 0, views: 0 });
  const table = name => got[name].map(g => ({ key: g.dimensions[FIELDS[name]], visits: g.sum.visits, views: g.count }));
  // Cloudflare knows addresses and paths, not sites, so those are added up here
  const sites = new Map();
  for (const g of got.sites) {
    const key = siteOf(g.dimensions.requestHost, g.dimensions.requestPath);
    if (!key) continue;
    const s = sites.get(key) || { key, visits: 0, views: 0 };
    s.visits += g.sum.visits; s.views += g.count; sites.set(key, s);
  }
  return { sites: [...sites.values()].sort((a, b) => b.views - a.views), hourly, now: totals(series), before: totals(earlier), series, earlier,
    ...Object.fromEntries(Object.keys(FIELDS).map(name => [name, table(name)])) };
}

export async function stats(env, body = {}) {
  const span = period(body);
  const [p, a, o, v] = await Promise.all([part(() => photos(env, span)), part(() => people(env, span)), part(() => online(env)), part(() => visits(env, span, body))]);
  return { made: Date.now(), from: span.days[0], to: span.days.at(-1), photos: p, people: a, online: o, visits: v };
}
