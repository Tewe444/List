// =============================================================================
//  18 EVERYDAY LIFE: teahouses (order, sit, get served, eat & drink, spill),
//     mining with pickaxe & ore chunks, runaway farm animals, chopping wood,
//     pickpocketing, chō-han dice, village job boards, insects (VFX only)
// =============================================================================
const LIFE = { served: [], ore: [], chunks: [], herd: null, herdCool: 0, jobs: {}, bugs: null, seat: null };
const PLACE_NAME = { izakaya: 'Izakaya', teahouse: 'Teehaus (Chaya)', inn: 'Gasthaus (Ryokan)' };
const MENU = { teahouse: [['matcha', 8], ['dango', 10], ['onigiri', 6]], izakaya: [['sake', 14], ['soba', 18], ['onigiri', 6], ['matcha', 8]], inn: [['soba', 18], ['matcha', 8], ['sake', 14], ['onigiri', 6]] };
const SERVE_MODEL = { matcha: 'cup', tea: 'cup', sake: 'tokkuri', soba: 'bowl', dango: 'onigiri', onigiri: 'onigiri' };
LIFE.init = function () {
  // ---- teahouses, izakaya, inns: counter spot to order, chō-han in the izakaya
  for (const b of ARCH.buildings.filter(b => MENU[b.type])) {
    const p = b.local(0, -b.d * .1); p.y = b.fy;
    WORLD_SPOTS.push({ x: p.x, y: p.y, z: p.z, r: 2.6, text: 'Bestellen – ' + PLACE_NAME[b.type], act: () => orderFood(b) });
    if (b.type === 'izakaya' || b.type === 'inn') { const q = b.local(b.w * .3, b.d * .2); q.y = b.fy; WORLD_SPOTS.push({ x: q.x, y: q.y, z: q.z, r: 2.2, text: 'Chō-han spielen (Würfel)', act: () => choHan() }); }
  }
  // ---- ore veins around the mine
  const L = LOC.mine; const R = RNG(99);
  for (let i = 0; i < 40 && LIFE.ore.length < 14; i++) { const a = R() * TAU, d = 20 + R() * 55; const x = L.x + Math.cos(a) * d, z = L.z + 60 + Math.sin(a) * d; if (slopeAt(x, z) < .12 || waterDepthAt(x, z) > 0) continue; const m = propMesh('ore', { ore: R() < .2 ? 0x8ab8d8 : 0xc0a070 }); const y = hAt(x, z); m.position.set(x, y - .15, z); m.rotation.y = R() * TAU; m.scale.setScalar(.9 + R() * .5); scene.add(m); LIFE.ore.push({ m, x, y, z, hp: 3, star: R() < .15, back: 0 }); }
  const mp = V3(L.x + 8, 0, L.z + 72); mp.y = hAt(mp.x, mp.z);
  WORLD_SPOTS.push({ x: mp.x, y: mp.y, z: mp.z, r: 2.6, text: 'Bergleute: Erz in ihre Lore legen (je 15 Mon, Ehre)', cond: () => invCount('ore') > 0, act: () => { const n = invCount('ore'); addItem('ore', -n); SAVE.money += n * 15; addHonor(n, 'Den Bergleuten geholfen'); notify(n + ' Erz abgeliefert: +' + n * 15 + ' Mon', 'blue'); } });
  WORLD_SPOTS.push({ x: mp.x + 2, y: mp.y, z: mp.z, r: 2.2, text: 'Sterneneisen an den Aufseher des Mondes verkaufen (90 Mon, Schatten)', cond: () => invCount('starore') > 0, act: () => { const n = invCount('starore'); addItem('starore', -n); SAVE.money += n * 90; addHonor(-3 * n, 'Dem Feind Sterneneisen verkauft'); } });
  WORLD_SPOTS.push({ x: mp.x - 2, y: mp.y, z: mp.z + 2, r: 2.2, text: 'Werkzeughändler: Spitzhacke 150 Mon', act: () => toolShop([['pickaxe', 150]]) });
  // ---- farms: chopping wood
  for (const b of ARCH.buildings.filter(b => b.settle === 'farm' && b.type === 'minka').slice(0, 30)) { const p = b.local(b.w / 2 + 2.5, b.d / 2 + 1); p.y = hAt(p.x, p.z);
    WORLD_SPOTS.push({ x: p.x, y: p.y, z: p.z, r: 2.2, text: 'Holz hacken (Arbeit)', cond: () => SAVE.story.flags['wood' + b.id] !== SAVE.day, act: () => chopWood(b, p) }); }
  // ---- job boards in every settlement
  for (const k of Object.keys(LOC).filter(k => ['village', 'town', 'harbor', 'harbour', 'castle', 'fishing'].includes(LOC[k].kind) || ['shiohama', 'aoyama', 'umibe', 'seiryu'].includes(k))) { const L2 = LOC[k]; const p = freeBoard(L2); if (!p) continue;
    WORLD_SPOTS.push({ x: p.x, y: p.y, z: p.z, r: 2.4, text: 'Anschlagbrett: Aufträge in ' + L2.name, act: () => jobBoard(k, p) });
    const post = new THREE.Group(); const pole = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.2, .12), stdMat({ color: 0x4a3424, roughness: .9 })); pole.position.y = 1.1; const board = new THREE.Mesh(new THREE.BoxGeometry(1.4, .9, .06), stdMat({ color: 0x8a6a48, roughness: .9 })); board.position.y = 1.7; post.add(pole, board);
    for (let i = 0; i < 3; i++) { const paper = new THREE.Mesh(new THREE.PlaneGeometry(.32, .45), stdMat({ color: 0xf0e8d0, roughness: 1 })); paper.position.set(-.42 + i * .42, 1.7, .035); post.add(paper); } post.position.copy(p); scene.add(post); }
  // ---- pickpocketing: one dynamic spot that follows the best victim
  const PP = { t: null, get x() { return this.t ? this.t.pos.x : 1e9; }, get z() { return this.t ? this.t.pos.z : 1e9; }, get y() { return this.t ? this.t.pos.y : 0; }, r: 1.7, prio: 6, text: 'Taschendiebstahl (Schatten)',
    cond() { const P = PLAYER; this.t = null; if (!P.crouch || P.mount) return false; for (const a of ACTORS) { if (a.kind !== 'npc' || !a.alive || a.story || a.scripted || !a.spawned || a.robbed || a.robbedOnce || a.state === 'talking') continue; if (a.robbedOnce) continue; const d = a.dist(P); if (d > 1.6) continue; const behind = Math.abs(angDiff(a.yaw, Math.atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z))) > 1.9; if (behind) { this.t = a; return true; } } return false; },
    act() { pickpocket(this.t); } };
  WORLD_SPOTS.push(PP);
  // ---- insects
  initBugs();
};
function freeBoard(L) { for (let i = 0; i < 20; i++) { const a = i * 2.4, d = 6 + i; const x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d; if (occAt(x, z) < 2 && waterDepthAt(x, z) <= 0 && slopeAt(x, z) < .25) return V3(x, hAt(x, z), z); } return null; }
// ------------------------------------------------------------------ teahouse: order -> sit -> served -> eat/drink (with spilling physics)
async function orderFood(b) {
  const list = MENU[b.type]; const i = await showChoices(PLACE_NAME[b.type] + ' – Was darf es sein?', list.map(([k, p]) => ({ t: ITEMS[k].name + ' – ' + p + ' Mon' })).concat([{ t: 'Nichts, danke' }]));
  if (i < 0 || i >= list.length) return; const [k, price] = list[i]; if (SAVE.money < price) { notify('Nicht genug Mon.', 'red'); return; } SAVE.money -= price; SFX.coins && SFX.coins();
  if (!b.loaded && typeof loadInterior === 'function') loadInterior(b);
  const seats = (b.anchors.sit || []).concat(b.anchors.eat || []).filter(s => !s.stool || b.type === 'izakaya'); const P = PLAYER; const seat = seats.slice().sort((p, q) => p.distanceTo(P.pos) - q.distanceTo(P.pos))[0];
  if (!seat) { addItem(k, 1); notify('Zum Mitnehmen: ' + ITEMS[k].name, 'blue'); return; }
  notify('Setz dich – man bringt es dir gleich.', 'blue');
  const spot = { x: seat.x, y: seat.y, z: seat.z, r: 1.6, prio: 7, text: 'Hinsetzen', act: () => { WORLD_SPOTS.splice(WORLD_SPOTS.indexOf(spot), 1); sitAt(seat, seat.stool); serveTo(b, seat, k); } };
  WORLD_SPOTS.push(spot); setTimeout(() => { const j = WORLD_SPOTS.indexOf(spot); if (j >= 0) { WORLD_SPOTS.splice(j, 1); addItem(k, 1); notify(ITEMS[k].name + ' wurde dir eingepackt.'); } }, 90000);
}
function sitAt(seat, stool) { const P = PLAYER; P.teleport(seat.x, seat.y + .02, seat.z); P.yaw = seat.yaw ?? P.yaw; P.state = 'sit'; P.vel.set(0, 0, 0); P.forcePose = stool ? SIT_STOOL : SEIZA; LIFE.seat = seat; }
function serveTo(b, seat, k) {
  const from = b.local(0, -b.d * .3); from.y = b.fy; const server = makeStoryNPC({ name: 'Bedienung', label: b.type === 'izakaya' ? 'Schankmädchen' : 'Teehaus-Mädchen', sex: 'f', outfit: 'woman', seed: 300 + (b.id | 0), x: from.x, z: from.z, y: b.fy, colors: { top: '#8a2a3a', obi: '#e8c870' } });
  server.spawn(); server.talkable = false; server.carryArms = true; server.walkSpeed = 1.2;
  const tray = propMesh('tray'); const item = propMesh(SERVE_MODEL[k] || 'cup'); item.position.set(-.06, .02, 0); tray.add(item); if (k === 'matcha' || k === 'tea') { const liq = propMesh('liquid', { liquid: 0x7a9a3a }); liq.position.set(-.06, .085, 0); tray.add(liq); }
  if (server.rig) { server.rig.hand.r.add(tray); tray.position.set(-.18, .02, .12); tray.rotation.set(0, 0, 0); }
  const f = V3(Math.sin(seat.yaw || 0), 0, Math.cos(seat.yaw || 0)); const sd = V3(f.z, 0, -f.x);
  // stand BESIDE the guest (never inside the table), reached via the free middle aisle of the room
  const cand = [1, -1].map(sg => V3(seat.x, seat.y, seat.z).addScaledVector(f, -.1).addScaledVector(sd, .78 * sg)); const ctr = b.local(0, 0); const stand = cand.sort((p, q) => p.distanceTo(ctr) - q.distanceTo(ctr))[0];
  const rel = V3(seat.x - b.x, 0, seat.z - b.z).applyAxisAngle(V3(0, 1, 0), -b.rot); const aisle = b.local(0, rel.z); aisle.y = b.fy;
  server.where = { pos: aisle, b }; let t = 0, phase = -1;
  const job = { server, tick: dt => { t += dt; if (phase === -1) { if (Math.hypot(server.pos.x - aisle.x, server.pos.z - aisle.z) < .6 || t > 12) { phase = 0; t = 0; server.where = { pos: stand, b }; } return false; } const d = Math.hypot(server.pos.x - stand.x, server.pos.z - stand.z);
    if (phase === 0 && (d < .6 || t > 25)) { phase = 1; t = 0; server.carryArms = false; server.play('offer', 1.4); server.faceTo(seat.x, seat.z, 20, 1); }
    if (phase === 1 && t > 1) { phase = 2; t = 0; tray.parent && tray.parent.remove(tray); placeServed(seat, k); server.play('ojigi', 1.2); setTimeout(() => server.say && server.say('Bitte sehr. Lasst es Euch schmecken.'), 300); }
    if (phase === 2 && t > 2) { phase = 3; server.where = { pos: aisle, b }; }
    if (phase === 3 && Math.hypot(server.pos.x - aisle.x, server.pos.z - aisle.z) < .7) server.where = { pos: from, b };
    if (phase === 3 && (Math.hypot(server.pos.x - from.x, server.pos.z - from.z) < .8 || t > 30)) { server.destroy(); return true; } return false; } };
  LIFE.served.push(job);
}
function placeServed(seat, k) {
  const f = V3(Math.sin(seat.yaw || 0), 0, Math.cos(seat.yaw || 0)); const p = V3(seat.x, seat.y, seat.z).addScaledVector(f, .55);
  const tray = propMesh('tray'); tray.position.copy(p).setY(p.y + .02); tray.rotation.y = seat.yaw || 0; const trayProp = PHYS.addProp(tray, { type: 'box', hx: .18, hy: .02, hz: .14, off: { x: 0, y: .02, z: 0 } }, { density: 300, kind: 'tray' }); scene.add(tray);
  const m = propMesh(SERVE_MODEL[k] || 'cup'); m.position.copy(p).setY(p.y + .07); scene.add(m);
  const drink = !!ITEMS[k].drink; let liq = null;
  if (drink && SERVE_MODEL[k] === 'cup') { liq = propMesh('liquid', { liquid: k === 'sake' ? 0xe8e4d0 : 0x7a9a3a }); liq.position.set(0, .07, 0); m.add(liq); }
  const pr = PHYS.addProp(m, SERVE_MODEL[k] === 'bowl' ? { type: 'cyl', hh: .03, r: .07, off: { x: 0, y: .03, z: 0 } } : SERVE_MODEL[k] === 'tokkuri' ? { type: 'cyl', hh: .09, r: .045, off: { x: 0, y: .09, z: 0 } } : { type: 'cyl', hh: .04, r: .038, off: { x: 0, y: .04, z: 0 } }, { density: 500, kind: 'cup', breakable: true, breakForce: 2600, sound: 'ceramic' });
  const S = { k, mesh: m, prop: pr, trayProp, liq, full: true, drink }; LIFE.served.push({ tick: dt => tickServed(S, dt) });
  S.spot = { get x() { return m.position.x; }, get y() { return m.position.y; }, get z() { return m.position.z; }, r: 1.4, prio: 7, get text() { return (S.drink ? 'Trinken' : 'Essen') + ': ' + ITEMS[S.k].name + (S.full ? '' : ' (leer)'); }, cond: () => !pr.broken && !pr.removed, act: () => consumeServed(S) };
  WORLD_SPOTS.push(S.spot);
}
const _upv = V3();
function tickServed(S, dt) {
  if (S.prop.broken || S.prop.removed || !S.mesh.parent) { const i = WORLD_SPOTS.indexOf(S.spot); if (i >= 0) WORLD_SPOTS.splice(i, 1); if (S.full && S.drink) spill(S, 18); return true; }
  // tipped over -> it spills (drinks run out, food falls out)
  _upv.set(0, 1, 0).applyQuaternion(S.mesh.quaternion); if (S.full && _upv.y < .45) { spill(S, 14); }
  if (S.liq) S.liq.visible = S.full;
  if (S.done || Math.hypot(S.mesh.position.x - PLAYER.pos.x, S.mesh.position.z - PLAYER.pos.z) > 60) { const i = WORLD_SPOTS.indexOf(S.spot); if (i >= 0) WORLD_SPOTS.splice(i, 1); if (!S.prop.removed) PHYS.removeProp(S.prop); scene.remove(S.mesh); if (S.trayProp && !S.trayProp.removed) { PHYS.removeProp(S.trayProp); scene.remove(S.trayProp.mesh); } return true; }
  return false;
}
function spill(S, n) { S.full = false; const p = S.mesh.position; const col = S.k === 'sake' ? [.9, .88, .8] : S.drink ? [.45, .6, .25] : [.95, .93, .88]; for (let i = 0; i < n; i++) FX.water && FX.water.emit(p.x, p.y + .05, p.z, rr(-.6, .6), rr(.3, 1.2), rr(-.6, .6), rr(.4, .8), rr(.02, .04), col[0], col[1], col[2], .85, 12, .3, .1, 8); SFX.splash && SFX.splash(.15); notify(S.drink ? 'Verschüttet!' : 'Runtergefallen!'); }
function consumeServed(S) {
  const P = PLAYER; if (!S.full) { notify('Da ist nichts mehr drin.'); return; } S.full = false; const I = ITEMS[S.k];
  // take it in the hand, eat / drink, put it back empty
  PHYS.removeProp(S.prop); S.mesh.parent && S.mesh.parent.remove(S.mesh); P.rig.hand.r.add(S.mesh); S.mesh.position.set(0, .02, .03); S.mesh.rotation.set(0, 0, 0); S.mesh.quaternion.identity();
  const keepSit = P.state === 'sit'; const fp = P.forcePose; P.forcePose = null; if (keepSit) P.seatPose = fp; P.state = 'emote'; P.play(S.drink ? 'drinkCup' : 'eatBowl', 1);
  setTimeout(() => { P.hp = Math.min(P.maxHp, P.hp + (I.heal || 0)); if (S.k === 'sake') { P.buff = P.buff || {}; P.buff.sake = 30; } notify(I.name + (I.heal ? ': +' + I.heal + ' Leben' : ''), 'blue'); if (S.liq) S.liq.visible = false;
    S.mesh.parent && S.mesh.parent.remove(S.mesh); S.done = true; P.seatPose = null; if (keepSit) { P.state = 'sit'; P.forcePose = fp; } else P.state = 'move'; }, S.drink ? 3200 : 2800);
}
// ------------------------------------------------------------------ chō-han (even / odd dice)
async function choHan() {
  const b = await showChoices('Chō-han: Zwei Würfel unter dem Becher. Einsatz?', [{ t: '10 Mon' }, { t: '50 Mon' }, { t: 'Lieber nicht' }]); const bet = [10, 50][b]; if (!bet) return; if (SAVE.money < bet) { notify('Nicht genug Mon.', 'red'); return; }
  const g = await showChoices('Der Becher fällt. Gerade oder ungerade?', [{ t: 'Chō (gerade)' }, { t: 'Han (ungerade)' }]); const d1 = 1 + Math.floor(rand() * 6), d2 = 1 + Math.floor(rand() * 6); const even = (d1 + d2) % 2 === 0;
  const win = (g === 0) === even; SAVE.money += win ? bet : -bet; SFX.coins && SFX.coins(); notify('Würfel: ' + d1 + ' + ' + d2 + ' = ' + (d1 + d2) + (even ? ' (Chō)' : ' (Han)') + ' – ' + (win ? 'gewonnen: +' + bet : 'verloren: −' + bet) + ' Mon', win ? 'blue' : 'red'); addHonor(-.5);
}
// ------------------------------------------------------------------ mining
ITEM_USE.pickaxe = P => {
  if (P.mineT > 0) return; const f = V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); let best = null, bd = 2.6;
  for (const o of LIFE.ore) { if (o.hp <= 0) continue; const d = Math.hypot(o.x - (P.pos.x + f.x * .8), o.z - (P.pos.z + f.z * .8)); if (d < bd) { bd = d; best = o; } }
  P.play('mine', 1); P.mineT = 1.2; P.state = 'emote';
  setTimeout(() => { P.state === 'emote' && (P.state = 'move'); const hit = P.pos.clone().addScaledVector(f, 1).setY(P.pos.y + .4); sparks(hit, 14, [1, .8, .5]); SFX.anvil ? SFX.anvil(hit) : SFX.clang(.6); shake(.12); dust(hit, 4, .5);
    if (!best) { notify('Hier ist keine Erzader.'); return; } best.hp--; best.m.rotation.z = rr(-.05, .05); if (best.hp > 0) return;
    best.m.visible = false; best.back = 600; const n = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < n; i++) { const m = propMesh('chunk', { ore: best.star && i === 0 ? 0x8ab8d8 : 0xc0a070 }); m.position.set(best.x + rr(-.3, .3), best.y + .5, best.z + rr(-.3, .3)); scene.add(m); const pr = PHYS.addProp(m, { type: 'ball', r: .1 }, { density: 2600, sleep: false, kind: 'ore' }); PHYS.impulse(pr, V3(rr(-1, 1), rr(1.5, 3), rr(-1, 1)).multiplyScalar(2.5)); LIFE.chunks.push({ m, pr, star: best.star && i === 0, t: 0 }); } }, 760);
};
function updateMining(dt) {
  const P = PLAYER; if (P.mineT > 0) P.mineT -= dt;
  for (const o of LIFE.ore) if (o.back > 0) { o.back -= dt * (G.dt > 0 ? 1 : 0); if (o.back <= 0) { o.hp = 3; o.m.visible = true; } }
  LIFE.chunks = LIFE.chunks.filter(c => { c.t += dt; const p = c.m.position; if (c.t > .9 && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 1.3 && Math.abs(p.y - P.pos.y) < 1.6) { addItem(c.star ? 'starore' : 'ore', 1); notify('+1 ' + ITEMS[c.star ? 'starore' : 'ore'].name, 'blue'); SFX.coins && SFX.coins(); PHYS.removeProp(c.pr); scene.remove(c.m); return false; } if (c.t > 180) { PHYS.removeProp(c.pr); scene.remove(c.m); return false; } return true; });
}
// ------------------------------------------------------------------ chopping wood (log on the block, split halves fly apart)
async function chopWood(b, p) {
  const P = PLAYER; SAVE.story.flags['wood' + b.id] = SAVE.day; P.teleport(p.x, p.y, p.z); P.state = 'emote'; const axe = makeWeaponModel('ono'); P.holster(); if (P.weapon) P.weapon.visible = false; P.rig.hand.r.add(axe);
  const blockP = p.clone().add(V3(Math.sin(P.yaw) * .9, 0, Math.cos(P.yaw) * .9)); const block = new THREE.Mesh(new THREE.CylinderGeometry(.28, .3, .45, 10), stdMat({ color: 0x6a4a30, roughness: .9 })); block.position.copy(blockP).setY(blockP.y + .22); scene.add(block);
  for (let i = 0; i < 4; i++) { const log = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .42, 8), stdMat({ color: 0x8a6a44, roughness: .9 })); log.position.copy(blockP).setY(blockP.y + .66); scene.add(log);
    P.play('mine', .9); await sleep(.8); SFX.chop ? SFX.chop(blockP) : SFX.hit(.6); dust(log.position, 3, .4); scene.remove(log);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .42, 8, 1, false, 0, Math.PI), stdMat({ color: 0x8a6a44, roughness: .9 })); h.position.copy(blockP).setY(blockP.y + .66); h.position.x += s * .06; h.rotation.y = s > 0 ? 0 : Math.PI; scene.add(h); const pr = PHYS.addProp(h, { type: 'box', hx: .07, hy: .2, hz: .13 }, { density: 600, sleep: false, kind: 'log' }); PHYS.impulse(pr, V3(s * rr(.8, 1.6), 1.2, rr(-.4, .4))); setTimeout(() => { PHYS.removeProp(pr); scene.remove(h); }, 20000); }
    await sleep(.6); }
  axe.parent && axe.parent.remove(axe); scene.remove(block); if (P.weapon) P.weapon.visible = true; P.state = 'move';
  addItem('wood', 5); SAVE.money += 15; addHonor(1); notify('+5 Holz, +15 Mon – der Bauer bedankt sich.', 'blue');
}
// ------------------------------------------------------------------ runaway animals on farms
function updateHerd(dt) {
  const P = PLAYER; LIFE.herdCool -= dt;
  if (!LIFE.herd && LIFE.herdCool <= 0) { LIFE.herdCool = 40; const farm = ARCH.buildings.find(b => b.settle === 'farm' && (b.type === 'stable' || b.type === 'kura') && Math.hypot(b.x - P.pos.x, b.z - P.pos.z) < 70 && Math.hypot(b.x - P.pos.x, b.z - P.pos.z) > 20 && SAVE.story.flags['herd' + b.id] !== SAVE.day);
    if (farm && rand() < .6) { const pen = farm.local(0, farm.d / 2 + 4); pen.y = hAt(pen.x, pen.z); const sp = pick(['goat', 'goat', 'chicken', 'cow']); const list = [];
      for (let i = 0; i < 3; i++) { const a = rand() * TAU, d = rr(14, 24); const x = pen.x + Math.cos(a) * d, z = pen.z + Math.sin(a) * d; if (waterDepthAt(x, z) > 0) continue; const an = new Animal(sp, x, z, { mode: 'idle' }); an.keepSpawned = true; an.wild = false; an.spawn(); an.herd = true; list.push(an); }
      if (list.length) { LIFE.herd = { farm, pen, list, back: 0, sp }; notify('Ein Bauer ruft: „Meine ' + (sp === 'goat' ? 'Ziegen' : sp === 'cow' ? 'Kühe' : 'Hühner') + ' sind ausgebüxt! Treib sie zurück zum Stall!“', 'blue'); SAVE.story.flags['herd' + farm.id] = SAVE.day;
        LIFE.herd.spot = { get x() { const a = LIFE.herd && LIFE.herd.list.find(a => a.alive && !a.home && a.dist(PLAYER) < 2.2); return a ? a.pos.x : 1e9; }, get z() { const a = LIFE.herd && LIFE.herd.list.find(a => a.alive && !a.home && a.dist(PLAYER) < 2.2); return a ? a.pos.z : 1e9; }, r: 2.2, prio: 3, text: 'Tier heimlich wegführen und verkaufen (Schatten)', act: () => { const a = LIFE.herd.list.find(a => a.alive && !a.home && a.dist(PLAYER) < 2.4); if (!a) return; a.destroy(); a.stolen = true; SAVE.money += 40; addHonor(-4, 'Vieh gestohlen'); notify('+40 Mon vom Viehhändler. Niemand hat es gesehen … hoffentlich.'); } };
        WORLD_SPOTS.push(LIFE.herd.spot); } } }
  const H = LIFE.herd; if (!H) return;
  for (const a of H.list) { if (!a.alive || a.removed || a.home) continue; const dP = a.dist(P); const dPen = Math.hypot(a.pos.x - H.pen.x, a.pos.z - H.pen.z);
    if (dPen < 4.5) { a.home = true; H.back++; a.mode = 'idle'; a.goal = H.pen.clone(); a.goalSpeed = 1; SFX.animal && SFX.animal(a.species); notify('Zurück im Stall (' + H.back + '/' + H.list.length + ')'); continue; }
    if (dP < 7) { const ax = a.pos.x - P.pos.x, az = a.pos.z - P.pos.z, l = Math.hypot(ax, az) || 1; a.mode = 'flee'; a.modeT = 1.2; a.goal = V3(a.pos.x + ax / l * 5, 0, a.pos.z + az / l * 5); a.goalSpeed = dP < 3 ? (a.S.run || 4) : (a.S.walk || 1.5); } }
  const left = H.list.filter(a => a.alive && !a.removed && !a.home && !a.stolen); if (!left.length || Math.hypot(H.pen.x - P.pos.x, H.pen.z - P.pos.z) > 150) {
    if (H.back) { SAVE.money += 10 * H.back; addHonor(2 * H.back, 'Dem Bauern geholfen'); notify('Der Bauer verneigt sich: +' + 10 * H.back + ' Mon', 'blue'); }
    const i = WORLD_SPOTS.indexOf(H.spot); if (i >= 0) WORLD_SPOTS.splice(i, 1); setTimeout(() => { for (const a of H.list) if (!a.removed) a.destroy(); }, 30000); LIFE.herd = null; }
}
// ------------------------------------------------------------------ pickpocketing
function pickpocket(n) {
  if (!n || n.robbedOnce) return; n.robbedDay = SAVE.day; n.robbed = true; n.robbedOnce = true; const P = PLAYER; const seen = ACTORS.some(a => a !== n && a.alive && (a.kind === 'npc' || a.kind === 'enemy') && a.spawned && a.dist(P) < 9 && Math.abs(angDiff(a.yaw, Math.atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z))) < .9);
  P.play('pickup', 1.6);
  if (!seen && rand() < .8) { const m = 5 + Math.floor(rand() * 30); SAVE.money += m; addHonor(-2); notify('Gestohlen: ' + m + ' Mon', 'blue'); if (rand() < .3) { addItem(pick(['onigiri', 'dango', 'matcha']), 1); } }
  else { addHonor(-4, 'Beim Stehlen erwischt'); n.say && n.say('Dieb! Haltet den Dieb!'); n.fear = 1; for (const a of ACTORS) if (a.kind === 'enemy' && a.alive && a.T && a.T.team !== 'bandit' && a.dist(P) < 30) a.becomeAware && a.becomeAware(P); notify('Erwischt! Die Leute rufen nach den Wachen.', 'red'); }
}
// ------------------------------------------------------------------ village job boards (daily tasks)
const JOB_POOL = [
  { id: 'fish5', t: 'Sōbei braucht 5 Fische für den Markt', ok: () => fishCount() >= 5, pay: () => { takeFish(5); return [70, 3]; }, where: ['shiohama', 'umibe'] },
  { id: 'wood10', t: 'Der Badehausbesitzer braucht 10 Holz', ok: () => invCount('wood') >= 10, pay: () => { addItem('wood', -10); return [60, 2]; } },
  { id: 'ore4', t: 'Der Schmied kauft 4 Eisenerz', ok: () => invCount('ore') >= 4, pay: () => { addItem('ore', -4); return [90, 1]; } },
  { id: 'tai1', t: 'Für ein Hochzeitsfest wird eine Meerbrasse (Tai) gesucht', ok: () => invCount('tai') >= 1, pay: () => { addItem('tai', -1); return [80, 4]; } },
  { id: 'herb4', t: 'Die Heilerin braucht 4 Heilkräuter', ok: () => invCount('herb') >= 4, pay: () => { addItem('herb', -4); return [50, 3]; } },
  { id: 'hide3', t: 'Der Gerber kauft 3 Felle', ok: () => invCount('hide') >= 3, pay: () => { addItem('hide', -3); return [70, 1]; } },
];
const fishCount = () => ['aji', 'saba', 'tai', 'ayu', 'fish', 'fugu'].reduce((s, k) => s + invCount(k), 0);
function takeFish(n) { for (const k of ['aji', 'fish', 'saba', 'ayu', 'fugu', 'tai']) { const t = Math.min(n, invCount(k)); addItem(k, -t); n -= t; if (!n) break; } }
async function jobBoard(key) {
  const day = SAVE.day; const pool = JOB_POOL.filter(j => !j.where || j.where.includes(key)); const R = RNG(day * 31 + key.length * 7); const picks = []; while (picks.length < Math.min(3, pool.length)) { const j = pool[Math.floor(R() * pool.length)]; if (!picks.includes(j)) picks.push(j); }
  const opts = picks.map(j => ({ t: (SAVE.story.flags['job_' + key + j.id] === day ? '✓ ' : j.ok() ? '➤ ' : '· ') + j.t })).concat([{ t: 'Zurück' }]);
  const i = await showChoices('Anschlagbrett · Aufträge für heute', opts); const j = picks[i]; if (!j) return;
  if (SAVE.story.flags['job_' + key + j.id] === day) { notify('Schon erledigt – morgen gibt es neue Aufträge.'); return; }
  if (!j.ok()) { notify('Dafür fehlt dir noch etwas. Komm wieder, wenn du es hast.'); return; }
  const [m, h] = j.pay(); SAVE.money += m; addHonor(h, 'Auftrag erledigt'); SAVE.story.flags['job_' + key + j.id] = day; notify('Auftrag erledigt: +' + m + ' Mon', 'blue'); SFX.coins && SFX.coins(); updateWeaponHud();
}
// ------------------------------------------------------------------ insects (pure VFX: fireflies at night, dragonflies by day, flies near animals)
function initBugs() {
  const N = 90; const g = new THREE.BufferGeometry(); const pos = new Float32Array(N * 3), seed = new Float32Array(N * 4); for (let i = 0; i < N; i++) { seed[i * 4] = rand(); seed[i * 4 + 1] = rand(); seed[i * 4 + 2] = rand(); seed[i * 4 + 3] = rand(); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.NormalBlending, uniforms: { uT: { value: 0 }, uC: { value: V3() }, uNight: { value: 0 }, uR: { value: 26 } },
    vertexShader: `attribute vec4 seed; uniform float uT, uNight, uR; uniform vec3 uC; varying float vA; varying float vK; varying vec2 vDir;
      void main(){ float s = seed.x * 100.; vec3 p = uC + vec3((seed.x - .5) * 2., 0., (seed.y - .5) * 2.) * uR; float t = uT * (.4 + seed.z * .5) + s;
        p += vec3(sin(t * 1.3) * 1.6 + sin(t * 3.1) * .4, .5 + seed.w * 2.2 + sin(t * 2.0) * .35, cos(t * 1.1) * 1.6 + cos(t * 2.7) * .4);
        vK = step(.5, uNight); float blink = smoothstep(.3, 1., sin(uT * (1.5 + seed.z * 2.) + s));
        vA = mix(.75, blink, vK); vDir = normalize(vec2(cos(t * 1.1), -sin(t * 1.3)) + 1e-4);
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((vK > .5 ? 26. : 16.) / -mv.z, 1., 9.); }`,
    fragmentShader: `varying float vA; varying float vK; varying vec2 vDir; void main(){ vec2 c = gl_PointCoord - .5;
        if (vK > .5) { float d = length(c); float a = smoothstep(.5, .0, d) * vA; gl_FragColor = vec4(vec3(.75, 1., .35) * (1.5 + a), a); }
        else { vec2 r = vec2(dot(c, vDir), dot(c, vec2(-vDir.y, vDir.x))); float body = step(abs(r.y), .06) * step(abs(r.x), .45); float wing = step(abs(r.x), .07) * step(abs(r.y), .42) * .5; float a = max(body, wing) * vA; if (a < .05) discard; gl_FragColor = vec4(mix(vec3(.08, .1, .12), vec3(.2, .35, .5), wing), a); } }` });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts); LIFE.bugs = { pts, mat, c: V3(), t: 0 };
}
function updateBugs(dt) {
  const B = LIFE.bugs; if (!B) return; const P = PLAYER; const c = camera.position; B.t += dt; B.mat.uniforms.uT.value = B.t; B.mat.uniforms.uNight.value = TOD.night;
  if (B.c.distanceTo(c) > 18) { B.c.set(c.x, hAt(c.x, c.z), c.z); B.mat.uniforms.uC.value.copy(B.c); }
  // only where it makes sense: near water or grass, not in the rain, not out at sea
  const wet = WEATHER.cur.rain > .2; const nearWater = waterDepthAt(c.x + 12, c.z) > 0 || waterDepthAt(c.x - 12, c.z) > 0 || waterDepthAt(c.x, c.z + 12) > 0 || waterDepthAt(c.x, c.z - 12) > 0;
  B.pts.visible = !wet && !G.indoor && hAt(c.x, c.z) > .5 && (TOD.night > .5 ? nearWater || rand() < 1 : nearWater || (G.hour > 9 && G.hour < 17)) && c.y - B.c.y < 30;
  B.pts.geometry.setDrawRange(0, TOD.night > .5 ? 90 : 26);
}
// ------------------------------------------------------------------ per frame
LIFE.update = function (dt) {
  const P = PLAYER; if (!P) return; { const cur = LIFE.served; LIFE.served = []; const keep = cur.filter(j => !j.tick(dt)); LIFE.served = keep.concat(LIFE.served); } updateMining(dt); updateHerd(dt); updateBugs(dt);
  if (P.state === 'sit' && LIFE.seat && INPUT.move().mag > .4 && !G.cine && !UI.modal) { P.state = 'move'; P.forcePose = null; LIFE.seat = null; }
};
