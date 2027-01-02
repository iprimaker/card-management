import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {fileURLToPath} from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = p => fs.readFileSync(path.join(root,p),"utf8");
for (const name of ["album","app","common","network","qr-tools","image-export","diagnostics"]) {
  new vm.Script(read("assets/js/"+name+".js"),{filename:name+".js"});
}
const network = read("assets/js/network.js");
const common = read("assets/js/common.js");
const album = read("assets/js/album.js");
const qr = read("assets/js/qr-tools.js");
const app = read("assets/js/app.js");
const manifest = JSON.parse(read("build.json")).build;
const index = read("index.html");
assert.match(manifest,/^v\d+r\d+$/);
assert.equal(network.match(/window\.CARD_BUILD = "([^"]+)"/)?.[1],manifest);
for (const name of ["network","app"])
  assert.ok(index.includes("assets/js/"+name+".js?v="+manifest),name+" entry cache identifier");
for (const name of ["album","common","qr-tools","image-export"])
  assert.ok(app.split("\n").some(line=>line.trim().startsWith('"'+name+'.js": "') && /v\d+r\d+/.test(line)),name+" bundle cache identifier");
const fastTimer = callback => { queueMicrotask(callback); return 0; };
let reports=[];
let windowFake={CARD_RUNTIME:{modules:{}},CARD_DIAGNOSTICS:{retryOutcome(...args){reports.push(args)}}};
const navigatorFake={onLine:true};
const commonStart=common.indexOf("  window.CARD_READ_RETRY =");
const commonEnd=common.indexOf('  modules["card-visibility.js"]',commonStart);
assert.ok(commonStart>=0&&commonEnd>commonStart);
new Function("window","navigator","setTimeout",common.slice(commonStart,commonEnd))(windowFake,navigatorFake,fastTimer);
const readRetry=windowFake.CARD_READ_RETRY;
let calls=0;
assert.equal((await readRetry(async()=>++calls===1?{error:{name:"TypeError",card_receipt:"R"},status:503}:{data:"ok",error:null})).data,"ok");
assert.equal(calls,2);
assert.deepEqual(reports,[["R",1,"recovered"]]);
calls=0;
assert.equal((await readRetry(async()=>{calls++;return {error:{name:"Error",code:"42501"},status:401};})).status,401);
assert.equal(calls,1);
let active=true;
const expired=await readRetry(async()=>{active=false;return {data:"old",error:null};},()=>active);
assert.equal(expired.error.name,"AbortError");
assert.equal(expired.data,null);
calls=0;
assert.equal((await readRetry(async()=>{calls++;throw new DOMException("View changed","AbortError")})).error.name,"AbortError");
assert.equal(calls,1);
const ns=network.indexOf("  async function readResult("),ne=network.indexOf("  const policies",ns);
assert.ok(ns>=0&&ne>ns);
const pre=network.slice(network.indexOf("  const retryable ="),network.indexOf("  function sessionLock"));
const readResult=new Function("window","navigator","document","deadlines","setTimeout","clearTimeout",
  pre+network.slice(ns,ne)+"\nreturn readResult;"
)(windowFake,navigatorFake,{hidden:false},new WeakMap(),(fn,ms)=>ms>=10000?1:fastTimer(fn),()=>{});
const parent=new AbortController();
let seen, count=0;
const cancelled=await readResult(()=>{
 count++;
 return {signal:parent.signal,abortSignal(s){seen=s;return this;},then(done){parent.abort(new DOMException("switch","AbortError"));done({data:"stale",error:null});}};
});
assert.equal(cancelled.error.name,"AbortError");
assert.equal(count,1);
assert.equal(seen.aborted,true);
assert.equal((await readResult(()=>Promise.resolve({data:"valid",error:null}))).data,"valid");
count=0;
assert.equal((await readResult(()=>{count++;return Promise.resolve({error:{code:"42501"},status:401})})).status,401);
assert.equal(count,1);
// A refresh started under user A may not be shared with user B on the same client.
const rs=network.indexOf("    refreshSession(client,");
const re=network.indexOf("\n  });\n})();",rs);
assert.ok(rs>=0&&re>rs);
let tail=Promise.resolve();
const api=new Function("refreshes","sessionLock","return ({"+network.slice(rs,re)+"});")(
 new WeakMap(),(project,fn)=>{const job=tail.then(fn);tail=job.catch(()=>{});return job;}
);
let currentSession={user:{id:"A"},access_token:"a",expires_at:1}, refreshed=0;
const client={auth:{refreshSession:async()=>{refreshed++;return {data:{session:currentSession}};},getSession:async()=>({data:{session:currentSession}})}};
const beforeA=currentSession;
const refreshA=api.refreshSession(client,"https://example.invalid",beforeA,()=>currentSession,()=>currentSession.user.id==="A");
assert.equal(api.refreshSession(client,"https://example.invalid",beforeA,()=>currentSession,()=>true),refreshA);
currentSession={user:{id:"B"},access_token:"b",expires_at:1};
const refreshB=api.refreshSession(client,"https://example.invalid",currentSession,()=>currentSession,()=>currentSession.user.id==="B");
assert.notEqual(refreshA,refreshB);
assert.equal((await refreshA).error.name,"AbortError");
assert.equal((await refreshB).data.session.user.id,"B");
assert.equal(refreshed,1);
const qs=qr.indexOf("      const feedSelector ="),qe=qr.indexOf("      new MutationObserver",qs);
assert.ok(qs>=0&&qe>qs);
const {inFeed,containsFeed}=new Function("output",qr.slice(qs,qe)+"\nreturn {inFeed,containsFeed};")({});
assert.equal(inFeed({nodeType:1,closest:()=>null}),false);
assert.equal(inFeed({nodeType:1,closest:()=>({})}),true);
assert.equal(inFeed({nodeType:3,parentElement:{closest:()=>({})}}),true);
const el={nodeType:1,matches:()=>false,querySelector:()=>null,contains:()=>false};
assert.equal(containsFeed(el),false);
assert.equal(containsFeed({...el,querySelector:()=>({})}),true);
const bs=album.indexOf("        function show(count)",album.indexOf("function renderRelatedSearch()"));
const be=album.indexOf("        if (relatedCounts.has(key))",bs);
assert.ok(bs>=0&&be>bs);
let hint={hidden:true,isConnected:true,querySelector:()=>null};
const show=new Function("hint","$","panel","compact","query","needle","source","family","ticket","relatedSequence","target",
 album.slice(bs,be)+"\nreturn show;"
)(hint,()=>hint,{hidden:false},v=>v,"x","x","onegai","onegai",1,1,"himitsu");
assert.doesNotThrow(()=>show(3));
assert.equal(hint.hidden,true);
const diagnostics=read("assets/js/diagnostics.js");
const ds=diagnostics.indexOf("  const assetPattern =");
const de=diagnostics.indexOf("  const allowedOperation",ds);
const as=diagnostics.indexOf("  const assetBuildPattern =");
const ae=diagnostics.indexOf("  function sendReport",as);
assert.ok(ds>=0&&de>ds&&as>=0&&ae>as);
let nodes=[{src:"https://example.test/assets/js/qr-tools.js?v=v182r34"}];
const {assetBuild,expectedLocalLogout}=new Function("location","document",
 diagnostics.slice(ds,de)+diagnostics.slice(as,ae)+"\nreturn {assetBuild,expectedLocalLogout};"
)({href:"https://example.test/index.html",origin:"https://example.test"},{querySelectorAll:()=>nodes});
assert.equal(assetBuild("https://example.test/assets/js/qr-tools.js?v=v182r14","asset_qr_tools_js_l1660_c15"),"v182r14");
assert.equal(assetBuild(null,"asset_qr_tools_js_l1660_c15"),"v182r34");
nodes.push({src:"https://example.test/assets/js/qr-tools.js?v=v182r33"});
assert.equal(assetBuild(null,"asset_qr_tools_js_l1660_c15"),"");
assert.equal(assetBuild("https://other.test/a.js?v=v182r34","asset_qr_tools_js_l1660_c15"),"");
assert.equal(assetBuild("https://example.test/assets/js/qr-tools.js?v=malformed","asset_qr_tools_js_l1660_c15"),"");
assert.equal(expectedLocalLogout("auth_logout","local",403,"user_not_found"),true);
assert.equal(expectedLocalLogout("auth_logout","global",403,"user_not_found"),false);
assert.equal(expectedLocalLogout("auth_logout","local",403,"forbidden"),false);
assert.equal(expectedLocalLogout("auth_logout","local",503,"user_not_found"),false);
assert.equal(expectedLocalLogout("card_album_change_quantity","local",403,"user_not_found"),false);
assert.equal(typeof JSON.parse(read("build.json")).asset_telemetry,"boolean");
const sh=qr.indexOf("      function schedule() {\n        if (document.hidden || scheduled)");
const se=qr.indexOf("      function render()",sh);
assert.ok(sh>=0&&se>sh);
let jobs=[],now=10000,attempts=0, failures=0,doc={hidden:false};
const schedule=new Function("document","window","Date","setTimeout","render",
 "let scheduled=false,renderTimer=null,renderRetryAt=0;"+qr.slice(sh,se)+"\nreturn schedule;"
)(doc,{CARD_DIAGNOSTICS:{report(){failures++}}},{now:()=>now},
 (fn,delay)=>{jobs.push({fn,delay});return jobs.length;},
 ()=>{if(++attempts===1) throw Error("simulated render failure");});
