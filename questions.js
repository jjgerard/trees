// The one question format. Everything a student answers is { id, type, ...content and key }; every answer is checked here.
// Pure (no DOM), so the page, the tests and the server mark with the same code.
import { SKILLS as TREE_SKILLS, mark, parseBracket } from './marking.js';
import { keyProblems, wordsOf, hasMovement, plainText, MAX_KEYS, MAX_TEXT } from './assignment.js';
import { segment, SEGMENTS, classOf, specText, tidy } from './features.js';
import { parseRules, check as checkRules, checkParadigm, morpheme } from './rules.js';
import { parseData, analyse, checkAllophony } from './phonemics.js';
import { ONSETS, checkSyllables, checkStress, syllabify, STRESS_RULES } from './prosody.js';
import { checkTone, checkLines, syllablesOf, parseMelody, TONE_CHOICES } from './tone.js';
import { PHON_SKILLS, DRILL_INVENTORY } from './phon-problems.js';
import { parse as parseFormula, parseType, sameType, equivalent, typecheck, showType, truth, compose,
  entails, reduce, reducible, show, vocabulary, evaluate, modelValues } from './semantics.js';
import { MODEL, LEXICON } from './sem-content.js';

export const SUBJECTS = { general: 'Any topic', syntax: 'Syntax', phonetics: 'Phonetics', phonology: 'Phonology', semantics: 'Semantics' };

export const SKILLS = {
  ...TREE_SKILLS,
  symbols: PHON_SKILLS.symbols,
  'natural-classes': PHON_SKILLS['natural-classes'],
  transcription: { name: 'Transcription', blurb: 'Write an English word in IPA.' },
  ...Object.fromEntries(Object.entries(PHON_SKILLS).filter(([id]) => !['symbols', 'natural-classes'].includes(id))),
  'sem-types': { name: 'Semantic types', blurb: 'e, t, and functions between them.' },
  'sem-truth': { name: 'Truth in a model', blurb: 'Is a sentence true in the situation described?' },
  'sem-lambda': { name: 'Lambda expressions', blurb: 'Write the meaning of a word or phrase.' },
  'sem-compose': { name: 'Composition', blurb: 'Work out the type at each node and what the sentence means.' },
  'sem-denotation': { name: 'Extensions', blurb: 'Which individuals is a property true of?' },
  'sem-reduce': { name: 'Lambda reduction', blurb: 'Apply a function to its argument and simplify.' },
  'sem-translate': { name: 'Translation into logic', blurb: 'Write an English sentence as a formula.' },
  'sem-scope': { name: 'Scope ambiguity', blurb: 'Tell apart the readings of an ambiguous sentence.' },
  'sem-entail': { name: 'Entailment', blurb: 'Does one sentence follow from another?' },
  'sem-pm': { name: 'Predicate modification', blurb: 'Compose an adjective or relative clause with a noun.' },
  'sem-pa': { name: 'Predicate abstraction', blurb: 'Compose a clause with a gap: relative clauses and raised quantifiers.' },
  'language': { name: 'Language and linguistics', blurb: 'What language is and how linguists study it.' },
  'phoneme-ideas': { name: 'Sounds in a system', blurb: 'Phonemes, allophones and minimal pairs.' },
  'morphology': { name: 'Morphology', blurb: 'The parts words are made of, and how words are formed.' },
  'constituents': { name: 'Constituents', blurb: 'Which words belong together, and how to tell.' },
  'meaning': { name: 'Meaning relations', blurb: 'Entailment, synonymy, contradiction and ambiguity.' },
  'pragmatics': { name: 'Pragmatics', blurb: 'What is meant beyond what is said.' },
  'variation': { name: 'Variation and change', blurb: 'How languages differ between people and over time.' },
  'acquisition': { name: 'Learning and processing', blurb: 'How people learn and use language.' },
};

const bad = why => { throw new Error(why); };
const text = (v, max = MAX_TEXT, empty = 'Fill in all the boxes first.') => (typeof v !== 'string' || !v.trim() ? bad(empty) : v.length > max ? bad('That is too long.') : v);
const list = (v, min, max, [one_, many] = ['entry', 'entries']) => {
  if (!Array.isArray(v) || v.length < min) bad(min === 1 ? `Add at least one ${one_}.` : `Add at least ${min} ${many}.`);
  return v.length > max ? bad(`That is too many ${many}: ${max} at most.`) : v;
};
const result = (pass, skill, message, detail) => ({ pass, skills: { [skill]: pass }, message, detail });
// not marked: something is not filled in, so the try is not counted
const unready = message => ({ unready: true, pass: false, skills: {}, message });
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// "[ˈkʰæt]", "/kæt/" and "kæt" are the same transcription; so are g and ɡ, and an affricate with or without its tie.
export const plainIpa = s => String(s).normalize('NFD').replace(/[\s/[\]ˈˌ.ʰ\u0361\u035C\u0329\u030D-]/g, '').replace(/g/g, 'ɡ').replace(/r/g, 'ɹ').replace(/ɚ/g, 'əɹ').replace(/ɝ/g, 'ɜɹ').replace(/:/g, 'ː');

