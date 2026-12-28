import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark, parseBracket } from '../marking.js?v=2';
import { SAMPLE, toBracket, keyProblems, readAssignment, packAssignment, unpackAssignment, wordsOf } from '../assignment.js';

test('every sample answer is accepted by the checker', () => {
  for (const it of SAMPLE.items) assert.deepEqual(keyProblems(it.keys[0]), [], it.sentence);
  assert.deepEqual(readAssignment(SAMPLE), SAMPLE);
});

test('a tree survives being written out as a bracketing', () => {
  const key = "[IP [NP \\roof the dogs] [I' [I {will not}] [VP [V' [V sleep]]]]]";
  const again = toBracket(parseBracket(key));
  assert.equal(again, key);
  assert.equal(mark(again, key).complete, true);
});

test('answers the checker would fail are refused, with reasons', () => {
  assert.ok(keyProblems('[S [NP Pat] [VP sleeps]]').length);
  assert.deepEqual(keyProblems('[IP'), ['This [ is never closed with a ] (character 0).']);
  assert.deepEqual(keyProblems('[NP]'), ['There are no words in this tree.']);
});

test('a link carries the whole assignment', async () => {
  const code = await packAssignment(SAMPLE);
  assert.match(code, /^z\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(await unpackAssignment(code), SAMPLE);
  const plain = 'j.' + Buffer.from(JSON.stringify(SAMPLE)).toString('base64url');
  assert.deepEqual(await unpackAssignment(plain), SAMPLE);
});

test('damaged links and wrong files are refused', async () => {
  await assert.rejects(unpackAssignment('z.abc'), /damaged/);
  await assert.rejects(unpackAssignment((await packAssignment(SAMPLE)).slice(0, 40)), /damaged/);
  assert.throws(() => readAssignment({ roots: [] }), /not an assignment/);
  assert.throws(() => readAssignment({ format: 'trees-assignment', items: [] }), /no sentences/);
  const two = k => ({ format: 'trees-assignment', items: [{ keys: ['[NP [N dogs]]', k] }] });
  assert.throws(() => readAssignment(two('[NP [N cats]]')), /same words/);
  assert.equal(readAssignment(two("[NP [N' [N Dogs]]]")).items[0].sentence, 'dogs');
  assert.deepEqual(wordsOf('[VP [V see] [NP \\roof the dogs]]'), ['see', 'the', 'dogs']);
});
