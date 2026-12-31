import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/worker.js';

// D1's interface over Node's own SQLite, so the real SQL is what gets tested
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  return { prepare: sql => ({ bind: (...a) => ({
    first: async () => db.prepare(sql).get(...a) || null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    run: async () => ({ meta: { changes: db.prepare(sql).run(...a).changes } }),
  }) }) };
}

const SITE = 'https://site.example';
const jwt = claims => 'x.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.y';
const hash = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');
function setup(extra = {}) {
  const paypal = { subs: new Map(), orders: new Map(), signature: 'SUCCESS', cancelled: [], captured: 0, captures: new Map() }, idp = { claims: {} }, ai = { reply: '[NP [N cat]]' };
  const env = { ALLOWED_ORIGINS: SITE, SITE_URL: SITE + '/', REQUIRE_SUBSCRIPTION: 'true', DB: d1(), PAYPAL_PLAN_HIGH: 'P-1', PRICE_CLASS30: '15.00', PRICE_CLASS60: '30.00', PAYPAL_PLAN_LOW: 'P-2', PAYPAL_PLAN_MEDIUM: 'P-3', PHOTOS_LOW: '2', PACK_PRICE: '2.00', PACK_PHOTOS: '3',
    GOOGLE_CLIENT_ID: 'g', GOOGLE_CLIENT_SECRET: 's', MS_CLIENT_ID: 'm', MS_CLIENT_SECRET: 's', FREE_ACCOUNTS: 'free@uni.example', ...extra };
  globalThis.fetch = async (url, o = {}) => {
    const reply = (x, status = 200) => new Response(JSON.stringify(x), { status });
    const path = new URL(url).pathname;
    if (url === 'https://oauth2.googleapis.com/token' || url.startsWith('https://login.microsoftonline.com/')) return reply({ id_token: jwt(idp.claims) });
    if (path === '/v1/oauth2/token') return reply({ access_token: 't' });
    if (path === '/v1/notifications/verify-webhook-signature') return reply({ verification_status: paypal.signature });
    if (path === '/v1/billing/subscriptions') {
      const b = JSON.parse(o.body), id = 'I-' + (paypal.subs.size + 1);
      paypal.subs.set(id, { id, plan_id: b.plan_id, custom_id: b.custom_id, status: 'APPROVAL_PENDING' });
      return reply({ id, links: [{ rel: 'approve', href: 'https://paypal.example/approve/' + id }] }, 201);
    }
    if (path.endsWith('/cancel')) { const id = path.split('/').at(-2); paypal.cancelled.push(id); paypal.subs.get(id).status = 'CANCELLED'; return new Response(null, { status: 204 }); }
    if (path.startsWith('/v1/billing/subscriptions/')) return reply(paypal.subs.get(path.split('/').at(-1)));
    if (url === 'https://api.anthropic.com/v1/messages') return reply({ content: [{ type: 'text', text: ai.reply }] });
    if (path === '/v2/checkout/orders') { const id = 'O' + (paypal.orders.size + 1); paypal.orders.set(id, 'CREATED'); return reply({ id, links: [{ rel: 'approve', href: 'https://paypal.example/pay/' + id }] }, 201); }
    if (path.endsWith('/capture')) { const id = path.split('/').at(-2); paypal.orders.set(id, 'COMPLETED'); paypal.captured++; return reply({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ status: 'COMPLETED' }] } }] }, 201); }
    if (path.startsWith('/v2/checkout/orders/')) { const status = paypal.orders.get(path.split('/').at(-1)); return reply({ status, purchase_units: [{ payments: { captures: [{ status }] } }] }); }
    if (path.startsWith('/v2/payments/captures/')) return reply(paypal.captures.get(path.split('/').at(-1)));
    throw new Error('unexpected ' + url);
  };
  const call = async (path, { body, token, method = body ? 'POST' : 'GET', headers = {} } = {}) => {
    const r = await worker.fetch(new Request('https://w.example' + path, { method, body: body && JSON.stringify(body),
      headers: { Origin: SITE, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers } }), env);
    return { status: r.status, ...await r.json().catch(() => ({})) };
  };
  const visit = async path => (await worker.fetch(new Request('https://w.example' + path), env)).headers.get('Location');
  // the whole round trip: off to the provider, back with a code, and the code swapped for a session
  const signIn = async ({ provider = 'google', claims = {}, verifier = 'v'.repeat(32), finishWith = verifier } = {}) => {
    const away = new URL(await visit(`/auth/start?provider=${provider}&challenge=${await hash(verifier)}`));
    idp.claims = { iss: provider === 'google' ? 'https://accounts.google.com' : 'https://login.microsoftonline.com/T/v2.0', tid: 'T',
      aud: provider === 'google' ? 'g' : 'm', sub: 'kim', email: 'Kim@uni.example', email_verified: true, exp: Date.now() / 1000 + 600, nonce: away.searchParams.get('nonce'), ...claims };
    const home = await visit(`/auth/callback?code=abc&state=${away.searchParams.get('state')}`);
    const code = new URL(home).searchParams.get('signin');
    return code === 'failed' ? null : (await call('/auth/finish', { body: { code, verifier: finishWith } })).token || null;
  };
  const photo = token => call('/', { body: { image: 'AAAA', media_type: 'image/jpeg' }, token });
  const webhook = (id, event_type = 'BILLING.SUBSCRIPTION.UPDATED') => worker.fetch(new Request('https://w.example/paypal-webhook', { method: 'POST',
    body: JSON.stringify({ event_type, resource: { id } }) }), env);
  const notice = (event_type, resource) => worker.fetch(new Request('https://w.example/paypal-webhook', { method: 'POST',
    body: JSON.stringify({ event_type, resource }) }), env);
  return { env, paypal, ai, call, visit, photo, signIn, webhook, notice };
}
const soon = () => new Date(Date.now() + 30 * 864e5).toISOString();

