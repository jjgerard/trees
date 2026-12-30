// The Phonology tab: the IPA chart and features, phonemic analysis of a data set, ordered rules, and practice.
// The engines are features.js, phonemics.js and rules.js; this file only draws the page.
import { CONSONANTS, PLACES, MANNERS, VOWELS, HEIGHTS, BACKNESS, FEATURES, SEGMENTS, DIACRITICS,
  segment, featuresOf, segmentName, classOf, describeClass, specText, matches, tidy } from './features.js?v=1';
import { parseRules, parseSpec, derive, check, checkParadigm, morpheme, surfaceOf, derivationTex } from './rules.js?v=1';
import { parseData, inventory, analyse, checkAllophony } from './phonemics.js?v=1';
import { ONSETS, STRESS_RULES, STRESS_DEFAULT, syllabify, assignStress, transcribe, isHeavy, checkSyllables, checkStress } from './prosody.js?v=1';
import { TONE_DEFAULT, TONE_CHOICES, associate, parseMelody, syllablesOf, write, checkTone, checkLines } from './tone.js?v=1';
import { PHON_SKILLS, LINE_PROBLEMS, TONE_PROBLEMS, SYLLABLE_PROBLEMS, STRESS_PROBLEMS, DISTRIBUTION, DERIVATION, PARADIGMS, CLASS_DRILLS, SYMBOL_DRILLS, DRILL_INVENTORY } from './phon-problems.js?v=1';
import { record, standing, emptyLedger, localStore } from './ledger.js?v=4';

const TS = window.TreeStudio;
const NEED = 2;
const page = document.getElementById('p-page');
const el = (tag, attrs, parent, text) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) e[k] = v;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};

const STORE = 'trees-studio-phon-v1';
let S = {
  section: 'sounds',
  data: "sapa 'stone'\nʃiko 'river'\nsotu 'bird'\npaʃi 'hand'\nmasu 'salt'\nʃimo 'night'", a: 's', b: 'ʃ',
  rules: 'Palatalization: s → ʃ / _ i', forms: 'sika > ʃika\nsapa > sapa\nmasi',
  drafts: {}, problem: null,
  words: 'amiːkus fakilis maɡister', onsets: { ...ONSETS.english }, stress: { ...STRESS_DEFAULT, rule: 'latin' }, syllabifyFirst: false,
  tones: 'mataka : H L\nma : L H', tone: { ...TONE_DEFAULT },
};
try { Object.assign(S, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) { /* ignore */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* full or blocked */ } };

const store = localStore({ getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) }, 'trees-studio-phon-ledger-v1');
let ledger = emptyLedger();

// ---------------------------------------------------------------- shared pieces

let lastField = null;
page.addEventListener('focusin', e => { if (e.target.matches('textarea, input[type=text]')) lastField = e.target; });

function insert(text) {
  const f = lastField;
  if (!f || !f.isConnected) { TS.toast('Click in a box first, then on a symbol'); return; }
  f.setRangeText(text, f.selectionStart, f.selectionEnd, 'end');
  f.dispatchEvent(new Event('input'));
  f.focus();
}

function keyboard(parent) {
  const d = el('details', {}, parent);
  el('summary', {}, d, 'IPA keyboard');
  const row = el('div', { className: 'p-keys' }, d);
  const keys = ['→', '∅', 'α', ...[...SEGMENTS.keys()].filter(s => !/^[a-z]$/.test(s)), 'ˈ', 'ˌ', ...Object.keys(DIACRITICS).filter(m => !'\u030A\u030D'.includes(m))];
  for (const k of keys) {
    const mark = DIACRITICS[k];
    const b = el('button', { type: 'button', title: mark ? mark.name : SEGMENTS.get(k)?.name || '' }, row, mark && /\p{M}/u.test(k) ? '◌' + k : k);
    b.addEventListener('mousedown', e => e.preventDefault());          // the box keeps its cursor
    b.onclick = () => insert(k);
  }
}

function area(parent, label, value, rows, onInput) {
  const l = el('label', { className: 'f' }, parent);
  el('span', {}, l, label);
  const t = el('textarea', { rows, value, spellcheck: false }, l);
  for (const a of ['autocapitalize', 'autocorrect', 'autocomplete']) t.setAttribute(a, 'off');
  t.addEventListener('input', () => { onInput(t.value); save(); });
  return t;
}

// A button that reads a photo into a box. The reader's answer is only a draft: the student checks it.
function photoButton(parent, label, mode, onLines) {
  if (!TS.PHOTO_ENDPOINT) return;
  const input = el('input', { type: 'file', accept: 'image/*', hidden: true }, parent);
  const b = el('button', { type: 'button', title: 'Sent to an AI reader, not stored. Check every symbol.' }, parent, label);
  b.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files[0]; input.value = '';
    if (!file) return;
    b.disabled = true; b.textContent = 'Reading…';
    try {
      const image = await TS.photoToJpeg(file);
      const r = await fetch(TS.PHOTO_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image, media_type: 'image/jpeg', mode }) });
      const d = await r.json().catch(() => ({}));
      if (!Array.isArray(d.lines)) {
        // an older worker only knows trees and glosses: say what is really wrong
        TS.toast(!d.error || /tree/i.test(d.error) || d.tree ? 'The photo service needs updating to read IPA and rules (see worker/README.md).' : d.error);
        return;
      }
      onLines(d.lines.map(x => String(x)));
      save();
      TS.toast('Read from your photo. Check every symbol: diacritics are easily misread.');
    } catch (e) { TS.toast('Could not read that photo'); }
    finally { b.disabled = false; b.textContent = label; }
  };
}

