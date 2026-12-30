// The IPA chart as a keyboard: what goes where, and the Alt shortcut for every symbol that a plain keyboard lacks.
// The layout follows the IPA Chart, © International Phonetic Association, CC BY-SA. Pure data, no page code.

export const PLACES = ['Bilabial', 'Labiodental', 'Dental', 'Alveolar', 'Postalveolar', 'Retroflex', 'Palatal', 'Velar', 'Uvular', 'Pharyngeal', 'Glottal'];

// Each row: name, then cells left to right. A cell is [voiceless, voiced, columns wide, shaded halves].
// Shaded halves: '' none, 'r' the voiced half, 'all' the whole cell.
const c = (a = '', b = '', span = 1, shade = '') => [a, b, span, shade];
const no = () => c('', '', 1, 'all');
export const PULMONIC = [
  ['Plosive', [c('p', 'b'), c(), c('t', 'd', 3), c('ʈ', 'ɖ'), c('c', 'ɟ'), c('k', 'ɡ'), c('q', 'ɢ'), c('', '', 1, 'r'), c('ʔ', '', 1, 'r')]],
  ['Nasal', [c('', 'm'), c('', 'ɱ'), c('', 'n', 3), c('', 'ɳ'), c('', 'ɲ'), c('', 'ŋ'), c('', 'ɴ'), no(), no()]],
  ['Trill', [c('', 'ʙ'), c(), c('', 'r', 3), c(), c(), no(), c('', 'ʀ'), c(), no()]],
  ['Tap or flap', [c(), c('', 'ⱱ'), c('', 'ɾ', 3), c('', 'ɽ'), c(), no(), c(), c(), no()]],
  ['Fricative', [c('ɸ', 'β'), c('f', 'v'), c('θ', 'ð'), c('s', 'z'), c('ʃ', 'ʒ'), c('ʂ', 'ʐ'), c('ç', 'ʝ'), c('x', 'ɣ'), c('χ', 'ʁ'), c('ħ', 'ʕ'), c('h', 'ɦ')]],
  ['Lateral fricative', [no(), no(), c('ɬ', 'ɮ', 3), c(), c(), c(), c(), no(), no()]],
  ['Approximant', [c(), c('', 'ʋ'), c('', 'ɹ', 3), c('', 'ɻ'), c('', 'j'), c('', 'ɰ'), c(), c(), c()]],
  ['Lateral approximant', [no(), no(), c('', 'l', 3), c('', 'ɭ'), c('', 'ʎ'), c('', 'ʟ'), c(), no(), no()]],
];

export const NON_PULMONIC = [
  ['Clicks', [['ʘ', 'bilabial click'], ['ǀ', 'dental click'], ['ǃ', '(post)alveolar click'], ['ǂ', 'palatoalveolar click'], ['ǁ', 'alveolar lateral click']]],
  ['Voiced implosives', [['ɓ', 'bilabial implosive'], ['ɗ', 'dental or alveolar implosive'], ['ʄ', 'palatal implosive'], ['ɠ', 'velar implosive'], ['ʛ', 'uvular implosive']]],
  ['Ejectives', [['ʼ', 'ejective'], ['pʼ', 'bilabial ejective'], ['tʼ', 'alveolar ejective'], ['kʼ', 'velar ejective'], ['sʼ', 'alveolar ejective fricative']]],
];

export const OTHER = [
  ['ʍ', 'voiceless labial-velar fricative'], ['w', 'voiced labial-velar approximant'], ['ɥ', 'voiced labial-palatal approximant'],
  ['ʜ', 'voiceless epiglottal fricative'], ['ʢ', 'voiced epiglottal fricative'], ['ʡ', 'epiglottal plosive'],
  ['ɕ', 'voiceless alveolo-palatal fricative'], ['ʑ', 'voiced alveolo-palatal fricative'], ['ɺ', 'voiced alveolar lateral flap'],
  ['ɧ', 'simultaneous ʃ and x'], ['ɫ', 'velarised alveolar lateral'], ['\u0361', 'tie bar above'], ['\u035C', 'tie bar below'],
];

// symbol, percent across, percent down, name. Pairs sit side by side, the rounded one on the right.
export const VOWEL_SPOTS = [
  [['i', 'y'], 9, 7], [['ɨ', 'ʉ'], 51, 7], [['ɯ', 'u'], 90, 7],
  [['ɪ', 'ʏ'], 27, 21], [['ʊ'], 74, 21],
  [['e', 'ø'], 23, 36], [['ɘ', 'ɵ'], 56, 36], [['ɤ', 'o'], 90, 36],
  [['ə'], 57, 51],
  [['ɛ', 'œ'], 37, 66], [['ɜ', 'ɞ'], 62, 66], [['ʌ', 'ɔ'], 90, 66],
  [['æ'], 37, 80], [['ɐ'], 66, 80],
  [['a', 'ɶ'], 50, 93], [['ɑ', 'ɒ'], 90, 93],
];

export const SUPRASEGMENTALS = [
  ['ˈ', 'primary stress'], ['ˌ', 'secondary stress'], ['ː', 'long'], ['ˑ', 'half-long'], ['\u0306', 'extra-short'],
  ['|', 'minor (foot) group'], ['‖', 'major (intonation) group'], ['.', 'syllable break'], ['‿', 'linking'],
];

