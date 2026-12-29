import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { findTrees, findSentences, assess, readDocx } from '../importer.js';
import { parseBracket } from '../marking.js?v=4';

const SLEEP = "[IP [NP [N' [N Kim]]] [I' [I will] [VP [V' [V sleep]]]]]";

test('trees are picked out of a handout', () => {
  const { trees, broken } = findTrees(`Week 3 [sic]\n1) Draw: Kim will sleep.\n${SLEEP}\n2) Smith (2001) [1]\n[IP [NP [N' [N Lee]]]\n  [I' [I can] [VP [V' [V swim]]]]]`);
  assert.equal(trees.length, 2);
  assert.equal(trees[0].source, SLEEP);
  assert.deepEqual(broken, []);
});

test('LaTeX: qtree and forest, comments and options ignored, arrows noticed', () => {
  const tex = `\\documentclass[12pt]{article}
\\usepackage[margin=1in, paper=a4]{geometry}
% [IP [NP old]]
\\Tree [.IP [.NP [.N' [.N Kim ] ] ] [.I' [.I will ] ] ]
\\begin{forest} [VP, s sep=4 [V' [V see, name=v]]] \\draw[->] (v) -- (v); \\end{forest}`;
  const { trees } = findTrees(tex);
  assert.deepEqual(trees.map(t => [t.source.slice(0, 4), t.movement]), [['[.IP', false], ['[VP,', true]]);
});

test('LaTeX ways of writing primes and zeros are understood', () => {
  const { trees } = findTrees(String.raw`\Tree [.IP [.N$'$ [.N$^0$ Jo ] ] [.I\1 [.$\bar{I}$ [.V$^{\prime}$ go ] ] ] ]`);
  assert.equal(trees[0].source, "[.IP [.N' [.N0 Jo ] ] [.I' [.I' [.V' go ] ] ] ]");
});

test('a tree with a missing bracket is reported and the next one still found', () => {
  const { trees, broken } = findTrees(`[IP [NP [N Kim]] [VP [V go]]\n\n${SLEEP}`);
  assert.equal(broken.length, 1);
  assert.equal(trees.length, 1);
});

test('a plain list of sentences', () => {
  assert.deepEqual(findSentences('Homework 2:\n1. Kim will sleep.\n(b) The dog can swim\n\nName\n'), ['Kim will sleep.', 'The dog can swim']);
  assert.deepEqual(findSentences('Homework 5\nAnn will sing.\nBo can read.'), ['Ann will sing.', 'Bo can read.']);
});

test('each tree is judged: ready, skipping levels, or a problem', () => {
  const judge = (s, o) => assess(parseBracket(s), o);
  assert.equal(judge(SLEEP).status, 'ready');
  const short = judge('[IP [NP [N Kim]] [I will] [VP [V sleep]]]');
  assert.equal(short.status, 'levels');
  assert.equal(judge(short.full).status, 'ready');
  assert.match(judge('[S [NP Kim] [VP sleeps]]').why, /X-bar|needs/);
  assert.match(judge("[IP [NP [N' [N what]]] [VP [V' [V see] [NP t_i]]]]").why, /movement/);
  assert.match(judge(SLEEP, { movement: true }).why, /movement/);
});

// a small zip, as Word would write one
function zip(files) {
  const locals = [], central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = deflateRawSync(content), n = Buffer.from(name);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(data.length, 18); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    locals.push(l, n, data); central.push(c, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, e]);
}

test('a Word file gives its text, whole even when Word splits it, and its pictures', async () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>[NP [N’ </w:t></w:r><w:r><w:t xml:space="preserve">[N Kim]]] &amp; more</w:t></w:r></w:p><w:p><w:r><w:t>next</w:t></w:r></w:p></w:body></w:document>';
  const got = await readDocx(zip({ 'word/document.xml': xml, 'word/media/image1.png': 'PNG', 'other.xml': 'x' }));
  assert.equal(got.text, '[NP [N’ [N Kim]]] & more\nnext\n');
  assert.deepEqual(got.pictures.map(p => [p.name, p.type, p.bytes.length]), [['image1.png', 'image/png', 3]]);
  await assert.rejects(readDocx(Buffer.from('not a zip at all, just words')), /Word/);
});
