/* Shared view kit — the small markup helpers every screen was declaring for
   itself. `stat` alone existed in seven view files with three mutually
   incompatible signatures, which is how the same "this figure is bad" state
   ended up expressed two different ways with a CSS rule for each. Same move
   the store layer already made: one definition, many callers. */
(function () {
  'use strict';

  const tone = t => (t ? ' ' + t : '');

  /* Figure in a navy stat band. `t` is '', 'gold' or 'bad' and always lands on
     the wrapper — never on .stat-value, which was calendar.js's variant. */
  const stat = (label, value, t) =>
    `<div class="stat${tone(t)}"><div class="stat-label">${label}</div><div class="stat-value">${value}</div></div>`;

  /* Hero KPI. With `href` the whole tile becomes a drill-down target. `raw`,
     when given, is the unformatted figure — it opts the tile into the
     count-up on route entry, which is why it's a number and not the already
     formatted `value`. */
  const kpi = (label, value, sub, t, href, raw) => {
    const tag = href ? 'a' : 'div';
    return `<${tag} class="kpi${tone(t)}${href ? ' kpi-link' : ''}"${href ? ` href="${href}"` : ''}>
      <div class="kpi-label">${label}</div>
      <div class="kpi-value"${raw == null ? '' : ` data-countup="${raw}"`}>${value}</div>
      <div class="kpi-sub">${sub}</div>
    </${tag}>`;
  };

  /* Signed money delta. Spending more than the basis is bad, so positive is
     the negative tone — the inversion is deliberate, not a slip. */
  const delta = v => v === 0
    ? '<span class="muted">—</span>'
    : `<span class="${v > 0 ? 'neg' : 'pos'}">${v > 0 ? '+' : '−'}${Store.fmt$(Math.abs(v), 0)}</span>`;

  /* Label/value row inside a scenario card (House Plan, Debt Payoff). */
  const scRow = (label, value, cls) =>
    `<div class="sc-row${cls ? ' ' + cls : ''}"><span>${label}</span><b>${value}</b></div>`;

  /* Every empty state says what's missing and what to do about it. */
  const empty = (message, action) =>
    `<p class="empty">${message}${action ? ' ' + action : ''}</p>`;

  const miniGoals = (goals, limit) =>
    goals.slice(0, limit || 4).map(g => {
      const m = Store.goalMeta(g);
      return `<a class="mini-goal" href="#/goals">
        <div class="mini-goal-bar"><div style="width:${(m.pct * 100).toFixed(1)}%"></div></div>
        <div class="mini-goal-row">
          <span>${App.esc(g.name)}</span>
          <b>${Store.fmt$(g.saved, 0)} / ${Store.fmt$(g.target, 0)}</b>
        </div>
      </a>`;
    }).join('');

  const ALL_CLEAR = "Nothing needs your attention right now — everything's on track.";

  /* `withActions` is what the Dashboard passes to get the "Mark reviewed"
     button; the Executive Summary renders the same feed read-only. The two
     had drifted apart as separate copies. */
  const insightList = (insights, withActions) => {
    if (!insights.length) {
      return `<div class="insight-item tone-good"><span class="insight-dot" aria-hidden="true"></span>
        <span class="insight-text">${ALL_CLEAR}</span></div>`;
    }
    return `<ul class="insight-list">
      ${insights.map(i => `<li class="insight-item tone-${i.tone}${withActions && i.key ? ' has-snooze' : ''}">
        <a class="insight-row" href="${i.href}">
          <span class="insight-dot" aria-hidden="true"></span>
          <span class="insight-text">${App.esc(i.text)}</span>
          <span class="insight-arrow" aria-hidden="true">›</span>
        </a>
        ${withActions && i.key ? `<button class="icon-btn insight-snooze" data-snooze="${App.esc(i.key)}" aria-label="Snooze for 30 days: ${App.esc(i.text)}" title="Snooze for 30 days">${icon('clock')}</button>` : ''}
        ${withActions && i.reviewKey ? `<button class="btn ghost sm insight-action" data-review="${App.esc(i.reviewKey)}">Mark reviewed</button>` : ''}
      </li>`).join('')}
    </ul>`;
  };

  /* Buttons and status text used two dozen distinct emoji/symbol codepoints
     while a stroke icon set sat next to them covering nav only. One family. */
  const icon = name => (window.Icons && Icons[name]) || '';

  /* Where this household's data actually lives right now, for the footer the
     Executive Summary signs off with. Today that is always "on-device only":
     this repo ships no window.Cloud and no window.Sync, so the first branch
     is the only one reachable and the rendered sentence is unchanged.

     It is a function rather than a constant because the sentence is a claim
     about storage, and a claim about storage should be computed from
     storage. Cross-Household- shipped the identical line as a hardcoded
     string, then added cloud backups and device sync underneath it; the
     string kept printing "on-device only" into reports people hand to
     lenders. Anyone adding sync here (see SUPABASE.md's drafted direction)
     changes what this returns rather than having to remember that a footer
     three files away was quietly asserting otherwise. */
  function dataResidency() {
    const signedIn = !!(window.Cloud && Cloud.isSignedIn());
    if (!signedIn) return 'data lives on-device only';
    if (window.Sync && Sync.isEnabled()) return 'data lives on this device and syncs to your household\u2019s cloud';
    return 'data lives on this device, with backups in your household\u2019s cloud';
  }

  /* The edit-sheet kit: every sheet that changes data is laid out the same
     way. The figure comes first and large, a choice of two or three is a row
     of buttons, small headings group the rest, and Save is pinned to the
     sheet's foot (.sheet-foot). `choice` keeps a hidden input under the id a
     select would have, so reading .value and 'change' listeners work either
     way; a longer list stays a select. Set one from code with setChoice. */
  const sheetK = text => `<span class="sheet-k">${text}</span>`;
  function choice(id, label, list, picked) {
    if (list.length > 3) return `<label>${label}<select class="select" id="${id}">${App.options(list, picked)}</select></label>`;
    return `<div>${sheetK(label)}<div class="sheet-seg" role="group" aria-label="${label}" data-seg-for="${id}">
        ${list.map(v => `<button type="button" class="btn ghost sm" data-seg-val="${App.esc(v)}" aria-pressed="${v === picked}">${App.esc(v)}</button>`).join('')}
      </div><input type="hidden" id="${id}" value="${App.esc(picked)}"></div>`;
  }
  function setChoice(root, id, val) {
    root.querySelector('#' + id).value = val;
    root.querySelectorAll(`[data-seg-for="${id}"] [data-seg-val]`).forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.segVal === val)));
  }
  function wireChoices(root) {
    root.querySelectorAll('[data-seg-for]').forEach(group => group.addEventListener('click', e => {
      const b = e.target.closest('[data-seg-val]');
      if (!b) return;
      const id = group.dataset.segFor;
      setChoice(root, id, b.dataset.segVal);
      root.querySelector('#' + id).dispatchEvent(new Event('change', { bubbles: true }));
    }));
  }
  /* A number box, so App.readAmount still tells a slip from a blank. */
  const amountField = (id, label, value, o) => {
    o = o || {};
    if (value && value % 1) value = (+value).toFixed(2);
    return `<label class="sheet-amt" for="${id}">${sheetK(label)}
        <span class="sheet-amt-row"><span class="sheet-cur" aria-hidden="true">$</span><input class="sheet-amt-in" id="${id}" type="number" step="0.01" inputmode="decimal" autocomplete="off" value="${App.esc(value)}" placeholder="${App.esc(o.placeholder == null ? '0.00' : o.placeholder)}"${o.disabled ? ' disabled' : ''}>${o.per ? `<span class="sheet-per">${o.per}</span>` : ''}</span>
      </label>`;
  };
  const sheetFoot = (saveId, saveLabel, extra) =>
    `<div class="btn-row sheet-foot"><button class="btn gold" id="${saveId}">${saveLabel}</button>${extra || ''}</div>`;

  window.UI = { sheetK, choice, setChoice, wireChoices, amountField, sheetFoot, stat, kpi, delta, scRow, empty, miniGoals, insightList, icon, dataResidency };
})();
