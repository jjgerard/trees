// The Teaching area: your classes, practice by subject, building a course, and collecting results.
// Trees are drawn in the tree editor beside the side panel; every other question has a page of its own.
import { isTrace, withoutIndex } from './marking.js';
import { TYPES, SUBJECTS, SKILLS, redact, readQuestion, checkAnswer, titleOf, subjectOf, sentenceOf, keyProblems, newId } from './questions.js';
import { readCourse, newCourse, copyCourse, shareable, merge, attempt, entry, isDone, weekDone, courseSkills, pack, unpack,
  handIn, handInText, readResults, gradebook, toCsv, importText, MAX_WEEKS, MAX_QUESTIONS } from './course.js';
import { TEMPLATES } from './templates.js';
import { wordsOf, hasMovement, indexArrows, copiesToTraces, toBracket, completeKey, withoutFullStop, SAMPLE, readAssignment } from './assignment.js';
import { assess, readDocx, findTrees } from './importer.js';
import { widget } from './answer-ui.js';
import { form } from './edit-ui.js';
import { phonemeLab, ruleLab } from './lab.js';
import { TS, el } from './widgets.js';
import * as cloud from './cloud.js';

const page = document.getElementById('t-page');
const side = document.getElementById('mk-pad');
// Opened from a learning system such as Blackboard (worker/lti.js): inside its page, signed in already, one week to do.
// What is done there is kept apart, so it never mixes with the person's own classes on this site.
const ltiCode = new URLSearchParams(location.search).get('lti');
let lti = null;                                                              // what the launch said, and the session
if (ltiCode) document.body.classList.add('lti', 'teach-tab');
const STORE = ltiCode ? 'trees-studio-lti-v1' : 'trees-studio-teach-v1';
const $ = id => document.getElementById(id);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const today = () => new Date().toLocaleDateString();

// ---------------------------------------------------------------- what is kept in this browser
let S = { name: '', number: '', joined: {}, own: {}, progress: {}, drafts: {}, submissions: {}, carried: [], removed: null };
function load() {
  if (ltiCode) return;                                                      // the learning system's launch says what there is
  try { const saved = JSON.parse(localStorage.getItem(STORE)); if (saved) return Object.assign(S, saved); } catch (e) { /* unreadable */ }
  carryOver();
}
let warned = false;
const ltiDrafts = () => `trees-studio-lti ${lti.who} ${lti.course.id}`;
function save() {
  if (ltiCode) {                                                             // only what is half done: the rest is the server's
    if (lti?.course) try { localStorage.setItem(ltiDrafts(), JSON.stringify(S.drafts)); } catch (e) { /* storage blocked */ }
    return;
  }
  try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {
    if (!warned) { warned = true; TS.toast('This browser is not saving your work. Do not close the page until you have sent or downloaded it.'); }
  }
}
// What people did on the old Marking tab comes with them.
function carryOver() {
  try {
    const old = JSON.parse(localStorage.getItem('trees-studio-mark-v1'));
    const ledger = JSON.parse(localStorage.getItem('trees-studio-ledger-v1'));
    if (ledger?.skills) S.carried = Object.entries(ledger.skills).filter(([, s]) => s.passed).map(([id]) => id);
    if (!old) return;
    S.name = old.name || '';
    if (old.current) {
      const a = readAssignment(old.current);
      const said = items => items.map(it => wordsOf(it.keys[0]).join(' ')).join('|');
      if (said(a.items) !== said(SAMPLE.items)) {
        const c = readCourse(a);
        S.joined[c.id] = c;
        for (const q of c.weeks[0].questions) {
          const w = old.work?.[wordsOf(q.keys[0]).join(' ')];
          if (w?.draft) S.drafts[c.id + '/' + q.id] = w.draft;
          if (w?.done === JSON.stringify(q.keys)) attempt((S.progress[c.id] ||= {}), q, { tree: q.keys[0] }, checkAnswer(q, { tree: q.keys[0] }));
        }
      }
    }
    if (old.making?.items?.length) {
      const c = readCourse(readAssignment({ format: 'trees-assignment', version: 1, title: old.making.title || 'My assignment', need: old.making.need, items: old.making.items }));
      c.id = newId();
      S.own[c.id] = c;
    }
    save();
  } catch (e) { /* the old record is left where it is */ }
}

const templates = TEMPLATES.map(t => ({ ...readCourse(t), about: t.about, subject: t.subject, template: true }));
const courseOf = (src, cid) => (src === 'tpl' ? templates.find(t => t.id === cid) : src === 'joined' ? S.joined[cid] : S.own[cid]);
const progressKey = (src, cid) => (src === 'own' ? 'preview-' + cid : cid);
const progressOf = (src, cid) => (S.progress[progressKey(src, cid)] ||= {});

// ---------------------------------------------------------------- moving around
let view = { v: 'home' };
let leaving = null;                      // saves what is half done on the page about to be left
let editorOpen = false;

const onTab = () => document.body.classList.contains('teach-tab');
function go(next, { push = true, keepScroll = false } = {}) {
  const at = page.scrollTop;
  leave();
  view = next;
  if (push) history.pushState({ teach: next }, '', '#teach');
  else history.replaceState({ teach: next }, '', '#teach');
  render();
  page.scrollTop = keepScroll ? at : 0;
  side.scrollTop = 0;
}
const redraw = () => go(view, { push: false, keepScroll: true });
function leave() { if (leaving) { try { leaving(); } catch (e) { /* nothing to keep */ } save(); leaving = null; } }

function closeEditor() {
  if (editorOpen) { TS.editor.close(); editorOpen = false; }
  document.body.classList.remove('tree-q');
  $('mk-float').hidden = true;
}

function render() {
  if (!onTab()) { leave(); closeEditor(); return; }
  closeEditor();
  page.textContent = '';
  side.textContent = '';
  const root = el('div', { className: 'p-wrap' }, page);
  if (ltiCode && (view.v === 'home' || !lti)) return ltiHome(root);
  (VIEWS[view.v] || VIEWS.home)(root);
}

// ---------------------------------------------------------------- shared pieces
const button = (parent, label, run, className = '') => {
  const b = el('button', { type: 'button', className }, parent, label);
  b.onclick = run;
  return b;
};
const row = (parent, className = 'p-row') => el('div', { className }, parent);
const crumb = (root, label, to) => button(row(root), '← ' + label, () => go(to), 'p-back');
const say = (parent, text, tone = '') => el('div', { className: 'p-say ' + tone, role: 'status' }, parent, text);
const card = parent => el('div', { className: 'p-card' }, parent);
const meter = (parent, done, total) => {
  const m = el('progress', { max: total || 1, value: done }, parent);
  m.setAttribute('aria-label', `${done} of ${total} done`);
  el('span', { className: 'muted' }, parent, `${done} of ${total} done`);
};
const totals = (src, course) => {
  const p = progressOf(src, course.id), qs = course.weeks.flatMap(w => w.questions);
  return [qs.filter(q => isDone(p, q)).length, qs.length];
};
async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); TS.toast(done); } catch (e) { window.prompt('Copy this:', text); }
}
const fileName = s => s.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'course';
const downloadText = (name, type, text) => TS.download(new Blob([text], { type }), name);
const ask = text => window.confirm(text);

// ---------------------------------------------------------------- opening what someone has sent
function receive(data, note = '') {
  const incoming = readCourse(data);
  const had = !!S.joined[incoming.id];
  S.joined[incoming.id] = merge(S.joined[incoming.id], incoming);
  save();
  TS.toast(note || (had ? `“${incoming.title}” has been updated` : `“${incoming.title}” has been added to your classes`));
  go({ v: 'course', src: 'joined', id: incoming.id }, { push: false });
}
function openTeachTab() { $('tab-teach').click(); }
async function fromLink() {
  const m = /^#(course|mark|join-course)=(.+)$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, '', '#teach');
  openTeachTab();
  try {
    if (m[1] === 'join-course') go({ v: 'join', code: m[2] }, { push: false });
    else receive(await unpack(m[2]));
  } catch (e) { go({ v: 'home' }, { push: false }); window.alert(e.message); }
  return true;
}
// a link, a code or a file, pasted or chosen by someone who may not know which they have
async function openAnything(text) {
  const link = /#(?:course|mark)=([A-Za-z0-9._%\-\s]+)/.exec(text), joining = /#join-course=(\w+)/.exec(text);
  if (joining) return go({ v: 'join', code: joining[1] });
  if (link) return receive(await unpack(link[1].trim()));
  if (/^\s*[\w-]{6,16}\s*$/.test(text) && await cloud.available()) return go({ v: 'join', code: text.trim() });
  if (/TREE-RESULTS/.test(text)) throw new Error('Those are a student’s results, not a class. Open your own course and choose “See results”.');
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new Error('That is not a class link. Copy the whole link your teacher sent, or choose the file they sent.'); }
  receive(data);
}
const fileInput = (parent, label, accept, multiple, onFiles, className = '') => {
  const input = el('input', { type: 'file', accept, multiple, hidden: true }, parent);
  input.onchange = () => { const files = [...input.files]; input.value = ''; if (files.length) onFiles(files); };
  return button(parent, label, () => input.click(), className);
};

