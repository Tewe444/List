// =============================================================================
//  20 INTERIOR DECOR: lazily loaded Blender furnishing for the keep's stories,
//     flickering wall torches (light + flame), stone lanterns at shrines,
//     temples and the castle, torches in castle & fortress buildings
// =============================================================================
const DECOR = { keep: null, torches: [], lanterns: null, t: 0 };
function makeTorch(p, rot) {
  const m = propMesh('torch'); m.position.copy(p); m.rotation.y = rot; scene.add(m);
  const tip = m.localToWorld(V3(0, .5, .1)); const T = { m, tip, light: addEmitter(tip.clone(), 0xff8a3a, 4.5, 9, .4, 'fire'), ph: rand() * 9 }; DECOR.torches.push(T); return T;
}
function removeTorch(T) { scene.remove(T.m); if (T.light) T.light.ttl = .01; const i = DECOR.torches.indexOf(T); if (i >= 0) DECOR.torches.splice(i, 1); }
function spawnKeepDecor(C) {
  const out = []; for (const d of C.keepDecor || []) {
    if (d.kind === 'torch') { out.push({ torch: makeTorch(d.p, d.rot + (C.keepRot || 0)) }); continue; }
    if (d.kind === 'light') { out.push({ light: addEmitter(d.p, 0xffb870, 5, 10, .12) }); continue; }
    if (d.kind === 'dust') { out.push({ m: makeDustMotes(d.p, 6, 1.4, 4, 160) }); continue; }
    if (d.kind === 'scrolls') { for (let k = 0; k < 6; k++) { const m = propMesh('scroll'); m.position.set(d.p.x + rr(-.35, .35), d.p.y + .045 + (k > 3 ? .09 : 0), d.p.z + (k % 4 - 1.5) * .1); m.rotation.set(0, d.rot + rr(-.15, .15), Math.PI / 2); scene.add(m); out.push({ m }); } continue; } // lying on the desk (no floating physics stacks)
    const m = propMesh(d.kind === 'rack' ? 'rack' : d.kind); m.position.copy(d.p); m.rotation.y = d.rot + (C.keepRot || 0); scene.add(m); out.push({ m });
  }
  return out;
}
function despawnList(list) { for (const e of list) { if (e.light) e.light.ttl = .01; if (e.torch) removeTorch(e.torch); if (e.prop && !e.prop.removed) PHYS.removeProp(e.prop); if (e.m) scene.remove(e.m); } }
// torches in castle / fortress buildings whenever their interior is loaded
(() => { const _li = loadInterior, _ul = unloadInterior;
  loadInterior = function (b) { const was = b.loaded; _li(b); if (was || !b.loaded) return; if (b.settle !== 'castle' && b.settle !== 'kurotetsu' && b.type !== 'temple' && b.type !== 'dojo' && b.type !== 'hall') return;
    b.torches = []; const n = Math.max(1, Math.round(b.d / 4)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const lz = -b.d / 2 + (i + .7) * b.d / (n + .4); const p = b.local(s * (b.w / 2 - .2), lz); p.y = b.fy + 1.9; b.torches.push(makeTorch(p, b.rot - s * Math.PI / 2)); } };
  unloadInterior = function (b) { if (b.torches) { for (const T of b.torches) removeTorch(T); b.torches = null; } _ul(b); };
})();
function initLanterns() {
  const list = []; for (const b of ARCH.buildings) { if (!['temple', 'shrine', 'hall', 'inn'].includes(b.type) && b.settle !== 'castle') continue; for (const s of [-1, 1]) { const p = b.local(s * (b.w / 2 + 1.2), b.d / 2 + 2.2); p.y = hAt(p.x, p.z); if (waterDepthAt(p.x, p.z) > 0 || occAt(p.x, p.z) > 2) continue; list.push({ p, rot: b.rot, m: null }); } }
  DECOR.lanterns = list;
}
DECOR.update = function (dt) {
  const P = PLAYER; if (!P) return; DECOR.t -= dt; updateMotes(dt);
  if (DECOR.t <= 0) { DECOR.t = .5; const C = LOC.castle;
    if (C && C.keep) { const d = Math.hypot(P.pos.x - C.keep.x, P.pos.z - C.keep.z); if (d < 70 && !DECOR.keep) DECOR.keep = spawnKeepDecor(C); else if (d > 110 && DECOR.keep) { despawnList(DECOR.keep); DECOR.keep = null; } }
    if (!DECOR.lanterns) initLanterns();
    for (const L of DECOR.lanterns) { const d = Math.hypot(P.pos.x - L.p.x, P.pos.z - L.p.z); if (d < 90 && !L.m) { L.m = propMesh('toro'); L.m.position.copy(L.p); L.m.rotation.y = L.rot; scene.add(L.m); if (TOD.night > .3) L.light = addEmitter(L.p.clone().setY(L.p.y + 1), 0xffb060, 2, 6, .2); } else if (d > 120 && L.m) { scene.remove(L.m); L.m = null; if (L.light) { L.light.ttl = .01; L.light = null; } } } }
  // flicker & flames only close to the camera
  for (const T of DECOR.torches) { T.ph += dt; const k = .85 + Math.sin(T.ph * 13) * .08 + Math.sin(T.ph * 7.3) * .07; if (T.light) T.light.intensity = 4.5 * k; if (T.tip.distanceTo(camera.position) < 25 && rand() < dt * 18) fireFX(T.tip, .16); }
};
// ------------------------------------------------------------------ leaf litter swept to the road edges; it whirls up when you walk through
const ROADLEAF = { mesh: null, list: [], last: V3(1e9, 0, 0) };
function initRoadLeaves() {
  const g = new THREE.PlaneGeometry(.09, .06); g.rotateX(-Math.PI / 2); const m = new THREE.MeshStandardMaterial({ vertexColors: false, roughness: .9, side: THREE.DoubleSide });
  const N = Math.round(420 * Math.max(.3, Q.particles || .5)); const mesh = new THREE.InstancedMesh(g, m, N); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh); ROADLEAF.mesh = mesh;
}
function refreshRoadLeaves(p) {
  const L = ROADLEAF; L.list = []; const N = L.mesh.instanceMatrix.count; const cols = [0x6a4a22, 0x8a5a2a, 0x5a3a1a, 0x7a6a2a, 0x9a4a1a]; const c = new THREE.Color();
  for (const r of ROADS) { const w = (r.w || 3.8) / 2; for (let i = 1; i < r.pts.length - 1 && L.list.length < N; i++) { const a = r.pts[i], b = r.pts[i + 1]; if (Math.hypot(a[0] - p.x, a[1] - p.z) > 45) continue; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; const nx = -dz / l, nz = dx / l;
    // not everywhere: only where trees or the wind would put them, and never thick
    if (seaHash(Math.floor(a[0] / 6), Math.floor(a[1] / 6)) > .45) continue;
    for (let k = 0; k < 3 && L.list.length < N; k++) { const s = rand() < .5 ? -1 : 1; const off = w + rr(-.15, .6); const t = rand(); const x = a[0] + dx * t + nx * off * s, z = a[1] + dz * t + nz * off * s; const y = hAt(x, z) + .02; if (waterDepthAt(x, z) > 0) continue;
      L.list.push({ p: V3(x, y, z), v: V3(), r: rand() * TAU, tilt: rr(-.3, .3), col: cols[Math.floor(rand() * cols.length)], air: 0 }); } } }
  L.list.forEach((f, i) => { c.set(f.col); L.mesh.setColorAt(i, c); }); L.mesh.count = L.list.length; L.mesh.instanceColor.needsUpdate = true;
}
const _lo = new THREE.Object3D();
function updateRoadLeaves(dt) {
  const P = PLAYER; if (!P) return; if (!ROADLEAF.mesh) initRoadLeaves(); const L = ROADLEAF;
  L.mesh.visible = !G.indoorFull && (Q.particles || 0) > .2; if (!L.mesh.visible) return;
  if (P.pos.distanceTo(L.last) > 25) { L.last.copy(P.pos); refreshRoadLeaves(P.pos); }
  const spd = Math.hypot(P.vel.x, P.vel.z) + (P.mount ? 6 : 0); const kickR = P.mount ? 2.2 : 1.1;
  L.list.forEach((f, i) => {
    const d = Math.hypot(f.p.x - P.pos.x, f.p.z - P.pos.z);
    if (d < kickR && spd > 1.2 && f.air <= 0) { const ax = (f.p.x - P.pos.x) / (d || 1), az = (f.p.z - P.pos.z) / (d || 1); f.v.set(ax * rr(1, 2.5) + P.vel.x * .3, rr(1.2, 2.6), az * rr(1, 2.5) + P.vel.z * .3); f.air = 1; }
    if (f.air > 0) { f.v.y -= 6 * dt; f.v.x *= 1 - dt * 1.5; f.v.z *= 1 - dt * 1.5; f.p.addScaledVector(f.v, dt); f.r += dt * 6; const gh = hAt(f.p.x, f.p.z) + .02; if (f.p.y <= gh) { f.p.y = gh; f.air = 0; f.v.set(0, 0, 0); } }
    _lo.position.copy(f.p); _lo.rotation.set(f.tilt + (f.air ? Math.sin(f.r) * .8 : 0), f.r, 0); _lo.updateMatrix(); L.mesh.setMatrixAt(i, _lo.matrix); });
  L.mesh.instanceMatrix.needsUpdate = true;
}

