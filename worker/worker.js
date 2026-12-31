// LingOnline: photo -> labelled bracketing (default), glossed examples (mode: 'gloss'),
// IPA transcriptions (mode: 'ipa') or phonological rules (mode: 'rules').
// A tiny Cloudflare Worker that holds the Anthropic API key so students don't need one.
// It accepts one JPEG/PNG/WebP photo, asks a vision model to read the drawn tree, and returns the bracketing text.
// Nothing is stored; photos are forwarded to the model provider and discarded.
// Optionally the photo features are for subscribers only (accounts.js).
import { coursesOn } from './courses.js';
import { ltiOn, ltiPages, ltiApi } from './lti.js';
import { paid, accounts, webhook, signin, providers, userOf, standing, takePhoto, plans, pack } from './accounts.js';

const MAX_B64 = 4_000_000;                       // ~3 MB of image after base64
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const PROMPT = `You are reading a photo of a hand-drawn linguistics syntax tree. Reply with the tree as a labelled bracketing and NOTHING else (no explanation, no code fence).

Format:
- Each node is [Label child child ...]. A word at the bottom is plain text: [N dog]. The whole tree is one outer bracket.
- Copy labels exactly as drawn (S, NP, T', VP, DP, CP, etc.). Do not correct the analysis or add nodes that are not drawn.
- Subscripts: NP_i, NP_{ij}. Superscripts: T^0, XP^{max}. Primes: V'.
- A label or word with a space in it goes in braces: {the dog}.
- A triangle over a phrase means the words under it are not analysed further: write \\roof as the first thing after the label, then the words: [NP \\roof the mat].
- A crossed-out item (e.g. a trace or deleted copy) is written \\sout{t}.
- Movement arrows (curved lines with an arrowhead, from a trace or lower position up to where the item moved to) are NOT written in the brackets. List each one on its own line AFTER the tree: @arrow FROM -> TO
  FROM is where the arrow starts (the tail, usually the trace), TO is the node it points to (the arrowhead). Name each end exactly as written in your brackets: a category label or a word, e.g. t_i or DP_i.
  If that exact text appears more than once, add #n for which occurrence it is, counting left to right through your brackets: @arrow t#2 -> NP#1
  Only list arrows you can actually see. Ignore any other text outside the tree.
- If a label is illegible, write your best guess followed by ?.

Example without arrows: [S [NP [Det the] [N cat]] [VP [V sat] [PP [P on] [NP \\roof the mat]]]]

Example with arrows:
[CP [DP_i what] [C' [C did_j] [TP [DP John] [T' [T t_j] [VP [V buy] [DP t_i]]]]]]
@arrow t_j -> did_j
@arrow t_i -> DP_i

If the image does not contain a syntax tree, reply exactly: NOTREE`;

const GLOSS_PROMPT = `You are reading a photo of interlinear glossed text from linguistics: an example line in some language with a word-by-word gloss line under it, usually plus a free translation. The photo may be of a screen or a book page, may be cropped, and may have other marks around it (for example the tops of tree-diagram lines under the gloss): ignore everything that is not the example line, the gloss line or the translation. Reply with JSON and NOTHING else (no explanation, no code fence), in exactly this shape:
{"examples":[{"src":"...","gloss":"...","trans":"..."}]}

Rules:
- One entry per glossed example, in reading order. Sub-examples (a, b, c) are separate entries. Ignore example numbers and letters, language names, and citations.
- "src" is the example line, transcribed exactly: keep every hyphen, equals sign, dot, tilde, bold or underlined blank (such as "?") and special character (IPA symbols, diacritics, tone marks, Romanian ă â î ș ț and so on).
- "gloss" is the gloss line. Its items are lined up under the words of the example line, but ONE gloss item can sit under SEVERAL example words, and some example words (for example a blank "?") can have no gloss at all. Look at where each gloss item sits horizontally.
- Both lines must end up with the same number of items, because each item is one column. Make that so by GROUPING IN BRACES:
  * when one gloss item sits under several example words, put those example words in braces together in "src": for "a urmărit" over "chased", write {a urmărit} in src and chased in gloss.
  * when a gloss item is itself several words ("the cat"), put it in braces in "gloss": {the cat}.
  * when an example word has no gloss, put an empty pair of braces {} in "gloss" in its place.
  Items are separated by single spaces; text inside braces may contain spaces.
- Keep grammatical labels in capitals exactly as written (3SG, PST, NOM.SG).
- "trans" is the free translation without its quotation marks. Use "" if there is none. A missing translation is normal: still return the example.
- If something is illegible, write your best guess followed by ?. Always return your best attempt at any example line with a gloss line under it. Only reply {"examples":[]} if there is no gloss line at all.

Worked example. For a photo of
  Pisica  a urmărit  câinele  înainte  de  ?  a alerga  afară.
  the cat  chased    the dog  before   of     to run    outside
reply:
{"examples":[{"src":"Pisica {a urmărit} câinele înainte de ? {a alerga} afară.","gloss":"{the cat} chased {the dog} before of {} {to run} outside","trans":""}]}`;

