// =============================================================================
//  17c SEA LIFE: giant kelp forests (8-15 m, swaying, with a fish-burst scare
//      when you dive in), coral reefs with anemones, starfish and urchins,
//      drifting jellyfish, gliding eagle rays, more fish species, caustics
// =============================================================================
Object.assign(FISH_SPECIES, { iwashi: { col: 0xb8c8d4, len: .2, w: 4 }, kawahagi: { col: 0xc8b070, len: .28, w: 1.2 }, chou: { col: 0xf0d040, len: .22, w: 1.4 }, aobudai: { col: 0x3aa0a0, len: .5, w: .7 } });
const SEALIFE = { ready: false, jelly: [], rays: [], burst: null, scared: new Set(), zone: '' };
// zones on a 120 m grid: kelp forest in deeper water, reefs on the shallow shelf
function seaZone(x, z) { const cx = Math.floor(x / 120), cz = Math.floor(z / 120); const h = seaHash(cx * 13 + 5, cz * 7 + 3), d = -hAt(x, z); if (!isSea(x, z)) return ''; if (h < .32 && d > 6 && d < 32) return 'kelp'; if (h > .55 && d > 1.5 && d < 14) return 'reef'; return ''; }
function initSeaLife() {
  const k = Math.max(.35, Q.lod || 1);
  const mk = (name, n, side) => { const m = new THREE.InstancedMesh(propMerged(name), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: side || THREE.FrontSide }), n); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); scene.add(m); return m; };
  const kelp = mk('kelp_giant', Math.round(420 * k), THREE.DoubleSide);
  // the kelp sways with the swell: offset grows with height (local y in 0..1)
  kelp.material.onBeforeCompile = s => { s.uniforms.uTime = GU.uTime; s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec3 ip = vec3(instanceMatrix[3][0], 0., instanceMatrix[3][2]); float ph = ip.x * .13 + ip.z * .17; float hh = position.y * position.y;
      transformed.x += sin(uTime * .55 + ph) * .09 * hh + sin(uTime * 1.3 + ph * 2.) * .02 * hh; transformed.z += cos(uTime * .47 + ph) * .07 * hh; }`); };
  SEALIFE.inst = { kelp, anemone: mk('anemone', Math.round(160 * k)), star: mk('starfish', Math.round(120 * k)), urchin: mk('urchin', Math.round(120 * k)), rock: mk('chunk', Math.round(80 * k)) };
  SEALIFE.ready = true;
}
function refreshSeaLife(p) {
  const I = SEALIFE.inst, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3(), c = new THREE.Color(); const n = { kelp: 0, anemone: 0, star: 0, urchin: 0, rock: 0 };
  const put = (key, x, y, z, rot, sx, sy, col) => { const M = I[key]; if (n[key] >= M.instanceMatrix.count) return; q.setFromAxisAngle(_v1.set(0, 1, 0), rot); s.set(sx, sy, sx); m.compose(_v2.set(x, y, z), q, s); M.setMatrixAt(n[key], m); c.set(col); M.setColorAt(n[key]++, c); };
  const step = 3.2, rad = 80;
  for (let gx = Math.floor((p.x - rad) / step); gx <= (p.x + rad) / step; gx++) for (let gz = Math.floor((p.z - rad) / step); gz <= (p.z + rad) / step; gz++) {
    const x = gx * step + seaHash(gz + 11, gx) * step, z = gz * step + seaHash(gx + 17, gz) * step; const zn = seaZone(x, z); if (!zn) continue; const h = hAt(x, z), r = seaHash(gx * 5, gz * 3), rot = r * 40;
    if (zn === 'kelp') { if (r < .62) { const H = Math.min(-h - .6, 8 + seaHash(gx, gz * 9) * 7); put('kelp', x, h - .1, z, rot, H * .9, H, [0x4a6a2a, 0x5a7a30, 0x3a5a24][Math.floor(r * 3) % 3]); } else if (r < .7) put('rock', x, h - .2, z, rot, .6 + r, .5 + r * .6, 0x4a4a46); else if (r < .74) put('urchin', x, h, z, rot, 1.2, 1.2, 0x2a1a2a); }
    else { if (r < .2) put('anemone', x, h - .02, z, rot, 1 + r * 3, 1 + r * 3, [0xe86a8a, 0xf0a040, 0x8ad0c0, 0xd8d060][Math.floor(r * 20) % 4]); else if (r < .3) put('star', x, h + .01, z, rot, 1 + r * 2, 1, [0xe86030, 0xd84a6a, 0xf0b040, 0x6a4ad8][Math.floor(r * 40) % 4]); else if (r < .38) put('urchin', x, h, z, rot, 1, 1, [0x2a1a3a, 0x3a2a1a][Math.floor(r * 50) % 2]); else if (r < .44) put('rock', x, h - .2, z, rot, .5 + r, .4 + r * .5, 0x6a6458); }
  }
  for (const [k, M] of Object.entries(I)) { M.count = n[k]; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; }
  // reefs get extra coral & colourful reef fish; kelp forests get big silver sardine schools
  const zn = seaZone(p.x, p.z); SEALIFE.zone = zn;
  if (zn === 'reef' && SEA.reef) { const R = SEA.reef; let na = R.a.count, nb = R.b.count; for (let i = 0; i < 160; i++) { const x = p.x + rr(-45, 45), z = p.z + rr(-45, 45); if (seaZone(x, z) !== 'reef') continue; const h = hAt(x, z); const sc = rr(.7, 1.9); q.setFromAxisAngle(_v1.set(0, 1, 0), rand() * TAU); s.setScalar(sc); m.compose(_v2.set(x, h - .05, z), q, s); c.set([0xd8705e, 0xe8a24a, 0xc85a8a, 0x8a5ad8, 0xf0e0c0, 0x40b0d0][i % 6]);
      if (i % 3 === 0 && na < R.a.instanceMatrix.count) { R.a.setMatrixAt(na, m); R.a.setColorAt(na++, c); } else if (nb < R.b.instanceMatrix.count) { R.b.setMatrixAt(nb, m); R.b.setColorAt(nb++, c); } }
    R.a.count = na; R.b.count = nb; R.a.instanceMatrix.needsUpdate = R.b.instanceMatrix.needsUpdate = true; R.a.instanceColor.needsUpdate = R.b.instanceColor.needsUpdate = true; }
  if (zn && SEA.fish) { const F = SEA.fish; const sp = zn === 'reef' ? ['chou', 'aobudai', 'kawahagi', 'tai'] : ['iwashi', 'iwashi', 'saba']; for (let k = 0; k < 2; k++) { const cx = p.x + rr(-20, 20), cz = p.z + rr(-20, 20); if (!isSea(cx, cz)) continue; const fl = hAt(cx, cz); const S = FISH_SPECIES[sp[k % sp.length]]; const school = { c: V3(cx, Math.min(-1.2, fl + rr(1.5, 5)), cz), a: rand() * TAU, sp: sp[k % sp.length] };
      for (let i = 0; i < 30 && F.list.length < F.mesh.instanceMatrix.count; i++) F.list.push({ s: school, o: V3(rr(-3, 3), rr(-1.2, 1.2), rr(-3, 3)), ph: rand() * TAU, len: S.len * rr(.85, 1.15), col: S.col, sp: school.sp, alive: true, p: V3(), yaw: 0 }); } }
}
// fish burst: when you dive into the dark of a kelp forest a whole school bolts straight past your face
function kelpScare(P) {
  const key = Math.floor(P.pos.x / 120) + ',' + Math.floor(P.pos.z / 120); if (SEALIFE.scared.has(key)) return; SEALIFE.scared.add(key);
  const f = V3(); camera.getWorldDirection(f); const st = camera.position.clone().addScaledVector(f, 9); const g = propMerged('fish', { skin: 0xffffff, belly: 0xffffff });
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .4 }), 70); mesh.frustumCulled = false; mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(210), 3); scene.add(mesh);
  const list = []; const c = new THREE.Color(); for (let i = 0; i < 70; i++) { const o = V3(rr(-2.5, 2.5), rr(-1.5, 1.5), rr(-2.5, 2.5)); list.push({ p: st.clone().add(o), v: f.clone().multiplyScalar(-rr(9, 14)).add(V3(rr(-2, 2), rr(-1, 1), rr(-2, 2))), len: rr(.25, .45) }); c.set(i % 4 ? 0xc0ccd8 : 0x8aa0b0); mesh.setColorAt(i, c); }
  SEALIFE.burst = { mesh, list, t: 0 }; shake(.35);
  noise(.9, { f: 600, f2: 2400, q: .7, v: .35, a: .02, bus: 'sfx' }); noise(.5, { f: 180, f2: 90, q: 1.5, v: .3, delay: .05 }); tone(70, .6, { type: 'sine', f2: 40, v: .25 });
}
function updateBurst(dt) {
  const B = SEALIFE.burst; if (!B) return; B.t += dt; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3();
  B.list.forEach((f, i) => { f.p.addScaledVector(f.v, dt); q.setFromAxisAngle(_v1.set(0, 1, 0), Math.atan2(f.v.x, f.v.z) + Math.sin(B.t * 30 + i) * .2); s.setScalar(f.len); m.compose(f.p, q, s); B.mesh.setMatrixAt(i, m); });
  B.mesh.instanceMatrix.needsUpdate = true; if (B.t > 2.2) { scene.remove(B.mesh); B.mesh.material.dispose(); SEALIFE.burst = null; }
}
// jellyfish (pulsing, drifting up & down) and eagle rays (flapping wings) only near a diving / swimming player
function updateDrifters(P, dt) {
  const under = P.swimming || P.dive > 0 || camera.position.y < -1, zn = SEALIFE.zone;
  const wantJ = under && isSea(P.pos.x, P.pos.z) ? (zn === 'kelp' ? 3 : zn === 'reef' ? 4 : 2) : 0, wantR = under && zn ? 2 : 0;
  while (SEALIFE.jelly.length < wantJ) { const a = rand() * TAU, x = P.pos.x + Math.cos(a) * rr(10, 25), z = P.pos.z + Math.sin(a) * rr(10, 25); if (!isSea(x, z) || hAt(x, z) > -3) break; const m = propMesh('jellyfish', { white: [0xf0d8e8, 0xd8e8f8, 0xf8e0c0][SEALIFE.jelly.length % 3], liquid: 0xe8c8d8 }, false); m.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .55; o.material.emissive = new THREE.Color(0x402838); o.material.depthWrite = false; } }); scene.add(m); SEALIFE.jelly.push({ m, p: V3(x, rr(hAt(x, z) + 1.5, -1.5), z), ph: rand() * 9, s: rr(.7, 1.6) }); }
  while (SEALIFE.rays.length < wantR) { const a = rand() * TAU, x = P.pos.x + Math.cos(a) * 30, z = P.pos.z + Math.sin(a) * 30; if (!isSea(x, z) || hAt(x, z) > -3) break; const m = propMesh('ray', { skin: 0x3a3a44, belly: 0xd8d8d0 }); m.scale.setScalar(rr(1.4, 2.4)); scene.add(m); SEALIFE.rays.push({ m, p: V3(x, hAt(x, z) + rr(1.2, 3), z), yaw: rand() * TAU, ph: rand() * 9 }); }
  SEALIFE.jelly = SEALIFE.jelly.filter(j => { j.ph += dt; const pulse = Math.max(0, Math.sin(j.ph * 2.2)); j.p.y += (pulse * .5 - .12) * dt; j.p.x += Math.sin(j.ph * .1) * dt * .1; const fl = hAt(j.p.x, j.p.z); j.p.y = clamp(j.p.y, fl + 1, -1.2); j.m.position.copy(j.p); j.m.scale.set(j.s * (1 + pulse * .12), j.s * (1 - pulse * .1), j.s * (1 + pulse * .12)); j.m.rotation.y += dt * .1;
    if (j.p.distanceTo(P.pos) < 1.1 && !j.sting) { j.sting = 3; P.hp = Math.max(1, P.hp - 4); G.dmgFlash = .6; SFX.hurt && SFX.hurt(); notify('Eine Qualle hat dich genesselt!', 'red'); } if (j.sting) j.sting = Math.max(0, j.sting - dt);
    if (wantJ === 0 || Math.hypot(j.p.x - P.pos.x, j.p.z - P.pos.z) > 70) { scene.remove(j.m); return false; } return true; });
  SEALIFE.rays = SEALIFE.rays.filter(r => { r.ph += dt; r.yaw += Math.sin(r.ph * .15) * dt * .25; r.p.x += Math.sin(r.yaw) * dt * 1.6; r.p.z += Math.cos(r.yaw) * dt * 1.6; const fl = hAt(r.p.x, r.p.z); r.p.y = clamp(damp(r.p.y, fl + 2, .5, dt), fl + .8, -1); const fl2 = Math.sin(r.ph * 1.6);
    r.m.position.copy(r.p); r.m.rotation.set(fl2 * .06, r.yaw, fl2 * .12); r.m.scale.y = r.m.scale.x * (1 + fl2 * .25);
    if (!isSea(r.p.x, r.p.z) || wantR === 0 || Math.hypot(r.p.x - P.pos.x, r.p.z - P.pos.z) > 90) { scene.remove(r.m); return false; } return true; });
}
(() => { const _rr = refreshReef; refreshReef = function (p) { _rr(p); try { if (!SEALIFE.ready) initSeaLife(); refreshSeaLife(p); } catch (e) { console.warn('sealife', e); } };
  const _su = SEA.update; SEA.update = function (dt) { _su(dt); const P = PLAYER; if (!P || !SEALIFE.ready) return;
    const vis = isSea(P.pos.x, P.pos.z) || P.pos.y < 30 || camera.position.y < 0; for (const M of Object.values(SEALIFE.inst)) M.visible = vis;
    // caustic light net on the sea floor (Hoch/Ultra), off at night and far from the sea
    CAUST_U.value = damp(CAUST_U.value, (Q.water || 0) >= 2 && vis ? 1 : 0, 2, dt);
    if (P.dive > 1.2 && SEALIFE.zone === 'kelp' && seaZone(P.pos.x, P.pos.z) === 'kelp' && !G.cine) kelpScare(P);
    updateBurst(dt); updateDrifters(P, dt); };
})();
