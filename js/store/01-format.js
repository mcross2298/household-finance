/* ---- formatting — money/date/percent, month helpers ---- */
'use strict';

  /* ---------- formatting ---------- */
  const fmt$ = (n, dec) => {
    if (n == null || isNaN(n)) return '—';
    const d = dec == null ? (Math.abs(n) >= 1000 ? 0 : 2) : dec;
    // The sign is read after rounding: 0.30 - 0.10 - 0.20 lands a hair below
    // zero and used to print −$0.00.
    const shown = Math.round(Math.abs(n) * Math.pow(10, d));
    return (n < 0 && shown > 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US',
      { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const fmtPct = (x, dec) => (x == null || isNaN(x)) ? '—'
    : (x * 100).toFixed(dec == null ? 1 : dec) + '%';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso) {
    if (!iso) return '—';
    const [y, m, d] = iso.split('-').map(Number);
    return MONTHS[m - 1] + ' ' + d + ', ' + y;
  }
  function fmtMonth(ym) {
    const [y, m] = ym.split('-').map(Number);
    return MONTHS[m - 1] + ' ' + y;
  }
  function usDate(iso) { // exported CSV wants MM/DD/YYYY
    const [y, m, d] = iso.split('-');
    return m + '/' + d + '/' + y;
  }
  function isoFromUs(s) {
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
    if (!m) return null;
    let y = +m[3]; if (y < 100) y += 2000;
    const iso = y + '-' + String(+m[1]).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0');
    return realDay(iso) ? iso : null;
  }
  /* A day the calendar has: "13/09/2026" and Feb 30 are neither. */
  function realDay(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= new Date(+m[1], +m[2], 0).getDate();
  }
  /* A calendar date as the household reads it, from the device's own clock.
     toISOString() is UTC: from the evening in the Americas it is already
     tomorrow, so every "today" and "this month" taken from it ran ahead. */
  function localIso(d = new Date()) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  /* The household's own day for a stored timestamp. */
  function localDay(at) {
    const s = String(at || ''), d = new Date(s);
    return s.length <= 10 || isNaN(d) ? s.slice(0, 10) : localIso(d);
  }
  const thisMonth = () => localIso().slice(0, 7);
  /* Adds `months` calendar months to `date`, clamping to the target month's
     last valid day instead of overflowing into the month after it — the
     naive `d.setMonth(d.getMonth() + n)` rolls Jan 31 + 1 month into early
     March (Feb has no 31st, so JS spills the extra days forward), not the
     Feb 28/29 a calendar would show. Used everywhere a projected/payoff date
     is computed from "N months from now". */
  function addMonths(date, months) {
    const d = new Date(date);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    const daysInTarget = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, daysInTarget));
    return d;
  }

