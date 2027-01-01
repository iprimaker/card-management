// Optional UI enhancements start only after the base application is wired.
window.CARD_BOOT_READY = false;
// Ownership viewing mode is a UI safeguard, not an authorization boundary.
window.CARD_OWNERSHIP_MODE ||= (() => {
  const key = "card-album-ownership-mode";
  let mode = "edit";
  try { if (localStorage.getItem(key) === "view") mode = "view"; } catch {}
  document.body?.classList.toggle("ownership-readonly", mode === "view");
  return Object.freeze({
    editing: () => mode === "edit",
    toggle() {
      mode = mode === "edit" ? "view" : "edit";
      try { localStorage.setItem(key, mode); } catch {}
      document.body?.classList.toggle("ownership-readonly", mode === "view");
      return mode;
    }
  });
})();
window.CARD_QUANTITY_OPERATION = {
  createID() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    let millis = Date.now();
    for (let i = 5; i >= 0; i--) {
      bytes[i] = millis % 256;
      millis = Math.floor(millis / 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x70;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16),
      hex.slice(16, 20), hex.slice(20)].join("-");
  },
  async send(client, name, args, user, id, current) {
    const parameters = { ...args, p_expected_user: user, p_operation_id: id };
    window.CARD_QUANTITY_RECOVERY?.start(user, id);
    const canCheck = () => current() && navigator.onLine !== false;
    const isTransient = (error) => !error?.status || error.status === 408 ||
      error.status >= 500 || ["40001", "57014", "55P03"].includes(error?.code);
    const waitForConnection = () =>
      new Promise(resolve => setTimeout(resolve, 350 + Math.random() * 300));
    const lookupStatus = async () => {
      const result = await client.rpc("card_quantity_operation_status_v24", {
        p_expected_user: user, p_operation_id: id,
      });
      if (result.error) throw { ...result.error, status: result.status };
      if (!["saved", "not_found", "expired"].includes(result.data?.state) ||
          result.data.state === "saved" && result.data.result == null)
        throw { message: "保存結果を確認できませんでした", status: 0 };
      return result.data;
    };
    const confirm = async () => {
      let last;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!canCheck()) throw last || { message: "通信の復旧後に保存結果を確認してください", status: 0 };
        if (attempt) await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
        if (!canCheck()) throw last || { message: "ログイン状態が変わりました", status: 0 };
        try { return await lookupStatus(); }
        catch (error) { last = error; if (!isTransient(error)) throw error; }
      }
      throw last;
    };
    const send = async () => {
      const result = await client.rpc(name, parameters);
      if (result.error) throw { ...result.error, status: result.status };
      window.CARD_QUANTITY_RECOVERY?.done(user, id);
      window.CARD_DIAGNOSTICS?.quantityOutcome(id, "saved");
      return result;
    };
    try {
      return await send();
    } catch (error) {
      if (error?.code === "CARD_CATALOG_NOT_FOUND")
        window.CARD_DIAGNOSTICS?.quantityOutcome(id, "not_saved");
      if (!isTransient(error)) { window.CARD_QUANTITY_RECOVERY?.done(user, id); throw error; }
      if (!canCheck()) throw { ...error, quantityUnconfirmed: true };
      try {
        const operation = await confirm();
        if (!current()) throw error;
        if (operation.state === "saved") {
          window.CARD_QUANTITY_RECOVERY?.done(user, id);
          window.CARD_DIAGNOSTICS?.quantityOutcome(id, "saved");
          return { data: operation.result, error: null, status: 200, quantityReplayed: true };
        }
        if (operation.state !== "not_found")
          throw { code: "CARD_QUANTITY_OPERATION_EXPIRED", message: "操作の確認期限が過ぎました。現在の所持数を確認してください。", status: 409 };
        await waitForConnection();
        if (!canCheck()) throw error;
        try {
          return { ...await send(), quantityReplayed: true };
        } catch (sendError) {
          if (!isTransient(sendError) || !canCheck()) throw sendError;
          const final = await confirm();
          if (!current() || final.state !== "saved") throw sendError;
          window.CARD_QUANTITY_RECOVERY?.done(user, id);
          window.CARD_DIAGNOSTICS?.quantityOutcome(id, "saved");
          return { data: final.result, error: null, status: 200, quantityReplayed: true };
        }
      } catch (retryError) {
        throw { ...retryError, message: retryError?.message, quantityUnconfirmed: true };
      }
    } finally {
      window.CARD_QUANTITY_RECOVERY?.release(user, id);
    }
  },
};
// Only operation IDs and timestamps are retained locally. Recovery performs reads, never a replayed write.
window.CARD_QUANTITY_RECOVERY = (() => {
  const prefix = 'card-album:pending-quantity:v1:', memory = new Map(), active = new Map();
  const maxAge = 7 * 86400000, batchLimit = 12;
  const cursors = new Map();
  let provider, installed = false, flight = null, timer, retriesLeft = 0;
  const scope = user => prefix + (window.CARD_DB?.key || 'main') + ':' + user;
  const validID = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '');
  // Independent entries prevent concurrent tabs from overwriting a shared journal.
  const entryPrefix = key => key + ':operation:';
  const entryKey = (key, id) => entryPrefix(key) + id;
  const validRow = r => r && validID(r.id) && Number.isFinite(r.at) && Date.now()-r.at >= 0 && Date.now()-r.at < maxAge;
  function legacy(key) {
    const merged = new Map();
    for (const r of memory.get(key) || []) if (validRow(r)) merged.set(r.id,r);
    try {
      const rows=JSON.parse(sessionStorage.getItem(key)||'[]');
      if (Array.isArray(rows)) for (const r of rows) if (validRow(r)) merged.set(r.id,r);
    } catch {}
    return [...merged.values()];
  }
  function fallback(key, rows) {
    memory.set(key,rows);
    try { if (rows.length) sessionStorage.setItem(key,JSON.stringify(rows)); else sessionStorage.removeItem(key); } catch {}
  }
  function read(key) {
    const merged=new Map(), remaining=[];
    for (const r of legacy(key)) {
      merged.set(r.id,r);
      try {
        if (localStorage.getItem(entryKey(key,r.id))===null)
          localStorage.setItem(entryKey(key,r.id),JSON.stringify(r));
      } catch { remaining.push(r); }
    }
    fallback(key,remaining);
    try {
      const keys=[];
      for (let i=0;i<localStorage.length;i++) {
        const k=localStorage.key(i); if (k?.startsWith(entryPrefix(key))) keys.push(k);
      }
      for (const k of keys) {
        try {
          const r=JSON.parse(localStorage.getItem(k));
          if (validRow(r) && k===entryKey(key,r.id)) merged.set(r.id,r);
          else if (r && Number.isFinite(r.at) && Date.now()-r.at>=maxAge) localStorage.removeItem(k);
        } catch {}
      }
    } catch {}
    return [...merged.values()].sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  }
  function addEntry(key,row) {
    try { localStorage.setItem(entryKey(key,row.id),JSON.stringify(row)); return; } catch {}
    fallback(key,[...legacy(key).filter(r=>r.id!==row.id),row]);
  }
  function remove(key,id) {
    fallback(key,legacy(key).filter(r=>r.id!==id));
    try { localStorage.removeItem(entryKey(key,id)); } catch {}
  }
  function kick() { retriesLeft = 2; schedule(); }
  function schedule(delay = 3000) {
    clearTimeout(timer);
    if (!provider || document.hidden || navigator.onLine === false) return;
    const context = provider();
    if (!context?.allowed() || !read(scope(context.user)).some(r => !active.has(r.id))) return;
    timer = setTimeout(() => { timer = null; void reconcile(); }, delay);
  }
  async function reconcile() {
    if (flight) { flight.again = true; return flight.promise; }
    const context = provider?.();
    if (!context?.allowed() || document.hidden || navigator.onLine === false) return;
    const {client, user} = context, key = scope(user);
    const pending = read(key).filter(r => !active.has(r.id));
    if (!pending.length) { cursors.delete(key); return; }
    const cursor = cursors.get(key);
    const index = cursor ? pending.findIndex(r => r.id === cursor) : -1;
    const offset = index < 0 ? 0 : (index + 1) % pending.length;
    const rows = [...pending.slice(offset), ...pending.slice(0, offset)].slice(0, batchLimit);
    const job = {again:false, promise:null}; flight = job;
    job.promise = (async () => {
      const results = [];
      for (const row of rows) {
        if (!context.allowed() || key !== scope(user) || document.hidden || navigator.onLine === false) break;
        cursors.set(key, row.id);
        try {
          const result = await window.CARD_READ_RETRY(
            () => client.rpc('card_quantity_operation_status_v24', {p_expected_user:user, p_operation_id:row.id}),
            () => context.allowed() && key === scope(user) && !document.hidden,
          );
          if (!context.allowed() || key !== scope(user)) break;
          // Stop an entire journal batch on authentication failure. Retain every ID.
          if (result?.status === 401 || result?.error?.card_auth_invalid ||
              result?.error?.code === "42501") {
            retriesLeft = 0;
            break;
          }
          if (result?.error) continue;
          const state = result?.data?.state;
          // not_found can race a request still committing. Keep its ID; never automatically resend it.
          if (!['saved', 'expired'].includes(state) || state === 'saved' && result.data.result == null) continue;
          remove(key, row.id);
          window.CARD_DIAGNOSTICS?.quantityOutcome(row.id, state === 'saved' ? 'saved' : 'unconfirmed');
          results.push({id:row.id, state});
        } catch { /* Leave the journal intact until a later reconnect/return. */ }
      }
      if (results.length && context.allowed() && key === scope(user))
        document.dispatchEvent(new CustomEvent('card-album-quantity-reconciled', {detail:{userId:user, database:window.CARD_DB?.key || 'main', results}}));
    })().finally(() => {
      if (flight === job) flight = null;
      if (job.again) schedule();
      else if (context.allowed() && key === scope(user) && read(key).some(r => !active.has(r.id)) && retriesLeft > 0) {
        retriesLeft--; schedule(retriesLeft === 1 ? 10000 : 30000);
      }
    });
    return job.promise;
  }
  return Object.freeze({
    start(user, id) {
      if (!user || !validID(id)) return;
      const key = scope(user);
      addEntry(key, {id, at:Date.now()}); active.set(id, key);
    },
    done(user, id) { if (user) remove(active.get(id) || scope(user), id); },
    release(user, id) { active.delete(id); kick(); },
    bind(getContext) {
      provider = getContext;
      if (!installed) {
        installed = true;
        window.addEventListener('online', kick);
        window.addEventListener('storage', event => {
          const c=provider?.();
          if (!c?.allowed() || !event.key?.startsWith(entryPrefix(scope(c.user)))) return;
          if (event.newValue === null) document.dispatchEvent(new CustomEvent('card-album-quantity-reconciled',{detail:{userId:c.user,database:window.CARD_DB?.key || 'main',results:[]}}));
          kick();
        });
        document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(timer); timer = null; } else kick(); });
        window.addEventListener('pagehide', () => { clearTimeout(timer); timer = null; });
        window.addEventListener('pageshow', kick);
        document.addEventListener('card-album-session-changed', kick);
      }
      kick();
    },
    reconcile,
    busy() { const c=provider?.(); return active.size > 0 || !!(c?.allowed() && read(scope(c.user)).length); },
    pending(user, id) { return !!user && validID(id) && (active.has(id) || read(scope(user)).some(row => row.id === id)); },
  });
})();
window.CARD_MODAL_QUANTITY = (() => {
  let active;
  function cancel() { active?.(); }
  function edit(node, adapter) {
    if (!node?.closest('dialog[open]') || !window.CARD_OWNERSHIP_MODE.editing() || !adapter.valid()) return;
    cancel();
    const before = adapter.read(), identity = adapter.identity();
    if (!Number.isInteger(before)) return;
    const input = document.createElement('input');
    input.type = 'text'; input.inputMode = 'numeric'; input.pattern = '[0-9]*';
    input.value = String(before);
    input.setAttribute('aria-label', '所持枚数を入力');
    input.style.cssText = 'width:7ch;max-width:100%;box-sizing:border-box;font:inherit;font-size:16px;text-align:center;color:inherit;background:transparent;border:1px solid currentColor;border-radius:8px;padding:3px;';
    let ended = false;
    function finish(save) {
      if (ended) return;
      if (save && (!/^[0-9]+$/.test(input.value) || !Number.isSafeInteger(Number(input.value)) || Number(input.value) > adapter.max)) {
        input.setCustomValidity('0〜' + adapter.max + 'の整数を入力してください');
        input.reportValidity(); return;
      }
      ended = true; active = null;
      const value = Number(input.value);
      const current = !document.hidden && node.contains(input) && node.closest('dialog[open]') &&
        window.CARD_OWNERSHIP_MODE.editing() && adapter.identity() === identity &&
        adapter.valid() && adapter.read() === before;
      if (node.contains(input)) node.textContent = adapter.identity() === identity ? adapter.read() + '枚' : '';
      if (save && current && value !== before) adapter.save(value);
    }
    active = () => finish(false);
    input.oninput = () => input.setCustomValidity('');
    input.onkeydown = event => {
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation(); finish(event.key === 'Enter');
      }
    };
    input.onblur = () => {
      if (/^[0-9]+$/.test(input.value) && Number(input.value) <= adapter.max) finish(true);
      else finish(false);
    };
    node.replaceChildren(input); input.focus(); input.select();
  }
  function bind(node, adapter) {
    node.tabIndex = 0; node.setAttribute('role', 'button');
    node.setAttribute('aria-label', '所持枚数を入力'); node.title = 'タップして枚数を入力';
    node.style.cursor = 'pointer';
    node.onclick = event => { if (event.target === node) edit(node, adapter); };
    node.onkeydown = event => { if (event.target === node && ['Enter', ' '].includes(event.key)) { event.preventDefault(); edit(node, adapter); } };
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });
  document.addEventListener('card-album-session-changed', cancel);
  window.addEventListener('pagehide', cancel);
  return Object.freeze({ edit, bind, cancel });
})();
window.CARD_LIST_QUANTITY = (n, busy) => {
  const shown = Math.min(n, 9999), owned = n > 0;
  return `<div class="ownership-button list-quantity-controls${owned ? '' : ' is-unowned'}" role="group" aria-label="所持数" tabindex="-1"><span class="list-quantity-size-reference" aria-hidden="true">持ってない ＋</span><button type="button" class="list-quantity-register" data-list-delta="1" aria-pressed="false" aria-hidden="${owned}"${busy || owned ? ' disabled' : ''}><span>持ってない</span><span class="ownership-edit-mark"> ＋</span></button><div class="list-quantity-inner" aria-hidden="${!owned}"><button type="button" data-list-delta="-1" aria-label="1枚減らす"${busy || !owned ? ' disabled' : ''}>−</button><output data-digits="${String(shown).length}" aria-live="polite" aria-atomic="true" aria-label="所持数 ${shown}${n > 9999 ? '（表示上限）' : ''}"><span data-quantity-value>${shown}</span></output><button type="button" data-list-delta="1" aria-label="1枚増やす"${busy || !owned || n >= 1000000 ? ' disabled' : ''}>＋</button></div></div>`;
};
window.CARD_LIST_QUANTITY.sync = (slot, count, busy) => {
  const root = slot.querySelector('.list-quantity-controls');
  if (!root) { slot.innerHTML = window.CARD_LIST_QUANTITY(count, busy); return; }
  const output = root.querySelector('output'), current = output.querySelector('[data-quantity-value]');
  const before = Number(current.textContent || 0), after = Math.min(count, 9999);
  const wasOwned = !root.classList.contains('is-unowned'), owned = count > 0;
  const register = root.querySelector('.list-quantity-register'), inner = root.querySelector('.list-quantity-inner');
  const minus = inner.querySelector('[data-list-delta="-1"]'), plus = inner.querySelector('[data-list-delta="1"]');
  const focused = document.activeElement;
  const moveFocus = focused === root || (wasOwned !== owned && (focused === register || inner.contains(focused)));
  root.classList.toggle('is-unowned', !owned);
  register.disabled = busy || owned; register.setAttribute('aria-hidden', String(owned));
  inner.setAttribute('aria-hidden', String(!owned));
  minus.disabled = busy || !owned; plus.disabled = busy || !owned || count >= 1000000;
  output.dataset.digits = String(after).length;
  output.setAttribute('aria-label', `所持数 ${after}${count > 9999 ? '（表示上限）' : ''}`);
  if (moveFocus) (busy ? root : owned ? plus : register).focus({preventScroll:true});
  if (before === after && wasOwned === owned) return;
  output.getAnimations?.({subtree:true}).forEach(animation => animation.cancel());
  output.querySelector('.list-quantity-outgoing')?.remove();
  root._quantityAnimation?.cancel();
  current.textContent = after;
  if (!current.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (wasOwned !== owned) {
    const animation = root.animate([{scale:'.975'},{scale:'1.018',offset:.55},{scale:'1'}],
      {duration:330,easing:'cubic-bezier(.2,.7,.3,1)'});
    root._quantityAnimation = animation;
    animation.finished.then(() => { if (root._quantityAnimation === animation) { animation.cancel(); root._quantityAnimation = null; } }, () => {});
    return;
  }
  const outgoing = document.createElement('span'); outgoing.className = 'list-quantity-outgoing';
  outgoing.setAttribute('aria-hidden','true'); outgoing.textContent = before; output.append(outgoing);
  const direction = after > before ? 1 : -1;
  const incoming = current.animate([
    {opacity:0,transform:`translateY(${direction * 10}px) scale(.94)`},
    {opacity:1,transform:'translateY(0) scale(1)'}
  ], {duration:220,easing:'cubic-bezier(.2,.8,.2,1)',fill:'both'});
  const leaving = outgoing.animate([
    {opacity:.8,transform:'translateY(0)'}, {opacity:0,transform:`translateY(${-direction * 10}px)`}
  ], {duration:170,easing:'ease-out',fill:'both'});
  leaving.finished.then(() => { outgoing.remove(); leaving.cancel(); }, () => {});
  incoming.finished.then(() => incoming.cancel(), () => {});
};
window.APP_CONFIG = Object.freeze({
  supabaseUrl: "https://lwbzwxoilpwouwnjgsed.supabase.co",
  supabaseKey: "sb_publishable_jlUX1NvdSld0LhweVMuUBg_nKQZ_xPG",
  browserOCR: false,
  publicSiteUrl: "",
});
(() => {
  "use strict";
  const bundleURL = new URL(document.currentScript.src);
  const assetVersions = {
    "account-tools.js": "v182r40",
    "album.js": "v182r41",
    "menu-motion.js": "v182r1",
    "archive.js": "v182r40",
    "common.js": "v182r37",
    "contact.js": "v182r14",
    "image-export.js": "v182r37",
    "image-share.js": "v182r7",
    "list.js": "v182r40",
    "login.js": "v182r1",
    "public.js": "v182r1",
    "qr-encoder.js": "v182r1",
    "qr-tools.js": "v182r37",
    "qr.js": "v182r1",
    "supabase.js": "v182r1",
    "album.css": "v182r40",
    "contact.css": "v182r1",
    "shared.css": "v182r1",
    "db-shards.js": "v182r41",
  };
  const moduleFiles = {
    "menu-motion.js": "menu-motion.js",
    "maintenance-warning.js": "common.js",
    "guest-access.js": "common.js",
    "card-visibility.js": "common.js",
    "site-common.js": "common.js",
    "card-image-transform.js": "list.js",
    "multi-filter.js": "list.js",
    "coordinate-assets.js": "list.js",
    "album.js": "album.js",
    "trade-image-controls.js": "album.js",
    "aikatsu-all.js": "archive.js",
    "settings-commands.js": "account-tools.js",
    "card-registration.js": "account-tools.js",
    "private-qr.js": "qr-tools.js",
    "save-codes.js": "qr-tools.js",
    "ownership-image-share.js": "image-share.js",
    "trade-image-export.js": "image-export.js",
    "shared.js": "public.js",
    "contact.js": "contact.js",
    "startup.js": "login.js",
  };
  const modules = Object.create(null);
  const files = new Map();
  const loaded = new Map();
  function loadAsset(createNode, message) {
    const timeoutMS = 25000;
    let receipt;
    function attempt() {
      return new Promise((resolve, reject) => {
        const node = createNode(), began = performance.now();
        let settled = false;
        // The diagnostics capture listener lets this loader supply timing/retry data.
        node.dataset.cardAssetManaged = 'true';
        const readableLocalStyle = () => {
          if (node.tagName !== "LINK") return false;
          try { return !!node.sheet?.cssRules?.length; } catch { return false; }
        };
        const timer = setTimeout(() => finish(readableLocalStyle(), true), timeoutMS);
        function finish(ok, timedOut = false) {
          if (settled) return;
          settled = true; clearTimeout(timer);
          node.onload = node.onerror = null;
          if (ok) return resolve();
          node.remove();
          const error = Object.assign(Error(message), { name: timedOut ? 'TimeoutError' : 'Error', assetTimeout: timedOut, assetScript: node.tagName === 'SCRIPT' });
          receipt ||= window.CARD_DIAGNOSTICS?.assetFailure?.(node.src || node.href, error, performance.now() - began, timeoutMS);
          reject(error);
        }
        node.onload = () => finish(true);
        node.onerror = () => {
          // A third-party @import (font) can fail even when our own CSS is loaded.
          // Accept only a readable, nonempty local sheet; a missing CSS file still fails.
          if (readableLocalStyle()) return finish(true);
          finish(false);
        };
        document.head.append(node);
      });
    }
    return attempt().catch(async error => {
      // A timed-out script can still arrive late. Never inject a second copy in this document.
      if ((error.assetTimeout && error.assetScript) || navigator.onLine === false) {
        if (receipt) window.CARD_DIAGNOSTICS?.retryOutcome?.(receipt, 0, 'failed');
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 400));
      if (navigator.onLine === false) throw error;
      try {
        await attempt();
        if (receipt) window.CARD_DIAGNOSTICS?.retryOutcome?.(receipt, 1, 'recovered');
      } catch (next) {
        if (receipt) window.CARD_DIAGNOSTICS?.retryOutcome?.(receipt, 1, 'failed');
        throw next;
      }
    });
  }
  function loadFile(file) {
    if (!files.has(file)) {
      const pending = loadAsset(() => {
        const node = document.createElement("script");
        node.src = new URL(file + "?v=" + assetVersions[file], bundleURL).href;
        return node;
      }, "機能を読み込めませんでした。通信状態を確認して、もう一度お試しください。")
        .catch((error) => {
          // Ordinary load failures can be retried. A timed-out script is
          // different: it may still execute late, so do not inject a second
          // copy into the same document and keep its failure pinned.
          if (!error.assetExecution && !(error.assetTimeout && error.assetScript))
            files.delete(file);
          throw error;
        });
      files.set(file, pending);
    }
    return files.get(file);
  }
  function ensureQREncoder() {
    return window.qrcode
      ? Promise.resolve()
      : loadFile("qr-encoder.js").then(() => {
          if (!window.qrcode) throw Error("QR機能を読み込めませんでした。");
        });
  }
  function ensureQRBundle() {
    return Promise.all([
      ensureQREncoder(),
      window.jsQR ? Promise.resolve() : loadFile("qr.js"),
    ]);
  }
  function loadModule(name) {
    if (!moduleFiles[name])
      return Promise.reject(
        Error("機能が見つかりません。再読み込みしてください。"),
      );
    if (!loaded.has(name)) {
      const ready = Promise.all([ensureVendorReady(), loadFile(moduleFiles[name])])
        .then(() => {
          if (!Object.hasOwn(modules, name))
            throw Object.assign(Error("機能を読み込めませんでした。再読み込みしてください。"), {assetExecution:true});
          try { return modules[name].call(window, new URL(name, bundleURL).href); }
          catch (error) { throw Object.assign(Error("機能を初期化できませんでした。ページを再読み込みしてください。"), {assetExecution:true, cause:error}); }
        })
        .catch((error) => {
          if (!error.assetExecution && !(error.assetTimeout && error.assetScript)) loaded.delete(name);
          throw error;
        });
      loaded.set(name, ready);
    }
    return loaded.get(name);
  }
  window.CARD_RUNTIME = Object.freeze({
    modules,
    loadModule,
    ensureQREncoder,
    ensureQRBundle,
  });
  const params = new URLSearchParams(location.search);
  const shortBrowse = document.documentElement.dataset.browseRoute === "short";
  if (shortBrowse) window.addEventListener("hashchange", () => location.reload());
  const requestedPage = shortBrowse
    ? "browse"
    : params.get("view") === "contact" && params.get("faq") === "1" ? "faq" : params.get("view");
  const route =
    ["contact", "faq", "news"].includes(requestedPage)
      ? "contact"
      : ["browse", "shared"].includes(requestedPage)
        ? "shared"
        : "album";
  const stylesReady = loadAsset(() => {
    const link = document.createElement("link");
    link.id = "card-styles";
    link.rel = "stylesheet";
    link.href = new URL(
      "../css/" + route + ".css?v=" + assetVersions[route + ".css"],
      bundleURL,
    ).href;
    return link;
  }, "表示ファイルを読み込めませんでした。再読み込みしてください。");
  let vendorReady = null;
  function ensureVendorReady() {
    if (!vendorReady) {
      vendorReady = Promise.all([
        loadFile("supabase.js"),
        loadFile("db-shards.js"),
      ]).then(() => window.CARD_DB.install()).catch(error => {
        vendorReady = null;
        throw error;
      });
    }
    return vendorReady;
  }
  // Start independent downloads together; execution still follows the original dependency order.
  const initialFiles =
    route === "contact"
      ? ["common.js", "contact.js"]
      : requestedPage === "card-registration"
        ? ["common.js", "account-tools.js"]
        : route === "shared"
          ? ["common.js", "list.js", "public.js"]
          : [
              "common.js",
              "list.js",
              "album.js",
              "archive.js",
              "account-tools.js",
              "qr-tools.js",
              ...(requestedPage === "invite" ? [] : ["login.js"]),
            ];
  for (const file of initialFiles) void loadFile(file).catch(() => {});
  void ensureVendorReady().catch(() => {});

  (() => {
    let latestDialog = null;
    function hide(node) {
      try {
        node.hidePopover?.();
      } catch {}
      node.style.removeProperty("display");
    }
    function raise(node) {
      if (!node || node.hidden) return;
      const dialogs = [...document.querySelectorAll("dialog[open]")];
      const host = latestDialog?.open
        ? latestDialog
        : dialogs.at(-1) || document.body;
      // Place the notification inside the active modal's non-inert subtree first.
      if (node.parentElement !== host) host.append(node);
      Object.assign(node.style, {
        inset: "auto",
        bottom: "calc(20px + env(safe-area-inset-bottom, 0px))",
        left: "50%",
        margin: "0",
        pointerEvents: "auto",
        zIndex: "2147483647",
      });
      if (typeof node.showPopover === "function") {
        node.setAttribute("popover", "manual");
        try {
          if (!node.matches(":popover-open")) node.showPopover();
          return;
        } catch {}
      }
      // A failed popover must not retain the browser's default display:none.
      node.removeAttribute("popover");
      node.style.display = node.classList.contains("card-notice")
        ? "grid"
        : "block";
    }
    window.CARD_TOAST_LAYER = Object.freeze({ raise, hide });
    new MutationObserver((records) => {
      for (const record of records) {
        if (record.target.tagName === "DIALOG" && record.target.open)
          latestDialog = record.target;
      }
      const node = document.getElementById("toast");
      if (node && !node.hidden) {
        hide(node);
        raise(node);
      }
    }).observe(document.documentElement, {
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
  })();

  (() => {
    "use strict";
    const safe = new Set([
      'カード情報を読み込めませんでした。時間をおいて再度お試しください。',
      '所持数の保存結果を確認できませんでした。通信が復旧してから更新してください。',
      '保存結果を確認できません。同じ項目の操作を保留しました。',
      '保存結果を確認できません。所持状況を更新するまで、このカードの操作を保留します。',
      "IDまたはパスワードが異なります。",
      " 一覧への反映に失敗しました。アルバムに戻る前に再読み込みしてください。",
      "2〜8文字で入力してください。",
      "IDを取得できませんでした。時間をおいてお試しください。",
      "IDを発行できませんでした。",
      "IDを確認できませんでした",
      "URLを発行できませんでした。",
      "URLの絞り込み条件を特定できませんでした。指定されたURLを確認してください。",
      "URLの絞り込み条件を確認してください。",
      "お問い合わせ内容と同意欄を確認してください",
      "この組み合わせは使用できません。入力補助から選んでください。",
      "しばらく時間をおいてからお試しください。",
      "だんの候補を取得できませんでした。もう一度対象を選んでください。",
      "アルバムIDを入力してください。",
      "アルバムIDを確認してください。",
      "アルバムIDを確認できません。再ログインしてください。",
      "アルバムIDを確認できませんでした。",
      "カード情報を取得できませんでした。時間をおいてお試しください",
      "カード情報を表示できません",
      "カード情報を読み込めませんでした。時間をおいて再度お試しください。",
      "コピーできませんでした。",
      "コピーできませんでした。表示されたIDを保存してください。",
      "コーデの所持状況を確認できませんでした。",
      "コーデデータを確認できませんでした。",
      "コーデ情報を取得できませんでした。",
      "ニックネームを2〜8文字で入力してください。",
      "パスワードは8文字以上で入力してください。",
      "パスワードを8〜128文字で入力してください。",
      "パスワードを入力してください。",
      "メンテナンス中は実行できません。",
      "メールを確認できませんでした",
      "メールアドレスの形式を確認してください。",
      "ログインしてください",
      "交換希望を取得できませんでした。",
      "以前のURLはこの画面に再表示できません。以前のURLを貼り付けると、同じURLを引き継げます。",
      "保存できませんでした。通信状態をご確認ください。",
      "個人情報を含まないことを確認してください。",
      "入力を確認してください",
      "公開するだん数を確認できませんでした。",
      "公開状態を確認できませんでした。",
      "公開設定の保存に失敗しました",
      "公開設定を保存できませんでした。変更を元に戻しました。",
      "共有URLを削除しました。以前のURLは使用できません。",
      "共有できませんでした。コピーをご利用ください。",
      "内容と同意欄を確認してください。",
      "再ログインしてください",
      "再ログインしてください。",
      "初期化できませんでした。",
      "削除できませんでした。",
      "受付を確認できませんでした。",
      "失敗しました",
      "失敗しました。",
      "所持状況を取得できませんでした。再読み込みしてください。",
      "所持状況を確認できませんでした。",
      "所持率を確認できませんでした。",
      "所持率を確認できませんでした。画面を開き直してください。",
      "接続できませんでした。通信状態を確認してください。",
      "更新できませんでした。",
      "画像を作成できませんでした",
      "画像を作成できませんでした。もう一度お試しください。",
      "確認を完了できませんでした。",
      "確認メールのリンクを開いてからログインしてください。",
      "確認リンクの有効期限が切れているか、すでに使用されています。確認済みの場合はログインしてください。未確認の場合は確認メールを再送してください。",
      "確認リンクを利用できませんでした。ログイン画面から確認メールを再送してください。",
      "返信を読み込めませんでした。再度お試しください。",
      "送信回数が多いため、時間をおいてお試しください。",
      "通信できませんでした。時間をおいて再度お試しください。",
      "過去の情報を読み込めませんでした。もう一度お試しください。",
    ]);
    const notices = Object.freeze({
      network: [
        "通信エラーが発生しました。",
        "接続を確認して、もう一度お試しください。",
      ],
      offline: [
        "インターネットに接続されていません。",
        "接続後にもう一度お試しください。",
      ],
      timeout: [
        "応答に時間がかかっています。",
        "時間をおいて、もう一度お試しください。",
      ],
      busy: [
        "操作が集中しています。",
        "しばらく時間をおいてからお試しください。",
      ],
      server: [
        "サービスに接続できませんでした。",
        "時間をおいて、もう一度お試しください。",
      ],
      session: [
        "ログインの有効期限が切れました。",
        "もう一度ログインしてください。",
      ],
      credentials: [
        "IDまたはパスワードが異なります。",
        "入力内容を確認してください。",
      ],
      permission: [
        "この操作を行う権限がありません。",
        "ログイン状態を確認してください。",
      ],
      generic: [
        "操作を完了できませんでした。",
        "時間をおいて、もう一度お試しください。",
      ],
    });
    function fields(error) {
      const chain = [];
      const seen = new Set();
      for (
        let item = error;
        item && chain.length < 4 && !seen.has(item);
        item = item.cause
      ) {
        seen.add(item);
        chain.push(item);
      }
      return {
        text: chain
          .map((item) =>
            typeof item === "string"
              ? item
              : [item.message, item.details].filter(Boolean).join(" "),
          )
          .join(" "),
        code: String(chain.find((item) => item.code)?.code || ""),
        status: Number(
          chain.find((item) => item.status || item.statusCode)?.status ||
            chain.find((item) => item.statusCode)?.statusCode ||
            0,
        ),
        names: chain.map((item) => item.name || "").join(" "),
      };
    }
    function classify(error) {
      const { text, code, status, names } = fields(error);
      if (
        code === "invalid_credentials" ||
        /Invalid login credentials|ID(?:または|か)パスワードが(?:正しくありません|異なります)/i.test(
          text,
        )
      )
        return "credentials";
      if (code === "email_not_confirmed" || /Email not confirmed/i.test(text))
        return "confirmation";
      if (
        status === 429 ||
        /^(429|over_request_rate_limit|over_email_send_rate_limit)$/.test(
          code,
        ) ||
        /rate.?limit|too many|送信回数|操作回数.*多|操作が集中|リクエスト.*多/i.test(
          text,
        )
      )
        return "busy";
      if (
        code === "57014" ||
        /AbortError|TimeoutError/.test(names) ||
        /timeout|timed.?out|タイムアウト|通信に時間|応答に時間|statement.*cancel/i.test(
          text,
        )
      )
        return "timeout";
      if (
        status === 401 ||
        /^(PGRST30[123]|session_expired|refresh_token_not_found|refresh_token_already_used)$/.test(
          code,
        ) ||
        /JWT|token.*expired|session.*expired|ログインの有効期限/i.test(text)
      )
        return "session";
      if (
        status >= 500 ||
        /^(57P0[123]|53300|PGRST00[012])$/.test(code) ||
        /database system is shutting down|service unavailable|bad gateway|gateway timeout|サービスに接続できません/i.test(
          text,
        )
      )
        return "server";
      if (
        /インターネットに接続されていません|通信に接続されていません|offline/i.test(
          text,
        )
      )
        return "offline";
      if (
        /load[\s_-]*fail(?:ed)?|lode[\s_-]*fail(?:ed|ede)?|lode.?falede|failed[\s_-]*to[\s_-]*(?:fetch|load)|network(?:error| request| connection)?|ERR_(?:NETWORK|INTERNET|CONNECTION)|通信エラー|接続できません|通信できません|通信状態を確認して再度/i.test(
          text,
        ) ||
        /^08/.test(code) ||
        /AuthRetryableFetchError/.test(names)
      )
        return navigator.onLine === false ? "offline" : "network";
      if (safe.has(text)) return "known";
      if (
        status === 403 ||
        code === "42501" ||
        /permission denied|row.level security/i.test(text)
      )
        return "permission";
      if (navigator.onLine === false) return "offline";
      return "generic";
    }
    function describe(error) {
      const kind = classify(error);
      const receipt =
        kind !== "credentials"
          ? window.CARD_DIAGNOSTICS?.feedback(error)
          : null;
      if (receipt)
        return {
          kind: "generic",
          title: "操作を完了できませんでした。",
          detail:
            "改善しない場合は、エラーコードをお問い合わせよりお知らせください。 エラーコード：" +
            receipt,
          message: "操作を完了できませんでした。 エラーコード：" + receipt,
        };
      if (kind === "confirmation")
        return {
          kind: "session",
          title: "メールの確認が必要です。",
          detail: "確認メールのリンクを開いてからログインしてください。",
          message: "確認メールのリンクを開いてからログインしてください。",
        };
      if (kind === "known") {
        const text = fields(error).text;
        if (/^(失敗しました[。]?|初期化できませんでした[。]?)$/.test(text))
          return describe(null);
        return {
          kind: "generic",
          title: "操作をご確認ください",
          detail: text,
          message: text,
        };
      }
      const [title, detail] = notices[kind] || notices.generic;
      return {
        kind,
        title,
        detail,
        message: kind === "credentials" ? title : title + detail,
      };
    }
    function message(error) {
      return describe(error).message;
    }
    const iconPaths = {
      network:
        '<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><path d="m4 3 16 18"/>',
      offline:
        '<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><path d="m4 3 16 18"/>',
      timeout: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
      success: '<path d="m5 12 4 4L19 6"/>',
      generic: '<circle cx="12" cy="12" r="8"/><path d="M12 7v6m0 3v.1"/>',
    };
    function renderToast(node, error, isError, { notice = false } = {}) {
      const info = isError && !notice
        ? describe(error)
        : { kind: isError ? "generic" : "success", title: String(error ?? ""), detail: "" };
      node.replaceChildren();
      node.classList.add("card-notice");
      node.classList.toggle("is-error", isError);
      node.dataset.feedbackKind = info.kind;
      node.setAttribute("role", isError ? "alert" : "status");
      node.setAttribute("aria-atomic", "true");
      const icon = document.createElement("span");
      icon.className = "card-notice-icon";
      icon.setAttribute("aria-hidden", "true");
      // Only constant, local SVG paths are inserted as markup.
      icon.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
        (iconPaths[info.kind] || iconPaths.generic) +
        "</svg>";
      const copy = document.createElement("div");
      copy.className = "card-notice-copy";
      const title = document.createElement("strong");
      title.textContent = info.title;
      copy.append(title);
      if (info.detail) {
        const detail = document.createElement("span");
        detail.textContent = info.detail;
        copy.append(detail);
      }
      const close = document.createElement("button");
      close.type = "button";
      close.className = "card-notice-close";
      close.setAttribute("aria-label", "通知を閉じる");
      close.textContent = "×";
      close.onclick = () => {
        window.CARD_TOAST_LAYER.hide(node);
        node.hidden = true;
      };
      node.append(icon, copy, close);
    }
    // Status text is also used for loading and success. Decorate only error messages,
    // and remove the decoration as soon as the text changes or is cleared.
    function enhanceStatuses() {
      const selector =
        'p[role="status"], p[role="alert"], .field-error, [data-status], [data-error], #all-status, #command-result';
      function sync(node) {
        if (node.closest("#toast")) return;
        const text = node.textContent.trim();
        const failure =
          !text.startsWith("以前のURLはこの画面に再表示できません") &&
          text &&
          /できません|できなかった|失敗|エラー|異なります|有効期限|接続されていません|時間がかか|操作が集中|確認してください|入力してください|上限に達/.test(
            text,
          );
        if (failure && !/E-[A-F0-9]{24}/.test(text)) {
          const receipt = window.CARD_DIAGNOSTICS?.feedback(text);
          if (receipt)
            node.textContent =
              "操作を完了できませんでした。 エラーコード：" + receipt;
        }
        node.classList.toggle("card-feedback", Boolean(failure));
        if (failure) node.dataset.feedbackKind = classify(text);
        else delete node.dataset.feedbackKind;
      }
      const pending = new Set();
      let queued = false;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          const el =
            record.target.nodeType === 1
              ? record.target
              : record.target.parentElement;
          if (!el || el.closest("#toast")) continue;
          const own = el.closest(selector);
          if (own) pending.add(own);
          for (const added of record.addedNodes)
            if (added.nodeType === 1) {
              if (added.matches(selector)) pending.add(added);
              added
                .querySelectorAll(selector)
                .forEach((node) => pending.add(node));
            }
        }
        if (!queued && pending.size) {
          queued = true;
          queueMicrotask(() => {
            queued = false;
            pending.forEach(sync);
            pending.clear();
          });
        }
      });
      observer.observe(document.body, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      document.querySelectorAll(selector).forEach(sync);
    }
    if (document.body) enhanceStatuses();
    else
      document.addEventListener("DOMContentLoaded", enhanceStatuses, {
        once: true,
      });
    function isExpected(error) {
      const text = fields(error).text;
      return (
        classify(error) === "credentials" ||
        error?.code === "CARD_QUANTITY_UNCONFIRMED" ||
        (safe.has(text) &&
          /入力してください|確認してください|同意|上限|メンテナンス中は|ログインしてください|確認メールのリンク|有効期限|組み合わせ/.test(
            text,
          ))
      );
    }
    window.CARD_ERROR = Object.freeze({
      message,
      describe,
      renderToast,
      isExpected,
    });
  })();

  (() => {
    "use strict";
    const version = "20261122-rarity-fit-v126";
    const requested = requestedPage;
    const invitationRoute = requested === "invite";
    const page = ["shared", "browse", "contact", "faq", "news", "card-registration"].includes(
      requested,
    )
      ? requested
      : "album";
    const template = document.getElementById(
      "page-" +
        (page === "card-registration"
          ? "album"
          : page === "browse"
            ? "shared"
            : page),
    );
    const rootURL = new URL("./", document.baseURI);
    document.title =
      page === "browse"
        ? "カード検索｜カードアルバム"
        : page === "shared"
          ? "共有アルバム｜カードアルバム"
          : page === "news" ? "お知らせ・更新情報｜カードアルバム" : page === "faq" ? "よくある質問・使い方｜カードアルバム" : page === "contact"
            ? "お問い合わせ｜カードアルバム"
            : page === "card-registration"
              ? "カード登録情報｜カードアルバム"
              : "カードアルバム　あなた専用の個人用カード記録システム";
    if (page === "shared" || page === "browse" || invitationRoute) {
      for (const [name, content] of [
        ["referrer", "no-referrer"],
        ["robots", "noindex,nofollow"],
      ]) {
        const meta = document.createElement("meta");
        meta.name = name;
        meta.content = content;
        document.head.append(meta);
      }
    }
    if (["contact", "faq", "news"].includes(page)) {
      try {
        document.documentElement.classList.toggle(
          "contact-aipri",
          new URLSearchParams(location.search).get("theme") === "aipri" ||
            (!new URLSearchParams(location.search).has("theme") &&
              sessionStorage.getItem("card-active-theme") === "aipri"),
        );
      } catch {}
    }
    if (["contact", "faq", "news"].includes(page)) {
      const theme =
        new URLSearchParams(location.search).get("theme") ||
        (() => {
          try {
            return sessionStorage.getItem("card-active-theme");
          } catch {
            return "";
          }
        })();
      document.documentElement.classList.toggle(
        "contact-primagi",
        theme === "primagi",
      );
    }
    const initialVisibility = document.body.style.visibility;
    document.body.style.visibility = "hidden";
    document.body.className = template.dataset.bodyClass;
    if (page === "browse") document.body.classList.add("guest-browse");
    document.body.replaceChildren(template.content.cloneNode(true));
    let signupHandoff = null;
    if (page === "album" && !invitationRoute && location.hash === "#signup") {
      try {
        const key = "card-album-signup-handoff-v1";
        const raw = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        const hint = JSON.parse(raw || "null");
        const age = Date.now() - hint?.at;
        if (hint?.target === (params.get("db") || "main") &&
            typeof hint.blue === "boolean" && age >= 0 && age < 120000)
          signupHandoff = hint;
      } catch {}
    }
    if (page === "album" && !invitationRoute) {
      document.body.classList.add("auth-checking");
      if (signupHandoff) {
        document.body.classList.add("signup-shard-handoff");
        document.body.classList.toggle("game-aipri", signupHandoff.blue);
        const auth = document.getElementById("auth");
        auth.inert = true;
        document.getElementById("auth-form").hidden = true;
        document.getElementById("signup-flow").hidden = false;
        document.getElementById("login-tab").classList.remove("active");
        document.getElementById("signup-tab").classList.add("active");
        document.querySelector('[data-signup-marker="id"]').classList.add("active");
      } else {
        const status = document.createElement("section");
        status.id = "auth-checking-status";
        status.className = "auth-checking-status";
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", "polite");
        status.innerHTML =
          '<div class="album-loading-cards" aria-hidden="true"><span class="album-loading-card"></span><span class="album-loading-card"></span><span class="album-loading-card"><svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3L2.9 9.6l6.3-.9Z"/></svg></span></div><h1 class="album-loading-title">アルバムを確認しています</h1><p class="album-loading-note">もう少しだけお待ちください</p><span class="album-loading-dots" aria-hidden="true"><i></i><i></i><i></i></span>';
        document.querySelector("main").prepend(status);
      }
    }
    if (page === "browse") {
      document.getElementById("public-status").textContent =
        "カード情報を読み込み中…";
      document.querySelector("footer p").textContent =
        "非公式のカード検索画面 · 画像・カード情報は各権利者に帰属します。";
    }
    // 招待URLは、この同期処理の時点で専用画面にする。後続JSを待つ間もログイン欄を見せない。
    if (invitationRoute) {
      document.body.classList.add("invitation-route");
      document.title = "招待からアルバムを作成｜カードアルバム";
      document
        .getElementById("auth-normal-panel")
        .querySelector("h2").textContent = "招待からアルバムを作成";
      document.getElementById("login-tab").parentElement.hidden = true;
      document.getElementById("auth-form").hidden = true;
      document.getElementById("signup-flow").hidden = false;
      document.getElementById("signup-registration-status").textContent =
        "招待登録画面を準備しています…";
      document.getElementById("issue-album-id").hidden = true;
      document.getElementById("guest-browse-link").hidden = true;
      document.querySelector('[data-signup-marker="id"]').textContent =
        "ID確認";
      const brand = document.querySelector(".wordmark");
      brand.removeAttribute("href");
      brand.setAttribute("aria-label", "カードアルバム");
    }
    function script(file) {
      return loadModule(file);
    }

    document.documentElement.dataset.cardPage = page;
    document.documentElement.classList.add(
      page === "album" || page === "card-registration"
        ? "style-album"
        : ["contact", "faq", "news"].includes(page)
          ? "style-contact"
          : "style-shared",
      ...(["album", "shared", "browse"].includes(page) ? ["style-list"] : []),
      ...(page === "album" ? ["style-main"] : []),
    );
    const styles = stylesReady;
    styles.then(
      () => {
        if (page !== "card-registration")
          document.body.style.visibility = initialVisibility;
      },
      () => {
        // These two routes return before the general startup error handler.
        // A failed stylesheet must not leave their content permanently hidden.
        if (!["news", "faq"].includes(page)) return;
        document.body.style.visibility = initialVisibility;
        const warning = document.createElement("p");
        warning.setAttribute("role", "alert");
        warning.id = "route-style-failure";
        warning.textContent = "表示ファイルを読み込めませんでした。内容は表示しています。通信状態を確認して再読み込みしてください。";
        document.body.prepend(warning);
      },
    );
    if (page === "news") {
      const list = document.getElementById("news-history-list");
      const status = document.getElementById("news-history-status");
      const more = document.getElementById("news-history-more");
      const heading = document.getElementById("news-history-title");
      const back = new URL("./", location.href);
      const dbKey = params.get("db");
      if (dbKey) back.searchParams.set("db", dbKey);
      for (const node of document.querySelectorAll("[data-news-back]")) node.href = back.href;
      const tabs = [...document.querySelectorAll("[data-news-kind]")];
      const states = new Map();
      let active = null;
      let personal = null;
      const sources = [
        {key:"public", table:"card_announcements", date:"posted_at", id:"id", columns:"id,title,body,posted_at,important"},
        {key:"reply", table:"card_contact_replies", date:"created_at", id:"contact_id", columns:"contact_id,body,created_at,updated_at"},
        {key:"qr", table:"card_qr_limit_notices", date:"created_at", id:"id", columns:"id,title,body,created_at"},
      ];
      // Use only the selected shard's existing album session, including non-remembered logins.
      function sessionStorageInfo() {
        const project = new URL(window.APP_CONFIG.supabaseUrl).hostname.split(".")[0];
        const base = `sb-${project}-auth-token`;
        const read = (area,key) => { try { return window[area].getItem(key); } catch { return null; } };
        const tabChoice = read("sessionStorage",base+"-remember");
        const remember = tabChoice !== null ? tabChoice !== "false" :
          !!read("localStorage",base) || read("localStorage",base+"-remember") !== "false";
        const area = remember ? "localStorage" : "sessionStorage";
        const savedKey = remember ? base : base+"-session";
        return {area,savedKey,read};
      }
      function storedOwner() {
        try {
          const {area,savedKey,read} = sessionStorageInfo();
          return JSON.parse(read(area,savedKey))?.user?.id || null;
        } catch { return null; }
      }
      function makePersonalClient() {
        const {area,savedKey,read} = sessionStorageInfo();
        if (personal?.area === area && personal.savedKey === savedKey) return personal.client;
        personal?.subscription.unsubscribe();
        personal?.client.auth.stopAutoRefresh();
        const storageKey = area === "localStorage" ? savedKey : savedKey+"-history-"+crypto.randomUUID();
        const mapKey = key => savedKey+key.slice(storageKey.length);
        const client = window.CARD_DB.createClient(window.APP_CONFIG.supabaseUrl,window.APP_CONFIG.supabaseKey,{
          global:{fetch:async (input,options={})=>{
            const url=new URL(typeof input==="string" || input instanceof URL ? input : input.url,location.href);
            if (url.origin!==new URL(window.APP_CONFIG.supabaseUrl).origin || url.pathname!=="/auth/v1/token" || url.searchParams.get("grant_type")!=="refresh_token") return window.fetch(input,options);
            const original=read(area,savedKey);
            const unavailable=()=>Response.json({message:"Session refresh temporarily unavailable"},{status:503});
            let token; try { token=JSON.parse(original)?.refresh_token; } catch {}
            if (!token || token!==JSON.parse(options.body||"{}").refresh_token) return unavailable();
            const response=await window.fetch(input,options);
            if (read(area,savedKey)!==original || sessionStorageInfo().area!==area) return unavailable();
            if (response.ok || [502,503,504].includes(response.status)) return response;
            const body=await response.clone().json().catch(()=>null);
            return ["session_expired","session_not_found","refresh_token_not_found","user_not_found"].includes(body?.code||body?.error_code)?response:unavailable();
          }},
          auth:{persistSession:true,autoRefreshToken:false,detectSessionInUrl:false,storageKey,
            storage:{
              getItem:key=>read(area,mapKey(key)),
              setItem:(key,value)=>{ try { window[area].setItem(mapKey(key),value); } catch {} },
              removeItem:key=>{ try { window[area].removeItem(mapKey(key)); } catch {} },
            }},
        });
        const subscription = client.auth.onAuthStateChange((event,next)=>{
          if (personal?.client !== client || event === "INITIAL_SESSION") return;
          if (event === "SIGNED_OUT" || next?.user?.id) checkNoticeOwner();
        }).data.subscription;
        personal = {client,area,savedKey,subscription};
        return client;
      }
      function newState(kind) {
        return {kind,rows:[],seen:new Set(),cursors:new Map(),pages:new Map(),owner:undefined,busy:false,done:false,started:false,error:false};
      }
      function checkNoticeOwner() {
        const previous = states.get("notice");
        if (!previous || previous.owner === undefined || previous.owner === storedOwner()) return;
        const next = newState("notice");
        states.set("notice",next);
        if (active === previous) {
          active = next;
          list.replaceChildren();
          sync(next);
          void load(next);
        }
      }
      window.addEventListener("storage",checkNoticeOwner);
      window.addEventListener("pageshow",checkNoticeOwner);
      window.addEventListener("online",()=>{ if (active?.error) void load(active); });
      document.addEventListener("visibilitychange",()=>{ if (!document.hidden) { checkNoticeOwner(); if (active?.error) void load(active); } });
      function render(row) {
        const article = document.createElement("article");
        article.className = "news-history-item";
        const meta = document.createElement("div");
        meta.className = "news-history-item-meta";
        const time = document.createElement("time");
        time.dateTime = row.posted_at;
        time.textContent = new Date(row.posted_at).toLocaleDateString("ja-JP", {timeZone:"Asia/Tokyo"});
        meta.append(time);
        if (row.source === "reply" || row.source === "qr") {
          const badge = document.createElement("span");
          badge.className = "news-history-important";
          badge.textContent = row.source === "reply" ? "返信" : "通知";
          meta.append(badge);
        }
        if (row.important) {
          const badge = document.createElement("span");
          badge.className = "news-history-important";
          badge.textContent = "重要";
          meta.append(badge);
        }
        const title = document.createElement("h3");
        title.textContent = row.title || "";
        const body = document.createElement("p");
        body.textContent = row.body || "";
        article.append(meta, title, body);
        return article;
      }
      function sync(state) {
        if (active !== state) return;
        list.setAttribute("aria-busy", String(state.busy));
        more.disabled = state.busy;
        more.hidden = state.done || (!state.started && !state.error);
        more.textContent = state.error ? "再試行" : "さらに読み込む";
        status.textContent = state.busy ? "読み込み中…" : state.error ? "一部の情報を読み込めませんでした。表示順が確定していない場合があります。再試行してください。" : state.started && !state.rows.length ? "現在、掲載情報はありません。" : "";
      }
      async function load(state) {
        if (!state || state.busy || state.done) return;
        state.busy = true;
        state.error = false;
        sync(state);
        try {
          await vendorReady;
          let client = null, uid = null, authFailed = false;
          if (state.kind === "notice") {
            uid = storedOwner();
            if (state.owner !== undefined && state.owner !== uid) { checkNoticeOwner(); return; }
            state.owner = uid;
            if (uid) {
              try {
                client = makePersonalClient();
                const {data,error} = await window.CARD_NETWORK.sessionLock(window.APP_CONFIG.supabaseUrl, () => client.auth.getSession());
                authFailed = !!error || data?.session?.user?.id !== uid;
              } catch { authFailed = true; }
            }
            if (states.get(state.kind) !== state) return;
            if (uid !== storedOwner()) { checkNoticeOwner(); return; }
          }
          const available = uid && !authFailed ? sources : sources.slice(0,1);
          const results = await Promise.allSettled(available.map(async source => {
            if (state.pages.has(source.key)) return state.pages.get(source.key);
            const db = source.key === "public" ? window.CARD_DB.catalogClient() : client;
            const current = () => states.get(state.kind) === state && (state.kind !== "notice" || uid === storedOwner());
            const {data,error} = await window.CARD_NETWORK.readResult(() => {
            let query = db.from(source.table).select(source.columns);
            if (source.key === "public") query = query.eq("published",true).eq("kind",state.kind);
            else query = query.eq("recipient_id",uid);
            query = query.order(source.date,{ascending:false}).order(source.id,{ascending:false}).limit(21);
            const cursor = state.cursors.get(source.key);
            if (cursor) query = query.or(`${source.date}.lt.${cursor.date},and(${source.date}.eq.${cursor.date},${source.id}.lt.${cursor.id})`);
            return query;
            }, current);
            if (error || !current()) throw error || Error("Notice owner changed");
            const page = (data || []).map(row=>({
              ...row, source:source.key, id:row[source.id], posted_at:row[source.date],
              title:source.key === "reply" ? "お問い合わせへの返信" : row.title,
              body:source.key === "reply" ? "受付番号："+row.contact_id+"\n\n"+row.body : row.body,
            }));
            state.pages.set(source.key,page);
            return page;
          }));
          if (states.get(state.kind) !== state) return;
          if (state.kind === "notice" && uid !== storedOwner()) { checkNoticeOwner(); return; }
          if (authFailed || results.some(result=>result.status === "rejected")) {
            // Keep successfully fetched pages until the unsuccessful source recovers.
            // Preview all available first-page items without advancing the cursors.
            if (!state.started && active === state) {
              const preview = [...state.pages.values()].flat().sort((a,b)=>Date.parse(b.posted_at)-Date.parse(a.posted_at)||a.source.localeCompare(b.source));
              list.replaceChildren(...preview.slice(0,20).map(render));
            }
            throw results.find(result=>result.status === "rejected")?.reason || Error("Session unavailable");
          }
          if (!state.started && active === state) list.replaceChildren();
          const pages = results.map(result=>result.value.slice());
          state.pages.clear();
          // Advance each source only for rows actually rendered, so no item is
          // skipped when one source has more recent rows than the others.
          const compare = (a,b) => Date.parse(b.posted_at)-Date.parse(a.posted_at) ||
            String(b.posted_at).localeCompare(String(a.posted_at)) || a.source.localeCompare(b.source);
          const rows = [];
          const total = pages.reduce((n,page)=>n+page.length,0);
          // Merge only the head of each already-ordered DB page (preserves DB ID ordering).
          while (rows.length < 20) {
            let best = null;
            for (const page of pages) if (page.length && (!best || compare(page[0],best[0]) < 0)) best = page;
            if (!best) break;
            rows.push(best.shift());
          }
          for (const row of rows) {
            state.cursors.set(row.source,{date:row.posted_at,id:row.id});
            const key = row.source+":"+row.id;
            if (state.seen.has(key)) continue;
            state.seen.add(key);
            state.rows.push(row);
            if (active === state) list.append(render(row));
          }
          state.done = total <= 20;
          state.started = true;
        } catch {
          state.error = true;
        } finally {
          state.busy = false;
          sync(state);
        }
      }
      function select(kind, push = false) {
        kind = kind === "update" ? "update" : "notice";
        if (active?.kind === kind) return;
        if (!states.has(kind)) states.set(kind,newState(kind));
        active = states.get(kind);
        if (kind === "notice" && active.owner !== undefined && active.owner !== storedOwner()) {
          active = newState(kind);
          states.set(kind,active);
        }
        document.body.dataset.newsActive = kind;
        document.documentElement.dataset.newsKind = kind;
        if (push) {
          const url = new URL(location.href);
          url.searchParams.set("kind", kind);
          history.pushState(null,"",url);
        }
        for (const tab of tabs) {
          const url = new URL(location.href);
          url.searchParams.set("kind", tab.dataset.newsKind);
          tab.href = url.href;
          if (tab.dataset.newsKind === kind) tab.setAttribute("aria-current","page");
          else tab.removeAttribute("aria-current");
        }
        heading.textContent = (kind === "notice" ? "お知らせ" : "更新情報") + "一覧";
        list.replaceChildren(...active.rows.map(render));
        sync(active);
        if (!active.started && !active.busy) void load(active);
      }
      for (const tab of tabs) tab.addEventListener("click",event=>{
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        select(tab.dataset.newsKind,true);
      });
      window.addEventListener("popstate",()=>select(new URLSearchParams(location.search).get("kind")));
      more.addEventListener("click",()=>void load(active));
      select(params.get("kind"));
      return;
    }
    if (page === "faq") {
      const faq = document.getElementById("contact-faq");
      const search = faq.querySelector("#faq-search");
      const categories = [...faq.querySelectorAll(".faq-category")];
      search.addEventListener("input", () => {
        const terms = search.value.normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean);
        let count = 0;
        for (const category of categories) {
          let matches = 0;
          for (const question of category.querySelectorAll(".faq-question")) {
            const text = (category.firstElementChild.textContent + " " + question.textContent).normalize("NFKC").toLowerCase();
            question.hidden = !terms.every(term => text.includes(term));
            if (!question.hidden) matches++;
            question.open = false;
          }
          category.hidden = !matches;
          category.open = !!terms.length && !!matches;
          count += matches;
        }
        faq.querySelector("#faq-count").textContent = terms.length ? `${count}件の質問` : "";
      });
      return;
    }
    const catalogPage = ["album", "shared", "browse"].includes(page);
    const dependencies = script("maintenance-warning.js").then(async () => {
      if (page === "album" || page === "browse") await script("guest-access.js");
      if (page === "browse") await window.CARD_GUEST_ACCESS.ready;
      if (catalogPage) await script("card-visibility.js");
    });
    const preview = page === "album" && !invitationRoute
      ? script("startup.js").catch(() => {})
      : Promise.resolve();
    let bootInteracted=false;
    const markBootInteraction=()=>{bootInteracted=true;};
    document.addEventListener("pointerdown",markBootInteraction,{once:true,capture:true});
    document.addEventListener("keydown",markBootInteraction,{once:true,capture:true});
    function clearBootInteraction() {
      document.removeEventListener("pointerdown",markBootInteraction,true);
      document.removeEventListener("keydown",markBootInteraction,true);
    }
    function recoverBootWhenOnline(error) {
      if (page!=="album" || invitationRoute || signupHandoff || location.search || location.hash ||
          error?.assetExecution || (!error?.assetTimeout && !error?.assetScript && error?.name!=="TypeError")) return;
      // Never re-inject a script that may execute late. Only a fresh document
      // can recover that case; don't discard form input or pending edits.
      if (navigator.onLine!==false) return;
      const key="card-album:boot-recovery:"+window.CARD_BUILD;
      window.addEventListener("online",()=>{
        if(bootInteracted || window.CARD_BOOT_READY || document.hidden) return;
        try { if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,"1"); }
        catch{return;} // no persistent guard: no automatic reload
        location.reload();
      },{once:true});
    }
    Promise.all([styles, dependencies, preview])
      .then(() =>
        ["album", "browse", "shared"].includes(page)
          ? script("card-image-transform.js")
          : undefined,
      )
      .then(() =>
        ["album", "browse", "shared"].includes(page)
          ? script("multi-filter.js")
          : undefined,
      )
      .then(() => script("site-common.js"))
      .then(() => {
        window.CARD_SITE_COMMON.init(page);
        window.CARD_SYSTEM_NOTICE?.checkLegalRevision?.();
      })
      .then(() =>
        ["album", "browse", "shared"].includes(page)
          ? script("coordinate-assets.js")
          : undefined,
      )
      .then(() =>
        page === "album" ? script("trade-image-controls.js") : undefined,
      )
      .then(() => (page === "album" ? script("private-qr.js") : undefined))
      .then(() => (page === "album" ? script("menu-motion.js") : undefined))
      // contact.js creates a Supabase client at initialization; wait for the
      // vendor/database bundle to finish installing before executing the module.
      .then(() => (route === "contact" ? ensureVendorReady() : undefined))
      .then(() =>
        page === "card-registration"
          ? script("card-registration.js")
          : script((page === "browse" ? "shared" : page) + ".js"),
      )
      .then(() => (page === "album" ? script("aikatsu-all.js") : undefined))
      .then(() =>
        page === "album" ? script("settings-commands.js") : undefined,
      )
      .then(() => (page === "album" ? script("save-codes.js") : undefined))
      .then(() =>
        page === "album" ? script("card-registration.js") : undefined,
      )
      .then(() => {
        document.body.style.visibility = initialVisibility;
        window.CARD_SYSTEM_NOTICE?.checkLegalRevision?.();
        window.CARD_BOOT_READY = true;
        clearBootInteraction();
        document.dispatchEvent(new Event("card-app-ready"));
      })
      .catch((error) => {
        if (
          error?.code === "GUEST_BROWSE_PAUSED" ||
          error?.code === "GUEST_BROWSE_UNAVAILABLE"
        ) {
          window.CARD_GUEST_ACCESS.showStopped(
            error.code === "GUEST_BROWSE_UNAVAILABLE",
          );
          return;
        }
        document.body.classList.remove("auth-checking", "signup-shard-handoff");
        document.getElementById("auth-checking-status")?.remove();
        if (signupHandoff) {
          const auth = document.getElementById("auth");
          auth.inert = false;
          const status = document.getElementById("signup-registration-status");
          status.dataset.checking = "false";
          status.textContent = "受付状況を確認できませんでした。ページを再読み込みしてください。";
        }
        document.body.style.visibility = initialVisibility;
        if (invitationRoute) {
          const status = document.getElementById("signup-registration-status");
          status.hidden = false;
          status.textContent =
            "招待登録画面を準備できませんでした。通信状態をご確認ください。ページを閉じると手続きを再開できない場合があります。";
        } else {
          const status = document.createElement("p");
          status.setAttribute("role", "alert");
          status.textContent = window.CARD_ERROR.message(error);
          recoverBootWhenOnline(error);
          if (window.CARD_SYSTEM_NOTICE) window.CARD_SYSTEM_NOTICE.show({id:"startup-error",title:"サイトを正常に起動できませんでした",message:status.textContent,reload:true,priority:2});
          else {
            const d=document.createElement("dialog"), h=document.createElement("h2");
            h.textContent="サイトを正常に起動できませんでした";
            d.append(h,status);
            const b=document.createElement("button");b.textContent="再読み込み";b.onclick=()=>location.reload();
            const close=document.createElement("button"); close.textContent="閉じる";close.onclick=()=>d.close();
            d.append(b,close);document.body.append(d);d.showModal();
          }
        }
      });
  })();

  (() => {
    const auth = document.getElementById("auth"),
      intro = auth?.querySelector(".intro");
    if (!intro) return;
    let frame;
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (
          auth.hidden ||
          getComputedStyle(auth).display === "none" ||
          innerWidth <= 760
        )
          return;
        const h = intro.getBoundingClientRect().height,
          authTop = auth.getBoundingClientRect().top + scrollY,
          viewport = document.documentElement.clientHeight;
        const header = document.querySelector("body>header"),
          safe = Math.max(
            16,
            (header?.getBoundingClientRect().height || 0) + 16,
          );
        const top = Math.max(safe, (viewport - h) / 2),
          margin = Math.max(0, top - authTop);
        auth.style.setProperty("--intro-top", top + "px");
        auth.style.setProperty("--intro-margin", margin + "px");
        auth.style.setProperty(
          "--auth-min-height",
          Math.max(h + margin, viewport - authTop - 30) + "px",
        );
      });
    }
    new ResizeObserver(update).observe(intro);
    new MutationObserver(update).observe(auth, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
    window.addEventListener("resize", update);
    document.fonts?.ready.then(update);
    update();
  })();
})();


