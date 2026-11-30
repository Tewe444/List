/* Prüft beim direkten Start jedes Spiels die AGB-Zustimmung. */
(function () {
  let accepted = false;
  try { accepted = localStorage.getItem("skygames_agb_accepted_v1") === "true"; } catch (e) {}
  if (!accepted) {
    const script = document.currentScript;
    window.location.replace(new URL("errorAGB.html", script.src).href);
  }
})();
