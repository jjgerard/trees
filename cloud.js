// Online courses: join by code, marking on the server, and a gradebook that fills itself. All of it stays out of sight
// unless the service says online courses are switched on, so until then the page is as it was.
import { el, TS } from './widgets.js';
import { toCsv } from './course.js';

const API = TS?.PHOTO_ENDPOINT;
let config = null;
export async function available() {
  if (!API) return false;
  config ||= fetch(API + '/config').then(r => (r.ok ? r.json() : null)).catch(() => null);
  return !!(await config)?.courses;
}
const signedIn = () => !!TS.account?.headers().Authorization;

async function call(path, body) {
  let r;
  try {
    r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...TS.account?.headers() }, body: JSON.stringify(body) });
  } catch (e) { throw new Error('No connection. Check your internet and try again.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) TS.account?.signIn();
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Try again.');
  return d;
}

export const leave = id => call('/courses/leave', { id });
export const attempt = async (id, question, answer) => (await call('/courses/attempt', { id, question, answer })).result;

const button = (parent, label, run, className = '') => {
  const b = el('button', { type: 'button', className }, parent, label);
  b.onclick = async () => {
    b.disabled = true;
    const note = b.parentElement.parentElement.querySelector(':scope > .p-cloud-error');
    note?.remove();
    try { await run(); } catch (e) { el('div', { className: 'p-say fail p-cloud-error', role: 'alert' }, b.parentElement.parentElement, e.message); }
    b.disabled = false;
  };
  return b;
};
// a part of a page that appears only if online courses exist; draws again when someone signs in or out
function panel(root, draw) {
  const box = el('div', {}, root);
  const paint = () => { box.textContent = ''; draw(box); };
  available().then(yes => {
    if (!yes) return;
    paint();
    const again = () => { if (box.isConnected) paint(); else document.removeEventListener('studio-account', again); };
    document.addEventListener('studio-account', again);
  });
}
const needSignIn = (box, why) => {
  el('p', {}, box, why);
  button(el('div', { className: 'p-row' }, box), 'Sign in', () => TS.account?.signIn(), 'strong');
};

// Brings the person's online classes onto this computer.
async function sync({ state, save }) {
  const d = await call('/courses/list', {});
  for (const { course, progress } of d.enrolled) {
    state.joined[course.id] = course;
    const mine = (state.progress[course.id] ||= {});
    for (const [q, p] of Object.entries(progress)) if (!mine[q]?.ok) mine[q] = p;
  }
  save();
  return d;
}

export function homePanel(root, { go, state, save }) {
  panel(root, box => {
    el('h2', {}, box, 'Online classes');
    if (!signedIn()) return needSignIn(box, 'Have a class code? Sign in first. Your work is then saved for you on any computer.');
    const bar = el('div', { className: 'p-row' }, box);
    button(bar, 'Join with a class code', () => go({ v: 'join' }), 'strong');
    button(bar, 'Get my classes on this computer', async () => {
      const d = await sync({ state, save });
      if (!d.enrolled.length) TS.toast('You have not joined any online class yet');
      else go({ v: 'home' });
    });
  });
}

export function joinPanel(root, { code, state, save }) {
  panel(root, box => {
    if (!signedIn()) return needSignIn(box, 'Sign in to join. It is free. Use the same way of signing in each time.');
    const field = (label, value) => el('input', { type: 'text', value: value || '' }, el('label', { className: 'f' }, box, label));
    const c = field('Class code', code), name = field('Your full name', state.name), number = field('Student number (if you have one)', state.number);
    el('p', { className: 'muted' }, box, 'Your teacher will see your name, student number, email address, progress and every answer you check, right or wrong.');
    button(el('div', { className: 'p-row' }, box), 'Join the class', async () => {
      if (!name.value.trim()) throw new Error('Type your name first.');
      state.name = name.value.trim(); state.number = number.value.trim(); save();
      const d = await call('/courses/join', { code: c.value.trim(), name: state.name, number: state.number });
      await sync({ state, save });
      TS.toast(`You have joined ${d.title}`);
      history.pushState({ teach: { v: 'course', src: 'joined', id: d.id } }, '', '#teach');
      window.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    }, 'strong');
  });
}

export const student = (id, user) => call('/courses/student', { id, user });

export function editPanel(root, { course, redraw, state, save }) {
  panel(root, box => {
    el('h2', {}, box, 'Online class: results come in by themselves');
    if (!signedIn()) return needSignIn(box, 'Sign in to give students a class code. Their answers are then marked and kept for you, and they never receive the answers.');
    const on = state.published?.[course.id];
    if (on) {
      el('p', {}, box, 'Students join with this code:');
      el('div', { className: 'p-code' }, box, on.code);
      const bar = el('div', { className: 'p-row' }, box);
      button(bar, 'Copy the joining link', async () => { await navigator.clipboard.writeText(location.origin + location.pathname + '#join-course=' + on.code); TS.toast('Link copied'); });
    } else el('p', { className: 'muted' }, box, 'Publishing gives you a class code. Students sign in and type it.');
    const bar = el('div', { className: 'p-row' }, box);
    button(bar, on ? 'Send my latest changes to students' : 'Publish this course', async () => {
      const d = await call('/courses/publish', { course });
      (state.published ||= {})[course.id] = { code: d.code };
      save(); TS.toast(on ? 'Students now have your changes' : 'Published'); redraw();
    }, 'strong');
    if (on) button(bar, 'Take it offline', async () => {
      if (!window.confirm('Close the online class and delete every student’s online answers? Download the results first. This cannot be undone.')) return;
      await call('/courses/delete', { id: course.id });
      delete state.published[course.id]; save(); redraw();
    }, 'p-quiet');
  });
}

// `embedded`: inside a learning system the page is only this, so the table is shown at once and needs no heading
export function resultsPanel(root, { course, go, embedded = false }) {
  panel(root, box => {
    if (!embedded) el('h2', {}, box, 'Online class');
    if (!signedIn()) return needSignIn(box, 'Sign in to see the online gradebook.');
    const out = el('div', {}, box);
    const load = button(el('div', { className: 'p-row' }, box), embedded ? 'Refresh' : 'Show the latest results', async () => {
      const d = await call('/courses/gradebook', { id: course.id });
      out.textContent = '';
      if (!d.rows.length) { el('p', { className: 'muted' }, out, embedded ? 'No students have opened this yet.' : 'No students have joined yet.'); return; }
      const emails = d.rows.some(r => r.email);
      el('p', { className: 'muted' }, out, 'Press a student’s name to see every answer they checked.');
      const t = el('table', { className: 'p-table p-book' }, el('div', { className: 'p-scroll' }, out));
      const head = el('tr', {}, t);
      for (const h of ['Student', ...(emails ? ['Email'] : []), ...d.course.weeks.map(w => w.title), 'Skills passed', 'Tries']) el('th', {}, head, h);
      for (const r of d.rows) {
        const tr = el('tr', {}, t);
        const who = el('button', { type: 'button', className: 'p-link' }, el('td', {}, tr), r.number ? `${r.name} (${r.number})` : r.name);
        who.title = 'See every answer';
        who.onclick = () => go({ v: 'student', id: course.id, user: r.user });
        if (emails) el('td', {}, tr, r.email);
        for (const w of r.weeks) el('td', { className: w.total && w.done === w.total ? 'good' : '' }, tr, `${w.done}/${w.total}`);
        el('td', {}, tr, `${r.passed}/${r.skills.length}`);
        el('td', {}, tr, String(r.tries));
      }
      button(el('div', { className: 'p-row' }, out), 'Download as a spreadsheet (CSV)', async () => TS.download(new Blob(['\ufeff' + toCsv(d.course, d.rows)], { type: 'text/csv' }), 'results.csv'));
    }, embedded ? '' : 'strong');
    if (embedded) load.click();
  });
}
