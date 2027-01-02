import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const root = new URL("../", import.meta.url);
const read = p => fs.readFileSync(new URL(p, root), "utf8");
const script = read("assets/js/captcha.js");
const config = read("assets/js/captcha-config.js");
for (const search of ["", "?captcha-preview=0", "?captcha-preview=1", "?db=A&captcha-preview=1", "?view=browse"]) {
  const w = {location: {search}};
  vm.runInNewContext(config, {window: w, URLSearchParams});
  assert.equal(w.CARD_CAPTCHA_CONFIG.main.enabled, true);
  assert.equal(w.CARD_CAPTCHA_CONFIG.A.enabled, new URLSearchParams(search).get("captcha-preview") === "1");
  assert.equal(w.CARD_CAPTCHA_CONFIG.admin.enabled, false);
}
const nodes = [];
let renders = [], removed = [], loadCount = 0, mode = "success";
const node = (tag = "anchor") => ({
  tag,
  isConnected: true,
  closest() { return this.hidden ? this : null; },
  append(...children) { this.children = children; },
  before(child) { nodes.push(child); },
  setAttribute() {},
  addEventListener() {},
  remove() { this.removed = true; },
});
const anchor = node();
const window = {};
const document = { createElement: node, head: { append(s) {
  loadCount++;
  window.turnstile = {
    render(el, opts) {
      renders.push(opts);
      if (mode === "success") queueMicrotask(() => opts.callback("mock-" + renders.length));
      if (mode === "error") queueMicrotask(() => opts["error-callback"]());
      return renders.length;
    },
    remove(id) { removed.push(id); },
  };
  queueMicrotask(() => s.onload());
} } };
const ctx = vm.createContext({window, document, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval});
vm.runInContext(config, ctx); vm.runInContext(script, ctx);
const captcha = window.CARD_CAPTCHA;
window.CARD_CAPTCHA_CONFIG = {main:{enabled:false},A:{enabled:false},admin:{enabled:false}};
for (const key of ["main", "A", "admin"]) assert.equal(Object.keys(await captcha.options(key, anchor)).length, 0);
assert.equal(loadCount,0);
await assert.rejects(captcha.options("unknown",anchor));
window.CARD_CAPTCHA_CONFIG = {main:{enabled:true,siteKey:"mock-public-key"}, A:{enabled:true,siteKey:"other-public-key"},admin:{enabled:true,siteKey:""}};
await assert.rejects(captcha.options("admin",anchor));
assert.equal((await captcha.options("main",anchor)).captchaToken,"mock-1");
assert.equal((await captcha.options("A",anchor)).captchaToken,"mock-2");
assert.equal(renders[0].sitekey,"mock-public-key"); assert.equal(renders[1].sitekey,"other-public-key");
assert.equal(renders[0].appearance,"interaction-only"); assert.equal(loadCount,1);
assert.deepEqual(removed,[1,2]); assert.ok(nodes.every(n=>n.removed));
assert.ok(nodes.every(n=>n.children.length === 1 && n.children[0].tag === "div"), "CAPTCHA only, no cancel button");
mode="error"; await assert.rejects(captcha.options("main",anchor)); assert.equal(removed.length,3);
mode="pending"; const pending=captcha.options("main",anchor); await Promise.resolve();
await assert.rejects(captcha.options("A",anchor)); renders.at(-1)["expired-callback"](); await assert.rejects(pending);
assert.equal(removed.length,4); assert.ok(nodes.every(n=>n.removed));
const timedOut=captcha.options("main",anchor); await Promise.resolve(); renders.at(-1)["timeout-callback"](); await assert.rejects(timedOut);
assert.equal(removed.length,5);
mode="success"; assert.ok((await captcha.options("main",anchor)).captchaToken);
assert.ok(nodes.every(n=>n.removed && n.children.length===1));
assert.ok(captcha.errorMessage({code:"captcha_failed"})); assert.equal(captcha.errorMessage({code:"invalid_credentials"}),null);
console.log("PASS: disabled, missing config/key, per-database token, fresh token, one script, cleanup, failure, expiry, concurrent submission, error mapping");
