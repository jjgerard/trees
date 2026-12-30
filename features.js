// IPA segments and their distinctive features, after the system in Hayes, Introductory Phonology (2009).
// Pure data and functions. Values are '+', '-' and '0' (unspecified).
// The table is built from place and manner and then checked against the spreadsheet on his Linguistics 120A page
// (brucehayes.org/120a/Features.xlsx, read in December 2026). ɜ is not on that sheet.

export const FEATURES = ['syllabic', 'consonantal', 'sonorant', 'continuant', 'delayed release', 'approximant', 'tap', 'trill',
  'nasal', 'voice', 'spread glottis', 'constricted glottis', 'labial', 'round', 'labiodental', 'coronal', 'anterior',
  'distributed', 'strident', 'lateral', 'dorsal', 'high', 'low', 'front', 'back', 'tense', 'long'];

// ---------------------------------------------------------------- consonants

export const PLACES = ['bilabial', 'labiodental', 'dental', 'alveolar', 'postalveolar', 'retroflex', 'palatal', 'velar', 'uvular', 'pharyngeal', 'glottal'];
export const MANNERS = ['plosive', 'affricate', 'nasal', 'trill', 'tap', 'fricative', 'lateral fricative', 'approximant', 'lateral approximant'];

// manner -> place -> [voiceless, voiced] ('' = no symbol)
export const CONSONANTS = {
  plosive: { bilabial: ['p', 'b'], alveolar: ['t', 'd'], retroflex: ['ʈ', 'ɖ'], palatal: ['c', 'ɟ'], velar: ['k', 'ɡ'], uvular: ['q', 'ɢ'], glottal: ['ʔ', ''] },
  affricate: { labiodental: ['p͡f', ''], alveolar: ['t͡s', 'd͡z'], postalveolar: ['t͡ʃ', 'd͡ʒ'], retroflex: ['ʈ͡ʂ', 'ɖ͡ʐ'] },
  nasal: { bilabial: ['', 'm'], labiodental: ['', 'ɱ'], alveolar: ['', 'n'], retroflex: ['', 'ɳ'], palatal: ['', 'ɲ'], velar: ['', 'ŋ'], uvular: ['', 'ɴ'] },
  trill: { bilabial: ['', 'ʙ'], alveolar: ['', 'r'], uvular: ['', 'ʀ'] },
  tap: { alveolar: ['', 'ɾ'], retroflex: ['', 'ɽ'] },
  fricative: { bilabial: ['ɸ', 'β'], labiodental: ['f', 'v'], dental: ['θ', 'ð'], alveolar: ['s', 'z'], postalveolar: ['ʃ', 'ʒ'], retroflex: ['ʂ', 'ʐ'],
    palatal: ['ç', 'ʝ'], velar: ['x', 'ɣ'], uvular: ['χ', 'ʁ'], pharyngeal: ['ħ', 'ʕ'], glottal: ['h', 'ɦ'] },
  'lateral fricative': { alveolar: ['ɬ', 'ɮ'] },
  approximant: { labiodental: ['', 'ʋ'], alveolar: ['', 'ɹ'], retroflex: ['', 'ɻ'], palatal: ['', 'j'], velar: ['', 'ɰ'] },
  'lateral approximant': { alveolar: ['', 'l'], retroflex: ['', 'ɭ'], palatal: ['', 'ʎ'], velar: ['', 'ʟ'] },
};

const pm = b => (b ? '+' : '-');

