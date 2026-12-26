/* Household Finance — single registry of user-facing screens/features.
   Both the Quick Tour (js/tour.js) and the Executive Summary's "app features"
   section (js/views/summary.js) render from this array. Adding a screen here
   is what makes it show up in both places — see CLAUDE.md's "keep Features
   current" rule for when this file needs a new entry. */
(function () {
  'use strict';

  window.Features = [
    { id: 'home', route: 'home', icon: 'home', title: 'Dashboard',
      blurb: 'Safe-to-spend, what’s due in the next few days, and the three things that most need you — snooze one for 30 days if it can wait. This month is drawn day by day against last month, and the trend shows 6 months, 12 months, this year or everything. On a phone, pull down on any screen to refresh it.' },
    { id: 'summary', route: 'summary', icon: 'compass', title: 'Executive Summary',
      blurb: 'A one-page financial health snapshot, plus everything this app can do. Export downloads the whole page as a PDF, figures and all, so you can hand it to someone without handing over the app.' },
    { id: 'transactions', route: 'transactions', icon: 'list', title: 'Transactions',
      blurb: 'Every transaction — searchable, filterable, and attributed to a person or Shared. Split one purchase across multiple categories when it doesn’t fit in just one. A refund is tied to the charge it gives back for, and teaching a merchant can fix its earlier charges too, with Undo.' },
    { id: 'import', route: 'import', icon: 'upload', title: 'Import',
      blurb: 'Pull in a bank CSV or PDF statement — merchants you’ve categorized before are filled in and collapsed, so review is only the rows that actually need you. Build and edit categorization rules yourself, previewed live against your last 90 days before you save one.' },
    { id: 'assistant', route: 'assistant', icon: 'ask', title: 'Ask',
      blurb: 'Ask a plain-English question about your spending, goals, or bills (⌘J) and get an answer generated from your own budget data — plus a weekly recap on the Executive Summary. Nothing leaves the app except the question and an aggregated summary.' },
    { id: 'budget', route: 'budget', icon: 'grid', title: 'Budget',
      blurb: 'Recurring income and spending lines, split across the household or Shared — group related Discretionary lines into a shared flex pool to move money between them without editing two numbers.' },
    { id: 'calendar', route: 'calendar', icon: 'calendar', title: 'Bill Calendar',
      blurb: 'Upcoming bills with due dates, auto-pay tracking, policy and contract renewals, bill and insight reminders, which paycheck covers each one — plus recurring charges it detects from history that you never declared. Month-end close starts with the oldest month still open.' },
    { id: 'goals', route: 'goals', icon: 'target', title: 'Savings Goals',
      blurb: 'Track progress toward the house and any other savings target.' },
    { id: 'house', route: 'house', icon: 'house', title: 'House Plan',
      blurb: 'Model the down-payment goal and timeline for buying a house.' },
    { id: 'invest', route: 'invest', icon: 'trend', title: 'Investments',
      blurb: 'Roth IRA contributions and growth, tracked per household member — including what each person actually puts in each month, which is the figure the Forecast models leaving checking (separate from the “maxes it by December” target beside it).' },
    { id: 'networth', route: 'networth', icon: 'bank', title: 'Net Worth',
      blurb: 'Assets vs. debts over time, ending on today’s figure — between snapshots, accounts show an estimate rolled forward from your last one, one tap to confirm. Tap an account to set its balance on its own. Type in a real statement balance that doesn’t match, and it explains why before saving instead of overwriting silently.' },
    { id: 'debt', route: 'debt', icon: 'debt', title: 'Debt Payoff Plan',
      blurb: 'Compare snowball vs. avalanche strategies and see the payoff date. A debt with no APR on file is named, never counted as interest-free.' },
    { id: 'forecast', route: 'forecast', icon: 'trend', title: 'Forecast',
      blurb: 'Project account balances forward using your budget and bill schedule.' },
    { id: 'backup', route: 'backup', icon: 'exchange', title: 'Export & Backup',
      blurb: 'Export CSV/JSON backups — the only copy of your data lives in this browser. The same screen can put an app lock in front of it: a PIN, Face ID or Touch ID where your device offers it, and an auto-lock after a set idle time. It gates the screen rather than encrypting anything, and a forgotten PIN can only be recovered by restoring a backup — so keep one.' }
  ];
})();
