# Plan: Blackboard integration (LTI 1.3)

## Where it has got to

Built and tested against the practice learning system (`/lti/demo`): launch, week picker (ready-made weeks, or a course file), marks to the gradebook. Code: `worker/lti.js`, `worker/lti-demo.js`, `worker/schema-lti.sql`, `test/lti.test.js`.

Not done, and needed before a real Blackboard:

- The launch is not tied to the browser that started it (the spec's cookie or platform-storage check).
- Not yet run against the 1EdTech reference platform or a Blackboard test site.
- "Connect my LingOnline account" in the picker (a course file does the job for now).
- Privacy page wording, registration at the Anthology developer portal.

To switch on: `npx wrangler d1 execute trees-accounts --remote --file=schema-lti.sql`, set the `LTI_KEY` secret (an RSA private key as JWK), `LTI_DEMO = "true"` while demonstrating, deploy. An institution is then one row in `lti_platforms`.

An instructor adds LingOnline to a Blackboard course, picks a week of questions, and marks appear in the Blackboard
gradebook. Students have no separate sign-in or class code. **Nothing here is built yet.**

## 0. Before any code: ask the Blackboard administrators

1. Will the university allow an externally run LTI 1.3 tool, built by a member of staff?
2. What review does it need (data protection, security, accessibility), and how long does that usually take?
3. Is there a test Blackboard site they can add it to before it goes near real students?
4. Is it Blackboard Ultra or Original, and are tools allowed to open inside the page?

A "no" to the first stops the plan. Online classes with a join code remain the way to run it.

## What is already there

- Marking on the server and stored answers (`worker/courses.js`); students never receive the answers.
- Courses divided into weeks, which become the things an instructor picks.
- Accounts and sessions (`worker/accounts.js`).
- The site sends no header forbidding it from being shown inside another page (check again before building).

## Design

| Piece | What it does |
|---|---|
| `worker/lti.js` | `/lti/login` (start of launch), `/lti/launch` (check Blackboard's signed message), `/lti/jwks` (our public key) |
| Module picker | Deep Linking: the instructor chooses a week; we send back a signed item with a 100-point gradebook column |
| Marks | Assignment and Grade Services: after each newly correct answer, send `correct / questions × 100` for that student |
| Sign-in | A user of provider `lti`, subject = issuer + Blackboard's user id. The page gets a session by a one-use code |
| Embedded view | No top menu, no Sign in, no photo buttons |

- **One class per Blackboard course.** `enrolments` and `attempts` are keyed by course id, so two Blackboard courses
  using the same week need separate copies, or their students get mixed together.
- **No reliance on cookies.** Browsers block them inside frames. Use Blackboard's LTI platform storage
  (`lti_storage_target`), and fall back to opening in a new window.
- **Ask for as little data as possible:** name, user id and role. No class list service (NRPS).
- New tables: `lti_platforms` (issuer, client id, deployment id, endpoint addresses) and `lti_links`
  (resource link → class copy, week, gradebook column). The private signing key is a Worker secret.

## Build order

| Phase | What | Done when |
|---|---|---|
| 1. Launch | Login, launch and signature checks; `lti` users; embedded view | A test platform opens a week with the student signed in |
| 2. Picker | Deep Linking, ready-made weeks only | An instructor adds a week to a course |
| 3. Marks | Grade passback, with retry if Blackboard is unavailable | The score shows in the gradebook and updates |
| 4. Own courses | A one-time "connect my LingOnline account" in the picker | An instructor picks a week they wrote or imported |
| 5. Real Blackboard | Registration, a test site, `privacy.html`, administrators' review | One pilot course runs end to end |

Phases 1–3 can be tested with a pretend platform in `npm test` and the 1EdTech reference platform. Phase 5 needs:

- The tool registered once in the [Anthology developer portal](https://docs.anthology.com/docs/developer-portal/creating-new-rest-or-lti-application),
  which gives a client id and the platform addresses. The administrators then add that client id
  ([registration and deployment](https://docs.anthology.com/docs/lti/registration-deployment)).
- A test Blackboard: the university's, or Anthology's
  [developer image on AWS](https://docs.anthology.com/docs/rest-apis/learn/sandbox/developer-ami)
  (a US$0.05 an hour software charge plus AWS costs; check current prices).

## Decisions for you

- **Score:** percentage of the week's questions correct (assumed above), or skills passed?
- **Late work:** keep sending marks after the due date, or stop?
- **Price:** online classes are free today. Does the Blackboard route stay free?

## Not verified

The search results this plan draws on did not give Blackboard's sign-in and token addresses (they come with
registration), how its gradebook treats repeated scores, or current prices and partner terms. Blackboard's
documentation could not be opened directly from the session that wrote this.
