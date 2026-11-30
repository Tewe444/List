// =============================================================================
//  99 MAIN: boot (splash → world generation → menu), new game / load,
//           the game loop (time scale, simulation, camera, world, post), debug
// =============================================================================
const PERF = { frames: 0, last: performance.now(), acc: 0 };
BUS.on('lockchange', l => { if (!l && G.mode === 'play' && !UI.screen && !UI.modal && !SNDC.shown && !G.cine && !G.choosing && PLAYER && PLAYER.alive) openScreen('pause'); });
function updateCursor() { const hide = G.mode === 'play' && !UI.screen && UI.modal !== 'dlg' && !SNDC.shown && !G.choosing && !G.paused && !(TOUCH && TOUCH.editing); if (hide !== document.body.classList.contains('nocur')) document.body.classList.toggle('nocur', hide); }
function updateDynRes(rdt) { if (DYNRES.lastMode !== G.mode) { DYNRES.lastMode = G.mode; resizePost(); } if (!Q.autoRes || document.hidden || G.mode === 'loading') return; DYNRES.ema = lerp(DYNRES.ema, rdt * 1000, .05); DYNRES.t += rdt; DYNRES.cool -= rdt; if (DYNRES.t < 1 || DYNRES.cool > 0) return; DYNRES.t = 0; const tgt = (Q.fps === 30 ? 33 : 17.5); let k = DYNRES.k; if (DYNRES.ema > tgt * 1.12 && k > .4) k = Math.max(.4, k - (DYNRES.ema > tgt * 2 ? .2 : .1)); else if (DYNRES.ema < tgt * .72 && k < 1) k = Math.min(1, k + .05); if (k !== DYNRES.k) { DYNRES.k = k; DYNRES.cool = 1.5; resizePost(); } }
const LTIME = []; let _lt = performance.now();
const TIPS = ['Pariere im letzten Moment, kurz bevor die Klinge dich trifft – ein Gegner mit gebrochener Haltung nimmt doppelten Schaden.', 'Rot leuchtende Angriffe lassen sich nicht blocken. Weiche aus!', 'Im hohen Gras und geduckt bist du für Wachen fast unsichtbar.', 'Rufe dein Pferd mit H – es kommt, wo immer du bist.', 'Schwimm nicht zu weit hinaus. Im tiefen Wasser jagen Haie.', 'Deine Entscheidungen verändern Verbündete, Städte und das Ende der Geschichte.', 'Ein Sturz aus großer Höhe tut weh – drücke kurz vor der Landung Springen, um dich abzurollen.', 'Mit V wechselst du in die Ego-Perspektive.', 'Befreite Außenposten schicken dir Krieger für die letzte Schlacht.', 'Katzen und Hunde lassen sich streicheln – ein Hund folgt dir danach.'];
async function loadStep(pct, txt) { const n = performance.now(); LTIME.push([txt, Math.round(n - _lt)]); _lt = n; $('loadBar').firstElementChild.style.width = Math.round(pct * 100) + '%'; $('loadTxt').textContent = txt; await nextFrame(); }
async function studioSplash() { const s = $('splash'); s.classList.add('on'); SFX.titleHit && 0; await sleep(3.4); s.classList.remove('on'); await sleep(.9); }
async function boot() {
  const t0 = performance.now(); if (!SETTINGS.char) { SETTINGS.char = DEFAULT_CHAR(); saveSettings(); }
  const sp = studioSplash(); $('loadTip').textContent = pick(TIPS); const tipIv = setInterval(() => { $('loadTip').textContent = pick(TIPS); }, 7000);
  initPost(); buildCloudTexture(); buildSky();
  await loadStep(.01, 'Pinsel werden angesetzt …');
  await generateTerrain(loadStep);
  await loadStep(.5, 'Dörfer, Häfen und Burgen werden errichtet …'); await buildSettlements(loadStep); sanitizeHeights();
  await loadStep(.63, 'Texturen werden gemalt …'); buildTerrainTextures(); buildTerrainMaterial(); initMacroShadow(); buildArchAtlas();
  await loadStep(.66, 'Wind und Wellen …'); buildWaterNormalTex(); buildOcean(); buildRiverMeshes();
  await loadStep(.7, 'Die Physik erwacht …'); await PHYS.init(); await finalizeSettlements(loadStep); sanitizeHeights();
  await loadStep(.74, 'Wälder wachsen …'); buildAtlas(); await loadLeafTiles(); await loadTreeData(); buildProtos(); placeVegetation();
  await loadStep(.8, 'Bäume werden aus der Ferne gemalt …'); bakeImpostors();
  await loadStep(.84, 'Gräser wiegen sich im Wind …'); buildGrass(); buildLeaves(); initLightPool(); initFX(); buildBanners();
  await loadStep(.88, 'Die Landkarte wird gezeichnet …'); buildMapImage();
  await loadStep(.9, 'Menschen und Tiere erwachen …'); setSave(newSave(0)); loadPack('human'); createResidents(); createAnimals(); createTravellers(); defineGarrisons(); setupWorldSpots(); try { SEA.init(); LIFE.init(); WUPD.init(); } catch (e) { console.error(e); showErr && showErr('Sea/Life init: ' + (e.stack || e.message)); } TOUCH.init();
  await loadStep(.95, 'Shader werden kompiliert …'); G.hour = 10.5; updateTimeOfDay(1); refreshEnv(); menuCamera(0, true); prebuildTerrainAround(MENUCAM.list[0].c.x, MENUCAM.list[0].c.z); updateVegetation(0, true); updateMacroShadow(true); try { renderer.compile(scene, camera); } catch (e) { } try { await captureMenuShots(); } catch (e) { }
  await loadStep(1, 'Bereit.'); clearInterval(tipIv);
  console.log('boot ms', Math.round(performance.now() - t0), JSON.stringify(LTIME));
  await sp; $('loading').classList.add('hidden'); G.mode = 'menu'; document.body.classList.add('menu'); showMenuBackdrop(true); openScreen('menu'); fadeTo(0, 1.6);
  schedule(loop);
}
// ------------------------------------------------------------- menu camera
const MENUCAM = { t: 0, i: 0, list: [], warm: 0 }; // menu shows a still image (rendered a few frames per shot) with a slow CSS camera drift -> menu stays fluid on any GPU
function menuKenBurns() { const c = $('c'); c.classList.remove('kb'); void c.offsetWidth; c.classList.add('kb'); }
function menuCamera(dt, init) {
  if (init || !MENUCAM.list.length) { const C = LOC.castle, A = LOC.aoyama, U = LOC.umibe, S = LOC.shiohama; MENUCAM.list = [{ c: V3(C.x, C.h + 18, C.z), r: 190, h: 60, s: .03, hour: 10.5 }, { c: V3(A.x, A.h + 4, A.z), r: 120, h: 34, s: .04, hour: 9 }, { c: V3(U.x, 6, U.z), r: 160, h: 40, s: .035, hour: 15 }, { c: V3(S.x, 4, S.z), r: 110, h: 26, s: .04, hour: 11 }]; }
  MENUCAM.t += dt; const M = MENUCAM.list[MENUCAM.i]; if (MENUCAM.t > 30) { MENUCAM.t = 0; MENUCAM.warm = 0; MENUCAM.i = (MENUCAM.i + 1) % MENUCAM.list.length; const N = MENUCAM.list[MENUCAM.i]; G.hour = N.hour; updateTimeOfDay(1); refreshEnv(); prebuildAt(N.c); }
  const a = MENUCAM.i * 1.7; camera.position.set(M.c.x + Math.cos(a) * M.r, M.c.y + M.h, M.c.z + Math.sin(a) * M.r); const gh = hAt(camera.position.x, camera.position.z) + 6; if (camera.position.y < gh) camera.position.y = gh; camera.lookAt(M.c); camera.fov = 50; camera.updateProjectionMatrix();
}
const CREATOR = { yaw: 0, drag: null, spot: null };
function creatorCamera(dt) { const P = PLAYER; if (!P || !CREATOR.spot) return; const s = CREATOR.spot; const a = CREATOR.yaw; const d = 3.2, hgt = 1.25 * P.scale; const off = innerWidth > 760 ? .75 : 0; camera.position.set(s.x + Math.sin(a) * d + Math.cos(a) * off, s.y + hgt + .2, s.z + Math.cos(a) * d - Math.sin(a) * off); camera.lookAt(s.x + Math.cos(a) * off, s.y + hgt - .25, s.z - Math.sin(a) * off); camera.fov = 38; camera.updateProjectionMatrix(); GU.uCutA.value.copy(camera.position); GU.uCutB.value.set(s.x, s.y + 1, s.z); GU.uCutR.value = 1.1; }
canvas.addEventListener('pointerdown', e => { if (G.mode === 'creator') CREATOR.drag = { x: e.clientX, yaw: CREATOR.yaw }; else if (G.mode === 'play' && !UI.modal && !IS_TOUCH) lockPointer(); });
addEventListener('pointermove', e => { if (CREATOR.drag) CREATOR.yaw = CREATOR.drag.yaw - (e.clientX - CREATOR.drag.x) * .01; });
addEventListener('pointerup', () => CREATOR.drag = null);
// -------------------------------------------------------- start / load game
function makePlayer() { if (PLAYER) { PLAYER.destroy(); } PLAYER = new Player(); PLAYER.spawn(); PLAYER.equipWeapon(SAVE.equip.cur || 'fists'); return PLAYER; }
function beginNewGame(slot) {
  setSave(newSave(slot)); SETTINGS.char = Object.assign(DEFAULT_CHAR(), SETTINGS.char || {}); const bs = beachSpot(); const sea = bs.sea; const p = V3(bs.x - Math.sin(sea) * 3, 0, bs.z - Math.cos(sea) * 3); p.y = hAt(p.x, p.z);
  SAVE.pos = { x: p.x, y: p.y, z: p.z }; makePlayer(); PLAYER.yaw = sea + Math.PI; CREATOR.spot = p; CREATOR.yaw = PLAYER.yaw; G.hour = 17.6; updateTimeOfDay(1); refreshEnv(); prebuildAt(p); updateInteriors(p, [p]);
  showMenuBackdrop(false); G.mode = 'creator'; openScreen('creator');
}
async function launchNewGame() {
  await fadeTo(1, .8); const b = newSave(SAVE.slot); SAVE.pos = b.pos; SAVE.checkpoint = b.checkpoint; SAVE.name = SETTINGS.char.name; SAVE.char = Object.assign({}, SETTINGS.char);
  PLAYER.teleport(SAVE.pos.x, SAVE.pos.y, SAVE.pos.z); PLAYER.name = SAVE.name; G.hour = SAVE.hour; setWeather('clear', true); updateStoryWorld(); syncGarrisons(); enterPlay();
  saveGame(true); await fadeTo(0, .8);
  await playIntro();
}
async function startGame(slot) {
  const data = readSave(slot); if (!data) { notify('Spielstand nicht lesbar.', 'red'); return; } closeScreen(); await fadeTo(1, .7);
  setSave(data); for (const k of ['w1', 'w2', 'bow', 'gun']) if (SAVE.equip[k] && !WEAPONS[SAVE.equip[k]]) SAVE.equip[k] = null; if (SAVE.equip.cur === 'gun') SAVE.equip.cur = 'w1'; SAVE.inv.weapons = SAVE.inv.weapons.filter(w => WEAPONS[w]); for (const k in SAVE.inv.items) if (!ITEMS[k]) delete SAVE.inv.items[k]; if (SAVE.char) SETTINGS.char = Object.assign(DEFAULT_CHAR(), SAVE.char); SAVE.side.id = null; SAVE.side.step = 0;
  G.hour = SAVE.hour ?? 9; setWeather(SAVE.weather || 'clear', true); updateTimeOfDay(1); refreshEnv();
  makePlayer(); PLAYER.yaw = SAVE.yaw || 0; CAM.yaw = PLAYER.yaw + Math.PI;
  if (SAVE.horse) { const hp = SAVE.horsePos || { x: SAVE.pos.x + 4, z: SAVE.pos.z + 4 }; spawnOwnedHorse(SAVE.horse, hp.x, hp.z); }
  updateStoryWorld(); syncGarrisons(); prebuildAt(PLAYER.pos); enterPlay(); clearObjective();
  if (!SAVE.introDone) { await fadeTo(0, .5); await playIntro(); } else await fadeTo(0, 1.2);
  showBanner(LOC[regionAt(PLAYER.pos.x, PLAYER.pos.z)]?.name || 'Hoshijima', 'Willkommen zurück, ' + SAVE.name);
}
function enterPlay() { showMenuBackdrop(false); G.mode = 'play'; G.paused = false; document.body.classList.remove('menu'); closeScreen(); updateWeaponHud(); clearObjective(); UI.lastRegion = regionAt(PLAYER.pos.x, PLAYER.pos.z); if (!IS_TOUCH) lockPointer(); AUDIO.init(); if (SETTINGS.audio.scOn && SETTINGS.audio.scUrl) SNDC.load(SETTINGS.audio.scUrl, true); }
// ------------------------------------------------------------- global keys
function globalKeys() {
  if (INPUT.typing) return;
  if (INPUT.pressed('music')) SNDC.show(!SNDC.shown);
  const toggle = (name, arg) => { if (UI.screen && UI.screen.name === name) closeScreen(); else if (!G.cine && !G.choosing) openScreen(name, arg); };
  if (G.mode === 'play') {
    if (INPUT.pressed('pause')) { if (TOUCH.editing) return; if (UI.modal === 'dlg') closeDialogue(UI.dlgNpc); else if (UI.screen) backScreen(); else if (!G.cine && !G.choosing) openScreen('pause'); }
    if (UI.modal === 'dlg' || G.cine && !UI.screen) return;
    if (INPUT.pressed('map')) toggle('map'); if (INPUT.pressed('inventory')) toggle('inventory'); if (INPUT.pressed('journal')) toggle('journal'); if (INPUT.pressed('skills')) toggle('skills'); if (INPUT.pressed('lexikon') && !INPUT.typing) toggle('lexikon');
    if (INPUT.pressed('chat') && NET.connected()) openChat();
  } else if (INPUT.pressed('pause') && UI.screen && UI.screen.name !== 'menu') backScreen();
}
BUS.on('quality', k => { MENUCAM.warm = 0; });
BUS.on('quality', k => { resizePost && resizePost(); if (k === 'lights') initLightPool(); });
// ------------------------------------------------------------------- loop
// ------------------------------------------------------------ dev overlay
// Einschalten: in der Browser-Konsole  localStorage.tk_dev = 1  (ausschalten: localStorage.removeItem('tk_dev')), dann Seite neu laden.
const DEV = { on: false, el: null, ticks: 0, t0: 0, tps: 0, fr: 0, fps: 0, ms: 0, last: 0, dir: null, look: null };
try { DEV.on = !!localStorage.getItem('tk_dev'); } catch (e) { }
if (DEV.on) { DEV.el = $('dev'); DEV.dir = new THREE.Vector3(); DEV.look = new THREE.Vector3(); const f = $('fps'); if (f) f.style.display = 'none'; }
function devOverlay(now) {
  if (!DEV.on || !DEV.el) return;
  DEV.fr++;
  if (now - DEV.t0 < 250) return;
  const sec = (now - DEV.t0) / 1000; DEV.fps = DEV.fr / sec; DEV.tps = DEV.ticks / sec; DEV.fr = 0; DEV.ticks = 0; DEV.t0 = now; DEV.ms = G.rdt * 1000;
  const f = (v, n = 1) => (v === undefined || v === null || isNaN(v)) ? '-' : v.toFixed(n);
  const L = [];
  const ri = renderer.info, c = camera.position;
  L.push('FPS ' + f(DEV.fps, 0) + '  (' + f(DEV.ms) + ' ms)');
  L.push('TPS ' + f(DEV.tps, 0));
  L.push('Modus ' + G.mode + (G.paused ? ' (Pause)' : '') + '  Preset ' + SETTINGS.preset);
  L.push('Res ' + canvas.width + 'x' + canvas.height + '  Scale ' + f(Q.scale * DYNRES.k, 2));
  L.push('Draw calls ' + ri.render.calls + '  Tris ' + f(ri.render.triangles / 1e6, 2) + 'M');
  L.push('Geometrien ' + ri.memory.geometries + '  Texturen ' + ri.memory.textures);
  try { if (performance.memory) L.push('JS-Heap ' + f(performance.memory.usedJSHeapSize / 1048576, 0) + ' MB'); } catch (e) { }
  try { const A = AUDIO; L.push('Audio ' + (A.ctx ? A.ctx.state + '  ' + A.ctx.sampleRate + ' Hz  lat ' + f((A.ctx.baseLatency || 0) * 1000) + ' ms  mode ' + A.mode : 'aus')); } catch (e) { }
  try { L.push('Actors ' + (ACTORS.length !== undefined ? ACTORS.length : ACTORS.size)); } catch (e) { }
  L.push('Zeit ' + f(G.hour, 2) + ' h  Tag ' + (SAVE && SAVE.day));
  const P = PLAYER;
  if (P && P.pos) {
    L.push('Pos X ' + f(P.pos.x) + '  Y ' + f(P.pos.y) + '  Z ' + f(P.pos.z));
    try { L.push('Boden Y ' + f(hAt(P.pos.x, P.pos.z)) + '  Wasser Y ' + f(surfaceAt(P.pos.x, P.pos.z))); } catch (e) { }
    if (P.vel) L.push('Speed ' + f(Math.hypot(P.vel.x, P.vel.z), 2) + '  vY ' + f(P.vel.y, 2));
  }
  L.push('Kamera X ' + f(c.x) + '  Y ' + f(c.y) + '  Z ' + f(c.z));
  camera.getWorldDirection(DEV.dir); const d = DEV.dir;
  const ax = Math.abs(d.x) > Math.abs(d.y) && Math.abs(d.x) > Math.abs(d.z) ? (d.x > 0 ? '+X' : '-X') : Math.abs(d.y) > Math.abs(d.z) ? (d.y > 0 ? '+Y' : '-Y') : (d.z > 0 ? '+Z' : '-Z');
  L.push('Blick ' + f(d.x, 2) + ' ' + f(d.y, 2) + ' ' + f(d.z, 2) + '  Achse ' + ax);
  L.push('Yaw ' + f(((Math.atan2(d.x, -d.z) * 180 / Math.PI) + 360) % 360, 0) + '°  Pitch ' + f(Math.asin(d.y) * 180 / Math.PI, 0) + '°  FOV ' + f(camera.fov, 0));
  let hit = null;
  try { for (let t = 2; t < 600; t += t < 60 ? 1 : 4) { const x = c.x + d.x * t, y = c.y + d.y * t, z = c.z + d.z * t; if (y < hAt(x, z)) { hit = [x, y, z, t]; break; } } } catch (e) { }
  L.push(hit ? 'Ziel X ' + f(hit[0]) + '  Y ' + f(hit[1]) + '  Z ' + f(hit[2]) + '  (' + f(hit[3], 0) + ' m)' : 'Ziel -');
  DEV.el.textContent = L.join('\n');
}
// motion blur (optional, off by default): blurs along the screen-space shift caused by camera rotation
const MB = { pq: new THREE.Quaternion(), cq: new THREE.Quaternion(), v: new THREE.Vector3(), has: false };
function updateMotionBlur(rdt) {
  const u = POST.m.final.uniforms.uMB.value, k = Q.motionBlur | 0;
  if (!k || !(G.mode === 'play' || G.cine) || G.paused || rdt <= 0) { u.set(0, 0); MB.has = false; return; }
  MB.cq.copy(camera.quaternion);
  if (MB.has) {
    MB.v.set(0, 0, -1).applyQuaternion(MB.pq).applyQuaternion(MB.cq.clone().invert());
    if (MB.v.z < -.05) {
      const th = Math.tan(camera.fov * Math.PI / 360), x = MB.v.x / -MB.v.z / (th * camera.aspect) * .5, y = MB.v.y / -MB.v.z / th * .5, l = Math.hypot(x, y);
      if (l < .25) { const sc = k * .5 / (rdt * 60), m = l * sc; u.set(x * sc, y * sc); if (m > .06) u.multiplyScalar(.06 / m); } else u.set(0, 0);
    } else u.set(0, 0);
  }
  MB.pq.copy(MB.cq); MB.has = true;
}
let lastT = performance.now(), autosaveT = 0, focusWasWanted = false, skyChallengeT = 0;
function loop(now) {
  try { updateMenuBlur(); updateRenderLOD(G.rdt); } catch (e) { }
  schedule(loop);
  let rdt = (now - lastT) / 1000; if (Q.fps && Q.fps < 60) { PERF.acc += rdt; if (PERF.acc < 1 / Q.fps - .002) { lastT = now; return; } rdt = PERF.acc; PERF.acc = 0; }
  rdt = Math.min(.05, rdt) || .016; lastT = now; G.frame++; G.rdt = rdt; G.rtime += rdt;
  INPUT.update();
  const focusWanted = G.mode === 'play' && !G.cine && !G.paused && !UI.modal && INPUT.down('focus');
  // Einmalige Startanimation: kurz stärker, danach ein helleres Grau mit sichtbaren Gebäuden.
  // Solange Q gehalten wird, wird die Animation nicht neu gestartet.
  if (focusWanted && !focusWasWanted) G.focusIntroT = 0;
  if (focusWanted) {
    G.focusIntroT = Math.min(1, (G.focusIntroT || 0) + rdt);
    const intro = 1 - smoothstep(.12, 1, G.focusIntroT);
    const focusTarget = .62 + .38 * intro;
    G.focusBlend = damp(G.focusBlend || 0, focusTarget, 12, rdt);
  } else {
    G.focusIntroT = 0;
    G.focusBlend = clamp((G.focusBlend || 0) - rdt * 2, 0, 1);
  }
  focusWasWanted = focusWanted;
  cineSkipTick(rdt); globalKeys(); updateMenuPad(); updateDynRes(rdt); updateCursor();
  // time scale: hit-stop & slow motion
  let ts = 1; if (G.hitstop > 0) { G.hitstop -= rdt; ts = .06; } else if (G.slowmo > 0) { G.slowmo -= rdt; ts = G.slowmoScale || .35; if (G.slowmo <= 0) G.slowmoScale = .35; }
  ts *= lerp(1, .55, G.focusBlend || 0);
  if (G.paused || G.mode !== 'play' && G.mode !== 'creator' || G.choosing) ts = G.mode === 'menu' ? 1 : 0;
  const dt = rdt * ts; G.dt = dt; G.time += dt; GU.uTime.value = G.time;
  try {
    if (G.mode === 'play' && PLAYER) {
      if (dt > 0) { DEV.ticks++; const ph = G.hour; G.hour = (G.hour + dt * 24 / (SETTINGS.game.dayLen * 60)) % 24; if (G.hour < ph) SAVE.day++; SAVE.playTime += dt; skyChallengeT += dt; if (skyChallengeT >= 1) { if (window.SkyAchievement) window.SkyAchievement.addProgress(1, skyChallengeT); skyChallengeT = 0; } G.trackT = Math.max(0, (G.trackT || 0) - dt);
        PLAYER.update(dt); updateActors(dt); updatePopulation(dt); updateProjectiles(dt); updateFires(dt); updateSmokes(dt); updateShards(dt); updateWaits(dt); updateStoryStart(dt); updateEncounters(dt); SEA.update(dt); LIFE.update(dt); WUPD.update(dt); updateEmitterTTL(dt); }
      updateInteract(); updateDialogueInput(); updateBubbles(rdt); updateHUD(rdt); NET.update(rdt); updateCamera(dt, rdt);
      autosaveT += rdt; if (autosaveT > 180 && !G.cine && !UI.modal && PLAYER.alive && !ACTORS.some(a => a.kind === 'enemy' && a.aware && a.alive && a.dist(PLAYER) < 40)) { autosaveT = 0; saveGame(true); }
    } else if (G.mode === 'creator') { if (PLAYER && PLAYER.rig) { const P = PLAYER; P.vel.set(0, 0, 0); P.state = 'move'; P.spd = 0; P.t += rdt; if (CREATOR.spot) P.pos.copy(CREATOR.spot); P.useIK = false; P.distCam = 3; P.animate(rdt, RELAX); P.rig.root.position.copy(P.pos); } creatorCamera(rdt); }
    else if (G.mode === 'menu') { if (MENUBG.urls.length) { INPUT.endFrame(); return; } menuCamera(rdt); }
    // world
    camera.far = (G.inBuilding || G.underRoof) && !G.cine ? Math.min(Q.viewDist, 140) : Q.viewDist; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    updateTimeOfDay(G.mode === 'play' ? Math.max(dt, rdt * .2) : rdt); updateMacroShadow(); ARCH.glowU && (ARCH.glowU.value = smoothstep(.2, -.1, TOD.elev));
    updateTerrain(G.cine ? 8 : 4); updateVegetation(rdt);
    const focus = G.cine || !PLAYER ? camera.position : PLAYER.pos;
    if (PHYS.world) { updateVegColliders(focus.x, focus.z); if (dt > 0) PHYS.step(dt); }
    updateImpostorLighting(); updateGrass(GRASS_PUSH.filter(Boolean)); updateLeaves(rdt); updateWater(rdt); updateLightPool(rdt);
    for (const k in FX) if (FX[k] && FX[k].update) FX[k].update(dt > 0 ? dt : 0); updateDecals(dt); updateRain(rdt); updateBanners(dt);
    if (G.mode !== 'menu') { const pts = []; for (const a of ACTORS) if (a.spawned && a.alive && a.dist && Math.hypot(a.pos.x - focus.x, a.pos.z - focus.z) < 30) pts.push(a.pos); updateInteriors(G.cine ? camera.position : focus, pts); } else updateInteriors(camera.position, []);
    // shadows follow the camera
    const sd = Q.shadowDist, tex = sd * 2 / Q.shadowRes, f = camera.position;
    if (sun.shadow.mapSize.x !== Q.shadowRes) { sun.shadow.mapSize.set(Q.shadowRes, Q.shadowRes); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    Object.assign(sun.shadow.camera, { left: -sd, right: sd, top: sd, bottom: -sd, near: 1, far: 800 }); sun.shadow.camera.updateProjectionMatrix();
    sun.target.position.set(Math.round(f.x / tex) * tex, f.y, Math.round(f.z / tex) * tex); sun.position.copy(sun.target.position).addScaledVector(GU.uSunDir.value, 400);
    sun.castShadow = !!Q.shadows; renderer.shadowMap.enabled = !!Q.shadows; GU.uMacroFade.value.set(sd * .65, sd * .95);
    // post-processing state
    const U = POST.m.final.uniforms; const P = PLAYER;
    G.dmgFlash = Math.max(0, (G.dmgFlash || 0) - rdt * 2.2); G.flash = Math.max(0, (G.flash || 0) - rdt * 3);
    U.uExpo.value = TOD.exposure * lerp(1, 1.25 - .45 * TOD.night, G.indoor || 0) * (G.mode === 'menu' || G.mode === 'creator' ? .78 : 1) * (G.cine ? 1 + .6 * smoothstep(.15, .5, TOD.night) : 1); U.uDmg.value = G.dmgFlash; U.uFlash.value = G.flash;
    const low = P && G.mode === 'play' && P.alive ? smoothstep(.35, .1, P.hp / P.maxHp) * (.75 + .25 * Math.sin(G.rtime * 6)) : 0; U.uLowHP.value = low;
    U.uDesat.value = damp(U.uDesat.value, clamp((G.slowmo > 0 ? .35 : 0) + (G.focusBlend || 0) + low * .4 + (P && !P.alive ? .6 : 0), 0, 1), 6, rdt);
    U.uUnder.value = camera.position.y < surfaceAt(camera.position.x, camera.position.z) - .1 ? 1 : 0;
    if (!(P && P.aiming)) POST.focus = damp(POST.focus, Math.max(G.focusBlend || 0, G.trackT > 0 ? .55 : P && P.sneakFocus ? .6 : 0), 5, rdt);
    if (P && P.buff && P.buff.sake > 0) U.uCA.value = .004; else U.uCA.value = .0008;
    updateMotionBlur(rdt); renderReflection(); renderFrame(rdt);
  } catch (e) { if (!loop._err) { loop._err = true; console.error(e); showErr('Loop: ' + (e.stack || e.message)); setTimeout(() => loop._err = false, 3000); } }
  INPUT.endFrame(); { const ft = performance.now() - now; if (ft > 40) { (PERF.spikes = PERF.spikes || []).push([Math.round(G.rtime * 10) / 10, Math.round(ft), G.cine ? 'cine' : G.mode]); if (PERF.spikes.length > 200) PERF.spikes.shift(); } }
  devOverlay(now);
  PERF.frames++; if (now - PERF.last > 500) { G.fps = PERF.frames * 1000 / (now - PERF.last); PERF.frames = 0; PERF.last = now; const el = $('fps'); if (SETTINGS.game.fpsShow) el.textContent = G.fps.toFixed(0) + ' fps · ' + renderer.info.render.calls + ' dc · ' + (renderer.info.render.triangles / 1e6).toFixed(2) + 'M △'; else el.textContent = ''; }
}
// ------------------------------------------------------------------- debug
window.__T = { G, Q, camera, scene, renderer, LOC, SITES, hAt, PHYS, ACTORS, SAVE, STORY, MAIN, SIDE, CHARS, SETTINGS, NET, AUDIO, get P() { return PLAYER; },
  tp(x, z) { const P = PLAYER; P.teleport(x, groundHeightFast(x, z, hAt(x, z) + 5), z); prebuildAt(P.pos); },
  tpLoc(k) { const L = LOC[k]; this.tp(L.x + 10, L.z + 10); },
  mission(i) { SAVE.story.mainIdx = i; SAVE.story.started = false; SAVE.story.step = 0; if (STORY.main) { STORY.main.cx.cancelled = true; STORY.main.cx.cleanup(false); STORY.main = null; } updateStoryWorld(); },
  god() { PLAYER.immortal = !PLAYER.immortal; return PLAYER.immortal; }, INPUT, CINE, TOUCH, UI, POST,
  E(type, dx = 6, dz = 6) { const P = PLAYER; const e = new Enemy(type, P.pos.x + dx, P.pos.z + dz); e.spawn(); e.becomeAware(P); return e; },
  A(sp, dx = 5, dz = 5) { const P = PLAYER; return spawnAnimal(sp, P.pos.x + dx, P.pos.z + dz); },
  skip() { CINE.skip = true; }, loadInterior: b => loadInterior(b), unloadInterior: b => unloadInterior(b), CAM, NET, DECOR, ROADLEAF, SNDC, VOICES, RemotePlayer, propMesh, startContract, TURBO, SEA, LIFE, ITEM_USE, WORLD_SPOTS, selectHot, hotbar, setHandItem, boardBoat, addItem, intro() { return playIntro(); }, spikes() { return PERF.spikes; }, PERF, DYNRES, ARCH, BRIDGES, ROADS, VEG, WEAPONS, makeWeaponModel, SNDC,
  prof() { const T = {}; const t = (k, f) => { const a = performance.now(); f(); T[k] = +(performance.now() - a).toFixed(2); }; const dt = .016, P = PLAYER;
    t('player', () => P.update(dt)); t('actors', () => updateActors(dt)); t('pop', () => updatePopulation(dt)); t('tod', () => { updateTimeOfDay(dt); updateMacroShadow(); }); t('terrain', () => updateTerrain(4)); t('veg', () => updateVegetation(dt)); t('vegcol', () => updateVegColliders(P.pos.x, P.pos.z)); t('phys', () => PHYS.step(dt)); t('grass', () => updateGrass(GRASS_PUSH.filter(Boolean))); t('leaves', () => updateLeaves(dt)); t('water', () => updateWater(dt)); t('lights', () => updateLightPool(dt)); t('fx', () => { for (const k in FX) FX[k].update && FX[k].update(dt); }); t('interiors', () => updateInteriors(P.pos, [])); t('hud', () => updateHUD(dt)); t('interact', () => updateInteract()); t('cam', () => updateCamera(dt, dt)); t('refl', () => renderReflection()); t('render', () => renderFrame(dt)); T.calls = renderer.info.render.calls; T.tris = renderer.info.render.triangles; return T; }, climb(f) { return tryStartClimb(PLAYER, f); }, probe() { return probeClimb(PLAYER); },
  async autoplay(secs = 30) { const P = PLAYER; P.immortal = true; const t0 = performance.now(); const log = []; let last = '';
    while (performance.now() - t0 < secs * 1000) { await sleep(.45);
      if (UI.modal === 'dlg') closeDialogue(UI.dlgNpc); if (UI.screen && G.mode === 'play') closeScreen(); if (CINE.active) CINE.skip = true;
      const ch = document.querySelector('#choices button'); if (ch) ch.click();
      for (const e of ACTORS.slice()) if ((e.kind === 'enemy' || e.kind === 'animal') && e.alive && e.spawned && (e.mission || e.aware || e.mode === 'attack' || e.huntTarget) && e.dist(P) < 70 && e.team !== 'ally' && e.team !== 'civil' && !e.data.surrendered) { if (e.immortal) e.hp = 1; else killActor(e, P, { dir: V3(0, 0, 1) }); }
      const st = STORY.main; if (!st) { const sm = STORY.startMarker; if (P.mount) P.dismount(); if (sm) P.teleport(sm.pos.x, groundHeightFast(sm.pos.x, sm.pos.z, (sm.pos.y ?? hAt(sm.pos.x, sm.pos.z)) + 2), sm.pos.z); continue; }
      const mk = st.cx.marker; if (mk) { const p = mk.actor && mk.actor.alive ? mk.actor.pos : mk.pos; if (d2(p, P.pos) > 1.2) { const y = groundHeightFast(p.x, p.z, (p.y ?? hAt(p.x, p.z)) + 1.5); if (P.mount) P.mount.teleport(p.x, y, p.z); else P.teleport(p.x, y, p.z); } }
      for (const s of MISSION_SPOTS.slice()) if (d2(s, P.pos) < (s.r || 2.4) + 1.5) s.act(s);
      if (!P.mount && /Pferd/.test(st.cx.objText || '')) { const h = ACTORS.find(a => (a.kind === 'horse') && a.tame && a.alive && a.spawned && a.dist(P) < 40); if (h) P.mountOn(h); }
      const s = st.m.id + ':' + st.step + ' ' + (st.cx.objText || ''); if (s !== last) { last = s; log.push(s); } }
    return { log, done: SAVE.story.done.slice(), err: $('err').textContent.slice(-600) }; },
  quick(mi = 0, step = 0) { closeScreen(); setSave(newSave(0)); SETTINGS.char = Object.assign(DEFAULT_CHAR(), SETTINGS.char || {}); makePlayer(); SAVE.introDone = true; SAVE.story.mainIdx = mi; if (mi > 0 || step > 0) { SAVE.story.started = true; SAVE.story.step = step; } if (!SAVE.inv.weapons.includes('rusty_katana')) { SAVE.inv.weapons.push('rusty_katana'); SAVE.equip.w1 = 'rusty_katana'; SAVE.equip.cur = 'w1'; PLAYER.equipWeapon('w1'); } updateStoryWorld(); syncGarrisons(); enterPlay(); fadeTo(0, .3); return 'ok'; }, save() { return saveGame(); }, perf() { const t0 = performance.now(); updateActors(0.016); const t1 = performance.now(); renderFrame(0.016); const t2 = performance.now(); return { actors: +(t1 - t0).toFixed(1), render: +(t2 - t1).toFixed(1) }; } };
boot().catch(e => { showErr(e.stack || e); console.error(e); });
