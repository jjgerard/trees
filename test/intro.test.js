import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES } from '../templates.js';
import { readCourse } from '../course.js';
import { readQuestion, checkAnswer, redact, skillsOf, keyProblems, SKILLS } from '../questions.js';

const course = readCourse(TEMPLATES.find(t => t.id === 'tpl-intro'));
const all = course.weeks.flatMap(w => w.questions);

test('the introduction has twelve weeks, and every question is valid with its own id', () => {
  assert.equal(course.weeks.length, 12);
  assert.equal(new Set(all.map(q => q.id)).size, all.length);
  for (const q of all) {
    assert.deepEqual(readQuestion(q), q);
    for (const s of skillsOf(q)) assert.ok(SKILLS[s], `${q.id}: ${s}`);
  }
});

test('the keys of the choice and morpheme questions pass, and near misses do not', () => {
  for (const q of all.filter(q => q.type === 'choice')) {
    const right = q.correct.map(i => q.options[i]), wrong = q.options.filter(o => !right.includes(o));
    assert.ok(checkAnswer(q, right).pass, q.id);
    assert.ok(wrong.length, q.id);
    assert.ok(!checkAnswer(q, [wrong[0]]).pass && !checkAnswer(q, [...right, wrong[0]]).pass, q.id);
  }
  for (const q of all.filter(q => q.type === 'morphemes')) {
    assert.equal(q.parts.join('').replace('happyness', 'happiness'), q.word, q.id);
    assert.ok(checkAnswer(q, { split: q.parts.join('-'), kinds: q.kinds }).pass, q.id);
    assert.ok(!checkAnswer(q, { split: q.word + '-x', kinds: ['root', 'root'] }).pass, q.id);
  }
});

test('students are not sent the answers to choice and morpheme questions', () => {
  for (const q of all.filter(q => q.type === 'choice' || q.type === 'morphemes')) {
    const sent = redact(q);
    for (const hidden of ['correct', 'why', 'parts', 'kinds', 'also']) assert.ok(!(hidden in sent), `${q.id} ${hidden}`);
  }
});

test('the new trees are well formed and mark their own keys right', () => {
  for (const q of all.filter(q => q.type === 'tree' && q.id.startsWith('in-'))) {
    for (const k of q.keys) {
      assert.deepEqual(keyProblems(k), [], q.id);
      assert.ok(checkAnswer(q, { tree: k }).pass, `${q.id} ${k}`);
    }
  }
});

test('the sound change has a rule that works', () => {
  const q = all.find(q => q.id === 'in-change');
  assert.ok(checkAnswer(q, '[-voice, -continuant, -sonorant] -> [+voice] / V _ V').pass);
});
