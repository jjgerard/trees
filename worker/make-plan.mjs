// Run once to create the three monthly plans in PayPal; it prints the lines to put in wrangler.toml.
//   node make-plan.mjs sandbox                    (all three, at the usual prices)
//   node make-plan.mjs sandbox low 2.50 GBP MONTH (just one)
// It asks for the app's client ID and secret, unless PAYPAL_CLIENT_ID and PAYPAL_SECRET are set.
// The instructor licences are paid once, so they need no plan: their prices are in wrangler.toml.
import { createInterface } from 'node:readline/promises';

const [mode, one, price, currency = 'GBP', unit = 'MONTH'] = process.argv.slice(2);
const wanted = one ? [[one, price]] : [['low', '2.50'], ['medium', '6.00'], ['high', '15.00']];
if (!['sandbox', 'live'].includes(mode) || !wanted.every(([kind, p]) => ['low', 'medium', 'high'].includes(kind) && /^\d+(\.\d\d)?$/.test(p || '')) || !['MONTH', 'YEAR'].includes(unit)) {
  console.error('Usage: node make-plan.mjs sandbox|live [low|medium|high 3.00 [GBP] [MONTH|YEAR]]');
  process.exit(1);
}
let { PAYPAL_CLIENT_ID: id, PAYPAL_SECRET: secret } = process.env;
if (!id || !secret) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  id = (await ask.question(`PayPal ${mode} client ID: `)).trim();
  secret = (await ask.question(`PayPal ${mode} secret: `)).trim();
  ask.close();
}
const base = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
async function call(path, headers, body) {
  const r = await fetch(base + path, { method: 'POST', headers, body });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
}
const { access_token } = await call('/v1/oauth2/token', { Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, 'grant_type=client_credentials');
const json = { Authorization: 'Bearer ' + access_token, 'Content-Type': 'application/json' };
for (const [kind, price] of wanted) {
  const product = await call('/v1/catalogs/products', json, JSON.stringify({ name: `Tree studio ${kind + ' use'}`, type: 'SERVICE', category: 'SOFTWARE' }));
  const plan = await call('/v1/billing/plans', json, JSON.stringify({
    product_id: product.id, name: `Tree studio ${kind} (${unit === 'MONTH' ? 'monthly' : 'yearly'})`,
    billing_cycles: [{ frequency: { interval_unit: unit, interval_count: 1 }, tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
      pricing_scheme: { fixed_price: { value: price, currency_code: currency } } }],
    payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 2 },
  }));
  console.log(`PAYPAL_PLAN_${kind.toUpperCase()} = "${plan.id}"`);
}
