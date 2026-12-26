/* Household Finance — data layer, split into domain files under js/store/.
   All files here share one top-level scope (classic <script> tags in the same
   document share script-global let/const/function bindings — see index.html's
   load order) so every function below can call any other by its bare name,
   exactly as when this was one file. 00-state.js owns the mutable `data`;
   99-export.js must load last since it assembles window.Store and calls
   load(). localStorage is the only persistence. */
'use strict';

  const KEY = 'householdFinance.v1';
  const DATA_VERSION = 16;

  const CATEGORIES = [
    'Housing', 'Utilities', 'Internet & Streaming', 'Insurance', 'Auto',
    'Student Loans', 'Personal Loan', 'Phone', 'Pets', 'Groceries',
    'Dining Out', 'Entertainment', 'Shopping', 'Health & Fitness', 'Travel',
    'Gifts', 'Wedding', 'Savings', 'Other'
  ];
  /* 'Shared' is a reserved pseudo-member meaning "split evenly across everyone".
     Real household members live in data.members; who()/section values are member
     names (or 'Shared'). WHO() returns the full attribution vocabulary for the
     current household — dropdowns, iteration, and CSV all read from it. */
  const SHARED = 'Shared';
  const TYPES = ['Fixed', 'Discretionary'];
  /* Debt account types. 'Loan' is the legacy catch-all already in use by
     seeded accounts; Mortgage/Auto Loan are extensibility stubs for debt
     categories the household doesn't have yet. */
  const DEBT_TYPES = ['Loan', 'Mortgage', 'Auto Loan', 'Credit Card', 'Other'];
  const DEBT_STRATEGIES = [
    { key: 'conservative', label: 'Conservative', multiplier: 1 },
    { key: 'base', label: 'Base', multiplier: 1.5 },
    { key: 'aggressive', label: 'Aggressive', multiplier: 2 }
  ];
  const CSV_HEADER = ['Date', 'Category', 'Description', 'Amount', 'Who', 'Account', 'Notes'];

  const uid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));

  /* Minimal starter accounts — used only as a fallback when older restored data
     is missing its accounts registry entirely. Fresh installs get the richer
     demo set built inside seed(). */
  function seedAccounts() {
    const a = (name, kind, type, owner, payment, rate) =>
      ({ id: uid(), name, kind, type, owner, payment: payment || 0, rate: rate == null ? null : rate });
    return [
      a('Joint Checking', 'asset', 'Checking', 'Shared'),
      a('High-Yield Savings', 'asset', 'Savings', 'Shared')
    ];
  }

  /* First-run DEMO household — an obviously fictional two-income couple, "Alex &
     Sam", with round made-up numbers that light up every screen so a new user
     sees what "good" looks like. None of this is real. The Data screen's
     "Start fresh" wipes it to an empty household; Reset restores this demo.
     Dates are anchored to the current month/year so the demo never looks stale. */
  function seed() {
    const b = (name, section, category, type, monthly, notes) =>
      ({ id: uid(), name, section, category, type, monthly, notes: notes || '', flexGroup: null });
    const acct = (name, kind, type, owner, payment, rate) =>
      ({ id: uid(), name, kind, type, owner, payment: payment || 0, rate: rate == null ? null : rate });

    const now = new Date();
    const ym = localIso(now).slice(0, 7);
    const day = d => ym + '-' + String(d).padStart(2, '0');
    const addMonths = n => localIso(new Date(now.getFullYear(), now.getMonth() + n, 15));
    const year = now.getFullYear();
    const note = 'Demo data — clear it from the Data screen to start fresh';

    const accounts = [
      acct('Joint Checking', 'asset', 'Checking', 'Shared'),
      acct('High-Yield Savings', 'asset', 'Savings', 'Shared'),
      acct('Roth IRA — Alex', 'asset', 'Investment', 'Alex'),
      acct('Roth IRA — Sam', 'asset', 'Investment', 'Sam'),
      acct('Personal Loan', 'debt', 'Loan', 'Alex', 250, 9.5),
      acct('Car Loan', 'debt', 'Loan', 'Sam', 350, 6.0),
      acct('Student Loan', 'debt', 'Loan', 'Sam', 300, 4.5)
    ];
    // one balance snapshot this month, so Net Worth and Forecast have data to show
    const bal = {
      [accounts[0].id]: 3200, [accounts[1].id]: 6000,
      [accounts[2].id]: 1500, [accounts[3].id]: 1200,
      [accounts[4].id]: 4200, [accounts[5].id]: 12000, [accounts[6].id]: 9000
    };

    const d = {
      version: 9,
      lastUpdated: new Date().toISOString(),
      needsExport: false,
      rules: [],
      importBatches: [],
      closes: {},
      reminders: { enabled: false, daysAhead: 3, log: {}, insightsEnabled: false, insightLog: {} },
      accounts: accounts,
      snapshots: { [ym]: bal },
      planned: [],
      rolloverBalances: {},
      subReviewed: {},
      forecastScenarios: [],
      streaksEnabled: false,
      members: ['Alex', 'Sam'],
      incomes: { Alex: 4200, Sam: 3800 },
      payCycles: {
        Alex: { frequency: 'biweekly', anchor: day(3) },
        Sam: { frequency: 'semimonthly', anchor: day(1) }
      },
      budget: [
        b('Rent', 'Shared', 'Housing', 'Fixed', 1750),
        b('Electric', 'Shared', 'Utilities', 'Fixed', 110),
        b('Gas', 'Shared', 'Utilities', 'Fixed', 40),
        b('Water', 'Shared', 'Utilities', 'Fixed', 45),
        b('Internet', 'Shared', 'Internet & Streaming', 'Fixed', 65),
        b('Netflix', 'Shared', 'Internet & Streaming', 'Discretionary', 18),
        b('Spotify', 'Shared', 'Internet & Streaming', 'Discretionary', 12),
        b('Pet Insurance', 'Shared', 'Pets', 'Fixed', 30),
        b('Groceries', 'Shared', 'Groceries', 'Discretionary', 550, 'Estimate — adjust to your average'),
        b('Dining Out', 'Shared', 'Dining Out', 'Discretionary', 180, 'Estimate — adjust to your average'),
        b('Fuel', 'Shared', 'Auto', 'Discretionary', 220, 'Estimate — adjust to your average'),
        b('Entertainment', 'Shared', 'Entertainment', 'Discretionary', 120, 'Estimate — adjust to your average'),
        b('Auto Insurance', 'Alex', 'Insurance', 'Fixed', 95),
        b('Personal Loan', 'Alex', 'Personal Loan', 'Fixed', 250),
        b('Phone', 'Alex', 'Phone', 'Discretionary', 25),
        b('Car Payment', 'Sam', 'Auto', 'Fixed', 350),
        b('Student Loan', 'Sam', 'Student Loans', 'Fixed', 300),
        b('Car Insurance', 'Sam', 'Insurance', 'Fixed', 80),
        b('Phone', 'Sam', 'Phone', 'Discretionary', 25)
      ],
      transactions: [
        { id: uid(), date: day(1), category: 'Housing', description: 'Rent — monthly', amount: 1750, who: 'Shared', account: 'Joint Checking', notes: note },
        { id: uid(), date: day(3), category: 'Groceries', description: 'Fresh Market', amount: 128.44, who: 'Shared', account: 'Everyday Card', notes: note },
        { id: uid(), date: day(5), category: 'Dining Out', description: 'Corner Bistro', amount: 62.10, who: 'Alex', account: 'Everyday Card', notes: note },
        { id: uid(), date: day(7), category: 'Auto', description: 'QuickFuel', amount: 48.75, who: 'Sam', account: 'Everyday Card', notes: note },
        { id: uid(), date: day(9), category: 'Internet & Streaming', description: 'Streamly', amount: 18.00, who: 'Shared', account: 'Everyday Card', notes: note },
        { id: uid(), date: day(12), category: 'Shopping', description: 'Bright Goods', amount: 74.20, who: 'Alex', account: 'Everyday Card', notes: note }
      ],
      goals: [
        { id: uid(), name: 'Emergency Fund (3 mo)', target: 12000, saved: 4200, monthly: 500 },
        { id: uid(), name: 'Home Down Payment', target: 20000, saved: 8500, monthly: 800, isHouse: true },
        { id: uid(), name: `Roth IRA — Alex (${year} max)`, target: 7500, saved: 1500, monthly: 500, rothPerson: 'Alex' },
        { id: uid(), name: `Roth IRA — Sam (${year} max)`, target: 7500, saved: 1200, monthly: 500, rothPerson: 'Sam' },
        { id: uid(), name: 'Vacation Fund', target: 3000, saved: 900, monthly: 200 },
        { id: uid(), name: 'New Car Fund', target: 10000, saved: 2500, monthly: 300 }
      ],
      house: {
        targetDate: (year + 2) + '-06-01',
        rate: 6.5, termYears: 30, taxRate: 1.6, insuranceYr: 1200,
        pmiRate: 0.75, closingPct: 4,
        scenarios: [
          { label: 'Scenario A', price: 250000, downPct: 10 },
          { label: 'Scenario B', price: 300000, downPct: 10 },
          { label: 'Scenario C', price: 350000, downPct: 20 }
        ]
      },
      invest: {
        rothLimit: 7500, rothYear: year,
        roth: { Alex: 1500, Sam: 1200 },
        rothMonthly: { Alex: 300, Sam: 250 },
        hysa: { balance: 6000, deposit: 400, apys: [3.0, 3.8, 4.5] },
        payFrequency: 'biweekly'
      },
      /* AI Assistant weekly recaps, keyed by the ISO date of that week's
         Monday — written client-side the first time someone asks the
         "this week's recap" question, then reused until a new week starts.
         Rides along in the same JSON blob everything else syncs through. */
      recaps: {}
    };
    wireRothGoalLinks(d);
    return d;
  }

  /* Roth goals were tracked in two unlinked places: data.goals' own `saved`
     field (edited via the Goals screen's "Add money") and
     data.invest.roth[person] (edited via the Investments screen's YTD
     input) -- both claiming to be the same real number, with nothing
     reconciling them if a household updated one and forgot the other. For
     any goal tagged rothPerson (seeded that way, or tagged by migrate()
     for an existing household), `saved` becomes a live pass-through to
     data.invest.roth[person] instead of an independent stored figure --
     both screens read and write the same underlying value, so they can no
     longer drift apart. `target`/`monthly` are untouched; the Roth
     duplication was specifically about `saved`. Takes the target data
     object explicitly (not the module-level `data`) so it works
     identically whether called from seed() (before `data` is reassigned)
     or migrate() (on the already-assigned `data`). person is a member
     name (data.members is dynamic here, not a fixed pair) --
     renameMember()/removeMember() in 02-members.js keep rothPerson in
     sync when a linked member is renamed or removed. */
  function wireRothGoalLinks(d) {
    if (!d.invest || !d.invest.roth) return;
    for (const g of d.goals || []) {
      if (!g.rothPerson) continue;
      // Reads g.rothPerson live on every access (not a captured `person`
      // const) so renameMember()'s update to g.rothPerson takes effect on
      // an already-wired goal immediately, without needing a re-wire.
      Object.defineProperty(g, 'saved', {
        enumerable: true, configurable: true,
        get() { return +d.invest.roth[g.rothPerson] || 0; },
        set(v) { d.invest.roth[g.rothPerson] = Math.max(0, +v || 0); }
      });
    }
  }
  /* Reverses wireRothGoalLinks for one goal -- called from removeMember()
     when the member it's linked to is being removed, so the goal survives
     (with its last known balance frozen in as a plain, independently-
     editable value) instead of silently reading 0 forever from a roth key
     that's about to be deleted. Captures the live value BEFORE removing
     the accessor, since after unlinking there's no getter left to read
     data.invest.roth[person] through. */
  function unlinkRothGoal(g) {
    if (!g.rothPerson) return;
    const last = +g.saved || 0;
    delete g.rothPerson;
    Object.defineProperty(g, 'saved', { value: last, writable: true, enumerable: true, configurable: true });
  }

  let data = null;
  let corruptPreserved = false; // a broken copy was found on load and set aside
  let persistedStorage = null; // null = unknown/unsupported/still pending; true/false once resolved
  /* Storage Persist API: asks the browser not to silently evict this origin's
     storage under disk pressure or after inactivity -- mainly a Safari/iOS
     behavior, and a different failure mode than someone deliberately
     clearing browsing data (which this neither prevents nor is meant to;
     "clear site data" removes granted-persistent storage exactly like any
     other). Best-effort and fire-and-forget: nothing here blocks boot or
     changes behavior if the browser doesn't support or grants it. */
  async function requestPersistentStorage() {
    if (!navigator.storage || !navigator.storage.persist) return;
    try {
      persistedStorage = await navigator.storage.persisted();
      if (!persistedStorage) persistedStorage = await navigator.storage.persist();
    } catch (e) { /* best-effort -- browser support/heuristics vary, nothing to fall back to */ }
  }
  function storagePersisted() { return persistedStorage; }
  function load() {
    requestPersistentStorage(); // fire-and-forget; see its own comment
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
      if (raw) { data = JSON.parse(raw); migrate(); return; }
    } catch (e) {
      // Never silently discard a broken copy — park it so it can be recovered
      // by hand (or sent to someone who can fix it) instead of vanishing. This
      // matters more here than almost anywhere: the reseed below is followed
      // by save(), which would otherwise overwrite the damaged household with
      // the demo one, and this browser holds the only copy there is.
      if (raw) {
        try { localStorage.setItem(KEY + '.corrupt', raw); corruptPreserved = true; } catch (e2) { /* full */ }
      }
    }
    data = seed();
    save();
  }
  /* An open edit sheet holds the very record it is editing. When another
     tab's copy arrives underneath, each record still there is updated in
     place, so saving that sheet still reaches the ledger. Accessors (a Roth
     goal's live `saved`) are re-made by wireRothGoalLinks() afterwards. */
  function keepRecords(prev, next) {
    for (const key of Object.keys(next)) {
      if (!Array.isArray(next[key]) || !Array.isArray(prev[key])) continue;
      const old = new Map(prev[key].filter(x => x && typeof x === 'object' && x.id != null).map(x => [x.id, x]));
      next[key].forEach((row, i) => {
        const was = row && typeof row === 'object' && row.id != null && old.get(row.id);
        if (!was || was === row) return;
        old.delete(row.id);
        for (const k of Object.keys(was)) delete was[k];
        next[key][i] = Object.assign(was, row);
      });
    }
  }
  /* A second tab kept its own copy in memory and wrote it whole on its next
     save, so whatever the first tab had saved since was gone. Another tab's
     save fires 'storage' here: adopt it, so this tab's next edit starts from
     it. A copy from a newer build is left alone. */
  function adoptExternal(raw) {
    if (!data) return false;
    let next;
    try { next = JSON.parse(raw); } catch (e) { return false; }
    if (!next || !Array.isArray(next.transactions) || !Array.isArray(next.budget) || !Array.isArray(next.goals)) return false;
    if ((+next.version || 0) !== DATA_VERSION) return false;
    keepRecords(data, next);
    data = next;
    wireRothGoalLinks(data);
    document.dispatchEvent(new CustomEvent('cf:external'));
    return true;
  }
  window.addEventListener('storage', e => {
    if (e.key === KEY && e.newValue && e.storageArea === localStorage) adoptExternal(e.newValue);
  });
  function corruptBackupPreserved() { return corruptPreserved || !!localStorage.getItem(KEY + '.corrupt'); }
  function discardCorrupt() { localStorage.removeItem(KEY + '.corrupt'); corruptPreserved = false; }
  function corruptRaw() { return localStorage.getItem(KEY + '.corrupt'); }
  /* Schema upgrades for data saved by older app versions. Each step is additive
     so a backup from any version restores cleanly. */
  function migrate() {
    const v = +data.version || 1;
    // Runs even on the "already current" fast path below: a payload that
    // claims v10 but is still missing `reminders` (a truncated sync row, a
    // hand-edited backup) would otherwise skip every step here and throw the
    // first time UI code reads Store.data.reminders.*, instead of healing
    // now while replace()'s try/catch can still catch it.
    data.reminders = data.reminders || { enabled: false, daysAhead: 3, log: {} };
    // Runs unconditionally too, same reasoning as the line above: the Wedding
    // Payoff feature is retired, and a synced payload from a device still on
    // an older client build could still be carrying the field even after the
    // version number is bumped.
    delete data.wedding;
    // Also unconditional, same reasoning: a goal named like a Roth IRA
    // entry but missing the rothPerson tag (an old backup, a synced
    // payload from a device on an older build) would otherwise keep its
    // stale independent `saved` figure instead of picking up the live
    // link to data.invest.roth[person] -- see wireRothGoalLinks() above.
    // Best-effort name match against the household's actual roster: a
    // goal renamed away from mentioning a member's name keeps today's
    // independent-saved behavior rather than being force-linked, and
    // when more than one member name appears in a goal's name the
    // longest (most specific) match wins.
    for (const g of data.goals || []) {
      if ('rothPerson' in g) continue;
      const n = (g.name || '').toLowerCase();
      if (!n.includes('roth')) continue;
      const candidates = (data.members || []).filter(m => n.includes(m.toLowerCase()));
      if (candidates.length) g.rothPerson = candidates.reduce((a, b) => b.length > a.length ? b : a);
    }
    wireRothGoalLinks(data);
    if (v >= DATA_VERSION) return;
    if (v < 2) {
      data.rules = data.rules || [];
      data.importBatches = data.importBatches || [];
    }
    if (v < 3) {
      data.closes = data.closes || {};
    }
    data.accounts = data.accounts || seedAccounts();
    data.snapshots = data.snapshots || {};
    data.planned = data.planned || [];
    /* v5: the two-person Mike/Bri model became a dynamic member roster. Older
       data keyed incomes and Roth balances by the lowercase 'mike'/'bri'; the
       who/section values were already the display names. Carry both across so a
       backup from any prior version upgrades in place without losing a cent. */
    if (v < 5 && !Array.isArray(data.members)) {
      data.members = ['Mike', 'Bri'];
      const inc = data.incomes || {};
      data.incomes = { Mike: +inc.mike || 0, Bri: +inc.bri || 0 };
      if (data.invest && data.invest.roth) {
        const r = data.invest.roth;
        data.invest.roth = { Mike: +r.mike || 0, Bri: +r.bri || 0 };
      }
    }
    data.members = data.members || ['Mike', 'Bri'];
    data.incomes = data.incomes || {};
    if (v < 6) {
      data.rolloverBalances = data.rolloverBalances || {};
      data.subReviewed = data.subReviewed || {};
    }
    if (v < 7) {
      data.forecastScenarios = data.forecastScenarios || [];
      if (data.invest) data.invest.payFrequency = data.invest.payFrequency || 'biweekly';
    }
    if (v < 8) {
      if (!('streaksEnabled' in data)) data.streaksEnabled = false;
    }
    if (v < 9) {
      data.payCycles = data.payCycles || {};
      (data.members || []).forEach(m => {
        if (!data.payCycles[m]) data.payCycles[m] = { frequency: 'biweekly', anchor: null };
      });
    }
    if (v < 10) {
      data.reminders.insightsEnabled = data.reminders.insightsEnabled || false;
      data.reminders.insightLog = data.reminders.insightLog || {};
    }
    if (v < 11) {
      for (const b of data.budget) if (!('flexGroup' in b)) b.flexGroup = null;
    }
    if (v < 12) {
      for (const r of data.rules) if (!('tag' in r)) r.tag = null;
    }
    if (v < 13) {
      data.recaps = data.recaps || {};
    }
    /* v16 splits "what this household actually puts into a Roth each month"
       out of rothMeta().monthlyToMax, which used to stand in for it in the
       forecast. There is no honest figure to migrate from: monthlyToMax is
       date-driven ("what it would take to max by December"), so adopting
       whatever it happens to read on upgrade day would bake that month's
       value in permanently. It starts unset instead, the forecast models $0,
       and rothContributionIssues() says so on screen until someone fills it
       in. */
    if (v < 16 && data.invest) {
      data.invest.rothMonthly = data.invest.rothMonthly || {};
      (data.members || []).forEach(m => {
        if (!(m in data.invest.rothMonthly)) data.invest.rothMonthly[m] = 0;
      });
    }
    // v15's rothPerson tagging/wireRothGoalLinks() above is already applied
    // unconditionally, same reasoning as reminders/wedding above.
    data.version = DATA_VERSION;
    save();
  }
  /* Set while a candidate file is tried: migrate() saves as it goes, and a
     file that fails later must leave nothing behind on the device. */
  let staging = false;
  function save() {
    if (staging) return;
    data.lastUpdated = new Date().toISOString();
    try {
      const raw = JSON.stringify(data);
      try { localStorage.setItem(KEY, raw); }
      catch (e) {
        // The copy kept for Undo gives up its room before today's data does.
        if (!localStorage.getItem(PRE_RESTORE)) throw e;
        localStorage.removeItem(PRE_RESTORE);
        localStorage.setItem(KEY, raw);
      }
    } catch (e) {
      // Quota exceeded: keep working from memory, but tell the user their
      // changes aren't persisting so they can export before closing the tab.
      document.dispatchEvent(new CustomEvent('cf:save-error'));
    }
    document.dispatchEvent(new CustomEvent('cf:change'));
  }
  function reset() { data = seed(); save(); }
  /* Validate before assigning, and roll back if migrate() still throws —
     replace() is reached from the forgot-PIN restore and a JSON backup
     restore, and a bad payload (a truncated file, a snapshot from a newer
     schema, a hand-edited file) used to overwrite `data` first and migrate
     second, so a throw here left the store holding the corrupt object with
     no way back short of a reload. */
  function replace(next) {
    const why = checkBackup(next);
    if (why) throw new Error(`That backup can't be restored: ${why}`);
    const prev = data;
    data = next;
    staging = true;
    try { migrate(); } catch (e) { data = prev; throw e; } finally { staging = false; }
    save();
  }
  /* Why a file can't be restored, in plain words, or null when it can. The
     file is upgraded and the main figures worked out on a copy, so one that
     would stop the app from opening is refused before anything changes. */
  function checkBackup(next) {
    if (!next || !Array.isArray(next.transactions) || !Array.isArray(next.budget) || !Array.isArray(next.goals)) {
      return "it isn't a Household Finance backup";
    }
    if (+next.version > DATA_VERSION) return 'it was saved by a newer version of the app. Close the app, reopen it to update, then try again';
    const names = { transactions: 'transaction', budget: 'budget line', goals: 'goal', accounts: 'account', planned: 'planned expense' };
    for (const k of Object.keys(names)) {
      if (next[k] == null) continue;
      if (!Array.isArray(next[k])) return `its ${names[k]}s are damaged`;
      const bad = next[k].findIndex(x => !x || typeof x !== 'object' || Array.isArray(x) || (k === 'transactions' && typeof x.date !== 'string'));
      if (bad >= 0) return `${names[k]} ${bad + 1} of ${next[k].length} is damaged`;
    }
    const prev = data;
    staging = true;
    try {
      data = JSON.parse(JSON.stringify(next));
      migrate();
      insights(); forecast(12); netWorthSeries(); integrityCheck(); monthSchedule(thisMonth());
      return null;
    } catch (e) {
      console.warn('That backup failed its trial run.', e);
      return 'part of it is damaged';
    } finally { data = prev; staging = false; }
  }
  /* A restore, a reset or a fresh start keeps what it replaced, so a wrong tap
     is one tap from undone. False means the device had no room for the copy
     and the caller downloads it instead. */
  const PRE_RESTORE = KEY + '.prerestore';
  function restoreBackup(next) { return replaceKeepingCopy('restore', () => replace(next)); }
  function resetKeepingCopy() { return replaceKeepingCopy('reset', reset); }
  function startFreshKeepingCopy() { return replaceKeepingCopy('fresh', startFresh); }
  function replaceKeepingCopy(why, apply) {
    const earlier = localStorage.getItem(PRE_RESTORE);
    try { localStorage.setItem(PRE_RESTORE, JSON.stringify({ ts: new Date().toISOString(), why, data })); }
    catch (e) { localStorage.removeItem(PRE_RESTORE); }
    try { apply(); }
    catch (e) {
      if (earlier) localStorage.setItem(PRE_RESTORE, earlier); else localStorage.removeItem(PRE_RESTORE);
      throw e;
    }
    return !!localStorage.getItem(PRE_RESTORE);
  }
  function preRestoreCopy() {
    try {
      const c = JSON.parse(localStorage.getItem(PRE_RESTORE));
      return c && c.data ? { ts: c.ts, why: c.why, transactions: (c.data.transactions || []).length } : null;
    } catch (e) { return null; }
  }
  function undoRestore() {
    replace(JSON.parse(localStorage.getItem(PRE_RESTORE)).data);
    localStorage.removeItem(PRE_RESTORE);
  }
  function preRestoreRaw() {
    try { return JSON.stringify(JSON.parse(localStorage.getItem(PRE_RESTORE)).data, null, 2); } catch (e) { return ''; }
  }
  function discardPreRestore() { localStorage.removeItem(PRE_RESTORE); }

  /* A blank-but-valid household for "Start fresh": one placeholder member, no
     budget/transactions/goals/accounts, planning scaffolds zeroed. Everything the
     views need to render is present so no screen breaks on an empty slate. */
  function emptyState() {
    const now = new Date();
    return {
      version: DATA_VERSION, lastUpdated: now.toISOString(), needsExport: false,
      rules: [], importBatches: [], closes: {},
      reminders: { enabled: false, daysAhead: 3, log: {}, insightsEnabled: false, insightLog: {} },
      accounts: [], snapshots: {}, planned: [],
      rolloverBalances: {}, subReviewed: {}, forecastScenarios: [], streaksEnabled: false,
      members: ['You'], incomes: { You: 0 },
      payCycles: { You: { frequency: 'biweekly', anchor: null } },
      budget: [], transactions: [], goals: [],
      house: {
        targetDate: (now.getFullYear() + 2) + '-06-01',
        rate: 6.5, termYears: 30, taxRate: 1.6, insuranceYr: 1200,
        pmiRate: 0.75, closingPct: 4, scenarios: []
      },
      invest: { rothLimit: 7500, rothYear: now.getFullYear(), roth: { You: 0 }, rothMonthly: { You: 0 }, hysa: { balance: 0, deposit: 0, apys: [3.0, 3.8, 4.5] }, payFrequency: 'biweekly' },
      recaps: {}
    };
  }
  function startFresh() { data = emptyState(); save(); }

  /* Flags that transaction data has changed since the last CSV export, so the UI
     can nudge toward re-exporting so a linked spreadsheet stays current. Kept
     separate from lastUpdated (which save() always bumps) so exporting doesn't
     itself look like a data edit. */
  /* Every edit to the ledger comes through here before save(), so what hangs
     off a charge (its refund, a closed month's carry) follows it. */
  function touchTransactions() {
    data.needsExport = true;
    followRefunds();
    settleCarries();
  }
  function needsExport() { return !!data.needsExport; }
  function markExported() {
    data.needsExport = false;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      // Quota exceeded: the export itself already succeeded (the CSV was
      // built and downloaded before this ran) — only clearing the "export is
      // behind" flag failed to persist, so surface the same storage warning
      // rather than letting the throw swallow the banner's clear/toast.
      document.dispatchEvent(new CustomEvent('cf:save-error'));
    }
    document.dispatchEvent(new CustomEvent('cf:change'));
  }