test('switched off, photos work for anyone and there are no accounts', async () => {
  const { call, photo } = setup({ REQUIRE_SUBSCRIPTION: 'false' });
  assert.equal((await call('/config')).paid, false);
  assert.equal((await photo()).tree, '[NP [N cat]]');
  assert.equal((await call('/auth/finish', { body: { code: 'x' } })).status, 404);
});

test('switched on: sign in, subscribe, read a photo, cancel', async () => {
  const s = setup();
  assert.equal((await s.photo()).status, 401);
  const token = await s.signIn();
  assert.equal((await s.photo(token)).status, 402);
  const { url } = await s.call('/checkout', { body: { plan: 'high' }, token });
  assert.match(url, /approve\/I-1/);
  assert.equal((await s.call('/me', { token })).subscribed, false);          // not approved yet
  Object.assign(s.paypal.subs.get('I-1'), { status: 'ACTIVE', billing_info: { next_billing_time: soon() } });
  const me = await s.call('/me', { token });                                  // no webhook needed to come back
  assert.deepEqual([me.subscribed, me.renews, me.email], [true, true, 'kim@uni.example']);
  assert.equal((await s.photo(token)).status, 200);
  const after = await s.call('/cancel', { body: { plan: 'high' }, token });
  assert.deepEqual([after.subscribed, after.renews], [true, false]);          // paid time still runs
  assert.deepEqual(s.paypal.cancelled, ['I-1']);
});

test('a webhook is believed only with PayPal’s signature; a suspended subscription loses access', async () => {
  const s = setup(), token = await s.signIn();
  await s.call('/checkout', { body: { plan: 'high' }, token });
  Object.assign(s.paypal.subs.get('I-1'), { status: 'ACTIVE' });
  await s.webhook('I-1');
  assert.equal((await s.photo(token)).status, 200);
  s.paypal.subs.get('I-1').status = 'SUSPENDED';
  s.paypal.signature = 'FAILURE';
  assert.equal((await s.webhook('I-1')).status, 401);
  assert.equal((await s.photo(token)).status, 200);
  s.paypal.signature = 'SUCCESS';
  await s.webhook('I-1');
  assert.equal((await s.photo(token)).status, 402);
});

test('only a genuine answer from the provider, finished in the same browser, signs anyone in', async () => {
  const s = setup();
  for (const claims of [{ aud: 'someone else' }, { iss: 'https://evil.example' }, { nonce: 'old' }, { exp: 1 }]) assert.equal(await s.signIn({ claims }), null);
  assert.equal(await s.signIn({ finishWith: 'another browser' }), null);
  assert.match(await s.visit('/auth/callback?code=abc&state=made-up'), /signin=failed/);
  assert.ok(await s.signIn({ provider: 'microsoft' }));
});

test('listed people get in free, but not on an email Microsoft merely repeats', async () => {
  const claims = { email: 'free@uni.example' };
  const s = setup();
  assert.equal((await s.photo(await s.signIn({ claims }))).status, 200);
  const token = await s.signIn({ provider: 'microsoft', claims });
  assert.equal((await s.photo(token)).status, 402);
  s.env.FREE_ACCOUNTS = (await s.call('/me', { token })).id;                  // listed by account id instead
  assert.equal((await s.photo(token)).status, 200);
});

