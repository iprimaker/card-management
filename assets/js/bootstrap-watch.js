/* A failed critical bootstrap must remain recoverable without reloading automatically. */
(() => {
  "use strict";
  const critical = /\/assets\/js\/(?:network|app)\.js(?:\?|$)/;
  function failed(event) {
    const source = event.filename || event.target?.src || "";
    if (!critical.test(source) || document.getElementById("critical-bootstrap-failure")) return;
    const box = document.createElement("section");
    box.id = "critical-bootstrap-failure";
    box.setAttribute("role","alert");
    box.style.cssText = "position:fixed;z-index:2147483647;bottom:16px;left:16px;right:16px;padding:16px;background:white;color:#333;border:1px solid #a85b74;border-radius:12px";
    const message = document.createElement("p");
    message.textContent = "起動に必要な情報を読み込めませんでした。通信状態を確認し、再読み込みしてください。";
    const button = document.createElement("button");
    button.type = "button"; button.textContent = "再読み込み";
    button.onclick = () => {
      if (window.CARD_QUANTITY_RECOVERY?.busy?.() || window.CARD_NOTICE_CONTEXT?.().busy) {
        message.textContent = "保存結果を確認中です。完了後に再読み込みしてください。"; return;
      }
      location.reload();
    };
    box.append(message,button); document.body.append(box);
  }
  window.addEventListener("error",failed,true);
})();
