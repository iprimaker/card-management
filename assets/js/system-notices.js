(() => {
 'use strict';
 function noticeIcon(type){const paths={"update":"<path d=\"M19.5 8A8 8 0 1 0 20 14\"/><path d=\"M19.5 3.5V8H15\"/><path d=\"M12 8v4l2.5 1.5\"/>","outage":"<path d=\"m10.3 4.6-7.6 13A2 2 0 0 0 4.4 20h15.2a2 2 0 0 0 1.7-2.4l-7.6-13a2 2 0 0 0-3.4 0Z\"/><path d=\"M12 9v4.5m0 3h.01\"/>","emergency":"<path d=\"M8 16v-5a4 4 0 0 1 8 0v5M6 16h12v4H6zM12 2v2M4.5 5.5 6 7m13.5-1.5L18 7M2 12h2m16 0h2\"/>","congestion":"<path d=\"M4 7a13 13 0 0 1 16 0M7 10.5a8 8 0 0 1 10 0M10 14a3.5 3.5 0 0 1 4 0\"/><circle cx=\"12\" cy=\"18\" r=\"1\"/>","recovery":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12 2.7 2.7L16 9.5\"/>","maintenance":"<path d=\"M8 3v4m8-4v4M4 10h16\"/><rect x=\"4\" y=\"5\" width=\"16\" height=\"16\" rx=\"3\"/><path d=\"M8 14h3m-3 3h6\"/>","privacy":"<path d=\"m12 3 8 3v5c0 4.5-3 7.9-8 10-5-2.1-8-5.5-8-10V6z\"/><rect x=\"9\" y=\"10\" width=\"6\" height=\"5\" rx=\"1\"/><path d=\"M10 10V8a2 2 0 0 1 4 0v2\"/>","feature":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 8.5v7m5-7v7\"/>","bug":"<rect x=\"7\" y=\"7\" width=\"10\" height=\"13\" rx=\"5\"/><path d=\"M9 7V6a3 3 0 0 1 6 0v1M3 9l4 2m-4 5h4m14-7-4 2m4 5h-4M12 11v5\"/>","important":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 11v6m0-10h.01\"/>","notice":"<path d=\"M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4\"/>","terms":"<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 12h6m-6 4h4\"/>","startup":"<path d=\"m10.3 4.6-7.6 13A2 2 0 0 0 4.4 20h15.2a2 2 0 0 0 1.7-2.4l-7.6-13a2 2 0 0 0-3.4 0Z\"/><path d=\"M12 9v4.5m0 3h.01\"/>"};return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[type]||paths.important)+'</svg>'; }
 const base=new URL('../../',document.currentScript.src),nativeFetch=window.fetch.bind(window),queue=new Map();
 let quietUntil=0;
 let dialog,current,pending=0,flight,last=0,failures=0,timer,backoff=60000,restore,previousFocus,displayTimer,legalDetail=false;
 let pumpQueued=false,quietTimer;
 function schedulePump(){if(pumpQueued)return;pumpQueued=true;queueMicrotask(()=>{pumpQueued=false;pump();});}
 const memory=new Map(),tab=crypto.randomUUID();
 const read=(area,key)=>{try{const v=window[area].getItem(key);return v===null?memory.get(area+key):JSON.parse(v);}catch{return memory.get(area+key);}};
 const write=(area,key,value)=>{memory.set(area+key,value);try{window[area].setItem(key,JSON.stringify(value));}catch{}};
 const version=v=>{const m=/^v(\d+)r(\d+)$/.exec(v||'');return m?Number(m[1])*100000+Number(m[2]):null;};
 const context=()=>window.CARD_NOTICE_CONTEXT?.()||{ready:document.documentElement.dataset.cardPage==='browse',signedIn:false};
 function eligible(n){
  const now=Date.now(),c=context();
  if(n.enabled===false||n.starts&&!(Date.parse(n.starts)<=now)||n.ends&&!(Date.parse(n.ends)>now))return false;
  if(n.audience&&n.audience!=='all'&&(!c.ready||(n.audience==='signed_in')!==c.signedIn))return false;
  if(n.database&&(!c.ready||n.database!==c.database))return false;
  if(n.series&&(!c.ready||n.series!==c.series))return false;
  const v=version(window.CARD_BUILD);
  // A build notification is never valid for an already loaded or newer build.
  if(n.reload && (n.version || n.id.startsWith('build:'))){
   const target=version(n.version||n.id.slice(6));
   if(v===null||target===null||target<=v)return false;
  }
  if(n.min_version&&(v===null||v<version(n.min_version)))return false;if(n.max_version&&(v===null||v>version(n.max_version)))return false;
  return true;
 }
 const key=n=>'card-notice:'+n.id+':'+(n.repeat==='once'?'once':String(n.revision||1));
 function acknowledged(n){if(typeof n.isLocalAcknowledged==='function')return n.isLocalAcknowledged();const area=n.repeat==='session'?'sessionStorage':'localStorage',stamp=read(area,key(n));return !!stamp&&(n.repeat!=='interval'||Date.now()-stamp<Math.max(1,Number(n.repeat_hours)||24)*3600000);}
 function visibleBusy(){return [...document.querySelectorAll('[aria-busy="true"]')].some(e=>e.getClientRects().length&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden');}
 function busy(){return pending>0||Date.now()<quietUntil||context().busy||document.hidden||document.body?.classList.contains('auth-checking')||document.body?.style.visibility==='hidden'||!!document.querySelector('dialog[open]:not(#card-system-notice)')||visibleBusy()||[...document.querySelectorAll('video')].some(v=>v.srcObject&&v.getClientRects().length)||window.CARD_SHARE_HOST?.maintenance?.();}
 function acknowledge(n){write(n.repeat==='session'?'sessionStorage':'localStorage',key(n),Date.now());if(typeof n.onLocalAcknowledge==='function')n.onLocalAcknowledge();}
 function finish(ack=true){if(!current)return;const n=current;if(ack)acknowledge(n);write('localStorage','card-notice-lease',null);current=null;clearTimeout(displayTimer);dialog?.close();document.body.style.overflow=restore||'';if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});document.dispatchEvent(new Event('card-system-notice-closed'));schedulePump();}
 function pump(){
  // The app replaces body children when mounting its page template.
  if(dialog&&!dialog.isConnected){if(current)finish(false);dialog=null;}
  if(current){if(!eligible(current)||(!current.acknowledgeOnDisplay&&typeof current.isLocalAcknowledged==='function'&&current.isLocalAcknowledged())||document.querySelector('dialog[open]:not(#card-system-notice)')){finish(false);}return;}
  for(const [id,n] of queue)if(n.reload&&(n.version||id.startsWith('build:'))&&version(window.CARD_BUILD)!==null&&version(n.version||id.slice(6))!==null&&version(n.version||id.slice(6))<=version(window.CARD_BUILD))queue.delete(id);
  if(!document.body||busy())return;
  const lease=read('localStorage','card-notice-lease');if(lease&&lease.tab!==tab&&lease.until>Date.now())return;
  const n=[...queue.values()].filter(n=>eligible(n)&&!acknowledged(n)).sort((a,b)=>(b.priority||0)-(a.priority||0))[0];if(!n)return;
  if(!dialog){dialog=document.createElement('dialog');dialog.id='card-system-notice';dialog.setAttribute('aria-labelledby','system-notice-heading');dialog.innerHTML='<header><span data-icon aria-hidden="true"></span><strong>システムからのお知らせ</strong><button data-close aria-label="閉じる">×</button></header><h2 id="system-notice-heading"></h2><p data-message></p><p data-supplement></p><p data-version></p><footer><button data-action></button><button data-later>あとで</button></footer>';document.body.append(dialog);dialog.querySelector('[data-close]').onclick=()=>{if(legalDetail&&current)render(current);else finish();};dialog.querySelector('[data-later]').onclick=()=>finish();dialog.addEventListener('cancel',e=>{e.preventDefault();if((legalDetail||dialog.classList.contains('is-confirmation'))&&current)render(current);else finish();});dialog.addEventListener('close',()=>{if(current&&!dialog.open)finish();});}
  current=n;render(n);
  write('localStorage','card-notice-lease',{tab,until:Date.now()+120000});previousFocus=document.activeElement;restore=document.body.style.overflow;document.body.style.overflow='hidden';try{dialog.showModal();dialog.querySelector('[data-close]').focus();if(n.acknowledgeOnDisplay)acknowledge(n);if(n.ends)displayTimer=setTimeout(()=>finish(false),Math.min(2147483647,Date.parse(n.ends)-Date.now()));}catch{current=null;write('localStorage','card-notice-lease',null);document.body.style.overflow=restore;}
 }
 function render(n,confirming=false){
  legalDetail=false;dialog.classList.remove('is-legal-detail');dialog.querySelector('[data-legal-content]')?.remove();dialog.querySelector('[data-legal-links]')?.remove();
  for(const el of dialog.querySelectorAll('[data-message],[data-supplement],[data-version]'))el.hidden=false;
  dialog.classList.toggle('is-confirmation',confirming);
  dialog.dataset.priority=String(n.priority||0);const noticeType=n.type||(n.id==='startup-error'?'startup':n.reload?'update':'important');dialog.dataset.type=noticeType;
  dialog.querySelector('[data-icon]').innerHTML=noticeIcon(noticeType);
  dialog.querySelector('h2').textContent=confirming?'ページを再読み込みしますか？':n.title;
  dialog.querySelector('[data-message]').textContent=confirming?'保存が完了していることをご確認ください。再読み込み後は、現在の画面を開き直します。':n.message;
  dialog.querySelector('[data-supplement]').textContent=confirming?'':n.supplement||'';
  dialog.querySelector('[data-version]').textContent=!confirming&&n.version?'現在：'+window.CARD_BUILD+' ／ 最新：'+n.version:'';
  const action=dialog.querySelector('[data-action]'),later=dialog.querySelector('[data-later]');
  action.classList.add('primary');action.textContent=n.reload?'再読み込み':n.url?'詳細を確認':'確認しました';
  later.textContent=confirming?'キャンセル':'あとで';later.hidden=!(confirming||n.reload||n.url);
  later.onclick=()=>confirming?render(n):finish();
  if(!confirming&&typeof n.onLocalAcknowledge==="function"&&Array.isArray(n.legalDocuments)){
   const links=document.createElement('div');links.dataset.legalLinks='';
   for(const doc of n.legalDocuments){
    const b=document.createElement('button');b.type='button';b.textContent=doc.title;
    b.onclick=()=>{
     legalDetail=true;dialog.classList.add('is-legal-detail');links.remove();
     dialog.querySelector('h2').textContent=doc.title;
     for(const el of dialog.querySelectorAll('[data-message],[data-supplement],[data-version]'))el.hidden=true;
     const content=document.createElement('section');content.dataset.legalContent='';content.className='legal-body';
     // Only trusted, bundled SITE_INFO content is accepted here, never remote notices.
     content.innerHTML=doc.body;dialog.querySelector('footer').before(content);
     action.textContent='お知らせに戻る';action.onclick=()=>{render(n);dialog.scrollTop=0;dialog.querySelector('[data-action]').focus();};later.hidden=true;
     dialog.scrollTop=0;action.focus({preventScroll:true});
    };links.append(b);
   }dialog.querySelector('footer').before(links);
  }
  action.onclick=()=>{
   if(n.reload){
    if(!eligible(n)){queue.delete(n.id);finish(false);return;}
    if(pending||context().busy||Date.now()<quietUntil||visibleBusy()){
     dialog.querySelector('[data-message]').textContent='保存中の処理があります。完了してから、もう一度お試しください。';return;
    }
    if(!confirming){render(n,true);later.focus();return;}
    if(n.version&&typeof n.onLocalAcknowledge==='function')n.onLocalAcknowledge();
    const target=new URL(location.href);if(n.version){target.searchParams.set('_build',n.version);history.replaceState(history.state,'',target.href);location.reload();}else location.reload();
   }else{if(n.url){try{const u=new URL(n.url,location.href);if(u.protocol==='https:')window.open(u.href,'_blank','noopener');}catch{}}finish();}
  };
 }

 // Compare the actual bundled legal text, not the site's general build number.
 // Baselines are the documents in production before this feature was introduced.
 const legalBaseline=Object.freeze({"terms":"7aa4d4ea08a524c8","privacy":"0798443d2d033351"});
 function legalFingerprint(s){let h=14695981039346656037n;for(let i=0;i<s.length;i++){h^=BigInt(s.charCodeAt(i));h=BigInt.asUintN(64,h*1099511628211n);}return h.toString(16).padStart(16,'0');}
 function checkLegalRevision(){
  try{
   const c=context();
   if(!c.ready||c.signedIn!==true){queue.delete('legal-revision-local');if(current?.id==='legal-revision-local')finish(false);return;}
   const documents=['terms','privacy'].map(k=>({key:k,...window.SITE_INFO?.[k]}));
   if(documents.some(d=>typeof d.body!=='string'||!d.body||typeof d.title!=='string'))return;
   for(const d of documents)d.revision=legalFingerprint(d.body);
   const seenRevision=d=>read('localStorage','card-legal-seen:'+d.key)||legalBaseline[d.key];
   const changed=documents.filter(d=>seenRevision(d)!==d.revision);
   if(!changed.length){queue.delete('legal-revision-local');return;}
   if(queue.has('legal-revision-local')||current?.id==='legal-revision-local')return;
   const title=changed.map(d=>d.title).join('・');
   show({id:'legal-revision-local',audience:'signed_in',type:changed[0].key,priority:1,repeat:'revision',
    revision:changed.map(d=>d.key+'-'+d.revision).join('_'),
    title:title+'の改定について',message:title+'を改定しました。最新の内容をご確認ください。',
    legalDocuments:documents,
    isLocalAcknowledged:()=>changed.every(d=>seenRevision(d)===d.revision),
    onLocalAcknowledge:()=>{for(const d of changed)write('localStorage','card-legal-seen:'+d.key,d.revision);}
   });
  }catch(error){console.warn('Legal revision check unavailable',error);}
 }
 function show(n){if(!n||typeof n.id!=='string'||typeof n.title!=='string'||typeof n.message!=='string')return;queue.set(n.id,{repeat:'revision',priority:0,...n});pump();}
 window.CARD_SYSTEM_NOTICE=Object.freeze({show,checkLegalRevision,remove(id){queue.delete(id);if(current?.id===id)finish(false);},busy:()=>busy()});
 const errors=[];
 window.fetch=async(input,options={})=>{let url;try{url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);}catch{return nativeFetch(input,options);}
  const tracked=url.hostname.endsWith('.supabase.co')&&!url.pathname.includes('error-report');if(tracked)pending++;
  try{const r=await nativeFetch(input,options);if(tracked&&[429,502,503,504].includes(r.status)&&navigator.onLine!==false&&!document.hidden){errors.push(Date.now());while(errors[0]<Date.now()-120000)errors.shift();if(errors.length>=3)show({id:'local-congestion',type:'congestion',priority:1,repeat:'interval',repeat_hours:1,title:'現在、通信が混み合っています',message:'この端末からの通信で混雑が続いています。一部の操作に時間がかかる場合があります。時間をおいてから再度お試しください。'});}return r;}finally{if(tracked){pending--;quietUntil=Date.now()+1200;clearTimeout(quietTimer);quietTimer=setTimeout(schedulePump,1250);}}};
 async function check(){if(document.hidden||navigator.onLine===false||flight||Date.now()-last<backoff)return;last=Date.now();flight=(async()=>{
  let db,staticData;const opts={cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(8000)};
  const results=await Promise.allSettled([nativeFetch('https://dwhlljqfredkiijrimwe.supabase.co/rest/v1/rpc/card_system_notices_public',{...opts,method:'POST',headers:{apikey:'sb_publishable_DI0p9r9UnHDZXryphpWCxg_ZhO8Bc8u','Content-Type':'application/json'},body:'{}'}).then(r=>{if(!r.ok)throw Error();return r.json();}),nativeFetch(new URL('system-notices.json',base),opts).then(r=>{if(!r.ok)throw Error();return r.json();})]);
  if(results[0].status==='fulfilled')db=results[0].value;if(results[1].status==='fulfilled')staticData=results[1].value;
  if(!Array.isArray(db?.notices)&&!Array.isArray(staticData?.notices)){failures++;backoff=Math.min(900000,60000*2**failures);return;}
  failures=0;backoff=60000;const merged=new Map();for(const n of staticData?.notices||[])if(n&&typeof n.id==='string')merged.set(n.id,n);
  // A successful DB snapshot is authoritative for UUIDs, including stopped/removed notices.
  if(Array.isArray(db?.notices)){for(const id of merged.keys())if(/^[0-9a-f-]{36}$/i.test(id))merged.delete(id);for(const n of db.notices)if(n&&typeof n.id==='string')merged.set(n.id,n);}
  for(const [id,n] of queue)if(n.remote&&!merged.has(id)){queue.delete(id);if(current?.id===id)finish(false);}
  for(const n of merged.values()){if(n.enabled!==true||!eligible(n)){queue.delete(n.id);if(current?.id===n.id)finish(false);}else{if(current?.id===n.id&&current.revision!==n.revision)finish(false);show({...n,remote:true});}}
 })().finally(()=>{flight=null;});return flight;}
 function wake(){if(document.hidden){clearTimeout(timer);if(current)finish(false);return;}if(current)write('localStorage','card-notice-lease',{tab,until:Date.now()+120000});checkLegalRevision();pump();void check();clearTimeout(timer);timer=setTimeout(wake,60000);}
 document.addEventListener('visibilitychange',wake);window.addEventListener('storage',()=>pump());window.addEventListener('online',wake);window.addEventListener('pagehide',()=>{if(current)write('localStorage','card-notice-lease',null);});
 document.addEventListener('DOMContentLoaded',()=>{new MutationObserver(schedulePump).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','aria-busy','hidden','class','style'],childList:true});wake();window.CARD_PAGE_LIFECYCLE.repeat(()=>{if(!document.hidden){checkLegalRevision();pump();}},2000);},{once:true});
})();
