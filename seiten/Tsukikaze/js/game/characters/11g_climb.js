// =============================================================================
//  11g CLIMBING: houses (beams, lattice, wooden walls), low walls & palisades,
//                branchy trees, boulders, cliffs and steep mountain faces.
//                Smooth plaster walls, tall halls and bare trunks are refused.
//                Hand-over-hand animation that differs per surface; mantle.
// =============================================================================
const CLIMB_TREES = new Set(['maple', 'ginkgo', 'sakura', 'broad', 'willow', 'dead']);
const SMOOTH_TYPES = new Set(['kura', 'hall']);
const ROOFS = new Map(); // building id -> colliders (walkable roof planes, created on demand)
const _cR = V3(), _cD = V3();
function climbRay(o, d, len) { // physics ray, plus an exact march against the terrain height field (rock faces)
  const h = PHYS.ray(o, d, len, igroups(0xffff, GRP.STATIC)); const maxD = h ? h.d : len;
  for (let t = .05; t < maxD; t += .06) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (hAt(x, z) > y) { let a = t - .06, b = t; for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (hAt(o.x + d.x * m, o.z + d.z * m) > o.y + d.y * m) b = m; else a = m; } const px = o.x + d.x * b, pz = o.z + d.z * b; return { d: b, point: V3(px, o.y + d.y * b, pz), normal: normalAt(px, pz, V3()), collider: PHYS.terrain }; } }
  return h;
}
function buildingAt(p) { for (const b of nearbyBuildings(p.x, p.z, 30)) { const [lx, lz] = b.toLocal(p); if (Math.abs(lx) < b.w / 2 + .6 && Math.abs(lz) < b.d / 2 + .6) return b; } return null; }
function ensureRoof(b) {
  if (ROOFS.has(b.id)) return; const eave = b.fy + b.H; const pitch = .5; const half = b.d / 2 + .3; const rise = half * Math.tan(pitch); const cols = [];
  for (const s of [-1, 1]) { const len = half / Math.cos(pitch); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-s * pitch, b.rot, 0, 'YXZ'));
    const c = b.local(0, -s * half / 2); const d = RAPIER.ColliderDesc.cuboid(b.w / 2 + .3, .12, len / 2).setTranslation(c.x, eave + rise / 2, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); cols.push(PHYS.addStatic(d)); }
  ROOFS.set(b.id, { b, cols });
}
function pruneRoofs(p) { for (const [id, r] of ROOFS) if (Math.hypot(r.b.x - p.x, r.b.z - p.z) > 80) { for (const c of r.cols) PHYS.removeStatic(c); ROOFS.delete(id); } }
// what is in front of the player, and may it be climbed?
function probeClimb(P) {
  if (G.inBuilding) return null; { const up = PHYS.ray(_cR.copy(P.pos).setY(P.pos.y + 1.6), _cD.set(0, 1, 0), 2.4, igroups(0xffff, GRP.STATIC)); const k = up && up.collider && up.collider.userData && up.collider.userData.kind; if (k === 'floor' || k === 'ceiling' || k === 'step') return null; } // indoors (ceiling above): no climbing through floors
  const f = _cD.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); const o = _cR.copy(P.pos).setY(P.pos.y + 1.1);
  const hit = climbRay(o, f, 1.1); if (!hit) return null;
  const n = hit.normal.clone(); const ud = hit.collider && hit.collider.userData;
  if (hit.collider === PHYS.terrain) { if (n.y > .72) return null; return { type: 'rock', n, point: hit.point }; }
  if (ud && ud.kind === 'tree') { const i = ud.inst, o6 = i * 6, pr = VEG.protos[VEG.inst[o6 + 5]]; const s = VEG.inst[o6 + 4];
    if (!CLIMB_TREES.has(pr.name)) return { refuse: pr.name === 'bamboo' ? 'Bambus ist zu glatt zum Klettern.' : 'Keine Äste weit unten – dieser Stamm ist zu glatt.' };
    return { type: 'tree', cx: VEG.inst[o6], cz: VEG.inst[o6 + 2], r: Math.min(pr.trunk * s, 1.6), top: VEG.inst[o6 + 1] + pr.h * s * .42, n, point: hit.point }; }
  if (ud && ud.kind === 'rock') return { type: 'rock', n: n.setY(0).normalize(), point: hit.point, boulder: true };
  const b = buildingAt(hit.point);
  if (b) { if (SMOOTH_TYPES.has(b.type) || b.H > 7.5) return { refuse: 'Die Wand ist zu hoch und zu glatt.' }; if (b.inside(P.pos, .2)) return null; return { type: 'wood', n: n.setY(0).normalize(), point: hit.point, b }; }
  // other walls (palisades, fences, castle walls): measure their height
  let top = null; for (let h = 1.6; h <= 7; h += .6) { if (!climbRay(_v1.copy(P.pos).setY(P.pos.y + h), f, 1.3)) { top = h; break; } }
  if (top === null || top > 5.2) return { refuse: 'Zu hoch und zu glatt zum Klettern.' };
  return { type: top < 2.6 ? 'vault' : 'wood', n: n.setY(0).normalize(), point: hit.point };
}
function tryStartClimb(P, force) {
  if (P.mount || P.swimming || P.st < 8 || !PHYS.world) return false;
  const C = probeClimb(P); if (!C) return false;
  if (C.refuse) { if (force && G.time - (P.refuseT || 0) > 2) { P.refuseT = G.time; notify(C.refuse); } return false; }
  P.climb = Object.assign(C, { prog: 0, t: 0, ang: Math.atan2(P.pos.z - (C.cz || 0), P.pos.x - (C.cx || 0)) });
  P.state = 'climb'; P.vel.set(0, 0, 0); P.vy = 0; P.crouch = false; if (P.armed) P.holster(); if (P.ch) PHYS.setCharEnabled(P.ch, false);
  if (C.b) ensureRoof(C.b); SFX.cloth(); makeNoise(P.pos, 3, 'step', P);
  if (C.type === 'vault') { startMantle(P, true); }
  return true;
}
function endClimb(P, vel) { P.climb = null; P.state = vel ? 'air' : 'move'; if (P.ch) { PHYS.setCharEnabled(P.ch, true); PHYS.teleportChar(P.ch, P.pos.x, P.pos.y, P.pos.z); } P.onGround = !vel; if (vel) { P.vel.set(vel.x, 0, vel.z); P.vy = vel.y; P.fallMinVy = 0; P.noGrabT = G.time + (vel.y > 7 ? .15 : .7); } }
function startMantle(P, quick) {
  const C = P.climb; const into = V3(-C.n.x, 0, -C.n.z).normalize();
  const probe = V3(P.pos.x + into.x * .8, P.pos.y + (quick ? 3.2 : 2.6), P.pos.z + into.z * .8);
  const h = PHYS.ray(probe, V3(0, -1, 0), quick ? 4 : 3.2, igroups(0xffff, GRP.STATIC));
  const ty = h ? h.point.y : Math.max(P.pos.y + 1.5, hAt(probe.x, probe.z));
  C.mantle = { from: P.pos.clone(), to: V3(probe.x, ty + .02, probe.z), t: 0, dur: quick ? .55 : .8 }; SFX.cloth();
}
// called from Player.update while state === 'climb'
Player.prototype.climbUpdate = function (dt, ctl) {
  const P = this, C = P.climb; if (!C) { P.state = 'move'; return; } C.t += dt;
  if (C.mantle) { const M = C.mantle; M.t += dt / M.dur; const k = clamp(M.t, 0, 1); const up = smoothstep(0, .6, k), fw = smoothstep(.35, 1, k);
    P.pos.set(lerp(M.from.x, M.to.x, fw), lerp(M.from.y, M.to.y + .25, up) - .25 * smoothstep(.8, 1, k), lerp(M.from.z, M.to.z, fw));
    if (k >= 1) { P.pos.copy(M.to); endClimb(P); } return; }
  const mv = ctl ? INPUT.move() : { x: 0, y: 0, mag: 0 }; const speed = C.type === 'rock' ? .85 : C.type === 'tree' ? 1.0 : 1.2;
  P.st -= dt * (mv.mag > .1 ? 7 : 2.5) * (1 - (SAVE.skills.akrobatik || 0) * .3); P.stDelay = .6;
  if (P.st <= 0) { notify('Deine Kraft verlässt dich!', 'red'); endClimb(P, V3(C.n.x * 1.5, 0, C.n.z * 1.5)); return; }
  if (ctl && INPUT.pressed('jump')) { const back = mv.y < -.3; endClimb(P, back || C.type === 'tree' ? V3(C.n.x * 5, 6, C.n.z * 5) : V3(C.n.x * 1.2, 7.5, C.n.z * 1.2)); if (!back && C.type !== 'tree') { P.climbBoost = .4; } SFX.whoosh(.5); return; }
  if (ctl && (INPUT.pressed('crouch') || INPUT.pressed('dodge'))) { endClimb(P, V3(C.n.x * 1.5, 0, C.n.z * 1.5)); return; }
  const dy = mv.y * speed * dt, dx = mv.x * speed * dt * .8; C.prog += Math.hypot(dx, dy);
  if (C.type === 'tree') {
    C.ang += dx / Math.max(.4, C.r + .3); const R = C.r + .32; P.pos.x = C.cx + Math.cos(C.ang) * R; P.pos.z = C.cz + Math.sin(C.ang) * R; P.pos.y += dy;
    C.n.set(Math.cos(C.ang), 0, Math.sin(C.ang)); P.yaw = Math.atan2(-C.n.x, -C.n.z);
    const g = hAt(P.pos.x, P.pos.z); if (P.pos.y <= g && dy < 0) { P.pos.y = g; endClimb(P); return; }
    if (P.pos.y > C.top - 1.6) { P.pos.y = C.top - 1.6; C.perch = true; } else C.perch = false;
    if (Math.floor(C.prog / .45) !== C.lastGrip) { C.lastGrip = Math.floor(C.prog / .45); SFX.cloth(); if (rand() < .5) vegImpulse(P.pos.clone().setY(P.pos.y + 2), .6); }
    return;
  }
  // walls, beams, rock faces: move along the surface, re-snap every frame
  const right = V3(C.n.z, 0, -C.n.x); const np = P.pos.clone().addScaledVector(right, dx); np.y += dy;
  const into = V3(-C.n.x, -C.n.y * 0, -C.n.z).normalize();
  const h = climbRay(_v1.set(np.x + C.n.x * .3, np.y + 1.1, np.z + C.n.z * .3), into, 1.4);
  if (h) { const n = h.normal; if (C.type !== 'rock' || n.y < .72) { C.n.copy(n); if (C.type !== 'rock') C.n.setY(0); C.n.normalize(); P.pos.set(h.point.x + C.n.x * .34, np.y, h.point.z + C.n.z * .34); } else { // slope flattens out: walk away on top
      P.pos.set(np.x, h.point.y, np.z); endClimb(P); return; } }
  else if (dy > 0) { startMantle(P); return; } // reached the top edge
  else if (Math.abs(dx) > 0) { /* nothing to hold sideways: stay */ }
  // hands reach over the top -> ledge
  if (dy > 0 && !climbRay(_v1.set(P.pos.x + C.n.x * .3, P.pos.y + 1.95, P.pos.z + C.n.z * .3), into, 1.2)) { startMantle(P); return; }
  P.yaw = Math.atan2(-C.n.x, -C.n.z);
  const g = groundHeightFast(P.pos.x, P.pos.z, P.pos.y + .2); if (P.pos.y <= g + .02 && dy < 0) { P.pos.y = g; endClimb(P); return; }
  if (Math.floor(C.prog / .42) !== C.lastGrip) { C.lastGrip = Math.floor(C.prog / .42); SFX.step(.3, C.type === 'rock' ? 'stone' : 'wood', P.pos); if (C.type === 'rock' && rand() < .4) dust(P.pos.clone().setY(P.pos.y + .3), 1, .4, [.55, .5, .45]); }
  pruneRoofs(P.pos);
};
// pose: alternating reach & plant, driven by distance climbed so hands seem to grip and stay put
const _clP = P0();
Player.prototype.climbPose = function () {
  const P = this, C = P.climb, p = copyPose(RELAX, _clP); if (!C) return p;
  if (C.mantle) { const k = clamp(C.mantle.t, 0, 1); p.lSh = [-2.4 + k * 2, 0, -.25]; p.rSh = [-2.4 + k * 2, 0, .25]; p.lEl = [-.4 - Math.sin(k * Math.PI) * 1.2, 0, 0]; p.rEl = [-.4 - Math.sin(k * Math.PI) * 1.2, 0, 0]; p.lHip = [-1.5 * Math.sin(k * Math.PI), 0, -.1]; p.rHip = [-.9 * Math.sin(k * Math.PI), 0, .1]; p.lKn = [2 * Math.sin(k * Math.PI), 0, 0]; p.rKn = [1.4 * Math.sin(k * Math.PI), 0, 0]; p.spine = [.5 * Math.sin(k * Math.PI), 0, 0]; p.hy = -.2 * Math.sin(k * Math.PI); return p; }
  const ph = (C.prog / (C.type === 'rock' ? .5 : .42)) * Math.PI; const a = Math.sin(ph), b = -a; // left reaches while right pulls
  const reach = v => -2.0 - .75 * Math.max(0, v), pull = v => -1.3 + .3 * Math.min(0, v);
  if (C.type === 'tree') { // hug the trunk, legs wrapped around it
    p.lSh = [reach(a) + .3, 0, .45]; p.rSh = [reach(b) + .3, 0, -.45]; p.lEl = [-1.2 - .4 * Math.max(0, -a), 0, 0]; p.rEl = [-1.2 - .4 * Math.max(0, -b), 0, 0];
    p.lHip = [-1.15 - .3 * Math.max(0, b), 0, -.55]; p.rHip = [-1.15 - .3 * Math.max(0, a), 0, .55]; p.lKn = [1.7, 0, 0]; p.rKn = [1.7, 0, 0]; p.lAnk = [-.3, 0, 0]; p.rAnk = [-.3, 0, 0];
    p.spine = [.25, 0, 0]; p.head = [-.35, 0, 0]; p.hy = -.12;
    if (C.perch) { const s = copyPose(SIT_STOOL, _clP); s.lSh = [-1.3, 0, .5]; s.rSh = [-.6, 0, .1]; s.head = [.1, Math.sin(G.time * .4) * .6, 0]; return s; }
    return p;
  }
  if (C.type === 'rock') { // wide, low, searching for holds
    p.lSh = [reach(a) + .35, 0, -.55]; p.rSh = [reach(b) + .35, 0, .55]; p.lEl = [-.9 - .7 * Math.max(0, -a), 0, 0]; p.rEl = [-.9 - .7 * Math.max(0, -b), 0, 0]; p.lWr = [.5, 0, 0]; p.rWr = [.5, 0, 0];
    p.lHip = [-.9 - .6 * Math.max(0, b), 0, -.35]; p.rHip = [-.9 - .6 * Math.max(0, a), 0, .35]; p.lKn = [1.2 + .6 * Math.max(0, b), 0, 0]; p.rKn = [1.2 + .6 * Math.max(0, a), 0, 0]; p.lAnk = [-.5, 0, 0]; p.rAnk = [-.5, 0, 0];
    p.spine = [.35, 0, 0]; p.chest = [.15, a * .12, 0]; p.head = [-.55, a * .25, 0]; p.hy = -.15; return p;
  }
  // beams, lattices, wooden walls: hand over hand, close to the wall
  p.lSh = [a > 0 ? reach(a) : pull(a), 0, -.18]; p.rSh = [b > 0 ? reach(b) : pull(b), 0, .18]; p.lEl = [-.5 - .9 * Math.max(0, -a), 0, 0]; p.rEl = [-.5 - .9 * Math.max(0, -b), 0, 0]; p.lWr = [.35, 0, 0]; p.rWr = [.35, 0, 0];
  p.lHip = [-.6 - .7 * Math.max(0, b), 0, -.08]; p.rHip = [-.6 - .7 * Math.max(0, a), 0, .08]; p.lKn = [.9 + .8 * Math.max(0, b), 0, 0]; p.rKn = [.9 + .8 * Math.max(0, a), 0, 0]; p.lAnk = [-.35, 0, 0]; p.rAnk = [-.35, 0, 0];
  p.hips[2] = Math.sin(ph) * .07; p.hx = Math.sin(ph) * .035; p.chest[0] += Math.sin(G.time * 2.3) * .03;
  p.spine = [.18, 0, 0]; p.head = [-.45 - .15 * Math.abs(a), a * .2, 0]; p.hy = -.08; return p;
};
