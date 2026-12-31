// Assignments in the old one-list format, still read by courses: pure functions (no DOM), tested with `node --test`.
// An assignment is { format: 'trees-assignment', version: 1, title, need, items: [{ sentence, keys: [bracketing, ...] }] };
// `need` is how many different sentences a skill has to be right in to be passed.
// The words a student is given come from the first key; further keys are other accepted answers over the same words.
import { annotate, mark, parseBracket, parseLabel, isTrace, indexOf, overtWords } from './marking.js';

export const MAX_ITEMS = 100, MAX_KEYS = 8, MAX_TEXT = 4000;

// the words as they are said: traces and the subscripts that connect them are part of the answer, not of the sentence
export const wordsOf = key => overtWords(annotate(parseBracket(key)).words);
export const hasMovement = key => annotate(parseBracket(key)).words.some(isTrace);

// Movement can be drawn with a t where something started, or with a crossed-out copy of what moved. The marker reads one
// notation, so each copy becomes a t (its labels stay: a copied NP is NP over t), and where no arrow was drawn from a copy,
// one is supplied to the words it is a copy of. Returns { tree, arrows }.
export function copiesToTraces(tree, arrows = []) {
  const words = n => (n.word ? [n] : n.children.flatMap(words));
  const all = n => [n, ...n.children.flatMap(all)];
  const isCopy = (n, under) => { const w = words(n); return w.length > 0 && w.every(x => under || x.cross); };
  const copies = [], moved = new Map();                     // moved: ref of anything inside a copy -> ref of its t
  const read = (n, under) => {
    under ||= !!n.cross;
    if (!isCopy(n, under)) return { ...n, children: n.children.map(c => read(c, under)) };
    const first = words(n)[0], t = { label: 't', word: true, children: [], ref: first.ref };
    const out = n.word ? t : { ...n, tri: false, cross: false, children: [t] };
    for (const x of all(n)) if (x !== n) moved.set(x.ref, t.ref);
    copies.push({ said: words(n).map(x => x.label.toLowerCase()).join(' '), ref: out.ref });
    return out;
  };
  const out = read(tree, false);
  const links = arrows.map(pair => pair.map(ref => moved.get(ref) ?? ref));
  const overt = all(out);                                    // top-down: the whole phrase is found before its parts
  for (const c of copies) {
    if (links.some(pair => pair.includes(c.ref))) continue;
    const to = overt.find(n => words(n).map(x => x.label.toLowerCase()).join(' ') === c.said);
    if (to) links.push([c.ref, to.ref]);
  }
  return { tree: out, arrows: links };
}

// Arrows drawn on the page ([from, to] node refs) written as subscripts, which is how movement is stored and marked.
export function indexArrows(tree, arrows) {
  const copy = n => ({ ...n, children: n.children.map(copy) });
  const out = copy(tree);
  if (!arrows?.length) return out;
  const nodes = new Map(), used = new Set();
  const walk = n => { nodes.set(n.ref, n); const x = indexOf(n.label); if (x !== null) used.add(x); n.children.forEach(walk); };
  walk(out);
  const fresh = () => { const x = [...'ijklmnopq'].find(c => !used.has(c)) || 'x' + used.size; used.add(x); return x; };
  for (const [from, to] of arrows) {
    const a = nodes.get(from), b = nodes.get(to);
    if (!a || !b) continue;
    const x = indexOf(a.label) ?? indexOf(b.label) ?? fresh();
    for (const n of [a, b]) if (indexOf(n.label) === null) n.label += '_' + x;
  }
  return out;
}
const sameWords = (a, b) => a.length === b.length && a.every((w, i) => w.toLowerCase() === b[i].toLowerCase());

// The editor's plain tree -> a bracketing that parseBracket reads back.
export function toBracket(n) {
  const atom = s => (/[\s[\]]/.test(s) ? '{' + s + '}' : s);
  if (n.word) return atom(n.label);
  return '[' + [atom(n.label), n.tri ? '\\roof' : '', ...n.children.map(toBracket)].filter(Boolean).join(' ') + ']';
}

