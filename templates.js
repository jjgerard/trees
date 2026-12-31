// The template courses: an introduction and one per subject, ready to practise or for an instructor to copy and change.
import * as intro from './intro-content.js';
import { wordsOf } from './assignment.js';
import { SAMPLE } from './assignment.js';
import { SYLLABLE_PROBLEMS, STRESS_PROBLEMS, DISTRIBUTION, DERIVATION, PARADIGMS, CLASS_DRILLS, SYMBOL_DRILLS, LINE_PROBLEMS, TONE_PROBLEMS } from './phon-problems.js';
import { TYPE_QUESTIONS, TRUTH_QUESTIONS, LAMBDA_QUESTIONS, COMPOSE_QUESTIONS, MORE_TRUTH_QUESTIONS, MORE_TYPE_QUESTIONS, MORE_LAMBDA_QUESTIONS,
  DENOTATION_QUESTIONS, REDUCE_QUESTIONS, TRANSLATE_QUESTIONS, SCOPE_QUESTIONS, ENTAIL_QUESTIONS, MORE_COMPOSE_QUESTIONS, GAP_COMPOSE_QUESTIONS } from './sem-content.js';

const tree = (key, i) => ({ id: 'x' + i, type: 'tree', sentence: SAMPLE.items.find(it => it.keys[0] === key)?.sentence || wordsOf(key).join(' '), keys: [key] });
const symbols = SYMBOL_DRILLS.map((s, i) => ({ id: 'sym' + i, type: 'symbol', sound: s }));
const classes = CLASS_DRILLS.map(d => ({ id: d.id, type: 'class', spec: d.spec }));
const words = [['cat', ['kæt']], ['ship', ['ʃɪp']], ['thing', ['θɪŋ']], ['this', ['ðɪs']], ['judge', ['d͡ʒʌd͡ʒ']], ['cheese', ['t͡ʃiz', 't͡ʃiːz']],
  ['sing', ['sɪŋ']], ['book', ['bʊk']], ['yes', ['jɛs', 'jes']], ['measure', ['mɛʒəɹ', 'mɛʒə', 'meʒə']], ['thumb', ['θʌm']], ['push', ['pʊʃ']]]
  .map(([word, accepted], i) => ({ id: 'tr' + i, type: 'transcribe', word, accepted }));
const sem = (list, type) => list.map(q => ({ ...q, type }));
const of = (list, type, extra = () => ({})) => list.map(p => ({ ...p, type, ...extra(p) }));


const course = (id, subject, title, about, weeks) => ({ format: 'trees-course', version: 1, id, subject, title, about, need: 2, template: true, weeks: weeks.map((w, i) => ({ id: `${id}-w${i + 1}`, ...w })) });

const sample = SAMPLE.items.map((it, i) => tree(it.keys[0], i));

// t is where something started; the matching subscript says what (drawn as an arrow on the page)
const MOVEMENT = [
  "[CP [C' [C Will_i] [TP [NP [N' [N Pat]]] [T' [T t_i] [VP [V' [V sleep]]]]]]]",
  "[CP [NP_j [N' [N What]]] [C' [C will_i] [TP [NP [N' [N Pat]]] [T' [T t_i] [VP [V' [V see] [NP t_j]]]]]]]",
  "[CP [PP_j [P' [P Where]]] [C' [C will_i] [TP [NP [N' [N Pat]]] [T' [T t_i] [VP [V' [V' [V sleep]] [PP t_j]]]]]]]",
];

const syntaxQ = sample.concat(MOVEMENT.map((key, i) => tree(key, SAMPLE.items.length + i)));
const drawn = (list, prefix) => list.map((keys, i) => ({ id: prefix + i, type: 'tree', sentence: wordsOf(keys[0]).join(' ').replace(/ t_\w/g, ''), keys }));
const phrases = drawn(intro.PHRASE_SENTENCES, 'in-np'), clauses = drawn(intro.CLAUSE_SENTENCES, 'in-cp');
const dist = of(DISTRIBUTION, 'distribution');

