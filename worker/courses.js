// Online courses: publish, join, mark answers and give the instructor a gradebook. Free: no licence is checked.
// The course is stored whole, answers included; students are only ever sent the redacted questions, and are marked here.
import { readCourse, attempt, hashOf, courseSkills, weekDone } from '../course.js';
import { checkAnswer, redact } from '../questions.js';

export const coursesOn = env => env.COURSES === 'true' && !!env.DB;

const MAX_BODY = 600_000, MAX_COURSES = 50, MAX_STUDENTS = 500, MAX_LOG = 100;    // tries kept for one student on one question
const one = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).first();
const run = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).run();
const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;
// without letters and digits that are read for one another
const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
const text = (v, max) => String(v ?? '').trim().slice(0, max);

const forStudent = (row, course) => ({ ...course, id: row.id, online: true,
  weeks: course.weeks.map(w => ({ ...w, questions: w.questions.map(redact) })) });

// what one student has done, in the shape the page keeps, leaving out answers to questions that have since changed
export async function progressOf(env, course, id, userId) {
  const mine = {};
  const questions = new Map(course.weeks.flatMap(w => w.questions).map(q => [q.id, q]));
  for (const a of await all(env, 'SELECT question, hash, entry FROM attempts WHERE course = ? AND user_id = ?', id, userId)) {
    const q = questions.get(a.question);
    if (q && a.hash === hashOf(q)) mine[a.question] = JSON.parse(a.entry);
  }
  return mine;
}

