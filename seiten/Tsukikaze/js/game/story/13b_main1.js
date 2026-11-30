// =============================================================================
//  13b MAIN STORY I: helpers, opening cinematic (island flyover, interiors,
//                    animals, the night battle of Kurotetsu), Act I missions
// =============================================================================
Object.assign(ETYPES, {
  sailor: { name: 'Matrose der Kurozame', outfit: 'fisher', weapon: 'fists', hp: 60, poise: 30, team: 'bandit', xp: 12, speed: 4.4, block: .12, band: '#1a3a5a' },
  pirate: { name: 'Pirat der Kurozame', outfit: 'bandit', weapon: 'katana', hp: 80, poise: 40, team: 'bandit', xp: 22, speed: 4.5, block: .18, band: '#1a3a5a' },
  pirate_gun: { name: 'Piratenbogenschütze', outfit: 'bandit', weapon: 'hankyu', hp: 60, poise: 30, team: 'bandit', xp: 22, ranged: 'bow', keep: 16, band: '#1a3a5a' },
  gonzo: { name: 'Kapitän Gonzō', outfit: 'warrior', weapon: 'nodachi', hp: 420, poise: 170, armor: .15, scale: 1.1, team: 'bandit', xp: 160, speed: 4.2, heavy: .4, boss: true, band: '#1a3a5a', beard: 'beard_full' },
  spirit: { name: 'Geisterkrieger', outfit: 'warrior', weapon: 'katana', hp: 120, poise: 75, armor: .1, team: 'moon', xp: 40, speed: 4.8, block: .4, parry: .2 },
  raider: { name: 'Plünderer des Mondes', outfit: 'ashigaru', weapon: 'yari', hp: 80, poise: 40, armor: .1, team: 'moon', xp: 20, speed: 4.2, block: .15 },
  commander: { name: 'Kommandant Raiden', outfit: 'general', weapon: 'nodachi', hp: 520, poise: 220, armor: .3, scale: 1.08, team: 'moon', xp: 220, speed: 4.3, heavy: .35, block: .3, boss: true },
  ally: { name: 'Samurai des Fürsten', outfit: 'warrior', weapon: 'katana', hp: 140, poise: 80, armor: .25, team: 'ally', xp: 0, speed: 4.5, block: .35, parry: .12 },
  ally_spear: { name: 'Speerkämpfer des Fürsten', outfit: 'ashigaru', weapon: 'yari', hp: 110, poise: 50, armor: .15, team: 'ally', xp: 0, speed: 4.3, block: .2 },
  ally_archer: { name: 'Bogenschütze des Fürsten', outfit: 'ashigaru', weapon: 'yumi', hp: 80, poise: 30, team: 'ally', xp: 0, ranged: 'bow', keep: 20 },
  isamu_spar: { name: 'Meister Isamu', outfit: 'samurai', weapon: 'katana', hp: 400, poise: 140, team: 'moon', xp: 0, speed: 4.9, block: .55, parry: .3, boss: true, beard: 'beard_goatee' },
  duelist: { name: 'Wandernder Rōnin', outfit: 'ronin', weapon: 'katana', hp: 260, poise: 120, armor: .1, team: 'bandit', xp: 90, speed: 4.7, block: .45, parry: .22, boss: true },
});
function allyLook(e) { if (!e.spec) return; const c = e.spec.colors; c.armor.set('#2a1e18'); c.lacing.set('#2a4aa8'); c.top.set('#1c2a4a'); c.pants.set('#2a2a3a'); if (c.band) c.band.set('#2a4aa8'); }
for (const k of ['ally', 'ally_spear', 'ally_archer']) ETYPES[k].look = allyLook;
const _origEnemyInit = Enemy.prototype.spawn;
Enemy.prototype.spawn = function () { if (!this._looked && this.T.look) { this._looked = true; this.T.look(this); } if (this.type === 'spirit' && !this._looked) { this._looked = true; const c = this.spec.colors; c.armor.set('#0a0c14'); c.lacing.set('#3a6aff'); c.top.set('#0a0c14'); c.skin.set('#8a9ab0'); } _origEnemyInit.call(this); if (this.type === 'spirit' && !this.glow) { this.glow = addEmitter(this.pos.clone().setY(this.pos.y + 1.4), 0x4a7aff, 6, 7, .3, 'spirit'); } };
const bOf = (key, type, i = 0) => (SITES.byKey[key] || []).filter(b => b.type === type)[i] || null;
const gp = (x, z, dy = 0) => V3(x, hAt(x, z) + dy, z);
function freeSpot(p, r = 10, R = rand) { for (let i = 0; i < 24; i++) { const a = R() * TAU, d = Math.sqrt(R()) * r; const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (occAt(x, z) < 3 && waterDepthAt(x, z) < .05 && slopeAt(x, z) < .45) return V3(x, hAt(x, z), z); } return V3(p.x, hAt(p.x, p.z), p.z); }
function ring(c, n, r, a0 = 0) { const out = []; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; out.push([c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, a]); } return out; }
function shipWorld(s, lx, ly, lz) { const c = Math.cos(s.rot), sn = Math.sin(s.rot); return V3(s.x + lx * c + lz * sn, ly, s.z - lx * sn + lz * c); }
function bossDefeat(e, frac = .08) { e.immortal = true; return () => !e.alive || e.hp <= e.maxHp * frac; }
function freeze(list) { for (const e of list) if (e.alive) { e.mode = 'cine'; e.state = 'move'; e.atk = null; e.hitActive = false; e.vel.set(0, 0, 0); } }
function unfreeze(list) { for (const e of list) if (e.alive && e.mode === 'cine') { e.mode = 'combat'; e.aware = true; } }
const camBehind = (a, back = 4, up = 2.2, side = .8) => () => { const f = V3(Math.sin(a.yaw), 0, Math.cos(a.yaw)); const s = V3(f.z, 0, -f.x); return a.pos.clone().addScaledVector(f, -back).addScaledVector(s, side).add(V3(0, up, 0)); };
const headOf = (a, dy = 1.5) => () => a.pos.clone().setY(a.pos.y + dy * (a.scale || 1));
const front = (a, d = 2.4, up = 1.6, side = 0) => () => { const f = V3(Math.sin(a.yaw), 0, Math.cos(a.yaw)); const s = V3(f.z, 0, -f.x); return a.pos.clone().addScaledVector(f, d).addScaledVector(s, side).add(V3(0, up, 0)); };
// sea cliff closest to a point: rays from the map edge inward, first land must rise > 14 m
let _cliffs = null;
function cliffSpot(near) {
  if (!_cliffs) { _cliffs = []; for (let i = 0; i < 1440; i++) { const a = i / 1440 * TAU, sx = Math.sin(a), sz = Math.cos(a); let d = HALF * .98, land = null; for (; d > 0; d -= 4) if (hAt(sx * d, sz * d) > -1) { land = d; break; } if (!land) continue; let top = null; for (let k = 0; k < 6; k++) { const dd = land - k * 3, y = hAt(sx * dd, sz * dd); if (!top || y > top.y) top = V3(sx * dd, y, sz * dd); } if (top.y > 14 && slopeAt(top.x, top.z) < .6) _cliffs.push({ top, sea: V3(sx, 0, sz) }); } }
  let best = null, bd = 1e9; for (const c of _cliffs) { const d = Math.hypot(c.top.x - near.x, c.top.z - near.z); if (d < bd) { bd = d; best = c; } }
  const r = best || { top: V3(near.x, hAt(near.x, near.z), near.z), sea: V3(1, 0, 0) }; if (!r.edge) { const e = r.top.clone(); for (let i = 0; i < 30; i++) { const nx = e.x + r.sea.x * .5, nz = e.z + r.sea.z * .5; if (hAt(nx, nz) < r.top.y - 2.5) break; e.x = nx; e.z = nz; } e.y = hAt(e.x, e.z); r.edge = e; } return r;
}
// ======================================================= OPENING CINEMATIC
async function playIntro() {
  const P = PLAYER; const tok = { cancelled: false }; const tmp = [];
  const mk = (type, x, z, o = {}) => { const e = new Enemy(type, x, z, o); if (o.spec) e.spec = o.spec; if (o.weaponId) e.weaponId = o.weaponId; e.keepSpawned = true; tmp.push(e); e.spawn(); return e; };
  const isl = V3(0, 0, 200);
  const sh = LOC.shiohama, ao = LOC.aoyama, um = LOC.umibe, fl = LOC.fields, ca = LOC.castle, K = LOC.kurotetsu, mi = LOC.mine, sw = LOC.swamp;
  const ships = SITES.ships.filter(s => s.kind === 'war'); const kz = ships.find(s => s.name === 'Kurozame') || ships[0];
  const iz = bOf('umibe', 'izakaya'); if (iz) { iz.keep = true; loadInterior(iz); }
  const lib = (SITES.byKey.castle || []).find(b => b.type === 'kura'); if (lib) { lib.keep = true; loadInterior(lib); } G.introRunning = true; const QS = { reflections: Q.reflections, shadowDist: Q.shadowDist, treeDist: Q.treeDist, grass: Q.grass, detailDist: Q.detailDist, animDist: Q.animDist, volumetric: Q.volumetric, godrays: Q.godrays, particles: Q.particles }; Object.assign(Q, { reflections: 0, shadowDist: Math.min(Q.shadowDist, 55), treeDist: Math.min(Q.treeDist, 320), grass: Math.min(Q.grass || 0, .5), detailDist: Math.min(Q.detailDist || 300, 160), animDist: Math.min(Q.animDist || 250, 140), volumetric: 0, godrays: Math.min(Q.godrays || 0, 1), particles: Math.min(Q.particles || 1, .7) });
  // a few extra animals to show off
  const deer = []; for (let i = 0; i < 5; i++) { const p = freeSpot(V3(fl.x - 60, 0, fl.z + 40), 12); const d = new Animal(i === 0 ? 'stag' : 'deer', p.x, p.z, { herd: 'introDeer', mode: 'graze' }); d.keepSpawned = true; d.spawn(); deer.push(d); tmp.push(d); }
  const gulls = []; for (let i = 0; i < 7; i++) { const g = new Animal('gull', sh.x + rr(-30, 30), sh.z + 60 + rr(-20, 20), { mode: 'fly', y: 18 }); g.pos.y = 18 + rr(-3, 3); g.circle = V3(sh.x, 0, sh.z + 50); g.circR = rr(18, 32); g.circA = rand() * TAU; g.goal = V3(sh.x, 22, sh.z + 50); g.modeT = 99; g.keepSpawned = true; g.spawn(); gulls.push(g); tmp.push(g); }
  const cranes = []; for (let i = 0; i < 3; i++) { const p = freeSpot(V3(sw.x + 120, 0, sw.z + 60), 30); const c = new Animal(i ? 'heron' : 'crane', p.x, p.z, { mode: 'ground' }); c.keepSpawned = true; c.spawn(); cranes.push(c); tmp.push(c); }
  // battle armies on the field before Kurotetsu
  const field = V3(K.out.x + Math.cos(K.gateA) * 70, 0, K.out.z + Math.sin(K.gateA) * 70); field.y = hAt(field.x, field.z);
  const fw = V3(-Math.cos(K.gateA), 0, -Math.sin(K.gateA)); const side = V3(-fw.z, 0, fw.x);
  const nA = Math.round(14 * Math.max(.5, Q.npcDensity)), nM = Math.round(16 * Math.max(.5, Q.npcDensity));
  const allies = [], moons = [];
  let father = null, hero = null, lord = null, kuro = null, traitor = null; const cliffFoes = [], tmpMeshes = []; const CL = cliffSpot(V3(K.x, 0, K.z));
  const spawnArmies = () => {
    for (let i = 0; i < nA; i++) { const r = (i % 5) - 2, row = Math.floor(i / 5); const p = field.clone().addScaledVector(fw, -14 - row * 3).addScaledVector(side, r * 3.2); const e = mk(i % 4 === 3 ? 'ally_spear' : i % 6 === 5 ? 'ally_archer' : 'ally', p.x, p.z, { yaw: Math.atan2(fw.x, fw.z), mode: 'cine' }); e.battle = true; e.mode = 'cine'; allies.push(e); }
    for (let i = 0; i < nM; i++) { const r = (i % 6) - 2.5, row = Math.floor(i / 6); const p = field.clone().addScaledVector(fw, 14 + row * 3).addScaledVector(side, r * 3); const e = mk(pick(['ashigaru', 'ashigaru', 'samurai', 'moon_archer', 'nodachi']), p.x, p.z, { yaw: Math.atan2(-fw.x, -fw.z), mode: 'cine' }); e.battle = true; e.mode = 'cine'; moons.push(e); }
    const fsp = charSpecFor(Object.assign({}, CHAR_DEFS.takamori, { outfit: 'warrior' })); fsp.colors.armor.set('#6a120c'); fsp.colors.lacing.set('#d8b46a');
    const fp = field.clone().addScaledVector(fw, -10).addScaledVector(side, -3); father = mk('ally', fp.x, fp.z, { name: 'Hayate Takamori', yaw: Math.atan2(fw.x, fw.z), mode: 'cine', spec: fsp }); father.battle = true; father.mode = 'cine'; father.immortal = true;
    const hp = field.clone().addScaledVector(fw, -10).addScaledVector(side, 3); hero = mk('ally', hp.x, hp.z, { name: SAVE.name, yaw: Math.atan2(fw.x, fw.z), mode: 'cine', spec: charSpec(SETTINGS.char, 'hayate') }); hero.battle = true; hero.mode = 'cine'; hero.immortal = true;
    const lsp = charSpecFor(Object.assign({}, CHAR_DEFS.hoshino, { outfit: 'general' })); lsp.colors.armor.set('#1a2a5a');
    const lp = field.clone().addScaledVector(fw, -22); lord = mk('ally', lp.x, lp.z, { name: 'Fürst Hoshino', mode: 'cine', yaw: Math.atan2(fw.x, fw.z), spec: lsp }); lord.immortal = true;
    const kp = K.gate.clone().addScaledVector(fw, 6); kuro = mk('kurogane', kp.x, kp.z, { mode: 'cine', yaw: Math.atan2(fw.x, fw.z) }); kuro.immortal = true;
    const tp = field.clone().addScaledVector(fw, -18).addScaledVector(side, 22); traitor = mk('takeshi', tp.x, tp.z, { mode: 'cine', yaw: Math.atan2(-side.x, -side.z) }); traitor.team = 'ally'; traitor.immortal = true;
    for (const e of [...allies, ...moons, father, hero]) { e.draw(); }
  };
  const fight = () => { for (const e of [...allies, ...moons, father, hero]) { e.mode = 'combat'; e.aware = true; e.battle = true; } };
  const volley = (from, to, n = 10, fire = true) => { for (let i = 0; i < n; i++) setTimeout(() => { const f = from.clone().add(V3(rr(-8, 8), 1.6, rr(-8, 8))); const t = to.clone().add(V3(rr(-10, 10), 0, rr(-10, 10))); const d = t.sub(f); const T = d.length() / 32; const v = d.divideScalar(T); v.y += 9.8 * T * .5; fireProjectile(fire ? 'firearrow' : 'arrow', f, v, null, 8); }, i * 60); };
  const narr = (t) => ['', t];
  try {
    cineBegin(); G.paused = false; P.state = 'cine'; P.despawn();
    const shots = [
      // 1 – the island from the sea at dawn
      { hour: 9.6, weather: 'clear', from: V3(600, 140, 2300), to: V3(250, 95, 1750), look: V3(-200, 40, 600), lookTo: V3(-300, 30, 700), dur: 9, fov: 48, sub: [narr('Hoshijima. Die Insel der fallenden Sterne.'), narr('Seit tausend Jahren leben hier Fischer, Bauern und Samurai im Rhythmus der Gezeiten.')] },
      // 2 – Shiohama harbour with gulls
      { from: V3(sh.x + 120, 26, sh.z + 140), to: V3(sh.x + 40, 14, sh.z + 70), look: V3(sh.x, 4, sh.z), lookTo: V3(sh.x - 20, 3, sh.z - 10), dur: 7, fov: 50, sub: [narr('Im Süden flicken die Fischer von Shiohama ihre Netze …')] },
      // 3 – Aoyama village life
      { hour: 8.5, ...(() => { const pd = (SITES.paddies || []).filter(p => Math.hypot(p.x - ao.x, p.z - ao.z) < 240); if (!pd.length) return { from: V3(ao.x + 70, hAt(ao.x + 70, ao.z + 60) + 9, ao.z + 60), to: V3(ao.x + 30, hAt(ao.x + 30, ao.z + 30) + 5, ao.z + 30), look: V3(ao.x, ao.h + 1, ao.z) }; const p0 = pd[0]; const c = V3(p0.x - p0.s / 2 - 1.2, p0.y, p0.z - p0.s / 2 - 1.2); return { from: c.clone().add(V3(9, 2.6, 7)), to: c.clone().add(V3(5.5, 1.9, 4.5)), look: c.clone().add(V3(-1, .9, 1.5)), lookTo: c.clone().add(V3(0, 1, -1)) }; })(), dur: 8, fov: 50, sub: [narr('… in Aoyama stehen die Reisfelder hoch, und die Kinder jagen Libellen.')] },
      // 4 – deer in the golden fields
      { hour: 15.8, from: () => deer[0].pos.clone().add(V3(14, 3, 10)), to: () => deer[0].pos.clone().add(V3(7, 1.6, 6)), look: () => deer[0].pos.clone().setY(deer[0].pos.y + 1), dur: 6, fov: 40, sub: [narr('Hirsche ziehen durch die Goldenen Felder, wenn die Sonne sinkt.')] },
      // 5 – inside the tavern of Umibe
      ...(iz ? [{ hour: 12.5, on: () => { for (const a of ACTORS) if ((a.kind === 'npc' || a.kind === 'enemy') && a.spawned && !tmp.includes(a) && iz.inside(a.pos, 1.5)) { a.despawn && a.despawn(); a._cineHidden = true; } const seats = (iz.anchors.sit || []).filter(p => !p.stool).slice(0, 4); seats.forEach((p, k) => { const n = makeStoryNPC({ name: 'Gast', sex: k % 2 ? 'f' : 'm', outfit: k % 2 ? 'woman' : 'farmer', seed: 400 + k, x: p.x, z: p.z, y: p.y }); n.spawn(); n.talkable = false; n.where = { pos: p.clone(), pose: SEIZA, yaw: p.yaw }; n.teleport(p.x, p.y, p.z); n.yaw = p.yaw || 0; n.settled = n.where; n.sitK = 1; n.floorY = p.y; tmp.push(n); }); }, from: () => iz.local(-iz.w * .35, -iz.d * .35).add(V3(0, 1.7, 0)), to: () => iz.local(-iz.w * .1, -iz.d * .3).add(V3(0, 1.6, 0)), look: () => iz.local(iz.w * .2, iz.d * .2).add(V3(0, 1.1, 0)), dur: 6, fov: 55, indoor: true, cut: 0, hide: -1, sub: [narr('In den Izakaya von Umibe erzählt man sich Geschichten vom Festland …')] }] : []),
      // 5b – the dusty archive of castle Seiryū
      ...(lib ? [{ hour: 12, from: () => lib.local(lib.w * .3, lib.d * .38).add(V3(0, 1.7, 0)), to: () => lib.local(lib.w * .15, lib.d * .2).add(V3(0, 1.5, 0)), look: () => lib.local(-lib.w * .1, -lib.d / 2).add(V3(0, 1.2, 0)), dur: 5.5, fov: 62, indoor: true, cut: 0, noClip: true, sub: [narr('… und in den Archiven der Burg Seiryū ruhen die Chroniken von tausend Jahren.')] }] : []),
      // 6 – swamp at dusk with herons
      { hour: 9.5, weather: 'mist', from: () => cranes[0].pos.clone().add(V3(18, 4, 14)), to: () => cranes[0].pos.clone().add(V3(9, 2, 8)), look: () => cranes[0].pos.clone().setY(cranes[0].pos.y + .8), dur: 6, fov: 40, sub: [narr('… und im Schattensumpf Kagenuma flüstern die Reiher mit den Geistern.')] },
      // 7 – castle Seiryū
      { hour: 10, weather: 'clear', orbit: { c: V3(ca.x, ca.h + 8, ca.z), a0: .4, a1: 1.3, r0: 230, r1: 170, h0: 70, h1: 45 }, dur: 9, fov: 42, sub: [narr('Über allem wachte Burg Seiryū, der Sitz des Hauses Hoshino.'), narr('Bis der Eiserne Mond kam.')] },
      // 8 – Kurotetsu fortress, dark and smoking
      { hour: 15.5, weather: 'cloudy', from: V3(K.x + 180, K.h + 60, K.z + 140), to: V3(K.x + 110, K.h + 30, K.z + 80), look: V3(K.x, K.h + 6, K.z), dur: 8, fov: 44, on: () => spawnArmies(), sub: [narr('Kurogane. Ein Kriegsherr vom Festland, der das Sterneneisen der Insel begehrte.'), narr('In Kurotetsu errichtete er seine Festung – und schmiedete Klingen, die jede Rüstung zerschneiden.')] },
      // 10 – the armies (night, seven days ago)
      { hour: 16, weather: 'cloudy', from: () => field.clone().addScaledVector(fw, -40).addScaledVector(side, -30).add(V3(0, 16, 0)), to: () => field.clone().addScaledVector(fw, -30).addScaledVector(side, -12).add(V3(0, 7, 0)), look: () => field.clone().addScaledVector(fw, 10).add(V3(0, 2, 0)), dur: 7, fov: 46, sub: [narr('Vor sieben Nächten stellte sich Fürst Hoshino dem Eisernen Mond vor den Toren von Kurotetsu.'), [CHAR_DEFS.hoshino.name, 'Für Hoshijima! Für unsere Ahnen!']], after: () => { fight(); volley(field.clone().addScaledVector(fw, -25), field.clone().addScaledVector(fw, 15), 14); } },
      // 11 – clash
      { from: () => field.clone().addScaledVector(side, 16).add(V3(0, 3, 0)), to: () => field.clone().addScaledVector(side, 9).add(V3(0, 2.2, 0)), look: () => field.clone().add(V3(0, 1.4, 0)), dur: 6, fov: 50, shake: 1, every: (dt, t) => { if (t > 2 && !tok.boom1) { tok.boom1 = 1; detonate(field.clone().addScaledVector(side, -6).addScaledVector(fw, 6).setY(field.y + .5)); } if (rand() < dt * 2) volley(field.clone().addScaledVector(fw, 30), field.clone().addScaledVector(fw, -10), 3); }, sub: [narr('Feuerpfeile erhellten die Nacht. Stahl traf auf Stahl.')] },
      // 12 – father and son fighting side by side
      { from: () => camBehind(hero, 3.2, 1.9, -.9)(), look: () => father.pos.clone().setY(father.pos.y + 1.4), dur: 5, fov: 42, sub: [[CHAR_DEFS.takamori.name, 'Bleib an meiner Seite, ' + SETTINGS.char.name + '! Der Wind ist mit uns!']] },
      // 13 – the betrayal
      { from: () => traitor.pos.clone().add(V3(4, 2, 4)), look: () => traitor.pos.clone().setY(traitor.pos.y + 1.6), dur: 5, fov: 38, on: () => { traitor.team = 'moon'; traitor.battle = true; traitor.mode = 'combat'; traitor.aware = true; }, sub: [narr('Doch in jener Nacht wurden wir verraten. Die Flanke fiel – von innen.')], after: () => { for (let i = 0; i < 5; i++) { const p = traitor.pos.clone().add(V3(rr(-8, 8), 0, rr(-8, 8))); const e = mk('ashigaru', p.x, p.z); e.battle = true; e.mode = 'combat'; e.aware = true; moons.push(e); } } },
      // 14 – Kurogane faces the hero; the line breaks
      { on: () => { const p = field.clone().addScaledVector(side, 14).addScaledVector(fw, 4); hero.teleport(p.x, hAt(p.x, p.z), p.z); hero.mode = 'cine'; kuro.teleport(p.x + fw.x * 3.2, hAt(p.x + fw.x * 3.2, p.z + fw.z * 3.2), p.z + fw.z * 3.2); kuro.mode = 'cine'; kuro.draw(); hero.yaw = Math.atan2(kuro.pos.x - hero.pos.x, kuro.pos.z - hero.pos.z); kuro.yaw = hero.yaw + Math.PI; },
        from: () => hero.pos.clone().addScaledVector(side, 4).add(V3(0, 1.4, 0)), to: () => hero.pos.clone().addScaledVector(side, 3).add(V3(0, 1.6, 0)), look: () => kuro.pos.clone().setY(kuro.pos.y + 1.6), dur: 5.5, fov: 36, must: true, sub: [['Kurogane', 'Hayates Sohn. Dein Vater kniet bereits im Schlamm.'], ['Kurogane', 'Der Wind ist tot, Junge. Es gibt nur noch den Mond.']], after: () => { startAttack(kuro, 'nHeavy', { speed: .8 }); } },
      { from: () => hero.pos.clone().addScaledVector(side, -5).add(V3(0, 2, 0)), look: () => hero.pos.clone().setY(hero.pos.y + 1.2), dur: 2.6, fov: 42, must: true, every: (dt, t) => { if (t > .7 && !tok.block) { tok.block = 1; sparks(hero.pos.clone().setY(hero.pos.y + 1.5), 50); SFX.clang(1.4); shake(.5); hero.play('stagger'); } }, sub: [narr('Du hieltest seinem Schlag stand – einmal. Dann brach die Linie.')] },
      // 15 – pushed back to the sea cliffs
      { hour: 16.4, weather: 'cloudy', on: () => { const E = CL.edge, sea = CL.sea, inl = sea.clone().negate(), sd = V3(-sea.z, 0, sea.x);
          const hp = E.clone().addScaledVector(inl, 7); hero.teleport(hp.x, hAt(hp.x, hp.z), hp.z); hero.mode = 'cine'; hero.yaw = Math.atan2(inl.x, inl.z); hero.draw();
          for (let i = 0; i < 2; i++) { const q = hp.clone().addScaledVector(inl, 3).addScaledVector(sd, (i - .5) * 2.4); const e = mk('ashigaru', q.x, q.z, { yaw: Math.atan2(sea.x, sea.z), mode: 'cine' }); e.mode = 'cine'; e.draw(); cliffFoes.push(e); }
          const tq = hp.clone().addScaledVector(inl, 12); traitor.teleport(tq.x, hAt(tq.x, tq.z), tq.z); traitor.mode = 'cine'; traitor.yaw = Math.atan2(sea.x, sea.z); traitor.draw(); tok.back = 0; },
        from: () => CL.edge.clone().addScaledVector(CL.sea, 40).addScaledVector(V3(-CL.sea.z, 0, CL.sea.x), 18).setY(CL.edge.y * .45), to: () => CL.edge.clone().addScaledVector(CL.sea, 26).addScaledVector(V3(-CL.sea.z, 0, CL.sea.x), 12).setY(CL.edge.y * .7), look: () => hero.pos.clone().setY(hero.pos.y + 1.2), dur: 6, fov: 40,
        every: (dt) => { // the hero gives ground step by step, the soldiers follow
          tok.back += dt; const k = Math.min(1, tok.back / 5.5); const hp = CL.edge.clone().addScaledVector(CL.sea, -7 + k * 2.5); hero.teleport(hp.x, hAt(hp.x, hp.z), hp.z); hero.spd = .6; hero.ph = (hero.ph || 0) - dt * 2.2;
          cliffFoes.forEach((e, i) => { const q = hp.clone().addScaledVector(CL.sea, -3).addScaledVector(V3(-CL.sea.z, 0, CL.sea.x), (i - .5) * 2.4); e.teleport(q.x, hAt(q.x, q.z), q.z); e.spd = .6; e.ph = (e.ph || 0) + dt * 2.2; }); },
        sub: [narr('Verwundet, ohne Verbündete, wurdest du bis an die Klippen zurückgedrängt.'), narr('Hinter dir: nur noch die Brandung.')] },
      // 16 – the soldiers fall back, the traitor steps through; the camera cuts to whoever speaks
      ...(() => { const sd = () => V3(-CL.sea.z, 0, CL.sea.x); const onHero = { from: () => hero.pos.clone().addScaledVector(CL.sea, .6).addScaledVector(sd(), .9).add(V3(0, 1.75, 0)), look: () => traitor.pos.clone().setY(traitor.pos.y + 1.5) };
        const onTraitor = { from: () => traitor.pos.clone().addScaledVector(CL.sea, -.6).addScaledVector(sd(), -.9).add(V3(0, 1.75, 0)), look: () => hero.pos.clone().setY(hero.pos.y + 1.5) };
        const L = [[SETTINGS.char.name, 'Takeshi! Hilf mir – wir halten sie gemeinsam!'], ['Takeshi', 'Es tut mir leid, ' + SETTINGS.char.name + '. Kurogane zahlt in Sterneneisen. Dein Vater zahlt in Ehre.'], [SETTINGS.char.name, 'Du … du hast die Flanke geöffnet. Du warst wie ein Bruder für mich!'], ['Takeshi', 'Brüder sterben. Der Mond bleibt.']];
        return L.map((l, i) => Object.assign({}, l[0] === 'Takeshi' ? onHero : onTraitor, { dur: 2, fov: 40, must: true, noClip: true, hard: true, sub: [l] }, i === 0 ? { on: () => { for (const e of cliffFoes) { e.yaw += .0; } const hp = hero.pos; const tq = hp.clone().addScaledVector(CL.sea, -3.4); traitor.teleport(tq.x, hAt(tq.x, tq.z), tq.z); traitor.yaw = Math.atan2(CL.sea.x, CL.sea.z); hero.yaw = traitor.yaw + Math.PI; cliffFoes.forEach((e, i) => { const q = hp.clone().addScaledVector(CL.sea, -5.5).addScaledVector(V3(-CL.sea.z, 0, CL.sea.x), (i - .5) * 4); e.teleport(q.x, hAt(q.x, q.z), q.z); }); } } : {})); })(),
      // 17 – duel: two blocked blows, each drives him closer to the edge
      { on: () => { tok.duel = 0; tok.hits = 0; tok.hp0 = hero.pos.clone(); }, from: () => hero.pos.clone().addScaledVector(V3(-CL.sea.z, 0, CL.sea.x), 4.2).addScaledVector(CL.sea, -.8).add(V3(0, 1.4, 0)), look: () => hero.pos.clone().lerp(traitor.pos, .5).setY(hero.pos.y + 1.25), dur: 4.6, fov: 44, must: true,
        every: (dt) => { tok.duel += dt; const T0 = [.4, 2.1];
          for (let i = 0; i < 2; i++) if (tok.duel > T0[i] && tok.hits === i) { tok.hits++; startAttack(traitor, i ? 'slash2' : 'slash1', { speed: .9 }); setTimeout(() => { sparks(hero.pos.clone().setY(hero.pos.y + 1.45), 45); SFX.clang(1.3); shake(.35); hero.play('stagger', 1.2); tok.push = .5; }, 320); }
          if (tok.push > 0) { tok.push -= dt; const hp = hero.pos.clone().addScaledVector(CL.sea, dt * 1.6); hero.teleport(hp.x, hAt(hp.x, hp.z), hp.z); const tq = traitor.pos.clone().addScaledVector(CL.sea, dt * 1.3); traitor.teleport(tq.x, hAt(tq.x, tq.z), tq.z); } } },
      // 18 – the kick: he stumbles backwards, flails at the edge and tips over
      { on: () => { tok.k = 0; tok.fell = 0; const tq = hero.pos.clone().addScaledVector(CL.sea, -1.9); traitor.teleport(tq.x, hAt(tq.x, tq.z), tq.z); traitor.yaw = Math.atan2(CL.sea.x, CL.sea.z); hero.yaw = traitor.yaw + Math.PI; }, from: () => hero.pos.clone().lerp(traitor.pos, .5).addScaledVector(V3(-CL.sea.z, 0, CL.sea.x), 4.2).setY(hero.pos.y + 1.5), look: () => hero.pos.clone().setY(hero.pos.y + 1.1), dur: 3.6, fov: 42, must: true, noClip: true,
        every: (dt) => { tok.k += dt;
          if (tok.k < .3) { const tq = traitor.pos.clone().addScaledVector(CL.sea, dt * 2.5); traitor.teleport(tq.x, hAt(tq.x, tq.z), tq.z); if (!tok.kick) { tok.kick = 1; startAttack(traitor, 'kick', { speed: .85 }); } }
          if (tok.k > .3 && tok.k < 1.0) { if (!tok.kh) { tok.kh = 1; SFX.hit(1.2); shake(.4); hero.play('stagger', .9); } const tgt = CL.edge.clone().addScaledVector(CL.sea, .15); const hp = hero.pos.clone().lerp(tgt, Math.min(1, dt * 5)); hero.teleport(hp.x, hAt(hp.x, hp.z), hp.z); }
          if (tok.k > 1.0 && tok.k < 1.6 && hero.rig) { hero.clip = null; const p = copyPose(RELAX, pose({})); const w = Math.sin(tok.k * 22); p.rSh[0] = -2.2 + w * .8; p.lSh[0] = -2.2 - w * .8; p.rSh[2] = .9; p.lSh[2] = -.9; p.spine[0] = -.35; p.head[0] = -.3; hero.forcePose = p; }
          if (tok.k > 1.6 && !tok.fell) { tok.fell = 1; hero.forcePose = null; hero.alive = false; if (hero.ch) { PHYS.removeChar(hero.ch); hero.ch = null; } startRagdoll(hero.rig, CL.sea.clone().multiplyScalar(2.2).setY(.8), CL.sea.clone().multiplyScalar(18).setY(-6)); hero.ragdolled = true; SFX.scream && SFX.scream(); G.slowmo = .9; G.slowmoScale = .45; } } },
      { from: () => CL.edge.clone().addScaledVector(CL.sea, 1.2).setY(CL.edge.y + 3.5), look: () => hero.rig ? hero.rig.bones.chest.getWorldPosition(V3()) : CL.edge, dur: 3.4, fov: 55, must: true, noClip: true,
        every: () => { const c = hero.rig && hero.rig.bones.chest.getWorldPosition(V3()); if (c && c.y < .6 && !tok.splash) { tok.splash = 1; splash(c.clone().setY(.1), 90, 2.4); SFX.splash && SFX.splash(1.5); } } },
      { from: () => CL.edge.clone().addScaledVector(CL.sea, 14).setY(1.4), look: () => traitor.pos.clone().setY(traitor.pos.y + 1.5), dur: 3.6, fov: 34, on: () => { const tq = CL.edge.clone().addScaledVector(CL.sea, -.6); traitor.teleport(tq.x, hAt(tq.x, tq.z), tq.z); traitor.yaw = Math.atan2(CL.sea.x, CL.sea.z); },
        every: () => { if (!tok.splash && hero.rig) { const c = hero.rig.bones.chest.getWorldPosition(V3()); if (c.y < .6) { tok.splash = 1; splash(c.clone().setY(.1), 90, 2.4); SFX.splash && SFX.splash(1.5); } } }, sub: [['Takeshi', 'Leb wohl, Bruder.']] },
      // 18 – under water: the body sinks, the current drags it out to sea
      { on: () => { const c = hero.rig ? hero.rig.bones.chest.getWorldPosition(V3()) : CL.edge.clone().addScaledVector(CL.sea, 6); if (hero.rig) hero.rig.root.visible = false;
          let dx = c.x, dz = c.z; for (let k = 0; k < 80 && hAt(dx, dz) > -7; k++) { dx += CL.sea.x * 2; dz += CL.sea.z * 2; } const d = mk('ally', dx, dz, { mode: 'cine', spec: hero.spec }); d.mode = 'cine'; if (d.ch) { PHYS.removeChar(d.ch); d.ch = null; } d.usePhys = false; d.forcePose = LIE; tok.drift = d; tok.dp = V3(dx, -1.4, dz); d.teleport(dx, -1.4, dz); d.floorY = -1.4; },
        pos: () => { const p = tok.dp.clone().addScaledVector(CL.sea, -3.2).add(V3(1.2, -1.2, 0)); p.y = clamp(p.y, hAt(p.x, p.z) + .6, -.8); return p; }, look: () => tok.dp.clone().add(V3(0, .3, 0)), dur: 5, fov: 58, noClip: true,
        every: (dt) => { tok.dp.y = Math.max(-5.5, tok.dp.y - dt * .7); tok.dp.addScaledVector(CL.sea, dt * .4); const d = tok.drift; d.floorY = tok.dp.y; d.teleport(tok.dp.x, tok.dp.y, tok.dp.z); if (d.rig) { d.rig.root.rotation.z = Math.sin(G.time * .6) * .25; } if (rand() < dt * 6) bubbles(tok.dp.clone().add(V3(0, .4, 0))); }, sub: [narr('Das Meer nahm dich auf. Kalt. Still.')] },
      { pos: () => { const p = tok.dp.clone().addScaledVector(CL.sea, -5).add(V3(0, -1, 0)); p.y = clamp(p.y, hAt(p.x, p.z) + .6, -.8); return p; }, look: () => tok.dp.clone(), dur: 5, fov: 55, noClip: true,
        every: (dt) => { tok.dp.addScaledVector(CL.sea, dt * 3.2); tok.dp.y = -3.5 + Math.sin(G.time * .7) * .6; const d = tok.drift; d.floorY = tok.dp.y; d.teleport(tok.dp.x, tok.dp.y, tok.dp.z); if (d.rig) d.rig.root.rotation.z = Math.sin(G.time * .9) * .4; if (rand() < dt * 3) bubbles(tok.dp.clone()); }, sub: [narr('Die Strömung zog dich hinaus aufs offene Meer …')] },
      { hour: 13, weather: 'rain', on: () => { if (tok.drift && tok.drift.rig) tok.drift.rig.root.visible = false; }, from: () => CL.top.clone().addScaledVector(CL.sea, 260).setY(5), to: () => CL.top.clone().addScaledVector(CL.sea, 330).setY(3), look: () => CL.top.clone().addScaledVector(CL.sea, 600).setY(0), dur: 5, fov: 52, sub: [narr('Drei Tage und Nächte trieb dich das Meer um die Insel …')] },
      // 19 – dawn off Shiohama: Sōbei casts his net – and hauls up a man
      { hour: 7.2, weather: 'mist', on: () => { const b = beachSpot(); const sea = V3(Math.sin(b.sea), 0, Math.cos(b.sea)); tok.bt = V3(b.x, 0, b.z).addScaledVector(sea, 45); tok.sea = sea;
          const boat = propMesh('boat'); boat.position.copy(tok.bt).setY(-.25); boat.rotation.y = b.sea + Math.PI / 2; scene.add(boat); tok.boat = boat; tmpMeshes.push(boat);
          const so = CHARS.sobei; if (so) { tok.so = so; so.where = null; const sp = tok.bt.clone().add(V3(0, .2, 0)); so.teleport(sp.x, .2, sp.z); so.floorY = .2; so.yaw = b.sea; so.play('netCast', 1); }
          const net = propMesh('netopen'); net.scale.setScalar(.2); scene.add(net); tok.net = net; tmpMeshes.push(net); tok.nt = 0;
          const fishes = []; for (let i = 0; i < 14; i++) { const f = propMesh('fish', { skin: i % 4 ? 0x9aa8b4 : 0xd8604a }); f.scale.setScalar(rr(.25, .4)); scene.add(f); fishes.push({ m: f, a: rand() * TAU, r: rr(1.5, 4), y: rr(-3.8, -1.5), s: rr(.4, 1) }); tmpMeshes.push(f); } tok.fishes = fishes;
          const d = tok.drift; tok.dp = tok.bt.clone().addScaledVector(sea, 4).setY(-3.2); if (d && d.rig) { d.rig.root.visible = true; d.floorY = tok.dp.y; d.teleport(tok.dp.x, tok.dp.y, tok.dp.z); } },
        from: () => tok.bt.clone().addScaledVector(tok.sea, -14).add(V3(6, 3.5, 0)), to: () => tok.bt.clone().addScaledVector(tok.sea, -10).add(V3(4, 2.6, 0)), look: () => tok.bt.clone().add(V3(0, 1.2, 0)), dur: 5, fov: 44,
        every: (dt) => { tok.nt += dt; const k = clamp((tok.nt - 1) / .8, 0, 1); const tgt = tok.bt.clone().addScaledVector(tok.sea, 4); tok.net.position.lerpVectors(tok.bt.clone().setY(1.6), tgt.setY(.05), k); tok.net.position.y += Math.sin(k * Math.PI) * 1.5; tok.net.scale.setScalar(.3 + k * 2.2); if (k >= 1 && !tok.nsp) { tok.nsp = 1; splash(tgt.setY(.05), 30, 1.1); SFX.splash && SFX.splash(.7); } },
        sub: [narr('Im Morgennebel warf ein alter Fischer sein Netz aus.')] },
      { on: () => { eyes(0, 0); blurView(5); tok.nt = 0; },
        pos: () => tok.dp.clone().add(V3(0, .35, 0)), look: () => tok.dp.clone().add(V3(.4, 4, 0)), dur: 6, fov: 70, noClip: true,
        every: (dt) => { tok.nt += dt; for (const f of tok.fishes) { f.a += dt * f.s; f.m.position.set(tok.dp.x + Math.cos(f.a) * f.r, f.y, tok.dp.z + Math.sin(f.a) * f.r); f.m.rotation.y = -f.a; }
          tok.net.position.set(tok.dp.x, Math.max(tok.dp.y + .4, -tok.nt * 1.2 + .05), tok.dp.z); tok.net.scale.setScalar(2.5 - Math.min(1.6, tok.nt * .35)); if (rand() < dt * 3) bubbles(tok.dp.clone().add(V3(0, .4, 0)));
          if (!tok.eyesOn) { tok.eyesOn = 1; eyeSeq([[1.2, 0], [.5, .35], [1.6, .42], [.3, .1], [.6, .38], [.8, .3], [.5, 0], [.8, .25], [.6, 0]]); } },
        sub: [['', '… Licht … Fische … ein Netz …']] },
      { on: () => { eyes(0, .4); tok.nt = 0; }, pos: () => tok.dp.clone().add(V3(0, .35, 0)), look: () => tok.dp.clone().add(V3(0, 6, 0)), dur: 3, fov: 70, noClip: true,
        every: (dt) => { tok.nt += dt; tok.dp.y = Math.min(-.2, tok.dp.y + dt * 1.2); const d = tok.drift; if (d) { d.floorY = tok.dp.y; d.teleport(tok.dp.x, tok.dp.y, tok.dp.z); } tok.net.position.set(tok.dp.x, tok.dp.y + .3, tok.dp.z); tok.net.scale.setScalar(.9); },
        sub: [['Sōbei', 'Schwer … das ist kein Thunfisch …']] },
      { on: () => { eyes(1, .8); blurView(0); if (tok.so) tok.so.play('netPull', 1, { loop: true }); const d = tok.drift; tok.dp = tok.bt.clone().add(V3(0, .5, 0)).addScaledVector(tok.sea, -1.2); if (d) { d.floorY = tok.dp.y; d.teleport(tok.dp.x, tok.dp.y, tok.dp.z); } splash(tok.bt.clone().addScaledVector(tok.sea, 2).setY(.1), 40, 1.2); tok.net.position.copy(tok.dp); },
        from: () => tok.bt.clone().addScaledVector(tok.sea, 5).add(V3(2, 2.2, 0)), look: () => tok.bt.clone().add(V3(0, .6, 0)), dur: 4, fov: 46,
        sub: [['Sōbei', 'Bei Ebisu! Ein Mensch – und er atmet noch!']] },
    ];
    await CINE.play(shots, tok, { keep: true, dissolve: true });
    // title card over black
    await fadeTo(1, 1.2); for (const a of tmp) if (!a.removed) a.destroy(); tmp.length = 0;
    await showTitleCard(5.5);
  } finally {
    for (const a of tmp) if (!a.removed) a.destroy(); if (iz) iz.keep = false; if (lib) lib.keep = false; G.introRunning = false; Object.assign(Q, QS); for (const m of tmpMeshes) scene.remove(m); eyes(1, 0); blurView(0); if (CHARS.sobei) { CHARS.sobei.clip = null; CHARS.sobei.floorY = null; }
    setWeather('clear', true); G.hour = 6.3; updateTimeOfDay(1); refreshEnv(); G.slowmo = 0;
    cineEnd(); if (!P.spawned) P.spawn(); P.state = 'move'; P.equipWeapon(SAVE.equip.cur || 'fists'); SAVE.introDone = true; fadeTo(0, 2.2);
  }
}
async function showTitleCard(sec = 5) {
  const t = $('titleCard'); t.classList.add('on'); SFX.titleHit(); setTimeout(() => $('tcPre').classList.add('on'), 300); await sleep(sec); t.classList.remove('on'); $('tcPre').classList.remove('on'); await sleep(1.2);
}
// ============================================================ MAIN STORY
const MAIN = [];
// ------------------------------------------------------------ M1
MAIN.push({ id: 'm01', act: 'Akt I · Das Meer gibt zurück', title: 'Gestrandet', desc: 'Du erwachst am Strand von Shiohama – sieben Tage nach der verlorenen Schlacht.', auto: true, start: () => SAVE.checkpoint, hint: 'Erwache.',
  steps: [
    async X => { // unconscious on the beach -> carried in a fishing net -> voices -> waking in the hut
      const P = PLAYER, bs = beachSpot(); const s = CHARS.sobei, hut = STORY.sobeiHut;
      const wp = V3(bs.x, 0, bs.z); wp.y = hAt(wp.x, wp.z); P.teleport(wp.x, wp.y, wp.z); P.yaw = bs.sea + Math.PI * .5; P.state = 'sleep'; G.hour = 6.6; setWeather('mist', true); setTimeout(() => setWeather('clear'), 40000);
      eyes(0, 0); blurView(7);
      const head = () => P.rig.bones.head.getWorldPosition(V3());
      const seaDir = V3(Math.sin(bs.sea), 0, Math.cos(bs.sea));
      const ride = { fn: null };
      if (s) { s.where = null; s.teleport(wp.x - seaDir.x * 16 + 3, hAt(wp.x - seaDir.x * 16 + 3, wp.z - seaDir.z * 16), wp.z - seaDir.z * 16); s.where = { pos: wp.clone().addScaledVector(seaDir, -1.1).add(V3(.6, 0, 0)) }; }
      await X.cine([
        { // lying in Sōbei's boat while he sculls to the beach – seen through heavy eyelids
          on: () => { const boat = propMesh('boat'); scene.add(boat); X.cleanups.push(() => scene.remove(boat)); const b0 = V3(wp.x, 0, wp.z).addScaledVector(seaDir, 32), b1 = V3(wp.x, 0, wp.z).addScaledVector(seaDir, 2.5); let bt = 0; P.grabbedBy = { carried: true };
            ride.fn = dt => { bt += dt; const p = b0.clone().lerp(b1, easeOut(Math.min(1, bt / 9.5))); boat.position.set(p.x, surfaceAt(p.x, p.z) - .25, p.z); boat.rotation.set(Math.sin(G.time * 1.1) * .03, bs.sea + Math.PI, Math.sin(G.time * .9) * .04);
              P.pos.set(p.x, boat.position.y + .55, p.z); P.yaw = bs.sea + Math.PI / 2; P.rig.root.position.copy(P.pos); P.rig.root.rotation.y = P.yaw; applyPoseToRig(P.rig, LIE); updateFace(P.rig, G.dt, null);
              if (s) { const st = p.clone().addScaledVector(seaDir, 1.9); s.teleport(st.x, boat.position.y + .45, st.z); s.floorY = boat.position.y + .45; s.yaw = bs.sea + Math.PI; const r = Math.sin(G.time * 3) * .5 + .5; s.forcePose = mixPose(POSES.netPull1, POSES.netPull2, r, s._rowP || (s._rowP = copyPose(RELAX, pose({})))); } };
            eyeSeq(eyeStruggle(3, .4)); },
          pos: () => { ride.fn && ride.fn(G.dt); return head().add(V3(0, .3, 0)); }, look: () => s ? s.pos.clone().setY(s.pos.y + 2.4) : head().add(V3(0, 4, 0)), dur: 10, fov: 62, cut: 0, noClip: true, warm: true,
          after: () => { ride.fn = null; P.grabbedBy = null; if (s) { s.forcePose = null; s.floorY = null; } P.teleport(wp.x, wp.y, wp.z); P.state = 'sleep'; }, sub: [['', 'Wellen … ein Ruder knarrt …'], ['', '… Möwen.']] },
        { pos: () => head().add(V3(0, .3, 0)), look: () => s.pos.clone().setY(s.pos.y + 1.5), dur: 7, fov: 55, cut: 0, on: () => { s.where = { pos: wp.clone().add(V3(.9, 0, .6)), pose: POSES.kneel }; eyeSeq([[.8, 0], [.5, .3], [.2, .5], [1.6, .42], [.2, .15], [.25, .4], [.6, 0]].concat(eyeStruggle(1, .35))); }, sub: [['Sōbei', 'So, wir sind an Land. Halt durch, Junge.'], ['Sōbei', 'Gorō! Bring das Netz! Wir tragen ihn ins Haus!']] },
      ]);
      // two fishermen carry him in a net
      const g = X.npc({ name: 'Gorō', label: 'Fischer', sex: 'm', outfit: 'fisher', seed: 72, x: wp.x + 2, z: wp.z + 2 }); g.talkable = false;
      const dir = V3(hut.doorWorld.x - wp.x, 0, hut.doorWorld.z - wp.z).normalize(); const net = makeNet();
      s.where = null; s.carryArms = true; g.carryArms = true; s.walkSpeed = 1.05; g.walkSpeed = 1.05;
      s.teleport(wp.x + dir.x * 1.4, wp.y, wp.z + dir.z * 1.4); g.teleport(wp.x - dir.x * 1.4, wp.y, wp.z - dir.z * 1.4);
      s.where = { pos: wp.clone().addScaledVector(dir, 40) }; P.grabbedBy = { carried: true }; scene.add(net);
      X.cleanups.push(() => { scene.remove(net); P.grabbedBy = null; if (s) { s.carryArms = false; } });
      const carry = () => { g.where = { pos: s.pos.clone().addScaledVector(dir, -2.6) }; const m = s.pos.clone().lerp(g.pos, .5); const yaw = Math.atan2(-(s.pos.x - g.pos.x), -(s.pos.z - g.pos.z)); P.pos.set(m.x, m.y + .62 + Math.sin(G.time * 5.5) * .04, m.z); P.yaw = yaw + Math.PI; P.rig.root.position.copy(P.pos); P.rig.root.rotation.y = P.yaw; const p = copyPose(LIE); p.head[1] = Math.sin(G.time * 1.3) * .25; p.lSh[0] -= .5; p.rSh[0] -= .4 + Math.sin(G.time * 5.5) * .15; applyPoseToRig(P.rig, p); updateFace(P.rig, G.dt, null); net.position.copy(P.pos); net.rotation.y = P.yaw; };
      // first person only: through half-open lids you see the net mesh and the dark shapes of the two carriers against the sky
      await X.cine([
        { pos: () => { carry(); return head().add(V3(0, .22, 0)); }, look: () => s.pos.clone().setY(s.pos.y + 2.6), dur: 8, fov: 66, cut: 0, noClip: true, shake: .35, on: () => { blurView(4); eyeSeq(eyeStruggle(3, .32)); }, sub: [['Gorō', 'Schwer wie ein nasser Ochse, der Junge …'], ['Sōbei', 'Halt das Netz gerade. Siehst du das Wappen? Er ist ein Hayate.']] },
        { pos: () => { carry(); return head().add(V3(0, .22, 0)); }, look: () => g.pos.clone().setY(g.pos.y + 3.2), dur: 6, fov: 70, cut: 0, noClip: true, shake: .3, on: () => eyeSeq([[.6, 0], [.4, .25], [1.4, .3], [.3, .1], [.8, .28], [.6, 0], [1.2, 0], [.4, .2], [.5, 0]]), sub: [['Gorō', 'Sieben Tage im Meer … und er lebt. Das ist kein gewöhnlicher Mensch.'], ['Sōbei', 'Still jetzt. Bring ihn ins Haus.']] },
      ]);
      // inside the hut: voices before the eyes open
      eyes(0, .8); await X.wait(1); scene.remove(net); P.grabbedBy = null; s.carryArms = false; g.carryArms = false;
      const bed = hut.local(-.8, -.5); P.teleport(bed.x, bed.y + .05, bed.z); P.yaw = hut.rot; P.state = 'sleep';
      s.where = inside(hut, .9, -1.2, { pose: SEIZA }); s.teleport(s.where.pos.x, s.where.pos.y, s.where.pos.z); g.where = inside(hut, 1.4, .4, { pose: SEIZA }); g.teleport(g.where.pos.x, g.where.pos.y, g.where.pos.z);
      const o = X.npc({ name: 'Otsuru', label: 'Fischersfrau', sex: 'f', outfit: 'woman', seed: 71, x: hut.local(-1.4, .6).x, z: hut.local(-1.4, .6).z, y: hut.fy }); o.where = inside(hut, -1.6, .7, { pose: SEIZA }); o.talkable = false;
      await X.cine([{ pos: () => head().add(V3(0, .25, 0)), look: () => s.pos.clone().setY(s.pos.y + 1.1), dur: 11, fov: 55, indoor: true, cut: 0, on: () => eyes(0, .1), sub: [['Gorō', '… sieben Nächte. Sie sagen, bei Kurotetsu hat das ganze Heer des Fürsten gebrannt.'], ['Otsuru', 'Und der Fürst?'], ['Gorō', 'Gefangen. Ein Verräter soll Kurogane die Flanke geöffnet haben.'], ['Otsuru', 'Und jetzt holen sich die Roten Krähen alles, was übrig ist …'], ['Sōbei', 'Psst! Er bewegt sich.']] },
        { pos: () => head().add(V3(0, .3, 0)), look: () => s.pos.clone().setY(s.pos.y + 1.1), dur: 3.5, fov: 50, indoor: true, cut: 0, on: () => { blurView(3); eyeSeq([[.3, .4], [.5, 0], [.5, .8], [.4, .6], [.3, 1]]); setTimeout(() => blurView(0), 2200); } }]);
      // fixed overview camera in the corner of the hut: everyone in view, you see who speaks
      const hutCam = { pos: hut.local(hut.w / 2 - .45, hut.d / 2 - .5).setY(hut.fy + 2.25), look: hut.local(-.5, -.6).setY(hut.fy + .7), fov: 62 };
      const EXH = copyPose(SIT_CROSS, pose({})); EXH.spine[0] += .32; EXH.chest[0] += .12; EXH.head[0] += .38; EXH.rSh[0] = -.35; EXH.lSh[0] = -.35; EXH.rEl[0] = -.6; EXH.lEl[0] = -.6;
      await X.cine([{ pos: () => hutCam.pos, look: () => hutCam.look, dur: 3.6, fov: 62, indoor: true, noClip: true, on: () => { P.state = 'emote'; P.play('wake', .42); } }]);
      P.clip = null; P.state = 'sit'; P.forcePose = EXH;   // sits up slowly, still exhausted – stands only after the sword is his
      cineBegin(); CINE.cam.pos.copy(hutCam.pos); CINE.cam.look.copy(hutCam.look); CINE.cam.fov = 60; X.cleanups.push(() => { if (G.cine) cineEnd(); P.forcePose = null; });
      await X.talk([[s, 'Langsam, langsam. Ich hab dich heute früh mit dem Netz aus dem Meer gezogen – halb ertrunken.'], ['P', 'Wo … bin ich?'], [s, 'In Shiohama. In meiner Hütte. Ich bin Sōbei, nur ein alter Fischer.'], [g, 'Du hast das Wappen der Hayate auf dem Ärmel. Du warst bei Kurotetsu, oder?'], ['P', 'Mein Vater … die Schlacht … dann bin ich von den Klippen gestürzt.'], [s, 'Das Meer hat dich sieben Nächte behalten und dann zurückgegeben. Die Götter wollen etwas von dir.']], { fixed: hutCam });
      // Sōbei stands up, takes the sword from the chest and hands it over with both hands
      await X.talk([[s, 'Warte. Bleib sitzen. Eins noch.']], { fixed: hutCam });
      s.where = inside(hut, 1.5, -1.6); await X.until(() => !s.unsit && Math.hypot(s.pos.x - s.where.pos.x, s.pos.z - s.where.pos.z) < .7, 6);
      const sw = makeWeaponModel('rusty_katana'); s.play('pickup', 1); await X.wait(.45); s.rig.hand.r.add(sw); sw.position.set(0, 0, 0); sw.rotation.set(0, 0, 0); await X.wait(.9);
      s.where = { pos: P.pos.clone().addScaledVector(V3(Math.sin(hut.rot), 0, Math.cos(hut.rot)), 1.1), b: hut, yaw: hut.rot + Math.PI }; await X.until(() => Math.hypot(s.pos.x - s.where.pos.x, s.pos.z - s.where.pos.z) < .5, 5);
      const twoHands = () => { if (!s.rig || sw.parent !== scene) return; const r = s.rig.hand.r.getWorldPosition(V3()), l = s.rig.hand.l.getWorldPosition(V3()); const d = l.sub(r); d.normalize(); sw.position.copy(r).addScaledVector(d, -.2); sw.lookAt(sw.position.clone().add(d)); };
      s.play('offer', 1, { hold: true }); P.state = 'sit'; P.yaw = Math.atan2(s.pos.x - P.pos.x, s.pos.z - P.pos.z);
      await X.cine([
        { on: () => { scene.attach(sw); }, pos: () => hutCam.pos, look: () => s.pos.clone().lerp(P.pos, .5).setY(hut.fy + 1), dur: 4.5, fov: 55, noClip: true, indoor: true, every: twoHands, sub: [['Sōbei', 'Das hing noch an deinem Gürtel, als wir dich fanden. Rostig – aber eine Klinge ist eine Klinge.']] },
        { on: () => { P.forcePose = null; P.state = 'emote'; P.play('receive', 1); setTimeout(() => { scene.remove(sw); s.clip = null; if (!SAVE.inv.weapons.includes('rusty_katana')) SAVE.inv.weapons.push('rusty_katana'); SAVE.equip.w1 = 'rusty_katana'; PLAYER.equipWeapon('w1'); PLAYER.draw(); SFX.sheath && SFX.sheath(); }, 900); }, pos: () => hutCam.pos, look: () => P.pos.clone().setY(P.pos.y + .9), dur: 4.2, fov: 48, noClip: true, indoor: true, every: twoHands, sub: [[SETTINGS.char.name, 'Die Klinge meines Vaters … nein. Meine.']] },
      ]);
      await X.talk([[s, 'Ruh dich aus. Dann geh nach Aoyama, zu deiner Mutter. Sie hält dich für tot.']], { fixed: hutCam }); cineEnd();
      if (!SAVE.inv.weapons.includes('rusty_katana')) SAVE.inv.weapons.push('rusty_katana'); SAVE.equip.w1 = 'rusty_katana'; if (!PLAYER.weapon) PLAYER.equipWeapon('w1'); PLAYER.draw(); addItem('tea', 2); notify('Erhalten: Rostiges Katana, Heilkräutertee ×2', 'blue');
      g.keepAfter = false; o.keepAfter = false; P.state = 'move'; eyes(1, 0); blurView(0);
      hint(IS_TOUCH ? 'Bewegen: linker Stick · Kamera: rechter Bildschirmrand' : 'Bewegen: WASD · Springen: Leertaste · Schleichen: Shift halten · Sprinten: zweimal W oder ' + INPUT.glyph('sprint') + ' · Umsehen: Maus · Waffen: 1–4 / Mausrad · Inventar: ' + INPUT.glyph('inventory') + ' · Benutzen: ' + INPUT.glyph('interact') + ' oder Rechtsklick · Heilen: ' + INPUT.glyph('heal'));
    },
    async X => { // bandit raid
      const sh = LOC.shiohama, hut = STORY.sobeiHut; const outP = hut.doorWorld.clone().addScaledVector(V3(Math.sin(hut.rot), 0, Math.cos(hut.rot)), 3.5); outP.y = hAt(outP.x, outP.z);
      const c = freeSpot(V3(sh.x + 10, 0, sh.z + 20), 8); const list = [];
      await X.goto(outP, 2.5, 'Draußen schreit jemand! Geh hinaus'); await X.until(() => !hut.inside(PLAYER.pos, .2), 4);
      ['bandit', 'bandit_tanto', 'bandit', 'bandit_spear'].forEach((t, i) => { const p = freeSpot(c, 6); list.push(X.enemy(t, p.x, p.z, { group: 'raid', mode: 'idle', post: { x: p.x, z: p.z } })); });
      const vic = X.npc({ name: 'Otsuru', label: 'Fischersfrau', sex: 'f', outfit: 'woman', seed: 71, x: c.x + 1.5, z: c.z }); vic.where = { pos: V3(c.x + 1.5, 0, c.z), pose: POSES.cower };
      // the crows face the woman first; on the second line they turn round and spot the hero
      for (const e of list) { e.mode = 'cine'; e.yaw = Math.atan2(vic.pos.x - e.pos.x, vic.pos.z - e.pos.z); }
      const tokSpot = { t: 0 }; const P0 = PLAYER; const pc = () => P0.pos.clone().setY(P0.pos.y + 1.2);
      await X.cine([
        { from: () => P0.pos.clone().lerp(c, .35).add(V3(0, 2.6, 0)), to: () => c.clone().lerp(P0.pos, .25).add(V3(1.5, 2.1, 1.5)), look: () => c.clone().setY(c.y + 1.2), dur: 4.2, fov: 44, sub: [['Rote Krähe', 'Der Reis gehört dem Eisernen Mond, Weib! Und alles andere uns!']] },
        { on: () => { tokSpot.t = 0; }, from: () => c.clone().add(V3(0, 0, 0)).addScaledVector(V3(c.x - P0.pos.x, 0, c.z - P0.pos.z).normalize(), 3.5).setY(c.y + 1.9), look: () => pc(), dur: 3.6, fov: 40,
          every: (dt) => { tokSpot.t += dt; list.forEach((e, i) => { if (tokSpot.t > .3 + i * .25) { e.yaw = dampAngle(e.yaw, Math.atan2(P0.pos.x - e.pos.x, P0.pos.z - e.pos.z), 5, dt); e.lookAt = P0.pos; } }); },
          sub: [['Rote Krähe', 'He – wer ist der Kerl da?'], ['Rote Krähe', 'Ein Samurai?! Schnappt ihn euch!']] }]);
      for (const e of list) e.mode = 'idle';
      for (const e of list) { e.becomeAware(PLAYER); }
      hint((IS_TOUCH ? 'Tippe ANGRIFF' : 'Linksklick') + ': leichter Angriff · ' + (IS_TOUCH ? 'SCHWER' : INPUT.glyph('heavy')) + ': schwerer Angriff · ' + (IS_TOUCH ? 'BLOCK' : 'Rechtsklick') + ' im letzten Moment: PARIEREN · ' + (IS_TOUCH ? 'ROLLE' : INPUT.glyph('dodge')) + ': ausweichen · ' + (IS_TOUCH ? 'TRITT' : INPUT.glyph('kick')) + ': Tritt bricht Deckung.');
      await X.killAll(list, 'Vertreibe die Roten Krähen', { count: true });
      vic.where = { pos: V3(c.x + 1.5, 0, c.z) }; await X.wait(1);
      await X.talk([[vic, 'Ihr … Ihr habt uns gerettet! Wer seid Ihr?'], ['P', 'Ein Hayate. Mehr muss niemand wissen.'], [CHARS.sobei, 'Hah! Wie dein Vater. Die Krähen werden wiederkommen – aber heute nicht.']]);
      addHonor(3, 'Shiohama verteidigt');
    },
    async X => { // to Aoyama
      hint('Wenn du Gegner verschonst, gewinnst du Ehre. Hinrichten bringt Schatten. Deine Ehre verändert, wie die Insel dich sieht – und wie die Geschichte endet.');
      const A = LOC.aoyama; await X.goto(V3(A.x, A.h, A.z), A.r * .7, 'Reise nach Aoyama, in dein Heimatdorf (Norden)');
    },
  ], reward: { xp: 80, money: 30 } });
