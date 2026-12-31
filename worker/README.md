# Photo → tree / gloss proxy

Lets students turn a photo of a hand-drawn tree into a bracketing, or a photo of glossed examples into text (the Glosses tab sends `mode: "gloss"`), without needing their own API key.
The Worker holds the key, only answers requests from the site, rate-limits per visitor, and stores nothing.

## Deploy (about five minutes)

1. Install Wrangler and log in to a free Cloudflare account: `npm i -g wrangler && wrangler login`
2. From this folder: `wrangler secret put ANTHROPIC_API_KEY` (paste the key when asked; it is never in the repo)
3. `wrangler deploy` — it prints a URL like `https://trees-photo.<you>.workers.dev`
4. Paste that URL into `PHOTO_ENDPOINT` near the top of `trees.js` and push. Until it is set, the photo button stays hidden.

## Cost and safety

- Set a monthly spend limit on the API key in the Anthropic console; that is the real backstop.
- `ALLOWED_ORIGINS` (wrangler.toml) is the list of sites allowed to call it. Add a localhost origin while testing.
- Photos pass through Cloudflare and the model provider and are not kept by this code. The app says so before sending.

The IPA and Teaching tabs sends `mode: "ipa"` or `mode: "rules"` to read transcriptions and rules.

After changing `worker.js` run `wrangler deploy` again. Until you do, the tree photo reader keeps working but the Glosses tab says the photo service needs updating.

## Accounts and subscriptions (optional)

Turns the three photo features (photo to tree, photo to gloss, pictures in an assignment import) into licensed features.
What can be sold (each is offered only once its price or plan id is filled in):

- **Instructor licence, two sizes** (30 or 60 students): the students use it free, through a class link shown in the
  Account window. The class shares `PHOTOS_CLASS30` / `60` photos a semester. Paid once (`PRICE_CLASS30` / `60`), it
  lasts six months and stops; buying again adds six months and a fresh lot of photos.
- **Low, medium and high use:** flat monthly rates for one person, `PHOTOS_LOW` / `MEDIUM` / `HIGH` photos a calendar month.
- **Pay per photo:** a bundle of `PACK_PHOTOS` bought once (`PACK_PRICE`), used after any plan allowance.

Anyone, students included, can buy the individual options. Until someone has one, or a class link, the photo buttons are
hidden from them.
Drawing, glosses and marking stay free with no account. A class licence can cost you at most its shared photos, and no one
account can read more than `DAILY_PHOTOS` of them in a day. The prices in `wrangler.toml` assume 1p to 3p a photo, which is
an estimate: check your Anthropic usage page after the first few dozen.
Nothing changes until `REQUIRE_SUBSCRIPTION` is `"true"`, so do
all of this first and switch on last. Run the commands from this folder. **Secrets go in with `wrangler secret put`, never into a file or a chat.**

**1. Database**

```bash
wrangler d1 create trees-accounts
```

Uncomment the `[[d1_databases]]` block in `wrangler.toml`, paste in the id it printed, then:

```bash
wrangler d1 execute trees-accounts --remote --file=schema.sql
```

**2. Ways to sign in** (each appears on the site only once it is set up). `WORKER` below is `https://trees-photo.tree-studio.workers.dev`.