function consonant(manner, place, voiced) {
  const glide = manner === 'approximant' && (place === 'palatal' || place === 'velar');
  const laryngeal = place === 'glottal';
  const sonorant = ['nasal', 'trill', 'tap', 'approximant', 'lateral approximant'].includes(manner);
  const obstruentDR = { plosive: '-', affricate: '+', fricative: '+', 'lateral fricative': '+' }[manner];
  const labial = place === 'bilabial' || place === 'labiodental';
  const coronal = ['dental', 'alveolar', 'postalveolar', 'retroflex', 'palatal'].includes(place);
  const dorsal = ['palatal', 'velar', 'uvular', 'pharyngeal'].includes(place);
  const body = { palatal: ['+', '-', '+', '-'], velar: ['+', '-', '0', '0'], uvular: ['-', '-', '-', '+'], pharyngeal: ['-', '+', '-', '+'] }[place] || ['0', '0', '0', '0'];
  const sibilant = ['fricative', 'affricate'].includes(manner) && ['alveolar', 'postalveolar', 'retroflex'].includes(place);
  return {
    syllabic: '-', consonantal: pm(!glide && !laryngeal), sonorant: pm(sonorant),
    continuant: pm(!['plosive', 'affricate', 'nasal'].includes(manner)), 'delayed release': obstruentDR || '0',
    approximant: pm(['trill', 'tap', 'approximant', 'lateral approximant'].includes(manner)),
    tap: pm(manner === 'tap'), trill: pm(manner === 'trill'), nasal: pm(manner === 'nasal'), voice: pm(voiced),
    'spread glottis': pm(laryngeal && manner === 'fricative'), 'constricted glottis': pm(laryngeal && manner === 'plosive'),
    labial: pm(labial), round: '-', labiodental: pm(place === 'labiodental'),
    coronal: pm(coronal), anterior: coronal ? pm(place === 'dental' || place === 'alveolar') : '0',
    distributed: coronal ? pm(['dental', 'postalveolar', 'palatal'].includes(place)) : '0',
    strident: coronal ? pm(sibilant) : '0',
    lateral: pm(manner.startsWith('lateral')),
    dorsal: pm(dorsal), high: body[0], low: body[1], front: body[2], back: body[3], tense: '0', long: '-',
  };
}

// ---------------------------------------------------------------- vowels

export const HEIGHTS = ['close', 'near-close', 'close-mid', 'mid', 'open-mid', 'near-open', 'open'];
export const BACKNESS = ['front', 'central', 'back'];

// symbol, chart height, chart backness, high, low, front, back, round, tense
export const VOWELS = [
  ['i', 0, 0, '+', '-', '+', '-', '-', '+'], ['y', 0, 0, '+', '-', '+', '-', '+', '+'],
  ['ɨ', 0, 1, '+', '-', '-', '-', '-', '+'], ['ʉ', 0, 1, '+', '-', '-', '-', '+', '+'],
  ['ɯ', 0, 2, '+', '-', '-', '+', '-', '+'], ['u', 0, 2, '+', '-', '-', '+', '+', '+'],
  ['ɪ', 1, 0, '+', '-', '+', '-', '-', '-'], ['ʏ', 1, 0, '+', '-', '+', '-', '+', '-'], ['ʊ', 1, 2, '+', '-', '-', '+', '+', '-'],
  ['e', 2, 0, '-', '-', '+', '-', '-', '+'], ['ø', 2, 0, '-', '-', '+', '-', '+', '+'],
  ['ɵ', 2, 1, '-', '-', '-', '-', '+', '+'], ['ɤ', 2, 2, '-', '-', '-', '+', '-', '+'], ['o', 2, 2, '-', '-', '-', '+', '+', '+'],
  ['ə', 3, 1, '-', '-', '-', '-', '-', '-'],
  ['ɛ', 4, 0, '-', '-', '+', '-', '-', '-'], ['œ', 4, 0, '-', '-', '+', '-', '+', '-'],
  ['ɜ', 4, 1, '-', '-', '-', '-', '-', '+'],
  ['ʌ', 4, 2, '-', '-', '-', '+', '-', '-'], ['ɔ', 4, 2, '-', '-', '-', '+', '+', '-'],
  ['æ', 5, 0, '-', '+', '+', '-', '-', '0'],
  ['a', 6, 1, '-', '+', '-', '-', '-', '0'], ['ɑ', 6, 2, '-', '+', '-', '+', '-', '0'], ['ɒ', 6, 2, '-', '+', '-', '+', '+', '0'],
];

