const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),assert=require('assert/strict');const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [320,390,1000]){
 const page=await browser.newPage({viewport:{width,height:844},hasTouch:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='localhost')return r.fulfill({status:200,json:[]});const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404,body:'missing'});});
 await page.goto('http://localhost/');await page.waitForFunction(()=>document.querySelectorAll('dialog.menu-motion-dialog').length===5);await page.waitForTimeout(300);
 assert.deepEqual(await page.locator('#nav .album-menu-action > span:last-child').allTextContents(),['所持状況を共有','排出確率を確認','交換希望を作成','詳細設定','アカウント','トップに戻る']);
 for(const name of ['share','settings','account','probabilities','trade']){
  const selector=await page.evaluate(name=>{
   const d=name==='share'?document.getElementById('ownership-share-dialog'):name==='settings'?document.getElementById('display-settings-dialog'):name==='account'?document.getElementById('account-settings-dialog'):document.getElementById(name==='trade'?'trade-page':'probabilities').closest('dialog');
   if(!d.id)d.id='scroll-test-'+name;
   d.querySelector('.album-menu-modal-close').hidden=false;d.querySelector(':scope > section')?.removeAttribute('hidden');d.showModal();return '#'+d.id;
  },name);
  const d=page.locator(selector);await page.waitForTimeout(450);
  const header=await d.evaluate(n=>{const h=n.querySelector('.album-menu-modal-header'),s=getComputedStyle(h),r=h.getBoundingClientRect(),box=n.getBoundingClientRect();return {top:r.top-box.top,left:r.left-box.left,width:r.width,clientWidth:n.clientWidth,height:r.height,gap:s.gap,padding:s.padding,border:s.borderBottomWidth,close:h.querySelector('.album-menu-modal-close').getBoundingClientRect().height};});
  assert.ok(header.top>=0&&header.top<=1.1,name+' at top edge');assert.ok(header.left>=0&&header.left<=1.1,name+' full-width edge');assert.ok(Math.abs(header.width-header.clientWidth)<1.1,name+' full-width surface');assert.equal(header.height,69);assert.equal(header.gap,'10px');assert.equal(header.padding,'16px 18px');assert.equal(header.border,'1px');assert.equal(header.close,36);

  const before=await d.evaluate(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return {x:r.x,width:r.width,left:n.scrollLeft,xOverflow:s.overflowX,yOverflow:s.overflowY,touch:s.touchAction,overscroll:s.overscrollBehaviorX};});
  assert.equal(before.xOverflow,'hidden');assert.equal(before.yOverflow,'auto');assert.equal(before.touch,'pan-y pinch-zoom');assert.equal(before.overscroll,'none');assert.ok(before.x>=0&&before.x+before.width<=width+1);
  // A wide descendant must not turn the dialog into a horizontally scrollable surface.
  await d.evaluate(n=>{const probe=document.createElement('div');probe.id='scroll-probe';probe.style.cssText='width:1500px;height:1600px;pointer-events:none';n.querySelector('.album-menu-modal-header').parentElement.append(probe);});
  const headerBefore=await d.locator('.album-menu-modal-header').boundingBox();
  const box=await d.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+Math.min(box.height/2,200));await page.mouse.wheel(220,0);await page.waitForTimeout(100);
  assert.equal(await d.evaluate(n=>n.scrollLeft),0);
  await page.mouse.wheel(0,260);await page.waitForTimeout(180);assert.ok(await d.evaluate(n=>n.scrollTop>0),'vertical scroll '+name);
  const headerAfter=await d.locator('.album-menu-modal-header').boundingBox();
  assert.ok(Math.abs(headerAfter.y-headerBefore.y)<2, name+' header fixed: '+JSON.stringify({headerBefore,headerAfter}));
  const after=await d.boundingBox();assert.ok(Math.abs(after.x-box.x)<1,'dialog x fixed');
  await d.evaluate(n=>{n.querySelector('#scroll-probe').remove();n.close()});await page.waitForTimeout(80);
 }
 assert.deepEqual(errors,[]);console.log('PASS '+width+'px: all five real dialog headers stay fixed; vertical scroll works without horizontal movement');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
