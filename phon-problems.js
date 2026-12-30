// Practice problems. The data are invented (or everyday English), not taken from any textbook.
// Keys are computed by the engines from the data, except `key` rules, which the tests run against the data.

export const PHON_SKILLS = {
  'symbols': { name: 'IPA symbols', blurb: 'Match a symbol and its description.' },
  'natural-classes': { name: 'Features and natural classes', blurb: 'Which sounds does a set of features pick out?' },
  'distribution': { name: 'Phonemes and allophones', blurb: 'Do two sounds contrast, or are they in complementary distribution?' },
  'rules': { name: 'Writing rules', blurb: 'Derive the surface forms from the underlying ones.' },
  'ordering': { name: 'Rule ordering', blurb: 'The same rules give different forms in a different order.' },
};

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
