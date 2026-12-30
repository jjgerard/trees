// Practice problems. The data are invented (or everyday English), not taken from any textbook.
// Keys are computed by the engines from the data, except `key` rules, which the tests run against the data.

export const PHON_SKILLS = {
  'symbols': { name: 'IPA symbols', blurb: 'Match a symbol and its description.' },
  'natural-classes': { name: 'Features and natural classes', blurb: 'Which sounds does a set of features pick out?' },
  'distribution': { name: 'Phonemes and allophones', blurb: 'Do two sounds contrast, or are they in complementary distribution?' },
  'rules': { name: 'Writing rules', blurb: 'Derive the surface forms from the underlying ones.' },
  'ordering': { name: 'Rule ordering', blurb: 'The same rules give different forms in a different order.' },
  'paradigms': { name: 'Underlying forms', blurb: 'Work out one underlying form for each morpheme from a paradigm, and the rules that give every form.' },
  'syllables': { name: 'Syllabification', blurb: 'Divide words into syllables by the onsets a language allows.' },
  'stress': { name: 'Stress rules', blurb: 'Find the rule that puts stress where the data have it.' },
  'association': { name: 'Association lines', blurb: 'Link a tone melody to syllables by the principles of a language.' },
  'tone': { name: 'Tone patterns', blurb: 'Work out how a language links tones to syllables.' },
};

export const SYLLABLE_PROBLEMS = [
  { id: 'y1', skill: 'syllables', title: 'Syllables 1: English', onsets: 'english',
    note: 'Give each following vowel the longest onset that English allows at the start of a word.',
    words: ['ɛkstɹə', 'ætləs', 'kənstɹʌkt', 'sɪŋəɹ'] },
  { id: 'y2', skill: 'syllables', title: 'Syllables 2: one consonant in the onset', onsets: 'simple',
    note: 'In this language no syllable begins with more than one consonant.',
    words: ['patra', 'alsta', 'kapi', 'ompla'] },
  { id: 'y3', skill: 'syllables', title: 'Syllables 3: rising sonority', onsets: 'rising',
    note: 'An onset may have two consonants if sonority rises steeply: a stop or fricative, then a liquid or glide.',
    words: ['asta', 'apla', 'arpa', 'akwi', 'oskra'] },
];

// Stress problems: the data carry the stress marks; any setting that gives them all is right.
export const STRESS_PROBLEMS = [
  { id: 't1', skill: 'stress', title: 'Stress 1', onsets: 'rising',
    data: ['paˈtaka', 'ˈmina', 'ˈsolu', 'kamiˈtalo', 'taˈkonsi', 'ˈpantu'],
    key: { rule: 'penult' } },
  { id: 't2', skill: 'stress', title: 'Stress 2', onsets: 'rising',
    data: ['taˈmanta', 'ˈtamata', 'peˈkoːsi', 'saˈlimana', 'ˈkanu', 'ˈpatika'],
    key: { rule: 'latin' } },
  { id: 't3', skill: 'stress', title: 'Stress 3', onsets: 'rising',
    data: ['tiˈpaːku', 'ˈmaːtilo', 'ˈlomika', 'kusaˈtoːmi', 'paˈnaːkiːru', 'ˈtapun'],
    key: { rule: 'heavy', heavyFrom: 'left', otherwise: 'first', codaHeavy: false } },
  { id: 't4', skill: 'stress', title: 'Stress 4', onsets: 'rising',
    data: ['ˈpata', 'ˈmikoˌla', 'ˈsatuˌlimo', 'ˈkonaˌpetiˌsu', 'ˈlamoˌrikaˌnu'],
    key: { rule: 'initial', secondary: 'after' } },
];

export const DISTRIBUTION = [
  { id: 'd1', title: 'Language A: [s] and [ʃ]', a: 's', b: 'ʃ',
    data: "sapa 'stone'\nʃiko 'river'\nsotu 'bird'\npaʃi 'hand'\nmasu 'salt'\nʃimo 'night'\nnesa 'water'\nkoʃi 'leaf'\nasa 'sun'" },
  { id: 'd2', title: 'Language B: [t] and [d]', a: 't', b: 'd',
    data: "tama 'eye'\ndama 'ear'\npito 'fire'\npido 'smoke'\nkati 'dog'\nodu 'path'\nlata 'cup'" },
  { id: 'd3', title: 'Language C: [d] and [ð]', a: 'd', b: 'ð',
    data: "dolu 'moon'\naða 'mother'\ndena 'tooth'\nkiðo 'house'\nmando 'fish'\nuðe 'rain'\nlinda 'road'\npoðu 'egg'" },
  { id: 'd4', title: 'Language D: [n] and [ŋ]', a: 'n', b: 'ŋ',
    data: "nala 'seed'\naŋka 'boat'\nmuni 'sand'\nloŋɡo 'drum'\npana 'net'\nsiŋku 'bone'\nnoti 'star'\ntaŋɡa 'rope'" },
];