const errorsBox = (parent, errors) => { if (errors.length) el('div', { className: 'p-say fail' }, parent, errors.join('  ')); };

function table(parent, head, rows) {
  const t = el('table', { className: 'p-table' }, el('div', { className: 'p-scroll' }, parent));
  const h = el('tr', {}, t);
  for (const x of head) el('th', {}, h, x);
  for (const row of rows) {
    const tr = el('tr', {}, t);
    for (const c of row) el(c.head ? 'th' : 'td', { className: c.cls || '' }, tr, typeof c === 'string' ? c : c.text);
  }
  return t;
}

// ---------------------------------------------------------------- the chart

const picked = new Set();
let shownSound = 's', query = '';

function sounds(root) {
  el('p', { className: 'muted' }, root, 'Click sounds to see their features; pick several to ask whether they form a natural class. Features follow the chart for Hayes, Introductory Phonology.');
  const q = el('input', { type: 'text', value: query, placeholder: 'Find sounds by feature, e.g. [+voice, -continuant]' }, root);
  const buttons = new Map();
  const soundButton = (cell, s) => {
    const b = el('button', { type: 'button', title: SEGMENTS.get(s).name }, cell, s);
    b.onclick = () => { if (picked.has(s)) picked.delete(s); else { picked.add(s); shownSound = s; } paint(); };
    buttons.set(s, b);
  };
  const chart = (title, head, rows, cellOf) => {
    el('h2', {}, root, title);
    const t = el('table', { className: 'p-table' }, el('div', { className: 'p-scroll' }, root));
    const h = el('tr', {}, t);
    el('th', {}, h);
    for (const x of head) el('th', {}, h, x);
    rows.forEach((name, i) => {
      const tr = el('tr', {}, t);
      el('th', {}, tr, name);
      head.forEach((_, j) => { const td = el('td', {}, tr); for (const s of cellOf(i, j)) if (s) soundButton(td, s); });
    });
  };
  chart('Consonants', PLACES, MANNERS, (i, j) => CONSONANTS[MANNERS[i]][PLACES[j]] || []);
  el('div', { className: 'p-row' }, root).append(...['w', 'ɥ', 'ɫ'].map(s => { const span = el('span'); soundButton(span, s); return span; }));
  chart('Vowels', BACKNESS, HEIGHTS, (i, j) => VOWELS.filter(v => v[1] === i && v[2] === j).map(v => v[0]));
  const info = el('div', {}, root);

  function paint() {
    let spec = [];
    const bad = [];
    const text = query.trim().replace(/^\[|\]$/g, '');
    if (text) { try { spec = parseSpec(text); } catch (e) { bad.push(e.message); } }
    for (const [s, b] of buttons) {
      b.classList.toggle('on', picked.has(s));
      b.classList.toggle('hit', spec.length > 0 && !picked.has(s) && matches(featuresOf(segment(s)[0]), spec));
    }
    info.textContent = '';
    errorsBox(info, bad);
    if (picked.size > 1) {
      el('h2', {}, info, `Natural class? ${[...picked].join(' ')}`);
      // judged within English unless a sound outside it is picked
      const english = [...picked].every(s => DRILL_INVENTORY.includes(s));
      const specs = describeClass([...picked], english ? DRILL_INVENTORY : [...SEGMENTS.keys()]);
      el('div', { className: 'p-say' }, info, (specs ? `Yes: ${specs.slice(0, 4).map(specText).join('  or  ')}` : 'No: no set of features picks out exactly these.')
        + (english ? ' (among the sounds of English)' : ' (among all the sounds on this chart)'));
    }
    const s = picked.size ? (picked.has(shownSound) ? shownSound : [...picked].pop()) : shownSound;
    el('h2', {}, info, `[${s}]  ${segmentName({ base: s, marks: '' })}`);
    const f = featuresOf({ base: s, marks: '' });
    table(info, ['feature', 'value'], FEATURES.filter(n => f[n] !== '0').map(n => [n, f[n]]));
    if (picked.size) el('button', { type: 'button' }, el('div', { className: 'p-row' }, info), 'Clear the picked sounds').onclick = () => { picked.clear(); paint(); };
  }
  q.addEventListener('input', () => { query = q.value; paint(); });
  paint();
}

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
  const t = area(root, 'Data', S.data, 8, v => { S.data = v; out.textContent = ''; fill(); });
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

const RULE_HELP = 'One rule to a line, applied from the top down: A → B / C _ D. Use sounds, [+voice], {p, t}, C, V, ∅, # (word edge), + (morpheme), C0, (X) and α. A name before a colon labels the rule. -> works for →.';