test('signing out and deleting an account; other sites are refused', async () => {
  const s = setup(), token = await s.signIn();
  assert.equal((await s.call('/me', { token, headers: { Origin: 'https://evil.example' } })).status, 403);
  await s.call('/checkout', { body: { plan: 'high' }, token });
  s.paypal.subs.get('I-1').status = 'ACTIVE';
  await s.call('/me', { token });
  await s.call('/delete', { body: { plan: 'high' }, token });
  assert.deepEqual(s.paypal.cancelled, ['I-1']);
  assert.equal((await s.call('/me', { token })).status, 401);
});

test('by email: offered only when sending is set up; one code a minute and five tries', async () => {
  assert.deepEqual((await setup().call('/config')).providers, ['microsoft', 'google']);
  assert.equal((await setup().call('/auth/code', { body: { email: 'a@b.example' } })).status, 404);
  const mail = [], s = setup({ MAIL_FROM: 'signin@site.example', EMAIL: { send: async m => { mail.push(m); } } });
  assert.deepEqual((await s.call('/config')).providers, ['microsoft', 'google', 'email']);
  const ask = email => s.call('/auth/code', { body: { email } });
  const enter = (email, code) => s.call('/auth/verify', { body: { email, code } });
  const codeIn = m => /\d{6}/.exec(m.text)[0];
  await ask('Free@Uni.example ');
  assert.equal((await ask('free@uni.example')).status, 429);
  const { token } = await enter('free@uni.example', codeIn(mail[0]));
  assert.equal((await s.photo(token)).status, 200);                          // on the free list, and the address is proven
  await ask('kim@uni.example');
  const code = codeIn(mail[1]), wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await enter('kim@uni.example', wrong)).status, 400);
  assert.equal((await enter('kim@uni.example', code)).status, 400);
});

test('an instructor’s licence covers the students who use their link, up to the limit, while it lasts', async () => {
  const s = setup({ SEATS_CLASS60: '1', DAILY_PHOTOS: '2' });
  const teacher = await s.signIn({ claims: { sub: 't', email: 'free@uni.example' } });
  const student = await s.signIn({ claims: { sub: 's1', email: 's1@uni.example' } });
  const second = await s.signIn({ claims: { sub: 's2', email: 's2@uni.example' } });
  const { code, seats } = (await s.call('/me', { token: teacher })).class;
  assert.equal(seats, 1);
  assert.equal((await s.photo(student)).status, 402);
  assert.equal((await s.call('/join', { token: student, body: { code: 'nonsense' } })).status, 404);
  assert.equal((await s.call('/join', { token: student, body: { code: code.toUpperCase() } })).status, 200);
  const me = await s.call('/me', { token: student });
  assert.deepEqual([me.subscribed, me.plan, me.teacher, me.class], [true, null, 'free@uni.example', null]);
  assert.equal((await s.call('/join', { token: second, body: { code } })).status, 403);          // full
  for (const want of [200, 200, 402]) assert.equal((await s.photo(student)).status, want);       // daily limit
  s.env.FREE_ACCOUNTS = '';                                                                       // the licence ends
  assert.equal((await s.photo(student)).status, 402);
  s.env.FREE_ACCOUNTS = 'free@uni.example';
  await s.call('/class/reset', { token: teacher, body: { remove: true } });
  assert.equal((await s.call('/me', { token: student })).subscribed, false);
  assert.notEqual((await s.call('/me', { token: teacher })).class.code, code);
});

test('a flat rate is for that person only', async () => {
  const s = setup(), researcher = await s.signIn(), student = await s.signIn({ claims: { sub: 's', email: 's@uni.example' } });
  assert.equal((await s.call('/checkout', { token: researcher, body: {} })).status, 400);
  await s.call('/checkout', { token: researcher, body: { plan: 'low' } });
  assert.equal(s.paypal.subs.get('I-1').plan_id, 'P-2');
  Object.assign(s.paypal.subs.get('I-1'), { status: 'ACTIVE', billing_info: { next_billing_time: soon() } });
  const me = await s.call('/me', { token: researcher });
  assert.deepEqual([me.subscribed, me.plan, me.class], [true, 'low', null]);
  assert.equal((await s.photo(researcher)).status, 200);
  assert.equal((await s.photo(student)).status, 402);
  assert.equal((await s.call('/checkout', { token: researcher, body: { plan: 'high' } })).status, 409);
});

