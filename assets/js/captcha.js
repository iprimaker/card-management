/* Load Turnstile only for explicitly enabled authentication actions. */
(() => {
  "use strict";
  const src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  const message = "セキュリティ確認を完了できませんでした。通信環境を確認し、もう一度お試しください。";
  const failure = () => Object.assign(Error(message), { code: "CARD_CAPTCHA_FAILED" });
  function errorMessage(error) {
    return ["CARD_CAPTCHA_FAILED", "captcha_failed"].includes(error?.code) ||
      /captcha/i.test(error?.message || "") ? message : null;
  }
  let loading, active = false;
  function load() {
    if (window.turnstile?.render) return Promise.resolve(window.turnstile);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      let timer;
      const done = (ok) => {
        clearTimeout(timer);
        script.onload = script.onerror = null;
        if (ok && window.turnstile?.render) resolve(window.turnstile);
        else { script.remove(); reject(failure()); }
      };
      script.src = src;
      script.async = true;
      script.onload = () => done(true);
      script.onerror = () => done(false);
      timer = setTimeout(() => done(false), 15000);
      document.head.append(script);
    }).catch(error => { loading = null; throw error; });
    return loading;
  }
  async function options(key, anchor) {
    const config = window.CARD_CAPTCHA_CONFIG?.[key];
    if (!config) throw failure();
    if (!config.enabled) return {};
    if (typeof config.siteKey !== "string" || !config.siteKey.trim() || !anchor?.isConnected)
      throw failure();
    if (active) throw failure();
    active = true;
    let widget, wrapper, timer, cancel, visibility, turnstile;
    try {
      turnstile = await load();
      if (!anchor.isConnected || anchor.closest("[hidden]")) throw failure();
      wrapper = document.createElement("div");
      wrapper.className = "card-captcha";
      const container = document.createElement("div");
      container.setAttribute("aria-label", "セキュリティ確認");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "確認を中止";
      wrapper.append(container, button);
      anchor.before(wrapper);
      return { captchaToken: await new Promise((resolve, reject) => {
        let settled = false;
        const finish = (token) => {
          if (settled) return;
          settled = true;
          if (typeof token === "string" && token && anchor.isConnected && !anchor.closest("[hidden]"))
            resolve(token);
          else reject(failure());
        };
        cancel = () => finish(null);
        button.addEventListener("click", cancel);
        timer = setTimeout(cancel, 120000);
        visibility = setInterval(() => {
          if (!anchor.isConnected || anchor.closest("[hidden]")) cancel();
        }, 250);
        widget = turnstile.render(container, {
          sitekey: config.siteKey, theme: "auto", language: "ja",
          appearance: "interaction-only", size: "flexible",
          retry: "never", "refresh-expired": "manual", "refresh-timeout": "manual",
          callback: finish,
          "error-callback": cancel, "expired-callback": cancel,
          "timeout-callback": cancel, "unsupported-callback": cancel,
        });
      }) };
    } finally {
      clearTimeout(timer);
      clearInterval(visibility);
      try { if (widget != null) turnstile.remove(widget); } catch {}
      wrapper?.remove();
      active = false;
    }
  }
  window.CARD_CAPTCHA = Object.freeze({ options, errorMessage });
})();