- **Microsoft:** in the [Entra admin centre](https://entra.microsoft.com), App registrations → New registration. Accounts: *any organizational directory and personal Microsoft accounts*. Redirect URI (Web): `WORKER/auth/callback`. Copy the Application (client) ID into `MS_CLIENT_ID`; under Certificates & secrets make a secret and run `wrangler secret put MS_CLIENT_SECRET`. The secret expires: note the date. Some universities make their IT team approve an app before staff or students can use it.
- **Google:** in [Google Cloud console](https://console.cloud.google.com), create a project, set up the consent screen (External, then publish it), and create an OAuth client of type *Web application* with redirect URI `WORKER/auth/callback`. Put the client ID in `GOOGLE_CLIENT_ID` and run `wrangler secret put GOOGLE_CLIENT_SECRET`.
- **Email codes:** needs the **paid Workers plan** and a domain whose DNS is on Cloudflare. In the dashboard, Email Service → Email Sending → Onboard Domain. Set `MAIL_FROM` to an address on it and uncomment the `[[send_email]]` block. Cloudflare labels Email Sending beta.

**3. PayPal**

In the [developer dashboard](https://developer.paypal.com/dashboard/) (a Business account is needed to take real money), create an app and note its client ID and secret. Start with **Sandbox**.

```bash
wrangler secret put PAYPAL_CLIENT_ID
```

```bash
wrangler secret put PAYPAL_SECRET
```

Make the three monthly plans. The script asks for the client ID and secret; copy the lines it prints into `wrangler.toml`.
A plan left empty is not offered. (`node make-plan.mjs sandbox low 2.50 GBP MONTH` makes just one, at a price you choose.)

```bash
node make-plan.mjs sandbox
```

The instructor licences and pay per photo need no plan: just set `PRICE_CLASS30`, `PRICE_CLASS60` and `PACK_PRICE`. A full refund made
in PayPal takes the photos (or licence) back, through the webhook below; a partial refund changes nothing.

In the app's settings add a webhook to `WORKER/paypal-webhook` for all *Billing subscription* events, *Payment sale completed*, *Payment capture completed*, *Payment capture refunded*, *Payment capture reversed* and *Checkout order approved*; put its ID in `PAYPAL_WEBHOOK_ID`.

**4. Switch on:** set the `PRICE_…` values, set `REQUIRE_SUBSCRIPTION = "true"`, then `wrangler deploy`. Test with a sandbox buyer account.
To go live: repeat step 3 with the *Live* app, set `PAYPAL_ENV = "live"`, and deploy again.

**Free instructor licences** (the larger size) for yourself or testers (their students are covered too): `wrangler secret put FREE_ACCOUNTS`, a comma-separated list of account IDs (shown in the Account window) or of email addresses proven by Google or an emailed code.

PayPal does not act as the seller, so VAT and other sales tax are yours to sort out. Refunds are made in PayPal; cancel the subscription there too.

## Online classes (optional, free to students and teachers)

Sign-in, class codes, marking on the server and a gradebook (`courses.js`). They use the same database and sign-in as
accounts, but need no payments. Do steps for the database and a sign-in provider above, then:

```bash
wrangler d1 execute trees-accounts --remote --file=schema-courses.sql
```

Set `COURSES = "true"` in `wrangler.toml` and run `wrangler deploy`. It works with `REQUIRE_SUBSCRIPTION` either way.
Before real students use it, check that `privacy.html` says what you need it to and that your university allows it.
`courses.js` imports the question checkers from the folder above, so deploy from a full copy of the repository.

## The usage dashboard (owner only)

`dashboard.html` (https://lingonline.org/dashboard.html) shows site visits, photos read, sign-ups, classes and online courses.
It needs the database above. From this folder:

```bash
wrangler d1 execute trees-accounts --remote --file=schema.sql     # adds the daily photo tally; existing tables are left alone
wrangler secret put ADMIN_ACCOUNTS                                 # your account ID, or your email if you sign in with Google or an emailed code
wrangler deploy
```

For **site visits**, also give it read access to Cloudflare Web Analytics. Without these the rest still works.

```bash
wrangler secret put CF_API_TOKEN      # a token with only Account > Account Analytics > Read
wrangler secret put CF_ACCOUNT_ID     # your Cloudflare account ID
wrangler secret put CF_SITE_TAG       # the site's siteTag, in the address bar of its Web Analytics page; not the token in analytics.js
```

Visits are counted for `lingonline.org` and `jjgerard.github.io/trees/` only. If the site moves, set `SITE_PATHS` (the same form, comma separated).