schedule();schedule();schedule();
assert.equal(jobs.length,1);
assert.equal(jobs[0].delay,50);
jobs.shift().fn();
assert.equal(failures,1);
schedule();assert.equal(jobs[0].delay,5000);
now+=5000;jobs.shift().fn();
schedule();assert.equal(jobs[0].delay,50);jobs.shift().fn();
doc.hidden=true;schedule();assert.equal(jobs.length,0);
const ls=album.indexOf('    $("logout-confirm").onclick = async () => {');
const le=album.indexOf("    async function deleteOwnAccount",ls);
assert.ok(ls>=0&&le>ls);
const logoutFactory=new Function("mode",`
 const userA={user:{id:"A"},access_token:"a"}, userB={user:{id:"B"},access_token:"b"};
 let session=userA, stored=userA, accountActionBusy=false, albumAuthOptions={};
 let accountPresenceLoggingOut=false, accountPresencePending=Promise.resolve(), accountPresenceSent=0, accountPresenceRetryAt=0, accountPresenceFailures=0;
 let recorded=0, signedout=0, messages=[], errorMessage="", presence=0;
 const dialog={open:true,close(){this.open=false;}}, confirm={}, message={set textContent(v){errorMessage=v;}};
 const $=id=>id==="logout-dialog"?dialog:id==="logout-confirm"?confirm:message;
 const db={auth:{signOut:async()=>{
   if(mode==="switch"){stored=session=userB;return {error:null};}
   if(mode==="local-error"){stored=null;return {error:Error("network failure")};}
   if(mode==="real-error")return {error:Error("network failure")};
   stored=null;return {error:null};
 },getSession:async()=>({data:{session:stored},error:null})}};
 const setAccountBusy=v=>{accountActionBusy=v;},storedAlbumSession=()=>stored,
 recordConfirmedLogout=async()=>{recorded++;},authChanged=async()=>{session=null;signedout++;},
 recordAccountPresence=()=>{presence++;},toast=v=>messages.push(v),translatedError=e=>e.message;
 `+album.slice(ls,le)+`
 return async()=>{await confirm.onclick();return {user:session?.user.id,recorded,signedout,messages,errorMessage,presence,busy:accountActionBusy,loggingOut:accountPresenceLoggingOut}};
 `);
