// The forms an instructor fills in to write a question. Plain language, one thing at a time.
// `form(box, type, q)` draws the form (filled in from q, if editing) and returns read(): the question as typed,
// which the page then checks with readQuestion. Trees are drawn in the tree editor instead (teach.js).
import { SEGMENTS, FEATURES, classOf } from './features.js';
import { parseData, inventory, analyse } from './phonemics.js';
import { ONSETS, STRESS_RULES, checkStress } from './prosody.js';
import { TONE_CHOICES, checkTone } from './tone.js';
import { DRILL_INVENTORY } from './phon-problems.js';
import { truth, compose, showType, parse as parseFormula, show, reduce } from './semantics.js';
import { MODEL, LEXICON } from './sem-content.js';
import { parseBracket } from './marking.js';
import { TOPICS, SKILLS, MORPHEME_KINDS, ENTAILMENTS, entailment, extensionOf, wordsForLogic } from './questions.js';
import { el, keyboard, select, toneControls } from './widgets.js';
import { modelText } from './answer-ui.js';

const lines = s => String(s).split('\n').map(l => l.trim()).filter(Boolean);
const list = s => String(s).split(/[,;\s]+/).filter(Boolean);
const field = (box, label, value, rows) => {
  const l = el('label', { className: 'f' }, box);
  el('span', {}, l, label);
  const i = rows ? el('textarea', { rows, value: value || '', spellcheck: false }, l) : el('input', { type: 'text', value: value || '', spellcheck: false }, l);
  i.setAttribute('autocapitalize', 'off'); i.setAttribute('autocorrect', 'off');
  return i;
};
// a line under the form that says, as the instructor types, what the question as written will expect
const preview = (box, inputs, say) => {
  const out = el('div', { className: 'p-say', role: 'status' }, box);
  const run = () => { let t; try { t = say(); } catch (e) { t = e.message; } out.textContent = t || ''; out.hidden = !t; };
  for (const i of inputs) i.addEventListener('input', run);
  run();
};
const onsetMenu = (box, value) => {
  let v = value || 'rising';
  select(el('div', { className: 'p-row' }, box), 'Which consonant clusters can start a syllable?', Object.entries(ONSETS).map(([k, o]) => [k, o.name]), v, x => { v = x; });
  return () => v;
};

