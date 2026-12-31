// A practice learning system, to show the integration before any institution has registered it. It speaks real LTI 1.3
// to lti.js: the same login, signed launch, week picker and grade passback that Blackboard would use. Its people are
// made up, and each visit to /lti/demo starts an empty course of its own. On only when LTI_DEMO is "true".
import { sha, random, html, escape, sign, verify, publicJwk } from './lti.js';

const LTI = 'https://purl.imsglobal.org/spec/lti/claim/';
const PEOPLE = { instructor: 'Dr Demo Instructor', aoife: 'Aoife Example', ben: 'Ben Example' };
const KEEP = 7 * 864e5, MAX_RUNS_A_DAY = 500;
const one = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).first();
const run = (env, sql, ...args) => env.DB.prepare(sql).bind(...args).run();
const all = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;

export const demoPlatform = (env, origin) => ({ issuer: origin + '/lti/demo', client_id: 'demo', deployment_id: 'demo',
  auth_url: origin + '/lti/demo/auth', token_url: origin + '/lti/demo/token', keys: [publicJwk(env)] });

const items = (env, id) => all(env, "SELECT key, data FROM lti_demo WHERE run = ? AND kind = 'item' ORDER BY updated", id);
const known = (env, id) => one(env, "SELECT 1 AS y FROM lti_demo WHERE run = ? AND kind = 'run'", id);
const put = (env, id, kind, key, data) => run(env, 'INSERT INTO lti_demo (run, kind, key, data, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT (run, kind, key) DO UPDATE SET data = excluded.data, updated = excluded.updated',
  id, kind, key, JSON.stringify(data), Date.now());

// practice courses and everything made in them go after a week
async function tidy(env, origin) {
  const old = Date.now() - KEEP, issuer = origin + '/lti/demo';
  const users = "SELECT id FROM users WHERE provider = 'lti' AND substr(subject, 1, ?) = ? AND created < ?";
  const args = [issuer.length + 1, issuer + '|', old];
  for (const sql of [`DELETE FROM attempts WHERE user_id IN (${users})`, `DELETE FROM attempt_log WHERE user_id IN (${users})`, `DELETE FROM enrolments WHERE user_id IN (${users})`, `DELETE FROM lti_grades WHERE user_id IN (${users})`,
    `DELETE FROM courses WHERE owner_id IN (${users})`, `DELETE FROM lti_picks WHERE owner_id IN (${users})`, `DELETE FROM sessions WHERE user_id IN (${users})`,
    `DELETE FROM users WHERE id IN (${users})`]) await run(env, sql, ...args);
  await run(env, 'DELETE FROM lti_demo WHERE updated < ?', old);
}

const PAGE = `<title>Practice learning system</title><style>
body{font:15px system-ui,sans-serif;margin:0;background:#f4f4f5;color:#222}.tag{background:#ffd54a;font-weight:700;text-align:center;padding:8px}
header{background:#262626;color:#fff;padding:13px 20px;font-weight:600}main{max-width:1100px;margin:0 auto;padding:18px}
.row{background:#fff;border:1px solid #ddd;border-radius:8px;padding:12px 16px;margin:8px 0;display:flex;gap:10px;justify-content:space-between;align-items:center;flex-wrap:wrap}
a.btn{border:1px solid #1d4ed8;color:#1d4ed8;border-radius:6px;padding:7px 14px;font-weight:600;text-decoration:none;background:#fff}a.btn.full{background:#1d4ed8;color:#fff}
iframe{flex:1;min-height:420px;width:100%;border:0;background:#fff}.bar{display:flex;gap:14px;align-items:center;padding:8px 20px;background:#fff;border-bottom:1px solid #ddd}
.done{background:#e7f6e7;border:1px solid #9bd09b;border-radius:8px;padding:12px 16px;font-weight:600}table{border-collapse:collapse;background:#fff;width:100%}td,th{border:1px solid #ddd;padding:10px;text-align:left}
.muted{color:#666;font-size:13px}.row span{display:flex;gap:8px;flex-wrap:wrap}
@media(max-width:600px){body.item .tag,body.item header{display:none}.bar{padding:6px 10px;font-size:13px}.bar a{white-space:nowrap}}</style>
<div class="tag">Practice learning system, not Blackboard. Made-up people; everything here is deleted after a week.</div>
<header>LING101 Introduction to Linguistics</header>`;

