# Plan: from tree drawing to a linguistics tool

Add phonetics, phonology and semantics to the existing syntax tools. Core skills come from the chapter structure of
Bruce Hayes, *Introductory Phonology* (2009; "Hayes" below) and Heim & Kratzer, *Semantics in Generative Grammar*
(1998; "H&K"). Chapter numbers should be checked against the copies being taught from.

## Principles (carried over from `PLAN.md`)

- Each area is both a **tool** (draw, transcribe, derive, export) and **practice** (pass/fail per skill, in the same ledger).
- Checking is rule-based and deterministic. No model output ever decides pass or fail.
- Runs in the browser with no build step. Each engine is a pure ES module with `node --test` tests, like `marking.js`.
- Data sets and exercises are our own or openly licensed. Nothing is copied from either book.

## Skills

### Phonetics (Hayes ch. 1)

| Skill | Student does | Checked by |
|---|---|---|
| Place, manner, voicing | Describe a symbol; find the symbol for a description | IPA table |
| Vowels | Height, backness, rounding, tenseness | IPA table |
| Transcription | Transcribe a word | Teacher's list of accepted transcriptions |

### Phonology (Hayes)

| Skill | Ch. | Student does | Checked by |
|---|---|---|---|
| Contrast and distribution | 2 | Find minimal pairs, list environments, decide phoneme or allophone | Computed from the data set |
| Phonemes and allophones | 2-3 | Choose the basic allophone, write the rule | Rule run over the data |
| Features and natural classes | 4 | Give the features that pick out a set of sounds, and the reverse | Feature table |
| Paradigms and morphemes | 5 | Segment forms, list allomorphs | Key |
| Alternations and underlying forms | 6, 8 | Propose underlying forms and rules | Derivation must give every surface form |
| Rule ordering | 6-7 | Order rules, fill in a derivation table | Rule engine |
| Productivity, morphology and syntax conditioning | 9-10 | Predict new forms; say what conditions a rule | Key |
| History and abstractness | 11-12 | Compare analyses | Teacher (not auto-marked) |
| Syllables | 13 | Draw syllable structure | Sonority and onset rules, per language |
| Stress | 14 | Draw metrical grids and feet | Stress parameters |
| Tone and intonation | 15 | Draw autosegmental association lines | Association conventions |

### Semantics (H&K)

| Skill | Ch. | Student does | Checked by |
|---|---|---|---|
| Sets, functions, truth conditions | 1 | Evaluate a sentence in a small model | Model evaluator |
| Lambda notation and types | 2 | Write denotations, reduce lambda terms, give types | Type checker, beta reduction |
| Function Application | 2-3 | Compute a denotation at each node of a tree | Composition engine |
| Predicate Modification, *the* | 4 | Modifiers and definite descriptions, with presupposition | Composition engine |
| Variables and Predicate Abstraction | 5 | Relative clauses, traces, assignment functions | Composition engine |
| Quantifiers | 6-7 | Generalized quantifiers; quantifiers in object position | Composition engine |
| Scope and Quantifier Raising | 7-8 | Draw the LF for each reading | LF compared with key; truth checked in a model |
| Binding and ellipsis | 9-10 | Bound or referential pronouns, strict and sloppy readings | Indices checked against key |
| E-type anaphora, intensionality | 11-12 | Later extension | Not planned in detail |

Two answers can be logically equivalent but written differently. Renamed variables and beta reduction are easy to
accept; full equivalence is not decidable in general, so test the answer on a set of small models and say so in the feedback.

## Build order

| Phase | What | Done when |
|---|---|---|
| 0. Shell | Tab registry instead of hard-coded tabs; skill lists and ledger grouped by area; one assignment format with item types. | Existing Trees, Glosses and Marking behave as before; old assignments and progress still load. |
| 1. Phonetics | Clickable IPA chart, feature table (`features.js`), IPA font and keyboard, symbol drills. | Every chart symbol has a full feature bundle; natural-class search works. |
| 2. Phonemic analysis | Data-set viewer, minimal pairs, environments, allophone problems. | A student can solve and pass a phonemic analysis problem. |
| 3. Rules and derivations | `rules.js`: `A → B / C __ D` with features, ordering, derivation tables, LaTeX export. | Underlying forms plus ordered rules reproduce a data set. |
| 4. Semantics core | `lambda.js` (parser, types, reduction) and `compose.js` (FA, PM, lexicon), shown on the trees already drawn. | Clicking a node shows its type and denotation. |
| 5. Movement and binding | Arrows and indices reach the engines (also finishes marking skill 11); Predicate Abstraction, QR, assignment functions. | A two-quantifier sentence yields both readings. |
| 6. Prosody | Syllable trees, metrical grids, autosegmental diagrams. | Each can be drawn, exported and checked. |
| 7. Generators | Phonology problems from invented rule systems; semantics items from a small grammar and lexicon. | Every generated key passes its own engine. |
| 8. Audio (optional) | Record, waveform and spectrogram in the browser; nothing uploaded. | Vowel formants are visible on a student's own recording. |

Accounts and classes (phase 6 of `PLAN.md`) can follow any phase and would then cover all areas.

## Where the build is

Phonology came first. Phases 1-3 are on the **Phonology** tab (`features.js`, `phonemics.js`, `rules.js`, `phon-tab.js`), with photo
reading of IPA and rules (needs the worker redeployed). The shared shell of phase 0 was not built: the tab has its own skill record.
Not yet done: transcription items, teacher-made phonology assignments, prosody (phase 6).

## Alignment with a course using Hayes (checked December 2026)

Hayes's [Linguistics 120A page](https://brucehayes.org/120a/) has the feature spreadsheet (`features.js` now matches it on
every sound they share) but not the week-by-week schedule. The order below is from Kie Zuraw's
[Winter 2024 syllabus](https://kiezuraw.com/courses/00_syllabus_Ling120A_W2024.pdf) for the same course, which uses the book.

| Week | Topic | Chapter | On the Phonology tab |
|---|---|---|---|
| 1 | Alternations driven by rules | 6 | Yes: paradigm problems |
| 2-3 | Features and natural classes | 4 | Yes |
| 3-4 | Phonemes and allophones | 2-3 | Partly: two sounds at a time; little of ch. 3 |
| 4-5 | Rule interaction | 7 | Yes: two ordering problems |
| 5 | Morphophonemic analysis, productivity | 8-9 | Partly: underlying forms from paradigms; nothing on productivity |
| 6 | Morphology and syntax | 10 | No |
| 7 | Syllables | 13 | Yes: syllable trees and syllabification problems; no phonotactic analysis |
| 8 | Stress and syllable weight | 14 | Partly: grids and stress-rule problems; no feet, no stress shift |
| 9 | Tone and intonation | 15 | Partly: tone association and drawing lines; no intonation or tone rules |
| 10 | Abstractness, language change | 11-12 | No (not for auto-marking) |

That course grades 50 skills as proficient (one correct answer) or advanced; this tab has 10, passed after 2 problems.
Its project also asks for a recording and a Praat TextGrid (phase 8).

**Next, in course order:** productivity (ch. 9), morphology and syntax domains (ch. 10), intonation (ch. 15).

## Decisions needed

1. **Audience.** Practice for students of a particular course, or a general research tool? This plan assumes students first.
2. **Phonology or semantics first.** Recommended: phonology (phases 1-3), since the feature table is self-contained and
   the problems are easy to check. Semantics first (phases 4-5) makes more of the existing tree editor.
3. **Feature system.** Recommended: follow Hayes's features, so answers match the course.
4. **Name.** "Tree studio" no longer describes it once phase 1 ships.