export const DERIVATION = [
  { id: 'r1', skill: 'rules', title: 'Nasals before stops',
    note: 'The prefix /in-/ changes before some consonants.',
    data: [['in+pa', 'impa'], ['in+bu', 'imbu'], ['in+ta', 'inta'], ['in+do', 'indo'], ['in+ko', 'iŋko'], ['in+ɡi', 'iŋɡi'], ['in+a', 'ina']],
    key: 'n -> [αlabial, βcoronal, γdorsal] / _ + [-continuant, -nasal, αlabial, βcoronal, γdorsal]' },
  { id: 'r2', skill: 'rules', title: 'Between vowels',
    note: 'Voiced stops are different between vowels.',
    data: [['ada', 'aða'], ['abi', 'aβi'], ['oɡu', 'oɣu'], ['da', 'da'], ['anda', 'anda'], ['bado', 'baðo']],
    key: '[+voice, -continuant, -sonorant] -> [+continuant, +delayed release, -strident] / V _ V' },
  { id: 'o1', skill: 'ordering', title: 'The English plural',
    note: 'The underlying suffix is /z/. Write two rules and put them in the right order.',
    data: [['kæt+z', 'kæts'], ['dɔɡ+z', 'dɔɡz'], ['bʌs+z', 'bʌsɪz'], ['bʌz+z', 'bʌzɪz'], ['kʌp+z', 'kʌps'], ['bi+z', 'biz'], ['dɪʃ+z', 'dɪʃɪz']],
    key: '∅ -> ɪ / [+strident, +coronal] + _ [+strident, +coronal]\nz -> [-voice] / [-voice] + _' },
  { id: 'o2', skill: 'ordering', title: 'Long vowels',
    note: 'An invented language. Two rules: what happens to vowels, and what happens at the end of a word.',
    data: [['tad', 'taːt'], ['tat', 'tat'], ['sib', 'siːp'], ['sip', 'sip'], ['muɡ', 'muːk'], ['muk', 'muk'], ['tada', 'taːda']],
    key: 'V -> [+long] / _ [+voice, -sonorant]\n[-sonorant] -> [-voice] / _ #' },
];

// `columns` are [meaning, is there a suffix?]; each row is [gloss, ...surface forms]. `key` is one analysis that works.
export const PARADIGMS = [
  { id: 'p1', skill: 'paradigms', title: 'Paradigm 1: two kinds of final stop',
    hint: 'Some stems look the same on their own but differ before the suffix. Which form tells you more?',
    columns: [['singular', false], ['plural', true]],
    rows: [['wheel', 'lup', 'luba'], ['nest', 'lup', 'lupa'], ['horn', 'tak', 'taɡa'], ['reed', 'tak', 'taka'], ['boat', 'rit', 'rida'], ['moon', 'mon', 'mona']],
    key: { stems: ['lub', 'lup', 'taɡ', 'tak', 'rid', 'mon'], affixes: ['', 'a'], rules: '[-sonorant] -> [-voice] / _ #' } },
  { id: 'p2', skill: 'paradigms', title: 'Paradigm 2: the consonant that comes and goes',
    hint: 'Can you predict the consonant from the bare form? If not, it has to be part of the underlying form.',
    columns: [['verb', false], ['passive', true]],
    rows: [['wash', 'awi', 'awitu'], ['tie', 'awi', 'awiku'], ['carry', 'sola', 'solamu'], ['count', 'pero', 'perosu'], ['see', 'keno', 'kenou']],
    key: { stems: ['awit', 'awik', 'solam', 'peros', 'keno'], affixes: ['', 'u'], rules: 'C -> ∅ / _ #' } },
  { id: 'p3', skill: 'paradigms', title: 'Paradigm 3: nasals and stops',
    hint: 'Compare the nasal in the two columns, and ask which stems have more to them than the singular shows.',
    columns: [['singular', false], ['plural', true]],
    rows: [['song', 'siŋ', 'siŋɡa'], ['ant', 'san', 'sana'], ['drum', 'lam', 'lamba'], ['hill', 'tan', 'tanda'], ['jar', 'pam', 'pama']],
    key: { stems: ['sinɡ', 'san', 'lamb', 'tand', 'pam'], affixes: ['', 'a'], rules: 'n -> ŋ / _ [-syllabic, +dorsal]\n[+voice, -sonorant] -> ∅ / [+nasal] _ #' } },
  { id: 'p4', skill: 'paradigms', title: 'Paradigm 4: a suffix with two shapes',
    hint: 'The suffix has one underlying form. Look at the vowel before it.',
    columns: [['noun', false], ['my …', true]],
    rows: [['house', 'mit', 'mitni'], ['dog', 'sek', 'sekni'], ['path', 'pon', 'ponnu'], ['eye', 'tuk', 'tuknu'], ['hand', 'lin', 'linni'], ['seed', 'som', 'somnu']],
    key: { stems: ['mit', 'sek', 'pon', 'tuk', 'lin', 'som'], affixes: ['', 'ni'], rules: 'i -> [+back, +round] / [+syllabic, +back] C0 _' } },
];

