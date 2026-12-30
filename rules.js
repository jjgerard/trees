// Ordered phonological rules over IPA strings: "A → B / C __ D". Pure functions, tested with `node --test`.
// Each rule applies to all its matches at once (matches are found on the input to the rule), then the next rule applies.
//   A  a symbol, [features], {a, b}, C, V, or ∅ (insertion)
//   B  a symbol, [features] to change, or ∅ (deletion)
//   C, D  any sequence of symbols, [features], {…}, C, V, # (word edge), + (morpheme), . (syllable),
//         (X) optional, X0 any number of X. Greek letters are variables: [αvoice].
import { FEATURES, SEGMENTS, DIACRITICS, segment, unsegment, symbolOf, featuresOf, tidy } from './features.js?v=1';

const SHORT = {
  syl: 'syllabic', cons: 'consonantal', son: 'sonorant', cont: 'continuant', 'del rel': 'delayed release', dr: 'delayed release',
  delrel: 'delayed release', approx: 'approximant', nas: 'nasal', voi: 'voice', voiced: 'voice', sg: 'spread glottis', 'spread gl': 'spread glottis',
  cg: 'constricted glottis', 'constr gl': 'constricted glottis', lab: 'labial', rnd: 'round', labdent: 'labiodental', cor: 'coronal',
  ant: 'anterior', dist: 'distributed', distr: 'distributed', strid: 'strident', lat: 'lateral', dors: 'dorsal', hi: 'high', lo: 'low', bk: 'back',
};
const GREEK = 'αβγδ';
const featureName = raw => {
  const k = raw.trim().toLowerCase().replace(/\.$/, '').replace(/_/g, ' ');
  const name = SHORT[k] || k;
  if (!FEATURES.includes(name)) throw new Error(`“${raw.trim()}” is not a feature this page knows.`);
  return name;
};

export function parseSpec(inner) {
  return inner.split(/[,;]/).map(s => s.trim()).filter(Boolean).map(part => {
    const m = /^(-?[αβγδ]|[+\-−–0])\s*(.+)$/.exec(part);
    if (!m) throw new Error(`Write each feature with a value, like [+voice]: “${part}”.`);
    return [m[1].replace(/[−–]/, '-'), featureName(m[2])];
  });
}

// One side or context of a rule -> a list of elements.
function parsePattern(src) {
  const out = [];
  let i = 0;
  const closing = (open, shut) => {
    let depth = 0;
    for (let j = i; j < src.length; j++) {
      if (src[j] === open) depth++;
      else if (src[j] === shut && !--depth) { const inner = src.slice(i + 1, j); i = j + 1; return inner; }
    }
    throw new Error(`This ${open} is never closed with ${shut}.`);
  };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '[') out.push({ type: 'feat', spec: parseSpec(closing('[', ']')) });
    else if (c === '{') {
      const alts = closing('{', '}').split(/[,;]/).map(a => parsePattern(a.trim()));
      if (alts.some(a => a.length !== 1)) throw new Error('Inside { } list single items, separated by commas.');
      out.push({ type: 'set', alts: alts.map(a => a[0]) });
    } else if (c === '(') {
      out.push({ type: 'optional', items: parsePattern(closing('(', ')')) });
    } else if (c === '0' || c === '₀' || c === '*') {
      if (!out.length) throw new Error('0 goes after the thing it repeats, as in C0.');
      out.push({ type: 'star', item: out.pop() }); i++;
    } else if (c === '#' || c === '+' || c === '.') { out.push({ type: 'bound', b: c }); i++; }
    else if (c === 'C' || c === 'V') { out.push({ type: 'feat', spec: [[c === 'V' ? '+' : '-', 'syllabic']] }); i++; }
    else {
      let j = i + 1;
      while (j < src.length && (DIACRITICS[src[j]] || src[j] === '\u0361')) j += src[j] === '\u0361' ? 2 : 1;
      if ((src.slice(i, i + 2) === 'tʃ' || src.slice(i, i + 2) === 'dʒ') && j < i + 2) j = i + 2;
      const toks = segment(src.slice(i, j));
      out.push({ type: 'sym', symbol: symbolOf(toks[0]) });
      i = j;
    }
  }
  return out;
}

