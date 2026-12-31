// LTI 1.3 (PLAN-blackboard.md): a learning system such as Blackboard opens a week of questions with the student already
// signed in, an instructor picks the week from inside their course, and marks go back to the system's gradebook.
// Off unless there is a signing key (the LTI_KEY secret), a database and online courses. Run schema-lti.sql first.
import { account, session, userOf } from './accounts.js';
import { coursesOn, progressOf } from './courses.js';
import { readCourse, shareable, weekDone } from '../course.js';
import { redact } from '../questions.js';
import { TEMPLATES } from '../templates.js';
import { demo, demoPlatform, demoServices } from './lti-demo.js';

export const ltiOn = env => !!env.LTI_KEY && coursesOn(env);

const LTI = 'https://purl.imsglobal.org/spec/lti/claim/', DL = 'https://purl.imsglobal.org/spec/lti-dl/claim/';
const AGS = 'https://purl.imsglobal.org/spec/lti-ags/claim/endpoint', SCORE = 'https://purl.imsglobal.org/spec/lti-ags/scope/score';
const INSTRUCTOR = 'http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor';
const STATE_LIFE = 10 * 60e3, CODE_LIFE = 5 * 60e3, SESSION_LIFE = 90 * 864e5;

const one = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).first();
const run = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).run();
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
export const html = (body, status = 200) => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + body,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
export const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const problem = (message, status = 400) => html(`<p style="font:16px system-ui;margin:2em">${escape(message)}</p>`, status);

// ---------------------------------------------------------------- signed messages
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const encode = obj => b64url(new TextEncoder().encode(JSON.stringify(obj)));
const decode = part => JSON.parse(new TextDecoder().decode(unb64(part)));

const privateJwk = env => JSON.parse(env.LTI_KEY);
export const publicJwk = env => { const { kty, n, e } = privateJwk(env); return { kty, n, e, alg: 'RS256', use: 'sig', kid: privateJwk(env).kid || 'lingonline' }; };

export async function sign(env, claims) {
  const key = await crypto.subtle.importKey('jwk', { ...privateJwk(env), alg: 'RS256', key_ops: ['sign'] }, RS256, false, ['sign']);
  const body = encode({ alg: 'RS256', typ: 'JWT', kid: publicJwk(env).kid }) + '.' + encode(claims);
  return body + '.' + b64url(await crypto.subtle.sign(RS256, key, new TextEncoder().encode(body)));
}
// the claims of a message signed with one of `keys`, or null
export async function verify(jwt, keys) {
  try {
    const [head, body, signature] = String(jwt).split('.'), h = decode(head);
    if (h.alg !== 'RS256') return null;
    for (const jwk of keys.filter(k => !h.kid || !k.kid || k.kid === h.kid)) {
      const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256' }, RS256, false, ['verify']);
      if (await crypto.subtle.verify(RS256, key, unb64(signature), new TextEncoder().encode(head + '.' + body))) return decode(body);
    }
  } catch (e) { /* not a message we can read */ }
  return null;
}

// ---------------------------------------------------------------- the learning systems we know
// Real ones are rows of lti_platforms, added by the owner when an institution registers the tool. The practice one
// (lti-demo.js) is built in, and is there only when LTI_DEMO is "true".
async function platformFor(env, origin, issuer, clientId) {
  if (issuer === origin + '/lti/demo') return env.LTI_DEMO === 'true' ? demoPlatform(env, origin) : null;
  return one(env, 'SELECT * FROM lti_platforms WHERE issuer = ? AND (client_id = ? OR ? = \'\')', issuer, clientId, clientId);
}
const keysOf = async platform => platform.keys || (await (await fetch(platform.jwks_url)).json()).keys || [];
// the practice system lives in this Worker, which cannot call its own address
const send = (env, origin, url, init) => (url.startsWith(origin + '/lti/demo') && env.LTI_DEMO === 'true' ? demoServices(env, new Request(url, init)) : fetch(url, init));

