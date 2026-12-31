// Marking engine for syntax trees: pure functions, no DOM, so it can run in the browser, in a Worker and under `node --test`.
// Skills 1-10 of PLAN.md, and movement: a trace is the word t, and it is connected to what moved by a shared subscript
// (NP_i … t_i); arrows drawn on the page are turned into subscripts before marking. Feedback marks the student's own nodes and gives vague hints
// about what is missing; it never states the key's answer.
// Trees are { id, label, children, word?, tri? }, as produced by parseBracket().

export const SKILLS = {
  'heads-projection': { name: 'Heads and projection', blurb: "Every phrase XP has an X' and an X⁰ of the same category; heads sit over words." },
  'category': { name: 'Category labels', blurb: 'Nouns, verbs, adjectives, prepositions, adverbs and their phrases.' },
  'complements': { name: 'Complements', blurb: "A complement is a phrase that is sister to a head, under X'." },
  'adjuncts': { name: 'Adjuncts', blurb: "An adjunct joins an X' or XP and leaves a node of the same kind above." },
  'specifiers': { name: 'Specifiers', blurb: "A specifier is the sister of X', under XP." },
  'pp-attachment': { name: 'PP attachment', blurb: 'Does the PP go with the noun or with the verb?' },
  'inflection': { name: 'Inflection', blurb: "T (or I) and the TP (IP) structure." },
  'clauses': { name: 'Clauses', blurb: 'CP, complementizers and embedded clauses.' },
  'determiners': { name: 'Determiners', blurb: 'Where the determiner goes (DP or NP).' },
  'binary': { name: 'Binary branching', blurb: 'No node has more than two daughters.' },
  'movement': { name: 'Movement', blurb: 'A trace where something moved from, connected to what moved.' },
};

// ---------------------------------------------------------------- reading a tree

function tokenize(src) {
  const toks = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '[' || c === ']') { toks.push({ t: c, pos: i }); i++; continue; }
    let j = i, depth = 0, v = '';
    while (j < n) {
      const d = src[j];
      if (d === '\\') { v += d; j++; if (j < n) { v += src[j]; j++; } continue; }
      if (d === '{') depth++;
      else if (d === '}') depth = Math.max(0, depth - 1);
      else if (depth === 0 && (/\s/.test(d) || d === '[' || d === ']')) break;
      v += d; j++;
    }
    toks.push({ t: 'a', v, pos: i });
    i = j;
  }
  return toks;
}
const unbrace = v => (v[0] === '{' && v[v.length - 1] === '}' ? v.slice(1, -1) : v);

// "[IP [NP [N' [N Pat]]] ...]" -> tree. A word is plain text; "\roof" right after a label makes a triangle.
export function parseBracket(src) {
  const toks = tokenize(String(src));
  let p = 0;
  const node = () => {
    const open = toks[p++];
    const n = { label: '', children: [] };
    if (toks[p] && toks[p].t === 'a' && toks[p].v !== '\\roof') n.label = unbrace(toks[p++].v);
    while (p < toks.length && toks[p].t !== ']') {
      const k = toks[p];
      if (k.t === '[') n.children.push(node());
      else {
        p++;
        if (k.v === '\\roof') n.tri = true;
        else n.children.push({ label: unbrace(k.v), children: [], word: true });
      }
    }
    if (p >= toks.length) throw new Error('This [ is never closed with a ] (character ' + open.pos + ').');
    p++;
    return n;
  };
  if (!toks.length || toks[0].t !== '[') throw new Error('A tree starts with [.');
  const root = node();
  if (p < toks.length) throw new Error('Unexpected text after the end of the tree.');
  return root;
}

// ---------------------------------------------------------------- labels

// Known categories. A label is a category, optionally with a bar (V'), a 0 (V^0) or P (VP).
const CATS = new Set(['Adv', 'Infl', 'Comp', 'Det', 'Aux', 'Mod', 'Neg', 'Num', 'Deg', 'Conj',
  'N', 'V', 'v', 'A', 'P', 'T', 'C', 'D', 'I', 'X', 'Y', 'Z', 'K', 'M', 'Q']);
