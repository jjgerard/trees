// Questions written for the Introduction to Linguistics course: multiple choice, words to divide, sentences to draw.
// Every answer key here is marked by the computer, so read a question through before changing it.

// c(topic, question, right answer or answers, wrong answers, why it is right)
const c = (topic, prompt, right, wrong, why) => {
  const good = [].concat(right);
  return { type: 'choice', topic, prompt, options: [...good, ...wrong], correct: good.map((x, i) => i), why };
};
const named = (prefix, list) => list.map((q, i) => ({ id: `${prefix}${i + 1}`, ...q }));

export const LANGUAGE = named('in-lang', [
  c('language', 'Which statement is descriptive rather than prescriptive?', 'Many speakers say “me and Sam went home”.', ['You should never end a sentence with a preposition.', '“Ain’t” is not a proper word.', 'Say “fewer”, not “less”, with plural nouns.'], 'It reports what people do, without saying what they ought to do.'),
  c('language', 'You have never heard the sentence “The purple kettle apologised to my left shoe”, but you understand it. Which property of language does this show?', 'Productivity: a limited set of pieces can make endlessly many new messages.', ['Arbitrariness: the form of a word need not resemble its meaning.', 'Displacement: we can talk about things that are not here.', 'Cultural transmission: languages are learned from other people.'], 'You built its meaning from words and rules you already knew.'),
  c('language', 'English says “dog”, French says “chien” and Irish says “madra” for the same animal. What does this show?', 'The link between a word’s form and its meaning is largely arbitrary.', ['Some languages describe dogs more accurately than others.', 'Words are copied from the sounds that things make.', 'All languages are descended from English.'], 'Nothing about the animal decides which sounds name it.'),
  c('language', 'Which of these are true of signed languages such as British Sign Language or American Sign Language?', ['They have their own grammar.', 'Children can acquire them as a first language.', 'They differ from one another.'], ['They are spoken English spelled out on the hands.'], 'Signed languages are full natural languages, independent of the spoken languages around them.'),
  c('language', 'A linguist says that all dialects are rule-governed. What does that mean?', 'Each has consistent patterns that its speakers follow, usually without thinking about it.', ['Each has an official book of rules.', 'Each follows the rules of the standard variety with some mistakes.', 'Speakers of each must be taught the rules at school.'], 'The rules linguists describe are the patterns in what speakers actually do.'),
  c('language', 'Someone is turned down for a flat after the landlord hears their accent on the phone. What is this an example of?', 'Linguistic discrimination', ['A speech impairment', 'Language acquisition', 'Code-switching'], 'People are treated worse because of the way they speak.'),
  c('language', 'What does a linguist rely on when deciding whether a sentence is part of someone’s grammar?', ['Judgments by speakers of that variety.', 'Examples of what speakers actually say or sign.'], ['Whether a style guide approves of it.', 'Whether it sounds educated.'], 'Both speakers’ judgments and recorded usage are evidence about what they know.'),
  c('language', 'Which is the best description of a “standard” variety of a language?', 'A variety given social prestige, often used in schools and government.', ['The oldest form of the language.', 'The only form with a grammar.', 'The form that is logically better than the others.'], 'Its status comes from who uses it and where, not from its structure.'),
]);

export const PHONEME_IDEAS = named('in-phon', [
  c('phoneme-ideas', 'Which pair is a minimal pair in English?', '“bat” and “pat”', ['“bat” and “tab”', '“bat” and “boats”', '“bat” and “spat”'], 'The two words differ in exactly one sound, in the same place, and mean different things.'),
  c('phoneme-ideas', 'In a language, [p] and [pʰ] never appear in the same environment, and swapping them never changes what a word means. What are they most likely to be?', 'Allophones of one phoneme', ['Two separate phonemes', 'Two different letters', 'Two words'], 'Sounds in complementary distribution that are phonetically alike are usually one phoneme.'),
  c('phoneme-ideas', 'What is a phoneme?', 'A unit of sound that can tell one word from another in a particular language.', ['Any sound a human can make.', 'A letter of the alphabet.', 'The smallest unit that has a meaning.'], 'The smallest unit with a meaning is the morpheme.'),
]);

