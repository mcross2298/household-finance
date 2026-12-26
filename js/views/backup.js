/* Export & Backup — CSV spreadsheet export and full JSON backup/restore. */
(function () {
  'use strict';
  window.Views = window.Views || {};

  Views.backup = function (root) {
    const S = Store;
    const n = S.data.transactions.length;
    const stamp = () => Store.localIso();
    const issues = S.integrityCheck();
    const pre = S.preRestoreCopy();
    const did = pre && ({ reset: ['The app was reset', 'Undo the reset'], fresh: ['You started fresh', 'Undo starting fresh'] }[pre.why]
      || ['A backup was restored', 'Undo the restore']);
    const keepOrDownload = apply => {
      const before = JSON.stringify(S.data, null, 2);
      const kept = apply();
      if (!kept) App.download('household-finance-before-restore-' + stamp() + '.json', before, 'application/json');
      return kept ? '' : '. This device had no room to keep the old data, so it was downloaded instead';
    };
    const persisted = S.storagePersisted();

    root.innerHTML = `
      <div class="page">
        <div class="page-head"><h1>Export &amp; Backup</h1></div>

        <section class="card">
          <div class="card-head"><h2>Spreadsheet export (CSV)</h2><span class="card-note">${n} transactions</span></div>
          <p class="help">Exports <b>Date, Category, Description, Amount, Who, Account, Notes</b> —
             a fixed column order you can open in Excel, Google Sheets, or Numbers, or wire into
             your own analysis workbook.</p>
          <div class="btn-row">
            <button class="btn gold" id="exp-csv">${UI.icon("download")}Export transactions CSV</button>
          </div>
        </section>

        <section class="card">
          <div class="card-head"><h2>Full backup (JSON)</h2></div>
          <p class="help">Everything — budget, income, transactions, goals, house plan, investments
             — in one file. This is also the device-to-device handoff: export here, then
             restore on another phone or computer to move your data across.</p>
          <div class="btn-row">
            <button class="btn" id="exp-json">${UI.icon("download")}Download backup</button>
            <label class="btn ghost file-btn">${UI.icon("upload")}Restore from backup
              <input type="file" id="imp-json" accept=".json,application/json" hidden>
            </label>
          </div>
          ${pre ? `
            <div class="callout" id="pre-restore">${did[0]} ${App.esc(new Date(pre.ts).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}. The data from before it (${pre.transactions} transactions) is kept on this device until you discard it or replace everything again.
              <div class="btn-row"><button class="btn sm" id="undo-restore">${did[1]}</button>
              <button class="btn ghost sm" id="pre-dl">Download it</button>
              <button class="btn ghost sm" id="pre-del">Discard it</button></div>
            </div>` : ''}
        </section>

        <section class="card">
          <div class="card-head"><h2>Privacy &amp; Lock</h2>
            <span class="card-note">${Lock.isEnabled() ? 'on · auto-lock ' + Lock.getTimeoutMin() + ' min' : 'off'}</span></div>
          <p class="help">A PIN (and Face ID/Touch ID, where this phone supports it) between whoever
             picks up this phone and your balances. It's a lock on the door, not encryption — data in
             this browser is unchanged either way. <b>There is no bypass for a forgotten PIN</b> — the
             only way back in is restoring a JSON backup, so keep one current.</p>
          <div id="lock-status-body"></div>
        </section>

        <section class="card">
          <div class="card-head"><h2>About this data</h2></div>
          <p class="help">Data lives only in this browser (localStorage) — nothing is sent anywhere.
             That means: back up before clearing browser data, and export a backup any time
             you've entered something you'd hate to retype.
             ${persisted === true ? ' This browser has granted persistent storage, so it also won\'t be silently cleared to free up space.' : ''}
             ${persisted === false ? ' This browser has not granted persistent storage, so it could in theory be cleared automatically under disk pressure — separately from, and in addition to, someone deliberately clearing browsing data.' : ''}
             Last updated <b>${new Date(S.data.lastUpdated).toLocaleString()}</b>.</p>
        </section>

        <section class="card">
          <div class="card-head"><h2>Data health</h2></div>
          ${issues.length
            ? `<ul class="health-list">${issues.map(i => `<li>${UI.icon('alert')} ${App.esc(i)}</li>`).join('')}</ul>
               <p class="help">Fix these where they live (Transactions, Budget, Goals) — the app never rewrites your data on its own.</p>`
            : '<p class="help">No issues found — dates, amounts, categories and Who values all check out.</p>'}
          ${S.corruptBackupPreserved() ? `
            <div class="callout warn">A corrupted copy of your data was found and set aside instead of deleted.
              <div class="btn-row"><button class="btn sm" id="corrupt-dl">Download it</button>
              <button class="btn ghost sm" id="corrupt-del">Discard it</button></div>
            </div>` : ''}
        </section>

        <section class="card">
          <div class="card-head"><h2>Repair app</h2></div>
          <p class="help">If the app looks broken or won't update, this downloads its code again. Your data stays as it is.</p>
          <div class="btn-row"><button class="btn ghost" id="repair-app">Repair app</button></div>
        </section>

        <section class="card danger-zone">
          <div class="card-head"><h2>Danger zone</h2></div>
          <p class="help">New here? <b>Start fresh</b> clears the demo household so you can enter your
             own. Changed your mind? <b>Reset to demo data</b> brings the sample household back.</p>
          <div class="btn-row">
            <button class="btn gold" id="start-fresh">${UI.icon("sparkle")}Start fresh (clear demo data)</button>
            <button class="btn danger ghost" id="reset-app">Reset to demo data</button>
          </div>
        </section>
      </div>`;

    root.querySelector('#exp-csv').addEventListener('click', () => {
      App.exportTransactionsCSV();
      App.render();
    });
    root.querySelector('#exp-json').addEventListener('click', () => {
      App.downloadBackup();
    });
    root.querySelector('#repair-app').addEventListener('click', App.repair);
    if (pre) {
      root.querySelector('#undo-restore').addEventListener('click', () => {
        App.confirmDialog(did[1],
          `Put back the data from before it (${pre.transactions} transactions)? Anything entered since is replaced.`,
          'Undo', () => {
            try { S.undoRestore(); } catch (err) { return App.toast("The kept copy couldn't be put back. Download it instead", 'warn'); }
            App.render(); App.toast('Your earlier data is back');
          });
      });
      root.querySelector('#pre-dl').addEventListener('click', () =>
        App.download('household-finance-before-restore-' + stamp() + '.json', S.preRestoreRaw(), 'application/json'));
      root.querySelector('#pre-del').addEventListener('click', () => {
        App.confirmDialog('Discard the kept copy', 'Delete the earlier data for good? Undo will no longer be possible.', 'Discard', () => {
          S.discardPreRestore(); App.render(); App.toast('Discarded');
        });
      });
    }
    const cdl = root.querySelector('#corrupt-dl');
    if (cdl) cdl.addEventListener('click', () => {
      App.download('household-finance-corrupt-' + stamp() + '.json', S.corruptRaw() || '', 'application/json');
    });
    const cdel = root.querySelector('#corrupt-del');
    if (cdel) cdel.addEventListener('click', () => {
      App.confirmDialog('Discard corrupted copy', 'Delete the preserved corrupted copy for good?', 'Discard', () => {
        S.discardCorrupt(); App.render(); App.toast('Discarded');
      });
    });
    root.querySelector('#imp-json').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        let next;
        try { next = JSON.parse(String(reader.result)); }
        catch (err) { return App.toast('Not a valid backup file', 'warn'); }
        const why = S.checkBackup(next);
        if (why) return App.toast(`That backup can't be restored: ${why}. Nothing was changed.`, 'warn');
        App.confirmDialog('Restore backup',
          `Replace everything on this device with the backup (${next.transactions.length} transactions, last updated ${next.lastUpdated ? new Date(next.lastUpdated).toLocaleDateString() : 'unknown'})?`,
          'Restore', () => {
            let note;
            try { note = keepOrDownload(() => S.restoreBackup(next)); } catch (err) { return App.toast(err.message, 'warn'); }
            App.render(); App.toast('Backup restored' + note);
          });
      };
      reader.readAsText(f);
      e.target.value = '';
    });
    root.querySelector('#start-fresh').addEventListener('click', () => {
      App.confirmDialog('Start fresh',
        'This clears the demo household — budget, transactions, goals, accounts, everything — and leaves you a blank slate with one member to rename. You can undo this from Export & Backup until you discard the copy it keeps.',
        'Start fresh', () => { const note = keepOrDownload(S.startFreshKeepingCopy); App.render(); App.go('budget'); App.toast('Cleared — add your household on the Budget screen' + note); });
    });
    root.querySelector('#reset-app').addEventListener('click', () => {
      App.confirmDialog('Reset to demo data',
        'This wipes all data on this device and reloads the sample demo household. You can undo this here until you discard the copy it keeps.',
        'Reset', () => { const note = keepOrDownload(S.resetKeepingCopy); App.render(); App.toast('Reset to demo data' + note); });
    });

    renderLockStatus(root.querySelector('#lock-status-body'));
  };

  function pinModalMarkup(fields) {
    return fields.map(f => `
      <label>${f.label}
        <input class="input" id="${f.id}" type="password" inputmode="numeric"
          pattern="[0-9]*" minlength="4" maxlength="8" autocomplete="off">
      </label>`).join('') + '<div class="lock-error" id="lp-err" role="alert"></div>';
  }

  function openSetupPinModal() {
    const m = App.modal('Turn on app lock', `
      <p class="help">Choose a 4–8 digit PIN. You'll need it (or Face ID/Touch ID, if enabled below)
         whenever the app has been closed or idle a few minutes.</p>
      ${pinModalMarkup([{ label: 'New PIN', id: 'lp-new' }, { label: 'Confirm PIN', id: 'lp-confirm' }])}
      <div class="btn-row"><button class="btn gold" id="lp-save">Turn on</button></div>`);
    m.el.querySelector('#lp-save').addEventListener('click', async () => {
      const a = m.el.querySelector('#lp-new').value.trim();
      const b = m.el.querySelector('#lp-confirm').value.trim();
      const err = m.el.querySelector('#lp-err');
      if (!/^\d{4,8}$/.test(a)) { err.textContent = 'PIN must be 4–8 digits.'; return; }
      if (a !== b) { err.textContent = "PINs don't match."; return; }
      await Lock.setup(a);
      m.close(); App.render(); App.toast('App lock turned on');
    });
  }

  function openChangePinModal() {
    const m = App.modal('Change PIN', `
      ${pinModalMarkup([{ label: 'Current PIN', id: 'lp-old' }, { label: 'New PIN', id: 'lp-new' }, { label: 'Confirm new PIN', id: 'lp-confirm' }])}
      <div class="btn-row"><button class="btn gold" id="lp-save">Save</button></div>`);
    m.el.querySelector('#lp-save').addEventListener('click', async () => {
      const old = m.el.querySelector('#lp-old').value.trim();
      const a = m.el.querySelector('#lp-new').value.trim();
      const b = m.el.querySelector('#lp-confirm').value.trim();
      const err = m.el.querySelector('#lp-err');
      if (!/^\d{4,8}$/.test(a)) { err.textContent = 'New PIN must be 4–8 digits.'; return; }
      if (a !== b) { err.textContent = "PINs don't match."; return; }
      const ok = await Lock.changePin(old, a);
      if (!ok) { err.textContent = Lock.waitText() || 'Current PIN is wrong.'; return; }
      m.close(); App.toast('PIN changed');
    });
  }

  function openDisableLockModal() {
    const m = App.modal('Turn off app lock', `
      <p class="help">The app will open unlocked from now on.</p>
      ${pinModalMarkup([{ label: 'Current PIN', id: 'lp-old' }])}
      <div class="btn-row"><button class="btn danger" id="lp-off">Turn off</button></div>`);
    m.el.querySelector('#lp-off').addEventListener('click', async () => {
      if (!(await Lock.attempt(m.el.querySelector('#lp-old').value.trim()))) {
        m.el.querySelector('#lp-err').textContent = Lock.waitText() || 'That PIN is wrong.';
        return;
      }
      Lock.disable(); m.close(); App.render(); App.toast('App lock turned off');
    });
  }

  function renderLockStatus(slot) {
    if (!slot) return;
    if (!Lock.isEnabled()) {
      slot.innerHTML = `<div class="btn-row"><button class="btn gold" id="lock-enable">${UI.icon("lock")}Turn on app lock</button></div>`;
      slot.querySelector('#lock-enable').addEventListener('click', openSetupPinModal);
      return;
    }
    const min = Lock.getTimeoutMin();
    slot.innerHTML = `
      <div class="form-grid">
        <label>Auto-lock after
          <select class="select" id="lock-timeout">
            ${[1, 5, 15, 30].map(v => `<option value="${v}"${v === min ? ' selected' : ''}>${v} minute${v === 1 ? '' : 's'}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="btn-row">
        <button class="btn ghost" id="lock-change-pin">Change PIN</button>
        <button class="btn danger ghost" id="lock-disable">Turn off app lock</button>
      </div>
      <div id="lock-bio-slot" class="btn-row"></div>`;
    slot.querySelector('#lock-timeout').addEventListener('change', e => {
      Lock.setTimeoutMin(e.target.value);
      App.toast('Auto-lock updated');
    });
    slot.querySelector('#lock-change-pin').addEventListener('click', openChangePinModal);
    slot.querySelector('#lock-disable').addEventListener('click', openDisableLockModal);
    Lock.webauthnAvailable().then(avail => {
      const bioSlot = slot.querySelector('#lock-bio-slot');
      if (!bioSlot || !avail) return;
      if (Lock.hasBiometric()) {
        bioSlot.innerHTML = `<button class="btn ghost sm" id="lock-bio-off">Turn off Face ID / Touch ID</button>`;
        bioSlot.querySelector('#lock-bio-off').addEventListener('click', () => {
          App.confirmDialog('Turn off Face ID / Touch ID', 'PIN-only from now on.', 'Turn off', () => {
            Lock.removeBiometric(); App.toast('Biometric unlock turned off'); App.render();
          });
        });
      } else {
        bioSlot.innerHTML = `<button class="btn ghost sm" id="lock-bio-on">Also allow Face ID / Touch ID</button>`;
        bioSlot.querySelector('#lock-bio-on').addEventListener('click', async () => {
          try { await Lock.registerBiometric(); App.toast('Face ID / Touch ID enabled'); App.render(); }
          catch (e) { App.toast('Could not enable — try again', 'warn'); }
        });
      }
    });
  }
})();
