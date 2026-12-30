# Plan: accounts and website for the restructure

Companion to `PLAN-restructure.md` (branch `claude/friendly-mendel-as94pi`), which turns the site into an LMS for
linguistics. This covers what has to change in `worker/`, `account.js` and the front page. Nothing here is built yet.

## Where things stand

- **Live:** accounts and payments are published but switched off. No accounts exist, so the database can still be changed freely.
- **Set up:** the D1 database (with today's tables), Google and Microsoft apps, PayPal test plans and webhook. All stay valid.
  Not tried against any of the real services.
- **Built, not published:** the front page with a drag "try it" box, the studio moved to `app.html`, home-screen install.

## Decided

- **Free unless it costs the owner money.** Only reading a photo does, so only photo to text is paid. Trees, glosses, IPA,
  practice, marking, courses and gradebooks are free, to instructors too.
- **The site gets its own address** (see below).
- **Name: LingOnline** ("online" as in online processing), at `lingonline.org`. Bought; `lingonline.com` is
  someone else's. Trademark registers not yet searched.

## Still open

| Question | Recommendation |
|---|---|
| Completion or grades? | Completion per skill. |
| May real students' names and work be stored? | Ask the university (data protection) before any real class uses it. |

Free courses still have to fit Cloudflare's free allowance. Check the current limits before opening courses widely.

## Who owns which files

As the other plan proposes: this work owns `worker/` and `account.js`; the restructure owns the engines, pages and question
format. The front page is shared: this side does plans and sign-in, the other side the description of the areas.

## Database

Replace `classes` and `members` (both empty) with:

| Table | Holds |
|---|---|
| `courses` | id, owner, title, join code, archived, created |
| `enrolments` | course, user, role (student or assistant), name as the student gives it, student number; unique per course and user |
| `assignments` | course, title, order, opens, due, pass rule |
| `questions` | assignment, order, type, skills, public content; **answer key in its own column, never sent to students** |
| `attempts` | user, question, answer, passed, detail, time |

`CREATE TABLE IF NOT EXISTS` will not change a table that is already there, so this needs a small migration file that drops
`classes` and `members` first.

## Courses are free; the licence is only for photos

- Creating, running and joining a course needs only an account.
- The instructor licence stays as built: a number of students (30 or 60) who can read photos, and the shared photo
  allowance for the semester. It is called a **class photo licence** so nobody thinks a course needs it.
- A course can be any size. A licence's places go to the first students who join one of the holder's courses; the rest
  have everything except class-paid photos.
- When a licence lapses, only class photos stop.
- A student in several courses uses the photos of whichever of those instructors has a licence with some left.

## Server routes

| Who | Routes |
|---|---|
| Instructor | create, rename, copy, archive a course; new join code; remove a student; write assignments and questions; gradebook as a grid and CSV |
| Student | join; my courses; read an assignment (without keys); `POST /attempts`, marked on the server |
| Either | leave a course; delete account |

Copying a template course happens on the server, so template keys stay there too. Every route checks the role in that
course. The engines must be importable by the Worker (the `?v=1` imports are the other side's fix).

Deleting: a student who deletes their account loses their attempts. An instructor who deletes a course, or their account,
removes its records after a clear warning and a CSV offer.

## Things to fix while merging

1. **Phonology photo reading** (`phon-tab.js`) sends no sign-in and its buttons are not hidden. Once accounts are on it
   would just fail. It needs the same headers and check as the other photo features.
2. **Rate limit:** photos are limited to 10 a minute per network address. A class on university wifi can share one address,
   so signed-in users should be limited per account.
3. **Identity in the gradebook:** Microsoft does not promise an email address is really the person's. Ask for name and
   student number on joining, and do not treat email as proof of who someone is.
4. **Merge conflicts:** `index.html` (the studio is now `app.html` here) and `worker/README.md`.

## Privacy

Storing names, work and marks is new. `privacy.html` must say what is kept, who sees it (the course's instructor sees each
student's name, email, work and marks, which changes today's promise that they see only a count), how long, and how to
delete it. This has to be published before the first course is opened.

## Website

- Front page: says everything is free except reading photos; the areas (Trees, Glosses, IPA, Teaching) in place of Trees, Glosses, Marking; a card for students to enter a
  course code; "For teaching" says courses are free, and the licence is for class photos.
- Keep `app.html#gloss` and `#mark` working as links into their new places; keep the drag "try it" box.
- The class link becomes a course link (`?join=CODE` still works).
- Signed-in people get "My courses" in the studio's top bar.
- App stores: keep buying on the website and have the app only sign in. Check Apple's and Google's current payment rules
  before submitting.

## A dedicated address

1. Buy the domain (Cloudflare Registrar keeps it beside the Worker). This is a yearly cost.
2. Host the site at the domain on Cloudflare, from the same repository, and leave GitHub Pages running at the old
   address. (Giving GitHub Pages the domain instead would redirect the old address at once, and saved work there
   could no longer be read.) Worker at `api.lingonline.org`.
3. Update `SITE_URL`, `ALLOWED_ORIGINS`, the address in the pages, the Google and Microsoft redirect addresses, the PayPal
   webhook, and the privacy page.
4. **Saved work does not move by itself**, as browsers keep it per address. A small script on the old address reads it,
   passes it to the new site in the part of the link after `#` (which is not sent to any server), and the new site
   saves it without overwriting anything already there.

Do this before real classes and real payments.

## Testing without breaking the live site

Switching accounts on in the one live Worker hides photo reading for everyone until real payments work. Instead, add a
**test copy** (`[env.test]` in `wrangler.toml`: its own Worker address, database and PayPal sandbox), used by a test copy of
the site. Google, Microsoft and PayPal each need the test address added.

## Order of work

| Step | This side | Goes with restructure phase |
|---|---|---|
| A | Publish the front page; fix the items above as the branches merge | 0 and 1 |
| A2 | New name and domain, with a way to carry saved work across | before 3 |
| B | Test copy; try sign-in and payment for real | 0-2 (no dependency) |
| C | New tables, course routes, enrolment, licence limits | 3 |
| D | Server marking and `attempts` | 3 |
| E | Instructor screens' data: copy, publish, gradebook, CSV | 4 |
| F | My courses, progress; new privacy page; university approval | 5 |
| G | Real payments | after F, or earlier for photos alone |
