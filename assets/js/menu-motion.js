/* Menu surfaces and existing dialog transitions; account and content logic stays in album.js. */
(() => {
  const { modules } = window.CARD_RUNTIME;
  modules['menu-motion.js'] = function () {
  'use strict';
  const items = {
    'ownership-export-open': ['所持状況を共有', '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.5 6.6-4M8.7 13.5l6.6 4"/>'],
    'probability-open': ['確率確認', '<path d="m6 18 12-12"/><circle cx="7" cy="7" r="3"/><circle cx="17" cy="17" r="3"/>'],
    'trade-open': ['交換希望', '<path d="M4 7h16m-5-4 5 4-5 4M20 17H4m5-4-5 4 5 4"/>'],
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
    const open = !!nav?.classList.contains('open') && !nav.hidden && innerWidth <= 760;
    document.body.classList.toggle('album-menu-open', open);
    if (nav && innerWidth <= 760) nav.inert = !open;
    else if (nav) nav.inert = false;
  }
  function decorate() {
    for (const [id, [label]] of Object.entries(items)) {
      const button = document.getElementById(id);
      if (!button || button.querySelector(':scope > .album-menu-symbol')) continue;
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
    const radius = getComputedStyle(dialog).borderRadius;
    const ticket = ++state.sequence;
    dialog.dataset.menuPhase = 'closing';
    dialog.style.visibility = state.visibility;
    document.body.classList.remove('album-modal-active');
    state.animation?.cancel(); state.animation = null;
    const source = state.source;
    const visible = source?.isConnected && !source.hidden && source.closest('#nav') && (innerWidth > 760 || document.getElementById('nav')?.classList.contains('open'));
    const target = visible ? source.getBoundingClientRect() : null;
    if (!reduced.matches) {
      state.animation = target?.width ? dialog.animate([rectFrame(start,radius),rectFrame(target,getComputedStyle(source).borderRadius)],{duration:290,easing:'cubic-bezier(.4,0,.35,1)',fill:'forwards'}) : dialog.animate([{opacity:1},{opacity:0}],{duration:290,fill:'forwards'});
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
