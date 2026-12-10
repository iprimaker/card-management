const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const path=require('node:path');const root=path.resolve(__dirname,'..');
const source=name=>fs.readFileSync(path.join(root,'assets/js',name),'utf8');
const common=source('common.js'),helper=common.slice(common.indexOf('  window.CARD_READ_RETRY ='),common.indexOf('  modules["card-visibility.js"]'));
const block=common.slice(common.indexOf('/* maintenance.js */'),common.indexOf('/* dropdowns.js */'));
const maintenance=block.slice(block.indexOf('(() => {'),block.lastIndexOf('})();')+5);
function environment(fetch,diagnostics=false,timeoutScale=false){
 const events={},jobs=[],reports=[],outcomes=[],timers=new Set();
 const add=(name,fn)=>(events[name]||=[]).push(fn);
 const doc={hidden:false,addEventListener:add};
 const win={fetch,APP_CONFIG:{supabaseUrl:'https://lwbzwxoilpwouwnjgsed.supabase.co',supabaseKey:'test'},CARD_BUILD:'v181r104',addEventListener:add,
 CARD_PAGE_LIFECYCLE:{repeat(fn){jobs.push(fn)}},CARD_NETWORK:{trackDeadline(){},timeoutFor(){return 10000}}};
 const timer=(fn,ms)=>{const handle=setTimeout(()=>{timers.delete(handle);fn()},ms<3000?0:timeoutScale?10:ms);timers.add(handle);return handle};
 const ctx=vm.createContext({window:win,document:doc,navigator:{onLine:true},setTimeout:timer,clearTimeout:clearTimeout,AbortController,DOMException,Response,Request,Headers,URL,crypto:require('node:crypto').webcrypto,Uint8Array,TextDecoder,performance,location:{href:'https://iprimaker.github.io/card-management/'},console,atob});
 if(diagnostics)vm.runInContext(source('diagnostics.js'),ctx);
 else win.CARD_DIAGNOSTICS={retryOutcome:(...args)=>outcomes.push(args),responseError:async r=>({...await r.clone().json(),status:r.status})};
 vm.runInContext(helper,ctx);
 return {ctx,win,doc,events,jobs,reports,outcomes,close(){for(const t of timers)clearTimeout(t)}};
}
const receipt=n=>'E-'+String(n).padStart(24,'0');
const response=(data,status=200)=>Response.json(data,{status});
const tick=()=>new Promise(r=>setTimeout(r,15));
(async()=>{
 let count=0;
 const e=environment();
 try{
 const fn=e.win.CARD_READ_RETRY;
 let n=0;await fn(async()=> ++n<=2?{status:503,error:{card_receipt:receipt(n)}}:{data:1,error:null});
 assert.equal(n,3);assert.deepEqual(e.outcomes,[[receipt(1),2,'recovered'],[receipt(2),1,'recovered']]);count++;
 n=0;e.outcomes.length=0;await fn(async()=>{n++;return{status:403,error:{card_receipt:receipt(3)}}});assert.equal(n,1);assert.deepEqual(e.outcomes,[[receipt(3),0,'failed']]);count++;
 n=0;await fn(async()=>{if(++n===1)throw Object.assign(new TypeError('network'),{card_receipt:receipt(4)});return{error:null}});assert.equal(n,2);count++;
 n=0;await assert.rejects(fn(async()=>{n++;throw Object.assign(new Error('aborted'),{name:'AbortError'})}));assert.equal(n,1);count++;
 let active=true;n=0;await fn(async()=>{n++;active=false;return{status:0,error:{name:'TypeError'}}},()=>active);assert.equal(n,1);count++;
 e.ctx.navigator.onLine=false;n=0;const offline=await fn(async()=>{n++});assert.equal(n,0);assert.equal(offline.error.name,'AbortError');count++;
 }finally{e.close()}
 {
 const calls=[];let failures=1;const e=environment(async url=>{calls.push(url);if(url.endsWith('site_status')){if(failures-->0)throw Object.assign(new TypeError('network'),{card_receipt:receipt(5)});return response({maintenance:false})}return response({ok:true})});
 try{vm.runInContext(maintenance,e.ctx);const results=await Promise.all(['a','b','c'].map(k=>e.win.CARD_MAINTENANCE.fetch(e.win.APP_CONFIG.supabaseUrl+'/rest/v1/'+k)));assert(results.every(r=>r.ok));assert.equal(calls.filter(u=>u.endsWith('site_status')).length,2);assert.equal(calls.length,5);assert.deepEqual(e.outcomes,[[receipt(5),1,'recovered']]);count++;}finally{e.close()}
 }
 {
 let healthy=false;const calls=[];const e=environment(async url=>{calls.push(url);return url.endsWith('site_status')?healthy?response({maintenance:false}):response({card_receipt:receipt(6)},503):response({ok:true})});
 try{vm.runInContext(maintenance,e.ctx);const api=e.win.CARD_MAINTENANCE;const results=await Promise.allSettled(['a','b'].map(k=>api.fetch(e.win.APP_CONFIG.supabaseUrl+'/rest/v1/'+k)));assert(results.every(r=>r.status==='rejected'));assert(results.every(r=>r.reason.message.includes(receipt(6))));assert.equal(calls.length,3);await assert.rejects(api.check());assert.equal(calls.length,3);count++;
 healthy=true;await api.check({force:true});assert.equal(calls.length,4);await api.fetch(e.win.APP_CONFIG.supabaseUrl+'/rest/v1/a');assert.equal(calls.length,5);count++;
 }finally{e.close()}
 }
 {
 let healthy=false,calls=0;const e=environment(async()=>{calls++;return healthy?response({maintenance:false}):response({},503)});
 try{vm.runInContext(maintenance,e.ctx);await assert.rejects(e.win.CARD_MAINTENANCE.check());healthy=true;for(const fn of e.events.online)fn();await tick();assert.equal(calls,4);assert.equal(e.win.CARD_MAINTENANCE.state.maintenance,false);count++;}finally{e.close()}
 }
 {
 const calls=[];const e=environment(async url=>{calls.push(url);return response({maintenance:true})});
 try{vm.runInContext(maintenance,e.ctx);const r=await e.win.CARD_MAINTENANCE.fetch(e.win.APP_CONFIG.supabaseUrl+'/rest/v1/rpc/card_album_change_quantity_once',{method:'POST',body:'{}'});assert.equal(r.status,403);assert.equal(calls.length,1);assert.equal((await r.json()).message,'CARD_ALBUM_MAINTENANCE');count++;}finally{e.close()}
 }
 {
 let release;const calls=[];const e=environment(async url=>{calls.push(url);if(url.endsWith('site_status'))return new Promise(r=>release=r);return response({ok:true})});
 try{vm.runInContext(maintenance,e.ctx);const c=new AbortController();const pending=e.win.CARD_MAINTENANCE.fetch(e.win.APP_CONFIG.supabaseUrl+'/rest/v1/a',{signal:c.signal});const done=assert.rejects(pending);await tick();c.abort();release(response({maintenance:false}));await done;assert.equal(calls.length,1);count++;}finally{e.close()}
 }
 {
 let calls=0;const e=environment(async(url,opts)=>{calls++;await new Promise((yes,no)=>opts.signal.addEventListener('abort',()=>no(opts.signal.reason),{once:true}));},false,true);
 try{vm.runInContext(maintenance,e.ctx);await assert.rejects(e.win.CARD_MAINTENANCE.check());assert.equal(calls,1);count++;}finally{e.close()}
 }
 {
 // Exercise the real fetch diagnostics and SDK-like loss of Error properties.
 const reports=[];let networkCalls=0;const e=environment(async(url,opts)=>{
 if(url.includes('/functions/')){reports.push(JSON.parse(opts.body).report);return response({accepted:true})}
 networkCalls++;throw new TypeError('Failed to fetch');},true);
 try{vm.runInContext(maintenance,e.ctx);const api=e.win.CARD_MAINTENANCE;const client=e.win.CARD_DIAGNOSTICS.wrapClient({rpc(){return{url:e.win.APP_CONFIG.supabaseUrl+'/rest/v1/rpc/card_album_my_id',method:'POST',then(resolve){return api.fetch(this.url,{method:'POST',body:'{}'}).then(async r=>({data:await r.json(),error:null}),error=>({error:{message:String(error)},status:0})).then(resolve)}}}},e.win.APP_CONFIG.supabaseUrl);
 await client.rpc('card_album_my_id');await tick();for(const fn of e.events.pagehide)fn();await tick();assert.equal(networkCalls,3);assert(reports.every(r=>r.operation==='card_album_site_status'));assert(reports.some(r=>r.telemetry.retry_outcome==='failed'&&r.telemetry.retry_count===2));count++;
 }finally{e.close()}
 }
 {
 // Retry and quantity final outcomes must flush promptly, with the same receipt.
 const reports=[];const e=environment(async(url,opts)=>{reports.push(JSON.parse(opts.body).report);return response({accepted:true})},true);
 try{const d=e.win.CARD_DIAGNOSTICS;const id='12345678-1234-1234-1234-123456789012';const receipt=d.report(new TypeError('network'),{operation:'card_album_change_quantity_once',stage:'request',telemetry:{operation_kind:'write',operation_id:id}});d.retryOutcome(receipt,1,'recovered');d.quantityOutcome(id,'saved');await tick();assert.equal(reports.length,2);assert.equal(reports[1].receipt,receipt);assert.equal(reports[1].telemetry.retry_outcome,'recovered');assert.equal(reports[1].telemetry.save_outcome,'saved');count++;}finally{e.close()}
 }
 {
 const album=source('album.js'),fn=album.slice(album.indexOf('    function refreshAlbumOwnerSummary('),album.indexOf('    function renderOwnerAlbumId('));
 for(const mode of ['recover','account-change','hidden']){
 const e=environment();let calls=0;
 try{
 const session={user:{id:'user-a'}};
 Object.assign(e.ctx,{session,db:{rpc(){return{abortSignal(){return this},then(resolve){calls++;if(mode==='account-change')session.user.id='user-b';if(mode==='hidden')e.doc.hidden=true;return Promise.resolve(calls===1?{status:503,error:{card_receipt:receipt(9)}}:{data:{systems:{}},error:null}).then(resolve)}}}},maintenanceActive:false,$:()=>({hidden:false}),ownerSummaryError:false,renderAlbumOwnerSummary(){},ownerSummaryFlight:null,ownerSummaryRetryAt:0,ownerSummaryEpoch:0,ownerSummaryUser:null,ownerSummary:null,ownerSummaryAt:0,ownershipReady:true,ownershipLoadedUser:'user-a',loadOwnership:async()=>{},loadAlbumIdentity:async()=>{}});
 vm.runInContext(fn,e.ctx);await vm.runInContext('refreshAlbumOwnerSummary()',e.ctx);
 assert.equal(calls,mode==='recover'?2:1);assert.equal(e.ctx.ownerSummaryUser,mode==='recover'?'user-a':null);count++;
 }finally{e.close()}
 }
 }
 console.log(`PASS ${count} recovery scenarios: bounded retries, all receipts, cancellation/offline, shared gate, force/online recovery, blocked writes, total deadline, SDK propagation, prompt outcomes`);
})().catch(error=>{console.error(error);process.exitCode=1});