const ALIAS = { Infl: 'I', Comp: 'C', Det: 'D' };

// -> { cat, level } with level 0 (head), 1 (X') or 2 (XP); level is null if it is not an X-bar label.
export function parseLabel(label) {
  let s = String(label || '').trim();
  s = s.replace(/\?+$/, '');                                              // "NP?" (an illegible guess from a photo)
  s = s.replace(/_\{[^}]*\}$|_[A-Za-z0-9]+$/, (m) => (/^_bar$/i.test(m) ? m : ''));   // subscripts: NP_i, NP_{ij}
  let level = null;
  let m;
  if ((m = s.match(/^(.*?)(?:\^\{?0\}?|\\zero|⁰)$/))) { s = m[1]; level = 0; }
  else if ((m = s.match(/^(.*?)(?:['′’‘´`]|-bar|_bar|\\bar|\^\{?\\prime\}?|\^\{?'\}?)$/i))) { s = m[1]; level = 1; }
  else if ((m = s.match(/^(.*?)(?:\^\{?(?:max|2)\}?)$/))) { s = m[1]; level = 2; }
  const cat = c => ALIAS[c] || c;
  if (level === null) {
    if (CATS.has(s)) return { cat: cat(s), level: 0 };
    if ((m = s.match(/^(.+)P$/)) && CATS.has(m[1])) return { cat: cat(m[1]), level: 2 };
    return { cat: null, level: null };
  }
  if (level === 2 && (m = s.match(/^(.+)P$/)) && CATS.has(m[1])) s = m[1];
  if (!CATS.has(s)) return { cat: null, level: null };
  return { cat: cat(s), level };
}

// ---------------------------------------------------------------- traces and subscripts

