// Courses: weeks of questions, what a student has done in them, what they hand in, and the gradebook.
// Pure (no DOM), so the server uses the same code to copy, check and mark.
import { readQuestion, checkAnswer, skillsOf, newId, SKILLS, typeOf } from './questions.js';
import { readAssignment, wordsOf } from './assignment.js';
import { findTrees, findSentences, assess } from './importer.js';

export const MAX_WEEKS = 40, MAX_QUESTIONS = 100, MAX_TOTAL = 800;
const str = (v, max, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback);

// ---------------------------------------------------------------- the model

export const newCourse = (title = 'My course') => ({ format: 'trees-course', version: 1, id: newId(), title, need: 2, weeks: [{ id: newId(), title: 'Week 1', questions: [] }] });

export function hashOf(value) {
  let a = 0x811c9dc5, b = 0;
  for (const c of JSON.stringify(value)) { a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0; b = (Math.imul(b, 31) + c.charCodeAt(0)) >>> 0; }
  return a.toString(36) + b.toString(36);
}

// Reads a course (or an old assignment) from a file, a link or the server: a clean copy, or a thrown message.
export function readCourse(data) {
  if (data?.format === 'trees-assignment') {
    const a = readAssignment(data);
    const id = 'a' + hashOf(a.title);
    return { format: 'trees-course', version: 1, id, title: a.title, need: a.need, weeks: [{ id: id + '-w', title: a.title, questions: a.items.map(it => ({ id: 'q' + hashOf(wordsOf(it.keys[0])), type: 'tree', sentence: it.sentence, keys: it.keys })) }] };
  }
  if (!data || data.format !== 'trees-course' || !Array.isArray(data.weeks)) throw new Error('That is not a course or an assignment.');
  if (data.weeks.length > MAX_WEEKS) throw new Error(`A course holds at most ${MAX_WEEKS} weeks.`);
  let total = 0;
  const weeks = data.weeks.map((w, i) => {
    if (!Array.isArray(w?.questions) || w.questions.length > MAX_QUESTIONS) throw new Error(`Week ${i + 1} cannot be read.`);
    total += w.questions.length;
    return {
      id: str(w.id, 40) || newId(), title: str(w.title, 120, `Week ${i + 1}`), ...(str(w.due, 30) ? { due: str(w.due, 30) } : {}),
      questions: w.questions.map((q, j) => { try { return readQuestion(q); } catch (e) { throw new Error(`Week ${i + 1}, question ${j + 1}: ${e.message}`); } }),
    };
  });
  if (total > MAX_TOTAL) throw new Error('That course is too big.');
  return { format: 'trees-course', version: 1, id: str(data.id, 40) || newId(), title: str(data.title, 120, 'Course'), need: [1, 2, 3].includes(data.need) ? data.need : 2, weeks };
}

// What is shared with students: the course without the instructor's unfinished items.
export const shareable = (course, weekId) => ({ format: 'trees-course', version: 1, id: course.id, title: course.title, need: course.need,
  weeks: course.weeks.filter(w => (!weekId || w.id === weekId) && w.questions.length).map(({ id, title, due, questions }) => ({ id, title, ...(due ? { due } : {}), questions })) });

// Weeks arriving again (or one at a time) are merged into the course the student already has.
export function merge(have, incoming) {
  if (!have) return incoming;
  const weeks = have.weeks.slice();
  for (const w of incoming.weeks) {
    const i = weeks.findIndex(x => x.id === w.id);
    if (i < 0) weeks.push(w); else weeks[i] = w;
  }
  return { ...incoming, weeks };
}

export const copyCourse = course => ({ ...JSON.parse(JSON.stringify(course)), template: undefined, id: newId() });

// ---------------------------------------------------------------- what a student has done
// progress = { [question id]: { answer, tries, ok: hash | null, skills: [ids], first: bool } }

// Records one Check. Returns the new entry. A right answer is never replaced by a later wrong one.
export function attempt(progress, q, answer, result) {
  const h = hashOf(q);
  let p = progress[q.id];
  if (!p || p.h !== h) p = progress[q.id] = { h, tries: 0, ok: false, skills: [], first: false, answer: null };
  if (result.unready) { p.draft = answer; return p; }
  p.tries++;
  p.draft = answer;
  if (result.pass && p.tries === 1) p.first = true;
  if (!p.ok) p.answer = answer;
  if (result.pass) { p.ok = true; p.answer = answer; }
  for (const [id, pass] of Object.entries(result.skills)) if (pass && !p.skills.includes(id)) p.skills.push(id);
  return p;
}
export const entry = (progress, q) => (progress?.[q.id]?.h === hashOf(q) ? progress[q.id] : null);
export const isDone = (progress, q) => !!entry(progress, q)?.ok;
export const weekDone = (progress, week) => week.questions.filter(q => isDone(progress, q)).length;

