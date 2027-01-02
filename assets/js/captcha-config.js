/* Public site keys only. The secret belongs exclusively in Supabase Auth. */
// Explicit test URL only; regular users never load the challenge.
const cardCaptchaPreview = new URLSearchParams(window.location?.search || "").get("captcha-preview") === "1";
window.CARD_CAPTCHA_CONFIG = Object.freeze({
  main: Object.freeze({ enabled: cardCaptchaPreview, siteKey: "0x4AAAAAAHMyObMUF0XgJNVM" }),
  A: Object.freeze({ enabled: cardCaptchaPreview, siteKey: "0x4AAAAAAHMyRTE0fUO3j0vM" }),
  admin: Object.freeze({ enabled: false, siteKey: "0x4AAAAAAHMyRnSVDCK_vlx7" }),
});
