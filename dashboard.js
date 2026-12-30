// The owner's usage dashboard. It uses the sign-in made on the drawing page; the server decides who may see the figures.
const API = 'https://trees-photo.tree-studio.workers.dev';                  // as PHOTO_ENDPOINT in trees.js
const board = document.getElementById('board'), status = document.getElementById('status');
const el = (tag, attrs, parent, text) => {
  const e = Object.assign(document.createElement(tag), attrs);
  if (text !== undefined && text !== null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};
const num = n => Number(n).toLocaleString('en-GB');
const day = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const total = days => days.reduce((n, d) => n + d.n, 0);
const PLANS = { class30: 'Small class licence', class60: 'Big class licence', low: 'Low use', medium: 'Medium use', high: 'High use', pack: 'Photo bundle', free: 'Free list' };

function table(parent, heads, rows, none) {
  if (!rows.length) return el('p', { className: 'muted' }, parent, none);
  const t = el('table', {}, el('div', { className: 'scroll' }, parent));
  const row = (cells, tag) => {
    const tr = el('tr', {}, t);
    cells.forEach((c, i) => el(tag, { className: heads[i].startsWith('#') ? 'n' : '' }, tr, typeof c === 'number' ? num(c) : c ?? '–'));
  };
  row(heads.map(h => h.replace('#', '')), 'th');
  rows.forEach(r => row(r, 'td'));
}

// days or weeks (Monday to Sunday), as chosen at the top
let by = 'day', shown = null;
const monday = d => { const t = new Date(d); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
const bucket = d => (by === 'week' ? monday(d) : d);
const label = d => (by === 'week' ? 'Week of ' : '') + day(d);
const grouped = days => {
  const sums = new Map();
  for (const d of days) sums.set(bucket(d.day), (sums.get(bucket(d.day)) || 0) + d.n);
  return [...sums].map(([day, n]) => ({ day, n }));
};

// one series, so no legend: the heading names it
function chart(parent, what, daily, unit) {
  const days = grouped(daily), title = `${what} per ${by}`;
  const card = el('div', { className: 'card' }, parent), max = Math.max(1, ...days.map(d => d.n));
  el('h3', {}, card, title);
  const summary = `${num(total(days))} ${unit} in ${daily.length} days; busiest ${by} ${num(Math.max(0, ...days.map(d => d.n)))}`
    + (by === 'week' ? '. The first and last weeks may be part weeks' : '');
  const readout = el('p', { className: 'readout' }, card, summary);
  const bars = el('div', { className: 'chart' }, card);
  bars.setAttribute('role', 'img');
  bars.setAttribute('aria-label', `${title}: ${summary}`);
  for (const d of days) {
    const col = el('div', { tabIndex: 0, title: `${label(d.day)}: ${num(d.n)}` }, bars);
    el('i', {}, col).style.height = d.n ? `max(2px, ${100 * d.n / max}%)` : '0';
    col.onmouseenter = col.onfocus = () => { readout.textContent = `${label(d.day)}: ${num(d.n)} ${unit}`; };
    col.onmouseleave = col.onblur = () => { readout.textContent = summary; };
  }
  const axis = el('div', { className: 'axis' }, card);
  el('span', {}, axis, day(days[0].day)); el('span', {}, axis, day(days.at(-1).day));
  const more = el('details', {}, card);
  el('summary', {}, more, 'Show as a table');
  table(more, [by === 'week' ? 'Week from' : 'Day', '#' + unit[0].toUpperCase() + unit.slice(1)], days.map(d => [day(d.day), d.n]));
}

function section(title, part, fill) {
  el('h2', {}, board, title);
  if (part.error) return el('p', { className: 'bad' }, board, 'These figures could not be read: ' + part.error);
  if (part.off) return el('p', { className: 'muted' }, board, 'Not connected yet. See “The usage dashboard” in worker/README.md.');
  fill();
}
const card = title => { const c = el('div', { className: 'card' }, board); el('h3', {}, c, title); return c; };

// newest first, and within a day or week the country with most visits first
function whereWhen(rows) {
  const sums = new Map();
  for (const r of rows) {
    const key = bucket(r.day) + ' ' + r.country, s = sums.get(key) || { when: bucket(r.day), country: r.country, visits: 0, views: 0 };
    s.visits += r.visits; s.views += r.views; sums.set(key, s);
  }
  return [...sums.values()].sort((a, b) => b.when.localeCompare(a.when) || b.visits - a.visits).map(s => [label(s.when), s.country, s.visits, s.views]);
}

function draw(data) {
  shown = data;
  const { made, photos, people, online, visits } = data;
  board.textContent = '';
  status.textContent = `The last 30 days (UTC), as at ${new Date(made).toLocaleString('en-GB')}.`;

  const choice = el('div', { className: 'choice' }, board);
  choice.setAttribute('role', 'group');
  choice.setAttribute('aria-label', 'Show figures by');
  for (const [key, text] of [['day', 'By day'], ['week', 'By week']]) {
    const b = el('button', { type: 'button', onclick: () => { by = key; draw(shown); choice.isConnected || board.querySelector('[aria-pressed="true"]').focus(); } }, choice, text);
    b.setAttribute('aria-pressed', String(by === key));
  }

  const tiles = el('div', { className: 'tiles' }, board);
  const tile = (label, value) => { const t = el('div', { className: 'card tile' }, tiles); el('span', { className: 'muted' }, t, label); el('b', {}, t, value === undefined ? '–' : num(value)); };
  tile('Visits', visits.days && total(visits.days));
  tile('Photos read', photos.days && total(photos.days));
  tile('New accounts', people.days && total(people.days));
  tile('Accounts in all', people.total);
  tile('Online course places', online.courses?.reduce((n, c) => n + c.students, 0));

  section('Site visits', visits, () => {
    chart(board, 'Visits', visits.days, 'visits');
    const c = card(`Top countries (${num(visits.views)} page views in all)`);
    table(c, ['Country', '#Visits', '#Page views'], visits.countries.map(x => [x.country, x.visits, x.views]), 'No visits yet.');
    if (visits.where) table(card(`Countries by ${by}`), [by === 'week' ? 'Week' : 'Day', 'Country', '#Visits', '#Page views'], whereWhen(visits.where), 'No visits yet.');
  });

  section('Photo reads', photos, () => {
    chart(board, 'Photos read', photos.days, 'photos');
    const k = photos.kinds;
    el('p', { className: 'muted' }, board, `Trees ${num(k.tree || 0)} · glosses ${num(k.gloss || 0)} · IPA ${num(k.ipa || 0)} · rules ${num(k.rules || 0)}. Daily counts start from when the dashboard was switched on.`);
    table(card('Accounts that have read photos this month'), ['Account', 'Plan', '#Read', '#Monthly limit', '#Bought left'],
      photos.accounts.map(a => [a.email || '(no email)', PLANS[a.plan] || 'No plan', a.used, a.limit, a.credits]), 'No photos read this month.');
  });

  section('Classes and sign-ups', people, () => {
    chart(board, 'New accounts', people.days, 'accounts');
    table(card('Instructor licences'), ['Instructor', '#Students', '#Places', '#Photos used', '#Photo limit', 'Ends'],
      people.classes.map(c => [c.email, c.students, c.seats, c.used, c.limit, c.free ? 'Free' : c.until ? day(c.until) + ' ' + new Date(c.until).getUTCFullYear() : null]), 'No licences running.');
    table(card('Sales'), ['What', '#Number'], [
      ...people.monthly.map(m => [`${PLANS[m.plan] || m.plan}, paying monthly now`, m.n]),
      ...people.sold.map(s => [`${PLANS[s.plan] || s.plan}, sold in all`, s.n]),
    ], 'Nothing sold yet.');
  });

  section('Online courses', online, () => {
    table(card('Published courses'), ['Course', 'Teacher', '#Students', '#Answers', 'Last answer'],
      online.courses.map(c => [c.title, c.email, c.students, c.answers, c.active ? day(c.active) : null]), 'No courses published.');
  });
}

function ask(message, retry) {
  board.textContent = '';
  status.textContent = message;
  if (retry) el('button', { type: 'button', onclick: load }, board, 'Try again');
}

async function load() {
  let token = null;
  try { token = localStorage.getItem('trees-studio-session'); } catch (e) { /* storage blocked */ }
  if (!token) return ask('Sign in on the LingOnline drawing page first, then come back here.', true);
  status.textContent = 'Loading…';
  try {
    const r = await fetch(API + '/admin/stats', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}' });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) return ask('Your sign-in has run out. Sign in again on the drawing page, then come back.', true);
    if (r.status === 403 && d.id) return ask(`${d.error} To let it in, add this account ID to ADMIN_ACCOUNTS: ${d.id}`, true);
    if (!r.ok) return ask(d.error || 'The figures could not be loaded. The server may need updating.', true);
    draw(d);
  } catch (e) { ask('Could not reach the server. Check your connection.', true); }
}
load();
