// Formal semantics in the style of Heim & Kratzer: a typed lambda calculus, evaluated over small finite models, and
// composition of a tree (function application, predicate modification, predicate abstraction). Pure, no DOM.
//
// Formulas: λx. cat(x)   λP. λQ. ∀x[P(x) → Q(x)]   like(ann, x)   ∃x[dog(x) ∧ bark(x)]
// ASCII works too: \x. or lambda x.  forall x  exists x  not  and  or  ->  =
// Variables are x y z u w (individuals), P Q R (<e,t>), and p q (truth values); any other letter-name can be typed as
// λF<et,t>. Predicate constants are words (cat, like); individual constants are words used as arguments.

// ---------------------------------------------------------------- types

export const E = 'e', T = 't';
export const fn = (a, b) => ({ a, b });
export const sameType = (x, y) => x === y || (!!x && !!y && typeof x === 'object' && typeof y === 'object' && sameType(x.a, y.a) && sameType(x.b, y.b));
export const showType = t => (typeof t === 'string' ? t : `⟨${showType(t.a)},${showType(t.b)}⟩`);

// "e", "<e,t>", "⟨⟨e,t⟩,t⟩", and the short "et", "<et,t>" all read.
export function parseType(src) {
  const s = String(src).replace(/[⟨〈(]/g, '<').replace(/[⟩〉)]/g, '>').replace(/\s+/g, '');
  let i = 0;
  const one = () => {
    if (s[i] === 'e' || s[i] === 't') return s[i++];
    if (s[i] !== '<') throw new Error('A type is e, t, or a pair such as ⟨e,t⟩.');
    i++;
    const a = piece();
    if (s[i] === ',') i++;
    const b = piece();
    if (s[i] !== '>') throw new Error('A pair needs a closing ⟩.');
    i++;
    return fn(a, b);
  };
  // inside a pair, "et" is short for ⟨e,t⟩
  const piece = () => {
    const first = one();
    if (s[i] === 'e' || s[i] === 't') return fn(first, one());
    return first;
  };
  const t = s === 'et' ? (i = 2, fn(E, T)) : one();
  if (i < s.length) throw new Error('There is something left over after the type.');
  return t;
}