function rules(root) {
  el('p', { className: 'muted' }, root, RULE_HELP);
  const rt = area(root, 'Rules, in order', S.rules, 5, v => { S.rules = v; });
  const ft = area(root, 'Forms: underlying, or underlying > expected surface form', S.forms, 5, v => { S.forms = v; });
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
    ? form.split(/(\s+|\+)/).map(w => (/^(\s+|\+)$/.test(w) || !w ? w : transcribe(syllabify(w, S.onsets)))).join('') : form);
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

// ---------------------------------------------------------------- syllables and stress

const SVG = 'http://www.w3.org/2000/svg';
const node = (parent, tag, attrs, text) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
};

// One word: the metrical grid on top, then σ over onset and rime, rime over nucleus and coda, and the segments.
function drawWord(syllables, levels) {
  const step = 30, gap = 14, y = { grid: 62, sigma: 92, or: 134, nc: 176, seg: 220 };
  const svg = document.createElementNS(SVG, 'svg');
  const text = (x, at, value, size = 17) => node(svg, 'text', { x, y: at, 'text-anchor': 'middle', 'font-size': size, 'font-family': "'Charis SIL', 'Doulos SIL', 'Times New Roman', serif", fill: '#111' }, value);
  const line = (x1, y1, x2, y2) => node(svg, 'line', { x1, y1: y1 + 6, x2, y2: y2 - 17, stroke: '#111', 'stroke-width': 1 });
  let x = 10;
  syllables.forEach((s, i) => {
    const parts = [s.onset, s.nucleus, s.coda].map(segs => segs.map(t => { const at = x + step / 2; x += step; text(at, y.seg, t.base + t.marks, 20); return at; }));
    x += gap;
    const mid = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
    const [on, nu, co] = parts.map(p => (p.length ? mid(p) : null));
    const rime = mid([nu, co].filter(v => v !== null)), top = on === null ? rime : (on + rime) / 2;
    text(top, y.sigma, 'σ', 20);
    for (let level = 0; level <= (levels?.[i] ?? -1); level++) text(top, y.grid - level * 17, '×', 16);
    const branch = (label, at, fromX, fromY, toY, segs) => {
      text(at, toY, label, 14);
      line(fromX, fromY, at, toY);
      for (const sx of segs) line(at, toY, sx, y.seg);
    };
    if (on !== null) branch('O', on, top, y.sigma, y.or, parts[0]);
    branch('R', rime, top, y.sigma, y.or, []);
    branch('N', nu, rime, y.or, y.nc, parts[1]);
    if (co !== null) branch('Co', co, rime, y.or, y.nc, parts[2]);
  });
  const w = x - gap + 10;
  for (const [k, v] of Object.entries({ xmlns: SVG, width: w, height: 232, viewBox: `0 0 ${w} 232` })) svg.setAttribute(k, v);
  return svg;
}

function select(parent, label, options, value, onChange) {
  const l = el('label', {}, parent);
  l.append(label + ' ');
  const sel = el('select', {}, l);
  for (const [v, t] of options) el('option', { value: v }, sel, t);
  sel.value = String(value);
  sel.onchange = () => onChange(sel.value);
  return sel;
}

// The choices that make up a stress rule, written into `config`.
function stressControls(parent, config, changed) {
  const row = el('div', { className: 'p-row' }, parent);
  const set = (key, value) => { config[key] = value; changed(); };
  const extra = el('div', { className: 'p-row' }, parent);
  const show = () => { extra.hidden = config.rule !== 'heavy'; };
  select(row, 'Main stress:', Object.entries(STRESS_RULES), config.rule, v => { set('rule', v); show(); });
  select(row, 'Secondary:', [['none', 'none'], ['before', 'every other syllable before it'], ['after', 'every other syllable after it'], ['both', 'every other syllable both ways']], config.secondary, v => set('secondary', v));
  select(row, 'A closed syllable is', [['true', 'heavy'], ['false', 'light']], config.codaHeavy, v => set('codaHeavy', v === 'true'));
  select(extra, 'If several are heavy, stress the', [['left', 'leftmost'], ['right', 'rightmost']], config.heavyFrom, v => set('heavyFrom', v));
  select(extra, 'If none is heavy, stress the', [['first', 'first syllable'], ['last', 'last syllable']], config.otherwise, v => set('otherwise', v));
  show();
}