// ------------------------------------------------------------ M2
MAIN.push({ id: 'm02', act: 'Akt I · Das Meer gibt zurück', title: 'Heimkehr', desc: 'Aoyama, das Dorf deiner Kindheit – und eine Mutter, die nicht mehr hoffte.', auto: true, start: () => V3(LOC.aoyama.x, 0, LOC.aoyama.z), hint: 'Geh nach Hause.',
  steps: [
    async X => {
      const A = LOC.aoyama, home = SITES.home, c = CHARS.chiyo;
      await X.cine([{ orbit: { c: V3(A.x, A.h, A.z), a0: 2.2, a1: 2.9, r0: 140, r1: 100, h0: 45, h1: 28 }, dur: 8, fov: 44, sub: [['', 'Aoyama. Reisterrassen, Rauch aus den Küchen, das Klappern der Webstühle.'], ['', 'Alles wie früher – nur die Menschen schauen zu Boden.']] }]);
      await X.goto(home.doorWorld, 3.3, 'Geh nach Hause – zum Haus der Familie Hayate');
      await X.goto(home.doorInside, 1.6, 'Tritt ein', { inside: home });
      await X.talk([[c, '…' + SAVE.name + '? Bei allen Göttern … mein Kind!'], ['P', 'Mutter. Ich bin zurück.'], [c, 'Sie sagten, ihr wärt alle gefallen. Dein Vater … du …'], [c, 'Und jetzt … Hana. Sie haben Hana genommen.'], ['P', 'Wer?'], [c, 'Die Roten Krähen. Vor drei Tagen. Wir konnten die Reissteuer nicht zahlen, also nahmen sie Mädchen als „Pfand“.'], [c, 'Genzō sagt, man kann nichts tun. Aber du … du bist ein Hayate.'], [c, 'Nimm dies. Mein Omamori. Es hat deinen Vater zwanzig Jahre beschützt.']]);
      addItem('omamori', 1); PLAYER.resolve = Math.min(PLAYER.maxResolve() + 1, PLAYER.resolve + 1); notify('Erhalten: Omamori der Mutter (+1 Entschlossenheit)', 'blue');
    },
    async X => { const g = CHARS.genzo; await X.goto(SITES.elder.doorWorld, 3, 'Sprich mit dem Ältesten Genzō'); await X.reach(g, 2.6, 'Sprich mit dem Ältesten Genzō');
      await X.talk([[g, 'Der junge Hayate … lebendig. Das Meer hat Humor.'], ['P', 'Wo bringen die Krähen die Mädchen hin?'], [g, 'Ihr Lager liegt östlich, hinter den Goldenen Feldern. Ihr Anführer heißt Karasu – ein Schlächter mit einem Lächeln.'], [g, 'Heikichi, der Reisbauer, hat sie in jener Nacht gesehen. Er arbeitet auf den Terrassen südlich des Dorfes.'], [g, 'Und ' + SAVE.name + ' … geh nicht ohne bessere Ausrüstung. Gonbei, unser Schmied, hat noch Klingen versteckt.']]);
      hint('Händler und Schmiede findest du in jedem Dorf. Sprich sie an und wähle „Handeln“. Mon bekommst du von Banditen, Missionen und durch Verkauf von Fellen.'); },
    async X => { const h = CHARS.heikichi; await X.reach(h, 3, 'Finde Heikichi auf den Reisfeldern');
      await X.talk([[h, 'Ihr seid Takamoris Sohn? Dann hört gut zu.'], [h, 'In jener Nacht kamen sechs Reiter. Sie trugen Fackeln und rote Tücher. Hana schrie Euren Namen.'], [h, 'Sie ritten nach Osten, durch die Felder, nicht über die Straße. Ihre Spuren sind noch da – wenn man weiß, wie man schaut.']]);
      hint('Fährtensinn (' + INPUT.glyph('focus') + '): Spuren, Feinde und Tiere werden kurz hervorgehoben.'); },
  ], reward: { xp: 60 } });