export const WORD_FORMATION = named('in-morph', [
  c('morphology', 'Which of these endings are inflectional in English?', ['The -s in “two cats”', 'The -ed in “she walked”', 'The -er in “taller”'], ['The -er in “teacher”'], '“teach-er” makes a new word, a noun from a verb. The others give a grammatical form of the same word.'),
  c('morphology', '“Toothbrush” is made from “tooth” and “brush”. What is this process called?', 'Compounding', ['Clipping', 'Affixation', 'Borrowing'], 'A compound joins two words into one.'),
  c('morphology', 'What is a morpheme?', 'The smallest unit that carries meaning or grammatical function.', ['A syllable.', 'Any sound that can change a word’s meaning.', 'A whole word.'], '“cats” has two: “cat” and the plural -s.'),
  c('morphology', 'Why is “unlockable” ambiguous?', 'Its morphemes can be grouped in two ways: “able to be unlocked” or “not able to be locked”.', ['It can be pronounced in two ways.', '“lock” has two unrelated meanings.', 'It is spelled irregularly.'], '[[un-lock]-able] and [un-[lock-able]] mean different things.'),
]);

const root = 'root', der = 'derivational', infl = 'inflectional';
const w = (word, split, kinds, also) => ({ type: 'morphemes', word, parts: split.split('-'), kinds, also: also || [] });
export const WORDS_TO_DIVIDE = named('in-word', [
  w('cats', 'cat-s', [root, infl]),
  w('walked', 'walk-ed', [root, infl]),
  w('teacher', 'teach-er', [root, der]),
  w('rewrite', 're-write', [der, root]),
  w('taller', 'tall-er', [root, infl]),
  w('unbreakable', 'un-break-able', [der, root, der]),
  w('elephant', 'elephant', [root]),
  w('players', 'play-er-s', [root, der, infl]),
  w('reopened', 're-open-ed', [der, root, infl]),
  w('disagreement', 'dis-agree-ment', [der, root, der]),
  w('helpfulness', 'help-ful-ness', [root, der, der]),
  w('unhappiness', 'un-happy-ness', [der, root, der], ['un-happi-ness']),
]);

export const CONSTITUENTS = named('in-const', [
  c('constituents', 'In “The dog chased the cat”, which of these is a constituent?', '“the cat”', ['“dog chased”', '“chased the”', '“the dog chased the”'], '“the cat” can be replaced by “it” or moved: “It was the cat that the dog chased.”'),
  c('constituents', '“Kim read [the long book about whales], and so did Pat.” What can we test by replacing words with a single word like “it” or “did so”?', 'Whether those words form a constituent', ['Whether the sentence is true', 'Whether the words are spelled correctly', 'Whether the sentence is polite'], 'Only a group that acts as a unit can be replaced by one word.'),
  c('constituents', '“Under the bed, the cat slept.” Moving “under the bed” to the front is evidence that it is…', 'a constituent', ['a sentence', 'a single word', 'a morpheme'], 'Words that move together form a unit.'),
  c('constituents', 'Which can answer the question “Where did Sam put the keys?” on its own, showing that it is a constituent?', '“On the table”', ['“Put on”', '“Keys on the”', '“Sam put”'], 'A fragment answer is normally a constituent.'),
  c('constituents', '“I saw the man with the telescope” has two meanings. What causes this?', '“with the telescope” can attach to the seeing or to the man.', ['“saw” is spelled like a tool.', '“man” can mean any person.', 'The sentence has no verb.'], 'Two structures for one string of words give two meanings.'),
]);