test('a flat rate gives so many photos a month, then bought ones are used; failures are not counted', async () => {
  const s = setup(), token = await s.signIn();
  await s.call('/checkout', { token, body: { plan: 'low' } });
  Object.assign(s.paypal.subs.get('I-1'), { status: 'ACTIVE' });
  assert.equal((await s.call('/me', { token })).left, 2);
  s.ai.reply = 'NOTREE';
  assert.equal((await s.photo(token)).status, 422);
  assert.equal((await s.call('/me', { token })).left, 2);                    // not counted
  s.ai.reply = '[NP [N cat]]';
  for (const want of [200, 200, 402]) assert.equal((await s.photo(token)).status, want);
  assert.match((await s.call('/buy', { token, body: {} })).url, /pay\/O1/);
  s.paypal.orders.set('O1', 'APPROVED');
  assert.equal((await s.call('/collect', { token, body: { order: 'O1' } })).status, 200);
  await s.call('/collect', { token, body: { order: 'O1' } });                // told twice
  assert.equal((await s.webhook('O1', 'CHECKOUT.ORDER.APPROVED')).status, 200);
  assert.deepEqual([(await s.call('/me', { token })).credits, s.paypal.captured], [3, 1]);
  for (const want of [200, 200, 200, 402]) assert.equal((await s.photo(token)).status, want);
});

test('a student can pay per photo, and nobody can collect another’s purchase', async () => {
  const s = setup(), kim = await s.signIn(), lee = await s.signIn({ claims: { sub: 'lee', email: 'lee@uni.example' } });
  await s.call('/buy', { token: kim, body: {} });
  s.paypal.orders.set('O1', 'APPROVED');
  assert.equal((await s.call('/collect', { token: lee, body: { order: 'O1' } })).status, 404);
  assert.equal((await s.call('/collect', { token: kim, body: { order: 'O1' } })).status, 200);
  assert.equal((await s.photo(kim)).status, 200);
});

// the refund notice describes the refund, and points up at the payment
const refundOf = capture => ({ id: 'R-' + capture, links: [{ rel: 'up', href: 'https://api-m.paypal.com/v2/payments/captures/' + capture }] });
const paymentOf = (order, status) => ({ status, supplementary_data: { related_ids: { order_id: order } } });

test('a full refund takes the photos back once, and a partial one does not', async () => {
  const s = setup(), token = await s.signIn(), left = async () => (await s.call('/me', { token })).credits;
  await buy(s, token);
  await buy(s, token);
  assert.equal(await left(), 6);
  s.paypal.captures.set('C1', paymentOf('O1', 'PARTIALLY_REFUNDED'));
  assert.equal((await s.notice('PAYMENT.CAPTURE.REFUNDED', refundOf('C1'))).status, 200);
  assert.equal(await left(), 6);
  s.paypal.captures.set('C1', paymentOf('O1', 'REFUNDED'));
  for (let i = 0; i < 2; i++) assert.equal((await s.notice('PAYMENT.CAPTURE.REFUNDED', refundOf('C1'))).status, 200);
  assert.equal(await left(), 3);
  // used photos cannot be taken back, and the count never goes below nothing
  assert.equal((await s.photo(token)).status, 200);
  s.paypal.captures.set('C2', paymentOf('O2', 'COMPLETED'));                   // reversed by PayPal: the notice is the payment
  await s.notice('PAYMENT.CAPTURE.REVERSED', { id: 'C2' });
  assert.equal(await left(), 0);
});

test('a refunded licence ends', async () => {
  const s = setup(), token = await s.signIn();
  await buy(s, token, 'class30');
  s.paypal.captures.set('C1', paymentOf('O1', 'REFUNDED'));
  await s.notice('PAYMENT.CAPTURE.REFUNDED', refundOf('C1'));
  assert.equal((await s.call('/me', { token })).plan, null);
});

test('a student who has a plan of their own still uses the free class place first', async () => {
  const s = setup(), teacher = await s.signIn({ claims: { sub: 't', email: 'free@uni.example' } }), student = await s.signIn();
  await s.call('/checkout', { token: student, body: { plan: 'low' } });
  Object.assign(s.paypal.subs.get('I-1'), { status: 'ACTIVE' });
  const { code } = (await s.call('/me', { token: teacher })).class;
  await s.call('/join', { token: student, body: { code } });
  assert.equal((await s.photo(student)).status, 200);
  assert.equal((await s.call('/me', { token: student })).left, 2);
});

