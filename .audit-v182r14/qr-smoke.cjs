const {chromium}=require('playwright'), fs=require('fs'), assert=require('assert/strict');
const repo=process.env.QR_TEST_REPO||'phase1/repo/';
const qr=fs.readFileSync(repo+'assets/js/qr-tools.js','utf8'),common=fs.readFileSync(repo+'assets/js/common.js','utf8'),css=fs.readFileSync(repo+'assets/css/album.css','utf8');
const slice=(src,a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const dropdown=slice(common,'            /* dropdowns.js */','          }\n          if (["album", "shared", "browse"].includes(page))');
const setup=slice(qr,'      const manager = document.createElement("dialog");','      const managerStatus =')+
slice(qr,'      function quotaMeter(value)','      async function removeManaged(row)')+
slice(qr,'      let managerFilter =','      async function reloadManager()')+
slice(qr,'      manager.querySelector("[data-delete-all]").onclick','      function openManager()');
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox']});const results=[];
try{for(const width of [320,380,768,1280]){
const page=await browser.newPage({viewport:{width,height:800}});await page.route('**/*',r=>r.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.setContent('<!doctype html><html class="style-album style-main style-list"><body><main></main></body></html>');await page.addStyleTag({content:css.replace(/^@import[^;]*;/gm,"")});await page.addScriptTag({content:dropdown});await page.evaluate(({setup,icon})=>{
new Function('icon',`const limitHelp=()=>'<details class="qr-limit-help"><summary>登録上限について</summary></details>',uid=()=>'fixture',db=()=>mock,err=String, invalidateQrRead=()=>{},load=async()=>{},reloadManager=async()=>true;
const mock={rpc:async(name)=>{window.calls.push(name);return {}}},quotaStatus=async()=>({count:8,limit:100}),openInformation=row=>window.info=row.name,openManagedQr=row=>window.qr=row.name,removeManaged=async(row)=>{if(await confirmRemoval(row.name))window.deletions.push(row.name)};
const managerStatus={textContent:''};window.calls=[];window.deletions=[];
${setup}
managedRows=[{kind:'card',series:'aikatsu',name:'超長いカード名のスマートフォン一列表示確認'.repeat(5),target_id:1},{kind:'card',series:'onegai',name:'おねがいカード',target_id:2},{kind:'coordinate',series:'himitsu',name:'コーデ',target_id:3},{kind:'part',series:'primagi',name:'パーツ',target_id:4},{kind:'save',series:'aikatsu',name:'セーブ'.repeat(15),target_id:5},{kind:'save',series:'friend',name:'フレカ',target_id:6},{kind:'card',series:'aikatsu-all',name:'ALLカード',target_id:7},{kind:'save',series:'primagi',name:'プリマジセーブ',target_id:8}];managerReady=true;managerOwner=uid();manager.showModal();renderManager();refreshManagerQuota(uid(),managerRequest);
window.refreshFixture=()=>refreshManagerQuota(uid(),managerRequest);
window.removeFiltered=()=>{managedRows=managedRows.filter(r=>r.series!=='onegai');renderManager()};
`)(icon);
},{setup,icon:qr.match(/const icon =\s*('[^']*');/)[1].slice(1,-1)});
const mgr=page.locator('#account-qr-dialog');await mgr.locator('.qr-manager-quota-details').waitFor();assert.equal(await mgr.locator('.qr-manager-row').count(),8);
const geometry=await mgr.evaluate(el=>{const rows=[...el.querySelectorAll('.qr-manager-row')];return {width:el.clientWidth,scroll:el.scrollWidth,rows:rows.map(r=>r.getBoundingClientRect().height),fit:rows.every(r=>r.querySelector('.qr-manager-label').getBoundingClientRect().right <= r.querySelector('.qr-manager-row-actions').getBoundingClientRect().left+1),names:rows.map(r=>{const e=r.querySelector('.qr-manager-label > :is(button,span)');return getComputedStyle(e).whiteSpace})}});
assert(geometry.scroll<=geometry.width+1,JSON.stringify(geometry));assert(geometry.fit);assert(geometry.rows.every(h=>h<=35),JSON.stringify(geometry));assert(geometry.names.every(x=>x==='nowrap'));
await mgr.locator('.qr-manager-quota-details summary').click();await page.evaluate(()=>window.refreshFixture());assert(await mgr.locator('.qr-manager-quota-details').evaluate(e=>e.open));
const combo=mgr.getByRole('combobox');await combo.click();await page.getByRole('option',{name:'おねがい',exact:true}).click();assert.equal(await mgr.locator('.qr-manager-row').count(),1);assert.equal(await mgr.locator('.qr-manager-visible-count').textContent(),'1件');
await mgr.locator('.private-qr-button').click();assert.equal(await page.evaluate(()=>window.qr),'おねがいカード');
await mgr.locator('.qr-manager-name').click();assert.equal(await page.evaluate(()=>window.info),'おねがいカード');
await mgr.locator('.qr-manager-delete').click();const confirm=page.locator('.qr-manager-confirm');assert(await confirm.isVisible());await confirm.locator('[data-cancel]').click();assert.deepEqual(await page.evaluate(()=>window.deletions),[]);
await mgr.locator('[data-delete-all]').click();assert((await confirm.textContent()).includes('絞り込みに関係なく削除'));await confirm.locator('[data-cancel]').click();assert.deepEqual(await page.evaluate(()=>window.calls),[]);
await page.evaluate(()=>window.removeFiltered());assert.equal(await mgr.locator('.qr-manager-row').count(),7);await page.waitForFunction(()=>document.querySelector('#account-qr-dialog .album-select-value')?.textContent==='すべて');
await combo.focus();await combo.press('ArrowDown');assert(await page.getByRole('listbox').isVisible());await combo.press('Escape');assert.equal(await page.getByRole('listbox').count(),0);
assert.deepEqual(errors,[]);results.push({width,rows:geometry.rows,fit:geometry.fit,filter:true,quota:true,confirmation:true,keyboard:true,errors});await page.close();
}}finally{await browser.close()}console.log(JSON.stringify(results,null,2));})().catch(e=>{console.error(e);process.exit(1)});