let outcome=await logoutFactory("success")();
assert.equal(outcome.user,undefined);assert.equal(outcome.recorded,1);assert.equal(outcome.signedout,1);
outcome=await logoutFactory("local-error")();
assert.equal(outcome.user,undefined);assert.equal(outcome.recorded,0);assert.equal(outcome.messages.length,1);
outcome=await logoutFactory("real-error")();
assert.equal(outcome.user,"A");assert.equal(outcome.errorMessage,"network failure");
outcome=await logoutFactory("switch")();
assert.equal(outcome.user,"B");assert.equal(outcome.signedout,0);assert.equal(outcome.recorded,0);
assert.equal(outcome.busy,false);assert.equal(outcome.loggingOut,false);
console.log("PASS: syntax, release manifest, read retry, auth rejection, stale results, cancellation, notice scope, scheduling/backoff, related markup, asset identifiers, logout classification and handler");

 // Account settings are a flat overview; only actions open their existing dialogs.
const accountStart=album.indexOf("/* Account tools live independently");
const accountEnd=album.indexOf("/* modal-scrollbar.js */",accountStart);
assert.ok(accountStart>=0&&accountEnd>accountStart);
const accountUI=album.slice(accountStart,accountEnd);
assert.doesNotMatch(accountUI,/<details|<summary|aria-expanded|account-nickname-panel/);
assert.match(accountUI,/account-profile.*account-profile-name/);
assert.match(accountUI,/account-identity-section.*アルバムID/);
assert.match(accountUI,/append\(document\.querySelector\("\.logout-identity"\)\)/);
assert.match(accountUI,/actions\.append\(\$\("logout"\), \$\("account-delete-open"\)\)/);
assert.match(qr,/account-quota-link/);
assert.match(qr,/button\.onclick = openManager/);
assert.match(album,/\$\("account-delete-open"\)\.onclick = \(\) => openAccountActionDialog\(true\)/);
assert.match(album,/if \(elapsed >= 5000\)/);
const nickStart=album.indexOf("    function closeNicknameEditor()");
const nickEnd=album.indexOf('    $("nickname-top-close")',nickStart);
assert.ok(nickStart>=0&&nickEnd>nickStart);
const nicknameFlow=new Function(`
 const session={user:{user_metadata:{nickname:"検証"}}};
 let maintenanceActive=false,menuClosed=0,focused=0;
 const nodes={"nickname-dialog":{open:false,showModal(){this.open=true},close(){this.open=false}},
 "account-settings-dialog":{open:true},"profile-nickname":{focus(){focused++}},
 "nickname-message":{textContent:"old"},"edit-nickname":{}};
 const $=id=>nodes[id],closeMenu=()=>{menuClosed++};
 `+album.slice(nickStart,nickEnd)+`
 return {nodes,closeNicknameEditor,counts:()=>({focused,menuClosed}),maintenance:()=>{maintenanceActive=true}};
 `)();
