// =============================================================================
//  14 UI CORE: HUD (bars, compass, minimap, tags, boss bar), notifications,
//              prompts, banners, hints, dialogue box, fades, death screen
// =============================================================================
const UI = { modal: null, screen: null, lastRegion: null, hpShown: 1, tagPool: [], notifs: [], dlgOpts: [], dlgSel: 0, regionT: 0 };
function setPrompt(html) { const p = $('prompt'); if (!html) { if (p.classList.contains('on')) p.classList.remove('on'); UI.promptHtml = null; return; } if (UI.promptHtml !== html) { p.innerHTML = html; UI.promptHtml = html; } p.classList.add('on'); }
function notify(text, kind = '') { const box = $('notifs'); const d = document.createElement('div'); d.className = 'notif ' + kind; d.innerHTML = text; box.appendChild(d); while (box.children.length > 5) box.firstChild.remove(); setTimeout(() => { d.style.transition = 'opacity .6s'; d.style.opacity = 0; setTimeout(() => d.remove(), 700); }, 4200); if (kind === 'red') SFX.uiBad(); else SFX.uiTick(); }
let _hintT = 0; function hint(text, sec = 9) { if (!SETTINGS.game.tutorial && !/Flosse|Patrouille|Banditen/.test(text)) return; const h = $('hint'); h.innerHTML = text; h.classList.add('on'); clearTimeout(_hintT); _hintT = setTimeout(() => h.classList.remove('on'), sec * 1000); }
let _banT = 0; function showBanner(a, b) { const el = $('banner'); $('banA').textContent = a || ''; $('banB').textContent = b || ''; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); clearTimeout(_banT); _banT = setTimeout(() => el.classList.remove('on'), 4200); SFX.banner(); }
// eyelids: 0 = closed, 1 = open (used when the hero is half conscious)
function eyes(open, sec = .35) { const t = document.querySelector('#lids .t'), b = document.querySelector('#lids .b'); if (!t) return; for (const e of [t, b]) e.style.transitionDuration = sec + 's'; const k = 130 * open; t.style.transform = 'translateY(' + (-k) + '%)'; b.style.transform = 'translateY(' + k + '%)'; }
let _eyeTok = 0; async function eyeSeq(list) { const tok = ++_eyeTok; for (const [wait, o] of list) { if (tok !== _eyeTok) return; eyes(o, Math.min(.6, Math.max(.15, wait * .5))); await sleep(wait); } }
// trying to keep the eyes open and failing: slow lift, flutter, heavy droop
function eyeStruggle(n = 3, max = .45) { const L = []; for (let i = 0; i < n; i++) { const m = max * (.7 + Math.random() * .5); L.push([rr(1.1, 1.8), 0], [.55, m * .6], [.25, m], [.18, m * .35], [.22, m * .8], [.16, m * .2], [.3, m * .55], [.9, 0]); } return L; }
// in-game confirmation dialog (browser confirm() is blocked in many embedded views and then always says "no")
function askConfirm(text, yes = 'Ja', no = 'Abbrechen') { return new Promise(res => { const ov = document.createElement('div'); ov.className = 'askOv'; const box = document.createElement('div'); box.className = 'panel askBox'; const p = document.createElement('p'); p.textContent = text; const by = document.createElement('button'); by.className = 'btn red'; by.textContent = yes; const bn = document.createElement('button'); bn.className = 'btn'; bn.textContent = no; const done = v => { ov.remove(); removeEventListener('keydown', key, true); res(v); }; const key = e => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(false); } else if (e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); done(true); } }; by.onclick = () => done(true); bn.onclick = () => done(false); box.append(p, h('div', { style: 'margin-top:12px' }, by, bn)); ov.appendChild(box); document.body.appendChild(ov); addEventListener('keydown', key, true); by.focus(); }); }
function blurView(px) { POST.hazeT = clamp(px / 7, 0, 1); }
function makeNet() { const pts = []; const L = 2.1, R = .5, z0 = .35; for (let i = 0; i <= 12; i++) { const z = z0 - i / 12 * L; for (let j = 0; j < 8; j++) { const a0 = Math.PI * (.15 + j / 8 * .7) + Math.PI, a1 = Math.PI * (.15 + (j + 1) / 8 * .7) + Math.PI; pts.push(Math.cos(a0) * R, .55 + Math.sin(a0) * R * .9, z, Math.cos(a1) * R, .55 + Math.sin(a1) * R * .9, z); } } for (let j = 0; j <= 8; j++) { const a = Math.PI * (.15 + j / 8 * .7) + Math.PI; for (let i = 0; i < 12; i++) pts.push(Math.cos(a) * R, .55 + Math.sin(a) * R * .9, z0 - i / 12 * L, Math.cos(a) * R, .55 + Math.sin(a) * R * .9, z0 - (i + 1) / 12 * L); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const net = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8a7a5a })); return net; }
function fadeTo(v, sec = 1) { return new Promise(r => { const f = $('fade'); f.style.transition = 'opacity ' + sec + 's'; f.style.opacity = v; setTimeout(r, sec * 1000 + 30); }); }
// --------------------------------------------------------------- death
function showDeath(text) { let d = $('death'); if (!d) { d = document.createElement('div'); d.id = 'death'; d.style.cssText = 'position:fixed;inset:0;z-index:58;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;opacity:0;transition:opacity 1.6s;background:radial-gradient(ellipse at center,rgba(60,0,0,.15),rgba(10,0,0,.75))'; d.innerHTML = '<div style="font-family:Shippori Mincho;font-weight:800;font-size:clamp(40px,7vw,90px);letter-spacing:.2em;color:#c8281c;text-shadow:0 0 30px #000">死</div><div id="deathT" style="margin-top:10px;font-size:20px;letter-spacing:.3em;text-shadow:0 2px 8px #000"></div><div style="margin-top:8px;font-size:12px;color:var(--dim);letter-spacing:.3em">DU ERWACHST AM LETZTEN RASTPUNKT</div>'; document.body.appendChild(d); } $('deathT').textContent = text; document.body.classList.add('dead'); requestAnimationFrame(() => d.style.opacity = 1); }
function hideDeath() { const d = $('death'); if (d) d.style.opacity = 0; document.body.classList.remove('dead'); }
// ------------------------------------------------------------- dialogue
function openDialogue(name, text, opts, npc) {
  UI.modal = 'dlg'; unlockPointer(); const box = $('dlg'); box.classList.remove('hidden'); $('dlgName').textContent = name; $('dlgText').textContent = text; UI.dlgNpc = npc;
  const o = $('dlgOpts'); o.innerHTML = ''; UI.dlgOpts = opts; UI.dlgSel = 0;
  opts.forEach(([label, fn, style], i) => { const b = document.createElement('button'); b.innerHTML = '<b>' + (i + 1) + '</b>' + label; if (style === 'gold') b.style.color = 'var(--gold2)'; if (style === 'red') b.style.color = 'var(--red2)'; b.onclick = () => { SFX.uiSelect(); fn(); }; o.appendChild(b); });
  markDlg(); if (npc && npc.rig) { npc.rig.talk = 1.2; SFX.voice(npc.spec.sex, text.length); if (SETTINGS.audio.tts) speak(text, npc.spec.sex === 'f' ? 1.25 : .85); }
}
function markDlg() { const bs = $('dlgOpts').children; for (let i = 0; i < bs.length; i++) bs[i].classList.toggle('focus', i === UI.dlgSel && INPUT.device === 'pad'); }
function hideDialogue(relock = true) { $('dlg').classList.add('hidden'); if (UI.modal === 'dlg') UI.modal = null; if (UI.dlgNpc && UI.dlgNpc.state === 'talking') UI.dlgNpc.state = 'idle'; UI.dlgNpc = null; if (relock && G.mode === 'play' && !G.cine && !IS_TOUCH) lockPointer(); }
function updateDialogueInput() {
  if (UI.modal !== 'dlg') return; const n = UI.dlgOpts.length;
  for (let i = 0; i < Math.min(9, n); i++) if (INPUT.keys['Digit' + (i + 1)] && !INPUT.prevKeys['Digit' + (i + 1)]) { SFX.uiSelect(); UI.dlgOpts[i][1](); return; }
  if (INPUT.pad) { const m = INPUT.move(); if (m.y < -.6 && !UI.dlgL) { UI.dlgSel = (UI.dlgSel + 1) % n; UI.dlgL = 1; markDlg(); } else if (m.y > .6 && !UI.dlgL) { UI.dlgSel = (UI.dlgSel + n - 1) % n; UI.dlgL = 1; markDlg(); } else if (Math.abs(m.y) < .3) UI.dlgL = 0; if (INPUT.padBtn[0] && !INPUT.prevPadBtn[0]) { UI.dlgOpts[UI.dlgSel][1](); return; } if (INPUT.padBtn[1] && !INPUT.prevPadBtn[1]) { closeDialogue(UI.dlgNpc); return; } }
  if (INPUT.keys.Escape && !INPUT.prevKeys.Escape) closeDialogue(UI.dlgNpc);
}
// --------------------------------------------------------- weapon hud
function updateWeaponHud() {
  const el = $('weaponHud'); if (!el || !SAVE.equip) return; const E = SAVE.equip; const slot = (k, id, key) => { const W = id ? WEAPONS[id] : null; const ammo = k === 'bow' ? invCount(E.arrowType === 'firearrows' && invCount('firearrows') ? 'firearrows' : 'arrows') : k === 'gun' ? invCount('bullets') : null; return '<div class="w' + (E.cur === k ? ' on' : '') + '"><small>' + key + '</small><b>' + (W ? W.name : '—') + '</b>' + (ammo !== null && W ? '<small>×' + ammo + '</small>' : '') + '</div>'; };
  const th = E.throw && ITEMS[E.throw] ? '<div class="w"><small>' + INPUT.glyph('throw') + '</small><b>' + ITEMS[E.throw].name + '</b><small>×' + invCount(E.throw) + '</small></div>' : '';
  el.innerHTML = slot('w1', E.w1, '1') + slot('w2', E.w2, '2') + slot('bow', E.bow, '3') + th;
}
// ------------------------------------------------------------- HUD
const _sv = V3();
function toScreenV(p) { _sv.copy(p).project(camera); return { x: (_sv.x * .5 + .5) * innerWidth, y: (-_sv.y * .5 + .5) * innerHeight, vis: _sv.z < 1 && _sv.z > -1 && Math.abs(_sv.x) < 1.1 && Math.abs(_sv.y) < 1.1 }; }
function updateHUD(dt) {
  const P = PLAYER; if (!P) return; UI.hudT = (UI.hudT || 0) + dt;
  document.body.classList.toggle('hudoff', !!(SETTINGS.game.hud === 0 || G.photo));
  // bars
  const hp = clamp(P.hp / P.maxHp, 0, 1); $('hpFill').style.width = (hp * 100).toFixed(1) + '%'; $('hpLag').style.width = (hp * 100).toFixed(1) + '%';
  const h = P.mount; const st = h && h.hst !== undefined ? h.hst / h.maxHst : P.st / P.maxSt; $('stFill').style.width = (clamp(st, 0, 1) * 100).toFixed(1) + '%'; $('stFill').style.filter = h ? 'hue-rotate(160deg)' : '';
  $('kiFill').style.width = clamp(P.ki, 0, 100) + '%';
  const rs = $('resolve'); const mr = P.maxResolve(); let dia = rs.querySelectorAll('i'); if (dia.length !== mr) { rs.querySelectorAll('i').forEach(i => i.remove()); for (let i = 0; i < mr; i++) rs.insertBefore(document.createElement('i'), $('lvlTxt')); dia = rs.querySelectorAll('i'); } dia.forEach((d, i) => d.classList.toggle('on', i < P.resolve));
  if (UI.hudT > .25) { UI.hudT = 0;
    $('lvlTxt').textContent = 'STUFE ' + SAVE.level + (SAVE.skillPts ? ' · ' + SAVE.skillPts + ' PUNKT' + (SAVE.skillPts > 1 ? 'E' : '') : '');
    $('moneyV').textContent = SAVE.money;
    const hh = Math.floor(G.hour), mm = Math.floor((G.hour % 1) * 60); const wi = { clear: TOD.night > .5 ? '☾' : '☀', cloudy: '☁', rain: '☂', storm: '⚡', mist: '〰' }[WEATHER.kind] || '☀'; $('clock').textContent = wi + ' ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ' · TAG ' + SAVE.day;
    $('honorMark').style.left = ((SAVE.honor + 100) / 2) + '%';
    regionCheck();
  }
  // boss bar
  const B = STORY.boss; const bb = $('bossBar'); if (B && B.alive && B.spawned && (B.aware || B.mode === 'combat') && B.dist(P) < 60) { bb.classList.add('on'); $('bossName').textContent = B.name; $('bossFill').style.width = (clamp(B.hp / B.maxHp, 0, 1) * 100) + '%'; $('bossPoise').style.width = (clamp(B.poise / B.maxPoise, 0, 1) * 100) + '%'; } else bb.classList.remove('on');
  updateCompass(); updateTags(dt); updateMinimap(dt);
  // lock mark
  const lm = $('lockMark'); if (CAM.lock && CAM.lock.alive && !G.cine) { const s = toScreenV(_v1.copy(CAM.lock.pos).setY(CAM.lock.pos.y + 1.2 * (CAM.lock.scale || 1))); lm.style.opacity = s.vis ? 1 : 0; lm.style.left = s.x + 'px'; lm.style.top = s.y + 'px'; } else lm.style.opacity = 0;
}
function regionCheck() {
  const P = PLAYER; const r = regionAt(P.pos.x, P.pos.z); if (r === UI.lastRegion) return; UI.lastRegion = r; if (!r) return;
  const L = LOC[r]; const first = !SAVE.world.discovered[r]; SAVE.world.discovered[r] = true;
  $('regA').textContent = first ? 'ENTDECKT' : (L.kind === 'poi' ? '' : L.sub || ''); $('regB').textContent = L.name; const el = $('region'); el.classList.add('on'); clearTimeout(UI.regionTO); UI.regionTO = setTimeout(() => el.classList.remove('on'), 3800);
  if (first) { addXP(25); SFX.discover(); } BUS.emit('region', r);
}
// ------------------------------------------------------------ compass
function updateCompass() {
  const c = $('compass'); if (!c) return; const W = c.clientWidth || 460; const cf = camForward(); const yaw = Math.atan2(cf.x, -cf.z); // bearing: 0 = north (-z), clockwise
  if (!UI.cmp) { UI.cmp = { dirs: [], mk: [] }; const names = [['N', 0], ['NO', 45], ['O', 90], ['SO', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]]; for (const [n, d] of names) { const s = document.createElement('span'); s.textContent = n; if (n.length > 1) s.className = 'minor'; c.appendChild(s); UI.cmp.dirs.push([s, d * Math.PI / 180]); } }
  const place = (el, ang) => { const d = angDiff(yaw, ang); const x = W / 2 + d / (Math.PI * .55) * W / 2; el.style.left = x + 'px'; el.style.display = Math.abs(d) < Math.PI * .6 ? '' : 'none'; };
  for (const [s, a] of UI.cmp.dirs) place(s, a);
  // markers
  const P = PLAYER; const list = markerList(); let i = 0;
  for (const m of list) { if (!SETTINGS.game.markers && m.kind !== 'main') continue; let el = UI.cmp.mk[i]; if (!el) { el = document.createElement('div'); c.appendChild(el); UI.cmp.mk[i] = el; } el.className = 'mk' + (m.kind === 'side' ? ' side' : ''); place(el, Math.atan2(m.pos.x - P.pos.x, -(m.pos.z - P.pos.z))); el.title = m.label; i++; }
  for (const a of ACTORS) { if (i > 30) break; if (a.kind !== 'enemy' || !a.alive || !a.spawned || !a.aware || a.dist(P) > 45) continue; let el = UI.cmp.mk[i]; if (!el) { el = document.createElement('div'); c.appendChild(el); UI.cmp.mk[i] = el; } el.className = 'en'; place(el, Math.atan2(a.pos.x - P.pos.x, -(a.pos.z - P.pos.z))); i++; }
  for (let k = i; k < UI.cmp.mk.length; k++) UI.cmp.mk[k].style.display = 'none';
}
// ---------------------------------------------------------------- tags
function updateTags(dt) {
  const box = $('tags'); const P = PLAYER; let used = 0; const pool = UI.tagPool;
  const get = () => { let t = pool[used]; if (!t) { t = document.createElement('div'); t.className = 'tag'; t.innerHTML = '<div class="gl"></div><div class="al"></div><div class="meter"><i></i></div><div class="nm"></div><div class="hp"><i></i></div><div class="po"><i></i></div>'; box.appendChild(t); pool.push(t); t._p = { gl: t.children[0], al: t.children[1], me: t.children[2], nm: t.children[3], hp: t.children[4], po: t.children[5] }; } used++; t.style.display = ''; return t; };
  if (!G.cine && SETTINGS.game.hud) for (const a of ACTORS) {
    if (!a.spawned || a === P || !a.alive || a.removed) continue; const d = a.dist(P); if (d > 34) continue;
    const isE = a.kind === 'enemy' && hostile(a, P); const isN = a.kind === 'npc' && d < 7; const isQ = a.kind === 'npc' && (a.story && STORY.npcTalk(a) || a.sideGiver) && d < 22; const isA = (a.kind === 'animal' || a.kind === 'horse') && (a.horseKey && a.horseKey === SAVE.horse || a.follow) && d < 12;
    if (!isE && !isN && !isQ && !isA && !(a.kind === 'enemy' && a.team === 'ally' && d < 10)) continue;
    const s = toScreenV(_v1.copy(a.pos).setY(a.pos.y + ((a.bodyH || 1.75) + .35) * (a.scale || 1))); if (!s.vis) continue;
    const t = get(); const p = t._p; t.style.left = s.x.toFixed(0) + 'px'; t.style.top = s.y.toFixed(0) + 'px';
    if (isE) { const alert = a.aware ? 1 : a.alert || 0; p.al.style.display = alert > .05 ? '' : 'none'; p.al.textContent = a.aware ? '!' : '?'; p.al.className = 'al' + (a.aware ? ' red' : ''); p.me.style.display = !a.aware && alert > .05 ? '' : 'none'; p.me.firstChild.style.width = (alert * 100) + '%';
      const dmg = a.hp < a.maxHp || a.aware; p.hp.style.display = dmg && d < 20 && a !== STORY.boss ? '' : 'none'; p.hp.firstChild.style.width = (a.hp / a.maxHp * 100) + '%'; p.po.style.display = p.hp.style.display; p.po.firstChild.style.width = (a.poise / a.maxPoise * 100) + '%';
      p.gl.className = a.glint > 0 ? 'glint' + (a.glintRed ? ' red' : '') : 'gl'; p.gl.style.display = a.glint > 0 ? '' : 'none'; p.nm.style.display = d < 9 ? '' : 'none'; p.nm.textContent = a.name; p.nm.className = 'nm'; }
    else { p.al.style.display = isQ && !isN ? '' : 'none'; p.al.textContent = '◆'; p.al.className = 'al'; p.al.style.fontSize = '14px'; p.al.style.color = 'var(--gold2)'; p.me.style.display = 'none'; p.hp.style.display = 'none'; p.po.style.display = 'none'; p.gl.style.display = 'none'; p.nm.style.display = isN || isA ? '' : 'none'; p.nm.textContent = a.name + (a.J && a.J.label && a.kind === 'npc' ? ' · ' + a.J.label : ''); p.nm.className = 'nm' + (isQ ? ' q' : ''); }
  }
  for (let i = used; i < pool.length; i++) pool[i].style.display = 'none';
}
// ------------------------------------------------------------- minimap
function updateMinimap(dt) {
  const cv = $('mini'); if (!cv || !MAPIMG || SETTINGS.game.hud < 1) return; UI.miniT = (UI.miniT || 0) + dt; if (UI.miniT < 1 / 20) return; UI.miniT = 0;
  const x = cv.getContext('2d'), S = cv.width, P = PLAYER; const range = P.mount ? 260 : 170; const k = MAPIMG.width / WORLD; const yaw = Math.atan2(camForward().x, camForward().z);
  x.save(); x.clearRect(0, 0, S, S); x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, TAU); x.clip(); x.fillStyle = '#1a2a36'; x.fillRect(0, 0, S, S);
  x.translate(S / 2, S / 2); x.rotate(Math.PI + yaw); const sc = S / (range * 2); x.scale(sc, sc);
  x.drawImage(MAPIMG, (P.pos.x + HALF) * k - range * k, (P.pos.z + HALF) * k - range * k, range * 2 * k, range * 2 * k, -range, -range, range * 2, range * 2);
  // roads
  x.strokeStyle = 'rgba(120,80,40,.85)'; x.lineWidth = 3.2; for (const R of ROADS) { if (!R._bb) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of R.pts) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } R._bb = [a, b, c, d]; } const bb = R._bb; if (bb[0] > P.pos.x + range || bb[1] < P.pos.x - range || bb[2] > P.pos.z + range || bb[3] < P.pos.z - range) continue; x.beginPath(); R.pts.forEach((q, i) => { const u = q[0] - P.pos.x, v = q[1] - P.pos.z; i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.stroke(); }
  // buildings
  x.fillStyle = 'rgba(40,30,24,.8)'; for (const b of nearbyBuildings(P.pos.x, P.pos.z, range)) { x.save(); x.translate(b.x - P.pos.x, b.z - P.pos.z); x.rotate(-b.rot); x.fillRect(-b.w / 2, -b.d / 2, b.w, b.d); x.restore(); }
  // actors
  for (const a of ACTORS) { if (!a.spawned || !a.alive || a === P) continue; const u = a.pos.x - P.pos.x, v = a.pos.z - P.pos.z; if (u * u + v * v > range * range) continue; let col = null, r = 3.2;
    if (a.kind === 'enemy' && hostile(a, P)) { col = a.aware ? '#ff3a2a' : a.alert > .3 ? '#ffc040' : 'rgba(255,90,70,.0)'; if (!a.aware && a.alert < .3 && !(G.trackT > 0)) continue; if (G.trackT > 0 && !a.aware) col = '#ff8070'; r = 4.2; }
    else if (a.kind === 'enemy' && a.team === 'ally') col = '#7ab0ff'; else if (a.kind === 'npc' && a.story) { col = '#f2d590'; r = 4; } else if (a.horseKey && a.horseKey === SAVE.horse) { col = '#c8ffc0'; r = 4.4; } else if (G.trackT > 0 && (a.kind === 'animal')) col = '#e0c8a0'; if (!col) continue; x.fillStyle = col; x.beginPath(); x.arc(u, v, r / sc * 1.4, 0, TAU); x.fill(); }
  // markers
  for (const m of markerList()) { let u = m.pos.x - P.pos.x, v = m.pos.z - P.pos.z; const L = Math.hypot(u, v); if (L > range * .9) { u *= range * .9 / L; v *= range * .9 / L; } x.save(); x.translate(u, v); x.rotate(-(Math.PI + yaw)); x.fillStyle = m.kind === 'side' ? '#eee' : '#f2c460'; const s2 = 7 / sc; x.beginPath(); x.moveTo(0, -s2); x.lineTo(s2, 0); x.lineTo(0, s2); x.lineTo(-s2, 0); x.closePath(); x.fill(); x.restore(); }
  if (UI.waypoint) { const u = UI.waypoint.x - P.pos.x, v = UI.waypoint.z - P.pos.z; x.strokeStyle = '#8fc3ff'; x.lineWidth = 2 / sc; x.beginPath(); x.arc(clamp(u, -range, range), clamp(v, -range, range), 6 / sc, 0, TAU); x.stroke(); }
  x.restore();
  // player arrow (fixed, pointing up = camera dir)
  x.save(); x.translate(S / 2, S / 2); x.rotate(-(P.yaw - yaw)); x.fillStyle = '#fff'; x.shadowColor = '#000'; x.shadowBlur = 6; x.beginPath(); x.moveTo(0, -13); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.fill(); x.restore();
  x.fillStyle = 'rgba(239,230,210,.85)'; x.font = 'bold 22px Shippori Mincho, serif'; x.textAlign = 'center'; x.fillText('N', S / 2 + Math.sin(-(Math.PI + yaw) + Math.PI) * (S / 2 - 18), S / 2 + Math.cos(yaw) * (S / 2 - 18) + 8);
}
