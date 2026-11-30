// Loads the game data (assets/*.json) and the JavaScript parts listed in js/game/manifest.json,
// joins the parts in that order and runs them as one module (they share their variables).
const assetIndexUrl = new URL('../assets/index.json', import.meta.url);
const manifestUrl = new URL('./game/manifest.json', import.meta.url);
async function fetchChecked(url) {
  let lastError = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { cache: attempt ? 'reload' : 'default' });
      if (r.ok) return r;
      if (r.status >= 500 || r.status === 429) {
        lastError = new Error(`Laden fehlgeschlagen (${r.status}): ${url}`);
      } else {
        throw new Error(`Laden fehlgeschlagen (${r.status}): ${url}`);
      }
    } catch (e) {
      lastError = e;
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)));
  }
  throw lastError || new Error(`Laden fehlgeschlagen: ${url}`);
}
async function loadGame() {
  const names = await (await fetchChecked(assetIndexUrl)).json();
  const texts = await Promise.all(names.map(n => fetchChecked(new URL(n + '.json', assetIndexUrl)).then(r => r.text())));
  names.forEach((n, i) => { const s = document.createElement('script'); s.type = 'application/json'; s.id = 'asset-' + n; s.textContent = texts[i]; document.body.append(s); });
  const files = await (await fetchChecked(manifestUrl)).json();
  const parts = await Promise.all(files.map(f => fetchChecked(new URL(f, manifestUrl)).then(r => r.text())));
  const url = URL.createObjectURL(new Blob([parts.join('\n')], { type: 'text/javascript' }));
  try { await import(url); } finally { URL.revokeObjectURL(url); }
}
loadGame().catch(e => {
  const m = document.getElementById('loadTxt'); if (m) m.textContent = `Spiel konnte nicht geladen werden: ${e.message}`; console.error(e);
  // Spiel geht nicht -> Error-404-Seite. Multiplayer-/Netzwerkfehler lösen das nie aus.
  const txt = String(e && e.message || e) + ' ' + String(e && e.stack || '');
  if (!/online|multiplayer|websocket|webrtc|peerjs/i.test(txt)) location.replace('./error404.html');
});
