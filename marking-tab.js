// The Marking tab: a student draws the tree for each sentence of an assignment in the tree editor and checks it;
// a teacher makes assignments out of trees drawn on the Trees tab. Practice mode: the answers are in the assignment.
// It loads only if the browser can import modules (not from file://), and shows its tab only then.
import { mark, SKILLS } from './marking.js?v=2';
import { SAMPLE, toBracket, keyProblems, wordsOf, coverage, readAssignment, packAssignment, unpackAssignment } from './assignment.js?v=2';
import { record, standing, sentenceKey, localStore } from './ledger.js?v=1';

const TS = window.TreeStudio;
const store = localStore({ getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) });
let ledger = null;                       // the student's skill record; loaded before the tab is offered
const STORE = 'trees-studio-mark-v1';
const $ = id => document.getElementById(id);
const el = (tag, attrs, parent, text) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) e[k] = v;
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};

// S = { current: assignment, progress: { [id]: { at, items: [{ draft, done }] } }, making: { title, need, items } }
let S = { current: SAMPLE, progress: {}, making: { title: '', need: 2, items: [] } };
try {
  const saved = JSON.parse(localStorage.getItem(STORE));
  if (saved) S = Object.assign(S, saved);
  S.current = readAssignment(S.current);
} catch (e) { S.current = SAMPLE; }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* full or blocked */ } };

const idOf = a => { let h = 0; for (const c of JSON.stringify(a)) h = (h * 31 + c.charCodeAt(0)) | 0; return String(h); };
const progress = () => (S.progress[idOf(S.current)] ||= { at: 0, items: S.current.items.map(() => ({ draft: null, done: false })) });
const onTab = () => document.body.classList.contains('mark-tab');

// ---------------------------------------------------------------- the editor
let shown = null;                        // the sentence now in the editor, so results do not outlive it

function openItem() {
  const p = progress(), item = S.current.items[p.at], st = p.items[p.at];
  const words = wordsOf(item.keys[0]);
  const want = JSON.stringify([...words].sort());
  TS.editor.open({
    saved: st.draft, words,
    // only the given words, each once; where they are in the tree is the student's business until Check
    allows: trees => {
      const have = [];
      let ok = true;
      const walk = n => { if (n.word) { have.push(n.label); if (n.children.length) ok = false; } else n.children.forEach(walk); };
      trees.forEach(walk);
      return ok && JSON.stringify(have.sort()) === want;
    },
    onSave: doc => { st.draft = doc; save(); },
  });
  shown = item;
}

// ---------------------------------------------------------------- the panel
const tallies = new Map();               // coverage() marks every key, so work it out once per assignment
const covered = a => { if (!tallies.has(a)) tallies.set(a, coverage(a)); return tallies.get(a); };

function renderSkills() {
  const a = S.current, here = covered(a), list = $('mk-skills');
  list.textContent = '';
  let passed = 0, total = 0;
  for (const [id, { name, blurb }] of Object.entries(SKILLS)) {
    const s = standing(ledger, id);
    if (!here[id] && !s.count) continue;
    total++;
    const li = el('li', { title: blurb, className: s.passed ? 'ok' : '' }, list);
    el('span', {}, li, name);
    if (s.passed) { passed++; el('b', {}, li, s.star ? '✓ passed ★' : '✓ passed'); }
    else el('b', {}, li, `${Math.min(s.count, a.need)} of ${a.need}`);
  }
  $('mk-skills-head').textContent = `Your skills: ${passed} of ${total} passed`;
  $('mk-skills-note').textContent = `A skill is passed when it is right in ${a.need === 1 ? 'one sentence' : a.need + ' different sentences'}. A pass is kept. ★ means right first time.`;
}

