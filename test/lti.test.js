import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/worker.js';
import { sign, verify, publicJwk } from '../worker/lti.js';
import { TEMPLATES } from '../templates.js';

const SITE = 'https://site.example', W = 'https://w.example', C = 'https://purl.imsglobal.org/spec/lti/claim/';
const newKey = async () => JSON.stringify(await crypto.subtle.exportKey('jwk', (await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])).privateKey));
const KEY = await newKey(), OTHER = await newKey();

function d1() {
  const db = new DatabaseSync(':memory:');
  for (const f of ['schema.sql', 'schema-courses.sql', 'schema-lti.sql']) db.exec(readFileSync(new URL('../worker/' + f, import.meta.url), 'utf8'));
  return { db, prepare: sql => ({ bind: (...a) => ({
    first: async () => db.prepare(sql).get(...a) || null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    run: async () => ({ meta: { changes: db.prepare(sql).run(...a).changes } }),
  }) }) };
}

// drives the practice learning system the way a browser would
function setup(extra = {}) {
  const env = { ALLOWED_ORIGINS: SITE, SITE_URL: SITE + '/', COURSES: 'true', DB: d1(), LTI_KEY: KEY, LTI_DEMO: 'true', ...extra };
  const get = (url, init) => worker.fetch(new Request(url.startsWith('http') ? url : W + url, init), env);
  const post = (url, form) => get(url, { method: 'POST', body: new URLSearchParams(form).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const api = async (path, body, token) => {
    const r = await get(path, { method: 'POST', body: JSON.stringify(body), headers: { Origin: SITE, ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    return { status: r.status, ...await r.json().catch(() => ({})) };
  };
  const inputs = page => Object.fromEntries([...page.matchAll(/name="(\w+)" value="([^"]*)"/g)].map(m => [m[1], m[2]]));
  const newRun = async () => new URL((await get('/lti/demo')).headers.get('Location')).searchParams.get('run');
  // the platform's side of a launch, up to the message it posts to the tool
  const message = async (run, who, item = '') => {
    const login = (await get(`/lti/demo/start?run=${run}&who=${who}&item=${item}`)).headers.get('Location');
    const auth = (await get(login)).headers.get('Location');
    return inputs(await (await get(auth)).text());
  };
  const open = async (run, who, item) => {
    const r = await post('/lti/launch', await message(run, who, item));
    assert.equal(r.status, 302);
    return api('/lti/session', { code: new URL(r.headers.get('Location')).searchParams.get('lti') });
  };
  const add = async (run, choice) => {
    const s = await open(run, 'instructor');
    const d = await api('/lti/pick', choice, s.token);
    assert.equal(d.status, 200, d.error);
    assert.equal((await post(d.url, { JWT: d.jwt })).status, 200);
    return (await env.DB.prepare("SELECT key FROM lti_demo WHERE run = ? AND kind = 'item' ORDER BY updated DESC").bind(run).first()).key;
  };
  const gradebook = async run => (await (await get('/lti/demo?run=' + run)).text()).split('Gradebook')[1];
  return { env, get, post, api, newRun, message, open, add, gradebook };
}
const syntax = TEMPLATES.find(t => t.id === 'tpl-syntax'), week = syntax.weeks[0];

test('an instructor adds a week, a student does it, and the mark reaches the gradebook', async () => {
  const s = setup(), run = await s.newRun(), item = await s.add(run, { template: syntax.id, week: week.id });
  const kim = await s.open(run, 'aoife', item);
  assert.equal(kim.mode, 'student');
  assert.equal(kim.course.weeks.length, 1);
  assert.ok(kim.course.weeks[0].questions.every(q => !q.keys), 'a student is never sent the answers');
  assert.match(await s.gradebook(run), /Aoife Example<\/td><td><span class="muted">Not started/);
  const q = week.questions[0];
  const right = await s.api('/courses/attempt', { id: kim.course.id, question: q.id, answer: { tree: q.keys[0] } }, kim.token);
  assert.equal(right.result.pass, true);
  assert.match(await s.gradebook(run), new RegExp(`Aoife Example</td><td>${Math.round(100 / week.questions.length)}<`));
  assert.match(await s.gradebook(run), /Ben Example<\/td><td><span class="muted">Not started/);
  // opened again, the work is still there
  const again = await s.open(run, 'aoife', item);
  assert.ok((await s.api('/courses/list', {}, again.token)).enrolled[0].progress[q.id].ok);
});

test('the same week in two courses makes two classes', async () => {
  const s = setup(), a = await s.newRun(), b = await s.newRun();
  const one = await s.open(a, 'aoife', await s.add(a, { template: syntax.id, week: week.id }));
  const two = await s.open(b, 'aoife', await s.add(b, { template: syntax.id, week: week.id }));
  assert.notEqual(one.course.id, two.course.id);
});

test('an instructor can add their own course, and preview it with answers', async () => {
  const s = setup(), run = await s.newRun();
  const course = { format: 'trees-course', version: 1, id: 'mine', title: 'Mine', need: 1, weeks: [{ id: 'w', title: 'One', questions: [week.questions[0]] }] };
  const d = await s.open(run, 'instructor', await s.add(run, { course, week: 'w' }));
  assert.equal(d.mode, 'preview');
  assert.ok(d.answers && d.course.weeks[0].questions[0].keys);
  assert.equal(d.course.title, 'Mine: One');
});

test('a message that is replayed, forged or from an unknown system is refused', async () => {
  const s = setup(), run = await s.newRun();
  const good = await s.message(run, 'aoife');
  // a student may not add things to a course
  assert.equal((await s.post('/lti/launch', good)).status, 403);
  assert.equal((await s.post('/lti/launch', good)).status, 401, 'used twice');
  const teacher = await s.message(run, 'instructor');
  const claims = await verify(teacher.id_token, [publicJwk(s.env)]);
  const forged = await sign({ LTI_KEY: OTHER }, claims);
  assert.equal((await s.post('/lti/launch', { ...teacher, id_token: forged })).status, 401);
  assert.equal((await s.get('/lti/login?iss=https://evil.example&login_hint=x')).status, 403);
});

test('a session code works once, and only a launch can use the picker', async () => {
  const s = setup(), run = await s.newRun(), item = await s.add(run, { template: syntax.id, week: week.id });
  const r = await s.post('/lti/launch', await s.message(run, 'aoife', item));
  const code = new URL(r.headers.get('Location')).searchParams.get('lti');
  const first = await s.api('/lti/session', { code });
  assert.equal(first.status, 200);
  assert.equal((await s.api('/lti/session', { code })).status, 401);
  assert.equal((await s.api('/lti/pick', { template: syntax.id, week: week.id }, first.token)).status, 401);
});

test('a session from a learning system can do its work and nothing else', async () => {
  const s = setup(), run = await s.newRun(), kim = await s.open(run, 'aoife', await s.add(run, { template: syntax.id, week: week.id }));
  for (const path of ['/courses/publish', '/courses/join', '/me']) assert.equal((await s.api(path, {}, kim.token)).status, 403, path);
  assert.equal((await s.api('/courses/list', {}, kim.token)).status, 200);
});

test('the practice system and the whole connection can be switched off', async () => {
  assert.equal((await setup({ LTI_DEMO: 'false' }).get('/lti/demo')).status, 404);
  assert.equal((await setup({ LTI_KEY: '' }).get('/lti/jwks')).status, 404);
});

test('the instructor who added the item sees every try, and nobody else does', async () => {
  const s = setup(), run = await s.newRun(), item = await s.add(run, { template: syntax.id, week: week.id });
  const kim = await s.open(run, 'aoife', item), q = week.questions[0];
  const check = tree => s.api('/courses/attempt', { id: kim.course.id, question: q.id, answer: { tree } }, kim.token);
  await check(q.keys[0].replace('[NP ', '[VP '));
  await check(q.keys[0]);
  const teacher = await s.open(run, 'instructor', item);
  const book = await s.api('/courses/gradebook', { id: kim.course.id }, teacher.token);
  const d = await s.api('/courses/student', { id: kim.course.id, user: book.rows[0].user }, teacher.token);
  const seen = d.weeks[0].questions[0];
  assert.deepEqual(seen.tries.map(t => t.pass), [false, true]);
  assert.ok(seen.tries[0].notes.length > 1, 'says what was wrong');
  assert.equal(seen.unrecorded, 0);
  assert.equal((await s.api('/courses/student', { id: kim.course.id, user: book.rows[0].user }, kim.token)).status, 404);
  assert.equal((await s.api('/courses/gradebook', { id: kim.course.id }, kim.token)).status, 404);
});

test('the instructor who added the item can change its questions, and students get the change', async () => {
  const s = setup(), run = await s.newRun(), item = await s.add(run, { template: syntax.id, week: week.id });
  const kim = await s.open(run, 'aoife', item);
  const teacher = await s.open(run, 'instructor', item);
  const course = { ...teacher.course, weeks: [{ ...teacher.course.weeks[0], questions: teacher.course.weeks[0].questions.slice(0, 2) }] };
  const change = { pick: teacher.pick, id: teacher.course.id, course };
  assert.equal((await s.api('/lti/edit', change, kim.token)).status, 401, 'not for a student');
  assert.equal((await s.api('/lti/edit', { ...change, course: { ...course, weeks: [{ ...course.weeks[0], questions: [] }] } }, teacher.token)).status, 400);
  assert.equal((await s.api('/lti/edit', change, teacher.token)).status, 200);
  assert.equal((await s.open(run, 'aoife', item)).course.weeks[0].questions.length, 2);
  // a second course holding the same item is brought up to date when next opened
  assert.equal((await s.api('/courses/list', {}, kim.token)).enrolled[0].course.weeks[0].questions.length, 2);
});
