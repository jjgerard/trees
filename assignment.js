// Assignments for the Marking tab: pure functions (no DOM), tested with `node --test`.
// An assignment is { format: 'trees-assignment', version: 1, title, need, items: [{ sentence, keys: [bracketing, ...] }] };
// `need` is how many different sentences a skill has to be right in to be passed.
// The words a student is given come from the first key; further keys are other accepted answers over the same words.
import { annotate, mark, parseBracket } from './marking.js?v=2';

const MAX_ITEMS = 50, MAX_KEYS = 8, MAX_TEXT = 4000;

export const wordsOf = key => annotate(parseBracket(key)).words;
const sameWords = (a, b) => a.length === b.length && a.every((w, i) => w.toLowerCase() === b[i].toLowerCase());

// The editor's plain tree -> a bracketing that parseBracket reads back.
export function toBracket(n) {
  const atom = s => (/[\s[\]]/.test(s) ? '{' + s + '}' : s);
  if (n.word) return atom(n.label);
  return '[' + [atom(n.label), n.tri ? '\\roof' : '', ...n.children.map(toBracket)].filter(Boolean).join(' ') + ']';
}

// Why a tree cannot be used as an answer key (a list of messages; empty if it can).
export function keyProblems(key) {
  let words;
  try { words = wordsOf(key); } catch (e) { return [e.message]; }
  if (!words.length) return ['There are no words in this tree.'];
  const r = mark(key, key);
  const out = r.nodes.flatMap(n => n.reasons.map(x => `${n.label || '(no label)'}: ${x.message}`));
  if (!out.length && !r.complete) out.push('The checker cannot mark this tree as correct.');
  return out;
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
    const sentence = typeof it.sentence === 'string' && it.sentence.trim() ? it.sentence.trim().slice(0, 300) : all[0].join(' ');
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
    let bytes = fromB64(code.slice(2));
    if (code.startsWith('z.')) bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    else if (!code.startsWith('j.')) throw new Error();
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new Error('That link is damaged or cut short.'); }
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
