/* Menu surfaces and existing dialog transitions; account and content logic stays in album.js. */
(() => {
  const { modules } = window.CARD_RUNTIME;
  modules['menu-motion.js'] = function () {
  'use strict';
  const items = {
    'ownership-export-open': ['所持状況を共有', '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.5 6.6-4M8.7 13.5l6.6 4"/>'],
    'probability-open': ['排出確率を確認', '<path d="m6 18 12-12"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/>'],
    'trade-open': ['交換希望を作成', '<path d="M4 7h16m-5-4 5 4-5 4M20 17H4m5-4-5 4 5 4"/>'],
    'account-settings-open': ['アカウント', '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'],
    'account-qr-open': ['登録済みQRコード', '<path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h4v4h-6z"/>'],
    'display-settings-open': ['詳細設定', '<path d="M4 6h5m4 0h7M4 12h9m4 0h3M4 18h2m4 0h10"/><circle cx="11" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>']
  };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const states = new WeakMap();
  const shade = document.createElement('div');
  shade.className = 'album-modal-shade';
  shade.setAttribute('aria-hidden', 'true');
  const scrim = document.createElement('div');
  scrim.className = 'album-menu-scrim';
  scrim.setAttribute('aria-hidden', 'true');
  document.body.append(scrim, shade);
  function symbol(id) {
    const span = document.createElement('span');
    span.className = 'album-menu-symbol';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = '<svg viewBox="0 0 24 24">' + items[id][1] + '</svg>';
    return span;
  }
  function menuChanged() {
    const nav = document.getElementById('nav');
    const header = nav?.closest('header');
    if (header) document.body.style.setProperty('--album-menu-top', header.getBoundingClientRect().bottom + 12 + 'px');
    const open = !!nav?.classList.contains('open') && !nav.hidden;
    document.body.classList.toggle('album-menu-open', open);
    if (nav) nav.inert = !open;
  }
  function decorate() {
    for (const [id, [label]] of Object.entries(items)) {
      const button = document.getElementById(id);
      if (!button?.closest('#nav') || button.querySelector(':scope > .album-menu-symbol')) continue;
      button.classList.add('album-menu-action');
      button.setAttribute('aria-haspopup', 'dialog');
      const text = document.createElement('span');
      text.textContent = label;
      button.replaceChildren(symbol(id), text);
    }
    menuChanged();
  }
  const rectFrame = (r, radius) => ({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:radius,margin:'0',minWidth:'0',minHeight:'0',maxWidth:'none',overflow:'hidden'});
  const painted = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  function release(state) {
    state.source?.removeAttribute('data-morph-hidden');
  }
  function cleanup(dialog, state) {
    state.sequence++;
    release(state);
    state.animation?.cancel();
    state.animation = null;
    for (const animation of state.returnAnimations || []) animation.cancel();
    state.returnAnimations = [];
    state.returnLabel?.remove();
    state.returnLabel = null;
    dialog.style.visibility = state.visibility;
    delete dialog.dataset.menuPhase;
    const source = state.source;
    state.source = null;
    // The visibility handoff stays free of the menu's staggered transition.
    void painted().then(() => {
      if (!source?.hasAttribute('data-morph-hidden')) source?.classList.remove('menu-morph-origin');
    });
    if (!document.querySelector('.menu-motion-dialog[open]')) document.body.classList.remove('album-modal-active');
    if (source?.isConnected && !document.querySelector('dialog[open]') && !source.hidden) source.focus({preventScroll:true});
  }
  function bind(dialog, id, header, heading, closeButton) {
    if (states.has(dialog)) return;
    const state = {source:null,animation:null,sequence:0,visibility:dialog.style.visibility};
    states.set(dialog, state);
    dialog.classList.add('menu-motion-dialog');
    if (!header) {
      header = document.createElement('div');
      dialog.prepend(header);
    }
    const intro = header.querySelector('.trade-intro');
    if (intro) header.after(intro);
    header.replaceChildren(symbol(id), heading, closeButton);
    header.classList.add('album-menu-modal-header');
    heading.classList.add('album-menu-modal-title');
    closeButton.classList.add('album-menu-modal-close');
    closeButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    for (const sibling of header.parentElement.children) {
      if (sibling !== header) sibling.classList.add('album-menu-modal-body');
    }
    // Only user dismissals animate. Session resets and account changes can still
    // close immediately through the original native dialog.close().
    closeButton.addEventListener('click', event => {
      event.preventDefault(); event.stopImmediatePropagation(); close(dialog);
    }, true);
    dialog.addEventListener('cancel', event => {event.preventDefault();close(dialog);});
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
        event.stopImmediatePropagation(); close(dialog);
      }
    }, true);
    dialog.addEventListener('close', () => cleanup(dialog, state));
    const nativeShow = dialog.showModal.bind(dialog);
    dialog.showModal = () => {
      if (dialog.open) return;
      for (const sibling of header.parentElement.children) {
        if (sibling !== header) sibling.classList.add('album-menu-modal-body');
      }
      const source = document.getElementById(id);
      const visible = source && !source.hidden && getComputedStyle(source).visibility !== 'hidden' && Number(getComputedStyle(source).opacity) > 0;
      const from = visible ? source.getBoundingClientRect() : null;
      state.source = visible ? source : null;
      state.visibility = dialog.style.visibility;
      const ticket = ++state.sequence;
      dialog.dataset.menuPhase = 'opening';
      document.body.classList.add('album-modal-active');
      dialog.style.visibility = 'hidden';
      nativeShow();
      if (from?.width) {
        source.classList.add('menu-morph-origin');
        source.setAttribute('data-morph-hidden', '');
      }
      requestAnimationFrame(async () => {
        if (!dialog.open || ticket !== state.sequence || dialog.dataset.menuPhase !== 'opening') return;
        const target = dialog.getBoundingClientRect();
        dialog.style.visibility = state.visibility;
        if (!reduced.matches && from?.width && from.height) {
          state.animation = dialog.animate([rectFrame(from,getComputedStyle(source).borderRadius),rectFrame(target,getComputedStyle(dialog).borderRadius)], {duration:380,easing:'cubic-bezier(.22,.75,.23,1)',fill:'forwards'});
          await state.animation.finished.catch(() => {});
        }
        if (ticket !== state.sequence || dialog.dataset.menuPhase !== 'opening') return;
        state.animation?.cancel(); state.animation = null;
        dialog.dataset.menuPhase = 'open';
      });
    };
  }
  async function close(dialog) {
    const state = states.get(dialog);
    if (!state || !dialog.open || dialog.dataset.menuPhase === 'closing') return;
    const start = dialog.getBoundingClientRect();
    const surface = getComputedStyle(dialog);
    const radius = surface.borderRadius;
    const padding = surface.padding;
    const shadow = surface.boxShadow;
    const header = dialog.querySelector('.album-menu-modal-header');
    const headerIcon = header.querySelector('.album-menu-symbol').getBoundingClientRect();
    const headerOpacity = getComputedStyle(header).opacity;
    const bodies = [...dialog.querySelectorAll('.album-menu-modal-body')].map(node => [node, getComputedStyle(node).opacity]);
    const ticket = ++state.sequence;
    dialog.dataset.menuPhase = 'closing';
    dialog.style.visibility = state.visibility;
    if (![...document.querySelectorAll('.menu-motion-dialog[open]')].some(other => other !== dialog))
      document.body.classList.remove('album-modal-active');
    state.animation?.cancel(); state.animation = null;
    state.returnAnimations = [];
    const source = state.source;
    const visible = source?.isConnected && !source.hidden && source.closest('#nav') && document.getElementById('nav')?.classList.contains('open');
    const target = visible ? source.getBoundingClientRect() : null;
    if (!reduced.matches) {
      const duration = 240;
      const easing = 'cubic-bezier(.3,0,.2,1)';
      // Fade the existing content before its narrow closing layout can reflow.
      for (const [node, opacity] of bodies) {
        state.returnAnimations.push(node.animate([{opacity},{opacity:0}], {duration:80,fill:'forwards'}));
      }
      if (target?.width) {
        const buttonStyle = getComputedStyle(source);
        const sourceIcon = source.querySelector('.album-menu-symbol').getBoundingClientRect();
        const label = document.createElement('div');
        label.className = 'album-menu-return-label';
        label.setAttribute('aria-hidden', 'true');
        label.inert = true;
        label.append(...[...source.children].map(child => child.cloneNode(true)));
        Object.assign(label.style, {
          position:'fixed',boxSizing:'border-box',display:'flex',alignItems:'center',
          gap:buttonStyle.gap,padding:buttonStyle.padding,borderStyle:'solid',
          borderWidth:buttonStyle.borderWidth,borderColor:'transparent',
          width:target.width+'px',height:target.height+'px',margin:'0',
          font:buttonStyle.font,color:buttonStyle.color,background:'transparent',
          whiteSpace:'nowrap',pointerEvents:'none',zIndex:'10'
        });
        // The label travels independently of the dialog's padding and clipped
        // contents, and finishes at exactly the source button's icon/text position.
        const headerVisible = headerIcon.top >= start.top && headerIcon.bottom <= start.bottom;
        const left = (headerVisible ? headerIcon.left : start.left + 18) - (sourceIcon.left - target.left);
        const top = (headerVisible ? headerIcon.top : start.top + 16) - (sourceIcon.top - target.top);
        label.style.left = left+'px'; label.style.top = top+'px';
        dialog.append(label); state.returnLabel = label;
        state.returnAnimations.push(header.animate([{opacity:0},{opacity:0}], {duration,fill:'forwards'}));
        state.returnAnimations.push(label.animate([
          {left:left+'px',top:top+'px',opacity:headerVisible ? headerOpacity : 0},
          {left:target.left+'px',top:target.top+'px',opacity:1}
        ], {duration,easing,fill:'forwards'}));
        state.animation = dialog.animate([
          {...rectFrame(start,radius),padding,boxShadow:shadow},
          {...rectFrame(target,buttonStyle.borderRadius),padding:'0px',boxShadow:buttonStyle.boxShadow}
        ], {duration,easing,fill:'forwards'});
      } else {
        state.animation = dialog.animate([{opacity:1},{opacity:0}], {duration,fill:'forwards'});
      }
      await state.animation.finished.catch(() => {});
    }
    if (ticket !== state.sequence || !dialog.open) return;
    release(state);
    await painted();
    if (ticket === state.sequence && dialog.open) dialog.close();
  }
  scrim.addEventListener('click', () => document.getElementById('menu-toggle')?.click());
  window.addEventListener('resize', menuChanged, {passive:true});
  window.addEventListener('scroll', menuChanged, {passive:true});
  window.CARD_MENU_MOTION = {decorate,menuChanged,bind,close};
  };
})();
