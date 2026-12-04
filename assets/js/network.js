/* Shared transport for public status reads. No authenticated response is cached. */
(() => {
  "use strict";
  if (window.CARD_NETWORK) return;
  window.CARD_BUILD = "v181r73";
  const nativeFetch = window.fetch.bind(window);
  const cache = new Map();
  const flights = new Map();
  const deadlines = new WeakMap();
  const controllers = new Set();
  const refreshes = new WeakMap();
  const policies = new Map([
    ["card_visibility_public_status", 60000],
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
      const base = assetRoot.pathname.endsWith("/assets/js/") ? new URL("../../", assetRoot) : assetRoot;
      const response = await nativeFetch(new URL("build.json", base), {
        cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return;
      const data = await response.json();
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
  setInterval(checkBuild, UPDATE_CHECK_INTERVAL);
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
    if (!entry) {
      const controller = new AbortController();
      controllers.add(controller);
      entry = { controller, waiters: 0, settled: false, promise: null };
      const pending = entry;
      pending.promise = Promise.resolve().then(async () => {
        await window.CARD_NETWORK.resumeDelay();
        if (controller.signal.aborted) throw controller.signal.reason;
        return nativeFetch(input, { ...options, signal: controller.signal });
      }).then(async response => {
        if (response.ok) {
          const data = await response.clone().json();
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
    refreshSession(client, project) {
      if (refreshes.has(client)) return refreshes.get(client);
      const refresh = () => client.auth.refreshSession();
      const promise = navigator.locks
        ? navigator.locks.request("card-album-refresh:" + project, refresh)
        : Promise.resolve().then(refresh);
      refreshes.set(client, promise);
      promise.finally(() => { if (refreshes.get(client) === promise) refreshes.delete(client); }).catch(() => {});
      return promise;
    },
  });
})();
