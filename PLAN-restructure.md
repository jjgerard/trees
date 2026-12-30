# Plan: from three tabs to an LMS for linguistics

## The shape

```
Tools (free, no account)          Teaching
├─ Trees                          ├─ My courses (student and instructor views)
├─ Glosses                        └─ Template spaces
└─ IPA                               ├─ Syntax
                                     ├─ Phonetics
                                     ├─ Phonology
                                     └─ Semantics
```

- **Tools** make things: a tree, a gloss, a transcription. Nothing is marked there.
- **A template space** is one subject: its question types, its skills, and a ready-made course an instructor can copy
  and change. Anyone can work through a template for practice.
- **A course** is an instructor's copy, made of weeks. A week holds questions of any subject.
- **Marking** is no longer a tab. It is what happens to every question.

Where today's pieces go:

| Today | Becomes |
|---|---|
| Trees, Glosses | Unchanged tools |
| Phonology: Sounds, IPA keyboard, photo of IPA | IPA tool |
| Phonology: syllable and tone diagrams | IPA tool (they draw things, like Trees) |
| Phonology: phoneme analysis, rules | Workbench inside the Phonology space |
| Phonology: Practice | Questions in the Phonetics and Phonology spaces |
| Marking: sentences and skills | Syntax space |
| Marking: "Make an assignment" and import | Course builder, for every subject |

## One question format

Everything a student answers has the same parts, so there is one question screen, one record and one gradebook:

`{ type, prompt, data the student sees, answer key, skills }`, plus for each type an editor, a checker and feedback.

| Space | Question types that can be marked automatically | State |
|---|---|---|
| Syntax | Build a tree, with movement | Built |
| Phonetics | Symbol and description; natural class | Built |
| | Transcribe a word (against the instructor's accepted answers) | New |
| Phonology | Phonemes and allophones; rules; paradigms; syllables; stress; tone | Built |
| Semantics | Types; truth in a small model; function application on a tree | New: needs `lambda.js` and `compose.js` |
| | Predicate abstraction, quantifiers, scope | New, after movement is marked |

Some things cannot be marked by rule (discussing an analysis, ch. 11-12 of Hayes). Leave them out rather than guess.

## Accounts: what this needs from the other chat

`worker/accounts.js` (on `main`, switched off) has sign-in, licences and one class code per instructor.

| Now | Needed | Why |
|---|---|---|
| `classes`: one per instructor | A `courses` table, many per instructor | Two modules, or the same module next year |
| `members`: `user_id` is the primary key, so one instructor per student | `enrolments (course, user, role)` | Students take several modules |
| Joining depends on the photo licence | Enrolment separate from licence; the licence caps seats and photos | A lapsed licence must not remove a course or its marks |
| Nothing about work is stored | `assignments`, `questions` (key kept apart), `attempts` | Gradebook and hand-in |

New routes: courses (create, copy, join), assignments (read and write by instructor), `POST /attempts` (marks on the
server and stores the result), gradebook (grid and CSV).

The checkers are already plain modules with no page code, so the Worker can run them. One thing to fix first: they
import each other as `./features.js?v=1`, which the Worker's bundler is unlikely to accept.

**Ownership, to avoid two chats editing the same files:** the accounts chat owns `worker/` and `account.js`; this work
owns the engines, the pages and the question format. The schema above is the agreement between them.

**Also on that side:** a new front page (branch `claude/gracious-ride-p3n52r`, not yet published) moves the studio to
`app.html`. It should be published or dropped before the restructure starts, and it needs new wording for these areas.

## Where it stands

| Phase | State |
|---|---|
| 0. Join up | `main` merged. Start again fixed. Not yet published; the new front page is still unpublished |
| 1. New navigation | Done. Old links and saved work carry over |
| 2. One question format | Done: 15 question types, four template courses |
| 3. Courses | Built, switched off (`COURSES`): publish, join, server marking. Needs setting up (`worker/README.md`) |
| 4. Instructor | Done: builder, import, preview, gradebook, CSV |
| 5. Student | Done: classes, due dates, progress, feedback, hand-in |
| 6. Semantics | Done: types, truth, lambda expressions, composition (including predicate abstraction) |
| Movement | Done: traces and arrows are marked. Struck-out copies are not |
| Later | Transcription audio, sign-in from a university LMS (LTI) |

Checked by scripted walkthroughs as an instructor and a student (desktop and phone), not yet by real people.
Decisions taken: courses are free; completion credit per skill, not percentages.

## What the walkthrough problems turn into

| Problem | Fixed in |
|---|---|
| Start again does nothing | 0 |
| No courses or weeks; import merges everything | 2 (weeks), 4 (import by week) |
| A new link replaces the last assignment | 2 |
| Phonology has no instructor side, name or hand-in | 2, 3 |
| Report shows "not yet" with no count | 2 |
| Phonology homework read as a tree sentence | 4: ask which subject when importing |
| Category X by default gives "X0" | 2: the question screen says what is wrong |
| Instructions off screen on a phone | 2 |

## Rules to settle before marks count

- **Guessing.** Stress and tone questions are answered from menus, and tries are unlimited. For marks, limit tries or
  make later tries count for less.
- **Where marking happens.** Practice can be marked in the browser. Anything recorded is marked on the server.
- **Personal data.** Storing names, work and marks is a bigger step than storing a subscription. It needs a revised
  `privacy.html`, a way to delete a course's data, and probably the university's approval before students use it.

## Decisions needed

1. **Who pays for courses?** Recommended: tools and template practice stay free; running a course needs the instructor
   licence; students pay nothing.
2. **Practice or grades?** Recommended: completion credit per skill (as now), not percentage marks.
3. **Phonology tools.** Recommended: split as in the table above. The alternative is to keep them all in the Phonology space.