function syllables(root) {
  el('p', { className: 'muted' }, root, 'Words in IPA, separated by spaces. Each vowel takes the longest onset allowed; what is left closes the syllable before.');
  const t = area(root, 'Words', S.words, 2, v => { S.words = v; draw(); });
  t.addEventListener('focus', () => { lastField = t; });
  const row = el('div', { className: 'p-row' }, root);
  const preset = Object.keys(ONSETS).find(k => ['maxOnset', 'sC', 'banned', 'diphthongs'].every(f => ONSETS[k][f] === S.onsets[f])) || '';
  select(row, 'Onsets:', [...Object.entries(ONSETS).map(([k, o]) => [k, o.name]), ...(preset ? [] : [['', 'My own']])], preset, v => { if (v) { S.onsets = { ...ONSETS[v] }; save(); render(); } });
  select(row, 'at most', [[1, '1'], [2, '2'], [3, '3']], S.onsets.maxOnset, v => { S.onsets.maxOnset = +v; save(); render(); });
  select(row, 's + stop or nasal', [['true', 'allowed'], ['false', 'not allowed']], S.onsets.sC, v => { S.onsets.sC = v === 'true'; save(); render(); });
  for (const [key, label] of [['banned', 'Onsets never allowed'], ['diphthongs', 'Diphthongs']]) {
    const l = el('label', { className: 'f' }, root);
    el('span', {}, l, label);
    el('input', { type: 'text', value: S.onsets[key] }, l).addEventListener('input', e => { S.onsets[key] = e.target.value; save(); draw(); });
  }
  el('h3', {}, root, 'Stress');
  stressControls(root, S.stress, () => { save(); draw(); });
  const out = el('div', {}, root);
  function draw() {
    out.textContent = '';
    for (const word of S.words.trim().split(/\s+/).filter(Boolean)) {
      let syls;
      try { syls = syllabify(word, S.onsets); } catch (e) { errorsBox(out, [e.message]); continue; }
      const levels = assignStress(syls, S.stress), svg = drawWord(syls, levels);
      el('h3', { className: 'ipa' }, out, `[${transcribe(syls, levels)}]`);
      el('div', { className: 'muted' }, out, `heavy: ${syls.map((s, i) => (isHeavy(s, S.stress.codaHeavy) ? i + 1 : 0)).filter(Boolean).join(', ') || 'none'} (syllables counted from the left)`);
      el('div', { className: 'p-scroll p-draw' }, out).append(svg);
      el('button', { type: 'button' }, out, 'Download SVG').onclick = () => TS.download(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }), 'syllables.svg');
    }
  }
  draw();
}

function syllableProblem(root, p) {
  const d = (S.drafts[p.id] ||= p.words.slice());
  el('h2', {}, root, p.title);
  el('p', {}, root, p.note + ' Put a full stop between syllables.');
  const out = el('div');
  p.words.forEach((word, i) => {
    const l = el('label', { className: 'p-ur' }, root);
    el('span', { className: 'ipa' }, l, `[${word}]`);
    el('input', { type: 'text', value: d[i], autocomplete: 'off', spellcheck: false }, l).addEventListener('input', e => { d[i] = e.target.value; save(); out.textContent = ''; });
  });
  el('button', { type: 'button', className: 'strong' }, el('div', { className: 'p-row' }, root), 'Check').onclick = () => {
    out.textContent = '';
    let results;
    try { results = p.words.map((w, i) => checkSyllables(w, d[i], ONSETS[p.onsets])); } catch (e) { errorsBox(out, [e.message]); return; }
    const wrong = results.map((r, i) => (r.pass ? '' : r.sameWord ? `[${d[i]}]` : `[${p.words[i]}] (the sounds were changed)`)).filter(Boolean);
    credit(p.id, p.skill, !wrong.length, out, wrong.length ? `Not yet right: ${wrong.join(', ')}.` : 'Right.');
  };
  root.append(out);
}

function stressProblem(root, p) {
  const d = (S.drafts[p.id] ||= { ...STRESS_DEFAULT });
  el('h2', {}, root, p.title);
  el('p', {}, root, 'An invented language. ˈ marks main stress and ˌ secondary stress. Choose the rule that gives every word.');
  el('div', { className: 'p-data ipa' }, root, p.data.join('\n'));
  const out = el('div');
  stressControls(root, d, () => { save(); out.textContent = ''; });
  el('button', { type: 'button', className: 'strong' }, el('div', { className: 'p-row' }, root), 'Check').onclick = () => {
    out.textContent = '';
    const r = checkStress(p.data, d, ONSETS[p.onsets]);
    credit(p.id, p.skill, r.pass, out, r.pass ? 'Right: your rule gives every word.' : `${r.rows.filter(x => !x.ok).length} of ${r.rows.length} words come out wrong.`);
    table(out, ['data', 'your rule gives'], r.rows.map(x => [x.word, { cls: x.ok ? 'good' : 'bad', text: x.predicted }]));
  };
  root.append(out);
}

// ---------------------------------------------------------------- tone

