const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const album=read('assets/js/album.js');
const mount=album.slice(album.indexOf('      function refreshTradeSeriesOptions()'),album.indexOf('      function title()',album.indexOf('      function mountTradeFilters()')));
const group=album.slice(album.indexOf('          const groupControl = controls.find'),album.indexOf('          return {\n            title:',album.indexOf('          const groupControl = controls.find')));
const active=album.slice(album.indexOf('      function renderOutput()'),album.indexOf('        outputVersion++;',album.indexOf('      function renderOutput()')))+'}';
let start=album.indexOf('      panel.addEventListener("click",',album.indexOf('      button.onclick = open;',album.indexOf('      function mountTradeFilters()')));
const events=album.slice(start,album.indexOf('      $("trade-method").oninput',start));
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});try{
for(const width of [320,390,1100]){const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('https://**/*',r=>r.fulfill({body:'',contentType:'text/css'}));
await page.setContent('<html class="style-album style-list style-main"><body><section id="trade-page"><details id="trade-filter-panel" open class="filter-panel"><summary>絞り込み<small id="trade-filter-count"></small></summary><div class="filter-content"><div id="trade-filter-search"></div><div id="trade-filter-fields" class="filter-grid trade-filters"></div></div></details><div id="trade-active-filters"></div></section></body></html>');
await page.evaluate(()=>{window.CARD_RUNTIME={modules:{}};});await page.addStyleTag({content:read('assets/css/album.css')});await page.addScriptTag({content:read('assets/js/list.js')});await page.evaluate(()=>CARD_RUNTIME.modules['multi-filter.js']());
await page.evaluate(code=>{const controls=[{key:'group'}],pool=()=>[{appearances:[{series:'1だん',group:'★'},{series:'2だん',group:'★★'}]}],appearances=c=>c.appearances;const control=new Function('controls','pool','appearances',code+';return controls[0]')(controls,pool,appearances);if(JSON.stringify(control.optionsForSeries('1だん').map(x=>x.value))!==JSON.stringify(['','★']))throw Error('coordinate series options');if(control.optionsForSeries('').length!==3)throw Error('coordinate all options');},group);
await page.addScriptTag({content:`(()=>{const $=id=>document.getElementById(id),panel=$('trade-page'),origin={kind:'card'},ready=true;const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
const options=v=>[{value:'',text:'すべて'},...v.map(value=>({value,text:value}))];
const tradeControls=[{key:'query',label:'検索'},{key:'series',label:'弾数',multiple:true,options:options(['1だん','2だん'])},{key:'character',label:'キャラクター',multiple:true,options:options(['A','B']),optionsForSeries:series=>options(!series?['A','B']:CARD_MULTI_FILTER.values(series).flatMap(v=>v==='1だん'?['A']:['B']))},{key:'favorite',label:'お気に入り',options:[{value:'all',text:'すべて'},{value:'only',text:'お気に入りのみ'}]}];
${mount}\n${active}\n${events}\nmountTradeFilters();renderOutput();})();`});
await page.waitForTimeout(150);
assert.equal(await page.locator('.filter-state-badge:visible').count(),0,'no badges at defaults');
async function choose(id,value){await page.evaluate(({id,value})=>{const n=document.getElementById(id);n.value=value;n.dispatchEvent(new Event('change',{bubbles:true}));},{id,value});await page.waitForTimeout(100);}
await choose('trade-character','B');await choose('trade-series','1だん');assert.equal(await page.locator('#trade-character').inputValue(),'');assert.deepEqual(await page.locator('#trade-character option').evaluateAll(ns=>ns.map(n=>n.value)),['','A']);
assert.equal(await page.locator('.ownership-image-filter-heading [data-trade-clear="trade-series"]').count(),1,'edition reset available');
await choose('trade-series','@multi:["1だん","2だん"]');assert.equal(await page.locator('[data-trade-filter-field]').filter({has:page.locator('#trade-series')}).locator('.filter-state-badge').textContent(),'選択中 2件');assert.deepEqual(await page.locator('#trade-character option').evaluateAll(ns=>ns.map(n=>n.value)),['','A','B']);
await page.locator('.ownership-image-filter-heading [data-trade-clear="trade-series"]').click();await page.waitForTimeout(100);assert.equal(await page.locator('#trade-series').inputValue(),'');assert.equal(await page.locator('.filter-state-badge:visible').count(),0);
await choose('trade-favorite','only');assert.equal(await page.locator('.filter-state-badge:visible').count(),1);await page.locator('#trade-active-filters [data-trade-clear="trade-favorite"]').click();await page.waitForTimeout(100);assert.equal(await page.locator('#trade-favorite').inputValue(),'all');assert.equal(await page.locator('.filter-state-badge:visible').count(),0);
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');assert.deepEqual(errors,[]);console.log('PASS '+width+'px: shared tags/counts, series union and pruning, edition reset, chip reset, default all, no overflow/errors');await page.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
