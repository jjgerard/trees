import test from 'node:test';
import assert from 'node:assert/strict';
import { SEGMENTS, FEATURES, segment, featuresOf, classOf, describeClass, unsegment } from '../features.js';
import { parseRule, parseRules, derive, check, checkParadigm, derivationTex } from '../rules.js';
import { parseData, analyse, checkAllophony } from '../phonemics.js';
import { ONSETS, syllabify, transcribe, assignStress, checkSyllables, checkStress } from '../prosody.js';
import { associate, checkTone, checkLines, write, syllablesOf } from '../tone.js';
import { LINE_PROBLEMS, TONE_PROBLEMS, SYLLABLE_PROBLEMS, STRESS_PROBLEMS, DISTRIBUTION, DERIVATION, PARADIGMS, CLASS_DRILLS, SYMBOL_DRILLS, DRILL_INVENTORY } from '../phon-problems.js';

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

const solve = (p, a = p.key) => checkParadigm(parseRules(a.rules).rules, a.stems, a.affixes, p.rows.map(r => r.slice(1)));

test('every paradigm is solved by its key and not by taking the bare forms at face value', () => {
  for (const p of PARADIGMS) {
    const r = solve(p);
    assert.ok(r.pass, `${p.id}: ${r.cells.flat().filter(c => !c.ok).map(c => `${c.underlying} gave ${c.surface}, not ${c.expected}`).join('; ')}`);
    assert.ok(!solve(p, { ...p.key, stems: p.rows.map(x => x[1]), rules: '' }).pass, p.id);
    assert.equal(p.rows[0].length, p.columns.length + 1);
  }
});

test('underlying forms may be typed with slashes and hyphens', () => {
  const p = PARADIGMS[0];
  assert.ok(solve(p, { ...p.key, stems: p.key.stems.map(s => `/${s}/`), affixes: ['', '-a'] }).pass);
});

const sylls = (w, o) => transcribe(syllabify(w, ONSETS[o || 'english']));

test('syllables take the longest onset the language allows', () => {
  assert.equal(sylls('ɛkstɹə'), 'ɛk.stɹə');
  assert.equal(sylls('ætləs'), 'æt.ləs');
  assert.equal(sylls('sɪŋəɹ'), 'sɪŋ.əɹ');
  assert.equal(sylls('patra', 'simple'), 'pat.ra');
  assert.equal(sylls('asta', 'rising'), 'as.ta');
  assert.equal(sylls('baɪtən'), 'baɪ.tən');
  assert.equal(sylls('bʌtn̩').normalize('NFC'), 'bʌ.tn̩'.normalize('NFC'));
  assert.throws(() => sylls('pst'), /no vowel/);
});

test('a syllable answer is compared by where its dots are', () => {
  assert.ok(checkSyllables('patra', 'pat.ra', ONSETS.simple).pass);
  assert.ok(!checkSyllables('patra', 'pa.tra', ONSETS.simple).pass);
  assert.ok(!checkSyllables('patra', 'pat.la', ONSETS.simple).sameWord);
});

test('the Latin stress rule looks at the weight of the next-to-last syllable', () => {
  const at = w => transcribe(syllabify(w, ONSETS.rising), assignStress(syllabify(w, ONSETS.rising), { rule: 'latin' }));
  assert.equal(at('tamanta'), 'taˈman.ta');
  assert.equal(at('tamata'), 'ˈta.ma.ta');
});

test('every stress problem is solved by its key, and its data need that rule', () => {
  for (const p of STRESS_PROBLEMS) {
    const r = checkStress(p.data, p.key, ONSETS[p.onsets]);
    assert.ok(r.pass, `${p.id}: ${r.rows.filter(x => !x.ok).map(x => `${x.word} gave ${x.predicted}`).join(', ')}`);
    for (const rule of ['initial', 'second', 'antepenult', 'penult', 'final']) {
      if (rule !== p.key.rule) assert.ok(!checkStress(p.data, { rule }, ONSETS[p.onsets]).pass, `${p.id} ${rule}`);
    }
    if (p.key.secondary) assert.ok(!checkStress(p.data, { ...p.key, secondary: 'none' }, ONSETS[p.onsets]).pass);
  }
});

test('the syllable problems can be read', () => {
  for (const p of SYLLABLE_PROBLEMS) for (const w of p.words) assert.ok(checkSyllables(w, sylls(w, p.onsets), ONSETS[p.onsets]).pass, w);
});

test('a rule can mention syllable edges, the end of a word included', () => {
  assert.equal(derive('at.ta.at', parseRules('t -> ʔ / _ .').rules).surface, 'aʔtaaʔ');
});

test('tones link one to one, then spread or crowd', () => {
  assert.deepEqual(associate(3, 'H L', {}).links, [[0], [1], [1]]);
  assert.deepEqual(associate(2, 'L H L', {}).links, [[0], [1, 2]]);
  assert.deepEqual(associate(3, 'L H', { direction: 'left' }).links, [[0], [0], [1]]);
  const a = associate(3, 'H', { extraSyllables: 'default' });
  assert.deepEqual(a.surface, ['H', 'L', 'L']);
  assert.deepEqual(associate(1, 'H L', { extraTones: 'drop' }).floating, [1]);
  assert.equal(write(syllablesOf('mata'), ['H', 'HL']), 'm\u00e1t\u00e2');
  assert.throws(() => associate(1, 'X'), /H, M and L/);
});

test('every tone problem is solved by its key and not by the settings it starts with', () => {
  for (const p of TONE_PROBLEMS) {
    const r = checkTone(p.data, p.key);
    assert.ok(r.pass, `${p.id}: ${r.rows.filter(x => !x.ok).map(x => `${x.melody} ${x.expected} gave ${x.predicted}`).join(', ')}`);
    if (Object.keys(p.key).length) assert.ok(!checkTone(p.data, {}).pass, p.id);
  }
});

test('drawn lines are compared as a set', () => {
  for (const p of LINE_PROBLEMS) {
    const n = syllablesOf(p.word).length;
    const lines = associate(n, p.melody, p.config).links.flatMap((l, s) => l.map(t => [t, s])).reverse();
    assert.ok(checkLines(n, p.melody, p.config, lines).pass, p.id);
    assert.equal(checkLines(n, p.melody, p.config, lines.slice(1)).missing, 1);
  }
});
