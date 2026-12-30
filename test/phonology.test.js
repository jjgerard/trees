import test from 'node:test';
import assert from 'node:assert/strict';
import { SEGMENTS, FEATURES, segment, featuresOf, classOf, describeClass, unsegment } from '../features.js';
import { parseRule, parseRules, derive, check, derivationTex } from '../rules.js';
import { parseData, analyse, checkAllophony } from '../phonemics.js';
import { DISTRIBUTION, DERIVATION, CLASS_DRILLS, SYMBOL_DRILLS, DRILL_INVENTORY } from '../phon-problems.js';

const run = (rule, word) => derive(word, [parseRule(rule)]).surface;

test('every sound has a full feature bundle, and no two are alike', () => {
  const seen = new Map();
  for (const [s, { features }] of SEGMENTS) {
    for (const f of FEATURES) assert.ok(['+', '-', '0'].includes(features[f]), `${s} ${f}`);
    const key = FEATURES.map(f => features[f]).join('');
    assert.ok(!seen.has(key), `${s} = ${seen.get(key)}`);
    seen.set(key, s);
  }
});

test('transcriptions are read with diacritics, affricates and boundaries', () => {
  assert.equal(segment('kʰæt+z').length, 5);
  assert.equal(segment('tʃa').length, 2);
  assert.equal(featuresOf(segment('ã')[0]).nasal, '+');
  assert.equal(unsegment(segment('iːg')), 'iːɡ');
  assert.throws(() => segment('a7'), /not a symbol/);
});

test('natural classes', () => {
  assert.deepEqual(classOf([['+', 'nasal']], DRILL_INVENTORY), ['m', 'n', 'ŋ']);
  assert.ok(describeClass(['m', 'n', 'ŋ'], DRILL_INVENTORY).some(s => s.length === 1 && s[0][1] === 'nasal'));
  assert.equal(describeClass(['p', 'z'], DRILL_INVENTORY), null);
});

test('substitution, feature change, deletion and insertion', () => {
  assert.equal(run('s → ʃ / _ i', 'sisa'), 'ʃisa');
  assert.equal(run('[-sonorant] -> [-voice] / _ #', 'bad dab'), 'bat dap');
  assert.equal(run('V -> [+nasal] / _ [+nasal]', 'pan'), 'pa\u0303n');
  assert.equal(run('t -> [+spread glottis] / # _', 'tat'), 'tʰat');
  assert.equal(run('h -> ∅ / V _ V', 'aha ha'), 'aa ha');
  assert.equal(run('∅ -> e / # _ s C', 'ski'), 'eski');
  assert.equal(run('t -> ɾ / V _ V', 'ata'), 'aɾa');
});

test('optional and repeated context, sets and boundaries', () => {
  assert.equal(run('a -> e / _ C0 i', 'pasti'), 'pesti');
  assert.equal(run('a -> e / _ (n) i', 'kani kai kasi'), 'keni kei kasi');
  assert.equal(run('t -> d / _ {#, m}', 'tat atma'), 'tad adma');
  assert.equal(run('s -> z / V + _ V', 'a+sa asa'), 'aza asa');
});

test('order matters', () => {
  const p = DERIVATION.find(d => d.id === 'o1');
  const [a, b] = p.key.split('\n');
  assert.ok(check(parseRules(`${a}\n${b}`).rules, p.data).pass);
  assert.ok(!check(parseRules(`${b}\n${a}`).rules, p.data).pass);
});

test('every derivation problem is solved by its key', () => {
  for (const p of DERIVATION) {
    const { rules, errors } = parseRules(p.key);
    assert.deepEqual(errors, []);
    const r = check(rules, p.data);
    assert.ok(r.pass, `${p.id}: ${r.rows.filter(x => !x.ok).map(x => `${x.underlying} gave ${x.surface}`).join(', ')}`);
  }
});

test('mistakes in a rule are explained', () => {
  const { errors } = parseRules('a -> \n[+voise] -> a\nb -> p / _\nx');
  assert.equal(errors.length, 3);
  assert.match(errors[1], /voise/);
});

test('the data sets come out as intended', () => {
  const verdicts = Object.fromEntries(DISTRIBUTION.map(p => {
    const { words, errors } = parseData(p.data);
    assert.deepEqual(errors, []);
    return [p.id, analyse(words, p.a, p.b)];
  }));
  assert.equal(verdicts.d1.verdict, 'complementary');
  assert.equal(verdicts.d1.restricted, 'ʃ');
  assert.equal(verdicts.d2.verdict, 'contrast');
  assert.equal(verdicts.d3.restricted, 'ð');
  assert.equal(verdicts.d4.restricted, 'ŋ');
});

test('drills refer to real sounds and non-empty classes', () => {
  for (const d of CLASS_DRILLS) assert.ok(classOf(d.spec, DRILL_INVENTORY).length > 1, d.id);
  for (const s of SYMBOL_DRILLS) assert.ok(SEGMENTS.has(s), s);
});

test('derivations export to LaTeX', () => {
  const { rules } = parseRules('Flapping: t -> ɾ / V _ V');
  const t = derivationTex(rules, [derive('ata', rules)]);
  assert.match(t, /Flapping & aɾa/);
});

test('an allophone rule is checked against the data', () => {
  const rules = { d1: 's -> ʃ / _ i', d3: 'd -> ð / V _ V', d4: 'n -> ŋ / _ [-syllabic, +dorsal]' };
  for (const p of DISTRIBUTION.filter(x => rules[x.id])) {
    const { words } = parseData(p.data);
    const basic = analyse(words, p.a, p.b).restricted === p.a ? p.b : p.a;
    const allophone = basic === p.a ? p.b : p.a;
    assert.ok(checkAllophony(words, basic, allophone, parseRules(rules[p.id]).rules).pass, p.id);
    assert.ok(!checkAllophony(words, basic, allophone, []).pass, p.id);
  }
});
