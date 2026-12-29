import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark } from '../marking.js?v=3';
import { emptyLedger, record, standing, localStore } from '../ledger.js';
import { SAMPLE, wordsOf, coverage } from '../assignment.js';

const [SLEEP, SEE] = SAMPLE.items.map(it => it.keys[0]);
const flat = SEE.replace("[V' [V see] [NP [N' [N dogs]]]]", '[V see] [NP [N\' [N dogs]]]');   // no V'
const check = (ledger, student, key, need = 2) => record(ledger, wordsOf(key), mark(student, key), need);

test('a skill is passed on the second different sentence, several on the same tree', () => {
  const l = emptyLedger();
  assert.deepEqual(check(l, SLEEP, SLEEP), []);
  assert.deepEqual(standing(l, 'specifiers'), { count: 1, passed: false, star: false });
  const newly = check(l, SEE, SEE);
  for (const id of ['heads-projection', 'category', 'specifiers', 'inflection', 'binary']) assert.ok(newly.includes(id), id);
  assert.equal(standing(l, 'specifiers').passed, true);
  assert.equal(standing(l, 'specifiers').star, true);
  assert.equal(standing(l, 'complements').passed, true);   // VP is the complement of "will" in both
  assert.equal(standing(l, 'adjuncts').count, 0);
});

test('the same sentence counts once however often it is checked', () => {
  const l = emptyLedger();
  check(l, SLEEP, SLEEP);
  check(l, SLEEP, SLEEP);
  check(l, SLEEP.replace('Pat', 'pat'), SLEEP);
  assert.equal(standing(l, 'specifiers').count, 1);
});

test('a corrected retry counts, but not towards the star; the first try is never rewritten', () => {
  const l = emptyLedger();
  check(l, flat, SEE, 1);
  assert.equal(standing(l, 'complements').passed, false);
  const first = JSON.stringify(l.first);
  assert.ok(check(l, SEE, SEE, 1).includes('complements'));
  assert.deepEqual(standing(l, 'complements'), { count: 1, passed: true, star: false });
  assert.equal(standing(l, 'specifiers').star, true);      // right from the first try
  assert.equal(JSON.stringify(l.first), first);
});

test('a later error takes nothing away', () => {
  const l = emptyLedger();
  check(l, SEE, SEE, 1);
  check(l, flat, SEE, 1);
  check(l, '[S Pat will sleep]', SLEEP, 1);
  assert.equal(standing(l, 'complements').passed, true);
  assert.equal(standing(l, 'heads-projection').passed, true);
});

test('wrong words record nothing', () => {
  const l = emptyLedger();
  check(l, SLEEP, SEE);
  assert.deepEqual(l, emptyLedger());
});

test('the store round-trips and survives rubbish', async () => {
  const box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const store = localStore(storage);
  assert.deepEqual(await store.load(), emptyLedger());
  const l = emptyLedger();
  check(l, SEE, SEE);
  await store.save(l);
  assert.deepEqual(await store.load(), l);
  box.set('trees-studio-ledger-v1', '{oops');
  assert.deepEqual(await store.load(), emptyLedger());
});

test('the practice sentences can pass every skill they test', () => {
  for (const [id, n] of Object.entries(coverage(SAMPLE))) assert.ok(n >= SAMPLE.need, `${id}: only ${n}`);
});
