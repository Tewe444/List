// =============================================================================
//  19c TURBO RENDERER: screen-size (detail) culling, distance-limited shadow
//      casters, frustum culling restored where safe – fewer triangles & draw
//      calls on every preset (toggle in graphics settings)
// =============================================================================
if (Q.turbo === undefined) Q.turbo = 1;
const TURBO = { t: 0, list: [], built: 0, _s: new THREE.Sphere(), _c: V3(), stats: { culled: 0, shadowOff: 0 } };
function turboCollect() {
  TURBO.list = []; scene.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.noCull) return; const g = o.geometry; if (!g || !g.attributes || !g.attributes.position) return; if (g.isInstancedBufferGeometry) return;
    if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingSphere || g.boundingSphere.radius > 400 || !isFinite(g.boundingSphere.radius)) return; if (o.userData.cs0 === undefined) o.userData.cs0 = o.castShadow; TURBO.list.push(o); });
  TURBO.built = scene.children.length;
}
function updateTurbo(dt) {
  TURBO.t -= dt; if (TURBO.t > 0) return; TURBO.t = .3; if (!Q.turbo) { for (const o of TURBO.list) { if (o.userData.rcull) { o.visible = true; o.userData.rcull = false; } if (o.userData.cs0 !== undefined) o.castShadow = o.userData.cs0; } return; }
  TURBO.age = (TURBO.age || 0) + .3; if (!TURBO.list.length || (Math.abs(scene.children.length - TURBO.built) > 8 && TURBO.age > 3)) { TURBO.age = 0; turboCollect(); }
  { const P = PLAYER; if (P) { const up = PHYS.ray(_v1.copy(P.pos).setY(P.pos.y + 1.7), _v2.set(0, 1, 0), 5, igroups(0xffff, GRP.STATIC)); const kd = up && up.collider && up.collider.userData && up.collider.userData.kind; G.underRoof = kd === 'floor' || kd === 'ceiling'; } }
  const cam = camera.position, thr = Q.scale < .8 ? .006 : Q.lod > 1.2 ? .0022 : .0035, sd = (Q.shadowDist || 60) * 1.25; let culled = 0, sh = 0;
  for (const o of TURBO.list) { if (!o.parent) continue; const s = TURBO._s.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); const d = Math.max(.01, s.center.distanceTo(cam) - s.radius);
    const tiny = s.radius / (d + s.radius) < thr && d > 25; if (tiny && o.visible) { o.visible = false; o.userData.rcull = true; } else if (!tiny && o.userData.rcull) { o.visible = true; o.userData.rcull = false; } if (o.userData.rcull) culled++;
    if (o.userData.cs0) { const cs = d < sd; if (o.castShadow !== cs) o.castShadow = cs; if (!cs) sh++; } }
  TURBO.stats.culled = culled; TURBO.stats.shadowOff = sh;
}
// animation LOD: far characters & animals are animated less often (pose is kept in between), far rigs cast no shadows
(() => { const AP = Actor.prototype, _an = AP.animate;
  AP.animate = function (dt, base) {
    if (!Q.turbo || this === PLAYER || G.cine || !this.rig) return _an.call(this, dt, base);
    const d = this.rig.root.position.distanceTo(camera.position); const AD = Q.animDist || 250; if (d > AD) { this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw; return; } const step = d > AD * .45 ? 4 : d > AD * .22 ? 2 : 1;
    if (this.rig.mesh) { const cs = d < (Q.shadowDist || 60) * 1.1; if (this.rig.mesh.castShadow !== cs) this.rig.mesh.castShadow = cs; }
    if (this.rig.shells && this.rig.shells.length) { const v = d < 24; if (this.rig.shells[0].visible !== v) for (const m of this.rig.shells) m.visible = v; }
    if (step === 1) { this._adt = 0; return _an.call(this, dt, base); }
    this._adt = (this._adt || 0) + dt; this._af = ((this._af || 0) + 1) % step; if (this._af !== 0) { this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw; return; }
    const acc = this._adt; this._adt = 0; return _an.call(this, Math.min(acc, .2), base);
  };
})();
// planar water reflection (Ultra) only when water is actually around, and without grass/leaves/insects in the mirror image
(() => { const _rr = renderReflection; let near = true, t = 0;
  renderReflection = function () {
    if (!Q.turbo) return _rr();
    t -= G.rdt || .016; if (t <= 0) { t = .5; const c = camera.position; near = false; for (let a = 0; a < 8 && !near; a++) for (const r of [0, 40, 120]) { const x = c.x + Math.cos(a * .785) * r, z = c.z + Math.sin(a * .785) * r; if (waterDepthAt(x, z) > .3) { near = true; break; } } }
    if (!near) { if (typeof WATER !== 'undefined' && WATER.uniforms) WATER.uniforms.uReflOn.value = 0; return; }
    const hide = [GRASS.group, LEAVES.mesh, typeof ROADLEAF !== 'undefined' && ROADLEAF.mesh, LIFE.bugs && LIFE.bugs.pts].filter(Boolean); const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false);
    try { _rr(); } finally { hide.forEach((o, i) => o.visible = vis[i]); }
  };
})();
// ---- render LOD: distances to the shaders; interiors are only drawn when you are inside or right at the door
const RLOD = { t: 0 };
function updateRenderLOD(dt) {
  GU.uAnimDist.value = Q.animDist || 250; GU.uDetailDist.value = Q.detailDist || 300;
  RLOD.t -= dt || .016; if (RLOD.t > 0) return; RLOD.t = .2; const hide = Q.interiorHide !== 0 && Q.interiorHide !== false, cam = camera.position, inB = G.inBuilding;
  for (const b of ARCH.buildings) { if (!b.loaded) continue; let vis = true;
    if (hide && b !== inB) { const d = b.doorWorld ? Math.hypot(cam.x - b.doorWorld.x, cam.z - b.doorWorld.z) : 99; vis = d < 6 || (b.keep && G.cine); }
    if (b.mesh && b.mesh.visible !== vis) b.mesh.visible = vis;
    for (const L of [b.libProps, b.torches && b.torches.map(T => T.m)]) if (L) for (const m of L) if (m && m.visible !== vis) m.visible = vis;
    if (b.doorMeshes) for (const m of b.doorMeshes) m.visible = true; }
}