// a course page, as a learning system has one: what is in it, and the marks
async function home(env, origin, id, added) {
  const list = (await items(env, id)).map(r => ({ key: r.key, ...JSON.parse(r.data) }));
  const scores = new Map((await all(env, "SELECT key, data FROM lti_demo WHERE run = ? AND kind = 'score'", id)).map(r => [r.key, JSON.parse(r.data).scoreGiven]));
  const open = (who, item) => `${origin}/lti/demo?run=${id}&who=${who}${item ? '&item=' + item : ''}`;
  const fresh = list.find(it => it.key === added);
  const content = list.map(it => `<div class="row"><b>${escape(it.title)}</b><span>
    <a class="btn" href="${open('instructor', it.key)}">Preview or edit (instructor)</a>
    <a class="btn full" href="${open('aoife', it.key)}">Open as Aoife (student)</a>
    <a class="btn full" href="${open('ben', it.key)}">Open as Ben (student)</a></span></div>`).join('');
  const grades = list.length ? `<table><tr><th>Student</th>${list.map(it => `<th>${escape(it.title)} (out of 100)</th>`).join('')}</tr>${['aoife', 'ben'].map(who =>
    `<tr><td>${PEOPLE[who]}</td>${list.map(it => `<td>${scores.get(it.line + ' ' + who) ?? '<span class="muted">Not started</span>'}</td>`).join('')}</tr>`).join('')}</table>` : '<p class="muted">Nothing to mark yet.</p>';
  return html(`${PAGE}<main>${fresh ? `<p class="done">✓ Added “${escape(fresh.title)}”. Your students can open it now.</p>` : ''}
    <h2>Content</h2>${content || '<p class="muted">The course is empty. Start by adding some exercises.</p>'}
    <p><a class="btn" href="${open('instructor')}">+ Add LingOnline exercises (as instructor)</a></p>
    <h2>Gradebook</h2>${grades}</main>`);
}

// the tool on a page of its own, as a learning system shows an item
function item(origin, id, who, key) {
  const start = `${origin}/lti/demo/start?run=${id}&who=${who}${key ? '&item=' + key : ''}`;
  return html(`${PAGE}<div class="bar"><a class="btn" href="${origin}/lti/demo?run=${id}">← Back to the course</a> <span>You are <b>${PEOPLE[who]}</b></span></div>
    <iframe title="LingOnline" allow="clipboard-write" src="${escape(start)}"></iframe><style>body{display:flex;flex-direction:column;height:100vh;height:100dvh}</style><script>document.body.className='item'</script>`);
}

