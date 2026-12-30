// Small DOM pieces shared by the IPA tool and the question screens: the IPA keyboard, photo reading, tables, menus,
// and the drawings of syllables and tone tiers.
import { SEGMENTS } from './features.js';
import { PLACES, PULMONIC, NON_PULMONIC, OTHER, VOWEL_SPOTS, SUPRASEGMENTALS, DIACRITIC_KEYS, TONES, SHORTCUTS,
  keyName, shortcutFor, shortcutKey } from './ipa-chart.js';
import { STRESS_RULES } from './prosody.js';
import { TONE_CHOICES } from './tone.js';

export const TS = window.TreeStudio;

export const el = (tag, attrs, parent, text) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) e[k] = v;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};

let lastField = null;
document.addEventListener('focusin', e => { if (e.target.matches?.('textarea, input[type=text]')) lastField = e.target; });

export function insert(text) {
  const f = lastField;
  if (!f || !f.isConnected) { TS.toast('Click in a box first, then on a symbol'); return; }
  f.setRangeText(text, f.selectionStart, f.selectionEnd, 'end');
  f.dispatchEvent(new Event('input'));
  f.focus();
}

const isMark = k => /^\p{M}$/u.test(k);

function key(parent, k, name) {
  const how = shortcutFor(k);
  const b = el('button', { type: 'button', className: 'ipa', title: [name || SEGMENTS.get(k)?.name, how].filter(Boolean).join(' · ') }, parent, isMark(k) ? '◌' + k : k);
  if (name) b.setAttribute('aria-label', name);
  b.addEventListener('mousedown', e => e.preventDefault());            // the box keeps its cursor
  b.onclick = () => insert(k);
  return b;
}

function part(parent, title) {
  const d = el('div', { className: 'kb-part' }, parent);
  el('h4', {}, d, title);
  return d;
}

function labelled(parent, items) {
  const d = el('div', { className: 'kb-list' }, parent);
  for (const [k, name] of items) {
    const row = el('div', { className: 'kb-item' }, d);
    key(row, k, name);
    el('span', {}, row, name);
  }
}

function consonants(parent) {
  const t = el('table', { className: 'kb-cons' }, el('div', { className: 'p-scroll' }, parent));
  const head = el('tr', {}, t);
  el('th', {}, head);
  for (const p of PLACES) el('th', {}, head, p);
  for (const [manner, cells] of PULMONIC) {
    const tr = el('tr', {}, t);
    el('th', {}, tr, manner);
    for (const [a, b, span, shade] of cells) {
      const td = el('td', { colSpan: span, className: shade === 'all' ? 'no' : shade === 'r' ? 'half' : '' }, tr);
      if (shade === 'all') continue;
      const pair = el('div', { className: 'kb-pair' }, td);
      for (const k of [a, b]) { const slot = el('span', {}, pair); if (k) key(slot, k); }
    }
  }
}

function vowels(parent) {
  const box = el('div', { className: 'kb-vowels' }, el('div', { className: 'p-scroll' }, parent));
  box.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M9 7H90V93H50ZM23 36H90M37 66H90M51 7L67 93"/></svg>';
  for (const [text, x, y] of [['Front', 9, 0], ['Central', 51, 0], ['Back', 90, 0]]) el('small', { style: `left:${x}%;top:${y}%` }, box, text);
  for (const [text, y] of [['Close', 7], ['Close-mid', 36], ['Open-mid', 66], ['Open', 93]]) el('small', { className: 'side', style: `top:${y}%` }, box, text);
  const plot = el('div', { className: 'kb-plot' }, box);
  plot.append(box.querySelector('svg'), ...box.querySelectorAll('small'));
  for (const [pair, x, y] of VOWEL_SPOTS) {
    const spot = el('span', { className: 'kb-spot', style: `left:${x}%;top:${y}%` }, plot);
    for (const k of pair) key(spot, k);
  }
}

// The keyboard is the IPA chart. `extra` are keys a question wants to hand first.
export function keyboard(parent, extra = [], open = false) {
  const d = el('details', { className: 'p-kb', open }, parent);
  el('summary', {}, d, 'IPA keyboard');
  el('p', { className: 'muted' }, d, 'Click a symbol, or type it with Alt (Option on a Mac): hold Alt and tap the key again for the next one. Alt+E gives ə, and tapped twice ɛ. Point at a symbol to see its shortcut.');
  if (extra.length) { const row = el('div', { className: 'p-keys' }, d); for (const k of extra) key(row, k); }
  consonants(part(d, 'Consonants (pulmonic)'));
  const two = el('div', { className: 'kb-cols' }, d);
  const np = part(two, 'Consonants (non-pulmonic)');
  for (const [title, items] of NON_PULMONIC) { el('h5', {}, np, title); const row = el('div', { className: 'p-keys' }, np); for (const [k, name] of items) key(row, k, name); }
  vowels(part(two, 'Vowels'));
  labelled(part(two, 'Other symbols'), OTHER);
  labelled(part(two, 'Suprasegmentals'), SUPRASEGMENTALS);
  labelled(part(d, 'Diacritics'), DIACRITIC_KEYS);
  const tones = part(d, 'Tones and word accents');
  for (const [title, items] of TONES) { el('h5', {}, tones, title); labelled(tones, items); }
  const list = el('details', {}, d);
  el('summary', {}, list, 'All shortcuts');
  const t = el('table', { className: 'p-table' }, list);
  for (const [k, symbols] of Object.entries(SHORTCUTS).sort(([x], [y]) => x.localeCompare(y))) {
    const tr = el('tr', {}, t);
    el('th', {}, tr, keyName(k));
    el('td', { className: 'ipa' }, tr, [...symbols].map(c => (isMark(c) ? '◌' + c : c)).join('  '));
  }
  el('p', { className: 'muted kb-credit' }, d, 'Chart layout after the IPA Chart, © International Phonetic Association, CC BY-SA.');
}