function render(result, newly = []) {
  const p = progress(), a = S.current, item = a.items[p.at], st = p.items[p.at];
  $('mk-title').textContent = a.title;
  const nav = $('mk-nav'); nav.textContent = '';
  p.items.forEach((s, i) => {
    const b = el('button', { className: (i === p.at ? 'on ' : '') + (s.done ? 'done' : ''), title: a.items[i].sentence }, nav, (i + 1) + (s.done ? ' ✓' : ''));
    b.onclick = () => go(i);
  });
  $('mk-sentence').textContent = item.sentence;
  const done = p.items.filter(s => s.done).length;
  $('mk-count').textContent = done === a.items.length ? `All ${done} sentences done.` : `${done} of ${a.items.length} done.`;
  renderSkills();
  const res = $('mk-result');
  if (result === undefined) { res.hidden = true; return; }
  res.hidden = false; res.textContent = ''; res.className = 'res';
  if (typeof result === 'string') { res.textContent = result; return; }

  res.className = result.complete ? 'res pass' : 'res fail';
  el('b', {}, el('div', {}, res), result.complete ? '✓ Everything is right' : 'Not yet. Red nodes and the notes below show where to look.');
  if (result.complete && ledger.first[sentenceKey(wordsOf(item.keys[0]))]?.complete) el('div', { className: 'badge' }, res, '★ Right first time');
  if (newly.length) el('div', { className: 'badge' }, res, `Skill${newly.length > 1 ? 's' : ''} passed: ${newly.map(id => SKILLS[id].name).join(', ')}`);
  const skills = el('ul', { className: 'skills' }, res);
  for (const [id, { name, blurb }] of Object.entries(SKILLS)) {
    const k = result.skills[id];
    if (k.tested) el('li', { className: k.pass ? 'ok' : 'no', title: blurb }, skills, k.pass ? `✓ ${name}` : `✗ ${name}: not yet`);
  }
  const notes = [];
  for (const n of result.nodes) for (const x of n.reasons) notes.push({ lab: n.label, text: x.message });
  for (const h of result.hints) notes.push({ text: h.message });
  if (notes.length) {
    const ul = el('ul', {}, res);
    for (const note of notes) {
      const li = el('li', {}, ul);
      if (note.lab) el('span', { className: 'lab' }, li, note.lab + ': ');
      li.appendChild(document.createTextNode(note.text));
    }
    el('div', { className: 'muted' }, res, 'Fix it and press Check again. Editing clears the red.');
  } else if (p.at + 1 < a.items.length) {
    el('button', { className: 'strong' }, el('div', { className: 'btns' }, res), 'Next sentence →').onclick = () => go(p.at + 1);
  }
}

function go(i) { progress().at = i; save(); openItem(); render(); }

function check() {
  const p = progress(), item = S.current.items[p.at], st = p.items[p.at];
  const trees = TS.editor.trees();
  if (trees.length !== 1) return render(trees.length ? `There are ${trees.length} separate pieces on the page. Join everything into one tree first.` : 'There is nothing on the page. Press “Start again”.');
  let r;
  try { r = mark(trees[0], item.keys); } catch (e) { return render('Could not read that tree.'); }
  if (!r.wordsMatch) { TS.editor.setMarks(null); return render(`The words should read “${wordsOf(item.keys[0]).join(' ')}”, left to right. Check their order.`); }
  if (r.complete) st.done = true;
  save();
  const newly = record(ledger, wordsOf(item.keys[0]), r, S.current.need);
  store.save(ledger);
  TS.editor.setMarks(new Map(r.nodes.map(n => [n.ref, n.status])));
  render(r, newly);
}

function use(assignment) {
  S.current = assignment; save();
  if (onTab()) { openItem(); render(); }
  TS.toast(`Opened “${assignment.title}”`);
}

// ---------------------------------------------------------------- making an assignment
const fail = lines => { const e = $('mk-error'); e.textContent = lines.join('\n'); e.hidden = !lines.length; };
const making = () => readAssignment({ format: 'trees-assignment', version: 1, title: S.making.title, need: S.making.need, items: S.making.items });

// the one tree drawn on the Trees tab, as a key; null (and says why) if it will not do
function studioKey() {
  const { trees, arrows } = TS.editor.studio();
  if (trees.length !== 1) { fail([trees.length ? 'The Trees tab has several separate pieces. An answer is one tree.' : 'Draw the answer on the Trees tab first.']); return null; }
  if (arrows) { fail(['Movement is not marked yet, so a tree with movement arrows cannot be an answer.']); return null; }
  const key = toBracket(trees[0]);
  const problems = keyProblems(key);
  if (problems.length) { fail(['The checker would mark this tree wrong:', ...problems]); return null; }
  return key;
}

