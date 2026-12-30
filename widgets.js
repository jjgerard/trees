// Small DOM pieces shared by the IPA tool and the question screens: the IPA keyboard, photo reading, tables, menus,
// and the drawings of syllables and tone tiers.
import { SEGMENTS, DIACRITICS } from './features.js';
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

export function keyboard(parent, extra = [], open = false) {
  const d = el('details', { className: 'p-kb', open }, parent);
  el('summary', {}, d, 'IPA keyboard');
  const row = el('div', { className: 'p-keys' }, d);
  const keys = [...extra, ...[...SEGMENTS.keys()].filter(s => !/^[a-z]$/.test(s)), 'ː', 'ˈ', 'ˌ', ...Object.keys(DIACRITICS).filter(m => !'\u030A\u030D'.includes(m) && m !== 'ː')];
  for (const k of keys) {
    const mark = DIACRITICS[k];
    const b = el('button', { type: 'button', title: mark ? mark.name : SEGMENTS.get(k)?.name || '' }, row, mark && /\p{M}/u.test(k) ? '◌' + k : k);
    b.addEventListener('mousedown', e => e.preventDefault());          // the box keeps its cursor
    b.onclick = () => insert(k);
  }
}

export function area(parent, label, value, rows, onInput) {
  const l = el('label', { className: 'f' }, parent);
  el('span', {}, l, label);
  const t = el('textarea', { rows, value, spellcheck: false }, l);
  for (const a of ['autocapitalize', 'autocorrect', 'autocomplete']) t.setAttribute(a, 'off');
  t.addEventListener('input', () => { onInput(t.value); save(); });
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