// Tones above, syllables below, lines between. With `onPick`, the tones and syllables can be clicked to draw lines.
function drawTiers(syllables, tones, lines, { dashed = [], floating = [], picked = -1, onTone, onSyllable } = {}) {
  const gap = 74, svg = document.createElementNS(SVG, 'svg');
  const width = Math.max(syllables.length, tones.length) * gap + 20;
  const x = (i, n) => 10 + gap * (i + 0.5) + (width - 20 - gap * n) / 2;
  const font = { 'text-anchor': 'middle', 'font-family': "'Charis SIL', 'Doulos SIL', 'Times New Roman', serif", fill: '#111' };
  for (const [t, s] of lines) node(svg, 'line', { x1: x(t, tones.length), y1: 36, x2: x(s, syllables.length), y2: 92, stroke: '#111', 'stroke-width': 1.4, ...(dashed.includes(s) ? { 'stroke-dasharray': '4 3' } : {}) });
  const button = (cx, cy, onClick, label, on) => {
    const g = node(svg, 'g', onClick ? { role: 'button', tabindex: 0, 'aria-label': label, style: 'cursor:pointer' } : {});
    if (onClick) {
      node(g, 'rect', { x: cx - 24, y: cy - 22, width: 48, height: 32, rx: 7, fill: on ? '#dbe7ff' : 'transparent', stroke: on ? '#082f6c' : '#c5cfe0' });
      g.addEventListener('click', onClick);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } });
    }
    return g;
  };
  tones.forEach((tone, i) => {
    const cx = x(i, tones.length), g = button(cx, 28, onTone && (() => onTone(i)), `tone ${i + 1}, ${tone}`, picked === i);
    node(g, 'text', { ...font, x: cx, y: 28, 'font-size': 20 }, tone);
    if (floating.includes(i)) node(g, 'circle', { cx, cy: 22, r: 14, fill: 'none', stroke: '#111' });
  });
  syllables.forEach((s, i) => {
    const cx = x(i, syllables.length), g = button(cx, 112, onSyllable && (() => onSyllable(i)), `syllable ${i + 1}`, false);
    node(g, 'text', { ...font, x: cx, y: 112, 'font-size': 20 }, 'σ');
    node(svg, 'line', { x1: cx, y1: 124, x2: cx, y2: 136, stroke: '#999' });
    node(svg, 'text', { ...font, x: cx, y: 155, 'font-size': 19 }, [...s.onset, ...s.nucleus, ...s.coda].map(t => t.base + t.marks).join(''));
  });
  for (const [k, v] of Object.entries({ xmlns: SVG, width, height: 168, viewBox: `0 0 ${width} 168` })) svg.setAttribute(k, v);
  return svg;
}

function toneControls(parent, config, changed) {
  const row = el('div', { className: 'p-row' }, parent);
  for (const [key, [label, options]] of Object.entries(TONE_CHOICES)) select(row, label, options, config[key], v => { config[key] = v; changed(); });
}

function tone(root) {
  el('p', { className: 'muted' }, root, 'One word to a line, then a colon and its melody: mataka : H L. Vowels carry the tones.');
  area(root, 'Words and melodies', S.tones, 3, v => { S.tones = v; draw(); });
  toneControls(root, S.tone, () => { save(); draw(); });
  const out = el('div', {}, root);
  function draw() {
    out.textContent = '';
    for (const line of S.tones.split('\n').map(l => l.trim()).filter(Boolean)) {
      try {
        const [word, melody = ''] = line.split(':');
        const syls = syllablesOf(word.trim()), a = associate(syls.length, melody, S.tone);
        // a default tone is shown joined by a dashed line, at the end of the tier
        const tones = [...a.tones], lines = a.links.flatMap((l, s) => l.map(t => [t, s])), dashed = [];
        a.byDefault.forEach((is, s) => { if (is) { dashed.push(s); lines.push([tones.length, s]); tones.push(S.tone.defaultTone); } });
        const svg = drawTiers(syls, tones, lines, { dashed, floating: a.floating });
        el('h3', { className: 'ipa' }, out, `[${write(syls, a.surface)}]`);
        el('div', { className: 'p-scroll p-draw' }, out).append(svg);
        el('button', { type: 'button' }, out, 'Download SVG').onclick = () => TS.download(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }), 'tones.svg');
      } catch (e) { errorsBox(out, [`${line}: ${e.message}`]); }
    }
    if (out.textContent) el('p', { className: 'muted' }, out, 'A circled tone is linked to nothing and is not heard. A dashed line marks a default tone.');
  }
  draw();
}

function lineProblem(root, p) {
  const d = (S.drafts[p.id] ||= []);
  const syls = syllablesOf(p.word), tones = parseMelody(p.melody);
  el('h2', {}, root, p.title);
  el('p', {}, root, p.note);
  el('p', { className: 'muted' }, root, 'Click a tone, then a syllable, to draw a line. Do the same again to remove it.');
  const board = el('div', { className: 'p-scroll p-draw' }, root), out = el('div');
  let picked = -1;
  const paint = focus => {
    board.textContent = '';
    board.append(drawTiers(syls, tones, d, {
      picked,
      onTone: i => { picked = picked === i ? -1 : i; paint(`tone ${i + 1}, ${tones[i]}`); },
      onSyllable: s => {
        if (picked < 0) { TS.toast('Click a tone first'); return; }
        const at = d.findIndex(([t, x]) => t === picked && x === s);
        if (at >= 0) d.splice(at, 1); else d.push([picked, s]);
        save(); out.textContent = ''; paint(`syllable ${s + 1}`);
      },
    }));
    if (focus) board.querySelector(`[aria-label="${focus}"]`)?.focus();
  };
  paint();
  const row = el('div', { className: 'p-row' }, root);
  el('button', { type: 'button', className: 'strong' }, row, 'Check').onclick = () => {
    out.textContent = '';
    const r = checkLines(syls.length, p.melody, p.config, d);
    const say = [r.missing ? `${r.missing} line${r.missing === 1 ? ' is' : 's are'} missing.` : '', r.extra ? `${r.extra} line${r.extra === 1 ? ' does' : 's do'} not belong.` : ''].join(' ');
    credit(p.id, p.skill, r.pass, out, r.pass ? `Right: [${write(syls, associate(syls.length, p.melody, p.config).surface)}].` : say);
  };
  el('button', { type: 'button' }, row, 'Clear the lines').onclick = () => { d.length = 0; picked = -1; save(); out.textContent = ''; paint(); };
  root.append(out);
}

