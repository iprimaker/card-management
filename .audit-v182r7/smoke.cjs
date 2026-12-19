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
 ['root','/','#auth-form'], ['db-a','/?db=A','#auth-form'],['news','/?view=news&kind=notice','#news-history-list'],['updates','/?view=news&kind=update','#news-history-list'],['faq','/?view=faq','#faq-search'],['registration','/?view=card-registration','#registration-history-title'],['view-route','/view/','#public-owner']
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
 const results=[];
 try{
 for(const [name,url,sel] of cases) {
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  const requests=[],errors=[],failedLocal=[],diagnostics=[],consoleErrors=[];
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===base)return route.continue();
    requests.push({host:u.hostname,path:u.pathname,method:req.method()});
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
    if(['root','db-a','registration','view-route'].includes(name))await page.waitForFunction(()=>window.CARD_BOOT_READY===true,{timeout:30000}).catch(()=>{});
    else await page.waitForFunction(()=>getComputedStyle(document.body).visibility!=='hidden',{timeout:30000}).catch(()=>{});
    if(name==='news'||name==='updates')await page.waitForFunction(()=>document.querySelector('#news-history-list')?.textContent.includes('テストお知らせ'),{timeout:12000}).catch(()=>{});
    await page.waitForTimeout(650);
    visible=await page.locator(sel).isVisible();
    const state=await page.evaluate(()=>({build:window.CARD_BUILD||null,ready:window.CARD_BOOT_READY===true,db:window.CARD_DB?.key||null,body:document.body.innerText.slice(0,350),notice:document.querySelector('#news-history-list')?.textContent||''}));
    build=state.build;ready=state.ready;detail=state;
  }catch(e){detail=String(e.message).slice(0,350);}
  results.push({name,url,selector:sel,visible,build,ready,detail,errors,failedLocal,interceptedRequests:requests,diagnostics,consoleErrors});
  await context.close();
 }
 }finally{await browser.close();server.close();}
 fs.writeFileSync(path.join(__dirname,'smoke-results.json'),JSON.stringify(results,null,2));
 if(results.some(r=>!r.visible||r.errors.length||r.failedLocal.length||(['root','db-a','registration','view-route'].includes(r.name)&&!r.ready)||r.build!=='v182r7'))process.exitCode=1;
 for(const r of results)console.log(JSON.stringify({name:r.name,visible:r.visible,ready:r.ready,build:r.build,errors:r.errors,failedLocal:r.failedLocal,db:r.detail?.db,notice:r.detail?.notice,detail:r.detail,diagnostics:r.diagnostics,consoleErrors:r.consoleErrors}));
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
