import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mark, SKILLS } from '../marking.js';

const passed = r => Object.keys(SKILLS).filter(id => r.skills[id].pass);
const failed = r => Object.keys(SKILLS).filter(id => r.skills[id].tested && !r.skills[id].pass);
const red = r => r.nodes.filter(n => n.status === 'wrong').map(n => n.label);

const subj = "[NP [N' [N Pat]]]";
const obj = "[NP [N' [N dogs]]]";
const inParks = "[PP [P' [P in] [NP [N' [N parks]]]]]";
const ip = vp => `[IP ${subj} [I' [I will] ${vp}]]`;
const SEE = ip(`[VP [V' [V see] ${obj}]]`);
const PP_V = ip(`[VP [V' [V' [V see] ${obj}] ${inParks}]]`);
const PP_N = ip(`[VP [V' [V see] [NP [N' [N' [N dogs]] ${inParks}]]]]`);
const DP = ip("[VP [V' [V see] [DP [D' [D the] [NP [N' [N dogs]]]]]]]");
const DET_NP = ip("[VP [V' [V see] [NP [Det the] [N' [N dogs]]]]]");
const CP = ip("[VP [V' [V think] [CP [C' [C that] [IP [NP [N' [N dogs]]] [I' [I can] [VP [V' [V swim]]]]]]]]]");

test('a correct tree is complete and passes exactly the skills it tests', () => {
  for (const t of [SEE, PP_V, PP_N, DP, DET_NP, CP]) {
    const r = mark(t, t);
    assert.equal(r.complete, true, t);
    assert.deepEqual(failed(r), []);
    assert.deepEqual(r.hints, []);
  }
  assert.deepEqual(passed(mark(SEE, SEE)), ['heads-projection', 'category', 'complements', 'specifiers', 'inflection', 'binary']);
  assert.ok(passed(mark(PP_V, PP_V)).includes('adjuncts'));
  assert.ok(passed(mark(PP_V, PP_V)).includes('pp-attachment'));
  assert.ok(passed(mark(DP, DP)).includes('determiners'));
  assert.ok(passed(mark(DET_NP, DET_NP)).includes('determiners'));
  assert.ok(passed(mark(CP, CP)).includes('clauses'));
});

test('category: a wrong category is red on that branch and fails only labelling and projection', () => {
  const r = mark(SEE.replace(obj, "[AP [A' [A dogs]]]"), SEE);
  assert.deepEqual(red(r), ['AP', "A'", 'A']);
  assert.deepEqual(failed(r), ['category']);
  assert.equal(r.skills.complements.pass, true);
});

test('T and TP are accepted for I and IP', () => {
  const t = SEE.replace('[IP', '[TP').replace("[I' [I ", "[T' [T ");
  assert.equal(mark(t, SEE).complete, true);
  assert.equal(mark(SEE, t).complete, true);
});

test("complements: a phrase beside X' instead of the head fails", () => {
  const r = mark(ip(`[VP [V' [V' [V see]] ${obj}]]`), SEE);
  assert.equal(r.skills.complements.pass, false);
  assert.ok(r.hints.some(h => h.skill === 'complements' && h.message.includes('dogs')));
});

test('complements: a bare head as sister of V fails', () => {
  assert.equal(mark(SEE.replace(obj, '[N dogs]'), SEE).skills.complements.pass, false);
});

test("adjuncts: a PP put inside the lowest V' as a third daughter", () => {
  const r = mark(ip(`[VP [V' [V see] ${obj} ${inParks}]]`), PP_V);
  assert.equal(r.skills.adjuncts.pass, false);
  assert.equal(r.skills.binary.pass, false);
  assert.equal(r.skills.inflection.pass, true);
  assert.deepEqual(red(r), ["V'"]);
});

test('PP attachment: noun for verb, and verb for noun', () => {
  for (const [s, k] of [[PP_N, PP_V], [PP_V, PP_N]]) {
    const r = mark(s, k);
    assert.equal(r.complete, false);
    assert.equal(r.skills['pp-attachment'].pass, false);
    assert.equal(r.skills['heads-projection'].pass, true);
    assert.equal(r.skills.specifiers.pass, true);
    assert.ok(r.nodes.some(n => n.reasons.some(x => x.code === 'bad-group')));
  }
});

test('either attachment passes when both are keys', () => {
  assert.equal(mark(PP_N, [PP_V, PP_N]).complete, true);
  assert.equal(mark(PP_V, [PP_V, PP_N]).complete, true);
});

test('specifiers: a subject left out of the IP structure', () => {
  const s = `[IP [I' ${subj} [I' [I will] [VP [V' [V see] ${obj}]]]]]`;
  assert.equal(mark(s, SEE).skills.specifiers.pass, false);
});

test('inflection: the auxiliary labelled as a verb', () => {
  const r = mark(SEE.replace('[I will]', '[V will]'), SEE);
  assert.equal(r.skills.inflection.pass, false);
  assert.equal(r.skills.category.pass, false);
});

test('clauses: a missing CP layer', () => {
  const s = ip("[VP [V' [V think] [IP [C that] [IP [NP [N' [N dogs]]] [I' [I can] [VP [V' [V swim]]]]]]]]");
  const r = mark(s, CP);
  assert.equal(r.wordsMatch, true);
  assert.equal(r.skills.clauses.pass, false);
});

test('determiners: NP analysis against a DP key', () => {
  const r = mark(DET_NP, DP);
  assert.equal(r.skills.determiners.pass, false);
  assert.equal(r.skills.inflection.pass, true);
});

test('binary branching: a flat clause', () => {
  const r = mark(`[IP ${subj} [I will] [VP [V' [V see] ${obj}]]]`, SEE);
  assert.equal(r.skills.binary.pass, false);
  assert.ok(red(r).includes('IP'));
});

test('binary branching: a flat key is followed', () => {
  const flat = ip(`[VP [V' [V see] ${obj} ${inParks}]]`);
  assert.equal(mark(flat, flat).complete, true);
});

test('a triangle hides what is under it from the skills', () => {
  const r = mark(ip("[VP [V' [V see] [DP \\roof the dogs]]]"), DP);
  assert.equal(r.complete, true);
  assert.equal(r.skills.determiners.pass, true);          // DP itself is still there to be judged
  assert.equal(r.skills.complements.pass, true);
});

test('hints never quote a key label', () => {
  const r = mark(PP_N, PP_V);
  assert.ok(r.hints.length);
  for (const h of r.hints) assert.doesNotMatch(h.message.split(': ').slice(1).join(''), /\b[A-Z]P\b|'/);
});

test('different words: nothing is assessed', () => {
  const r = mark(SEE.replace('dogs', 'cats'), SEE);
  assert.equal(r.wordsMatch, false);
  assert.deepEqual(passed(r), []);
});

test('labels and branching are not failed just because a group is missing', () => {
  const r = mark(PP_N, PP_V);
  assert.equal(r.skills.category.tested, false);
  assert.equal(r.skills.binary.tested, false);
  assert.ok(!r.hints.some(h => h.skill === 'category' || h.skill === 'binary'));
});

test('a label in the wrong case is pointed out', () => {
  const said = label => mark(SEE.replace('[N dogs]', `[${label} dogs]`), SEE).nodes.flatMap(n => n.reasons).find(r => r.code === 'bad-label').message;
  assert.match(said('n'), /did you mean N\?/);
  assert.match(said('np'), /did you mean NP\?/);
  assert.doesNotMatch(said('Noun'), /did you mean/);
});
