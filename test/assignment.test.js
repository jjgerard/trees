import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark, parseBracket } from '../marking.js?v=4';
import { SAMPLE, toBracket, keyProblems, readAssignment, packAssignment, unpackAssignment, wordsOf, completeKey, withoutFullStop, plainText } from '../assignment.js';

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

test('a shorthand answer is filled out, so that a full tree passes against it', () => {
  const short = parseBracket('[IP [NP [N Kim]] [I will] [VP [V see] [NP [N dogs]]]]');
  const { tree, added } = completeKey(short);
  assert.equal(toBracket(tree), "[IP [NP [N′ [N Kim]]] [I′ [I will] [VP [V′ [V see] [NP [N′ [N dogs]]]]]]]");
  assert.equal(added.length, 4);
  const full = "[IP [NP [N' [N Kim]]] [I' [I will] [VP [V' [V see] [NP [N' [N dogs]]]]]]]";
  assert.equal(mark(full, toBracket(tree)).complete, true);
  assert.deepEqual(completeKey(tree).added, []);
  for (const it of SAMPLE.items) assert.deepEqual(completeKey(parseBracket(it.keys[0])).added, [], it.sentence);
});

test('unfinished answers are refused', () => {
  assert.match(keyProblems("[XP [X' [X Kim]]]")[0], /labelled X/);
  assert.match(keyProblems("[IP [NP [N' [N Kim]]] [I' will [VP [V' [V go]]]]]").join(' '), /“will” needs a head/);
  assert.match(keyProblems("[NP [N' [N]] [N' [N dogs]]]").join(' '), /nothing under it/);
});

test('little v, curly quotes, full stops and markup', () => {
  assert.deepEqual(keyProblems("[vP [v' [v go]]]"), []);
  assert.deepEqual(keyProblems('[NP [N‘ [N Kim]]]'), []);
  assert.equal(toBracket(withoutFullStop(parseBracket('[VP [V sleep.]]'))), '[VP [V sleep]]');
  assert.equal(plainText('\\emph{-s}'), '-s');
});

test('a link that picked up spaces or punctuation on the way still opens', async () => {
  const code = await packAssignment(SAMPLE);
  for (const bent of [code + '.', code + ')', code + '>', code.slice(0, 50) + ' ' + code.slice(50), code.slice(0, 50) + '%20\n' + code.slice(50)]) {
    assert.deepEqual(await unpackAssignment(bent), SAMPLE);
  }
});
