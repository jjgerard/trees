// Accounts and PayPal subscriptions for the photo features. People sign in with Microsoft, Google or a code sent by email (no passwords here);
// PayPal is the record of who has paid, and is asked again whenever a webhook says something changed.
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
  return one(env, 'SELECT u.id, u.email, u.verified FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires > ?', await sha(token), Date.now());
}

// -> { subscribed, free, renews, until, subscription }
export async function standing(env, user) {
  // people let in without paying: listed by account id (shown in their account window), or by an email the provider vouches for
  const list = (env.FREE_ACCOUNTS || '').toLowerCase().split(/[\s,]+/);
  const free = list.includes(user.id) || (!!user.verified && list.includes(user.email));
  const subs = await all(env, 'SELECT id, status, paid_until FROM subscriptions WHERE user_id = ?', user.id);
  // paying now, or cancelled with time already paid for still to run
  const live = subs.find(s => s.status === 'ACTIVE') || subs.find(s => s.status === 'CANCELLED' && s.paid_until > Date.now());
  return { subscribed: free || !!live, free, renews: live?.status === 'ACTIVE', until: live?.paid_until || null, subscription: live?.id || null };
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
async function account(env, provider, subject, email, verified) {
  await run(env, `INSERT INTO users (id, provider, subject, email, verified, created) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (provider, subject) DO UPDATE SET email = excluded.email, verified = excluded.verified`, random(16), provider, subject, email, verified, Date.now());
  return one(env, 'SELECT id FROM users WHERE provider = ? AND subject = ?', provider, subject);
}
async function session(env, userId) {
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
  if (s.plan_id !== env.PAYPAL_PLAN_ID || !s.custom_id) return;
  if (!await one(env, 'SELECT id FROM users WHERE id = ?', s.custom_id)) return;
  const until = Date.parse(s.billing_info?.next_billing_time) || 0;          // PayPal drops this once cancelled: keep what we had
  await run(env, `INSERT INTO subscriptions (id, user_id, status, paid_until, updated) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET status = excluded.status, updated = excluded.updated,
      paid_until = CASE WHEN excluded.paid_until > 0 THEN excluded.paid_until ELSE subscriptions.paid_until END`,
    s.id, s.custom_id, s.status, until, Date.now());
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
  const id = String(event.event_type).startsWith('BILLING.SUBSCRIPTION.') ? event.resource?.id : event.resource?.billing_agreement_id;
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
      await env.EMAIL.send({ from: env.MAIL_FROM, to: email, subject: `${code} is your Tree studio code`,
        text: `Your Tree studio sign-in code is ${code}\n\nIt works for 15 minutes. If you did not ask for it, ignore this email.` });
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

  if (path === '/me') {
    let now = await standing(env, user);
    // just back from PayPal, perhaps before its webhook has arrived: ask about anything still waiting
    if (!now.subscribed) {
      for (const s of await all(env, "SELECT id FROM subscriptions WHERE user_id = ? AND status IN ('APPROVAL_PENDING', 'APPROVED') ORDER BY updated DESC LIMIT 3", user.id)) await refresh(env, s.id);
      now = await standing(env, user);
    }
    return json({ email: user.email, id: user.id, ...now });
  }

  if (path === '/checkout' && req.method === 'POST') {
    if ((await standing(env, user)).renews) return json({ error: 'You already have a subscription.' }, 409);
    const s = await paypal(env, '/v1/billing/subscriptions', {
      plan_id: env.PAYPAL_PLAN_ID, custom_id: user.id,
      application_context: { brand_name: 'Tree studio', user_action: 'SUBSCRIBE_NOW', shipping_preference: 'NO_SHIPPING',
        return_url: env.SITE_URL + '?paid=1', cancel_url: env.SITE_URL + '?paid=0' },
    });
    const url = s.links?.find(l => l.rel === 'approve')?.href;
    if (!url) throw new Error('PayPal gave no approval link');
    await run(env, "INSERT OR IGNORE INTO subscriptions (id, user_id, status, updated) VALUES (?, ?, 'APPROVAL_PENDING', ?)", s.id, user.id, Date.now());
    return json({ url });
  }

  if (path === '/cancel' && req.method === 'POST') { await cancel(env, user); return json({ ok: true, ...await standing(env, user) }); }

  if (path === '/signout' && req.method === 'POST') {
    await run(env, 'DELETE FROM sessions WHERE hash = ?', await sha(req.headers.get('Authorization').slice(7)));
    return json({ ok: true });
  }

  if (path === '/delete' && req.method === 'POST') {
    await cancel(env, user);                                 // never leave someone paying for an account that is gone
    await run(env, 'DELETE FROM codes WHERE email = ?', user.email);
    for (const t of ['sessions', 'subscriptions', 'logins']) await run(env, `DELETE FROM ${t} WHERE user_id = ?`, user.id);
    await run(env, 'DELETE FROM users WHERE id = ?', user.id);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}