function toneProblem(root, p) {
  const d = (S.drafts[p.id] ||= { ...TONE_DEFAULT });
  el('h2', {}, root, p.title);
  el('p', {}, root, 'An invented language: á is high, à low, â falling, ǎ rising. + joins the melodies of two parts of a word. Choose the principles that give every word.');
  table(root, ['segments', 'melody', 'pronounced'], p.data.map(([w, m, s]) => [w, m, `[${s}]`]));
  const out = el('div');
  toneControls(root, d, () => { save(); out.textContent = ''; });
  el('button', { type: 'button', className: 'strong' }, el('div', { className: 'p-row' }, root), 'Check').onclick = () => {
    out.textContent = '';
    const r = checkTone(p.data, d);
    credit(p.id, p.skill, r.pass, out, r.pass ? 'Right: these principles give every word.' : `${r.rows.filter(x => !x.ok).length} of ${r.rows.length} words come out wrong.`);
    table(out, ['melody', 'data', 'your principles give'], r.rows.map(x => [x.melody, x.expected, { cls: x.ok ? 'good' : 'bad', text: x.predicted }]));
  };
  root.append(out);
}

// ---------------------------------------------------------------- practice

const count = skill => Math.min(standing(ledger, skill).count, NEED);

const tallyText = skill => `${PHON_SKILLS[skill].name}: ${count(skill)} of ${NEED}${standing(ledger, skill).passed ? ', passed' : ''}`;

function credit(problem, skill, pass, out, message) {
  el('div', { className: 'p-say ' + (pass ? 'pass' : 'fail') }, out, message);
  const newly = record(ledger, [problem], { wordsMatch: true, complete: true, skills: { [skill]: { pass } } }, NEED, Object.keys(PHON_SKILLS));
  store.save(ledger);
  const tally = page.querySelector('.p-tally');
  if (tally) tally.textContent = tallyText(skill);
  if (newly.length) el('div', { className: 'p-say pass' }, out, `Skill passed: ${newly.map(id => PHON_SKILLS[id].name).join(', ')}`);
}

const PROBLEMS = [
  ...SYMBOL_DRILLS.map(s => ({ id: 'sym-' + s, skill: 'symbols', title: SEGMENTS.get(s).name, sound: s })),
  ...CLASS_DRILLS.map(d => ({ id: d.id, skill: 'natural-classes', title: specText(d.spec), spec: d.spec })),
  ...DISTRIBUTION.map(p => ({ ...p, skill: 'distribution' })),
  ...DERIVATION,
  ...PARADIGMS,
  ...SYLLABLE_PROBLEMS,
  ...STRESS_PROBLEMS,
  ...LINE_PROBLEMS,
  ...TONE_PROBLEMS,
];

function practice(root) {
  const p = PROBLEMS.find(x => x.id === S.problem);
  if (!p) return list(root);
  const same = PROBLEMS.filter(x => x.skill === p.skill);
  const nav = el('div', { className: 'p-row' }, root);
  el('button', { type: 'button' }, nav, '← All problems').onclick = () => { S.problem = null; render(); };
  el('button', { type: 'button' }, nav, 'Next →').onclick = () => { S.problem = same[(same.indexOf(p) + 1) % same.length].id; render(); };
  el('span', { className: 'muted p-tally' }, nav, tallyText(p.skill));
  if (p.sound) symbolProblem(root, p);
  else if (p.spec) classProblem(root, p);
  else if (p.skill === 'distribution') distributionProblem(root, p);
  else if (p.skill === 'paradigms') paradigmProblem(root, p);
  else if (p.skill === 'syllables') syllableProblem(root, p);
  else if (p.skill === 'stress') stressProblem(root, p);
  else if (p.skill === 'association') lineProblem(root, p);
  else if (p.skill === 'tone') toneProblem(root, p);
  else derivationProblem(root, p);
}

function list(root) {
  el('p', { className: 'muted' }, root, `A skill is passed when ${NEED} different problems for it are right. Your record stays in this browser.`);
  for (const [skill, { name, blurb }] of Object.entries(PHON_SKILLS)) {
    el('h2', {}, root, `${name}  ${standing(ledger, skill).passed ? '✓ passed' : `${count(skill)} of ${NEED}`}`);
    el('div', { className: 'muted' }, root, blurb);
    const items = PROBLEMS.filter(x => x.skill === skill);
    const done = new Set(ledger.skills[skill]?.items || []);
    const box = el('div', { className: items[0].sound || items[0].spec ? 'p-row' : 'p-list' }, root);
    items.forEach((p, i) => {
      el('button', { type: 'button' }, box, `${done.has(p.id) ? '✓ ' : ''}${p.sound ? i + 1 : p.title}`).onclick = () => { S.problem = p.id; render(); };
    });
  }
}