// ---------------------------------------------------------------- opening: login, then launch
async function login(env, origin, q) {
  const platform = await platformFor(env, origin, q.get('iss') || '', q.get('client_id') || '');
  if (!platform || !q.get('login_hint')) return problem('This learning system is not registered with LingOnline.', 403);
  const state = random(24), nonce = random(24);
  await run(env, 'DELETE FROM lti_states WHERE expires < ?', Date.now());
  await run(env, 'INSERT INTO lti_states (hash, issuer, client_id, nonce, expires) VALUES (?, ?, ?, ?, ?)', await sha(state), platform.issuer, platform.client_id, nonce, Date.now() + STATE_LIFE);
  const to = new URL(platform.auth_url);
  const params = { scope: 'openid', response_type: 'id_token', response_mode: 'form_post', prompt: 'none', client_id: platform.client_id,
    redirect_uri: origin + '/lti/launch', login_hint: q.get('login_hint'), state, nonce };
  if (q.get('lti_message_hint')) params.lti_message_hint = q.get('lti_message_hint');
  for (const [k, v] of Object.entries(params)) to.searchParams.set(k, v);
  return new Response(null, { status: 302, headers: { Location: to.href, 'Cache-Control': 'no-store' } });
}

async function launch(env, origin, form) {
  const failed = () => problem('That could not be opened. Close it and open it again from your course.', 401);
  const hash = await sha(form.get('state') || '');
  const state = await one(env, 'SELECT issuer, client_id, nonce FROM lti_states WHERE hash = ? AND expires > ?', hash, Date.now());
  if (!state) return failed();
  await run(env, 'DELETE FROM lti_states WHERE hash = ?', hash);              // once only
  const platform = await platformFor(env, origin, state.issuer, state.client_id);
  const c = platform && await verify(form.get('id_token'), await keysOf(platform));
  const aud = [].concat(c?.aud || []);
  if (!c || c.iss !== state.issuer || !aud.includes(state.client_id) || c.nonce !== state.nonce || !(c.exp * 1000 > Date.now() - 60e3) || !c.sub
    || c[LTI + 'version'] !== '1.3.0' || (platform.deployment_id && c[LTI + 'deployment_id'] !== platform.deployment_id)) return failed();

  const type = c[LTI + 'message_type'], teacher = (c[LTI + 'roles'] || []).includes(INSTRUCTOR);
  const userId = (await account(env, 'lti', c.iss + '|' + c.sub, String(c.email || '').toLowerCase().slice(0, 200), 0)).id;
  const name = String(c.name || [c.given_name, c.family_name].filter(Boolean).join(' ') || 'Student').slice(0, 80);
  let data;
  if (type === 'LtiDeepLinkingRequest') {
    const settings = c[DL + 'deep_linking_settings'];
    if (!teacher || !settings?.deep_link_return_url) return problem('Only an instructor can add LingOnline to a course.', 403);
    data = { mode: 'pick', issuer: c.iss, client: state.client_id, deployment: c[LTI + 'deployment_id'], returnUrl: settings.deep_link_return_url, data: settings.data ?? null };
  } else if (type === 'LtiResourceLinkRequest') {
    const pick = await one(env, 'SELECT id, owner_id, body FROM lti_picks WHERE id = ? AND issuer = ?', String(c[LTI + 'custom']?.pick || ''), c.iss);
    if (!pick) return problem('No questions are attached to this item. Ask your instructor to add it again.', 404);
    const context = c[LTI + 'context']?.id || '';
    // each course in the learning system gets its own class, even when it was copied from another
    const id = 'lti' + (await sha(pick.id + '|' + context)).slice(0, 32);
    const body = JSON.parse(pick.body);
    // brought up to date each time it is opened: the instructor may have changed the questions since
    await run(env, 'INSERT INTO courses (id, owner_id, title, code, body, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET title = excluded.title, body = excluded.body, updated = excluded.updated',
      id, pick.owner_id, body.title, random(16), pick.body, Date.now());
    const owner = pick.owner_id === userId;
    if (!teacher) {
      await run(env, 'INSERT INTO enrolments (course, user_id, name, number, joined) VALUES (?, ?, ?, ?, ?) ON CONFLICT (course, user_id) DO UPDATE SET name = excluded.name',
        id, userId, name, '', Date.now());
      const ags = c[AGS];
      if (ags?.lineitem && (ags.scope || []).includes(SCORE)) {
        await run(env, 'INSERT INTO lti_grades (course, user_id, issuer, client_id, subject, lineitem) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (course, user_id) DO UPDATE SET lineitem = excluded.lineitem',
          id, userId, c.iss, state.client_id, c.sub, ags.lineitem);
        await pushScore(env, origin, id, userId);                              // anything that did not get through last time
      }
    }
    // an instructor tries it with the answers only if the questions are theirs
    data = { mode: teacher ? 'preview' : 'student', course: { ...body, id, ...(teacher ? {} : { online: true }),
      weeks: teacher && owner ? body.weeks : body.weeks.map(w => ({ ...w, questions: w.questions.map(redact) })) }, answers: teacher && owner, ...(teacher && owner ? { pick: pick.id } : {}) };
  } else return problem('LingOnline cannot open that kind of link.');

  const code = random(32);
  await run(env, 'DELETE FROM lti_codes WHERE expires < ?', Date.now());
  await run(env, 'INSERT INTO lti_codes (hash, user_id, data, expires) VALUES (?, ?, ?, ?)', await sha(code), userId, JSON.stringify({ ...data, name, who: userId }), Date.now() + CODE_LIFE);
  return new Response(null, { status: 302, headers: { Location: env.SITE_URL + 'app.html?lti=' + code, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

// ---------------------------------------------------------------- marks
// The share of the questions that are right, out of 100. Sent again in full each time, so a lost one is made good by the next.
export async function pushScore(env, origin, courseId, userId) {
  try {
    const to = await one(env, 'SELECT issuer, client_id, subject, lineitem FROM lti_grades WHERE course = ? AND user_id = ?', courseId, userId);
    if (!to) return;
    const row = await one(env, 'SELECT body FROM courses WHERE id = ?', courseId);
    const course = JSON.parse(row.body), progress = await progressOf(env, course, courseId, userId);
    const total = course.weeks.reduce((n, w) => n + w.questions.length, 0), done = course.weeks.reduce((n, w) => n + weekDone(progress, w), 0);
    if (!Object.keys(progress).length) return;                                 // nothing tried yet: leave the gradebook empty
    const platform = await platformFor(env, origin, to.issuer, to.client_id);
    const now = Math.floor(Date.now() / 1000);
    const assertion = await sign(env, { iss: platform.client_id, sub: platform.client_id, aud: platform.token_url, iat: now, exp: now + 300, jti: random(16) });
    const granted = await send(env, origin, platform.token_url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: assertion, scope: SCORE }).toString() });
    if (!granted.ok) throw new Error('token refused ' + granted.status);
    const url = new URL(to.lineitem);
    url.pathname = url.pathname.replace(/\/$/, '') + '/scores';
    const sent = await send(env, origin, url.href, { method: 'POST',
      headers: { Authorization: 'Bearer ' + (await granted.json()).access_token, 'Content-Type': 'application/vnd.ims.lis.v1.score+json' },
      body: JSON.stringify({ userId: to.subject, scoreGiven: Math.round(100 * done / total), scoreMaximum: 100,
        activityProgress: done === total ? 'Completed' : 'InProgress', gradingProgress: 'FullyGraded', timestamp: new Date().toISOString() }) });
    if (!sent.ok) throw new Error('score refused ' + sent.status);
  } catch (e) { console.log('grade not sent: ' + e.message); }                // never lose a student their answer over this
}

// ---------------------------------------------------------------- what the page asks for
const weeksOf = course => course.weeks.map(w => ({ id: w.id, title: w.title, questions: w.questions.length }));
const readyMade = () => TEMPLATES.map(t => ({ id: t.id, title: t.title, weeks: weeksOf(t) }));

// /lti/session swaps the one-use code for a session; /lti/pick adds the chosen week to the instructor's course.
export async function ltiApi(path, req, env, json) {
  const body = await req.json().catch(() => ({})), gone = 'Close this and open it again from your course.';
  if (path === '/lti/session') {
    const hash = await sha(String(body.code || ''));
    const row = await one(env, 'SELECT user_id, data FROM lti_codes WHERE hash = ? AND expires > ?', hash, Date.now());
    if (!row) return json({ error: gone }, 401);
    await run(env, 'DELETE FROM lti_codes WHERE hash = ?', hash);
    const data = JSON.parse(row.data), token = await session(env, row.user_id);
    if (data.mode !== 'pick') return json({ token, ...data });
    await run(env, 'INSERT INTO lti_codes (hash, user_id, data, expires) VALUES (?, ?, ?, ?)', await sha('pick ' + token), row.user_id, row.data, Date.now() + Math.min(SESSION_LIFE, 36e5));
    return json({ token, mode: 'pick', name: data.name, readyMade: readyMade() });
  }
  if (path === '/lti/pick') {
    const user = await userOf(req, env);
    const token = (req.headers.get('Authorization') || '').slice(7);
    const row = user && await one(env, 'SELECT data FROM lti_codes WHERE hash = ? AND user_id = ? AND expires > ?', await sha('pick ' + token), user.id, Date.now());
    if (!row) return json({ error: gone }, 401);
    const at = JSON.parse(row.data);
    let course;
    try { course = readCourse(body.course || TEMPLATES.find(t => t.id === body.template)); } catch (e) { return json({ error: e.message }, 400); }
    const week = course.weeks.find(w => w.id === body.week && w.questions.length);
    if (!week) return json({ error: 'Choose a week that has questions in it.' }, 400);
    const title = `${course.title}: ${week.title}`.slice(0, 120);
    const stored = JSON.stringify({ ...shareable(course, week.id), title });
    if (stored.length > 600_000) return json({ error: 'That week is too big.' }, 413);
    const id = random(16);
    await run(env, 'INSERT INTO lti_picks (id, issuer, owner_id, body, created) VALUES (?, ?, ?, ?, ?)', id, at.issuer, user.id, stored, Date.now());
    const origin = new URL(req.url).origin, now = Math.floor(Date.now() / 1000);
    const jwt = await sign(env, { iss: at.client, aud: at.issuer, iat: now, exp: now + 600, nonce: random(16),
      [LTI + 'message_type']: 'LtiDeepLinkingResponse', [LTI + 'version']: '1.3.0', [LTI + 'deployment_id']: at.deployment,
      ...(at.data !== null ? { [DL + 'data']: at.data } : {}),
      [DL + 'content_items']: [{ type: 'ltiResourceLink', title, url: origin + '/lti/launch', custom: { pick: id }, lineItem: { scoreMaximum: 100, label: title } }] });
    return json({ url: at.returnUrl, jwt, title });
  }
  // the instructor changing the questions of an item they added: every course it is in gets them
  if (path === '/lti/edit') {
    const user = await userOf(req, env);
    const pick = user && await one(env, 'SELECT id, body FROM lti_picks WHERE id = ? AND owner_id = ?', String(body.pick || ''), user.id);
    if (!pick) return json({ error: gone }, 401);
    let course;
    try { course = readCourse(body.course); } catch (e) { return json({ error: e.message }, 400); }
    if (!course.weeks.some(w => w.questions.length)) return json({ error: 'Keep at least one question.' }, 400);
    const title = JSON.parse(pick.body).title;                                   // the name the gradebook already has
    const stored = JSON.stringify({ ...shareable(course), title });
    if (stored.length > 600_000) return json({ error: 'That is too big.' }, 413);
    await run(env, 'UPDATE lti_picks SET body = ? WHERE id = ?', stored, pick.id);
    await run(env, 'UPDATE courses SET body = ?, updated = ? WHERE id = ? AND owner_id = ?', stored, Date.now(), String(body.id || ''), user.id);
    return json({ ok: true });
  }
  return json({ error: 'Not found' }, 404);
}

// ---------------------------------------------------------------- the pages a browser visits (no Origin to check)
export async function ltiPages(path, req, env) {
  const url = new URL(req.url), origin = url.origin;
  if (path === '/lti/jwks' && req.method === 'GET') return new Response(JSON.stringify({ keys: [publicJwk(env)] }), { headers: { 'Content-Type': 'application/json' } });
  const params = async () => (req.method === 'POST' ? new URLSearchParams(await req.text()) : url.searchParams);
  if (path === '/lti/login') return login(env, origin, await params());
  if (path === '/lti/launch' && req.method === 'POST') return launch(env, origin, await params());
  if (path.startsWith('/lti/demo') && env.LTI_DEMO === 'true') return demo(env, req);
  return problem('There is nothing here.', 404);
}