/* Retain only the selected card's reverse image; invalidate stale transitions. */
window.CARD_DETAIL_PRELOAD = (() => {
  const entries = new WeakMap();
  function prepare(dialog, url, cardId) {
    if (!dialog) return;
    const old = entries.get(dialog);
    if (dialog.open && old && old.url === url && old.cardId === cardId && old.state !== "failed") return;
    old?.cancel?.();
    const entry = { url, cardId, state: url ? "loading" : "absent", image: null, promise: null, cancel: null };
    document.dispatchEvent(new CustomEvent("card-detail-selection-changed", { detail: dialog }));
    entries.set(dialog, entry);
    if (!url) return;
    const image = new Image();
    entry.image = image;
    image.decoding = "async";
    entry.promise = new Promise(resolve => {
      let timer;
      const finish = ok => {
        if (entry.state !== "loading") return;
        clearTimeout(timer);
        image.onload = image.onerror = null;
        entry.state = ok ? "ready" : "failed";
        resolve(ok);
      };
      entry.cancel = () => { finish(false); image.removeAttribute("src"); };
      timer = setTimeout(() => finish(false), 10000);
      image.onerror = () => finish(false);
      image.onload = async () => {
        try { if (image.decode) await image.decode(); } catch {}
        finish(image.naturalWidth > 0);
      };
      image.src = url;
    });
  }
  function current(dialog) { return entries.get(dialog); }
  document.addEventListener("close", event => {
    if (event.target.open) return;
    entries.get(event.target)?.cancel?.();
    entries.delete(event.target);
  }, true);
  return Object.freeze({ prepare, current });
})();

