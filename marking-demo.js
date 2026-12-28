// A small panel to try out marking in the tree editor, skill by skill.
// It loads only if the browser can import modules (not from file://), and shows its button only then.
import { mark, SKILLS } from './marking.js?v=2';

const TS = window.TreeStudio && window.TreeStudio.marking;
const btn = document.getElementById('btn-mark-demo');

const SENTENCES = [
  { text: 'Pat will sleep', words: ['Pat', 'will', 'sleep'],
    key: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V sleep]]]]]",
    flawed: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V sleep]]]]" },
  { text: 'Pat will see dogs', words: ['Pat', 'will', 'see', 'dogs'],
    key: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V see] [NP [N' [N dogs]]]]]]]",
    flawed: "[IP [NP [N Pat]] [I' [I will] [VP [V' [V see] [NP [N' [N dogs]]]]]]]" },
  { text: 'Pat will see dogs in parks', words: ['Pat', 'will', 'see', 'dogs', 'in', 'parks'],
    key: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V' [V see] [NP [N' [N dogs]]]] [PP [P' [P in] [NP [N' [N parks]]]]]]]]]",
    flawed: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V see] [NP [N' [N' [N dogs]] [PP [P in] [NP [N' [N parks]]]]]]]]]]" },
  { text: 'Pat will see the dogs', words: ['Pat', 'will', 'see', 'the', 'dogs'],
    key: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V see] [DP [D' [D the] [NP [N' [N dogs]]]]]]]]]",
    flawed: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V see] [NP [Det the] [N' [N dogs]]]]]]]" },
  { text: 'Pat will think that dogs can swim', words: ['Pat', 'will', 'think', 'that', 'dogs', 'can', 'swim'],
    key: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V think] [CP [C' [C that] [IP [NP [N' [N dogs]]] [I' [I can] [VP [V' [V swim]]]]]]]]]]]",
    flawed: "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V think] [IP [C that] [IP [NP [N' [N dogs]]] [I' [I can] [VP [V' [V swim]]]]]]]]]]" },
];

if (TS && btn) {
  btn.hidden = false;
  let panel = null, cur = SENTENCES[0], attempts = 0;

  const el = (tag, attrs, parent, text) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) e[k] = v;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  };

  const build = () => {
    panel = el('div', { id: 'mark-demo', role: 'dialog', ariaLabel: 'Marking demo' }, document.body);
    el('button', { className: 'x', title: 'Close', ariaLabel: 'Close' }, panel, '×').onclick = () => { panel.hidden = true; TS.setMarks(null); };
    const mn = el('button', { className: 'mn', title: 'Shrink or grow this box', ariaLabel: 'Shrink or grow' }, panel, '▾');
    const setMin = on => { panel.classList.toggle('min', on); mn.textContent = on ? '▴' : '▾'; };
    mn.onclick = () => setMin(!panel.classList.contains('min'));
    const narrow = () => window.matchMedia('(max-width: 900px)').matches;
    el('h3', {}, panel, 'Marking demo');
    el('div', { className: 'sub' }, panel, 'Build the tree, then Check. Movement is not marked yet.');
    const sel = el('select', {}, panel);
    SENTENCES.forEach((s, i) => el('option', { value: i }, sel, s.text));
    const sent = el('div', { className: 'sent' }, panel, cur.text);
    const row = el('div', { className: 'row' }, panel);
    const start = el('button', {}, row, 'Start: just the words');
    const flawed = el('button', {}, row, 'Load a flawed attempt');
    const row2 = el('div', { className: 'row act' }, panel);
    const check = el('button', { className: 'go' }, row2, 'Check');
    const answer = el('button', {}, row2, 'Show a correct tree');
    const res = el('div', { className: 'res' }, panel);
    res.hidden = true;

    const reset = () => { res.hidden = true; TS.setMarks(null); };
    sel.onchange = () => { cur = SENTENCES[+sel.value]; sent.textContent = cur.text; attempts = 0; reset(); };
    // on a phone the box shrinks out of the way once the tree is on the page, and grows again to show the result
    start.onclick = () => { reset(); TS.startWords(cur.words); if (narrow()) setMin(true); };
    flawed.onclick = () => { reset(); TS.loadBracket(cur.flawed); if (narrow()) setMin(true); };
    answer.onclick = () => { reset(); TS.loadBracket(cur.key); if (narrow()) setMin(true); };

    check.onclick = () => {
      res.hidden = false; res.className = 'res'; res.textContent = '';
      if (narrow()) setMin(false);
      const trees = TS.trees();
      if (!trees.length) { res.textContent = 'Nothing on the page yet. Press “Start: just the words”.'; return; }
      if (trees.length > 1) { res.textContent = `There are ${trees.length} separate pieces on the page. Join everything into one tree first.`; return; }
      let r;
      try { r = mark(trees[0], cur.key); } catch (e) { res.textContent = 'Could not read that tree.'; return; }
      if (!r.wordsMatch) { res.textContent = `The words in your tree are not “${cur.text}”. Keep the words as given.`; TS.setMarks(null); return; }
      attempts++;
      const m = new Map();
      for (const n of r.nodes) m.set(n.ref, n.status);
      TS.setMarks(m);
      res.className = r.complete ? 'res pass' : 'res fail';
      el('b', {}, el('div', {}, res), r.complete ? '✓ Everything is right' : 'Not yet. Red nodes and the notes below show where to look.');

      const skills = el('ul', { className: 'skills' }, res);
      for (const [id, { name }] of Object.entries(SKILLS)) {
        const k = r.skills[id];
        if (!k.tested) continue;                             // this sentence does not test it, or there is nothing to judge yet
        el('li', { className: k.pass ? 'ok' : 'no' }, skills, k.pass ? `✓ ${name}` : `✗ ${name}: not yet`);
      }

      const notes = [];
      for (const n of r.nodes) for (const x of n.reasons) notes.push({ lab: n.label, text: x.message });
      for (const h of r.hints) notes.push({ text: h.message });
      if (notes.length) {
        const ul = el('ul', {}, res);
        for (const note of notes) {
          const li = el('li', {}, ul);
          if (note.lab) el('span', { className: 'lab' }, li, note.lab + ': ');
          li.appendChild(document.createTextNode(note.text));
        }
        el('div', { className: 'sub' }, res, 'Fix it and press Check again. Editing clears the red.');
      }
      el('div', { className: 'sub' }, res, `Check ${attempts}`);
    };
  };

  btn.addEventListener('click', () => {
    if (!panel) build(); else { panel.hidden = !panel.hidden; if (panel.hidden) TS.setMarks(null); }
  });
}