// ---------------------------------------------------------------- home
function home(root) {
  el('h1', {}, root, 'Teaching and practice');

  el('h2', {}, root, 'My classes');
  const mine = Object.values(S.joined);
  if (!mine.length) el('p', { className: 'muted' }, root, 'Your teacher sends you a link. Click it, and the class appears here.');
  for (const c of mine) {
    const box = card(root);
    button(box, c.title, () => go({ v: 'course', src: 'joined', id: c.id }), 'p-title');
    meter(row(box), ...totals('joined', c));
  }
  const open = el('details', {}, root);
  el('summary', {}, open, 'Add a class from a link, code or file');
  const paste = el('input', { type: 'text', placeholder: 'Paste the link or code here' }, open);
  paste.setAttribute('aria-label', 'Class link or code');
  const problem = el('div', {}, open);
  const attempt_ = async text => { problem.textContent = ''; try { await openAnything(text); } catch (e) { say(problem, e.message, 'fail'); } };
  const bar = row(open);
  button(bar, 'Add the class', () => attempt_(paste.value), 'strong');
  fileInput(bar, 'Choose a file my teacher sent…', '.json', false, async ([f]) => attempt_(await f.text()));
  paste.addEventListener('keydown', e => { if (e.key === 'Enter') attempt_(paste.value); });

  el('h2', {}, root, 'Practise on your own');
  el('p', { className: 'muted' }, root, 'Free, marked as you go. No sign-in.');
  const grid = row(root, 'p-grid');
  for (const t of templates) {
    const box = card(grid);
    button(box, t.title, () => go({ v: 'course', src: 'tpl', id: t.id }), 'p-title');
    el('div', { className: 'muted' }, box, t.about);
    meter(row(box), ...totals('tpl', t));
  }

  el('h2', {}, root, 'I’m teaching');
  el('p', { className: 'muted' }, root, 'Set questions week by week. They are marked for you.');
  for (const c of Object.values(S.own)) {
    const box = card(root);
    button(box, c.title, () => go({ v: 'edit', id: c.id }), 'p-title');
    el('div', { className: 'muted' }, box, `${plural(c.weeks.length, 'week')}, ${plural(c.weeks.reduce((n, w) => n + w.questions.length, 0), 'question')}`);
  }
  const start = row(root);
  button(start, '+ Make a new course', () => go({ v: 'start' }), 'strong');
  fileInput(start, 'Open a course file…', '.json', false, async ([f]) => {
    try {
      const c = readCourse(JSON.parse(await f.text()));
      if (S.own[c.id] && !ask(`You already have “${S.own[c.id].title}”. Replace it with the one in the file?`)) return;
      S.own[c.id] = c; save(); go({ v: 'edit', id: c.id });
    } catch (e) { window.alert(e instanceof SyntaxError ? 'That file is not a course.' : e.message); }
  });
  cloud.homePanel(root, { go, receive, state: S, save });

  if (mine.length || S.name || Object.keys(S.progress).length) {
    el('h2', {}, root, 'Shared computer?');
    button(row(root), 'Remove my classes and answers from this computer', () => {
      if (!ask('This removes your name, your classes and every answer from this computer. Courses you are teaching stay. It cannot be undone. Have you sent your results?')) return;
      Object.assign(S, { name: '', number: '', joined: {}, progress: {}, drafts: {}, carried: [] });
      for (const k of ['trees-studio-mark-v1', 'trees-studio-ledger-v1']) try { localStorage.removeItem(k); } catch (e) { /* blocked */ }
      save(); redraw();
    });
  }
}

// ---------------------------------------------------------------- a course, seen by a student
function skillList(parent, course, progress) {
  const skills = courseSkills(course, progress);
  const passed = skills.filter(s => s.passed || S.carried.includes(s.id)).length;
  const d = el('details', {}, parent);
  el('summary', {}, d, `Skills: ${passed} of ${skills.length} passed`);
  const ul = el('ul', { className: 'p-skills' }, d);
  for (const s of skills) {
    const done = s.passed || S.carried.includes(s.id);
    const li = el('li', { className: done ? 'ok' : '', title: SKILLS[s.id].blurb }, ul);
    el('span', {}, li, s.name);
    el('b', {}, li, done ? (s.star ? '✓ passed ★' : '✓ passed') : `${s.count} of ${s.need}`);
  }
  el('p', { className: 'muted' }, d, `A skill is passed when it is right in ${course.need === 1 ? 'one question' : course.need + ' different questions'}. ★ means right first time.`);
}

function nextQuestion(course, progress) {
  for (const w of course.weeks) { const i = w.questions.findIndex(q => !isDone(progress, q)); if (i >= 0) return { wid: w.id, i }; }
  return null;
}