nicknameFlow.nodes["edit-nickname"].onclick();
assert.equal(nicknameFlow.nodes["nickname-dialog"].open,true);
assert.equal(nicknameFlow.nodes["profile-nickname"].value,"検証");
assert.equal(nicknameFlow.nodes["nickname-message"].textContent,"");
assert.deepEqual(nicknameFlow.counts(),{focused:1,menuClosed:0});
nicknameFlow.closeNicknameEditor();
assert.equal(nicknameFlow.nodes["nickname-dialog"].open,false);
nicknameFlow.maintenance();
nicknameFlow.nodes["edit-nickname"].onclick();
assert.equal(nicknameFlow.nodes["nickname-dialog"].open,false);
console.log("PASS: flat account settings, direct nickname editing, QR action and deletion safeguard");

// A timeout must not poison the signal of the next maintenance-status attempt.
const msStart=common.indexOf("/* maintenance.js */");
const msEnd=common.indexOf("/* dropdowns.js */",msStart);
const msCode=common.slice(common.indexOf("(() => {",msStart),common.indexOf("})();",msStart)+5);
assert.ok(msStart>=0 && msEnd>msStart);
let signals=[], statusMaintenance=false, statusCalls=0;
const maintenanceWindow={
  APP_CONFIG:{supabaseUrl:"https://test.invalid",supabaseKey:"test"},
  CARD_READ_RETRY:readRetry, CARD_NETWORK:{trackDeadline(){},raceAbort:new Function(network.slice(network.indexOf("  function raceAbort("),network.indexOf("  function sessionLock("))+";return raceAbort")()}, CARD_PAGE_LIFECYCLE:{repeat(){}},addEventListener(){},
  fetch:async(url,options)=>{
    if(!url.endsWith("card_album_site_status"))throw Error("unexpected protected request");
    statusCalls++;signals.push(options.signal);
    if(statusCalls===1)return new Promise((_,reject)=>options.signal.addEventListener("abort",()=>reject(options.signal.reason),{once:true}));
    return Response.json({maintenance:statusMaintenance});
  }
};
new Function("window","navigator","document","setTimeout","clearTimeout",msCode)(
  maintenanceWindow,{onLine:true},{hidden:false},
  (fn,delay)=>{if(delay===7000 && statusCalls===0)queueMicrotask(fn);return 1;},()=>{});
const statusApi=maintenanceWindow.CARD_MAINTENANCE;
assert.deepEqual(await Promise.all([statusApi.check(),statusApi.check()]),[{maintenance:false},{maintenance:false}]);
assert.equal(statusCalls,2);assert.notEqual(signals[0],signals[1]);assert.equal(signals[0].aborted,true);assert.equal(signals[1].aborted,false);
await statusApi.check();assert.equal(statusCalls,2);
statusMaintenance=true;
await statusApi.check({force:true});
assert.equal((await statusApi.fetch("https://test.invalid/rest/v1/private")).status,403);
assert.equal(statusCalls,3);

