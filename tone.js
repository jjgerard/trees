// Tone as its own tier (Hayes ch. 15): link a melody of tones to syllables, one to one, then deal with what is left
// over. Pure functions, tested with `node --test`.
import { ONSETS, syllabify, textOf } from './prosody.js?v=1';

export const TONE_DEFAULT = { direction: 'right', extraTones: 'contour', extraSyllables: 'spread', defaultTone: 'L', adjacent: 'keep' };
export const TONE_CHOICES = {
  direction: ['Link one to one, starting from', [['right', 'the left, going right'], ['left', 'the right, going left']]],
  extraTones: ['Tones left over', [['contour', 'crowd onto the last syllable linked'], ['drop', 'are left unpronounced']]],
  extraSyllables: ['Syllables left over', [['spread', 'share the last tone linked (spreading)'], ['default', 'get a default tone']]],
  defaultTone: ['Default tone', [['L', 'low'], ['M', 'mid'], ['H', 'high']]],
  adjacent: ['Two high tones in a row', [['keep', 'both stay'], ['merge', 'count as one'], ['lower', 'the second becomes low (Meeussen’s rule)']]],
};

export function parseMelody(text) {
  const tones = String(text).toUpperCase().replace(/[\s+\-.,]/g, '').split('');
  if (tones.some(t => !'HML'.includes(t))) throw new Error('Write a melody with H, M and L, as in H L.');
  return tones;
}

// -> { tones, links: per syllable a list of tone numbers, surface: per syllable 'H' / 'HL' …, floating, byDefault }
export function associate(count, melody, config) {
  const c = { ...TONE_DEFAULT, ...config };
  let tones = parseMelody(Array.isArray(melody) ? melody.join(' ') : melody);
  if (c.adjacent === 'merge') tones = tones.filter((t, i) => !(t === 'H' && tones[i - 1] === 'H'));
  if (c.adjacent === 'lower') tones = tones.map((t, i) => (t === 'H' && tones[i - 1] === 'H' ? 'L' : t));
  const links = Array.from({ length: count }, () => []);
  const m = tones.length, paired = Math.min(count, m);
  // count positions from the end the linking starts at
  const syl = i => (c.direction === 'right' ? i : count - 1 - i), tone = i => (c.direction === 'right' ? i : m - 1 - i);
  for (let i = 0; i < paired; i++) links[syl(i)].push(tone(i));
  if (m > count && c.extraTones === 'contour') for (let i = count; i < m; i++) links[syl(count - 1)].push(tone(i));
  if (count > m && m && c.extraSyllables === 'spread') for (let i = m; i < count; i++) links[syl(i)].push(tone(m - 1));
  for (const l of links) l.sort((a, b) => a - b);
  const byDefault = links.map(l => !l.length);
  const used = new Set(links.flat());
  return { tones, links, byDefault, surface: links.map(l => (l.length ? l.map(k => tones[k]).join('') : c.defaultTone)), floating: tones.map((_, k) => k).filter(k => !used.has(k)) };
}

// ---------------------------------------------------------------- reading and writing tone marks

const MARKS = { H: '\u0301', M: '\u0304', L: '\u0300', HL: '\u0302', LH: '\u030C', HLH: '\u1DC9', LHL: '\u1DC8' };
const TONE_MARK = /[\u0300\u0301\u0302\u0304\u030C\u1DC8\u1DC9]/g;
export const stripTones = word => String(word).normalize('NFD').replace(TONE_MARK, '');
export const syllablesOf = word => syllabify(stripTones(word), ONSETS.rising);

const plateau = t => [...t].filter((x, i) => x !== t[i - 1]).join('');       // HH on one vowel is just H
export function write(syllables, surface) {
  return syllables.map((s, i) => {
    const t = plateau(surface[i]), vowel = s.nucleus[0];
    const marked = { ...s, nucleus: [{ ...vowel, marks: vowel.marks + (MARKS[t] || '') }, ...s.nucleus.slice(1)] };
    return textOf(marked) + (MARKS[t] ? '' : `(${t})`);
  }).join('').normalize('NFC');
}

// Data are [segments, melody, surface form with tone marks]. Which words does a setting get right?
export function checkTone(data, config) {
  const rows = data.map(([word, melody, expected]) => {
    const syllables = syllablesOf(word);
    const predicted = write(syllables, associate(syllables.length, melody, config).surface);
    return { word, melody, expected, predicted, ok: predicted === stripBoundaries(expected) };
  });
  return { rows, pass: rows.length > 0 && rows.every(r => r.ok) };
}
const stripBoundaries = text => String(text).replace(/[.ˈˌ]/g, '').normalize('NFC');

// Are the lines a student drew ([tone, syllable] pairs) the ones the principles give?
export function checkLines(count, melody, config, lines) {
  const { links } = associate(count, melody, config);
  const want = links.flatMap((l, s) => l.map(t => `${t}-${s}`)), got = new Set(lines.map(([t, s]) => `${t}-${s}`));
  const missing = want.filter(x => !got.has(x)).length, extra = [...got].filter(x => !want.includes(x)).length;
  return { pass: !missing && !extra, missing, extra };
}