// A word as plain text, without the editor's markup ("\emph{-s}" reads "-s").
export const plainText = w => String(w).replace(/\\[A-Za-z]+\{/g, '').replace(/[{}]/g, '').replace(/\\/g, '');

// The editor's plain tree with sentence punctuation taken off the last word.
export function withoutFullStop(tree) {
  const copy = n => ({ ...n, children: n.children.map(copy) });
  const out = copy(tree);
  let last = null;
  const walk = n => { if (n.word) last = n; else n.children.forEach(walk); };
  walk(out);
  if (last) last.label = last.label.replace(/(?<=.)[.?!]+$/, '');
  return out;
}

// Fills in levels a shorthand tree skips (NP straight over N, a V' with no VP), so that students who draw them are not
// marked wrong. -> { tree, added: [descriptions] }
export function completeKey(tree) {
  const added = [];
  const walk = (n, mum) => {
    if (n.word || n.tri) return n;
    const me = parseLabel(n.label);
    let children = n.children.map(c => walk(c, me));
    if (me.level === 2) {
      const of = c => (c.word ? {} : parseLabel(c.label));
      const head = children.findIndex(c => of(c).cat === me.cat && of(c).level === 0);
      if (head >= 0 && !children.some(c => of(c).cat === me.cat && of(c).level > 0)) {
        added.push(`${me.cat}′ between ${n.label} and ${children[head].label}`);
        children = [...children.slice(0, head), { label: me.cat + '′', children: children.slice(head) }];
      }
    }
    const out = { ...n, children };
    if (me.level === 1 && (!mum || mum.cat !== me.cat)) {
      added.push(`${me.cat}P above ${n.label}`);
      return { label: me.cat + 'P', children: [out] };
    }
    return out;
  };
  return { tree: walk(tree, null), added };
}

// Why a tree cannot be used as an answer key (a list of messages for a teacher; empty if it can).
export function keyProblems(key) {
  let words, root;
  try { words = wordsOf(key); root = annotate(parseBracket(key)); } catch (e) { return [e.message]; }
  if (!words.length) return ['There are no words in this tree.'];
  const out = [];
  if (root.nodes.some(n => ['X', 'Y', 'Z'].includes(n.cat))) out.push('Some pieces are still labelled X. Give each one a category, such as N, V or I.');
  for (const n of root.nodes) {
    if (!n.children.length) out.push(`${n.label || 'A node'} has nothing under it.`);
    else if (!n.tri && !n.insideTri && n.level !== 0) {
      for (const c of n.children) if (c.word && !isTrace(c.label)) out.push(`“${c.label}” needs a head such as N, V or I directly above it.`);
    }
  }
  const r = mark(key, key);
  if (hasMovement(key) && !r.hints.length) {
    // every trace has to be connected to something that is said
    const connected = new Map();
    const walk = n => { const x = indexOf(n.label); if (x !== null) { const c = connected.get(x) || [false, false]; c[isSilent(n) ? 0 : 1] = true; connected.set(x, c); } n.children.forEach(walk); };
    const isSilent = n => (n.word ? isTrace(n.label) : n.children.length > 0 && n.children.every(isSilent));
    walk(parseBracket(key));
    const traces = [];
    const find = (n, above) => { const x = above || (indexOf(n.label) !== null && connected.get(indexOf(n.label))?.every(Boolean)); if (n.word) { if (isTrace(n.label)) traces.push(!!x); } else n.children.forEach(c => find(c, x)); };
    find(parseBracket(key), false);
    if (traces.some(t => !t)) out.push('A trace (t) is not connected to what moved. For movement, draw an arrow from the t to what moved, or give both the same subscript.');
  }
  for (const n of r.nodes) for (const x of n.reasons) out.push(x.message);
  if (!out.length && !r.complete) out.push('The checker cannot mark this tree as correct.');
  const all = [...new Set(out)];
  return all.length > 4 ? [...all.slice(0, 4), `…and ${all.length - 4} more.`] : all;
}

// Reads an assignment from outside (a file or a link): returns a clean copy, or throws with a message for the person.
export function readAssignment(data) {
  const bad = why => { throw new Error(why); };
  if (!data || data.format !== 'trees-assignment' || !Array.isArray(data.items)) bad('That is not an assignment.');
  if (!data.items.length) bad('That assignment has no sentences in it.');
  if (data.items.length > MAX_ITEMS) bad(`An assignment holds at most ${MAX_ITEMS} sentences.`);
  const items = data.items.map((it, i) => {
    const where = `Sentence ${i + 1}: `;
    const keys = it && Array.isArray(it.keys) ? it.keys : [];
    if (!keys.length || keys.length > MAX_KEYS || keys.some(k => typeof k !== 'string' || k.length > MAX_TEXT)) bad(where + 'its answer is missing or too long.');
    let all;
    try { all = keys.map(wordsOf); } catch (e) { bad(where + e.message); }
    if (!all[0].length) bad(where + 'its answer has no words.');
    if (all.some(w => !sameWords(w, all[0]))) bad(where + 'its answers are not over the same words.');
    const sentence = plainText(typeof it.sentence === 'string' && it.sentence.trim() ? it.sentence.trim() : all[0].join(' ')).slice(0, 300);
    return { sentence, keys: keys.slice() };
  });
  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim().slice(0, 120) : 'Assignment';
  const need = [1, 2, 3].includes(data.need) ? data.need : 2;
  return { format: 'trees-assignment', version: 1, title, need, items };
}

// How many different sentences of an assignment test each skill.
export function coverage(a) {
  const seen = {};
  for (const item of a.items) {
    const sentence = wordsOf(item.keys[0]).join(' ').toLowerCase();
    for (const key of item.keys) {
      for (const [id, k] of Object.entries(mark(key, key).skills)) if (k.tested) (seen[id] ||= new Set()).add(sentence);
    }
  }
  return Object.fromEntries(Object.entries(seen).map(([id, set]) => [id, set.size]));
}

// ---- links: the whole assignment travels in the address, compressed where the browser can ("z."), else as it is ("j.")
const toB64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function packAssignment(a) {
  const bytes = new TextEncoder().encode(JSON.stringify(a));
  if (typeof CompressionStream === 'undefined') return 'j.' + toB64(bytes);
  return 'z.' + toB64(await pipe(bytes, new CompressionStream('deflate-raw')));
}
export async function unpackAssignment(code) {
  let data;
  try {
    // email and chat add line breaks, spaces, and punctuation right after a link
    try { code = decodeURIComponent(code); } catch { /* not encoded */ }
    code = code.replace(/\s+/g, '').replace(/[^A-Za-z0-9_-]+$/, '');
    let bytes = fromB64(code.slice(2));
    if (code.startsWith('z.')) bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    else if (!code.startsWith('j.')) throw new Error();
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new Error('That link is incomplete or damaged. Copy the whole link, or ask for the assignment file instead.'); }
  return readAssignment(data);
}

export const SAMPLE = {
  format: 'trees-assignment', version: 1, title: 'Practice sentences', need: 2,
  items: [
    "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V sleep]]]]]",
    "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V see] [NP [N' [N dogs]]]]]]]",
    "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V' [V see] [NP [N' [N dogs]]]] [PP [P' [P in] [NP [N' [N parks]]]]]]]]]",
    "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V see] [DP [D' [D the] [NP [N' [N dogs]]]]]]]]]",
    "[IP [NP [N' [N Pat]]] [I' [I will] [VP [V' [V think] [CP [C' [C that] [IP [NP [N' [N dogs]]] [I' [I can] [VP [V' [V swim]]]]]]]]]]]",
    "[IP [NP [N' [N Kim]]] [I' [I can] [VP [V' [V' [V swim]] [PP [P' [P in] [NP [N' [N lakes]]]]]]]]]",
    "[IP [DP [D' [D the] [NP [N' [N cat]]]]] [I' [I will] [VP [V' [V chase] [DP [D' [D a] [NP [N' [N dog]]]]]]]]]",
    "[IP [NP [N' [N Kim]]] [I' [I will] [VP [V' [V say] [CP [C' [C that] [IP [NP [N' [N Pat]]] [I' [I can] [VP [V' [V swim]]]]]]]]]]]",
  ].map(key => ({ sentence: wordsOf(key).join(' '), keys: [key] })),
};
