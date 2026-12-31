import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>fs.readFileSync(path.join(root,p),"utf8");
const build=JSON.parse(read("build.json")).build;
assert.match(build,/^v\d+r\d+$/);
const index=read("index.html"), network=read("assets/js/network.js"), app=read("assets/js/app.js");
assert.equal(network.match(/window\.CARD_BUILD\s*=\s*"([^"]+)"/)?.[1],build,"manifest/runtime build mismatch");
for(const name of ["network","app"]) assert.ok(index.includes("assets/js/"+name+".js?v="+build),name+" entry cache identifier mismatch");
const base=process.argv[2];
if(base){
 const changed=execFileSync("git",["diff","--name-only",base,"HEAD"],{cwd:root,encoding:"utf8"}).trim().split("\n").filter(Boolean);
 for(const file of changed){
  const m=file.match(/^assets\/(js|css)\/([^/]+)$/);
  if(!m) continue;
  const name=m[2];
  const prefix="assets/"+m[1]+"/"+name+"?v=";
  const direct=index.indexOf(prefix);
  const bundled=app.split("\n").find(v=>v.trim().startsWith('"'+name+'": "') && /v\d+r\d+/.test(v));
  assert.ok(direct>=0||bundled,"Changed asset has no cache version: "+file);
  if(direct>=0) assert.equal(index.slice(direct+prefix.length).split(/["'\s]/)[0],build,"stale direct asset: "+file);
  if(bundled) assert.equal(bundled.match(/v\d+r\d+/)?.[0],build,"stale bundled asset: "+file);
 }
}
console.log("Release validation passed: "+build);
