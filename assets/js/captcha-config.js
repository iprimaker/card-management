/* Public site keys only. The secret belongs exclusively in Supabase Auth. */
window.CARD_CAPTCHA_CONFIG = Object.freeze({
  main: Object.freeze({ enabled: false, siteKey: "" }),
  A: Object.freeze({ enabled: false, siteKey: "" }),
  admin: Object.freeze({ enabled: false, siteKey: "" }),
});
