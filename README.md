# שניר מלך המקלט · Snir HaMiklat

**מקלט ההכנה לאמירנט (אמיר״ם לשעבר)** — אפליקציית ווב להכנה לבחינת האנגלית של מאל״ו.
עובדת בדפדפן, בטלפון, בטאבלט ובמחשב, ניתנת להתקנה כאפליקציה, ועובדת גם בלי אינטרנט.

---

## What this is

A zero-dependency, installable, offline-capable RTL Hebrew PWA for preparing for the
Israeli **AMIRNET** (אמירנט) English placement exam. No build step, no framework, no
backend — plain ES modules plus static JSON, so it runs from any static host or local
static server, but not from a file opened directly on disk (`file://`).

| | |
|---|---|
| Question bank | 115 original questions (50 sentence completion, 35 restatement, 6 passages × 5 reading questions) |
| Vocabulary | 386 words with Hebrew gloss, part of speech, an example sentence and a difficulty tier (easy · medium · hard) |
| Strategy guide | 6 topic groups, 30 expandable items |
| Scoring | Rasch (1PL) maximum-likelihood ability estimate mapped to the official 50–150 scale |
| Storage | `localStorage` only — nothing leaves the device |

## Features

- **Adaptive practice** — each section tracks its own difficulty level (1–5) and retunes
  from a rolling accuracy window.
- **Full exam simulation** — six scored chapters with per-chapter timers, matching the
  published exam structure (see below).
- **Mistake journal** — every wrong answer is stored with its explanation and can be
  re-drilled as a dedicated set. Vocabulary misses (a wrong quiz answer or "לא זכרתי" on a
  flashcard) are journaled too, with the option picked and the example sentence; a word
  leaves the journal once it is answered correctly in a later round.
- **Vocabulary with spaced repetition** — an SM-2 variant schedules reviews; flashcards
  plus a multiple-choice quiz mode. Every word is tagged easy / medium / hard (levels 1–2 / 3–4 / 5,
  or an explicit `diff` field in `vocab.json`), and both modes can be limited to one
  tier. After a quiz answer, an example sentence can be shown for each of the four options.
- **Study plan** — target date, target score, daily goal, streak tracking and a generated
  task list.
- **Stats** — score trend, per-section accuracy, per-topic weak points, vocabulary status.
- **Offline + installable** — service worker caches the shell and the entire bank; add to
  home screen on iOS/Android or install from the desktop address bar.