// Recover from a rejected initial status read without reload or losing the session.
const startRecovery=album.indexOf("    function showStartupRetry(");
const endRecovery=album.indexOf("\n    startupButton.onclick = ",startRecovery);
assert.ok(startRecovery>=0&&endRecovery>startRecovery);
const recoveryFactory=new Function(`
 let normalStartup=true,startupReady=false,startupFlight=null,startupRetryTimer=null,startupFailures=0,startupRetryAt=0,startupSessionRead=null;
 let statusCalls=0,sessionCalls=0,applied=0,finished=0,session=null,maintenanceActive=false;
 const startupPanel={},startupText={},startupButton={},startupProbabilityRoute=null,albumAuthOptions={};
 const document={hidden:false},navigator={onLine:true};
 const expected={user:{id:"test"},refresh_token:"saved"};
 const db={auth:{getSession:async()=>{sessionCalls++;return {data:{session:expected}}}}};
 const window={CARD_MAINTENANCE:{check:async()=>{if(++statusCalls===1)throw new TypeError("network");return {maintenance:false}}}};
 const timers=new Map();let serial=0;
 const setTimeout=(fn,delay)=>{timers.set(++serial,{fn,delay});return serial},clearTimeout=id=>timers.delete(id);
 const storedAlbumSession=()=>expected,terminalRefreshCodes=new Set(),finishAuthCheck=()=>{finished++},
 translatedError=e=>e.message,fetchCatalog=async()=>{},restoreReloadView=async()=>{},
 authChanged=async(event,next)=>{applied++;session=next};
 `+album.slice(startRecovery,endRecovery)+`
 return {runNormalStartup,readStartupSession,timers,startupPanel,startupButton,
 state:()=>({startupReady,statusCalls,sessionCalls,applied,finished,session}),document,navigator};
 `)();
const firstStartup=recoveryFactory.runNormalStartup();
assert.equal(recoveryFactory.runNormalStartup(),firstStartup);
assert.equal(await firstStartup,false);
assert.equal(recoveryFactory.startupPanel.hidden,false);
assert.equal(recoveryFactory.startupButton.disabled,false);
assert.equal(recoveryFactory.state().applied,0);
assert.ok([...recoveryFactory.timers.values()].some(timer=>timer.delay>=14000));
assert.equal(await recoveryFactory.runNormalStartup(true),true);
assert.equal(recoveryFactory.startupPanel.hidden,true);
assert.equal(recoveryFactory.state().session.user.id,"test");
assert.equal(recoveryFactory.state().applied,1);
assert.equal(await recoveryFactory.runNormalStartup(true),true);
assert.equal(recoveryFactory.state().statusCalls,2);

// A UI deadline does not start another SDK refresh/session read.
let releaseRead, sdkReads=0;
const slowClient={auth:{getSession:()=>{sdkReads++;return new Promise(resolve=>{releaseRead=resolve})}}};
const slowRead=recoveryFactory.readStartupSession(slowClient);
await Promise.resolve();
const deadline=[...recoveryFactory.timers.values()].find(timer=>timer.delay===25000);
assert.ok(deadline);deadline.fn();
await assert.rejects(slowRead,{name:"TimeoutError"});
const repeatedRead=recoveryFactory.readStartupSession(slowClient);
assert.equal(sdkReads,1);
releaseRead({data:{session:{user:{id:"test"}}}});
assert.equal((await repeatedRead).data.session.user.id,"test");
console.log("PASS: independent status deadlines, maintenance guard, startup recovery, SDK single-flight");

 // Keep current sharing, contact, deletion and publication terms aligned.
const termsLine=common.split("\n").find(line=>line.trim().startsWith('terms: {title:'));
const privacyLine=common.split("\n").find(line=>line.trim().startsWith('privacy: {title:'));
assert.ok(termsLine&&privacyLine);
assert.match(termsLine,/最終改定日：2026年12月31日/);
assert.match(privacyLine,/最終改定日：2026年12月31日/);
assert.match(termsLine,/お気に入り及び譲渡・交換希望については、利用者が各項目の公開を有効にした場合に限り/);
assert.match(privacyLine,/公開を有効にしていないお気に入り及び譲渡・交換希望/);
assert.match(privacyLine,/ログイン中はアルバムIDにより受け付け/);
assert.match(privacyLine,/対象シリーズの選択が必要/);
assert.match(privacyLine,/登録済みQRコード、セーブコード及びフレンドカード、共有URL/);
assert.match(termsLine,/未利用アカウントの自動削除は停止しています/);
assert.match(privacyLine,/GitHub Pages.*Supabase/);
console.log("PASS: current terms and privacy disclosure");

