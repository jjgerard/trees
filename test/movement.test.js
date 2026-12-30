import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark } from '../marking.js';
import { wordsOf, keyProblems, indexArrows, toBracket } from '../assignment.js';
import { checkAnswer, readQuestion, redact } from '../questions.js';
import { TEMPLATES } from '../templates.js';

const week = TEMPLATES.find(t => t.id === 'tpl-syntax').weeks.find(w => w.title === 'Movement');
const WH = week.questions[1].keys[0];

test('movement keys are usable, and the sentence is what is said', () => {
  for (const q of week.questions) { assert.deepEqual(keyProblems(q.keys[0]), [], q.keys[0]); readQuestion(q); assert.ok(mark(q.keys[0], q.keys).complete); }
  assert.deepEqual(wordsOf(WH), ['What', 'will', 'Pat', 'see']);
  assert.equal(week.questions[1].sentence, 'What will Pat see');
  assert.equal(redact(week.questions[1]).move, true);
  assert.equal(mark(WH, WH).skills.movement.pass, true);
});

test('any subscript letters do, but the connections must be right', () => {
  assert.ok(mark(WH.replace(/_i/g, '_2').replace(/_j/g, '_1'), WH).complete);
  const swapped = WH.replace('[I t_i]', '[I t_j]').replace('[NP t_j]', '[NP t_i]');
  const unconnected = WH.replace(/_[ij]/g, '');
  for (const bad of [swapped, unconnected]) {
    const r = mark(bad, WH);
    assert.equal(r.complete, false);
    assert.equal(r.skills.movement.pass, false);
    assert.equal(r.skills.complements.pass, true);
  }
});

test('a missing or extra trace is about movement, not the words', () => {
  const none = "[CP [NP [N' [N What]]] [C' [C will] [IP [NP [N' [N Pat]]] [I' [VP [V' [V see]]]]]]]";
  const r = checkAnswer(week.questions[1], { tree: none });
  assert.equal(r.pass, false);
  assert.equal(r.skills.movement, false);
  assert.match(r.detail.hints[0].message, /something has moved/);
  const plain = "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V sleep]] [NP t]]]]";
  assert.match(mark(plain, "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V sleep]]]]]").hints[0].message, /nothing moves/);
});

test('arrows drawn on the page count as subscripts', () => {
  const leaf = (label, ref) => ({ label, ref, word: true, children: [] });
  const node = (label, ref, ...children) => ({ label, ref, children });
  const drawn = node('CP', '1', node("C'", '2', node('C', '3', leaf('will', '4')),
    node('IP', '5', node('NP', '6', node("N'", '7', node('N', '8', leaf('Pat', '9')))), node("I'", '10', node('I', '11', leaf('t', '12')), node('VP', '13', node("V'", '14', node('V', '15', leaf('sleep', '16'))))))));
  assert.ok(mark(toBracket(indexArrows(drawn, [['12', '4']])), week.questions[0].keys[0]).complete);
  assert.ok(!mark(toBracket(indexArrows(drawn, [])), week.questions[0].keys[0]).complete);
});
