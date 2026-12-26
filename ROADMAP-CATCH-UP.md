# Catching up with Cross-Household-

**Started December 26, 2026 · Status: waves 1 to 3, the first half of 4 and the smaller ports built, the rest open**

This repo mirrors the generic parts of the private `Cross-Household-` app. The
last change that landed in both was the round-ended donut, **November 11, 2026
(#43)**. The last wide port before it was September 2–15 (#32–#42). Since
November 11 that app has had over 400 commits and this one has had none.

Most of that work was never meant to come here: it needs a bank feed, a
server, or one household's own accounts. This file is the part that was.

## How the lists were made

- That repo's sync manifest names 31 ports owed, plus others marked "port
  candidate".
- Its data layer left the sync check on December 5, so fixes there are on no
  list. They were found by reading its commits and running this repo's code.
- **Confirmed** means the problem was reproduced here. **Check first** means
  the other repo recorded it as generic, and nobody has reproduced it here yet.

## Wave 1: right numbers, nothing lost (built)

Every item was confirmed here before it was fixed, and `tests.html` or a real
click-through covers it.

| Was | Now |
|---|---|
| "Today" and "this month" came from UTC, so an evening in the Americas was already tomorrow, and the last evening of a month read as the next month with nothing spent | The device's own day everywhere |
| Importing a statement turned refunds and card payments into spending | A refund stays negative; payments, deposits and transfers arrive unticked, marked "money in" |
| A statement line with no year took this year, so December's lines read in January were dated next December | The latest such day that isn't ahead of today |
| A split charge counted whole under its largest category | Each part counts in its own category, on the Budget and in the filtered list's total |
| Closing a month twice added its leftover to a rollover line twice | A closed month closes once |
| Twice-a-month pay anchored after the 15th gave the wrong days | Two paydays a month, whichever one the anchor names |
| Entering your *next* payday left earlier months with no paydays | Paydays run both ways from the anchor |
| Two open tabs overwrote each other's changes | Each tab takes up the other's save |
| Data saved at version 15 skipped the version 16 upgrade | It upgrades |
| A backup from a newer version of the app was accepted | It is refused, with the reason |
| A merchant name starting with `=` ran as a formula in a spreadsheet | It opens as text, and imports back unchanged |
| `−$0.00`, and dates like 13/45 accepted | `$0.00`, and refused |
| One money test failed every December; the suite only ran in UTC | Fixed, and it runs three times: this clock, a New York evening, next January |
| A release that forgot to rename the offline cache never reached installed apps | CI fails until it is renamed |

One rule changed on purpose: a test used to require *no* paydays before the
anchor. It now requires them.

## Wave 2: the app itself holds up (built)

`scripts/check-app-shell.mjs` drives each of these in a browser. Run against
this repo as it was before the catch-up, it fails.

| Was | Now |
|---|---|
| An installed app could sit on an old version with nothing said | It checks each time you come back, and offers Reload |
| A screen that failed left the last one up | It says so, with Try again, Repair app and Download backup. Repair is on Export & Backup too |
| Reloading reset the PIN attempts, and the wait was always 10 seconds | Tries and waits are remembered, and each wait doubles, up to an hour |
| Turning the lock off needed no PIN | It needs the PIN |
| After the app sat idle, its figures showed until Face ID answered, and stayed on screen while you were away | The lock is there at once, and leaving the app covers it |
| A link opened while locked was dropped | It opens after unlock |
| Restore, reset and start fresh couldn't be undone | Each keeps the data it replaced until you discard it. Only the last one is kept |
| A damaged backup could be restored | It is tried on a copy first, and refused with what is damaged |
| A cleared or mistyped money box saved 0 | It says what is wrong and keeps the old amount |
| Messages weren't read out, and long ones vanished in 2.6 seconds | They are, and longer ones stay up to 10 seconds |
| Excel could garble accents in the CSV; a dark look printed dark | The file says it is UTF-8; print is always light |

The other repo's PDF fixes were tried here and changed nothing in the exported
text, so they were left out.

## Wave 3: the money screens (built)

Each was reproduced here first. 15 new `tests.html` checks and one corrected
one fail on this repo as it was before, and `scripts/check-app-shell.mjs`
drives the screens.

| Was | Now |
|---|---|
| A debt with no APR reported $0 interest | The interest is unknown, the date is the earliest it could be, and the Debt Payoff Plan names the debt |
| A payoff date was counted from the last balance typed, so it slid later every month | Counted from today's estimate, the figure on the account's row |
| Two checking or two savings accounts each got the whole household's cash flow, and the savings deposit was added to savings without leaving checking. The Forecast started from the sum | The first account of each type carries the flow, the others hold their last figure, and the deposit moves once |
| Setting one balance meant opening every account's | It is on the account's own edit sheet, with the same second look |
| Net worth showed the last saved month, beside rows showing today | Today's figure, saying how many accounts are estimated |
| An account's first balance read as money gained | Left out of the change, and said so |
| Only last month could be closed, so a skipped one was never asked for | The oldest one left open since the first close comes first |
| A late charge or refund in a closed month left its rollover as it was | The carry moves with it. A month closed before this kept no figures and stays as it was |
| A bill with no due day stood beside its own predicted charge, and the month's total counted both | One row, dated by the prediction |
| A predicted charge that hadn't come read "overdue" | "Not seen yet" |
| A refund was filed by name, and stayed put when its charge was re-filed | Tied to its charge, filed with it, and follows it unless someone filed it elsewhere |
| "Remember" only taught future imports | It lists earlier charges filed the same way, moves them if left ticked, and offers Undo |

Looked at and left out:

- **A loan's last payment on the Bill Calendar.** Nothing here ties a budget
  line to the debt it pays, so the app can't tell which payment is the last.
- **A payment taken off a card balance twice.** It can't happen here: a typed
  balance ends that month's estimate, and payments only come off later months.

## Wave 4: how it looks and feels

These are choices, not fixes, so each needs a yes before it is built.

Built, the phone and the Dashboard:

- A slide-out menu holding every screen, with the light/dark switch. The bottom
  bar stays.
- No text under 12px, chart labels included. `scripts/check-a11y.mjs` now fails
  on smaller text and on a page that scrolls sideways, and it opens the menu
  and ten edit sheets to measure them.
- One layout for every edit sheet: the figure first and large, whose and what
  kind as buttons (a list once a household has more than two people), and Save
  always on screen.
- **Needs You** in place of Insights: three things, worst first, each with a
  30-day snooze. A snooze ends early if the item gets worse or another bill
  joins it. The Executive Summary and Ask still report a snoozed item, so
  neither says all is well when it isn't.
- This month day by day against last month, and 6 months, 12 months, this year
  or everything on the trend.

Open:

- The newer flat look, tiles that open their working, and a Settings screen
  with color themes, high contrast and reduced motion.
- Quick Tour steps that link to their section and resume after a reload.

## The smaller ports (settled)

Twelve small items the private app had listed as owed here, checked one by one.

Built:

- Pull down on any screen to refresh it. It redraws for today and asks for a
  newer version, and says so when it couldn't ask.
- A save from another tab waits for the finger to lift before redrawing, so a
  tap is never swallowed.
- An app that only half loaded says so, reloads on Try again, and still hands
  over a backup of what is saved.
- A CSV that lists the posting date before the purchase date is dated by the
  purchase, so a month counts what was bought in it.
- **Mark reviewed** sits on its own line, so it doesn't squeeze what it is about.

Already here: the update banner's guard and its Updating message, and the test
suite's longer time limit.

Don't apply: bank balances read with new charges, money moved since a balance
was read, one account's lowest day in the Forecast, the bank row passed to a
learned rule and sign-in codes all need bank linking or sync. There is no unread
badge to recount and no link within a screen.

## Wave 5: larger features

Each needs its own decision and its own plan.

- One dated cash-flow ledger behind every forward figure.
- Categories a household can add, rename and group. This changes the fixed
  category list that `CLAUDE.md` treats as a stable contract.
- Splitting a bill with friends, and tracking what they owe.
- A savings order (which goal fills next), worked out for any number of members.
- Weekly, monthly and yearly review.

## Not coming

Bank linking, cloud sync, push notifications, emailed bills and receipt
scanning need a server this template doesn't have. Direct Deposit and the
private app's debt plan are built around one household. Its real figures, names
and accounts never come here.

## Staying in step

1. Each wave ships with its tests. Waves 1 and 2 were pull request #44.
2. After it merges, refresh the baseline in `Cross-Household-` against this
   repo's `main` and reword the notes it settles. That repo's `sync-drift`
   check fails until this is done.
3. A generic data-layer fix there is on no list. Port it when it is made, or
   add a line here.
