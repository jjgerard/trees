// Signing in and subscribing, for the photo features. Does nothing at all unless the photo service says
// accounts are switched on, so until then the site is as it was: no button, nothing extra sent.
const TS = window.TreeStudio, API = TS.PHOTO_ENDPOINT, TOKEN = 'trees-studio-session', VERIFIER = 'trees-studio-signin';
const NAMES = { microsoft: 'Microsoft', google: 'Google' };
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

async function refresh() {
  me = null;
  if (token) { try { me = await call('/me'); } catch (e) { /* signed out, or the service is away */ } }
  button.textContent = me ? 'Account' : 'Sign in';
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
    el('p', {}, dialog, 'Turning a photo into a tree or a gloss is for subscribers. Drawing, glosses and marking need no account.');
    const r = row();
    for (const p of config.providers) if (p !== 'email') act(r, 'Sign in with ' + NAMES[p], () => signIn(p), 'strong');
    if (config.providers.includes('email')) emailForm(config.providers.length > 1);
    el('p', { className: 'muted' }, dialog, 'Use the same one each time: each is a separate account.');
  } else {
    el('p', {}, dialog, me.email || 'Signed in');
    const date = me.until ? new Date(me.until).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    if (me.free) el('p', {}, dialog, 'The photo features are included for this account.');
    else if (me.renews) {
      el('p', {}, dialog, 'You are subscribed.' + (date ? ` It renews on ${date}.` : ''));
      act(row(), 'Cancel subscription', async () => {
        if (!confirm('Cancel your subscription? PayPal takes no more payments, and the photo features last until what you have paid for runs out.')) return draw();
        await call('/cancel', {}); await refresh(); draw('Your subscription is cancelled.');
      });
    } else {
      el('p', {}, dialog, me.subscribed ? `Cancelled. The photo features work until ${date}.` : 'No subscription yet.');
      act(row(), 'Subscribe with PayPal' + (config.price ? ': ' + config.price : ''), async () => { location.href = (await call('/checkout', {})).url; }, 'strong');
      el('p', { className: 'muted' }, dialog, 'PayPal takes payment until you cancel, which you can do here at any time.');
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
function open(note) { draw(note); if (!dialog.open) dialog.showModal(); }

async function signIn(provider) {
  const verifier = hex(crypto.getRandomValues(new Uint8Array(32)));
  sessionStorage.setItem(VERIFIER, verifier);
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
      else { keep((await call('/auth/verify', { email, code: input.value })).token); await refresh(); draw(); }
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
  const q = new URLSearchParams(location.search), code = q.get('signin'), paidBack = q.get('paid');
  if (code === null && paidBack === null) return;
  history.replaceState(null, '', location.pathname + location.hash);       // neither belongs in the address bar or history
  if (code !== null) {
    let problem = 'That sign-in did not finish. Try again.';
    try {
      const d = await call('/auth/finish', { code, verifier: sessionStorage.getItem(VERIFIER) || '' });
      keep(d.token); problem = '';
    } catch (e) { /* the message above */ }
    sessionStorage.removeItem(VERIFIER);
    await refresh();
    open(problem);
  } else {
    await refresh();
    open(paidBack !== '1' ? 'No payment was taken.' : me?.subscribed ? 'Thank you. The photo features are ready.'
      : 'PayPal has not confirmed the payment yet. Open Account again in a minute.');
  }
}

async function start() {
  if (!API) return;
  try {
    const r = await fetch(API + '/config');
    config = r.ok ? await r.json() : null;
  } catch (e) { config = null; }
  if (!config?.paid) return;
  dialog = el('dialog', { id: 'dlg-account' }, document.body);
  button = el('button', { className: 'tool', id: 'btn-account' }, null, 'Sign in');
  // beside Help; on a phone the first row is full, so it goes on the second
  const narrow = matchMedia('(max-width: 700px)');
  const place = () => { if (narrow.matches) document.getElementById('bar-2').append(button); else document.getElementById('btn-help').before(button); };
  narrow.addEventListener('change', place);
  place();
  button.onclick = async () => { await refresh(); open(); };
  TS.account = {
    // added to photo requests
    headers: () => (token ? { Authorization: 'Bearer ' + token } : {}),
    // a photo request was turned away: show why, and the way in
    refused: status => {
      if (status !== 401 && status !== 402) return false;
      if (status === 401) { keep(null); me = null; button.textContent = 'Sign in'; }
      refresh().then(() => open(status === 402 ? 'Reading photos needs a subscription.' : 'Sign in to read photos.'));
      return true;
    },
  };
  await returned();
  if (!me) await refresh();
}
start();
