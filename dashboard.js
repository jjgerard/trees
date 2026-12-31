// The owner's usage dashboard. It uses the sign-in made on the drawing page; the server decides who may see the figures.
const API = 'https://trees-photo.tree-studio.workers.dev';                  // as PHOTO_ENDPOINT in trees.js
const $ = id => document.getElementById(id);
const el = (tag, attrs, parent, text) => {
  const e = Object.assign(document.createElement(tag), attrs);
  if (text !== undefined && text !== null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};
const svg = (tag, attrs, parent, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};

const DAY = 864e5;
const iso = t => new Date(t).toISOString().slice(0, 10);
const num = n => Number(n).toLocaleString('en-GB');
const day = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fullDay = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const regions = new Intl.DisplayNames(['en-GB'], { type: 'region' });
const country = c => { try { return regions.of(c) || c; } catch (e) { return c || 'Unknown'; } };
const PLANS = { class30: 'Small class licence', class60: 'Big class licence', low: 'Low use', medium: 'Medium use', high: 'High use', pack: 'Photo bundle', free: 'Free list' };
const VIA = { google: 'Google', microsoft: 'Microsoft', email: 'Emailed code', lti: 'Learning system' };
const VIEWS = { overview: 'Overview', visitors: 'Visitors', photos: 'Photo reads', accounts: 'Accounts and sales', courses: 'Online courses' };
const RANGES = { today: 'Today', yesterday: 'Yesterday', 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days', custom: 'Choose dates' };
const TABLES = { sites: ['Site', k => k], countries: ['Country', country], pages: ['Page', k => k], referrers: ['Came from', k => k || 'Direct or unknown'],
  devices: ['Device', k => k], browsers: ['Browser', k => k], systems: ['Operating system', k => k] };

// what is being looked at
const state = { view: 'overview', range: '30', from: iso(Date.now() - 29 * DAY), to: iso(Date.now()), by: null, metric: 'visits', filters: {}, bots: false };
let data = null, asked = 0;

const dates = () => {
  const today = iso(Date.now()), back = n => iso(Date.now() - n * DAY);
  if (state.range === 'today') return { from: today, to: today };
  if (state.range === 'yesterday') return { from: back(1), to: back(1) };
  if (state.range === 'custom') return { from: state.from, to: state.to };
  return { from: back(state.range - 1), to: today };
};

// ---------------------------------------------------------------- grouping by hour, day, week or month (UTC)
const monday = d => { const t = new Date(d.slice(0, 10)); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return iso(t); };
const bucket = (t, by) => (by === 'hour' ? t : by === 'week' ? monday(t) : by === 'month' ? t.slice(0, 7) : t.slice(0, 10));
const label = (k, by) => (by === 'hour' ? `${day(k)}, ${k.slice(11, 16)}` : by === 'week' ? `Week of ${day(k)}`
  : by === 'month' ? new Date(k + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : day(k));
function group(points, by, value) {
  const sums = new Map();
  for (const p of points) { const k = bucket(p.t, by); sums.set(k, (sums.get(k) || 0) + p[value]); }
  return [...sums].map(([k, n]) => ({ k, n }));
}

// ---------------------------------------------------------------- the figures that can be charted
function metrics() {
  const { visits, photos, people } = data, list = [];
  const daily = days => days.map(d => ({ t: d.day, n: d.n }));
  if (visits.series) {
    for (const [key, name] of [['visits', 'Visits'], ['views', 'Page views']]) {
      list.push({ key, name, total: visits.now[key], before: visits.before[key], points: visits.series, earlier: visits.earlier, value: key, hours: visits.hourly });
    }
  }
  if (photos.days) list.push({ key: 'photos', name: 'Photos read', total: photos.days.reduce((n, d) => n + d.n, 0), before: photos.before, points: daily(photos.days), value: 'n' });
  if (people.days) list.push({ key: 'signups', name: 'New accounts', total: people.days.reduce((n, d) => n + d.n, 0), before: people.before, points: daily(people.days), value: 'n' });
  return list;
}

function change(now, before, parent) {
  if (!before) return el('small', { className: 'muted' }, parent, now ? 'Nothing earlier to compare' : '–');
  const p = Math.round(100 * (now - before) / before);
  el('small', { className: p > 0 ? 'good' : p < 0 ? 'bad' : 'muted' }, parent, `${p > 0 ? '▲' : p < 0 ? '▼' : ''} ${Math.abs(p)}% on the period before`);
}

// A line for this period and, where known, a dashed one for the period before; hover or arrow keys read off a point
function lineChart(parent, points, earlier, by, name) {
  const plot = el('div', { className: 'plot' }, parent);
  const W = Math.max(280, plot.clientWidth), H = 260, left = 40, right = 8, top = 10, bottom = 24;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, tabindex: 0, role: 'img', 'aria-label': `${name} by ${by}. Use the arrow keys to read each point.` }, plot);
  const most = Math.max(1, ...points.map(p => p.n), ...(earlier || []).map(p => p.n));
  const step = [1, 2, 5].flatMap(m => [0, 1, 2, 3, 4, 5].map(z => m * 10 ** z)).sort((a, b) => a - b).find(s => s * 4 >= most) || most;
  const max = step * Math.ceil(most / step);
  const x = i => left + (points.length === 1 ? (W - left - right) / 2 : i * (W - left - right) / (points.length - 1));
  const y = n => top + (1 - n / max) * (H - top - bottom);
  for (let v = 0; v <= max; v += step) {
    svg('line', { x1: left, x2: W - right, y1: y(v), y2: y(v), stroke: 'var(--line)' }, root);
    svg('text', { x: left - 6, y: y(v) + 4, 'text-anchor': 'end' }, root, num(v));
  }
  const ticks = Math.min(points.length, Math.max(2, Math.floor(W / 110)));
  for (let t = 0; t < ticks; t++) {
    const i = ticks === 1 ? 0 : Math.round(t * (points.length - 1) / (ticks - 1));
    svg('text', { x: x(i), y: H - 6, 'text-anchor': points.length === 1 ? 'middle' : t === 0 ? 'start' : t === ticks - 1 ? 'end' : 'middle' }, root, label(points[i].k, by));
  }
  const path = list => list.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.n)}`).join('');
  if (earlier) svg('path', { d: path(earlier.slice(0, points.length)), fill: 'none', stroke: 'var(--past)', 'stroke-width': 2, 'stroke-dasharray': '4 4' }, root);
  svg('path', { d: `${path(points)}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`, fill: 'var(--mark)', opacity: 0.1 }, root);
  svg('path', { d: path(points), fill: 'none', stroke: 'var(--mark)', 'stroke-width': 2, 'stroke-linejoin': 'round' }, root);
  if (points.length === 1) svg('circle', { cx: x(0), cy: y(points[0].n), r: 4, fill: 'var(--mark)' }, root);

  const cross = svg('line', { y1: top, y2: H - bottom, stroke: 'var(--muted)', visibility: 'hidden' }, root);
  const dot = svg('circle', { r: 4, fill: 'var(--mark)', stroke: 'var(--card)', 'stroke-width': 2, visibility: 'hidden' }, root);
  const tip = el('div', { className: 'tip', hidden: true }, plot);
  let at = 0;
  const show = i => {
    at = Math.max(0, Math.min(points.length - 1, i));
    cross.setAttribute('x1', x(at)); cross.setAttribute('x2', x(at)); dot.setAttribute('cx', x(at)); dot.setAttribute('cy', y(points[at].n));
    cross.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
    tip.textContent = ''; tip.hidden = false;
    el('div', {}, tip, `${label(points[at].k, by)}: ${num(points[at].n)}`);
    if (earlier?.[at]) el('div', { className: 'muted' }, tip, `${label(earlier[at].k, by)}: ${num(earlier[at].n)}`);
    const px = x(at) * plot.clientWidth / W;
    tip.style.left = Math.max(0, Math.min(plot.clientWidth - tip.offsetWidth, px + (px > plot.clientWidth / 2 ? -tip.offsetWidth - 10 : 10))) + 'px';
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); };
  root.onpointermove = root.onpointerdown = e => {
    const r = root.getBoundingClientRect();
    show(Math.round(((e.clientX - r.left) * W / r.width - left) / ((W - left - right) / Math.max(1, points.length - 1))));
  };
  root.onpointerleave = root.onblur = hide;
  root.onfocus = () => show(at);
  root.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(at + (e.key === 'ArrowLeft' ? -1 : 1)); } };
}

// the big card at the top: headline figures that choose what the chart shows
function trend(board, keys) {
  const list = metrics().filter(m => keys.includes(m.key));
  if (!list.length) return;
  const m = list.find(x => x.key === state.metric) || list[0];
  const card = el('div', { className: 'card' }, board), tabs = el('div', { className: 'metrics' }, card);
  for (const x of list) {
    const b = el('button', { type: 'button', onclick: () => { state.metric = x.key; draw(); } }, tabs);
    b.setAttribute('aria-pressed', String(x === m));
    el('span', { className: 'muted' }, b, x.name); el('b', {}, b, num(x.total)); change(x.total, x.before, b);
  }
  // by the hour only where there are hourly figures, and by week or month only over a long enough stretch
  const n = (new Date(data.to) - new Date(data.from)) / DAY + 1;
  const choices = [...(m.hours ? ['hour'] : []), ...(n > 1 || !m.hours ? ['day'] : []), ...(n > 7 ? ['week'] : []), ...(n > 31 ? ['month'] : [])];
  const by = choices.includes(state.by) ? state.by : n <= 2 && m.hours ? 'hour' : 'day';
  const bar = el('div', { className: 'bar' }, card), key = el('div', { className: 'key' }, bar);
  const points = group(m.points, by, m.value), earlier = m.earlier ? group(m.earlier, by, m.value) : null;
  if (earlier) {
    const item = (cls, text) => { const s = el('span', {}, key); el('i', { className: cls }, s); s.append(text); };
    item('', 'These dates'); item('past', 'The period before');
  }
  const pick = el('select', { onchange: () => { state.by = pick.value; draw(); } }, bar);
  pick.setAttribute('aria-label', 'Group the chart by');
  for (const c of choices) el('option', { value: c, selected: c === by }, pick, 'By ' + c);
  lineChart(card, points, earlier, by, m.name);
  const more = el('details', {}, card);
  el('summary', {}, more, 'Show as a table');
  table(more, [by === 'week' ? 'Week from' : by[0].toUpperCase() + by.slice(1), '#' + m.name], points.map(p => [label(p.k, by), p.n]).reverse(), 'Nothing yet.');
}

// ---------------------------------------------------------------- tables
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
const card = (parent, title) => { const c = el('div', { className: 'card' }, parent); el('h2', {}, c, title); return c; };

// visits and page views for each country, page and so on; choosing one narrows every visit figure to it
function breakdown(parent, name) {
  const [title, say] = TABLES[name], rows = data.visits[name], c = card(parent, title);
  const own = name === 'referrers' ? rows.filter(r => !/^(lingonline\.org|jjgerard\.github\.io|localhost)$/.test(r.key)) : rows;
  if (!own.length) return el('p', { className: 'muted' }, c, 'No visits in these dates.');
  const t = el('table', {}, c), head = el('tr', {}, t), most = Math.max(1, ...own.map(r => r.views));
  el('th', {}, head, title); el('th', { className: 'n' }, head, 'Visits'); el('th', { className: 'n' }, head, 'Page views');
  const show = list => list.forEach(r => {
    const tr = el('tr', {}, t), cell = el('td', { className: 'name' }, tr);
    el('i', {}, cell).style.width = `${100 * r.views / most}%`;
    el('button', { type: 'button', title: 'Show only these', onclick: () => { state.filters[name] = r.key; load(); } }, cell, say(r.key));
    el('td', { className: 'n' }, tr, num(r.visits)); el('td', { className: 'n' }, tr, num(r.views));
  });
  show(own.slice(0, 8));
  if (own.length > 8) { const b = el('button', { type: 'button', onclick: () => { show(own.slice(8)); b.remove(); } }, c, `Show all ${own.length}`); }
}

function trouble(board, part) {
  if (part.error) return el('p', { className: 'bad' }, board, 'These figures could not be read: ' + part.error);
  if (part.off) return el('p', { className: 'muted' }, board, 'Visits are not connected yet. See “The usage dashboard” in worker/README.md.');
}
const breakdowns = (board, names) => {
  if (!data.visits.series) return trouble(board, data.visits);
  const grid = el('div', { className: 'grid' }, board);
  names.forEach(n => breakdown(grid, n));
};

const PAGES = {
  overview(board) {
    trend(board, ['visits', 'views', 'photos', 'signups']);
    breakdowns(board, ['sites', 'countries', 'pages', 'referrers', 'devices']);
  },
  visitors(board) {
    trend(board, ['visits', 'views']);
    breakdowns(board, Object.keys(TABLES));
  },
  photos(board) {
    const p = data.photos;
    if (!p.days) return trouble(board, p);
    trend(board, ['photos']);
    table(card(board, 'What was read, in these dates'), ['Kind', '#Photos'], [['Trees', p.kinds.tree || 0], ['Glosses', p.kinds.gloss || 0], ['IPA', p.kinds.ipa || 0], ['Rules', p.kinds.rules || 0]]);
    table(card(board, 'Accounts that have read photos this month'), ['Account', 'Plan', '#Read', '#Monthly limit', '#Bought left'],
      p.accounts.map(a => [a.email || '(no email)', PLANS[a.plan] || 'No plan', a.used, a.limit, a.credits]), 'No photos read this month.');
  },
  accounts(board) {
    const p = data.people;
    if (!p.days) return trouble(board, p);
    trend(board, ['signups']);
    el('p', { className: 'muted' }, board, `${num(p.total)} accounts in all.` + (p.practice ? ` ${num(p.practice)} more made by the practice learning system are left out of every figure.` : ''));
    table(card(board, 'All accounts, newest first'), ['Account', 'Signs in with', 'Created', 'Plan', '#Bought photos left', '#Courses joined', '#Courses published'],
      (p.accounts || []).map(a => [a.email || '(no email)', VIA[a.via] || a.via, fullDay(a.created), PLANS[a.plan] || 'None', a.credits, a.joined, a.published]), 'No accounts yet.');
    table(card(board, 'Instructor licences'), ['Instructor', '#Students', '#Places', '#Photos used', '#Photo limit', 'Ends'],
      p.classes.map(c => [c.email, c.students, c.seats, c.used, c.limit, c.free ? 'Free' : c.until ? fullDay(c.until) : null]), 'No licences running.');
    table(card(board, 'Sales'), ['What', '#Number'], [
      ...p.monthly.map(m => [`${PLANS[m.plan] || m.plan}, paying monthly now`, m.n]),
      ...p.sold.map(s => [`${PLANS[s.plan] || s.plan}, sold in all`, s.n]),
    ], 'Nothing sold yet.');
  },
  courses(board) {
    const o = data.online;
    if (!o.courses) return trouble(board, o);
    table(card(board, 'Published courses'), ['Course', 'Teacher', '#Students', '#Answers', 'Last answer'],
      o.courses.map(c => [c.title, c.email, c.students, c.answers, c.active ? fullDay(c.active) : null]), 'No courses published.');
  },
};

// ---------------------------------------------------------------- the frame: reports down the side, dates and filters on top
for (const [key, name] of Object.entries(VIEWS)) {
  el('button', { type: 'button', onclick: () => { state.view = key; draw(); } }, $('nav'), name).dataset.view = key;
}

function controls() {
  const box = $('controls');
  box.textContent = '';
  const range = el('select', { onchange: () => { const was = dates(); state.range = range.value; if (state.range === 'custom') Object.assign(state, was); state.by = null; controls(); if (state.range !== 'custom') load(); } }, box);
  range.setAttribute('aria-label', 'Dates');
  for (const [k, name] of Object.entries(RANGES)) el('option', { value: k, selected: k === state.range }, range, name);
  if (state.range === 'custom') {
    for (const [key, name] of [['from', 'From'], ['to', 'To']]) {
      const i = el('input', { type: 'date', value: state[key], min: iso(Date.now() - 180 * DAY), max: iso(Date.now()), onchange: () => { if (i.value) { state[key] = i.value; load(); } } }, box);
      i.setAttribute('aria-label', name);
    }
  }
  const bots = el('label', { className: 'check' }, box), tick = el('input', { type: 'checkbox', checked: state.bots, onchange: () => { state.bots = tick.checked; load(); } }, bots);
  bots.append('Count automated browsers');
  el('button', { type: 'button', onclick: load }, box, 'Refresh');
}

function draw() {
  for (const b of $('nav').querySelectorAll('button')) b.dataset.view === state.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  $('title').textContent = VIEWS[state.view];
  const chips = $('chips');
  chips.textContent = '';
  for (const [name, value] of Object.entries(state.filters)) {
    el('button', { type: 'button', title: 'Remove this filter', onclick: () => { delete state.filters[name]; load(); } }, chips, `${TABLES[name][0]}: ${TABLES[name][1](value)} ✕`);
  }
  if (Object.keys(state.filters).length) el('span', { className: 'muted' }, chips, 'Filters narrow visits and page views only.');
  if (!data) return;
  const board = $('board');
  board.textContent = '';
  $('status').textContent = `${data.from === data.to ? fullDay(data.from) : `${fullDay(data.from)} – ${fullDay(data.to)}`} · times in UTC · updated ${new Date(data.made).toLocaleTimeString('en-GB')}`;
  PAGES[state.view](board);
}

function stop(message) {
  data = null;
  $('board').textContent = '';
  $('status').textContent = message;
  el('button', { type: 'button', onclick: load }, $('board'), 'Try again');
}

async function load() {
  let token = null;
  try { token = localStorage.getItem('trees-studio-session'); } catch (e) { /* storage blocked */ }
  if (!token) return stop('Sign in on the LingOnline drawing page first, then come back here.');
  const mine = ++asked;                                       // a slower, older answer must not replace a newer one
  $('status').textContent = 'Loading…';
  try {
    const r = await fetch(API + '/admin/stats', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...dates(), filters: state.filters, bots: state.bots }) });
    const d = await r.json().catch(() => ({}));
    if (mine !== asked) return;
    if (r.status === 401) return stop('Your sign-in has run out. Sign in again on the drawing page, then come back.');
    if (r.status === 403 && d.id) return stop(`${d.error} To let it in, add this account ID to ADMIN_ACCOUNTS: ${d.id}`);
    if (!r.ok || !d.from) return stop(d.error || 'The figures could not be loaded. The server may need updating.');
    data = d;
    draw();
  } catch (e) { if (mine === asked) stop('Could not reach the server. Check your connection.'); }
}
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(draw, 200); });
controls();
draw();
load();
