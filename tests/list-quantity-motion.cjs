const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const app=read('assets/js/app.js'),code=app.slice(app.indexOf('window.CARD_LIST_QUANTITY ='),app.indexOf('window.APP_CONFIG ='));
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [320,390,1100]){
 const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://**/*',r=>r.fulfill({body:'',contentType:'text/css'}));
 await page.setContent('<html class="style-album style-main"><body><section id="cards" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px"><article class="card card-list-quantity"><div class="card-image-frame" style="height:80px"></div><div class="list-quantity-slot" data-toggle="demo"></div></article></section></body></html>');
 for(const f of ['assets/css/album.css','assets/css/card-list-quantity.css'])await page.addStyleTag({content:read(f)});
 await page.addScriptTag({content:code});await page.addScriptTag({content:read('assets/js/button-press.js')});
 await page.evaluate(()=>{window.slot=document.querySelector('.list-quantity-slot');slot.innerHTML=CARD_LIST_QUANTITY(0,false);window.outer=slot.firstElementChild;window.quantity=0;window.calls=0;slot.addEventListener('click',e=>{const b=e.target.closest('[data-list-delta]');if(!b||b.disabled)return;calls++;quantity=Math.max(0,quantity+Number(b.dataset.listDelta));CARD_LIST_QUANTITY.sync(slot,quantity,true);setTimeout(()=>CARD_LIST_QUANTITY.sync(slot,quantity,false),30);});});
 const reg=page.locator('.list-quantity-register'), plus=page.locator('.list-quantity-inner [data-list-delta="1"]'),minus=page.locator('[data-list-delta="-1"]');
 const initial=await page.locator('.list-quantity-controls').boundingBox();
 await reg.click();await page.waitForTimeout(380);assert.equal(await page.locator('[data-quantity-value]').textContent(),'1');assert.ok(await plus.isEnabled());assert.ok(await reg.isDisabled());
 assert.ok(await page.evaluate(()=>slot.firstElementChild===outer),'stable outer DOM');const owned=await page.locator('.list-quantity-controls').boundingBox();assert.ok(Math.abs(initial.width-owned.width)<.1);assert.ok(Math.abs(initial.height-owned.height)<.1,'height stable');
 await minus.click();await page.waitForTimeout(380);assert.ok(await reg.isVisible());assert.ok(await reg.isEnabled());assert.ok(await plus.isDisabled());
 for(const [before,after] of [[9,10],[99,100],[10,9],[100,99],[9999,10000],[999999,1000000],[1,0]]){
  await page.evaluate(n=>CARD_LIST_QUANTITY.sync(slot,n,false),before);await page.evaluate(n=>CARD_LIST_QUANTITY.sync(slot,n,false),after);
  assert.equal(await page.locator('[data-quantity-value]').textContent(),String(Math.min(after,9999)));
  if(after===1000000)assert.ok(await plus.isDisabled());
 }
 await page.evaluate(()=>{for(let i=0;i<100;i++)CARD_LIST_QUANTITY.sync(slot,i,false);CARD_LIST_QUANTITY.sync(slot,0,true);});assert.ok(await reg.isDisabled());await page.evaluate(()=>CARD_LIST_QUANTITY.sync(slot,0,false));await page.waitForTimeout(400);
 assert.equal(await page.locator('.list-quantity-outgoing').count(),0);assert.equal(await page.locator('output').evaluate(n=>n.getAnimations({subtree:true}).length),0);
 await reg.focus();await page.keyboard.press('Space');await page.waitForTimeout(380);assert.equal(await page.evaluate(()=>quantity),1);assert.ok(await plus.evaluate(n=>n===document.activeElement),'keyboard focus follows transition');
 await page.evaluate(()=>CARD_LIST_QUANTITY.sync(slot,0,false));await page.waitForTimeout(350);await reg.focus();await page.keyboard.press('Space');await page.waitForTimeout(380);
 await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>CARD_LIST_QUANTITY.sync(slot,3,false));assert.equal(await page.locator('.list-quantity-controls').evaluate(n=>n.getAnimations({subtree:true}).length),0);
 await page.evaluate(()=>{CARD_LIST_QUANTITY.sync(slot,0,false);document.body.classList.add('ownership-readonly');});assert.ok(await reg.isVisible(),'unowned label remains visible in viewing mode');assert.ok(await minus.isHidden());await page.evaluate(()=>CARD_LIST_QUANTITY.sync(slot,3,false));assert.ok(await reg.isHidden());assert.ok(await plus.isHidden());assert.ok(await page.locator('output').isVisible());
 assert.deepEqual(errors,[]);console.log('PASS '+width+'px: stable layout/DOM, 0↔1, digits, quantity cap, busy/rollback, rapid updates, cleanup, keyboard focus, reduced motion');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