function vowel([, , , high, low, front, back, round, tense]) {
  return {
    syllabic: '+', consonantal: '-', sonorant: '+', continuant: '+', 'delayed release': '0', approximant: '+', tap: '-', trill: '-',
    nasal: '-', voice: '+', 'spread glottis': '-', 'constricted glottis': '-', labial: round, round, labiodental: '-',
    coronal: '-', anterior: '0', distributed: '0', strident: '0', lateral: '-', dorsal: '+', high, low, front, back, tense, long: '-',
  };
}

// ---------------------------------------------------------------- inventory

// symbol -> { symbol, features, name }
export const SEGMENTS = new Map();
const add = (symbol, features, name) => SEGMENTS.set(symbol, { symbol, features, name });

for (const [manner, byPlace] of Object.entries(CONSONANTS)) {
  for (const [place, pair] of Object.entries(byPlace)) {
    pair.forEach((s, voiced) => { if (s) add(s, consonant(manner, place, voiced === 1), `${voiced ? 'voiced' : 'voiceless'} ${place} ${manner}`); });
  }
}
for (const v of VOWELS) {
  const [s, h, b, , , , , round] = v;
  add(s, vowel(v), `${HEIGHTS[h]} ${BACKNESS[b]} ${round === '+' ? 'rounded' : 'unrounded'} vowel`);
}
// w and ɥ are articulated in two places at once
add('w', { ...consonant('approximant', 'velar', true), labial: '+', round: '+', labiodental: '-', front: '-', back: '+' }, 'voiced labial-velar approximant');
add('ɥ', { ...consonant('approximant', 'palatal', true), labial: '+', round: '+', labiodental: '-' }, 'voiced labial-palatal approximant');
add('ɫ', { ...consonant('lateral approximant', 'alveolar', true), dorsal: '+', high: '+', low: '-', front: '-', back: '+' }, 'velarized alveolar lateral approximant');
// where the Hayes chart departs from what place and manner alone would give
const amend = (s, changes) => Object.assign(SEGMENTS.get(s).features, changes);
amend('j', { coronal: '-', anterior: '0', distributed: '0', strident: '0', tense: '+' });
amend('ɥ', { coronal: '-', anterior: '0', distributed: '0', strident: '0', tense: '+' });
amend('w', { tense: '+' });
amend('ɰ', { tense: '+' });
amend('ʔ', { consonantal: '+' });
amend('ʋ', { consonantal: '-' });
amend('ɹ', { consonantal: '-', anterior: '-', distributed: '+' });
amend('ʕ', { 'delayed release': '-' });
amend('ɫ', { high: '-' });

// ---------------------------------------------------------------- diacritics

export const DIACRITICS = {
  'ː': { name: 'long', change: { long: '+' } },
  '\u0303': { name: 'nasalized', change: { nasal: '+' } },
  'ʰ': { name: 'aspirated', change: { 'spread glottis': '+' } },
  'ʼ': { name: 'ejective', change: { 'constricted glottis': '+' } },
  '\u0325': { name: 'devoiced', change: { voice: '-' } },
  '\u030A': { name: 'devoiced', change: { voice: '-' } },
  '\u032C': { name: 'voiced', change: { voice: '+' } },
  '\u0329': { name: 'syllabic', change: { syllabic: '+' } },
  '\u030D': { name: 'syllabic', change: { syllabic: '+' } },
  '\u032F': { name: 'non-syllabic', change: { syllabic: '-' } },
  '\u032A': { name: 'dental', change: { anterior: '+', distributed: '+' } },
  'ʷ': { name: 'labialized', change: { labial: '+', round: '+', labiodental: '-' } },
  'ʲ': { name: 'palatalized', change: { dorsal: '+', high: '+', low: '-', front: '+', back: '-' } },
};

