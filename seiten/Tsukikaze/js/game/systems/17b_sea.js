// =============================================================================
//  17b THE SEA: reefs (coral, kelp), fish schools, koi, sea turtles, crabs,
//      wrecks with treasure, diving & breath, fishing (rod / cast net / spear),
//      boats (buy / build / sail) and the giant squid that guards the edge
// =============================================================================
const SEA = { reef: null, fish: null, koi: null, turtles: [], crabs: [], wrecks: [], lastP: V3(1e9, 0, 1e9), boat: null, kraken: null, t: 0 };
const isSea = (x, z) => waterLevelAt(x, z) <= .6 && hAt(x, z) < .2;
const seaDepth = (x, z) => Math.max(0, waterLevelAt(x, z)) - hAt(x, z);
const seaHash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const FISH_SPECIES = { aji: { col: 0x9aa8b4, len: .32, w: 5 }, saba: { col: 0x3a6a7a, len: .4, w: 3 }, tai: { col: 0xd8604a, len: .45, w: 1 }, fugu: { col: 0xb8a060, len: .3, w: .6 } };
// ------------------------------------------------------------------ setup
SEA.init = function () { SEA.dbg = { isSea, seaDepth, refreshReef };
  const mk = (name, n, tint) => { const g = propMerged(name, tint); const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: name === 'kelp' ? THREE.DoubleSide : THREE.FrontSide }), n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; };
  const k = Math.max(.35, Q.lod || 1);
  SEA.reef = { a: mk('coral_a', Math.round(50 * k)), b: mk('coral_b', Math.round(110 * k)), kelp: mk('kelp', Math.round(260 * k)) };
  for (const m of [SEA.reef.a, SEA.reef.b]) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3);
  // fish schools (sea) and koi (fresh water near villages)
  const fg = propMerged('fish', { skin: 0xffffff, belly: 0xffffff }); const fm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .25 });
  SEA.fish = { mesh: new THREE.InstancedMesh(fg, fm, 150), list: [] }; SEA.fish.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(450), 3); SEA.fish.mesh.frustumCulled = false; scene.add(SEA.fish.mesh);
  SEA.koi = { mesh: new THREE.InstancedMesh(fg, fm, 40), list: [] }; SEA.koi.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(120), 3); SEA.koi.mesh.frustumCulled = false; scene.add(SEA.koi.mesh);
  // wrecks: a few on the shelf around the island, one hides a chest
  const R = RNG(4711); for (let i = 0; i < 900 && SEA.wrecks.length < 4; i++) { const a = R() * TAU, d = HALF * (.3 + R() * .62); const x = Math.sin(a) * d, z = Math.cos(a) * d; const h = hAt(x, z); if (!isSea(x, z) || h > -6 || h < -16) continue; if (SEA.wrecks.some(w => Math.hypot(w.x - x, w.z - z) < 300)) continue;
    const m = propMesh('wreck', { woodD: 0x3a3a2e, wood: 0x4a4636 }); m.position.set(x, h - .3, z); m.rotation.set(rr(-.15, .15, R), R() * TAU, rr(-.2, .2, R)); scene.add(m); const w = { x, z, y: h, mesh: m, chest: SEA.wrecks.length !== 1, id: 'wreck' + i }; SEA.wrecks.push(w);
    if (w.chest) WORLD_SPOTS.push({ x, y: h + .5, z, r: 3.5, text: 'Versunkene Truhe öffnen', cond: () => PLAYER.swimming && PLAYER.dive > 2 && !SAVE.story.flags[w.id], act: () => { SAVE.story.flags[w.id] = 1; const money = 120 + Math.floor(R() * 120); SAVE.money += money; addItem('pearl', 1 + Math.floor(R() * 3)); notify('Truhe: +' + money + ' Mon und Perlen', 'blue'); SFX.coins && SFX.coins(); addHonor(-1); } }); }
  // boat at the pier if owned; shipwright at Shiohama
  const sh = LOC.shiohama; const pier = (SITES.piers || []).slice().sort((p, q) => Math.hypot(p.x - sh.x, p.z - sh.z) - Math.hypot(q.x - sh.x, q.z - sh.z))[0];
  SEA.pier = pier && Math.hypot(pier.x - sh.x, pier.z - sh.z) < 260 ? { x: pier.x, z: pier.z, dir: pier.dir } : (() => { const b = beachSpot(); return { x: b.x + Math.sin(b.sea) * 12, z: b.z + Math.cos(b.sea) * 12, dir: b.sea }; })();
  // moor the boat at the nearest properly deep water, bow pointing out to sea
  { let best = null; for (let r = 0; r < 120 && !best; r += 3) for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; const x = SEA.pier.x + Math.sin(a) * r, z = SEA.pier.z + Math.cos(a) * r; if (seaDepth(x, z) > 1.6) { best = { x, z, a }; break; } }
    if (best) { let da = best.a, dd = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; const d = seaDepth(best.x + Math.sin(a) * 15, best.z + Math.cos(a) * 15); if (d > dd) { dd = d; da = a; } } SEA.moor = { x: best.x, z: best.z, dir: da }; } else SEA.moor = { x: SEA.pier.x, z: SEA.pier.z, dir: SEA.pier.dir }; }
  let yard = null; { const m = SEA.moor; for (let r = 4; r < 80 && !yard; r += 2) { const x = m.x - Math.sin(m.dir) * r, z = m.z - Math.cos(m.dir) * r; if (seaDepth(x, z) < -.2 && occAt(x, z) < 2) yard = V3(x, hAt(x, z), z); } yard = yard || V3(SEA.pier.x, hAt(SEA.pier.x, SEA.pier.z), SEA.pier.z); }
  WORLD_SPOTS.push({ x: yard.x, y: yard.y, z: yard.z, r: 2.6, text: 'Bootsbauer: Boot kaufen (450 Mon) / bauen (20 Holz, 4 Seile, 80 Mon)', cond: () => !SAVE.boat, act: () => boatShop() });
  WORLD_SPOTS.push({ x: yard.x, y: yard.y, z: yard.z, r: 2.6, text: 'Fischhändler: Fang verkaufen', cond: () => ['aji', 'saba', 'tai', 'fugu', 'tako', 'ayu', 'fish'].some(k => invCount(k) > 0), act: () => sellCatch() });
  SEA.yard = yard;
  // tools for sale at the yard
  WORLD_SPOTS.push({ x: yard.x + 2, y: yard.y, z: yard.z + 2, r: 2.2, text: 'Fischerbedarf: Angel 120 · Netz 160 · Speer 90 · Seil 12', act: () => toolShop([['rod', 120], ['castnet', 160], ['fishspear', 90], ['rope', 12]]) });
};
function toolShop(list) { const out = list.map(([k, p]) => ({ t: ITEMS[k].name + ' – ' + p + ' Mon' + (invCount(k) && ITEMS[k].tool ? ' (besitzt du)' : ''), v: k })).concat([{ t: 'Nichts', v: null }]); showChoices('Was darf es sein?', out.map(o => ({ t: o.t }))).then(i => { const o = out[i]; if (!o || !o.v) return; const p = list.find(l => l[0] === o.v)[1]; if (SAVE.money < p) { notify('Nicht genug Mon.', 'red'); return; } SAVE.money -= p; addItem(o.v, 1); notify('Gekauft: ' + ITEMS[o.v].name + ' – Taste ' + (hotbar().findIndex(s => s && s.item === o.v) + 1), 'blue'); updateWeaponHud(); }); }
function sellCatch() { let sum = 0; for (const k of ['aji', 'saba', 'tai', 'fugu', 'tako', 'ayu', 'fish']) { const n = invCount(k); if (!n) continue; sum += n * Math.round(ITEMS[k].price * .7); addItem(k, -n); } SAVE.money += sum; notify('Verkauft für ' + sum + ' Mon', 'blue'); SFX.coins && SFX.coins(); }
async function boatShop() {
  const i = await showChoices('Ein eigenes Boot?', [{ t: 'Kaufen – 450 Mon' }, { t: 'Selbst bauen – 20 Holz, 4 Hanfseile, 80 Mon' }, { t: 'Später' }]);
  if (i === 0) { if (SAVE.money < 450) { notify('Nicht genug Mon.', 'red'); return; } SAVE.money -= 450; }
  else if (i === 1) { if (invCount('wood') < 20 || invCount('rope') < 4 || SAVE.money < 80) { notify('Dir fehlt Material: ' + invCount('wood') + '/20 Holz, ' + invCount('rope') + '/4 Seile. (Holz gibt es beim Holzhacken, Seile beim Fischerbedarf.)', 'red'); return; } addItem('wood', -20); addItem('rope', -4); SAVE.money -= 80; await fadeTo(1, .6); G.hour = (G.hour + 6) % 24; await sleep(.6); fadeTo(0, .8); }
  else return;
  SAVE.boat = { x: SEA.moor.x, z: SEA.moor.z, yaw: SEA.moor.dir }; placeBoat(); notify('Dein Boot liegt am Steg. Mit ' + INPUT.glyph('interact') + ' einsteigen, W/S rudern, A/D lenken.', 'blue'); addHonor(1);
}
function placeBoat() {
  if (SEA.boat) scene.remove(SEA.boat.mesh); const m = propMesh('boat'); scene.add(m); const B = SAVE.boat;
  SEA.boat = { mesh: m, x: B.x, z: B.z, yaw: B.yaw, v: 0, vt: 0, sink: 0 };
  if (SEA.boatSpot) return; SEA.boatSpot = true;
  WORLD_SPOTS.push({ get x() { return SEA.boat ? SEA.boat.x : 1e9; }, get z() { return SEA.boat ? SEA.boat.z : 1e9; }, get y() { return PLAYER.pos.y; }, r: 3.2, text: 'Ins Boot steigen', prio: 5, cond: () => SEA.boat && !PLAYER.boat && !PLAYER.mount && SEA.boat.sink <= 0, act: () => boardBoat() });
}
// ------------------------------------------------------------------ streaming sea life around the player
function refreshReef(p) {
  const R = SEA.reef; let na = 0, nb = 0, nk = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3(), c = new THREE.Color(); const cols = [0xd8705e, 0xe8a24a, 0xc85a8a, 0x8a5ad8, 0xe8d0b0];
  const step = 7; const rad = 95;
  for (let gx = Math.floor((p.x - rad) / step); gx <= (p.x + rad) / step; gx++) for (let gz = Math.floor((p.z - rad) / step); gz <= (p.z + rad) / step; gz++) {
    const hsh = seaHash(gx, gz); if (hsh > .45) continue; const x = gx * step + seaHash(gz, gx) * step, z = gz * step + seaHash(gx + 7, gz) * step; if (!isSea(x, z)) continue; const h = hAt(x, z); if (h > -1.2 || h < -22) continue;
    q.setFromAxisAngle(_v1.set(0, 1, 0), hsh * 40); const sc = .7 + seaHash(gx * 3, gz) * 1.1; s.set(sc, sc, sc); m.compose(_v2.set(x, h - .05, z), q, s);
    if (hsh < .07 && na < R.a.instanceMatrix.count && h > -14) { R.a.setMatrixAt(na, m); c.set(cols[Math.floor(seaHash(gz, gx * 2) * 5)]); R.a.setColorAt(na++, c); }
    else if (hsh < .17 && nb < R.b.instanceMatrix.count && h > -16) { R.b.setMatrixAt(nb, m); c.set(cols[Math.floor(seaHash(gx, gz * 2) * 5)]).multiplyScalar(.8); R.b.setColorAt(nb++, c); }
    else if (nk < R.kelp.instanceMatrix.count) { s.set(sc, Math.min(-h * .85, 2.5 + sc * 2) / 3.6, sc); m.compose(_v2.set(x, h - .05, z), q, s); R.kelp.setMatrixAt(nk++, m); }
  }
  R.a.count = na; R.b.count = nb; R.kelp.count = nk; for (const M of [R.a, R.b, R.kelp]) { M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; }
  // fish schools: 3 schools around the player in open water
  const F = SEA.fish; F.list = []; for (let k = 0; k < 3; k++) { const a = k * 2.1 + seaHash(Math.floor(p.x / 50), Math.floor(p.z / 50)) * 6; const cx = p.x + Math.cos(a) * 30, cz = p.z + Math.sin(a) * 30; if (!isSea(cx, cz) || hAt(cx, cz) > -2.5) continue;
    const sp = pickW(FISH_SPECIES, seaHash(cx, cz)); const S = FISH_SPECIES[sp]; const school = { c: V3(cx, Math.max(hAt(cx, cz) + 1.2, -6 * seaHash(cz, cx) - 1.2), cz), a: seaHash(cx, k) * TAU, sp };
    for (let i = 0; i < 40; i++) F.list.push({ s: school, o: V3(rr(-3, 3), rr(-1, 1), rr(-3, 3)), ph: rand() * TAU, len: S.len * rr(.85, 1.15), col: S.col, sp, alive: true, p: V3(), yaw: 0 }); }
  // koi in still fresh water near the player
  const K = SEA.koi; K.list = []; for (let i = 0; i < 60 && K.list.length < 40; i++) { const x = p.x + rr(-60, 60), z = p.z + rr(-60, 60); const wl = waterLevelAt(x, z); if (wl <= .6 || wl - hAt(x, z) < .45) continue;
    const kc = [0xf07a2a, 0xf4f0e8, 0xe84a2a, 0x1a1a1a, 0xf0c040][i % 5]; for (let j = 0; j < 3 && K.list.length < 40; j++) K.list.push({ c: V3(x, wl - .25, z), o: V3(rr(-1.5, 1.5), 0, rr(-1.5, 1.5)), ph: rand() * TAU, len: rr(.35, .6), col: kc, p: V3(), yaw: 0, alive: true }); }
}
function pickW(tbl, r) { let t = 0; for (const k in tbl) t += tbl[k].w; let x = r * t; for (const k in tbl) { x -= tbl[k].w; if (x <= 0) return k; } return Object.keys(tbl)[0]; }
function updateFishSet(S, dt, fresh) {
  const P = PLAYER, M = S.mesh, m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = V3(), c = new THREE.Color(); let n = 0;
  for (const f of S.list) { if (!f.alive) continue; const C = fresh ? f.c : f.s.c; if (!fresh) { f.s.a += dt * .05; }
    f.ph += dt * (fresh ? .6 : 1.4); const r = fresh ? 1.6 : 4; const tx = C.x + Math.cos(f.ph * .3 + f.o.x) * r + f.o.x, tz = C.z + Math.sin(f.ph * .3 + f.o.z) * r + f.o.z; let ty = C.y + f.o.y + Math.sin(f.ph) * .2;
    const dP = P ? Math.hypot(f.p.x - P.pos.x, f.p.z - P.pos.z) : 99; let fx = 0, fz = 0; if (dP < 3.5 && P) { fx = (f.p.x - P.pos.x) / dP * 4; fz = (f.p.z - P.pos.z) / dP * 4; }
    const nx = damp(f.p.x || tx, tx + fx, 2, dt), nz = damp(f.p.z || tz, tz + fz, 2, dt); const yaw = Math.atan2(nx - f.p.x, nz - f.p.z); if (Math.hypot(nx - f.p.x, nz - f.p.z) > 1e-4) f.yaw = dampAngle(f.yaw, yaw, 6, dt);
    f.p.set(nx, Math.min(ty, surfaceAt(nx, nz) - .25), nz); q.setFromAxisAngle(_v1.set(0, 1, 0), f.yaw + Math.sin(f.ph * 7) * .15); sc.setScalar(f.len); m.compose(f.p, q, sc); M.setMatrixAt(n, m); c.set(f.col); M.setColorAt(n++, c); if (n >= M.instanceMatrix.count) break; }
  M.count = n; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
}
function updateCritters(dt) {
  const P = PLAYER; if (!P) return;
  // sea turtles drift through deeper water near the player
  while (SEA.turtles.length < 2) { const a = rand() * TAU; const x = P.pos.x + Math.cos(a) * 40, z = P.pos.z + Math.sin(a) * 40; if (!isSea(x, z) || hAt(x, z) > -4) { SEA.turtles.push({ dead: true }); break; } const m = propMesh('turtle', { shell: 0x5a4a2a, skin: 0x6a6a4a }); m.scale.setScalar(rr(.8, 1.2)); scene.add(m); SEA.turtles.push({ m, p: V3(x, hAt(x, z) + rr(1.5, 4), z), yaw: rand() * TAU, ph: rand() * 9 }); }
  SEA.turtles = SEA.turtles.filter(t => { if (t.dead) return false; t.ph += dt; t.yaw += Math.sin(t.ph * .2) * dt * .2; t.p.x += Math.sin(t.yaw) * dt * .7; t.p.z += Math.cos(t.yaw) * dt * .7; const fl = hAt(t.p.x, t.p.z); t.p.y = clamp(t.p.y, fl + .8, -1); t.m.position.copy(t.p); t.m.rotation.set(Math.sin(t.ph) * .08, t.yaw, Math.sin(t.ph * 1.3) * .05);
    if (Math.hypot(t.p.x - P.pos.x, t.p.z - P.pos.z) > 120 || !isSea(t.p.x, t.p.z)) { scene.remove(t.m); return false; } return true; });
  // crabs scuttle sideways on the beach and flee into the sea
  if (SEA.crabs.length < 5 && rand() < dt) { const a = rand() * TAU; const x = P.pos.x + Math.cos(a) * rr(8, 25), z = P.pos.z + Math.sin(a) * rr(8, 25); const h = hAt(x, z); if (h > .1 && h < 1.8 && isSea(x + 6, z) + isSea(x - 6, z) + isSea(x, z + 6) + isSea(x, z - 6) > 0 && surfaceType && surfaceType(V3(x, h, z)) === 'sand') { const m = propMesh('crab', { shell: [0xb84a2a, 0x8a5a3a][SEA.crabs.length % 2] }, false); scene.add(m); SEA.crabs.push({ m, p: V3(x, h, z), yaw: rand() * TAU, t: 0, run: 0 }); } }
  SEA.crabs = SEA.crabs.filter(c => { c.t += dt; const d = Math.hypot(c.p.x - P.pos.x, c.p.z - P.pos.z); if (d < 3) c.run = 1.5; const sp = c.run > 0 ? 2.2 : (Math.sin(c.t * .7) > .6 ? .5 : 0); c.run -= dt; const side = c.yaw + Math.PI / 2; c.p.x += Math.sin(side) * sp * dt; c.p.z += Math.cos(side) * sp * dt; c.p.y = hAt(c.p.x, c.p.z) + .02;
    c.m.position.copy(c.p); c.m.rotation.y = c.yaw; c.m.position.y += Math.abs(Math.sin(c.t * 20)) * .01 * sp; if (d > 60 || c.p.y < -.3) { scene.remove(c.m); return false; } return true; });
}
// ------------------------------------------------------------------ diving & breath
(() => { const PR = Player.prototype, _swim = PR.swim;
  PR.swim = function (dt, ctl) {
    const P = this; P.dive = P.dive || 0; const sl = surfaceAt(P.pos.x, P.pos.z), fl = hAt(P.pos.x, P.pos.z); const maxD = Math.max(0, sl - fl - 1.3);
    const down = ctl && INPUT.down('crouch'), up = ctl && INPUT.down('jump'); P.dive = clamp(P.dive + ((down ? 2.2 : 0) - (up ? 2.6 : 0) - (!down && !up && P.dive < .4 ? .8 : 0)) * dt, 0, maxD);
    _swim.call(this, dt, ctl);
    if (P.dive > 0) { const ty = sl - 1.2 - P.dive; const dy = (ty - P.pos.y) * Math.min(1, dt * 5); if (P.ch) { PHYS.moveChar(P.ch, 0, dy, 0); P.pos.copy(P.ch.pos); } else P.pos.y += dy; }
    // breath
    if (P.dive > .7) { P.breath = Math.max(0, P.breath - dt / (28 + (SAVE.stats.end || 0) * 3)); if (P.breath <= 0) { P.hp -= dt * 9; if (P.hp <= 0 && P.alive) killActor(P, P, { kind: 'drown' }); } }
    else P.breath = Math.min(1, P.breath + dt / 3);
    const el = $('breathBar'); if (el) { el.style.opacity = P.breath < .99 ? 1 : 0; el.firstElementChild.style.width = (P.breath * 100) + '%'; }
    if (ctl && P.dive > 0 && rand() < dt * 2) bubbles(P.rig ? P.rig.bones.head.getWorldPosition(V3()) : P.pos);
  };
  const _pose = swimPose; swimPose = function (ph, spd, t, out) { const p = _pose(ph, spd, t, out); const P = PLAYER; if (P && P.dive > .3 && INPUT.down('crouch')) { p.hips[0] += .6; p.head[0] -= .25; } else if (P && P.dive > .3 && INPUT.down('jump')) { p.hips[0] -= .5; p.head[0] += .3; } return p; };
})();
function bubbles(p) { for (let i = 0; i < 3; i++) FX.water && FX.water.emit(p.x + rr(-.1, .1), p.y + .1, p.z + rr(-.1, .1), rr(-.1, .1), rr(1, 1.8), rr(-.1, .1), rr(.6, 1.2), .05, .85, .92, .98, .55, -1, .3, .1, 8); }
// ------------------------------------------------------------------ fishing helpers
function waterAhead(P, maxD = 12) { const f = V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); for (let d = 2; d <= maxD; d += 1) { const x = P.pos.x + f.x * d, z = P.pos.z + f.z * d; if (seaDepth(x, z) > .7) return V3(x, surfaceAt(x, z), z); } return null; }
function catchFish(P, where, n = 1, show = true) {
  const fresh = !isSea(where.x, where.z); let got = []; for (let i = 0; i < n; i++) { const sp = fresh ? 'ayu' : pickW(FISH_SPECIES, rand()); got.push(sp); addItem(sp, 1); }
  const names = got.reduce((o, k) => { o[k] = (o[k] || 0) + 1; return o; }, {}); notify('Gefangen: ' + Object.entries(names).map(([k, v]) => ITEMS[k].name + (v > 1 ? ' ×' + v : '')).join(', '), 'blue');
  SAVE.stats.fish = (SAVE.stats.fish || 0) + n; BUS.emit('fish', got); updateWeaponHud();
  if (show && P.rig) { const m = propMesh('fish', { skin: FISH_SPECIES[got[0]] ? FISH_SPECIES[got[0]].col : 0x8a9a6a }); m.scale.setScalar(.4); P.rig.hand.l.add(m); m.rotation.set(0, Math.PI / 2, 0); setTimeout(() => m.parent && m.parent.remove(m), 1800); }
}
const FISHING = { bob: null, line: null };
ITEM_USE.rod = P => {
  if (P.fishing) { // reel in
    const F = P.fishing; P.play('rodReel', 1.2); P.forcePose = null; if (F.phase === 'bite') catchFish(P, F.at, 1); else notify(F.phase === 'wait' ? 'Zu früh eingeholt.' : 'Entwischt …'); endFishing(P); return; }
  const at = waterAhead(P, 14); if (!at) { notify('Hier ist kein Wasser zum Angeln.'); return; }
  P.play('rodCast', 1); P.fishing = { phase: 'cast', t: 0, at, wait: rr(3, 9) }; SFX.whoosh && SFX.whoosh();
};
function endFishing(P) { P.fishing = null; P.forcePose = null; if (FISHING.bob) { scene.remove(FISHING.bob); FISHING.bob = null; } if (FISHING.line) { scene.remove(FISHING.line); FISHING.line = null; } }
function updateFishing(P, dt) {
  const F = P.fishing; if (!F) return; F.t += dt;
  if (INPUT.move().mag > .3 && !P.boat || P.handItem !== 'rod' || P.swimming) { endFishing(P); return; }
  if (F.phase === 'cast' && F.t > .85) { F.phase = 'wait'; F.t = 0; const b = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), stdMat({ color: 0xd83a2a, roughness: .5 })); scene.add(b); FISHING.bob = b; splash(F.at, 6, .4); SFX.splash && SFX.splash(.3);
    FISHING.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(), V3()]), new THREE.LineBasicMaterial({ color: 0xe8e0d0, transparent: true, opacity: .6 })); scene.add(FISHING.line); }
  if (F.phase !== 'cast') { P.forcePose = POSES.rodHold;
    const bob = FISHING.bob; const sl = surfaceAt(F.at.x, F.at.z); let dip = 0;
    if (F.phase === 'wait' && F.t > F.wait) { F.phase = 'bite'; F.t = 0; SFX.splash && SFX.splash(.5); splash(F.at, 10, .6); notify('Biss! Jetzt klicken!', 'blue'); INPUT.rumble && INPUT.rumble(.5, 200); }
    if (F.phase === 'bite') { dip = .18 + Math.sin(F.t * 30) * .06; if (F.t > 1.4) { F.phase = 'wait'; F.t = 0; F.wait = rr(3, 8); notify('Der Fisch hat den Köder genommen …'); } }
    if (bob) { bob.position.set(F.at.x, sl - dip + Math.sin(G.time * 2) * .02, F.at.z); const tip = P.handModel ? P.handModel.localToWorld(V3(0, 1.85, -.25)) : P.pos.clone().setY(P.pos.y + 2); const pa = FISHING.line.geometry.attributes.position; pa.setXYZ(0, tip.x, tip.y, tip.z); pa.setXYZ(1, bob.position.x, bob.position.y, bob.position.z); pa.needsUpdate = true; } }
}
// cast net: throw, let it sink, haul it in hand over hand
ITEM_USE.netfold = P => {
  if (P.netting) return; const at = waterAhead(P, 8); if (!at) { notify('Wirf das Netz ins Wasser.'); return; }
  P.play('netCast', 1); P.netting = { t: 0, at, mesh: null };
};
function updateNet(P, dt) {
  const N = P.netting; if (!N) return; N.t += dt; const from = P.pos.clone().setY(P.pos.y + 1.4);
  if (N.t > 1.0 && !N.mesh) { N.mesh = propMesh('netopen', {}, false); scene.add(N.mesh); if (P.handModel) P.handModel.visible = false; SFX.whoosh && SFX.whoosh(); }
  if (N.mesh) { const k = clamp((N.t - 1.0) / .7, 0, 1); const sl = surfaceAt(N.at.x, N.at.z);
    if (N.t < 1.7) { N.mesh.position.copy(from).lerp(N.at, k); N.mesh.position.y += Math.sin(k * Math.PI) * 2.2; N.mesh.scale.setScalar(.3 + k * 2.4); }
    else if (N.t < 3.2) { N.mesh.position.set(N.at.x, sl - (N.t - 1.7) * .5, N.at.z); if (!N.spl) { N.spl = 1; splash(N.at, 30, 1.2); SFX.splash && SFX.splash(.6); } }
    else { if (!N.pull) { N.pull = 1; P.play('netPull', 1, { loop: true }); } const k2 = clamp((N.t - 3.2) / 2.4, 0, 1); N.mesh.position.lerpVectors(V3(N.at.x, sl - .7, N.at.z), from.clone().setY(sl), k2); N.mesh.scale.setScalar(2.7 * (1 - k2 * .85)); }
    if (N.t > 5.6) { scene.remove(N.mesh); if (P.handModel) P.handModel.visible = true; P.clip = null; const fishy = isSea(N.at.x, N.at.z) ? (P.boat ? 4 : 2.2) : 1.2; const n = Math.floor(rand() * fishy + (P.boat ? 1 : .4)); if (n > 0) catchFish(P, N.at, n); else notify('Das Netz ist leer.'); P.netting = null; } }
  if (INPUT.move().mag > .3 && !P.boat && N.t > 1.2) { if (N.mesh) scene.remove(N.mesh); if (P.handModel) P.handModel.visible = true; P.netting = null; P.clip = null; }
}
// spear: stab fish in shallow water or while diving
ITEM_USE.spear = P => {
  if (P.spearT > 0) return; P.play('spear', 1.1); P.spearT = 1.3;
  setTimeout(() => { const f = V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); const tip = P.pos.clone().addScaledVector(f, 1.7); tip.y = P.swimming ? P.pos.y + .6 : surfaceAt(tip.x, tip.z) - .3;
    if (seaDepth(tip.x, tip.z) < .25) { SFX.thud && SFX.thud(.4); return; } splash(tip.clone().setY(surfaceAt(tip.x, tip.z)), 8, .6);
    for (const S of [SEA.fish, SEA.koi]) for (const fi of S.list) { if (!fi.alive || fi.p.distanceTo(tip) > 1.4) continue; if (S === SEA.koi) { notify('Koi sind heilig – du lässt ihn schwimmen.'); addHonor(1); return; } fi.alive = false; addItem(fi.sp, 1); notify('Aufgespießt: ' + ITEMS[fi.sp].name, 'blue'); SAVE.stats.fish = (SAVE.stats.fish || 0) + 1; BUS.emit('fish', [fi.sp]); updateWeaponHud(); return; }
    if (P.swimming && P.dive > 1.5 && rand() < .25) { addItem('tako', 1); notify('Eine Krake versteckte sich zwischen den Steinen!', 'blue'); return; }
    if (rand() < .18) catchFish(P, tip, 1, false); }, 700);
};
// ------------------------------------------------------------------ boat
function boardBoat() { const P = PLAYER, B = SEA.boat; if (!B) return; P.boat = B; P.state = 'boat'; P.holster(); if (P.ch) PHYS.setCharEnabled(P.ch, false); SFX.mount && SFX.mount(.5); notify('W/S rudern · A/D lenken · ' + INPUT.glyph('interact') + ' an Land aussteigen · Angel/Netz funktionieren im Boot', 'blue'); }
function leaveBoat(P) { const B = P.boat; const f = V3(Math.sin(B.yaw), 0, Math.cos(B.yaw)), s = V3(f.z, 0, -f.x); let land = null;
  for (let r = 1.5; r < 9 && !land; r += .5) for (const d of [s, s.clone().negate(), f, f.clone().negate()]) { const x = B.x + d.x * r, z = B.z + d.z * r; if (seaDepth(x, z) < .4) { land = V3(x, hAt(x, z), z); break; } }
  if (!land && !(P.swimming = false)) { // jump into the water
    land = V3(B.x + s.x * 1.6, surfaceAt(B.x, B.z) - 1.3, B.z + s.z * 1.6); }
  P.boat = null; if (P.ch) PHYS.setCharEnabled(P.ch, true); P.teleport(land.x, land.y + .05, land.z); P.state = 'move'; P.forcePose = null; SAVE.boat = { x: B.x, z: B.z, yaw: B.yaw }; }