// ------------------------------------------------------------ M3
MAIN.push({ id: 'm03', act: 'Akt I · Das Meer gibt zurück', title: 'Spuren im Reis', desc: 'Die Entführer ritten nach Osten. Folge ihren Spuren.', auto: true, start: () => PLAYER.pos.clone(),
  steps: [
    async X => {
      const from = CHARS.heikichi.pos.clone(); const farm = (SITES.farms || []).slice().sort((a, b) => Math.hypot(a.x - LOC.crows.x, a.z - LOC.crows.z) - Math.hypot(b.x - LOC.crows.x, b.z - LOC.crows.z))[0];
      const to = farm ? V3(farm.x, 0, farm.z) : V3(LOC.fields.x + 200, 0, LOC.fields.z + 100); STORY.m3farm = farm;
      const n = 7; for (let i = 1; i <= n; i++) { const t = i / (n + 1); const p = V3(lerp(from.x, to.x, t) + Math.sin(i * 2.3) * 25, 0, lerp(from.z, to.z, t) + Math.cos(i * 1.7) * 25); const q = freeSpot(p, 15); for (let k = 0; k < 7; k++) { const tx = q.x + rr(-2, 2) + k * .6, tz = q.z + rr(-2, 2); addDecal(2, tx, tz, .72, rand() * TAU, hAt(tx, tz), 900); } await X.goto(q, 7, 'Folge den Hufspuren (' + i + '/' + n + ')', { silent: i > 1 }); if (i === 3) hint('Die Spuren führen zu einem Gehöft. Halte dich bereit.'); }
    },
    async X => { const farm = STORY.m3farm; const barn = farm && farm.b ? farm.b.find(b => b.T.beds !== undefined) || farm.b[0] : null; const pos = barn ? barn.doorWorld : gp(LOC.fields.x + 200, LOC.fields.z + 100);
      await X.goto(pos, 3, 'Untersuche das verlassene Gehöft');
      const wp = barn ? barn.local(0, 0) : pos; const w = X.npc({ name: 'Verwundeter Bandit', label: 'Rote Krähe', sex: 'm', outfit: 'bandit', seed: 333, x: wp.x, z: wp.z, colors: { band: '#8a1a10' } }); w.where = barn ? inside(barn, 0, 0, { pose: LIE }) : { pos: wp, pose: LIE };
      if (barn) await X.goto(barn.doorInside, 1.6, 'Geh hinein', { inside: barn });
      await X.reach(w, 2.5, 'Jemand stöhnt drinnen …');
      await X.talk([[w, 'Nicht … nicht töten … Sie haben mich zurückgelassen. Wundfieber.'], ['P', 'Wo ist das Mädchen aus Aoyama?'], [w, 'Im Lager … bei Karasu. Er will sie an die Kurozame verkaufen – Piraten aus Umibe.']]);
      const c = await X.choice('Was tust du mit dem Verwundeten?', [{ t: 'Gib ihm deinen Tee und versorge die Wunde', d: 'Er wird es dir danken.', tag: 'honor' }, { t: 'Droh ihm mit dem Schwert', d: 'Angst löst Zungen schneller.', tag: 'shadow' }]);
      if (c === 0) { if (invCount('tea') > 0) addItem('tea', -1); addHonor(4, 'Barmherzigkeit'); SAVE.story.flags.backdoor = true; await X.talk([[w, '…Warum? Ich bin eine Krähe.'], ['P', 'Und ich ein Mensch.'], [w, 'Dann hör zu: An der Nordseite des Lagers ist die Palisade morsch. Dort kommt man ungesehen hinein.']]); }
      else { addHonor(-3, 'Drohung'); await X.talk([[w, 'Schon gut! Schon gut! Die Wachen wechseln bei Sonnenuntergang. Mehr weiß ich nicht!']]); }
    },
    async X => { const C = LOC.crows; const vp = freeSpot(V3(C.x - 70, 0, C.z - 30), 20);
      await X.goto(vp, 10, 'Beobachte das Lager der Roten Krähen von der Anhöhe aus');
      await X.cine([{ orbit: { c: V3(C.x, hAt(C.x, C.z) + 2, C.z), a0: Math.atan2(vp.z - C.z, vp.x - C.x) - .3, a1: Math.atan2(vp.z - C.z, vp.x - C.x) + .3, r0: 70, r1: 55, h0: 22, h1: 16 }, dur: 7, fov: 40, sub: [['', 'Palisaden, Zelte, Feuer. Und irgendwo dazwischen: Hana.'], ...(SAVE.story.flags.backdoor ? [['', 'Die morsche Stelle im Norden – dort könnte man hineinschleichen.']] : [])] }]);
      hint('Ducken (' + INPUT.glyph('crouch') + ') macht dich leise. Im hohen Gras bist du fast unsichtbar. Von hinten oder unbemerkt: Attentat mit ' + INPUT.glyph('interact') + '.');
    },
  ], reward: { xp: 70 } });