export const segmentName = seg => [...seg.marks].map(m => DIACRITICS[m].name).concat(SEGMENTS.get(seg.base).name).join(' ');
export const symbolOf = seg => seg.base + seg.marks;
export function featuresOf(seg) {
  const f = { ...SEGMENTS.get(seg.base).features };
  for (const m of seg.marks) Object.assign(f, DIACRITICS[m].change);
  return f;
}

// ---------------------------------------------------------------- reading a transcription

export const BOUNDARIES = new Set(['#', '+', '.', 'ˈ', 'ˌ']);
const ALIASES = { g: 'ɡ', "'": 'ˈ', ':': 'ː', 'ʧ': 't͡ʃ', 'ʤ': 'd͡ʒ', 'ʦ': 't͡s', 'ʣ': 'd͡z', '-': '+', '~': '\u0303' };
// Unicode tidying that is safe on any text, rules included.
export const tidy = text => String(text).normalize('NFD').replace(/c\u0327/g, '\u00e7').replace(/\u035C/g, '\u0361');
// Typing shortcuts, for transcriptions only ("-" is a morpheme boundary here, but a feature value in a rule).
const normalize = text => [...tidy(text)].map(c => ALIASES[c] || c).join('');

// "kʰæt+z" -> [{base:'k', marks:'ʰ'}, ..., {boundary:'+'}, ...]; spaces are word boundaries. Throws on an unknown symbol.
export function segment(text) {
  const s = normalize(text).trim().replace(/\s+/g, '#');
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (BOUNDARIES.has(c)) { out.push({ boundary: c }); i++; continue; }
    let base = '';
    for (const len of [3, 2, 1]) {
      const t = s.slice(i, i + len);
      if (t.length === len && SEGMENTS.has(t)) { base = t; break; }
    }
    // tʃ and dʒ without a tie bar are read as the affricates
    const two = s.slice(i, i + 2);
    if (two === 'tʃ' || two === 'dʒ') { base = two[0] + '\u0361' + two[1]; i += 2; }
    else if (base) i += base.length;
    else throw new Error(`“${c}” is not a symbol this page knows.`);
    let marks = '';
    while (i < s.length && DIACRITICS[s[i]]) marks += s[i++];
    out.push({ base, marks });
  }
  return out;
}

export const unsegment = tokens => tokens.map(t => t.boundary === '#' ? ' ' : t.boundary || symbolOf(t)).join('');

// ---------------------------------------------------------------- natural classes

export const matches = (features, spec) => spec.every(([v, f]) => features[f] === v);

// The segments of an inventory (array of symbols) that have every value in spec ([[value, feature], ...]).
export const classOf = (spec, inventory) => inventory.filter(s => matches(featuresOf(segment(s)[0]), spec));

// The shortest feature descriptions that pick out exactly `wanted` from `inventory`, or null if it is not a natural class.
export function describeClass(wanted, inventory) {
  const feats = inventory.map(s => ({ s, f: featuresOf(segment(s)[0]) }));
  const inside = feats.filter(x => wanted.includes(x.s));
  const outside = feats.filter(x => !wanted.includes(x.s));
  if (!inside.length) return null;
  const shared = FEATURES.filter(f => inside[0].f[f] !== '0' && inside.every(x => x.f[f] === inside[0].f[f])).map(f => [inside[0].f[f], f]);
  if (outside.some(x => matches(x.f, shared))) return null;
  for (let size = 0; size <= shared.length; size++) {
    const found = [];
    const pick = (from, chosen) => {
      if (chosen.length === size) { if (!outside.some(x => matches(x.f, chosen))) found.push(chosen); return; }
      for (let i = from; i < shared.length; i++) pick(i + 1, [...chosen, shared[i]]);
    };
    pick(0, []);
    if (found.length) return found;
    if (size >= 4) return [shared];       // longer searches are not worth the wait
  }
  return [shared];
}

export const specText = spec => '[' + spec.map(([v, f]) => v + f).join(', ') + ']';