/* Card face transition: retain the existing side-switch handlers and image transforms. */
(() => {
  const selector = "[data-modal-side],[data-all-side],[data-public-side]";
  // Keep side controls outside the rotating image stage.
  function imageStage(image) {
    const publicFrame = image.closest(".public-modal-image");
    if (publicFrame) return publicFrame;
    const existing = image.closest(".card-face-stage");
    if (existing) return existing;
    const content = image.closest(".card-crop-frame") || image;
    const stage = document.createElement("div");
    stage.className = "card-face-stage";
    stage.style.cssText = "display:block;width:100%;margin:0;transform-origin:50% 50%";
    content.before(stage);
    stage.append(content);
    return stage;
  }
  function rotationFrames(stage, from, to) {
    const width = stage.getBoundingClientRect().width;
    const distance = 1000;
    return Array.from({ length: 49 }, (_, i) => {
      const angle = from + (to - from) * i / 48;
      const sine = Math.abs(Math.sin(angle * Math.PI / 180));
      // Scale after perspective projection so the near edge cannot grow
      // beyond the unrotated frame and enter the fixed header/scroll clip.
      const scale = Math.max(.1, 1 - width / (2 * distance) * sine - .002 * sine);
      return { transform: `scale(${scale}) perspective(${distance}px) rotateY(${angle}deg)` };
    });
  }
  const active = new WeakMap();
  const replay = new WeakSet();
  const imageSelector = "#modal-image,#all-modal-image,.public-modal-image img";
  function cancelTransition(dialog) {
    const task = active.get(dialog);
    if (!task) return;
    active.delete(dialog);
    task.first?.cancel();
    task.second?.cancel();
  }
  document.addEventListener("close", event => {
    if (!event.target.open) cancelTransition(event.target);
  }, true);
  document.addEventListener("card-detail-selection-changed", event => cancelTransition(event.detail));
  document.addEventListener("click", event => {
    const button = event.target.closest?.(selector);
    if (!button || replay.has(button) || button.disabled ||
        button.getAttribute("aria-pressed") === "true") return;
    const dialog = button.closest("dialog");
    if (!dialog?.open) return;
    const preload = window.CARD_DETAIL_PRELOAD;
    const entry = preload.current(dialog);
    const previous = active.get(dialog);
    if (previous && previous.entry === entry) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (previous) {
      active.delete(dialog);
      previous.first?.cancel();
      previous.second?.cancel();
    }
    const image = dialog.querySelector(imageSelector);
    if (!image || image.hidden) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reverse = (button.dataset.modalSide ?? button.dataset.allSide ?? button.dataset.publicSide) === "1";
    if (!reverse && (reduced || !image.animate || !image.complete || !image.naturalWidth)) return;
    if (reverse && !entry?.url) return;
    if (reverse && entry.state === "failed") {
      preload.prepare(dialog, entry.url, entry.cardId);
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    const task = { entry: preload.current(dialog), first: null, second: null };
    active.set(dialog, task);
    const originalSrc = image.getAttribute("src");
    const valid = () => active.get(dialog) === task && dialog.open &&
      button.isConnected && !button.disabled && preload.current(dialog) === task.entry &&
      dialog.querySelector(imageSelector) === image && image.getAttribute("src") === originalSrc;
    const switchFace = () => {
      replay.add(button);
      try { button.click(); } finally { replay.delete(button); }
    };
    void (async () => {
      if (reverse) {
        if (task.entry.state !== "ready" && !(await task.entry.promise)) return;
      }
      if (!valid()) return;
      if (reduced || !image.animate || !image.complete || !image.naturalWidth) {
        switchFace();
        return;
      }
      const host = imageStage(image);
      task.first = host.animate(rotationFrames(host, 0, 90),{duration:225,easing:"ease-in",fill:"forwards"});
      await task.first.finished;
      if (!valid()) return;
      switchFace();
      const next = dialog.querySelector(imageSelector);
      if (!next || next.hidden) return;
      const stage = imageStage(next);
      task.second = stage.animate(rotationFrames(stage, -90, 0),{duration:225,easing:"ease-out"});
      task.first.cancel();
      await task.second.finished;
    })().catch(() => {}).finally(() => {
      task.first?.cancel();
      task.second?.cancel();
      if (active.get(dialog) === task) active.delete(dialog);
    });
  }, true);
})();


/* Prioritize only near-viewport catalogue images; preserve existing transforms and controls. */
(() => {
  if (!("IntersectionObserver" in window) || !("MutationObserver" in window)) return;
  const selector = "img[data-card-image], .coordinate-card-image img, .verse-card-picture img, .verse-coordinate-images img, .public-card .public-image img";
  const observed = new WeakSet();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const img = entry.target;
      observer.unobserve(img);
      if (!img.isConnected || img.complete && img.naturalWidth > 0) continue;
      img.loading = "eager";
      const rect = entry.boundingClientRect;
      if (rect.bottom > 0 && rect.top < window.innerHeight) img.fetchPriority = "high";
    }
  }, {rootMargin: "240px 0px", threshold: 0});
  function scan(root) {
    if (root.nodeType !== 1) return;
    const register = img => {
      if (observed.has(img)) return;
      observed.add(img);
      if (!(img.complete && img.naturalWidth > 0)) observer.observe(img);
    };
    if (root.matches(selector)) register(root);
    root.querySelectorAll(selector).forEach(register);
  }
  function remove(root) {
    if (root.nodeType !== 1) return;
    const release = img => {
      if (img.isConnected) return;
      observer.unobserve(img);
      observed.delete(img);
    };
    if (root.matches(selector)) release(root);
    root.querySelectorAll(selector).forEach(release);
  }
  const start = () => {
    new MutationObserver(records => {
      for (const record of records) {
        record.removedNodes.forEach(remove);
        record.addedNodes.forEach(scan);
      }
    }).observe(document.body, {childList:true,subtree:true});
    scan(document.body);
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded",start,{once:true});
})();
