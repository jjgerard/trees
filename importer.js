// Bringing in a module that already exists: finding the trees (or sentences) in a teacher's text or Word file and
// sorting out which can be used as answers as they stand. Pure (no DOM), tested with `node --test`.
import { toBracket, keyProblems, completeKey, withoutFullStop } from './assignment.js';

// ---------------------------------------------------------------- text

// The usual LaTeX ways of writing X-bar labels, turned into what the text box reads: N$'$, N$^\prime$, N\1, $\bar{N}$, N$^0$
const plainLabels = s => s
  .replace(/\$?\\(?:bar|overline)\s*(?:\{\s*(\w)\s*\}|\s(\w))\$?/g, (m, a, b) => (a || b) + "'")
  .replace(/\$\s*\^\s*\{?\s*(?:\\prime|')\s*\}?\s*\$|\$\s*'\s*\$|\\1(?![\w])/g, "'")
  .replace(/\$\s*[\^_]\s*\{?\s*(0|\\circ)\s*\}?\s*\$/g, '0');

// Every bracketed tree in a text: labelled bracketings, LaTeX qtree (\Tree [.IP ...]) or forest, with prose around them.
// -> { trees: [{ source, movement }], broken: [first line of each tree whose brackets do not close] }
export function findTrees(text) {
  const src = String(text).replace(/(^|[^\\])%[^\n]*/g, '$1');          // LaTeX comments
  const trees = [], broken = [];
  const starts = /\[\s*\.?[A-Za-z]/y;
  let i = 0;
  while ((i = src.indexOf('[', i)) >= 0) {
    starts.lastIndex = i;
    if (src[i - 1] === '\\' || !starts.test(src)) { i++; continue; }
    let depth = 0, braces = 0, j = i, nested = false;
    for (; j < src.length; j++) {
      const c = src[j];
      if (c === '\\') { j++; continue; }
      if (c === '{') braces++;
      else if (c === '}') braces = Math.max(0, braces - 1);
      else if (braces) continue;
      else if (c === '[') { depth++; if (depth > 1) nested = true; }
      else if (c === ']' && --depth === 0) break;
    }
    if (depth !== 0) {                                        // never closed: report it and carry on after the next blank line
      if (/\[[^\]]*\[/.test(src.slice(i, i + 200))) broken.push(src.slice(i).split('\n')[0].slice(0, 80));
      const gap = /\n\s*\n/g;
      gap.lastIndex = i;
      const m = gap.exec(src);
      if (!m) break;
      i = m.index + 1;
      continue;
    }
    // a lone [word] is a citation or a LaTeX option, not a tree
    if (nested) {
      // \draw lines follow the tree they belong to, before the next tree or the end of its environment
      const after = src.slice(j + 1).split(/\[\.|\\Tree\b|\\(?:begin|end)\{/)[0];
      trees.push({ source: plainLabels(src.slice(i, j + 1)), movement: /\\draw\b/.test(src.slice(i, j + 1) + after) });
    }
    i = j + 1;
  }
  return { trees, broken };
}

// With no trees to be found, each short line is taken as a sentence that needs one. If the list is numbered or
// bulleted, only those lines count, so that titles and instructions are left out.
export function findSentences(text) {
  const MARK = /^\s*(?:\(?(?:\d{1,3}|[a-z]|[ivx]{1,4})[.)]|[-•*])\s+/i;
  const HEADING = /^(week|homework|exercise|worksheet|question|part|unit|lecture|module|assignment|seminar|tutorial|name|date)\b.{0,12}$/i;
  let lines = String(text).split(/\r?\n/);
  if (lines.filter(l => MARK.test(l)).length >= 2) lines = lines.filter(l => MARK.test(l));
  return lines.map(l => l.replace(MARK, '').trim())
    .filter(l => !HEADING.test(l) && /\p{L}/u.test(l) && l.split(/\s+/).length >= 2 && l.split(/\s+/).length <= 20 && !/[\\{}[\]:]/.test(l));
}

// ---------------------------------------------------------------- judging one tree

// `tree` is the editor's plain tree. -> { status, key, full, why }
//   'ready'   usable as it stands
//   'levels'  usable, but skips X-bar levels: `full` is the version with them filled in
//   'problem' cannot be used yet: `why` says what is wrong
export function assess(tree, { movement = false } = {}) {
  const drawn = withoutFullStop(tree);
  const key = toBracket(drawn);
  let trace = movement;
  const walk = n => { if (n.word) trace ||= /^(\\sout\{.*|trace)$/i.test(n.label); else n.children.forEach(walk); };
  walk(drawn);
  // traces written as t with matching subscripts can be marked; struck-out copies and bare arrows cannot be read
  if (trace || (movement && !/[\s[]t_/.test(key))) return { status: 'problem', key, why: 'It has movement that could not be read. Open it, write each gap as t, and draw an arrow from the t to what moved.' };
  const filled = completeKey(drawn);
  const full = filled.added.length && !keyProblems(toBracket(filled.tree)).length ? toBracket(filled.tree) : null;
  if (full) return { status: 'levels', key, full, why: 'Skips a level: ' + [...new Set(filled.added)].join('; ') + '.' };
  const problems = keyProblems(key);
  return problems.length ? { status: 'problem', key, why: problems.slice(0, 2).join(' ') } : { status: 'ready', key };
}

// ---------------------------------------------------------------- Word files

const inflate = async bytes => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = s => s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) =>
  (e[0] === '#' ? String.fromCodePoint(parseInt(e.slice(e[1] === 'x' ? 2 : 1), e[1] === 'x' ? 16 : 10)) : ENTITY[e] ?? m));

// A .docx is a zip. -> { text, pictures: [{ name, type, bytes }] }
export async function readDocx(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const bad = () => { throw new Error('That does not look like a Word (.docx) file.'); };
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) bad();
  let at = view.getUint32(end + 16, true), text = null;
  const pictures = [];
  for (let k = view.getUint16(end + 10, true); k > 0; k--) {
    if (view.getUint32(at, true) !== 0x02014b50) bad();
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const picture = /^word\/media\/.*\.(png|jpe?g|gif|webp)$/i.exec(name);
    if (name !== 'word/document.xml' && !picture) continue;
    const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(from, from + size);
    const data = method === 8 ? await inflate(raw) : raw;
    if (picture) pictures.push({ name: name.split('/').pop(), type: 'image/' + picture[1].toLowerCase().replace('jpg', 'jpeg'), bytes: data });
    else {
      text = '';
      const parts = /<w:t(?: [^>]*)?>([^<]*)<\/w:t>|(<\/w:p>|<w:br\b[^>]*\/>)|(<w:tab\b[^>]*\/>)/g;
      for (const m of new TextDecoder().decode(data).matchAll(parts)) text += m[2] ? '\n' : m[3] ? ' ' : unescapeXml(m[1]);
    }
  }
  if (text === null) bad();
  return { text, pictures };
}
