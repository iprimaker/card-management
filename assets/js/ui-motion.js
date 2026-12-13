/* Supplemental feedback only: no requests, storage writes, or activation delays. */
(() => {
  'use strict';
  if (window.CARD_UI_MOTION) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Map(), reveals = new Map(), copies = new Map(), notices = new Map();
  const collapses = new Map(), arrivals = new Map(), signatures = new WeakMap(), texts = new WeakMap();
  const timers = new Set();
  let lastInput = 0, resultTimer = null, generation = 0;
  const results = new Set();
  const resultSelector = '#cards,#all-cards,#verse-cards,#public-cards,#news-history-list';
  const emptySelector = '#empty,#all-empty,#verse-empty,#public-empty';
  const screenSelector = '#auth,#auth-result,#selection,#collection,#all-selection,#all-collection,#verse,#contact-complete';
  const statusSelector = '#auth-message,#signup-message,#contact-error,#display-settings-status,#share-settings-status,#trade-load-status,#trade-export-status,#all-status,#verse-message,#public-status,#command-page [data-result],[role="alert"],[data-status],[data-error]';
  const detailsSelector = 'details.share-help,details.faq-category,details.faq-question,details.album-news-item,details.news-item,details.owner-breakdown';
  function visible(node) { return !document.hidden && !!node?.isConnected && !node.closest('[hidden]') && node.getClientRects().length > 0; }
  function later(fn, ms) { const timer=setTimeout(()=>{timers.delete(timer);fn();},ms);timers.add(timer);return timer; }
  function stop(node) { const a=running.get(node);if(a){running.delete(node);a.cancel();} }
  function play(node, frames, duration=160) {
    if (!visible(node) || reduced.matches || !node.animate) return Promise.resolve();
    stop(node);
    try {
      const a=node.animate(frames,{duration,easing:'cubic-bezier(.2,.75,.3,1)'});running.set(node,a);
      return a.finished.catch(()=>{}).then(()=>{if(running.get(node)===a){running.delete(node);a.cancel();}});
    } catch { return Promise.resolve(); }
  }
  const enter = node => play(node,[{opacity:.55,translate:'0px 3px'},{opacity:1,translate:'0px 0px'}],160);
  function restore(node,state) { for(const [key,value] of Object.entries(state.style)) node.style[key]=value; }
  function reveal(node, expanded) {
    if (!node) return expanded;
    const old=reveals.get(node), from=node.hidden?0:node.getBoundingClientRect().height;
    const state={expanded,style:old?.style||{height:node.style.height,overflow:node.style.overflow,boxSizing:node.style.boxSizing}};
    stop(node);reveals.set(node,state);node.hidden=false;restore(node,state);
    const to=expanded?node.getBoundingClientRect().height:0;
    node.style.overflow='hidden';node.style.boxSizing='border-box';
    play(node,[{height:from+'px',opacity:expanded ? .4 : 1},{height:to+'px',opacity:expanded?1:0}],190).then(()=>{
      if(reveals.get(node)!==state)return;node.hidden=!expanded;restore(node,state);reveals.delete(node);
    });
    return expanded;
  }
  const toggle = node => reveal(node, !(reveals.get(node)?.expanded ?? !node.hidden));
  function depart(node, collapse=false, snapshot=null) {
    if ((!snapshot && !visible(node)) || reduced.matches) return Promise.resolve();
    if(collapse){
      const style={height:node.style.height,overflow:node.style.overflow,boxSizing:node.style.boxSizing,opacity:node.style.opacity,marginTop:node.style.marginTop,marginBottom:node.style.marginBottom,paddingTop:node.style.paddingTop,paddingBottom:node.style.paddingBottom};
      const h=node.getBoundingClientRect().height;node.style.overflow='hidden';node.style.boxSizing='border-box';
      const restoreRow=()=>{Object.assign(node.style,style);collapses.delete(node);};collapses.set(node,restoreRow);
      return play(node,[{height:h+'px',opacity:1},{height:'0px',opacity:0,marginTop:'0px',marginBottom:'0px',paddingTop:'0px',paddingBottom:'0px'}],170).then(()=>{
        if(collapses.has(node))Object.assign(node.style,{height:'0px',opacity:'0',marginTop:'0px',marginBottom:'0px',paddingTop:'0px',paddingBottom:'0px'});
        return restoreRow;
      });
    }
    const r=snapshot?.rect||node.getBoundingClientRect(), ghost=snapshot?.clone||node.cloneNode(true);ghost.dataset.uiMotionGhost='';ghost.removeAttribute('popover');ghost.style.animation='none';ghost.setAttribute('aria-hidden','true');ghost.inert=true;
    ghost.removeAttribute('id');ghost.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
    Object.assign(ghost.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',margin:'0',pointerEvents:'none',zIndex:'10001'});
    (snapshot?.owner||node.closest('dialog[open]')||document.body).append(ghost);
    if(node.hasAttribute('popover')&&ghost.showPopover){ghost.setAttribute('popover','manual');try{ghost.showPopover();}catch{ghost.removeAttribute('popover');}}
    return play(ghost,[{opacity:1,scale:'1'},{opacity:0,scale:'.95'}],140).then(()=>ghost.remove());
  }
  function surface(node) { for(let n=node;n;n=n.parentElement){const color=getComputedStyle(n).backgroundColor;if(color!=='rgba(0, 0, 0, 0)'&&color!=='transparent')return color;}return '#fff'; }
  function copied(button) {
    if(!visible(button))return;
    copies.get(button)?.();
    const position=button.style.position, label=button.getAttribute('aria-label'), text=button.getAttribute('aria-label')||button.textContent.trim();
    if(getComputedStyle(button).position==='static')button.style.position='relative';
    const overlay=document.createElement('span');overlay.className='ui-copy-feedback';overlay.textContent='✓ コピー済み';overlay.setAttribute('aria-hidden','true');overlay.style.background=surface(button);button.append(overlay);button.setAttribute('aria-label',text+'・コピー済み');
    let timer;
    const cleanup=()=>{clearTimeout(timer);timers.delete(timer);overlay.remove();if(button.style.position==='relative'&&!position)button.style.position=position;if(button.getAttribute('aria-label')===text+'・コピー済み'){if(label===null)button.removeAttribute('aria-label');else button.setAttribute('aria-label',label);}copies.delete(button);};
    copies.set(button,cleanup);enter(overlay);timer=later(cleanup,1100);
  }
  function saved(status) {
    if(!status)return;
    const prior=notices.get(status);if(prior){clearTimeout(prior);timers.delete(prior);}
    status.dataset.uiSaved='';status.textContent='✓ 保存しました';enter(status);
    notices.set(status,later(()=>{if(status.textContent==='✓ 保存しました')status.textContent='';delete status.dataset.uiSaved;notices.delete(status);},1600));
  }
  function expectRows(root,knownKeys) { if(root)arrivals.set(root,{keys:new Set(knownKeys||[...root.querySelectorAll('[data-motion-row]')].map(n=>n.dataset.motionRow)),until:Date.now()+10000}); }
  function signature(root) { return [...root.children].map(n=>{const item=n.matches('[data-toggle],[data-all-own],[data-public-detail],[data-verse-detail]')?n:n.querySelector('[data-toggle],[data-all-own],[data-public-detail],[data-verse-detail]');return item?Object.values(item.dataset).join(':'):n.tagName+':'+n.textContent.slice(0,60);}).join('|'); }
  function scheduleResults(root) {
    results.add(root);clearTimeout(resultTimer);
    resultTimer=setTimeout(()=>{resultTimer=null;for(const node of results){const value=signature(node);if(signatures.get(node)!==value){signatures.set(node,value);play(node,[{opacity:.6},{opacity:1}],140);}}results.clear();},Math.max(0,160-(Date.now()-lastInput)));
  }
  function scanRows() { for(const [root,state] of arrivals){if(!root.isConnected||Date.now()>state.until){arrivals.delete(root);continue;}const added=[...root.querySelectorAll('[data-motion-row]')].filter(n=>!state.keys.has(n.dataset.motionRow));if(added.length){added.forEach(enter);arrivals.delete(root);}} }
  function changedStatus(node) {if(node.matches('#toast,.card-notice,.sync-indicator'))return;const text=node.textContent.trim();if(text!=='✓ 保存しました')delete node.dataset.uiSaved;if(text===texts.get(node))return;texts.set(node,text);if(text&&visible(node))enter(node);}
  function init() {
    document.querySelectorAll(resultSelector).forEach(n=>signatures.set(n,signature(n)));
    document.querySelectorAll(statusSelector).forEach(n=>texts.set(n,n.textContent.trim()));
    new MutationObserver(records=>{
      const status=new Set();
      for(const record of records){const node=record.target.nodeType===1?record.target:record.target.parentElement;if(!node||node.closest('[data-ui-motion-ghost],.ui-copy-feedback'))continue;
        if(record.type==='childList'){
          if(node.matches(resultSelector))scheduleResults(node);
          for(const item of record.addedNodes){if(item.nodeType!==1||item.hasAttribute('data-ui-motion-ghost'))continue;if(item.matches('.filter-chip'))play(item,[{opacity:.3,scale:'.96'},{opacity:1,scale:'1'}],150);item.querySelectorAll('.filter-chip').forEach(n=>play(n,[{opacity:.3,scale:'.96'},{opacity:1,scale:'1'}],150));}
        }
        if(record.type==='attributes'){
          const pending=reveals.get(node);
          if(pending&&((record.attributeName==='hidden'&&node.hidden)||(record.attributeName==='open'&&(!node.open||(record.oldValue!==null&&!pending.expanded))))){stop(node);restore(node,pending);reveals.delete(node);}
          if(record.attributeName==='hidden'&&record.oldValue!==null&&!node.hidden&&(node.matches(emptySelector)||node.matches(screenSelector)))enter(node);
          if(record.attributeName==='data-mode'&&node.id==='album-ownership-mode')enter(node.querySelector('svg'));
        }
        const message=node.closest(statusSelector);if(message)status.add(message);
      }
      status.forEach(changedStatus);scanRows();for(const [node,restoreRow] of collapses)if(!node.isConnected)restoreRow();
    }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden','data-mode','open']});
  }
  document.addEventListener('input',event=>{if(event.target.matches('input[type="search"],#query,#verse-query,#public-query,#faq-search'))lastInput=Date.now();},true);
  document.addEventListener('click',event=>{
    const chip=event.target.closest('.filter-chip');
    if(!chip||chip.closest('[data-ui-motion-ghost]')||!visible(chip)||reduced.matches)return;
    const epoch=generation,parent=chip.parentElement,snapshot={rect:chip.getBoundingClientRect(),clone:chip.cloneNode(true),owner:chip.closest('dialog[open]')};
    later(()=>{if(epoch===generation&&!chip.isConnected&&visible(parent))depart(chip,false,snapshot);},0);
  },true);
  document.addEventListener('click',event=>{
    const summary=event.target.closest('summary'),details=summary?.parentElement;
    if(event.defaultPrevented||!details?.matches(detailsSelector)||event.target.closest('a,button,input'))return;
    event.preventDefault();
    const previous=reveals.get(details),expanded=!(previous?.expanded??details.open),from=details.getBoundingClientRect().height;
    const state={expanded,style:previous?.style||{height:details.style.height,overflow:details.style.overflow,boxSizing:details.style.boxSizing}};
    stop(details);reveals.set(details,state);restore(details,state);if(!details.open)details.open=true;
    const full=details.getBoundingClientRect().height,style=getComputedStyle(details),closed=summary.getBoundingClientRect().height+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth);
    details.style.overflow='hidden';details.style.boxSizing='border-box';
    play(details,[{height:from+'px'},{height:(expanded?full:closed)+'px'}],190).then(()=>{if(reveals.get(details)!==state)return;details.open=expanded;restore(details,state);reveals.delete(details);});
  });
  document.addEventListener('change',event=>{if(event.target.matches('.multi-filter-options input[type=checkbox]'))play(event.target,[{scale:'.86'},{scale:'1'}],120);});
  document.addEventListener('load',event=>{const image=event.target;if(image instanceof HTMLImageElement&&image.matches('.trade-output-preview img,.ownership-image-dialog [data-preview]')){const url=image.getAttribute('src');later(()=>{if(image.getAttribute('src')===url&&image.complete&&image.naturalWidth>0)enter(image);},0);}},true);
  function clear() {generation++;clearTimeout(resultTimer);resultTimer=null;results.clear();for(const a of running.values())a.cancel();running.clear();for(const restoreRow of [...collapses.values()])restoreRow();for(const [node,state] of reveals){restore(node,state);if(node.tagName==='DETAILS')node.open=state.expanded;else node.hidden=!state.expanded;}reveals.clear();for(const cleanup of [...copies.values()])cleanup();for(const timer of timers)clearTimeout(timer);timers.clear();for(const status of notices.keys()){if(status.textContent==='✓ 保存しました')status.textContent='';delete status.dataset.uiSaved;}notices.clear();arrivals.clear();document.querySelectorAll('[data-ui-motion-ghost]').forEach(n=>n.remove());}
  document.addEventListener('card-album-session-changed',clear);window.addEventListener('pagehide',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});reduced.addEventListener?.('change',clear);
  window.CARD_UI_MOTION=Object.freeze({version:'v181r136',enter,reveal,toggle,depart,copied,saved,expectRows,clear});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