const skillCache = new WeakMap();
const tested = q => { if (!skillCache.has(q)) skillCache.set(q, skillsOf(q)); return skillCache.get(q); };

// Every skill the course tests: how many different questions were right for it, and whether that passes it.
export function courseSkills(course, progress = {}) {
  const out = {};
  for (const q of course.weeks.flatMap(w => w.questions)) {
    for (const id of tested(q)) {
      const s = (out[id] ||= { id, name: SKILLS[id].name, total: 0, count: 0, first: 0 });
      s.total++;
      const p = entry(progress, q);
      if (p?.skills.includes(id)) { s.count++; if (p.first) s.first++; }
    }
  }
  return Object.values(out).map(s => {
    // a skill with fewer questions than the pass rule asks for is passed by getting all there are
    const need = Math.min(course.need, s.total);
    return { ...s, need, passed: s.count >= need, star: s.first >= need };
  });
}

// ---------------------------------------------------------------- links

const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function pack(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  if (typeof CompressionStream === 'undefined') return 'j.' + toB64(bytes);
  return 'z.' + toB64(await pipe(bytes, new CompressionStream('deflate-raw')));
}
export async function unpack(code) {
  try {
    try { code = decodeURIComponent(code); } catch { /* not encoded */ }
    code = code.replace(/\s+/g, '').replace(/[^A-Za-z0-9_-]+$/, '');
    let bytes = fromB64(code.slice(2));
    if (code.startsWith('z.')) bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    else if (!code.startsWith('j.')) throw new Error();
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { throw new Error('That link or code is incomplete or damaged. Copy the whole of it and try again.'); }
}

// ---------------------------------------------------------------- handing in

export function handIn(course, progress, who, date) {
  const answers = {};
  for (const q of course.weeks.flatMap(w => w.questions)) {
    const p = entry(progress, q);
    if (p?.tries) answers[q.id] = { a: q.type === 'tree' ? { tree: p.answer?.tree } : p.answer, n: p.tries, f: p.first ? 1 : 0, s: p.skills };
  }
  return { format: 'trees-results', version: 1, course: course.id, title: course.title, name: str(who.name, 80), number: str(who.number, 40), date: str(date, 30), answers };
}

// The text a student sends: a line a person can read, then the code the teacher's page reads.
export async function handInText(results, done, total) {
  return `${results.title}: results from ${results.name || 'a student'}${results.number ? ` (${results.number})` : ''}, ${done} of ${total} questions right (${results.date})\n` +
    `[TREE-RESULTS ${await pack(results)} END]`;
}

// Every set of results in a pile of text or files (several emails pasted at once are fine).
export async function readResults(textIn) {
  const out = [], errors = [];
  for (const m of String(textIn).matchAll(/TREE-RESULTS([\s\S]*?)END\]/g)) {
    try {
      const r = await unpack(m[1].replace(/[>\s]/g, ''));             // mail programs quote and wrap lines
      if (r?.format !== 'trees-results' || typeof r.answers !== 'object') throw new Error();
      out.push(r);
    } catch (e) { errors.push('One set of results was damaged: ask that student to send it again.'); }
  }
  if (!out.length && !errors.length) errors.push('No results found there. Paste the whole message the student sent, or choose their file.');
  return { results: out, errors };
}