export const MEANING = named('in-mean', [
  c('meaning', '“Rex is a poodle.” Which sentence does it entail?', 'Rex is a dog.', ['Rex is friendly.', 'Rex is not a terrier’s friend.', 'Every dog is a poodle.'], 'If the first is true, the second cannot be false.'),
  c('meaning', 'What is the relation between “Ann is older than Bo” and “Bo is younger than Ann”?', 'Each entails the other (they are synonymous).', ['They contradict each other.', 'The first entails the second, but not the other way round.', 'Neither says anything about the other.'], 'They are true in exactly the same situations.'),
  c('meaning', 'Which pair is contradictory?', '“The door is open.” / “The door is not open.”', ['“The door is open.” / “The window is shut.”', '“Some cats sleep.” / “Some cats do not sleep.”', '“Kim sang.” / “Kim sang loudly.”'], 'Exactly one of the two can be true. “Some cats sleep” and “some cats do not” can both be true.'),
  c('meaning', '“Every student passed.” Which sentences must also be true, if there is at least one student?', ['Some student passed.', 'No student failed to pass.'], ['Only students passed.', 'Every passer is a student.'], 'The sentence says nothing about people who are not students.'),
  c('meaning', '“Visiting relatives can be boring.” Why does this have two meanings?', 'It has two structures: the relatives visit, or someone visits them.', ['“boring” can also mean drilling a hole, which is the only source.', '“can” means a tin.', 'It does not: it has one meaning.'], 'This is structural ambiguity.'),
  c('meaning', '“I went to the bank.” The two meanings of “bank” make this an example of…', 'lexical ambiguity', ['structural ambiguity', 'synonymy', 'contradiction'], 'The ambiguity comes from one word, not from how the words are grouped.'),
  c('meaning', '“Kim sang loudly.” Which sentence does it entail?', 'Kim sang.', ['Kim sang well.', 'Someone heard Kim.', 'Kim always sings loudly.'], 'You cannot sing loudly without singing.'),
]);

export const PRAGMATICS = named('in-prag', [
  c('pragmatics', 'A: “Did you like the film?” B: “The seats were comfortable.” What does B most likely imply?', 'B did not much like the film.', ['The film was about seats.', 'B did not see the film.', 'B loved the film.'], 'B avoids the question with a weak point of praise: an implicature.'),
  c('pragmatics', '“Some of the students passed.” A listener usually concludes that not all of them did. What is this conclusion?', 'An implicature: it can be cancelled by adding “in fact, all of them did”.', ['An entailment: it cannot be cancelled.', 'A presupposition of “some”.', 'A contradiction.'], 'Adding “in fact, all of them did” makes sense, so “not all” is not part of what the sentence says.'),
  c('pragmatics', '“Sam has stopped smoking.” What does this presuppose?', 'Sam used to smoke.', ['Sam will start again.', 'Smoking is bad.', 'Sam has never smoked.'], 'It is taken for granted whether you affirm the sentence or deny it.'),
  c('pragmatics', 'Which test picks out a presupposition?', 'It survives when the sentence is negated or turned into a question.', ['It disappears when the sentence is negated.', 'It can only be true in questions.', 'It is always stated out loud.'], '“Has Sam stopped smoking?” still takes it that Sam smoked.'),
  c('pragmatics', 'At dinner someone asks, “Can you pass the salt?” What are they most likely doing?', 'Making a request', ['Testing your strength', 'Asking only about your abilities', 'Making a promise'], 'The form is a question but the act is a request: an indirect speech act.'),
  c('pragmatics', 'Which of these performs the act of promising?', '“I promise I’ll be there.”', ['“She promised she’d be there.”', '“Do you promise?”', '“Promises are often broken.”'], 'Saying it, in the right circumstances, is doing it.'),
  c('pragmatics', 'Asked where Lee is, someone who knows Lee is in the library says only “Somewhere in town.” Which expectation of cooperative conversation are they not meeting?', 'Give as much information as is needed (quantity)', ['Do not say what is false (quality)', 'Be polite to strangers', 'Speak in full sentences'], 'What they say is true and relevant, but less than they could usefully say.'),
  c('pragmatics', 'Which words get their reference from who is speaking, where and when?', ['“I”', '“here”', '“tomorrow”'], ['“oxygen”'], 'These are deictic expressions.'),
  c('pragmatics', '“It’s cold in here,” said to someone standing by an open window, can be meant as a request to close it. What does understanding this depend on?', 'The context and the speaker’s likely intention', ['The dictionary meaning of “cold” alone', 'The number of syllables', 'The word order of a question'], 'Pragmatics studies how context adds to what words mean.'),
  c('pragmatics', '“The king of France is bald.” France has no king. What has gone wrong?', 'A presupposition, that there is a king of France, is not satisfied.', ['The sentence is ungrammatical.', 'An implicature has been cancelled.', 'The verb is in the wrong tense.'], '“The king of France” takes it for granted that there is one.'),
]);