export async function demo(env, req) {
  const url = new URL(req.url), origin = url.origin, path = url.pathname, q = url.searchParams, id = q.get('run') || '';
  if (path === '/lti/demo') {
    if (id && await known(env, id)) return PEOPLE[q.get('who')] ? item(origin, id, q.get('who'), q.get('item')) : home(env, origin, id, q.get('added'));
    await tidy(env, origin);
    const { n } = await one(env, "SELECT COUNT(*) AS n FROM lti_demo WHERE kind = 'run' AND updated > ?", Date.now() - 864e5);
    if (n >= MAX_RUNS_A_DAY) return html('<p>The practice system is busy. Try again tomorrow.</p>', 429);
    const fresh = random(8);
    await put(env, fresh, 'run', '', {});
    return new Response(null, { status: 302, headers: { Location: `${origin}/lti/demo?run=${fresh}`, 'Cache-Control': 'no-store' } });
  }
  if (path === '/lti/demo/start') {
    const who = q.get('who');
    if (!await known(env, id) || !PEOPLE[who]) return html('<p>Start again from the practice course.</p>', 404);
    const to = new URL(origin + '/lti/login');
    for (const [k, v] of Object.entries({ iss: origin + '/lti/demo', client_id: 'demo', login_hint: who, lti_message_hint: id + ':' + (q.get('item') || ''), target_link_uri: origin + '/lti/launch' })) to.searchParams.set(k, v);
    return new Response(null, { status: 302, headers: { Location: to.href } });
  }
  // the system's side of signing in: who is asking, said in a message it signs
  if (path === '/lti/demo/auth') {
    const who = q.get('login_hint'), [at, key] = (q.get('lti_message_hint') || '').split(':');
    if (!PEOPLE[who] || !await known(env, at) || q.get('redirect_uri') !== origin + '/lti/launch') return html('<p>Not allowed.</p>', 403);
    const item = key && await one(env, "SELECT data FROM lti_demo WHERE run = ? AND kind = 'item' AND key = ?", at, key);
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: origin + '/lti/demo', aud: 'demo', sub: `${who}.${at}`, name: PEOPLE[who], nonce: q.get('nonce'), iat: now, exp: now + 300,
      [LTI + 'version']: '1.3.0', [LTI + 'deployment_id']: 'demo', [LTI + 'context']: { id: at },
      [LTI + 'roles']: ['http://purl.imsglobal.org/vocab/lis/v2/membership#' + (who === 'instructor' ? 'Instructor' : 'Learner')] };
    if (item) {
      const it = JSON.parse(item.data);
      Object.assign(claims, { [LTI + 'message_type']: 'LtiResourceLinkRequest', [LTI + 'resource_link']: { id: key }, [LTI + 'custom']: it.custom,
        'https://purl.imsglobal.org/spec/lti-ags/claim/endpoint': { scope: ['https://purl.imsglobal.org/spec/lti-ags/scope/score'], lineitem: `${origin}/lti/demo/line/${at}/${it.line}` } });
    } else Object.assign(claims, { [LTI + 'message_type']: 'LtiDeepLinkingRequest',
      'https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings': { deep_link_return_url: `${origin}/lti/demo/return?run=${at}`, accept_types: ['ltiResourceLink'], accept_presentation_document_targets: ['iframe'] } });
    return html(`<form method="post" action="${origin}/lti/launch"><input type="hidden" name="state" value="${escape(q.get('state') || '')}"><input type="hidden" name="id_token" value="${await sign(env, claims)}"></form><script>document.forms[0].submit()</script>`);
  }
  // the week the instructor picked
  if (path === '/lti/demo/return' && req.method === 'POST') {
    const c = await verify(new URLSearchParams(await req.text()).get('JWT'), [publicJwk(env)]);
    const chosen = c?.['https://purl.imsglobal.org/spec/lti-dl/claim/content_items']?.[0];
    if (!chosen || c.aud !== origin + '/lti/demo' || !await known(env, id) || (await items(env, id)).length >= 20) return html('<p>That could not be added.</p>', 400);
    const key = random(6);
    await put(env, id, 'item', key, { title: chosen.title, custom: chosen.custom, line: key });
    const back = `${origin}/lti/demo?run=${id}&added=${key}`;
    return html(`<p style="font:16px system-ui;margin:2em">Added. <a target="_top" href="${escape(back)}">Back to the course</a></p><script>top.location.replace(${JSON.stringify(back)})</script>`);
  }
  return html('<p>There is nothing here.</p>', 404);
}

// the two things the tool calls on the system itself: a token, then the score
export async function demoServices(env, req) {
  const url = new URL(req.url), line = /^\/lti\/demo\/line\/([0-9a-f]+)\/([0-9a-f]+)\/scores$/.exec(url.pathname);
  if (url.pathname === '/lti/demo/token') {
    const c = await verify(new URLSearchParams(await req.text()).get('client_assertion'), [publicJwk(env)]);
    if (c?.sub !== 'demo') return new Response('no', { status: 401 });
    return new Response(JSON.stringify({ access_token: await sha('demo token ' + env.LTI_KEY), token_type: 'Bearer', expires_in: 3600 }));
  }
  if (line && req.headers.get('Authorization') === 'Bearer ' + await sha('demo token ' + env.LTI_KEY)) {
    const score = await req.json();
    await put(env, line[1], 'score', line[2] + ' ' + String(score.userId).split('.')[0], { scoreGiven: score.scoreGiven });
    return new Response(null, { status: 204 });
  }
  return new Response('no', { status: 404 });
}
