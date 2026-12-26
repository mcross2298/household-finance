/* Drives the parts of the app that hold it together rather than its money:
   the lock, a screen that fails or half loads, pull to refresh, a
   save from another tab, statement dates, restore and undo, a new version arriving,
   the money boxes, the money screens' own controls, the phone menu, the
   Dashboard's own controls, the edit sheets, export and print. Each needs a
   real browser, so none can live in tests.html.

   Usage: node scripts/check-app-shell.mjs
   CHROMIUM_PATH and PORT work as in scripts/check-start-fresh.mjs. */

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = +(process.env.PORT || 8097);
const ROOT = process.cwd();
const URL_ = `http://localhost:${PORT}/index.html`;
const KEY = 'householdFinance.v1', LOCK = 'householdFinance.lock';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
               '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let release = '';

const server = createServer(async (req, res) => {
  try {
    const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
    const file = join(ROOT, rel === '/' ? 'index.html' : rel);
    let body = await readFile(file);
    if (rel === '/sw.js' && release) body = body.toString().replace(/(const CACHE = '[^']+)/, '$1' + release);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise(r => server.listen(PORT, r));
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);

const failures = [];
let checks = 0;
const ok = (name, pass, detail) => { checks++; if (!pass) failures.push(name + (detail === undefined ? '' : ` (${detail})`)); };

async function scene(name, opts, run) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }, opts));
  ctx.setDefaultTimeout(5000);
  await ctx.addInitScript(() => { try { localStorage.setItem('householdFinance.tourSeen', '1'); } catch (e) { /* no storage */ } });
  const page = await ctx.newPage();
  page.on('pageerror', e => failures.push(`${name}: [js] ${e.message}`));
  try { await run(page, ctx); }
  catch (e) { failures.push(`${name}: ${e.message.split('\n')[0]}`); }
  await ctx.close();
}
const open = async (page, hash) => { await page.goto(URL_ + (hash || ''), { waitUntil: 'load' }); };
const tries = async (page, pin, n) => {
  for (let i = 0; i < n; i++) {
    await page.fill('#lock-pin-input', pin);
    await page.click('#lock-unlock-btn');
    await page.waitForFunction(() => document.getElementById('lock-error').textContent && !document.getElementById('lock-pin-input').value);
    if (i < n - 1) await page.waitForFunction(() => !document.getElementById('lock-unlock-btn').disabled);
  }
};

