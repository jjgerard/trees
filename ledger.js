// The skill ledger: which skills a student has passed. Pure functions plus a small store, tested with `node --test`.
// Rules (PLAN.md): a skill is passed after it is right in `need` different sentences, and is never taken away.
// The first check of a sentence is recorded once and never rewritten; `need` first-try successes earn a clean-pass star.
// The record is the student's, not the assignment's: it carries across assignments.
import { SKILLS } from './marking.js?v=4';

export const emptyLedger = () => ({ version: 1, skills: {}, first: {} });

// Two sentences are the same item if they have the same words.
export const sentenceKey = words => words.map(w => w.toLowerCase()).join(' ');

// Enter one Check. `result` is what mark() returned. Changes `ledger`; returns the skills this check passed.
export function record(ledger, words, result, need, ids = Object.keys(SKILLS)) {
  if (!result.wordsMatch) return [];
  const key = sentenceKey(words);
  const right = ids.filter(id => result.skills[id]?.pass);
  if (!Object.hasOwn(ledger.first, key)) ledger.first[key] = { right, complete: result.complete };
  for (const id of right) {
    const s = (ledger.skills[id] ||= { items: [], clean: [], passed: false, star: false });
    if (!s.items.includes(key)) s.items.push(key);
    if (ledger.first[key].right.includes(id) && !s.clean.includes(key)) s.clean.push(key);
  }
  const newly = [];
  for (const [id, s] of Object.entries(ledger.skills)) {
    if (!s.passed && s.items.length >= need) { s.passed = true; newly.push(id); }
    if (s.clean.length >= need) s.star = true;
  }
  return newly;
}

export function standing(ledger, id) {
  const s = ledger.skills[id];
  return { count: s ? s.items.length : 0, passed: !!s && s.passed, star: !!s && s.star };
}

// What a student can send their teacher. It is plain text from their own browser, so it is a report, not proof.
export function report(ledger, { name, title, done, total, skills, date }) {
  const lines = [`Tree marking results${name ? ' for ' + name : ''}`, `${title}: ${done} of ${total} sentences done (${date})`, ''];
  for (const id of skills) {
    const s = standing(ledger, id);
    lines.push(`${s.passed ? '[passed]' : '[not yet]'} ${SKILLS[id].name}${s.star ? ' (right first time)' : ''}`);
  }
  return lines.join('\n');
}

// Where the ledger is kept. Accounts (PLAN.md, phase 6) replace this with a server that offers the same two calls.
export function localStore(storage, name = 'trees-studio-ledger-v1') {
  return {
    async load() {
      try {
        const l = JSON.parse(storage.getItem(name));
        if (l && l.version === 1 && l.skills && l.first) return l;
      } catch (e) { /* unreadable or blocked: start afresh */ }
      return emptyLedger();
    },
    async save(ledger) { try { storage.setItem(name, JSON.stringify(ledger)); } catch (e) { /* full or blocked */ } },
  };
}
