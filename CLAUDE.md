# Household Finance — guidance for Claude Code

This is a **vanilla HTML/CSS/JS Progressive Web App** — no framework, no build
step, no backend, no package.json to install. Open `index.html` directly or
serve the folder over HTTP; that's the entire dev loop.

Most people who clone this repo are here for one of two things. Figure out
which before doing anything else:

1. **"Help me set up my own household's data."** They don't want code changes —
   they want to *use* the app. Point them at the running app itself (open
   `index.html`, or `python3 -m http.server 8000` and open `localhost:8000`)
   and walk them through:
   - **Export & Backup → Start fresh (clear demo data)** — wipes the built-in
     demo household to a blank slate.
   - **Budget → ＋ Add member** for each person in their household, with income.
   - Entering budget lines, transactions, goals, etc. through the UI.
   - Regularly exporting a JSON backup (same screen) since all data lives only
     in that browser's `localStorage` — there is no server copy anywhere.
   If they want it hosted at a private URL instead of run locally, that's
   `SETUP.md` — a zero-experience GitHub + Cloudflare walkthrough (also
   published as a standalone page; check the repo's README for the link).
   **Never hand-edit `seed()` in `js/store/00-state.js` to insert someone's
   real financial data** — that would put real numbers in a public repo's git
   history forever. The in-app flow above is the only place real data belongs.

2. **"Help me customize/extend the app itself."** That's normal code work —
   see the architecture notes below.

## Architecture

- `index.html` — app shell, nav, script tags (load order matters: `js/store/*`
  before any `views/*.js`, `app.js` last — it boots the router).
- `js/store/` — the entire data layer, split into domain files that load as
  ordered sibling `<script>` tags. Because classic (non-module) `<script>`
  tags in one document share a single top-level scope, every function in
  every `store/*.js` file can call any other by its bare name — same as when
  this was one file, just organized. All state lives in one `data` object
  (owned by `00-state.js`), persisted to `localStorage` as JSON on every
  `Store.save()`. `99-export.js` must load last: it assembles `window.Store`
  and calls `load()`. Read `00-state.js` first; almost everything else just
  calls into it. Files, in load order:
  - `00-state.js` — seed data, load/save/migrate, backup housekeeping
  - `01-format.js` — money/date/percent formatting, month helpers
  - `02-members.js` — WHO, add/rename/remove member (this repo's dynamic
    member roster — Cross-Household- has no equivalent file, since it uses a
    fixed two-person `WHO` array instead; see that repo's own CLAUDE.md)
  - `03-budget.js` — budget/income/goals/house/insights, safe-to-spend
  - `04-paycycles.js` — paydays, and `paycheckAllocations(ym)` groups a
    month's due-dated Fixed budget lines by the paycheck that funds them (used
    by the Bill Calendar's "which paycheck covers this" indicator). This repo
    has no *editable, rule-based* paycheck-allocation engine or Direct Deposit
    screen — see below — but it does already group bills by paycheck, so
    don't describe this repo as unable to do that at all.
  - `05-transactions.js` — CSV import/export & merchant intelligence
  - `06-calendar.js` — bill calendar, reminders & month-end close
  - `07-networth.js` — net worth, debt payoff, forecast, import batches
  - `99-export.js` — assembles `window.Store` and boots via `load()`
- `js/views/*.js` — one file per screen (`budget.js`, `dashboard.js`, etc.),
  each exporting `Views.<name>(root)` that renders into the router's outlet.
  **No `paycheck.js` or `report.js` here** — Direct Deposit (rule-based
  paycheck allocation) and Monthly Report are intentionally Cross-Household-
  -only. Porting Direct Deposit isn't a copy-paste: its HYSA/Roth math is
  derived from a fixed two-person pair there, and would need re-deriving for
  this repo's dynamic member list (arbitrary N members) to work correctly.
  Treat porting either screen as its own scoped feature request, not
  something to bundle into an unrelated change.
- `js/features.js` — a single registry (`window.Features`) of every
  user-facing screen: `{ id, route, icon, title, blurb }`. It's the shared
  source of truth behind both onboarding surfaces below — see "Executive
  Summary & Quick Tour" for why this file matters more than its size suggests.
- `js/views/summary.js` (`Views.summary`, route `#/summary`) — the Executive
  Summary: a one-page financial snapshot (net worth, this month vs. budget,
  goals, insights, debt) plus an "app features" grid rendered from
  `Features`.
- `js/tour.js` (`window.Tour`) — Quick Tour: a step-by-step modal walkthrough
  over `Features`, auto-launched once on first-ever open (localStorage flag,
  not `Store` data) and re-launchable any time from the Executive Summary's
  "Take the Quick Tour" button. Every step also links to `tour-full.html`.
- `tour-full.html` — the same `Features` registry as one scrollable document:
  a contents grid plus every step in order, each linking into the real screen.
  A standalone page, not a route, so it stays out of the registry it renders —
  an entry for itself would put a step about the tour inside the tour. It is
  precached in `sw.js`'s `SHELL` like any other shell asset. Note that
  `check-a11y.mjs` enumerates routes from `js/features.js`, so this page is
  **not** covered by that gate; its touch targets were measured by hand.
- `js/pdf.js` (`window.PDF`) — a hand-rolled PDF writer, no library and no
  build step, behind the Executive Summary's **Export PDF** button. Print
  already existed and stays: it hands the OS a picture of the screen and needs
  someone at a dialog, which is most of nothing on a phone. This writes a real
  `.pdf` the browser downloads, the way the CSV and JSON backups already work.
  It reads the summary off the **live DOM** rather than re-deriving it from
  `Store` — every figure there is already computed at render time, and a second
  derivation is a second thing to keep in step. `.no-print` is honoured.
  Two things worth knowing before changing it: text is written as WinAnsi
  bytes, so anything outside that encoding is folded or dropped (`FOLD` — an
  emoji is dropped on purpose, a byte a reader rejects is worse); and the xref
  offsets are counted in string length, which is only also the byte length
  because every character is ≤ 0xFF by then — a UTF-8 `Blob` would silently
  invalidate all of them.
- `js/app.js` — hash-based router, modals, toasts, global search.
- `js/charts.js` — dependency-free inline-SVG charts (bars, donut, trend,
  rings). No charting library.
- `js/motion.js` (`window.Motion`) — the JS half of the motion system;
  `css/styles.css`'s `--motion-*` tokens are the other half, and `motion.js`
  reads its durations back out of them so the scale has one definition.
  Entrance motion (chart sweeps, hero count-up) is **armed by the router only
  on a real route change** — `App.render()` also runs for in-place edits like
  a filter or one cell of an import review, and re-animating on those would be
  noise. Everything collapses to the final state under
  `prefers-reduced-motion`.
- `js/ui.js` — shared view-kit (`stat`, `kpi`, `delta`, `insightList`, etc.)
  factored out so views don't each hand-roll the same markup; several view
  files depend on it.
- `js/lock.js` — optional app lock: PIN + WebAuthn (Face ID/Touch ID) gate
  with an idle timeout and attempt cooldown, surfaced from the Export &
  Backup screen's Privacy & Lock card. It's a UI gate, not encryption —
  `localStorage` is unchanged either way — and has no bypass for a forgotten
  PIN besides restoring a JSON backup, so its config lives in its own
  `localStorage` key untouched by `Store.reset()`/`Store.startFresh()`.
- `sw.js` / `manifest.json` — PWA offline shell + install metadata.

## Executive Summary & Quick Tour

These two screens are how a person orients themselves in the app — one on
first open (Quick Tour), one any time after (Executive Summary, `#/summary`).
Both render their "what can this app do" content from the single `Features`
array in `js/features.js` instead of hardcoding a screen list twice.

**Whenever you add or meaningfully change a UI/UX-visible feature — a new
screen, a new nav entry, a renamed/repurposed screen — update
`js/features.js` first.** A new entry there automatically appears in both the
Quick Tour and the Executive Summary's feature grid; that's the whole point of
the registry, so a screen doesn't quietly drift out of sync with the two
places new users learn about it. If a change doesn't fit the registry pattern
— e.g. a workflow change *inside* an existing screen that alters what its
`blurb` promises, or a shift in the Executive Summary's financial-snapshot
section itself — update the relevant text by hand in `summary.js` and/or the
`blurb` in `features.js` so neither surface goes stale. Don't ship a
UI/UX-visible change without checking whether either surface needs a touch.

## The data model

- `data.members` is the household roster (an array of names). `'Shared'` is a
  **reserved pseudo-member**, not a real person — it means "split evenly
  across everyone." Every budget line and transaction is attributed to either
  one member's name or `'Shared'`.
- `Store.WHO` (a getter, not an array literal) returns `['Shared', ...members]`
  — the live attribution vocabulary. Dropdowns and iteration should read from
  this, not a hardcoded list.
- `Store.addMember` / `renameMember` / `removeMember` cascade across budget
  sections, transactions, account owners, and merchant rules. `removeMember`
  reassigns that person's stuff to `'Shared'` rather than deleting it.
- `incomes` and `invest.roth` are objects keyed by member name (not a fixed
  `mike`/`bri` pair) — `Store.incomeTotal()` and `Store.rothMeta(name)` iterate
  `data.members`.
- A goal tagged `rothPerson: '<member name>'` has a live `saved` — a
  `wireRothGoalLinks()` getter/setter (`js/store/00-state.js`) that reads
  and writes `data.invest.roth[rothPerson]` instead of an independently
  stored figure, so the Goals screen's "Add money" and the Investments
  screen's YTD input can't drift apart. The getter reads `g.rothPerson`
  live (not a value captured when the link was installed), so
  `renameMember` can just update the tag in place and the link keeps
  working. `renameMember`/`removeMember` (`js/store/02-members.js`) both
  cascade it — a rename moves the tag with the roth balance;
  `removeMember` calls `unlinkRothGoal()` first, which freezes the last
  live value into a plain `saved` field before the roth key is deleted, so
  the goal survives with its balance intact instead of reading a
  now-missing key as 0.
- Schema changes go through `migrate()` in `js/store/00-state.js`, gated on
  `data.version`.
  Each step must be additive so a backup from any older version upgrades in
  place without data loss — see the v4→v5 step for the pattern (it renamed the
  old `{mike, bri}` income/Roth keys to member names).

- `Store.currentBalance(id)` is an account's figure today (typed this month, or
  estimated); `latestBalance` is only the last one typed. Screens and payoff
  math read the first. Pay, bills and the savings deposit are estimated on one
  account of each type (`flowAccount`), never on every one.
- `debt.rate == null` means the APR isn't on file, not 0%: `debtPayoff` then
  returns `interest: null` and `noRate`.
- `Store.needsYou()` is the Dashboard's list. Every item in `allInsights()`
  (`03-budget.js`) needs a stable `key` naming what it is about, not a running
  total, or it can't be snoozed (`data.snoozed`). Only that list hides a
  snoozed item; `insights()` still returns it.
- `Store.touchTransactions()` before `save()` after any change to
  transactions: it also moves linked refunds (`refundOf`) and the rollover a
  closed month carried.

## First-run data

- `seed()` returns a **fictional demo household** ("Alex & Sam") — obviously
  fake, round numbers, used only so the app isn't empty on first load. It is
  not, and must never become, anyone's real data.
- `emptyState()` / `Store.startFresh()` is the actual "new household" path —
  one placeholder member (`"You"`), everything else zeroed. This is what the
  in-app **Start fresh** button calls.
- If you're asked to change the demo's starting numbers or add a new demo
  screen's worth of sample data, edit `seed()` — keep the names and figures
  clearly fictional (this repo is public).
- **A corrupt payload is never discarded.** `load()` falls back to `seed()`
  when `localStorage` won't parse, and the `save()` right after would
  otherwise overwrite the damaged household with the demo one — in an app
  whose only copy lives in that browser. So the raw string is parked under
  `<KEY>.corrupt` first, and Export & Backup surfaces it (`corruptRaw()` to
  download, `discardCorrupt()` to delete) so a person can recover by hand.
  Keep that ordering if you touch `load()`: park before reseeding.

## Conventions

- **Pre-implementation workflow:** for a task that produces an artifact (a
  design doc, an audit, a proposal) and a roadmap of the work to do, that
  artifact + roadmap is sufficient evidence and direction to proceed straight
  to code — no separate written summary step is required first. (This is
  about the *development* workflow, distinct from this app's own Executive
  Summary *screen* described above, which is a shipped UI feature, not a
  process step.)
- Read a money or percent box with `App.readAmount(input, label)`, never
  `parseFloat(...) || 0`, which saves a slip as 0. A person's restore, reset
  or fresh start goes through the `Store` functions that keep a copy for Undo
  (`restoreBackup`, `resetKeepingCopy`, `startFreshKeepingCopy`).
- A sheet that changes data uses the kit in `js/ui.js`: the figure first
  (`UI.amountField`), a choice of three or fewer as buttons (`UI.choice`, then
  `UI.wireChoices(m.el)`), and `UI.sheetFoot` last. Add it to `OVERLAYS` in
  `scripts/check-a11y.mjs`.
- A redraw nobody asked for goes through `backgroundRender()` in `js/app.js`,
  which waits for the finger to lift; a plain `render()` there swallows a tap.
- No build tooling — don't introduce one for a small change. If a task seems
  to need bundling/transpiling, that's a sign to reconsider the approach.
- No comments unless something is genuinely non-obvious (a workaround, a
  subtle invariant). The existing files are a good model for the house style.
- The CSV export schema (`Store.CSV_HEADER`, column order, the fixed
  19-category list) is treated as a stable contract — changing it breaks
  anyone piping the export into their own spreadsheet. Don't change it in
  passing.
- After changing anything under `js/store/` or a view, actually load the app
  (a local server or opening `index.html`) and click through the affected
  screen(s); for changes touching money math, also open `tests.html` and
  confirm all assertions still pass — the same suite runs headlessly in CI
  (`.github/workflows/tests.yml`, via `scripts/run-tests.mjs`) on every push
  and PR, so a broken assertion is a red check, not just a missed manual step.
  That workflow runs seven jobs total: `money-math` (`scripts/run-tests.mjs`,
  which runs the suite on this clock, on a New York evening and next January —
  take a calendar date from `localIso()`, never `toISOString()`, which is UTC);
  `token-drift` (`scripts/check-token-drift.mjs`), which fails if a raw hex
  color slipped in instead of a themed design token, a raw duration slipped
  into a `transition`/`animation` instead of a `--motion-*` token
  (`js/motion.js` reads its timings back out of those same tokens, so a
  literal desynchronises the JS half of the motion system too), or a raw
  `font-size`/`border-radius` literal slipped in instead of a `--fs-*` /
  `--r-*` token (every value the app actually uses is named — see the
  comments above the token block in `css/styles.css` for why nothing was
  collapsed to a smaller scale); `a11y`
  (`scripts/check-a11y.mjs`), which checks contrast, 44px touch targets, the
  12px text floor and sideways scrolling, with the menu and edit sheets open too,
  across every route in both light and dark themes; `start-fresh`
  (`scripts/check-start-fresh.mjs`, H-I4 — VOC/VOA Kaizen audit), which
  drives the real "Start fresh" button + confirm-modal path on the Export &
  Backup screen and asserts the resulting single-member ("You") household is
  coherent across all 14 routes (localStorage matches `emptyState()`'s exact
  shape, and no route leaks a raw "undefined"/"NaN"/"[object Object]" into
  visible text — the fingerprint of code that assumed a 2-person roster);
  `doc-drift` (`scripts/check-doc-drift.mjs`), which fails CI if a doc's CSV
  header or category list has drifted from `js/store/00-state.js`'s
  `CSV_HEADER`/`CATEGORIES` — the actual single source of truth for that
  contract; `app-shell` (`scripts/check-app-shell.mjs`), which drives the lock,
  a failing or half-loaded screen, pull to refresh, a save from another tab,
  restore and Undo, a new version arriving, the money boxes, the money
  screens' own controls, the menu, the Dashboard, the edit sheets, and export
  and print; and `sw-shell` (`scripts/check-sw-shell.mjs`, roadmap H-I1),
  which fails if `sw.js`'s `SHELL` precache list omits a script
  `index.html` actually loads, names one that no longer exists on disk, or, on
  a pull request, changes a precached file without raising `CACHE`.

## Docs in this repo

- `README.md` — user-facing product overview, screens, CSV schema, privacy.
- `SETUP.md` — the GitHub + Cloudflare hosting walkthrough for someone who has
  never used either.
- `ROADMAP-CATCH-UP.md` — what `Cross-Household-` has that this repo doesn't
  yet, in waves, and what is never coming. Read it before porting anything.
- `MIGRATION.md`, `STORAGE.md`, `SUPABASE.md` — a **drafted-but-unshipped**
  cloud-sync direction: a "Cloud Sync" card on Export & Backup, magic-link
  auth, and a `households`/`household_members`/`household_state`/
  `state_snapshots` schema. `SUPABASE.md` self-labels as draft. Nothing in
  `js/` implements any of this yet — no `supabase/` directory, no client
  code, no "Cloud Sync" string anywhere in the app — so don't treat these as
  describing current behavior. They're the design work behind a future sync
  feature, not documentation of one that exists.
