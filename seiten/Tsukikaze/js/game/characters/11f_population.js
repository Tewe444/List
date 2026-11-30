// =============================================================================
//  11f POPULATION: actor streaming (spawn/despawn/LOD), wildlife by biome,
//                  travellers on the roads, road ambushes & patrols,
//                  garrisons tied to the world state, short-lived lights
// =============================================================================
const POP = { t: 0, wildT: 3, encT: 90, groups: {}, frame: 0 };
JOBS.traveller = { label: 'Reisender Händler', outfit: 'merchant', work: 'travel' };
JOBS.pilgrim = { label: 'Pilger', outfit: 'monk', work: 'travel' };
JOBS.ronin = { label: 'Wandernder Rōnin', outfit: 'ronin', work: 'travel', weapon: 'katana' };
JOBS.porter = { label: 'Lastenträger', outfit: 'farmer', work: 'travel' };
function isCoast(x, z) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; if (hAt(x + Math.cos(a) * 40, z + Math.sin(a) * 40) < -1.5) return true; } return false; }
function biomeAt(x, z) {
  const h = hAt(x, z), wd = waterDepthAt(x, z); if (wd > .6 || h < -1) return 'water';
  const reg = regionAt(x, z);
  if (reg === 'swamp' || reg === 'ashihara') return 'swamp'; if (reg === 'takemori') return 'bamboo';
  if (SETTLE.includes(reg) || reg === 'crows' || reg === 'mine') return 'village';
  if (h < 8 && isCoast(x, z)) return 'coast'; if (h > 170) return 'mountain';
  if (forestAt(x, z) > .45 || reg === 'kuroimori') return 'forest';
  return 'fields';
}
// [species, min, max, weight, condition]
const WILD_TABLE = {
  forest: [['deer', 2, 4, 3], ['stag', 1, 1, 1], ['boar', 1, 2, 2], ['fox', 1, 1, 1.5], ['rabbit', 1, 2, 2], ['wolf', 3, 5, 1.6, () => TOD.night > .5 || regionAt(PLAYER.pos.x, PLAYER.pos.z) === 'kuroimori'], ['bear', 1, 1, .7, () => regionAt(PLAYER.pos.x, PLAYER.pos.z) === 'kuroimori' || PLAYER.pos.y > 80], ['crow', 3, 6, 1], ['monkey', 3, 5, .6, () => Math.hypot(PLAYER.pos.x - LOC.yumura.x, PLAYER.pos.z - LOC.yumura.z) < 600]],
  bamboo: [['rabbit', 1, 3, 2], ['fox', 1, 1, 1.5], ['boar', 1, 2, 1.5], ['deer', 2, 3, 1.5], ['crow', 3, 5, 1], ['monkey', 2, 4, .6]],
  fields: [['deer', 2, 5, 2], ['rabbit', 1, 3, 3], ['fox', 1, 1, 1.5], ['crow', 5, 9, 2.5], ['crane', 2, 4, 1], ['boar', 1, 1, .5], ['wolf', 3, 4, .8, () => TOD.night > .5]],
  swamp: [['heron', 1, 3, 3], ['crane', 2, 4, 2], ['boar', 1, 2, 1.5], ['crow', 4, 6, 1], ['wolf', 3, 4, 1.2], ['fox', 1, 1, .6]],
  mountain: [['goat', 2, 4, 2, null, { team: 'wild' }], ['monkey', 3, 5, 1.2], ['bear', 1, 1, 1], ['deer', 2, 3, 1], ['crow', 2, 4, .6]],
  coast: [['gull', 4, 8, 4], ['crow', 2, 4, 1], ['heron', 1, 1, .5]],
  village: [['crow', 3, 5, 1]],
  water: [['fish', 3, 7, 3]],
};
function pickWild(biome) {
  const T = (WILD_TABLE[biome] || []).filter(e => !e[4] || e[4]()); if (!T.length) return null;
  let s = 0; for (const e of T) s += e[3]; let r = rand() * s; for (const e of T) { r -= e[3]; if (r <= 0) return e; } return T[0];
}
let HERD_ID = 1;
function spawnWildGroup() {
  const P = PLAYER; const fwd = camForward();
  for (let tries = 0; tries < 6; tries++) {
    const ang = rand() * TAU, d = rr(75, 150); const x = P.pos.x + Math.cos(ang) * d, z = P.pos.z + Math.sin(ang) * d;
    if (Math.abs(x) > HALF - 60 || Math.abs(z) > HALF - 60) continue;
    const inView = (Math.cos(ang) * fwd.x + Math.sin(ang) * fwd.z) > .55 && d < 110; if (inView) continue;
    const biome = biomeAt(x, z); const e = pickWild(biome); if (!e) continue;
    const [sp, mn, mx, , , extra] = e; const n = Math.round(rr(mn, mx + .99) * Math.min(1.3, Q.animals)); const herd = 'h' + (HERD_ID++);
    const S = AN[sp]; let made = 0;
    for (let i = 0; i < n; i++) {
      const px = x + rr(-6, 6) * (S.cls === 'bird' ? .6 : 1), pz = z + rr(-6, 6) * (S.cls === 'bird' ? .6 : 1);
      if (S.cls === 'fish') { const wl = waterLevelAt(px, pz) > .01 ? waterLevelAt(px, pz) : 0; if (wl - hAt(px, pz) < .8) continue; if (Math.hypot(px - P.pos.x, pz - P.pos.z) > 80) continue; }
      else if (S.wade) { if (waterDepthAt(px, pz) > .4) continue; }
      else if (waterDepthAt(px, pz) > .02 || slopeAt(px, pz) > .55) continue;
      const a = new Animal(sp, px, pz, Object.assign({ herd: S.herd || sp === 'wolf' || sp === 'monkey' || sp === 'goat' ? herd : null, flock: S.cls === 'bird' ? herd : null, range: 30 }, extra || {}));
      a.wild = true; a.anchor.set(x, 0, z); made++;
    }
    if (made) return made;
  }
  return 0;
}
// ------------------------------------------------------------ travellers
const TRAVEL = [];
function roadLen(R) { if (R._len) return R._len; let L = 0; const c = [0]; for (let i = 1; i < R.pts.length; i++) { L += Math.hypot(R.pts[i][0] - R.pts[i - 1][0], R.pts[i][1] - R.pts[i - 1][1]); c.push(L); } R._cum = c; R._len = L; return L; }
function roadPoint(R, s, out = V3()) { const L = roadLen(R); s = clamp(s, 0, L); const c = R._cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++; const t = (s - c[i - 1]) / Math.max(1e-3, c[i] - c[i - 1]); const a = R.pts[i - 1], b = R.pts[i]; out.x = lerp(a[0], b[0], t); out.z = lerp(a[1], b[1], t); out.y = hAt(out.x, out.z); return out; }
function createTravellers() {
  const R = RNG(9191); const n = Math.round(14 * Q.npcDensity);
  const roads = ROADS.filter(r => roadLen(r) > 150); if (!roads.length) return;
  for (let i = 0; i < n; i++) {
    const road = roads[Math.floor(R() * roads.length)]; const job = R.pick(['traveller', 'traveller', 'pilgrim', 'ronin', 'porter']); const sex = job === 'traveller' && R() < .3 ? 'f' : 'm';
    const sp = randomHumanSpec(RNG(Math.floor(R() * 1e9)), { sex, outfit: sex === 'f' ? 'woman' : JOBS[job].outfit }); if (job === 'pilgrim' || job === 'traveller') if (!sp.pieces.includes('kasa')) sp.pieces.push('kasa');
    const s = R() * roadLen(road); const p = roadPoint(road, s);
    const nm = (sex === 'f' ? R.pick(NAMES_F) : R.pick(NAMES_M));
    const t = new NPC({ name: nm, job, spec: sp, x: p.x, z: p.z }); t.road = road; t.s = s; t.dir = R() < .5 ? 1 : -1; t.walkSpeed = job === 'ronin' ? 1.5 : 1.25; t.scripted = true; t.traveller = true; t.restT = 0;
    t.scriptUpdate = function (dt) { travelStep(this, dt); };
    TRAVEL.push(t);
  }
}
function travelStep(t, dt) {
  const L = roadLen(t.road);
  if (t.restT > 0) { t.restT -= dt; t.vel.multiplyScalar(.85); t.restPose = true; if (t.restT <= 0) { t.dir *= -1; t.restPose = false; } return; }
  if (!t.spawned) { t.s += t.dir * t.walkSpeed * dt; roadPoint(t.road, t.s, t.pos); }
  else { const ahead = roadPoint(t.road, t.s + t.dir * 3, _v3); const off = (t.id % 2 ? 1 : -1) * ((t.road.w || 4) * .25); const nx = -(ahead.z - t.pos.z), nz = ahead.x - t.pos.x; const nl = Math.hypot(nx, nz) || 1; t.steer(ahead.x + nx / nl * off, ahead.z + nz / nl * off, t.walkSpeed, dt, { arrive: .2 }); const cp = roadPoint(t.road, t.s, _v2); if (Math.hypot(cp.x - t.pos.x, cp.z - t.pos.z) < 3.5 || true) t.s += t.dir * Math.hypot(t.vel.x, t.vel.z) * dt; }
  if (t.s <= 0 || t.s >= L) { t.s = clamp(t.s, 0, L); t.restT = rr(20, 60); }
}
// --------------------------------------------------------------- garrisons
const GARRISONS = [];
function garrison(key, cond, make) { GARRISONS.push({ key, cond, make, actors: null }); }
function defineGarrisons() {
  // Iron Moon outposts
  (SITES.outposts || []).forEach((o, i) => garrison('outpost' + i, () => !SAVE.world.outposts[i], () => {
    const out = []; const g = 'op' + i; const n = Math.round(4 + Math.min(3, SAVE.level / 3));
    for (let k = 0; k < n; k++) { const a = k / n * TAU; const type = k === 0 ? 'samurai' : k === 1 ? 'moon_archer' : rand() < .3 ? 'gunner' : 'ashigaru'; out.push(new Enemy(type, o.x + Math.cos(a) * 6, o.z + Math.sin(a) * 6, { group: g, post: { x: o.x + Math.cos(a) * 6, z: o.z + Math.sin(a) * 6, yaw: a }, activity: k % 3 === 0 ? 'warm' : 'stand' })); }
    if (o.tower) { const tp = o.tower; out.push(new Enemy('moon_archer', tp.x, tp.z, { group: g, post: { x: tp.x, z: tp.z }, data: { tower: true } })); }
    for (const e of out) e.data.outpost = i; return out; }));
  // Red Crows camp (before Karasu falls)
  garrison('crows', () => !SAVE.story.flags.crowsCleared, () => {
    const C = LOC.crows; const out = []; const R = RNG(31);
    const types = ['bandit', 'bandit', 'bandit_spear', 'archer', 'bandit_tanto', 'bandit', 'archer', 'brute', 'bandit', 'bandit_spear', 'bandit', 'archer'];
    types.forEach((t, k) => { const a = k / types.length * TAU + R() * .3, r = R.range(6, 22); const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r; out.push(new Enemy(t, x, z, { group: 'crows', post: { x, z, yaw: a + Math.PI }, activity: R() < .3 ? 'sit' : R() < .5 ? 'warm' : 'stand', data: { crow: true } })); });
    for (let k = 0; k < 2; k++) { const pts = []; for (let j = 0; j < 4; j++) { const a = (k + j / 4) * TAU / 2, r = 40; pts.push({ x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r }); } out.push(new Enemy('bandit', pts[0].x, pts[0].z, { group: 'crows', patrol: pts })); }
    return out; });
  // occupied castle Seiryū
  garrison('castle', () => !SAVE.story.flags.castleFreed, () => {
    const C = LOC.castle; const out = []; const g = C.gate;
    for (let k = 0; k < 4; k++) { const side = k % 2 ? 1 : -1; const x = g.x + Math.cos(C.gateA + Math.PI / 2) * side * (3 + Math.floor(k / 2) * 2) - Math.cos(C.gateA) * 4, z = g.z + Math.sin(C.gateA + Math.PI / 2) * side * (3 + Math.floor(k / 2) * 2) - Math.sin(C.gateA) * 4; out.push(new Enemy(k < 2 ? 'samurai' : 'ashigaru', x, z, { group: 'castleGate', post: { x, z, yaw: -C.gateA + Math.PI / 2 } })); }
    for (let k = 0; k < 6; k++) { const pts = []; for (let j = 0; j < 4; j++) { const a = (k / 6 + j / 4) * TAU, r = rr(40, 80); pts.push({ x: C.x + Math.cos(a) * r, z: C.z + Math.sin(a) * r }); } out.push(new Enemy(k % 3 === 0 ? 'samurai' : k % 3 === 1 ? 'gunner' : 'ashigaru', pts[0].x, pts[0].z, { group: 'castle' + (k % 3), patrol: pts })); }
    return out; });
  // Kurotetsu fortress (before the final battle)
  garrison('kurotetsu', () => !SAVE.story.flags.kurotetsuTaken && SAVE.story.mainIdx < 17, () => {
    const K = LOC.kurotetsu; const out = []; const side = V3(-Math.sin(K.gateA), 0, Math.cos(K.gateA));
    for (let k = 0; k < 4; k++) { const s = k % 2 ? 1 : -1; const x = K.out.x + side.x * s * (3 + (k >> 1) * 3), z = K.out.z + side.z * s * (3 + (k >> 1) * 3); out.push(new Enemy(k < 2 ? 'samurai' : 'gunner', x, z, { group: 'kgate', post: { x, z, yaw: -K.gateA + Math.PI / 2 + Math.PI } })); }
    for (let k = 0; k < 10; k++) { const a = rand() * TAU, r = rr(10, 45); const x = K.x + Math.cos(a) * r, z = K.z + Math.sin(a) * r; out.push(new Enemy(pick(['ashigaru', 'ashigaru', 'samurai', 'moon_archer', 'nodachi', 'ninja']), x, z, { group: 'kyard' + (k % 3), post: { x, z, yaw: rand() * TAU }, activity: rand() < .3 ? 'warm' : 'stand' })); }
    for (const t of K.towers || []) out.push(new Enemy('moon_archer', t.x, t.z, { group: 'ktower', post: { x: t.x, z: t.z } }));
    return out; });
  // star-iron mine guards (before liberation)
  garrison('mine', () => !SAVE.story.flags.mineFreed, () => {
    const M = LOC.mine; const out = []; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, r = rr(10, 30); const x = M.x + Math.cos(a) * r, z = M.z + 30 + Math.sin(a) * r; out.push(new Enemy(k === 0 ? 'nodachi' : k < 3 ? 'samurai' : 'ashigaru', x, z, { group: 'mine', post: { x, z, yaw: a }, activity: rand() < .3 ? 'warm' : 'stand' })); }
    return out; });
}
function syncGarrisons() {
  for (const g of GARRISONS) {
    const want = g.cond();
    if (want && !g.actors) g.actors = g.make();
    else if (!want && g.actors) { for (const a of g.actors) if (!a.removed) a.destroy(); g.actors = null; }
  }
}
function outpostCheck() { // liberation when every guard of an outpost is dead
  for (const g of GARRISONS) { if (!g.actors || !g.key.startsWith('outpost')) continue; const i = +g.key.slice(7); if (SAVE.world.outposts[i]) continue; const alive = g.actors.filter(a => a.alive && !a.data.surrendered && !a.data.spared).length; if (alive === 0 && g.actors.some(a => !a.alive)) { SAVE.world.outposts[i] = true; const o = SITES.outposts[i]; showBanner('Außenposten befreit', o.name); addXP(120); SAVE.money += 150; addHonor(2); BUS.emit('outpostFreed', i); notify('+150 Mon · Die Gegend wird sicherer.', 'blue'); setTimeout(() => saveGame(true), 3000); } }
}
// ------------------------------------------------------ road encounters
function updateEncounters(dt) {
  const P = PLAYER; if (G.cine || !P.alive || G.inBuilding) return; POP.encT -= dt * (P.mount ? 1.5 : 1);
  if (POP.encT > 0) return; POP.encT = rr(150, 300) / (SAVE.story.flags.karasuKilled ? 1.4 : 1);
  if (roadDist(P.pos.x, P.pos.z) > 25 || regionAt(P.pos.x, P.pos.z) && SETTLE.includes(regionAt(P.pos.x, P.pos.z))) return;
  if (SAVE.story.mainIdx < 3) return;
  const road = ROADS.reduce((b, r) => { const d = distPoly(P.pos.x, P.pos.z, r.pts); return d < b.d ? { r, d } : b; }, { r: null, d: 1e9 }).r; if (!road) return;
  // place ahead along the player's facing
  const f = P.mount ? P.mount.bodyDir : V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); const x = P.pos.x + f.x * 95, z = P.pos.z + f.z * 95; if (waterDepthAt(x, z) > .1) return;
  const moon = SAVE.story.mainIdx >= 6 && !SAVE.story.flags.kuroganeDead && rand() < .55;
  const types = moon ? ['samurai', 'ashigaru', 'ashigaru', 'moon_archer'] : ['bandit', 'bandit_spear', 'bandit', 'archer'].concat(SAVE.story.flags.karasuKilled ? ['bandit_tanto'] : []);
  const g = 'enc' + HERD_ID++; const list = [];
  types.forEach((t, k) => { const a = k / types.length * TAU; const e = new Enemy(t, x + Math.cos(a) * 3, z + Math.sin(a) * 3, { group: g, post: { x: x + Math.cos(a) * 3, z: z + Math.sin(a) * 3, yaw: Math.atan2(P.pos.x - x, P.pos.z - z) } }); e.temp = true; list.push(e); });
  if (!moon) { const v = new NPC({ name: pick(NAMES_M), job: 'traveller', x: x + 2, z: z + 1, spec: randomHumanSpec(RNG(HERD_ID * 7), { outfit: 'merchant' }) }); v.temp = true; v.scripted = true; v.state = 'cower'; v.scriptUpdate = function (dt) { this.vel.multiplyScalar(.8); if (list.every(e => !e.alive || e.data.surrendered)) { if (!this.thanked && this.dist(PLAYER) < 6) { this.thanked = true; this.say('Danke, Fremder! Nimm das – es ist alles, was ich habe.'); SAVE.money += 40; notify('+40 Mon', 'blue'); addHonor(3, 'Reisenden gerettet'); } } }; v.scriptPose = POSES.cower; list[0].say('Geld oder Leben, Händler!'); }
  else list[0].say('Halt! Im Namen des Eisernen Mondes!');
  hint(moon ? 'Eine Patrouille des Eisernen Mondes versperrt die Straße.' : 'Banditen überfallen einen Händler auf der Straße!');
}
// ------------------------------------------------------------- streaming
function updatePopulation(dt) {
  const P = PLAYER; if (!P) return; const C0 = G.cine && CINE.active ? camera.position : P.pos; const cx = C0.x, cz = C0.z, cam = camera.position; POP.frame++;
  POP.t -= dt;
  if (POP.t <= 0) {
    POP.t = .3; const charD = Q.charDist; let budget = G.cine ? 6 : 3; const want = [];
    const list = ACTORS.slice();
    for (const a of list) {
      if (a === P || a.removed || a.keepSpawned) continue; const d = Math.hypot(a.pos.x - cx, a.pos.z - cz);
      const sd = a.S ? (a.S.cls === 'fish' ? Math.min(60, charD * .4) : a.S.cls === 'bird' ? charD * .7 : charD * .6) : a.kind === 'npc' ? Math.min(charD * .55, 120) : charD;
      // physics capsules only near the player (far actors follow the terrain kinematically)
      if (a.spawned && a.alive && a.usePhys !== false && a.kind !== 'remote' && PHYS.world) { const pd = Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z); const near = (pd < (a.kind === 'enemy' ? 70 : 38) || a === P.mount) && !a.seated; if (near && !a.ch && (a.kind !== 'animal' || a.usePhys)) { if (a.kind === 'animal' || a.kind === 'horse') { if (a.S && a.S.cls === 'quad' && a.usePhys) a.ch = PHYS.makeChar(a.pos.x, a.pos.y, a.pos.z, Math.min(.5, a.S.r * 1.1) * a.scale, Math.max(.2, a.S.y * .42) * a.scale, GRP.ACTOR, { climb: 44, step: .4, mass: 300, snap: .6 }); } else a.ch = PHYS.makeChar(a.pos.x, a.pos.y, a.pos.z, .3 * a.scale, .55 * a.scale, GRP.ACTOR); } else if (!near && a.ch && pd > (a.kind === 'enemy' ? 85 : 48)) { PHYS.removeChar(a.ch); a.ch = null; } }
      if (a.gone || (a.temp && d > 260) || (a.wild && d > Math.max(220, charD + 40))) { if (a === P.mount) continue; a.destroy(); continue; }
      // robbed or killed residents are restored (money, life) only once they are outside the render distance
      if (a.kind === 'npc' && !a.story && !a.scripted && !a.temp && !a.wild && a.persist !== false && !a.spawned && d > sd + 25 && (a.robbed || !a.alive)) {
        a.robbed = false; a.robbedDay = undefined;
        if (!a.alive) { a.alive = true; a.corpse = false; a.hp = a.maxHp; a.state = 'idle'; a.ragdolled = false; a.loot = null; a.deathT = 0; a.fear = 0; a.act = null; a.atk = null; if (a.rig) { try { a.rig.mesh.geometry.dispose(); a.rig.mat.dispose(); } catch (e) { } a.rig = null; } }
      }
      if (!a.alive && a.corpse && G.time - a.deathT > 240 && d > 40) { if (a.persist === false || a.wild || a.temp || a.kind === 'enemy') { a.destroy(); continue; } }
      if (!a.spawned && !a.keepHidden && d < sd && (a.alive || (a.corpse && G.time - (a.deathT || 0) < 200))) want.push([d, a]);
      else if (a.spawned && d > sd + 25 && a !== P.mount && !a.keepSpawned && !(a.mode === 'call')) { a.despawn(); }
    }
    want.sort((x, y) => x[0] - y[0]); for (const [, a] of want) { if (budget-- <= 0) break; if (a.kind === 'npc' && !a.traveller && a.alive && !a.scripted) catchUpNPC(a); a.spawn(); if (a.ch && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) > 40 && a.kind !== 'enemy') { PHYS.removeChar(a.ch); a.ch = null; } }
    POP.wildT -= .3;
    if (POP.wildT <= 0 && G.mode === 'play' && !G.cine) { POP.wildT = 1.3; const wild = ACTORS.reduce((n, a) => n + (a.wild && a.alive ? 1 : 0), 0); if (wild < Math.round(22 * Q.animals)) spawnWildGroup(); }
    outpostCheck();
  }
  // per-frame LOD for spawned actors
  for (const a of ACTORS) { if (!a.spawned || a === P) continue; const d = Math.hypot(a.pos.x - cam.x, a.pos.z - cam.z); a.distCam = d; a.updateAnim = d < Q.charDist * .75 || ((POP.frame + a.id) & 1) === 0; if (a.rig && a.rig.mesh) a.rig.mesh.castShadow = d < Q.shadowDist * .8; }
}
// NPCs that were far away appear where their routine would have taken them
function catchUpNPC(n) { try { const act = currentActivity(n); n.planActivity(act); if (n.target && n.target.pos && !n.target.b) { const p = n.target.pos; n.pos.set(p.x + rr(-.5, .5), hAt(p.x, p.z), p.z + rr(-.5, .5)); } else if (n.target && n.target.b) { const p = n.target.b.doorWorld; n.pos.set(p.x, hAt(p.x, p.z), p.z); } } catch (e) { } }
// ------------------------------------------------------- temporary lights
function updateEmitterTTL(dt) { const E = LIGHTS.emitters; for (let i = E.length - 1; i >= 0; i--) { const e = E[i]; if (e.ttl === undefined) continue; e.ttl -= dt; if (e.ttl <= 0) E.splice(i, 1); else if (e.kind === 'flash') e.intensity *= Math.exp(-dt * 20); } }
// -------------------------------------------------------- actor updates
function updateActors(dt) {
  for (let i = 0; i < ACTORS.length; i++) { const a = ACTORS[i]; if (a === PLAYER || !a.spawned || a.removed) continue; let d2t = dt; if ((a.distCam || 0) > 55 && a.kind !== 'enemy' && a !== PLAYER.mount && !a.rider) { a._acc = (a._acc || 0) + dt; if ((POP.frame + a.id) % 3) continue; d2t = a._acc; a._acc = 0; } try { a.update(d2t); } catch (e) { if (!a._errLogged) { a._errLogged = true; console.error('actor update', a.kind, a.species || a.type || a.job, e); showErr('Actor: ' + (e.message || e)); } } }
  for (const t of TRAVEL) if (!t.spawned && t.alive && !t.removed) travelStep(t, dt);
  updateShark(dt);
}
