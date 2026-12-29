/* Emergency reloads are opt-in, version-bounded, and never interrupt saves. */
(() => {
  'use strict';
  const base = new URL('../../', document.currentScript.src);
  const endpoint = 'https://dwhlljqfredkiijrimwe.supabase.co/rest/v1/rpc/card_emergency_update_status';
  const headers = {apikey:'sb_publishable_DI0p9r9UnHDZXryphpWCxg_ZhO8Bc8u','Content-Type':'application/json'};
  let checking=false, preparing=false, policy=null, timer, saves=0, attempted=false, nextCheckAt=0, failures=0;
  const version = value => /^v([0-9]{1,5})r([0-9]{1,5})$/.exec(value||'');
  function older(a,b){const x=version(a),y=version(b);return !!x&&!!y&&(BigInt(x[1])<BigInt(y[1])||BigInt(x[1])===BigInt(y[1])&&BigInt(x[2])<BigInt(y[2]));}
  const required = p => p?.enabled===true&&version(p.min_build)&&older(window.CARD_BUILD,p.min_build);
  function busy(){
    const focus=document.activeElement;
    return saves>0||window.CARD_QUANTITY_RECOVERY?.busy?.()||document.hidden||navigator.onLine===false||window.CARD_SYSTEM_NOTICE?.busy?.()||window.CARD_NOTICE_CONTEXT?.().busy||
      !!document.querySelector('dialog[open]')||!!(focus?.matches('input,textarea,select,[contenteditable=true]')&&(focus.value||focus.isContentEditable));
  }
  async function fetchTransient(url,options={}){
    let response,lastError;
    for(let attempt=0;attempt<3;attempt++){
      if(document.hidden||navigator.onLine===false)throw Error('unavailable');
      try{
        response=await fetch(url,{...options,cache:'no-store',signal:AbortSignal.timeout(8000)});
        if(![408,429,500,502,503,504,520].includes(response.status)||attempt===2)return response;
        lastError=Error('temporary status failure');
      }catch(error){
        lastError=error;
        // AbortError means the request was deliberately cancelled (for example,
        // the page was hidden); TimeoutError is transient and may be retried.
        if(attempt===2||error?.name==='AbortError'||document.hidden)throw error;
      }
      await new Promise(resolve=>setTimeout(resolve,350*2**attempt+Math.random()*250));
    }
    throw lastError||Error('unavailable');
  }
  async function json(url,options={}){
    const response=await fetchTransient(url,options);
    if(!response.ok)throw Error('unavailable');
    return response.json();
  }
  async function status(){return json(endpoint,{method:'POST',headers,body:'{}',credentials:'omit'});}
  function schedule(delay=2000){clearTimeout(timer);if(required(policy)&&!attempted&&!document.hidden&&navigator.onLine!==false)timer=setTimeout(attempt,delay);}
  async function attempt(){
    if(preparing||attempted||!required(policy))return;
    if(busy()){schedule();return;}
    preparing=true;
    try{
      // Recheck the switch immediately before applying a previously deferred update.
      policy=await status();
      if(!required(policy))return;
      const manifest=new URL('build.json',base);manifest.searchParams.set('_check',String(Date.now()));
      const latest=await json(manifest,{credentials:'omit'});
      if(!version(latest.build)||older(latest.build,policy.min_build)||!older(window.CARD_BUILD,latest.build))return;
      const probe=new URL('index.html',base);probe.searchParams.set('_build',latest.build);
      const response=await fetchTransient(probe,{credentials:'omit'});
      if(!response.ok)return;
      const html=await response.text();
      const doc=new DOMParser().parseFromString(html,'text/html');
      const delivered=[...doc.scripts].some(s=>{try{const u=new URL(s.getAttribute('src'),base);return u.origin===base.origin&&u.pathname===new URL('assets/js/network.js',base).pathname&&u.searchParams.get('v')===latest.build;}catch{return false;}});
      if(!delivered)return;
      await new Promise(resolve=>setTimeout(resolve,1300));
      if(busy())return;
      const key='card-album-emergency:'+policy.min_build, target=new URL(location.href);
      let seen=target.searchParams.get('_emergency')===policy.min_build;
      try{seen ||= sessionStorage.getItem(key)==='1';}catch{}
      if(seen){
        attempted=true;
        window.CARD_SYSTEM_NOTICE?.show({id:'emergency-retry:'+policy.min_build,title:'緊急更新の適用を確認できませんでした',message:'自動更新の繰り返しを停止しました。通信状態を確認して、ページを再読み込みしてください。',reload:true});
        return;
      }
      attempted=true;
      try{sessionStorage.setItem(key,'1');}catch{}
      target.searchParams.set('_build',latest.build);target.searchParams.set('_emergency',policy.min_build);
      const notice=document.createElement('div');notice.setAttribute('role','status');notice.textContent='緊急更新を適用しています…';
      notice.style.cssText='position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#fff8fb;color:#625260;font:16px system-ui';
      document.body.append(notice);
      // Existing beforeunload handlers preserve the current view and filters.
      history.replaceState(history.state,'',target.href);location.reload();
    }catch{}finally{preparing=false;schedule(30000);}
  }
  async function check(force=false){
    if(checking||document.hidden||navigator.onLine===false||attempted||!force&&Date.now()<nextCheckAt)return;
    checking=true;try{policy=await status();failures=0;nextCheckAt=Date.now()+60000;schedule();}catch{policy=null;clearTimeout(timer);failures=Math.min(failures+1,4);nextCheckAt=Date.now()+Math.min(300000,60000*2**failures);}finally{checking=false;}
  }
  document.addEventListener('card-album-operation-start',()=>{saves++;});
  document.addEventListener('card-album-operation-finished',()=>{saves=Math.max(0,saves-1);schedule();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);return;}schedule();void check();});
  window.addEventListener('offline',()=>clearTimeout(timer));
  window.addEventListener('online',()=>{schedule();void check(true);});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>void check(),{once:true});else void check();
  window.CARD_PAGE_LIFECYCLE.repeat(()=>void check(),60000);
})();
