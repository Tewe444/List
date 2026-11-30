// =============================================================================
//  11a ACTOR BASE: humans (player, NPCs, enemies) – spawning, physics movement,
//                  clip playback, weapon handling, steering & door navigation
// =============================================================================
const ACTORS = [];
let PLAYER = null;
const TEAM = { player: 'player', civil: 'civil', guard: 'guard', bandit: 'bandit', moon: 'moon', wild: 'wild', ally: 'ally' };
function hostile(a, b) {
  if (!a || !b || a === b) return false; const ta = a.team, tb = b.team; if (ta === tb) return false;
  if (a.angry && b === PLAYER || b.angry && a === PLAYER) return true;
  const enemyOfPlayer = t => t === 'bandit' || t === 'moon';
  if ((ta === 'player' || ta === 'ally') && enemyOfPlayer(tb)) return true; if ((tb === 'player' || tb === 'ally') && enemyOfPlayer(ta)) return true;
  if ((ta === 'guard' && enemyOfPlayer(tb)) || (tb === 'guard' && enemyOfPlayer(ta))) return true;
  if (ta === 'guard' && b.wanted) return true; if (tb === 'guard' && a.wanted) return true;
  return false;
}
let ACTOR_ID = 1;
class Actor {
  constructor(o = {}) {
    this.id = ACTOR_ID++; this.kind = o.kind || 'npc'; this.team = o.team || 'civil'; this.name = o.name || 'Dorfbewohner'; this.spec = o.spec || null;
    this.pos = V3(o.x || 0, o.y ?? hAt(o.x || 0, o.z || 0), o.z || 0); this.yaw = o.yaw || 0; this.vel = V3(); this.hp = this.maxHp = o.hp || 60; this.poise = this.maxPoise = o.poise || 40;
    this.state = 'idle'; this.t = rand() * 10; this.ph = rand() * 6; this.spd = 0; this.alive = true; this.r = .34; this.scale = o.scale || (this.spec ? this.spec.height : 1);
    this.pose = P0(); this.clip = null; this.clipT = 0; this.clipSpeed = 1; this.clipName = ''; this.onGround = true; this.vy = 0; this.floorY = null;
    this.weaponId = o.weapon || null; this.armed = false; this.weapon = null; this.sheath = null; this.trail = null; this.hitSet = new Set(); this.home = this.pos.clone();
    this.rig = null; this.ch = null; this.spawned = false; this.data = o.data || {}; this.lookAt = null; this.stun = 0; this.iframe = 0; this.staggerImmune = 0; this.blood = 0;
    ACTORS.push(this);
  }
  get head() { return _v4.copy(this.pos).setY(this.pos.y + 1.62 * this.scale); }
  spawn() {
    if (this.spawned || !this.alive && !this.corpse) return; this.spawned = true;
    if (!this.rig) { this.rig = makeHuman(this.spec || randomHumanSpec()); this.rig.root.traverse(o => { if (o.isMesh) o.layers.enable(FOCUSABLE_LAYER); }); this.pose = copyPose(RELAX); }
    scene.add(this.rig.root); this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw;
    if (this.weaponId && !this.weapon) this.setWeapon(this.weaponId);
    if (PHYS.world && this.alive && this.usePhys !== false) this.ch = PHYS.makeChar(this.pos.x, this.pos.y, this.pos.z, .3 * this.scale, .55 * this.scale, this === PLAYER ? GRP.PLAYER : GRP.ACTOR);
  }
  despawn() {
    if (!this.spawned) return; this.spawned = false; if (this.rig && this.rig.ragdoll && !this.rig.ragdoll.frozen) freezeRagdoll(this.rig);
    if (this.rig) { scene.remove(this.rig.root); if (this.rig.tail && this.rig.tail.mesh.parent) scene.remove(this.rig.tail.mesh); }
    if (this.ch) { PHYS.removeChar(this.ch); this.ch = null; }
    if (this.trail) { this.trail.dispose(); this.trail = null; }
  }
  destroy() { this.despawn(); if (this.rig) { this.rig.mesh.geometry.dispose(); this.rig.mat.dispose(); this.rig = null; } const i = ACTORS.indexOf(this); if (i >= 0) ACTORS.splice(i, 1); this.removed = true; }
  // --------------------------------------------------------------- weapons
  setWeapon(id) {
    if (this.weapon) { this.weapon.parent && this.weapon.parent.remove(this.weapon); this.weapon = null; }
    if (this.sheath) { this.sheath.parent && this.sheath.parent.remove(this.sheath); this.sheath = null; }
    this.weaponId = id; if (!id || id === 'fists' || !this.rig) { this.wcls = 'fists'; return; }
    const W = WEAPONS[id]; this.wcls = W.cls; this.weapon = makeWeaponModel(id);
    if (['katana', 'tanto', 'nodachi'].includes(W.cls)) { this.sheath = makeSheath(W.cls); this.rig.hip.add(this.sheath); this.sheath.position.set(.2, .02, -.06); this.sheath.rotation.set(.35, 0, -.3); if (W.cls === 'nodachi') { this.rig.back.add(this.sheath); this.sheath.position.set(.05, .1, -.05); this.sheath.rotation.set(0, 0, 2.6); } }
    this.holster();
  }
  holster() { // put weapon away (sheathed / on back)
    const w = this.weapon; this.armed = false; if (!w || !this.rig) return;
    const c = this.wcls;
    if (c === 'katana' || c === 'tanto') { this.rig.hip.add(w); w.position.set(.2, .02, -.06); w.rotation.set(.35 + Math.PI, 0, -.3); w.translateZ(-.16); w.visible = true; }
    else if (c === 'nodachi') { this.rig.back.add(w); w.position.set(.05, .1, -.05); w.rotation.set(0, 0, 2.6); w.rotation.x = Math.PI / 2 - .3; w.visible = true; }
    else if (c === 'spear' || c === 'naginata' || c === 'kanabo' || c === 'gun') { this.rig.back.add(w); w.position.set(0, .05, -.05); w.rotation.set(-Math.PI / 2 + .35, 0, .5); w.translateZ(-.6); }
    else if (c === 'bow') { this.rig.back.add(w); w.position.set(0, 0, -.05); w.rotation.set(0, Math.PI / 2, .6); }
  }
  draw() { // weapon in hand
    const w = this.weapon; this.armed = true; if (!w || !this.rig) return; const c = this.wcls;
    if (c === 'bow') { this.rig.hand.l.add(w); w.position.set(0, -.02, .02); w.rotation.set(0, 0, 0); }
    else { this.rig.hand.r.add(w); w.position.set(0, 0, 0); w.rotation.set(0, 0, 0); if (c === 'spear' || c === 'naginata') { w.position.z = -.55; } if (c === 'gun') { w.position.z = -.25; w.rotation.x = 0; } }
    if (!this.trail && c !== 'bow' && c !== 'gun') this.trail = new Trail(this === PLAYER ? 0xbfe3ff : this.data.boss ? 0xff6040 : 0xffd8c0, 12);
  }
  // ------------------------------------------------------------- clips
  play(name, speed = 1, opts = {}) { const k = K[name]; if (!k) return; if (this.pose.hips[0] > Math.PI) this.pose.hips[0] -= TAU; this.clip = k; this.clipName = name; this.clipT = opts.t || 0; this.clipSpeed = speed; this.clipLoop = !!opts.loop; this.clipHold = !!opts.hold; }
  clipDone() { return !this.clip || this.clipT >= keyLen(this.clip); }
  // --------------------------------------------------- movement & physics
  moveTo(dt, vx, vz, opts = {}) {
    // integrates horizontal velocity with gravity; uses Rapier char controller when available
    this.vy -= 22 * dt; if (this.onGround && this.vy < -2) this.vy = -2;
    if (opts.vy !== undefined) this.vy = opts.vy;
    if (this.ch) {
      const before = this.pos.clone();
      PHYS.moveChar(this.ch, vx * dt, this.vy * dt, vz * dt);
      const np = this.ch.pos; this.pos.copy(np);
      const landed = this.ch.grounded && !this.onGround; const wasAir = !this.onGround; this.onGround = this.ch.grounded;
      if (this.onGround) { if (wasAir) this.landVel = this.vy; this.vy = Math.max(this.vy, -2); }
      else if (Math.abs(np.y - before.y) < 1e-4 && this.vy < -3) { this.vy = -3; }
      // never sink below terrain (safety)
      const th = hAt(this.pos.x, this.pos.z); if (this.pos.y < th - .4) { this.pos.y = th; PHYS.teleportChar(this.ch, this.pos.x, th, this.pos.z); this.vy = 0; this.onGround = true; }
      return landed;
    }
    // kinematic fallback (far actors): follow terrain or known floor
    this.pos.x += vx * dt; this.pos.z += vz * dt; const g = this.floorY ?? hAt(this.pos.x, this.pos.z); this.pos.y = g; this.vy = 0; this.onGround = true; return false;
  }
  teleport(x, y, z) { if (!isFinite(x) || !isFinite(z)) return; if (!isFinite(y)) y = isFinite(hAt(x, z)) ? hAt(x, z) : 0; this.pos.set(x, y, z); if (this.ch) PHYS.teleportChar(this.ch, x, y, z); this.vel.set(0, 0, 0); this.vy = 0; if (this.rig) this.rig.root.position.copy(this.pos); }
  faceTo(x, z, k = 8, dt = G.dt) { this.yaw = dampAngle(this.yaw, Math.atan2(x - this.pos.x, z - this.pos.z), k, dt); }
  dist(o) { return Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z); }
  // steering towards a point with simple obstacle avoidance (buildings, actors)
  steer(tx, tz, speed, dt, o = {}) {
    let dx = tx - this.pos.x, dz = tz - this.pos.z; const d = Math.hypot(dx, dz); if (d < (o.arrive || .4)) return true;
    dx /= d; dz /= d;
    // avoid buildings (outside only)
    if (!G.inBuildingOf || true) for (const b of nearbyBuildings(this.pos.x, this.pos.z, 14)) { if (b.inside(this.pos, .3)) continue; const ox = this.pos.x - b.x, oz = this.pos.z - b.z, od = Math.hypot(ox, oz), R = Math.max(b.w, b.d) * .62 + .6; if (b === o.goalB || Math.hypot(tx - b.x, tz - b.z) < R + 3) continue; if (od < R + 2.5 && od > .01) { const push = (R + 2.5 - od) / 2.5; if ((-ox * dx - oz * dz) / od > -.2) { dx += ox / od * push * 1.2; dz += oz / od * push * 1.2; } } }
    for (const a of ACTORS) { if (a === this || !a.spawned || !a.alive) continue; const ox = this.pos.x - a.pos.x, oz = this.pos.z - a.pos.z, od = Math.hypot(ox, oz); if (od < 1.3 && od > .01) { dx += ox / od * (1.3 - od) * .9; dz += oz / od * (1.3 - od) * .9; } }
    const l = Math.hypot(dx, dz) || 1; this.vel.x = damp(this.vel.x, dx / l * speed, 8, dt); this.vel.z = damp(this.vel.z, dz / l * speed, 8, dt);
    return d < (o.arrive || .4);
  }
  // route through a building door when target is inside a building
  routeTarget(target) {
    // returns intermediate waypoint to reach target (Vector3 with .b building or null)
    const tb = target.b, cb = this.curB;
    const inCur = cb && cb.inside(this.pos, .2);
    if (inCur && cb !== tb) { // leave current building via door
      const di = cb.doorInside, dw = cb.doorWorld; if (Math.hypot(this.pos.x - di.x, this.pos.z - di.z) > .8 && !this._exiting) return di; this._exiting = true; if (Math.hypot(this.pos.x - dw.x, this.pos.z - dw.z) > .7) return dw; this._exiting = false; this.curB = null; return target;
    }
    if (tb && !tb.inside(this.pos, .2)) { const dw = tb.doorWorld, di = tb.doorInside; if (!this._entering && Math.hypot(this.pos.x - dw.x, this.pos.z - dw.z) > .8) return dw; this._entering = true; if (Math.hypot(this.pos.x - di.x, this.pos.z - di.z) > .6) return di; this._entering = false; this.curB = tb; return target; }
    if (tb) this.curB = tb;
    return target;
  }
  // --------------------------------------------------------- animation
  animate(dt, base) {
    const rig = this.rig; if (!rig || this.ragdolled) return;
    if (this.forcePose) { base = this.forcePose; this.clip = null; }
    let tgt;
    if (this.clip) {
      this.clipT += dt * this.clipSpeed; if (this.clipLoop && this.clipT > keyLen(this.clip)) this.clipT %= keyLen(this.clip);
      tgt = samplePose(this.clip, Math.min(this.clipT, keyLen(this.clip)), _poseTmp);
      if (this.seatPose) { const S = this.seatPose; for (const j of ['hips', 'lHip', 'lKn', 'lAnk', 'rHip', 'rKn', 'rAnk']) if (S[j]) tgt[j] = S[j].slice ? S[j].slice() : S[j]; tgt.hy = S.hy || 0; tgt.hx = S.hx || 0; tgt.hz = S.hz || 0; } // eat/drink seated: arms animate, legs stay seated
      blendTo(this.pose, tgt, this.clipBlend || 26, dt);
      if (this.clipDone() && !this.clipLoop && !this.clipHold) this.clip = null;
    } else { tgt = base; blendTo(this.pose, tgt, this.baseBlend || 12, dt); }
    const p = copyPose(this.pose, _poseOut);
    { // living layer: breathing, weight shifts, glances, talking hands – nobody stands like a statue
      const t = this.t, id = this.id * 1.37, still = !this.clip && this.spd < .2 && this.state !== 'climb', calm = this.clip ? .35 : 1;
      const br = Math.sin(t * (this.spd > 2 || this.state === 'attack' ? 3.4 : 1.6) + id); p.chest[0] += br * .03 * calm; p.neck[0] -= br * .012; p.lSh[2] -= br * .025 * calm; p.rSh[2] += br * .025 * calm;
      if (still && this.state !== 'sleep' && this.state !== 'sit') { const s = Math.sin(t * .42 + id), s2 = Math.sin(t * .27 + id * 2.1); p.hips[2] += s * .03; p.spine[2] -= s * .025; p.chest[1] += s2 * .04; p.head[1] += Math.sin(t * .33 + id * 3) * .16 + (Math.sin(t * .11 + id) > .85 ? .35 : 0); p.head[0] += Math.sin(t * .21 + id) * .05; p.lKn[0] += Math.max(0, s) * .1; p.rKn[0] += Math.max(0, -s) * .1; p.lSh[0] += Math.sin(t * .7 + id) * .04; p.rSh[0] += Math.sin(t * .61 + id + 1) * .04; p.lEl[0] -= Math.max(0, Math.sin(t * .5 + id)) * .08; p.rWr[1] += Math.sin(t * .8 + id) * .1; }
      if (this.rig.talk > 0 && !this.clip && this.state !== 'sleep') { const g = Math.min(1, this.rig.talk * 1.5) * (p.rSh[0] < -.25 ? .45 : 1), a = t * 2.2 + id; p.rSh[0] -= (.22 + Math.sin(a) * .16) * g; p.rEl[0] -= (.4 + Math.sin(a * 1.3) * .22) * g; p.rSh[2] += .12 * g; p.rWr[2] += Math.sin(a * 1.9) * .3 * g; if (Math.sin(t * .8 + id) > -.2) { p.lSh[0] -= (.14 + Math.sin(a * .8 + 1) * .12) * g; p.lEl[0] -= (.3 + Math.sin(a * 1.1) * .15) * g; } p.head[0] += Math.sin(a * 1.7) * .06 * g; p.head[1] += Math.sin(a * .6) * .1 * g; p.chest[1] += Math.sin(a * .5) * .06 * g; }
    }
    if (this.lookAt && !this.clip) { const a = Math.atan2(this.lookAt.x - this.pos.x, this.lookAt.z - this.pos.z); const d = clamp(angDiff(this.yaw, a), -1.1, 1.1); p.head[1] += d * .7; p.neck[1] += d * .25; p.chest[1] += d * .15; }
    if (this.onGround && !this.clip && this.useIK !== false && Q.lod > .8 && this.distCam < 25) footIK(rig, p, this.pos, (x, z) => this.floorY ?? groundHeightFast(x, z, this.pos.y), this.yaw, this.scale);
    updateSprings(rig, dt);
    applyPoseToRig(rig, p);
    rig.root.position.copy(this.pos); rig.root.rotation.y = this.yaw;
    if (rig.tail && Q.hairPhys && this.distCam < 40) updateHairChain(rig, dt);
    updateFace(rig, dt, this.lookAt ? _v3.copy(this.lookAt).setY(this.lookAt.y + (this.lookAt.isActorPos ? 1.6 : 0)) : null);
    // trail
    if (this.trail && this.weapon) { this.weapon.userData.tip.getWorldPosition(_v1); this.weapon.userData.base.getWorldPosition(_v2); this.trail.update(_v2, _v1, !!this.hitActive); }
  }
}
const _poseTmp = P0(), _poseOut = P0();
function groundHeightFast(x, z, y) { const h = hAt(x, z); if (G.inBuilding || y > h + .4) { const f = PHYS.floorAt(x, y, z, .6, 1.2); if (f !== null) return f; } return h; }