- **The king** — Snir's face is the logo (with a crown) and turns up around the app: the
  loading screen, the home banner ("שניר מלך האנגלית של המזרח התיכון"), a quick reaction after
  every answer (in the header's corner, so it never covers the question), end-of-round verdicts, empty states, toasts, and a face that peeks in from the
  edge of the screen (tap it). Reactions and peeking can be switched off in Settings and never
  appear during a simulation. Faces are circular crops in `img/snir/`.
- **Dark / light theme**, full keyboard support (`1`–`4` to answer, arrows to navigate),
  RTL layout with correct LTR embedding for all English text.

## Running it

Any static server works. The repo ships a dependency-free one:

```bash
node serve.js          # http://localhost:8080
node serve.js 8099     # custom port
```

Alternatives:

```bash
npx serve .
python -m http.server 8080
```

> Open the app over `http://` or `https://`, not `file://` — ES modules and the service
> worker both require an origin.

## Deploying

### Publish to GitHub Pages (one command)

From this folder, run:

```powershell
.\publish.ps1
```

It signs you in to GitHub (browser, one time), creates the repository, pushes, turns on
Pages, waits for the first build and prints the live URL — and it is safe to re-run.

Your site will be at:

```
https://<your-username>.github.io/snir-hamiklat/
```

Want it at the bare `https://<your-username>.github.io/` instead? Name the repo after
your account:

```powershell
.\publish.ps1 -RepoName "<your-username>.github.io"
```

> GitHub Pages needs a **public** repo on a free account; that is the default here.
> Only the app's code is published — your practice history never leaves your device.

Doing it by hand instead:

```powershell
gh auth login
gh repo create snir-hamiklat --public --source . --remote origin --push
gh api -X POST repos/<user>/snir-hamiklat/pages -f "source[branch]=main" -f "source[path]=/"
```

### Other hosts

The whole app is static, so any of these work with no configuration:

- **Vercel / Netlify / Cloudflare Pages** — "no framework / static site", output directory `.`.
- **Any web server** — copy the folder into the document root.

Every URL in the app is relative (`./`), so hosting under a subpath such as
`/snir-hamiklat/` works unchanged — this is covered by the end-to-end tests.

### After it is live

- Open the URL on your phone → **Add to Home Screen** to install it like a real app.
- It works fully offline once loaded.
- The first deploy can take a minute or two to start serving.
- After an update, refresh once to pick up the new version.

## Layout

```
index.html                app shell, nav, theme bootstrap
manifest.webmanifest      PWA metadata
sw.js                     service worker (versioned cache)
serve.js                  zero-dependency static server
publish.ps1               one-command GitHub Pages publish
css/app.css               design tokens, layout, components
js/main.js                hash router, view loader, nav state
js/store.js               localStorage state, stats, streaks
js/engine.js              adaptivity, Rasch scoring, bands, SM-2
js/bank.js                bank loading, normalisation, topic labels
js/util.js                DOM helper, shuffling, formatting
js/views/*.js             one module per route
data/*.json               question bank, vocabulary, strategy guide
icons/                    app icons (incl. maskable)
img/snir/                 face crops used around the app (js/snir.js)
```

Adding a route is a single entry in the router plus a view module; adding questions is a
single JSON object. `js/bank.js` documents the exact shape every data file must satisfy
and validates topic labels on load.

## Exam structure used by the simulation

The simulation reproduces the **scored** part of the exam as published by מאל״ו:

| # | Chapter | Questions | Minutes |
|---|---|---|---|
| 1 | השלמת משפטים (sentence completion) | 4 | 4 |
| 2 | השלמת משפטים | 4 | 4 |
| 3 | הבנת הנקרא (reading comprehension) | 5 | 15 |
| 4 | ניסוח מחדש (restatement) | 3 | 6 |
| 5 | ניסוח מחדש | 3 | 6 |
| 6 | השלמת משפטים | 4 | 4 |
| | **Total** | **23** | **39** |

Behaviour that is reproduced deliberately:

- **Per-chapter adaptivity.** The first chapter opens at medium difficulty; after *every*
  chapter the ability estimate is recomputed from all answers so far and the next
  chapter's difficulty is chosen from it.
- **Navigation is free inside a chapter** (skip, go back, flag, change answers) and
  **one-way between chapters**.
- **Leaving a chapter early requires answering every question in it**, and leftover time
  does not carry over.
- **An unanswered question counts as wrong** — the app nags you about blanks in the
  results screen.

The real sitting also contains one or two **experimental chapters** (7–8 chapters, ~50
minutes total). Mistakes there do not count against you and correct answers can add 1–2
points. They include listening and writing tasks, so they are described in the app but not
simulated.

## Accuracy and disclaimers

- **All questions, passages, explanations and vocabulary in this app are original**,
  written for this app in the style and difficulty range of the exam. Nothing is copied
  from מאל״ו or from any commercial preparation service.
- **The score is an estimate.** It is a statistical ability estimate from your own
  practice (Rasch 1PL on the 50–150 scale), not an official מאל״ו score.
- **The level bands are unofficial.** מאל״ו publishes the score but not a score→level
  table — every institution sets its own exemption cutoffs. The bands shown in the app are
  the ranges published by several universities (TAU, HUJI, BGU: exemption 134+, Advanced B
  120–133, Advanced A 100–119, Basic 85–99, Pre-Basic B 70–84, Pre-Basic A 50–69). Always
  check with your own institution.
- Exam facts (structure, timing, rules, logistics, re-sit interval, result timelines) are
  taken from the official מאל״ו / NITE pages: [`nite.org.il/other-tests/amirnet`](https://www.nite.org.il/other-tests/amirnet/)
  and its FAQ and tips pages. Official free practice tests are at
  [`amirnet-practice.nite.org.il`](https://amirnet-practice.nite.org.il/amirnet.html).
- The exam is scheduled to change gradually **from 2027** (adding listening, then writing,
  then speaking). Re-check the official pages close to your test date.

## Privacy

There is no account, no server and no analytics. All progress lives in `localStorage` on
the device. Settings → export writes a JSON backup; import restores it. Clearing site data
erases everything.
