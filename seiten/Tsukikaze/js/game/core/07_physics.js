// =============================================================================
//  07 PHYSICS (Rapier): terrain heightfield, statics, dynamic props, character
//                       controllers, ray casts
// =============================================================================
const GRP = { STATIC: 1, PROP: 2, PLAYER: 4, ACTOR: 8, RAGDOLL: 16, TRIGGER: 32, DEBRIS: 64 };
const igroups = (member, filter) => ((member & 0xffff) << 16) | (filter & 0xffff);
const PHYS = {
  world: null, ready: false, props: [], statics: new Set(), acc: 0, hfOK: true,
  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
    this.eventQueue = new RAPIER.EventQueue(true);
    // terrain heightfield (Rapier: rows = Z, cols = X, column-major)
    const n = HN - 1; const hf = new Float32Array(HN * HN);
    for (let gz = 0; gz < HN; gz++) for (let gx = 0; gx < HN; gx++) hf[gx * HN + gz] = H2[gz * HN + gx];
    const desc = RAPIER.ColliderDesc.heightfield(n, n, hf, { x: WORLD, y: 1, z: WORLD }).setFriction(.9).setCollisionGroups(igroups(GRP.STATIC, 0xffff));
    this.terrain = this.world.createCollider(desc);
    this.ready = true;
    // sanity check of orientation
    const tests = [[123, -456], [-800, 300], [600, 900]]; let err = 0;
    for (const [x, z] of tests) { const h = this.groundRay(x, z, 2000); if (h !== null) err = Math.max(err, Math.abs(h - hAt(x, z))); }
    if (err > 2) { // transposed – rebuild other way
      this.world.removeCollider(this.terrain, false);
      for (let gz = 0; gz < HN; gz++) for (let gx = 0; gx < HN; gx++) hf[gz * HN + gx] = H2[gz * HN + gx];
      this.terrain = this.world.createCollider(RAPIER.ColliderDesc.heightfield(n, n, hf, { x: WORLD, y: 1, z: WORLD }).setFriction(.9).setCollisionGroups(igroups(GRP.STATIC, 0xffff)));
      console.warn('heightfield transposed', err);
    }
  },
  addStatic(desc, group = GRP.STATIC) { desc.setCollisionGroups(igroups(group, 0xffff)); const c = this.world.createCollider(desc); this.statics.add(c); return c; },
  removeStatic(c) { if (!c || !this.statics.has(c)) return; this.statics.delete(c); this.world.removeCollider(c, true); },
  box(x, y, z, hx, hy, hz, rotY = 0, group = GRP.STATIC, data) {
    const d = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(.8);
    if (rotY) { const q = _q1.setFromAxisAngle(_v1.set(0, 1, 0), rotY); d.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); }
    const c = this.addStatic(d, group); if (data) c.userData = data; return c;
  },
  // world-space ray cast, returns {d, point, normal, collider} or null
  ray(o, dir, max, groups = igroups(0xffff, GRP.STATIC | GRP.PROP), exclude) {
    if (!this.world) return null;
    const r = new RAPIER.Ray({ x: o.x, y: o.y, z: o.z }, { x: dir.x, y: dir.y, z: dir.z });
    const h = this.world.castRayAndGetNormal(r, max, true, undefined, groups, exclude, undefined);
    if (!h) return null; const t = h.timeOfImpact;
    return { d: t, point: V3(o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t), normal: V3(h.normal.x, h.normal.y, h.normal.z), collider: h.collider };
  },
  groundRay(x, z, fromY = 1e3, groups) { const h = this.ray(_v2.set(x, fromY, z), _v3.set(0, -1, 0), fromY + 100, groups); return h ? h.point.y : null; },
  // floor height under a point (static only, excluding terrain if wanted)
  floorAt(x, y, z, up = 1.2, down = 3) { const h = this.ray(_v2.set(x, y + up, z), _v3.set(0, -1, 0), up + down, igroups(0xffff, GRP.STATIC)); return h ? h.point.y : null; },
  // --------------------------------------------------- character controllers
  makeChar(x, y, z, radius = .32, halfH = .58, group = GRP.ACTOR, opts = {}) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + halfH + radius, z));
    const col = this.world.createCollider(RAPIER.ColliderDesc.capsule(halfH, radius).setCollisionGroups(igroups(group, opts.filter ?? (GRP.STATIC | GRP.PROP | GRP.PLAYER | GRP.ACTOR))).setFriction(0), body);
    const cc = this.world.createCharacterController(.04);
    cc.setUp({ x: 0, y: 1, z: 0 }); cc.setMaxSlopeClimbAngle((opts.climb || 52) * Math.PI / 180); cc.setMinSlopeSlideAngle((opts.slide || 58) * Math.PI / 180);
    cc.enableAutostep(opts.step ?? .45, .18, false); cc.enableSnapToGround(opts.snap ?? .5); cc.setSlideEnabled(true); cc.setApplyImpulsesToDynamicBodies(true); cc.setCharacterMass(opts.mass || 75);
    return { body, col, cc, r: radius, hh: halfH, grounded: false, pos: V3(x, y, z), groups: igroups(0xffff, opts.moveFilter ?? (GRP.STATIC | GRP.PROP | GRP.ACTOR | GRP.PLAYER)) };
  },
  moveChar(ch, dx, dy, dz) {
    ch.cc.computeColliderMovement(ch.col, { x: dx, y: dy, z: dz }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, ch.groups);
    const m = ch.cc.computedMovement(); const t = ch.body.translation();
    ch.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    ch.grounded = ch.cc.computedGrounded();
    ch.pos.set(t.x + m.x, t.y + m.y - ch.hh - ch.r, t.z + m.z);
    ch.lastMove = m;
    // collisions (walls) for feedback
    ch.hits = ch.cc.numComputedCollisions();
    return ch.pos;
  },
  teleportChar(ch, x, y, z) { ch.body.setTranslation({ x, y: y + ch.hh + ch.r, z }, true); ch.body.setNextKinematicTranslation({ x, y: y + ch.hh + ch.r, z }); ch.pos.set(x, y, z); },
  removeChar(ch) { if (!ch || ch.removed) return; ch.removed = true; try { this.world.removeCharacterController(ch.cc); } catch (e) { } this.world.removeRigidBody(ch.body); },
  setCharEnabled(ch, on) { ch.col.setEnabled(on); },
  // ------------------------------------------------------------ dynamic props
  addProp(mesh, shape, o = {}) {
    const p = mesh.position, q = mesh.quaternion;
    const bd = RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setLinearDamping(o.ldamp ?? .15).setAngularDamping(o.adamp ?? .35).setCanSleep(true);
    if (o.sleep !== false) bd.setSleeping(true);
    const body = this.world.createRigidBody(bd);
    let cd;
    if (shape.type === 'box') cd = RAPIER.ColliderDesc.cuboid(shape.hx, shape.hy, shape.hz);
    else if (shape.type === 'cyl') cd = RAPIER.ColliderDesc.cylinder(shape.hh, shape.r);
    else if (shape.type === 'ball') cd = RAPIER.ColliderDesc.ball(shape.r);
    else cd = RAPIER.ColliderDesc.capsule(shape.hh, shape.r);
    if (shape.off) cd.setTranslation(shape.off.x, shape.off.y, shape.off.z);
    cd.setDensity(o.density ?? 400).setFriction(o.friction ?? .7).setRestitution(o.rest ?? .15).setCollisionGroups(igroups(GRP.PROP, GRP.STATIC | GRP.PROP | GRP.PLAYER | GRP.ACTOR | GRP.RAGDOLL)).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
    cd.setContactForceEventThreshold(o.breakForce ?? 1e9);
    const col = this.world.createCollider(cd, body);
    const prop = { mesh, body, col, kind: o.kind || 'prop', breakable: !!o.breakable, hp: o.hp ?? 30, broken: false, onBreak: o.onBreak, sound: o.sound || 'wood', owner: o.owner, lastHit: 0 };
    col.userData = { prop }; body.userData = { prop };
    mesh.matrixAutoUpdate = true; this.props.push(prop);
    return prop;
  },
  removeProp(prop) { if (prop.removed) return; prop.removed = true; this.world.removeRigidBody(prop.body); const i = this.props.indexOf(prop); if (i >= 0) this.props.splice(i, 1); },
  impulse(prop, imp, point) { prop.body.wakeUp(); if (point) prop.body.applyImpulseAtPoint({ x: imp.x, y: imp.y, z: imp.z }, { x: point.x, y: point.y, z: point.z }, true); else prop.body.applyImpulse({ x: imp.x, y: imp.y, z: imp.z }, true); },
  // sphere query for props (hits, explosions)
  propsNear(p, r) { const out = []; for (const pr of this.props) { if (pr.broken) continue; const t = pr.body.translation(); if ((t.x - p.x) ** 2 + (t.y - p.y) ** 2 + (t.z - p.z) ** 2 < r * r) out.push(pr); } return out; },
  step(dt) {
    if (!this.world) return;
    this.world.timestep = clamp(dt, 1 / 144, 1 / 30);
    this.world.step(this.eventQueue);
    this.eventQueue.drainContactForceEvents(ev => {
      const c1 = this.world.getCollider(ev.collider1()), c2 = this.world.getCollider(ev.collider2());
      const f = ev.totalForceMagnitude();
      for (const c of [c1, c2]) { const pr = c && c.userData && c.userData.prop; if (pr && pr.breakable && !pr.broken && f > 0) BUS.emit('propImpact', pr, f); }
    });
    // sync meshes
    for (const pr of this.props) {
      if (pr.broken || pr.body.isSleeping()) continue;
      const t = pr.body.translation(), r = pr.body.rotation();
      pr.mesh.position.set(t.x, t.y, t.z); pr.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      if (t.y < hAt(t.x, t.z) - 5) { pr.body.setTranslation({ x: t.x, y: hAt(t.x, t.z) + 1, z: t.z }, true); pr.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    }
  },
};
