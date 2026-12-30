// Syllables and stress (Hayes ch. 13-14): syllabify a word by maximal onsets under a sonority limit, weigh the
// syllables, and place stress by a rule with parameters. Pure functions, tested with `node --test`.
import { segment, symbolOf, featuresOf } from './features.js?v=1';

export const ONSETS = {
  english: { name: 'English-like', maxOnset: 3, sC: true, banned: 'tl dl θl ŋ', diphthongs: 'aɪ aʊ ɔɪ eɪ oʊ' },
  rising: { name: 'Two consonants, rising sonority', maxOnset: 2, sC: false, banned: '', diphthongs: '' },
  simple: { name: 'One consonant only', maxOnset: 1, sC: false, banned: '', diphthongs: '' },
};

const GLIDES = ['j', 'w', 'ɥ', 'ɰ'];
export function sonority(seg) {
  const f = featuresOf(seg);
  if (f.syllabic === '+') return 6;
  if (GLIDES.includes(seg.base)) return 5;
  if (f.approximant === '+') return 4;
  if (f.nasal === '+') return 3;
  return f.continuant === '+' ? 2 : 1;
}

const list = text => new Set(String(text || '').split(/[\s,]+/).filter(Boolean).map(x => segment(x).map(symbolOf).join('')));
const plain = seg => seg.base + seg.marks.replace('ː', '');

function legalOnset(cluster, o, banned) {
  if (!cluster.length) return true;
  if (cluster.length > o.maxOnset || banned.has(cluster.map(symbolOf).join(''))) return false;
  for (let i = 0; i + 1 < cluster.length; i++) {
    if (banned.has(symbolOf(cluster[i]) + symbolOf(cluster[i + 1]))) return false;
    const sC = o.sC && i === 0 && cluster[0].base === 's' && [1, 3].includes(sonority(cluster[1]));
    if (!sC && sonority(cluster[i + 1]) - sonority(cluster[i]) < 2) return false;
  }
  return true;
}

// One word -> [{ onset, nucleus, coda }] of segments. Stress and boundary marks already there are ignored.
export function syllabify(word, options = ONSETS.english) {
  const segs = segment(word).filter(t => !t.boundary);
  const diphthongs = list(options.diphthongs), banned = list(options.banned);
  const nuclei = [];                                        // [first, last] positions
  for (let i = 0; i < segs.length; i++) {
    if (featuresOf(segs[i]).syllabic !== '+') continue;
    const next = segs[i + 1];
    const two = next && featuresOf(next).syllabic === '+' && diphthongs.has(plain(segs[i]) + plain(next));
    nuclei.push([i, two ? i + 1 : i]);
    if (two) i++;
  }
  if (!nuclei.length) throw new Error(`“${word}” has no vowel or syllabic consonant.`);
  const syllables = nuclei.map(([a, b]) => ({ onset: [], nucleus: segs.slice(a, b + 1), coda: [] }));
  syllables[0].onset = segs.slice(0, nuclei[0][0]);
  syllables.at(-1).coda = segs.slice(nuclei.at(-1)[1] + 1);
  for (let k = 0; k + 1 < nuclei.length; k++) {
    const between = segs.slice(nuclei[k][1] + 1, nuclei[k + 1][0]);
    let cut = 0;                                            // the longest legal onset goes to the next syllable
    while (!legalOnset(between.slice(cut), options, banned)) cut++;
    syllables[k].coda = between.slice(0, cut);
    syllables[k + 1].onset = between.slice(cut);
  }
  return syllables;
}

export const textOf = syl => [...syl.onset, ...syl.nucleus, ...syl.coda].map(symbolOf).join('');
export const isHeavy = (syl, codaHeavy = true) => syl.nucleus.length > 1 || syl.nucleus[0].marks.includes('ː') || (codaHeavy && syl.coda.length > 0);

// ---------------------------------------------------------------- stress

export const STRESS_RULES = {
  initial: 'First syllable', second: 'Second syllable', antepenult: 'Third from the end', penult: 'Next to last', final: 'Last syllable',
  latin: 'Next to last if heavy, otherwise third from the end', heavy: 'A heavy syllable, wherever it is',
};
export const STRESS_DEFAULT = { rule: 'initial', heavyFrom: 'left', otherwise: 'first', codaHeavy: true, secondary: 'none' };

// -> one number per syllable: 2 primary, 1 secondary, 0 none.
export function assignStress(syllables, config) {
  const c = { ...STRESS_DEFAULT, ...config }, n = syllables.length, heavy = syllables.map(s => isHeavy(s, c.codaHeavy));
  let main;
  if (c.rule === 'initial') main = 0;
  else if (c.rule === 'second') main = Math.min(1, n - 1);
  else if (c.rule === 'final') main = n - 1;
  else if (c.rule === 'penult') main = Math.max(n - 2, 0);
  else if (c.rule === 'antepenult') main = Math.max(n - 3, 0);
  else if (c.rule === 'latin') main = n <= 2 ? 0 : heavy[n - 2] ? n - 2 : n - 3;
  else {
    main = c.heavyFrom === 'left' ? heavy.indexOf(true) : heavy.lastIndexOf(true);
    if (main < 0) main = c.otherwise === 'first' ? 0 : n - 1;
  }
  return syllables.map((_, i) => {
    if (i === main) return 2;
    const even = (i - main) % 2 === 0;
    const side = c.secondary === 'both' || (c.secondary === 'before' && i < main) || (c.secondary === 'after' && i > main);
    return even && side ? 1 : 0;
  });
}

const MARK = ['', 'ˌ', 'ˈ'];
export const transcribe = (syllables, levels) => syllables.map((s, i) => (levels?.[i] ? MARK[levels[i]] : i ? '.' : '') + textOf(s)).join('');

// Where a transcription puts its boundaries and stresses, counted in segments, so it can be compared with ours.
function marksIn(word) {
  const boundaries = [], stresses = [];
  let at = 0;
  for (const t of segment(word)) {
    if (!t.boundary) { at++; continue; }
    if (['.', 'ˈ', 'ˌ'].includes(t.boundary) && at > 0 && !boundaries.includes(at)) boundaries.push(at);
    if (t.boundary === 'ˈ') stresses.push([at, 2]);
    if (t.boundary === 'ˌ') stresses.push([at, 1]);
  }
  return { boundaries, stresses, segments: segment(word).filter(t => !t.boundary).map(symbolOf).join('') };
}

// Has the student divided `word` as these onset rules do?
export function checkSyllables(word, answer, options) {
  const syllables = syllabify(word, options), want = [];
  let at = 0;
  for (const s of syllables.slice(0, -1)) want.push(at += s.onset.length + s.nucleus.length + s.coda.length);
  const got = marksIn(answer);
  const sameWord = got.segments === marksIn(word).segments;
  return { sameWord, pass: sameWord && got.boundaries.join() === want.join(), correct: transcribe(syllables) };
}

// Does a stress rule give the stresses written on every word of the data?
export function checkStress(data, config, options) {
  const rows = data.map(word => {
    const syllables = syllabify(word, options), levels = assignStress(syllables, config), want = syllables.map(() => 0);
    for (const [at, level] of marksIn(word).stresses) {
      let end = 0;
      const i = syllables.findIndex(s => (end += s.onset.length + s.nucleus.length + s.coda.length) > at);
      want[i] = level;
    }
    return { word, predicted: transcribe(syllables, levels), ok: levels.join() === want.join() };
  });
  return { rows, pass: rows.length > 0 && rows.every(r => r.ok) };
}
