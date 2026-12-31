# LingOnline

A drawing tool for publication-quality syntax trees. It runs in the browser, needs no account or install, stores nothing on a server unless you join an online class, and has no build step.
The one exception is the optional **From a photo** button: the photo is sent through a small proxy to an AI model that reads it, and is not kept.
It counts visits anonymously (how many, and from which country) with a cookie-free analytics script; see `analytics.js`.

**Use it:** https://jjgerard.github.io/trees/

## Making a tree

- **Build it.** The **Parts** shelf holds XP, X′, X⁰, a triangle phrase, words, labels and a row of category chips
  (X, C, T, v, V, D, N, P, A, Adv, or type your own). Drag a piece just under another to hang it there, or just above a
  top node to make it the parent. Drag a node away to pull it off. Drop a category chip on a node to rename it (keeping its
  level). Drag a piece back onto the shelf to put it away. **Nudge** mode makes dragging only slide a node, for fine spacing.
- **Or paste it.** The **{ } LaTeX / text** button shows a text box: paste a labelled bracketing
  (`[S [NP [N Pat]] [VP [V sleeps]]]`) or LaTeX (`\Tree [.S ...]`, qtree or forest) and the tree appears. The box follows
  whatever you do on the drawing, and can be switched between brackets, qtree, forest and TikZ.
- **Edit it.** Double-click to retype a node, collapse a phrase to a triangle, cross text out, add or delete nodes
  (the bar next to the selected node has Delete), and draw **movement arrows** by dragging the green dot on a node onto
  the node it moved to. Several trees can sit on one page.

Labels take `_i`, `^0`, `V'` → V′, `\emph{}`, `\textbf{}`, `\sout{}` and Greek such as `\phi`.
Fonts, sizes, bold/italic and colour are set separately for labels and for words, and any node can override them.
Line width, spacing and arrow styling are adjustable.

- **Or photograph it.** **📷 From a photo** (in the text panel; you can also drop or paste an image) turns a picture of a
  hand-drawn tree into a bracketing. Handwriting gets misread, so check the labels. Undo brings back what was there.

## Glosses (the second tab)

The **Glosses** tab sets out interlinear glossed examples: each word of the example sits over its gloss, with the free translation under.

- **Type it.** Three boxes per example (example, gloss, translation), words separated by spaces. Hyphens and dots stay inside a word;
  `{two words}` gives one gloss item that contains a space. CAPITALS in the gloss (`3SG`, `PST`) become small caps. A different
  number of words in the two lines is flagged in red.
- **Several examples** can be numbered one each, or as one number with a. b. c., or left unnumbered.
- **LaTeX in and out.** The LaTeX box writes **gb4e**, **linguex**, **expex** or a plain **tabular** (no package), and reads
  `\gll … \\ … \\ \trans …` or `\gla … // \glb … //` pasted into it. Export gives SVG, PNG, PDF (via print), a compilable `.tex`, or a `.json` file.
- **📷 Photo** reads glossed examples from a photo or a page of a book. Check every word: handwriting, special characters and the
  word-by-word pairing can all be misread. It uses the same small proxy as the tree photo reader; redeploy `worker/` to turn it on.

## IPA (the third tab)

- **Type IPA** with a symbol keyboard, or read it from a photo.
- **Sound chart** with distinctive features after Hayes, *Introductory Phonology*. Find sounds by feature, or pick sounds
  and ask whether they are a natural class.
- **Syllables** draws syllable trees under a metrical grid, from the onsets you allow and a stress rule with settings.
- **Tone** links a melody to syllables on two tiers. Both drawings download as SVG.

## Teaching (the fourth tab)

Everything here is marked automatically.

- **Template spaces** for Syntax, Phonetics, Phonology and Semantics, open to anyone: X-bar trees; symbols, natural
  classes and transcription; phonemes, ordered rules, paradigms, syllables, stress and tone; truth in a model, extensions, types,
  lambda expressions and reduction, translation into logic, composition, scope and entailment. Phonology also has phoneme and rule workbenches.
- **A skill is passed** once it is right in 2 different questions. Right on the first try earns a star.
- **Make a course.** Weeks of questions: ready-made ones, your own (with **Try it as a student**), or old worksheets
  brought in from Word, text, LaTeX, pictures of trees or earlier assignment files. Publish an online class, or copy a practice link for a week or for all of it.
- **Students** open the link, answer, and press **Send my results**; they paste them into an email or attach a file.
- **Results.** Paste what students sent to get a gradebook, re-marked from their answers, and a CSV.
- **Limits of link courses.** The answers travel inside the link, and results come from the student's browser, so treat
  them as practice or completion credit, not secure assessment. Online classes (switched off until set up, see
  `worker/README.md`) keep the answers on the server, mark there and fill the gradebook by themselves.
- Teaching does not work from a downloaded copy. Movement is marked: students put `t` where something started and draw an
  arrow (or give matching subscripts). Copy theory (struck-out copies) is not marked.

The engines are plain modules with no page code: `marking.js` (trees), `rules.js`, `phonemics.js`, `prosody.js`,
`tone.js`, `semantics.js`, with `questions.js` (every question type) and `course.js`; `npm test` runs their tests.

## Keyboard

Press **?** (or the **Keys** button) for the full list. The main ones: arrows walk the tree; **Tab** / **F1** add a
daughter, **Shift+Tab** / **F2** a mother, **Enter** a sister; **Delete** removes; **R** retypes; **T** triangle;
**A** movement arrow; **Alt+arrows** move a node slightly; **Ctrl+Z** undoes.

## Getting it out

- **SVG, PNG (150–600 dpi), PDF** (via print), in real point sizes.
- **TikZ.** The TikZ tab (and a standalone `.tex` download) writes every position, triangle and arrow out exactly, so what
  you see is what compiles.
- **forest** carries arrows as `\draw` lines on named nodes (forest lays the tree out itself). **qtree** cannot carry arrows.
- **A `.json` file** keeps positions, arrows and styles so you can reopen the tree later.

SVG text is saved as text in the fonts you chose, so it looks right only where those fonts are installed. PNG and PDF are
made on your own computer and are safe to send.

## Running it yourself

Download the repository and open `app.html`, or serve the folder from anything at all. It has no back end and no
dependencies. Your work is saved in your browser only (online classes, if switched on, are the exception).

## Licence

MIT, see `LICENSE`.
