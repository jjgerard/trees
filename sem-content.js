// Semantics practice content: an invented little world and everyday English. Keys are checked by the tests.

export const MODEL = {
  individuals: ['ann', 'bob', 'cleo', 'dot'],
  sets: { cat: ['cleo', 'dot'], dog: [], person: ['ann', 'bob'], smoke: ['bob'], sleep: ['cleo', 'bob'], grey: ['cleo'], happy: ['ann', 'cleo', 'dot'] },
  relations: { like: [['ann', 'cleo'], ['ann', 'dot'], ['bob', 'ann'], ['cleo', 'ann']], see: [['bob', 'cleo'], ['bob', 'dot']] },
};

export const LEXICON = {
  Ann: 'ann', Bob: 'bob', Cleo: 'cleo', Dot: 'dot',
  cat: 'λx. cat(x)', dog: 'λx. dog(x)', person: 'λx. person(x)',
  smokes: 'λx. smoke(x)', sleeps: 'λx. sleep(x)',
  grey: 'λx. grey(x)', happy: 'λx. happy(x)',
  likes: 'λx. λy. like(y, x)', sees: 'λx. λy. see(y, x)',
  every: 'λP. λQ. ∀x[P(x) → Q(x)]', some: 'λP. λQ. ∃x[P(x) ∧ Q(x)]', no: 'λP. λQ. ¬∃x[P(x) ∧ Q(x)]',
  who: '', is: '', a: '',
};

export const TYPE_QUESTIONS = [
  { id: 'st1', expression: 'Ann', key: 'e' },
  { id: 'st2', expression: 'cat', key: '<e,t>' },
  { id: 'st3', expression: 'likes (a transitive verb)', key: '<e,<e,t>>' },
  { id: 'st4', expression: 'Bob smokes (a whole sentence)', key: 't' },
  { id: 'st5', expression: 'every', key: '<<e,t>,<<e,t>,t>>' },
  { id: 'st6', expression: 'every cat', key: '<<e,t>,t>' },
  { id: 'st7', expression: 'grey (an adjective)', key: '<e,t>' },
  { id: 'st8', expression: 'likes Cleo (a verb phrase)', key: '<e,t>' },
];

export const TRUTH_QUESTIONS = [
  { id: 'sv1', sentences: [['Bob smokes.', 'smoke(bob)'], ['Ann smokes.', 'smoke(ann)'], ['Ann likes Cleo.', 'like(ann, cleo)'], ['Cleo likes Dot.', 'like(cleo, dot)']] },
  { id: 'sv2', sentences: [['Every cat is happy.', '∀x[cat(x) → happy(x)]'], ['Every cat sleeps.', '∀x[cat(x) → sleep(x)]'], ['Some person smokes.', '∃x[person(x) ∧ smoke(x)]'], ['No cat is grey.', '¬∃x[cat(x) ∧ grey(x)]']] },
  { id: 'sv3', sentences: [['Every dog smokes.', '∀x[dog(x) → smoke(x)]'], ['Some dog smokes.', '∃x[dog(x) ∧ smoke(x)]'], ['Ann likes every cat.', '∀x[cat(x) → like(ann, x)]'], ['Some cat likes every person.', '∃x[cat(x) ∧ ∀y[person(y) → like(x, y)]]']] },
  { id: 'sv4', sentences: [['Everyone who Ann likes is happy.', '∀x[like(ann, x) → happy(x)]'], ['Someone likes Ann.', '∃x[like(x, ann)]'], ['Nobody likes Bob.', '¬∃x[like(x, bob)]'], ['Every person likes some cat.', '∀x[person(x) → ∃y[cat(y) ∧ like(x, y)]]']] },
];

export const LAMBDA_QUESTIONS = [
  { id: 'sl1', ask: 'the intransitive verb “smokes”', key: 'λx. smoke(x)', hint: 'It takes one individual and gives true or false. Use the predicate smoke(x).' },
  { id: 'sl2', ask: 'the transitive verb “likes”', key: 'λx. λy. like(y, x)', hint: 'The object goes in first. like(y, x) means y likes x.' },
  { id: 'sl3', ask: 'the phrase “grey cat”', key: 'λx. grey(x) ∧ cat(x)', hint: 'Use predicates grey(x) and cat(x).' },
  { id: 'sl4', ask: 'the relative clause “who Ann likes”', key: 'λx. like(ann, x)', hint: 'The things that Ann likes. Use like(ann, x).' },
  { id: 'sl5', ask: 'the determiner “every”', key: 'λP. λQ. ∀x[P(x) → Q(x)]', hint: 'It takes a noun meaning P, then a verb phrase meaning Q.' },
  { id: 'sl6', ask: 'the determiner “no”', key: 'λP. λQ. ¬∃x[P(x) ∧ Q(x)]', hint: 'There is nothing that is both P and Q.' },
  { id: 'sl7', ask: 'the quantifier phrase “some cat”', key: 'λQ. ∃x[cat(x) ∧ Q(x)]', hint: 'It takes a verb phrase meaning Q.' },
];

export const COMPOSE_QUESTIONS = [
  { id: 'sc1', tree: '[S [NP [N Ann]] [VP [V smokes]]]' },
  { id: 'sc2', tree: '[S [NP [N Ann]] [VP [V likes] [NP [N Cleo]]]]' },
  { id: 'sc3', tree: '[S [NP [N Cleo]] [VP [V is] [NP [D a] [NP [A grey] [N cat]]]]]' },
  { id: 'sc4', tree: '[S [DP [D every] [NP [N cat]]] [VP [V sleeps]]]' },
  { id: 'sc5', tree: '[S [DP [D some] [NP [N person] [CP [C who] [S\' 1 [S [NP [N Ann]] [VP [V likes] t_1]]]]]] [VP [V smokes]]]' },
];
