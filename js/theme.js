/* Household Finance — light/dark toggle. Defaults to the OS preference; an explicit
   choice (stored in localStorage) overrides it in either direction. The attribute
   itself is set as early as possible by an inline snippet in index.html <head> so
   there's no flash of the wrong theme before this file loads. */
(function () {
  'use strict';
  const KEY = 'householdFinance.theme';
  const mq = window.matchMedia('(prefers-color-scheme: dark)');

  function effective() {
    const t = document.documentElement.getAttribute('data-theme');
    if (t === 'dark' || t === 'light') return t;
    return mq.matches ? 'dark' : 'light';
  }
  function applyIcon() {
    const isDark = effective() === 'dark';
    document.querySelectorAll('.theme-toggle').forEach(btn => {
      btn.innerHTML = window.Icons ? Icons[isDark ? 'sun' : 'moon'] : '';
      btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    });
    // Standalone's status bar / task-switcher chrome reads this meta, not
    // data-theme — without it the bar stays pinned to the light navy even
    // after the rest of the app goes dark.
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--navy-deep').trim();
  }
  function toggle() {
    const next = effective() === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(KEY, next); } catch (e) { /* private mode etc — theme just won't persist */ }
    applyIcon();
  }

  // Paper is white, so a dark look prints in its light colors.
  let beforePrint = null;
  window.addEventListener('beforeprint', () => {
    beforePrint = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', 'light');
  });
  window.addEventListener('afterprint', () => {
    if (beforePrint) document.documentElement.setAttribute('data-theme', beforePrint);
    else document.documentElement.removeAttribute('data-theme');
  });

  document.querySelectorAll('.theme-toggle').forEach(btn => btn.addEventListener('click', toggle));
  mq.addEventListener('change', applyIcon);
  applyIcon();
})();
