const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/image-export.js'), 'utf8');
function environment(outcomes) {
  const requests = [], delays = [], timers = new Set();
  let active = true;
  const schedule = (fn, ms) => {
    delays.push(ms);
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms >= 10000 ? 5 : 0);
    timers.add(timer); return timer;
  };
  class Image {
    naturalWidth = 240; naturalHeight = 336;
    set src(url) {
      if (!url) return;
      requests.push(url);
      const outcome = outcomes.shift() || 'success';
      if (outcome === 'timeout') return;
      queueMicrotask(() => {
        if (outcome === 'cancel') { active = false; this.onerror?.(); }
        else if (outcome === 'error') this.onerror?.();
        else if (outcome === 'zero') { this.naturalWidth = 0; this.onload?.(); }
        else this.onload?.();
      });
    }
  }
  const window = {CARD_RUNTIME: {modules: {}, loadModule() {}, ensureQRBundle() {}, ensureQREncoder() {}}};
  const context = vm.createContext({window, Image, URL, URLSearchParams,
    navigator: {onLine: true}, location: {href: 'https://album.test/', origin: 'https://album.test'},
    document: {}, setTimeout: schedule, clearTimeout, console});
  vm.runInContext(source, context);
  window.CARD_RUNTIME.modules['trade-image-export.js']();
  return {api: window.CARD_TRADE_IMAGE, requests, delays, context, current: () => active,
    stop() { active = false; }, close() { for (const timer of timers) clearTimeout(timer); }};
}
async function test(outcomes, run) { const e = environment(outcomes); try { await run(e); } finally { e.close(); } }
(async () => {
  await test(['error','success'], async e => {
    const image = await e.api.loadPublicImage('https://public.test/card.png');
    assert.equal(e.requests.length, 2);
    assert.equal(await e.api.loadPublicImage('https://public.test/card.png'), image);
    assert.equal(e.requests.length, 2, 'successful image stays cached');
    assert.deepEqual(e.delays, [25000,500,10000]);
    assert(e.requests.every(url => new URL(url).hostname === 'wsrv.nl'));
  });
  await test(['error','zero','success'], async e => {
    const [a,b] = await Promise.all([e.api.loadPublicImage('/same.png'),e.api.loadPublicImage('/same.png')]);
    assert.equal(a,b); assert.equal(e.requests.length,3,'concurrent retries share pending requests');
  });
  await test(['error','error','error','success'], async e => {
    await assert.rejects(e.api.loadPublicImage('/failed.png'));
    assert.equal(e.requests.length,3,'initial request plus at most two retries');
    await e.api.loadPublicImage('/failed.png');
    assert.equal(e.requests.length,4,'failed promise is evicted for manual retry');
  });
  await test(['timeout','success'], async e => {
    await e.api.loadPublicImage('/slow.png'); assert.equal(e.requests.length,2);
  });
  await test(['cancel'], async e => {
    await assert.rejects(e.api.loadPublicImage('/cancel.png', e.current), {name:'AbortError'});
    assert.equal(e.requests.length,1);
  });
  await test(['error'], async e => {
    const pending = e.api.loadPublicImage('/offline.png');
    e.context.navigator.onLine = false;
    await assert.rejects(pending); assert.equal(e.requests.length,1);
  });
  await test([], async e => {
    e.stop(); await assert.rejects(e.api.loadPublicImage('/never.png',e.current), {name:'AbortError'});
    await assert.rejects(e.api.loadPublicImage('javascript:alert(1)'));
    await assert.rejects(e.api.loadPublicImage('http://['));
    assert.equal(e.requests.length,0); assert.equal(e.delays.length,0);
  });
  await test(['error','success'], async e => {
    await e.api.preloadPublicImages(['/prefetch.png']);
    assert.equal(e.requests.length,1,'background prefetch does not multiply retries');
    await e.api.loadPublicImage('/prefetch.png'); assert.equal(e.requests.length,2);
  });
  await test(['error','success','success'], async e => {
    const share = fs.readFileSync(path.join(__dirname, '../assets/js/image-share.js'), 'utf8');
    const start = share.indexOf('      const imageSources =');
    const end = share.indexOf('      function showProgress(', start);
    assert.ok(start >= 0 && end > start);
    const progress = [];
    Object.assign(e.context, {imageConcurrency: 12, loadExporter: async () => e.api,
      items: [{image: '/recover.png'}, {collage: ['/steady.png','/recover.png']}],
      current: e.current, progress: (...args) => progress.push(args)});
    const images = await vm.runInContext(share.slice(start,end) + '\nloadPageImages(items,current,progress)', e.context);
    assert.equal(images.size,2); assert(images.has('/recover.png')); assert(images.has('/steady.png'));
    assert.equal(e.requests.length,3,'shared-image worker retries only the failed source');
    assert.deepEqual(progress,[[0,2],[1,2],[2,2]],'progress advances once per final source result');
  });
  console.log('PASS image recovery, cache/deduplication, retry cap, manual retry, timeout, cancellation, offline, invalid URLs and prefetch');
})().catch(error => { console.error(error); process.exitCode = 1; });