const isNull = s => /^(∅|Ø|ø̸|0|zero|null)$/i.test(s.trim());

export function parseRule(text) {
  const src = tidy(text).trim();
  const m = /^(.*?)\s*(?:→|->|>)\s*(.*?)(?:\s*\/\s*(.*))?$/.exec(src);
  if (!m) throw new Error('A rule looks like A → B / C __ D.');
  const [, a, b, env] = m;
  const target = isNull(a) ? null : parsePattern(a);
  const change = isNull(b) ? null : parsePattern(b);
  if (target && target.length !== 1) throw new Error('The part before the arrow is one sound, one [feature] bundle or one { } set.');
  if (change && (change.length !== 1 || !['sym', 'feat'].includes(change[0].type))) throw new Error('The part after the arrow is one sound, [features] or ∅.');
  if (!target && (!change || change[0].type !== 'sym')) throw new Error('To insert a sound, write which sound: ∅ → ɪ / …');
  let left = [], right = [];
  if (env !== undefined && env.trim()) {
    const parts = env.split(/_+/);
    if (parts.length !== 2) throw new Error('Mark where the sound sits with one __ after the slash.');
    [left, right] = parts.map(parsePattern);
  }
  return { text: text.trim(), target: target && target[0], change: change && change[0], left, right };
}

// One rule to a line; blank lines and lines starting with // are skipped. Leading "1." or "R1:" is a label.
export function parseRules(text) {
  const rules = [], errors = [];
  String(text).split('\n').forEach((line, i) => {
    let t = line.trim();
    if (!t || t.startsWith('//')) return;
    let name = '';
    const label = /^([^:→>[\]{}/]{1,40}):\s+(.*)$/.exec(t);
    if (label) { name = label[1].trim(); t = label[2]; }
    else t = t.replace(/^\d+[.)]\s+/, '');
    try { rules.push({ ...parseRule(t), name, line: i + 1 }); }
    catch (e) { errors.push(`Line ${i + 1}: ${e.message}`); }
  });
  return { rules, errors };
}

// ---------------------------------------------------------------- matching

const valueOf = (v, vars) => {
  const neg = v.length > 1 && v[0] === '-', g = neg ? v[1] : v;
  if (!GREEK.includes(g)) return v;
  const bound = vars[g];
  if (bound === undefined) return undefined;
  return neg ? (bound === '+' ? '-' : bound === '-' ? '+' : '0') : bound;
};

// Does one segment fit one element? Returns the variables bound so far, or null.
function fits(el, seg, vars) {
  if (el.type === 'sym') return symbolOf(seg) === el.symbol ? vars : null;
  if (el.type === 'set') { for (const a of el.alts) { if (a.type === 'bound') continue; const v = fits(a, seg, vars); if (v) return v; } return null; }
  if (el.type === 'feat') {
    const f = featuresOf(seg), out = { ...vars };
    for (const [v, name] of el.spec) {
      const want = valueOf(v, out);
      if (want === undefined) {
        const neg = v[0] === '-', has = f[name];
        out[v.slice(-1)] = neg ? (has === '+' ? '-' : has === '-' ? '+' : '0') : has;
      } else if (f[name] !== want) return null;
    }
    return out;
  }
  return null;
}