function coursePage(root) {
  const { src, id } = view, course = courseOf(src, id);
  if (!course) return go({ v: 'home' }, { push: false });
  const progress = progressOf(src, id);
  if (!ltiCode) crumb(root, src === 'own' ? 'Back to editing' : 'Teaching home', src === 'own' ? { v: 'edit', id } : { v: 'home' });
  el('h1', {}, root, course.title);
  if (src === 'own' && !ltiCode) say(root, 'This is what your students see. Your answers here are only a try-out.');
  if (course.about) el('p', { className: 'muted' }, root, course.about);
  meter(row(root), ...totals(src, course));
  const next = nextQuestion(course, progress);
  const bar = row(root);
  if (next) button(bar, totals(src, course)[0] ? 'Carry on' : 'Start', () => go({ v: 'q', src, id, ...next }), 'strong');
  else say(root, 'Every question is done. Well done.', 'pass');
  if (ltiCode) el('p', { className: 'muted' }, root, course.online ? 'Your answers are saved, your teacher can see each one you check, and your mark goes to the course gradebook by itself.' : 'This is a preview. Nothing you do here is marked in the gradebook.');
  if (ltiCode && !course.online) {
    const tools = row(root);
    button(tools, 'Edit these questions', () => go({ v: 'edit', id }), 'strong');
    button(tools, 'See what students did', () => go({ v: 'class', id }));
  }
  else if (course.online) el('p', { className: 'muted' }, root, 'This is an online class: your teacher sees your progress. There is nothing to send.');
  else if (src === 'joined') button(bar, 'Send my results to my teacher', () => go({ v: 'handin', id }), next ? '' : 'strong');
  if (src === 'tpl') button(bar, 'Teach with this: make my own copy', () => {
    const c = copyCourse(course); delete c.about; delete c.subject;
    c.title = course.title + ' (my course)';
    S.own[c.id] = c; save(); go({ v: 'edit', id: c.id });
  });
  if (course.id === 'tpl-phonology') {
    const lab = row(root);
    el('span', { className: 'muted' }, lab, 'Try an analysis on your own data:');
    button(lab, 'Phonemes workbench', () => go({ v: 'lab', lab: 'phonemes' }));
    button(lab, 'Rules workbench', () => go({ v: 'lab', lab: 'rules' }));
  }
  skillList(root, course, progress);
  for (const w of course.weeks) {
    el('h2', {}, root, w.title);
    el('div', { className: 'muted' }, root, `${weekDone(progress, w)} of ${w.questions.length} done${w.due ? `. Due ${new Date(w.due + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}` : ''}`);
    const list = row(root, 'p-list');
    w.questions.forEach((q, i) => {
      const b = button(list, '', () => go({ v: 'q', src, id, wid: w.id, i }), isDone(progress, q) ? 'done' : '');
      el('span', { className: 'tick' }, b, isDone(progress, q) ? '✓' : String(i + 1));
      el('span', {}, b, titleOf(q));
      el('small', { className: 'muted' }, b, TYPES[q.type].name);
    });
  }
  if (src === 'joined' && !ltiCode) button(row(root), course.online ? 'Leave this class' : 'Remove this class', async () => {
    if (!ask(course.online ? `Leave “${course.title}”? Your answers are deleted, here and for your teacher.` : `Remove “${course.title}” and your answers to it from this computer? Send your results first if you need to.`)) return;
    if (course.online) try { await cloud.leave(id); } catch (e) { window.alert(e.message); return; }
    delete S.joined[id]; delete S.progress[id]; save(); go({ v: 'home' });
  }, 'p-quiet');
}

function labPage(root) {
  crumb(root, 'Phonology', { v: 'course', src: 'tpl', id: 'tpl-phonology' });
  el('h1', {}, root, view.lab === 'rules' ? 'Rules workbench' : 'Phonemes workbench');
  (view.lab === 'rules' ? ruleLab : phonemeLab)(root);
}

// ---------------------------------------------------------------- the one question screen
function questionPage(root) {
  const { src, id, wid } = view, course = courseOf(src, id), week = course?.weeks.find(w => w.id === wid);
  if (!week?.questions.length) return go({ v: 'home' }, { push: false });
  const i = Math.min(view.i, week.questions.length - 1), q = week.questions[i];
  const progress = progressOf(src, id), draftKey = progressKey(src, id) + '/' + q.id;
  const tree = q.type === 'tree';
  const box = tree ? side : root;
  const head = tree ? $('mk-title') : null;
  if (head) head.textContent = course.title;

  button(row(box), '← ' + week.title, () => go({ v: 'course', src, id }), 'p-back');
  if (!tree) el('h1', { className: 'p-small' }, box, `Question ${i + 1} of ${week.questions.length}`);
  const nav = row(box, 'p-qnav');
  week.questions.forEach((x, k) => {
    const b = button(nav, (k + 1) + (isDone(progress, x) ? ' ✓' : ''), () => go({ v: 'q', src, id, wid, i: k }, { push: false }), (k === i ? 'on ' : '') + (isDone(progress, x) ? 'done' : ''));
    b.title = titleOf(x);
    if (k === i) b.setAttribute('aria-current', 'step');
  });

  if (tree) el('div', { className: 'p-sentence' }, box, q.sentence);
  const inner = el('div', {}, box);
  const p = entry(progress, q);
  const w = widget(inner, q, tree ? null : S.drafts[draftKey] ?? p?.draft);
  if (!tree) leaving = () => { S.drafts[draftKey] = w.get(); };
  const bar = row(box);
  const out = el('div', {}, box);

  const next = i + 1 < week.questions.length ? { v: 'q', src, id, wid, i: i + 1 } : null;
  const laterWeek = course.weeks[course.weeks.indexOf(week) + 1];
  const onward = parent => {
    if (next) button(parent, 'Next question →', () => go(next, { push: false }), 'strong');
    else if (weekDone(progress, week) === week.questions.length) {
      say(out, `You have finished ${week.title}.`, 'pass');
      if (src === 'joined' && !course.online) button(parent, 'Send my results to my teacher', () => go({ v: 'handin', id }), 'strong');
      if (laterWeek?.questions.length) button(parent, `On to ${laterWeek.title} →`, () => go({ v: 'q', src, id, wid: laterWeek.id, i: 0 }), src === 'joined' ? '' : 'strong');
    } else button(parent, 'Back to the list', () => go({ v: 'course', src, id }));
  };

  const online = src === 'joined' && course.online;
  let busy = false;
  const check = async () => {
    if (busy) return;
    out.textContent = '';
    let answer = w.get(), refs = [];
    if (tree) {
      const trees = TS.editor.trees();
      if (trees.length === 1) {
        const drawn = copiesToTraces(trees[0], TS.editor.arrows());
        const walk = n => { refs.push(n.ref); n.children.forEach(walk); };
        walk(drawn.tree);
        answer = { tree: toBracket(indexArrows(drawn.tree, drawn.arrows)) };
      } else answer = { pieces: trees.length };
    }
    const before = courseSkills(course, progress).filter(s => s.passed).map(s => s.id);
    let r, mine;
    try {
      busy = true;
      if (online) {
        say(out, 'Checking…');
        r = await cloud.attempt(course.id, q.id, answer);
        out.textContent = '';
      } else r = checkAnswer(q, answer);
    } catch (e) { out.textContent = ''; say(out, (online ? '' : 'That could not be checked: ') + e.message, 'fail'); return; }
    finally { busy = false; }
    mine = attempt(progress, q, answer, r);
    if (!tree) S.drafts[draftKey] = answer;
    save();
    say(out, (r.pass ? '✓ ' : '') + r.message, r.pass ? 'pass' : 'fail');
    if (tree) {
      // the marker numbers nodes from the top down, left to right, as the walk above did
      TS.editor.setMarks(r.detail?.nodes ? new Map(r.detail.nodes.map(n => [refs[n.id], n.status])) : null);
      treeNotes(out, r);
      float(r, next);
    } else w.show(out, r);
    const newly = courseSkills(course, progress).filter(s => s.passed && !before.includes(s.id));
    if (r.pass && mine.first) el('div', { className: 'badge' }, out, '★ Right first time');
    if (newly.length) say(out, `Skill passed: ${newly.map(s => s.name).join(', ')}`, 'pass');
    if (r.pass) {
      const k = [...nav.children][i];
      k.textContent = `${i + 1} ✓`; k.classList.add('done');
      onward(row(out));
    }
    if (!r.unready) out.scrollIntoView({ block: 'nearest' });
  };

  button(bar, 'Check', check, 'strong');
  if (tree) button(bar, 'Start again', () => {
    if (!ask('Clear your tree for this sentence and start again?')) return;
    delete S.drafts[draftKey]; save(); redraw();
  });
  if (next) button(bar, 'Skip →', () => go(next, { push: false }));
  else if (src === 'joined' && !course.online) button(bar, 'Send my results to my teacher', () => go({ v: 'handin', id }));
  if (p?.ok) { say(out, '✓ You have got this one right.', 'pass'); onward(row(out)); }
  if (w.focus && matchMedia('(pointer: fine)').matches) w.focus.focus();
  if (!tree) box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input[type=text]')) check(); });

  if (tree) {
    openTree(q, S.drafts[draftKey], doc => { S.drafts[draftKey] = doc; save(); });
    $('mk-float').hidden = false;
    $('mk-float-check').onclick = check;
    $('mk-float-sentence').textContent = q.sentence + (p ? '' : '  —  tap a word, then a letter such as N or V, then X°, X′ or XP. Drag the pieces together.');
    $('mk-float-say').hidden = true;
    $('mk-float-next').hidden = true;
  }
}

function treeNotes(out, r) {
  if (!r.detail) return;
  const notes = [];
  for (const n of r.detail.nodes) for (const x of n.reasons) notes.push([n.label, x.message]);
  for (const h of r.detail.hints) notes.push(['', h.message]);
  const ul = el('ul', { className: 'p-notes' }, out);
  for (const [label, text] of notes) { const li = el('li', {}, ul); if (label) el('b', {}, li, label + ': '); li.append(text); }
  if (notes.length) el('div', { className: 'muted' }, out, 'Fix it and press Check again.');
}
function float(r, next) {
  const box = $('mk-float-say');
  box.textContent = r.pass ? '✓ Everything is right' : [...(r.detail?.nodes.flatMap(n => n.reasons) || []), ...(r.detail?.hints || [])][0]?.message || r.message;
  box.hidden = false;
  $('mk-float-next').hidden = !(r.pass && next);
  $('mk-float-next').onclick = () => go(next, { push: false });
}

const moves = q => (q.hidden ? !!q.move : q.keys.some(hasMovement));
function openTree(q, saved, onSave) {
  openWords(q.words || wordsOf(q.keys[0]), saved, onSave, moves(q));
}
// traces and subscripts are not words of the sentence: they can be added where the question has movement
function openWords(words, saved, onSave, movement) {
  const want = JSON.stringify([...words].sort());
  const allows = trees => {
    const have = [];
    let ok = true;
    const walk = (n, copy) => { copy ||= movement && n.cross; if (n.word) { if (!copy && !(movement && isTrace(n.label))) have.push(movement ? withoutIndex(n.label) : n.label); if (n.children.length) ok = false; } else n.children.forEach(c => walk(c, copy)); };
    trees.forEach(tree => walk(tree));
    return ok && JSON.stringify(have.sort()) === want;
  };
  document.body.classList.add('tree-q');
  document.body.classList.toggle('tree-move', !!movement);
  TS.editor.open({ saved, words, allows, onSave });
  editorOpen = true;
}

// ---------------------------------------------------------------- handing in
function handInPage(root) {
  const course = S.joined[view.id];
  if (!course) return go({ v: 'home' }, { push: false });
  const progress = progressOf('joined', course.id);
  crumb(root, course.title, { v: 'course', src: 'joined', id: course.id });
  el('h1', {}, root, 'Send my results');
  const [done, total] = totals('joined', course);
  say(root, `${done} of ${total} questions are right so far.${done < total ? ' You can send now and send again later.' : ''}`);
  const name = el('input', { type: 'text', value: S.name, maxLength: 80 }, el('label', { className: 'f' }, root, 'Your full name'));
  const number = el('input', { type: 'text', value: S.number, maxLength: 40 }, el('label', { className: 'f' }, root, 'Your student number (if you have one)'));
  name.oninput = () => { S.name = name.value; save(); };
  number.oninput = () => { S.number = number.value; save(); };
  const out = el('div');
  const make = async () => {
    out.textContent = '';
    if (!S.name.trim()) { say(out, 'Type your name first, so your teacher knows whose work this is.', 'fail'); name.focus(); return null; }
    return handInText(handIn(course, progress, S, today()), done, total);
  };
  el('h2', {}, root, 'How to send them');
  el('p', {}, root, 'Press one of these, then put it in an email to your teacher (or wherever they asked for it).');
  const bar = row(root);
  button(bar, 'Copy my results', async () => { const text = await make(); if (!text) return; area.value = text; area.hidden = false; await copyText(text, 'Copied. Now paste it into an email to your teacher.'); }, 'strong');
  button(bar, 'Save them as a file to attach', async () => { const text = await make(); if (text) downloadText(`${fileName(S.name)}-${fileName(course.title)}.txt`, 'text/plain', text); });
  root.append(out);
  const area = el('textarea', { rows: 5, readOnly: true, hidden: true }, root);
  area.setAttribute('aria-label', 'Your results');
  area.onclick = () => area.select();
}

// ---------------------------------------------------------------- making a course
function startPage(root) {
  crumb(root, 'Teaching home', { v: 'home' });
  el('h1', {}, root, 'Make a new course');
  const title = el('input', { type: 'text', maxLength: 120, placeholder: 'LING 101, autumn' }, el('label', { className: 'f' }, root, 'What is your course called?'));
  el('h2', {}, root, 'What should be in it to start with?');
  el('p', { className: 'muted' }, root, 'You can change, add and delete anything afterwards.');
  const make = course => {
    course.title = title.value.trim() || course.title;
    S.own[course.id] = course; save(); go({ v: 'edit', id: course.id });
  };
  const choice = (label, about, run) => { const box = card(root); button(box, label, run, 'p-title'); el('div', { className: 'muted' }, box, about); };
  choice('An empty course', 'One empty week. Add your own questions, or bring in old worksheets.', () => make(newCourse()));
  for (const t of templates) {
    choice(`Ready-made ${t.title.toLowerCase()}`, `${t.about} ${plural(t.weeks.length, 'week')}.`, () => {
      const c = copyCourse(t); delete c.about; delete c.subject;
      c.title = t.title + ' course';
      make(c);
    });
  }
}

const weekOf = (course, wid) => course.weeks.find(w => w.id === wid);
const newWeek = course => { const w = { id: newId(), title: `Week ${course.weeks.length + 1}`, questions: [] }; course.weeks.push(w); return w; };

function addQuestion(course, week, q, replaceId) {
  const i = replaceId ? week.questions.findIndex(x => x.id === replaceId) : -1;
  if (i >= 0) week.questions[i] = q;
  else {
    if (week.questions.length >= MAX_QUESTIONS) throw new Error(`A week holds ${MAX_QUESTIONS} questions. Start another week.`);
    week.questions.push(q);
  }
}

function editPage(root) {
  const course = S.own[view.id];
  if (!course) return go({ v: 'home' }, { push: false });
  if (ltiCode) return ltiEditPage(root, course);
  crumb(root, 'Teaching home', { v: 'home' });
  const title = el('input', { type: 'text', value: course.title, maxLength: 120, className: 'p-h1' }, el('label', { className: 'f' }, root, 'Course name'));
  title.oninput = () => { course.title = title.value; save(); };
  const questions = course.weeks.reduce((n, w) => n + w.questions.length, 0);

  const top = row(root);
  button(top, '👁 See it as a student', () => go({ v: 'course', src: 'own', id: course.id }));
  button(top, '📊 See results', () => go({ v: 'results', id: course.id }));
  cloud.editPanel(root, { course, go, redraw, state: S, save });
  const how = el('details', { open: !!view.how }, root);
  el('summary', {}, how, 'How do students get this?');
  const ol = el('ol', {}, how);
  el('li', {}, ol, 'Add questions to a week below.');
  el('li', {}, ol, 'For results that come in by themselves: where “Online class” appears above, press “Publish this course” and give students the joining link.');
  el('li', {}, ol, 'For practice without sign-in: press “Copy practice link” on a week and paste it into an email or your course page. Students send you their results, and you paste them into “See results”.');
  el('p', { className: 'muted' }, how, 'In a practice link the answers travel inside the link, so someone determined could read them. Use it for practice and completion credit, not exams.');

  if (view.note) { const n = say(root, view.note, view.tone || ''); setTimeout(() => n.scrollIntoView({ block: 'nearest' }), 0); }

  course.weeks.forEach((week, w) => {
    const box = el('section', { className: 'p-week' }, root);
    const head = row(box);
    const name = el('input', { type: 'text', value: week.title, maxLength: 120, className: 'p-weekname' }, head);
    name.setAttribute('aria-label', 'Name of this week');
    name.oninput = () => { week.title = name.value; save(); };
    const due = el('input', { type: 'date', value: week.due || '' }, el('label', { className: 'muted' }, head, 'Due '));
    due.onchange = () => { if (due.value) week.due = due.value; else delete week.due; save(); };

    if (!week.questions.length) el('p', { className: 'muted' }, box, 'No questions yet.');
    week.questions.forEach((q, i) => {
      const line = row(box, 'p-item');
      const what = el('div', {}, line);
      el('b', {}, what, `${i + 1}. ${titleOf(q)}`);
      el('small', { className: 'muted' }, what, `${TYPES[q.type].name}${q.type === 'tree' && q.keys.length > 1 ? `, ${q.keys.length} accepted answers` : ''}`);
      button(line, 'Change', () => go(q.type === 'tree' ? { v: 'tree', id: course.id, wid: week.id, qid: q.id } : { v: 'form', id: course.id, wid: week.id, type: q.type, qid: q.id }));
      const up = button(line, '↑', () => { week.questions.splice(i - 1, 0, ...week.questions.splice(i, 1)); save(); redraw(); });
      up.disabled = !i; up.setAttribute('aria-label', 'Move up');
      button(line, 'Delete', () => { S.removed = { cid: course.id, wid: week.id, i, q: week.questions.splice(i, 1)[0] }; save(); redraw(); });
    });
    if (S.removed?.cid === course.id && S.removed.wid === week.id && S.removed.q) {
      button(row(box), `Undo: put back “${titleOf(S.removed.q).slice(0, 40)}”`, () => { week.questions.splice(S.removed.i, 0, S.removed.q); S.removed = null; save(); redraw(); });
    }

    // things brought in from old files that still need something
    for (const t of week.todo || []) {
      const line = row(box, 'p-item p-todo');
      const what = el('div', {}, line);
      el('b', {}, what, t.sentence);
      el('small', {}, what, '⚠ Not ready, students will not see it. ' + t.why);
      button(line, t.key ? 'Open and fix' : 'Draw its answer', () => go({ v: 'tree', id: course.id, wid: week.id, todoId: t.id, sentence: t.sentence, key: t.key }), 'strong');
      button(line, 'Delete', () => { week.todo = week.todo.filter(x => x !== t); save(); redraw(); });
    }

    const add = row(box);
    button(add, '+ Add a question', () => go({ v: 'pick', id: course.id, wid: week.id }), 'strong');
    button(add, '+ Pick from ready-made questions', () => go({ v: 'bank', id: course.id, wid: week.id }));
    const give = row(box);
    const link = button(give, '🔗 Copy practice link', async () => {
      const url = location.origin + location.pathname + '#course=' + await pack(shareable(course, week.id));
      await copyText(url, `Link for ${week.title} copied. Paste it into an email or your course page.`);
    });
    link.disabled = !week.questions.length;
    if (course.weeks.length > 1) button(give, 'Delete this week', () => {
      if ((week.questions.length || week.todo?.length) && !ask(`Delete ${week.title} and everything in it?`)) return;
      course.weeks.splice(w, 1); save(); redraw();
    }, 'p-quiet');
  });
  button(row(root), '+ Add a week', () => { if (course.weeks.length < MAX_WEEKS) { newWeek(course); save(); redraw(); } });

  el('h2', {}, root, 'Bring in old worksheets');
  el('p', { className: 'muted' }, root, 'Word, text or LaTeX files with bracketed trees or sentences, pictures of drawn trees, or saved assignments. Choose several at once: each file becomes its own week.');
  const bar = row(root);
  fileInput(bar, 'Choose files…', '.docx,.txt,.tex,.md,.json,.pdf,image/*', true, files => importFiles(course, files), 'strong');
  const pasted = el('details', {}, root);
  el('summary', {}, pasted, 'Or paste text');
  const t = el('textarea', { rows: 4 }, pasted);
  t.setAttribute('aria-label', 'Text to bring in');
  button(row(pasted), 'Bring it in', () => { if (t.value.trim()) bringIn(course, [{ name: '', text: t.value }]); });

  el('h2', {}, root, 'The whole course');
  el('label', { className: 'f' }, root, '');
  const need = el('select', {}, el('label', {}, row(root), 'A skill is passed when a student gets it right in '));
  for (const n of [1, 2, 3]) el('option', { value: n }, need, n === 1 ? 'one question' : `${n} different questions`);
  need.value = course.need;
  need.onchange = () => { course.need = +need.value; save(); };
  const all = row(root);
  const whole = button(all, 'Copy one practice link for all weeks', async () => {
    const url = location.origin + location.pathname + '#course=' + await pack(shareable(course));
    if (url.length > 30000 && !ask('This link is very long, and some email programs will cut it. Copy it anyway? (A week’s link, or the file for students, is safer.)')) return;
    await copyText(url, 'Link copied');
  });
  whole.disabled = !questions;
  const file = button(all, 'Save a file for students', () => downloadText(fileName(course.title) + '-for-students.json', 'application/json', JSON.stringify(shareable(course))));
  file.disabled = !questions;
  button(all, 'Save a backup of this course', () => downloadText(fileName(course.title) + '.json', 'application/json', JSON.stringify(course)));
  el('p', { className: 'muted' }, root, 'Your course is kept in this browser only. Save a backup now and then.');
  button(row(root), 'Delete this course', () => {
    if (!ask(`Delete “${course.title}”, its questions and the results you have collected? It cannot be undone.`)) return;
    delete S.own[course.id]; delete S.submissions[course.id]; save(); go({ v: 'home' });
  }, 'p-quiet');
}

// The questions of one item in a learning system. Every change is sent as soon as it is made: there is nothing to forget.
function ltiEditPage(root, course) {
  button(row(root), '← Done', () => go({ v: 'home' }), 'p-back');
  el('h1', {}, root, 'Edit these questions');
  el('p', { className: 'muted' }, root, 'Changes are saved by themselves, and students see them the next time they open this. A student who has already answered a question you change will need to answer it again.');
  const status = el('div', {}, root);
  sendEdit(course, status);
  for (const week of course.weeks) {
    if (!week.questions.length) el('p', { className: 'muted' }, root, 'No questions.');
    week.questions.forEach((q, i) => {
      const line = row(root, 'p-item');
      const what = el('div', {}, line);
      el('b', {}, what, `${i + 1}. ${titleOf(q)}`);
      el('small', { className: 'muted' }, what, TYPES[q.type].name);
      button(line, 'Change', () => go(q.type === 'tree' ? { v: 'tree', id: course.id, wid: week.id, qid: q.id } : { v: 'form', id: course.id, wid: week.id, type: q.type, qid: q.id }));
      const up = button(line, '↑', () => { week.questions.splice(i - 1, 0, ...week.questions.splice(i, 1)); redraw(); });
      up.disabled = !i; up.setAttribute('aria-label', 'Move up');
      button(line, 'Delete', () => { S.removed = { cid: course.id, wid: week.id, i, q: week.questions.splice(i, 1)[0] }; redraw(); });
    });
    if (S.removed?.cid === course.id && S.removed.wid === week.id && S.removed.q) {
      button(row(root), `Undo: put back “${titleOf(S.removed.q).slice(0, 40)}”`, () => { week.questions.splice(S.removed.i, 0, S.removed.q); S.removed = null; redraw(); });
    }
    const add = row(root);
    button(add, '+ Add a question', () => go({ v: 'pick', id: course.id, wid: week.id }), 'strong');
    button(add, '+ Pick from ready-made questions', () => go({ v: 'bank', id: course.id, wid: week.id }));
  }
}
let ltiSent = '';                                                                  // the questions as the server has them
async function sendEdit(course, status) {
  const now = JSON.stringify(course.weeks);
  if (now === ltiSent) return;
  if (!course.weeks.some(w => w.questions.length)) return void say(status, 'Not saved: keep at least one question. Students still see the old ones.', 'fail');
  say(status, 'Saving…');
  try {
    await ltiCall('/lti/edit', { pick: lti.pick, id: course.id, course }, lti.token);
    ltiSent = now;
    lti.course = { ...lti.course, weeks: course.weeks };
    try { sessionStorage.setItem('trees-studio-lti ' + ltiCode, JSON.stringify(lti)); } catch (e) { /* storage blocked */ }
    status.textContent = '';
    say(status, '✓ Saved', 'pass');
  } catch (e) {
    status.textContent = '';
    say(status, 'Not saved. ' + e.message, 'fail');
    button(row(status), 'Try again', redraw);
  }
}

// ---------------------------------------------------------------- adding questions
function pickPage(root) {
  const course = S.own[view.id];
  crumb(root, course.title, { v: 'edit', id: course.id });
  el('h1', {}, root, 'What kind of question?');
  for (const [subject, name] of Object.entries(SUBJECTS)) {
    el('h2', {}, root, name);
    for (const [type, t] of Object.entries(TYPES)) {
      if (t.subject !== subject) continue;
      const box = card(root);
      button(box, t.name, () => go(type === 'tree' ? { v: 'tree', id: course.id, wid: view.wid } : { v: 'form', id: course.id, wid: view.wid, type }), 'p-title');
      el('div', { className: 'muted' }, box, t.about);
    }
  }
}

function bankPage(root) {
  const course = S.own[view.id], week = weekOf(course, view.wid);
  crumb(root, course.title, { v: 'edit', id: course.id });
  el('h1', {}, root, `Pick questions for ${week.title}`);
  const chosen = new Set();
  let add;
  const count = () => { add.textContent = chosen.size ? `Add ${plural(chosen.size, 'question')}` : 'Tick some questions first'; add.disabled = !chosen.size; };
  for (const t of templates) {
    const d = el('details', {}, root);
    el('summary', {}, d, t.title);
    for (const w of t.weeks) {
      el('h3', {}, d, w.title);
      for (const q of w.questions) {
        const l = el('label', { className: 'p-check' }, d);
        const c = el('input', { type: 'checkbox' }, l);
        l.append(` ${titleOf(q)} `);
        el('small', { className: 'muted' }, l, TYPES[q.type].name);
        c.onchange = () => { if (c.checked) chosen.add(q); else chosen.delete(q); count(); };
      }
    }
  }
  add = button(row(root, 'p-row p-sticky'), '', () => {
    try { for (const q of chosen) addQuestion(course, week, { ...JSON.parse(JSON.stringify(q)), id: newId() }); } catch (e) { window.alert(e.message); }
    save(); go({ v: 'edit', id: course.id, note: `Added ${plural(chosen.size, 'question')} to ${week.title}.`, tone: 'pass' });
  }, 'strong');
  count();
}

function formPage(root) {
  const course = S.own[view.id], week = weekOf(course, view.wid);
  const old = view.qid ? week.questions.find(q => q.id === view.qid) : null;
  const type = TYPES[view.type];
  crumb(root, course.title, { v: 'edit', id: course.id });
  el('h1', {}, root, type.name);
  el('p', { className: 'muted' }, root, type.about);
  const read = form(root, view.type, view.draft || old);
  const out = el('div', {}, root);
  const build = () => {
    out.textContent = '';
    try { return readQuestion({ ...read(), type: view.type, id: old?.id || newId() }); } catch (e) { say(out, 'Not ready yet. ' + e.message, 'fail'); return null; }
  };
  const bar = row(root);
  button(bar, old ? 'Save' : `Add to ${week.title}`, () => {
    const q = build();
    if (!q) return;
    try { addQuestion(course, week, q, old?.id); } catch (e) { say(out, e.message, 'fail'); return; }
    save(); go({ v: 'edit', id: course.id, note: `Saved: ${titleOf(q)}`, tone: 'pass' });
  }, 'strong');
  button(bar, 'Try it as a student', () => {
    const q = build();
    if (!q) return;
    out.textContent = '';
    const box = card(out);
    const w = widget(box, q);
    const res = el('div');
    button(row(box), 'Check', () => { res.textContent = ''; const r = checkAnswer(q, w.get()); say(res, r.message, r.pass ? 'pass' : 'fail'); w.show(res, r); }, 'strong');
    box.append(res);
  });
  root.append(out);
}

// The answer to a tree question is drawn in the same editor students use.
function treePage(root) {
  const course = S.own[view.id], week = weekOf(course, view.wid);
  const old = view.qid ? week.questions.find(q => q.id === view.qid) : null;
  const sentence = view.sentence || old?.sentence;

  if (!sentence) {
    crumb(root, course.title, { v: 'edit', id: course.id });
    el('h1', {}, root, 'Draw a syntax tree');
    const i = el('input', { type: 'text', maxLength: 300, placeholder: 'Kim will see the dog' }, el('label', { className: 'f' }, root, 'Type the sentence students will draw'));
    const out = el('div', {}, root);
    const begin = () => {
      const words = i.value.trim().replace(/[.?!]+$/, '').split(/\s+/).filter(Boolean);
      if (!words.length) return say(out, 'Type the sentence first.', 'fail');
      go({ ...view, sentence: words.join(' ') }, { push: false });
    };
    button(row(root), 'Next: draw the correct tree →', begin, 'strong');
    i.addEventListener('keydown', e => { if (e.key === 'Enter') begin(); });
    el('p', { className: 'muted' }, root, 'Each word becomes one piece. Write endings separately if students should place them, such as “the dog -s bark”.');
    i.focus();
    return;
  }

  $('mk-title').textContent = 'The correct answer';
  button(row(side), '← ' + course.title, () => go({ v: 'edit', id: course.id }), 'p-back');
  el('div', { className: 'p-sentence' }, side, sentence);
  el('p', {}, side, 'Draw the tree a student should end up with: click a word, then a category, then a part. Join everything into one tree. If something moves, put a t where it started, click the t, press ↷ Arrow, and click what moved.');
  const draftKey = `answer/${old?.id || view.todoId || 'new'}/${sentence}`;
  const start = view.key || old?.keys[0];
  const words = sentence.split(/\s+/);
  const out = el('div');
  const bar = row(side);

  const finish = keys => {
    const q = { id: old?.id || newId(), type: 'tree', sentence, keys };
    try { addQuestion(course, week, q, old?.id); } catch (e) { say(out, e.message, 'fail'); return; }
    if (view.todoId) week.todo = (week.todo || []).filter(t => t.id !== view.todoId);
    delete S.drafts[draftKey]; save();
    go({ v: 'edit', id: course.id, note: `Saved: ${sentence}`, tone: 'pass' });
  };
  const take = accept => {
    out.textContent = '';
    const trees = TS.editor.trees();
    if (trees.length !== 1) return say(out, `There are ${trees.length} separate pieces. Join them into one tree first.`, 'fail');
    if (trees[0].word) return say(out, 'Build the tree over the words first.', 'fail');
    const read = copiesToTraces(trees[0], TS.editor.arrows());
    const drawn = withoutFullStop(indexArrows(read.tree, read.arrows));
    const full = completeKey(drawn);
    const use = tree => {
      const key = toBracket(tree);
      const problems = keyProblems(key);
      out.textContent = '';
      if (problems.length) {
        const box = say(out, 'This tree cannot be the answer yet:', 'fail');
        const ul = el('ul', {}, box);
        for (const p of problems) el('li', {}, ul, p);
        return;
      }
      accept(key);
    };
    if (!full.added.length || keyProblems(toBracket(full.tree)).length) return use(drawn);
    const box = say(out, 'Your tree skips a level: ' + [...new Set(full.added)].join('; ') + '. A student who draws it in full would be marked wrong.', 'fail');
    const r = row(box);
    button(r, 'Add the missing levels', () => use(full.tree), 'strong');
    button(r, 'Keep my tree as it is', () => use(drawn));
  };

  button(bar, old ? 'Save this answer' : 'Save question', () => take(key => finish(old ? [key, ...old.keys.slice(1).filter(k => k !== key)] : [key])), 'strong');
  if (old) button(bar, 'Save as another correct answer', () => take(key => {
    if (old.keys.includes(key)) return say(out, 'That answer is already accepted.', 'fail');
    finish([...old.keys, key].slice(0, 8));
  }));
  button(row(side), 'Start the drawing again', () => { delete S.drafts[draftKey]; save(); go({ ...view, key: undefined, blank: true }, { push: false }); }, 'p-quiet');
  side.append(out);
  const typed = el('details', {}, side);
  el('summary', {}, typed, 'I would rather type brackets');
  const t = el('textarea', { rows: 4, value: start || '', placeholder: '[TP [NP [N\' [N Kim]]] [T\' [T will] [VP [V\' [V sleep]]]]]' }, typed);
  t.setAttribute('aria-label', 'The answer in brackets');
  button(row(typed), 'Use these brackets', () => {
    out.textContent = '';
    const { trees, error } = TS.editor.parse(t.value.trim());
    if (error || trees?.length !== 1 || trees[0].word) return say(out, error || 'That is not one tree.', 'fail');
    const a = assess(trees[0]);
    const have = wordsOf(a.key).join(' ').toLowerCase();
    if (have !== sentence.toLowerCase()) return say(out, `Those brackets are over “${have}”, not “${sentence}”.`, 'fail');
    if (a.status === 'problem') return say(out, a.why, 'fail');
    const key = a.status === 'levels' ? a.full : a.key;
    finish(old ? [key, ...old.keys.slice(1).filter(k => k !== key)] : [key]);
  });

  openWords(words, view.blank ? S.drafts[draftKey] : S.drafts[draftKey] || (start ? docFrom(start) : null), doc => { S.drafts[draftKey] = doc; save(); }, true);
}

// A bracketed answer laid out as a drawing to be changed.
function docFrom(key) {
  const { trees } = TS.editor.parse(key);
  if (!trees) return null;
  let n = 1;
  const copy = node => ({ id: n++, label: node.label, ...(node.word ? { word: true } : {}), ...(node.tri ? { tri: true } : {}), children: node.children.map(copy) });
  const roots = [copy(trees[0])];
  return { nextId: n, roots, arrows: [] };
}

// ---------------------------------------------------------------- bringing in old files
const parseTree = src => TS.editor.parse(src);

function bringIn(course, sources, extraNotes = []) {
  const notes = [...extraNotes];
  let added = 0, waiting = 0;
  for (const s of sources) {
    const r = s.questions ? s : importText(s.text, parseTree);
    notes.push(...r.notes.map(n => (s.name ? `${s.name}: ${n}` : n)));
    if (!r.questions.length && !r.todo.length) continue;
    // one week to a file; the empty week a new course starts with is used first
    let week = course.weeks.find(w => !w.questions.length && !w.todo?.length && /^Week \d+$/.test(w.title));
    if (!week) { if (course.weeks.length >= MAX_WEEKS) { notes.push('The course is full.'); break; } week = newWeek(course); }
    if (s.name) week.title = s.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 120);
    for (const q of r.questions) { if (week.questions.length < MAX_QUESTIONS) { week.questions.push(q); added++; } }
    if (r.todo.length) { week.todo = [...(week.todo || []), ...r.todo].slice(0, 100); waiting += r.todo.length; }
  }
  save();
  go({ v: 'edit', id: course.id, note: [`Brought in ${plural(added, 'question')}${waiting ? `, and ${plural(waiting, 'item')} marked ⚠ that need you` : ''}.`, ...notes].join('\n'), tone: added ? 'pass' : 'fail' }, { push: false });
}

