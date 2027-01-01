/* Pause optional work while hidden; saves never pass through this scheduler. */
window.CARD_PAGE_LIFECYCLE ||= (() => {
  const jobs = new Set(), watchers = new Set();
  let parked = false, queued = false;
  const active = () => !parked && !document.hidden && navigator.onLine !== false;
  const lastResumeAt = new WeakMap();
  const report = error => window.CARD_DIAGNOSTICS?.report?.(error);
  function notify() {
    if (!active() || queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (!active()) return;
      for (const callback of watchers) {
        try { Promise.resolve(callback()).catch(report); } catch (error) { report(error); }
      }
    });
  }
  function repeat(callback, delay) {
    const job = { timer: null, running: false, stopped: false };
    function arm() {
      clearTimeout(job.timer); job.timer = null;
      if (active() && !job.stopped && !job.running) job.timer = setTimeout(run, delay);
    }
    async function run() {
      clearTimeout(job.timer); job.timer = null;
      if (!active() || job.stopped || job.running) return;
      job.running = true;
      try { await callback(); } catch (error) { report(error); }
      finally { job.running = false; arm(); }
    }
    job.pause = () => { clearTimeout(job.timer); job.timer = null; };
    job.resume = () => {
      const now = Date.now();
      if (delay >= 10000 && now - (lastResumeAt.get(job) || 0) < Math.min(delay, 10000)) { arm(); return; }
      lastResumeAt.set(job, now);
      if (delay >= 10000) { clearTimeout(job.timer); job.timer = setTimeout(run, 100 + Math.random()*700); }
      else void run();
    };
    jobs.add(job); arm();
    return () => { job.stopped = true; job.pause(); jobs.delete(job); };
  }
  function watch(callback) { watchers.add(callback); notify(); return () => watchers.delete(callback); }
  function changed() {
    for (const job of jobs) active() ? void job.resume() : job.pause();
    notify();
  }
  document.addEventListener('visibilitychange', changed);
  window.addEventListener('online', changed);
  window.addEventListener('offline', changed);
  window.addEventListener('pagehide', () => { parked = true; changed(); });
  window.addEventListener('pageshow', () => { if (!parked) return; parked = false; changed(); });
  for (const event of ['card-album-session-changed', 'card-album-view-changed', 'card-ui-settings-changed'])
    document.addEventListener(event, notify);
  return Object.freeze({ active, repeat, watch, notify });
})();
/* Shared transport for public status reads. No authenticated response is cached. */
(() => {
  "use strict";
  if (window.CARD_NETWORK) return;
  window.CARD_BUILD = "v182r40";
  const nativeFetch = window.fetch.bind(window);
  const cache = new Map();
  const flights = new Map();
  const deadlines = new WeakMap();
  const controllers = new Set();
  const refreshes = new WeakMap();
  const locks = new Map();
  const retryable = result => result?.error?.name !== "AbortError" && ([0,408,429,500,502,503,504,520].includes(result?.status ?? 0) || /^(57014|40001|55P03|PGRST00[012]|08[0-9A-Z]{3})$/.test(result?.error?.code || ""));
  // A transport may ignore abort (e.g. a stalled SDK thenable). Limit the
  // caller's wait independently; late results are never applied.
  function raceAbort(task, signal) {
    if (!signal) return Promise.resolve(task);
    if (signal.aborted) {
      Promise.resolve(task).catch(() => {});
      return Promise.reject(signal.reason || new DOMException("Read interrupted", "AbortError"));
    }
    return new Promise((resolve,reject) => {
      let done=false;
      const finish=(fn,value)=>{if(done)return;done=true;signal.removeEventListener("abort",abort);fn(value);};
      const abort=()=>finish(reject,signal.reason || new DOMException("Read interrupted","AbortError"));
      signal.addEventListener("abort",abort,{once:true});
      Promise.resolve(task).then(value=>finish(resolve,value),error=>finish(reject,error));
    });
  }
  function sessionLock(project, callback) {
    if (navigator.locks) {
      // Never release an acquired lock before the actual SDK refresh settles.
      // Only the queue wait is bounded; a cancelled waiter cannot later run.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new DOMException("Refresh lock deadline","TimeoutError")), 15000);
      return navigator.locks.request("card-album-refresh:" + new URL(project).origin, {signal:controller.signal}, () => {
        clearTimeout(timer);
        return callback();
      }).finally(() => clearTimeout(timer));
    }
    const key = new URL(project).origin, prev = locks.get(key) || Promise.resolve();
    const task = prev.catch(()=>{}).then(callback);
    locks.set(key, task);
    task.finally(()=>{ if (locks.get(key) === task) locks.delete(key); }).catch(()=>{});
    return task;
  }
  async function fetchRead(url, options = {}, current = () => true) {
    let response, lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!current() || document.hidden || navigator.onLine === false)
        throw new DOMException("Read interrupted", "AbortError");
      try {
        const controller = new AbortController();
        const signal = options.signal;
        const cancel = () => controller.abort(signal.reason || new DOMException("Read interrupted","AbortError"));
        if (signal?.aborted) cancel();
        else signal?.addEventListener("abort",cancel,{once:true});
        const timer = setTimeout(()=>controller.abort(Object.assign(new DOMException("Read deadline","TimeoutError"),{timeoutMs:8000})),8000);
        deadlines.set(controller.signal,8000);
        try {
          if (controller.signal.aborted) throw controller.signal.reason;
          response = await raceAbort(nativeFetch(url, { ...options, signal:controller.signal }),controller.signal);
        } finally {clearTimeout(timer);signal?.removeEventListener("abort",cancel);}
        if (![408, 429, 500, 502, 503, 504, 520].includes(response.status) || attempt === 2)
          return response;
        lastError = Error("Temporary read failure");
      } catch (error) {
        lastError = error;
        if (attempt === 2 || error?.name === "AbortError" || !current() || document.hidden)
          throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 400 * 2 ** attempt + Math.random() * 250));
    }
    throw lastError || Error("Read unavailable");
  }
  async function readResult(makeRequest, current = () => true) {
    let result; const receipts = new Map();
    function finish(attempt,outcome) { for (const [id,first] of receipts) window.CARD_DIAGNOSTICS?.retryOutcome?.(id,Math.max(0,attempt-first),outcome); return result; }
    for (let i=0;i<3;i++) {
      if (i) await new Promise(r=>setTimeout(r,400*2**(i-1)+Math.random()*250));
      if (!current() || document.hidden || navigator.onLine === false) { result={error:{name:"AbortError",message:"Read interrupted"},status:0}; return finish(i,"failed"); }
      const c = new AbortController(), timer = setTimeout(()=>c.abort(Object.assign(new DOMException("CardAlbumDeadline","TimeoutError"),{timeoutMs:10000})),10000);
      let callerSignal, detach = () => {};
      deadlines.set(c.signal,10000);
      try {
        let request = makeRequest();
        callerSignal = request?.signal;
        if (callerSignal) {
          const cancel = () => c.abort(callerSignal.reason || new DOMException("Read interrupted","AbortError"));
          if (callerSignal.aborted) cancel();
          else {
            callerSignal.addEventListener("abort", cancel, {once:true});
            detach = () => callerSignal.removeEventListener("abort", cancel);
          }
          const callerTimeout = deadlines.get(callerSignal);
          if (callerTimeout > 0) deadlines.set(c.signal, Math.min(10000, callerTimeout));
        }
        if (c.signal.aborted) throw c.signal.reason;
        if (typeof request?.abortSignal === "function") request = request.abortSignal(c.signal);
        result = await raceAbort(request,c.signal);
      } catch (e) { result = {error:e,status:0}; }
      finally { clearTimeout(timer); detach(); }
      if (!current() || callerSignal?.aborted && callerSignal.reason?.name !== "TimeoutError") {
        result={error:{name:"AbortError",message:"Read interrupted"},status:0};
        return finish(i,"failed");
      }
      // A request resolving after its deadline is not a successful read.
      if (c.signal.aborted && !result?.error) result = {error:c.signal.reason,status:0};
      if (result?.error?.card_receipt && !receipts.has(result.error.card_receipt)) receipts.set(result.error.card_receipt,i);
      if (result && !result.error) return finish(i,"recovered");
      if (!result) result={error:{name:"TypeError"},status:0};
      if (!retryable(result)) return finish(i,"failed");
    }
    return finish(2,"failed");
  }
  const policies = new Map([
    ["card_visibility_public_status", 60000],
    ["card_album_site_status", 0],
    ["card_guest_browse_status", 60000],
    ["card_album_maintenance_warning_schedule", 60000],
  ]);
  const assetRoot = new URL(".", document.currentScript.src);
  const UPDATE_CHECK_INTERVAL = 60000;
  let updateCheckedAt = 0;
  let updateShown = false;
  const updateAckKey = "card-album-build-notice-ack-v1";
  const readAck = () => { try { return localStorage.getItem(updateAckKey); } catch { return null; } };
  const writeAck = v => { try { localStorage.setItem(updateAckKey,v); } catch {} };
  async function checkBuild() {
    if (updateShown || document.hidden || navigator.onLine === false ||
        Date.now() - updateCheckedAt < UPDATE_CHECK_INTERVAL) return;
    updateCheckedAt = Date.now();
    try {
      const data = await readBuild();
      const latest = /^v([0-9]+)r([0-9]+)$/.exec(data?.build || "");
      const current = /^v([0-9]+)r([0-9]+)$/.exec(window.CARD_BUILD);
      if (!latest || !current) return;
      const newer = BigInt(latest[1]) > BigInt(current[1]) ||
        (BigInt(latest[1]) === BigInt(current[1]) && BigInt(latest[2]) > BigInt(current[2]));
      if (!newer || !window.CARD_SYSTEM_NOTICE) return;
      if (readAck() === data.build) return;
      updateShown = true;
      window.CARD_SYSTEM_NOTICE.show({id:"build:"+data.build,title:"新しいバージョンがあります",message:"保存中の処理が完了してからページを再読み込みしてください。",version:data.build,reload:true,isLocalAcknowledged:()=>readAck()===data.build,onLocalAcknowledge:()=>writeAck(data.build)});
    } catch {}
  }
  let buildFlight = null;
  async function readBuild() {
    if (navigator.onLine === false) throw Error("offline");
    if (buildFlight) return buildFlight;
    const base = assetRoot.pathname.endsWith("/assets/js/") ? new URL("../../", assetRoot) : assetRoot;
    const url = new URL("build.json", base);
    url.searchParams.set("_check", String(Date.now()));
    buildFlight = fetchRead(url, {
      cache: "no-store", credentials: "omit",
    }).then(async response => {
      if (!response.ok) throw Error("build unavailable");
      const controller = new AbortController();
      const timer = setTimeout(()=>controller.abort(new DOMException("Build response deadline","TimeoutError")),8000);
      let data;
      try { data = await raceAbort(response.json(),controller.signal); } finally { clearTimeout(timer); }
      if (!/^v[0-9]+r[0-9]+$/.test(data?.build || "")) throw Error("invalid build");
      window.CARD_DIAGNOSTICS?.setAssetTelemetryEnabled?.(data.asset_telemetry === true);
      return data;
    }).finally(() => { buildFlight = null; });
    return buildFlight;
  }
  function buildNumber(value) {
    const match = /^v([0-9]+)r([0-9]+)$/.exec(value || "");
    return match ? [BigInt(match[1]), BigInt(match[2])] : null;
  }
  function compareBuild(latest, current) {
    const a = buildNumber(latest), b = buildNumber(current);
    if (!a || !b) return null;
    return a[0] === b[0] ? (a[1] > b[1] ? 1 : a[1] < b[1] ? -1 : 0) : a[0] > b[0] ? 1 : -1;
  }
  let pendingSaves = 0;
  document.addEventListener("card-album-operation-start", () => { pendingSaves++; });
  document.addEventListener("card-album-operation-finished", () => { pendingSaves = Math.max(0, pendingSaves - 1); });
  const panels = new WeakSet();
  function mountVersionPanels() {
    for (const box of document.querySelectorAll("[data-card-version]")) {
      if (panels.has(box)) continue;
      panels.add(box);
      box.innerHTML = '<button type="button" data-version-check aria-label="バージョンの更新状態を再確認"><span class="card-version-number"><span>バージョン</span><strong data-current-build></strong></span><span data-version-state role="status" aria-live="polite">確認前</span></button><p data-version-message role="status" aria-live="polite"></p><div class="card-version-actions"><button type="button" data-version-update disabled>更新する</button></div>';
      const current = box.querySelector("[data-current-build]");
      const badge = box.querySelector("[data-version-state]");
      const message = box.querySelector("[data-version-message]");
      const check = box.querySelector("[data-version-check]");
      const update = box.querySelector("[data-version-update]");
      current.textContent = window.CARD_BUILD || "確認できません";
      let latestBuild = null;
      let checking = false;
      async function inspect() {
        if (checking) return;
        checking = true;
        check.disabled = true;
        update.disabled = true;
        box.setAttribute("aria-busy", "true");
        badge.textContent = "確認中";
        message.textContent = "最新の公開バージョンを確認しています…";
        box.dataset.state = "checking";
        try {
          const [result] = await Promise.allSettled([
            readBuild(),
            new Promise(resolve => setTimeout(resolve, 1500)),
          ]);
          if (result.status === "rejected") throw result.reason;
          const data = result.value;
          if (!box.isConnected) return;
          latestBuild = data.build;
          const order = compareBuild(latestBuild, window.CARD_BUILD);
          badge.textContent = order === 0 ? "最新です" : order === 1 ? "更新があります" : "配信確認中";
          message.textContent = order === 0 ? "最新のバージョンを利用しています。" : order === 1
            ? "更新するとページを再読み込みします。" : "配信の切り替え中です。少し時間をおいて確認してください。";
          box.dataset.state = order === 0 ? "current" : order === 1 ? "available" : "checking";
          update.disabled = order !== 1;
        } catch {
          if (!box.isConnected) return;
          badge.textContent = "確認できません";
          message.textContent = navigator.onLine === false ? "通信に接続されていません。接続後に再度確認してください。" : "更新状態を確認できませんでした。時間をおいて再度お試しください。";
          box.dataset.state = "error";
        } finally {
          checking = false;
          check.disabled = false;
          box.removeAttribute("aria-busy");
        }
      }
      check.onclick = inspect;
      update.onclick = () => {
        if (update.disabled || compareBuild(latestBuild, window.CARD_BUILD) !== 1) return;
        const visibleBusy = [...document.querySelectorAll('[aria-busy="true"]')]
          .some(node => !box.contains(node) && node.getClientRects().length && !node.closest("[hidden]"));
        if (pendingSaves || window.CARD_QUANTITY_RECOVERY?.busy?.() || window.CARD_NOTICE_CONTEXT?.().busy || visibleBusy) {
          message.textContent = "保存中の処理があります。完了してから、もう一度お試しください。";
          return;
        }
        update.disabled = true;
        message.textContent = "最新バージョンを読み込みます…";
        const target = new URL(location.href);
        target.searchParams.set("_build", latestBuild);
        history.replaceState(history.state, "", target.href);
        location.reload();
      };
      void inspect();
    }
  }
  function setupVersionPanels() {
    const style = document.createElement("style");
    style.textContent = `
      [data-card-version]{margin-top:24px;border:1px solid var(--line,#efdce7);border-radius:14px;font-family:inherit}
      [data-card-version] [data-version-check]{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;width:100%;min-height:54px;padding:16px 18px;border:0;border-radius:14px;background:transparent;box-shadow:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
      [data-card-version] [data-version-check]:disabled{opacity:1;cursor:wait}
      .card-version-number{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
      .card-version-number>span{font-size:12px;opacity:.7}
      [data-current-build]{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
      [data-version-state]{font-size:11px;color:var(--muted,#77697b)}
      [data-card-version][data-state=current] [data-version-state]{color:#347557}
      [data-card-version][data-state=available] [data-version-state]{color:var(--accent,#ce6594)}
      [data-card-version] [data-version-message]{font-size:12px;line-height:1.7;margin:0 18px 12px}
      [data-card-version][data-state=current] [data-version-message],
      [data-card-version][data-state=checking] [data-version-message]{display:none}
      .card-version-actions{display:none;justify-content:flex-end;margin:0 18px 10px}
      [data-card-version][data-state=available] .card-version-actions{display:flex}
      [data-card-version] [data-version-update]{min-height:40px;padding:8px 0 4px;border:0;border-radius:4px;background:transparent;box-shadow:none;color:var(--accent,#ce6594);font:inherit;font-size:12px;cursor:pointer}
      [data-card-version] [data-version-update]:disabled{opacity:.45;cursor:default}
      [data-card-version] button:focus-visible{outline:2px solid var(--accent,#ce6594);outline-offset:3px}
    `;
    document.head.append(style);
    new MutationObserver(mountVersionPanels).observe(document.body, {childList:true,subtree:true});
    mountVersionPanels();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupVersionPanels, {once:true});
  else setupVersionPanels();

  window.CARD_PAGE_LIFECYCLE.repeat(checkBuild, UPDATE_CHECK_INTERVAL);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", checkBuild, { once: true });
  } else {
    void checkBuild();
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void checkBuild(); });
  let lastResume = 0;
  function cancelled() {
    return new DOMException("CardAlbumSuperseded", "AbortError");
  }
  function keyFor(input, options) {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, location.href);
    const name = url.pathname.split("/").pop();
    const headers = new Headers(options.headers || (input instanceof Request ? input.headers : undefined));
    const method = (options.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url.origin) ||
        !url.pathname.startsWith("/rest/v1/rpc/") || method !== "POST" ||
        !policies.has(name) || (headers.has("Authorization") &&
          headers.get("Authorization") !== "Bearer " + headers.get("apikey"))) return null;
    const body = options.body;
    if (input instanceof Request || (body !== undefined && body !== "{}")) return null;
    return { key: url.href + "|" + headers.get("apikey"), ttl: policies.get(name) };
  }
  function waitFor(entry, signal) {
    if (signal?.aborted) return Promise.reject(signal.reason || cancelled());
    entry.waiters++;
    return new Promise((resolve, reject) => {
      let done = false;
      const finish = (callback, value) => {
        if (done) return;
        done = true;
        signal?.removeEventListener("abort", abort);
        if (--entry.waiters === 0 && !entry.settled) entry.controller.abort(cancelled());
        callback(value);
      };
      const abort = () => finish(reject, signal.reason || cancelled());
      signal?.addEventListener("abort", abort, { once: true });
      entry.promise.then(value => finish(resolve, value.clone()), error => finish(reject, error));
    });
  }
  window.fetch = function(input, options = {}) {
    let policy;
    try { policy = keyFor(input, options); } catch {}
    if (!policy) return nativeFetch(input, options);
    const signal = options.signal;
    if (signal?.aborted) return Promise.reject(signal.reason || cancelled());
    const cached = cache.get(policy.key);
    if (cached && cached.expires > Date.now()) return Promise.resolve(cached.response.clone());
    if (document.hidden) return Promise.reject(cancelled());
    let entry = flights.get(policy.key);
    // A foreground request must not join a flight cancelled by page hiding or its last waiter.
    if (entry?.controller.signal.aborted) entry = null;
    if (!entry) {
      const controller = new AbortController();
      // Preserve the originating deadline for transport diagnostics.
      if (signal && deadlines.has(signal)) deadlines.set(controller.signal, deadlines.get(signal));
      controllers.add(controller);
      entry = { controller, waiters: 0, settled: false, promise: null };
      const pending = entry;
      pending.promise = Promise.resolve().then(async () => {
        await window.CARD_NETWORK.resumeDelay();
        if (controller.signal.aborted) throw controller.signal.reason;
        return nativeFetch(input, { ...options, signal: controller.signal });
      }).then(async response => {
        if (response.ok && !controller.signal.aborted) {
          // Invalid or non-JSON responses must reach the original caller unchanged.
          let data;
          try { data = await raceAbort(response.clone().json(),controller.signal); } catch { return response; }
          let ttl = policy.ttl;
          if (data?.next_transition) {
            const remaining = Date.parse(data.next_transition) - Date.parse(data.server_time);
            if (Number.isFinite(remaining)) ttl = Math.min(ttl, Math.max(0, remaining));
          }
          if (ttl > 0) cache.set(policy.key, { response: response.clone(), expires: Date.now() + ttl });
          if (cache.size > 12) cache.delete(cache.keys().next().value);
        }
        return response;
      }).finally(() => {
        pending.settled = true;
        controllers.delete(controller);
        if (flights.get(policy.key) === pending) flights.delete(policy.key);
      });
      flights.set(policy.key, pending);
    }
    return waitFor(entry, signal);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      for (const controller of controllers) controller.abort(cancelled());
      return;
    }
    lastResume = Date.now();
  });
  window.CARD_NETWORK = Object.freeze({
    trackDeadline(signal, milliseconds) { if (signal) deadlines.set(signal, milliseconds); },
    timeoutFor(signal) { return deadlines.get(signal) || 0; },
    inheritDeadline(from, to) { if (from && to) deadlines.set(to, deadlines.get(from) || 0); },
    async resumeDelay() {
      if (Date.now() - lastResume < 3000)
        await new Promise(resolve => setTimeout(resolve, 150 + Math.random() * 900));
    },
    readResult, fetchRead, sessionLock, raceAbort,
    refreshSession(client, project, before, stored, current = () => true) {
      const existing = refreshes.get(client);
      if (existing && existing.before?.user?.id === before?.user?.id &&
          existing.before?.access_token === before?.access_token) return existing.promise;
      const refresh = async () => {
        if (!current()) return {data:{session:null},error:{name:"AbortError"}};
        const latest = stored?.();
        if (before && latest?.user?.id === before.user?.id && latest.access_token !== before.access_token && latest.expires_at*1000 > Date.now()+30000) return client.auth.getSession();
        if (stored && (!latest || latest.user?.id !== before?.user?.id)) return {data:{session:null},error:{name:"AbortError"}};
        const result = await client.auth.refreshSession();
        if (!current()) return {data:{session:null},error:{name:"AbortError"}};
        if (result?.error) {
          const after = stored?.();
          if (after?.user?.id === before?.user?.id && after?.access_token !== before?.access_token && after?.expires_at*1000 > Date.now()+30000) return client.auth.getSession();
        }
        return result;
      };
      const promise = sessionLock(project, refresh);
      const entry = {before, promise};
      refreshes.set(client, entry);
      promise.finally(() => { if (refreshes.get(client) === entry) refreshes.delete(client); }).catch(() => {});
      return promise;
    },
  });
})();
