# Catching up with Cross-Household-

**Started December 26, 2026 · Status: wave 1 built, waves 2–5 open**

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

## Wave 2: the app itself holds up

| Item | Status |
|---|---|
| "Update ready, reload" prompt, checked on return to the app. Until then an installed app can sit on an old version | Confirmed |
| A screen that throws leaves the previous screen up with no message. Add a Try again / Repair card | Confirmed |
| PIN attempts reset on reload and pause for only 10 seconds. Back off longer, and remember | Confirmed |
| Restore and reset can't be undone. Keep a copy, with Undo | Confirmed |
| Try a backup before replacing anything, and name what is damaged | Check first |
| The lock covers the app before Face ID answers and when it leaves the screen; a link tapped while locked opens after unlock | Check first |
| Money boxes save blank or odd input as 0. One shared reader that says what is wrong | Confirmed in code |
| Messages read aloud by screen readers; long ones stay longer | Confirmed in code |
| CSV opens in Excel with accents intact; print and PDF fixes | Check first |

## Wave 3: the money screens

| Item | Status |
|---|---|
| A debt with no interest rate reports $0 interest. Say the rate is missing | Confirmed |
| Every Savings account is estimated with the whole monthly deposit, and every Checking account with the whole household cash flow, so two of either count it twice, in the Forecast too. This one is this repo's own | Confirmed |
| Set one account's balance from its own edit sheet | Confirmed |
| Net worth: an account new on file isn't a gain; today's figure leads, not the last saved month | Check first |
| Month close: the oldest unclosed month first, and late charges move the carry | Check first |
| Bill Calendar: one record per bill per month, "not seen yet" for predictions, a loan's last payment | Check first |
| Refunds linked to the charge they give back for | Check first |
| "Remember" also re-files that merchant's earlier charges, shows what it will change, and can be undone | Check first |
| Card balances: a payment already inside a balance isn't taken off twice | Check first |

## Wave 4: how it looks and feels

These are choices, not fixes, so each needs a yes before it is built.

- Phone: a slide-out menu, no text under 12px, one layout for every edit sheet.
- Dashboard: the top three things that need you with snooze, a day-by-day pace
  chart against last month, and range chips on the trend.
- The newer flat look, tiles that open their working, and a Settings screen
  with color themes, high contrast and reduced motion.
- Quick Tour steps that link to their section and resume after a reload.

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

1. A wave is one pull request here, with its tests.
2. After it merges, refresh the baseline in `Cross-Household-` against this
   repo's `main` and reword the notes it settles. That repo's `sync-drift`
   check fails until this is done.
3. A generic data-layer fix there is on no list. Port it when it is made, or
   add a line here.
