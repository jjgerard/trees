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

// More of the same, for the Semantics course only (the introduction course uses the lists above).
export const MORE_TRUTH_QUESTIONS = [
  { id: 'sv5', sentences: [['Every grey cat is happy.', '∀x[grey(x) ∧ cat(x) → happy(x)]'], ['Not every person smokes.', '¬∀x[person(x) → smoke(x)]'], ['Ann likes Cleo or Cleo likes Dot.', 'like(ann, cleo) ∨ like(cleo, dot)'], ['If Bob sleeps, Ann smokes.', 'sleep(bob) → smoke(ann)']] },
  { id: 'sv6', sentences: [['Everyone who Bob sees is a cat.', '∀x[see(bob, x) → cat(x)]'], ['Someone likes everyone who likes them.', '∃x[∀y[like(y, x) → like(x, y)]]'], ['No person likes themselves.', '¬∃x[person(x) ∧ like(x, x)]'], ['Every cat is liked by someone.', '∀x[cat(x) → ∃y[like(y, x)]]'], ['Every cat likes someone.', '∀x[cat(x) → ∃y[like(x, y)]]']] },
];

export const MORE_TYPE_QUESTIONS = [
  { id: 'st9', expression: 'person who Ann likes (a noun with a relative clause)', key: '<e,t>' },
  { id: 'st10', expression: 'some', key: '<<e,t>,<<e,t>,t>>' },
  { id: 'st11', expression: 'very (it turns one adjective into another)', key: '<<e,t>,<e,t>>' },
  { id: 'st12', expression: 'not (as in “it is not the case that …”)', key: '<t,t>' },
];

export const DENOTATION_QUESTIONS = [
  { id: 'sd1', formula: 'λx. cat(x)' },
  { id: 'sd2', formula: 'λx. happy(x) ∧ ¬cat(x)' },
  { id: 'sd3', formula: 'λx. like(ann, x)' },
  { id: 'sd4', formula: 'λx. like(x, ann)' },
  { id: 'sd5', formula: 'λx. dog(x)' },
  { id: 'sd6', formula: 'λx. person(x) ∧ ∃y[cat(y) ∧ like(x, y)]' },
  { id: 'sd7', formula: 'λx. cat(x) → sleep(x)' },
  { id: 'sd8', formula: 'λx. ∀y[cat(y) → like(x, y)]' },
];

export const MORE_LAMBDA_QUESTIONS = [
  { id: 'sl8', ask: 'the adjective “grey”', key: 'λx. grey(x)', hint: 'It is a property, like a noun.' },
  { id: 'sl9', ask: 'the determiner “some”', key: 'λP. λQ. ∃x[P(x) ∧ Q(x)]', hint: 'There is something that is both P and Q.' },
  { id: 'sl10', ask: 'the verb phrase “likes Cleo”', key: 'λx. like(x, cleo)', hint: 'The things that like Cleo. Use like(x, cleo).' },
  { id: 'sl11', ask: 'the phrase “person who smokes”', key: 'λx. person(x) ∧ smoke(x)', hint: 'Both things hold of the same individual.' },
  { id: 'sl12', ask: 'the quantifier phrase “no dog”', key: 'λQ. ¬∃x[dog(x) ∧ Q(x)]', hint: 'It takes a verb phrase meaning Q.' },
];

export const REDUCE_QUESTIONS = [
  { id: 'sr1', expression: '[λx. smoke(x)](bob)' },
  { id: 'sr2', expression: '[λx. λy. like(y, x)](cleo)' },
  { id: 'sr3', expression: '[λx. λy. like(y, x)](cleo)(ann)' },
  { id: 'sr4', expression: '[λP. P(ann)](λx. happy(x))' },
  { id: 'sr5', expression: '[λP. λx. grey(x) ∧ P(x)](λy. cat(y))' },
  { id: 'sr6', expression: '[λQ. ∃x[cat(x) ∧ Q(x)]](λy. sleep(y))' },
  { id: 'sr7', expression: '[λP. λQ. ∀x[P(x) → Q(x)]](λy. cat(y))(λz. happy(z))' },
  { id: 'sr8', expression: '[λQ. ¬∃x[dog(x) ∧ Q(x)]](λy. [λz. λw. like(w, z)](ann)(y))' },
];

