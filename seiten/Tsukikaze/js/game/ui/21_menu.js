// =============================================================================
//  21 MENU BACKDROP: three views of the island are rendered ONCE while loading
//     and shown as a slow, softly animated slideshow – the menu itself renders
//     no 3D at all (fluid on every machine, no flicker)
// =============================================================================
const MENUBG = { urls: [], el: null, i: 0, t: null };
async function captureMenuShots() {
  const list = MENUCAM.list; if (!list || !list.length) return;
  for (let i = 0; i < Math.min(3, list.length); i++) {
    const M = list[i]; G.hour = M.hour; updateTimeOfDay(1); refreshEnv();
    try { prebuildTerrainAround(M.c.x, M.c.z); } catch (e) { }
    const a = i * 1.7; camera.position.set(M.c.x + Math.cos(a) * M.r, M.c.y + M.h, M.c.z + Math.sin(a) * M.r); const gh = hAt(camera.position.x, camera.position.z) + 6; if (camera.position.y < gh) camera.position.y = gh; camera.lookAt(M.c); camera.fov = 50; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
for (let k = 0; k < 12; k++) updateTerrain(30); updateVegetation(0, true); updateMacroShadow(true);
    for (let f = 0; f < 3; f++) { updateTimeOfDay(.016); renderFrame(.016); }
    try { MENUBG.urls.push(canvas.toDataURL('image/jpeg', .86)); } catch (e) { }
    await nextFrame();
  }
}
function showMenuBackdrop(on) {
  if (!MENUBG.el) { const d = document.createElement('div'); d.id = 'menuBg'; for (const u of MENUBG.urls) { const im = document.createElement('div'); im.className = 'mbg'; im.style.backgroundImage = 'url(' + u + ')'; d.appendChild(im); } document.body.insertBefore(d, document.body.firstChild); MENUBG.el = d; }
  MENUBG.el.style.display = on && MENUBG.urls.length ? 'block' : 'none'; canvas.style.visibility = on && MENUBG.urls.length ? 'hidden' : 'visible';
  clearInterval(MENUBG.t); if (!on || !MENUBG.urls.length) return; const kids = [...MENUBG.el.children]; const show = () => { kids.forEach((k, j) => k.classList.toggle('on', j === MENUBG.i)); MENUBG.i = (MENUBG.i + 1) % kids.length; }; show(); MENUBG.t = setInterval(show, 11000);
}