// Phonology: transcriptions and rules are read into the plain-text forms those pages understand.
const IPA_PROMPT = `You are reading a photo of phonetic or phonemic transcriptions, typically a data set from a phonology problem (printed or handwritten). Reply with JSON and NOTHING else (no explanation, no code fence): {"lines":["..."]}

Rules:
- One entry per word, in reading order. Write it as: transcription 'gloss'  (leave the gloss out if there is none). For an underlying form paired with a surface form, write: underlying > surface
- Transcribe the IPA exactly, symbol by symbol, in Unicode: keep every diacritic, length mark ː, stress mark ˈ ˌ, tie bar and morpheme boundary (write it as +). Do not normalise, correct or "improve" a transcription, and do not replace an IPA letter with a lookalike Latin letter (ɡ ŋ ʃ ʒ θ ð ɪ ʊ ɛ ɔ æ ə ɑ ɾ ʔ).
- Leave out brackets, slashes, list numbers, headings and instructions.
- If a symbol is illegible, write your best guess followed by ?.
- If there is no transcription in the image, reply {"lines":[]}`;

const RULES_PROMPT = `You are reading a photo of phonological rules (printed or handwritten, SPE style). Reply with JSON and NOTHING else (no explanation, no code fence): {"lines":["..."]}

One rule per entry, in the order written, in this exact syntax:  A → B / C _ D
- ∅ for nothing (deletion on the right of the arrow, insertion on the left). One _ marks the position of the sound. Leave out "/ ..." if the rule has no environment.
- Feature bundles in square brackets, values first, comma separated: [+voice, -continuant]. A column of features stacked in big brackets is ONE bundle. Spell feature names out: syllabic, consonantal, sonorant, continuant, delayed release, approximant, nasal, voice, spread glottis, constricted glottis, labial, round, labiodental, coronal, anterior, distributed, strident, lateral, dorsal, high, low, front, back, tense, long.
- Variables are Greek: [αvoice]. Sets use braces: {p, t, k}. C = consonant, V = vowel, C0 for any number of consonants, parentheses for optional items, # word boundary, + morpheme boundary.
- A rule's name, if written, goes first with a colon: Final devoicing: [-sonorant] → [-voice] / _ #
- Copy what is written. Do not correct the analysis. If something is illegible, write your best guess followed by ?.
- If there are no rules in the image, reply {"lines":[]}`;

