const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const album = fs.readFileSync(path.join(root, 'assets/js/album.js'), 'utf8');
const start = album.indexOf('/* Hidden diagnostics,');
assert.ok(start >= 0);
const diagnostics = album.slice(start);

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const cases = [
      ['v181r149', 'v181'],
      ['v182r1', 'v182'],
      ['v183r20', 'v183'],
      [undefined, '確認できません'],
      ['invalid', '確認できません'],
    ];
    for (const [build, application] of cases) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.setContent('<h1 id="header-title">カードアルバム</h1><section id="selection"></section>');
      await page.evaluate(build => {
        window.CARD_BUILD = build;
        window.APP_CONFIG = {};
        window.CARD_NETWORK = { trackDeadline() {} };
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async text => { window.copiedInfo = text; } },
        });
      }, build);
      await page.addScriptTag({ content: diagnostics });
      for (let i = 0; i < 10; i++) await page.locator('#header-title').click();
      await page.locator('.developer-info-dialog[open]').waitFor();
      const rows = await page.locator('#developer-info-values').evaluate(list =>
        Object.fromEntries([...list.querySelectorAll('dt')].map(label =>
          [label.textContent, label.nextElementSibling.textContent])),
      );
      assert.equal(rows['アプリ更新版'], application);
      assert.equal(rows['ビルド識別子'], build || '確認できません');
      await page.locator('.developer-info-actions button:last-child').click();
      const copied = await page.evaluate(() => window.copiedInfo);
      assert.ok(copied.includes('アプリ更新版：' + application));
      assert.ok(copied.includes('ビルド識別子：' + (build || '確認できません')));
      assert.deepEqual(errors, []);
      console.log('PASS displayed and copied app/build versions for ' + String(build));
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
