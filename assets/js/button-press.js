/* Visual press feedback only. Click handlers, ownership writes and form behavior stay unchanged. */
(() => {
  'use strict';
  if (window.CARD_BUTTON_PRESS || !Element.prototype.animate || !CSS.supports('scale', '.965') || !CSS.supports('translate', '0px 2px')) return;
  window.CARD_BUTTON_PRESS = Object.freeze({ version: 'v181r126' });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new Map();
  let pointer = null, keyboard = null;
  const targetSelector = 'button, [data-list-qr]';
  const excluded = [
    '#menu-toggle', '.album-menu-action', '#ownership-export-open', '#probability-open', '#trade-open', '#display-settings-open',
    '[role="switch"]', '[role="tab"]', '[role="radio"]', '.album-select-trigger', '[aria-haspopup="listbox"]',
    '[data-modal-side]', '[data-all-side]', '[data-public-side]', '[data-save-type]', '[data-qr-tag-filter]',
    '.album-tool-close', '.album-menu-modal-close', '.qr-close', '.share-close', '.verse-close', '.dialog-close',
    '[data-close]', '[data-export-close]', '[data-cancel]', '[data-later]',
    '[data-detail]', '[data-all-detail]', '[data-public-detail]', '[data-verse-detail]', '[data-preview]', '[data-trade-preview]',
    '.card-trigger', '.marquee-card', '.coordinate-card',
    '.favorite-button', '.modal-favorite', '.verse-favorite', '.verse-modal-favorite', '#public-refresh'
  ].join(',');
  const seriesSelector = '[data-game], [data-family], [data-top-verse], [data-verse-family], [data-all-system], [data-public-scope], .all-system-tile';
  const ownershipSelector = '#modal-owned, #all-modal-owned, [data-verse-own]';
  const quantitySelector = '[data-list-delta], #quantity-plus, #quantity-minus, #all-plus, #all-minus, [data-verse-adjust]';
  function candidate(target) {
    const node = target instanceof Element ? target.closest(targetSelector) : null;
    if (!node || node.matches(':disabled, [aria-disabled="true"]') || node.closest('[inert]')) return null;
    // Explicitly deferred: only the unowned CARD button in a LIST. The owned
    // +/- controls and ownership buttons inside detail dialogs remain eligible.
    if (node.matches('.ownership-button[data-list-delta]') && !node.closest('.list-quantity-inner')) return null;
    if (node.matches(excluded) || node.closest('#game-switch')) return null;
    if (node.closest('.menu-motion-dialog[data-menu-phase="opening"], .menu-motion-dialog[data-menu-phase="closing"]')) return null;
    const label = (node.getAttribute('aria-label') || node.textContent || '').trim();
    if (/^(?:閉じる|.*を閉じる|キャンセル|戻る|あとで|×|✕|✖|Close)$/.test(label)) return null;
    if (node.hasAttribute('aria-pressed') && !node.matches(seriesSelector + ',' + ownershipSelector)) return null;
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return null;
    return node;
  }
  function strength(node) {
    const label = node.textContent || '';
    if (node.matches('[data-delete], [data-delete-all], .save-code-delete, .qr-manager-delete, #logout-confirm') || /削除|リセット|公開を終了/.test(label)) return { scale: .99, y: .5 };
    if (node.matches(seriesSelector)) return { scale: .975, y: 2 };
    if (node.matches(quantitySelector)) return { scale: .90, y: 1 };
    const box = node.getBoundingClientRect();
    if (box.width <= 64 || box.height <= 40 || node.matches('.private-qr-button, [data-list-qr], .filter-clear, .password-visibility, .album-back-to-top')) return { scale: .96, y: 1 };
    return { scale: .965, y: 2 };
  }
  function frame(node) {
    const style = getComputedStyle(node);
    return { scale: style.scale === 'none' ? '1' : style.scale, translate: style.translate === 'none' ? '0px 0px' : style.translate };
  }
  function start(node) {
    if (reduced.matches) return;
    const current = frame(node);
    animations.get(node)?.animation.cancel();
    const baseline = frame(node), amount = strength(node);
    const axes = baseline.scale.split(/\s+/).map(Number);
    const scaled = axes.map(value => value * amount.scale).join(' ');
    const position = baseline.translate.split(/\s+/);
    const pressed = { scale: scaled, translate: `${position[0]} calc(${position[1] || '0px'} + ${amount.y}px)` };
    const entry = { baseline, animation: null, returning: false };
    try {
      entry.animation = node.animate([current, pressed], { duration:110, easing:'cubic-bezier(.2,.8,.2,1)', fill:'forwards' });
      animations.set(node, entry);
    } catch (_) {
      animations.delete(node);
    }
  }
  function release(node) {
    const entry = animations.get(node);
    if (!entry || entry.returning) return;
    if (!node.isConnected || reduced.matches) { entry.animation.cancel(); animations.delete(node); return; }
    const current = frame(node);
    entry.animation.cancel();
    entry.returning = true;
    try {
      entry.animation = node.animate([current, entry.baseline], { duration:170, easing:'cubic-bezier(.2,.8,.2,1)', fill:'forwards' });
      entry.animation.finished.then(() => {
        if (animations.get(node) === entry) { entry.animation.cancel(); animations.delete(node); }
      }, () => {});
    } catch (_) { animations.delete(node); }
  }
  function releasePointer() { const node = pointer?.node; pointer = null; if (node) release(node); }
  function releaseKeyboard() { const node = keyboard; keyboard = null; if (node) release(node); }
  function clear() {
    pointer = keyboard = null;
    for (const entry of animations.values()) entry.animation.cancel();
    animations.clear();
  }
  document.addEventListener('pointerdown', event => {
    if (event.isPrimary === false) { releasePointer(); return; }
    if (event.button !== 0) return;
    releasePointer();
    const node = candidate(event.target);
    if (!node || reduced.matches) return;
    pointer = { node, id:event.pointerId, x:event.clientX, y:event.clientY };
    start(node);
  }, true);
  document.addEventListener('pointermove', event => {
    if (pointer && event.pointerId === pointer.id && Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y) > 12) releasePointer();
  }, {capture:true,passive:true});
  document.addEventListener('pointerout', event => {
    if (event.pointerType === 'mouse' && pointer && !pointer.node.contains(event.relatedTarget)) releasePointer();
  }, true);
  document.addEventListener('pointerup', releasePointer, true);
  document.addEventListener('pointercancel', releasePointer, true);
  document.addEventListener('scroll', releasePointer, {capture:true,passive:true});
  document.addEventListener('keydown', event => {
    if (event.repeat || ![' ', 'Enter'].includes(event.key)) return;
    const node = candidate(event.target);
    if (!node || reduced.matches) return;
    releaseKeyboard(); keyboard = node; start(node);
  }, true);
  document.addEventListener('keyup', event => { if ([' ', 'Enter'].includes(event.key)) releaseKeyboard(); }, true);
  document.addEventListener('focusout', event => { if (keyboard && (event.target === keyboard || keyboard.contains(event.target))) releaseKeyboard(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  window.addEventListener('blur', clear);
  reduced.addEventListener?.('change', clear);
})();