function boatUpdate(P, dt, ctl) {
  const B = P.boat; const mv = ctl ? INPUT.move() : { x: 0, y: 0 };
  if (ctl && INPUT.pressed('interact') && !P.fishing && !P.netting) { leaveBoat(P); return; }
  B.vt = mv.y * 4.2; B.v = damp(B.v, B.vt, 1.2, dt); B.yaw -= mv.x * dt * (.6 + Math.abs(B.v) * .12);
  const nx = B.x + Math.sin(B.yaw) * B.v * dt, nz = B.z + Math.cos(B.yaw) * B.v * dt; if (seaDepth(nx, nz) > .55) { B.x = nx; B.z = nz; } else { B.v *= -.2; if (Math.abs(B.vt) > 1) notify('Das Boot sitzt auf Grund.'); }
  // seat & rowing (yuloh sculling at the stern)
  const f = V3(Math.sin(B.yaw), 0, Math.cos(B.yaw)); const seat = V3(B.x, 0, B.z).addScaledVector(f, -1.9); seat.y = B.mesh.position.y + .42;
  P.pos.copy(seat); B.seat = seat; P.yaw = B.yaw; P.vel.set(0, 0, 0); if (P.ch) PHYS.teleportChar(P.ch, seat.x, seat.y, seat.z);
  if (!P.fishing && !P.netting && !P.clip) { const r = Math.abs(B.vt) > .1 ? (Math.sin(G.time * 3) * .5 + .5) : 0; const out = P._rowOut || (P._rowOut = copyPose(RELAX, pose({}))); mixPose(POSES.netPull1, POSES.netPull2, r, out); out.chest[1] = -.6; out.head[1] = .6; P.forcePose = out; }
  else if (!P.fishing) P.forcePose = null;
  if (Math.abs(B.v) > .5 && rand() < dt * 4) splash(V3(B.x, surfaceAt(B.x, B.z), B.z).addScaledVector(f, 2.6), 3, .5);
  P.spd = 0;
}
function updateBoatMesh(dt) {
  const B = SEA.boat; if (!B) return; const sl = surfaceAt(B.x, B.z); const fw = V3(Math.sin(B.yaw), 0, Math.cos(B.yaw));
  const sf = surfaceAt(B.x + fw.x * 2, B.z + fw.z * 2), sb = surfaceAt(B.x - fw.x * 2, B.z - fw.z * 2);
  B.mesh.position.set(B.x, sl - .22 - B.sink, B.z); B.mesh.rotation.set(Math.atan2(sb - sf, 4) + B.sink * .08, B.yaw, Math.sin(G.time * 1.1) * .03 + B.sink * .1, 'YXZ');
}
// ------------------------------------------------------------------ the giant squid (daiō-ika) at the edge of the world
function krakenZone(x, z) { return isSea(x, z) && (Math.hypot(x, z) > HALF * .84 || hAt(x, z) < -60); }
// one gigantic squid for everybody at the edge: local player and online companions (their boats are seen here too)
function krakenTargets(P) {
  const out = []; if ((P.boat || P.swimming) && krakenZone(P.pos.x, P.pos.z)) out.push({ me: true, p: P.boat ? V3(P.boat.x, 0, P.boat.z) : P.pos.clone() });
  if (NET.connected && NET.connected()) for (const r of NET.remotes.values()) { if (!r.alive || !r.kz) continue; const p = r.boatP ? V3(r.boatP[0], 0, r.boatP[2]) : r.pos.clone(); if (Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 400) out.push({ me: false, p, r }); }
  return out;
}
function updateKraken(P, dt) {
  const T = krakenTargets(P); const zone = T.length > 0; const meIn = T.some(t => t.me);
  let K = SEA.kraken;
  if (zone && !K) { K = SEA.kraken = { t: 0, arms: [], body: null, grab: false, n: 0 }; notify(meIn ? 'Das Meer wird still. Etwas Riesiges bewegt sich unter dir … Kehr um!' : 'Draußen auf dem Meer wird es still … etwas Riesiges erwacht.', 'red'); SFX.danger && SFX.danger(); if (meIn) shake(.2); }
  if (!K) return;
  // keep 5 arms per target – all belonging to the same colossal animal
  const want = Math.max(5, T.length * 5);
  while (K.arms.length < want) { const i = K.arms.length; const a = propMesh('tentacle', { skin: 0x7a2a3a, belly: 0xe8b0a0 }); a.userData.a = (i % 5) / 5 * TAU + rr(-.3, .3); a.userData.r = rr(5, 8); a.userData.k = Math.floor(i / 5); a.scale.setScalar(.01); scene.add(a); K.arms.push(a); }
  K.t += dt * (zone || K.grab ? 1 : -2); const rise = clamp(K.t / 6, 0, 1);
  const cen = V3(); for (const t of T) cen.add(t.p); if (T.length) cen.divideScalar(T.length); else if (K.cen) cen.copy(K.cen); K.cen = cen.clone();
  let spread = 0; for (const t of T) spread = Math.max(spread, t.p.distanceTo(cen));
  K.arms.forEach((a, i) => { const tg = T[a.userData.k] || T[0]; const c = tg ? tg.p : cen; if (!tg && !K.grab) { a.scale.setScalar(Math.max(.01, a.scale.x * .95)); return; }
    const hurt = a.userData.hurt > 0 ? (a.userData.hurt -= dt, 1) : 0; const ang = a.userData.a + Math.sin(G.time * .4 + i) * .2; const r = K.grab ? a.userData.r * (1 - clamp((K.t - 12) / 2, 0, .75)) : a.userData.r;
    a.position.set(c.x + Math.cos(ang) * r, -10 + rise * 8.5 - hurt * 3, c.z + Math.sin(ang) * r); a.scale.setScalar(Math.max(.01, rise) * (.7 + (i % 5) * .08) * (1 + spread / 60));
    a.rotation.set(Math.sin(G.time * .9 + i) * .35 - (K.grab ? .7 : 0) * Math.cos(ang), 0, Math.cos(G.time * .7 + i) * .35 + (K.grab ? .7 : 0) * Math.sin(ang)); });
  if (zone && K.t > 11 && !K.grab) { K.grab = true; notify(meIn ? 'Der Riesenkalmar! Er reißt dich in die Tiefe!' : 'Der Riesenkalmar packt die Boote da draußen!', 'red'); if (meIn) { SFX.scream && SFX.scream(); shake(.8); }
    if (!K.body) { K.body = propMesh('squid', { skin: 0x7a2a3a, white: 0xf0e8d8 }); K.body.position.set(cen.x + 10, -14, cen.z); scene.add(K.body); } }
  if (K.body) { K.body.scale.setScalar(1 + spread / 25); K.body.position.x = damp(K.body.position.x, cen.x + 8 + spread * .3, 1, dt); K.body.position.z = damp(K.body.position.z, cen.z, 1, dt); K.body.position.y = damp(K.body.position.y, -2.5, 1.5, dt); K.body.lookAt(cen.x, 2, cen.z); }
  if (K.grab) { if (P.boat && meIn) P.boat.sink += dt * .9; for (const t of T) if (t.r) t.r.boatSink = (t.r.boatSink || 0) + dt * .9; if (meIn && K.t > 14 && !K.done) { K.done = true; krakenTakes(P); } }
  if (K.t <= 0 || (K.done && !zone && K.t > 16)) { for (const a of K.arms) scene.remove(a); if (K.body) scene.remove(K.body); SEA.kraken = null; if (!K.done) notify('Die Stille weicht. Das Wesen sinkt zurück in die Tiefe.'); }
  if (K.grab && !zone) K.t = Math.min(K.t, 15) - dt * 3;
}
async function krakenTakes(P) {
  await fadeTo(1, 1.2); const K = SEA.kraken; if (K) { for (const a of K.arms) scene.remove(a); if (K.body) scene.remove(K.body); SEA.kraken = null; }
  if (P.boat) { P.boat = null; if (P.ch) PHYS.setCharEnabled(P.ch, true); } P.swimming = false; P.state = 'move'; P.forcePose = null;
  const b = beachSpot(); P.teleport(b.x, b.y + .1, b.z); P.hp = Math.max(1, P.maxHp * .3); P.breath = 1; P.dive = 0;
  if (SEA.boat) { SEA.boat.sink = 0; SEA.boat.x = SEA.moor.x; SEA.boat.z = SEA.moor.z; SEA.boat.yaw = SEA.moor.dir; SAVE.boat = { x: SEA.boat.x, z: SEA.boat.z, yaw: SEA.boat.yaw }; }
  G.hour = (G.hour + 8) % 24; await sleep(.8); fadeTo(0, 2);
  notify('Die Wellen spülten dich an den Strand. Dein Boot fanden die Fischer zerschunden am Steg. Fahr nie wieder so weit hinaus.', 'blue');
}
// ------------------------------------------------------------------ per frame
SEA.update = function (dt) {
  const P = PLAYER; if (!P || !SEA.reef) return; SEA.t += dt;
  if (SAVE.boat && !SEA.boat) placeBoat(); else if (!SAVE.boat && SEA.boat && !P.boat) { scene.remove(SEA.boat.mesh); SEA.boat = null; }
  if (P.pos.distanceTo(SEA.lastP) > 35) { SEA.lastP.copy(P.pos); refreshReef(P.pos); }
  const near = SEA.fish.list.length && SEA.fish.list[0].s.c.distanceTo(P.pos) < 120; SEA.fish.mesh.visible = near; if (near) updateFishSet(SEA.fish, dt, false);
  SEA.koi.mesh.visible = SEA.koi.list.length > 0; if (SEA.koi.list.length) updateFishSet(SEA.koi, dt, true);
  for (const m of Object.values(SEA.reef)) m.visible = isSea(P.pos.x, P.pos.z) || P.pos.y < 30;
  updateCritters(dt); updateFishing(P, dt); updateNet(P, dt); if (P.spearT > 0) P.spearT -= dt; updateBoatMesh(dt); updateKraken(P, dt);
};
(() => { const PR = Player.prototype, _upd = PR.update;
  PR.update = function (dt) { const P = this; if (P.boat) { const ctl = G.mode === 'play' && !G.cine && !UI.modal && !G.choosing && P.alive; if (ctl && P.handItem && INPUT.pressed('attack')) { delete INPUT.hit.Mouse0; INPUT.prevKeys.Mouse0 = true; const I = ITEMS[P.handItem]; if (I && I.tool && ITEM_USE[I.tool]) ITEM_USE[I.tool](P); } boatUpdate(P, dt, ctl); if (P.boat) { P.finish(dt); if (P.boat.seat) { P.pos.copy(P.boat.seat); P.onGround = true; P.vy = 0; if (P.rig) P.rig.root.position.copy(P.pos); } return; } } return _upd.call(this, dt); };
})();
