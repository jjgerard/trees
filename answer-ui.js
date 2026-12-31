// What a student sees and fills in for each kind of question. `widget(box, q, draft)` draws the question and returns
// { get, show(out, result) }: the answer as it stands, and anything extra to draw after a Check.
import { SEGMENTS, specText } from './features.js';
import { analyse, parseData } from './phonemics.js';
import { ONSETS, STRESS_DEFAULT } from './prosody.js';
import { syllablesOf, parseMelody, associate, write } from './tone.js';
import { DRILL_INVENTORY } from './phon-problems.js';
import { sentenceOf, choicesOf, wordsForLogic, ENTAILMENTS, composedSentence, MORPHEME_KINDS } from './questions.js';
import { hasMovement } from './assignment.js';
import { parse as parseFormula, show, showType, compose } from './semantics.js';
import { MODEL, LEXICON } from './sem-content.js';
import { parseBracket } from './marking.js';
import { TS, el, keyboard, table, select, photoButton, stressControls, toneControls, drawTiers } from './widgets.js';
import { derivations } from './lab.js';

const RULE_HELP = 'One rule to a line, applied from the top down: A → B / C _ D, for example t → ɾ / V _ V (“t becomes ɾ between vowels”). Use sounds, [+voice], {p, t}, C, V, ∅, # (word edge), + (morpheme), C0, (X) and α. You can type -> for →.';
const hint = (box, text) => { if (!text) return; const d = el('details', {}, box); el('summary', {}, d, 'Hint'); el('p', {}, d, text); };
const textInput = (parent, value, label, onInput) => {
  const i = el('input', { type: 'text', value: value || '', autocomplete: 'off', spellcheck: false }, parent);
  i.setAttribute('aria-label', label);
  i.setAttribute('autocapitalize', 'off');
  if (onInput) i.addEventListener('input', () => onInput(i.value));
  return i;
};
const ruleBox = (box, value, label = 'Your rules, in order') => {
  el('p', { className: 'muted' }, box, RULE_HELP);
  const l = el('label', { className: 'f' }, box);
  el('span', {}, l, label);
  const t = el('textarea', { rows: 4, value: value || '', spellcheck: false }, l);
  for (const a of ['autocapitalize', 'autocorrect', 'autocomplete']) t.setAttribute(a, 'off');
  photoButton(box, '📷 Read my rules from a photo', 'rules', lines => { t.value = lines.join('\n'); });
  return t;
};

// Symbols that a lambda expression needs and a keyboard lacks.
function symbolRow(box) {
  let last = null;
  box.addEventListener('focusin', e => { if (e.target.matches('input[type=text], textarea')) last = e.target; });
  const row = el('div', { className: 'p-keys' }, box);
  for (const s of ['λ', '∀', '∃', '¬', '∧', '∨', '→', '⟨', '⟩']) {
    const b = el('button', { type: 'button' }, row, s);
    b.addEventListener('mousedown', e => e.preventDefault());
    b.onclick = () => {
      const f = last || box.querySelector('input[type=text], textarea');
      f.setRangeText(s, f.selectionStart, f.selectionEnd, 'end');
      f.dispatchEvent(new Event('input'));
      f.focus();
    };
  }
}

const toggles = (box, items, chosen) => {
  const row = el('div', { className: 'p-row p-sounds ipa' }, box);
  for (const s of items) {
    const b = el('button', { type: 'button', className: chosen.has(s) ? 'on' : '', title: SEGMENTS.get(s)?.name || '' }, row, s);
    b.setAttribute('aria-pressed', chosen.has(s));
    b.onclick = () => { if (chosen.has(s)) chosen.delete(s); else chosen.add(s); b.classList.toggle('on'); b.setAttribute('aria-pressed', chosen.has(s)); };
  }
};

// The little world a semantics question is about, in sentences anyone can read.
export function modelText(model, parent) {
  const box = el('div', { className: 'p-say' }, parent);
  el('b', {}, box, 'The situation');
  el('div', {}, box, `The individuals are ${model.individuals.join(', ')}.`);
  const ul = el('ul', {}, box);
  for (const [name, members] of Object.entries(model.sets || {})) el('li', {}, ul, `${name}(x) is true of: ${members.join(', ') || 'nobody'}`);
  for (const [name, pairs] of Object.entries(model.relations || {})) el('li', {}, ul, `${name}(x, y), “x ${name}s y”: ${pairs.map(p => p.join(' ' + name + 's ')).join('; ') || 'nothing'}`);
}