export const DIACRITIC_KEYS = [
  ['\u0325', 'voiceless'], ['\u030A', 'voiceless (above)'], ['\u032C', 'voiced'], ['ʰ', 'aspirated'], ['\u0339', 'more rounded'], ['\u031C', 'less rounded'],
  ['\u031F', 'advanced'], ['\u0320', 'retracted'], ['\u0308', 'centralised'], ['\u033D', 'mid-centralised'], ['\u0329', 'syllabic'], ['\u032F', 'non-syllabic'],
  ['˞', 'rhoticity'], ['\u0324', 'breathy voiced'], ['\u0330', 'creaky voiced'], ['\u033C', 'linguolabial'], ['ʷ', 'labialised'], ['ʲ', 'palatalised'],
  ['ˠ', 'velarised'], ['ˤ', 'pharyngealised'], ['\u0334', 'velarised or pharyngealised'], ['\u031D', 'raised'], ['\u031E', 'lowered'],
  ['\u0318', 'advanced tongue root'], ['\u0319', 'retracted tongue root'], ['\u032A', 'dental'], ['\u033A', 'apical'], ['\u033B', 'laminal'],
  ['\u0303', 'nasalised'], ['ⁿ', 'nasal release'], ['ˡ', 'lateral release'], ['\u031A', 'no audible release'],
];

export const TONES = [
  ['Level', [['\u030B', 'extra high'], ['\u0301', 'high'], ['\u0304', 'mid'], ['\u0300', 'low'], ['\u030F', 'extra low'],
    ['˥', 'extra high tone letter'], ['˦', 'high tone letter'], ['˧', 'mid tone letter'], ['˨', 'low tone letter'], ['˩', 'extra low tone letter'],
    ['ꜜ', 'downstep'], ['ꜛ', 'upstep']]],
  ['Contour', [['\u030C', 'rising'], ['\u0302', 'falling'], ['\u1DC4', 'high rising'], ['\u1DC5', 'low rising'], ['\u1DC8', 'rising-falling'],
    ['↗', 'global rise'], ['↘', 'global fall']]],
];

// ---------------------------------------------------------------- shortcuts
// Hold Alt and tap the key again to move along its list. A capital letter means Alt+Shift.
export const SHORTCUTS = {
  a: 'ɑæɐ', A: 'ɒɶ', b: 'βɓʙ', c: 'çɕ', d: 'ðɖɗ', e: 'əɛɜɘɞ', f: 'ɸ', g: 'ɡɣɠ', G: 'ɢʛ', h: 'ɦħɧ', H: 'ʜ', i: 'ɪɨ', j: 'ʝɟʄ',
  k: 'ʘǀǃǂǁ', l: 'ɬɮɭʎ', L: 'ʟɫɺ', m: 'ɱ', n: 'ŋɲɳ', N: 'ɴ', o: 'ɔøœɵ', q: 'ʔʕʡʢ', r: 'ɾɹɻɽ', R: 'ʁʀ', s: 'ʃʂ', t: 'θʈ',
  u: 'ʊʉɯ', v: 'ʌʋⱱ', w: 'ʍɰɥ', x: 'χ', y: 'ʏɤ', z: 'ʒʐʑ',
  ';': 'ːˑ\u0306', "'": 'ˈˌʼ', '.': '‿|‖', '-': '\u0361\u035C',
  1: 'ʰʷʲˠˤⁿˡ˞', 2: '\u0325\u030A\u032C\u0324\u0330', 3: '\u032A\u033A\u033B\u033C', 4: '\u031F\u0320\u031D\u031E\u0318\u0319',
  5: '\u0308\u033D\u0339\u031C', 6: '\u0303\u0329\u032F\u031A\u0334', 7: '\u030B\u0301\u0304\u0300\u030F', 8: '\u030C\u0302\u1DC4\u1DC5\u1DC8',
  9: '˥˦˧˨˩', 0: 'ꜜꜛ↗↘',
};

export const keyName = k => (/^[A-Z]$/.test(k) ? `Alt+Shift+${k}` : `Alt+${k.toUpperCase()}`);

// "Alt+E, twice": how to type a symbol, or '' if a plain keyboard has it.
export function shortcutFor(symbol) {
  for (const [key, list] of Object.entries(SHORTCUTS)) {
    const i = [...list].indexOf(symbol);
    if (i >= 0) return keyName(key) + ['', ', twice', ', 3 times', ', 4 times', ', 5 times', ', 6 times', ', 7 times', ', 8 times'][i];
  }
  return '';
}

const PUNCTUATION = { Semicolon: ';', Quote: "'", Period: '.', Minus: '-' };

// The key of SHORTCUTS meant by a keydown event. The letter printed on the key counts where the browser gives it
// (so other keyboard layouts work); a Mac reports Option+a as å, so there the physical key is used.
export function shortcutKey({ key, code, shiftKey }) {
  let k = /^[a-z]$/i.test(key) ? key : /^Key[A-Z]$/.test(code) ? code.slice(3) : null;
  if (k) return shiftKey ? k.toUpperCase() : k.toLowerCase();
  k = /^Digit\d$/.test(code) ? code.slice(5) : PUNCTUATION[code] || null;
  return shiftKey ? null : k;
}
