const { chromium } = require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const repo=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.xml':'application/xml'};
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost');
  let f=path.resolve(repo,'.'+decodeURIComponent(u.pathname));
  if(!f.startsWith(repo+path.sep)&&f!==repo){res.writeHead(403);return res.end();}
  if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
  if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');
  fs.createReadStream(f).pipe(res);
});
const now=new Date().toISOString();
const publicNews={id:99,title:'テストお知らせ',body:'ローカル検証用',posted_at:now,important:false};
const cases=[
 ['root','/','#auth-form'], ['db-a','/?db=A','#auth-form'],['news','/?view=news&kind=notice','#news-history-list'],['updates','/?view=news&kind=update','#news-history-list'],['faq','/?view=faq','#faq-search'],['registration','/?view=card-registration','#registration-history-title'],['view-route','/view/','#public-owner'],['root-font-fail','/','#auth-form'],['news-font-fail','/?view=news&kind=notice','#news-history-list'],['news-style-fail','/?view=news&kind=notice','#news-history-list'],['faq-style-fail','/?view=faq','#faq-search']
];
function fixture(u,req){
 const name=u.pathname.split('/').pop();
 switch(name){
 case 'card_album_site_status': return {maintenance:false};
 case 'card_guest_browse_status': return {enabled:true};
 case 'card_visibility_public_status': return {fingerprint:'local-fixture',server_time:now,next_transition:null};
 case 'card_visibility_display_catalog': return {cards:[],server_time:now,next_transition:null};
 case 'card_visibility_courtesy_catalog_v1': return {fingerprint:'local-fixture',cards:[]};
 case 'card_album_maintenance_warning_schedule':return {enabled:false,starts_at:null,ends_at:null,server_time:now};
 case 'card_emergency_update_status':return {enabled:false,min_build:null,revision:1};
 case 'card_album_registration_feed':return {counts:{cards:0,aikatsu:0,onegai:0,himitsu:0,verse_onegai:0,verse_himitsu:0,verse_parts:0},updates:[],next_before:null};
 case 'card_announcements':return [publicNews];
 case 'card_system_notices_public':return [];
 case 'card_album_registration_status_v3':return {allowed:true,quota_configured:true,full:false,state:'available'};
 case 'card_album_shard_status_v1':return {allowed:true,quota_configured:true,full:false,state:'available'};
 case 'card_primagi_catalog_counts':return {};
 default:return [];
 }
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[],ownerResults=[],handoffResults=[],displayResults=[];
 try{
 for(const [name,url,sel] of cases) {
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  const requests=[],errors=[],failedLocal=[],diagnostics=[],consoleErrors=[];
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===base){if(name.endsWith('style-fail')&&u.pathname==='/assets/css/contact.css')return route.fulfill({status:503,contentType:'text/plain',body:'fixture unavailable'});return route.continue();}
    requests.push({host:u.hostname,path:u.pathname,method:req.method()});
    if(req.resourceType()==='stylesheet'&&name.endsWith('font-fail'))return route.abort('blockedbyclient');
    if(req.resourceType()==='stylesheet')return route.fulfill({status:200,contentType:'text/css',body:'/* local fixture font stylesheet */'});
    if(req.resourceType()==='image')return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"><rect width="20" height="30" fill="#ddd"/></svg>'});
    if(u.pathname==='/functions/v1/error-report-relay'){
      const d=req.postDataJSON()?.report;
      if(d)diagnostics.push({operation:d.operation,stage:d.stage,exception:d.exception,status:d.status});
      return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({accepted:true})});
    }
    if(u.hostname.endsWith('.supabase.co')){
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'}});
      return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-expose-headers':'*'},body:JSON.stringify(fixture(u,req))});
    }
    // External media/links are never transmitted by this harness.
    return route.abort('blockedbyclient');
  });
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(String(e.message).slice(0,200)));
  page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text().slice(0,180))});
  page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)failedLocal.push({path:new URL(r.url()).pathname,status:r.status()})});
  let visible=false,detail='',build=null,ready=null;
  try {
    await page.goto(base+url,{waitUntil:'domcontentloaded',timeout:15000});
    await page.waitForSelector(sel,{state:'attached',timeout:12000});
    if(['root','db-a','registration','view-route','root-font-fail'].includes(name))await page.waitForFunction(()=>window.CARD_BOOT_READY===true,{timeout:30000}).catch(()=>{});
    else await page.waitForFunction(()=>getComputedStyle(document.body).visibility!=='hidden',{timeout:30000}).catch(()=>{});
    if(name.startsWith('news')||name==='updates')await page.waitForFunction(()=>document.querySelector('#news-history-list')?.textContent.includes('テストお知らせ'),{timeout:12000}).catch(()=>{});
    await page.waitForTimeout(650);
    visible=await page.locator(sel).isVisible();
    const state=await page.evaluate(()=>({build:window.CARD_BUILD||null,ready:window.CARD_BOOT_READY===true,db:window.CARD_DB?.key||null,body:document.body.innerText.slice(0,350),notice:document.querySelector('#news-history-list')?.textContent||'',styleWarning:!!document.querySelector('#route-style-failure')}));
    build=state.build;ready=state.ready;detail=state;
  }catch(e){detail=String(e.message).slice(0,350);}
  results.push({name,url,selector:sel,visible,build,ready,detail,errors,failedLocal,interceptedRequests:requests,diagnostics,consoleErrors});
  await context.close();
 }
 // Real DOM and CSS for the actual owner summary functions, without any live login.
 const album=fs.readFileSync(path.join(repo,'assets/js/album.js'),'utf8');
 const index=fs.readFileSync(path.join(repo,'index.html'),'utf8');
 const ownerSource=album.slice(album.indexOf('    const ownerSeries ='),album.indexOf('    function renderOwnerAlbumId()'))+
 album.slice(album.indexOf('    function selectOwnerMode(mode)'),album.indexOf('    document.addEventListener("card-album-archive-changed"'));
 for(const width of [320,390,768,1280]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.fulfill({status:200,contentType:r.request().resourceType()==='stylesheet'?'text/css':'text/plain',body:''}));
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
     await page.goto(base+'/build.json');
     await page.setContent('<!doctype html><html class="style-album style-main style-list"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="'+base+'/assets/css/album.css"></head><body><main></main></body></html>',{waitUntil:'load'});
     await page.evaluate(({index,ownerSource})=>{
       const template=new DOMParser().parseFromString(index,'text/html').querySelector('#page-album');
       const selection=template.content.querySelector('#selection').cloneNode(false);
       selection.hidden=false;
       selection.append(template.content.querySelector('#album-owner-profile').cloneNode(true));
       document.querySelector('main').append(selection);
       const fixture={quantity:1234567,types:324,partQuantity:1234567,unclassifiedPartQuantity:0,systems:{onegai:{quantity:1230000,types:120,partQuantity:1230000},himitsu:{quantity:4000,types:104,partQuantity:4000},primagi:{quantity:567,types:100,partQuantity:567}}};
       const mockWindow={CARD_VERSE:{ownerTotals:async()=>fixture,peekOwnerTotals:()=>null},matchMedia:window.matchMedia.bind(window),addEventListener:window.addEventListener.bind(window)};
       new Function('window',`
         const $=id=>document.getElementById(id),session={user:{id:'U'}},db={},maintenanceActive=false;
         const nickname=()=> '非常に長いニックネームの表示確認',ownershipReady=true,ownershipLoadedUser='U',ownedCounts=new Map([['a',1494]]),catalog={cards:[{id:'a',game:'aikatsu'}]},esc=x=>String(x);
         function resetOwnerCardPreview(){} function renderOwnerCardPreview(){}
         ${ownerSource}
         ownerSummary={};ownerSummaryUser='U';renderAlbumOwnerSummary();
       `)(mockWindow);
     },{index,ownerSource});
     const card=await page.evaluate(()=>{
       const profile=document.querySelector('#album-owner-profile'),total=profile.querySelector('.owner-total'),part=document.querySelector('#owner-total-parts');
       const loader=document.createElement('div');loader.id='signup-flow';loader.innerHTML='<p id="signup-registration-status" data-checking="true">受付状況を確認しています…</p>';document.body.append(loader);
       const status=loader.firstElementChild,read=()=>{const a=getComputedStyle(status),b=getComputedStyle(status,'::before');return {background:a.backgroundColor,border:a.borderTopColor,text:a.color,track:b.borderBottomColor,spin:b.borderTopColor}};
       document.body.classList.remove('game-aipri');const pink=read();
       document.body.classList.add('game-aipri');const blue=read();
       document.body.classList.remove('game-aipri');loader.remove();
       return {height:profile.getBoundingClientRect().height,totalHeight:total.getBoundingClientRect().height,hidden:getComputedStyle(part).visibility==='hidden',pink,blue};
     });
     await page.locator('#owner-summary-coordinate').click();
     await page.waitForFunction(()=>document.querySelector('#owner-total-quantity')?.textContent==='1,234,567');
     const coordinate=await page.evaluate(()=>{const profile=document.querySelector('#album-owner-profile'),total=profile.querySelector('.owner-total'),types=document.querySelector('#owner-total-types'),parts=document.querySelector('#owner-total-parts');return {height:profile.getBoundingClientRect().height,totalHeight:total.getBoundingClientRect().height,lineGap:parts.getBoundingClientRect().top-types.getBoundingClientRect().bottom};});
     await page.locator('#owner-breakdown summary').click();
     const state=await page.evaluate(()=>{
       const profile=document.querySelector('#album-owner-profile'),total=profile.querySelector('.owner-total'),header=profile.querySelector('.owner-profile-header');
       const rows=[...profile.querySelectorAll('.owner-series-item')];
       const dots=rows.map(r=>getComputedStyle(r.querySelector('.owner-series-name'),'::before').backgroundColor);
       const modeButtons=[...document.querySelectorAll('.owner-summary-mode')];const modes=modeButtons.map(b=>({text:b.textContent,pressed:b.getAttribute('aria-pressed'),line:getComputedStyle(b.firstElementChild,'::after').bottom,width:b.getBoundingClientRect().width}));const modeFits=modeButtons.every(b=>b.getBoundingClientRect().left>=total.getBoundingClientRect().left-1&&b.getBoundingClientRect().right<=total.getBoundingClientRect().right+1);
       const overlap=rows.some(r=>r.querySelector('.owner-series-name').getBoundingClientRect().right>r.querySelector('.owner-series-count').getBoundingClientRect().left+1);
       const a=getComputedStyle(document.querySelector('#owner-total-types')),b=getComputedStyle(document.querySelector('#owner-total-parts'));return {sameTypography:a.fontSize===b.fontSize&&a.fontWeight===b.fontWeight,typesSize:a.fontSize,partsSize:b.fontSize,dots,modes,modeFits,partTotal:document.querySelector('#owner-total-parts').textContent,partTotalVisible:!document.querySelector('#owner-total-parts').hidden,partRows:rows.map(r=>r.querySelector('.owner-series-part-count')?.textContent),label:document.querySelector('.owner-summary-mode[aria-pressed=true]').textContent,quantity:document.querySelector('#owner-total-quantity').textContent,types:document.querySelector('#owner-total-types').textContent,open:document.querySelector('#owner-breakdown').open,rows:rows.length,overlap,overflow:profile.scrollWidth>profile.clientWidth+2||document.documentElement.scrollWidth>innerWidth+2,summaryOverlap:header.getBoundingClientRect().right>total.getBoundingClientRect().left+1,ariaPressed:document.querySelector('#owner-summary-coordinate').getAttribute('aria-pressed')};
     });
     const passed=state.label==='コーデ総所持数'&&state.quantity==='1,234,567'&&state.types==='324種類のコーデ'&&state.open&&state.rows===3&&!state.overlap&&!state.overflow&&!state.summaryOverlap&&state.ariaPressed==='true'&&new Set(state.dots).size===3&&state.modeFits&&state.modes[0].text==='カード'&&state.modes[0].pressed==='false'&&state.modes[1].text==='コーデ総所持数'&&state.modes[1].line==='-1px'&&state.partTotal==='パーツ総所持数 1,234,567 点'&&state.partTotalVisible&&state.sameTypography&&state.partRows.join('|')==='パーツ 1,230,000 点|パーツ 4,000 点|パーツ 567 点'&&!errors.length;
     await page.waitForTimeout(280);
     await page.locator('#owner-summary-card').focus();await page.keyboard.press('Enter');
     const back=await page.evaluate(()=>({card:document.querySelector('#owner-summary-card').textContent,coordinate:document.querySelector('#owner-summary-coordinate').textContent,pressed:document.querySelector('#owner-summary-card').getAttribute('aria-pressed'),open:document.querySelector('#owner-breakdown').open,parts:document.querySelector('#owner-total-parts').hidden}));
     const backOk=back.card==='カード総所持数'&&back.coordinate==='コーデ'&&back.pressed==='true'&&back.open&&back.parts;
     const stable=Math.abs(card.height-coordinate.height)<1&&Math.abs(card.totalHeight-coordinate.totalHeight)<1&&card.hidden&&coordinate.lineGap<=2;const themed=Object.keys(card.pink).every(k=>card.pink[k]!==card.blue[k]);ownerResults.push({width,passed:passed&&stable&&themed&&backOk,back,state,card,coordinate,stable,themed,errors});
   }catch(e){ownerResults.push({width,passed:false,error:e.message,errors})}
   await context.close();
 }
 // Verify actual CSS and compaction with all 64 combinations of independent list-text settings.
 const compactSource=album.slice(album.indexOf('      function compactListText()'),album.indexOf('      const listTextObserver'));
 for(const width of [320,390,768,1280]){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.fulfill({status:200,contentType:'text/plain',body:''}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(base+'/build.json');
   await page.setContent('<!doctype html><html class="style-album style-main style-list"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="'+base+'/assets/css/album.css"></head><body><main></main></body></html>',{waitUntil:'load'});
   const state=await page.evaluate(async ({compactSource,album})=>{
    const start=album.indexOf('<div class="verse-list-toolbar">'),end=album.indexOf('</div></div></div>',start)+18;
    const html=album.slice(start,end);
    const verse=document.createElement('section');verse.id='verse';verse.innerHTML=html;document.querySelector('main').append(verse);
    const liveButtons=[...verse.querySelectorAll('[data-verse-columns]')];
    for(const select of verse.querySelectorAll('select')){
      const wrap=document.createElement('span');wrap.className='album-select';select.before(wrap);wrap.append(select);
      const trigger=document.createElement('button');trigger.className='album-select-trigger';trigger.setAttribute('aria-expanded','false');trigger.textContent=select.options[0].textContent;wrap.append(trigger);
    }
    const colors=[];
    for(const theme of ['game-aipri','game-primagi']){
      document.body.className=theme;
      for(const selected of ['2','3']){
       for(const b of liveButtons)b.setAttribute('aria-pressed',String(b.dataset.verseColumns===selected));
       await new Promise(r=>setTimeout(r,250));
       const bg=el=>getComputedStyle(el).backgroundColor;
       const triggers=[...verse.querySelectorAll('.album-select-trigger')];
       colors.push({theme,selected,triggers:triggers.map(bg),native:[...verse.querySelectorAll('select')].map(bg),selectedColor:bg(liveButtons.find(b=>b.dataset.verseColumns===selected)),inactiveColor:bg(liveButtons.find(b=>b.dataset.verseColumns!==selected))});
      }
    }
    verse.remove();
    const fields=[['hideName','.card-name'],['hideCode','.card-code-link'],['hideCharacter','.card-meta'],['hideRarity','.card-rarity'],['hideSong','.card-song'],['hideVariant','.parallel-tag']];
    const card=(extra)=>'<article class="card card-list-quantity" data-card-layout="rows"><button class="favorite-button">★</button><button class="card-image-trigger">Image</button><div class="card-code-row"><button class="card-code-link"><span class="code">01</span></button><span class="card-rarity">R</span></div><button class="card-text-trigger"><span class="card-meta"><span>キャラ名</span></span><span class="card-name">カード名</span>'+(extra?'<span class="card-song">曲名</span><span class="parallel-tag">パラレル</span>':'')+'</button><div class="list-quantity-slot"><button>持っていない</button></div></article>';
    document.querySelector('main').innerHTML='<section id="all-cards">'+card(false)+'</section><section id="cards">'+card(true)+'</section>';
    const errors=[];
    const shown=el=>!!el&&getComputedStyle(el).display!=='none'&&el.getClientRects().length>0;
    const prefs={};const compact=new Function('prefs',compactSource+';return compactListText;')(prefs);
    for(const active of [true,false]){
     for(let mask=0;mask<64;mask++){
      prefs.hideText=active;document.body.className=(active?'display-hideText ':'')+fields.filter(([k],i)=>active&&(mask&(1<<i))).map(([k])=>'display-'+k).join(' ');
      for(let i=0;i<6;i++)prefs[fields[i][0]]=!!(mask&(1<<i));compact();
      for(const id of ['all-cards','cards']){
       const root=document.getElementById(id);
       for(let i=0;i<6;i++){const [k,sel]=fields[i],node=root.querySelector(sel);if(node&&shown(node)!==(!active||!prefs[k]))errors.push({id,active,mask,k,shown:shown(node)});}
       for(const sel of ['.favorite-button','.card-image-trigger','.list-quantity-slot'])if(!shown(root.querySelector(sel)))errors.push({id,active,mask,sel});
      }
     }
    }
    return {colors,errors,combinations:128};
   },{compactSource,album});
   const white='rgb(255, 255, 255)';
   const passed=state.errors.length===0&&state.colors.length===4&&state.colors.every(c=>c.triggers.length===2&&c.native.length===2&&c.triggers.every(x=>x===white)&&c.native.every(x=>x===white)&&c.selectedColor===white&&c.inactiveColor!==white)&&!errors.length;
   displayResults.push({width,passed,errors,state});
  }catch(e){displayResults.push({width,passed:false,error:e.message,errors});}
  await context.close();
 }
 // Actual main -> A navigation, synthetic anonymous data only.
 for (const width of [390,1280]) {
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  let hold=false,releaseWait;
  const gate=new Promise(r=>releaseWait=r);
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===base){
    if(hold&&u.pathname==='/assets/js/album.js')await gate;
    return route.continue();
   }
   if(req.resourceType()==='stylesheet')return route.fulfill({status:200,contentType:'text/css',body:'/* fixture */'});
   if(req.resourceType()==='image')return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="30"/>'});
   if(u.hostname.endsWith('.supabase.co')){
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'}});
    const name=u.pathname.split('/').pop(),a=u.hostname.startsWith('jalviddu');
    let body=fixture(u,req);
    if(name==='card_album_reservation_v1')body={state:'unissued'};
    if(name==='card_album_shard_status_v1')body={prefix:a?'A':'',allowed:a,full:!a,routing_blocked:false,quota_configured:true,state:a?'available':'full'};
    if(name==='card_album_registration_status_v3')body={allowed:true,mode:'open',quota_configured:true,full:false,state:'available'};
    if(u.pathname.includes('/functions/v1/error-report-relay'))body={accepted:true};
    return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-expose-headers':'*'},body:JSON.stringify(body)});
   }
   return route.abort('blockedbyclient');
  });
  try{
   await page.goto(base+'/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.CARD_BOOT_READY===true,{timeout:30000});
   await page.locator('#signup-tab').click();
   hold=true;
   await page.waitForURL('**/?db=A#signup',{timeout:20000,waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.body.classList.contains('signup-shard-handoff')&&getComputedStyle(document.body).visibility!=='hidden',{timeout:20000});
   const mid=await page.evaluate(()=>({spinner:document.querySelector('#signup-registration-status').dataset.checking==='true',authVisible:document.querySelector('#auth').getBoundingClientRect().height>0,loadingCards:!!document.querySelector('#auth-checking-status'),inert:document.querySelector('#auth').inert,loginHidden:document.querySelector('#auth-form').hidden,issueHidden:document.querySelector('#issue-album-id').hidden}));
   releaseWait();
   await page.waitForFunction(()=>window.CARD_BOOT_READY===true&&!document.body.classList.contains('signup-shard-handoff')&&!document.querySelector('#auth').inert&&document.querySelector('#issue-album-id')?.hidden===false,{timeout:30000});
   const end=await page.evaluate(()=>({db:window.CARD_DB.key,marker:sessionStorage.getItem('card-album-signup-handoff-v1'),signup:!document.querySelector('#signup-flow').hidden}));
   const passed=mid.spinner&&mid.authVisible&&!mid.loadingCards&&mid.inert&&mid.loginHidden&&mid.issueHidden&&end.db==='A'&&end.marker===null&&end.signup&&!errors.length;
   handoffResults.push({width,passed,mid,end,errors});
  }catch(e){handoffResults.push({width,passed:false,error:e.message,errors,url:page.url()});}
  finally{releaseWait();await context.close();}
 }
 }finally{await browser.close();server.close();}
 fs.writeFileSync(path.join(__dirname,'smoke-results.json'),JSON.stringify({routes:results,ownerResults,handoffResults,displayResults},null,2));
 if(displayResults.some(r=>!r.passed)||handoffResults.some(r=>!r.passed)||ownerResults.some(r=>!r.passed)||results.some(r=>!r.visible||r.errors.length||r.failedLocal.some(x=>!(r.name.endsWith('style-fail')&&x.path==='/assets/css/contact.css'&&x.status===503))||(['root','db-a','registration','view-route','root-font-fail'].includes(r.name)&&!r.ready)||(r.name.endsWith('style-fail')&&!r.detail?.styleWarning)||r.build!=='v182r13'))process.exitCode=1;
 for(const r of results)console.log(JSON.stringify({name:r.name,visible:r.visible,ready:r.ready,build:r.build,errors:r.errors,failedLocal:r.failedLocal,db:r.detail?.db,notice:r.detail?.notice,detail:r.detail,diagnostics:r.diagnostics,consoleErrors:r.consoleErrors}));
 for(const r of ownerResults)console.log(JSON.stringify({owner:r}));
 for(const r of handoffResults)console.log(JSON.stringify({handoff:r}));
 for(const r of displayResults)console.log(JSON.stringify({display:r}));
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