export const TRANSLATE_QUESTIONS = [
  { id: 'sn1', sentence: 'Ann smokes, but Bob does not.', keys: ['smoke(ann) ∧ ¬smoke(bob)'] },
  { id: 'sn2', sentence: 'If Bob smokes, Ann is happy.', keys: ['smoke(bob) → happy(ann)'] },
  { id: 'sn3', sentence: 'Every happy cat sleeps.', keys: ['∀x[happy(x) ∧ cat(x) → sleep(x)]'] },
  { id: 'sn4', sentence: 'No dog likes Ann.', keys: ['¬∃x[dog(x) ∧ like(x, ann)]'] },
  { id: 'sn5', sentence: 'Not every person smokes.', keys: ['¬∀x[person(x) → smoke(x)]'] },
  { id: 'sn6', sentence: 'Cleo likes someone who likes Cleo.', keys: ['∃x[like(cleo, x) ∧ like(x, cleo)]'] },
  { id: 'sn7', sentence: 'Only cats sleep.', keys: ['∀x[sleep(x) → cat(x)]'] },
];

const EVERYONE_LIKES = 'Every person likes some cat.', NOT_HAPPY = 'Every cat is not happy.', SEEN = 'Someone sees every cat.';
export const SCOPE_QUESTIONS = [
  { id: 'sp1', sentence: EVERYONE_LIKES, note: 'The reading where different people may like different cats.', keys: ['∀x[person(x) → ∃y[cat(y) ∧ like(x, y)]]'], scope: true },
  { id: 'sp2', sentence: EVERYONE_LIKES, note: 'The reading where there is one cat that they all like.', keys: ['∃y[cat(y) ∧ ∀x[person(x) → like(x, y)]]'], scope: true },
  { id: 'sp3', sentence: NOT_HAPPY, note: 'The reading where there is no happy cat.', keys: ['∀x[cat(x) → ¬happy(x)]'], scope: true },
  { id: 'sp4', sentence: NOT_HAPPY, note: 'The reading where at least one cat is not happy.', keys: ['¬∀x[cat(x) → happy(x)]'], scope: true },
  { id: 'sp5', sentence: SEEN, note: 'The reading where one individual sees them all.', keys: ['∃x[∀y[cat(y) → see(x, y)]]'], scope: true },
  { id: 'sp6', sentence: SEEN, note: 'The reading where each cat is seen, perhaps by different individuals.', keys: ['∀y[cat(y) → ∃x[see(x, y)]]'], scope: true },
];

export const ENTAIL_QUESTIONS = [
  { id: 'se1', a: ['Ann is a grey cat.', 'grey(ann) ∧ cat(ann)'], b: ['Ann is a cat.', 'cat(ann)'] },
  { id: 'se2', a: ['Some cat sleeps.', '∃x[cat(x) ∧ sleep(x)]'], b: ['Some grey cat sleeps.', '∃x[grey(x) ∧ cat(x) ∧ sleep(x)]'] },
  { id: 'se3', a: ['No cat smokes.', '¬∃x[cat(x) ∧ smoke(x)]'], b: ['Every cat does not smoke.', '∀x[cat(x) → ¬smoke(x)]'] },
  { id: 'se4', a: ['Every cat sleeps.', '∀x[cat(x) → sleep(x)]'], b: ['Some cat sleeps.', '∃x[cat(x) ∧ sleep(x)]'] },
  { id: 'se5', a: ['There is a cat that every person likes.', '∃y[cat(y) ∧ ∀x[person(x) → like(x, y)]]'], b: ['Every person likes a cat of their own choosing.', '∀x[person(x) → ∃y[cat(y) ∧ like(x, y)]]'] },
  { id: 'se6', a: ['Every cat sleeps.', '∀x[cat(x) → sleep(x)]'], b: ['Every grey cat sleeps.', '∀x[grey(x) ∧ cat(x) → sleep(x)]'] },
];

export const MORE_COMPOSE_QUESTIONS = [
  { id: 'sc6', tree: '[S [DP [D no] [NP [N dog]]] [VP [V smokes]]]' },
  { id: 'sc7', tree: '[S [DP [D every] [NP [A grey] [N cat]]] [VP [V sleeps]]]' },
  { id: 'sc8', tree: '[S [DP [D some] [NP [A happy] [N person]]] [VP [V likes] [NP [N Cleo]]]]' },
];

export const GAP_COMPOSE_QUESTIONS = [
  { id: 'sc9', tree: '[S [DP [D every] [NP [N person] [CP [C who] [S\' 1 [S [NP t_1] [VP [V likes] [NP [N Cleo]]]]]]]] [VP [V smokes]]]' },
  { id: 'sc10', sentence: 'Ann likes every cat', tree: '[S [DP [D every] [NP [N cat]]] [S\' 1 [S [NP [N Ann]] [VP [V likes] t_1]]]]' },
  { id: 'sc11', sentence: 'Bob sees some person', tree: '[S [DP [D some] [NP [N person]]] [S\' 1 [S [NP [N Bob]] [VP [V sees] t_1]]]]' },
];
