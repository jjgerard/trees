// Accounts and PayPal subscriptions for the photo features. People sign in with Microsoft, Google or a code sent by email (no passwords here);
// PayPal is the record of who has paid, and is asked again whenever a webhook says something changed.
import { courses, coursesOn, forget } from './courses.js';
import { ltiOn, pushScore } from './lti.js';
import { stats } from './stats.js';

const DAY = 864e5, SIGNIN_LIFE = 10 * 60e3, CODE_LIFE = 15 * 60e3, SESSION_LIFE = 90 * DAY;

// Everything here is off until REQUIRE_SUBSCRIPTION is "true", so the Worker can be deployed before it is set up.
export const paid = env => env.REQUIRE_SUBSCRIPTION === 'true' && !!env.DB;

const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const one = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).first();
const run = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).run();
const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;

// ---------------------------------------------------------------- who is asking
export async function userOf(req, env) {
  const token = /^Bearer ([0-9a-f]{64})$/.exec(req.headers.get('Authorization') || '')?.[1];
  if (!token) return null;
  return one(env, 'SELECT u.id, u.email, u.verified, u.provider FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires > ?', await sha(token), Date.now());
}

// The plans. There are two sizes of instructor's licence, each with its own number of students and of photos a semester shared
// by the whole class. A licence is paid for once, lasts six months and then stops; it also lets in the students who use the
// instructor's link, for as long as it lasts. Buying again adds six months and a fresh lot of photos.
// The individual plans are flat rates for one person, a number of photos a month. Anyone may instead (or as well) pay
// per photo, in bundles bought once. A place on the free list counts as the larger licence.
const TIERS = { low: 'LOW', medium: 'MEDIUM', high: 'HIGH' };
const CLASSES = { class30: ['30', 30, 300], class60: ['60', 60, 600] };                  // setting suffix, students, photos a semester
export const isClass = plan => Object.hasOwn(CLASSES, plan || '');
export const classSize = (env, plan) => { const [n, seats, photos] = CLASSES[plan];
  return { seats: Number(env['SEATS_CLASS' + n]) || seats, photos: Number(env['PHOTOS_CLASS' + n]) || photos }; };