function renderMaking() {
  $('mk-make-title').value = S.making.title;
  const list = $('mk-make-list'); list.textContent = '';
  S.making.items.forEach((it, i) => {
    const li = el('li', {}, list);
    el('span', {}, li, it.sentence + (it.keys.length > 1 ? ` (${it.keys.length} answers)` : ''));
    const row = el('div', { className: 'btns' }, li);
    el('button', { title: 'Also accept the tree now on the Trees tab, for this sentence' }, row, '+ accept another').onclick = () => {
      const key = studioKey();
      if (!key) return;
      const low = k => wordsOf(k).join(' ').toLowerCase();
      if (low(key) !== low(it.keys[0])) return fail([`Its words are not “${wordsOf(it.keys[0]).join(' ')}”.`]);
      if (it.keys.includes(key)) return fail(['That answer is already accepted.']);
      it.keys.push(key); fail([]); save(); renderMaking();
    };
    el('button', {}, row, 'Remove').onclick = () => { S.making.items.splice(i, 1); fail([]); save(); renderMaking(); };
  });
  for (const id of ['mk-download', 'mk-link', 'mk-try']) $(id).disabled = !S.making.items.length;
  $('mk-make-need').value = S.making.need || 2;
  const short = S.making.items.length ? Object.entries(coverage(making())).filter(([, n]) => n < (S.making.need || 2)) : [];
  $('mk-short').hidden = !short.length;
  $('mk-short').textContent = 'Too few sentences for students to pass: ' + short.map(([id, n]) => `${SKILLS[id].name} (${n})`).join(', ') + '.';
}

function wire() {
  $('mk-check').onclick = check;
  $('mk-restart').onclick = () => {
    const st = progress().items[progress().at];
    if (!confirm('Clear your tree for this sentence and start again?')) return;
    st.draft = null; save(); openItem(); render();
  };
  $('mk-open').onclick = () => $('mk-file').click();
  $('mk-file').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 1e6) throw new Error('That file is too big to be an assignment.');
      use(readAssignment(JSON.parse(await f.text())));
    } catch (err) { alert(err instanceof SyntaxError ? 'That file is not an assignment.' : err.message); }
  };
  $('mk-sample').onclick = () => use(SAMPLE);

  $('mk-make-title').oninput = e => { S.making.title = e.target.value; save(); };
  $('mk-make-need').onchange = e => { S.making.need = +e.target.value; save(); renderMaking(); };
  $('mk-add').onclick = () => {
    const key = studioKey();
    if (!key) return;
    S.making.items.push({ sentence: wordsOf(key).join(' '), keys: [key] });
    fail([]); save(); renderMaking();
  };
  $('mk-download').onclick = () => {
    const a = making();
    TS.download(new Blob([JSON.stringify(a, null, 1)], { type: 'application/json' }), (a.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'assignment') + '.json');
  };
  $('mk-link').onclick = async () => {
    const url = location.origin + location.pathname + '#mark=' + await packAssignment(making());
    try { await navigator.clipboard.writeText(url); TS.toast('Link copied'); } catch (e) { prompt('Copy this link:', url); }
  };
  $('mk-try').onclick = () => use(making());
}

// ---------------------------------------------------------------- tabs and links
function show() {
  if (onTab()) {
    if (shown !== S.current.items[progress().at]) { openItem(); render(); }
    renderMaking();
  } else if (shown) { TS.editor.close(); shown = null; }
}
async function fromLink() {
  const m = /^#mark=(.+)$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', '#mark');
  try { use(await unpackAssignment(m[1])); } catch (e) { alert(e.message); }
}

if (TS && TS.editor) {
  ledger = await store.load();
  wire();
  $('tab-mark').hidden = false;
  document.addEventListener('studio-tab', show);
  window.addEventListener('hashchange', fromLink);
  show();
  fromLink();
}