// ------------------------------------------------------------ M4
MAIN.push({ id: 'm04', act: 'Akt I · Das Meer gibt zurück', title: 'Das Lager der Krähen', desc: 'Befreie die Gefangenen. Finde Hana. Stelle Karasu.', auto: true, start: () => PLAYER.pos.clone(),
  steps: [
    async X => {
      const C = LOC.crows; const prisoners = []; const spots = [[-14, -2], [6, 10], [14, -12]];
      for (let i = 0; i < 3; i++) { const p = freeSpot(V3(C.x + spots[i][0], 0, C.z + spots[i][1]), 3); const n = X.npc({ name: ['Kiku', 'Rokurō', 'Natsu'][i], label: 'Gefangene', sex: i === 1 ? 'm' : 'f', outfit: i === 1 ? 'farmer' : 'woman', seed: 500 + i, x: p.x, z: p.z }); n.where = { pos: p, pose: POSES.kneel || SEIZA }; prisoners.push(n); }
      const ties = prisoners.map(n => X.spot(n.pos, 'Fesseln durchschneiden', 2));
      X.obj('Befreie die Gefangenen (0/3)', prisoners[0].pos);
      await X.until(() => { let k = 0; ties.forEach((s, i) => { if (!s.done) return; k++; if (!s.handled) { s.handled = true; const n = prisoners[i]; n.where = { pos: freeSpot(V3(C.x - 60, 0, C.z - 60), 10), run: true }; n.say('Danke! Möge Hachiman Euch schützen!'); addHonor(2); SFX.cloth(); } }); const next = prisoners.find((n, i) => !ties[i].done); if (next && X.marker) X.marker.pos = next.pos; $('mObj').textContent = 'Befreie die Gefangenen (' + k + '/3)'; return k === 3; });
      await X.talk([[prisoners[0], 'Das Mädchen aus Aoyama? Hana? Sie ist nicht mehr hier!'], [prisoners[0], 'Gestern kamen Männer mit Haifisch-Tätowierungen. Sie brachten sie nach Umibe, zum Hafen.']]);
    },
    async X => { // Karasu
      const C = LOC.crows; const p = freeSpot(V3(C.x, 0, C.z), 4); const k = X.enemy('karasu', p.x, p.z, { group: 'crows', name: 'Karasu' }); const dead = bossDefeat(k, .1);
      await X.cine([{ from: () => k.pos.clone().add(V3(4, 1.8, 4)), look: headOf(k, 1.6), dur: 4.5, fov: 36, sub: [['Karasu', 'Du bist also der Geist, der meine Krähen rupft.'], ['Karasu', 'Hayates Brut. Dein Vater hat auch geglaubt, er sei etwas Besonderes.']] }]);
      k.becomeAware(PLAYER); X.bossBar(k);
      await X.until(dead); freeze([k]); k.immortal = false;
      for (const e of ACTORS) if (e.alive && e.group === 'crows' && e !== k && e.kind === 'enemy') { if (rand() < .5) e.surrender(); else { e.mode = 'flee'; } }
      k.state = 'move'; k.cinePose = POSES.kneel || SEIZA; if (k.weapon) { k.holster(); }
      await X.talk([[k, '*keucht* …Na los. Worauf wartest du? Bring es zu Ende.']]);
      const c = await X.choice('Karasu kniet vor dir.', [{ t: 'Verschone ihn', d: '„Geh. Und kehre nie zurück.“', tag: 'honor' }, { t: 'Richte ihn hin', d: 'Für Hana. Für Aoyama.', tag: 'shadow' }]);
      if (c === 0) { SAVE.story.flags.karasuSpared = true; addHonor(8, 'Karasu verschont'); await X.talk([[k, '…Verschont. Von einem Hayate.'], [k, 'Ich schulde dir ein Leben, Junge. Ich vergesse keine Schulden.']]); k.team = 'civil'; k.kind = 'npc'; k.talkable = false; k.data.spared = true; k.mode = 'flee'; k.inactive = false; }
      else { SAVE.story.flags.karasuKilled = true; addHonor(-5, 'Karasu hingerichtet'); PLAYER.yaw = Math.atan2(k.pos.x - PLAYER.pos.x, k.pos.z - PLAYER.pos.z); startAttack(PLAYER, 'heavy'); await X.wait(.45); killActor(k, PLAYER, { dir: V3(Math.sin(PLAYER.yaw), 0, Math.cos(PLAYER.yaw)), heavy: true }); await X.wait(1.2); }
      SAVE.story.flags.crowsCleared = true;
    },
    async X => { const g = CHARS.genzo; await X.goto(SITES.elder.doorWorld, 3, 'Kehre nach Aoyama zurück und berichte Genzō'); await X.reach(g, 2.6, 'Berichte Genzō');
      await X.talk([[g, 'Die Krähen sind zerschlagen? Bei den Ahnen …'], ['P', 'Aber Hana ist nicht dort. Piraten haben sie nach Umibe gebracht.'], [g, 'Die Kurozame. Ihr Schiff ist eine schwimmende Festung, und sie dienen dem Mond.'], [g, 'Nimm dies – der Bogen meines Sohnes. Er braucht ihn nicht mehr.'], [g, 'Und noch etwas: Die Miko des Windschreins auf dem Kazeyama hat nach dir gefragt. Sie sagt, der Wind kennt deinen Namen.']]);
      if (!SAVE.inv.weapons.includes('hankyu')) SAVE.inv.weapons.push('hankyu'); SAVE.equip.bow = 'hankyu'; addItem('arrows', 25); notify('Erhalten: Hankyū-Bogen, 25 Pfeile (Taste 3)', 'blue');
    },
  ], reward: { xp: 250, money: 200 } });
