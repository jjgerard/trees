// The IPA tool: the chart and features, typing IPA, drawing syllables and tone. It makes things; nothing is marked here.
import { CONSONANTS, PLACES, MANNERS, VOWELS, HEIGHTS, BACKNESS, FEATURES, SEGMENTS,
  segment, featuresOf, segmentName, describeClass, specText, matches } from './features.js';
import { parseSpec } from './rules.js';
import { ONSETS, STRESS_DEFAULT, syllabify, assignStress, transcribe, isHeavy } from './prosody.js';
import { TONE_DEFAULT, associate, syllablesOf, write } from './tone.js';
import { DRILL_INVENTORY } from './phon-problems.js';
import { TS, el, keyboard, area, photoButton, errorsBox, table, select, stressControls, toneControls, drawWord, drawTiers } from './widgets.js';

const page = document.getElementById('ipa-page');
const STORE = 'trees-studio-phon-v1';
let S = {
  section: 'type', text: '', words: 'amiːkus fakilis maɡister', onsets: { ...ONSETS.english }, stress: { ...STRESS_DEFAULT, rule: 'latin' },
  tones: 'mataka : H L\nma : L H', tone: { ...TONE_DEFAULT },
};
try { Object.assign(S, JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e) { /* ignore */ }
const save = () => {
  try { const old = JSON.parse(localStorage.getItem(STORE)) || {}; localStorage.setItem(STORE, JSON.stringify({ ...old, ...S })); } catch (e) { /* full or blocked */ }
};

function typing(root) {
  el('p', { className: 'muted' }, root, 'Type here, click the symbols below to add the ones your keyboard lacks, then copy it into your document.');
  const t = area(root, 'Your transcription', S.text, 4, v => { S.text = v; save(); });
  const row = el('div', { className: 'p-row' }, root);
  el('button', { type: 'button', className: 'strong' }, row, 'Copy').onclick = () => navigator.clipboard?.writeText(t.value).then(() => TS.toast('Copied'), () => { t.select(); TS.toast('Press Ctrl+C to copy'); });
  photoButton(row, '📷 Read IPA from a photo', 'ipa', lines => { S.text = lines.join('\n'); t.value = S.text; save(); });
  keyboard(root, [], true);
  t.focus();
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

function syllables(root) {
  el('p', { className: 'muted' }, root, 'Words in IPA, separated by spaces. Each vowel takes the longest onset allowed; what is left closes the syllable before.');
  const t = area(root, 'Words', S.words, 2, v => { S.words = v; save(); draw(); });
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

function tone(root) {
  el('p', { className: 'muted' }, root, 'One word to a line, then a colon and its melody: mataka : H L. Vowels carry the tones.');
  area(root, 'Words and melodies', S.tones, 3, v => { S.tones = v; save(); draw(); });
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

const SECTIONS = { type: ['Type IPA', typing], sounds: ['Sound chart', sounds], syllables: ['Syllables', syllables], tone: ['Tone', tone] };

function render() {
  if (!SECTIONS[S.section]) S.section = 'type';
  save();
  page.textContent = '';
  const root = el('div', { className: 'p-wrap' }, page);
  const nav = el('div', { className: 'p-nav' }, root);
  for (const [id, [name]] of Object.entries(SECTIONS)) {
    el('button', { type: 'button', className: id === S.section ? 'on' : '' }, nav, name).onclick = () => { S.section = id; render(); };
  }
  if (S.section === 'syllables') keyboard(root);
  SECTIONS[S.section][1](root);
}
render();
document.getElementById('tab-ipa').hidden = false;
