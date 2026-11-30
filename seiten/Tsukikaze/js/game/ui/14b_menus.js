// =============================================================================
//  14b MENUS: screen framework, main menu, save slots, character creator,
//             settings (graphics / audio + SoundCloud / controls / game), pause
// =============================================================================
const SCREENS = {};
function h(tag, a = {}, ...kids) { const e = document.createElement(tag); for (const k in a) { if (k === 'cls') e.className = a[k]; else if (k === 'html') e.innerHTML = a[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), a[k]); else if (k === 'style') e.style.cssText = a[k]; else e.setAttribute(k, a[k]); } for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); return e; }
function openScreen(name, arg) {
  if (!SCREENS[name]) return; const root = $('screens'); root.innerHTML = ''; UI.modal = name; unlockPointer(); setPrompt(null);
  UI.fromPause = UI.screen && UI.screen.name === 'pause' && name !== 'pause' || (UI.fromPause && name !== 'pause' && UI.screen && ['map', 'inventory', 'journal', 'skills', 'lexikon'].includes(UI.screen.name));
  const el = SCREENS[name](arg); root.appendChild(el); UI.screen = { name, el, arg }; SFX.uiOpen();
  if (name !== 'menu' && name !== 'pause' && ![...el.querySelectorAll('button')].some(b => /Zurück/.test(b.textContent))) { const bb = h('button', { cls: 'btn backBtn', style: 'position:fixed;left:18px;bottom:18px;z-index:99', onclick: () => backScreen() }, '‹ Zurück'); el.appendChild(bb); }
  if (G.mode === 'play') G.paused = true; INPUT.blocked = false; focusFirst(el);
}
function closeScreen() { $('screens').innerHTML = ''; UI.screen = null; if (UI.modal !== 'dlg') UI.modal = null; INPUT.rebinding = null; if (G.mode === 'play') { G.paused = false; if (!IS_TOUCH) lockPointer(); } SFX.uiClose(); }
function backScreen() { const s = UI.screen; if (!s) return; if (s.el._back) return s.el._back(); if (G.mode === 'play') { if (UI.fromPause) openScreen('pause'); else closeScreen(); } else openScreen('menu'); }
function focusFirst(el) { if (INPUT.device !== 'pad') return; const f = el.querySelector('button,.mbtn,.btn,select,input'); if (f) f.focus(); }
function updateMenuPad() { // gamepad navigation in menus: d-pad / stick moves focus, A clicks, B goes back
  if (!UI.screen || !INPUT.pad) return; const m = INPUT.move(); const now = G.rtime;
  const dir = m.y > .6 ? -1 : m.y < -.6 ? 1 : 0; const dx = m.x > .6 ? 1 : m.x < -.6 ? -1 : 0;
  if ((dir || dx) && now - (UI.padT || 0) > .18) { UI.padT = now; const els = [...UI.screen.el.querySelectorAll('button:not([disabled]),.mbtn,.btn,select,input,.slot,.item,.quest')].filter(e => e.offsetParent); const i = els.indexOf(document.activeElement);
    if (dx && document.activeElement && document.activeElement.type === 'range') { const r = document.activeElement; r.value = +r.value + dx * (+r.step || .05); r.dispatchEvent(new Event('input')); }
    else { const n = els[clamp((i < 0 ? 0 : i + (dir || dx)), 0, els.length - 1)]; if (n) n.focus(); } }
  if (INPUT.padBtn[0] && !INPUT.prevPadBtn[0] && document.activeElement && document.activeElement !== document.body) document.activeElement.click();
  if (INPUT.padBtn[1] && !INPUT.prevPadBtn[1]) backScreen();
}
// --------------------------------------------------------------- main menu
SCREENS.menu = () => {
  const last = lastSlot();
  const saves = listSaves();
  const saveCount = saves.filter(s => !s.empty).length;
  const brand = h('div', { cls: 'menuBrand' },
    h('div', { cls: 'menuSeal' }, '風'),
    h('div', { cls: 'menuTitle' }, h('div', { cls: 't' }, '月風'), h('div', { cls: 's' }, 'TSUKIKAZE')));
  const primary = h('nav', { cls: 'menuNav menuPrimary', 'aria-label': 'Hauptmenü' },
    h('button', { cls: 'mbtn primary', onclick: () => showSlots('new') }, h('span', { cls: 'navIcon' }, '新'), h('span', { cls: 'navText' }, h('small', {}, 'Neues Abenteuer'), h('b', {}, 'Neues Spiel'))),
    h('button', { cls: 'mbtn', onclick: () => openScreen('online') }, h('span', { cls: 'navIcon' }, '共'), h('span', { cls: 'navText' }, h('small', {}, 'Mit anderen spielen'), h('b', {}, 'Online spielen'))));
  const secondary = h('nav', { cls: 'menuNav menuSecondary menuUtility', 'aria-label': 'Spielstände' },
    last >= 0 ? h('button', { cls: 'mbtn utilityContinue', onclick: () => startGame(last) }, h('span', {}, 'Fortsetzen')) : null,
    h('button', { cls: 'mbtn', onclick: () => showSlots('load') }, h('span', {}, 'Spiel laden')));
  const settings = h('nav', { cls: 'menuNav menuSecondary', 'aria-label': 'Einstellungen' },
    h('button', { cls: 'mbtn', onclick: () => openScreen('settings', 'gfx') }, 'Grafik'),
    h('button', { cls: 'mbtn', onclick: () => openScreen('settings', 'audio') }, 'Audio & Musik'),
    h('button', { cls: 'mbtn', onclick: () => openScreen('settings', 'controls') }, 'Steuerung'),
    h('button', { cls: 'mbtn', onclick: () => openScreen('settings', 'game') }, 'Spiel'));
  const footer = h('div', { cls: 'menuFooter' },
    h('span', {}, 'SKY GAMES · VALLE'),
    h('span', {}, (IS_TOUCH ? 'Touch' : INPUT.pad ? 'Controller' : 'PC') + ' · ' + (PRESETS[SETTINGS.preset] ? PRESETS[SETTINGS.preset].label : 'Benutzerdefiniert')));
  const side = h('div', { cls: 'menuSide' }, brand, h('div', { cls: 'menuDivider' }), primary, secondary, settings, h('div', { cls: 'menuSpacer' }), footer);
  const activeSave = last >= 0 ? saves.find(s => s.slot === last) : null;
  const showcase = h('div', { cls: 'menuShowcase' },
    h('div', { cls: 'menuKicker' }, h('span', {}, 'HOSHIJIMA'), h('i'), h('span', {}, 'NORDPROVINZ')),
    h('div', { cls: 'menuQuote' }, h('span', { cls: 'menuQuoteJp' }, '風は導く'), h('span', { cls: 'menuQuoteEn' }, 'Der Wind kennt deinen Weg')),
    activeSave ? h('div', { cls: 'menuSaveCard' },
      h('div', { cls: 'saveCardMark' }, activeSave ? '続' : '月'),
      h('div', { cls: 'saveCardInfo' },
        h('span', { cls: 'saveCardLabel' }, activeSave ? 'Letzte Reise' : 'Abenteuer'),
        h('strong', {}, activeSave ? (activeSave.name || 'Unbekannter Krieger') : 'Noch kein Spielstand'),
        h('small', {}, activeSave ? 'Stufe ' + activeSave.level + ' · ' + activeSave.mission : saveCount + ' gespeicherte Reise' + (saveCount === 1 ? '' : 'n')))) : null);
  const main = h('div', { cls: 'menuMain', id: 'menuMain' }, showcase);
  const root = h('div', { cls: 'screen menuRoot' }, side, main); return root;
};
function showSlots(mode) {
  const main = $('menuMain'); main.innerHTML = ''; const list = listSaves();
  const p = h('div', { cls: 'panel' }, h('h2', {}, mode === 'new' ? 'Neues Spiel' : 'Spiel laden'), h('p', {}, mode === 'new' ? 'Wähle einen Speicherplatz für deine Reise.' : 'Wähle einen Spielstand.'));
  const slots = h('div', { cls: 'slots' }); p.appendChild(slots);
  for (const s of list) { const info = s.empty ? h('small', {}, '— leer —') : h('small', {}, 'Stufe ' + s.level + ' · ' + s.mission + ' · ' + new Date(s.saved || Date.now()).toLocaleString('de-DE'));
    const el = h('div', { cls: 'slot', tabindex: 0, onclick: async () => { if (mode === 'load') { if (!s.empty) startGame(s.slot); } else { if (!s.empty && !(await askConfirm('Spielstand ' + (s.slot + 1) + ' überschreiben?', 'Überschreiben'))) return; beginNewGame(s.slot); } } }, h('div', {}, h('b', {}, 'Speicherplatz ' + (s.slot + 1) + (s.empty ? '' : ' · ' + s.name)), h('br'), info), !s.empty ? h('button', { cls: 'btn small red', onclick: async e => { e.stopPropagation(); if (await askConfirm('Spielstand ' + (s.slot + 1) + ' (' + s.name + ') endgültig löschen? Das kann nicht rückgängig gemacht werden.', 'Löschen')) { deleteSave(s.slot); try { if (localStorage.getItem('tk_last') === String(s.slot)) localStorage.removeItem('tk_last'); } catch (er) { } notify('Spielstand gelöscht.'); showSlots(mode); } } }, '🗑 Löschen') : null); slots.appendChild(el); }
  p.appendChild(h('div', { style: 'margin-top:14px' }, h('button', { cls: 'btn', onclick: () => { main.innerHTML = ''; } }, '‹ Zurück'))); main.appendChild(p); focusFirst(p);
}
function showCreditsPanel() { const main = $('menuMain'); main.innerHTML = ''; main.appendChild(h('div', { cls: 'panel' }, h('h2', {}, 'Mitwirkende'), h('p', { html: '<b>SKY GAMES PRESENT</b><br>月風 · TSUKIKAZE<br><br><b>Ein Spiel von Valle</b><br><br>Welt, Figuren, Tiere und Animationen wurden prozedural erzeugt (Blender-Skripte & Echtzeit-Generator).<br>Engine: three.js · Physik: Rapier · Musik: prozedurales Orchester, optional deine SoundCloud-Playlist.<br><br>Hoshijima und alle Figuren sind frei erfunden.' }))); }
// --------------------------------------------------------- character creator
const HAIRS = [['hair_topknot', 'Chonmage (Haarknoten)'], ['hair_short', 'Kurz'], ['hair_tied', 'Zopf'], ['hair_wild', 'Wild'], ['hair_bun', 'Dutt'], ['hair_long', 'Lang'], [null, 'Kahl']];
const BEARDS = [[null, 'Keiner'], ['beard_mustache', 'Schnurrbart'], ['beard_goatee', 'Spitzbart'], ['beard_full', 'Vollbart']];
SCREENS.creator = () => {
  const c = SETTINGS.char; let tmo = 0; const rebuild = () => { clearTimeout(tmo); tmo = setTimeout(() => { saveSettings(); if (PLAYER) PLAYER.rebuildLook(); }, 160); };
  const sw = (key, cols) => { const box = h('div', { cls: 'swatches' }); cols.forEach(col => { const i = h('i', { style: 'background:' + col, title: col, tabindex: 0, onclick: () => { c[key] = col; [...box.children].forEach(x => x.classList.toggle('on', x === i)); rebuild(); } }); if (c[key] === col) i.classList.add('on'); box.appendChild(i); }); return box; };
  const swIdx = (key, cols) => { const box = h('div', { cls: 'swatches' }); cols.forEach((col, k) => { const i = h('i', { style: 'background:' + col, tabindex: 0, onclick: () => { c[key] = k; [...box.children].forEach(x => x.classList.toggle('on', x === i)); rebuild(); } }); if (c[key] === k) i.classList.add('on'); box.appendChild(i); }); return box; };
  const sel = (key, opts) => { const s = h('select', { onchange: () => { c[key] = s.value === 'null' ? null : s.value; rebuild(); } }); for (const [v, l] of opts) { const o = h('option', { value: String(v) }, l); if (String(c[key]) === String(v)) o.selected = true; s.appendChild(o); } return s; };
  const rng = (key, min, max, step = .01) => { const r = h('input', { type: 'range', min, max, step, value: c[key], oninput: () => { c[key] = +r.value; rebuild(); } }); return r; };
  const row = (l, el) => h('div', { cls: 'row' }, h('label', {}, l), el, h('span'));
  const name = h('input', { type: 'text', value: c.name, maxlength: 18, oninput: () => { c.name = name.value.trim() || 'Kaito'; SAVE.name = c.name; saveSettings(); }, onfocus: () => INPUT.typing = true, onblur: () => INPUT.typing = false });
  const sex = h('div', {}, h('button', { cls: 'btn small' + (c.sex === 'm' ? ' on' : ''), onclick: () => { c.sex = 'm'; if (c.hair === 'hair_bun' || c.hair === 'hair_long') c.hair = 'hair_topknot'; openScreen('creator'); rebuild(); } }, 'Mann'), h('button', { cls: 'btn small', onclick: () => { c.sex = 'f'; c.beard = null; if (c.hair === 'hair_topknot' || c.hair === 'hair_wild') c.hair = 'hair_tied'; openScreen('creator'); rebuild(); } }, 'Frau'));
  const panel = h('div', { cls: 'panel', style: 'max-width:520px' }, h('h2', {}, 'Wer bist du?'), h('p', {}, 'Ziehe im Bild, um die Figur zu drehen. Alles lässt sich später im Pausenmenü ändern.'),
    row('Name', name), row('Geschlecht', sex), row('Hautton', swIdx('skin', SKIN_TONES)), row('Frisur', sel('hair', HAIRS)), row('Haarfarbe', sw('hairColor', HAIR_COLS)),
    c.sex === 'm' ? row('Bart', sel('beard', BEARDS)) : null, row('Augenfarbe', sw('eyes', ['#2a1a10', '#3a2a18', '#1a1208', '#4a3a28', '#3a4a5a', '#2a4a3a'])),
    row('Größe', rng('height', .9, 1.1)), row('Muskeln', rng('muscle', 0, 1)), row('Statur', rng('heavy', 0, .8)),
    h('h3', {}, 'Kleidung'), row('Gewand', sw('top', CLOTH_COLS)), row('Hakama', sw('pants', CLOTH_COLS)), row('Haori', sw('haori', CLOTH_COLS)), row('Muster', sel('pattern', [[0, 'Schlicht'], [1, 'Streifen'], [2, 'Karo'], [3, 'Wellen'], [4, 'Kraniche']])), row('Schal', sw('scarf', ['#8a120c', '#1c2a4a', '#2a2a2a', '#e8e4da', '#3a4a32', '#6a2a5a'])),
    row('Stirnband', h('input', { type: 'checkbox', ...(c.headband ? { checked: '' } : {}), onchange: e => { c.headband = e.target.checked; rebuild(); } })),
    h('div', { style: 'margin-top:16px' }, h('button', { cls: 'btn', onclick: () => { randomizeChar(c); openScreen('creator'); rebuild(); } }, 'Zufällig'), h('button', { cls: 'btn', onclick: () => { SETTINGS.game.difficulty = 1; saveSettings(); closeScreen(); launchNewGame(); } }, 'Abenteuer beginnen ›'), G.mode === 'play' ? h('button', { cls: 'btn', onclick: () => closeScreen() }, 'Fertig') : h('button', { cls: 'btn', onclick: () => { G.mode = 'menu'; openScreen('menu'); } }, '‹ Zurück')));
  const root = h('div', { cls: 'screen', style: 'justify-content:flex-end;padding:4vh 3vw;pointer-events:none;background:linear-gradient(270deg,rgba(0,0,0,.75),rgba(0,0,0,0) 60%)' }, h('div', { style: 'pointer-events:auto;overflow:auto;max-height:92vh' }, panel));
  root._back = () => { if (G.mode === 'play') closeScreen(); else { G.mode = 'menu'; openScreen('menu'); } }; return root;
};
function randomizeChar(c) { c.skin = Math.floor(rand() * 5); c.hairColor = pick(HAIR_COLS.slice(0, 6)); c.hair = c.sex === 'f' ? pick(['hair_bun', 'hair_long', 'hair_tied']) : pick(['hair_topknot', 'hair_short', 'hair_tied', 'hair_wild']); c.beard = c.sex === 'f' ? null : pick(BEARDS)[0]; c.height = rr(.94, 1.06); c.muscle = rand(); c.heavy = rand() < .3 ? rr(0, .5) : 0; c.top = pick(CLOTH_COLS); c.pants = pick(CLOTH_COLS); c.haori = pick(CLOTH_COLS); c.pattern = Math.floor(rand() * 5); }
function chooseDifficulty() {
  const main = h('div', { cls: 'panel', style: 'max-width:560px' }, h('h2', {}, 'Schwierigkeit'), h('p', {}, 'Kann jederzeit in den Einstellungen geändert werden.'),
    ...[['Wanderer (Leicht)', 'Für die Geschichte. Gegner verzeihen Fehler.'], ['Samurai (Normal)', 'Ausgewogen. Parieren und Ausweichen sind wichtig.'], ['Rōnin (Schwer)', 'Gegner greifen gemeinsam an. Jeder Fehler schmerzt.']].map(([t, d], i) => h('div', { cls: 'slot', tabindex: 0, onclick: () => { SETTINGS.game.difficulty = i; saveSettings(); closeScreen(); launchNewGame(); } }, h('div', {}, h('b', {}, t), h('br'), h('small', {}, d)))));
  main.appendChild(h('button', { cls: 'btn', style: 'margin-top:12px', onclick: () => openScreen('creator') }, '‹ Zurück'));
  const root = h('div', { cls: 'screen', style: 'align-items:center;justify-content:center;background:rgba(0,0,0,.6)' }, main); $('screens').innerHTML = ''; $('screens').appendChild(root); UI.screen = { name: 'difficulty', el: root }; root._back = () => openScreen('creator'); focusFirst(root);
}
// ------------------------------------------------------------------ settings
SCREENS.settings = (tab = 'gfx') => {
  const tabs = [['gfx', 'Grafik'], ['audio', 'Audio & Musik'], ['controls', 'Steuerung'], ['game', 'Spiel']];
  const body = h('div', {}); const tb = h('div', { cls: 'tabs' }); for (const [k, l] of tabs) tb.appendChild(h('button', { cls: k === tab ? 'on' : '', onclick: () => openScreen('settings', k) }, l));
  const panel = h('div', { cls: 'panel' }, h('h2', {}, 'Einstellungen'), tb, body, h('div', { style: 'margin-top:14px' }, h('button', { cls: 'btn', onclick: () => backScreen() }, '‹ Zurück')));
  ({ gfx: settingsGfx, audio: settingsAudio, controls: settingsControls, game: settingsGame })[tab](body);
  const root = h('div', { cls: 'screen ' + (G.mode === 'play' ? 'pause' : 'menuRoot'), style: 'justify-content:center;align-items:flex-start;padding:4vh 3vw;overflow:auto' }, panel);
  root._back = () => { if (G.mode === 'play') openScreen('pause'); else openScreen('menu'); }; return root;
};
const RESTART_KEYS = new Set(['particles', 'treeDensity', 'grass', 'flowers', 'sand', 'grassDist']);
function settingsGfx(body) {
  const pr = h('div', { cls: 'tabs' }); for (const k in PRESETS) pr.appendChild(h('button', { cls: SETTINGS.preset === k ? 'on' : '', onclick: () => { applyPreset(k); openScreen('settings', 'gfx'); notify('Grafik: ' + PRESETS[k].label + (k === 'ultra' ? ' – Sandkörner, Haare & Blätter mit eigener Physik' : '')); } }, PRESETS[k].label));
  body.append(h('h3', {}, 'Voreinstellung'), pr, h('p', {}, '„Potato“ für schwache Rechner, „Ultra“ für sehr starke Grafikkarten. Darunter kannst du alles einzeln anpassen.'));
  for (const [title, items] of GFX_SCHEMA) { body.appendChild(h('h3', {}, title)); for (const it of items) body.appendChild(settingRow(Q, it, () => { SETTINGS.preset = 'custom'; saveSettings(); BUS.emit('quality', it.k); if (RESTART_KEYS.has(it.k)) notify('Wird nach einem Neustart vollständig übernommen.'); })); }
  body.appendChild(h('div', { style: 'margin-top:10px' }, h('button', { cls: 'btn small', onclick: () => location.reload() }, 'Neu laden (alle Änderungen übernehmen)')));
}
function settingRow(obj, it, onChange) {
  const v = h('span', { cls: 'v' }); const fmt = x => it.f ? it.f(x) : it.t === 'toggle' ? '' : String(x); let input;
  if (it.t === 'range') { input = h('input', { type: 'range', min: it.min, max: it.max, step: it.step, value: obj[it.k] }); input.addEventListener('input', () => { obj[it.k] = +input.value; v.textContent = fmt(obj[it.k]); onChange && onChange(); }); }
  else if (it.t === 'toggle') { input = h('input', { type: 'checkbox' }); input.checked = !!obj[it.k]; input.addEventListener('change', () => { obj[it.k] = input.checked ? (typeof obj[it.k] === 'number' ? 1 : true) : (typeof obj[it.k] === 'number' ? 0 : false); onChange && onChange(); }); }
  else { input = h('select'); for (const [val, l] of it.o) { const o = h('option', { value: String(val) }, l); if (String(obj[it.k]) === String(val)) o.selected = true; input.appendChild(o); } input.addEventListener('change', () => { const raw = input.value; obj[it.k] = isNaN(+raw) ? raw : +raw; onChange && onChange(); }); }
  v.textContent = fmt(obj[it.k]); return h('div', { cls: 'row' }, h('label', {}, it.l), input, v, it.d ? h('small', {}, it.d) : null);
}
function settingsAudio(body) {
  const A = SETTINGS.audio; const ch = () => { saveSettings(); AUDIO.apply(); };
  for (const [k, l] of [['master', 'Gesamtlautstärke'], ['music', 'Musik'], ['sfx', 'Effekte'], ['ambience', 'Umgebung (Wind, Wellen, Tiere)'], ['ui', 'Menü-Klänge']]) body.appendChild(settingRow(A, { k, l, t: 'range', min: 0, max: 1, step: .05, f: v => Math.round(v * 100) + ' %' }, ch));
  body.appendChild(settingRow(A, { k: 'tts', l: 'Sprachausgabe der Dialoge', t: 'toggle', d: 'Figuren sprechen ihre Zeilen (Sprachsynthese des Geräts).' }, ch));
  body.appendChild(h('h3', {}, 'SoundCloud'));
  body.appendChild(h('p', {}, 'Füge den Link eines SoundCloud-Titels oder einer Playlist ein. Ein zweiter Klick auf „Abspielen“ pausiert den Titel.'));
  const url = h('input', { type: 'url', placeholder: 'https://soundcloud.com/kuenstler/titel', value: A.scUrl || '', onfocus: () => INPUT.typing = true, onblur: () => INPUT.typing = false });
  body.appendChild(h('div', { cls: 'row' }, h('label', {}, 'Titel / Playlist-Link'), url, h('span')));
  body.appendChild(h('div', {}, h('button', { cls: 'btn', onclick: () => { const raw = url.value.trim(); const normalized = /^https?:/i.test(raw) ? raw.split('?')[0] : 'https://' + raw.replace(/^\/+/, '').split('?')[0]; A.scUrl = raw; A.scOn = !!raw; ch(); if (SNDC.widget && SNDC.currentUrl === normalized) SNDC.toggle(); else SNDC.load(raw, true); } }, '▶ Abspielen'), h('button', { cls: 'btn', onclick: () => SNDC.toggle() }, '⏯ Pause/Weiter'), h('button', { cls: 'btn', onclick: () => SNDC.prev() }, '⏮ Zurück'), h('button', { cls: 'btn', onclick: () => SNDC.next() }, '⏭ Nächster Titel'), h('button', { cls: 'btn red', onclick: () => { A.scOn = false; ch(); SNDC.stop(); } }, '■ Aus')));
  body.appendChild(settingRow(A, { k: 'scVol', l: 'SoundCloud-Lautstärke', t: 'range', min: 0, max: 1, step: .05, f: v => Math.round(v * 100) + ' %' }, () => { ch(); SNDC.volume(); }));
  body.appendChild(settingRow(A, { k: 'scReplace', l: 'Ersetzt die Spielmusik', t: 'toggle' }, ch));
  body.appendChild(h('p', {}, 'Mit der Taste ' + keyName((INPUT.binds.music || [])[0]) + ' öffnest und schließt du den Player jederzeit – auch im Spiel. Die Musik läuft weiter, wenn das Fenster zu ist.'));
  body.appendChild(h('div', {}, h('button', { cls: 'btn', onclick: () => SNDC.show(!SNDC.shown) }, 'Player-Fenster ein/aus'), h('button', { cls: 'btn', onclick: () => SNDC.prev() }, '⏮ Vorheriger Titel')));
}
function settingsControls(body) {
  const C = SETTINGS.controls; const ch = () => saveSettings();
  for (const it of [{ k: 'sens', l: 'Maus-Empfindlichkeit', t: 'range', min: .2, max: 3, step: .05, f: v => v.toFixed(2) }, { k: 'padSens', l: 'Controller-Empfindlichkeit', t: 'range', min: .3, max: 3, step: .05, f: v => v.toFixed(2) }, { k: 'deadzone', l: 'Stick-Totzone', t: 'range', min: .05, max: .4, step: .01, f: v => Math.round(v * 100) + ' %' }, { k: 'invertY', l: 'Y-Achse invertieren', t: 'toggle' }, { k: 'fov', l: 'Sichtfeld (FOV)', t: 'range', min: 45, max: 90, step: 1, f: v => v + '°' }, { k: 'camShake', l: 'Kamerawackeln', t: 'range', min: 0, max: 1.5, step: .05, f: v => Math.round(v * 100) + ' %' }, { k: 'toggleSprint', l: 'Sprinten umschalten statt halten', t: 'toggle' }, { k: 'vibration', l: 'Vibration', t: 'toggle' }]) body.appendChild(settingRow(C, it, ch));
  body.appendChild(settingRow(C, { k: 'holdCrouch', l: 'Schleichen: Taste gedrückt halten', t: 'toggle' }, ch));
  body.appendChild(settingRow(C, { k: 'fpHands', l: 'Ego-Perspektive: Hände sichtbar', t: 'toggle' }, ch));
  body.appendChild(h('h3', {}, 'Tastatur & Maus'));
  const keyTable = h('div', {}); body.appendChild(keyTable);
  const draw = () => { keyTable.innerHTML = ''; for (const [a, l] of ACTIONS) { const keys = INPUT.binds[a] || []; const mk = (i) => { const b = h('button', { cls: 'keybtn', onclick: () => { b.classList.add('wait'); b.textContent = '…'; INPUT.rebinding = code => { INPUT.rebinding = null; if (code !== 'Escape') { const arr = (INPUT.binds[a] || []).slice(); arr[i] = code; INPUT.binds[a] = arr.filter(Boolean); C.keys = Object.assign({}, INPUT.binds); saveSettings(); } draw(); }; } }, keys[i] ? keyName(keys[i]) : '—'); return b; }; keyTable.appendChild(h('div', { cls: 'row' }, h('label', {}, l), h('div', {}, mk(0), ' ', mk(1)), h('span'))); } };
  draw(); body.appendChild(h('button', { cls: 'btn small', onclick: () => { INPUT.binds = Object.assign({}, DEFAULT_KEYS); C.keys = null; saveSettings(); draw(); } }, 'Tastatur zurücksetzen'));
  body.appendChild(h('h3', {}, 'Controller'));
  const padTable = h('div', {}); body.appendChild(padTable);
  const drawPad = () => { padTable.innerHTML = ''; for (const [a, l] of ACTIONS) { if (['forward', 'back', 'left', 'right'].includes(a)) continue; const b = h('button', { cls: 'keybtn', onclick: () => { b.classList.add('wait'); b.textContent = 'Taste drücken …'; const start = performance.now(); const iv = setInterval(() => { let p = null; try { p = navigator.getGamepads && [...navigator.getGamepads()].find(x => x && x.connected); } catch (e) { } if (!p) { if (performance.now() - start > 6000) { clearInterval(iv); drawPad(); } return; } const i = p.buttons.findIndex(x => x.pressed); if (i >= 0) { clearInterval(iv); INPUT.padBinds[a] = [i]; C.pad = Object.assign({}, INPUT.padBinds); saveSettings(); drawPad(); } else if (performance.now() - start > 6000) { clearInterval(iv); drawPad(); } }, 50); } }, (INPUT.padBinds[a] || []).map(i => PAD_NAMES[i]).join(' / ') || '—'); padTable.appendChild(h('div', { cls: 'row' }, h('label', {}, l), b, h('span'))); } };
  drawPad(); body.appendChild(h('button', { cls: 'btn small', onclick: () => { INPUT.padBinds = Object.assign({}, DEFAULT_PAD); C.pad = null; saveSettings(); drawPad(); } }, 'Controller zurücksetzen'));
  if (!IS_TOUCH) return;
  body.appendChild(h('h3', {}, 'Touch-Steuerung'));
  for (const it of [{ k: 'touchSize', l: 'Tastengröße', t: 'range', min: .6, max: 1.6, step: .05, f: v => Math.round(v * 100) + ' %' }, { k: 'touchOpacity', l: 'Deckkraft', t: 'range', min: .2, max: 1, step: .05, f: v => Math.round(v * 100) + ' %' }]) body.appendChild(settingRow(C, it, () => { ch(); TOUCH.layout(); }));
  body.appendChild(h('div', {}, h('button', { cls: 'btn', onclick: () => { closeScreen(); TOUCH.edit(true); } }, 'Touch-Layout bearbeiten'), h('button', { cls: 'btn small', onclick: () => { C.touchLayout = null; saveSettings(); TOUCH.layout(); } }, 'Layout zurücksetzen')));
}
function settingsGame(body) {
  const S = SETTINGS.game; const ch = () => saveSettings();
  for (const it of [{ k: 'subtitles', l: 'Untertitel', t: 'toggle' }, { k: 'hud', l: 'HUD', t: 'select', o: [[0, 'Aus (Kino)'], [1, 'Voll']] }, { k: 'markers', l: 'Missionsmarkierungen', t: 'toggle' }, { k: 'tutorial', l: 'Tipps anzeigen', t: 'toggle' }, { k: 'dayLen', l: 'Länge eines Tages', t: 'range', min: 10, max: 120, step: 5, f: v => v + ' min' }, { k: 'gore', l: 'Blut', t: 'select', o: [[0, 'Aus'], [1, 'An']] }, { k: 'fpsShow', l: 'FPS anzeigen', t: 'toggle' }]) body.appendChild(settingRow(S, it, ch));
  if (G.mode === 'play') body.appendChild(h('div', { style: 'margin-top:10px' }, h('button', { cls: 'btn', onclick: () => openScreen('creator') }, 'Aussehen ändern')));
}
// --------------------------------------------------------------------- pause
SCREENS.pause = () => {
  const side = h('div', { cls: 'menuSide' }, h('div', { cls: 't', style: 'font-size:56px' }, '月風'), h('div', { cls: 's' }, 'PAUSE'), h('div', { cls: 'by' }, SAVE.name + ' · Stufe ' + SAVE.level + ' · Ehre ' + Math.round(SAVE.honor)),
    h('button', { cls: 'mbtn', onclick: () => closeScreen() }, 'Fortsetzen'), h('button', { cls: 'mbtn', onclick: () => openScreen('map') }, 'Karte'), h('button', { cls: 'mbtn', onclick: () => openScreen('inventory') }, 'Inventar'), h('button', { cls: 'mbtn', onclick: () => openScreen('journal') }, 'Tagebuch'), h('button', { cls: 'mbtn', onclick: () => openScreen('skills') }, 'Training & Fähigkeiten'), h('button', { cls: 'mbtn', onclick: () => openScreen('lexikon') }, 'Lexikon'),
    h('button', { cls: 'mbtn', onclick: () => openScreen('settings', 'gfx') }, 'Einstellungen'), h('button', { cls: 'mbtn', onclick: () => openScreen('online') }, 'Online'),
    h('button', { cls: 'mbtn', onclick: () => { if (G.cine || PLAYER.state === 'attack' || ACTORS.some(a => a.kind === 'enemy' && a.aware && a.alive && a.dist(PLAYER) < 30)) { notify('Im Kampf kann nicht gespeichert werden.', 'red'); return; } saveGame(); } }, 'Speichern'),
    h('button', { cls: 'mbtn', onclick: async () => { if (await askConfirm('Zum Hauptmenü? Nicht gespeicherter Fortschritt geht verloren.', 'Zum Hauptmenü')) location.reload(); } }, 'Hauptmenü'));
  const root = h('div', { cls: 'screen pause' }, side, h('div', { cls: 'menuMain' })); return root;
};
