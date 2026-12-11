/* Registration additions use the existing notification dialog and public feed. */
(() => {
  'use strict';
  const duration = 3 * 24 * 60 * 60 * 1000;
  const refreshInterval = 5 * 60 * 1000;
  const scopes = new Set(['encore', 'onegai', 'aipri', 'verse-onegai', 'verse-himitsu', 'primagi', 'verse-primagi', 'all']);
  const memory = new Set(), queued = new Map();
  let entries = [], flight, nextCheck = 0, failures = 0;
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
  function label(entry) {
    return String(entry.summary || '').normalize('NFKC')
      .replace(/[（(][^）)]*[）)]/gu, '')
      .replace(/(?:を)?(?:仮)?(?:追加|登録).*$/u, '')
      .replace(/の(?:パラレル|シークレット|ミラクル)?(?:カード(?:と|・|及び|および)コーデ|コーデ(?:と|・|及び|および)カード|カード|コーデ)$/u, '')
      .replace(/^おねがいアイプリ\s*/u, 'おねがい')
      .replace(/^ひみつのアイプリ\s*/u, 'ひみつ')
      .trim();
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
    const labels = [...new Set(items.map(label).filter(Boolean))];
    if (!labels.length) return;
    queued.set(id, ids);
    window.CARD_SYSTEM_NOTICE.show({
      id, series, type: 'notice', repeat: 'once', acknowledgeOnDisplay: true,
      title: kind + '追加のお知らせ',
      message: '以下の' + kind + 'を追加しました。\n\n' + labels.map(text => '・' + text).join('\n'),
      supplement: '詳しくはカード登録情報をご確認ください。',
      // Stop displaying the group as soon as its earliest member expires.
      ends: new Date(Math.min(...items.map(entry => Date.parse(entry.updated_on) + duration))).toISOString(),
      isLocalAcknowledged: () => items.every(entry => seen(entry, series)),
      onLocalAcknowledge: () => consume(items, series),
    });
  }
  async function refresh() {
    const collected = [], cursors = new Set();
    let cursor = null;
    do {
      const response = await fetch('https://dwhlljqfredkiijrimwe.supabase.co/rest/v1/rpc/card_album_registration_feed', {
        method: 'POST', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(8000),
        headers: { apikey: 'sb_publishable_DI0p9r9UnHDZXryphpWCxg_ZhO8Bc8u', 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_before: cursor, p_limit: 50 }),
      });
      if (!response.ok) throw new Error('Registration feed unavailable');
      const data = await response.json();
      if (!Array.isArray(data?.updates)) throw new Error('Invalid registration feed');
      const page = data.updates.filter(entry => entry && /^(?:\d+)$/.test(String(entry.id)));
      collected.push(...page);
      // The feed orders new additions by updated_on DESC, then historical snapshots.
      if (!page.length || page.some(entry => /既存登録分/u.test(entry.summary || '') || Date.parse(entry.updated_on) + duration <= Date.now())) break;
      cursor = data.next_before ?? null;
      if (cursor !== null && cursors.has(String(cursor))) throw new Error('Repeated registration cursor');
      cursors.add(String(cursor));
    } while (cursor !== null);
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
    }).catch(() => {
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