// Match a context outwards from position i (dir +1: to the right; -1: to the left). The word edge is '#'.
function around(els, k, toks, i, dir, vars) {
  if (k === els.length) return vars;
  const el = els[dir > 0 ? k : els.length - 1 - k];
  if (el.type === 'optional') {
    const items = dir > 0 ? [...els.slice(0, k), ...el.items, ...els.slice(k + 1)]
      : [...els.slice(0, els.length - 1 - k), ...el.items, ...els.slice(els.length - k)];
    return around(items, k, toks, i, dir, vars)
      || around(dir > 0 ? [...els.slice(0, k), ...els.slice(k + 1)] : [...els.slice(0, els.length - 1 - k), ...els.slice(els.length - k)], k, toks, i, dir, vars);
  }
  if (el.type === 'star') {
    let at = i, v = vars;
    for (;;) {
      const done = around(els, k + 1, toks, at, dir, v);
      if (done) return done;
      let j = at;
      while (toks[j]?.boundary && toks[j].boundary !== '#') j += dir;
      if (!toks[j] || toks[j].boundary) return null;
      v = fits(el.item, toks[j], v);
      if (!v) return null;
      at = j + dir;
    }
  }
  const boundary = el.type === 'bound' ? [el.b] : el.type === 'set' ? el.alts.filter(a => a.type === 'bound').map(a => a.b) : [];
  let j = i;
  // morpheme, syllable and stress marks are passed over unless the rule asks for them
  while (toks[j]?.boundary && toks[j].boundary !== '#' && !boundary.includes(toks[j].boundary)) j += dir;
  const t = toks[j];
  if (boundary.length) {
    const here = t ? t.boundary : '#';
    // a word edge is a syllable edge too, so “_ .” covers the end of a word
    if (boundary.includes(here) || (here === '#' && boundary.includes('.'))) {
      const done = around(els, k + 1, toks, t ? j + dir : j, dir, vars);
      if (done) return done;
    }
    if (el.type === 'bound') return null;
  }
  if (!t || t.boundary) return null;
  const v = fits(el, t, vars);
  return v && around(els, k + 1, toks, j + dir, dir, v);
}

// ---------------------------------------------------------------- changing a segment

const DEPENDENTS = { labial: ['round', 'labiodental'], coronal: ['anterior', 'distributed', 'strident'], dorsal: ['high', 'low', 'front', 'back'] };
let candidates = null;
function allCandidates() {
  if (candidates) return candidates;
  candidates = [];
  const marks = ['', ...Object.keys(DIACRITICS).filter(m => !['\u030A', '\u030D'].includes(m))];
  for (const m of marks) for (const base of SEGMENTS.keys()) candidates.push({ base, marks: m, f: featuresOf({ base, marks: m }) });
  return candidates;
}

// The sound that has the changed values and is otherwise closest to the original.
function changed(seg, spec, vars) {
  const want = featuresOf(seg), set = {};
  for (const [v, name] of spec) {
    const value = valueOf(v, vars);
    if (value === undefined) throw new Error(`The variable ${v.slice(-1)} after the arrow is not used anywhere else in the rule.`);
    set[name] = value;
  }
  Object.assign(want, set);
  for (const [node, deps] of Object.entries(DEPENDENTS)) {
    // a sound with no lips involved is [-round, -labiodental]; other dependents are unspecified
    if (set[node] === '-') for (const d of deps) if (!(d in set)) want[d] = node === 'labial' ? '-' : '0';
  }
  if (spec.every(([, name]) => featuresOf(seg)[name] === set[name])) return seg;
  let best = null, score = Infinity;
  for (const c of allCandidates()) {
    // never the opposite value; unspecified is let through ([-strident] may give β, which has no stridency)
    if (Object.entries(set).some(([name, v]) => v !== '0' && c.f[name] !== v && c.f[name] !== '0')) continue;
    let s = c.marks ? 0.5 : 0;
    for (const name of FEATURES) if (c.f[name] !== want[name]) s += 1;
    for (const m of seg.marks) if (!c.marks.includes(m)) s += 0.25;
    if (s < score) { best = c; score = s; }
  }
  // keep the original's other diacritics where the changed sound does not already say it
  if (!best) throw new Error(`No sound is ${symbolOf(seg)} with [${spec.map(([v, n]) => v + n).join(', ')}].`);
  const keep = [...seg.marks].filter(m => !best.marks.includes(m) && Object.entries(DIACRITICS[m].change).every(([n, v]) => !(n in set) || set[n] === v));
  return { base: best.base, marks: best.marks + keep.join('') };
}

