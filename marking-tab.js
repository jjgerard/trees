// The Marking tab: a student draws the tree for each sentence of an assignment in the tree editor and checks it;
// a teacher makes assignments out of trees drawn on the Trees tab. Practice mode: the answers are in the assignment.
// It loads only if the browser can import modules (not from file://), and shows its tab only then.
import { mark, SKILLS } from './marking.js?v=4';
import { SAMPLE, toBracket, keyProblems, wordsOf, coverage, plainText, withoutFullStop, completeKey,
  readAssignment, packAssignment, unpackAssignment, MAX_ITEMS } from './assignment.js?v=5';
import { findTrees, findSentences, assess, readDocx } from './importer.js?v=1';
import { record, standing, sentenceKey, report, emptyLedger, localStore } from './ledger.js?v=3';

const TS = window.TreeStudio;
const LEDGER = 'trees-studio-ledger-v1';
const store = localStore({ getItem: k => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) }, LEDGER);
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

// S = { current: assignment, at: { [assignment id]: sentence number }, work: { [sentence]: { draft, done } },
//       making: { title, need, items, editing, removed }, name }
// Work is filed by sentence, not by assignment, so a changed assignment sent again keeps what the student has done.
// `done` is the answers the sentence was right against: if the teacher changes them, it needs checking again.
let S = { current: SAMPLE, at: {}, work: {}, making: { title: '', need: 2, items: [] } };
try {
  const saved = JSON.parse(localStorage.getItem(STORE));
  if (saved) S = Object.assign(S, saved);
  S.current = readAssignment(S.current);
} catch (e) { S.current = SAMPLE; }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* full or blocked */ } };

const idOf = a => { let h = 0; for (const c of JSON.stringify(a)) h = (h * 31 + c.charCodeAt(0)) | 0; return String(h); };
const at = () => Math.min(S.at[idOf(S.current)] || 0, S.current.items.length - 1);
const workKey = item => wordsOf(item.keys[0]).join(' ');          // as typed: the editor holds the words to this exactly
const work = item => (S.work[workKey(item)] ||= { draft: null, done: null });
const isDone = item => S.work[workKey(item)]?.done === JSON.stringify(item.keys);
const doneCount = () => S.current.items.filter(isDone).length;
const onTab = () => document.body.classList.contains('mark-tab');

// ---------------------------------------------------------------- the editor
let shown = null;                        // the sentence now in the editor, so results do not outlive it

let inEditor = 'null';                   // the draft the editor holds, to notice when another tab has a newer one

function openItem() {
  const item = S.current.items[at()], st = work(item);
  inEditor = JSON.stringify(st.draft);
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
    onSave: doc => { work(item).draft = doc; inEditor = JSON.stringify(doc); save(); },     // looked up afresh: see sync()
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
  const a = S.current, here = at(), item = a.items[here];
  $('mk-title').textContent = a.title;
  const nav = $('mk-nav'); nav.textContent = '';
  a.items.forEach((it, i) => {
    const done = isDone(it);
    const b = el('button', { className: (i === here ? 'on ' : '') + (done ? 'done' : ''), title: it.sentence }, nav, (i + 1) + (done ? ' ✓' : ''));
    b.onclick = () => go(i);
  });
  $('mk-sentence').textContent = item.sentence;
  const done = doneCount();
  $('mk-count').textContent = done === a.items.length ? `All ${done} sentences done.` : `${done} of ${a.items.length} done.`;
  renderSkills();
  const res = $('mk-result');
  floating(result);
  $('mk-report').hidden = true;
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
  } else if (here + 1 < a.items.length) {
    el('button', { className: 'strong' }, el('div', { className: 'btns' }, res), 'Next sentence →').onclick = () => go(here + 1);
  }
}

// On a phone the panel is far below the drawing, so a Check button and a one-line verdict float on the drawing itself.
function floating(result) {
  const say = $('mk-float-say');
  say.textContent = result === undefined ? '' : typeof result === 'string' ? result
    : result.complete ? '✓ Everything is right'
    : [...result.nodes.flatMap(n => n.reasons), ...result.hints][0]?.message || 'Not yet. See the notes below.';
  say.hidden = !say.textContent;
  $('mk-float-next').hidden = !(result && result.complete && at() + 1 < S.current.items.length);
}

function shownSkills() {
  const here = covered(S.current);
  return Object.keys(SKILLS).filter(id => here[id] || standing(ledger, id).count);
}