export const isTrace = label => /^t(_(\{[^}]*\}|[\w′']+))?$/.test(String(label));
const SUB = /_(?:\{([^}]*)\}|([A-Za-z0-9]+))$/;
export const indexOf = label => { const m = SUB.exec(String(label)); return !m || /^bar$/i.test(m[2]) ? null : m[1] ?? m[2]; };
export const withoutIndex = label => (indexOf(label) === null ? String(label) : String(label).replace(SUB, ''));
export const overtWords = words => (words.some(isTrace) ? words.filter(w => !isTrace(w)).map(withoutIndex) : words);

// Which trace goes with which moved part: "3:0-1" is “the trace that is word 3 goes with the group from word 0 to 1”.
function movesOf(tree) {
  const items = new Map();                                   // index -> spans of everything that carries it
  const walk = n => {
    const x = indexOf(n.label);
    if (x !== null) { if (!items.has(x)) items.set(x, []); items.get(x).push(n.span); }
    n.children.forEach(walk);
  };
  walk(tree.root);
  const silent = span => span[1] > span[0] && tree.words.slice(span[0], span[1]).every(isTrace);
  const moves = new Set();
  for (const spans of items.values()) {
    for (const t of spans.filter(silent)) for (const a of spans.filter(s => !silent(s))) moves.add(`${t[0]}:${a[0]}-${a[1]}`);
  }
  return moves;
}

// ---------------------------------------------------------------- annotating a tree

// Gives every node an id (pre-order, so the same shape always numbers the same), a span of word positions,
// its parsed label, and its parent. Returns { root, nodes (non-word, pre-order), words }.
export function annotate(tree) {
  const nodes = [], words = [];
  let id = 0;
  const walk = (n, parent, insideTri) => {
    n.id = id++;
    n.parent = parent;
    n.insideTri = insideTri;
    if (n.word) { n.span = [words.length, words.length + 1]; words.push(n.label); return; }
    nodes.push(n);
    const start = words.length;
    Object.assign(n, parseLabel(n.label));
    for (const c of n.children) walk(c, n, insideTri || !!n.tri);
    n.span = [start, words.length];
  };
  walk(tree, null, false);
  return { root: tree, nodes, words };
}

const spanKey = n => n.span[0] + '-' + n.span[1];

// Chains: nodes sharing one span (NP > N' > N over "dogs"), top-down, never counting what sits inside a triangle.
function chains(nodes) {
  const map = new Map();
  for (const n of nodes) {
    if (n.insideTri || n.span[0] === n.span[1]) continue;
    const k = spanKey(n);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(n);
  }
  for (const list of map.values()) {                       // a triangle ends its chain: nothing below it counts
    const t = list.findIndex(n => n.tri);
    if (t >= 0) list.truncated = true, list.length = t + 1;
  }
  return map;
}
const parentSpan = list => (list[0].parent ? spanKey(list[0].parent) : 'root');

// ---------------------------------------------------------------- marking

const REASON = {
  'bad-label': n => {
    const meant = [n.label.toUpperCase(), n.label.charAt(0).toUpperCase() + n.label.slice(1)].find(l => l !== n.label && parseLabel(l).level !== null);
    return meant ? `“${n.label}” isn't recognised. Capital letters matter: did you mean ${meant}?`
      : `“${n.label}” isn't an X-bar label. Use a head (V), an intermediate level (V′) or a phrase (VP).`;
  },
  'no-head': n => n.level === 2
    ? `${n.label} needs a head: it must contain a ${n.cat}′ or ${n.cat} (or another ${n.label}) of the same category.`
    : `${n.label} needs a ${n.cat}′ or ${n.cat} of the same category inside it.`,
  'head-dominates-phrase': n => `${n.label} is a head, so it sits directly over a word, not over other phrases.`,
  'level-mismatch': () => 'This node is at the wrong level: check whether it should be a head (X), an intermediate level (X′) or a phrase (XP).',
  'missing-level': () => 'A level is missing around here. Check which of XP, X′ and X are needed between the phrase and its head.',
  'extra-level': () => 'There is a level too many here.',
};

function markWellFormed(n, flag) {
  if (n.insideTri) return;
  if (n.level === null) return flag(n, 'bad-label');
  const kids = n.children.filter(c => !c.word);
  if (n.level === 0) { if (kids.length) flag(n, 'head-dominates-phrase'); return; }
  if (n.tri) return;
  if (n.children.length && n.children.every(c => c.word && isTrace(c.label))) return;      // a phrase that has moved away
  // Any daughter of the same category will do here; whether it is at the right level is that daughter's own business,
  // so one wrong node does not turn its mother red as well.
  if (!kids.some(c => c.cat === n.cat)) flag(n, 'no-head');
}

// Compares one chain of the student's tree with the key's chain over the same span.
function compareChain(sc, kc, flag) {
  if (sc.some(n => n.level === null)) return;               // already flagged as a bad label
  if (parentSpan(sc) !== parentSpan(kc)) return;            // the attachment differs: that is another skill, so say nothing here
  const trunc = sc.truncated || kc.truncated;
  if (trunc) {
    const L = Math.min(sc.length, kc.length);
    for (let i = 0; i < L; i++) if (sc[i].level !== kc[i].level) return void flag(sc[i], 'level-mismatch');
    return;
  }
  const sl = sc.map(n => n.level), kl = kc.map(n => n.level);
  if (sl.length === kl.length && sl.every((l, i) => l === kl[i])) return;
  const firstUnmatched = (small, big) => { let j = 0; const miss = []; for (let i = 0; i < big.length; i++) { if (j < small.length && small[j] === big[i]) j++; else miss.push(i); } return j === small.length ? miss : null; };
  if (sl.length < kl.length) {
    const miss = firstUnmatched(sl, kl);
    if (miss) return void flag(sc[Math.min(Math.max(miss[0] - 1, 0), sc.length - 1)], 'missing-level');
  } else if (sl.length > kl.length) {
    const extra = firstUnmatched(kl, sl);
    if (extra) return void flag(sc[extra[0]], 'extra-level');
  }
  const i = sl.findIndex((l, i) => l !== kl[i]);
  flag(sc[Math.max(i, 0)], 'level-mismatch');
}

// T and I are two names for the same head, so TP is accepted where the key has IP, and the other way round.
const sameCat = c => (c === 'T' ? 'I' : c);
const daughters = n => n.children.filter(c => !c.word);
const covers = (outer, inner) => outer[0] <= inner[0] && inner[1] <= outer[1];

// Which skills each key node tests, read off the shape of the key.
// -> [{ skill, node, ok(student) }], where ok says whether the student's tree has what that key node asks for, or null if
// there is nothing there to judge (labels and branching cannot be judged on a group the student has not made).
function requirements(key) {
  const reqs = [];
  const at = (s, span) => s.byspan.get(span[0] + '-' + span[1]) || [];
  const hasNode = n => s => at(s, n.span).some(x => x.level === n.level && sameCat(x.cat) === sameCat(n.cat));
  // a mother-daughter link with the same spans and levels, whatever the labels' categories (those are their own skill)
  const hasEdge = (s, mum, kid) => at(s, kid.span).some(x => x.level === kid.level && x.parent &&
    x.parent.level === mum.level && spanKey(x.parent) === spanKey(mum));

  for (const n of key.nodes) {
    if (n.insideTri || n.level === null || n.span[0] === n.span[1]) continue;
    const add = (skill, ok, node = n) => reqs.push({ skill, node, ok });
    add('category', s => (at(s, n.span).length ? at(s, n.span).some(x => sameCat(x.cat) === sameCat(n.cat)) : null));
    if (n.level === 0) add('heads-projection', s => at(s, n.span).some(x => x.level === 0));
    if (sameCat(n.cat) === 'I') add('inflection', hasNode(n));
    if (n.cat === 'C') add('clauses', hasNode(n));

    const kids = daughters(n).filter(c => c.level !== null && c.span[0] !== c.span[1]);
    if (n.cat === 'D' || kids.some(c => c.cat === 'D')) add('determiners', hasNode(n));
    if (daughters(n).length === 2 && !n.tri) add('binary', s => (at(s, n.span).length ? at(s, n.span).every(x => daughters(x).length <= 2) : null));

    // the daughter that carries the mother's category on up (the head side)
    const host = n.level > 0 && (kids.find(c => c.cat === n.cat && c.level === n.level)      // adjunction
      || kids.find(c => c.cat === n.cat && c.level < n.level));
    if (!host) continue;
    const adjunction = host.level === n.level;
    for (const d of kids) {
      if (d === host) continue;
      const skill = adjunction ? 'adjuncts'
        : n.level === 2 ? 'specifiers'
        : host.level === 0 && d.level === 2 ? 'complements' : null;
      if (skill) add(skill, s => hasEdge(s, n, d) && hasEdge(s, n, host), d);
      if (d.cat === 'P' && d.level === 2 && (n.cat === 'N' || n.cat === 'V')) {
        add('pp-attachment', s => at(s, d.span).some(x => x.cat === 'P' && x.parent && spanKey(x.parent) === spanKey(n) &&
          sameCat(x.parent.cat) === n.cat), d);
      }
    }
  }
  return reqs;
}

const GROUP_MESSAGE = 'These words don’t belong together as one group here. Check what attaches to what.';
const BINARY_MESSAGE = 'A node has at most two daughters. Which of these go together first?';
const CATEGORY_MESSAGE = n => `Check the category of ${n.label}: what kind of word heads this group?`;

function markAgainst(student, key) {
  const marks = new Map();                                  // student node id -> [{ code, skill, message }]
  const flagAs = (n, code, skill, message) => {
    const a = marks.get(n.id) || [];
    if (!a.some(r => r.code === code)) a.push({ code, skill, message });
    marks.set(n.id, a);
  };
  const flag = (n, code) => flagAs(n, code, 'heads-projection', REASON[code](n));
  for (const n of student.nodes) markWellFormed(n, flag);
  const sc = chains(student.nodes), kc = chains(key.nodes);
  for (const [k, list] of sc) if (kc.has(k)) compareChain(list, kc.get(k), flag);

  // spans under a triangle in either tree are not analysed, so nothing there is held against the student
  const keyTris = key.nodes.filter(n => n.tri).map(n => n.span);
  for (const [k, list] of sc) {
    const top = list[0];
    if (kc.has(k)) {
      const cats = new Set(kc.get(k).map(n => sameCat(n.cat)));
      for (const n of list) if (n.level !== null && !cats.has(sameCat(n.cat))) flagAs(n, 'wrong-category', 'category', CATEGORY_MESSAGE(n));
    } else if (!keyTris.some(t => covers(t, top.span))) {
      flagAs(top, 'bad-group', null, GROUP_MESSAGE);
    }
  }
  for (const n of student.nodes) {
    if (n.insideTri || n.tri || n.children.length <= 2) continue;
    const same = key.nodes.find(k => spanKey(k) === spanKey(n) && k.level === n.level);
    if (!same || same.children.length <= 2) flagAs(n, 'not-binary', 'binary', BINARY_MESSAGE);
  }

  // what the key asks for, skill by skill
  const byspan = new Map();
  for (const n of student.nodes) {
    if (n.insideTri) continue;
    const k = spanKey(n);
    if (!byspan.has(k)) byspan.set(k, []);
    byspan.get(k).push(n);
  }
  const hidden = student.nodes.filter(n => n.tri).map(n => n.span);
  const view = { byspan };
  const tested = new Set(), unjudged = new Set(), missed = new Map();   // missed: skill -> [spans where the key wants something else]
  for (const r of requirements(key)) {
    const span = r.node.span;
    // below a student's triangle: not assessed (the triangle's own node still is)
    if (hidden.some(t => covers(t, span) && (t[1] - t[0] > span[1] - span[0] || r.node.level < 2))) continue;
    tested.add(r.skill);
    const ok = r.ok(view);
    if (ok === null) unjudged.add(r.skill);
    if (ok !== false) continue;
    if (!missed.has(r.skill)) missed.set(r.skill, []);
    missed.get(r.skill).push(span);
  }
  for (const list of marks.values()) for (const r of list) if (r.skill) tested.add(r.skill);
  // part of a skill that could not be judged, with nothing else against it: neither passed nor failed
  for (const skill of unjudged) if (!missed.has(skill) && ![...marks.values()].some(a => a.some(r => r.skill === skill))) tested.delete(skill);
  return { marks, tested, missed };
}

// A phrase that has moved may be written with its label over the trace ([NP t]) or as a bare t: both are in use. Where
// the key labels it and the student did not, the key's labels are stood in for marking, and left out of what is reported.
// (A head that moved is different: the T or C it left is part of the tree.)
function fillBareTraces(s, k) {
  const words = tree => { const out = []; const walk = n => (n.word ? out.push(n) : n.children.forEach(walk)); walk(tree.root); return out; };
  const kc = chains(k.nodes), sc = chains(s.nodes);
  words(s).forEach((t, at) => {
    const span = t.span[0] + '-' + t.span[1], over = kc.get(span);
    if (!isTrace(k.words[at]) || sc.has(span) || !over?.every(n => n.level === 2) || !t.parent) return;
    let below = t;
    for (const n of [...over].reverse()) {
      const stand = { ...n, id: -s.nodes.length, ref: undefined, span: t.span, children: [below], virtual: true, insideTri: t.insideTri };
      below.parent = stand;
      below = stand;
      s.nodes.push(stand);
    }
    const mum = s.nodes.find(n => n.children.includes(t) && !n.virtual);
    mum.children[mum.children.indexOf(t)] = below;
    below.parent = mum;
  });
  return s;
}

const norm = w => (isTrace(w) ? 't' : withoutIndex(w).toLowerCase());
const asTree = t => (typeof t === 'string' ? parseBracket(t) : t);
// a tree as it was before annotating, which links children to their parents
const plain = ({ parent, children, ...n }) => ({ ...n, children: (children || []).map(plain) });

// A hint names the smallest stretch of the sentence where something is off, and the skill, never the answer.
function hintsFor(missed, words) {
  return [...missed].map(([skill, spans]) => {
    const span = spans.reduce((a, b) => (b[1] - b[0] < a[1] - a[0] ? b : a));
    const text = overtWords(words.slice(span[0], span[1])).join(' ');
    const before = overtWords(words.slice(0, span[0])).pop();                 // a silent stretch is named by what it follows
    const where = text ? `“${text}”` : before ? `the t after “${before}”` : 'the t at the start';
    return { skill, span, message: skill === 'movement' ? 'Movement: check where each t is, and what it is connected to.'
      : `${SKILLS[skill].name}: something is missing or misplaced around ${where}.` };
  });
}

// mark(student, keys): student is a bracketing or a tree; keys is one key or an array of acceptable keys.
// Returns { wordsMatch, complete, keyIndex,
//           nodes: [{ id, ref, label, span, status, reasons: [{ code, skill, message }] }],
//           hints: [{ skill, span, message }],
//           skills: { id: { tested, pass, wrongNodeIds } } }      (every id in SKILLS; pass is false if not tested)
export function mark(student, keys) {
  const s = annotate(asTree(student));
  const ks = (Array.isArray(keys) ? keys : [keys]).map(k => annotate(asTree(k)));
  const same = k => k.words.length === s.words.length && k.words.every((w, i) => norm(w) === norm(s.words[i]));
  const candidates = ks.map((k, i) => ({ k, i })).filter(({ k }) => same(k));
  const blank = () => Object.fromEntries(Object.keys(SKILLS).map(id => [id, { tested: false, pass: false, wrongNodeIds: [] }]));
  if (!candidates.length) {
    // the right words, but too many or too few traces, or one in the wrong place: that is about movement
    const spoken = w => w.filter(x => !isTrace(x)).map(norm).join(' ');
    const k = ks.find(x => spoken(x.words) === spoken(s.words));
    if (!k) return { wordsMatch: false, complete: false, keyIndex: -1, nodes: [], hints: [], skills: blank() };
    const have = s.words.filter(isTrace).length, want = k.words.filter(isTrace).length;
    const message = !want ? 'Movement: nothing moves in this sentence, so take out the t.'
      : have < want ? 'Movement: something has moved. Put a t (the trace) in the place it moved from, and connect the two.'
        : have > want ? 'Movement: there are more traces than movements. Take one out.'
          : 'Movement: a t is in the wrong place. Where did the word or phrase start out?';
    const skills = blank();
    skills.movement = { tested: true, pass: false, wrongNodeIds: [] };
    return { wordsMatch: true, complete: false, keyIndex: -1, nodes: [], hints: [{ skill: 'movement', span: [0, s.words.length], message }], skills };
  }

  let best = null;
  for (const { k, i } of candidates) {
    const filled = fillBareTraces(annotate(asTree(typeof student === 'string' ? student : structuredClone(plain(student)))), k);
    const r = markAgainst(filled, k);
    const want = movesOf(k);
    if (k.words.some(isTrace)) {
      r.tested.add('movement');
      const got = movesOf(filled);
      if (got.size !== want.size || [...want].some(m => !got.has(m))) r.missed.set('movement', [[0, s.words.length]]);
    }
    const cost = r.marks.size + [...r.missed.values()].reduce((sum, a) => sum + a.length, 0);
    if (!best || cost < best.cost) best = { ...r, cost, i };
  }
  const nodes = s.nodes.map(n => {
    const reasons = best.marks.get(n.id) || [];
    return { id: n.id, ref: n.ref, label: n.label, span: n.span, status: reasons.length ? 'wrong' : 'ok', reasons };
  });
  const skills = blank();
  for (const [id, r] of Object.entries(skills)) {
    r.wrongNodeIds = nodes.filter(n => n.reasons.some(x => x.skill === id)).map(n => n.id);
    r.tested = best.tested.has(id);
    r.pass = r.tested && !r.wrongNodeIds.length && !best.missed.has(id);
  }
  const complete = nodes.every(n => n.status === 'ok') && !best.missed.size;
  return { wordsMatch: true, complete, keyIndex: best.i, nodes, hints: hintsFor(best.missed, s.words), skills };
}