const FORMS = {
  choice(box, q) {
    let topic = q?.topic || 'language';
    select(el('div', { className: 'p-row' }, box), 'Topic (the skill it counts towards):', TOPICS.map(t => [t, SKILLS[t].name]), topic, v => { topic = v; });
    const prompt = field(box, 'The question', q?.prompt, 2);
    el('p', { className: 'muted' }, box, 'Type the answers to choose from, and tick each one that is right. Leave spare boxes empty. Students see them in a mixed order.');
    const n = Math.max(5, q?.options.length || 0);
    const rows = [];
    const add = (value, right) => {
      const l = el('div', { className: 'p-option' }, box);
      const c = el('input', { type: 'checkbox', checked: right }, l);
      c.setAttribute('aria-label', `Answer ${rows.length + 1} is right`);
      const t = el('input', { type: 'text', value: value || '' }, l);
      t.setAttribute('aria-label', `Answer ${rows.length + 1}`);
      rows.push([t, c]);
    };
    for (let i = 0; i < n; i++) add(q?.options[i], !!q?.correct.includes(i));
    const why = field(box, 'Shown once they get it right (optional): why this is the answer', q?.why, 2);
    return () => {
      const used = rows.filter(([t]) => t.value.trim());
      return { topic, prompt: prompt.value.trim(), why: why.value.trim(), options: used.map(([t]) => t.value.trim()), correct: used.map(([, c], i) => (c.checked ? i : -1)).filter(i => i >= 0) };
    };
  },

  morphemes(box, q) {
    const word = field(box, 'The word', q?.word);
    el('p', { className: 'muted' }, box, 'Now its parts, one to a box, in order. Say what each one is.');
    const rows = [];
    for (let i = 0; i < Math.max(4, q?.parts.length || 0); i++) {
      const line = el('div', { className: 'p-row' }, box);
      const t = el('input', { type: 'text', value: q?.parts[i] || '', spellcheck: false }, line);
      t.setAttribute('aria-label', `Part ${i + 1}`);
      t.setAttribute('autocapitalize', 'off');
      const row = { t, kind: q?.kinds[i] || '' };
      select(line, 'is a', Object.entries(MORPHEME_KINDS), row.kind, v => { row.kind = v; });
      rows.push(row);
    }
    const also = field(box, 'Other spellings of the division you accept, one to a line, such as happi-ness (optional)', q?.also?.join('\n'), 2);
    const note = field(box, 'A note to students, such as what a word of another language means (optional)', q?.note);
    return () => {
      const used = rows.filter(r => r.t.value.trim());
      return { word: word.value.trim(), parts: used.map(r => r.t.value.trim()), kinds: used.map(r => r.kind), also: lines(also.value), note: note.value.trim() };
    };
  },

  symbol(box, q) {
    let sound = q?.sound || '';
    select(el('div', { className: 'p-row' }, box), 'The sound:', [...SEGMENTS].map(([s, info]) => [s, `${s}  ${info.name}`]), sound, v => { sound = v; });
    return () => ({ sound });
  },

  class(box, q) {
    el('p', { className: 'muted' }, box, 'Choose the features. The line below shows which English sounds students should click.');
    const chosen = new Map((q?.spec || []).map(([v, f]) => [f, v]));
    const grid = el('div', { className: 'p-features' }, box);
    let out;
    const say = () => {
      const spec = [...chosen].map(([f, v]) => [v, f]);
      out.textContent = !spec.length ? 'No features chosen yet.' : `Answer: ${classOf(spec, DRILL_INVENTORY).join(' ') || 'no English sound has all of these'}`;
    };
    for (const f of FEATURES) select(grid, f, [['', '—'], ['+', '+'], ['-', '−']], chosen.get(f) || '', v => { if (v) chosen.set(f, v); else chosen.delete(f); say(); });
    out = el('div', { className: 'p-say ipa' }, box);
    say();
    return () => ({ spec: [...chosen].map(([f, v]) => [v, f]) });
  },

  transcribe(box, q) {
    const word = field(box, 'The English word', q?.word);
    const accepted = field(box, 'Answers you accept, one to a line (add one for each accent you want to allow)', q?.accepted.join('\n'), 3);
    keyboard(box);
    return () => ({ word: word.value.trim(), accepted: lines(accepted.value) });
  },

  distribution(box, q) {
    const title = field(box, 'A short title', q?.title);
    const data = field(box, "The data: one word to a line, in IPA, with a meaning in quotes if you like, such as paki 'dog'", q?.data, 8);
    const a = field(box, 'First sound', q?.a), b = field(box, 'Second sound', q?.b);
    preview(box, [data, a, b], () => {
      if (!data.value.trim() || !a.value.trim() || !b.value.trim()) return 'Fill in the data and both sounds.';
      const r = analyse(parseData(data.value).words, a.value.trim(), b.value.trim());
      return r.verdict === 'missing' ? `Both sounds must appear. These do: ${inventory(parseData(data.value).words).join(' ')}`
        : r.verdict === 'complementary' ? `Answer: allophones${r.restricted ? `; [${r.restricted}] is the one a rule makes` : ''}.` : 'Answer: separate phonemes.';
    });
    keyboard(box);
    return () => ({ title: title.value, data: data.value.trim(), a: a.value.trim(), b: b.value.trim() });
  },

  derivation(box, q) {
    const title = field(box, 'A short title', q?.title);
    const note = field(box, 'Instructions for students', q?.note || 'Write rules that turn each underlying form into its surface form.');
    const data = field(box, 'One word to a line: underlying > pronounced, such as kæt+z > kæts', q?.data.map(x => x.join(' > ')).join('\n'), 7);
    const l = el('label', { className: 'inl' }, box);
    const ordering = el('input', { type: 'checkbox', checked: !!q?.ordering }, l);
    l.append(' This one is about the order of the rules');
    el('p', { className: 'muted' }, box, 'Any rules that give every form are accepted.');
    keyboard(box, ['→', '∅']);
    return () => ({ title: title.value, note: note.value, data: lines(data.value).map(x => x.split(/\s*(?:>|→|->)\s*/)), ordering: ordering.checked });
  },

  paradigm(box, q) {
    const title = field(box, 'A short title', q?.title);
    const heads = field(box, 'Column headings for the forms, separated by commas. The first is the bare word; the others have a suffix.', q?.columns.map(c => c[0]).join(', ') || 'singular, plural');
    const rows = field(box, 'One word to a line: meaning, then each form, separated by commas, such as wheel, lup, luba', q?.rows.map(r => r.join(', ')).join('\n'), 8);
    const hintBox = field(box, 'A hint (optional)', q?.hint);
    el('p', { className: 'muted' }, box, 'Any underlying forms and rules that give the whole table are accepted.');
    keyboard(box);
    const split = s => s.split(',').map(x => x.trim()).filter(Boolean);
    return () => ({ title: title.value, columns: split(heads.value).map((c, i) => [c, i > 0]), rows: lines(rows.value).map(split), hint: hintBox.value });
  },

  syllable(box, q) {
    const words = field(box, 'The words, in IPA, separated by spaces', q?.words.join(' '));
    const onsets = onsetMenu(box, q?.onsets || 'english');
    const note = field(box, 'Instructions (optional)', q?.note);
    keyboard(box);
    return () => ({ words: list(words.value), onsets: onsets(), note: note.value });
  },

  stress(box, q) {
    const title = field(box, 'A short title', q?.title);
    const data = field(box, 'Words with their stress marked, one to a line, such as paˈtaka', q?.data.join('\n'), 6);
    const onsets = onsetMenu(box, q?.onsets);
    keyboard(box, ['ˈ', 'ˌ']);
    preview(box, [data], () => {
      const words = lines(data.value);
      if (words.length < 3) return 'Give at least three words.';
      const found = [];
      for (const rule of Object.keys(STRESS_RULES)) for (const secondary of ['none', 'before', 'after', 'both']) for (const codaHeavy of [true, false]) {
        if (checkStress(words, { rule, secondary, codaHeavy, heavyFrom: 'left', otherwise: 'first' }, ONSETS[onsets()]).pass) found.push(STRESS_RULES[rule]);
      }
      return found.length ? `Students can solve this: for example “${found[0]}” fits.` : 'Check these words: the simple rules on the menu do not give all of them.';
    });
    return () => ({ title: title.value, data: lines(data.value), onsets: onsets() });
  },

  lines(box, q) {
    const word = field(box, 'The word (its vowels carry the tones)', q?.word);
    const melody = field(box, 'The tones, such as H L', q?.melody);
    const config = { ...q?.config };
    for (const [key, [label, options]] of Object.entries(TONE_CHOICES)) select(el('div', { className: 'p-row' }, box), label, options, config[key] ?? options[0][0], v => { config[key] = v; });
    const note = field(box, 'The principles, told to students', q?.note || 'Link one to one from the left.');
    return () => ({ word: word.value.trim(), melody: melody.value.trim(), config, note: note.value });
  },

  tone(box, q) {
    const title = field(box, 'A short title', q?.title);
    const data = field(box, 'One word to a line: segments, melody, pronunciation, separated by commas, such as mata, H L, mátà', q?.data.map(r => r.join(', ')).join('\n'), 6);
    keyboard(box);
    const rows = () => lines(data.value).map(l => l.split(',').map(x => x.trim()));
    preview(box, [data], () => {
      if (rows().length < 2) return 'Give at least two words.';
      let found = [{}];
      for (const [key, [, options]] of Object.entries(TONE_CHOICES)) found = found.flatMap(c => options.map(o => ({ ...c, [key]: o[0] })));
      return found.some(c => checkTone(rows(), c).pass) ? 'Students can solve this from the menus.' : 'Check these words: no choice on the menus gives all of them.';
    });
    return () => ({ title: title.value, data: rows() });
  },

  'sem-type'(box, q) {
    const expression = field(box, 'The word or phrase', q?.expression);
    const key = field(box, 'Its type, such as <e,t>', q?.key);
    return () => ({ expression: expression.value.trim(), key: key.value.trim() });
  },

  'sem-truth'(box, q) {
    modelText(q?.model || MODEL, box);
    const s = field(box, 'One sentence to a line: the English, then =, then its formula, such as Some cat sleeps. = ∃x[cat(x) ∧ sleep(x)]', q?.sentences.map(x => x.join(' = ')).join('\n'), 5);
    const rows = () => lines(s.value).map(l => { const i = l.indexOf('='); return i < 0 ? [l, ''] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; });
    preview(box, [s], () => rows().map(([e, f]) => `${e}  →  ${f ? (truth(f, q?.model || MODEL) ? 'TRUE' : 'FALSE') : 'add a formula after ='}`).join('\n'));
    el('p', { className: 'muted' }, box, 'Symbols can be typed as words: forall, exists, not, and, or, ->');
    return () => ({ sentences: rows(), ...(q?.model ? { model: q.model } : {}) });
  },

  'sem-lambda'(box, q) {
    const ask = field(box, 'What students are asked for, completing “Write the meaning of …”', q?.ask);
    const key = field(box, 'Your answer, such as \\x. cat(x)', q?.key);
    const hintBox = field(box, 'A hint (optional)', q?.hint);
    el('p', { className: 'muted' }, box, 'Any expression that means the same as yours is accepted.');
    return () => ({ ask: ask.value.trim(), key: key.value.trim(), hint: hintBox.value });
  },

  'sem-denotation'(box, q) {
    modelText(q?.model || MODEL, box);
    const formula = field(box, 'A property, such as \\x. cat(x) and happy(x)', q?.formula);
    preview(box, [formula], () => (formula.value.trim() ? `True of: ${extensionOf(formula.value, q?.model || MODEL).join(', ') || 'nobody'}` : ''));
    return () => ({ formula: formula.value.trim(), ...(q?.model ? { model: q.model } : {}) });
  },

  'sem-reduce'(box, q) {
    const expression = field(box, 'A function applied to something, such as [\\x. cat(x)](ann)', q?.expression);
    preview(box, [expression], () => (expression.value.trim() ? `Simplified: ${show(reduce(parseFormula(expression.value)))}` : ''));
    return () => ({ expression: expression.value.trim() });
  },

  'sem-translate'(box, q) {
    const sentence = field(box, 'The English sentence', q?.sentence);
    const note = field(box, 'Which reading you want, if it has more than one (optional)', q?.note);
    const keys = field(box, 'Your answer, such as exists x (cat(x) and sleep(x)). If other formulas are also right, one to a line.', q?.keys.join('\n'), 3);
    preview(box, [keys], () => (lines(keys.value).length ? `Students are told to use: ${wordsForLogic(lines(keys.value)).join(', ')}` : ''));
    const l = el('label', { className: 'p-check' }, box);
    const scope = el('input', { type: 'checkbox', checked: !!q?.scope }, l);
    l.append(' Count this towards “Scope ambiguity”');
    return () => ({ sentence: sentence.value.trim(), note: note.value.trim(), keys: lines(keys.value), scope: scope.checked });
  },

  'sem-entail'(box, q) {
    el('p', { className: 'muted' }, box, 'Each sentence is the English, then =, then its formula, such as Some cat sleeps. = exists x (cat(x) and sleep(x))');
    const a = field(box, 'Sentence A', q?.a.join(' = '));
    const b = field(box, 'Sentence B', q?.b.join(' = '));
    const pair = i => { const at = i.value.indexOf('='); return at < 0 ? [i.value.trim(), ''] : [i.value.slice(0, at).trim(), i.value.slice(at + 1).trim()]; };
    preview(box, [a, b], () => (pair(a)[1] && pair(b)[1] ? ENTAILMENTS[entailment({ a: pair(a), b: pair(b) })] : ''));
    return () => ({ a: pair(a), b: pair(b) });
  },

  'sem-compose'(box, q) {
    const tree = field(box, 'The sentence as a bracketed tree, such as [S [NP [N Ann]] [VP [V smokes]]]', q?.tree, 3);
    const sentence = field(box, 'The English sentence, if the tree has moved a phrase from where it is said (optional)', q?.sentence);
    el('p', { className: 'muted' }, box, `Words that have meanings built in: ${Object.keys(LEXICON).join(', ')}.`);
    preview(box, [tree], () => (tree.value.trim() ? compose(parseBracket(tree.value.trim()), q?.lexicon || LEXICON).rows.map(r => `${r.label} “${r.words}”: ${showType(r.type)}  ${r.formula}`).join('\n') : ''));
    return () => ({ tree: tree.value.trim(), sentence: sentence.value.trim(), ...(q?.lexicon ? { lexicon: q.lexicon } : {}) });
  },
};

export function form(box, type, q) { return FORMS[type](box, q); }