// A read that ignores AbortSignal still returns at its UI deadline, and
// a late resolution cannot replace a later read.
const raceAbort=new Function(network.slice(network.indexOf("  function raceAbort("),network.indexOf("  function sessionLock("))+";return raceAbort")();
const stalledController=new AbortController();
let lateResolve;
const stalled=raceAbort(new Promise(resolve=>{lateResolve=resolve}),stalledController.signal);
stalledController.abort(new DOMException("deadline","TimeoutError"));
await assert.rejects(stalled,{name:"TimeoutError"});
lateResolve("stale");
assert.equal(await raceAbort(Promise.resolve("fresh"),new AbortController().signal),"fresh");
const boundedTimers=new Map();let timerID=0,requests=0;
const deadlineReader=new Function("window","navigator","document","deadlines","setTimeout","clearTimeout",
 pre+network.slice(ns,ne)+"\nreturn readResult;"
)(windowFake,navigatorFake,{hidden:false},new WeakMap(),(fn,ms)=>{if(ms<10000){queueMicrotask(fn);return 0;}boundedTimers.set(++timerID,fn);return timerID;},id=>boundedTimers.delete(id));
const boundedResult=deadlineReader(()=>{requests++;return requests===1?new Promise(()=>{}):Promise.resolve({data:"recovered",error:null});});
await Promise.resolve();
assert.equal(requests,1);
[...boundedTimers.values()][0]();
assert.equal((await boundedResult).data,"recovered");
assert.equal(requests,2);

// Unconfirmed QR state must never be classified as unregistered or registered.
// Both selected filters suspend while the authoritative read is unavailable.
const qrStart=qr.indexOf("      function matches(kind, id, parts = [])");
const qrEnd=qr.indexOf("      function mountFilters()",qrStart);
assert.ok(qrStart>=0&&qrEnd>qrStart);
const qrState=new Function(`
 let user="A", owner="A", qrReady=false, currentClient={}, qrOwnerClient=currentClient;
 const uid=()=>user,db=()=>currentClient,filters={card:"no",coordinate:"yes"};
 const rows=new Map([["card:1","secret"],["part:7","secret"]]);
 `+qr.slice(qrStart,qrEnd)+`
 return {matches,ready:()=>{qrReady=true},switchClient:()=>{currentClient={}},switchUser:()=>{user="B"},filters};
 `)();