const SEMESTER_MONTHS = 6;
const amount = value => /^\d+(\.\d\d)?$/.test(value || '');
const currency = env => env.CURRENCY || 'GBP';
// what a licence costs, or null when that size is not on sale
const classPrice = (env, plan) => { const value = env['PRICE_' + plan.toUpperCase()]; return amount(value) ? { price: value, currency: currency(env) } : null; };
const planIds = env => ({ ...Object.fromEntries(Object.entries(TIERS).map(([k, v]) => [k, env['PAYPAL_PLAN_' + v]])) });
export const allowance = (env, plan) => Number(env['PHOTOS_' + TIERS[plan]]) || { low: 20, medium: 100, high: 500 }[plan];
export const plans = env => [
  ...Object.keys(CLASSES).filter(kind => classPrice(env, kind)).map(kind => ({ kind, amount: classPrice(env, kind), ...classSize(env, kind) })),
  ...Object.entries(planIds(env)).filter(([, id]) => id).map(([kind]) => ({ kind, price: env['PRICE_' + TIERS[kind]] || '', photos: allowance(env, kind) })),
];
export const pack = env => (amount(env.PACK_PRICE) ? { price: env.PACK_PRICE, currency: currency(env), photos: Number(env.PACK_PHOTOS) || 10 } : null);
// a list of account ids (shown in their account window) or of emails the provider vouches for
export const listed = (setting, user) => {
  const list = (setting || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
  return list.includes(user.id) || (!!user.verified && list.includes(user.email));
};
// -> { subscribed (may read photos), plan (their own: 'class30', 'class60', a tier or null), until, free, renews, monthly (the
// plan being paid monthly) and subscription (its id), teacher, credits }
export async function licence(env, user) {
  // people let in without paying
  const free = listed(env.FREE_ACCOUNTS, user);
  const subs = await all(env, 'SELECT id, plan, status, paid_until FROM subscriptions WHERE user_id = ?', user.id);
  // paying now, or with time already paid for still to run: a cancelled plan, or a licence bought once
  const running = subs.filter(s => s.status === 'ACTIVE' || (['CANCELLED', 'PAID'].includes(s.status) && s.paid_until > Date.now()));
  const rank = p => ['low', 'medium', 'high', 'class30', 'class60'].indexOf(p);
  running.sort((a, b) => rank(b.plan) - rank(a.plan) || (b.status === 'ACTIVE') - (a.status === 'ACTIVE') || b.paid_until - a.paid_until);
  const live = running[0], paying = running.find(s => s.status === 'ACTIVE');
  return { plan: free ? 'class60' : live?.plan || null, until: live?.paid_until || null, free, renews: !!paying, monthly: paying?.plan || null, subscription: paying?.id || null };
}

export async function standing(env, user) {
  const own = await licence(env, user);
  let teacher = null;
  if (!isClass(own.plan)) teacher = (await teacherOf(env, user))?.email || null;
  const { credits } = await one(env, 'SELECT credits FROM users WHERE id = ?', user.id);
  return { ...own, subscribed: !!own.plan || !!teacher || credits > 0, teacher, credits };
}

// the instructor whose class this person is in, if that licence is still running
async function teacherOf(env, user) {
  const t = await one(env, 'SELECT u.id, u.email, u.verified FROM members m JOIN users u ON u.id = m.owner_id WHERE m.user_id = ?', user.id);
  const l = t && await licence(env, t);
  return l && isClass(l.plan) ? { ...t, licence: l } : null;
}
// The photos a class shares: a fresh lot each time the licence is renewed (each half of the calendar year for a free one).
export const poolOf = (env, owner, l) => ({ owner, limit: classSize(env, l.plan).photos,
  period: 'class:' + (l.free ? thisMonth().slice(0, 4) + (new Date().getUTCMonth() < 6 ? '-first' : '-second') : l.until ? new Date(l.until).toISOString().slice(0, 10) : 'new') });
const inviteCode = () => [...crypto.getRandomValues(new Uint8Array(10))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
async function classOf(env, user, l) {
  await run(env, 'INSERT OR IGNORE INTO classes (owner_id, code) VALUES (?, ?)', user.id, inviteCode());
  const { code } = await one(env, 'SELECT code FROM classes WHERE owner_id = ?', user.id);
  const { n } = await one(env, 'SELECT COUNT(*) AS n FROM members WHERE owner_id = ?', user.id);
  const pool = poolOf(env, user, l);
  return { code, students: n, seats: classSize(env, l.plan).seats, photos: pool.limit, left: Math.max(0, pool.limit - await used(env, user, pool.period)) };
}

const thisDay = () => new Date().toISOString().slice(0, 10), thisMonth = () => new Date().toISOString().slice(0, 7);
async function used(env, user, period) {
  return (await one(env, 'SELECT count FROM usage WHERE user_id = ? AND period = ?', user.id, period))?.count || 0;
}
// adds one if there is room, in a single statement, so two photos at once cannot both take the last place
async function take(env, user, period, limit) {
  const r = await run(env, 'INSERT INTO usage (user_id, period, count) VALUES (?, ?, 1) ON CONFLICT (user_id, period) DO UPDATE SET count = count + 1 WHERE count < ?', user.id, period, limit);
  return r.meta.changes > 0;
}

// Takes one photo from whatever the person has: their plan's allowance first, then a photo they have paid for.
// -> { refund } to give it back if the photo could not be read, or { error, status }
export async function takePhoto(env, user, now) {
  await run(env, "DELETE FROM usage WHERE period < ?", thisMonth());        // the classes' yearly counts sort after any date, so stay
  const back = (owner, period) => run(env, 'UPDATE usage SET count = count - 1 WHERE user_id = ? AND period = ?', owner.id, period);
  let why = 'You have no photos left.';
  // a class place costs a student nothing, so it is used first: within their own day's limit and what the class has left
  const own = isClass(now.plan), teacher = own ? null : await teacherOf(env, user);
  if (own || teacher) {
    const pool = poolOf(env, own ? user : teacher, own ? now : teacher.licence), day = thisDay();
    if (!await take(env, user, day, Number(env.DAILY_PHOTOS) || 30)) why = 'You have reached today’s limit for photos. It resets at midnight UTC.';
    else if (!await take(env, pool.owner, pool.period, pool.limit)) { await back(user, day); why = 'The class has used all its photos for this semester.'; }
    else return { refund: async () => { await back(user, day); await back(pool.owner, pool.period); } };
  }
  if (now.plan && !own) {
    const month = thisMonth();
    if (await take(env, user, month, allowance(env, now.plan))) return { refund: () => back(user, month) };
    why = 'You have used this month’s photos.';
  }
  if ((await run(env, 'UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0', user.id)).meta.changes) {
    return { refund: () => run(env, 'UPDATE users SET credits = credits + 1 WHERE id = ?', user.id) };
  }
  return { status: 402, error: why };
}

// A bundle, once PayPal has the money: added once however many times we are told about it.
async function collect(env, id) {
  const order = await one(env, "SELECT user_id, photos, plan FROM orders WHERE id = ? AND status = 'NEW'", id);
  if (!order) return false;
  let o = await paypal(env, '/v2/checkout/orders/' + encodeURIComponent(id));
  if (o.status === 'APPROVED') o = await paypal(env, `/v2/checkout/orders/${encodeURIComponent(id)}/capture`, {});
  if (o.status !== 'COMPLETED' || o.purchase_units?.[0]?.payments?.captures?.[0]?.status !== 'COMPLETED') return false;
  if (!(await run(env, "UPDATE orders SET status = 'PAID' WHERE id = ? AND status = 'NEW'", id)).meta.changes) return false;
  if (order.plan) {
    // bought while the same licence is still running: the six months go on the end of it
    const last = await one(env, "SELECT MAX(paid_until) AS end FROM subscriptions WHERE user_id = ? AND plan = ? AND status = 'PAID'", order.user_id, order.plan);
    const end = new Date(Math.max(Date.now(), last?.end || 0));
    end.setUTCMonth(end.getUTCMonth() + SEMESTER_MONTHS);
    await run(env, "INSERT INTO subscriptions (id, user_id, plan, status, paid_until, updated) VALUES (?, ?, ?, 'PAID', ?, ?)", id, order.user_id, order.plan, end.getTime(), Date.now());
  } else await run(env, 'UPDATE users SET credits = credits + ? WHERE id = ?', order.photos, order.user_id);
  return true;
}

// ---------------------------------------------------------------- signing in
const PROVIDERS = {
  microsoft: {
    name: 'Microsoft', id: 'MS_CLIENT_ID', secret: 'MS_CLIENT_SECRET',
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    issued: c => c.iss === `https://login.microsoftonline.com/${c.tid}/v2.0`,
  },
  google: {
    name: 'Google', id: 'GOOGLE_CLIENT_ID', secret: 'GOOGLE_CLIENT_SECRET',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    issued: c => c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com',
  },
};
export const providers = env => [...Object.keys(PROVIDERS).filter(p => env[PROVIDERS[p].id] && env[PROVIDERS[p].secret]),
  ...(env.EMAIL && env.MAIL_FROM ? ['email'] : [])];

const to = url => new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
const claims = jwt => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));

