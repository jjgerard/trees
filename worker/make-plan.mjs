// Run once for each plan to create it in PayPal; it prints the line to put in wrangler.toml.
//   PAYPAL_CLIENT_ID=... PAYPAL_SECRET=... node make-plan.mjs sandbox class30 15.00 GBP SEMESTER   (then class60 30.00)
//   PAYPAL_CLIENT_ID=... PAYPAL_SECRET=... node make-plan.mjs sandbox low 2.00 GBP MONTH      (then medium, high)
const [mode, kind, price, currency = 'GBP', unit = 'MONTH'] = process.argv.slice(2);
const { PAYPAL_CLIENT_ID: id, PAYPAL_SECRET: secret } = process.env;
if (!['sandbox', 'live'].includes(mode) || !['class30', 'class60', 'low', 'medium', 'high'].includes(kind) || !/^\d+(\.\d\d)?$/.test(price || '') || !['MONTH', 'SEMESTER', 'YEAR'].includes(unit) || !id || !secret) {
  console.error('Usage: PAYPAL_CLIENT_ID=… PAYPAL_SECRET=… node make-plan.mjs sandbox|live class30|class60|low|medium|high 3.00 [GBP] [MONTH|SEMESTER|YEAR]');
  process.exit(1);
}
const base = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
async function call(path, headers, body) {
  const r = await fetch(base + path, { method: 'POST', headers, body });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
}
const { access_token } = await call('/v1/oauth2/token', { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, 'grant_type=client_credentials');
const json = { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' };
const product = await call('/v1/catalogs/products', json, JSON.stringify({ name: `Tree studio ${kind.startsWith('class') ? `instructor licence, ${kind.slice(5)} students` : kind + ' use'}`, type: 'SERVICE', category: 'SOFTWARE' }));
const plan = await call('/v1/billing/plans', json, JSON.stringify({
  product_id: product.id, name: `Tree studio ${kind} (${{ MONTH: 'monthly', SEMESTER: 'every six months', YEAR: 'yearly' }[unit]})`,
  billing_cycles: [{ frequency: { interval_unit: unit === 'SEMESTER' ? 'MONTH' : unit, interval_count: unit === 'SEMESTER' ? 6 : 1 }, tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
    pricing_scheme: { fixed_price: { value: price, currency_code: currency } } }],
  payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 2 },
}));
console.log(`PAYPAL_PLAN_${kind.toUpperCase()} = "${plan.id}"`);