// Apply one rule to a list of tokens.
export function applyRule(rule, toks) {
  const edits = [];                                     // [index, replaced?, new token or null]
  if (!rule.target) {
    for (let i = 0; i <= toks.length; i++) {
      // at a morpheme boundary both sides of the mark are one position: try each, and insert only once
      if (i > 0 && toks[i - 1].boundary && toks[i - 1].boundary !== '#' && edits.some(e => e[0] === i - 1)) continue;
      let v = around(rule.left, 0, toks, i - 1, -1, {});
      v = v && around(rule.right, 0, toks, i, 1, v);
      if (v) edits.push([i, false, segment(rule.change.symbol)[0]]);
    }
  } else {
    toks.forEach((t, i) => {
      if (t.boundary) return;
      let v = fits(rule.target, t, {});
      v = v && around(rule.left, 0, toks, i - 1, -1, v);
      v = v && around(rule.right, 0, toks, i + 1, 1, v);
      if (!v) return;
      const next = !rule.change ? null : rule.change.type === 'sym' ? segment(rule.change.symbol)[0] : changed(t, rule.change.spec, v);
      edits.push([i, true, next]);
    });
  }
  const out = [...toks];
  for (const [i, replace, next] of edits.reverse()) out.splice(i, replace ? 1 : 0, ...(next ? [next] : []));
  return out;
}

// -> { underlying, steps: [{ rule, form, applied }], surface }. Forms keep + until the surface.
export function derive(underlying, rules) {
  let toks = segment(underlying);
  const steps = rules.map(rule => {
    const before = unsegment(toks);
    toks = applyRule(rule, toks);
    const form = unsegment(toks);
    return { rule, form, applied: form !== before };
  });
  return { underlying: unsegment(segment(underlying)), steps, surface: surfaceOf(unsegment(toks)) };
}

// Two transcriptions are the same surface form if they differ only in morpheme and syllable marks.
export const surfaceOf = text => unsegment(segment(text).filter(t => t.boundary !== '+' && t.boundary !== '.'));

// Run rules over "underlying > expected" pairs.
export function check(rules, data) {
  const rows = data.map(([ur, sr]) => {
    const d = derive(ur, rules);
    return { ...d, expected: surfaceOf(sr), ok: d.surface === surfaceOf(sr) };
  });
  return { rows, pass: rows.length > 0 && rows.every(r => r.ok) };
}

// A paradigm analysis: one underlying form per stem and per affix ('' for a column with none). Every cell is derived
// from the same two pieces, which is what makes the underlying forms mean something (Hayes ch. 6 and 8).
export const morpheme = text => String(text || '').trim().replace(/^[/[\s+\-]+|[\]/\s+\-]+$/g, '');

export function checkParadigm(rules, stems, affixes, forms) {
  const cells = forms.map((row, i) => row.map((want, j) => {
    const d = derive([morpheme(stems[i]), morpheme(affixes[j])].filter(Boolean).join('+'), rules);
    const expected = surfaceOf(want);
    return { ...d, expected, ok: d.surface === expected };
  }));
  return { cells, pass: cells.length > 0 && cells.every(r => r.every(c => c.ok)) };
}

const tex = s => s.replace(/∅/g, '$\\emptyset$').replace(/→|->/g, '$\\rightarrow$').replace(/[#{}]/g, '\\$&').replace(/_+/g, '\\underline{\\hspace{1.5em}}')
  .replace(/([α-δ])/g, c => '$\\' + ['alpha', 'beta', 'gamma', 'delta'][GREEK.indexOf(c)] + '$');

// A derivation table as a LaTeX document (XeLaTeX or LuaLaTeX, for the IPA).
export function derivationTex(rules, derivations) {
  const row = cells => '  ' + cells.join(' & ') + ' \\\\';
  return [
    '\\documentclass{article}', '\\usepackage{fontspec,booktabs}', '\\setmainfont{Charis SIL}', '\\begin{document}',
    '\\begin{enumerate}', ...rules.map(r => `  \\item ${r.name ? tex(r.name) + ': ' : ''}${tex(r.text)}`), '\\end{enumerate}',
    '\\begin{tabular}{l' + 'c'.repeat(derivations.length) + '}', '\\toprule',
    row(['UR', ...derivations.map(d => `/${tex(d.underlying)}/`)]), '\\midrule',
    ...rules.map((r, i) => row([tex(r.name || `Rule ${i + 1}`), ...derivations.map(d => (d.steps[i].applied ? tex(d.steps[i].form) : '---'))])),
    '\\midrule', row(['SR', ...derivations.map(d => `[${tex(d.surface)}]`)]), '\\bottomrule', '\\end{tabular}', '\\end{document}', '',
  ].join('\n');
}
