(() => {
  function align() {
    const password = document.getElementById("forgot");
    const id = document.getElementById("album-id-help-open");
    if (!password || !id || !password.parentElement) return;
    const parent = password.parentElement;
    if (parent.classList.contains("login-recovery-stack")) return;
    const stack = document.createElement("div");
    stack.className = "login-recovery-stack";
    stack.style.cssText = "display:flex;flex-direction:column;align-items:flex-end;gap:0;margin:0";
    password.before(stack);
    stack.append(password,id);
    const sync = () => { id.hidden = password.hidden; stack.hidden = password.hidden; };
    new MutationObserver(sync).observe(password,{attributes:true,attributeFilter:["hidden"]});
    sync();
  }
  const observer = new MutationObserver(align);
  observer.observe(document.documentElement,{childList:true,subtree:true});
  align();
  document.addEventListener("click", event => {
    const target = event.target.closest?.("#album-id-help-open, #album-id-help-close");
    if (!target) return;
    const dialog = document.getElementById("album-id-help");
    if (!dialog) return;
    if (target.id === "album-id-help-open" && !dialog.open) dialog.showModal();
    if (target.id === "album-id-help-close" && dialog.open) dialog.close();
  });
})();