// ---- dust motes that really float: slow drift, gentle rise & fall, glinting in the light
const MOTES = [];
function makeDustMotes(c, rx, ry, rz, N = 140) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), base = new Float32Array(N * 3), ph = new Float32Array(N);
  for (let i = 0; i < N; i++) { base[i * 3] = c.x + rr(-rx, rx); base[i * 3 + 1] = c.y + rr(-ry, ry); base[i * 3 + 2] = c.z + rr(-rz, rz); ph[i] = rand() * 100; }
  pos.set(base); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe8d8b0, size: .011, transparent: true, opacity: .4, depthWrite: false })); pts.frustumCulled = false; scene.add(pts);
  MOTES.push({ pts, base, ph, ry, c: c.clone() }); return pts;
}
function updateMotes(dt) {
  const t = G.time; for (let k = MOTES.length - 1; k >= 0; k--) { const M = MOTES[k]; if (!M.pts.parent) { MOTES.splice(k, 1); continue; } if (M.c.distanceTo(camera.position) > 30) continue;
    const a = M.pts.geometry.attributes.position.array, b = M.base, n = b.length / 3;
    for (let i = 0; i < n; i++) { const p = M.ph[i]; a[i * 3] = b[i * 3] + Math.sin(t * .23 + p) * .25 + Math.sin(t * .07 + p * 2) * .4; a[i * 3 + 1] = b[i * 3 + 1] + Math.sin(t * .17 + p * 1.3) * .3 - ((t * .015 + p) % 1) * .2; a[i * 3 + 2] = b[i * 3 + 2] + Math.cos(t * .19 + p) * .25; }
    M.pts.geometry.attributes.position.needsUpdate = true; M.pts.material.opacity = .3 + .12 * Math.sin(t * .5); }
}
// ---- the castle archive (library): tall scroll shelves along the walls, a writing desk with scrolls lying on it, a lamp, floating dust
function furnishLibrary(b) {
  const L = b.libProps = []; const put = (kind, lx, lz, rot, y = 0, rx = 0, rz = 0, tint) => { const m = propMesh(kind, tint || {}); const p = b.local(lx, lz); m.position.set(p.x, b.fy + y, p.z); m.rotation.set(rx, b.rot + rot, rz); scene.add(m); L.push(m); return m; };
  const nb = Math.max(1, Math.floor((b.w - .4) / 1.95)); for (let i = 0; i < nb; i++) put('shelf', -(nb - 1) * .975 + i * 1.95, -b.d / 2 + .3, 0);
  for (const s of [-1, 1]) for (let i = 0; i < Math.max(1, Math.floor((b.d - 2.8) / 1.95)); i++) put('shelf', s * (b.w / 2 - .3), -b.d / 2 + 1.55 + .975 + i * 1.95, -s * Math.PI / 2);
  put('desk', 0, .2, Math.PI);
  for (let k = 0; k < 4; k++) put('scroll', rr(-.35, .35), .2 + rr(-.12, .12), rr(-.6, .6), .34 + (k > 2 ? .045 : 0), 0, Math.PI / 2);
  put('teaset', .45, .55, .3);
  const lp = b.local(0, .2); b.libLight = addEmitter(V3(lp.x, b.fy + 1.6, lp.z), 0xffc888, 3, 7, .08);
  L.push(makeDustMotes(V3(lp.x, b.fy + 1.5, lp.z), b.w / 2 - .4, 1.1, b.d / 2 - .4, 220));
}
(() => { const _li = loadInterior, _ul = unloadInterior;
  loadInterior = function (b) { const was = b.loaded; _li(b); if (!was && b.loaded && b.library && !b.libProps) furnishLibrary(b); };
  unloadInterior = function (b) { if (b.libProps) { for (const m of b.libProps) scene.remove(m); b.libProps = null; if (b.libLight) { b.libLight.ttl = .01; b.libLight = null; } } _ul(b); };
})();
