const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),assert=require('assert/strict');const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const view of ['album','browse','contact','faq','news','shared']){
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];let pressLoaded=false;page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='localhost')return r.fulfill({status:200,json:[]});if(u.pathname.endsWith('/button-press.js'))pressLoaded=true;const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404,body:'missing'});});
 await page.goto('http://localhost/?view='+view);await page.waitForFunction(()=>window.CARD_BUTTON_PRESS&&window.CARD_UI_MOTION&&document.querySelector('button'));await page.waitForTimeout(850);assert.ok(pressLoaded);assert.deepEqual(errors,[]);
 const candidates=view==='album'?'#issue-album-id':view==='contact'?'#contact-submit':'#public-reset';const el=page.locator(candidates);if(await el.isVisible()&&await el.isEnabled()){await el.scrollIntoViewIfNeeded();const b=await el.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(130);assert.ok(await el.evaluate(n=>parseFloat(getComputedStyle(n).scale)<1));await page.mouse.move(0,0);await page.mouse.up();await page.waitForTimeout(200);assert.equal(await el.evaluate(n=>n.getAnimations().length),0);}
 console.log('PASS actual '+view+' app boot, asset loading, eligible control feedback and cleanup; no JavaScript errors');await page.close();
}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