// ------------------------------------------------------------ M5
MAIN.push({ id: 'm05', act: 'Akt I · Das Meer gibt zurück', title: 'Der Schrein der Winde', desc: 'Auf dem Gipfel des Kazeyama wartet die Miko Aoi.', start: () => SITES.spots.shrineFront, startR: 30, hint: 'Steig hinauf zum Schrein der Winde auf dem Kazeyama.',
  steps: [
    async X => { const a = CHARS.aoi; await X.reach(a, 3, 'Sprich mit der Miko Aoi');
      await X.talk([[a, 'Du bist gekommen. Der Wind hat es mir zugeflüstert.'], ['P', 'Ich suche meine Schwester, nicht Orakel.'], [a, 'Und du wirst sie finden. Aber der Mond, gegen den du kämpfst, ist älter als Kurogane.'], [a, 'Knie vor dem Schrein nieder. Wenn die Ahnen dich würdig finden, schenken sie dir ihren Segen.']]); },
    async X => { const S = SITES.spots.shrineFront; const altar = SITES.shrine ? SITES.shrine.doorWorld : S;
      await X.interact(altar, 'Vor dem Schrein meditieren', 'Meditiere vor dem Schrein');
      PLAYER.state = 'sit'; await fadeTo(1, 1); G.hour = 19.4; setWeather('mist', true); updateTimeOfDay(1); refreshEnv(); await X.wait(.3); await fadeTo(0, 1.5); PLAYER.state = 'move';
      await X.talk([['', 'Nebel steigt auf. Gestalten formen sich darin – Krieger aus einer anderen Zeit.'], ['Geisterkrieger', 'Zeig uns, wessen Blut in dir fließt.']]);
      for (let w = 0; w < 3; w++) { const p = freeSpot(V3(S.x + Math.cos(w * 2) * 10, 0, S.z + Math.sin(w * 2) * 10), 4); const e = X.enemy('spirit', p.x, p.z, { group: 'spirit' + w }); e.becomeAware(PLAYER); e.data.xp = 60; await X.killAll([e], 'Besiege die Geisterkrieger (' + (w + 1) + '/3)'); if (e.glow) { const i = LIGHTS.emitters.indexOf(e.glow); if (i >= 0) LIGHTS.emitters.splice(i, 1); } await X.wait(1.2); }
      setWeather('clear');
    },
    async X => { const a = CHARS.aoi;
      await X.talk([[a, 'Die Ahnen haben dich gesehen. Sie bieten dir ihre Gaben an. Wähle weise – eine Gabe begleitet dich für immer.']]);
      const c = await X.choice('Der Segen der Ahnen', [{ t: 'Segen des Berges', d: '+50 maximales Leben. Unerschütterlich wie Fels.', tag: 'Ausdauer' }, { t: 'Segen des Windes', d: '+30 % Schwertschaden. Schnell und scharf wie ein Sturm.', tag: 'Angriff' }, { t: 'Segen der Flamme', d: 'Ki lädt 50 % schneller – mehr Heilungen und Spezialtechniken.', tag: 'Geist' }]);
      SAVE.story.flags.blessing = ['mountain', 'wind', 'flame'][c]; PLAYER.maxHp = PLAYER.calcMaxHp(); PLAYER.hp = PLAYER.maxHp; SFX.bell(); sparks(PLAYER.pos.clone().setY(PLAYER.pos.y + 1), 60, c === 2 ? [1, .5, .2] : c === 1 ? [.6, .8, 1] : [.9, .85, .7]);
      await X.talk([[a, ['Der Berg', 'Der Wind', 'Die Flamme'][c] + ' wählt dich. Möge er dich durch die Nacht tragen.'], [a, 'Und nun höre: Kurogane schmiedet aus Sterneneisen Waffen. Der Stern fiel einst auf diese Insel – er gehört allen, nicht einem.'], [a, 'Deine Schwester ist in Umibe. Geh zum Hafen. Frag in der Izakaya nach Yuki – sie weiß alles, was Geld kaufen kann.']]); },
  ], reward: { xp: 200, skill: 1 } });
