const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const now = Date.parse('2026-12-11T09:00:00Z');
const hour = 3600000;
const entry = (id, summary, age = 1) => ({ id, summary, updated_on: new Date(now - age * hour).toISOString(), details: ['個別のカード名と枚数を表示しない'] });
const initial = [
  entry(201, 'アイカツ！アンコール 2弾のカードを追加（6枚）'),
  entry(200, 'おねがいアイプリバースのチャンスコーデを登録（15種）'),
  entry(199, 'おねがいアイプリ ミルフィーカード Vol.3のカードとコーデを追加'),
  entry(198, 'おねがいアイプリ ミルフィーカード Vol.2のコーデを追加（8種）'),
  entry(197, 'アイカツ！アンコール 2弾のカードを追加（5枚）'),
  entry(196, 'おねがいアイプリ 5だんのカードを追加（2枚）', 72),
  entry(195, 'おねがいアイプリ 6だんのカードを追加（2枚）', -1),
  entry(194, 'おねがいアイプリ 登録済みカードの情報を更新'),
  entry(193, 'ひみつのアイプリ 6だんのカードを追加（2枚）'),
  entry(192, 'ひみつのアイプリバース 6だんのコーデを追加（2種）'),
];

(async () => {
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.error('Browser error:', error.message); });
    page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
    await page.route('http://localhost/**', route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.startsWith('/assets/')) return route.fulfill({
        contentType: pathname.endsWith('.css') ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8',
        body: fs.readFileSync(path.join(root, pathname), 'utf8')
      });
      return route.fulfill({ contentType: 'text/html', body: '<html><body><button id="busy">保存</button></body></html>' });
    });
    async function setup(series = null, data = initial) {
      await page.goto('http://localhost/');
      await page.evaluate(({ now, series, data }) => {
        window.now = now;
        const realNow = Date.now.bind(Date), started = realNow();
        Date.now = () => window.now + realNow() - started;
        window.scope = series;
        window.saving = false;
        window.feed = data;
        window.reads = 0;
        window.jobs = [];
        window.CARD_BUILD = 'v181r114';
        window.CARD_NOTICE_CONTEXT = () => ({ ready: true, signedIn: true, series: window.scope, busy: window.saving });
        window.CARD_PAGE_LIFECYCLE = { watch: fn => { window.jobs.push(fn); fn(); }, repeat: fn => window.jobs.push(fn) };
        window.tick = () => window.jobs.forEach(fn => fn());
        window.fetch = async input => {
          const registration = String(input).includes('card_album_registration_feed');
          if (registration) window.reads++;
          return new Response(JSON.stringify(registration ? { updates: window.feed, next_before: null } : { notices: [] }));
        };
      }, { now, series, data });
      await page.addStyleTag({ url: 'http://localhost/assets/css/system-notices.css' });
      await page.addScriptTag({ url: 'http://localhost/assets/js/system-notices.js' });
      await page.addScriptTag({ url: 'http://localhost/assets/js/registration-notices.js' });
      await page.evaluate(() => document.dispatchEvent(new Event('DOMContentLoaded')));
    }
    const open = () => page.locator('#card-system-notice[open]');
    async function switchTo(series) {
      await page.evaluate(value => { window.scope = value; window.tick(); }, series);
    }
    await setup();
    assert.equal(await page.evaluate(() => window.reads), 0, 'no feed request on selection screen');
    await switchTo('onegai');
    await page.waitForTimeout(1500);
    await open().waitFor();
    console.log('PASS initial card notice');
    assert.equal(await open().locator('h2').innerText(), 'カード追加のお知らせ');
    const cardText = await open().locator('[data-message]').innerText();
    assert.equal(cardText, '以下のカードを追加しました。\n\n・おねがいアイプリ ミルフィーカード Vol.3のカードとコーデを追加');
    assert.equal(await open().locator('[data-supplement]').innerText(), '詳しくはカード登録情報をご確認ください。');
    assert.equal(await open().locator('[data-later]').isVisible(), false);
    assert.equal(await open().locator('[data-action]').innerText(), '確認しました');
    assert.equal(await open().evaluate(element => element.scrollWidth <= element.clientWidth), true, 'mobile modal fits');
    // Reload without acknowledgement: displaying the announcement already consumes it.
    await setup('onegai');
    await page.waitForTimeout(1400);
    assert.equal(await open().count(), 0, 'no repeat after reload before clicking close');
    console.log('PASS reload before acknowledgement');
    await switchTo('verse-onegai');
    await open().waitFor();
    assert.equal(await open().locator('h2').innerText(), 'コーデ追加のお知らせ');
    const coordinateText = await open().locator('[data-message]').innerText();
    assert.ok(coordinateText.includes('チャンスコーデ'));
    assert.ok(coordinateText.includes('Vol.2') && coordinateText.includes('Vol.3'));
    assert.ok(coordinateText.includes('（15種）') && !coordinateText.includes('個別'));
    await switchTo(null);
    await page.waitForTimeout(50);
    await switchTo('verse-onegai');
    assert.equal(await open().count(), 0, 'no repeat after screen switch');
    console.log('PASS mixed additions and screen switch');
    await switchTo('encore');
    await open().waitFor();
    assert.equal(await open().locator('[data-message]').innerText(), '以下のカードを追加しました。\n\n・アイカツ！アンコール 2弾のカードを追加（6枚）\n・アイカツ！アンコール 2弾のカードを追加（5枚）');
    await open().locator('[data-close]').click();
    await switchTo('aipri');
    await open().waitFor();
    assert.ok((await open().locator('[data-message]').innerText()).includes('ひみつのアイプリ 6だんのカードを追加（2枚）'));
    await open().locator('[data-action]').click();
    await switchTo('verse-himitsu');
    await open().waitFor();
    assert.equal(await open().locator('h2').innerText(), 'コーデ追加のお知らせ');
    await open().locator('[data-action]').click();
    // New updates may notify again; saving delays display and expiry is checked at display time.
    await switchTo('onegai');
    await page.evaluate(({ item, now }) => { window.saving = true; window.now = now + 6 * 60000; window.feed = [item]; window.tick(); }, { item: entry(202, 'おねがいアイプリ 6だんのカードを追加（3枚）'), now });
    await page.waitForTimeout(1400);
    assert.equal(await open().count(), 0, 'saving defers notification');
    await page.evaluate(() => { window.saving = false; window.tick(); });
    await open().waitFor();
    assert.ok((await open().locator('[data-message]').innerText()).includes('おねがいアイプリ 6だんのカードを追加（3枚）'));
    await open().locator('[data-action]').click();
    await page.evaluate(({ item, now }) => { window.saving = true; window.now = now; window.feed = [item]; window.tick(); }, { item: entry(203, 'おねがいアイプリ 7だんのカードを追加（1枚）', 71), now: now + hour / 2 });
    await page.waitForTimeout(1400);
    await page.evaluate(value => { window.now = value; window.saving = false; window.tick(); }, now + 2 * hour);
    assert.equal(await open().count(), 0, 'expired queued update is never shown');
    assert.equal(await page.evaluate(() => localStorage.getItem('card-registration-notice:203:onegai')), null, 'expired update is not consumed');
    // Existing notifications retain close-to-acknowledge behavior.
    await page.evaluate(() => window.CARD_SYSTEM_NOTICE.show({ id: 'existing-notice', title: '既存通知', message: '既存', repeat: 'once' }));
    await open().waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('card-notice:existing-notice:once')), null);
    await open().locator('[data-action]').click();
    await page.evaluate(() => window.CARD_SYSTEM_NOTICE.show({ id: 'existing-notice', title: '既存通知', message: '既存', repeat: 'once' }));
    assert.equal(await open().count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: scopes, mixed additions, registration titles with quantities, grouping, mobile width, reload/switch once-only, new updates, saving, 72-hour boundary, existing notices');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
