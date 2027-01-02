import assert from "node:assert/strict";
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const album = fs.readFileSync(path.join(root,"assets/js/album.js"),"utf8");
const registration = fs.readFileSync(path.join(root,"assets/js/account-tools.js"),"utf8");
const archive = fs.readFileSync(path.join(root,"assets/js/archive.js"),"utf8");
function between(source, start, end) {
  const a=source.indexOf(start), b=source.indexOf(end,a+start.length);
  assert.ok(a>=0 && b>a, start);
  return source.slice(a,b);
}
const parser = between(album,"    const registrationTypes =","    const callbackError =");
const router = between(album,"    async function openRegistrationTarget()","    function runNormalStartup(");
const linkFn = between(registration,"      function appendRegistrationName(","      function registrationCodeScope(");
const scopes=["aikatsu","onegai","himitsu","verse-onegai","verse-himitsu","verse-primagi","all-cardlist","all-stars","all-friends","all-onparade","all-planet","all-academy"];
const keyword="【おしのこ】 アイ コーデ・＆ 春";
function linkFor(scope, db="A") {
  let anchor;
  const document={createElement:()=>({style:{setProperty(){}}})};
  const append=new Function("rootURL","document","window",linkFn+"\nreturn appendRegistrationName;")(
    new URL("https://example.test/card-management/"),document,{CARD_DB:{key:db}});
  append({append(node){anchor=node}},keyword,scope,keyword);
  assert.equal(anchor.textContent,keyword);
  return new URL(anchor.href);
}
function harness(url,{guest=false,maintenance=false,leaveDuringLoad=false,manual=false,normal=true}={}) {
  const calls=[];
  const run=new Function("callbackQuery","siteBase","location","history","state","calls",
    parser+`\nlet session=state.guest?null:{user:{id:"U"}}, normalStartup=state.normal, maintenanceActive=state.maintenance,
    callbackPending=false, authResultShowing=false, recovering=false, game, aipriFamily;
    const selection={hidden:state.manual};
    const $=()=>selection;
    const clearReloadView=()=>calls.push(["clear"]);
    const chooseGame=(game, options)=>calls.push(["card",game,aipriFamily,options.query]);
    const requireShareVerse=async()=>{if(state.leaveDuringLoad) selection.hidden=true; return {open:async(f,options)=>calls.push(["verse",f,options.query,options.latest])}};
    const loadModule=async()=>{if(state.leaveDuringLoad) selection.hidden=true};
    const window={CARD_ALL:{openSystem:async(f,options)=>calls.push(["all",f,options.query])}};
    ${router}
    return {open:openRegistrationTarget, target:()=>registrationTarget};`
  );
  const location={href:url.href,replace:u=>calls.push(["guest",new URL(u)])};
  const history={state:null,replaceState:(_,__,u)=>calls.push(["history",u])};
  return {api:run(url.searchParams,new URL("https://example.test/card-management/"),location,history,{guest,maintenance,leaveDuringLoad,manual,normal},calls),calls};
}
for(const scope of scopes){
  const url=linkFor(scope);
  assert.equal(url.searchParams.get("db"),"A");
  assert.equal(url.searchParams.get("registrationType"),scope);
  assert.equal(url.searchParams.get("registrationQuery"),keyword);
  assert.equal(url.searchParams.has("view"),false);
  const {api,calls}=harness(url);
  assert.equal(await api.open(),true);
  const route=calls[0];
  if(scope.startsWith("verse-")) assert.deepEqual(route,["verse",scope.slice(6),keyword,false]);
  else if(scope.startsWith("all-")) assert.deepEqual(route,["all",scope.slice(4),keyword]);
  else assert.deepEqual(route,["card",scope==="aikatsu"?"aikatsu":"aipri",scope==="aikatsu"?undefined:scope==="himitsu"?"ひみつ":"おねがい",keyword]);
  assert.equal(api.target(),null);
  assert.equal(await api.open(),false);
  assert.equal(calls.filter(x=>x[0]==="history").length,1);
  const {api:guest,calls:guestCalls}=harness(url,{guest:true});
  assert.equal(await guest.open(),true);
  const dest=guestCalls[0][1];
  assert.equal(dest.searchParams.get("view"),"browse");
  assert.equal(dest.searchParams.get("type"),scope);
  assert.equal(dest.searchParams.get("q"),keyword);
}
assert.equal(linkFor("onegai","main").searchParams.get("db"),"main");
for(const options of [{maintenance:true},{normal:false}]){
  const {api,calls}=harness(linkFor("onegai"),options);
  assert.equal(await api.open(),false); assert.equal(calls.length,0);
}
for(const scope of ["verse-onegai","all-cardlist"]){
  const {api,calls}=harness(linkFor(scope),{leaveDuringLoad:true});
  assert.equal(await api.open(),true);
  assert.equal(calls.some(x=>["verse","card","all"].includes(x[0])),false);
  assert.equal(api.target(),null);
}
for(const [type,q] of [["invalid",keyword],["onegai",""],["onegai","x".repeat(501)]]){
  const url=new URL("https://example.test/card-management/");url.searchParams.set("registrationType",type);url.searchParams.set("registrationQuery",q);
  const {api,calls}=harness(url);
  assert.equal(await api.open(),false); assert.equal(calls.length,0);
}
assert.match(album,/if \(typeof options\.query === "string" && options\.query\.trim\(\)\) \{[\s\S]*?\$\("query"\)\.value = options\.query\.trim\(\);[\s\S]*?else restoreCardFilters\(\)/);
assert.match(archive,/resetFilters\(\);\s*if \(typeof options\.query === "string"[\s\S]*?qrFilter = "all";[\s\S]*?byId\("all-query"\)\.value = query/);
assert.match(album,/if \(!session && registrationTarget && await openRegistrationTarget\(\)\) return true;/);
assert.match(album,/if \(registrationTarget && await openRegistrationTarget\(\)\) return;/);
console.log("Registration personal navigation: 12 series, guest fallback, auth gate, malformed targets, navigation race, query reset passed.");