// the topics a multiple choice question can count towards
export const TOPICS = ['language', 'phoneme-ideas', 'morphology', 'constituents', 'meaning', 'pragmatics', 'variation', 'acquisition'];
export const MORPHEME_KINDS = { root: 'root', derivational: 'derivational affix (makes a new word)', inflectional: 'inflectional affix (grammatical form)' };
const partsOf = s => String(s ?? '').toLowerCase().replace(/[\s\u2010-\u2015+/|]+/g, '-').split('-').filter(Boolean);
// an order that stays the same from one visit to the next and says nothing about which answers are right
const scramble = (list, seed) => {
  const key = s => [...(seed + s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return [...list].sort((a, b) => key(a) - key(b));
};
export const choicesOf = q => scramble(q.options, q.id);

export const ENTAILMENTS = { forward: 'A entails B, but B does not entail A', backward: 'B entails A, but A does not entail B', both: 'Each entails the other', neither: 'Neither entails the other' };
export const entailment = q => {
  const ab = entails(q.a[1], q.b[1]), ba = entails(q.b[1], q.a[1]);
  return ab && ba ? 'both' : ab ? 'forward' : ba ? 'backward' : 'neither';
};
// the individuals a property is true of in a situation
export const extensionOf = (formula, model) => {
  const f = evaluate(parseFormula(formula), modelValues(model), model.individuals);
  return model.individuals.filter(d => f(d) === true);
};
// what a student may use when translating: the predicates and names in the answer, as they are written
export const wordsForLogic = keys => {
  const all = new Map();
  for (const k of keys) vocabulary(parseFormula(k), all);
  return [...all].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([name, n]) => (n ? `${name}(${['x', 'y', 'z'].slice(0, n).join(', ')})` : name));
};
const ruleSkills = tree => {
  const rules = compose(parseBracket(tree.tree), tree.lexicon || LEXICON).rows.map(r => r.rule);
  return ['sem-compose', ...(rules.includes('predicate modification') ? ['sem-pm'] : []), ...(rules.includes('predicate abstraction') ? ['sem-pa'] : [])];
};
// the English of a composed tree; a raised quantifier is not where it is said, so those questions bring their own
export const composedSentence = q => q.sentence || sentenceOf(q.tree).replace(/(^| )t_?\d|(^| )\d(?= |$)/g, '');
const modelOf = q => (q.model && Array.isArray(q.model.individuals) ? q.model : MODEL);

export const sentenceOf = key => plainText(wordsOf(key).join(' '));

export const TYPES = {
  choice: {
    subject: 'general', name: 'Multiple choice', about: 'Students pick the right answer, or all the right answers.',
    title: q => q.title || (q.prompt.length > 70 ? q.prompt.slice(0, 67) + '…' : q.prompt),
    validate(q) {
      const prompt = text(q.prompt, 1000, 'Type the question first.');
      const options = list(q.options, 2, 10, ['answer to choose from', 'answers to choose from']).map(o => text(o, 300, 'One of the answers is empty.').trim());
      if (new Set(options).size !== options.length) bad('Two of the answers are the same.');
      const correct = [...new Set(Array.isArray(q.correct) ? q.correct : [])].filter(i => Number.isInteger(i) && i >= 0 && i < options.length);
      if (!correct.length) bad('Tick which answer is right.');
      return { prompt, options, correct, topic: TOPICS.includes(q.topic) ? q.topic : 'language', why: String(q.why || '').slice(0, 600), title: String(q.title || '').slice(0, 120) };
    },
    check(q, a) {
      const chosen = [...new Set(Array.isArray(a) ? a : [])].filter(o => q.options.includes(o));
      if (!chosen.length) return unready('Choose an answer first.');
      const right = q.correct.map(i => q.options[i]);
      const extra = chosen.some(o => !right.includes(o)), short = right.some(o => !chosen.includes(o));
      const message = !extra && !short ? ['Right.', q.why].filter(Boolean).join(' ')
        : right.length === 1 ? 'Not that one. Read the question again and have another go.'
          : extra ? 'Not yet: at least one you ticked does not belong.' : 'Not yet: there is at least one more.';
      return result(!extra && !short, q.topic, message);
    },
  },

  morphemes: {
    subject: 'general', name: 'Divide a word into morphemes', about: 'Students split a word into its parts and say what each part is.',
    title: q => `The parts of “${q.word}”`,
    validate(q) {
      const word = text(q.word, 80, 'Type the word first.').trim();
      const parts = list(Array.isArray(q.parts) ? q.parts : [], 1, 8, ['part', 'parts']).map(x => text(x, 40).trim());
      const kinds = Array.isArray(q.kinds) ? q.kinds : [];
      if (parts.some((x, i) => !MORPHEME_KINDS[kinds[i]])) bad('Say what each part is.');
      // other ways of writing the same division, such as happi-ness for happy-ness
      const also = (Array.isArray(q.also) ? q.also : []).map(x => partsOf(x)).filter(x => x.length);
      if (also.some(x => x.length !== parts.length)) bad('Each other spelling needs the same number of parts.');
      return { word, parts, kinds: parts.map((x, i) => kinds[i]), also: also.map(x => x.join('-')), note: String(q.note || '').slice(0, 300) };
    },
    // answer: { split: 'un-break-able', kinds: [...] }
    check(q, a) {
      const got = partsOf(a?.split);
      if (!got.length) return unready('Type the word with a hyphen between its parts first.');
      if (got.some((x, i) => !MORPHEME_KINDS[a.kinds?.[i]])) return unready('Say what each part is, using the menus.');
      const splits = [q.parts.join('-'), ...q.also].map(partsOf);
      const fits = splits.find(s => s.join('-') === got.join('-'));
      if (!fits) {
        return result(false, 'morphology', got.length < q.parts.length ? 'Not yet: at least one part can be divided further.'
          : got.length > q.parts.length ? 'Not yet: there are fewer parts than that. Does each piece mean something?' : 'Not yet: a hyphen is in the wrong place.');
      }
      const wrong = got.filter((x, i) => a.kinds[i] !== q.kinds[i]);
      return result(!wrong.length, 'morphology', wrong.length ? `The division is right. Check what ${wrong.map(x => `“${x}”`).join(' and ')} is.` : 'Right.');
    },
  },

  tree: {
    subject: 'syntax', name: 'Draw a syntax tree', about: 'Students build the tree for a sentence.',
    title: q => q.sentence,
    validate(q) {
      const keys = list(q.keys, 1, MAX_KEYS, ['answer', 'answers']).map(k => text(k));
      const words = keys.map(k => wordsOf(k).join(' ').toLowerCase());
      if (!words[0] || words.some(w => w !== words[0])) bad('The accepted answers are not over the same words.');
      return { sentence: text(q.sentence || sentenceOf(keys[0]), 300), keys };
    },
    // answer: { tree: bracketing } or { pieces: number }
    check(q, a) {
      if (!a || !a.tree) return unready(a?.pieces > 1 ? `There are ${a.pieces} separate pieces on the page. Drag them together until everything is joined into one tree.` : 'Build the tree first: click a word, then click a part to put it above the word.');
      let r;
      try { r = mark(a.tree, q.keys); } catch (e) { return unready('That tree could not be read.'); }
      if (!r.wordsMatch) return unready(`The words should read “${sentenceOf(q.keys[0])}”, left to right. Check their order.`);
      const skills = Object.fromEntries(Object.entries(r.skills).filter(([, k]) => k.tested).map(([id, k]) => [id, k.pass]));
      const unlabelled = /\[X[\u2070⁰0'′P^{} ]/.test(a.tree + ' ') || /\[(X|XP|X'|X′|X⁰|X0)[\s\]]/.test(a.tree);
      const message = r.complete ? 'Everything is right.'
        : unlabelled ? 'Some pieces are still labelled X. Click the piece, then click its category (N, V, D…) on the left.'
          : 'Not yet. The red parts of your tree and the notes show where to look.';
      return { pass: r.complete, skills, message, detail: { nodes: r.nodes, hints: r.hints } };
    },
  },

  symbol: {
    subject: 'phonetics', name: 'Which symbol is it?', about: 'Students see a description and give the IPA symbol.',
    title: q => q.name || SEGMENTS.get(q.sound)?.name || q.sound,
    validate: q => ({ sound: SEGMENTS.has(q.sound) ? q.sound : bad('Choose a sound from the chart.') }),
    check(q, a) {
      if (!String(a || '').trim()) return unready('Type one symbol first.');
      let got = null;
      try { const t = segment(a.trim()); if (t.length === 1 && !t[0].marks) got = t[0].base; } catch (e) { /* not a symbol */ }
      return result(got === q.sound, 'symbols', got === q.sound ? 'Right.' : got ? `[${got}] is the ${SEGMENTS.get(got).name}. Try again.` : 'That is not one IPA symbol. Click it on the keyboard below instead of spelling it.');
    },
  },

  class: {
    subject: 'phonetics', name: 'Pick a natural class', about: 'Students choose every English sound with the features you give.',
    title: q => specText(q.spec),
    validate(q) {
      const spec = list(q.spec, 1, 8, ['feature', 'features']).map(x => (Array.isArray(x) && x.length === 2 ? [String(x[0]), String(x[1])] : bad('Choose features.')));
      if (!classOf(spec, DRILL_INVENTORY).length) bad('No English sound has that set of features.');
      return { spec };
    },
    check(q, a) {
      const chosen = Array.isArray(a) ? a : [];
      if (!chosen.length) return unready('Click the sounds that belong, then press Check.');
      const key = classOf(q.spec, DRILL_INVENTORY);
      const extra = chosen.filter(s => !key.includes(s)), missing = key.filter(s => !chosen.includes(s)).length;
      const pass = !extra.length && !missing;
      return result(pass, 'natural-classes', pass ? 'Right.' : [extra.length ? `Not in the class: ${extra.join(' ')}.` : '', missing ? `${count(missing, 'sound')} still missing.` : ''].join(' ').trim());
    },
  },

  transcribe: {
    subject: 'phonetics', name: 'Transcribe a word', about: 'Students write an English word in IPA. You list the answers you accept.',
    title: q => `Transcribe “${q.word}”`,
    validate: q => ({ word: text(q.word, 60, 'Type the English word first.'), accepted: list(q.accepted, 1, 12, ['answer you accept', 'answers']).map(x => text(x, 60)) }),
    check(q, a) {
      const got = plainIpa(a || '');
      if (!got) return unready('Type your transcription first.');
      const keys = q.accepted.map(plainIpa);
      if (keys.includes(got)) return result(true, 'transcription', 'Right.');
      const spelling = got === plainIpa(q.word) || /sh|ch|th|ee|oo|ck|[cqxy]/.test(String(a).toLowerCase()) && !keys.some(k => /[cqxy]/.test(k));
      if (spelling) return result(false, 'transcription', 'That looks like ordinary spelling. Write the sounds with IPA symbols from the keyboard below: for example ʃ is the “sh” sound and θ the “th” in “thin”.');
      let best = keys[0], same = 0;
      for (const k of keys) { let i = 0; while (i < k.length && k[i] === got[i]) i++; if (i >= same) { same = i; best = k; } }
      return result(false, 'transcription', same ? `The first ${count(same, 'symbol is', 'symbols are')} right. Listen again to what comes next.` : 'Not yet. Say the word aloud and take it one sound at a time.');
    },
  },

  distribution: {
    subject: 'phonology', name: 'Phonemes or allophones?', about: 'Students decide whether two sounds contrast, and write a rule if not.',
    title: q => q.title || `[${q.a}] and [${q.b}]`,
    validate(q) {
      const data = text(q.data, MAX_TEXT, 'Type the data first, one word to a line.');
      const { words, errors } = parseData(data);
      if (errors.length) bad(errors[0]);
      const a = text(q.a, 8, 'Type the first sound.'), b = text(q.b, 8, 'Type the second sound.');
      const r = analyse(words, a, b);
      if (r.verdict === 'missing') bad('Both sounds must appear in the data.');
      return { data, a, b, title: q.title ? String(q.title).slice(0, 120) : '' };
    },
    // answer: { verdict: 'contrast'|'allophones', allophone, rule }
    check(q, a = {}) {
      const { words } = parseData(q.data);
      const facts = analyse(words, q.a, q.b);
      if (!a.verdict) return unready('First say whether they are separate phonemes or allophones.');
      const contrast = facts.verdict !== 'complementary';
      if (contrast !== (a.verdict === 'contrast')) return result(false, 'distribution', contrast ? 'Not quite: look for two words that differ only in these sounds.' : 'Not quite: list what comes before and after each sound.');
      if (contrast) return result(true, 'distribution', 'Right: the data show that they contrast.');
      const { rules, errors } = parseRules(a.rule || '');
      if (errors.length) return unready(errors.join(' '));
      if (!a.allophone || !rules.length) return unready('Choose the sound a rule derives, and write the rule.');
      if (a.allophone !== facts.restricted) return result(false, 'distribution', 'They are allophones, but look at which sound is found in the narrower set of places.');
      const basic = a.allophone === q.a ? q.b : q.a;
      const r = checkAllophony(words, basic, a.allophone, rules);
      const wrong = r.rows.filter(x => !x.ok).map(x => `/${x.underlying}/ gives [${x.surface}], not [${x.expected}]`);
      return result(r.pass, 'distribution', r.pass ? 'Right: your rule gives every word.' : `The rule does not give every word: ${wrong.slice(0, 3).join('; ')}.`);
    },
  },

  derivation: {
    subject: 'phonology', name: 'Write rules', about: 'Students write rules that turn underlying forms into surface forms.',
    title: q => q.title || 'Write the rules',
    validate(q) {
      const data = list(q.data, 1, 40, ['word', 'words']).map(x => [text(x?.[0], 80), text(x?.[1], 80)]);
      for (const [ur, sr] of data) { segment(ur.replace(/\+/g, '')); segment(sr); }
      return { data, note: String(q.note || '').slice(0, 500), title: String(q.title || '').slice(0, 120), ordering: !!q.ordering };
    },
    check(q, a) {
      const { rules, errors } = parseRules(tidy(String(a || '')));
      if (errors.length) return unready(errors.join(' '));
      if (!rules.length) return unready('Write at least one rule.');
      let r;
      try { r = checkRules(rules, q.data); } catch (e) { return unready(e.message); }
      const n = r.rows.filter(x => !x.ok).length;
      return result(r.pass, q.ordering ? 'ordering' : 'rules', r.pass ? 'Right: every form is derived.' : `${n} of ${r.rows.length} forms are not right yet.`, { rules, rows: r.rows });
    },
  },

  paradigm: {
    subject: 'phonology', name: 'Underlying forms from a paradigm', about: 'Students give underlying forms and rules for a table of words.',
    title: q => q.title || 'Underlying forms',
    validate(q) {
      const columns = list(q.columns, 2, 6, ['column heading', 'column headings']).map(c => [text(c?.[0], 40), !!c?.[1]]);
      const rows = list(q.rows, 2, 20, ['word', 'words']).map(r => (r.length === columns.length + 1 ? r : bad(`Each line needs a meaning and ${columns.length} forms, separated by commas. Check the line starting “${r[0] || ''}”.`)).map(x => text(x, 40)));
      for (const r of rows) for (const form of r.slice(1)) segment(form);
      return { columns, rows, hint: String(q.hint || '').slice(0, 500), title: String(q.title || '').slice(0, 120) };
    },
    // answer: { stems: [], affixes: [], rules }
    check(q, a = {}) {
      const { rules, errors } = parseRules(a.rules || '');
      if (errors.length) return unready(errors.join(' '));
      const stems = a.stems || [], affixes = a.affixes || [];
      const empty = q.rows.filter((r, i) => !morpheme(stems[i])).length + q.columns.filter((c, j) => c[1] && !morpheme(affixes[j])).length;
      if (empty) return unready(`Fill in every underlying form first (${empty} still empty).`);
      let r;
      try { r = checkParadigm(rules, stems, q.columns.map((c, j) => (c[1] ? affixes[j] : '')), q.rows.map(x => x.slice(1))); } catch (e) { return unready(e.message); }
      const cells = r.cells.flat(), wrong = cells.filter(c => !c.ok).length;
      return result(r.pass, 'paradigms', r.pass ? 'Right: your underlying forms and rules give every form.' : `${wrong} of ${cells.length} forms are not right yet.`, { cells: r.cells });
    },
  },

  syllable: {
    subject: 'phonology', name: 'Divide into syllables', about: 'Students put full stops between syllables.',
    title: q => q.title || `Syllables: ${q.words.slice(0, 3).join(', ')}`,
    validate(q) {
      const onsets = ONSETS[q.onsets] ? q.onsets : bad('Choose which onsets are allowed.');
      const words = list(q.words, 1, 12, ['word', 'words']).map(w => text(w, 40));
      for (const w of words) syllabify(w, ONSETS[onsets]);
      return { onsets, words, note: String(q.note || '').slice(0, 500), title: String(q.title || '').slice(0, 120) };
    },
    check(q, a) {
      const d = Array.isArray(a) ? a : [];
      if (q.words.some((w, i) => !String(d[i] || '').trim())) return unready('Divide every word first.');
      let results;
      try { results = q.words.map((w, i) => checkSyllables(w, d[i], ONSETS[q.onsets])); } catch (e) { return unready(e.message); }
      const wrong = results.map((r, i) => (r.pass ? '' : r.sameWord ? `[${d[i]}]` : `[${q.words[i]}] (the sounds were changed)`)).filter(Boolean);
      return result(!wrong.length, 'syllables', wrong.length ? `Not yet right: ${wrong.join(', ')}.` : 'Right.');
    },
  },

  stress: {
    subject: 'phonology', name: 'Find the stress rule', about: 'Students choose the rule that gives the stress in your words.',
    title: q => q.title || 'Stress',
    validate(q) {
      const onsets = ONSETS[q.onsets] ? q.onsets : 'rising';
      const data = list(q.data, 3, 20, ['word', 'words']).map(w => text(w, 40));
      if (data.some(w => !w.includes('ˈ'))) bad('Every word needs ˈ before its stressed syllable.');
      return { data, onsets, title: String(q.title || '').slice(0, 120) };
    },
    check(q, a) {
      if (!a || !STRESS_RULES[a.rule]) return unready('Choose a rule from the menus.');
      const r = checkStress(q.data, a, ONSETS[q.onsets]);
      return result(r.pass, 'stress', r.pass ? 'Right: your rule gives every word.' : `${r.rows.filter(x => !x.ok).length} of ${r.rows.length} words come out wrong.`, { rows: r.rows });
    },
  },

  lines: {
    subject: 'phonology', name: 'Draw association lines', about: 'Students link tones to syllables.',
    title: q => q.title || `Lines: ${q.word} ${q.melody}`,
    validate(q) {
      const word = text(q.word, 40, 'Type the word first.'), melody = text(q.melody, 40, 'Type the tones first, such as H L.');
      if (!syllablesOf(word).length) bad('The word needs a vowel.');
      parseMelody(melody);
      const config = {};
      for (const [k, [, options]] of Object.entries(TONE_CHOICES)) if (q.config?.[k] !== undefined && options.some(o => String(o[0]) === String(q.config[k]))) config[k] = q.config[k];
      return { word, melody, config, note: String(q.note || '').slice(0, 500), title: String(q.title || '').slice(0, 120) };
    },
    check(q, a) {
      const lines = Array.isArray(a) ? a : [];
      if (!lines.length) return unready('Draw the lines first: click a tone, then a syllable.');
      const r = checkLines(syllablesOf(q.word).length, q.melody, q.config, lines);
      const say = [r.missing ? `${count(r.missing, 'line is', 'lines are')} missing.` : '', r.extra ? `${count(r.extra, 'line does', 'lines do')} not belong.` : ''].join(' ').trim();
      return result(r.pass, 'association', r.pass ? 'Right.' : say);
    },
  },

  tone: {
    subject: 'phonology', name: 'Find the tone principles', about: 'Students work out how tones are linked from your words.',
    title: q => q.title || 'Tone',
    validate(q) {
      const data = list(q.data, 2, 20, ['word', 'words']).map(r => [text(r?.[0], 40), text(r?.[1], 40), text(r?.[2], 60)]);
      for (const [w, m] of data) { syllablesOf(w); parseMelody(m); }
      return { data, title: String(q.title || '').slice(0, 120) };
    },
    check(q, a) {
      if (!a || Object.keys(TONE_CHOICES).some(k => a[k] === undefined || a[k] === '')) return unready('Choose something in every menu first.');
      const r = checkTone(q.data, a);
      return result(r.pass, 'tone', r.pass ? 'Right: these principles give every word.' : `${r.rows.filter(x => !x.ok).length} of ${r.rows.length} words come out wrong.`, { rows: r.rows });
    },
  },

  'sem-type': {
    subject: 'semantics', name: 'Give the semantic type', about: 'Students say what type an expression has.',
    title: q => `The type of: ${q.expression}`,
    validate(q) { parseType(q.key); return { expression: text(q.expression, 200), key: text(q.key, 60) }; },
    check(q, a) {
      if (!String(a || '').trim()) return unready('Type the type first, for example <e,t>.');
      let got;
      try { got = parseType(a); } catch (e) { return unready(e.message); }
      const ok = sameType(got, parseType(q.key));
      return result(ok, 'sem-types', ok ? 'Right.' : `Not ${showType(got)}. Ask what it needs to combine with, and what you get when it has.`);
    },
  },

  'sem-truth': {
    subject: 'semantics', name: 'True or false?', about: 'Students judge sentences against a small situation.',
    title: q => q.title || q.sentences.map(s => s[0]).join(' ').slice(0, 60),
    validate(q) {
      const model = q.model && Array.isArray(q.model.individuals) ? q.model : MODEL;
      const sentences = list(q.sentences, 2, 8, ['sentence', 'sentences']).map(s => [text(s?.[0], 200), text(s?.[1], 300)]);
      for (const [, f] of sentences) truth(f, model);
      return { sentences, title: String(q.title || '').slice(0, 120), ...(model === MODEL ? {} : { model }) };
    },
    check(q, a) {
      const d = Array.isArray(a) ? a : [];
      if (q.sentences.some((s, i) => typeof d[i] !== 'boolean')) return unready('Choose true or false for every sentence.');
      const model = q.model || MODEL;
      const wrong = q.sentences.filter((s, i) => truth(s[1], model) !== d[i]).length;
      // how many are wrong, not which: otherwise the answers can be read off one by one
      return result(!wrong, 'sem-truth', wrong ? `${wrong} of ${q.sentences.length} are not right. Check each one against the situation.` : 'All right.');
    },
  },

  'sem-lambda': {
    subject: 'semantics', name: 'Write a meaning (λ)', about: 'Students write a lambda expression. Any equivalent one is accepted.',
    title: q => `The meaning of ${q.ask}`,
    validate(q) { typecheck(parseFormula(q.key)); return { ask: text(q.ask, 200), key: text(q.key, 300), hint: String(q.hint || '').slice(0, 300) }; },
    check(q, a) {
      if (!String(a || '').trim()) return unready('Write your expression first. The buttons below add the symbols.');
      try { parseFormula(a); } catch (e) { return unready(e.message); }
      let r;
      try { r = equivalent(a, q.key); } catch (e) { return unready(e.message); }
      return result(r.same, 'sem-lambda', r.same ? 'Right.' : r.why);
    },
  },

  'sem-compose': {
    subject: 'semantics', name: 'Compose a tree', about: 'Students give the type at each node, and the meaning of the sentence.',
    title: q => composedSentence(q),
    validate(q) {
      const tree = text(q.tree, MAX_TEXT, 'Type the tree in brackets first, such as [S [NP [N Ann]] [VP [V smokes]]].');
      const lexicon = q.lexicon && typeof q.lexicon === 'object' ? q.lexicon : undefined;
      const r = compose(parseBracket(tree), lexicon || LEXICON);
      if (r.root.type !== 't') bad('The whole tree should come out as a sentence (type t).');
      const sentence = String(q.sentence || '').trim().slice(0, 200);
      return { tree, ...(sentence ? { sentence } : {}), ...(lexicon ? { lexicon } : {}) };
    },
    // answer: { types: { node: text }, meaning: formula }
    check(q, a = {}) {
      const r = compose(parseBracket(q.tree), q.lexicon || LEXICON);
      const types = a.types || {};
      if (r.rows.some(row => !String(types[row.node] || '').trim())) return unready('Give a type for every node in the list.');
      if (!String(a.meaning || '').trim()) return unready('Write the meaning of the whole sentence.');
      let wrong;
      try { wrong = r.rows.filter(row => !sameType(parseType(types[row.node]), row.type)); } catch (e) { return unready(e.message); }
      let same;
      try { same = equivalent(a.meaning, r.root.x); } catch (e) { return unready(e.message); }
      const pass = !wrong.length && same.same;
      return { pass, skills: Object.fromEntries(ruleSkills(q).map(id => [id, pass])), message: pass ? 'Right.' : [wrong.length ? `Check the type at: ${wrong.map(w => `${w.label} (“${w.words}”)`).join(', ')}.` : 'The types are right.', same.same ? 'The meaning is right.' : 'The meaning of the sentence is not right yet.'].join(' '), detail: { wrong: wrong.map(w => w.node), meaning: same.same } };
    },
  },

  'sem-denotation': {
    subject: 'semantics', name: 'Who is it true of?', about: 'Students pick out the individuals a property is true of.',
    title: q => `Who is it true of: ${q.formula}`,
    validate(q) {
      const formula = text(q.formula, 300);
      if (showType(typecheck(parseFormula(formula))) !== '⟨e,t⟩') bad('The formula should be a property, such as λx. cat(x) ∧ happy(x).');
      const model = modelOf(q);
      extensionOf(formula, model);
      return { formula, ...(model === MODEL ? {} : { model }) };
    },
    // answer: { members: [individual], none: boolean }
    check(q, a) {
      const members = Array.isArray(a?.members) ? a.members : [];
      if (!members.length && !a?.none) return unready('Choose the individuals, or “nobody”.');
      const want = extensionOf(q.formula, modelOf(q));
      const ok = members.length === want.length && want.every(d => members.includes(d));
      return result(ok, 'sem-denotation', ok ? 'Right.' : 'Not yet. Try each individual in the formula in turn.');
    },
  },

  'sem-reduce': {
    subject: 'semantics', name: 'Simplify (λ-reduction)', about: 'Students apply functions to their arguments until nothing is left to apply.',
    title: q => `Simplify: ${q.expression}`,
    validate(q) {
      const expression = text(q.expression, 300);
      const x = parseFormula(expression);
      typecheck(x);
      if (!reducible(x)) bad('There is nothing to simplify: apply a λ-expression to something, such as [λx. cat(x)](ann).');
      return { expression };
    },
    check(q, a) {
      if (!String(a || '').trim()) return unready('Write the simplified formula first.');
      let got;
      try { got = parseFormula(a); } catch (e) { return unready(e.message); }
      if (reducible(got)) return unready('There is still a function applied to something. Carry on until there is not.');
      const r = equivalent(got, show(reduce(parseFormula(q.expression))));
      return result(r.same, 'sem-reduce', r.same ? 'Right.' : r.why);
    },
  },

  'sem-translate': {
    subject: 'semantics', name: 'Translate into logic', about: 'Students write an English sentence as a formula. Any equivalent one is accepted.',
    title: q => (q.note ? `${q.sentence} (${q.note})` : q.sentence),
    validate(q) {
      const keys = list(q.keys, 1, 4, ['answer', 'answers']).map(k => text(k, 300));
      for (const k of keys) if (typecheck(parseFormula(k)) !== 't') bad('Each answer should be a whole sentence (true or false).');
      return { sentence: text(q.sentence, 200, 'Type the English sentence first.'), keys, note: String(q.note || '').slice(0, 300), ...(q.scope ? { scope: true } : {}) };
    },
    check(q, a) {
      if (!String(a || '').trim()) return unready('Write your formula first. The buttons below add the symbols.');
      let got;
      try { got = parseFormula(a); } catch (e) { return unready(e.message); }
      const allowed = q.words || wordsForLogic(q.keys), names = new Set(allowed.map(w => w.split('(')[0]));
      const strange = [...vocabulary(got).keys()].find(n => !names.has(n));
      if (strange) return unready(`“${strange}” is not one of the words for this question. Use: ${allowed.join(', ')}.`);
      let pass = false, why = '';
      try { for (const k of q.keys) { const r = equivalent(got, k); pass ||= r.same; why ||= r.why; } } catch (e) { return unready(e.message); }
      return result(pass, q.scope ? 'sem-scope' : 'sem-translate', pass ? 'Right.' : why);
    },
  },

  'sem-entail': {
    subject: 'semantics', name: 'What follows from what?', about: 'Students say whether either of two sentences entails the other.',
    title: q => `A: ${q.a[0]} B: ${q.b[0]}`,
    validate(q) {
      const pair = s => [text(s?.[0], 200), text(s?.[1], 300)];
      const a = pair(q.a), b = pair(q.b);
      entails(a[1], b[1]);
      return { a, b };
    },
    check(q, a) {
      if (!Object.hasOwn(ENTAILMENTS, a)) return unready('Choose one of the four.');
      const ok = a === entailment(q);
      return result(ok, 'sem-entail', ok ? 'Right.' : 'Not that. For each direction, look for a situation where the first sentence is true and the second is false.');
    },
  },
};

export const typeOf = q => (Object.hasOwn(TYPES, q?.type) ? TYPES[q.type] : null);
export const titleOf = q => typeOf(q).title(q);
export const subjectOf = q => typeOf(q).subject;

// A clean copy of a question from outside (a file, a link, the server), or a thrown message.
export function readQuestion(q) {
  const type = typeOf(q) || bad('A question of a kind this page does not know.');
  return { id: typeof q.id === 'string' && /^[\w-]{1,40}$/.test(q.id) ? q.id : newId(), type: q.type, ...type.validate(q) };
}

export const newId = () => Math.random().toString(36).slice(2, 10);

export function checkAnswer(q, answer) { return typeOf(q).check(q, answer); }

// What a student on an online course is sent: the question without its answer. The server keeps the rest and marks.
export function redact(q) {
  const base = { id: q.id, type: q.type, hidden: true, skills: skillsOf(q) };
  if (q.type === 'tree') return { ...base, sentence: q.sentence, words: wordsOf(q.keys[0]), ...(q.keys.some(hasMovement) ? { move: true } : {}) };
  if (q.type === 'choice') return { ...base, prompt: q.prompt, title: q.title, topic: q.topic, options: choicesOf(q), many: q.correct.length > 1 };
  if (q.type === 'morphemes') return { ...base, word: q.word, note: q.note };
  if (q.type === 'symbol') return { ...base, name: SEGMENTS.get(q.sound).name };
  if (q.type === 'transcribe') return { ...base, word: q.word };
  if (q.type === 'sem-type') return { ...base, expression: q.expression };
  if (q.type === 'sem-truth') return { ...base, title: q.title, sentences: q.sentences.map(([english]) => [english]), ...(q.model ? { model: q.model } : {}) };
  if (q.type === 'sem-lambda') return { ...base, ask: q.ask, hint: q.hint };
  if (q.type === 'sem-translate') return { ...base, sentence: q.sentence, note: q.note, words: wordsForLogic(q.keys) };
  if (q.type === 'sem-entail') return { ...base, a: [q.a[0]], b: [q.b[0]] };
  // the other kinds are computed from what students are shown: there is no separate answer to hold back
  return { ...q, ...base };
}

// The skills a question can give credit for (from its key).
export function skillsOf(q) {
  if (q.hidden) return q.skills;
  if (q.type === 'tree') return [...new Set(q.keys.flatMap(k => Object.entries(mark(k, k).skills).filter(([, s]) => s.tested).map(([id]) => id)))];
  if (q.type === 'choice') return [q.topic];
  if (q.type === 'morphemes') return ['morphology'];
  if (q.type === 'sem-compose') return ruleSkills(q);
  if (q.type === 'sem-translate') return [q.scope ? 'sem-scope' : 'sem-translate'];
  return [{ symbol: 'symbols', class: 'natural-classes', transcribe: 'transcription', distribution: 'distribution', derivation: q.ordering ? 'ordering' : 'rules', paradigm: 'paradigms', syllable: 'syllables', stress: 'stress', lines: 'association', tone: 'tone', 'sem-type': 'sem-types', 'sem-truth': 'sem-truth', 'sem-lambda': 'sem-lambda', 'sem-denotation': 'sem-denotation', 'sem-reduce': 'sem-reduce', 'sem-entail': 'sem-entail' }[q.type]];
}

export { keyProblems };
