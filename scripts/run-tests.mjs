/* Headless runner for tests.html — the automated gate the app never had.
   Serves the repo over a throwaway local HTTP server (localStorage needs a
   real origin, not file://), opens tests.html in headless Chromium, waits for
   the assertions to finish, and exits non-zero if any failed or the run
   crashed. No build step for the app itself — this is CI-only tooling.

   Run:  npm i -D playwright && npx playwright install --with-deps chromium
         node scripts/run-tests.mjs

   The suite runs three times: once on the machine's own clock and zone (UTC in
   CI), then in the household's zone with the clock pinned to an evening —
   after 7pm Eastern, when UTC is already tomorrow. A date taken from UTC
   instead of the device's calendar fails only in that second pass, which
   is how that bug class went unnoticed while CI ran in UTC alone.
   The third pass pins Jan 28 of next year. A test that leans on today's
   date fails there first, before the calendar gets it.
   EVENING_AT can pin a different instant (an ISO string with an offset). */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, normalize } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json'
};

const server = createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
    const file = join(ROOT, rel === '/' ? 'index.html' : rel);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    const ext = file.slice(file.lastIndexOf('.'));
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});

const port = await new Promise(r => server.listen(0, () => r(server.address().port)));
const base = `http://127.0.0.1:${port}`;

const EVENING_AT = process.env.EVENING_AT || (() => {
  const d = new Date(); d.setUTCHours(1, 30, 0, 0); // 8:30pm EST / 9:30pm EDT the evening before
  return d.toISOString();
})();
const AHEAD_AT = `${new Date().getUTCFullYear() + 1}-01-28T17:00:00.000Z`;
const PASSES = [
  { label: 'machine clock', contextOptions: {} },
  { label: `America/New_York, ${EVENING_AT}`, contextOptions: { timezoneId: 'America/New_York' }, clock: EVENING_AT },
  { label: `America/New_York, ${AHEAD_AT}`, contextOptions: { timezoneId: 'America/New_York' }, clock: AHEAD_AT }
];

const SUITE_MS = 180000;

async function runPass(browser, pass) {
  const context = await browser.newContext(pass.contextOptions);
  try {
    const page = await context.newPage();
    if (pass.clock) await page.clock.install({ time: new Date(pass.clock) });
    const consoleErrors = [];
    page.on('pageerror', e => consoleErrors.push(String(e)));
    // The suite runs synchronously while the page loads, so "load" waits for
    // all of it, hence a budget of its own over Playwright's 30s default.
    await page.goto(`${base}/tests.html`, { waitUntil: 'load', timeout: SUITE_MS });
    if (pass.clock) await page.clock.runFor(1000);
    // The suite is synchronous but wait for the summary to leave "running…".
    await page.waitForFunction(
      () => { const el = document.getElementById('summary'); return el && !/running/i.test(el.textContent); },
      { timeout: SUITE_MS }
    );
    const summary = (await page.textContent('#summary'))?.trim() || '';
    const failed = await page.$$eval('#out li.fail', els => els.map(e => e.textContent.trim()));
    const passed = await page.$$eval('#out li.pass', els => els.length);

    console.log(`\n[${pass.label}] ${summary}\n(${passed} passed, ${failed.length} failed)`);
    if (failed.length) { console.log('\nFailures:'); failed.forEach(f => console.log('  ' + f)); }
    if (consoleErrors.length) { console.log('\nPage errors:'); consoleErrors.forEach(e => console.log('  ' + e)); }
    return !failed.length && !consoleErrors.length && /passed/i.test(summary);
  } finally {
    await context.close();
  }
}

let code = 1;
const browser = await chromium.launch();
try {
  let ok = true;
  for (const pass of PASSES) ok = (await runPass(browser, pass)) && ok;
  code = ok ? 0 : 1;
} catch (err) {
  console.error('Test runner error:', err.message);
  code = 1;
} finally {
  await browser.close();
  server.close();
}
process.exit(code);