function symbolProblem(root, p) {
  el('h2', {}, root, `Type the symbol for: ${p.title}`);
  const input = el('input', { type: 'text', autocomplete: 'off', spellcheck: false }, root);
  const out = el('div');
  const go = () => {
    out.textContent = '';
    let got = null;
    try { const t = segment(input.value); if (t.length === 1 && !t[0].marks) got = t[0].base; } catch (e) { /* not a symbol */ }
    if (!input.value.trim()) return;
    credit(p.id, p.skill, got === p.sound, out, got === p.sound ? 'Right.' : got ? `[${got}] is the ${SEGMENTS.get(got).name}. Try again.` : 'That is not one symbol.');
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  el('button', { type: 'button', className: 'strong' }, el('div', { className: 'p-row' }, root), 'Check').onclick = go;
  root.append(out);
  keyboard(root);
  input.focus();
}

function classProblem(root, p) {
  el('h2', {}, root, `Pick every English sound that is ${p.title}`);
  const chosen = new Set();
  const box = el('div', { className: 'p-row p-sounds ipa' }, root);
  for (const s of DRILL_INVENTORY) {
    const b = el('button', { type: 'button' }, box, s);
    b.onclick = () => { if (chosen.has(s)) chosen.delete(s); else chosen.add(s); b.classList.toggle('on'); };
  }
  const out = el('div');
  el('button', { type: 'button', className: 'strong' }, el('div', { className: 'p-row' }, root), 'Check').onclick = () => {
    out.textContent = '';
    const key = classOf(p.spec, DRILL_INVENTORY);
    const extra = [...chosen].filter(s => !key.includes(s)), missing = key.filter(s => !chosen.has(s)).length;
    const pass = !extra.length && !missing;
    credit(p.id, p.skill, pass, out, pass ? 'Right.' : [extra.length ? `Not in the class: ${extra.join(' ')}.` : '', missing ? `${missing} still missing.` : ''].join(' '));
  };
  root.append(out);
}

function distributionProblem(root, p) {
  const d = (S.drafts[p.id] ||= { verdict: '', allophone: '', rule: '' });
  el('h2', {}, root, p.title);
  el('div', { className: 'p-data ipa' }, root, p.data);
  const choose = (label, key, options) => {
    const row = el('div', { className: 'p-row' }, root);
    el('span', {}, row, label);
    const sel = el('select', { className: 'ipa' }, row);
    for (const [value, text] of [['', 'choose…'], ...options]) el('option', { value }, sel, text);
    sel.value = d[key];
    sel.onchange = () => { d[key] = sel.value; save(); out.textContent = ''; };
  };
  choose(`[${p.a}] and [${p.b}] are`, 'verdict', [['contrast', 'separate phonemes'], ['allophones', 'allophones of one phoneme']]);
  el('p', { className: 'muted' }, root, 'If they are allophones, say which one a rule derives, and write the rule. Leave these if they are separate phonemes.');
  choose('Derived by rule:', 'allophone', [[p.a, `[${p.a}]`], [p.b, `[${p.b}]`]]);
  area(root, 'Rule (basic sound → the other)', d.rule, 2, v => { d.rule = v; });
  const out = el('div');
  el('button', { type: 'button', className: 'strong' }, el('div', { className: 'p-row' }, root), 'Check').onclick = () => {
    out.textContent = '';
    const { words } = parseData(p.data);
    const truth = analyse(words, p.a, p.b);
    if (!d.verdict) { el('div', { className: 'p-say' }, out, 'First say whether they are separate phonemes or allophones.'); return; }
    const contrast = truth.verdict !== 'complementary';
    if (contrast !== (d.verdict === 'contrast')) {
      credit(p.id, p.skill, false, out, contrast ? 'Not quite: look for two words that differ only in these sounds.' : 'Not quite: list what comes before and after each sound.');
      return;
    }
    if (contrast) { credit(p.id, p.skill, true, out, 'Right: a minimal pair shows that they contrast.'); return; }
    const { rules: rs, errors } = parseRules(d.rule);
    errorsBox(out, errors);
    if (!d.allophone || !rs.length || errors.length) { el('div', { className: 'p-say' }, out, 'Choose the derived sound and write its rule.'); return; }
    if (d.allophone !== truth.restricted) { credit(p.id, p.skill, false, out, 'They are allophones, but look at which sound is found in the narrower set of places.'); return; }
    const basic = d.allophone === p.a ? p.b : p.a;
    const r = checkAllophony(words, basic, d.allophone, rs);
    const wrong = r.rows.filter(x => !x.ok).map(x => `/${x.underlying}/ gives [${x.surface}], not [${x.expected}]`);
    credit(p.id, p.skill, r.pass, out, r.pass ? 'Right: your rule gives every word.' : `The rule does not give every word: ${wrong.slice(0, 3).join('; ')}.`);
  };
  root.append(out);
  keyboard(root);
}

function derivationProblem(root, p) {
  el('h2', {}, root, p.title);
  el('p', {}, root, p.note);
  table(root, ['underlying', ...p.data.map(() => '')], [[{ head: true, text: 'UR' }, ...p.data.map(x => `/${x[0]}/`)], [{ head: true, text: 'SR' }, ...p.data.map(x => `[${x[1]}]`)]]).rows[0].remove();
  el('p', { className: 'muted' }, root, RULE_HELP);
  const rt = area(root, 'Your rules, in order', S.drafts[p.id] || '', 4, v => { S.drafts[p.id] = v; });
  const row = el('div', { className: 'p-row' }, root);
  const go = el('button', { type: 'button', className: 'strong' }, row, 'Check');
  photoButton(row, '📷 Read rules from a photo', 'rules', lines => { S.drafts[p.id] = lines.join('\n'); rt.value = S.drafts[p.id]; });
  const out = el('div', {}, root);
  go.onclick = () => {
    out.textContent = '';
    const { rules: rs, errors } = parseRules(tidy(S.drafts[p.id] || ''));
    errorsBox(out, errors);
    if (!rs.length || errors.length) return;
    let r;
    try { r = check(rs, p.data); } catch (e) { errorsBox(out, [e.message]); return; }
    credit(p.id, p.skill, r.pass, out, r.pass ? 'Right: every form is derived.' : `${r.rows.filter(x => !x.ok).length} of ${r.rows.length} forms are not right yet.`);
    derivationTable(out, rs, r.rows, r.rows.map(x => x.expected));
  };
  keyboard(root);
}

function paradigmProblem(root, p) {
  const d = (S.drafts[p.id] ||= { stems: [], affixes: [], rules: '' });
  el('h2', {}, root, p.title);
  el('p', {}, root, 'These are surface forms from an invented language. Give one underlying form for each stem and suffix, then the rules that turn them into every form shown.');
  table(root, ['', ...p.columns.map(c => c[0])], p.rows.map(([gloss, ...forms]) => [{ head: true, text: gloss }, ...forms.map(f => `[${f}]`)]));
  const hint = el('details', {}, root);
  el('summary', {}, hint, 'Hint');
  el('p', {}, hint, p.hint);

  const out = el('div');
  const field = (cell, list, i, label) => {
    const input = el('input', { type: 'text', value: d[list][i] || '', autocomplete: 'off', spellcheck: false }, cell);
    input.setAttribute('aria-label', label);
    input.setAttribute('autocapitalize', 'off');
    input.addEventListener('input', () => { d[list][i] = input.value; save(); out.textContent = ''; });
  };
  el('h3', {}, root, 'Underlying forms');
  const cols = el('div', { className: 'p-cols' }, root);
  const stems = el('div', {}, cols), affixes = el('div', {}, cols);
  p.rows.forEach(([gloss], i) => field(el('label', { className: 'p-ur' }, stems, gloss), 'stems', i, `underlying form of ${gloss}`));
  p.columns.forEach(([meaning, suffix], j) => { if (suffix) field(el('label', { className: 'p-ur' }, affixes, `${meaning} suffix`), 'affixes', j, `underlying form of the ${meaning} suffix`); });

  el('p', { className: 'muted' }, root, RULE_HELP);
  const rt = area(root, 'Your rules, in order', d.rules, 4, v => { d.rules = v; out.textContent = ''; });
  const row = el('div', { className: 'p-row' }, root);
  const go = el('button', { type: 'button', className: 'strong' }, row, 'Check');
  photoButton(row, '📷 Read rules from a photo', 'rules', lines => { d.rules = lines.join('\n'); rt.value = d.rules; out.textContent = ''; });
  root.append(out);
  go.onclick = () => {
    out.textContent = '';
    const { rules: rs, errors } = parseRules(d.rules);
    errorsBox(out, errors);
    if (errors.length) return;
    const empty = p.rows.filter((r, i) => !morpheme(d.stems[i])).length + p.columns.filter((c, j) => c[1] && !morpheme(d.affixes[j])).length;
    if (empty) { el('div', { className: 'p-say' }, out, `Fill in every underlying form first (${empty} still empty).`); return; }
    let r;
    try { r = checkParadigm(rs, d.stems, p.columns.map((c, j) => (c[1] ? d.affixes[j] : '')), p.rows.map(x => x.slice(1))); }
    catch (e) { errorsBox(out, [e.message]); return; }
    const cells = r.cells.flat(), wrong = cells.filter(c => !c.ok).length;
    credit(p.id, p.skill, r.pass, out, r.pass ? 'Right: your underlying forms and rules give every form.' : `${wrong} of ${cells.length} forms are not right yet.`);
    table(out, ['', ...p.columns.map(c => c[0])], r.cells.map((line, i) => [{ head: true, text: p.rows[i][0] },
      ...line.map(c => ({ cls: c.ok ? 'good' : 'bad', text: c.ok ? `/${c.underlying}/ → [${c.surface}]` : `/${c.underlying}/ → [${c.surface}], not [${c.expected}]` }))]));
  };
  keyboard(root);
}

// ---------------------------------------------------------------- the page

const SECTIONS = { sounds: ['Sounds', sounds], data: ['Phonemes', data], rules: ['Rules', rules], syllables: ['Syllables', syllables], tone: ['Tone', tone], practice: ['Practice', practice] };

function render() {
  if (!SECTIONS[S.section]) S.section = 'sounds';
  save();
  page.textContent = '';
  const root = el('div', { className: 'p-wrap' }, page);
  const nav = el('div', { className: 'p-nav' }, root);
  for (const [id, [name]] of Object.entries(SECTIONS)) {
    el('button', { type: 'button', className: id === S.section ? 'on' : '' }, nav, name).onclick = () => { S.section = id; S.problem = null; render(); };
  }
  if (['data', 'rules', 'syllables'].includes(S.section)) keyboard(root);
  SECTIONS[S.section][1](root);
}

ledger = await store.load();
render();
document.getElementById('tab-phon').hidden = false;