export const VARIATION = named('in-var', [
  c('variation', 'One speaker says “I’m going to the shops” formally and “I’m gonna go to the shops” with friends. What is this an example of?', 'Style-shifting: one person’s speech varying with the situation', ['A sound change that is complete', 'A speech error', 'Two different languages'], 'Everyone adjusts how they speak to who they are with.'),
  c('variation', 'What is code-switching?', 'Moving between two languages or varieties within a conversation.', ['Forgetting a language.', 'Writing a language in a secret alphabet.', 'Replacing every word with a synonym.'], 'It is skilled and rule-governed, not a sign of knowing neither language well.'),
  c('variation', 'Which of these can change over the history of a language?', ['Its sounds', 'Its word meanings', 'Its sentence structure'], ['Nothing: only slang changes'], 'Every part of a language can change.'),
  c('variation', 'English “knight” was once pronounced with a [k] at the start. What happened?', 'A sound was lost, and the spelling kept it.', ['The spelling added a letter for decoration only.', 'The word was borrowed from a signed language.', 'A vowel was added.'], 'Spelling often records an older pronunciation.'),
  c('variation', 'Words in two languages with related meanings that come from the same ancestor word are called…', 'cognates', ['loanwords', 'homophones', 'allophones'], 'English “night” and German “Nacht” are cognates.'),
  c('variation', 'Which of these is part of language reclamation?', ['Running immersion classes for children.', 'Recording speakers and using archived recordings.', 'Using the language in daily life at home.'], ['Discouraging parents from speaking it to their children.'], 'Reclamation means a community bringing its language back into use, on its own terms.'),
  c('variation', 'Why have many Indigenous languages in places such as Canada and Australia lost speakers?', 'Colonial policies, including schools that punished children for speaking them.', ['The languages were too simple to survive.', 'Their speakers never had a grammar.', 'Languages wear out after a fixed number of years.'], 'The causes are social and political, not anything about the languages.'),
  c('variation', 'What decides whether two ways of speaking are called two “languages” or two “dialects”?', 'Often social and political history as much as how well speakers understand each other.', ['Only the number of speakers.', 'Whether one of them has no rules.', 'Only the alphabet each uses.'], 'There is no purely linguistic line between them.'),
]);

export const SOUND_CHANGE = [{ id: 'in-change', type: 'derivation', ordering: false, title: 'A sound change',
  note: 'An invented language. The first form of each pair is how the word used to be said; the second is how it is said now. Write the rule for the change.',
  data: [['ata', 'ada'], ['lupo', 'lubo'], ['miki', 'miɡi'], ['pata', 'pada'], ['kopta', 'kopta'], ['tanu', 'tanu']] }];

