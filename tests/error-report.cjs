const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const {stripTypeScriptTypes}=require('node:module');
const root=path.resolve(__dirname,'../edge-functions'),saved=[];
const ops='https://dwhlljqfredkiijrimwe.supabase.co',env={SUPABASE_URL:ops,SUPABASE_SERVICE_ROLE_KEY:'test-service-key',REGISTRANT_DATABASES_JSON:JSON.stringify([{key:'main',prefix:'',url:'https://lwbzwxoilpwouwnjgsed.supabase.co',serviceKey:'test-main-key'}]),CARD_DIAGNOSTIC_RELAY_KEY_MAIN:'ab'.repeat(32)};
const ctx=vm.createContext({Request,Response,Headers,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,AbortSignal,crypto:require('node:crypto').webcrypto,console,Deno:{env:{get:key=>env[key]},serve:fn=>ctx.handler=fn},fetch:async(url,opts)=>{if(url.endsWith('card_error_permit_v180'))return Response.json(true);if(url.endsWith('card_error_ingest_v180')){saved.push(JSON.parse(opts.body));return Response.json({accepted:true})}throw Error('Unexpected network call')}});
for(const file of ['_shared/error-report.ts','_shared/relay.ts','error-report/index.ts']){
 const raw=fs.readFileSync(path.join(root,file),'utf8');const js=stripTypeScriptTypes(raw).replace(/^import[\s\S]*?;\n/gm,'').replace(/\bexport /g,'');vm.runInContext(js,ctx);
}
const fixture=(patch={})=>({receipt:'E-'+require('node:crypto').randomBytes(12).toString('hex').toUpperCase(),operation:'asset_qr_tools_js_l1660_c15',stage:'runtime',status:0,upstream:'',exception:'TypeError',version:'v181r104',target_database:'unknown',...patch});
function request(report,extra={}){return new Request(ops+'/functions/v1/error-report',{method:'POST',headers:{Origin:'https://iprimaker.github.io','Content-Type':'application/json',...extra},body:JSON.stringify({database:'main',report})})}
(async()=>{
 let count=0;
 for(const [patch,cause] of [[{},'E-9X4W7N'],[{operation:'card_qr_save',stage:'response',status:500},'E-N7Q3C9'],[{stage:'resource'},'E-W6P2R8'],[{operation:'card_album_site_status',stage:'request'},'E-7N3F5X'],[{operation:'card_album_change_quantity_once',stage:'response',status:500,upstream:'57014'},'E-6H9Q2W']]){const r=await ctx.handler(request(fixture(patch)));assert.equal(r.status,200);assert.equal((await r.json()).accepted,true);assert.equal(saved.at(-1).p_cause,cause);assert.equal(saved.at(-1).p_identity_status,'anonymous');assert.equal(saved.at(-1).p_user_id,null);count++}
 let before=saved.length;
 for(const patch of [{operation:'unknown_operation'},{raw_message:'private input'},{url:'https://example.com'},{telemetry:{test_account:true}}]){const r=await ctx.handler(request(fixture(patch)));assert.equal(r.status,400);assert.equal(saved.length,before);count++}
 assert.equal((await ctx.handler(request(fixture(),{Origin:'https://untrusted.example'}))).status,403);count++;
 const huge=new Request(ops,{method:'POST',headers:{Origin:'https://iprimaker.github.io'},body:'x'.repeat(4097)});assert.equal((await ctx.handler(huge)).status,413);count++;
 const payload={report:fixture(),identity:'anonymous',userID:null,albumID:null,ip:'127.0.0.1'};const time=String(Date.now()),bytes=new TextEncoder().encode(JSON.stringify(payload));ctx.bytes=bytes;ctx.time=time;
 const sig=await vm.runInContext('sign(relaySecret("CARD_DIAGNOSTIC_RELAY_KEY_MAIN"), "main", time, bytes)',ctx);
 const signed=(signature,override=bytes)=>new Request(ops,{method:'POST',headers:{'x-card-relay-source':'main','x-card-relay-time':time,'x-card-relay-signature':signature},body:override});
 const accepted=await ctx.handler(signed(sig));assert.equal(accepted.status,200);assert.equal((await accepted.json()).accepted,true);assert.equal(saved.at(-1).p_identity_status,'anonymous');count++;
 assert.equal((await ctx.handler(signed('0'.repeat(64)))).status,403);assert.equal((await ctx.handler(signed(sig,new TextEncoder().encode(JSON.stringify({...payload,identity:'administrator'}))))).status,403);count+=2;
 console.log(`PASS ${count} ingress/classification scenarios: runtime versus QR APIs, strict report schema, origin/size enforcement, actual HMAC verification and tamper rejection`);
})().catch(e=>{console.error(e);process.exitCode=1});