// the account for this way of signing in, made the first time
export async function account(env, provider, subject, email, verified) {
  await run(env, `INSERT INTO users (id, provider, subject, email, verified, created) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (provider, subject) DO UPDATE SET email = excluded.email, verified = excluded.verified`, random(16), provider, subject, email, verified, Date.now());
  return one(env, 'SELECT id FROM users WHERE provider = ? AND subject = ?', provider, subject);
}
export async function session(env, userId) {
  const token = random(32);
  await run(env, 'DELETE FROM sessions WHERE expires < ?', Date.now());
  await run(env, 'INSERT INTO sessions (hash, user_id, expires) VALUES (?, ?, ?)', await sha(token), userId, Date.now() + SESSION_LIFE);
  return token;
}

const sixDigits = () => {                                  // evenly spread: draws that would bias the result are thrown away
  let n;
  do n = crypto.getRandomValues(new Uint32Array(1))[0]; while (n >= 4294000000);
  return String(n % 1e6).padStart(6, '0');
};
const tidy = email => {
  const e = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return e.length <= 200 && /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/.test(e) ? e : null;
};

// The two pages the browser itself visits: off to the provider, and back again.
export async function signin(path, req, env) {
  const url = new URL(req.url), q = url.searchParams, redirect_uri = url.origin + '/auth/callback';
  const back = result => to(env.SITE_URL + '?signin=' + result);

  if (path === '/auth/start') {
    const name = q.get('provider'), challenge = q.get('challenge');
    if (!PROVIDERS[name] || !providers(env).includes(name) || !/^[0-9a-f]{64}$/.test(challenge || '')) return back('failed');
    const state = random(24), nonce = random(24);
    await run(env, 'DELETE FROM logins WHERE expires < ?', Date.now());
    await run(env, "INSERT INTO logins (hash, kind, provider, nonce, challenge, expires) VALUES (?, 'state', ?, ?, ?, ?)", await sha(state), name, nonce, challenge, Date.now() + SIGNIN_LIFE);
    return to(PROVIDERS[name].authorize + '?' + new URLSearchParams({ client_id: env[PROVIDERS[name].id], redirect_uri, response_type: 'code',
      scope: 'openid email profile', state, nonce, prompt: 'select_account' }));
  }

  const hash = await sha(q.get('state') || '');
  const login = await one(env, "SELECT provider, nonce, challenge FROM logins WHERE hash = ? AND kind = 'state' AND expires > ?", hash, Date.now());
  if (!login) return back('failed');
  await run(env, 'DELETE FROM logins WHERE hash = ?', hash);
  if (!q.get('code')) return back('failed');
  const p = PROVIDERS[login.provider];
  const r = await fetch(p.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri, client_id: env[p.id], client_secret: env[p.secret] }) });
  if (!r.ok) return back('failed');
  // the token came straight from the provider over TLS, so who issued it and who it is for are what need checking
  const c = claims((await r.json()).id_token);
  if (c.aud !== env[p.id] || !p.issued(c) || c.nonce !== login.nonce || !(c.exp * 1000 > Date.now()) || !c.sub) return back('failed');
  // Microsoft does not promise that an email address is really theirs, so only Google's is ever treated as proven
  const email = String(c.email || c.preferred_username || '').toLowerCase().slice(0, 200);
  const verified = login.provider === 'google' && c.email_verified === true ? 1 : 0;
  const user = await account(env, login.provider, c.sub, email, verified);
  const code = random(32);
  await run(env, "INSERT INTO logins (hash, kind, challenge, user_id, expires) VALUES (?, 'code', ?, ?, ?)", await sha(code), login.challenge, user.id, Date.now() + SIGNIN_LIFE);
  return back(code);
}