async function buy(s, token, plan) {
  const { url } = await s.call('/buy', { token, body: { plan } }), order = url.split('/').at(-1);
  s.paypal.orders.set(order, 'APPROVED');
  assert.equal((await s.call('/collect', { token, body: { order } })).status, 200);
}

test('the two licences differ in places and in the photos the class shares', async () => {
  const s = setup({ SEATS_CLASS30: '1', PHOTOS_CLASS30: '2', PHOTOS_CLASS60: '50' });
  assert.deepEqual((await s.call('/config')).plans.filter(p => p.seats).map(p => [p.kind, p.amount.price, p.seats, p.photos]), [['class30', '15.00', 1, 2], ['class60', '30.00', 60, 50]]);
  const teacher = await s.signIn(), kim = await s.signIn({ claims: { sub: 'kim2', email: 'kim2@uni.example' } });
  await buy(s, teacher, 'class30');
  const first = (await s.call('/me', { token: teacher })).class;
  assert.deepEqual([first.seats, first.photos, first.left], [1, 2, 2]);
  await s.call('/join', { token: kim, body: { code: first.code } });
  s.ai.reply = 'NOTREE';
  assert.equal((await s.photo(kim)).status, 422);                             // a failure costs the class nothing
  s.ai.reply = '[NP [N cat]]';
  assert.equal((await s.photo(kim)).status, 200);
  assert.equal((await s.photo(teacher)).status, 200);                         // the instructor draws on the same photos
  assert.equal((await s.photo(kim)).status, 402);
  assert.equal((await s.call('/me', { token: teacher })).class.left, 0);
});

test('a licence is paid once, lasts six months, and buying again adds six more', async () => {
  const s = setup(), teacher = await s.signIn(), months = t => (t - Date.now()) / (30.44 * 864e5);
  await buy(s, teacher, 'class30');
  let me = await s.call('/me', { token: teacher });
  assert.deepEqual([me.plan, me.renews, me.subscription], ['class30', false, null]);
  assert.equal(Math.round(months(me.until)), 6);
  assert.equal((await s.photo(teacher)).status, 200);
  await buy(s, teacher, 'class30');
  me = await s.call('/me', { token: teacher });
  assert.deepEqual([Math.round(months(me.until)), me.class.left], [12, 300]);
  await buy(s, teacher, 'class60');
  me = await s.call('/me', { token: teacher });
  assert.deepEqual([me.plan, Math.round(months(me.until)), me.class.seats], ['class60', 6, 60]);
  assert.equal((await s.call('/buy', { token: teacher, body: { plan: 'class30' } })).status, 409);
  s.env.DB.prepare('UPDATE subscriptions SET paid_until = ?').bind(Date.now() - 1).run();   // all expired
  assert.equal((await s.photo(teacher)).status, 402);
});

test('the dashboard is for the owner only, and counts what was read', async () => {
  const s = setup({ ADMIN_ACCOUNTS: 'kim@uni.example', REQUIRE_SUBSCRIPTION: 'true', FREE_ACCOUNTS: 'kim@uni.example', COURSES: 'true' });
  const token = await s.signIn();
  const other = await s.signIn({ claims: { sub: 'sam', email: 'sam@uni.example' } });
  assert.equal((await s.call('/admin/stats', { body: {} })).status, 401);
  const no = await s.call('/admin/stats', { body: {}, token: other });
  assert.equal(no.status, 403);
  assert.equal(no.photos, undefined);
  await s.photo(token);
  await s.photo(token);
  const d = await s.call('/admin/stats', { body: {}, token });
  assert.equal(d.status, 200);
  assert.equal(d.photos.days.at(-1).n, 2);
  assert.equal(d.photos.kinds.tree, 2);
  assert.equal(d.photos.accounts[0].used, 2);
  assert.equal(d.people.total, 2);
  assert.deepEqual(d.people.accounts.map(a => a.email).sort(), ['kim@uni.example', 'sam@uni.example']);
  await s.env.DB.prepare("INSERT INTO users (id, provider, subject, email, verified, created) VALUES (?, 'lti', ?, '', 0, ?)").bind('p1', 'https://w.example/lti/demo|1', Date.now()).run();
  const after = await s.call('/admin/stats', { body: {}, token });
  assert.equal(after.people.total, 2);
  assert.equal(after.people.practice, 1);
  assert.equal(after.people.days.at(-1).n, 2);
  assert.deepEqual(d.visits, { off: true });
});