export const ACQUISITION = named('in-acq', [
  c('acquisition', 'Which usually comes first in a child’s development?', 'Babbling', ['First words', 'Two-word combinations', 'Long sentences with several clauses'], 'Babbling typically begins around six months, before first words at about a year.'),
  c('acquisition', 'A child who used to say “went” starts saying “goed”. What does this most likely show?', 'The child has worked out a rule for the past tense and is applying it widely.', ['The child is forgetting English.', 'The child is copying adults who say “goed”.', 'The child cannot hear the difference.'], 'Adults do not say “goed”, so the child built it. This is over-regularisation.'),
  c('acquisition', 'What happens with deaf infants who are exposed to a signed language from birth?', 'They babble with their hands and reach milestones on a similar timetable to hearing children.', ['They do not acquire language until they learn to speak.', 'They skip babbling and begin with sentences.', 'They can only learn single signs.'], 'Language development does not depend on speech.'),
  c('acquisition', 'Very young infants can often tell apart speech sounds that adults around them cannot. What happens by about their first birthday?', 'They become tuned to the contrasts that matter in the languages they hear.', ['They lose the ability to hear speech.', 'They hear every contrast in every language better.', 'Nothing changes until school.'], 'Perception narrows towards the surrounding languages.'),
  c('acquisition', 'Which of these often affect how an adult learns a second language?', ['The languages they already know', 'How much they hear and use the new language', 'Their motivation and circumstances'], ['Whether they are left-handed'], 'Adults can learn languages well; outcomes vary with experience and circumstances.'),
  c('acquisition', 'In a lexical decision task, people usually recognise common words faster than rare ones. What is this called?', 'The frequency effect', ['The critical period', 'Code-switching', 'Transfer'], 'Words met often are accessed more quickly.'),
  c('acquisition', 'After a stroke, a person understands speech fairly well but speaks slowly, with effort, in short phrases. Which is this most like?', 'Broca’s (non-fluent) aphasia', ['Wernicke’s (fluent) aphasia', 'A foreign accent learned on purpose', 'Ordinary tiredness'], 'Non-fluent aphasia is classically associated with damage towards the front of the left hemisphere.'),
  c('acquisition', 'A speaker means to say “darn barn” and says “barn darn”. What can errors like this tell researchers?', 'That speech is planned ahead, in units such as individual sounds.', ['That the speaker does not know the words.', 'That words are stored as whole sentences.', 'That planning happens only after speaking.'], 'A sound from a later word has turned up early, so it was already planned.'),
]);

const NP = n => `[NP [N' [N ${n}]]]`, DP = (d, n) => `[DP [D' [D ${d}] ${NP(n)}]]`;
export const PHRASE_SENTENCES = [
  [`[TP ${DP('the', 'dog')} [T' [T can] [VP [V' [V bark]]]]]`],
  [`[TP ${NP('Kim')} [T' [T will] [VP [V' [V read] ${NP('books')}]]]]`],
  [`[TP ${DP('the', 'cat')} [T' [T can] [VP [V' [V' [V sleep]] [PP [P' [P on] ${DP('the', 'bed')}]]]]]]`],
  [`[TP ${NP('Kim')} [T' [T will] [VP [V' [V like] ${DP('the', 'dog')}]]]]`],
  // two meanings, so two right trees: the seeing is in the park, or the cat is
  [`[TP ${NP('Pat')} [T' [T can] [VP [V' [V' [V see] ${DP('the', 'cat')}] [PP [P' [P in] ${DP('the', 'park')}]]]]]]`,
    `[TP ${NP('Pat')} [T' [T can] [VP [V' [V see] [DP [D' [D the] [NP [N' [N' [N cat]] [PP [P' [P in] ${DP('the', 'park')}]]]]]]]]]]`],
];
export const CLAUSE_SENTENCES = [
  [`[TP ${NP('Pat')} [T' [T can] [VP [V' [V say] [CP [C' [C that] [TP ${NP('Kim')} [T' [T will] [VP [V' [V sleep]]]]]]]]]]]`],
  [`[TP ${DP('the', 'dog')} [T' [T will] [VP [V' [V think] [CP [C' [C that] [TP ${NP('Pat')} [T' [T can] [VP [V' [V swim]]]]]]]]]]]`],
  [`[CP [C' [C Can_i] [TP ${NP('Kim')} [T' [T t_i] [VP [V' [V swim]]]]]]]`],
  [`[CP [C' [C Will_i] [TP ${NP('Kim')} [T' [T t_i] [VP [V' [V see] ${DP('the', 'cat')}]]]]]]`],
  [`[CP [NP_j [N' [N What]]] [C' [C can_i] [TP ${NP('Kim')} [T' [T t_i] [VP [V' [V read] [NP t_j]]]]]]]`],
];