export const TEMPLATES = [
  course('tpl-intro', 'general', 'Introduction to Linguistics', '12 weeks, from sounds to meaning to how language is learned. The chapter numbers are from Essentials of Linguistics, 2nd edition, which is free online.', [
    { title: 'Language and linguists (chapters 1–2)', questions: intro.LANGUAGE },
    { title: 'The sounds of speech (chapter 3)', questions: symbols },
    { title: 'Transcription and natural classes (chapter 3)', questions: [...words, ...classes] },
    { title: 'Phonemes and allophones (chapter 4)', questions: [...intro.PHONEME_IDEAS, ...dist] },
    { title: 'Phonological rules and syllables (chapter 4)', questions: [...of(DERIVATION, 'derivation', p => ({ ordering: p.skill === 'ordering' })), ...of(SYLLABLE_PROBLEMS.slice(0, 3), 'syllable')] },
    { title: 'Morphology (chapter 5)', questions: [...intro.WORD_FORMATION, ...intro.WORDS_TO_DIVIDE, ...of(PARADIGMS.slice(0, 2), 'paradigm')] },
    { title: 'Syntax: phrases (chapter 6)', questions: [...intro.CONSTITUENTS, ...syntaxQ.slice(0, 4), ...phrases] },
    { title: 'Syntax: clauses and movement (chapter 6)', questions: [sample[4], sample[7], ...clauses.slice(0, 2), ...syntaxQ.slice(SAMPLE.items.length), ...clauses.slice(2)] },
    { title: 'Meaning and truth (chapter 7)', questions: [...intro.MEANING, ...sem(TRUTH_QUESTIONS, 'sem-truth')] },
    { title: 'Pragmatics (chapter 8)', questions: intro.PRAGMATICS },
    { title: 'Variation, change and reclaiming languages (chapters 9, 10, 14)', questions: [...intro.VARIATION, ...intro.SOUND_CHANGE] },
    { title: 'Learning and processing language (chapters 11–13)', questions: intro.ACQUISITION },
  ]),
  course('tpl-syntax', 'syntax', 'Syntax', 'Build X-bar trees: phrases, complements, adjuncts, clauses.', [
    { title: 'Simple sentences', questions: [sample[0], sample[1], sample[5]] },
    { title: 'Noun phrases and prepositions', questions: [sample[2], sample[3], sample[6]] },
    { title: 'Sentences inside sentences', questions: [sample[4], sample[7]] },
    { title: 'Movement', questions: MOVEMENT.map((key, i) => tree(key, SAMPLE.items.length + i)) },
  ]),
  course('tpl-phonetics', 'phonetics', 'Phonetics', 'IPA symbols, natural classes and transcription.', [
    { title: 'Symbols', questions: symbols.slice(0, 8) },
    { title: 'More symbols', questions: symbols.slice(8) },
    { title: 'Transcribing English', questions: words },
    { title: 'Natural classes', questions: classes },
  ]),
  course('tpl-phonology', 'phonology', 'Phonology', 'Phonemes, rules, underlying forms, syllables, stress and tone.', [
    { title: 'Phonemes and allophones', questions: of(DISTRIBUTION, 'distribution') },
    { title: 'Rules and ordering', questions: of(DERIVATION, 'derivation', p => ({ ordering: p.skill === 'ordering' })) },
    { title: 'Underlying forms', questions: of(PARADIGMS, 'paradigm') },
    { title: 'Syllables and stress', questions: [...of(SYLLABLE_PROBLEMS, 'syllable'), ...of(STRESS_PROBLEMS, 'stress')] },
    { title: 'Tone', questions: [...of(LINE_PROBLEMS, 'lines'), ...of(TONE_PROBLEMS, 'tone')] },
  ]),
  course('tpl-semantics', 'semantics', 'Semantics', 'Truth, types, lambda expressions, composition, scope and entailment, after Heim and Kratzer.', [
    { title: 'True or false', questions: sem([...TRUTH_QUESTIONS, ...MORE_TRUTH_QUESTIONS], 'sem-truth') },
    { title: 'Properties and sets', questions: sem(DENOTATION_QUESTIONS, 'sem-denotation') },
    { title: 'Semantic types', questions: sem([...TYPE_QUESTIONS, ...MORE_TYPE_QUESTIONS], 'sem-type') },
    { title: 'Writing meanings', questions: sem([...LAMBDA_QUESTIONS, ...MORE_LAMBDA_QUESTIONS], 'sem-lambda') },
    { title: 'Simplifying', questions: sem(REDUCE_QUESTIONS, 'sem-reduce') },
    { title: 'From English to logic', questions: sem(TRANSLATE_QUESTIONS, 'sem-translate') },
    { title: 'Composing sentences', questions: sem([...COMPOSE_QUESTIONS.slice(0, 2), COMPOSE_QUESTIONS[3], ...MORE_COMPOSE_QUESTIONS.slice(0, 1)], 'sem-compose') },
    { title: 'Modifiers', questions: sem([COMPOSE_QUESTIONS[2], ...MORE_COMPOSE_QUESTIONS.slice(1)], 'sem-compose') },
    { title: 'Relative clauses and raised quantifiers', questions: sem([COMPOSE_QUESTIONS[4], ...GAP_COMPOSE_QUESTIONS], 'sem-compose') },
    { title: 'Scope', questions: sem(SCOPE_QUESTIONS, 'sem-translate') },
    { title: 'Entailment', questions: sem(ENTAIL_QUESTIONS, 'sem-entail') },
  ]),
];

