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
console.log("PASS: flat account settings, QR action and deletion safeguard");