async function importFiles(course, files) {
  const sources = [], notes = [], pictures = [];
  for (const f of files) {
    try {
      if (f.size > 30e6) throw new Error('is too big.');
      if (/^image\//.test(f.type)) pictures.push({ name: f.name, blob: f });
      else if (/\.docx$/i.test(f.name)) {
        const d = await readDocx(await f.arrayBuffer());
        const found = findTrees(d.text);
        if (found.trees.length || found.broken.length || !d.pictures.length) sources.push({ name: f.name, text: d.text });
        for (const p of d.pictures) pictures.push({ name: `${p.name} in ${f.name}`, blob: new Blob([p.bytes], { type: p.type }) });
      } else if (/\.json$/i.test(f.name)) {
        const c = readCourse(JSON.parse(await f.text()));
        for (const w of c.weeks) sources.push({ name: c.weeks.length > 1 ? w.title : c.title, questions: w.questions.map(q => ({ ...q, id: newId() })), todo: [], notes: [] });
      } else if (/\.(txt|tex|md|text)$/i.test(f.name)) sources.push({ name: f.name, text: await f.text() });
      else throw new Error(/\.pdf$/i.test(f.name) ? 'is a PDF, which cannot be read. Open it, select all the text, copy it, and use “Or paste text”. Or take screenshots of the trees and choose those.'
        : 'is not a kind of file that can be read. Use Word (.docx), text, LaTeX, assignment files or pictures.');
    } catch (e) { notes.push(e instanceof SyntaxError ? `${f.name} is not a course file.` : `${f.name}: ${e.message}`); }
  }
  if (pictures.length) sources.push(...await readPictures(pictures, notes));
  bringIn(course, sources, notes);
}

async function readPictures(pictures, notes) {
  if (!TS.PHOTO_ENDPOINT) { notes.push('Pictures cannot be read here.'); return []; }
  if (TS.account && !TS.account.check()) { notes.push('Reading pictures needs photo access, so they were left out.'); return []; }
  if (!ask(`${plural(pictures.length, 'picture')} will be sent to an AI reader (Claude, from Anthropic) to be turned into trees. Do not send anything with student names or private material. Send them?`)) return [];
  const todo = [];
  for (const [i, p] of pictures.entries()) {
    TS.toast(`Reading picture ${i + 1} of ${pictures.length}…`);
    try {
      const image = await TS.photoToJpeg(p.blob);
      let r, d;
      for (let tries = 0; ; tries++) {
        r = await fetch(TS.PHOTO_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', ...TS.account?.headers() }, body: JSON.stringify({ image, media_type: 'image/jpeg' }) });
        d = await r.json().catch(() => ({}));
        if (r.status !== 429 || tries === 3) break;
        await new Promise(done => setTimeout(done, 20000));
      }
      if (TS.account?.refused(r.status, d.error)) break;
      const parsed = r.ok && d.tree ? TS.editor.parse(d.tree) : null;
      if (!parsed?.trees || parsed.trees.length !== 1) { todo.push({ id: newId(), sentence: p.name, why: d.error || 'Could not read this picture.' }); continue; }
      const a = assess(parsed.trees[0], { movement: !!(d.arrows || []).length });
      // a picture is never trusted without a look
      todo.push({ id: newId(), sentence: wordsOf(a.key).join(' ') || p.name, key: a.full || a.key, why: `Read from ${p.name}: open it and check it against your original.` });
    } catch (e) { todo.push({ id: newId(), sentence: p.name, why: 'Could not read this picture.' }); }
  }
  return [{ name: '', questions: [], todo, notes: [] }];
}

// ---------------------------------------------------------------- results
function resultsPage(root) {
  const course = S.own[view.id];
  crumb(root, course.title, { v: 'edit', id: course.id });
  el('h1', {}, root, 'Results');
  cloud.resultsPanel(root, { course, go });
  const kept = (S.submissions[course.id] ||= []);
  el('h2', {}, root, 'Add results students sent you');
  el('p', { className: 'muted' }, root, 'For students who used a practice link or file. Online class results come in by themselves. Paste emails or messages here (many at once is fine), or choose the attached files.');
  const t = el('textarea', { rows: 5, placeholder: '[TREE-RESULTS … END]' }, root);
  t.setAttribute('aria-label', 'Results from students');
  const out = el('div');
  const take = async text => {
    const { results, errors } = await readResults(text);
    const other = results.filter(r => r.course !== course.id);
    let added = 0;
    for (const r of results) if (r.course === course.id && !kept.some(k => JSON.stringify(k) === JSON.stringify(r))) { kept.push(r); added++; }
    save();
    const note = [added ? `Added ${plural(added, 'set')} of results.` : 'Nothing new to add.',
      other.length ? `${plural(other.length, 'set belongs', 'sets belong')} to another course (${other[0].title}).` : '', ...errors].filter(Boolean).join(' ');
    go({ ...view, note, tone: added ? 'pass' : 'fail' }, { push: false });
  };
  const bar = row(root);
  button(bar, 'Add them', () => take(t.value), 'strong');
  fileInput(bar, 'Choose files…', '.txt,.json,.eml', true, async files => take((await Promise.all(files.map(f => f.text()))).join('\n')));
  if (view.note) say(root, view.note, view.tone);
  root.append(out);

  const rows = gradebook(course, kept);
  if (!rows.length) return;
  el('h2', {}, root, `From results sent to you: ${plural(rows.length, 'student')}`);
  const wrap = el('div', { className: 'p-scroll' }, root);
  const table = el('table', { className: 'p-table p-book' }, wrap);
  const head = el('tr', {}, table);
  for (const h of ['Student', ...course.weeks.map(w => w.title), 'Skills passed', 'Tries', 'Sent']) el('th', {}, head, h);
  for (const r of rows) {
    const tr = el('tr', {}, table);
    el('td', {}, tr, r.number ? `${r.name} (${r.number})` : r.name);
    for (const w of r.weeks) el('td', { className: w.total && w.done === w.total ? 'good' : '' }, tr, `${w.done}/${w.total}`);
    el('td', { title: r.skills.map(s => `${s.name}: ${s.passed ? 'passed' : `${s.count} of ${s.need}`}`).join('\n') }, tr, `${r.passed}/${r.skills.length}`);
    el('td', {}, tr, String(r.tries));
    el('td', {}, tr, r.date);
  }
  el('p', { className: 'muted' }, root, 'Answers are marked again here against your questions. It cannot show who did the work.');
  const tools = row(root);
  button(tools, 'Download as a spreadsheet (CSV)', () => downloadText(fileName(course.title) + '-results.csv', 'text/csv', '\ufeff' + toCsv(course, rows)), 'strong');
  button(tools, 'Clear these results', () => { if (ask('Remove every result collected for this course?')) { delete S.submissions[course.id]; save(); redraw(); } }, 'p-quiet');
}

function joinPage(root) {
  crumb(root, 'Teaching home', { v: 'home' });
  el('h1', {}, root, 'Join a class');
  cloud.joinPanel(root, { code: view.code, receive, state: S, save });
}

// ---------------------------------------------------------------- one student, try by try
function studentPage(root) {
  const { id, user } = view;
  button(row(root), '← All students', () => go({ v: ltiCode ? 'class' : 'results', id }), 'p-back');
  const box = el('div', {}, root);
  say(box, 'Loading…');
  cloud.student(id, user).then(d => {
    if (!box.isConnected) return;
    box.textContent = '';
    el('h1', {}, box, d.name);
    el('p', { className: 'muted' }, box, [d.number, d.email].filter(Boolean).join(' · '));
    for (const w of d.weeks) {
      el('h2', {}, box, w.title);
      for (const item of w.questions) studentQuestion(box, item);
    }
  }).catch(e => { box.textContent = ''; say(box, e.message, 'fail'); });
}
function studentQuestion(parent, { question: q, done, tries, unrecorded, lastAnswer }) {
  const wrong = tries.filter(t => !t.pass).length;
  const d = el('details', { className: 'p-card' }, parent);
  el('summary', {}, d, `${done ? '✓' : tries.length || unrecorded ? '✗' : '–'} ${titleOf(q)}: ${tries.length || unrecorded ? `${plural(tries.length + unrecorded, 'try', 'tries')}${wrong ? `, ${wrong} wrong` : ''}` : 'not tried'}`);
  // what the student saw: the answer as it stood, coloured as the marking coloured it
  const answered = (box, answer) => {
    let r = null;
    try { r = checkAnswer(q, answer); } catch (e) { /* shown without colours */ }
    if (q.type === 'tree') {
      const svg = answer?.tree && TS.editor.picture(answer.tree, new Map((r?.detail?.nodes || []).map(n => [n.id, n.status])));
      if (svg) { svg.setAttribute('class', 'p-picture'); box.appendChild(svg); }
      else el('p', {}, box, answer?.tree || 'No tree');
    } else {
      // the question filled in as they had it, and not to be changed
      const shown = el('div', { inert: true }, box);
      // (an id of its own for each copy: copies sharing one would share their buttons, and lose the ticks)
      const w = widget(shown, { ...redact(q), id: q.id + '-' + d.querySelectorAll('[inert]').length }, answer);
      if (r && !r.unready) w.show(shown, r);
      if (q.type === 'choice') for (const label of shown.querySelectorAll('.p-choices label')) {
        if (label.querySelector('input').checked) label.classList.add(q.correct.includes(q.options.indexOf(label.textContent)) ? 'right' : 'wrong');
      }
    }
  };
  // fetched only when opened: a class has many answers, and a drawing is made for each
  d.addEventListener('toggle', () => {
    if (!d.open || d.dataset.drawn) return;
    d.dataset.drawn = '1';
    if (unrecorded) el('p', { className: 'muted' }, d, `${plural(unrecorded, 'earlier try was', 'earlier tries were')} made before answers were recorded one by one.`);
    if (lastAnswer) { el('h3', {}, d, 'Last answer'); answered(d, lastAnswer); }
    tries.forEach((t, i) => {
      el('h3', { className: t.pass ? 'good' : 'bad' }, d, `${t.pass ? '✓ Right' : '✗ Wrong'}: try ${unrecorded + i + 1}, ${new Date(t.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`);
      if (t.old) el('p', { className: 'muted' }, d, 'You have changed this question since.');
      else answered(d, t.answer);
      const [message, ...notes] = t.notes;
      say(d, (t.pass ? '✓ ' : '') + message, t.pass ? 'pass' : 'fail');
      if (notes.length) { const ul = el('ul', { className: 'p-notes' }, d); for (const n of notes) el('li', {}, ul, n); }
    });
    if (!tries.length && !unrecorded) el('p', { className: 'muted' }, d, 'Nothing checked yet.');
  });
}
// the same list of students, for an instructor inside their learning system
function classPage(root) {
  const course = S.own[view.id];
  if (!course) return go({ v: 'home' }, { push: false });
  button(row(root), '← ' + course.title, () => go({ v: 'home' }), 'p-back');
  el('h1', {}, root, 'What students did');
  cloud.resultsPanel(root, { course, go, embedded: true });
}

const VIEWS = { student: studentPage, class: classPage, home, course: coursePage, lab: labPage, q: questionPage, handin: handInPage, start: startPage, edit: editPage,
  pick: pickPage, bank: bankPage, form: formPage, tree: treePage, results: resultsPage, join: joinPage };

// ---------------------------------------------------------------- opened from a learning system
let ltiProblem = '';
function ltiHome(root) {
  if (!lti) { el('p', { className: ltiProblem ? 'p-say fail' : 'muted' }, root, ltiProblem || 'Opening…'); return; }
  if (lti.mode !== 'pick') {
    view = { v: 'course', src: lti.mode === 'student' ? 'joined' : 'own', id: lti.course.id };
    return coursePage(root);
  }
  el('h1', {}, root, 'Add exercises to your course');
  el('p', { className: 'muted' }, root, 'Pick a subject, then press Add beside one week. Students do it inside your course, it is marked for them, and the mark goes to your gradebook.');
  const out = el('div');
  const add = async (course, week) => {
    out.textContent = '';
    say(out, 'Adding…');
    try {
      const d = await ltiCall('/lti/pick', { week, ...course }, lti.token);
      // the learning system takes its answer as a form sent from this page
      const f = el('form', { method: 'post', action: d.url, hidden: true }, document.body);
      el('input', { type: 'hidden', name: 'JWT', value: d.jwt }, f);
      f.submit();
    } catch (e) { out.textContent = ''; say(out, e.message, 'fail'); }
  };
  // one line for each course, opened to show its weeks, so the whole choice fits on a screen
  const list = (parent, title, weeks, source, open = false) => {
    const d = el('details', { className: 'p-card', open }, parent);
    el('summary', {}, d, title);
    for (const w of weeks.filter(w => w.questions)) {
      const line = row(d, 'p-row p-pick');
      el('span', {}, line, `${w.title} (${plural(w.questions, 'question')})`);
      button(line, 'Add', () => add(source, w.id), 'strong').setAttribute('aria-label', 'Add ' + w.title);
    }
  };
  root.append(out);
  for (const c of lti.mine || []) list(root, c.title, c.weeks.map(w => ({ id: w.id, title: w.title, questions: w.questions.length })), { course: c }, true);
  el('h2', {}, root, 'Ready-made exercises');
  for (const t of lti.readyMade) list(root, t.title, t.weeks, { template: t.id });
  el('h2', {}, root, 'Or use your own questions');
  el('p', { className: 'muted' }, root, 'Only if you have made a course on lingonline.org: open it there, press “Save a backup of this course”, then choose that file here.');
  fileInput(row(root), 'Choose a course file…', '.json', false, async ([f]) => {
    try { lti.mine = [readCourse(JSON.parse(await f.text()))]; redraw(); }
    catch (e) { out.textContent = ''; say(out, e instanceof SyntaxError ? 'That file is not a course.' : e.message, 'fail'); }
  });
}
async function ltiCall(path, body, token) {
  let r;
  try {
    r = await fetch(TS.PHOTO_ENDPOINT + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
  } catch (e) { throw new Error('No connection. Check your internet and try again.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Open it again from your course.');
  return d;
}
// swaps the launch code for a session and shows what was asked for
async function ltiStart() {
  openTeachTab();
  view = { v: 'home' };
  render();
  try {
    // the code works once: what it gave is kept for this window, so that reloading it still works
    const kept = 'trees-studio-lti ' + ltiCode;
    let d = null;
    try { d = JSON.parse(sessionStorage.getItem(kept)); } catch (e) { /* storage blocked */ }
    if (!d) {
      d = await ltiCall('/lti/session', { code: ltiCode });
      try { sessionStorage.setItem(kept, JSON.stringify(d)); } catch (e) { /* storage blocked */ }
    }
    const headers = () => ({ Authorization: 'Bearer ' + d.token });
    TS.account = { headers, signIn: () => TS.toast('Close this and open it again from your course'), check: () => false, refused: () => false };
    lti = d;
    if (d.mode === 'student') {
      S.joined = { [d.course.id]: d.course };
      const r = await ltiCall('/courses/list', {}, d.token);
      for (const e of r.enrolled) if (e.course.id === d.course.id) { S.joined[e.course.id] = e.course; S.progress[e.course.id] = e.progress; }
    } else if (d.mode === 'preview') {
      S.own = { [d.course.id]: readCourse(d.course) };
      ltiSent = JSON.stringify(S.own[d.course.id].weeks);
    }
    if (d.course) try { S.drafts = JSON.parse(localStorage.getItem(ltiDrafts())) || {}; } catch (e) { /* storage blocked */ }
    // questions without their answers can only be marked by the server
    if (d.mode === 'preview' && !d.answers) { lti = null; ltiProblem = 'Only the instructor who added this item can preview it. Students can open it as usual.'; }
  } catch (e) { ltiProblem = e.message; }
  view = { v: 'home' };
  history.replaceState({ teach: view }, '', location.search + '#teach');
  render();
}

// ---------------------------------------------------------------- start
if (TS?.editor) {
  load();
  const was = history.state?.teach;
  if (was) view = was;
  document.addEventListener('studio-tab', () => { if (onTab()) { if (history.state?.teach) view = history.state.teach; render(); } else { leave(); closeEditor(); } });
  window.addEventListener('popstate', e => { if (onTab()) { leave(); view = e.state?.teach || { v: 'home' }; render(); } });
  window.addEventListener('hashchange', fromLink);
  window.addEventListener('pagehide', leave);
  // another tab may have saved newer work: take it in, so this one never writes old work back over it
  window.addEventListener('storage', e => { if (e.key === STORE && e.newValue) try { S = JSON.parse(e.newValue); } catch (err) { /* ignore */ } });
  $('tab-teach').addEventListener('click', () => { if (view.v !== 'home' && $('tab-teach').classList.contains('on')) go({ v: 'home' }); }, true);
  $('tab-teach').hidden = false;
  // back from signing in: return to the page it was asked for on (done before account.js clears the address)
  let back = null;
  if (new URLSearchParams(location.search).has('signin')) try { back = JSON.parse(sessionStorage.getItem('trees-studio-return')); } catch (e) { /* none */ }
  if (ltiCode) ltiStart();
  else if (back) { openTeachTab(); view = back; history.replaceState({ teach: view }, '', '#teach'); render(); }
  else if (!(await fromLink()) && onTab()) { history.replaceState({ teach: view }, '', '#teach'); render(); }
}
