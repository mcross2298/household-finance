/* App lock — an optional PIN/biometric gate so the app can sit on a shared
   phone without showing real balances to whoever picks it up. This is a UI
   gate, not encryption: data in localStorage is unchanged either way. Forgetting
   the PIN is never a silent bypass — the only way back in is restoring a JSON
   backup, which is why the config lives in its own key, untouched by
   Store.reset()/Store.replace()/Store.startFresh(). */
(function () {
  'use strict';

  const KEY = 'householdFinance.lock';
  const APP_NAME = 'Household Finance';
  const DEFAULT_TIMEOUT_MIN = 5;
  const IDLE_CHECK_MS = 15000;
  const ACTIVITY_THROTTLE_MS = 20000;
  const MAX_ATTEMPTS = 5;
  const ATTEMPT_COOLDOWN_MS = 10000;
  const MAX_COOLDOWN_MS = 60 * 60e3;

  function blank() {
    return { enabled: false, salt: null, hash: null, webauthnId: null, timeoutMin: DEFAULT_TIMEOUT_MIN, lastActive: null };
  }
  let cfg, inMemoryOnly = false;
  try { cfg = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch (e) { console.warn('Could not read app-lock config (private mode, corrupted key, or storage error) — starting unlocked.', e); cfg = blank(); }
  function saveCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); inMemoryOnly = false; } catch (e) { inMemoryOnly = true; console.warn('Could not save app-lock config (private mode, quota, or storage error) — lock still works this session.', e); } }

  /* Two tabs share this key. Each reads it again before writing, or a tab
     left open wrote its old PIN back over a new one, and turned a lock that
     was switched off on again. */
  function fresh() {
    if (inMemoryOnly) return;
    try { cfg = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch (e) { /* keep what this tab holds */ }
  }

  async function sha256Hex(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function randomHex(bytes) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return [...arr].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function isEnabled() { return !!cfg.enabled; }
  async function setup(pin) {
    const salt = randomHex(16), hash = await sha256Hex(salt + pin);
    fresh();
    cfg.salt = salt;
    cfg.hash = hash;
    cfg.enabled = true;
    cfg.lastActive = Date.now();
    unlockedNow = true;
    saveCfg();
  }
  function disable() { fresh(); cfg = Object.assign(blank(), { timeoutMin: getTimeoutMin() }); saveCfg(); unlockedNow = false; }
  async function verifyPin(pin) {
    if (!cfg.hash) return false;
    return (await sha256Hex(cfg.salt + pin)) === cfg.hash;
  }
  /* One try at the PIN, on the lock screen or in Settings. Wrong tries and
     the wait are kept in the lock's own key: in memory, a
     reload reset them and a 4-digit PIN could be walked by reloading. Each
     lockout doubles the wait. */
  async function attempt(pin) {
    fresh();
    if (coolLeft() > 0) return false;
    const ok = await verifyPin(pin);
    fresh();
    if (ok) { cfg.failed = 0; cfg.lockouts = 0; cfg.coolUntil = 0; saveCfg(); return true; }
    cfg.failed = (cfg.failed || 0) + 1;
    if (cfg.failed >= MAX_ATTEMPTS) {
      cfg.lockouts = (cfg.lockouts || 0) + 1;
      cfg.failed = 0;
      cfg.coolUntil = Date.now() + Math.min(ATTEMPT_COOLDOWN_MS * Math.pow(2, cfg.lockouts - 1), MAX_COOLDOWN_MS);
    }
    saveCfg();
    return false;
  }
  function coolLeft() { return Math.max(0, (cfg.coolUntil || 0) - Date.now()); }
  function waitText() {
    const secs = Math.ceil(coolLeft() / 1000);
    return !secs ? '' : 'Too many attempts — try again in ' + (secs >= 120 ? Math.ceil(secs / 60) + ' minutes.' : secs + ' seconds.');
  }
  async function changePin(oldPin, newPin) {
    if (!(await attempt(oldPin))) return false;
    await setup(newPin);
    return true;
  }
  function getTimeoutMin() { return cfg.timeoutMin || DEFAULT_TIMEOUT_MIN; }
  function setTimeoutMin(min) { fresh(); cfg.timeoutMin = +min || DEFAULT_TIMEOUT_MIN; saveCfg(); }

  /* ---------- session / idle state ----------
     Deliberately in-memory only (not sessionStorage, which survives a reload
     by spec): every fresh script load — reload or reopen — starts locked, so
     "opening the app always asks" holds regardless of how the tab/process
     boundary behaves on a given platform. cfg.lastActive still persists to
     localStorage so the idle-timeout re-lock survives a backgrounding that
     doesn't unload the page. */
  let unlockedNow = false;
  function markUnlocked() {
    fresh();
    unlockedNow = true;
    cfg.lastActive = Date.now();
    saveCfg();
  }
  function markLocked() { unlockedNow = false; }
  function idleExpired() {
    if (!cfg.lastActive) return true;
    return (Date.now() - cfg.lastActive) > getTimeoutMin() * 60000;
  }
  function isLocked() {
    if (!isEnabled()) return false;
    return !unlockedNow || idleExpired();
  }
  let lastTouch = 0;
  function touchActivity() {
    if (!isEnabled() || !unlockedNow) return;
    const now = Date.now();
    if (now - lastTouch < ACTIVITY_THROTTLE_MS) return;
    lastTouch = now;
    fresh();
    if (!isEnabled()) return;
    cfg.lastActive = now;
    saveCfg();
  }
  /* The time is up but the check that puts the lock on hasn't come round: a
     tap locks the app instead of starting the clock again, and doesn't reach
     what it was aimed at. */
  function onActivity(e) {
    if (isEnabled() && unlockedNow && idleExpired()) {
      if (e.type === 'click' || e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); }
      markLocked();
      showGate(() => {});
      return;
    }
    touchActivity();
  }

  /* ---------- WebAuthn (Face ID / Touch ID / Windows Hello) ---------- */
  function webauthnSupported() { return !!(window.PublicKeyCredential && navigator.credentials); }
  async function webauthnAvailable() {
    if (!webauthnSupported()) return false;
    try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
    catch (e) { return false; }
  }
  function hasBiometric() { return !!cfg.webauthnId; }
  async function registerBiometric() {
    const cred = await navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: APP_NAME },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'device-owner', displayName: 'Device owner' },
        pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
        timeout: 60000
      }
    });
    if (!cred) throw new Error('No credential created');
    fresh();
    cfg.webauthnId = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
    saveCfg();
  }
  function removeBiometric() { fresh(); cfg.webauthnId = null; saveCfg(); }
  async function verifyBiometric() {
    if (!cfg.webauthnId) return false;
    const idBytes = Uint8Array.from(atob(cfg.webauthnId), c => c.charCodeAt(0));
    try {
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [{ id: idBytes, type: 'public-key' }],
          userVerification: 'required', timeout: 60000
        }
      });
      return !!assertion;
    } catch (e) { return false; }
  }

  /* ---------- gate UI ---------- */
  const esc = s => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function renderPinView(root, opts) {
    const canBio = hasBiometric();
    root.innerHTML = `
      <div class="lock-gate" role="dialog" aria-modal="true" aria-label="App lock">
        <div class="lock-card" id="lock-card">
          <div class="lock-title">${esc(APP_NAME)} is locked</div>
          <div class="lock-sub">Enter your PIN to continue.</div>
          <form id="lock-pin-form" autocomplete="off">
            <label for="lock-pin-input" class="sr-only">PIN</label>
            <input class="input lock-pin" id="lock-pin-input" type="password" inputmode="numeric"
              pattern="[0-9]*" minlength="4" maxlength="8" placeholder="••••" autofocus
              aria-label="PIN">
            <div class="lock-error" id="lock-error" role="alert"></div>
            <div class="lock-actions">
              <button class="btn gold" type="submit" id="lock-unlock-btn">Unlock</button>
              ${canBio ? '<button class="btn ghost" type="button" id="lock-bio-btn">Use Face ID / Touch ID</button>' : ''}
            </div>
          </form>
          <div class="lock-forgot"><button type="button" id="lock-forgot-btn">Forgot PIN?</button></div>
        </div>
      </div>`;

    const card = root.querySelector('#lock-card');
    const form = root.querySelector('#lock-pin-form');
    const input = root.querySelector('#lock-pin-input');
    const err = root.querySelector('#lock-error');
    const bioBtn = root.querySelector('#lock-bio-btn');
    const unlockBtn = root.querySelector('#lock-unlock-btn');
    input.focus();
    let cooling = false;
    function waitOut() {
      if (!form.isConnected) return;
      const left = coolLeft();
      cooling = left > 0;
      unlockBtn.disabled = cooling;
      err.textContent = waitText();
      if (cooling) setTimeout(waitOut, Math.min(left, 1000));
    }
    if (coolLeft() > 0) waitOut();

    async function tryUnlock(pin) {
      if (await attempt(pin)) { opts.onUnlock(); return; }
      input.value = '';
      input.focus();
      if (!card.classList.contains('shake')) {
        card.classList.add('shake');
        setTimeout(() => card.classList.remove('shake'), 350);
      }
      if (coolLeft() > 0) waitOut();
      else err.textContent = 'Wrong PIN.';
    }

    form.addEventListener('submit', e => {
      e.preventDefault();
      if (cooling) return;
      const pin = input.value.trim();
      if (pin.length < 4) { err.textContent = 'PIN must be at least 4 digits.'; return; }
      tryUnlock(pin);
    });
    if (bioBtn) bioBtn.addEventListener('click', async () => {
      bioBtn.disabled = true;
      const ok = await verifyBiometric();
      bioBtn.disabled = false;
      if (ok) opts.onUnlock(); else err.textContent = "Couldn't verify — try your PIN.";
    });
    root.querySelector('#lock-forgot-btn').addEventListener('click', () => renderForgotView(root, opts));

    /* The PIN is there at once; Face ID joins once the phone says it can,
       with one automatic prompt, as native apps do. It falls through to the
       PIN silently if dismissed. */
    if (canBio) webauthnAvailable().then(ready => {
      if (!form.isConnected) return;
      if (!ready) { bioBtn.hidden = true; return; }
      setTimeout(async () => { if (form.isConnected && await verifyBiometric()) opts.onUnlock(); }, 250);
    });
  }

  function renderForgotView(root, opts) {
    root.innerHTML = `
      <div class="lock-gate">
        <div class="lock-card">
          <div class="lock-title">Restore from backup</div>
          <div class="lock-sub">There's no way around a forgotten PIN — that's the point. Choosing a
            backup file replaces everything on this device with what's in it, and turns the lock off
            so you can set a new PIN. Nothing that was on this device can be brought back
            afterward.</div>
          <div class="lock-actions">
            <label class="btn ghost file-btn">Choose backup file
              <input type="file" id="lock-restore-file" accept=".json,application/json" hidden>
            </label>
            <button class="btn ghost" type="button" id="lock-forgot-cancel">Back to PIN</button>
          </div>
          <div class="lock-error" id="lock-restore-error" role="alert"></div>
        </div>
      </div>`;
    root.querySelector('#lock-forgot-cancel').addEventListener('click', () => renderPinView(root, opts));
    const errEl = root.querySelector('#lock-restore-error');
    root.querySelector('#lock-restore-file').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        let next;
        try { next = JSON.parse(String(reader.result)); }
        catch (err) { errEl.textContent = 'Not a valid backup file.'; return; }
        const why = Store.checkBackup(next);
        if (why) { errEl.textContent = `That backup can't be restored: ${why}. Nothing was changed.`; return; }
        renderConfirmRestoreView(root, opts, next);
      };
      reader.readAsText(f);
      e.target.value = '';
    });
  }

  function renderConfirmRestoreView(root, opts, next) {
    root.innerHTML = `
      <div class="lock-gate">
        <div class="lock-card">
          <div class="lock-title">Replace everything on this device?</div>
          <div class="lock-sub">${next.transactions.length} transactions, last updated
            ${next.lastUpdated ? new Date(next.lastUpdated).toLocaleDateString() : 'unknown'}.
            Anything entered on this device since your last backup will be lost, and this can't be
            undone: any copy kept from an earlier restore or reset is deleted too. The app lock
            turns off — you can set a new PIN from Export &amp; Backup once you're in.</div>
          <div class="lock-actions">
            <button class="btn danger" type="button" id="lock-restore-confirm">Restore and unlock</button>
            <button class="btn ghost" type="button" id="lock-restore-cancel">Cancel</button>
          </div>
        </div>
      </div>`;
    root.querySelector('#lock-restore-cancel').addEventListener('click', () => renderForgotView(root, opts));
    root.querySelector('#lock-restore-confirm').addEventListener('click', () => {
      try { Store.replace(next); }
      catch (e) {
        renderForgotView(root, opts);
        root.querySelector('#lock-restore-error').textContent = "That backup couldn't be restored. Your data is unchanged.";
        return;
      }
      /* The copy an earlier restore or reset kept is the locked data itself,
         one Undo away from whoever restored a file here. */
      try { Store.discardPreRestore(); Store.discardCorrupt(); } catch (e) { /* no copies here */ }
      disable();
      opts.onUnlock();
    });
  }

  /* What the lock hides is out of reach, not only out of sight: no Tab, no
     screen reader, and nothing in print but the lock. */
  let backTo = null;
  function sealApp(on) {
    if (on) backTo = document.activeElement;
    for (const el of document.body.children) {
      if (el.id === 'lock-root' || el.tagName === 'SCRIPT') continue;
      if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    }
    document.body.classList.toggle('app-locked', on);
    document.body.style.overflow = on ? 'hidden' : '';
    if (!on && backTo && backTo.isConnected && backTo.focus) backTo.focus({ preventScroll: true });
  }
  const gateRoot = () => document.getElementById('lock-root');
  const gateUp = () => !!(gateRoot() && gateRoot().firstChild);
  let openGate = null;
  /* Up before anything else runs. It used to wait for the phone to answer
     about Face ID, so balances showed meanwhile, and a second call in that
     gap replaced the one that starts the app: the PIN then opened a blank
     screen. */
  function showGate(onUnlock) {
    markLocked(); // or the first tap on the PIN screen counts as the one that found the time was up
    if (gateUp()) return;
    let root = gateRoot();
    if (!root) {
      root = document.createElement('div');
      root.id = 'lock-root';
      document.body.appendChild(root);
    }
    sealApp(true);
    const open = openGate = () => {
      if (openGate !== open) return;
      openGate = null;
      root.innerHTML = '';
      sealApp(false);
      markUnlocked();
      onUnlock();
      // The resume gate's own callback is empty; a route that changed
      // behind the lock (a tapped reminder) is the router's to render.
      document.dispatchEvent(new Event('lock:unlocked'));
    };
    renderPinView(root, { onUnlock: open });
  }

  /* Leaving the app covers it, so coming back never starts on the figures,
     nor, where the phone allows it, does its picture in the app switcher. */
  function cover(on) {
    let el = document.getElementById('lock-cover');
    if (!on) { if (el) el.remove(); return; }
    if (el || !isEnabled() || gateUp()) return;
    el = document.createElement('div');
    el.id = 'lock-cover';
    el.className = 'lock-cover';
    el.textContent = APP_NAME;
    document.body.appendChild(el);
  }

  /* ---------- boot-time + mid-session guard ---------- */
  let watching = false;
  function armWatch() {
    if (watching) return;
    watching = true;
    setInterval(() => {
      if (isEnabled() && unlockedNow && idleExpired()) {
        markLocked();
        showGate(() => {});
      }
    }, IDLE_CHECK_MS);
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      if (isLocked()) showGate(() => {});
      cover(false);
    };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cover(true); else back(); });
    window.addEventListener('pageshow', back);
    window.addEventListener('focus', back);
    // Another tab changed the PIN, or turned the lock on or off.
    window.addEventListener('storage', e => {
      if (e.key !== KEY && e.key !== null) return;
      fresh();
      if (!isEnabled() && openGate) openGate();
    });
    // Escape would close a sheet behind the lock, with what was typed in it,
    // and a shortcut would open one there.
    window.addEventListener('keydown', e => {
      if (!gateUp()) return;
      const typed = /^\d$/.test(e.key) || ['Backspace', 'Enter', 'Tab'].includes(e.key) || (e.target.closest && e.target.closest('.lock-gate'));
      if (e.key === 'Escape' || e.ctrlKey || e.metaKey || e.altKey || !typed) e.stopImmediatePropagation();
    }, true);
    ['click', 'keydown'].forEach(evt => document.addEventListener(evt, onActivity, true));
    ['touchstart', 'scroll'].forEach(evt => document.addEventListener(evt, onActivity, { passive: true }));
  }
  function guard(onUnlock) {
    armWatch();
    if (isLocked()) {
      showGate(onUnlock);
    } else {
      markUnlocked();
      onUnlock();
    }
  }

  window.Lock = {
    isEnabled, setup, disable, verifyPin, attempt, waitText, changePin, verifyBiometric,
    getTimeoutMin, setTimeoutMin,
    webauthnSupported, webauthnAvailable, hasBiometric, registerBiometric, removeBiometric,
    guard, isLocked
  };
})();