// A running total of photos read, by day and kind, for the dashboard. No account or photo is recorded with it.
async function tally(env, kind) {
  if (!env.DB) return;
  try {
    await env.DB.prepare('INSERT INTO reads (day, kind, count) VALUES (?, ?, 1) ON CONFLICT (day, kind) DO UPDATE SET count = count + 1')
      .bind(new Date().toISOString().slice(0, 10), kind).run();
  } catch (e) { console.log(e.message); }                  // counting must never lose someone their reading
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
    // PayPal calls this itself, so it has no Origin to check: its signature is checked instead
    if (path === '/paypal-webhook' && req.method === 'POST' && env.DB) {
      try { return await webhook(req, env); } catch (e) { console.log(e.message); return new Response('Try again', { status: 500 }); }
    }
    // signing in: the browser goes to these as pages, so again there is no Origin
    if ((path === '/auth/start' || path === '/auth/callback') && req.method === 'GET' && (paid(env) || coursesOn(env))) {
      if (env.LIMITER && !(await env.LIMITER.limit({ key: 'signin ' + (req.headers.get('CF-Connecting-IP') || 'anon') })).success) return new Response('Too many tries. Wait a minute.', { status: 429 });
      try { return await signin(path, req, env); } catch (e) { console.log(e.message); return Response.redirect(env.SITE_URL + '?signin=failed', 302); }
    }
    // a learning system sends the browser here, from its own pages: what is signed is checked, not where it came from
    if (path.startsWith('/lti/') && path !== '/lti/session' && path !== '/lti/pick' && path !== '/lti/edit') {
      if (!ltiOn(env)) return new Response('Not found', { status: 404 });
      try { return await ltiPages(path, req, env); } catch (e) { console.log(e.message); return new Response('Something went wrong. Open it again from your course.', { status: 500 }); }
    }
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const ok = allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': ok ? origin : 'null',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Vary': 'Origin',
    };
    const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    // what the site needs to know: whether to offer signing in at all
    if (path === '/config' && req.method === 'GET') return json(paid(env) ? { paid: true, courses: coursesOn(env), plans: plans(env), pack: pack(env), providers: providers(env) }
      : coursesOn(env) ? { paid: false, courses: true, plans: [], pack: null, providers: providers(env) } : { paid: false });
    if (req.method !== 'POST' && !(path === '/me' && req.method === 'GET')) return json({ error: 'POST only' }, 405);
    if (!ok) return json({ error: 'Not allowed from this site' }, 403);

    // per-visitor rate limit (see the [[unsafe.bindings]] / ratelimits block in wrangler.toml)
    // (the photo limit: a whole class answering from one university address must not run into it)
    if (env.LIMITER && !path.startsWith('/courses/') && !path.startsWith('/lti/')) {
      const ip = req.headers.get('CF-Connecting-IP') || 'anon';
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return json({ error: 'Too many photos just now. Wait a minute and try again.' }, 429);
    }

    if (path.startsWith('/lti/')) {
      if (!ltiOn(env)) return json({ error: 'Not found' }, 404);
      try { return await ltiApi(path, req, env, json); }
      catch (e) { console.log(e.message); return json({ error: 'Something went wrong. Open it again from your course.' }, 502); }
    }

    let user = null, now = null, taken = null;
    if (path !== '/') {
      if (!paid(env) && !coursesOn(env)) return json({ error: 'Not found' }, 404);
      try { return await accounts(path, req, env, json); }
      catch (e) { console.log(e.message); return json({ error: 'Something went wrong. Try again in a moment.' }, 502); }
    }
    if (paid(env)) {
      user = await userOf(req, env);
      if (!user) return json({ error: 'Reading photos needs a subscription or a class link. Please sign in.', code: 'signin' }, 401);
      now = await standing(env, user);
      if (!now.subscribed) return json({ error: 'Reading photos needs a subscription, photos you have bought, or your instructor’s class link.', code: 'subscribe' }, 402);
    }

    let body;
    try { body = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
    const { image, media_type, mode } = body || {};
    const gloss = mode === 'gloss';
    const phon = mode === 'ipa' ? IPA_PROMPT : mode === 'rules' ? RULES_PROMPT : null;
    if (typeof image !== 'string' || !TYPES.includes(media_type)) return json({ error: 'Send a JPEG, PNG or WebP image' }, 400);
    if (image.length > MAX_B64) return json({ error: 'That photo is too large' }, 413);
    if (!/^[A-Za-z0-9+/=]+$/.test(image)) return json({ error: 'Bad image data' }, 400);
    if (user) {
      taken = await takePhoto(env, user, now);
      if (taken.error) return json({ error: taken.error, code: 'used' }, taken.status);
    }
    // a photo that comes to nothing is not counted
    const fail = async (error, status) => { await taken?.refund(); return json({ error }, status); };

    const read = async result => { await tally(env, gloss ? 'gloss' : phon ? mode : 'tree'); return json(result); };

    let r;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
          model: env.MODEL || 'claude-sonnet-5-5',
          max_tokens: gloss || phon ? 3000 : 1500,
          messages: [{ role: 'user', content: [
            { type: 'image', source: { type: 'base64', media_type, data: image } },
            { type: 'text', text: phon || (gloss ? GLOSS_PROMPT : PROMPT) },
          ] }],
        }),
      });
    } catch { return fail('Could not reach the reading service', 502); }
    if (!r.ok) return fail('The reading service had a problem. Try again in a moment.', 502);

    const data = await r.json();
    let text = ((data.content || []).find(c => c.type === 'text') || {}).text || '';
    text = text.trim().replace(/^```[a-z]*\n?|\n?```$/g, '').trim();
    if (phon) {
      let parsed;
      try { parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { parsed = null; }
      const lines = ((parsed && Array.isArray(parsed.lines)) ? parsed.lines : []).slice(0, 80)
        .map(v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 300) : '')).filter(Boolean);
      if (!lines.length) return json({ error: `No ${mode === 'rules' ? 'rules' : 'transcriptions'} found in that photo. Try a clearer, well-lit shot.` }, 422);
      return read({ lines });
    }
    if (gloss) {
      let parsed;
      try { parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { parsed = null; }
      const clean = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 400) : '');
      const examples = ((parsed && Array.isArray(parsed.examples)) ? parsed.examples : []).slice(0, 12)
        .map(e => ({ src: clean(e && e.src), gloss: clean(e && e.gloss), trans: clean(e && e.trans) }))
        .filter(e => e.src || e.gloss);
      if (!examples.length) return fail('No glossed examples found in that photo. Try a clearer, well-lit shot.', 422);
      return read({ examples });
    }
    // "@arrow FROM -> TO" lines are pulled out of the bracketing and returned separately
    const arrows = [];
    text = text.replace(/@arrow\s+([^\n@]+?)\s*(?:->|→|=>)\s*([^\n@]+?)[ \t]*(?=@arrow|\n|$)/g, (_, f, t) => { if (arrows.length < 12) arrows.push([f.trim(), t.trim()]); return ''; });
    text = text.trim();
    if (text === 'NOTREE' || !text.startsWith('[')) return fail('No tree found in that photo. Try a clearer, well-lit shot.', 422);
    return read({ tree: text, arrows });
  },
};