assert.equal(qrState.matches("card","1"),true);
assert.equal(qrState.matches("card","2"),true);
assert.equal(qrState.matches("coordinate","5",["8"]),true);
qrState.ready();
assert.equal(qrState.matches("card","1"),false);
assert.equal(qrState.matches("card","2"),true);
assert.equal(qrState.matches("coordinate","5",["7"]),true);
assert.equal(qrState.matches("coordinate","5",["8"]),false);
qrState.switchClient();
assert.equal(qrState.matches("card","1"),true);
assert.match(qr,/QR登録状況を再確認/);
assert.match(qr,/window\.CARD_NETWORK\.readResult\(\s*\(\) => client\.rpc\("card_qr_list"/);
assert.match(qr,/if\(qrReady \|\| wasReady\)document\.dispatchEvent/);

// Recovery is limited to a fresh ordinary page, only once, and not after input.
const bootStart=app.indexOf("    function recoverBootWhenOnline(");
const bootEnd=app.indexOf("    Promise.all([styles, dependencies, preview])",bootStart);
const bootFactory=new Function("mode",`
 const page="album",invitationRoute=mode==="invite",signupHandoff=null;
 let bootInteracted=mode==="edited",reloaded=0,handler;
 const location={search:mode==="callback"?"?code=one-time":"",hash:"",reload(){reloaded++}};
 const navigator={onLine:false},document={hidden:false};
 const saved=new Map(),sessionStorage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
 const window={CARD_BUILD:"v182r37",CARD_BOOT_READY:false,addEventListener:(event,fn)=>{handler=fn}};
 `+app.slice(bootStart,bootEnd)+`
 return {run:()=>recoverBootWhenOnline({assetTimeout:true,assetScript:true}),online:()=>handler?.(),count:()=>reloaded};
 `);
const normalBoot=bootFactory("normal");normalBoot.run();normalBoot.online();normalBoot.online();assert.equal(normalBoot.count(),1);
for(const mode of ["invite","callback","edited"]){const flow=bootFactory(mode);flow.run();flow.online();assert.equal(flow.count(),0);}
assert.match(album,/window\.addEventListener\("online",resumeCatalog\)/);
assert.match(album,/catalogNeedsRetry = false; catalogFailures = 0/);
assert.match(album,/raceAbort\(response\.arrayBuffer\(\),controller\.signal\)/);
assert.match(common,/画像変換サービス（wsrv\.nl）/);
const imageExport=read("assets/js/image-export.js");
assert.match(imageExport,/const IMAGE_CONCURRENCY = 4/);
assert.match(imageExport,/if\(failed.size\)throw/);
console.log("PASS: hard read deadline, QR status/filter safety, boot reconnect protection, catalog retry, policy and image safeguards");

// Catalog layout: the new disclosure controller reverses from the current
// measured height, honors native programmatic collapse, and respects reduced motion.
const catalogList=read("assets/js/list.js");
const catalogMotion=catalogList.slice(catalogList.indexOf("/* Catalog disclosures:"));
const catalogCss=read("assets/css/catalog-search-layout.css");
const advanced=read("assets/js/advanced-settings.js");
assert.match(catalogCss,/background-color: #fff !important/);
assert.match(catalogCss,/\.catalog-query-clear/);
assert.match(catalogCss,/summary::after \{ content: none; display: none; \}/);
assert.doesNotMatch(catalogCss,/summary::after \{[^}]*rotate\(/);
assert.match(advanced,/bar\.before\(row\)/);
assert.match(advanced,/const keyword=panel\.closest\('\.catalog-search-layout'\)/);
assert.match(album,/\? String\(entries\.length\)/);
assert.match(read("assets/js/archive.js"),/\? String\(entries\.length\)/);
assert.match(read("assets/js/public.js"),/active \? String\(active\)/);
for(const file of ["index.html","view/index.html"]){
  const html=read(file);
  assert.ok(html.includes("catalog-search-layout.css?v="+manifest));
  assert.ok(html.includes("advanced-settings.js?v="+manifest));
  assert.match(html,/data-public-clear="query"[^>]*>×<\/button>/);
}
{
  const listeners={}; let reduced=false, currentHeight=180, currentPadding="12px", currentOpacity="1", lastAnimation;
  let panel, dropdownCloses=[];
  const body={hidden:false,style:{overflow:""},getBoundingClientRect:()=>({height:currentHeight,width:360}),
    animate(frames){return lastAnimation={frames,cancelled:false,cancel(){this.cancelled=true;currentHeight=180;currentPadding="12px";currentOpacity="1";}}}};
  panel={open:false,dataset:{},querySelector:()=>body,matches:()=>true,removeAttribute(){delete this.dataset.catalogMotion;}};
  const summary={parentElement:panel,getBoundingClientRect:()=>({width:116})};
  vm.runInNewContext(catalogMotion,{
    window:{CARD_MULTI_FILTER:{closeWithin:p=>dropdownCloses.push(["multi",p])},CARD_SELECTS:{closeWithin:p=>dropdownCloses.push(["single",p])}},
    document:{addEventListener:(type,fn)=>{listeners[type]=fn;}},
    getComputedStyle:()=>({opacity:currentOpacity,marginTop:"8px",paddingTop:currentPadding,paddingBottom:currentPadding,borderTopWidth:"1px",borderBottomWidth:"1px"}),
    matchMedia:()=>({matches:reduced})
  });
  const click=()=>listeners.click({target:{closest:()=>summary},preventDefault(){},stopPropagation(){}});
  click();assert.equal(panel.open,true);assert.equal(lastAnimation.frames[0].height,"0px");assert.equal(lastAnimation.frames[1].height,"180px");
  assert.match(lastAnimation.frames[0].clipPath,/244px/);
  assert.equal(lastAnimation.frames[1].clipPath,"inset(0px 0px 0px 0px round 14px)");
  assert.equal(dropdownCloses.length,0);
  const opening=lastAnimation;currentHeight=70;currentPadding="5px";currentOpacity=".5";click();assert.equal(opening.cancelled,true);assert.equal(lastAnimation.frames[0].height,"70px");assert.equal(lastAnimation.frames[1].height,"0px");assert.equal(panel.dataset.catalogMotion,"closing");
  assert.deepEqual(dropdownCloses.map(x=>x[0]),["multi","single"]);
  assert.match(lastAnimation.frames[1].clipPath,/244px/);
  currentHeight=40;click();assert.equal(lastAnimation.frames[0].height,"40px");lastAnimation.onfinish();assert.equal(panel.open,true);assert.equal(body.style.overflow,"");
  click();lastAnimation.onfinish();assert.equal(panel.open,false);assert.equal(panel.dataset.catalogMotion,undefined);
  click();const interrupted=lastAnimation;panel.open=false;const beforeToggle=dropdownCloses.length;listeners.toggle({target:panel});assert.equal(interrupted.cancelled,true);assert.equal(body.style.overflow,"");
  assert.equal(dropdownCloses.length,beforeToggle+2);
  reduced=true;click();assert.equal(panel.open,true);const beforeReduced=dropdownCloses.length;click();assert.equal(panel.open,false);assert.equal(dropdownCloses.length,beforeReduced+2);
}
console.log("PASS: catalog clear controls, numeric count, preset placement, anchored disclosure motion, and coordinated dropdown close");
{
  // Actual menu teardown: close only the menu belonging to the collapsed catalog.
  for (const [source, start, end, multi] of [
    [catalogList,"      function closeMenu(restoreFocus = false, immediate = false)","      function positionMenu()",true],
    [common,"              function close(restoreFocus = false, immediate = false)","              function sync(select)",false],
  ]) {
    const a=source.indexOf(start), b=source.indexOf(end,a);
    assert.ok(a>=0&&b>a);
    let departed=0, removed=0, hidden=0, focused=0, expanded="true";
    const select={value:"selected"};
    const menu={hasAttribute:()=>true,hidePopover:()=>hidden++,remove:()=>removed++,contains:()=>true};
    const button={isConnected:true,setAttribute:(name,value)=>{if(name==="aria-expanded")expanded=value;},removeAttribute(){}};
    const active=multi?{select,button,list:menu,wrapper:{removeAttribute(){}}}:{select,button,menu};
    const api=new Function("initial","window","document","clearTimeout",
      "let active=initial,query='',queryTimer;"+source.slice(a,b)+";return {closeWithin,active:()=>active};"
    )(active,{CARD_UI_MOTION:{depart:()=>departed++}},{activeElement:{}},()=>{});
    api.closeWithin({contains:()=>false});
    assert.equal(api.active(),active);
    api.closeWithin({contains:x=>x===select,querySelector:()=>({focus:()=>focused++})});
    assert.equal(api.active(),null);assert.equal(expanded,"false");assert.equal(hidden,1);
    assert.equal(removed,1);assert.equal(departed,0);assert.equal(focused,1);assert.equal(select.value,"selected");
  }
}
console.log("PASS: single/multiple dropdown closure without ghost or selection mutation");

// Menu-only visual treatment: preserve the clickable scrim without any dimming,
// and keep the distinct dialog backdrop unchanged.
const menuCss=read("assets/css/album.css");
assert.match(menuCss,/\.album-menu-scrim \{[^}]*background:transparent;/);
assert.match(menuCss,/body\.album-menu-open \.album-menu-scrim \{ opacity:1; visibility:visible; \}/);
assert.match(menuCss,/\.album-modal-shade \{[^}]*background:#49323f32;/);
assert.match(menuCss,/#nav#nav > :is\(\.album-menu-action,#game-switch\) \{[^}]*box-shadow:-3px 4px 14px #49323f24,0 1px 4px #49323f0d !important;/);
console.log("PASS: transparent menu scrim, local menu shadows and preserved modal backdrop");

// Active catalog conditions keep their existing clear handlers and hide empty rows.
assert.match(catalogCss, /:not\(:has\(> \.filter-chip\)\) \{\s*display: none !important/);
assert.match(catalogCss, /\[data-verse-clear="series"\]\) > span:first-child \{\s*font-size: 0/);
assert.match(read("assets/js/public.js"), /key === "series" \? "" : esc\(fields\(\)/);
console.log("PASS: compact active catalog conditions, empty-state suppression and series labels");
