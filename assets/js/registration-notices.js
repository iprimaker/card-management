/* Registration additions use the existing notification dialog and public feed. */
(() => {
  'use strict';
  const duration = 3 * 24 * 60 * 60 * 1000;
  const refreshInterval = 5 * 60 * 1000;
  const scopes = new Set(['encore', 'onegai', 'aipri', 'verse-onegai', 'verse-himitsu', 'primagi', 'verse-primagi', 'all']);
  const memory = new Set(), queued = new Map();
  let entries = [], flight, nextCheck = 0, failures = 0, legacyUntil = 0;
  const seenKey = (entry, series) => 'card-registration-notice:' + entry.id + ':' + series;
  function seen(entry, series) {
    const key = seenKey(entry, series);
    try { return memory.has(key) || localStorage.getItem(key) === '1'; }
    catch { return memory.has(key); }
  }
  function consume(items, series) {
    for (const entry of items) {
      const key = seenKey(entry, series);
      memory.add(key);
      try { localStorage.setItem(key, '1'); } catch { /* Private storage: once in this page. */ }
    }
  }
  function targets(entry) {
    const summary = String(entry.summary || '').normalize('NFKC');
    // Corrections and historical snapshots are not announcements of new additions.
    if (!/(?:追加|登録)/u.test(summary) || /既存登録分|補完|修正|情報を更新|登録済み/u.test(summary)) return [];
    if (/アイカツ[!！]?アンコール/u.test(summary)) return ['encore'];
    const family = /おねがい(?:アイプリ)?/u.test(summary) ? 'onegai'
      : /ひみつ(?:の)?(?:アイプリ)?/u.test(summary) ? 'himitsu' : null;
    if (family) {
      const verse = /バース/u.test(summary);
      const coordinate = /コーデ/u.test(summary);
      const mixed = /カード(?:と|・|及び|および)コーデ|コーデ(?:と|・|及び|および)カード/u.test(summary);
      const result = [];
      if (!verse && (!coordinate || mixed)) result.push(family === 'onegai' ? 'onegai' : 'aipri');
      if (verse || coordinate) result.push('verse-' + family);
      return result;
    }
    if (/プリマジ/u.test(summary)) return ['primagi', 'verse-primagi'];
    if (/アイカツ/u.test(summary)) return ['all'];
    return [];
  }
  function enqueue(series) {
    const now = Date.now();
    const items = entries.filter(entry => {
      const start = Date.parse(entry.updated_on);
      return start <= now && now < start + duration && targets(entry).includes(series) && !seen(entry, series);
    });
    if (!items.length) return;
    // Keep one pending slot per screen, so refreshes replace overlapping batches.
    // An already open dialog retains its own snapshot until it is closed.
    const id = 'registration:' + series;
    const ids = items.map(entry => String(entry.id)).sort();
    if (JSON.stringify(queued.get(id)) === JSON.stringify(ids)) return;
    const kind = series.startsWith('verse-') || series === 'primagi' ? 'コーデ' : 'カード';
    const titles = [...new Set(items.map(entry => String(entry.summary).trim()))];
    queued.set(id, ids);
    window.CARD_SYSTEM_NOTICE.show({
      id, series, type: 'notice', repeat: 'once', acknowledgeOnDisplay: true,
      title: kind + '追加のお知らせ',
      message: '以下の' + kind + 'を追加しました。\n\n' + titles.map(text => '・' + text).join('\n'),
      supplement: '詳しくはカード登録情報をご確認ください。',
      // Stop displaying the group as soon as its earliest member expires.
      ends: new Date(Math.min(...items.map(entry => Date.parse(entry.updated_on) + duration))).toISOString(),
      isLocalAcknowledged: () => items.every(entry => seen(entry, series)),
      onLocalAcknowledge: () => consume(items, series),
    });
  }
  const lightRPC = 'card_album_registration_notices_v182';
  const legacyRPC = 'card_album_registration_feed';
  async function fetchRead(url, options, attempts = 3) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (document.hidden || navigator.onLine === false) throw Error('Registration refresh deferred');
      try {
        const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
        if (![408, 429, 500, 502, 503, 504, 520].includes(response.status) || attempt === attempts - 1)
          return response;
        lastError = Error('Temporary registration feed failure');
      } catch (error) {
        lastError = error;
        if (attempt === attempts - 1 || error?.name === 'AbortError') throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 350 * 2 ** attempt + Math.random() * 250));
    }
    throw lastError || Error('Registration feed unavailable');
  }
  async function requestPage(rpc, cursor) {
    if (document.hidden || navigator.onLine === false) throw Error('Registration refresh deferred');
    const response = await fetchRead('https://dwhlljqfredkiijrimwe.supabase.co/rest/v1/rpc/' + rpc, {
      method: 'POST', credentials: 'omit', cache: 'no-store',
      headers: { apikey: 'sb_publishable_DI0p9r9UnHDZXryphpWCxg_ZhO8Bc8u', 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_before: cursor, p_limit: 50 }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      // Only an explicitly missing RPC permits legacy fallback. Never bypass a
      // disabled catalog, an authorization failure or a temporary outage.
      if (rpc === lightRPC && ((response.status === 404 && error?.code === 'PGRST202') ||
          (response.status === 404 && error?.code === '42883'))) return null;
      throw Object.assign(Error('Registration feed unavailable'), { status: response.status });
    }
    const data = await response.json();
    if (!Array.isArray(data?.updates)) throw Error('Invalid registration feed');
    return data;
  }
  async function collect(rpc) {
    const collected = [], cursors = new Set();
    let cursor = null;
    do {
      const data = await requestPage(rpc, cursor);
      if (data === null) return null;
      const page = data.updates.filter(entry => entry && /^(?:\d+)$/.test(String(entry.id)) &&
        Number.isFinite(Date.parse(entry.updated_on)) && typeof entry.summary === 'string');
      if (page.length !== data.updates.length) throw Error('Invalid registration entry');
      collected.push(...page);
      // Legacy history is sorted by sort group, then date. The dedicated
      // endpoint already excludes snapshots, future and expired entries.
      if (!page.length || (rpc === legacyRPC && page.some(entry =>
        /既存登録分/u.test(entry.summary || '') || Date.parse(entry.updated_on) + duration <= Date.now()))) break;
      cursor = data.next_before ?? null;
      if (cursor !== null && (!/^(?:\d+)$/.test(String(cursor)) || cursors.has(String(cursor))))
        throw Error('Invalid registration cursor');
      cursors.add(String(cursor));
    } while (cursor !== null);
    return collected;
  }
  async function refresh() {
    let collected;
    if (Date.now() < legacyUntil) collected = await collect(legacyRPC);
    else {
      collected = await collect(lightRPC);
      if (collected === null) {
        // Staged application and old database remain compatible during rollout.
        legacyUntil = Date.now() + 30 * 60 * 1000;
        collected = await collect(legacyRPC);
      }
    }
    entries = collected;
    const published = new Set(entries.map(entry => String(entry.id)));
    for (const [id, ids] of queued) {
      if (ids.some(value => !published.has(value))) {
        window.CARD_SYSTEM_NOTICE.remove(id);
        queued.delete(id);
      }
    }
  }
  function tick() {
    const context = window.CARD_NOTICE_CONTEXT?.();
    if (document.hidden || navigator.onLine === false || !context?.ready || !scopes.has(context.series) || !window.CARD_SYSTEM_NOTICE) return;
    enqueue(context.series);
    if (flight || Date.now() < nextCheck) return;
    nextCheck = Date.now() + refreshInterval;
    flight = refresh().then(() => {
      failures = 0;
      const current = window.CARD_NOTICE_CONTEXT?.();
      if (!document.hidden && current?.ready && scopes.has(current.series)) enqueue(current.series);
    }).catch(error => {
      if (error?.status === 401 || error?.status === 403) {
        // Permission or public-state rejection is distinct from a network error.
        entries = [];
        for (const id of queued.keys()) window.CARD_SYSTEM_NOTICE.remove(id);
        queued.clear();
      }
      // Optional announcement failures must not interrupt card viewing or saving.
      nextCheck = Date.now() + Math.min(30 * 60 * 1000, refreshInterval * 2 ** failures++);
    }).finally(() => { flight = null; });
  }
  document.addEventListener('DOMContentLoaded', () => {
    window.CARD_PAGE_LIFECYCLE.watch(tick);
    window.CARD_PAGE_LIFECYCLE.repeat(tick, 2000);
    window.addEventListener('online', () => { nextCheck = 0; tick(); });
    window.addEventListener('storage', tick);
    tick();
  }, { once: true });
})();
