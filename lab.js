// The phonology workbench: try an analysis on your own data. Nothing is marked here.
import { specText } from './features.js';
import { parseRules, derive, surfaceOf, derivationTex } from './rules.js';
import { parseData, inventory, analyse } from './phonemics.js';
import { ONSETS, syllabify, transcribe } from './prosody.js';
import { TS, el, keyboard, area, photoButton, errorsBox, table } from './widgets.js';

const STORE = 'trees-studio-phon-v1';
let S = {
  data: "sapa 'stone'\nʃiko 'river'\nsotu 'bird'\npaʃi 'hand'\nmasu 'salt'\nʃimo 'night'", a: 's', b: 'ʃ',
  rules: 'Palatalization: s → ʃ / _ i', forms: 'sika > ʃika\nsapa > sapa\nmasi', syllabifyFirst: false,
};
const load = () => { try { Object.assign(S, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) { /* ignore */ } };
const save = () => {
  try { const old = JSON.parse(localStorage.getItem(STORE)) || {}; const { data, a, b, rules, forms, syllabifyFirst } = S; localStorage.setItem(STORE, JSON.stringify({ ...old, data, a, b, rules, forms, syllabifyFirst })); } catch (e) { /* full or blocked */ }
};

// ---------------------------------------------------------------- phonemic analysis

const envText = e => `${e.left === '#' ? '#' : e.left} _ ${e.right === '#' ? '#' : e.right}`;

function describeVerdict(r, a, b) {
  if (r.verdict === 'missing') return `[${!r.envA.length ? a : b}] does not occur in these data.`;
  if (r.verdict === 'contrast') return `/${a}/ and /${b}/ contrast: a minimal pair shows they are separate phonemes.`;
  if (r.verdict === 'overlap') return `No minimal pair, but both occur in the same environment (${r.shared.join(', ')}), so they are probably separate phonemes.`;
  let t = 'Complementary distribution: they never occur in the same environment, so they may be allophones of one phoneme.';
  if (r.restricted) {
    const basic = r.restricted === a ? b : a;
    const where = r.contexts.map(c => c.edge ? (c.side === 'right' ? 'at the end of a word' : 'at the start of a word')
      : `${c.side === 'right' ? 'before' : 'after'} ${c.sounds.join(', ')} ${specText(c.spec)}`);
    t += ` [${r.restricted}] occurs only ${where.join(', and ')}; [${basic}] occurs elsewhere. A likely analysis takes /${basic}/ as basic. Check that the sounds are similar enough to be one phoneme.`;
  } else t += ' No single neighbouring class explains it: look further than the sounds next door.';
  return t;
}

function data(root) {
  el('p', { className: 'muted' }, root, "One word to a line, in IPA, with a gloss if you like: paki 'dog'");
  const t = area(root, 'Data', S.data, 8, v => { S.data = v; save(); out.textContent = ''; fill(); });
  const row = el('div', { className: 'p-row' }, root);
  photoButton(row, '📷 Read IPA from a photo', 'ipa', lines => { S.data = lines.join('\n'); t.value = S.data; fill(); });
  row.append('Compare ');
  const selA = el('select', { className: 'ipa' }, row), selB = el('select', { className: 'ipa' }, row);
  const go = el('button', { type: 'button', className: 'strong' }, row, 'Analyse');
  const out = el('div', {}, root);

  function fill() {
    const inv = inventory(parseData(S.data).words).sort();
    for (const [sel, key] of [[selA, 'a'], [selB, 'b']]) {
      sel.textContent = '';
      for (const s of inv) el('option', { value: s }, sel, s);
      if (inv.includes(S[key])) sel.value = S[key]; else if (inv.length) S[key] = sel.value;
    }
  }
  selA.onchange = () => { S.a = selA.value; save(); out.textContent = ''; };
  selB.onchange = () => { S.b = selB.value; save(); out.textContent = ''; };
  go.onclick = () => {
    out.textContent = '';
    const { words, errors } = parseData(S.data);
    errorsBox(out, errors);
    const { a, b } = { a: selA.value, b: selB.value };
    if (!a || a === b) { el('div', { className: 'p-say' }, out, 'Choose two different sounds.'); return; }
    const r = analyse(words, a, b);
    el('div', { className: 'p-say' }, out, describeVerdict(r, a, b));
    if (r.pairs.length) {
      el('h3', {}, out, 'Minimal pairs');
      table(out, [`with ${a}`, `with ${b}`], r.pairs.map(p => p.map(w => `${w.form}${w.gloss ? ` ‘${w.gloss}’` : ''}`)));
    }
    const cols = el('div', { className: 'p-cols' }, out);
    for (const [s, envs] of [[a, r.envA], [b, r.envB]]) {
      const col = el('div', {}, cols);
      el('h3', {}, col, `Environments of [${s}]`);
      table(col, ['environment', 'word'], envs.map(e => [envText(e), e.word.form]));
    }
  };
  fill();
}

// ---------------------------------------------------------------- rules

const parseForms = text => String(text).split('\n').map(l => l.trim()).filter(Boolean).map(l => l.split(/\s*(?:>|→|->)\s*/).map(x => x.replace(/^[/[]|[\]/]$/g, '').trim()));

function derivationTable(out, rules, derivations, expected) {
  const rows = [
    [{ head: true, text: 'UR' }, ...derivations.map(d => `/${d.underlying}/`)],
    ...rules.map((r, i) => [{ head: true, text: r.name || `${i + 1}. ${r.text}` }, ...derivations.map(d => (d.steps[i].applied ? d.steps[i].form : '—'))]),
    [{ head: true, text: 'SR' }, ...derivations.map((d, i) => ({ text: `[${d.surface}]`, cls: expected?.[i] ? (d.surface === expected[i] ? 'good' : 'bad') : '' }))],
  ];
  if (expected?.some((x, i) => x && x !== derivations[i].surface)) rows.push([{ head: true, text: 'wanted' }, ...derivations.map((d, i) => (expected[i] && expected[i] !== d.surface ? `[${expected[i]}]` : ''))]);
  table(out, ['', ...derivations.map(() => '')], rows).rows[0].remove();
}

const RULE_HELP = 'One rule to a line, applied from the top down: A → B / C _ D, for example t → ɾ / V _ V (“t becomes ɾ between vowels”). Use sounds, [+voice], {p, t}, C, V, ∅, # (word edge), + (morpheme), C0, (X) and α. A name before a colon labels the rule. -> works for →.';

function rules(root) {
  el('p', { className: 'muted' }, root, RULE_HELP);
  const rt = area(root, 'Rules, in order', S.rules, 5, v => { S.rules = v; save(); });
  const ft = area(root, 'Forms: underlying, or underlying > expected surface form', S.forms, 5, v => { S.forms = v; save(); });
  const row = el('div', { className: 'p-row' }, root);
  const go = el('button', { type: 'button', className: 'strong' }, row, 'Derive');
  const save_ = el('button', { type: 'button' }, row, 'Download LaTeX');
  photoButton(row, '📷 Read rules from a photo', 'rules', lines => { S.rules = lines.join('\n'); rt.value = S.rules; });
  photoButton(row, '📷 Read forms from a photo', 'ipa', lines => { S.forms = lines.map(l => l.replace(/\s*['‘"“].*$/, '')).join('\n'); ft.value = S.forms; });
  const check_ = el('label', { className: 'muted' }, el('div', { className: 'p-row' }, root));
  const box = el('input', { type: 'checkbox', checked: S.syllabifyFirst }, check_);
  check_.append(' Mark syllables before the rules apply (as set under Syllables), so that “.” can be used in a rule');
  box.onchange = () => { S.syllabifyFirst = box.checked; save(); out.textContent = ''; };
  const syllabified = form => (S.syllabifyFirst
    ? form.split(/(\s+|\+)/).map(w => (/^(\s+|\+)$/.test(w) || !w ? w : transcribe(syllabify(w, S.onsets || ONSETS.english)))).join('') : form);
  const out = el('div', {}, root);
  const run = () => {
    out.textContent = '';
    const { rules: rs, errors } = parseRules(S.rules);
    const ds = [], expected = [];
    for (const [ur, sr] of parseForms(S.forms)) {
      try { const d = derive(syllabified(ur), rs); const want = sr ? surfaceOf(sr) : ''; ds.push(d); expected.push(want); }
      catch (e) { errors.push(`${ur}: ${e.message}`); }
    }
    errorsBox(out, errors);
    if (!ds.length) { el('div', { className: 'p-say' }, out, 'Add at least one underlying form.'); return null; }
    derivationTable(out, rs, ds, expected);
    return { rs, ds };
  };
  go.onclick = run;
  save_.onclick = () => { const r = run(); if (r) TS.download(new Blob([derivationTex(r.rs, r.ds)], { type: 'text/x-tex' }), 'derivation.tex'); };
}

export function phonemeLab(root) { load(); keyboard(root); data(root); }
export function ruleLab(root) { load(); keyboard(root); rules(root); }

export function derivations(out, rs, rows, expected) { derivationTable(out, rs, rows, expected); }