const WIDGETS = {
  choice(box, q, draft) {
    const many = q.hidden ? q.many : q.correct.length > 1;
    el('p', { className: 'prompt' }, box, q.prompt);
    if (many) el('p', { className: 'muted' }, box, 'Tick all that apply.');
    const chosen = new Set(Array.isArray(draft) ? draft : []);
    const set = el('fieldset', { className: 'p-choices' }, box);
    set.setAttribute('aria-label', q.prompt);
    const group = 'choice-' + q.id;
    for (const option of q.hidden ? q.options : choicesOf(q)) {
      const l = el('label', { className: 'p-check' }, set);
      const i = el('input', { type: many ? 'checkbox' : 'radio', name: group, checked: chosen.has(option) }, l);
      el('span', {}, l, option);
      i.onchange = () => { if (!many) chosen.clear(); if (i.checked) chosen.add(option); else chosen.delete(option); };
    }
    return { get: () => [...chosen] };
  },

  morphemes(box, q, draft = {}) {
    el('p', { className: 'prompt' }, box, `Divide “${q.word}” into its morphemes, and say what each part is.`);
    if (q.note) el('p', {}, box, q.note);
    el('p', { className: 'muted' }, box, 'Type the word with a hyphen between the parts, for example re-play-ed. If it cannot be divided, leave it as it is.');
    const kinds = [...(draft.kinds || [])];
    const i = textInput(box, draft.split ?? q.word, 'the word, with hyphens between its parts');
    const rows = el('div', {}, box);
    const paint = () => {
      rows.textContent = '';
      i.value.split(/[-\s+]+/).filter(Boolean).slice(0, 8).forEach((part, k) => {
        select(el('div', { className: 'p-row' }, rows), `“${part}” is a`, Object.entries(MORPHEME_KINDS), kinds[k] ?? '', v => { kinds[k] = v; });
      });
    };
    i.addEventListener('input', paint);
    paint();
    return { get: () => ({ split: i.value, kinds: kinds.slice() }), focus: i };
  },

  tree(box, q) {
    el('p', {}, box, 'Build the tree on the drawing:');
    const ol = el('ol', { className: 'steps' }, box);
    el('li', {}, ol, 'Click a word.');
    el('li', {}, ol, 'Click a category letter (N, V, D…), then XP, X′ or X° to put that part above the word. To stack another part on top, drag it from Parts and drop it just above.');
    el('li', {}, ol, 'Drag one piece just under another to join them, until there is one tree. Then press Check.');
    if (q.hidden ? q.move : q.keys.some(hasMovement)) el('p', { className: 'p-say' }, box,
      'Something moves here. Where it started, put either a t (on the left) or a crossed-out copy (click what moved, press Crossed-out copy, drag it there). A moved word such as will still needs its label above; a moved phrase can be a bare t. For a t, draw an arrow: click the t, press Arrow, click what moved. A copy needs none.');
    return { get: () => null };                 // the page reads the drawing
  },

  symbol(box, q, draft) {
    el('p', { className: 'prompt' }, box, `Type the symbol for: ${q.name || SEGMENTS.get(q.sound).name}`);
    const i = textInput(box, draft, 'your symbol');
    i.classList.add('short');
    keyboard(box, [], true);
    return { get: () => i.value, focus: i };
  },

  class(box, q, draft) {
    el('p', { className: 'prompt' }, box, `Click every English sound that is ${specText(q.spec)}`);
    const chosen = new Set(Array.isArray(draft) ? draft : []);
    toggles(box, DRILL_INVENTORY, chosen);
    return { get: () => [...chosen] };
  },

  transcribe(box, q, draft) {
    el('p', { className: 'prompt' }, box, `Write “${q.word}” in IPA, as you say it.`);
    const i = textInput(box, draft, 'your transcription');
    keyboard(box, [], true);
    return { get: () => i.value, focus: i };
  },

  distribution(box, q, draft = {}) {
    el('p', { className: 'prompt' }, box, `In this language, are [${q.a}] and [${q.b}] separate phonemes, or two forms of one?`);
    el('div', { className: 'p-data ipa' }, box, q.data);
    const d = { verdict: '', allophone: '', ...draft };
    const choose = (label, key, options) => {
      const row = el('div', { className: 'p-row' }, box);
      select(row, label, [['', 'choose…'], ...options], d[key], v => { d[key] = v; });
    };
    choose(`[${q.a}] and [${q.b}] are`, 'verdict', [['contrast', 'separate phonemes'], ['allophones', 'allophones of one phoneme']]);
    el('p', { className: 'muted' }, box, 'Only if they are allophones, fill in the next two.');
    choose('The sound made by a rule is', 'allophone', [[q.a, `[${q.a}]`], [q.b, `[${q.b}]`]]);
    const t = ruleBox(box, d.rule, 'The rule (basic sound → the other)');
    keyboard(box);
    return { get: () => ({ ...d, rule: t.value }) };
  },

  derivation(box, q, draft) {
    el('p', { className: 'prompt' }, box, q.note || 'Write rules that turn each underlying form (UR) into its surface form (SR).');
    table(box, ['', ...q.data.map(() => '')], [[{ head: true, text: 'UR' }, ...q.data.map(x => `/${x[0]}/`)], [{ head: true, text: 'SR' }, ...q.data.map(x => `[${x[1]}]`)]]).rows[0].remove();
    const t = ruleBox(box, draft);
    keyboard(box);
    return { get: () => t.value, show(out, r) { if (r.detail) derivations(out, r.detail.rules, r.detail.rows, r.detail.rows.map(x => x.expected)); } };
  },

  paradigm(box, q, draft = {}) {
    el('p', { className: 'prompt' }, box, 'These are the words as pronounced. Give one underlying form for each stem and suffix, then the rules that give every form.');
    table(box, ['', ...q.columns.map(c => c[0])], q.rows.map(([gloss, ...forms]) => [{ head: true, text: gloss }, ...forms.map(f => `[${f}]`)]));
    hint(box, q.hint);
    const stems = [...(draft.stems || [])], affixes = [...(draft.affixes || [])];
    el('h3', {}, box, 'Underlying forms');
    const cols = el('div', { className: 'p-cols' }, box);
    const left = el('div', {}, cols), right = el('div', {}, cols);
    q.rows.forEach(([gloss], i) => textInput(el('label', { className: 'p-ur' }, left, gloss), stems[i], `underlying form of ${gloss}`, v => { stems[i] = v; }));
    q.columns.forEach(([meaning, suffix], j) => { if (suffix) textInput(el('label', { className: 'p-ur' }, right, `${meaning} suffix`), affixes[j], `underlying form of the ${meaning} suffix`, v => { affixes[j] = v; }); });
    const t = ruleBox(box, draft.rules);
    keyboard(box);
    return {
      get: () => ({ stems, affixes, rules: t.value }),
      show(out, r) {
        if (!r.detail) return;
        table(out, ['', ...q.columns.map(c => c[0])], r.detail.cells.map((line, i) => [{ head: true, text: q.rows[i][0] },
          ...line.map(c => ({ cls: c.ok ? 'good' : 'bad', text: c.ok ? `/${c.underlying}/ → [${c.surface}]` : `/${c.underlying}/ → [${c.surface}], not [${c.expected}]` }))]));
      },
    };
  },

  syllable(box, q, draft) {
    el('p', { className: 'prompt' }, box, `${q.note ? q.note + ' ' : ''}Put a full stop between syllables.`);
    const d = Array.isArray(draft) ? [...draft] : q.words.slice();
    q.words.forEach((word, i) => {
      const l = el('label', { className: 'p-ur' }, box);
      el('span', { className: 'ipa' }, l, `[${word}]`);
      textInput(l, d[i], `syllables of ${word}`, v => { d[i] = v; });
    });
    return { get: () => d.slice() };
  },

  stress(box, q, draft) {
    el('p', { className: 'prompt' }, box, 'ˈ marks main stress and ˌ secondary stress. Choose the rule that gives every word.');
    el('div', { className: 'p-data ipa' }, box, q.data.join('\n'));
    const d = { ...STRESS_DEFAULT, rule: '', ...draft };
    stressControls(box, d, () => {});
    return {
      get: () => ({ ...d }),
      show(out, r) { if (r.detail) table(out, ['the words', 'your rule gives'], r.detail.rows.map(x => [x.word, { cls: x.ok ? 'good' : 'bad', text: x.predicted }])); },
    };
  },

  lines(box, q, draft) {
    el('p', { className: 'prompt' }, box, q.note || 'Link the tones to the syllables.');
    el('p', { className: 'muted' }, box, 'Click a tone (top), then a syllable (σ), to draw a line. Do the same again to remove it.');
    const lines = Array.isArray(draft) ? draft.map(x => [...x]) : [];
    const syls = syllablesOf(q.word), tones = parseMelody(q.melody);
    const board = el('div', { className: 'p-scroll p-draw' }, box);
    let picked = -1;
    const paint = focus => {
      board.textContent = '';
      board.append(drawTiers(syls, tones, lines, {
        picked,
        onTone: i => { picked = picked === i ? -1 : i; paint(`tone ${i + 1}, ${tones[i]}`); },
        onSyllable: s => {
          if (picked < 0) { TS.toast('Click a tone first'); return; }
          const at = lines.findIndex(([t, x]) => t === picked && x === s);
          if (at >= 0) lines.splice(at, 1); else lines.push([picked, s]);
          picked = -1;                    // every line is: a tone, then a syllable
          paint(`syllable ${s + 1}`);
        },
      }));
      if (focus) board.querySelector(`[aria-label="${focus}"]`)?.focus();
    };
    paint();
    el('button', { type: 'button' }, el('div', { className: 'p-row' }, box), 'Clear the lines').onclick = () => { lines.length = 0; picked = -1; paint(); };
    return { get: () => lines.map(x => [...x]), show(out, r) { if (r.pass) el('div', { className: 'ipa' }, out, `[${write(syls, associate(syls.length, q.melody, q.config).surface)}]`); } };
  },

  tone(box, q, draft) {
    el('p', { className: 'prompt' }, box, 'á is high, à low, â falling, ǎ rising; + joins the tones of two parts of a word. Choose the principles that give every word.');
    table(box, ['segments', 'melody', 'pronounced'], q.data.map(([w, m, s]) => [w, m, `[${s}]`]));
    const d = { ...draft };
    toneControls(box, d, () => {});
    return {
      get: () => ({ ...d }),
      show(out, r) { if (r.detail) table(out, ['melody', 'data', 'your principles give'], r.detail.rows.map(x => [x.melody, x.expected, { cls: x.ok ? 'good' : 'bad', text: x.predicted }])); },
    };
  },

  'sem-type'(box, q, draft) {
    el('p', { className: 'prompt' }, box, `What is the semantic type of ${q.expression}?`);
    el('p', { className: 'muted' }, box, 'Write e, t, or a function such as <e,t> (from e to t).');
    const i = textInput(box, draft, 'the type');
    i.classList.add('short');
    symbolRow(box);
    return { get: () => i.value, focus: i };
  },

  'sem-truth'(box, q, draft) {
    el('p', { className: 'prompt' }, box, 'Is each sentence true or false in this situation?');
    modelText(q.model || MODEL, box);
    const d = Array.isArray(draft) ? [...draft] : [];
    q.sentences.forEach(([english], i) => {
      const row = el('div', { className: 'p-row tf' }, box);
      el('span', {}, row, english);
      for (const [label, value] of [['True', true], ['False', false]]) {
        const b = el('button', { type: 'button', className: d[i] === value ? 'on' : '' }, row, label);
        b.setAttribute('aria-pressed', d[i] === value);
        b.onclick = () => { d[i] = value; for (const other of row.querySelectorAll('button')) { other.classList.toggle('on', other === b); other.setAttribute('aria-pressed', other === b); } };
      }
    });
    return { get: () => d.slice() };
  },

  'sem-lambda'(box, q, draft) {
    el('p', { className: 'prompt' }, box, `Write the meaning of ${q.ask} as a lambda expression.`);
    el('p', { className: 'muted' }, box, 'For example: λx. cat(x). Use x, y for individuals and P, Q for properties. You can also type “lambda”, “forall”, “exists”, “not”, “and”, “->”.');
    hint(box, q.hint);
    const i = textInput(box, draft, 'your expression');
    symbolRow(box);
    return { get: () => i.value, focus: i };
  },

  'sem-denotation'(box, q, draft = {}) {
    const model = q.model || MODEL;
    el('p', { className: 'prompt' }, box, 'Which individuals is this true of?');
    el('div', { className: 'p-formula' }, box, show(parseFormula(q.formula)));
    modelText(model, box);
    const chosen = new Set(draft.members || []);
    let none = !!draft.none;
    const row = el('div', { className: 'p-row p-sounds' }, box);
    const buttons = [...model.individuals, null].map(d => {
      const b = el('button', { type: 'button' }, row, d ?? 'nobody');
      b.onclick = () => {
        if (d === null) { none = !none; chosen.clear(); }
        else { none = false; if (chosen.has(d)) chosen.delete(d); else chosen.add(d); }
        paint();
      };
      return [b, d];
    });
    const paint = () => { for (const [b, d] of buttons) { const on = d === null ? none : chosen.has(d); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
    paint();
    return { get: () => ({ members: [...chosen], none }) };
  },

  'sem-reduce'(box, q, draft) {
    el('p', { className: 'prompt' }, box, 'Simplify this as far as it will go.');
    el('div', { className: 'p-formula' }, box, show(parseFormula(q.expression)));
    el('p', { className: 'muted' }, box, 'Put each argument in place of the variable that takes it. You can also type “lambda”, “forall”, “exists”, “not”, “and”, “->”.');
    const i = textInput(box, draft, 'the simplified formula');
    symbolRow(box);
    return { get: () => i.value, focus: i };
  },

  'sem-translate'(box, q, draft) {
    el('p', { className: 'prompt' }, box, `Write this as a formula: ${q.sentence}`);
    if (q.note) el('p', { className: 'p-say' }, box, q.note);
    el('p', {}, box, `Use: ${(q.words || wordsForLogic(q.keys)).join(', ')}.`);
    el('p', { className: 'muted' }, box, 'like(x, y) means x likes y. You can also type “forall”, “exists”, “not”, “and”, “or”, “->”.');
    const i = textInput(box, draft, 'your formula');
    symbolRow(box);
    return { get: () => i.value, focus: i };
  },

  'sem-entail'(box, q, draft) {
    el('p', { className: 'prompt' }, box, 'A sentence entails another if the second is true in every situation where the first is.');
    el('p', {}, box, `A: ${q.a[0]}`);
    el('p', {}, box, `B: ${q.b[0]}`);
    let chosen = draft || '';
    const set = el('fieldset', { className: 'p-choices' }, box);
    set.setAttribute('aria-label', 'What follows from what?');
    for (const [value, label] of Object.entries(ENTAILMENTS)) {
      const l = el('label', { className: 'p-check' }, set);
      const i = el('input', { type: 'radio', name: 'entail-' + q.id, checked: chosen === value }, l);
      el('span', {}, l, label);
      i.onchange = () => { chosen = value; };
    }
    return { get: () => chosen };
  },

  'sem-compose'(box, q, draft = {}) {
    const lexicon = q.lexicon || LEXICON;
    const tree = parseBracket(q.tree);
    const r = compose(tree, lexicon);
    el('p', { className: 'prompt' }, box, `Compose the sentence “${composedSentence(q)}”.`);
    el('pre', { className: 'p-tree' }, box, outline(tree));
    const used = Object.entries(lexicon).filter(([word, m]) => sentenceOf(q.tree).split(' ').some(w => w.toLowerCase() === word.toLowerCase()) && m);
    el('h3', {}, box, 'What the words mean');
    for (const [word, m] of used) el('div', { className: 'p-formula' }, box, `⟦${word}⟧ = ${show(parseFormula(m))}`);
    el('h3', {}, box, 'The type of each node');
    el('p', { className: 'muted' }, box, 'From the bottom up. Write e, t, or a pair such as <e,t>.');
    const types = { ...draft.types };
    for (const row of r.rows) {
      const l = el('label', { className: 'p-ur' }, box);
      el('span', {}, l, `${row.label}: “${row.words.replace(/(^| )\d(?= |$)/g, '')}”`);
      textInput(l, types[row.node], `type of ${row.label}`, v => { types[row.node] = v; });
    }
    el('h3', {}, box, 'What the whole sentence means');
    el('p', { className: 'muted' }, box, 'Reduce it as far as you can, for example ∃x[cat(x) ∧ sleep(x)].');
    const i = textInput(box, draft.meaning, 'the meaning of the sentence');
    symbolRow(box);
    return { get: () => ({ types, meaning: i.value }) };
  },
};

// A tree written as an indented list, which stays readable on a phone.
function outline(n, depth = 0) {
  const pad = '   '.repeat(depth);
  if (n.children.length === 1 && n.children[0].word) return `${pad}${n.label}  ${n.children[0].label}\n`;
  if (n.word) return `${pad}${n.label}\n`;
  return `${pad}${n.label}\n` + n.children.map(c => outline(c, depth + 1)).join('');
}

export function widget(box, q, draft) {
  const w = WIDGETS[q.type](box, q, draft ?? undefined);
  return { show: () => {}, ...w };
}
export { showType };
