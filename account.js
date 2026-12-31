// Signing in and subscribing, for the photo features. Does nothing at all unless the photo service says
// accounts are switched on, so until then the site is as it was: no button, nothing extra sent.
const TS = window.TreeStudio, API = TS.PHOTO_ENDPOINT, TOKEN = 'trees-studio-session', VERIFIER = 'trees-studio-signin';
const RETURN = 'trees-studio-return';                                       // the teaching page to come back to (teach.js)
const NAMES = { microsoft: 'Microsoft', google: 'Google' };
const PLANS = { class30: 'Instructor licence, small class', class60: 'Instructor licence, big class', low: 'Low use', medium: 'Medium use', high: 'High use' };
const teaches = plan => String(plan).startsWith('class');
const teaching = () => document.body.classList.contains('teach-tab');
const money = p => new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency }).format(Number(p.price));
let config = null, me = null, token = null;
try { token = localStorage.getItem(TOKEN); } catch (e) { /* storage blocked */ }

const el = (tag, attrs, parent, text) => {
  const e = Object.assign(document.createElement(tag), attrs);
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const keep = t => { token = t; try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch (e) { /* storage blocked */ } };

async function call(path, body) {
  const r = await fetch(API + path, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { keep(null); me = null; }
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Try again.');
  return d;
}

// a class link someone followed, held until they have signed in
const JOIN = 'trees-studio-join';
const held = () => { try { return localStorage.getItem(JOIN); } catch (e) { return null; } };
const hold = c => { try { c ? localStorage.setItem(JOIN, c) : localStorage.removeItem(JOIN); } catch (e) { /* storage blocked */ } };
async function join(code) {
  const d = await call('/join', { code });
  hold(null);
  await refresh();
  return `You have joined ${d.teacher || 'your instructor'}’s class. The photo features are ready.`;
}

async function refresh() {
  me = null;
  if (token) { try { me = await call('/me'); } catch (e) { /* signed out, or the service is away */ } }
  show();
}
// only a licence holder or their student sees the photo buttons
function show() {
  button.textContent = me ? 'Account' : 'Sign in';
  document.body.classList.toggle('no-photo', !!config.paid && !me?.subscribed);
  document.dispatchEvent(new Event('studio-account'));
}

// ---------------------------------------------------------------- the account window
let dialog, button;
function draw(note = '') {
  dialog.textContent = '';
  el('h2', {}, dialog, me ? 'Your account' : 'Sign in');
  if (note) el('p', { className: 'account-note', role: 'status' }, dialog, note);
  const row = () => el('div', { className: 'btns' }, dialog);
  const act = (parent, label, run, className = '') => {
    const b = el('button', { type: 'button', className }, parent, label);
    b.onclick = async () => {
      b.disabled = true;
      try { await run(); } catch (e) { draw(e.message); }
    };
    return b;
  };
  if (!me) {
    // one line saying why, then the buttons: plans and prices wait until they are signed in
    el('p', {}, dialog, held() ? 'Sign in to join your instructor’s class. It is free for students.'
      : !config.paid || teaching() ? 'Free. You only need it for online classes.'
      : 'You only need it for online classes and picture → tree/gloss/IPA. Everything else works without it.');
    const r = row();
    r.classList.add('account-ways');
    for (const p of config.providers) if (p !== 'email') act(r, 'Continue with ' + NAMES[p], () => signIn(p), 'strong');
    if (config.providers.includes('email')) emailForm(config.providers.length > 1);
    el('p', { className: 'muted' }, dialog, 'Next time, use the same button, or you will get a second, empty account.');
  } else {
    el('p', {}, dialog, me.email || 'Signed in');
    if (!config.paid) {                                                    // courses only: nothing to buy
      const r = row();
      act(r, 'Sign out', async () => { await call('/signout', {}); keep(null); me = null; show(); draw('You are signed out.'); });
      act(r, 'Delete my account', async () => {
        if (!confirm('Delete your account, your online classes and everything in them? This cannot be undone.')) return draw();
        await call('/delete', {}); keep(null); me = null; show(); draw('Your account is deleted.');
      });
      act(r, 'Close', async () => dialog.close(), 'strong');
      return;
    }
    const date = me.until ? new Date(me.until).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    if (me.teacher) el('p', {}, dialog, `The photo features are included through ${me.teacher}’s licence. You pay nothing.`);
    const flat = config.plans.filter(p => !teaches(p.kind));
    // a licence on sale to this person: never a smaller one than they have
    const teaching = config.plans.filter(p => teaches(p.kind) && !(me.plan === 'class60' && p.kind === 'class30'));
    const licences = () => {
      if (!teaching.length) return;
      el('h3', {}, dialog, 'For teaching, by semester');
      el('p', {}, dialog, 'One payment, for six months: you, and your students free of charge. The class shares the photos. It does not renew.'
        + (teaches(me.plan) ? ' Buying the same size again adds six months and a fresh lot of photos straight away, in place of any unused.' : ''));
      for (const p of teaching) act(row(), `${p.seats} students, ${p.photos} photos: ${money(p.amount)}`,
        async () => { location.href = (await call('/buy', { plan: p.kind })).url; }, 'strong');
    };
    const cancel = () => act(row(), 'Cancel subscription', async () => {
      if (!confirm('Cancel? PayPal takes no more payments, and you keep what you have paid for until it runs out.')) return draw();
      await call('/cancel', {}); await refresh(); draw('Your subscription is cancelled.');
    });
    if (me.free) el('p', {}, dialog, 'You have an instructor licence, free of charge.');
    else if (teaches(me.plan)) {
      el('p', {}, dialog, `You have an ${PLANS[me.plan].replace('I', 'i')} until ${date}.`);
      if (me.renews) { el('p', {}, dialog, `You also pay monthly for the ${PLANS[me.monthly].toLowerCase()} plan.`); cancel(); }
      licences();
    } else if (me.renews) {
      el('p', {}, dialog, `You have the ${PLANS[me.plan].toLowerCase()} plan.` + (date ? ` It renews on ${date}.` : ''));
      cancel();
      licences();
    } else if (me.plan || !me.teacher) {
      el('p', {}, dialog, me.plan ? `Cancelled. You have the photo features until ${date}.`
        : 'No photo subscription. Online classes are free and need none: join one from the Teaching page with “Join with a class code”.');
      if (!me.plan) codeForm();
      if (flat.length) {
        el('h3', {}, dialog, 'Monthly, for yourself');
        for (const p of flat) act(row(), `${PLANS[p.kind]}: ${p.photos} photos a month${p.price ? ', ' + p.price : ''}`,
          async () => { location.href = (await call('/checkout', { plan: p.kind })).url; }, 'strong');
        el('p', { className: 'muted' }, dialog, 'PayPal takes a monthly payment until you cancel, which you can do here at any time.');
      }
      licences();
    }
    if (!me.subscribed) comingSoon();
    if (me.class) classPanel(me.class, act, row);
    if (me.left !== null && me.left !== undefined) el('p', {}, dialog, `${me.left} of this month’s photos left.`);
    if (config.pack && !me.free && !me.teacher) {
      el('h3', {}, dialog, 'Pay per photo');
      el('p', {}, dialog, `${me.credits || 0} bought photos left.` + (me.plan || me.teacher ? ' They are used once your plan’s photos run out.' : ''));
      act(row(), `Buy ${config.pack.photos} photos: ${money(config.pack)}`, async () => { location.href = (await call('/buy', {})).url; });
    }
    const r = row();
    act(r, 'Sign out', async () => { await call('/signout', {}).catch(() => {}); keep(null); await refresh(); dialog.close(); });
    act(r, 'Delete my account', async () => {
      if (!confirm('Delete your account? Any subscription is cancelled. This cannot be undone.')) return draw();
      await call('/delete', {}); keep(null); await refresh(); draw('Your account is deleted.');
    });
    el('p', { className: 'muted' }, dialog, 'Account ID: ' + me.id);
  }
  const foot = el('p', { className: 'muted' }, dialog);
  el('a', { href: 'privacy.html', target: '_blank' }, foot, 'What is stored');
  act(row(), 'Close', async () => dialog.close());
}
// shown while there are no subscriptions on sale
function comingSoon() {
  if (teaching() || !config.paid || config.plans.length) return;
  const p = el('p', {}, dialog, 'Subscription plans for picture → tree/gloss/IPA are coming soon. ');
  el('a', { href: 'https://julianagerard.com/contact.html', target: '_blank', rel: 'noopener' }, p, 'Contact me for a demo');
}
function codeForm() {
  const form = el('form', { id: 'account-join' }, dialog);
  const input = el('input', { type: 'text', autocomplete: 'off', required: true, maxLength: 20 }, el('label', { className: 'f' }, form, 'Photo licence code (not for online classes)'));
  el('button', { type: 'submit' }, el('div', { className: 'btns' }, form), 'Use photo code');
  form.onsubmit = async e => {
    e.preventDefault();
    try { draw(await join(input.value)); } catch (err) { draw(err.message); }
  };
}
// what an instructor sends their students
function classPanel(c, act, row) {
  const link = `${location.origin}${location.pathname}?join=${c.code}`;
  el('h3', {}, dialog, 'Your students');
  el('p', {}, dialog, `Send them this link. They sign in and pay nothing. ${c.students} of ${c.seats} places used, and ${c.left} of the class’s ${c.photos} photos left.`);
  const box = el('input', { type: 'text', id: 'account-link', readOnly: true, value: link }, dialog);
  box.onfocus = () => box.select();
  const r = row();
  act(r, 'Copy link', async () => { await navigator.clipboard.writeText(link).catch(() => { box.focus(); document.execCommand('copy'); }); draw('Link copied.'); });
  act(r, 'New link', async () => {
    if (!confirm('Make a new link? The old one stops letting new people in. Students already in your class stay.')) return draw();
    await call('/class/reset', {}); await refresh(); draw('New link made.');
  });
  act(r, 'Remove all students', async () => {
    if (!confirm('Remove every student from your class, for example at the end of a course? They will need a new link to get back in.')) return draw();
    await call('/class/reset', { remove: true }); await refresh(); draw('Your class is empty, with a new link.');
  });
}

function open(note) { draw(note); if (!dialog.open) dialog.showModal(); }

async function signIn(provider) {
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(VERIFIER, verifier);
  if (teaching()) sessionStorage.setItem(RETURN, JSON.stringify(history.state?.teach || { v: 'home' }));
  else sessionStorage.removeItem(RETURN);
  const challenge = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.href = `${API}/auth/start?provider=${provider}&challenge=${challenge}`;
}

// a six-digit code sent to the address, typed back in here
function emailForm(others, email = '', note = '') {
  const form = el('form', { id: 'account-email' }), old = dialog.querySelector('#account-email');
  if (old) old.replaceWith(form); else dialog.append(form);
  if (others) el('p', {}, form, 'Or by email:');
  if (note) el('p', { className: 'account-note', role: 'status' }, form, note);
  const sent = !!email && !note;
  const label = el('label', { className: 'f' }, form, sent ? `Code sent to ${email}` : 'Your email address');
  const input = el('input', sent ? { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 7, required: true }
    : { type: 'email', autocomplete: 'email', required: true, value: email }, label);
  const r = el('div', { className: 'btns' }, form);
  const go = el('button', { type: 'submit' }, r, sent ? 'Sign in' : 'Email me a code');
  if (sent) el('button', { type: 'button' }, r, 'Use a different address').onclick = () => emailForm(others);
  form.onsubmit = async e => {
    e.preventDefault();
    go.disabled = true;
    try {
      if (!sent) { await call('/auth/code', { email: input.value }); emailForm(others, input.value.trim()); }
      else { keep((await call('/auth/verify', { email, code: input.value })).token); await refresh(); draw(); await joinHeld(); }
    } catch (err) {
      go.disabled = false;
      form.querySelector('.account-note')?.remove();
      r.before(el('p', { className: 'account-note', role: 'status' }, null, err.message));
    }
  };
  if (sent) input.focus();
}

// ---------------------------------------------------------------- coming back from a provider or from PayPal
async function returned() {
  const q = new URLSearchParams(location.search), code = q.get('signin'), paidBack = q.get('paid'), invite = q.get('join');
  const bought = q.get('bought'), order = q.get('token');
  if (invite) hold(invite);
  // "Sign in" on the landing page
  if (q.get('account') !== null) { history.replaceState(history.state, '', location.pathname + location.hash); return open(); }
  if (code === null && paidBack === null && invite === null && bought === null) return;
  history.replaceState(history.state, '', location.pathname + location.hash);       // neither belongs in the address bar or history
  if (code !== null) {
    let problem = 'That sign-in did not finish. Try again.';
    try {
      const d = await call('/auth/finish', { code, verifier: sessionStorage.getItem(VERIFIER) || '' });
      keep(d.token); problem = '';
    } catch (e) { /* the message above */ }
    sessionStorage.removeItem(VERIFIER);
    const back = sessionStorage.getItem(RETURN);
    sessionStorage.removeItem(RETURN);
    await refresh();
    if (back && !problem) TS.toast('You are signed in');                 // they are where they were: nothing to cover it with
    else open(problem);
  } else if (bought !== null) {
    await refresh();
    let note = 'No payment was taken.';
    if (bought === '1' && me) {
      try { const { plan } = await call('/collect', { order }); await refresh(); note = `Thank you. ${plan ? 'Your licence has started.' : 'Your photos have been added.'}`; } catch (e) { note = e.message; }
    }
    open(note);
  } else if (invite !== null) {
    await refresh();
    if (!me) open();                                     // joined once they have signed in: see joinHeld()
  } else {
    await refresh();
    open(paidBack !== '1' ? 'No payment was taken.' : me?.subscribed ? 'Thank you. The photo features are ready.'
      : 'PayPal has not confirmed the payment yet. Open Account again in a minute.');
  }
}

async function start() {
  const everyone = () => document.body.classList.remove('no-photo');       // no accounts: the buttons are for all
  if (document.body.classList.contains('try') || document.body.classList.contains('lti')) return;   // (lti: signed in by the learning system)       // the front page's sample: no accounts, no photos
  if (!API) return everyone();
  try {
    const r = await fetch(API + '/config');
    config = r.ok ? await r.json() : null;
  } catch (e) { config = null; }
  if (!config?.paid && !config?.courses) return everyone();
  if (!config.paid) everyone();                                             // courses only: nothing about photos changes
  dialog = el('dialog', { id: 'dlg-account' }, document.body);
  button = el('button', { className: 'tool', id: 'btn-account' }, null, 'Sign in');
  // beside Help; on a phone it sits at the end of the top row, after the tabs
  const narrow = matchMedia('(max-width: 700px)');
  const place = () => { if (narrow.matches) document.getElementById('bar-1').append(button); else document.getElementById('btn-help').before(button); };
  narrow.addEventListener('change', place);
  place();
  button.onclick = async () => { await refresh(); open(); };
  TS.account = {
    // opens the sign-in window (online courses)
    signIn: async () => { await refresh(); open(); },
    // false, with the way in shown, for a pasted or dropped picture from someone without access
    check: () => { if (!config.paid || me?.subscribed) return true; TS.account.refused(token ? 402 : 401); return false; },
    // added to photo requests
    headers: () => (token ? { Authorization: 'Bearer ' + token } : {}),
    // a photo request was turned away: show why, and the way in
    refused: (status, why) => {
      if (status !== 401 && status !== 402) return false;
      if (status === 401) { keep(null); me = null; show(); }
      refresh().then(() => open(why || (status === 402 ? 'Picture → tree/gloss/IPA needs a subscription, or your instructor’s class link.' : 'Sign in to use picture → tree/gloss/IPA.')));
      return true;
    },
  };
  await returned();
  if (!me) await refresh();
  await joinHeld();
}
async function joinHeld() {
  if (!me || !held()) return;
  try { open(await join(held())); } catch (e) { hold(null); open(e.message); }
}
start();
