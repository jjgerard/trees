import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, show, parseType, showType, typecheck, truth, equivalent, compose } from '../semantics.js';
import { MODEL, LEXICON, TYPE_QUESTIONS, TRUTH_QUESTIONS, LAMBDA_QUESTIONS, COMPOSE_QUESTIONS } from '../sem-content.js';
import { parseBracket } from '../marking.js';

test('types read in long and short forms', () => {
  assert.equal(showType(parseType('<e,t>')), '⟨e,t⟩');
  assert.equal(showType(parseType('et')), '⟨e,t⟩');
  assert.equal(showType(parseType('<<e,t>,<<e,t>,t>>')), '⟨⟨e,t⟩,⟨⟨e,t⟩,t⟩⟩');
  assert.equal(showType(parseType('<et,t>')), '⟨⟨e,t⟩,t⟩');
  assert.throws(() => parseType('x'));
});

test('formulas read in symbols and in ASCII', () => {
  for (const s of ['λP. λQ. ∀x[P(x) → Q(x)]', '\\P \\Q forall x (P(x) -> Q(x))', 'lambda P. lambda Q. forall x. P(x) -> Q(x)'])
    assert.ok(equivalent(s, 'λP. λQ. ∀x[P(x) → Q(x)]').same, s);
  assert.throws(() => parse('λx. cat(x'), /missing|early/);
  assert.equal(show(parse('λx. λy. like(y, x)')), 'λx. λy. like(y, x)');
});

test('equivalence accepts other ways of saying it and rejects different meanings', () => {
  assert.ok(equivalent('λx. cat(x) ∧ grey(x)', 'λx. grey(x) ∧ cat(x)').same);
  assert.ok(equivalent('λP. λQ. ¬∃x[P(x) ∧ Q(x)]', 'λP. λQ. ∀x[P(x) → ¬Q(x)]').same);
  assert.ok(!equivalent('λx. λy. like(x, y)', 'λx. λy. like(y, x)').same);
  assert.ok(!equivalent('λP. λQ. ∀x[Q(x) → P(x)]', 'λP. λQ. ∀x[P(x) → Q(x)]').same);
  assert.ok(!equivalent('cat(x)', 'λx. cat(x)').same);
});

test('type errors are said plainly', () => {
  assert.throws(() => typecheck(parse('λx. x(ann)')), /not a function/);
});

test('the content is right', () => {
  for (const q of TYPE_QUESTIONS) parseType(q.key);
  for (const q of TRUTH_QUESTIONS) {
    const values = q.sentences.map(s => truth(s[1], MODEL));
    assert.ok(values.includes(true) && values.includes(false), q.id + ' is all one value');
  }
  for (const q of LAMBDA_QUESTIONS) assert.ok(equivalent(q.key, q.key).same, q.id);
  for (const q of COMPOSE_QUESTIONS) {
    const r = compose(parseBracket(q.tree), LEXICON);
    assert.equal(showType(r.root.type), 't', q.id);
    truth(r.root.x, MODEL);
  }
});

test('composition uses the three rules', () => {
  const rules = compose(parseBracket(COMPOSE_QUESTIONS[4].tree), LEXICON).rows.map(r => r.rule);
  for (const r of ['function application', 'predicate abstraction', 'predicate modification']) assert.ok(rules.includes(r), r);
});