// ------------------------------------------------------------ M6
MAIN.push({ id: 'm06', act: 'Akt II · Die Hafenstadt', title: 'Umibe', desc: 'Die Hafenstadt ist voller Piraten, Händler und Spione.', start: () => V3(LOC.umibe.x, 0, LOC.umibe.z), startR: 200, hint: 'Reise nach Osten zur Hafenstadt Umibe.',
  steps: [
    async X => { const U = LOC.umibe; const kz = SITES.ships.find(s => s.name === 'Kurozame');
      await X.cine([{ from: V3(U.x - 160, 45, U.z + 120), to: V3(U.x - 60, 25, U.z + 40), look: V3(U.x + 40, 4, U.z), dur: 7, fov: 44, sub: [['', 'Umibe. Das Tor zum Festland. Hier wird alles verkauft – auch Menschen.']] }, ...(kz ? [{ from: V3(kz.x + 40, 14, kz.z + 40), to: V3(kz.x + 28, 9, kz.z + 30), look: V3(kz.x, 6, kz.z), dur: 5, fov: 40, sub: [['', 'Und dort, im Hafen: die Kurozame. Ein schwarzes Schiff mit einem Hai am Bug.']] }] : [])]);
      const iz = bOf('umibe', 'izakaya'); await X.goto(iz.doorWorld, 3.3, 'Finde die Izakaya „Zum Grünen Krug“'); await X.goto(iz.doorInside, 1.6, 'Tritt ein', { inside: iz });
      const u = CHARS.ume; await X.reach(u, 3, 'Sprich mit der Wirtin');
      await X.talk([[u, 'Ein neues Gesicht. Und ein gefährliches dazu. Was darf es sein?'], ['P', 'Ich suche Yuki.'], [u, '*senkt die Stimme* In der Ecke. Aber sei vorsichtig – wer Yuki sucht, findet manchmal mehr, als er will.']]); },
    async X => { const y = CHARS.yuki, iz = bOf('umibe', 'izakaya'); await X.reach(y, 2.6, 'Sprich mit Yuki');
      await X.talk([[y, 'Der Sohn eines toten Samurai sucht seine Schwester. Wie rührend.'], ['P', 'Du weißt, wo sie ist.'], [y, 'Ich weiß vieles. Aber Wissen hat einen Preis. Und du siehst nicht aus, als hättest du Geld.'], ['Matrose', 'He! Die Hexe gehört heute uns, Bauernjunge!']]);
      const list = []; for (let i = 0; i < 4; i++) { const p = iz.local(rr(-iz.w * .3, iz.w * .3), rr(-iz.d * .25, iz.d * .3)); const e = X.enemy('sailor', p.x, p.z, { group: 'brawl' }); e.immortal = true; list.push(e); }
      PLAYER.equipWeapon('fists'); hint('Eine Schlägerei in der Izakaya! Nur Fäuste – niemand muss sterben.');
      for (const e of list) e.becomeAware(PLAYER); X.obj('Gewinne die Schlägerei – nur mit den Fäusten');
      await X.until(() => { for (const e of list) if (e.hp <= 1.5 && !e.data.out) { e.data.out = true; e.mode = 'cine'; e.state = 'knockdown'; e.play('knockdown'); e.cinePose = LIE; e.inactive = true; e.data.surrendered = true; SFX.thud(1); } return list.every(e => e.data.out); });
      await X.wait(1); await X.talk([[y, 'Hm. Nicht schlecht für einen Bauernjungen.'], [y, 'Gut. Hana ist auf der Kurozame. Aber das Schiff ist voller Männer, und es läuft bald aus.'], [y, 'Heute Nacht bringt ein Kurier die Ladeliste ins Lagerhaus am Hafen. Triff mich um Mitternacht am Pier.']]);
      PLAYER.equipWeapon('w1'); },
    async X => { const c = await X.choice('Bis Mitternacht warten?', [{ t: 'Warten (Zeit vergeht bis Mitternacht)', d: 'Die Nacht bricht herein.' }, { t: 'Noch nicht – ich bereite mich vor', d: 'Komm später zum Pier.' }]);
      const pier = (SITES.piers || [])[0] || LOC.umibe;
      if (c === 0) { await fadeTo(1, 1); G.hour = 23.7; updateTimeOfDay(1); refreshEnv(); await X.wait(.5); await fadeTo(0, 1); }
      else { X.obj('Komm um Mitternacht zum Pier (zwischen der Stunde des Ebers und der Stunde des Tigers)', V3(pier.x, 0, pier.z)); await X.until(() => G.hour > 22 || G.hour < 4); }
    },
  ], reward: { xp: 150, money: 60 } });