function copyResults() {
  const box = $('mk-report');
  box.value = report(ledger, {
    name: $('mk-name').value.trim(), title: S.current.title, done: doneCount(), total: S.current.items.length,
    skills: shownSkills(), date: new Date().toLocaleDateString(),
  });
  box.hidden = false;
  box.select();
  navigator.clipboard?.writeText(box.value).then(() => TS.toast('Copied. Paste it into an email to your teacher.'), () => TS.toast('Select the text and copy it'));
}

function newStudent() {
  if (!confirm('Clear every skill and every tree on the Marking tab, on this computer? Do this when someone else is about to use it. It cannot be undone.')) return;
  ledger = emptyLedger(); store.save(ledger);
  S.work = {}; S.at = {}; S.name = ''; $('mk-name').value = ''; save();
  shown = null; openItem(); render();
}

function go(i) { S.at[idOf(S.current)] = i; save(); openItem(); render(); }

function check() {
  const item = S.current.items[at()];
  const trees = TS.editor.trees();
  if (trees.length !== 1) return render(trees.length ? `There are ${trees.length} separate pieces on the page. Join everything into one tree first.` : 'There is nothing on the page. Press “Start again”.');
  let r;
  try { r = mark(trees[0], item.keys); } catch (e) { return render('Could not read that tree.'); }
  if (!r.wordsMatch) { TS.editor.setMarks(null); return render(`The words should read “${plainText(wordsOf(item.keys[0]).join(' '))}”, left to right. Check their order.`); }
  if (r.complete) work(item).done = JSON.stringify(item.keys);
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

const EXAMPLE = "[IP [NP [N' [N Kim]]] [I' [I will] [VP [V' [V sleep]]]]]";

// Takes the one tree drawn on the Trees tab and hands it to `accept` as a key, or says why it will not do.
function studioKey(accept) {
  const { trees, arrows, badText } = TS.editor.studio();
  if (badText) return fail(['The text box on the Trees tab has a mistake in it, so the drawing there is not what you typed. Fix the text first.']);
  if (!trees.length) return fail(['There is no tree on the Trees tab yet. Type a sentence above to start one.']);
  if (trees.length > 1) return fail(['The Trees tab has several separate pieces. Join them into one tree first.']);
  if (trees[0].word) return fail(['The Trees tab holds only words. Build the tree over them first.']);
  if (arrows) return fail(['Movement is not marked yet, so a tree with movement arrows cannot be an answer.']);
  const drawn = withoutFullStop(trees[0]);
  const full = completeKey(drawn);
  const use = tree => {
    const key = toBracket(tree);
    const problems = keyProblems(key);
    if (problems.length) return fail(['This tree cannot be an answer yet:', ...problems, '', 'An answer is in X-bar form, for example', EXAMPLE]);
    fail([]); accept(key);
  };
  if (!full.added.length || keyProblems(toBracket(full.tree)).length) return use(drawn);
  fail(['Your tree skips a level:', ...[...new Set(full.added)].map(x => '• ' + x), 'A student who draws it in full would be marked wrong.']);
  const row = el('div', { className: 'btns' }, $('mk-error'));
  el('button', { className: 'strong' }, row, 'Add the missing levels').onclick = () => use(full.tree);
  el('button', {}, row, 'Use my tree as it is').onclick = () => use(drawn);
}

const lower = key => wordsOf(key).join(' ').toLowerCase();

function addSentence() {
  studioKey(key => {
    // "Edit" on a listed sentence replaces it; other accepted answers stay if the words are still the same
    const answering = TS.editor.answering();
    const old = answering ? S.making.items[S.making.editing ?? -1] : null;
    if (old) {
      const item = { sentence: plainText(wordsOf(key).join(' ')), keys: [key] };
      if (lower(old.keys[0]) === lower(key)) item.keys.push(...old.keys.slice(1).filter(k => k !== key));
      S.making.items[S.making.editing] = item;
    } else if (file(key) === 'full') return fail([`An assignment holds ${MAX_ITEMS} sentences. Download this one and start another.`]);
    if (answering && S.making.inboxAt) drop(S.making.inboxAt);          // an imported one, now dealt with
    S.making.editing = S.making.inboxAt = null;
    TS.editor.endAnswer();
    save(); renderMaking();
    TS.toast(old ? 'Sentence saved' : 'Added to the assignment');
  });
}

// Puts a key in the assignment: a second tree over the same words is another accepted answer.
function file(key) {
  const same = S.making.items.find(it => lower(it.keys[0]) === lower(key));
  if (same) {
    if (same.keys.includes(key) || same.keys.length >= 8) return 'same';
    same.keys.push(key);
    return 'another';
  }
  if (S.making.items.length >= MAX_ITEMS) return 'full';
  S.making.items.push({ sentence: plainText(wordsOf(key).join(' ')), keys: [key] });
  return 'new';
}

// ---------------------------------------------------------------- importing an existing module
// Sound trees go straight in. Everything else waits in S.making.inbox until the teacher has looked at it.
const inbox = () => (S.making.inbox ||= []);
const drop = id => { S.making.inbox = inbox().filter(e => e.id !== id); };
const wait = entry => { if (inbox().length < 200) inbox().push({ id: (S.making.nextId = (S.making.nextId || 0) + 1), ...entry }); };
const tally = () => ({ added: 0, another: 0, same: 0, waiting: inbox().length, notes: [] });

// One bracketing (or LaTeX tree). `from` is set for a picture: those are never trusted without a look.
function importTree(source, movement, count, from) {
  const { trees, error } = TS.editor.parse(source);
  const short = from || source.replace(/\s+/g, ' ').slice(0, 60);
  if (error || trees.length !== 1 || trees[0].word) return wait({ sentence: short, why: error || 'This could not be read as one tree.' });
  const a = assess(trees[0], { movement });
  const sentence = plainText(wordsOf(a.key).join(' ')) || short;
  if (from) return wait({ sentence, key: a.full || a.key, picture: true, why: `Read from ${from}. Open it and check it against your original.` + (a.status === 'problem' ? ' ' + a.why : '') });
  if (a.status !== 'ready') return wait({ sentence, key: a.key, full: a.full, why: a.why });
  const filed = file(a.key);
  if (filed === 'full') return wait({ sentence, key: a.key, why: `The assignment is full (${MAX_ITEMS} sentences).` });
  count[filed === 'new' ? 'added' : filed]++;
}

function importText(text, count) {
  const { trees, broken } = findTrees(text);
  for (const t of trees) importTree(t.source, t.movement, count);
  for (const line of broken) wait({ sentence: line, why: 'A bracket is never closed. Fix it in your file and import that tree again.' });
  if (trees.length || broken.length) return;
  const sentences = findSentences(text);
  for (const s of sentences) wait({ sentence: s.replace(/[.?!]+$/, ''), plain: true, why: 'A sentence with no tree yet.' });
  if (!sentences.length) count.notes.push('No trees or sentences found in the text.');
}

async function readPictures(pictures, count) {
  if (!TS.PHOTO_ENDPOINT) { count.notes.push('Pictures cannot be read here.'); return; }
  if (TS.account && !TS.account.check()) { count.notes.push('Pictures are read with a subscription, so these were not.'); return; }
  if (!confirm(`${pictures.length} picture${pictures.length > 1 ? 's' : ''} will be sent to an AI reader (Claude, from Anthropic) to be turned into trees. ` +
    'Do not send anything with student names or private material. Send them?')) return;
  for (const [i, p] of pictures.entries()) {
    say(`Reading picture ${i + 1} of ${pictures.length}…`);
    try {
      const image = await TS.photoToJpeg(p.blob);
      let r, d;
      for (let tries = 0; ; tries++) {
        r = await fetch(TS.PHOTO_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', ...TS.account?.headers() }, body: JSON.stringify({ image, media_type: 'image/jpeg' }) });
        d = await r.json().catch(() => ({}));
        if (r.status !== 429 || tries === 3) break;
        say(`Waiting a moment before picture ${i + 1}…`);              // the reader limits how fast pictures come
        await new Promise(done => setTimeout(done, 20000));
      }
      if (TS.account?.refused(r.status, d.error)) { count.notes.push('Pictures were not read: sign in with a subscription and import them again.'); break; }
      if (!r.ok || !d.tree) wait({ sentence: p.name, why: d.error || 'Could not read this picture.' });
      else importTree(d.tree, !!(d.arrows || []).length, count, p.name);
    } catch (e) { wait({ sentence: p.name, why: 'Could not read this picture.' }); }
  }
}

async function importFiles(files) {
  const count = tally(), pictures = [];
  for (const f of files) {
    try {
      if (f.size > 30e6) throw new Error('is too big.');
      if (/^image\//.test(f.type)) pictures.push({ name: f.name, blob: f });
      else if (/\.docx$/i.test(f.name)) {
        const d = await readDocx(await f.arrayBuffer());
        const found = findTrees(d.text);
        // drawn trees come through as pictures, or (drawn with Word's own shapes) not at all
        if (found.trees.length || found.broken.length || !d.pictures.length) importText(d.text, count);
        for (const p of d.pictures) pictures.push({ name: `${p.name} in ${f.name}`, blob: new Blob([p.bytes], { type: p.type }) });
      } else if (/\.json$/i.test(f.name)) {
        for (const item of readAssignment(JSON.parse(await f.text())).items) {
          for (const key of item.keys) { const filed = file(key); if (filed === 'new') count.added++; else if (filed !== 'full') count[filed]++; }
        }
      } else if (/\.(txt|tex|md|text)$/i.test(f.name)) importText(await f.text(), count);
      else throw new Error(/\.pdf$/i.test(f.name) ? 'is a PDF, which cannot be read. Copy its text and paste it here, or take screenshots of the trees.'
        : 'is not a kind of file that can be read. Use .docx, .txt, .tex, .json or pictures.');
    } catch (e) { count.notes.push(e instanceof SyntaxError ? `${f.name} is not an assignment file.` : `${f.name}: ${e.message}`); }
  }
  if (pictures.length) await readPictures(pictures, count);
  if (!S.making.title && files.length === 1) S.making.title = files[0].name.replace(/\.\w+$/, '').slice(0, 120);
  showImport(count);
}

const say = text => { const e = $('mk-import-say'); e.textContent = text; e.hidden = !text; };
function showImport(count) {
  const waiting = inbox().length - count.waiting;
  say([`Added ${count.added} sentence${count.added === 1 ? '' : 's'}` + (count.another ? `, ${count.another} extra accepted answer${count.another === 1 ? '' : 's'}` : '') +
    (count.same ? `, skipped ${count.same} already there` : '') + '.', waiting ? `${waiting} need your attention below.` : '', ...count.notes].filter(Boolean).join(' '));
  save(); renderMaking();
}

function openEntry(entry) {
  const ok = entry.plain ? TS.editor.startAnswer(entry.sentence.split(/\s+/)) : TS.editor.editAnswer(entry.key);
  if (!ok) return;
  S.making.editing = null; S.making.inboxAt = entry.id; save();
  $('seg-tab').querySelector('[data-tab=trees]').click();
  TS.toast(entry.plain ? 'Build the tree, then press “Add to assignment”' : 'Check and fix the tree, then press “Save this sentence”');
}

function renderInbox() {
  const list = $('mk-inbox'); list.textContent = '';
  const put = (entry, key) => { if (file(key) === 'full') return false; drop(entry.id); return true; };
  for (const entry of inbox()) {
    const li = el('li', {}, list);
    el('b', {}, li, entry.sentence);
    el('div', { className: 'muted' }, li, entry.why);
    const row = el('div', { className: 'btns' }, li);
    const button = (label, run) => { el('button', {}, row, label).onclick = run; };
    if (entry.full) {
      button('Add with the levels filled in', () => { if (put(entry, entry.full)) { save(); renderMaking(); } });
      if (!keyProblems(entry.key).length) button('Add as it is', () => { if (put(entry, entry.key)) { save(); renderMaking(); } });
    } else if (entry.plain) button('Build its tree', () => openEntry(entry));
    else if (entry.key) button(entry.picture ? 'Check it' : 'Open and fix', () => openEntry(entry));
    button('Discard', () => { drop(entry.id); save(); renderMaking(); });
  }
  const levels = inbox().filter(e => e.full && !e.picture);
  $('mk-fill-all').hidden = levels.length < 2;
  $('mk-fill-all').textContent = `Fill in the levels for all ${levels.length}`;
  $('mk-fill-all').onclick = () => { for (const e of levels) if (!put(e, e.full)) break; save(); renderMaking(); };
  $('mk-discard-all').hidden = inbox().length < 2;
  if (inbox().length) $('mk-import').open = true;
}

// The assignment that is open, copied into the maker to be changed: how a downloaded file is edited later.
function editOpen() {
  if (S.making.items.length && !confirm('Replace the assignment you are making with a copy of the one that is open?')) return;
  const a = S.current;
  S.making = { title: a.title, need: a.need, items: a.items.map(it => ({ sentence: it.sentence, keys: it.keys.slice() })) };
  fail([]); save(); renderMaking();
}

function startSentence() {
  const words = $('mk-type').value.trim().replace(/[.?!]+$/, '').split(/\s+/).filter(Boolean);
  if (!words.length) return fail(['Type the sentence first.']);
  if (!TS.editor.startAnswer(words)) return;
  S.making.editing = S.making.inboxAt = null; save();
  fail([]); $('mk-type').value = '';
  $('seg-tab').querySelector('[data-tab=trees]').click();
  TS.toast('Build the tree over the words, then press “Add to assignment”');
}

function renderMaking() {
  $('mk-make-title').value = S.making.title;
  const list = $('mk-make-list'); list.textContent = '';
  S.making.items.forEach((it, i) => {
    const li = el('li', {}, list);
    el('span', {}, li, it.sentence + (it.keys.length > 1 ? ` (${it.keys.length} answers)` : ''));
    const row = el('div', { className: 'btns' }, li);
    el('button', { title: 'Change this sentence or its answer' }, row, 'Edit').onclick = () => {
      if (!TS.editor.editAnswer(it.keys[0])) return;
      S.making.editing = i; S.making.inboxAt = null; fail([]); save();
      $('seg-tab').querySelector('[data-tab=trees]').click();
      TS.toast('Change the tree, then press “Save this sentence”');
    };
    el('button', { title: 'Also accept the tree now on the Trees tab, for this sentence' }, row, '+ accept another').onclick = () => studioKey(key => {
      const low = k => wordsOf(k).join(' ').toLowerCase();
      if (low(key) !== low(it.keys[0])) return fail([`Its words are not “${plainText(wordsOf(it.keys[0]).join(' '))}”.`]);
      if (it.keys.includes(key)) return fail(['That answer is already accepted.']);
      it.keys.push(key); save(); renderMaking();
    });
    el('button', {}, row, 'Remove').onclick = () => {
      S.making.removed = { item: S.making.items.splice(i, 1)[0], at: i };
      S.making.editing = null; fail([]); save(); renderMaking();
    };
  });
  renderInbox();
  $('mk-unremove').hidden = !S.making.removed;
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
  $('mk-add').onclick = addSentence;
  $('mk-start').onclick = startSentence;
  $('mk-load').onclick = editOpen;
  $('mk-paste-go').onclick = () => {
    const text = $('mk-paste').value;
    if (!text.trim()) return say('Paste some text into the box first.');
    const count = tally();
    importText(text, count);
    showImport(count);
    $('mk-paste').value = '';
  };
  $('mk-files-go').onclick = () => $('mk-files').click();
  $('mk-files').onchange = e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) importFiles(files); };
  $('mk-discard-all').onclick = () => { if (confirm('Discard everything still waiting?')) { S.making.inbox = []; say(''); save(); renderMaking(); } };
  $('mk-unremove').onclick = () => {
    const { item, at: i } = S.making.removed;
    S.making.items.splice(i, 0, item);
    S.making.removed = null; save(); renderMaking();
  };
  $('mk-type').onkeydown = e => { if (e.key === 'Enter') startSentence(); };
  $('btn-to-assign').onclick = () => {
    $('tab-mark').click();
    $('mk-teach').open = true;
    addSentence();
    $('mk-teach').scrollIntoView({ block: 'nearest' });
  };
  $('mk-float-check').onclick = check;
  $('mk-float-next').onclick = () => go(at() + 1);
  $('mk-copy').onclick = copyResults;
  $('mk-reset').onclick = newStudent;
  $('mk-name').value = S.name || '';
  $('mk-name').oninput = e => { S.name = e.target.value; save(); };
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
    if (shown !== S.current.items[at()]) { openItem(); render(); }
    renderMaking();
  } else if (shown) { TS.editor.close(); shown = null; }
}
// The page may be open in several browser tabs. Take in what another one saved, so that this one never writes old work
// back over it. Which assignment and sentence this tab is looking at stay its own.
async function sync(e) {
  if (e.key === LEDGER) { ledger = await store.load(); if (onTab()) renderSkills(); return; }
  if (e.key !== STORE || !e.newValue) return;
  let other;
  try { other = JSON.parse(e.newValue); } catch (err) { return; }
  S.work = other.work || {};
  S.making = other.making || S.making;
  S.name = other.name;
  if (!onTab()) return;
  $('mk-name').value = S.name || '';
  renderMaking();
  const changed = JSON.stringify(S.work[workKey(S.current.items[at()])]?.draft ?? null) !== inEditor;
  if (changed) openItem();
  if (changed || $('mk-result').hidden) render();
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
  window.addEventListener('storage', sync);
  show();
  fromLink();
}
