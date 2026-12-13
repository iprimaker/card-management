# Button press feedback

Implemented in `assets/js/button-press.js`, loaded by both HTML entry points. It adds only visual feedback via Web Animations; it does not replace click/submit handlers, change state, send requests, or persist data.

- Standard actions: scale .965, move down 2px.
- Series/album selection: scale .975, move down 2px.
- Quantity +/-: scale .90, move down 1px.
- Small controls and QR icons: scale .96, move down 1px.
- Delete/reset actions: scale .99, move down .5px; existing confirmations remain.

The unowned CARD button in LISTS (`.ownership-button[data-list-delta]` outside `.list-quantity-inner`) is explicitly deferred. Owned quantity controls, detail ownership registration, and coordinate ownership registration are eligible.

No extra press is added to menu-to-dialog morph sources, hamburger controls, close/cancel controls, switches/tabs, dropdown triggers, card images, or front/back controls. Existing favorite, shared-refresh, and coordinate-card transforms are retained without stacking another animation. Approved series and ownership actions are exceptions to the general aria-pressed exclusion.

Individual `scale` and `translate` properties preserve existing `transform` positioning. Pointer dragging/scrolling, cancellation, blur, hidden pages, and reduced-motion changes clean up animations. Enter/Space use normal native activation. Dynamic controls use document event delegation. The module does not call preventDefault or stopPropagation.

Run `tests/button-press.cjs` with Playwright/Chromium available (`CHROMIUM_PATH` can specify the executable). Coverage includes actual list-quantity markup, the deferred button, both quantity controls, series/detail/coordinate registration, existing transforms, exclusions, dynamically added controls, native clicks/submits/keyboard, pointer cancellation, drag release, cleanup, and reduced motion at 320/390/1000px.