// The instructor's page marks the answers again against its own key, so what a student sends is answers, not scores.
export function gradebook(course, submissions) {
  const students = new Map();
  for (const r of submissions) {
    if (r.course !== course.id) continue;
    const who = (str(r.number, 40) || str(r.name, 80) || 'no name').toLowerCase();
    const s = students.get(who) || { name: str(r.name, 80, '(no name)'), number: str(r.number, 40), answers: {}, date: r.date };
    Object.assign(s.answers, r.answers);                     // a later hand-in adds to and replaces an earlier one
    s.date = r.date || s.date;
    students.set(who, s);
  }
  const rows = [...students.values()].map(s => {
    const progress = {};
    let tries = 0;
    for (const q of course.weeks.flatMap(w => w.questions)) {
      const sent = s.answers[q.id];
      if (!sent) continue;
      let r;
      try { r = checkAnswer(q, sent.a); } catch (e) { continue; }
      const p = attempt(progress, q, sent.a, r);
      p.tries = Math.max(1, Number(sent.n) || 1);
      tries += p.tries;
      p.first = !!sent.f && r.pass;
      // a tree skill got right on an earlier try still counts, as it does for the student
      if (q.type === 'tree') for (const id of Array.isArray(sent.s) ? sent.s : []) if (tested(q).includes(id) && !p.skills.includes(id)) p.skills.push(id);
    }
    const skills = courseSkills(course, progress);
    return { name: s.name, number: s.number, date: s.date, tries,
      weeks: course.weeks.map(w => ({ done: weekDone(progress, w), total: w.questions.length })),
      skills, passed: skills.filter(k => k.passed).length };
  });
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export function toCsv(course, rows) {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const skills = courseSkills(course);
  const head = ['Name', 'Student number', ...course.weeks.map(w => w.title + ' (right)'), 'Skills passed', ...skills.map(s => s.name), 'Tries', 'Sent'];
  const lines = rows.map(r => [r.name, r.number, ...r.weeks.map(w => `${w.done} of ${w.total}`), `${r.passed} of ${r.skills.length}`,
    ...skills.map(s => (r.skills.find(k => k.id === s.id)?.passed ? 'passed' : 'not yet')), r.tries, r.date]);
  return [head, ...lines].map(l => l.map(cell).join(',')).join('\r\n');
}

// ---------------------------------------------------------------- bringing in old material

// Lines that belong to another subject's worksheet, which must not be taken for sentences needing a tree.
const NOT_SYNTAX = /[ɐ-ʯθðŋʃʒβɣɸχʔˈˌː]|\b(derive|underlying|surface|phonem\w*|allophon\w*|syllab\w*|transcri\w*|IPA|phonolog\w*|phonetic\w*|lambda|denotation|semantic type|truth value)\b|λ|∀|∃/i;
const INSTRUCTION = /^(draw|give|write|for each|answer|explain|complete|using|use|look at|consider|identify|say whether|show|due|please|hand in|submit)\b|[?:]\s*$/i;

// What one file or pasted text holds -> { questions, todo: [{ id, sentence, why, key? }], notes: [] }
// `parse` turns a bracketing or LaTeX tree into plain trees (the page's tree editor knows the notations).
export function importText(text, parse) {
  const questions = [], todo = [], notes = [];
  const add = (key, sentence) => {
    const words = wordsOf(key).join(' ').toLowerCase();
    const same = questions.find(q => wordsOf(q.keys[0]).join(' ').toLowerCase() === words);
    if (same) { if (!same.keys.includes(key) && same.keys.length < 8) same.keys.push(key); return; }
    questions.push({ id: newId(), type: 'tree', sentence, keys: [key] });
  };
  const { trees, broken } = findTrees(text);
  let filled = 0;
  for (const t of trees) {
    const { trees: parsed, error } = parse(t.source);
    const short = t.source.replace(/\s+/g, ' ').slice(0, 60);
    if (error || parsed.length !== 1 || parsed[0].word) { todo.push({ id: newId(), sentence: short, why: error || 'This could not be read as one tree.' }); continue; }
    const a = assess(parsed[0], { movement: t.movement });
    const sentence = wordsOf(a.key).join(' ') || short;
    if (a.status === 'ready') add(a.key, sentence);
    else if (a.status === 'levels') { add(a.full, sentence); filled++; }
    else todo.push({ id: newId(), sentence, key: a.key, why: a.why });
  }
  for (const line of broken) todo.push({ id: newId(), sentence: line, why: 'A bracket is never closed.' });
  if (filled) notes.push(`${filled} tree${filled > 1 ? 's had' : ' had'} levels left out (such as N′ or NP); they have been filled in. Open one to check.`);

  // anything outside the trees may be sentences that still need one
  let rest = String(text);
  for (const t of trees) rest = rest.split(t.source).join('\n');
  rest = rest.replace(/^([ \t]*(?:\(?\w{1,3}[.)][ \t]+)?)(?:please )?(?:draw|build|give)\b[^:\n]{0,60}:[ \t]*(?=\S)/gim, '$1');   // “Draw a tree for: …”
  const found = trees.length || broken.length
    ? findSentences(rest).filter(s => /[.!]$/.test(s) && !INSTRUCTION.test(s) && !/\\|tree/i.test(s))
    : findSentences(rest);
  const lines = rest.split(/\r?\n/).filter(l => NOT_SYNTAX.test(l) && /\p{L}{2}/u.test(l));
  let skipped = 0;
  for (const s of found) {
    if (NOT_SYNTAX.test(s)) continue;
    if (INSTRUCTION.test(s)) { skipped++; continue; }
    todo.push({ id: newId(), sentence: s.replace(/[.?!]+$/, ''), why: 'A sentence with no tree yet: draw its answer, or delete it.' });
  }
  if (lines.length) notes.push(`${lines.length} line${lines.length > 1 ? 's look' : ' looks'} like phonetics, phonology or semantics, not syntax, so ${lines.length > 1 ? 'they were' : 'it was'} not turned into a tree question. Use “Add a question” for those. The first: “${lines[0].trim().slice(0, 70)}”`);
  if (skipped) notes.push(`${skipped} line${skipped > 1 ? 's of instructions were' : ' of instructions was'} left out.`);
  if (!questions.length && !todo.length && !lines.length) notes.push('No trees or sentences were found.');
  return { questions, todo, notes };
}

export const describe = q => typeOf(q).name;