await Promise.all([
  scene('lock', {}, async (page, ctx) => {
    await open(page);
    await page.evaluate(() => Lock.setup('2468'));
    await page.reload();
    await page.waitForSelector('#lock-pin-input');
    ok('lock: nothing behind it can be reached', await page.evaluate(() => document.querySelector('.app').inert));
    await tries(page, '1111', 5);
    ok('lock: five wrong tries start a wait', await page.isDisabled('#lock-unlock-btn'));
    await page.reload();
    await page.waitForSelector('#lock-pin-input');
    ok('lock: a reload does not end the wait', await page.isDisabled('#lock-unlock-btn'));
    const rewind = () => page.evaluate(k => { const c = JSON.parse(localStorage.getItem(k)); c.coolUntil = 0; localStorage.setItem(k, JSON.stringify(c)); }, LOCK);
    await rewind(); await page.reload();
    await tries(page, '1111', 5);
    const left = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).coolUntil - Date.now(), LOCK);
    ok('lock: the second wait is longer', left > 12000 && left <= 20000, left);
    await rewind(); await page.reload();
    const unlock = async () => {
      await page.fill('#lock-pin-input', '2468');
      await page.click('#lock-unlock-btn');
      await page.waitForFunction(() => !document.querySelector('.lock-gate'));
    };
    await unlock();
    await page.evaluate(k => {
      const c = JSON.parse(localStorage.getItem(k)); c.lastActive = 1;
      localStorage.setItem(k, JSON.stringify(c));
      window.dispatchEvent(new StorageEvent('storage', { key: k }));
      document.dispatchEvent(new Event('visibilitychange'));
    }, LOCK);
    await page.waitForSelector('.lock-gate');
    await page.evaluate(() => { location.hash = '#/goals'; });
    await unlock();
    ok('lock: a link opened while locked shows after unlock', /Goals/.test(await page.textContent('#view h1')), await page.textContent('#view h1'));
    ok('lock: the app is reachable again', await page.evaluate(() => !document.querySelector('.app').inert));

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis || 'visible' });
      window.__vis = 'hidden'; document.dispatchEvent(new Event('visibilitychange'));
    });
    ok('lock: leaving the app covers it', !!(await page.$('#lock-cover')));
    await page.evaluate(() => { window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); });
    ok('lock: coming back in time uncovers it, unlocked', !(await page.$('#lock-cover')) && !(await page.$('.lock-gate')));

    await page.evaluate(() => { location.hash = '#/backup'; });
    await page.click('#lock-disable');
    await page.fill('#lp-old', '9999'); await page.click('#lp-off');
    await page.waitForFunction(() => document.getElementById('lp-err').textContent);
    ok('lock: turning it off needs the PIN', await page.evaluate(() => Lock.isEnabled()));
    await page.fill('#lp-old', '2468'); await page.click('#lp-off');
    await page.waitForFunction(() => !Lock.isEnabled());
  }),

  scene('lock before Face ID answers', {}, async page => {
    await page.addInitScript(k => {
      window.PublicKeyCredential = function () {};
      PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = () => new Promise(() => {});
      const c = localStorage.getItem(k);
      if (c) { const o = JSON.parse(c); o.webauthnId = 'AAAA'; localStorage.setItem(k, JSON.stringify(o)); }
    }, LOCK);
    await open(page);
    await page.evaluate(() => Lock.setup('2468'));
    await page.reload();
    ok('lock: shows at once while the phone is still answering about Face ID', !!(await page.$('#lock-pin-input')));
  }),

  scene('forgotten PIN', {}, async page => {
    await open(page);
    const backup = await page.evaluate(async () => {
      const b = JSON.stringify(Store.data); Store.resetKeepingCopy(); await Lock.setup('2468'); return b;
    });
    await page.reload();
    await page.click('#lock-forgot-btn');
    await page.setInputFiles('#lock-restore-file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
    await page.click('#lock-restore-confirm');
    await page.waitForFunction(() => !document.querySelector('.lock-gate'));
    ok('lock: a forgotten-PIN restore leaves no copy of the locked data', await page.evaluate(() => Store.preRestoreCopy() === null && !Lock.isEnabled()));
  }),

  scene('failing screen', {}, async page => {
    await open(page, '#/goals');
    await page.evaluate(() => { window.__real = Views.forecast; Views.forecast = () => { throw new Error('made to fail'); }; location.hash = '#/forecast'; });
    await page.waitForSelector('#screen-failed');
    ok('failing screen: says so instead of leaving the last one up', /made to fail/.test(await page.textContent('#view')));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#fail-backup')]);
    ok('failing screen: a backup can still be taken', /backup/.test(dl.suggestedFilename()));
    await page.evaluate(() => { Views.forecast = window.__real; });
    await page.click('#fail-retry');
    ok('failing screen: Try again opens it', !(await page.$('#screen-failed')) && /forecast/i.test(await page.textContent('#view h1')));
  }),

  scene('half-loaded app', {}, async page => {
    await open(page);
    await page.evaluate(() => Store.save());
    await page.route('**/js/store/99-export.js', r => r.abort());
    await page.reload();
    ok('half-loaded: says to reload', /didn’t finish loading/.test(await page.textContent('#screen-failed')));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#fail-backup')]);
    const copy = JSON.parse(await readFile(await dl.path(), 'utf8'));
    ok('half-loaded: the backup is the saved data', Array.isArray(copy.transactions) && copy.transactions.length > 0);
    await page.unroute('**/js/store/99-export.js');
    await page.click('#fail-retry');
    await page.waitForFunction(() => window.Store && !document.getElementById('screen-failed'));
    ok('half-loaded: Try again loads it', true);
  }),

  scene('another tab saves', {}, async (page, ctx) => {
    await open(page, '#/goals');
    const other = await ctx.newPage();
    await open(other, '#/goals');
    const rename = to => other.evaluate(n => { Store.data.goals[0].name = n; Store.save(); }, to);
    const shows = t => page.evaluate(n => document.getElementById('view').textContent.includes(n), t);
    const adopted = t => page.waitForFunction(n => Store.data.goals[0].name === n, t);
    await page.mouse.move(5, 300); await page.mouse.down();
    await rename('Renamed Once'); await adopted('Renamed Once');
    await page.waitForTimeout(800);
    ok('another tab: the screen holds still under a finger', !(await shows('Renamed Once')));
    await page.mouse.up();
    await page.waitForFunction(() => document.getElementById('view').textContent.includes('Renamed Once'));
    await page.waitForTimeout(700);
    await rename('Renamed Twice');
    await page.waitForFunction(() => document.getElementById('view').textContent.includes('Renamed Twice'));
    ok('another tab: and catches up after', true);
  }),

  scene('pull to refresh', { hasTouch: true }, async (page, ctx) => {
    await open(page);
    const pull = (dx, dy, on) => page.evaluate(([dx, dy, on]) => {
      const el = document.querySelector(on || '#view h1'), at = (x, y) => [new Touch({ identifier: 1, target: el, clientX: x, clientY: y })];
      const fire = (type, x, y) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, touches: type === 'touchend' ? [] : at(x, y), changedTouches: at(x, y) }));
      fire('touchstart', 100, 100);
      for (let i = 1; i <= 8; i++) fire('touchmove', 100 + dx * i / 8, 100 + dy * i / 8);
      fire('touchend', 100 + dx, 100 + dy);
    }, [dx, dy, on]);
    const said = () => page.textContent('#toast-root');
    await pull(0, 60); await pull(200, 40); await page.click('#menu-btn'); await pull(0, 180); await page.keyboard.press('Escape');
    ok('pull: a short pull, a sideways swipe and the menu do nothing', (await said()) === '');
    await page.evaluate(() => { document.querySelector('#view h1').textContent = 'stale'; });
    await pull(0, 180);
    await page.waitForSelector('.toast');
    ok('pull: redraws the screen', /Up to date/.test(await said()) && !/stale/.test(await page.textContent('#view h1')), await said());
    await ctx.setOffline(true);
    await page.evaluate(() => { document.getElementById('toast-root').innerHTML = ''; });
    await pull(0, 180);
    await page.waitForSelector('.toast');
    ok('pull: offline, it never says up to date', /Couldn’t check/.test(await said()), await said());
  }),

  scene('statement dates', {}, async page => {
    await open(page, '#/import');
    await page.setInputFiles('input[type=file]', { name: 's.csv', mimeType: 'text/csv',
      buffer: Buffer.from('Posted Date,Transaction Date,Description,Amount\n11/02/2026,10/31/2026,Corner Shop,12.00\n11/03/2026,11/01/2026,Corner Cafe,8.00\n') });
    await page.waitForFunction(() => /Corner Shop/.test(document.getElementById('view').innerHTML));
    ok('statement: a charge is dated the day it was bought', await page.evaluate(() => /2026-10-31/.test(document.getElementById('view').innerHTML) && !/2026-11-02/.test(document.getElementById('view').innerHTML)));
  }),

  scene('restore', {}, async page => {
    await open(page, '#/backup');
    const had = await page.evaluate(() => Store.data.transactions.length);
    const file = async edit => {
      const b = await page.evaluate(() => JSON.parse(JSON.stringify(Store.data))); edit(b);
      await page.setInputFiles('#imp-json', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) });
    };
    await file(b => { b.transactions[2] = null; });
    await page.waitForSelector('.toast');
    ok('restore: a damaged file is refused by name', /transaction 3 of/.test(await page.textContent('#toast-root')) && !(await page.$('.modal')));
    await file(b => { b.transactions = b.transactions.slice(0, 1); });
    await page.click('[data-act=yes]');
    await page.waitForSelector('#undo-restore');
    ok('restore: replaces the data', await page.evaluate(() => Store.data.transactions.length) === 1);
    await page.click('#undo-restore'); await page.click('[data-act=yes]');
    ok('restore: Undo brings it back', await page.evaluate(() => Store.data.transactions.length) === had && !(await page.$('#pre-restore')));
    await page.click('#reset-app'); await page.click('[data-act=yes]');
    ok('restore: a reset can be undone', /Undo the reset/.test(await page.textContent('#undo-restore')));
  }),

  scene('new version', { serviceWorkers: 'allow' }, async page => {
    await open(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    ok('new version: no prompt on the first install', !(await page.$('#update-go')));
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    release = '-next';
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => document.dispatchEvent(new Event('visibilitychange'))));
    await page.waitForSelector('#update-go');
    await page.click('#update-go');
    await page.waitForFunction(async () => (await caches.keys()).some(k => /-next$/.test(k)) && !document.getElementById('update-go'));
    ok('new version: Reload opens it', true);
    const before = await page.evaluate(k => localStorage.getItem(k) !== null, KEY);
    await page.evaluate(() => { location.hash = '#/backup'; window.__old = true; });
    await page.click('#repair-app');
    await page.waitForFunction(() => !window.__old);
    ok('repair: reloads and keeps the data', before && await page.evaluate(k => localStorage.getItem(k) !== null, KEY));
  }),

  scene('money boxes', {}, async page => {
    await open(page, '#/budget');
    const income = () => page.evaluate(() => Store.data.incomes[Store.data.members[0]]);
    const was = await income();
    const box = '[data-inc-idx="0"]';
    await page.fill(box, ''); await page.press(box, 'Tab');
    ok('money boxes: clearing income does not save 0', was > 0 && await income() === was, await income());
    await page.click(box, { clickCount: 3 }); await page.keyboard.type('12e'); await page.press(box, 'Tab');
    ok('money boxes: text that is not a number is not saved', await income() === was, await income());
    ok('money boxes: and says so', /isn’t a number/.test(await page.textContent('#toast-root')));
    await page.fill(box, '5100'); await page.press(box, 'Tab');
    ok('money boxes: a real amount still saves', await income() === 5100);
    await page.evaluate(() => { location.hash = '#/goals'; });
    await page.click('[data-act=edit]');
    const saved = await page.inputValue('#g-saved');
    await page.fill('#g-saved', ''); await page.click('#g-save');
    ok('money boxes: a cleared goal balance is asked for, not saved as 0', !!(await page.$('#g-saved')));
    await page.fill('#g-saved', saved); await page.click('#g-save');
    ok('money boxes: the goal then saves', !(await page.$('#g-saved')));
    await page.evaluate(() => { location.hash = '#/invest'; });
    await page.fill('#hysa-bal', '-5'); await page.press('#hysa-bal', 'Tab');
    ok('money boxes: a refused amount goes back to what is saved', +(await page.inputValue('#hysa-bal')) === await page.evaluate(() => Store.data.invest.hysa.balance));
  }),

  scene('money screens', {}, async page => {
    await open(page, '#/networth');
    /* Last month's balances, one debt with no APR, a second checking account. */
    await page.evaluate(() => {
      const S = Store, d = S.data, now = S.thisMonth(), last = S.prevMonth(now);
      d.snapshots = { [last]: d.snapshots[now] };
      const a = d.accounts.find(x => x.type === 'Loan'); a.rate = null; a.name = 'Unrated Loan';
      d.accounts.push({ id: 'second', name: 'Second Checking', kind: 'asset', type: 'Checking', owner: 'Shared', payment: 0, rate: null });
      d.snapshots[last].second = 500;
      d.transactions = [
        { id: 'old', date: last + '-05', category: 'Other', description: 'ZZMART 01', amount: 20, who: 'Shared', account: '', notes: '' },
        { id: 'cur', date: now + '-01', category: 'Other', description: 'ZZMART 02', amount: 30, who: 'Shared', account: '', notes: '' }];
      S.save(); App.render();
    });
    const rows = await page.evaluate(() => Store.data.accounts.reduce((s, a) => s + (a.kind === 'debt' ? -1 : 1) * Store.currentBalance(a.id), 0));
    const head = () => page.evaluate(() => document.querySelector('.stat-band').innerText);
    ok('net worth: the headline is the sum of the rows', (await head()).includes(await page.evaluate(n => Store.fmt$(n, 0), rows)), await head());
    ok('net worth: it says how much is estimated', /accounts estimated/.test(await page.textContent('#nw-est')));
    ok('net worth: a debt with no APR never claims an interest figure', /at least \d+ mo/.test(await page.evaluate(() => [...document.querySelectorAll('.payoff')].find(p => /Unrated/.test(p.innerText)).innerText)));
    await page.click('[data-acct="second"]');
    await page.fill('#ac-balance', '750'); await page.click('#ac-save');
    ok('account sheet: a balance that differs gets the second look', !!(await page.$('#recon-save')));
    await page.click('#recon-save');
    ok('account sheet: the balance is saved to this month', await page.evaluate(() => Store.data.snapshots[Store.thisMonth()].second) === 750);
    await open(page, '#/debt');
    ok('debt: the plan names what it can\'t know', /Unrated Loan has no APR/.test(await page.textContent('#debt-gaps')));
    await open(page, '#/calendar');
    const name = await page.evaluate(() => Store.fmtMonth(Store.monthToClose()));
    ok('calendar: closing asks for the open month', (await page.textContent('#close-run')).includes(name));
    await open(page, '#/transactions?month=' + await page.evaluate(() => Store.thisMonth()));
    await page.click('[data-tx="cur"]');
    await page.selectOption('#tx-cat', 'Groceries');
    ok('remember: it lists the earlier charge it would move', /ZZMART 01/.test(await page.textContent('#tx-refile-box')));
    await page.click('#tx-save');
    const old = () => page.evaluate(() => Store.data.transactions.find(t => t.id === 'old').category);
    ok('remember: the earlier charge moves', await old() === 'Groceries', await old());
    await page.click('.toast-action');
    ok('remember: Undo puts it back', await old() === 'Other', await old());
    await open(page, '#/import');
    await page.setInputFiles('#file-input', { name: 's.csv', mimeType: 'text/csv', buffer: Buffer.from(
      await page.evaluate(() => { const [y, m] = Store.thisMonth().split('-'); return `Date,Description,Amount\n${m}/01/${y},SHOP A,10\n${m}/01/${y},SHOP B,11\n${m}/02/${y},ZZMART 02,-30\n`; })) });
    await page.waitForSelector('#rev-commit');
    ok('import: a refund is filed with its charge', await page.evaluate(() => [...document.querySelectorAll('.rev-table tr')].find(r => r.querySelector('[data-f=description]')?.value.includes('ZZMART')).querySelector('[data-f=category]').value) === 'Groceries');
    await page.click('#rev-commit');
    await page.waitForFunction(() => Store.data.transactions.some(t => t.refundOf));
    ok('import: and linked to it', await page.evaluate(() => Store.data.transactions.find(t => t.refundOf).refundOf) === 'cur');
  }),

  scene('menu', {}, async page => {
    await open(page, '#/goals');
    ok('menu: hidden until asked for', await page.isHidden('#sidebar'));
    await page.click('#menu-btn');
    ok('menu: opens on the screen you are on', await page.evaluate(() => document.activeElement.dataset.route) === 'goals');
    ok('menu: what it covers cannot be reached', await page.evaluate(() => document.querySelector('.main-col').inert && document.getElementById('fab-add').inert));
    await page.keyboard.press('Escape');
    ok('menu: Escape closes it and returns to the button', await page.evaluate(() => document.activeElement.id === 'menu-btn' && !document.querySelector('.main-col').inert));
    await page.click('#menu-btn');
    await page.click('#sidebar [data-route=debt]');
    ok('menu: a screen opens and the menu goes away', /Debt/.test(await page.textContent('#view h1')) && !(await page.$('.app.drawer-open')));
    await page.click('#menu-btn'); await page.mouse.click(380, 400);
    ok('menu: a tap beside it closes it', !(await page.$('.app.drawer-open')));
    await page.click('#menu-btn'); await page.click('#search-btn-desktop');
    ok('menu: Search opens in its place', !!(await page.$('#gs-q')) && !(await page.$('.app.drawer-open')));
    await page.keyboard.press('Escape');
    await page.click('#menu-btn'); await page.setViewportSize({ width: 1100, height: 800 });
    await page.waitForFunction(() => !document.querySelector('.app.drawer-open'));
    ok('menu: a wide window gives the page back', await page.evaluate(() => !document.querySelector('.main-col').inert) && await page.isVisible('#sidebar') && await page.isHidden('#drawer-close') && await page.isHidden('#menu-btn'));
  }),

  scene('dashboard', {}, async page => {
    await open(page);
    await page.evaluate(() => {
      const S = Store, d = S.data;
      d.incomes = Object.fromEntries(d.members.map(m => [m, 0]));
      let ym = S.thisMonth();
      d.transactions = [];
      for (let i = 0; i < 14; i++) {
        d.transactions.push({ id: 't' + i, date: ym + '-01', category: 'Groceries', description: 'Shop ' + i, amount: 100 + i, who: 'Shared', account: '', notes: '' });
        ym = S.prevMonth(ym);
      }
      S.save(); App.render();
    });
    const top = () => page.evaluate(() => [...document.querySelectorAll('.insights-card > .insight-list [data-snooze]')].map(b => b.dataset.snooze));
    const first = await top();
    ok('needs you: at most three', first.length > 0 && first.length <= 3, first.length);
    await page.click(`[data-snooze="${first[0]}"]`);
    ok('needs you: a snoozed item leaves the list', !(await top()).includes(first[0]));
    await page.reload();
    ok('needs you: and stays off after a reload', !(await top()).includes(first[0]));
    await page.click('#needs-more summary');
    await page.click(`[data-wake="${first[0]}"]`);
    ok('needs you: Wake brings it back', (await top()).includes(first[0]));
    ok('needs you: the fold stays open', await page.evaluate(() => document.getElementById('needs-more')?.open !== false));
    await page.click(`[data-snooze="${first[0]}"]`); await page.click('.toast-action');
    ok('needs you: Undo brings it back', (await top()).includes(first[0]));
    const said = await page.textContent('#chart-pace .help');
    ok('pace: the words give both months', /\$100 spent by day \d+, against \$101 by the same day of/.test(said), said);
    ok('pace: both lines are drawn', await page.evaluate(() => document.querySelectorAll('#chart-pace path').length) === 2);
    const cols = () => page.evaluate(() => document.querySelectorAll('#chart-trend .c-hit').length);
    const counts = [await cols()];
    for (const r of ['6M', 'ALL']) { await page.click(`[data-range="${r}"]`); counts.push(await cols()); }
    ok('trend: 12 months, 6 months, all', counts.join() === '12,6,14', counts.join());
    await page.click('[data-range="YTD"]');
    const year = await page.evaluate(() => new Date().getMonth() + 1);
    ok('trend: this year', await cols() === (year < 3 ? 0 : year), await cols());
  }),

  scene('edit sheets', {}, async page => {
    await open(page, '#/budget');
    await page.click('#b-add');
    await page.fill('#b-monthly', '45.5'); await page.fill('#b-name', 'Test Line');
    await page.click('[data-seg-for="b-type"] [data-seg-val="Discretionary"]');
    ok('sheets: picking a kind swaps the options that go with it', await page.isVisible('#b-rollover-wrap') && await page.isHidden('#b-cashpay-wrap'));
    const who = await page.evaluate(() => Store.data.members[1]);
    await page.click(`[data-seg-for="b-sec"] [data-seg-val="${who}"]`);
    ok('sheets: Save is on screen without scrolling', await page.evaluate(() => document.getElementById('b-save').getBoundingClientRect().bottom <= innerHeight));
    await page.click('#b-save');
    ok('sheets: what was picked is saved', await page.evaluate(w => Store.data.budget.some(b => b.name === 'Test Line' && b.monthly === 45.5 && b.type === 'Discretionary' && b.section === w), who));
    await page.evaluate(() => { location.hash = '#/transactions'; });
    await page.click('#tx-add');
    const chip = await page.evaluate(() => { const s = Store, seen = new Set(); return [...s.data.transactions].sort((a, b) => a.date < b.date ? 1 : -1).filter(t => { const k = s.merchantKey(t.description); if (!k || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6).map(t => t.who); });
    const n = chip.findIndex(w => w !== 'Shared');
    await page.click(`[data-qf="${n}"]`);
    ok('sheets: a one-tap merchant also sets whose it is', await page.getAttribute(`[data-seg-for="tx-who"] [data-seg-val="${chip[n]}"]`, 'aria-pressed') === 'true' && await page.inputValue('#tx-who') === chip[n]);
    await page.evaluate(() => { Store.addMember('Third'); Store.addMember('Fourth'); App.render(); Views.transactions.openAdd(); });
    ok('sheets: a bigger household picks from a list', await page.evaluate(() => document.getElementById('tx-who').tagName) === 'SELECT');
  }),

  scene('export and print', { colorScheme: 'dark' }, async page => {
    await open(page, '#/backup');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exp-csv')]);
    const bytes = await readFile(await dl.path());
    ok('export: the CSV says it is UTF-8, so Excel keeps accents', bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF);
    const theme = () => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    ok('print: a dark look prints light', await theme() === 'light');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    ok('print: and comes back', await theme() === null, await theme());
    ok('messages are announced', await page.getAttribute('#toast-root', 'role') === 'status');
  })
]);

await browser.close();
server.close();

if (failures.length) {
  console.error(`\ncheck-app-shell: ${failures.length} problem(s)\n`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`check-app-shell: OK — ${checks} checks on the lock, failures, pull to refresh, tabs, statement dates, restore, updates, money boxes, money screens, menu, Dashboard, edit sheets, export and print.`);
