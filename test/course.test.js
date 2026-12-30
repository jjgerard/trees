import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES } from '../templates.js';
import { TYPES, readQuestion, checkAnswer, skillsOf, SKILLS } from '../questions.js';
import { readCourse, newCourse, attempt, courseSkills, pack, unpack, handIn, handInText, readResults, gradebook, toCsv, importText, merge, shareable } from '../course.js';
import { SAMPLE } from '../assignment.js';
import { PARADIGMS, DERIVATION, DISTRIBUTION, STRESS_PROBLEMS, TONE_PROBLEMS } from '../phon-problems.js';
import { parseBracket } from '../marking.js';

const parse = src => { try { return { trees: [parseBracket(src)] }; } catch (e) { return { error: e.message }; } };

test('every template question reads and has skills', () => {
  for (const c of TEMPLATES) {
    const read = readCourse(c);
    assert.equal(read.weeks.length, c.weeks.length);
    for (const w of c.weeks) for (const q of w.questions) {
      assert.ok(TYPES[q.type], q.type);
      readQuestion(q);
      const s = skillsOf(q);
      assert.ok(s.length && s.every(id => SKILLS[id]), c.id + ' ' + q.id);
    }
  }
});

test('the right answer to a template question is marked right', () => {
  const all = TEMPLATES.flatMap(c => c.weeks.flatMap(w => w.questions));
  const q = id => all.find(x => x.id === id);
  assert.ok(checkAnswer(q('x0'), { tree: q('x0').keys[0] }).pass);
  assert.ok(checkAnswer(q('sym0'), 'ʃ').pass);
  assert.ok(checkAnswer(q('tr0'), '/kæt/').pass);
  assert.ok(checkAnswer(q('tr4'), 'dʒʌdʒ').pass);
  for (const p of PARADIGMS) assert.ok(checkAnswer(q(p.id), p.key).pass, p.id);
  for (const p of DERIVATION) assert.ok(checkAnswer(q(p.id), p.key).pass, p.id);
  for (const p of STRESS_PROBLEMS) assert.ok(checkAnswer(q(p.id), { rule: 'penult', secondary: 'none', codaHeavy: true, heavyFrom: 'left', otherwise: 'first', ...p.key }).pass, p.id);
  for (const p of TONE_PROBLEMS) assert.ok(checkAnswer(q(p.id), { direction: 'right', extraSyllables: 'spread', extraTones: 'contour', adjacent: 'keep', defaultTone: 'L', ...p.key }).pass, p.id);
  assert.ok(checkAnswer(q('sl5'), 'lambda P lambda Q forall x (P(x) -> Q(x))').pass);
  assert.ok(checkAnswer(q('st6'), '<et,t>').pass);
  assert.ok(checkAnswer(q('sv1'), [true, false, true, false]).pass);
});

test('an empty answer is not a try', () => {
  for (const c of TEMPLATES) for (const w of c.weeks) for (const q of w.questions) {
    const r = checkAnswer(q, undefined);
    assert.ok(r.unready && !r.pass && r.message, q.type);
  }
});

test('progress, skills, hand-in and gradebook agree', async () => {
  const course = readCourse(TEMPLATES.find(t => t.id === 'tpl-phonetics'));
  const progress = {};
  const [a, b, c] = course.weeks[0].questions;
  attempt(progress, a, 'ʃ', checkAnswer(a, 'ʃ'));
  attempt(progress, b, 'x', checkAnswer(b, 'x'));
  attempt(progress, b, 'ð', checkAnswer(b, 'ð'));
  attempt(progress, b, 'x', checkAnswer(b, 'x'));                 // a later wrong one does not undo it
  attempt(progress, c, '', checkAnswer(c, ''));
  const s = courseSkills(course, progress).find(k => k.id === 'symbols');
  assert.deepEqual([s.count, s.passed, s.star], [2, true, false]);
  const sent = await handInText(handIn(course, progress, { name: 'Sam =1', number: '42' }, '2027-01-02'), 2, 40);
  const quoted = sent.replace(/(.{60})/g, '$1\n> ');
  const { results, errors } = await readResults('hello\n' + quoted + '\nbye');
  assert.deepEqual(errors, []);
  const rows = gradebook(course, results);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].weeks[0], { done: 2, total: 8 });
  assert.match(toCsv(course, rows), /Sam =1,42,2 of 8/);
  assert.equal((await readResults('nothing')).results.length, 0);
});

test('old assignments open, and weeks sent one at a time add up', async () => {
  const c = readCourse(await unpack(await pack(SAMPLE)));
  assert.equal(c.weeks[0].questions.length, 8);
  const full = readCourse(TEMPLATES.find(t => t.id === 'tpl-syntax'));
  const one = readCourse(shareable(full, full.weeks[0].id)), two = readCourse(shareable(full, full.weeks[1].id));
  assert.equal(merge(merge(null, one), two).weeks.length, 2);
  assert.equal(merge(merge(null, one), one).weeks.length, 1);
  assert.throws(() => readCourse({ format: 'trees-course', weeks: [{ questions: [{ type: 'nope' }] }] }), /Week 1, question 1/);
  assert.equal(newCourse().weeks.length, 1);
});

test('importing a worksheet: trees go in, phonology is not mistaken for syntax', () => {
  const r = importText(`Week 3 homework
Draw trees for these sentences.
1. [IP [NP Kim] [I' [I will] [VP sleep]]]
2. Pat can swim.
3. Derive the plural of kæt, dɔɡ and bʌs.
4. Give the underlying forms.`, parse);
  assert.equal(r.todo.filter(t => /Derive|underlying/.test(t.sentence)).length, 0);
  assert.ok(r.notes.some(n => /phonetics, phonology/.test(n)));
  assert.equal(r.questions.length + r.todo.length >= 2, true);
  assert.ok(r.todo.some(t => t.sentence === 'Pat can swim'), JSON.stringify(r.todo));
});
