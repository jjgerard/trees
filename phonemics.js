// Phonemic analysis of a data set: where two sounds occur, minimal pairs, and whether they contrast (Hayes ch. 2).
import { segment, symbolOf, unsegment, featuresOf, FEATURES, matches } from './features.js?v=1';
import { derive, surfaceOf } from './rules.js?v=1';

// One form to a line: "paki 'dog'". The gloss is optional.
export function parseData(text) {
  const words = [], errors = [];
  String(text).split('\n').forEach((line, i) => {
    let t = line.trim().replace(/^\d+[.)]\s*/, '');
    if (!t || t.startsWith('//')) return;
    const m = /^[[/]?([^\s\]/'‘"“\t]+)[\]/]?\s*(.*)$/.exec(t);
    const form = m ? m[1] : t, gloss = (m ? m[2] : '').replace(/^['‘"“\s=]+|['’"”\s]+$/g, '');
    try {
      const segs = segment(form).filter(x => !x.boundary).map(symbolOf);
      if (segs.length) words.push({ form: unsegment(segment(form)), gloss, segs });
    } catch (e) { errors.push(`Line ${i + 1}: ${e.message}`); }
  });
  return { words, errors };
}

export const inventory = words => [...new Set(words.flatMap(w => w.segs))];

export function environments(words, sound) {
  const out = [];
  for (const w of words) w.segs.forEach((s, i) => {
    if (s === sound) out.push({ left: w.segs[i - 1] || '#', right: w.segs[i + 1] || '#', word: w });
  });
  return out;
}

export function minimalPairs(words, a, b) {
  const out = [];
  for (let i = 0; i < words.length; i++) for (let j = 0; j < words.length; j++) {
    const x = words[i], y = words[j];
    if (x.segs.length !== y.segs.length) continue;
    const diff = x.segs.map((s, k) => (s === y.segs[k] ? -1 : k)).filter(k => k >= 0);
    if (diff.length === 1 && x.segs[diff[0]] === a && y.segs[diff[0]] === b) out.push([x, y]);
  }
  return out;
}

const PREFERRED = ['syllabic', 'high', 'low', 'front', 'back', 'nasal', 'voice', 'continuant', 'sonorant', 'coronal', 'dorsal', 'labial'];

// Feature descriptions true of every neighbour on one side of `a` and of no neighbour there of `b`.
function conditioning(envsA, envsB, side) {
  const near = envsA.map(e => e[side]), other = envsB.map(e => e[side]);
  if (!near.length) return null;
  if (near.every(s => s === '#')) return other.includes('#') ? null : { side, edge: true, spec: [] };
  if (near.includes('#')) return null;
  const f = near.map(s => featuresOf(segment(s)[0]));
  const shared = FEATURES.filter(n => f[0][n] !== '0' && f.every(x => x[n] === f[0][n])).map(n => [f[0][n], n]);
  const hits = spec => other.some(s => s !== '#' && matches(featuresOf(segment(s)[0]), spec));
  if (!shared.length || hits(shared)) return null;
  // the shortest description that still leaves out every neighbour of `b`, trying the telling features first
  const rank = ([, n]) => { const i = PREFERRED.indexOf(n); return i < 0 ? PREFERRED.length : i; };
  const ordered = [...shared].sort((x, y) => rank(x) - rank(y));
  const ones = ordered.map(x => [x]);
  const twos = ordered.flatMap((x, i) => ordered.slice(i + 1).map(y => [x, y]));
  const spec = ones.find(c => !hits(c)) || twos.find(c => !hits(c)) || shared;
  return { side, edge: false, spec, sounds: [...new Set(near)] };
}

// -> { verdict: 'contrast' | 'overlap' | 'complementary' | 'missing', pairs, shared, envA, envB, restricted, contexts }
// `restricted` is the sound whose environments one statement covers: the allophone derived by rule.
export function analyse(words, a, b) {
  const envA = environments(words, a), envB = environments(words, b);
  const out = { envA, envB, pairs: minimalPairs(words, a, b), shared: [], restricted: null, contexts: [] };
  if (!envA.length || !envB.length) return { ...out, verdict: 'missing' };
  const key = e => e.left + ' _ ' + e.right;
  const keysB = new Set(envB.map(key));
  out.shared = [...new Set(envA.map(key).filter(k => keysB.has(k)))];
  if (out.pairs.length) return { ...out, verdict: 'contrast' };
  if (out.shared.length) return { ...out, verdict: 'overlap' };
  const options = [];
  for (const [sound, mine, theirs] of [[a, envA, envB], [b, envB, envA]]) {
    const found = ['right', 'left'].map(side => conditioning(mine, theirs, side)).filter(Boolean);
    if (found.length) options.push({ sound, found, spread: new Set(mine.map(e => e[found[0].side])).size, cost: Math.min(...found.map(c => (c.edge ? 1 : c.spec.length))) });
  }
  // the allophone is usually the one with the narrower set of neighbours; then the one simpler to describe
  options.sort((x, y) => x.spread - y.spread || x.cost - y.cost);
  if (options.length) { out.restricted = options[0].sound; out.contexts = options[0].found; }
  return { ...out, verdict: 'complementary' };
}

// Is `rules` a good account of allophony? Put the basic sound wherever the allophone is, apply the rules, and compare.
export function checkAllophony(words, basic, allophone, rules) {
  const rows = words.map(w => {
    const underlying = w.segs.map(s => (s === allophone ? basic : s)).join('');
    const surface = derive(underlying, rules).surface;
    return { underlying, surface, expected: surfaceOf(w.form), ok: surface === surfaceOf(w.form) };
  });
  return { rows, pass: rows.length > 0 && rows.every(r => r.ok) };
}
