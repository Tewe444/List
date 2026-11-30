// =============================================================================
//  12 COMBAT: attacks, weapon sweeps, hit resolution (block/parry/poise),
//             projectiles, bombs, noise, deaths & loot, honour & XP
// =============================================================================
const ATK = {
  slash1: { m: 1, p: 1, st: 8, lunge: 3.4 }, slash2: { m: 1, p: 1, st: 8, lunge: 3.4 }, slash3: { m: 1.25, p: 1.3, st: 10, lunge: 4.5 }, slash4: { m: 1.15, p: 1.2, st: 9, lunge: 4 },
  heavy: { m: 2.0, p: 2.6, st: 22, lunge: 6, heavy: true }, thrust: { m: 1.5, p: 1.6, st: 14, lunge: 7, pierce: true }, dash: { m: 1.4, p: 1.4, st: 14, lunge: 9 }, plunge: { m: 2.2, p: 3, st: 10, lunge: 2, heavy: true },
  n1: { m: 1, p: 1.4, st: 14, lunge: 3.5, sweep: true }, n2: { m: 1.15, p: 1.6, st: 15, lunge: 3.5 }, nHeavy: { m: 1.9, p: 3.2, st: 30, lunge: 4, heavy: true, sweep: true },
  y1: { m: 1, p: .9, st: 8, lunge: 4.5, pierce: true }, y2: { m: .75, p: .8, st: 10, lunge: 4 }, ySweep: { m: .9, p: 1.4, st: 12, lunge: 2, sweep: true }, yHeavy: { m: 2.0, p: 2.2, st: 22, lunge: 9, heavy: true, pierce: true },
  k1: { m: 1, p: 1.8, st: 16, lunge: 3, sweep: true }, kHeavy: { m: 2.1, p: 4, st: 32, lunge: 2, heavy: true, aoe: 3.2 },
  t1: { m: 1, p: .6, st: 5, lunge: 2.5 }, t2: { m: 1, p: .6, st: 5, lunge: 2.5 },
  p1: { m: 1, p: .8, st: 5, lunge: 2 }, p2: { m: 1.2, p: 1, st: 6, lunge: 2.4 }, p3: { m: 1.9, p: 2.2, st: 14, lunge: 2, heavy: true },
  kick: { m: .35, p: 3.2, st: 12, lunge: 3, guardbreak: true, win: [.18, .28] },
};
const NOISES = [];
function makeNoise(pos, radius, kind = 'combat', src = null) { NOISES.push({ pos: pos.clone(), r: radius, t: G.time, kind, src }); if (NOISES.length > 40) NOISES.shift(); }
function playerCanAttack(o) { return o && o !== PLAYER && o !== PLAYER.mount && (o.kind === 'npc' || o.kind === 'animal' || o.kind === 'horse'); }
function softTarget(a, maxD = 6, cone = 1.2) {
  let best = null, bs = 1e9;
  for (const o of ACTORS) { if (o === a || !o.alive || !o.spawned) continue; if (!(hostile(a, o) || (a === PLAYER && (o.attackedByPlayer || playerCanAttack(o))))) continue; const d = a.dist(o); if (d > maxD) continue; const ang = Math.abs(angDiff(a === PLAYER ? Math.atan2(-camForward().x, -camForward().z) + Math.PI : a.yaw, Math.atan2(o.pos.x - a.pos.x, o.pos.z - a.pos.z))); const close = a === PLAYER && d < 2.6; const sc = d + ang * (close ? .5 : 3) - (o.aware ? .3 : 0); if ((ang < cone * 1.6 || close) && sc < bs) { bs = sc; best = o; } }
  return best;
}
function startAttack(a, clip, o = {}) {
  const W = WEAPONS[a.weaponId || 'fists'] || WEAPONS.fists; const D = ATK[clip] || ATK.slash1;
  const set = MOVESETS[W.cls] || MOVESETS.katana; const win = D.win || set.hits[clip] || [.15, .3];
  if (!a.armed && clip !== 'kick') a.draw();
  const spd = (W.speed || 1) * (o.speed || 1) * (a === PLAYER ? 1 + SAVE.stats.agi * .03 : a.atkSpeed || 1);
  a.state = 'attack'; a.play(clip, spd); a.clipBlend = 30; a.atk = { clip, D, win, hit: new Set(), queued: false, spd, red: !!o.red, glint: o.glint, dmg: (W.dmg || 10) * D.m * (o.dmgMul || 1), poise: (W.poise || 8) * D.p, part: set.part ? set.part[clip] : 'chest', aoeDone: false };
  a.hitSet.clear();
  const tgt = o.target || softTarget(a, a === PLAYER ? 6.5 : 10); a.atkTarget = tgt;
  if (tgt) a.faceYaw = Math.atan2(tgt.pos.x - a.pos.x, tgt.pos.z - a.pos.z); else if (a === PLAYER) { const mv = PLAYER.wishDir; a.faceYaw = mv && mv.lengthSq() > .01 ? Math.atan2(mv.x, mv.z) : a.yaw; } else a.faceYaw = a.yaw;
  SFX.swing(D.heavy ? .7 : 1, W.cls);
  makeNoise(a.pos, 14, 'combat', a);
  return true;
}
const _seg0 = V3(), _seg1 = V3(), _cp0 = V3(), _cp1 = V3(), _v5 = V3(), _v6 = V3();
function segSegClosest(p1, q1, p2, q2, c1, c2) { // closest points between segments
  const d1 = _v1.subVectors(q1, p1), d2 = _v2.subVectors(q2, p2), r = _v3.subVectors(p1, p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r); let s, t;
  if (a <= 1e-8 && e <= 1e-8) { c1.copy(p1); c2.copy(p2); return c1.distanceTo(c2); }
  if (a <= 1e-8) { s = 0; t = clamp(f / e, 0, 1); } else { const c = d1.dot(r); if (e <= 1e-8) { t = 0; s = clamp(-c / a, 0, 1); } else { const b = d1.dot(d2), den = a * e - b * b; s = den !== 0 ? clamp((b * f - c * e) / den, 0, 1) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); } } }
  c1.copy(p1).addScaledVector(d1, s); c2.copy(p2).addScaledVector(d2, t); return c1.distanceTo(c2);
}
const _bodyA = V3(), _bodyB = V3(), _tipPrev = new WeakMap();
function weaponSegment(a, out0, out1) {
  if (a.weapon && a.armed && a.wcls !== 'bow' && a.wcls !== 'gun') { a.weapon.userData.base.getWorldPosition(out0); a.weapon.userData.tip.getWorldPosition(out1); return; }
  // fists / kicks: hand or foot
  const kick = a.atk && a.atk.clip === 'kick'; const b0 = a.rig.bones[kick ? 'rKn' : (a.atk && a.atk.clip === 'p1' ? 'lEl' : 'rEl')], b1 = a.rig.bones[kick ? 'rAnk' : (a.atk && a.atk.clip === 'p1' ? 'lWr' : 'rWr')];
  b0.getWorldPosition(out0); b1.getWorldPosition(out1); out1.addScaledVector(_v3.subVectors(out1, out0).normalize(), .12 * a.scale);
}
function attackUpdate(a, dt) {
  const A = a.atk; if (!A) { a.state = 'move'; return; }
  const t = a.clipT * 1; const [h0, h1] = A.win; const sp = a.clipSpeed;
  // face target until the strike commits
  const tgt = a.atkTarget; if (tgt && tgt.alive && t < h0) a.faceYaw = Math.atan2(tgt.pos.x - a.pos.x, tgt.pos.z - a.pos.z);
  a.yaw = dampAngle(a.yaw, a.faceYaw, 16, dt);
  const fw = _v1.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); const close = tgt && tgt.alive && a.dist(tgt) < 1.5 + (tgt.r || .3);
  const lungeOn = t > h0 - .12 && t < h1; const L = A.D.lunge * (a === PLAYER ? 1 : .85);
  a.vel.x = damp(a.vel.x, lungeOn && !close ? fw.x * L : 0, 14, dt); a.vel.z = damp(a.vel.z, lungeOn && !close ? fw.z * L : 0, 14, dt);
  a.hitActive = t >= h0 - .02 && t <= h1 + .02;
  if (t >= h0 && t <= h1) weaponSweep(a);
  if (t > h1 && A.D.aoe && !A.aoeDone) { A.aoeDone = true; groundSlam(a, A); }
  if (a.clipDone()) { a.hitActive = false; a.atk = null; a.state = 'move'; a.clip = null; a.combo = 0; }
}
function weaponSweep(a) {
  const A = a.atk; weaponSegment(a, _seg0, _seg1);
  const reach = (WEAPONS[a.weaponId || 'fists'] || WEAPONS.fists).reach || 2;
  for (const o of ACTORS) {
    if (o === a || !o.alive || !o.spawned || A.hit.has(o)) continue;
    if (a.dist(o) > reach + 2.5) continue;
    if (!(hostile(a, o) || (a === PLAYER && (playerCanAttack(o) || o.huntable || PLAYER.freeAttack)) || o.attackedBy === a || (a.team === 'wild' && o === a.atkTarget))) continue;
    if (o.kind === 'horse' && o === PLAYER.mount) continue;
    const sc = o.scale || 1; const hgt = o.bodyH || 1.75;
    _bodyA.copy(o.pos).setY(o.pos.y + .25 * sc); _bodyB.copy(o.pos).setY(o.pos.y + hgt * sc);
    if (o.bodyDir) { _bodyA.copy(o.pos).addScaledVector(o.bodyDir, -o.bodyLen / 2).setY(o.pos.y + o.bodyY); _bodyB.copy(o.pos).addScaledVector(o.bodyDir, o.bodyLen / 2).setY(o.pos.y + o.bodyY); }
    const d = segSegClosest(_seg0, _seg1, _bodyA, _bodyB, _cp0, _cp1);
    if (d < (o.bodyR || .34) * sc + .06) {
      const wallRay = _v5.subVectors(_cp0, _v6.copy(a.pos).setY(a.pos.y + 1.0)); const wallLen = wallRay.length();
      if (wallLen > .1 && PHYS.ray(_v6, wallRay.divideScalar(wallLen), wallLen - .08, igroups(0xffff, GRP.STATIC))) continue;
      A.hit.add(o);
      const hy = (_cp1.y - o.pos.y) / sc; const part = o.kind !== 'npc' && o.kind !== 'enemy' && o !== PLAYER ? 'chest' : hy > 1.45 ? 'head' : hy < .62 ? 'leg' : (Math.abs(_v2.subVectors(_cp1, o.pos).dot(_v3.set(Math.cos(o.yaw), 0, -Math.sin(o.yaw)))) > .22 ? 'arm' : 'chest');
      const dir = _v4.set(o.pos.x - a.pos.x, 0, o.pos.z - a.pos.z).normalize().clone();
      resolveHit(a, o, { dmg: A.dmg, poise: A.poise, dir, part, heavy: !!A.D.heavy, unblockable: A.red, guardbreak: !!A.D.guardbreak, point: _cp0.clone(), weapon: a.weaponId, kind: A.clip });
      if (!A.D.sweep && !A.D.aoe) break;
    }
  }
  // props & world
  for (const pr of PHYS.propsNear(_seg1, 1.0)) { if (A.hit.has(pr)) continue; A.hit.add(pr); const dir = _v2.subVectors(_seg1, a.pos).setY(.25).normalize(); PHYS.impulse(pr, dir.multiplyScalar((A.D.heavy ? 9 : 5) * pr.body.mass() * .12 + 4), _seg1); damageProp(pr, A.dmg); SFX.hitProp(pr.sound); }
  if (!A.vegHit) { const tip = _seg1; const nt = vegNearest(tip.x, tip.z, 1.6); if (nt >= 0 || grassAt(tip.x, tip.z) > .3) { A.vegHit = true; vegImpulse(tip, 1); } }
  for (const b of BANNERS) if (Math.hypot(b.x - _seg1.x, b.z - _seg1.z) < 1.4 && !A.hit.has(b)) { A.hit.add(b); b.cloth.poke(_seg1, _v2.set(Math.sin(a.yaw), .2, Math.cos(a.yaw))); SFX.cloth(); }
}
function groundSlam(a, A) {
  const p = a.pos.clone().addScaledVector(_v1.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)), 1.8); dust(p, 14, 1.6); shake(.5); SFX.thud(1.4); vegImpulse(p, 2);
  for (const o of ACTORS) { if (o === a || !o.alive || !hostile(a, o) || A.hit.has(o)) continue; const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z); if (d < A.D.aoe) { A.hit.add(o); resolveHit(a, o, { dmg: A.dmg * (1 - d / A.D.aoe * .5), poise: A.poise, dir: _v2.set(o.pos.x - p.x, 0, o.pos.z - p.z).normalize().clone(), part: 'leg', heavy: true, unblockable: true, point: o.pos.clone().setY(o.pos.y + .4), kind: 'slam' }); } }
  for (const pr of PHYS.propsNear(p, A.D.aoe)) { const t = pr.body.translation(); PHYS.impulse(pr, _v2.set(t.x - p.x, 2, t.z - p.z).normalize().multiplyScalar(6 * pr.body.mass() * .1 + 5)); }
}
function damageProp(pr, dmg) { if (!pr.breakable || pr.broken) return; pr.hp -= dmg; if (pr.hp <= 0) breakProp(pr); }
function breakProp(pr) {
  if (pr.broken) return; pr.broken = true; const p = pr.mesh.position.clone(); scene.remove(pr.mesh); PHYS.removeProp(pr);
  const mat = ARCH.mat; const n = pr.kind === 'crate' ? 7 : 10;
  for (let i = 0; i < n; i++) { const g = pr.kind === 'crate' ? new THREE.BoxGeometry(rr(.1, .7), .05, rr(.08, .2)) : new THREE.TetrahedronGeometry(rr(.04, .12)); const B = new AB(); B.geo(g, pr.kind === 'crate' ? AT.woodL : AT.lacquer, pr.kind === 'crate' ? 0x9a7a52 : 0x6a3a22); const m = new THREE.Mesh(B.geometry(), mat); m.position.copy(p).add(_v1.set(rr(-.2, .2), rr(0, .3), rr(-.2, .2))); m.castShadow = true; scene.add(m);
    const d = PHYS.addProp(m, { type: 'box', hx: .05, hy: .03, hz: .05 }, { density: 300, sleep: false, kind: 'shard' }); PHYS.impulse(d, _v2.set(rr(-1, 1), rr(.5, 2), rr(-1, 1)).multiplyScalar(.6)); d.life = rr(8, 14); SHARDS.push(d); }
  if (pr.kind === 'pot' && rand() < .3) dropLoot(p, { money: Math.floor(rr(2, 25)) });
  SFX.breakProp(pr.sound); dust(p, 4, .7);
}
const SHARDS = [];
function updateShards(dt) { for (let i = SHARDS.length - 1; i >= 0; i--) { const s = SHARDS[i]; s.life -= dt; if (s.life < 0) { scene.remove(s.mesh); PHYS.removeProp(s); SHARDS.splice(i, 1); } } }
BUS.on('propImpact', (pr, f) => { if (pr.breakable && f > (pr.kind === 'crate' ? 9000 : 1200)) breakProp(pr); else if (f > 600 && G.time - pr.lastHit > .2) { pr.lastHit = G.time; SFX.hitProp(pr.sound, Math.min(1, f / 4000)); } });
// ------------------------------------------------------------- hit resolve
function facing(o, from, lim = 1.6) { return Math.abs(angDiff(o.yaw, Math.atan2(from.pos.x - o.pos.x, from.pos.z - o.pos.z))) < lim; }
function resolveHit(att, tgt, h) {
  if (!tgt.alive) return 'none';
  if (tgt.iframe > 0) { if (tgt === PLAYER && !PLAYER.perfectT) { PLAYER.perfectT = .8; G.slowmo = .45; SFX.whoosh(.6); notify('Perfektes Ausweichen!', 'blue'); PLAYER.counterT = 1.2; } return 'dodged'; }
  const blocking = (tgt.state === 'block' || tgt.blocking > 0) && facing(tgt, att);
  if (blocking && !h.unblockable) {
    const sinceBlock = G.time - (tgt.blockStart || -9);
    if (sinceBlock < (tgt === PLAYER ? .2 + SAVE.stats.agi * .006 : .25) && !h.guardbreak) { // PARRY
      const w = _v1.copy(tgt.pos).setY(tgt.pos.y + 1.3).lerp(att.pos, .3);
      sparks(w, 40, [1, .9, .6]); G.flash = .3; SFX.parry(); shake(.4);
      if (tgt === PLAYER) { G.slowmo = .7; SAVE.stats.parries = (SAVE.stats.parries || 0) + 1; PLAYER.ki = Math.min(100, PLAYER.ki + 25); trainUse('parry'); }
      att.poise -= 60; if (att.poise <= 0 || !att.data.boss) { att.state = 'parried'; att.play('parried', 1); att.atk = null; att.stun = .9; att.poise = att.data.boss ? att.maxPoise * .4 : att.maxPoise; }
      return 'parry';
    }
    // regular block
    const W = _v1.copy(tgt.pos).setY(tgt.pos.y + 1.25).lerp(att.pos, .25); sparks(W, 14); SFX.clang(); shake(.12);
    const cost = h.dmg * (h.guardbreak ? 2.4 : h.heavy ? 1.6 : .9);
    if (tgt === PLAYER) { PLAYER.st -= cost; PLAYER.stDelay = 1; if (PLAYER.st <= 0) { PLAYER.st = 0; tgt.state = 'guardbreak'; tgt.play('guardBreak'); tgt.stun = 1.3; SFX.guardBreak(); notify('Deckung durchbrochen!', 'red'); } }
    else { tgt.poise -= h.poise * (h.guardbreak ? 2.5 : h.heavy ? 1.6 : .5); if (tgt.poise <= 0 && tgt.staggerImmune <= 0) { tgt.state = 'guardbreak'; tgt.play('guardBreak'); tgt.stun = 1.5; tgt.blocking = 0; tgt.poise = tgt.maxPoise; tgt.staggerImmune = 2.5; SFX.guardBreak(); } }
    tgt.vel.addScaledVector(h.dir, h.heavy ? 3.5 : 2);
    if (tgt.ai) tgt.ai.onBlocked && tgt.ai.onBlocked(att);
    return 'block';
  }
  // ---- damage
  let dmg = h.dmg; let crit = false;
  const unaware = tgt.kind === 'enemy' && !tgt.aware;
  if (tgt.state === 'guardbreak' || tgt.state === 'stagger' || tgt.state === 'parried' || tgt.state === 'knockdown') { dmg *= 2; crit = true; }
  if (unaware && att === PLAYER) { dmg *= 3; crit = true; }
  if (h.part === 'head') dmg *= 1.35; if (h.part === 'leg') dmg *= .85;
  if (att === PLAYER) { dmg *= PLAYER.dmgMul(); if (PLAYER.counterT > 0) { dmg *= 1.5; crit = true; } }
  if (tgt === PLAYER) { dmg *= 1 - PLAYER.defense(); dmg *= [.6, 1, 1.35][SETTINGS.game.difficulty] || 1; }
  else if (tgt.armor) dmg *= 1 - tgt.armor * (h.weapon === 'kanabo' ? .3 : 1);
  if (h.blunt) dmg *= .7;
  tgt.hp -= dmg; tgt.lastHitBy = att; tgt.lastHitT = G.time; if (att === PLAYER) tgt.attackedByPlayer = true;
  if (att === PLAYER && tgt.kind === 'npc' && !tgt.data.enemyNPC) { tgt.attackedBy = PLAYER; civilianAttacked(tgt); }
  // reactions
  if (tgt.rig) { const c = Math.cos(-tgt.yaw), s = Math.sin(-tgt.yaw); const lx = h.dir.x * c + h.dir.z * s * -1, lz = h.dir.x * s + h.dir.z * c; if (tgt.rig.kind === 'human') hitReact(tgt.rig, h.part, _v2.set(-lx, 0, lz), h.heavy ? 1.6 : 1); tgt.rig.mat.userData.cu.uHit.value = 1; tgt.hitFlash = .12; tgt.blood = Math.min(1, (tgt.blood || 0) + (h.kind === 'slam' ? .05 : .14)); tgt.rig.mat.userData.cu.uBlood.value = tgt.blood * .55; }
  const bp = h.point || tgt.pos.clone().setY(tgt.pos.y + 1.2);
  if (!h.blunt && tgt.kind !== 'npc' || !h.blunt) bloodFX(bp, h.dir, h.heavy ? 32 : 18);
  if (rand() < .6) addDecal(1, tgt.pos.x + h.dir.x * rr(.5, 1.5), tgt.pos.z + h.dir.z * rr(.5, 1.5), rr(.6, 1.2));
  SFX.hit(h.heavy ? 1.3 : 1, h.part); if (tgt.voice) tgt.voice('hurt');
  G.hitstop = Math.max(G.hitstop, h.heavy ? .1 : .055); shake(att === PLAYER || tgt === PLAYER ? (h.heavy ? .45 : .22) : .05);
  if (att === PLAYER) { PLAYER.ki = Math.min(100, PLAYER.ki + 6 * PLAYER.kiMul()); trainUse(h.weapon || 'fists'); if (Q.particles && SETTINGS.game.hud) damageNumber(bp, dmg, crit); }
  if (tgt === PLAYER) { G.dmgFlash = 1; INPUT.rumble(.6, 180); }
  if (tgt.hp <= 0 && tgt.immortal) tgt.hp = 1;
  if (tgt.hp <= 0) { killActor(tgt, att, h); return 'kill'; }
  // poise / flinch
  tgt.poise -= h.poise * (h.heavy ? 1.3 : 1);
  const hyper = tgt.hyperArmor && tgt.state === 'attack' && !h.heavy;
  if (tgt.poise <= 0 && tgt.staggerImmune <= 0) {
    tgt.poise = tgt.maxPoise; tgt.staggerImmune = tgt.data.boss ? 6 : 3;
    tgt.atk = null; tgt.hitActive = false;
    if (h.heavy && !tgt.data.boss) { tgt.state = 'knockdown'; tgt.play('knockdown'); tgt.stun = 2.4; tgt.vel.addScaledVector(h.dir, 5); }
    else { tgt.state = 'stagger'; tgt.play('stagger'); tgt.stun = tgt.data.boss ? 1.1 : 1.35; tgt.vel.addScaledVector(h.dir, 3); }
    if (tgt.data.boss) notify('Haltung gebrochen – jetzt zuschlagen!', 'blue');
  } else if (!hyper && tgt.state !== 'stagger' && tgt.state !== 'knockdown' && !(tgt.data.boss && tgt.state === 'attack')) {
    tgt.atk = null; tgt.hitActive = false; tgt.state = 'hurt'; tgt.play('hurt', 1.2); tgt.stun = .35; tgt.vel.addScaledVector(h.dir, h.heavy ? 4 : 2);
  }
  if (tgt.ai && tgt.ai.onHit) tgt.ai.onHit(att, h);
  return 'hit';
}
function damageNumber(pos, n, crit) {
  const s = toScreen(pos); if (!s.vis) return; const d = document.createElement('div'); d.className = 'dn' + (crit ? ' crit' : ''); d.textContent = Math.round(n);
  d.style.left = s.x + rr(-20, 20) + 'px'; d.style.top = s.y + 'px'; $('dmgNums').appendChild(d);
  requestAnimationFrame(() => { d.style.transform = 'translate(-50%,-50%) translateY(-50px)'; d.style.opacity = 0; }); setTimeout(() => d.remove(), 900);
}
const _proj = V3();
function toScreen(v) { _proj.copy(v).project(camera); return { x: (_proj.x * .5 + .5) * innerWidth, y: (-_proj.y * .5 + .5) * innerHeight, vis: _proj.z < 1 && _proj.z > -1 }; }
// ------------------------------------------------------------- death & loot
function killActor(tgt, att, h = {}) {
  if (!tgt.alive) return; if (tgt.immortal) { tgt.hp = Math.max(tgt.hp, 1); tgt.burn = 0; return; } tgt.alive = false; tgt.hp = 0; tgt.state = 'dead'; tgt.atk = null; tgt.hitActive = false; tgt.corpse = true; tgt.deathT = G.time;
  const dir = h.dir || _v1.set(0, 0, 1);
  if (tgt.voice) tgt.voice('death'); SFX.death(tgt.kind === 'animal' ? tgt.species : 'human');
  if (tgt.ch) { PHYS.removeChar(tgt.ch); tgt.ch = null; }
  if (tgt.rig && tgt.rig.kind === 'human' && !h.noRagdoll) {
    // drop weapon as physics object
    if (tgt.weapon && tgt !== PLAYER) { const w = tgt.weapon; const wp = w.getWorldPosition(V3()), wq = w.getWorldQuaternion(new THREE.Quaternion()); scene.attach(w); w.position.copy(wp); w.quaternion.copy(wq); const pr = PHYS.addProp(w, { type: 'box', hx: .03, hy: .03, hz: (w.userData.len || .9) / 2, off: { x: 0, y: 0, z: (w.userData.len || .9) / 2 } }, { density: 900, sleep: false, kind: 'weapon' }); PHYS.impulse(pr, _v2.copy(dir).multiplyScalar(1.2).setY(1.5)); pr.weaponId = tgt.weaponId; tgt.weapon = null; tgt.droppedWeapon = pr; }
    const v = _v3.copy(tgt.vel).addScaledVector(dir, h.heavy ? 3 : 1.6); v.y = h.heavy ? 1.5 : .6;
    startRagdoll(tgt.rig, v, _v2.copy(dir).multiplyScalar(h.heavy ? 55 : 30).setY(h.heavy ? 20 : 8), h.point);
    tgt.ragdolled = true;
  } else if (tgt.rig) { tgt.fallT = 0; tgt.fallDir = dir.clone(); }
  const gp = tgt.pos.clone().addScaledVector(dir, .9); addDecal(0, gp.x, gp.z, rr(1.4, 2.3));
  if (tgt.trail) { tgt.trail.dispose(); tgt.trail = null; }
  if (att === PLAYER) {
    if (tgt.kind === 'enemy') { SAVE.stats.kills = (SAVE.stats.kills || 0) + 1; addXP(tgt.data.xp || 20); if (tgt.data.surrendered) addHonor(-6, 'Wehrlosen getötet'); else if (tgt.data.fleeing) addHonor(-1); }
    else if (tgt.kind === 'npc') { addHonor(-15, 'Unschuldigen getötet'); }
    else if (tgt.kind === 'animal' || tgt.kind === 'horse') { addXP(5); }
  }
  tgt.loot = tgt.loot || makeLoot(tgt);
  BUS.emit('kill', tgt, att, h);
  if (tgt === PLAYER) playerDied(h);
}
function makeLoot(a) {
  if (a.kind === 'enemy') { const L = { money: Math.floor(rr(5, 30) * (a.data.lootMul || 1)), items: {} }; if (rand() < .35) L.items.arrows = Math.floor(rr(3, 9)); if (rand() < .15) L.items.tea = 1; if (rand() < .1) L.items.kunai = 2; if (rand() < .05) L.items.smoke = 1; if (a.data.boss) L.money += 300; return L; }
  if (a.kind === 'animal') { const big = ['bear', 'boar', 'deer', 'stag', 'wolf', 'cow', 'horse'].includes(a.species); return { money: 0, items: big ? { hide: 1, meat: rand() < .7 ? 2 : 1 } : ['fox', 'rabbit'].includes(a.species) ? { hide: 1 } : ['chicken'].includes(a.species) ? { meat: 1 } : {} }; }
  return { money: a.robbed ? 0 : Math.floor(rr(0, 12)), items: {} };
}
const DROPS = [];
function dropLoot(pos, L) { const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), weaponMats().gold); m.position.copy(pos).setY(hAt(pos.x, pos.z) + .1); scene.add(m); DROPS.push({ mesh: m, loot: L, t: G.time }); }
function takeLoot(L, src) {
  let msg = []; if (L.money) { SAVE.money += L.money; msg.push(L.money + ' Mon'); SFX.coins(); }
  for (const k in L.items) { addItem(k, L.items[k]); msg.push(L.items[k] + '× ' + ITEMS[k].name); }
  if (msg.length) notify('Erhalten: ' + msg.join(', ')); else notify('Nichts von Wert.');
  if (src) src.loot = { money: 0, items: {} };
}
// ------------------------------------------------------------- projectiles
const PROJ = [];
function fireProjectile(kind, from, vel, owner, dmg, o = {}) {
  let mesh;
  if (kind === 'arrow' || kind === 'firearrow') { mesh = new THREE.Mesh(arrowGeo(), weaponMats().wood); }
  else if (kind === 'bullet') { mesh = new THREE.Mesh(new THREE.SphereGeometry(.02, 6, 4), weaponMats().iron); }
  else mesh = makeThrowableModel(kind);
  mesh.position.copy(from); mesh.castShadow = true; scene.add(mesh);
  const p = { kind, pos: from.clone(), vel: vel.clone(), owner, dmg, life: o.life || 6, mesh, grav: kind === 'bullet' ? 2 : kind === 'kunai' || kind === 'shuriken' ? 6 : 9.8, fuse: o.fuse || 0, bounce: kind === 'bomb' || kind === 'smoke' || kind === 'firecracker', fire: kind === 'firearrow' };
  PROJ.push(p); if (kind === 'firearrow') p.light = addEmitter(from, 0xff7a30, 6, 8, .3, 'fire'); return p;
}
const _pa = V3(), _pb = V3();
function updateProjectiles(dt) {
  for (let i = PROJ.length - 1; i >= 0; i--) {
    const p = PROJ[i]; p.life -= dt; const prev = _pa.copy(p.pos);
    if (p.stuck) { if (p.life < 0) { removeProj(p, i); } else if (p.stuckTo && p.stuckTo.rig && p.stuckBone) { /* follows bone via parenting */ } continue; }
    p.vel.y -= p.grav * dt; p.pos.addScaledVector(p.vel, dt);
    if (p.kind === 'arrow' || p.kind === 'firearrow' || p.kind === 'kunai' || p.kind === 'bullet') p.mesh.lookAt(_pb.copy(p.pos).add(p.vel)); else p.mesh.rotation.x += dt * 8;
    p.mesh.position.copy(p.pos); if (p.light) p.light.pos.copy(p.pos); if (p.fire && rand() < .6) FX.spark.emit(p.pos.x, p.pos.y, p.pos.z, 0, .3, 0, .3, .15, 1, .5, .2, .9);
    // actors
    let hitA = null, hd = 1e9;
    if (!p.bounce) for (const o of ACTORS) {
      if (o === p.owner || !o.alive || !o.spawned) continue; if (p.owner && p.owner !== PLAYER && !hostile(p.owner, o)) continue;
      const sc = o.scale || 1; _bodyA.copy(o.pos).setY(o.pos.y + .2 * sc); _bodyB.copy(o.pos).setY(o.pos.y + (o.bodyH || 1.75) * sc);
      if (o.bodyDir) { _bodyA.copy(o.pos).addScaledVector(o.bodyDir, -o.bodyLen / 2).setY(o.pos.y + o.bodyY); _bodyB.copy(o.pos).addScaledVector(o.bodyDir, o.bodyLen / 2).setY(o.pos.y + o.bodyY); }
      const d = segSegClosest(prev, p.pos, _bodyA, _bodyB, _cp0, _cp1); if (d < (o.bodyR || .32) * sc && d < hd) { hd = d; hitA = o; _seg0.copy(_cp1); }
    }
    if (hitA) {
      const hy = (_seg0.y - hitA.pos.y) / (hitA.scale || 1); const part = hy > 1.45 ? 'head' : hy < .6 ? 'leg' : 'chest';
      const dir = p.vel.clone().setY(0).normalize();
      if (hitA === PLAYER && (PLAYER.state === 'block') && facing(PLAYER, p.owner || { pos: prev })) { sparks(_seg0, 10); SFX.clang(); p.vel.multiplyScalar(-.2); p.vel.y = 3; p.owner = PLAYER; p.grav = 9.8; continue; }
      let dmg = p.dmg * (part === 'head' && p.owner === PLAYER ? 2.2 : 1);
      if (part === 'head' && p.owner === PLAYER && hitA.kind === 'enemy') notify('Kopftreffer!', 'blue');
      const r = resolveHit(p.owner || hitA, hitA, { dmg, poise: p.kind === 'bullet' ? 80 : 18, dir, part, heavy: p.kind === 'bullet', point: _seg0.clone(), weapon: p.kind });
      if (p.fire && hitA.alive) hitA.burn = 4;
      if (r !== 'dodged') { // stick into body
        if (hitA.rig && hitA.rig.kind === 'human' && (p.kind === 'arrow' || p.kind === 'firearrow' || p.kind === 'kunai' || p.kind === 'shuriken')) { const bone = hitA.rig.bones[part === 'head' ? 'head' : part === 'leg' ? 'lKn' : 'chest']; bone.attach(p.mesh); p.stuck = true; p.life = 40; p.stuckTo = hitA; if (p.light) { const k = LIGHTS.emitters.indexOf(p.light); if (k >= 0) LIGHTS.emitters.splice(k, 1); p.light = null; } }
        else { removeProj(p, i); }
        continue;
      }
    }
    // world (static / props) along segment
    const segLen = prev.distanceTo(p.pos);
    if (segLen > 0) {
      const hit = PHYS.ray(prev, _pb.subVectors(p.pos, prev).normalize(), segLen, igroups(0xffff, GRP.STATIC | GRP.PROP));
      if (hit) {
        if (hit.collider.userData && hit.collider.userData.prop) { const pr = hit.collider.userData.prop; PHYS.impulse(pr, p.vel.clone().multiplyScalar(.04 * (p.kind === 'bullet' ? 4 : 1)), hit.point); damageProp(pr, p.dmg); }
        if (p.bounce) { p.pos.copy(hit.point).addScaledVector(hit.normal, .05); const vn = p.vel.dot(hit.normal); p.vel.addScaledVector(hit.normal, -1.6 * vn).multiplyScalar(.45); }
        else { p.pos.copy(hit.point); p.mesh.position.copy(p.pos); p.stuck = true; p.life = 25; SFX.arrowHit(); if (p.kind === 'bullet') { sparks(hit.point, 8); removeProj(p, i); } if (p.fire) { fireAt(hit.point, 5); } continue; }
      }
    }
    // ground & water
    const gh = hAt(p.pos.x, p.pos.z), wl = waterLevelAt(p.pos.x, p.pos.z);
    if (p.pos.y < wl && gh < wl) { splash(p.pos.clone().setY(wl), 8, .5); SFX.splash(.4); if (p.bounce) { p.life = Math.min(p.life, .01); p.fuse = 0; } removeProj(p, i); continue; }
    if (p.pos.y < gh) { if (p.bounce) { p.pos.y = gh + .02; p.vel.y = Math.abs(p.vel.y) * .35; p.vel.x *= .6; p.vel.z *= .6; } else { p.pos.y = gh; p.mesh.position.copy(p.pos); p.stuck = true; p.life = 20; SFX.arrowHit(.5); if (p.fire) fireAt(p.pos, 4); continue; } }
    if (p.fuse) { p.fuse -= dt; if (p.kind !== 'smoke' && rand() < .5) FX.spark.emit(p.pos.x, p.pos.y + .08, p.pos.z, rr(-.3, .3), rr(.5, 1.5), rr(-.3, .3), .2, .04, 1, .7, .3, 1); if (p.fuse <= 0) { detonate(p); removeProj(p, i); continue; } }
    if (p.life < 0) removeProj(p, i);
  }
}
function removeProj(p, i) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); if (p.light) { const k = LIGHTS.emitters.indexOf(p.light); if (k >= 0) LIGHTS.emitters.splice(k, 1); } PROJ.splice(i, 1); }
const FIRES = [];
function fireAt(p, dur = 6) { FIRES.push({ pos: p.clone(), t: dur, light: addEmitter(p.clone().setY(p.y + 1), 0xff6a20, 14, 12, .4, 'fire') }); SFX.fire(); }
function updateFires(dt) { for (let i = FIRES.length - 1; i >= 0; i--) { const f = FIRES[i]; f.t -= dt; fireFX(f.pos, .8); for (const o of ACTORS) if (o.alive && o.spawned && Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z) < 1.5) o.burn = Math.max(o.burn || 0, 2); if (f.t < 0) { const k = LIGHTS.emitters.indexOf(f.light); if (k >= 0) LIGHTS.emitters.splice(k, 1); FIRES.splice(i, 1); } } }
const SMOKES = [];
function detonate(p) {
  if (p && p.isVector3) p = { kind: 'bomb', pos: p, owner: null };
  const pos = p.pos.clone();
  if (p.kind === 'bomb') {
    // abura-tsubo: the clay jar shatters, burning lamp oil splashes out and everything around catches fire (no gunpowder in old Japan)
    noise(.25, { f: 2600, q: .6, v: .3 }); noise(.18, { f: 900, q: 1.2, v: .25, delay: .03 }); noise(1.6, { f: 380, f2: 160, q: .5, v: .28, a: .05, delay: .05 });
    shake(.25 * clamp(1 - pos.distanceTo(camera.position) / 40, 0, 1));
    for (let i = 0; i < 14; i++) FX.spark.emit(pos.x, pos.y + .2, pos.z, rr(-2.5, 2.5), rr(1, 3.5), rr(-2.5, 2.5), rr(.2, .5), rr(.05, .12), .6, .35, .25, 1, 9, 1);   // clay shards
    for (let i = 0; i < 18; i++) setTimeout(() => fireFX(pos.clone().add(V3(rr(-1.8, 1.8), .1, rr(-1.8, 1.8))), rr(.4, .9)), i * 40);
    for (let i = 0; i < 10; i++) FX.smoke.emit(pos.x + rr(-1, 1), pos.y + rr(.5, 1.5), pos.z + rr(-1, 1), rr(-.5, .5), rr(1, 2.5), rr(-.5, .5), rr(3, 5), 1.0, .22, .2, .18, .45, 0, .8, 3);
    addDecal(3, pos.x, pos.z, 2.8); fireAt(pos, 4.5); vegImpulse(pos, 1.5);
    for (const o of ACTORS) { if (!o.alive || !o.spawned) continue; const d = o.pos.distanceTo(pos); if (d < 3.6) { const dir = _v1.subVectors(o.pos, pos).setY(0).normalize().clone(); resolveHit(p.owner || o, o, { dmg: 30 * (1 - d / 3.6) + 8, poise: 60, dir, part: 'chest', heavy: false, unblockable: true, point: o.pos.clone().setY(o.pos.y + 1), weapon: 'bomb' }); o.burn = Math.max(o.burn || 0, 4.5); if (o.ai && o.alive) o.ai.alarm && o.ai.alarm(pos); } }
    for (const pr of PHYS.propsNear(pos, 3)) { damageProp(pr, 30); }
    makeNoise(pos, 35, 'fire'); addEmitter(pos.clone().setY(pos.y + 1), 0xff8a30, 40, 16, .5, 'fire').ttl = 4;
  } else if (p.kind === 'smoke') { noise(.12, { f: 3000, q: .8, v: .2 }); SFX.smoke(); SMOKES.push({ pos, t: 7, r: 4.2 }); for (let i = 0; i < 36; i++) FX.smoke.emit(pos.x + rr(-.8, .8), pos.y + .4, pos.z + rr(-.8, .8), rr(-1.8, 1.8), rr(.2, .9), rr(-1.8, 1.8), rr(4, 7), 1.3, .62, .55, .45, .7, 0, .6, 3.2); makeNoise(pos, 10, 'smoke'); } // metsubushi: a cloud of ash & pepper that blinds
  else if (p.kind === 'firecracker') { for (let k = 0; k < 4; k++) tone(rr(1800, 2600), .035, { type: 'triangle', v: .12, delay: k * .09 + rand() * .04, bus: 'sfx' }); makeNoise(pos, 30, 'stone'); for (const o of ACTORS) if (o.kind === 'animal' && o.alive && o.pos.distanceTo(pos) < 14) o.ai && o.ai.scare && o.ai.scare(pos); } // pebbles: clack-clack, guards come to look
}
function inSmoke(p) { for (const s of SMOKES) if (s.pos.distanceTo(p) < s.r) return true; return false; }
function updateSmokes(dt) { for (let i = SMOKES.length - 1; i >= 0; i--) { SMOKES[i].t -= dt; if (SMOKES[i].t < 0) SMOKES.splice(i, 1); } }
// --------------------------------------------------------- honour, XP, skills
function addHonor(v, why) { SAVE.honor = clamp((SAVE.honor || 0) + v, -100, 100); if (why && Math.abs(v) >= 3) notify((v > 0 ? 'Ehre +' : 'Schatten +') + Math.abs(Math.round(v)) + ' · ' + why, v > 0 ? 'blue' : 'red'); BUS.emit('honor', v); }
function addXP(v) { SAVE.xp += v; const need = xpNeed(SAVE.level); if (SAVE.xp >= need) { SAVE.xp -= need; SAVE.level++; SAVE.skillPts++; showBanner('Stufe ' + SAVE.level, 'Neuer Fähigkeitspunkt (K)'); SFX.levelUp(); } }
const xpNeed = l => 80 + l * 45;
function trainUse(kind) { const m = SAVE.mastery; m[kind] = (m[kind] || 0) + 1; const lv = Math.floor(Math.sqrt(m[kind] / 12)); if (lv > (SAVE.masteryLv[kind] || 0)) { SAVE.masteryLv[kind] = lv; if (kind !== 'parry') notify('Meisterschaft ' + (WEAPONS[kind] ? WEAPONS[kind].name : kind) + ': Stufe ' + lv, 'blue'); else notify('Parieren gemeistert: Stufe ' + lv, 'blue'); } }
function civilianAttacked(npc) {
  addHonor(-4, 'Zivilisten angegriffen'); npc.data.fear = 1; npc.angry = true;
  for (const a of ACTORS) if (a.alive && a.team === 'guard' && a.dist(npc) < 45) { a.angry = true; a.aware = true; }
  PLAYER.wanted = Math.max(PLAYER.wanted || 0, 60);
}
