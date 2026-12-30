import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/worker.js';
import { TEMPLATES } from '../templates.js';

export function d1() {
  const db = new DatabaseSync(':memory:');
  for (const f of ['schema.sql', 'schema-courses.sql']) db.exec(readFileSync(new URL('../worker/' + f, import.meta.url), 'utf8'));
  return { db, prepare: sql => ({ bind: (...a) => ({
    first: async () => db.prepare(sql).get(...a) || null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    run: async () => ({ meta: { changes: db.prepare(sql).run(...a).changes } }),
  }) }) };
}
const SITE = 'https://site.example';
const sha = async s => Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).toString('hex');

async function setup(extra = {}) {
  const DB = d1();
  const env = { ALLOWED_ORIGINS: SITE, SITE_URL: SITE + '/', COURSES: 'true', REQUIRE_SUBSCRIPTION: 'false', DB, GOOGLE_CLIENT_ID: 'g', GOOGLE_CLIENT_SECRET: 's', ...extra };
  const person = async name => {
    const token = await sha('t-' + name);
    DB.db.prepare('INSERT INTO users (id, provider, subject, email, verified, created) VALUES (?, ?, ?, ?, 1, 0)').run(name, 'google', name, name + '@uni.example');
    DB.db.prepare('INSERT INTO sessions (hash, user_id, expires) VALUES (?, ?, ?)').run(await sha(token), name, Date.now() + 1e6);
    return token;
  };
  const call = async (path, body, token) => {
    const r = await worker.fetch(new Request('https://w.example' + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { Origin: SITE, ...(token ? { Authorization: 'Bearer ' + token } : {}) } }), env);
    return { status: r.status, ...await r.json().catch(() => ({})) };
  };
  return { env, DB, person, call };
}

test('a course: publish, join, answer, gradebook, leave, delete', async () => {
  const s = await setup();
  const teacher = await s.person('tess'), student = await s.person('sam'), other = await s.person('olly');
  assert.equal((await s.call('/config')).courses, true);
  const course = { ...TEMPLATES.find(t => t.id === 'tpl-phonetics'), id: 'c1', title: 'LING 101' };
  const { code } = await s.call('/courses/publish', { course }, teacher);
  assert.match(code, /^[a-z2-9]{8}$/);
  assert.equal((await s.call('/courses/publish', { course }, other)).status, 409);
  assert.equal((await s.call('/courses/join', { code: 'nope', name: 'x' }, student)).status, 404);
  assert.equal((await s.call('/courses/join', { code, name: '' }, student)).status, 400);
  assert.equal((await s.call('/courses/join', { code, name: 'Sam', number: '7' }, student)).title, 'LING 101');
  const list = await s.call('/courses/list', {}, student);
  const sent = JSON.stringify(list.enrolled[0].course);
  assert.ok(!sent.includes('"sound"') && !sent.includes('accepted'), 'answers must not reach students');
  const q = course.weeks[0].questions[0];
  const wrong = await s.call('/courses/attempt', { id: 'c1', question: q.id, answer: 'p' }, student);
  assert.equal(wrong.result.pass, false);
  assert.equal((await s.call('/courses/attempt', { id: 'c1', question: q.id, answer: q.sound }, student)).result.pass, true);
  assert.equal((await s.call('/courses/attempt', { id: 'c1', question: q.id, answer: q.sound }, other)).status, 404);
  assert.equal((await s.call('/courses/list', {}, student)).enrolled[0].progress[q.id].ok, true);
  assert.equal((await s.call('/courses/gradebook', { id: 'c1' }, student)).status, 404);
  const book = await s.call('/courses/gradebook', { id: 'c1' }, teacher);
  assert.deepEqual([book.rows[0].name, book.rows[0].weeks[0].done, book.rows[0].tries], ['Sam', 1, 2]);
  assert.equal((await s.call('/courses/attempt', { id: 'c1', question: q.id, answer: 'p' })).status, 401);
  await s.call('/courses/leave', { id: 'c1' }, student);
  assert.equal((await s.call('/courses/gradebook', { id: 'c1' }, teacher)).rows.length, 0);
  await s.call('/courses/delete', { id: 'c1' }, teacher);
  assert.equal((await s.call('/courses/join', { code, name: 'Sam' }, student)).status, 404);
});

test('courses on their own leave photos free and sell nothing', async () => {
  const s = await setup();
  assert.equal((await s.call('/config')).paid, false);
  assert.equal((await s.call('/buy', { plan: 'class30' }, await s.person('a'))).status, 404);
  const off = await setup({ COURSES: 'false' });
  assert.equal((await off.call('/courses/list', {})).status, 404);
});

test('deleting an account takes its classes with it', async () => {
  const s = await setup();
  const teacher = await s.person('tess'), student = await s.person('sam');
  const { code } = await s.call('/courses/publish', { course: { ...TEMPLATES.find(t => t.id === 'tpl-phonetics'), id: 'c2' } }, teacher);
  await s.call('/courses/join', { code, name: 'Sam' }, student);
  assert.equal((await s.call('/delete', {}, teacher)).ok, true);
  for (const t of ['courses', 'enrolments', 'attempts']) assert.equal(s.DB.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0, t);
});