const DEFAULT_TYPES = { x: E, y: E, z: E, u: E, w: E, P: fn(E, T), Q: fn(E, T), R: fn(E, T), p: T, q: T };
const defaultType = name => DEFAULT_TYPES[name.replace(/[0-9'′]+$/, '')];

// ---------------------------------------------------------------- reading a formula

const WORDS = { lambda: 'λ', forall: '∀', exists: '∃', not: '¬', and: '∧', or: '∨', iff: '↔' };

function lex(src) {
  const s = String(src).replace(/->|=>/g, '→').replace(/<->|<=>/g, '↔').replace(/\\/g, 'λ').replace(/&+/g, '∧').replace(/~|!/g, '¬').replace(/\|+/g, '∨');
  const out = [];
  const re = /\s*(?:([λ∀∃¬∧∨→↔=.,()[\]:<>⟨⟩])|([A-Za-z_][A-Za-z0-9_'′-]*))/y;
  let m, end = 0;
  while ((m = re.exec(s))) {
    out.push(m[1] ? m[1] : WORDS[m[2]] || { name: m[2] });
    end = re.lastIndex;
  }
  if (s.slice(end).trim()) throw new Error(`“${s.slice(end).trim()[0]}” is not something a formula can contain.`);
  return out;
}

// -> an expression tree: {k:'lam', v, type, body} {k:'q', q, v, body} {k:'app', f, x} {k:'var', name} {k:'const', name}
//    {k:'not', x} {k:'bin', op, x, y}
export function parse(src) {
  const toks = lex(src);
  let i = 0;
  const peek = () => toks[i];
  const need = t => { if (toks[i] !== t) throw new Error(i >= toks.length ? `The formula stops early: a “${t}” is missing.` : `A “${t}” was expected.`); i++; };
  const name = () => { const t = toks[i]; if (!t || typeof t !== 'object') throw new Error('A variable name is missing.'); i++; return t.name; };

  const readType = () => {                       // the tokens of a type written after a variable
    let text = '', depth = 0;
    while (i < toks.length) {
      const t = toks[i];
      if (t === '<' || t === '⟨') depth++;
      else if (t === '>' || t === '⟩') depth--;
      else if (depth === 0 && !(typeof t === 'object' && /^(e|t|et)$/.test(t.name) && !text)) break;
      text += typeof t === 'object' ? t.name : t;
      i++;
      if (depth === 0) break;
    }
    return parseType(text);
  };

  const binder = bound => {
    const v = name();
    let type = defaultType(v);
    if (peek() === '<' || peek() === '⟨') type = readType();
    else if (peek() === ':') { i++; type = readType(); }
    if (!type) throw new Error(`What type is “${v}”? Write it after the name, such as ${v}⟨e,t⟩, or use x, y, P or Q.`);
    if (peek() === '.') i++;
    return { v, type, bound: new Set([...bound, v]) };
  };

  // lowest first: ↔, →, ∨, ∧, then ¬ and binders, then application
  const iff = b => { let x = imp(b); while (peek() === '↔') { i++; x = { k: 'bin', op: '↔', x, y: imp(b) }; } return x; };
  const imp = b => { const x = or(b); if (peek() !== '→') return x; i++; return { k: 'bin', op: '→', x, y: imp(b) }; };
  const or = b => { let x = and(b); while (peek() === '∨') { i++; x = { k: 'bin', op: '∨', x, y: and(b) }; } return x; };
  const and = b => { let x = unary(b); while (peek() === '∧') { i++; x = { k: 'bin', op: '∧', x, y: unary(b) }; } return x; };
  const unary = b => {
    const t = peek();
    if (t === '¬') { i++; return { k: 'not', x: unary(b) }; }
    if (t === 'λ') { i++; const q = binder(b); return { k: 'lam', v: q.v, type: q.type, body: iff(q.bound) }; }
    if (t === '∀' || t === '∃') { i++; const q = binder(b); return { k: 'q', q: t, v: q.v, type: q.type, body: peek() === '[' || peek() === '(' ? unary(q.bound) : iff(q.bound) }; }
    const x = app(b);
    if (peek() === '=') { i++; return { k: 'bin', op: '=', x, y: app(b) }; }
    return x;
  };
  const app = b => {
    let x = atom(b);
    while (peek() === '(') {
      i++;
      // like(y, x) is shorthand for like(x)(y): the last argument goes in first, as in Heim & Kratzer's like-type verbs
      const args = [iff(b)];
      while (peek() === ',') { i++; args.push(iff(b)); }
      need(')');
      for (const a of x.k === 'const' && args.length > 1 ? args.reverse() : args) x = { k: 'app', f: x, x: a };
    }
    return x;
  };
  const atom = b => {
    const t = toks[i];
    if (t === '[' || t === '(') { i++; const x = iff(b); need(t === '[' ? ']' : ')'); return x; }
    if (t && typeof t === 'object') { i++; return b.has(t.name) ? { k: 'var', name: t.name } : { k: 'const', name: t.name }; }
    if (t === 'λ' || t === '∀' || t === '∃' || t === '¬') return unary(b);
    throw new Error(i >= toks.length ? 'The formula stops early.' : `“${t}” is not expected there.`);
  };

  if (!toks.length) throw new Error('Write a formula first.');
  const out = iff(new Set());
  if (i < toks.length) throw new Error('There is something left over at the end of the formula. Check the brackets.');
  return out;
}

export function show(x, inside = 0) {
  const wrap = (s, level) => (level < inside ? `[${s}]` : s);
  switch (x.k) {
    case 'var': case 'const': return x.name;
    case 'lam': return wrap(`λ${x.v}${defaultType(x.v) && sameType(defaultType(x.v), x.type) ? '' : showType(x.type)}. ${show(x.body)}`, 0);
    case 'q': return wrap(`${x.q}${x.v}[${show(x.body)}]`, 6);
    case 'not': return `¬${show(x.x, 5)}`;
    case 'bin': { const level = { '↔': 1, '→': 2, '∨': 3, '∧': 4, '=': 5 }[x.op]; return wrap(`${show(x.x, level + (x.op === '→' ? 1 : 0))} ${x.op} ${show(x.y, level)}`, level); }
    default: {
      const args = [];
      let f = x;
      while (f.k === 'app') { args.push(f.x); f = f.f; }
      if (f.k === 'const') return `${f.name}(${args.map(a => show(a)).join(', ')})`;
      return `${show(x.f, 7)}(${show(x.x)})`;
    }
  }
}

// ---------------------------------------------------------------- types of expressions

// The type of an expression, and of every constant in it (predicates take individuals and give t). Throws if ill-typed.
export function typecheck(expr, constants = new Map()) {
  const go = (x, env, want) => {
    switch (x.k) {
      case 'var': return check(env.get(x.name), want, x.name);
      case 'const': {
        const known = constants.get(x.name);
        if (known) return check(known, want, x.name);
        const t = want || E;
        constants.set(x.name, t);
        return t;
      }
      case 'lam': {
        if (want && typeof want !== 'object') throw new Error(`A λ-expression is a function, but a ${showType(want)} is needed here.`);
        if (want && !sameType(want.a, x.type)) throw new Error(`λ${x.v} takes a ${showType(x.type)}, but a ${showType(want.a)} is needed here.`);
        return fn(x.type, go(x.body, new Map(env).set(x.v, x.type), want?.b));
      }
      case 'q': go(x.body, new Map(env).set(x.v, x.type), T); return check(T, want, x.q);
      case 'not': go(x.x, env, T); return check(T, want, '¬');
      case 'bin':
        if (x.op === '=') { go(x.x, env, E); go(x.y, env, E); } else { go(x.x, env, T); go(x.y, env, T); }
        return check(T, want, x.op);
      default: {
        // a predicate constant's type comes from how it is used: its arguments first
        let head = x, args = [];
        while (head.k === 'app') { args.unshift(head.x); head = head.f; }
        if (head.k === 'const' && !constants.has(head.name)) {
          const types = args.map(a => go(a, env, a.k === 'const' && constants.get(a.name) ? undefined : a.k === 'const' ? E : undefined));
          constants.set(head.name, types.reduceRight((out, a) => fn(a, out), want || T));
        }
        const f = go(x.f, env);
        if (typeof f !== 'object') throw new Error(`“${show(x.f)}” is not a function, so it cannot take “${show(x.x)}”.`);
        go(x.x, env, f.a);
        return check(f.b, want, show(x));
      }
    }
  };
  const check = (got, want, what) => {
    if (!got) throw new Error(`“${what}” has no type here.`);
    if (want && !sameType(got, want)) throw new Error(`“${what}” has type ${showType(got)}, but a ${showType(want)} is needed here.`);
    return got;
  };
  return go(expr, new Map());
}

// ---------------------------------------------------------------- meaning in a model

// A model: { individuals: ['ann','bob'], sets: { cat: ['ann'] }, relations: { like: [['ann','bob']] } }
// A relation lists [subject, object]; ⟦like⟧ takes the object first, then the subject.
export function modelValues(model) {
  const out = new Map();
  for (const d of model.individuals) out.set(d, d);
  for (const [name, members] of Object.entries(model.sets || {})) out.set(name, d => members.includes(d));
  for (const [name, pairs] of Object.entries(model.relations || {})) out.set(name, obj => subj => pairs.some(([s, o]) => s === subj && o === obj));
  return out;
}

// Every possible value of a type, for quantifying and for comparing functions. Small types only.
function domain(type, individuals) {
  if (type === E) return individuals;
  if (type === T) return [true, false];
  const args = domain(type.a, individuals), results = domain(type.b, individuals);
  if (Math.pow(results.length, args.length) > 4096) throw new Error('That type is too big to check.');
  let tables = [[]];
  for (let i = 0; i < args.length; i++) tables = tables.flatMap(t => results.map(r => [...t, r]));
  return tables.map(table => tabled(type, individuals, table, args));
}
const keyOf = (value, type, individuals) => (typeof type === 'string' ? String(value) : '(' + domain(type.a, individuals).map(a => keyOf(value(a), type.b, individuals)).join(',') + ')');
function tabled(type, individuals, table, args) {
  const index = new Map(args.map((a, i) => [keyOf(a, type.a, individuals), i]));
  return x => table[index.get(keyOf(x, type.a, individuals))];
}

export function evaluate(x, values, individuals, env = new Map()) {
  const go = (y, e = env) => evaluate(y, values, individuals, e);
  switch (x.k) {
    case 'var': return env.get(x.name);
    case 'const': { if (!values.has(x.name)) throw new Error(`The model says nothing about “${x.name}”.`); return values.get(x.name); }
    case 'lam': return a => go(x.body, new Map(env).set(x.v, a));
    case 'q': {
      const holds = a => go(x.body, new Map(env).set(x.v, a));
      const all = domain(x.type, individuals);
      return x.q === '∀' ? all.every(holds) : all.some(holds);
    }
    case 'not': return !go(x.x);
    case 'bin': {
      if (x.op === '=') return go(x.x) === go(x.y);
      const a = go(x.x), b = () => go(x.y);
      return x.op === '∧' ? a && b() : x.op === '∨' ? a || b() : x.op === '→' ? !a || b() : a === b();
    }
    default: {
      const f = go(x.f);
      if (typeof f !== 'function') throw new Error(`“${show(x.f)}” cannot take an argument.`);
      return f(go(x.x));
    }
  }
}

export function truth(src, model) {
  const x = typeof src === 'string' ? parse(src) : src;
  const v = evaluate(x, modelValues(model), model.individuals);
  if (typeof v !== 'boolean') throw new Error('That is not a sentence: it is neither true nor false.');
  return v;
}

// Many small made-up models, the same ones every time. `check(value)` is given a way to work out an expression in one
// model and returns false to stop: what it was looking for has been found.
function inModels(constants, check) {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const individuals = ['d1', 'd2', 'd3'];
  const value = type => {
    if (type === E) return individuals[Math.floor(random() * 3)];
    if (type === T) return random() < 0.5;
    const results = new Map();
    return x => {
      const key_ = keyOf(x, type.a, individuals);
      if (!results.has(key_)) results.set(key_, value(type.b));
      return results.get(key_);
    };
  };
  for (let trial = 0; trial < 400; trial++) {
    const values = new Map([...constants].map(([name, type]) => [name, value(type)]));
    if (!check(x => evaluate(x, values, individuals), value)) return false;
  }
  return true;
}

// Do two formulas mean the same? A formula that differs from the key in any of the models is not equivalent to it.
// -> { same, why }
export function equivalent(answer, key) {
  const a = typeof answer === 'string' ? parse(answer) : answer, k = typeof key === 'string' ? parse(key) : key;
  const constants = new Map();
  const want = typecheck(k, constants);
  let got;
  try { got = typecheck(a, constants); } catch (e) { return { same: false, why: e.message }; }
  if (!sameType(want, got)) return { same: false, why: `Your formula has type ${showType(got)}; the answer has type ${showType(want)}.` };

  const same = inModels(constants, (work, value) => {
    // feed both functions the same arguments until they give a plain value
    let va = work(a), vk = work(k), t = want;
    while (typeof t === 'object') { const arg = value(t.a); va = va(arg); vk = vk(arg); t = t.b; }
    return va === vk;
  });
  return same ? { same: true, why: '' } : { same: false, why: 'There is a situation where your formula and the answer come out differently.' };
}

// Is the second sentence true in every model where the first one is?
export function entails(premise, conclusion) {
  const p = typeof premise === 'string' ? parse(premise) : premise, c = typeof conclusion === 'string' ? parse(conclusion) : conclusion;
  const constants = new Map();
  for (const x of [p, c]) if (typecheck(x, constants) !== T) throw new Error('Only sentences (type t) can entail one another.');
  return inModels(constants, work => !work(p) || work(c));
}

// The names a formula uses, with how many arguments each takes: like(x, y) -> ['like', 2], ann -> ['ann', 0]
export function vocabulary(x, out = new Map()) {
  let head = x, args = 0;
  while (head.k === 'app') { vocabulary(head.x, out); head = head.f; args++; }
  if (head.k === 'const') out.set(head.name, Math.max(args, out.get(head.name) || 0));
  else if (head.k === 'lam' || head.k === 'q') vocabulary(head.body, out);
  else for (const part of [head.x, head.y]) if (part) vocabulary(part, out);
  return out;
}

// Is there still a λ-expression applied to something, so that the formula can be simplified?
export const reducible = x => (x.k === 'app' && x.f.k === 'lam') || [x.f, x.x, x.y, x.body].some(part => !!part && typeof part === 'object' && reducible(part));

// ---------------------------------------------------------------- tidying up: beta reduction

const freeNames = (x, out = new Set()) => {
  if (x.k === 'var') out.add(x.name);
  else if (x.k === 'lam' || x.k === 'q') { const inner = freeNames(x.body); inner.delete(x.v); inner.forEach(n => out.add(n)); }
  else for (const part of [x.f, x.x, x.y]) if (part) freeNames(part, out);
  return out;
};
function substitute(x, name, by) {
  if (x.k === 'var') return x.name === name ? by : x;
  if (x.k === 'const') return x;
  if (x.k === 'lam' || x.k === 'q') {
    if (x.v === name) return x;
    let { v, body } = x;
    const taken = freeNames(by);
    if (taken.has(v)) {
      let n = 1;
      while (taken.has(v + n) || freeNames(body).has(v + n)) n++;
      body = substitute(body, v, { k: 'var', name: v + n });
      v = v + n;
    }
    return { ...x, v, body: substitute(body, name, by) };
  }
  const out = { ...x };
  for (const part of ['f', 'x', 'y']) if (x[part]) out[part] = substitute(x[part], name, by);
  return out;
}
export function reduce(x, depth = 0) {
  if (depth > 200) throw new Error('This does not stop reducing.');
  if (x.k === 'app') {
    const f = reduce(x.f, depth + 1), a = reduce(x.x, depth + 1);
    return f.k === 'lam' ? reduce(substitute(f.body, f.v, a), depth + 1) : { k: 'app', f, x: a };
  }
  if (x.k === 'lam' || x.k === 'q') return { ...x, body: reduce(x.body, depth + 1) };
  const out = { ...x };
  for (const part of ['x', 'y']) if (x[part]) out[part] = reduce(x[part], depth + 1);
  return out;
}

// ---------------------------------------------------------------- composing a tree

// Trees as marking.js reads them: { label, children, word? }. `lexicon` maps a word to a formula; a word mapped to ''
// (will, is, the copula a) means nothing and is passed over. A trace is t1, a moved phrase's binder is a bare number.
// -> { rows: [{ node, label, words, type, formula, rule }], root } in bottom-up order; throws where nothing applies.
export function compose(tree, lexicon) {
  const rows = [], constants = new Map();
  let nodes = 0;
  const lex = word => {
    const low = Object.keys(lexicon).find(k => k.toLowerCase() === word.toLowerCase());
    if (low === undefined) throw new Error(`No meaning has been given for “${word}”.`);
    return lexicon[low];
  };
  const go = (n, env) => {
    const id = nodes++;
    if (n.word) {
      const trace = /^t_?\{?(\d)\}?$/.exec(n.label);
      if (trace) return { id, words: [n.label], x: { k: 'var', name: 'x' + trace[1] }, type: E };
      if (/^\d$/.test(n.label)) return { id, words: [], index: n.label };
      const text = lex(n.label);
      if (!text) return { id, words: [n.label], vacuous: true };
      const x = parse(text);
      return { id, words: [n.label], x, type: typecheck(x, constants) };
    }
    const kids = [];
    let inner = env;
    for (const c of n.children) {
      const k = go(c, inner);
      kids.push(k);
      if (k.index) inner = new Map(env).set('x' + k.index, E);
    }
    const words = kids.flatMap(k => k.words);
    const meaningful = kids.filter(k => !k.vacuous);
    let out;
    const index = meaningful.find(k => k.index);
    if (!meaningful.length) out = { vacuous: true };
    else if (meaningful.length === 1) {
      if (meaningful[0].index) out = meaningful[0];
      else out = { x: meaningful[0].x, type: meaningful[0].type, rule: kids.length > 1 ? 'vacuous sister' : 'non-branching node' };
    } else if (meaningful.length > 2) throw new Error(`“${words.join(' ')}” has more than two meaningful parts.`);
    else if (index) {
      const body = meaningful.find(k => !k.index);
      if (body.index) throw new Error('Two indices are sisters.');
      out = { x: { k: 'lam', v: 'x' + index.index, type: E, body: body.x }, type: fn(E, body.type), rule: 'predicate abstraction' };
    } else {
      const [a, b] = meaningful;
      const takes = (f, x) => typeof f.type === 'object' && sameType(f.type.a, x.type);
      if (takes(a, b)) out = { x: reduce({ k: 'app', f: a.x, x: b.x }), type: a.type.b, rule: 'function application' };
      else if (takes(b, a)) out = { x: reduce({ k: 'app', f: b.x, x: a.x }), type: b.type.b, rule: 'function application' };
      else if (sameType(a.type, fn(E, T)) && sameType(b.type, fn(E, T))) {
        const v = { k: 'var', name: 'y' };
        out = { x: { k: 'lam', v: 'y', type: E, body: reduce({ k: 'bin', op: '∧', x: { k: 'app', f: a.x, x: v }, y: { k: 'app', f: b.x, x: v } }) }, type: a.type, rule: 'predicate modification' };
      } else throw new Error(`Nothing combines ${showType(a.type)} with ${showType(b.type)} at “${words.join(' ')}”.`);
    }
    const row = { ...out, id, words };
    if (!out.vacuous && !out.index && n.children.some(c => !c.word)) rows.push({ node: id, label: n.label, words: words.join(' '), type: out.type, x: out.x, formula: show(out.x), rule: out.rule });
    return row;
  };
  const root = go(tree, new Map());
  return { rows, root: { type: root.type, x: root.x, formula: root.x ? show(root.x) : '' } };
}