// Alt+letter in any box. Holding Alt and tapping the same key swaps the symbol for the next one.
let cycle = null;                     // { field, k, i, at, length }
document.addEventListener('keydown', e => {
  const f = e.target;
  if (!e.altKey || e.ctrlKey || e.metaKey || !f.matches?.('textarea, input:not([type]), input[type=text], input[type=search]') || f.readOnly) return;
  const k = shortcutKey(e), list = k && SHORTCUTS[k] ? [...SHORTCUTS[k]] : null;
  if (!list) return;
  e.preventDefault();
  if (e.repeat) return;
  const again = cycle && cycle.field === f && cycle.k === k && f.selectionStart === cycle.at + cycle.length && f.selectionEnd === f.selectionStart;
  const i = again ? (cycle.i + 1) % list.length : 0;
  const at = again ? cycle.at : f.selectionStart;
  f.setRangeText(list[i], at, f.selectionEnd, 'end');
  cycle = { field: f, k, i, at, length: list[i].length };
  f.dispatchEvent(new Event('input', { bubbles: true }));
}, true);
document.addEventListener('keyup', e => { if (e.key === 'Alt') { if (cycle) e.preventDefault(); cycle = null; } }, true);

export function area(parent, label, value, rows, onInput) {
  const l = el('label', { className: 'f' }, parent);
  el('span', {}, l, label);
  const t = el('textarea', { rows, value, spellcheck: false }, l);
  for (const a of ['autocapitalize', 'autocorrect', 'autocomplete']) t.setAttribute(a, 'off');
  t.addEventListener('input', () => onInput(t.value));
  return t;
}

// A button that reads a photo into a box. The reader's answer is only a draft: the person checks it.
export function photoButton(parent, label, mode, onLines) {
  if (!TS.PHOTO_ENDPOINT) return;
  const input = el('input', { type: 'file', accept: 'image/*', hidden: true }, parent);
  const b = el('button', { type: 'button', className: 'photo-btn', title: 'Sent to an AI reader, not stored. Check every symbol.' }, parent, label);
  b.onclick = () => { if (TS.account && !TS.account.check()) return; input.click(); };
  input.onchange = async () => {
    const file = input.files[0]; input.value = '';
    if (!file) return;
    b.disabled = true; b.textContent = 'Reading…';
    try {
      const image = await TS.photoToJpeg(file);
      const r = await fetch(TS.PHOTO_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', ...TS.account?.headers() },
        body: JSON.stringify({ image, media_type: 'image/jpeg', mode }) });
      const d = await r.json().catch(() => ({}));
      if (TS.account?.refused(r.status, d.error)) return;
      if (!Array.isArray(d.lines)) {
        // an older worker only knows trees and glosses: say what is really wrong
        TS.toast(!d.error || /tree/i.test(d.error) || d.tree ? 'Reading IPA from photos is not available yet.' : d.error);
        return;
      }
      onLines(d.lines.map(x => String(x)));
      TS.toast('Read from your photo. Check every symbol.');
    } catch (e) { TS.toast('Could not read that photo'); }
    finally { b.disabled = false; b.textContent = label; }
  };
}

export const errorsBox = (parent, errors) => { if (errors.length) el('div', { className: 'p-say fail' }, parent, errors.join('  ')); };

export function table(parent, head, rows) {
  const t = el('table', { className: 'p-table' }, el('div', { className: 'p-scroll' }, parent));
  const h = el('tr', {}, t);
  for (const x of head) el('th', {}, h, x);
  for (const row of rows) {
    const tr = el('tr', {}, t);
    for (const c of row) el(c.head ? 'th' : 'td', { className: c.cls || '' }, tr, typeof c === 'string' ? c : c.text);
  }
  return t;
}

// ---------------------------------------------------------------- menus

export function select(parent, label, options, value, onChange) {
  const l = el('label', {}, parent);
  l.append(label + ' ');
  const sel = el('select', {}, l);
  if (value === '' && !options.some(o => o[0] === '')) options = [['', 'choose…'], ...options];
  for (const [v, t] of options) el('option', { value: v }, sel, t);
  sel.value = String(value);
  sel.onchange = () => onChange(sel.value);
  return sel;
}

// The choices that make up a stress rule, written into `config`.
export function stressControls(parent, config, changed) {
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

export function toneControls(parent, config, changed) {
  const row = el('div', { className: 'p-row' }, parent);
  for (const [key, [label, options]] of Object.entries(TONE_CHOICES)) select(row, label, options, config[key] ?? '', v => { config[key] = v; changed(); });
}

// ---------------------------------------------------------------- drawings

const SVG = 'http://www.w3.org/2000/svg';
const node = (parent, tag, attrs, text) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
};

// One word: the metrical grid on top, then σ over onset and rime, rime over nucleus and coda, and the segments.
export function drawWord(syllables, levels) {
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

// Tones above, syllables below, lines between. With `onPick`, the tones and syllables can be clicked to draw lines.
export function drawTiers(syllables, tones, lines, { dashed = [], floating = [], picked = -1, onTone, onSyllable } = {}) {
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