// sounds used by the symbol and natural-class drills
export const DRILL_INVENTORY = ['p', 'b', 't', 'd', 'k', 'ɡ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h', 't͡ʃ', 'd͡ʒ', 'm', 'n', 'ŋ', 'l', 'ɹ', 'j', 'w',
  'i', 'ɪ', 'e', 'ɛ', 'æ', 'ɑ', 'ɔ', 'o', 'ʊ', 'u', 'ʌ', 'ə'];

export const CLASS_DRILLS = [
  { id: 'c1', spec: [['+', 'nasal']] },
  { id: 'c2', spec: [['-', 'sonorant'], ['+', 'labial']] },
  { id: 'c3', spec: [['+', 'strident'], ['+', 'voice']] },
  { id: 'c4', spec: [['+', 'high'], ['+', 'syllabic']] },
  { id: 'c5', spec: [['-', 'continuant'], ['-', 'sonorant'], ['-', 'voice']] },
  { id: 'c6', spec: [['+', 'round'], ['+', 'syllabic']] },
];

export const SYMBOL_DRILLS = ['ʃ', 'ð', 'ŋ', 't͡ʃ', 'ʒ', 'θ', 'ʔ', 'ɹ', 'ɣ', 'ɲ', 'ɪ', 'ʊ', 'ɛ', 'æ', 'ʌ', 'ø'];

// Draw the lines: the principles are stated, the student links the tones.
export const LINE_PROBLEMS = [
  { id: 'l1', skill: 'association', title: 'Lines 1: more syllables than tones', word: 'mataka', melody: 'H L', config: {},
    note: 'Link one to one from the left. A syllable left over shares the last tone.' },
  { id: 'l2', skill: 'association', title: 'Lines 2: more tones than syllables', word: 'mata', melody: 'L H L', config: {},
    note: 'Link one to one from the left. A tone left over joins the last syllable.' },
  { id: 'l3', skill: 'association', title: 'Lines 3: from the right', word: 'pamitaku', melody: 'L H', config: { direction: 'left' },
    note: 'Link one to one from the right, going left. Syllables left over share the last tone linked.' },
  { id: 'l4', skill: 'association', title: 'Lines 4: a default tone', word: 'sonami', melody: 'H', config: { extraSyllables: 'default' },
    note: 'Link one to one from the left. No spreading: a syllable with no tone is pronounced low, but has no line.' },
];

// Find the principles: each word has its underlying melody and its surface tones (á high, à low, â falling, ǎ rising).
export const TONE_PROBLEMS = [
  { id: 'n1', skill: 'tone', title: 'Tone 1',
    data: [['mata', 'H', 'mátá'], ['ma', 'H L', 'mâ'], ['mata', 'H L', 'mátà'], ['mataka', 'H L', 'mátàkà'], ['ma', 'L H', 'mǎ'], ['mataka', 'L H', 'màtáká']],
    key: {} },
  { id: 'n2', skill: 'tone', title: 'Tone 2',
    data: [['su', 'H L', 'sû'], ['suli', 'H L', 'súlì'], ['sulimo', 'H L', 'súlímò'], ['sulimo', 'L H', 'sùlìmó'], ['suli', 'L H', 'sùlí']],
    key: { direction: 'left' } },
  { id: 'n3', skill: 'tone', title: 'Tone 3',
    data: [['pa', 'H L', 'pá'], ['pataka', 'H', 'pátàkà'], ['pataka', 'L H', 'pàtákà'], ['pata', 'H L', 'pátà'], ['po', 'L H', 'pò']],
    key: { extraTones: 'drop', extraSyllables: 'default' } },
  { id: 'n4', skill: 'tone', title: 'Tone 4: two words’ tones meet',
    data: [['bona', 'H + H', 'bónà'], ['bonaki', 'H + H', 'bónàkì'], ['bona', 'L + H', 'bòná'], ['bona', 'H + L', 'bónà'], ['bonaki', 'L + H', 'bònákí']],
    key: { adjacent: 'lower' } },
];