// ------------------------------------------------------------------- camera
const CAM = { yaw: Math.PI, pitch: .2, dist: 4.4, pivot: V3(), mode: 'tp', fp: false, lock: null, fov: 60, shake: 0, cineZoom: 0, aimT: 0, recoil: 0, inside: 0 };
const _camDir = V3(), _camPos = V3();
function updateCamera(dt, rdt) {
  const P = PLAYER; if (!P) return;
  if (G.cine) { // smooth glide from the current view into the shot instead of a hard cut
    if (CINE.blend > 0) { CINE.blend = Math.max(0, CINE.blend - rdt / (CINE.blendDur || 1.2)); const k = ease(1 - CINE.blend); camera.position.lerpVectors(CINE.fromPos, CINE.cam.pos, k); _v3.lerpVectors(CINE.fromLook, CINE.cam.look, k); camera.lookAt(_v3); camera.fov = damp(camera.fov, CINE.cam.fov, 6, rdt); camera.near = .2; camera.updateProjectionMatrix(); return; }
    camera.position.copy(CINE.cam.pos); camera.lookAt(CINE.cam.look); camera.fov = damp(camera.fov, CINE.cam.fov, 6, rdt); camera.near = .2; camera.updateProjectionMatrix(); applyShake(rdt); return; }
  const lk = INPUT.look(rdt); const aiming = P.aiming;
  const sens = (aiming ? .55 : 1) * lerp(1, .35, G.focusBlend || 0); CAM.yaw -= lk.dx * sens; CAM.pitch = clamp(CAM.pitch + lk.dy * sens, -1.2, 1.35);
  CAM.aimT = damp(CAM.aimT, aiming ? 1 : 0, 10, rdt);
  if (CAM.fp) { // first person: camera at the eyes
    const h = P.rig.bones.head; h.updateWorldMatrix(true, false); h.getWorldPosition(_camPos); const fwd = _v1.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    camera.position.copy(_camPos).addScaledVector(fwd, .12 * P.scale).add(_v2.set(0, .06 * P.scale, 0));
    const dir = _camDir.set(-Math.sin(CAM.yaw) * Math.cos(CAM.pitch), -Math.sin(CAM.pitch), -Math.cos(CAM.yaw) * Math.cos(CAM.pitch));
    camera.lookAt(_v3.copy(camera.position).add(dir)); camera.near = .08;
    camera.fov = damp(camera.fov, (aiming ? 40 : SETTINGS.controls.fov + 6), 8, rdt); camera.updateProjectionMatrix(); applyShake(rdt); return;
  }
  camera.near = .2;
  const right = _v1.set(Math.cos(CAM.yaw), 0, -Math.sin(CAM.yaw));
  const mounted = P.mount; const crouch = P.crouch && !mounted;
  let D = mounted ? 6.2 : CAM.lock ? 5.2 : P.spd > 2.6 ? 4.9 : 4.2; if (crouch) D -= .5; if (P.swimming) D = 4.8;
  D = lerp(D, 1.75, CAM.aimT); D *= lerp(1, .72, G.indoor);
  const ph = mounted ? 2.35 : crouch ? 1.2 : P.swimming ? .55 : 1.58;
  const piv = _v2.copy(P.pos).add(_v3.set(0, ph * P.scale + P.pose.hy * .4, 0)).addScaledVector(right, lerp(.5, .62, CAM.aimT) * (1 - G.indoor * .3));
  if (CAM.lock && CAM.lock.alive) piv.lerp(_v3.copy(CAM.lock.pos).setY(CAM.lock.pos.y + 1.3), .18);
  CAM.pivot.lerp(piv, 1 - Math.exp(-16 * rdt));
  if (CAM.lock && CAM.lock.alive && !aiming) { const a = Math.atan2(CAM.lock.pos.x - P.pos.x, CAM.lock.pos.z - P.pos.z) + Math.PI; CAM.yaw = dampAngle(CAM.yaw, a, 5, rdt); CAM.pitch = damp(CAM.pitch, .22, 3, rdt); }
  CAM.dist = damp(CAM.dist, D, 4, rdt);
  const dir = _camDir.set(Math.sin(CAM.yaw) * Math.cos(CAM.pitch), Math.sin(CAM.pitch), Math.cos(CAM.yaw) * Math.cos(CAM.pitch));
  // collision with static world
  let d = CAM.dist; const hit = PHYS.ray(CAM.pivot, dir, CAM.dist + .3, igroups(0xffff, GRP.STATIC)); if (hit) d = Math.max(.35, hit.d - .3);
  _camPos.copy(CAM.pivot).addScaledVector(dir, d);
  const gh = hAt(_camPos.x, _camPos.z); if (_camPos.y < gh + .35) _camPos.y = gh + .35;
  const sl = surfaceAt(_camPos.x, _camPos.z); if (!P.swimming && _camPos.y < sl + .25 && waterDepthAt(_camPos.x, _camPos.z) > .3) _camPos.y = sl + .25;
  camera.position.copy(_camPos); camera.lookAt(CAM.pivot);
  if (CAM.recoil > 0) { camera.rotateX(CAM.recoil * .08); CAM.recoil = Math.max(0, CAM.recoil - rdt * 4); }
  const sprintFov = P.spd > 2.6 ? 6 : 0; camera.fov = damp(camera.fov, lerp(SETTINGS.controls.fov + sprintFov + (mounted && P.mount.speed > 10 ? 8 : 0), 42, CAM.aimT), 5, rdt); camera.updateProjectionMatrix();
  // foliage / building cutout between camera and player
  GU.uCutA.value.copy(camera.position); GU.uCutB.value.copy(P.pos).setY(P.pos.y + 1.2); GU.uCutR.value = d < CAM.dist - .2 || G.indoor > .5 ? 0 : 1.1;
  applyShake(rdt);
}
function applyShake(rdt) { if (CAM.shake > 0) { CAM.shake = Math.max(0, CAM.shake - rdt * 1.6); const s = CAM.shake * CAM.shake * .3 * SETTINGS.controls.camShake; camera.position.add(_v1.set(rr(-s, s), rr(-s, s), rr(-s, s))); } }
function shake(v) { CAM.shake = Math.max(CAM.shake, v); INPUT.rumble(Math.min(1, v), 100 + v * 200); }
function camForward() { return V3(-Math.sin(CAM.yaw), 0, -Math.cos(CAM.yaw)); }
function camRight() { return V3(Math.cos(CAM.yaw), 0, -Math.sin(CAM.yaw)); }
