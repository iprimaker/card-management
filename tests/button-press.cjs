const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const app=read('assets/js/app.js');
const quantitySource=app.slice(app.indexOf('window.CARD_LIST_QUANTITY ='),app.indexOf('window.CARD_LIST_QUANTITY.sync ='));
const context={window:{}};vm.runInNewContext(quantitySource,context);
const unowned=context.window.CARD_LIST_QUANTITY(0,false),owned=context.window.CARD_LIST_QUANTITY(3,false);
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
 for(const width of [320,390,1000]){
  const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**/*',r=>r.fulfill({body:'',contentType:'text/css'}));
  await page.setContent('<html class="style-album style-main"><body><main id="fixture"></main></body></html>');
  for(const f of ['assets/css/album.css','assets/css/interaction-focus.css','assets/css/card-list-quantity.css'])await page.addStyleTag({content:read(f)});
  await page.locator('#fixture').evaluate((node,html)=>{node.innerHTML=html;},`
   <button id="action-probe" style="transform:translateY(-50%);position:relative;margin-top:35px">保存</button>
   <button id="series-probe" data-family="onegai" aria-pressed="false">おねがいアイプリ</button>
   <article class="card card-list-quantity" style="width:220px"><div id="unowned-probe">${unowned}</div></article>
   <article class="card card-list-quantity" style="width:220px"><div id="quantity-probe">${owned}</div></article>
   <button id="modal-owned" aria-pressed="false">持っていない</button>
   <button id="coordinate-probe" data-verse-own="demo" aria-pressed="false">フルコーデ未獲得</button>
   <button id="weak-probe">削除する</button><button id="disabled-probe" disabled>保存</button>
   <button id="menu-toggle">メニュー</button><button class="album-menu-action" id="menu-probe">共有</button>
   <button id="close-probe" aria-label="閉じる">×</button><button id="cancel-probe">キャンセル</button>
   <button role="switch" id="switch-probe" aria-checked="true">設定</button>
   <button id="tab-probe" aria-pressed="false" data-owned="all">すべて</button>
   <button id="flip-probe" data-modal-side="back">裏面</button><button id="image-probe" data-detail="demo">画像</button>
   <button id="favorite-probe" class="favorite-button">☆</button>
   <form id="form-probe"><button type="submit" id="submit-probe">送信</button></form>
   <div id="dynamic-probes"></div>`);
  await page.evaluate(()=>{window.clicks=0;window.submits=0;document.getElementById('action-probe').onclick=()=>window.clicks++;document.getElementById('form-probe').onsubmit=e=>{e.preventDefault();window.submits++;};});
  await page.addScriptTag({content:read('assets/js/button-press.js')});
  async function hold(selector){const el=page.locator(selector);await el.scrollIntoViewIfNeeded();const b=await el.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(135);return el;}
  async function end(){await page.mouse.up();await page.waitForTimeout(210);}
  async function press(selector,factor){const el=await hold(selector);const scale=await el.evaluate(n=>parseFloat(getComputedStyle(n).scale));assert.ok(Math.abs(scale-factor)<.002,selector+': '+scale);await end();assert.equal(await el.evaluate(n=>n.getAnimations().length),0,selector+' cleaned');}
  const transform=await page.locator('#action-probe').evaluate(n=>getComputedStyle(n).transform);
  await press('#action-probe',.965);assert.equal(await page.evaluate(()=>window.clicks),1);assert.equal(await page.locator('#action-probe').evaluate(n=>getComputedStyle(n).transform),transform,'existing transform preserved');
  await press('#series-probe',.975);await press('#quantity-probe [data-list-delta="1"]',.90);await press('#quantity-probe [data-list-delta="-1"]',.90);
  const unownedEl=await hold('#unowned-probe button');assert.equal(await unownedEl.evaluate(n=>n.getAnimations().length),0,'deferred unowned LIST button does not animate');await end();
  await press('#modal-owned',.965);await press('#coordinate-probe',.965);await press('#weak-probe',.99);
  for(const selector of ['#menu-toggle','#menu-probe','#close-probe','#cancel-probe','#switch-probe','#tab-probe','#flip-probe','#image-probe','#favorite-probe']){const el=await hold(selector);assert.equal(await el.evaluate(n=>n.getAnimations().filter(a=>a.constructor.name!=='CSSTransition').length),0,selector+' retains its own motion');await end();}
  await page.locator('#dynamic-probes').evaluate(n=>{n.innerHTML='<button id="late-probe">QRを登録</button>';});await press('#late-probe',.965);
  await page.locator('#submit-probe').click();assert.equal(await page.evaluate(()=>window.submits),1,'form submitted once');
  await page.locator('#action-probe').focus();await page.keyboard.down('Space');await page.waitForTimeout(135);assert.ok(parseFloat(await page.locator('#action-probe').evaluate(n=>getComputedStyle(n).scale))<1);await page.keyboard.up('Space');await page.waitForTimeout(210);
  assert.equal(await page.evaluate(()=>window.clicks),2,'keyboard native click preserved');
  let held=await hold('#action-probe');await held.dispatchEvent('pointercancel',{pointerId:1});await page.waitForTimeout(210);assert.equal(await held.evaluate(n=>n.getAnimations().length),0,'pointer cancellation cleans effects');await page.mouse.up();
  held=await hold('#action-probe');await page.mouse.move(4,4);await page.waitForTimeout(210);assert.equal(await held.evaluate(n=>n.getAnimations().length),0,'drag/scroll intent releases press');await page.mouse.up();
  await page.emulateMedia({reducedMotion:'reduce'});held=await hold('#action-probe');assert.equal(await held.evaluate(n=>n.getAnimations().length),0,'reduced motion respected');await end();
  assert.deepEqual(errors,[]);console.log('PASS '+width+'px: deferred list button, quantities, details, series, weak actions, exclusions, dynamic controls, form/click/keyboard, drag/cancel, cleanup, existing transforms, reduced motion');await page.close();
 }
 for(const file of ['index.html','view/index.html'])assert.match(read(file),/button-press\.js\?v=v181r126/);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
