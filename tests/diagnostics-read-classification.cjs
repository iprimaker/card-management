const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/diagnostics.js'), 'utf8');
const origin = 'https://dwhlljqfredkiijrimwe.supabase.co';

async function check(operation, expected, mode) {
  const reports = [], events = {}, timers = new Set();
  const add = (name, fn) => (events[name] ||= []).push(fn);
  const schedule = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id); return id;
  };
  const nativeFetch = async (url, options) => {
    if (String(url).includes('/functions/')) {
      reports.push(JSON.parse(options.body).report);
      return Response.json({accepted: true});
    }
    return Response.json({code: '57014', message: 'query canceled'}, {status: 500});
  };
  const window = {
    fetch: nativeFetch, addEventListener: add, CARD_BUILD: 'v182r2',
    APP_CONFIG: {supabaseUrl: origin, supabaseKey: 'test'},
  };
  const context = vm.createContext({
    window, document: {hidden: false}, navigator: {onLine: true},
    location: {href: 'https://iprimaker.github.io/card-management/'},
    Request, Response, Headers, URL, AbortController, DOMException,
    TextDecoder, Uint8Array, atob, performance,
    crypto: require('node:crypto').webcrypto,
    setTimeout: schedule, clearTimeout,
  });
  try {
    vm.runInContext(source, context);
    if (mode === 'fetch') {
      await window.fetch(origin + '/rest/v1/rpc/' + operation, {method: 'POST', body: '{}'});
    } else {
      const client = window.CARD_DIAGNOSTICS.wrapClient({rpc(name) {
        return {url: origin + '/rest/v1/rpc/' + name, method: 'POST',
          then(resolve) { return Promise.resolve({status: 500, error: {code: '57014'}}).then(resolve); }};
      }}, origin);
      await client.rpc(operation, {});
    }
    for (const flush of events.pagehide || []) flush();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(reports.length, `${mode} ${operation}: expected a failure report`);
    for (const report of reports) {
      assert.equal(report.operation, operation);
      assert.equal(report.telemetry.operation_kind, expected);
      assert.equal(report.telemetry.save_outcome, expected === 'read' ? 'not_applicable' : 'unconfirmed');
    }
  } finally {
    for (const timer of timers) clearTimeout(timer);
  }
}

(async () => {
  for (const mode of ['fetch', 'sdk']) {
    for (const operation of ['card_album_registration_feed', 'card_qr_limit_notices', 'card_contact_replies'])
      await check(operation, 'read', mode);
    for (const operation of ['card_qr_save', 'card_verse_change_quantity_once'])
      await check(operation, 'write', mode);
  }
  console.log('PASS read-only feed/notices/replies and real writes in fetch and SDK diagnostics (10 scenarios)');
})().catch(error => { console.error(error); process.exitCode = 1; });
