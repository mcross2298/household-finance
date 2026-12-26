/* Budget — system of record for recurring monthly expenses + take-home income. */
(function () {
  'use strict';
  window.Views = window.Views || {};

  Views.budget = function (root) {
    const S = Store;
    const total = S.budgetTotal();
    const p = S.budgetByPerson();
    const income = S.incomeTotal();
    const byType = { Fixed: 0, Discretionary: 0 };
    for (const b of S.data.budget) byType[b.type] = (byType[b.type] || 0) + (+b.monthly || 0);

    /* Which recurring bills have posted this month (from imported/entered
       transactions), and month-to-date actuals for discretionary lines. */
    const status = S.budgetLineStatus(S.thisMonth());
    const lineStatus = b => {
      const st = status[b.id];
      if (b.type === 'Fixed') {
        if (!st) return '';
        return st.posted
          ? `<span class="line-status posted">${UI.icon("check")} posted ${S.fmtDate(st.tx.date).replace(/, \d{4}$/, '')}</span>`
          : (b.cashPay ? '<span class="line-status pending">cash-pay — posts automatically on the due day</span>'
            : '<span class="line-status pending">not yet this month</span>');
      }
      const spent = (st && st.spent) || 0;
      const eff = S.effectiveBudget(b);
      const rolled = b.rolloverEnabled && Math.round(eff - b.monthly) !== 0;
      const over = eff > 0 && spent > eff;
      if (!spent && !rolled) return '';
      return `<span class="line-status${over ? ' over' : ''}">${S.fmt$(spent, 0)} of ${S.fmt$(eff, 0)}${rolled ? ' (rollover)' : ''} this month</span>`;
    };

    const streakBadge = b => {
      if (!S.data.streaksEnabled || b.type !== 'Discretionary') return '';
      const streak = S.underBudgetStreak(b.id);
      return streak >= 2 ? `<span class="streak-badge">${UI.icon("flame")} ${streak}mo under</span>` : '';
    };

    const section = sec => S.data.budget.filter(b => b.section === sec);
    const lineRow = b => `
      <li class="budget-row" data-id="${b.id}" role="button" tabindex="0">
        <div class="budget-main">
          <span class="budget-name">${App.esc(b.name)}${streakBadge(b)}</span>
          <span class="budget-meta">${App.esc(b.category)} · ${b.type}${b.dueDay ? ' · due day ' + b.dueDay : ''}${b.cashPay ? ' · cash-pay' : ''}${b.rolloverEnabled ? ' · rollover' : ''}${b.renewalDate ? ' · renews ' + S.fmtDate(b.renewalDate) : ''}${b.notes ? ' · ' + App.esc(b.notes) : ''}</span>
          ${lineStatus(b)}
        </div>
        <b>${S.fmt$(b.monthly, 0)}</b>
      </li>`;
    /* A flex pool's total is just the sum of its lines — moving money between
       them is a zero-sum transfer, so the "Move" control names both ends
       explicitly rather than a single +/- per line, which would be ambiguous
       once a pool has more than two lines. */
    const flexPoolBlock = fp => `
      <div class="flex-pool">
        <div class="flex-pool-head">
          <span>${UI.icon('split')}${App.esc(fp.name)} <span class="card-note">shared flex pool</span></span>
          <span>${S.fmt$(fp.pool, 0)}/mo</span>
        </div>
        <ul class="budget-list flex-pool-list">${fp.lines.map(lineRow).join('')}</ul>
        <div class="flex-move-row">
          <select class="select slim flex-from" aria-label="Move money from">${fp.lines.map(b => `<option value="${b.id}">${App.esc(b.name)}</option>`).join('')}</select>
          <span class="flex-move-arrow" aria-hidden="true">→</span>
          <select class="select slim flex-to" aria-label="Move money to">${fp.lines.map((b, i) => `<option value="${b.id}"${i === 1 ? ' selected' : ''}>${App.esc(b.name)}</option>`).join('')}</select>
          <input class="input slim num flex-amt" type="number" min="1" step="1" placeholder="$" aria-label="Amount to move">
          <button class="btn ghost slim flex-move-btn" type="button">Move</button>
        </div>
      </div>`;
    const secBlock = sec => {
      const lines = section(sec);
      const pools = S.flexGroups().filter(fp => fp.section === sec);
      const grouped = new Set(pools.flatMap(fp => fp.lines.map(b => b.id)));
      const ungrouped = lines.filter(b => !grouped.has(b.id));
      return `
      <div class="budget-sec" id="budget-sec-${sec}">
        <div class="budget-sec-head">
          <h3><span class="swatch" style="background:${Charts.whoColor(sec)}"></span>${App.esc(sec)}</h3>
          <span>${S.fmt$(lines.reduce((s, b) => s + (+b.monthly || 0), 0), 0)}/mo</span>
        </div>
        ${pools.map(flexPoolBlock).join('')}
        <ul class="budget-list">${ungrouped.map(lineRow).join('')}</ul>
      </div>`;
    };

    root.innerHTML = `
      <div class="page">
        <div class="page-head">
          <h1>Budget</h1>
          <button class="btn gold" id="b-add">${UI.icon("plus")}Add expense</button>
        </div>

        <section class="card card-navy stat-band">
          ${UI.stat('Monthly budget', S.fmt$(total, 0))}
          ${UI.stat('Annual', S.fmt$(total * 12, 0))}
          ${UI.stat('Fixed', S.fmt$(byType.Fixed, 0) + ' · ' + S.fmtPct(total ? byType.Fixed / total : 0, 0))}
          ${UI.stat('Discretionary', S.fmt$(byType.Discretionary, 0) + ' · ' + S.fmtPct(total ? byType.Discretionary / total : 0, 0))}
        </section>

        <section class="card">
          <div class="card-head"><h2>Household &amp; income</h2>
            <button class="btn ghost slim" id="m-add">${UI.icon("plus")}Add member</button></div>
          <div class="member-list">
            ${S.members().map((n, i) => `
              <div class="member-block">
                <div class="member-row" data-idx="${i}">
                  <input class="input member-name" data-idx="${i}" value="${App.esc(n)}" aria-label="Member name">
                  <label class="member-inc"><span>$</span><input class="input" type="number" min="0" step="1" data-inc-idx="${i}" value="${+S.data.incomes[n] || 0}" aria-label="${App.esc(n)} monthly take-home"></label>
                  <button class="btn danger ghost slim" data-remove-idx="${i}"${S.members().length <= 1 ? ' disabled' : ''} title="Remove ${App.esc(n)}" aria-label="Remove ${App.esc(n)}">${UI.icon('close')}</button>
                </div>
                <div class="form-grid member-paycycle">
                  ${payCycleFields(n, i)}
                </div>
              </div>`).join('')}
          </div>
          <p class="help">Combined take-home ${S.fmt$(income, 0)}/mo → surplus after budget <b class="${S.surplus() < 0 ? 'neg' : 'pos'}">${S.fmt$(S.surplus(), 0)}</b> (${S.fmtPct(S.savingsRate())} savings rate). Each member's monthly take-home feeds the surplus, forecast, and per-person split.
             Set a pay cycle too and the Calendar will show which paycheck covers which bill — optional.</p>
        </section>

        <section class="card">
          <div class="card-head"><h2>Recurring expenses</h2>
            ${p.section.Shared > 0 && S.members().length
              ? `<span class="card-note">Shared lines split evenly → ${S.members().map(n => `${App.esc(n)} ${S.fmt$(p.attributed[n], 0)}`).join(' · ')}</span>` : ''}</div>
          <label class="checkline" style="margin-bottom:10px"><input type="checkbox" id="streaks-toggle"${S.data.streaksEnabled ? ' checked' : ''}>
            ${UI.icon("flame")} Show under-budget streaks (2+ consecutive closed months)</label>
          ${secBlock('Shared')}${S.members().map(secBlock).join('')}
        </section>
      </div>`;

    root.querySelectorAll('input[data-inc-idx]').forEach(inp =>
      inp.addEventListener('change', e => {
        const n = S.members()[+inp.dataset.incIdx];
        if (n == null) return;
        const v = App.readAmount(e.target, n + '’s take-home');
        if (v !== undefined) { S.data.incomes[n] = v; S.save(); }
        App.render();
      }));
    root.querySelectorAll('select[data-pc-freq-idx]').forEach(sel =>
      sel.addEventListener('change', e => {
        const n = S.members()[+sel.dataset.pcFreqIdx];
        if (n == null) return;
        S.data.payCycles[n] = S.data.payCycles[n] || { frequency: 'biweekly', anchor: null };
        S.data.payCycles[n].frequency = e.target.value;
        S.save();
      }));
    root.querySelectorAll('input[data-pc-anchor-idx]').forEach(inp =>
      inp.addEventListener('change', e => {
        const n = S.members()[+inp.dataset.pcAnchorIdx];
        if (n == null) return;
        S.data.payCycles[n] = S.data.payCycles[n] || { frequency: 'biweekly', anchor: null };
        S.data.payCycles[n].anchor = e.target.value || null;
        S.save(); App.render();
      }));
    root.querySelectorAll('input.member-name').forEach(inp =>
      inp.addEventListener('change', e => {
        const old = S.members()[+inp.dataset.idx];
        const next = e.target.value.trim();
        if (old == null || next === old) return App.render();
        if (!S.renameMember(old, next)) {
          App.toast(next ? `“${App.esc(next)}” is already taken` : 'Name can’t be blank', 'warn');
        }
        App.render();
      }));
    root.querySelectorAll('button[data-remove-idx]').forEach(btn =>
      btn.addEventListener('click', () => {
        const n = S.members()[+btn.dataset.removeIdx];
        if (n == null) return;
        App.confirmDialog('Remove member', `Remove <b>${App.esc(n)}</b> from the household? Their budget lines, transactions, and accounts stay but become <b>Shared</b>.`, 'Remove', () => {
          S.removeMember(n); App.render(); App.toast(`Removed ${n}`);
        });
      }));
    root.querySelector('#m-add').addEventListener('click', addMemberModal);
    root.querySelector('#streaks-toggle').addEventListener('change', e => {
      S.data.streaksEnabled = e.target.checked;
      S.save(); App.render();
    });
    root.querySelector('#b-add').addEventListener('click', () => editModal(null));
    root.querySelectorAll('.budget-row').forEach(li =>
      li.addEventListener('click', () => {
        const b = S.data.budget.find(x => x.id === li.dataset.id);
        if (b) editModal(b);
      }));
    root.querySelectorAll('.flex-pool').forEach(pool => {
      pool.querySelector('.flex-move-btn').addEventListener('click', () => {
        const fromId = pool.querySelector('.flex-from').value;
        const toId = pool.querySelector('.flex-to').value;
        const amt = App.readAmount(pool.querySelector('.flex-amt'), 'Amount to move');
        if (amt === undefined) return;
        if (fromId === toId) return App.toast('Pick two different lines', 'warn');
        if (amt <= 0) return App.toast('Enter an amount to move', 'warn');
        if (!S.moveFlexAmount(fromId, toId, amt)) return App.toast('Not enough left in that line', 'warn');
        App.render();
      });
    });

    const incoming = App.routeParams();
    if (incoming.section) {
      const target = root.querySelector('#budget-sec-' + CSS.escape(incoming.section));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      App.clearRouteParams();
    }
  };

  const PAY_FREQUENCY_LABELS = { weekly: 'Weekly', biweekly: 'Biweekly', semimonthly: 'Semi-monthly', monthly: 'Monthly' };
  function payCycleFields(name, idx) {
    const pc = (Store.data.payCycles && Store.data.payCycles[name]) || { frequency: 'biweekly', anchor: null };
    return `
      <label>Pay cycle
        <select class="select" data-pc-freq-idx="${idx}">
          ${Object.keys(PAY_FREQUENCY_LABELS).map(f =>
            `<option value="${f}"${pc.frequency === f ? ' selected' : ''}>${PAY_FREQUENCY_LABELS[f]}</option>`).join('')}
        </select>
      </label>
      <label>Last (or next) payday
        <input class="input" type="date" data-pc-anchor-idx="${idx}" value="${pc.anchor || ''}">
      </label>`;
  }

  function addMemberModal() {
    const m = App.modal('Add household member', `
      <div class="form-grid">
        <label class="span2">Name<input class="input" id="m-name" placeholder="e.g. Alex" autocomplete="off"></label>
        <label class="span2">Monthly take-home ($)<input class="input" type="number" min="0" step="1" id="m-inc" value="0"></label>
      </div>
      <p class="help">You can attribute budget lines and transactions to this person, and “Shared” costs split evenly across everyone.</p>
      <div class="btn-row"><button class="btn gold" id="m-save">Add</button></div>`);
    const g = id => m.el.querySelector(id);
    g('#m-name').focus();
    g('#m-save').addEventListener('click', () => {
      const name = g('#m-name').value.trim();
      if (!name) return App.toast('Give the member a name', 'warn');
      const inc = App.readAmount(g('#m-inc'), 'Take-home', { blank: 0 });
      if (inc === undefined) return;
      const added = Store.addMember(name);
      if (!added) return App.toast('That name is taken (or reserved)', 'warn');
      Store.data.incomes[added] = inc;
      Store.save(); m.close(); App.render(); App.toast(`Added ${added}`);
    });
  }

  function editModal(b) {
    const isNew = !b;
    const v = b || { name: '', section: 'Shared', category: 'Other', type: 'Fixed', monthly: '', notes: '' };
    const m = App.modal(isNew ? 'Add budget line' : 'Edit budget line', `
      <div class="form-grid">
        <label class="span2">Expense<input class="input" id="b-name" value="${App.esc(v.name)}" placeholder="e.g. Rent"></label>
        <label>Section<select class="select" id="b-sec">${App.options(Store.WHO, v.section)}</select></label>
        <label>Category<select class="select" id="b-cat">${App.options(Store.CATEGORIES, v.category)}</select></label>
        <label>Type<select class="select" id="b-type">${App.options(Store.TYPES, v.type)}</select></label>
        <label>Monthly ($)<input class="input" type="number" step="0.01" id="b-monthly" value="${v.monthly}"></label>
        <label>Due day<select class="select" id="b-due">
          <option value="">— none —</option>
          ${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${+v.dueDay === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}
        </select></label>
        <label>Renews<input class="input" type="date" id="b-renewal" value="${v.renewalDate || ''}"></label>
        <label class="span2">Notes<input class="input" id="b-notes" value="${App.esc(v.notes)}" placeholder="e.g. policy #, provider, account #"></label>
        <label class="span2 checkline" id="b-cashpay-wrap"><input type="checkbox" id="b-cashpay"${v.cashPay ? ' checked' : ''}>
          Cash-pay — no statement line ever arrives, so post it automatically on the due day</label>
        <label class="span2 checkline" id="b-rollover-wrap"><input type="checkbox" id="b-rollover"${v.rolloverEnabled ? ' checked' : ''}>
          Roll unspent (or overspent) budget into next month</label>
        <label class="span2" id="b-flexgroup-wrap">Flex group (optional)
          <input class="input" id="b-flexgroup" list="b-flexgroup-list" value="${App.esc(v.flexGroup || '')}" placeholder="e.g. Everyday — share a pool with other Discretionary lines">
          <datalist id="b-flexgroup-list"></datalist>
        </label>
      </div>
      <div class="btn-row">
        <button class="btn gold" id="b-save">${isNew ? 'Add' : 'Save'}</button>
        ${isNew ? '' : '<button class="btn danger ghost" id="b-del">Delete</button>'}
      </div>`);
    const g = id => m.el.querySelector(id);
    const syncTypeToggles = () => {
      const type = g('#b-type').value;
      g('#b-cashpay-wrap').style.display = type === 'Fixed' ? '' : 'none';
      g('#b-rollover-wrap').style.display = type === 'Discretionary' ? '' : 'none';
      g('#b-flexgroup-wrap').style.display = type === 'Discretionary' ? '' : 'none';
    };
    const refreshFlexList = () => {
      g('#b-flexgroup-list').innerHTML = Store.flexGroupNames(g('#b-sec').value)
        .map(n => `<option value="${App.esc(n)}">`).join('');
    };
    g('#b-type').addEventListener('change', syncTypeToggles);
    g('#b-sec').addEventListener('change', refreshFlexList);
    syncTypeToggles();
    refreshFlexList();
    g('#b-save').addEventListener('click', () => {
      const name = g('#b-name').value.trim();
      if (!name) return App.toast('Name the expense', 'warn');
      const monthly = App.readAmount(g('#b-monthly'), 'Monthly amount');
      if (monthly === undefined) return;
      const type = g('#b-type').value;
      const next = {
        id: isNew ? Store.uid() : b.id, name,
        section: g('#b-sec').value, category: g('#b-cat').value,
        type, monthly: Math.round(monthly * 100) / 100,
        dueDay: g('#b-due').value ? +g('#b-due').value : null,
        renewalDate: g('#b-renewal').value || null,
        cashPay: type === 'Fixed' && g('#b-cashpay').checked,
        rolloverEnabled: type === 'Discretionary' && g('#b-rollover').checked,
        flexGroup: type === 'Discretionary' ? (g('#b-flexgroup').value.trim() || null) : null,
        notes: g('#b-notes').value.trim()
      };
      if (isNew) Store.data.budget.push(next); else Object.assign(b, next);
      Store.save(); m.close(); App.render(); App.toast('Saved');
    });
    if (!isNew) g('#b-del').addEventListener('click', () => {
      App.confirmDialog('Delete budget line', `Remove “${App.esc(b.name)}” (${Store.fmt$(b.monthly, 0)}/mo)?`, 'Delete', () => {
        Store.data.budget = Store.data.budget.filter(x => x.id !== b.id);
        Store.save(); m.close(); App.render(); App.toast('Deleted');
      });
    });
  }

  // Exposed so the command palette (and any other app-wide entry point) can
  // open this same form from any screen, same pattern as transactions.js.
  Views.budget.openAdd = function () { editModal(null); };
})();
