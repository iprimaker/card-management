/* Public site keys only. The secret belongs exclusively in Supabase Auth. */
// DB A remains opt-in until its matching Auth setting can be activated.
const cardCaptchaPreview = new URLSearchParams(window.location?.search || "").get("captcha-preview") === "1";
window.CARD_CAPTCHA_CONFIG = Object.freeze({
  main: Object.freeze({ enabled: true, siteKey: "0x4AAAAAAHMyObMUF0XgJNVM" }),
  A: Object.freeze({ enabled: cardCaptchaPreview, siteKey: "0x4AAAAAAHMyRTE0fUO3j0vM" }),
  admin: Object.freeze({ enabled: false, siteKey: "0x4AAAAAAHMyRnSVDCK_vlx7" }),
});