// ---------------------------------------------------------------- PayPal
const paypalBase = env => (env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
async function paypal(env, path, body, method = body ? 'POST' : 'GET') {
  const auth = await fetch(paypalBase(env) + '/v1/oauth2/token', {
    method: 'POST', body: 'grant_type=client_credentials',
    headers: { Authorization: 'Basic ' + btoa(env.PAYPAL_CLIENT_ID + ':' + env.PAYPAL_SECRET), 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  if (!auth.ok) throw new Error('PayPal sign-in failed');
  const r = await fetch(paypalBase(env) + path, {
    method, headers: { Authorization: 'Bearer ' + (await auth.json()).access_token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error('PayPal refused ' + path + ' (' + r.status + ')');
  return r.status === 204 ? {} : r.json();
}

// Ask PayPal where a subscription stands and write that down.
async function refresh(env, id) {
  const s = await paypal(env, '/v1/billing/subscriptions/' + encodeURIComponent(id));
  const plan = Object.entries(planIds(env)).find(([, planId]) => planId && planId === s.plan_id)?.[0];
  if (!plan || !s.custom_id) return;
  if (!await one(env, 'SELECT id FROM users WHERE id = ?', s.custom_id)) return;
  const until = Date.parse(s.billing_info?.next_billing_time) || 0;          // PayPal drops this once cancelled: keep what we had
  await run(env, `INSERT INTO subscriptions (id, user_id, plan, status, paid_until, updated) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET plan = excluded.plan, status = excluded.status, updated = excluded.updated,
      paid_until = CASE WHEN excluded.paid_until > 0 THEN excluded.paid_until ELSE subscriptions.paid_until END`,
    s.id, s.custom_id, plan, s.status, until, Date.now());
}

// Money given back: take away what it bought. The notice may describe the refund or the payment itself, so PayPal is
// asked about the payment. Only a payment returned in full counts; one given back in part is left to the owner.
async function takeBack(env, type, resource) {
  const up = resource?.links?.find(l => l.rel === 'up' && l.href.includes('/captures/'));
  const capture = up ? up.href.split('/captures/')[1].split(/[/?]/)[0] : resource?.id;
  if (!capture) return;
  const c = await paypal(env, '/v2/payments/captures/' + encodeURIComponent(capture));
  if (c.status !== 'REFUNDED' && type !== 'PAYMENT.CAPTURE.REVERSED') return;
  const id = c.supplementary_data?.related_ids?.order_id;
  const order = id && await one(env, 'SELECT user_id, photos, plan, status FROM orders WHERE id = ?', id);
  if (!order) return;
  // once, however many times we are told: only the change from 'PAID' takes anything away
  const paidFor = (await run(env, "UPDATE orders SET status = 'REFUNDED' WHERE id = ? AND status = 'PAID'", id)).meta.changes;
  if (!paidFor) return void await run(env, "UPDATE orders SET status = 'REFUNDED' WHERE id = ? AND status = 'NEW'", id);
  if (order.plan) await run(env, "UPDATE subscriptions SET status = 'REFUNDED', updated = ? WHERE id = ?", Date.now(), id);
  // photos already read stay read: the count never goes below nothing
  else await run(env, 'UPDATE users SET credits = MAX(0, credits - ?) WHERE id = ?', order.photos, order.user_id);
}

export async function webhook(req, env) {
  let event;
  const raw = await req.text();
  try { event = JSON.parse(raw); } catch { return new Response('Bad request', { status: 400 }); }
  const h = name => req.headers.get(name);
  const check = await paypal(env, '/v1/notifications/verify-webhook-signature', {
    auth_algo: h('paypal-auth-algo'), cert_url: h('paypal-cert-url'), transmission_id: h('paypal-transmission-id'),
    transmission_sig: h('paypal-transmission-sig'), transmission_time: h('paypal-transmission-time'),
    webhook_id: env.PAYPAL_WEBHOOK_ID, webhook_event: event,
  });
  if (check.verification_status !== 'SUCCESS') return new Response('Not from PayPal', { status: 401 });
  const type = String(event.event_type);
  const order = type === 'CHECKOUT.ORDER.APPROVED' ? event.resource?.id : type === 'PAYMENT.CAPTURE.COMPLETED' ? event.resource?.supplementary_data?.related_ids?.order_id : null;
  if (order) await collect(env, order);
  if (type === 'PAYMENT.CAPTURE.REFUNDED' || type === 'PAYMENT.CAPTURE.REVERSED') await takeBack(env, type, event.resource);
  const id = type.startsWith('BILLING.SUBSCRIPTION.') ? event.resource?.id : event.resource?.billing_agreement_id;
  if (id) await refresh(env, id);
  return new Response('ok');
}

async function cancel(env, user) {
  for (const s of await all(env, "SELECT id FROM subscriptions WHERE user_id = ? AND status IN ('ACTIVE', 'SUSPENDED')", user.id)) {
    await paypal(env, `/v1/billing/subscriptions/${encodeURIComponent(s.id)}/cancel`, { reason: 'Cancelled by the subscriber' });
    await run(env, "UPDATE subscriptions SET status = 'CANCELLED', updated = ? WHERE id = ?", Date.now(), s.id);
  }
}

// ---------------------------------------------------------------- the routes the site calls
export async function accounts(path, req, env, json) {
  // with courses on and payments off, there is signing in but nothing to buy
  if (!paid(env) && !(/^\/(auth\/|me$|signout$|delete$|courses\/|admin\/)/.test(path))) return json({ error: 'Not found' }, 404);
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

  // Swap the one-use code for a session. Only the browser that started the sign-in has the verifier, so a link
  // made by someone else cannot sign you in to their account.
  if (path === '/auth/finish' && req.method === 'POST') {
    const hash = await sha(String(body.code || ''));
    const login = await one(env, "SELECT challenge, user_id FROM logins WHERE hash = ? AND kind = 'code' AND expires > ?", hash, Date.now());
    if (!login || login.challenge !== await sha(String(body.verifier || ''))) return json({ error: 'That sign-in did not finish. Try again.' }, 400);
    await run(env, 'DELETE FROM logins WHERE hash = ?', hash);
    return json({ token: await session(env, login.user_id) });
  }

  if ((path === '/auth/code' || path === '/auth/verify') && !providers(env).includes('email')) return json({ error: 'Not found' }, 404);

  if (path === '/auth/code' && req.method === 'POST') {
    const email = tidy(body.email);
    if (!email) return json({ error: 'That does not look like an email address.' }, 400);
    const last = await one(env, 'SELECT sent FROM codes WHERE email = ?', email);
    if (last && Date.now() - last.sent < 60e3) return json({ error: 'A code was just sent. Wait a minute before asking again.' }, 429);
    const code = sixDigits();
    await run(env, 'INSERT OR REPLACE INTO codes (email, hash, expires, attempts, sent) VALUES (?, ?, ?, 0, ?)', email, await sha(email + ':' + code), Date.now() + CODE_LIFE, Date.now());
    try {
      await env.EMAIL.send({ from: env.MAIL_FROM, to: email, subject: `${code} is your LingOnline code`,
        text: `Your LingOnline sign-in code is ${code}\n\nIt works for 15 minutes. If you did not ask for it, ignore this email.` });
    } catch (e) {
      console.log(e.code || e.message);
      await run(env, 'DELETE FROM codes WHERE email = ?', email);
      return json({ error: 'The email could not be sent. Try again in a moment.' }, 502);
    }
    return json({ ok: true });
  }

  if (path === '/auth/verify' && req.method === 'POST') {
    const email = tidy(body.email), code = String(body.code || '').replace(/\D/g, '');
    const row = email && await one(env, 'SELECT hash, expires, attempts FROM codes WHERE email = ?', email);
    if (!row || row.expires < Date.now() || row.attempts >= 5) return json({ error: 'That code has run out. Ask for a new one.' }, 400);
    if (row.hash !== await sha(email + ':' + code)) {
      await run(env, 'UPDATE codes SET attempts = attempts + 1 WHERE email = ?', email);
      return json({ error: 'That is not the code in the email.' }, 400);
    }
    await run(env, 'DELETE FROM codes WHERE email = ?', email);
    return json({ token: await session(env, (await account(env, 'email', email, email, 1)).id) });
  }

  const user = await userOf(req, env);
  if (!user) return json({ error: 'Please sign in.', code: 'signin' }, 401);

  // a session from a learning system is for the work it was opened for, nothing else on the site
  if (user.provider === 'lti' && !['/courses/list', '/courses/attempt', '/courses/gradebook', '/courses/student', '/signout', '/delete'].includes(path)) return json({ error: 'Not available from inside a course.' }, 403);

  if (path.startsWith('/courses/')) {
    if (!coursesOn(env) || req.method !== 'POST') return json({ error: 'Not found' }, 404);
    const [answer, status] = await courses(path, env, user, body);
    // a class opened from a learning system: its mark goes back there
    if (path === '/courses/attempt' && answer.result && !answer.result.unready && ltiOn(env)) await pushScore(env, new URL(req.url).origin, String(body.id), user.id);
    return json(answer, status);
  }

  // the owner's dashboard: to anyone else there is no such thing
  if (path === '/admin/stats' && req.method === 'POST') {
    return listed(env.ADMIN_ACCOUNTS, user) ? json(await stats(env, body)) : json({ error: 'This account is not on the dashboard list.', id: user.id }, 403);
  }

  if (path === '/me') {
    let now = await standing(env, user);
    // just back from PayPal, perhaps before its webhook has arrived: ask about anything still waiting
    if (!now.plan) {
      for (const s of await all(env, "SELECT id FROM subscriptions WHERE user_id = ? AND status IN ('APPROVAL_PENDING', 'APPROVED') ORDER BY updated DESC LIMIT 3", user.id)) await refresh(env, s.id);
      now = await standing(env, user);
    }
    const left = now.plan && !isClass(now.plan) ? Math.max(0, allowance(env, now.plan) - await used(env, user, thisMonth())) : null;
    return json({ email: user.email, id: user.id, ...now, left, class: isClass(now.plan) ? await classOf(env, user, now) : null });
  }

  if (path === '/checkout' && req.method === 'POST') {
    const planId = planIds(env)[body.plan];
    if (!planId) return json({ error: 'Choose a plan.' }, 400);
    // one at a time, so that nobody is charged twice without meaning to
    if ((await licence(env, user)).renews) return json({ error: 'You already have a subscription. Cancel it before choosing another.' }, 409);
    const s = await paypal(env, '/v1/billing/subscriptions', {
      plan_id: planId, custom_id: user.id,
      application_context: { brand_name: 'LingOnline', user_action: 'SUBSCRIBE_NOW', shipping_preference: 'NO_SHIPPING',
        return_url: env.SITE_URL + '?paid=1', cancel_url: env.SITE_URL + '?paid=0' },
    });
    const url = s.links?.find(l => l.rel === 'approve')?.href;
    if (!url) throw new Error('PayPal gave no approval link');
    await run(env, "INSERT OR IGNORE INTO subscriptions (id, user_id, plan, status, updated) VALUES (?, ?, ?, 'APPROVAL_PENDING', ?)", s.id, user.id, body.plan, Date.now());
    return json({ url });
  }

  // paid once: a semester's licence (`plan`), or otherwise a bundle of photos
  if (path === '/buy' && req.method === 'POST') {
    const plan = isClass(body.plan) ? body.plan : null;
    const p = plan ? classPrice(env, plan) : body.plan ? null : pack(env);
    if (!p) return json({ error: 'Not on offer.' }, 404);
    if (plan === 'class30' && (await licence(env, user)).plan === 'class60') return json({ error: 'You already have the big class licence.' }, 409);
    const what = plan ? `instructor licence for one semester, ${classSize(env, plan).seats} students` : `${p.photos} photos`;
    const o = await paypal(env, '/v2/checkout/orders', {
      intent: 'CAPTURE',
      purchase_units: [{ custom_id: user.id, description: `LingOnline: ${what}`, amount: { currency_code: p.currency, value: p.price } }],
      application_context: { brand_name: 'LingOnline', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING',
        return_url: env.SITE_URL + '?bought=1', cancel_url: env.SITE_URL + '?bought=0' },
    });
    const url = o.links?.find(l => l.rel === 'approve' || l.rel === 'payer-action')?.href;
    if (!url) throw new Error('PayPal gave no approval link');
    await run(env, "INSERT INTO orders (id, user_id, photos, plan, status, created) VALUES (?, ?, ?, ?, 'NEW', ?)", o.id, user.id, plan ? 0 : p.photos, plan, Date.now());
    return json({ url });
  }
  // back from PayPal: take the money (only now is anything charged) and add the photos
  if (path === '/collect' && req.method === 'POST') {
    const mine = await one(env, 'SELECT id, status, plan FROM orders WHERE id = ? AND user_id = ?', String(body.order || ''), user.id);
    if (!mine) return json({ error: 'That purchase was not found.' }, 404);
    const done = mine.status === 'PAID' || await collect(env, mine.id);
    return done ? json({ ok: true, plan: mine.plan }) : json({ error: 'PayPal has not completed that payment.' }, 402);
  }

  if (path === '/cancel' && req.method === 'POST') { await cancel(env, user); return json({ ok: true, ...await standing(env, user) }); }

  if (path === '/join' && req.method === 'POST') {
    const c = await one(env, 'SELECT owner_id FROM classes WHERE code = ?', String(body.code || '').trim().toLowerCase());
    const teacher = c && await one(env, 'SELECT id, email, verified FROM users WHERE id = ?', c.owner_id);
    if (!teacher) return json({ error: 'That class link or code is not recognised. Ask your instructor for the current one.' }, 404);
    if (teacher.id === user.id) return json({ error: 'This is your own class link: send it to your students.' }, 400);
    const theirs = await licence(env, teacher);
    if (!isClass(theirs.plan)) return json({ error: 'That licence has ended. Ask your instructor.' }, 403);
    const { n } = await one(env, 'SELECT COUNT(*) AS n FROM members WHERE owner_id = ? AND user_id <> ?', teacher.id, user.id);
    if (n >= classSize(env, theirs.plan).seats) return json({ error: 'That class is full. Ask your instructor.' }, 403);
    await run(env, 'INSERT OR REPLACE INTO members (user_id, owner_id, joined) VALUES (?, ?, ?)', user.id, teacher.id, Date.now());
    return json({ ok: true, teacher: teacher.email });
  }

  // a new link (the old one stops working for newcomers), or the end of a course: everyone out as well
  if (path === '/class/reset' && req.method === 'POST') {
    if (body.remove) await run(env, 'DELETE FROM members WHERE owner_id = ?', user.id);
    await run(env, 'DELETE FROM classes WHERE owner_id = ?', user.id);
    return json({ ok: true });
  }

  if (path === '/signout' && req.method === 'POST') {
    await run(env, 'DELETE FROM sessions WHERE hash = ?', await sha(req.headers.get('Authorization').slice(7)));
    return json({ ok: true });
  }

  if (path === '/delete' && req.method === 'POST') {
    await cancel(env, user);                                 // never leave someone paying for an account that is gone
    if (coursesOn(env)) await forget(env, user.id);
    if (ltiOn(env)) for (const [t, c] of [['lti_grades', 'user_id'], ['lti_codes', 'user_id'], ['lti_picks', 'owner_id']]) await run(env, `DELETE FROM ${t} WHERE ${c} = ?`, user.id);
    await run(env, 'DELETE FROM codes WHERE email = ?', user.email);
    for (const t of ['sessions', 'subscriptions', 'logins', 'members', 'usage', 'orders']) await run(env, `DELETE FROM ${t} WHERE user_id = ?`, user.id);
    for (const t of ['members', 'classes']) await run(env, `DELETE FROM ${t} WHERE owner_id = ?`, user.id);
    await run(env, 'DELETE FROM users WHERE id = ?', user.id);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}
