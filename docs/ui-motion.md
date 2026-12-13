# Supplemental UI feedback — v181r136

The opt-in success hooks and targeted DOM observers in `assets/js/ui-motion.js` add visual feedback without issuing requests or changing ownership, QR, settings, clipboard, or authentication decisions. `ui-motion.css` retains existing colors, control dimensions and grid layout. Both HTML entry points load the same files.

| Audit item | Implementation |
| --- | --- |
| 01 Filter results | Targeted result containers fade after search input settles; stable result signatures avoid quantity-update fades. |
| 02 Filter chips | Added chips fade/scale in. Removed chips use a noninteractive, aria-hidden snapshot after actual removal. |
| 03 Empty results | Newly shown empty-state messages fade in. |
| 04 Sort and pagination | Changed result order/IDs use the same settled result transition. |
| 05 Option selection | Selection colors transition; checkbox changes receive a short scale response. |
| 06 Closing options | A noninteractive snapshot fades away while native dismissal/focus cleanup remains immediate. |
| 07 Share edition settings | Reversible reveal helper; the requested state drives aria-expanded even during reversal. |
| 08 Trade text output | Same reversible reveal helper. |
| 09 Confirmed settings saves | Success feedback only after RPC/write success and user/generation validation; later errors are never cleared by a success timer. |
| 10 Copy success | Clipboard-success hooks show a temporary overlay without replacing the button's contents or changing its size. Existing copy feedback remains as fallback. |
| 11 Added QR/save-code rows | Server-success hooks arm stable-key detection; preexisting rows do not animate as newly added. |
| 12 Deleted rows | Row collapse begins only after server success; cleanup restores rows if subsequent refresh fails. |
| 13 Generated preview ready | Successful image load/ready produces a short fade; progress/errors do not imply successful generation. |
| 14 Preview pagination | New loaded preview images receive the same localized fade. |
| 15 Auth/registration/contact completion | Newly shown screen panels receive a short incoming fade. |
| 16 Inline errors | Changed visible status/error messages receive a gentle fade/translation; native validation and focus behavior remain intact. |
| 17 FAQ/news content | Native FAQ and news disclosures receive reversible height transitions; news list changes fade locally. |
| 18 Ownership mode | Changes to the mode label fade the icon without changing activation behavior. |

No animation gates a click or starts a write. Dropdown dismissal is immediate; its outgoing copy cannot receive input or focus. QR deletion feedback occurs after the server response. Search result transitions wait for 160 ms of input inactivity, rather than replaying on every keystroke. Entry opacity starts above zero to avoid blank flashes.

Reduced-motion changes, page hiding, session changes and page exit cancel supplemental motion, remove temporary feedback and restore transient inline styles. Existing menu morphs, quantity rolling, press effects, favorite effects, progress-bar movement and card flips retain their own animation ownership.

Validation: `tests/ui-motion.cjs`, `tests/wide-filter-menus.cjs`, `tests/ui-motion-integration.cjs`, plus existing menu, quantity and trade filter checks. Use Playwright and `CHROMIUM_PATH` to select a browser executable. All requests in fixture/boot tests are mocked; no user data is changed.
