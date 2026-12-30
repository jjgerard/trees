# Tree studio

A drawing tool for publication-quality syntax trees. It runs in the browser, needs no account or install, stores nothing on a server, and has no build step.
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

## Marking (the third tab)

Students build the X-bar tree for each sentence of an assignment and press **Check**: wrong nodes turn red, a hint names what
is missing without giving the answer, and each skill the sentence tests (complements, adjuncts, PP attachment and so on, see
`PLAN.md`) is shown as passed or not yet. The sentence's words are locked. Movement is not marked yet.
A skill is **passed** once it is right in 2 different sentences (the teacher can choose 1 to 3) and stays passed; getting it
right on the first try earns a star.

- **Making an assignment.** On **Marking → Make an assignment**, type a sentence, press **Build its tree**, build it on the
  Trees tab (click a word, then a part, to put the part above it) and press **Add to assignment**. A tree drawn or pasted
  any other way can be added too. Add other accepted answers for a sentence the same way, then share a link or a `.json` file.
  Unfinished trees are refused, and a tree that skips a level (NP straight over N) is offered with the level filled in.
  **Edit** changes a listed sentence; to change a downloaded assignment, open it and press **Edit the open assignment**.
  **Import an existing module** takes pasted bracketings, Word, text, LaTeX and assignment files, pictures of drawn trees
  (read by the photo service) or a plain list of sentences. Sound trees are added; the rest wait to be checked.
  Sending a changed assignment again keeps what students have already drawn for unchanged sentences.
- **Results.** **Copy my results** gives a student a short report to send; it comes from their browser, so it is not proof.
  **Clear my record** readies a shared computer for the next person. Marking does not work from a downloaded copy.
- **Practice only.** There are no accounts: progress stays in the student's browser, and the answers travel inside the link
  or file, so it is not suitable for graded work.

The checker is `marking.js` (no dependencies); `npm test` runs its tests.

## Phonology (the fourth tab)

- **Sounds.** The IPA chart with distinctive features after Hayes, *Introductory Phonology*. Find sounds by feature, or pick
  sounds and ask whether they are a natural class. The values were checked against the spreadsheet on Hayes's
  [course page](https://brucehayes.org/120a/).
- **Phonemes.** Paste a data set and compare two sounds: minimal pairs, environments, and whether they look contrastive or allophonic.
- **Rules.** Ordered rules (`A → B / C _ D`, features, `α` variables, `C0`, optional items) with a derivation table and LaTeX export.
- **Syllables.** Syllable trees under a metrical grid, from the onsets you allow and a stress rule with settings
  (fixed position, weight, secondary stress). Download the drawing as SVG. Rules can also apply to syllabified forms.
- **Tone.** A tone melody linked to syllables, drawn on two tiers: direction of linking, spreading, contours, default
  and floating tones, and what happens when two high tones meet. Practice includes drawing the lines yourself.
- **Practice.** Symbol and feature drills, phonemic analysis, rule problems, syllabification, stress, tone and paradigms (propose the underlying forms and the
  rules) on invented data; a skill is passed after 2 problems.
- **📷 Photo** reads IPA data and rules from a photo, after `worker/` is redeployed. Check every symbol.

Intonation is not covered yet (see `PLAN-linguistics.md`).

## Keyboard

Press **?** (or the **Keys** button) for the full list. The main ones: arrows walk the tree; **Tab** / **F1** add a
daughter, **Shift+Tab** / **F2** a mother, **Enter** a sister; **Delete** removes; **R** retypes; **T** triangle;
**A** movement arrow; **Alt+arrows** nudge; **Ctrl+Z** undoes.

## Getting it out

- **SVG, PNG (150–600 dpi), PDF** (via print), in real point sizes.
- **TikZ.** The TikZ tab (and a standalone `.tex` download) writes every position, triangle and arrow out exactly, so what
  you see is what compiles.
- **forest** carries arrows as `\draw` lines on named nodes (forest lays the tree out itself). **qtree** cannot carry arrows.
- **A `.json` file** keeps positions, arrows and styles so you can reopen the tree later.

SVG text is saved as text in the fonts you chose, so it looks right only where those fonts are installed. PNG and PDF are
made on your own computer and are safe to send.

## Running it yourself

Download the repository and open `index.html`, or serve the folder from anything at all. It has no back end and no
dependencies. Your work is saved in your browser only.

## Licence

MIT, see `LICENSE`.