export async function courses(path, env, user, body) {
  const owned = async id => {
    const row = await one(env, 'SELECT id, owner_id, code, body FROM courses WHERE id = ?', text(id, 40));
    return row && row.owner_id === user.id ? row : null;
  };
  const enrolled = async id => {
    const row = await one(env, 'SELECT c.id, c.body FROM courses c JOIN enrolments e ON e.course = c.id WHERE c.id = ? AND e.user_id = ?', text(id, 40), user.id);
    return row || null;
  };
  const no = (error, status = 404) => [{ error }, status];
  const gone = 'That class is not there any more. Ask your teacher.';

  if (path === '/courses/publish') {
    let course;
    try { course = readCourse(body.course); } catch (e) { return no(e.message, 400); }
    const stored = JSON.stringify(course);
    if (stored.length > MAX_BODY) return no('That course is too big to publish. Split it into two courses.', 413);
    const have = await one(env, 'SELECT owner_id, code FROM courses WHERE id = ?', course.id);
    if (have && have.owner_id !== user.id) return no('A course with that identity belongs to someone else. Make a copy of yours and publish the copy.', 409);
    if (!have && (await one(env, 'SELECT COUNT(*) AS n FROM courses WHERE owner_id = ?', user.id)).n >= MAX_COURSES) return no('You have the most courses there can be. Take an old one offline.', 409);
    const code = have?.code || newCode();
    await run(env, 'INSERT INTO courses (id, owner_id, title, code, body, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET title = excluded.title, body = excluded.body, updated = excluded.updated',
      course.id, user.id, course.title, code, stored, Date.now());
    return [{ id: course.id, code }];
  }

  if (path === '/courses/join') {
    const row = await one(env, 'SELECT id, owner_id, title FROM courses WHERE code = ?', text(body.code, 20).toLowerCase());
    if (!row) return no('That code is not recognised. Check it with your teacher.');
    if (row.owner_id === user.id) return no('This is your own class: send the code to your students.', 400);
    const name = text(body.name, 80);
    if (!name) return no('Type your name first.', 400);
    const already = await one(env, 'SELECT 1 AS y FROM enrolments WHERE course = ? AND user_id = ?', row.id, user.id);
    if (!already && (await one(env, 'SELECT COUNT(*) AS n FROM enrolments WHERE course = ?', row.id)).n >= MAX_STUDENTS) return no('That class is full. Ask your teacher.', 403);
    await run(env, 'INSERT INTO enrolments (course, user_id, name, number, joined) VALUES (?, ?, ?, ?, ?) ON CONFLICT (course, user_id) DO UPDATE SET name = excluded.name, number = excluded.number',
      row.id, user.id, name, text(body.number, 40), Date.now());
    return [{ id: row.id, title: row.title }];
  }

  if (path === '/courses/list') {
    const mine = await all(env, 'SELECT c.id, c.body FROM courses c JOIN enrolments e ON e.course = c.id WHERE e.user_id = ?', user.id);
    const out = [];
    for (const row of mine) {
      const course = JSON.parse(row.body), progress = await progressOf(env, course, row.id, user.id);
      const shown = forStudent(row, course);
      // the page files what is done under the question as it was sent
      for (const q of shown.weeks.flatMap(w => w.questions)) if (progress[q.id]) progress[q.id].h = hashOf(q);
      out.push({ course: shown, progress });
    }
    return [{ enrolled: out, owned: await all(env, 'SELECT id, title, code FROM courses WHERE owner_id = ?', user.id) }];
  }

  if (path === '/courses/attempt') {
    const row = await enrolled(body.id);
    if (!row) return no(gone);
    const q = JSON.parse(row.body).weeks.flatMap(w => w.questions).find(x => x.id === body.question);
    if (!q) return no('Your teacher has changed this question. Press “Get my classes” to fetch the new one.', 409);
    if (JSON.stringify(body.answer ?? null).length > 20_000) return no('That answer is too long.', 413);
    let result;
    try { result = checkAnswer(q, body.answer); } catch (e) { return no('That answer could not be read.', 400); }
    if (!result.unready) {
      const old = await one(env, 'SELECT hash, entry FROM attempts WHERE course = ? AND user_id = ? AND question = ?', row.id, user.id, q.id);
      const progress = old ? { [q.id]: JSON.parse(old.entry) } : {};
      const entry = attempt(progress, q, q.type === 'tree' ? { tree: body.answer.tree } : body.answer, result);
      await run(env, 'INSERT INTO attempts (course, user_id, question, hash, entry, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (course, user_id, question) DO UPDATE SET hash = excluded.hash, entry = excluded.entry, updated = excluded.updated',
        row.id, user.id, q.id, hashOf(q), JSON.stringify(entry), Date.now());
      // what was wrong, in the words the student was given
      const notes = [result.message];
      if (q.type === 'tree' && result.detail) notes.push(...result.detail.nodes.flatMap(n => n.reasons.map(r => `${n.label}: ${r.message}`)), ...result.detail.hints.map(h => h.message));
      await run(env, 'INSERT INTO attempt_log (course, user_id, question, hash, answer, pass, notes, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        row.id, user.id, q.id, hashOf(q), JSON.stringify(entry.draft), result.pass ? 1 : 0, JSON.stringify(notes), Date.now());
      await run(env, 'DELETE FROM attempt_log WHERE course = ? AND user_id = ? AND question = ? AND rowid NOT IN (SELECT rowid FROM attempt_log WHERE course = ? AND user_id = ? AND question = ? ORDER BY rowid DESC LIMIT ?)',
        row.id, user.id, q.id, row.id, user.id, q.id, MAX_LOG);
    }
    // feedback only: nothing in it that is the answer
    const { pass, message, skills, unready, detail } = result;
    return [{ result: { pass, message, skills, unready, detail: q.type === 'tree' ? detail : q.type === 'derivation' || q.type === 'paradigm' || q.type === 'stress' || q.type === 'tone' ? detail : undefined } }];
  }

  if (path === '/courses/gradebook') {
    const row = await owned(body.id);
    if (!row) return no('Publish the course first.');
    const course = JSON.parse(row.body);
    const students = await all(env, 'SELECT e.user_id, e.name, e.number, u.email FROM enrolments e JOIN users u ON u.id = e.user_id WHERE e.course = ?', row.id);
    const rows = [];
    for (const s of students) {
      const progress = await progressOf(env, course, row.id, s.user_id);
      const skills = courseSkills(course, progress);
      rows.push({ user: s.user_id, name: s.name, number: s.number, email: s.email, weeks: course.weeks.map(w => ({ done: weekDone(progress, w), total: w.questions.length })),
        skills, passed: skills.filter(k => k.passed).length, tries: Object.values(progress).reduce((n, p) => n + p.tries, 0), date: '' });
    }
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return [{ rows, course: { id: row.id, title: course.title, need: course.need, weeks: course.weeks } }];
  }

  // one student, try by try: for the class's owner only, so the questions go with their answers
  if (path === '/courses/student') {
    const row = await owned(body.id);
    const who = text(body.user, 80);
    const s = row && await one(env, 'SELECT e.name, e.number, u.email FROM enrolments e JOIN users u ON u.id = e.user_id WHERE e.course = ? AND e.user_id = ?', row.id, who);
    if (!s) return no('That student is not in this class.');
    const course = JSON.parse(row.body);
    const log = await all(env, 'SELECT question, hash, answer, pass, notes, at FROM attempt_log WHERE course = ? AND user_id = ? ORDER BY rowid', row.id, who);
    const last = new Map((await all(env, 'SELECT question, hash, entry FROM attempts WHERE course = ? AND user_id = ?', row.id, who)).map(a => [a.question, a]));
    const weeks = course.weeks.map(w => ({ title: w.title, questions: w.questions.map(q => {
      const tries = log.filter(a => a.question === q.id).map(a => ({ at: a.at, pass: !!a.pass, answer: JSON.parse(a.answer), notes: JSON.parse(a.notes), old: a.hash !== hashOf(q) }));
      const kept = last.get(q.id), entry = kept && kept.hash === hashOf(q) ? JSON.parse(kept.entry) : null;
      // tries made before each one was recorded: only their number and the last answer are known
      return { question: q, done: !!entry?.ok, tries, unrecorded: Math.max(0, (entry?.tries || 0) - tries.filter(t => !t.old).length), ...(tries.length || !entry ? {} : { lastAnswer: entry.draft }) };
    }) }));
    return [{ name: s.name, number: s.number, email: s.email, title: course.title, weeks }];
  }

  if (path === '/courses/leave' || path === '/courses/remove') {
    const removing = path === '/courses/remove';
    if (removing && !await owned(body.id)) return no('Not found');
    const who = removing ? text(body.user, 80) : user.id;
    await run(env, 'DELETE FROM attempts WHERE course = ? AND user_id = ?', text(body.id, 40), who);
    await run(env, 'DELETE FROM attempt_log WHERE course = ? AND user_id = ?', text(body.id, 40), who);
    await run(env, 'DELETE FROM enrolments WHERE course = ? AND user_id = ?', text(body.id, 40), who);
    return [{ ok: true }];
  }

  if (path === '/courses/delete') {
    const row = await owned(body.id);
    if (row) for (const [table, column] of [['attempts', 'course'], ['attempt_log', 'course'], ['enrolments', 'course'], ['courses', 'id']]) await run(env, `DELETE FROM ${table} WHERE ${column} = ?`, row.id);
    return [{ ok: true }];
  }

  return no('Not found');
}

// an account being deleted takes its courses, places and answers with it
export async function forget(env, userId) {
  for (const sql of ['DELETE FROM attempts WHERE course IN (SELECT id FROM courses WHERE owner_id = ?)', 'DELETE FROM enrolments WHERE course IN (SELECT id FROM courses WHERE owner_id = ?)',
    'DELETE FROM attempt_log WHERE course IN (SELECT id FROM courses WHERE owner_id = ?)', 'DELETE FROM attempt_log WHERE user_id = ?',
    'DELETE FROM courses WHERE owner_id = ?', 'DELETE FROM attempts WHERE user_id = ?', 'DELETE FROM enrolments WHERE user_id = ?']) await run(env, sql, userId);
}
