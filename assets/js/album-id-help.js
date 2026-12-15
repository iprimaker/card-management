(() => {
  document.addEventListener("click", event => {
    const target = event.target.closest?.("#album-id-help-open, #album-id-help-close");
    if (!target) return;
    const dialog = document.getElementById("album-id-help");
    if (!dialog) return;
    if (target.id === "album-id-help-open" && !dialog.open) dialog.showModal();
    if (target.id === "album-id-help-close" && dialog.open) dialog.close();
  });
})();
