/* Service-worker precache gate (roadmap X-I1 / H-I1). sw.js's SHELL array is
   hand-maintained and drifts silently — it once precached a deleted
   `js/store.js` and a nonexistent `js/views/plan.js` while omitting every
   real js/store/*.js file, ui.js, features.js, tour.js and summary.js.
   Offline then "works" only by runtime-cache luck, or fails outright as a
   blank screen with no error (the install handler's fetch failures are
   swallowed). This must be a static check, not a runtime one — the bug is
   invisible until a user goes offline before the runtime cache has a chance
   to backfill it.

   Checks:
   - every same-origin <script src> / stylesheet / manifest / icon link in
     index.html is precached by sw.js's SHELL array.
   - every SHELL entry (besides the './' shell root) resolves to a real file
     on disk.
   - with SW_BASE set (a git ref, e.g. origin/main on a pull request): if any
     precached file changed since that ref, CACHE in sw.js changed too. The
     fetch handler is cache-first and only drops a cache when CACHE is
     renamed, so a shell change without a bump never reaches an installed
     app. */
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];

const html = await readFile(resolve(ROOT, 'index.html'), 'utf8');
const swSrc = await readFile(resolve(ROOT, 'sw.js'), 'utf8');

const required = new Set();
for (const m of html.matchAll(/<script[^>]+src="([^"]+)"/g)) required.add(m[1]);
for (const m of html.matchAll(/<link[^>]+rel="(?:stylesheet|manifest|icon|apple-touch-icon)"[^>]+href="([^"]+)"/g)) {
  required.add(m[1]);
}
for (const m of html.matchAll(/<link[^>]+href="([^"]+)"[^>]+rel="(?:stylesheet|manifest|icon|apple-touch-icon)"/g)) {
  required.add(m[1]);
}

const shellMatch = swSrc.match(/const SHELL\s*=\s*\[([\s\S]*?)\];/);
if (!shellMatch) {
  console.error('Could not find "const SHELL = [...]" in sw.js');
  process.exit(1);
}
const shell = [...shellMatch[1].matchAll(/'([^']*)'/g)].map(x => x[1]);
const shellNormalized = new Set(shell.map(s => s.replace(/^\.\//, '')));

for (const req of required) {
  if (!shellNormalized.has(req)) {
    errors.push(`index.html references "${req}" but sw.js's SHELL does not precache it`);
  }
}

for (const entry of shell) {
  if (entry === './') continue;
  const rel = entry.replace(/^\.\//, '');
  if (!existsSync(resolve(ROOT, rel))) {
    errors.push(`sw.js's SHELL precaches "${entry}" but that file does not exist on disk`);
  }
}

const base = process.env.SW_BASE;
if (base) {
  const git = args => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  const changed = new Set(git(['diff', '--name-only', git(['merge-base', base, 'HEAD']).trim()]).split('\n').filter(Boolean));
  const shellFiles = shell.map(e => (e === './' ? 'index.html' : e.replace(/^\.\//, '')));
  const touched = shellFiles.filter(f => changed.has(f));
  const cacheOf = src => (src.match(/const CACHE\s*=\s*'([^']+)'/) || [])[1];
  let baseSw = '';
  try { baseSw = git(['show', `${base}:sw.js`]); } catch { /* sw.js new on this branch */ }
  const num = c => { const m = /v(\d+)$/.exec(c || ''); return m ? +m[1] : null; };
  const was = cacheOf(baseSw), now = cacheOf(swSrc);
  const list = `${touched.slice(0, 5).join(', ')}${touched.length > 5 ? ', …' : ''}`;
  if (touched.length && was === now) {
    errors.push(`${touched.length} precached file(s) changed since ${base} (${list}) but CACHE in sw.js is still '${now}' — raise it past ${base}'s, or installed apps keep the old copies` +
      (process.env.GITHUB_EVENT_NAME === 'push' ? '. On main this usually means two PRs took the same number: open a PR that raises it once more' : ''));
  } else if (touched.length && num(was) != null && num(now) != null && num(now) <= num(was)) {
    errors.push(`CACHE went from '${was}' on ${base} to '${now}' here: it has to rise, or a phone holding the higher name keeps its old copies`);
  }
}

if (errors.length) {
  console.error(`Service-worker shell drift found (${errors.length}):\n`);
  errors.forEach(e => console.error('  - ' + e));
  process.exit(1);
}
console.log(`sw.js SHELL matches index.html — ${shell.length} entries, all resolve.`);
