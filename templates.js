// The four template courses: one per subject, ready to practise or for an instructor to copy and change.
import { wordsOf } from './assignment.js';
import { SAMPLE } from './assignment.js';
import { SYLLABLE_PROBLEMS, STRESS_PROBLEMS, DISTRIBUTION, DERIVATION, PARADIGMS, CLASS_DRILLS, SYMBOL_DRILLS, LINE_PROBLEMS, TONE_PROBLEMS } from './phon-problems.js';
import { TYPE_QUESTIONS, TRUTH_QUESTIONS, LAMBDA_QUESTIONS, COMPOSE_QUESTIONS } from './sem-content.js';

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
  "[CP [C' [C Will_i] [IP [NP [N' [N Pat]]] [I' [I t_i] [VP [V' [V sleep]]]]]]]",
  "[CP [NP_j [N' [N What]]] [C' [C will_i] [IP [NP [N' [N Pat]]] [I' [I t_i] [VP [V' [V see] [NP t_j]]]]]]]",
  "[CP [PP_j [P' [P Where]]] [C' [C will_i] [IP [NP [N' [N Pat]]] [I' [I t_i] [VP [V' [V' [V sleep]] [PP t_j]]]]]]]",
];

export const TEMPLATES = [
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
  course('tpl-semantics', 'semantics', 'Semantics', 'Types, truth in a model, lambda expressions and composition, after Heim and Kratzer.', [
    { title: 'True or false', questions: sem(TRUTH_QUESTIONS, 'sem-truth') },
    { title: 'Semantic types', questions: sem(TYPE_QUESTIONS, 'sem-type') },
    { title: 'Writing meanings', questions: sem(LAMBDA_QUESTIONS, 'sem-lambda') },
    { title: 'Composing sentences', questions: sem(COMPOSE_QUESTIONS, 'sem-compose') },
  ]),
];

