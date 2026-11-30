// =============================================================================
//  10 FX: GPU particles (sparks, blood, smoke, fire, sand grains, splashes),
//         rain, decals (blood, footprints, scorch), weapon trails, banners
// =============================================================================
class PSys {
  constructor(max, tex, blending = THREE.AdditiveBlending, o = {}) {
    this.max = max; this.n = 0;
    this.P = new Float32Array(max * 3); this.Vv = new Float32Array(max * 3); this.L = new Float32Array(max); this.ML = new Float32Array(max); this.S = new Float32Array(max); this.GR = new Float32Array(max); this.D = new Float32Array(max); this.GV = new Float32Array(max); this.C = new Float32Array(max * 4); this.F = new Uint8Array(max);
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { map: { value: tex }, uScale: { value: 300 }, uFogCol: GU.uFogCol, uFogDen: GU.uFogDen, uLit: { value: o.lit ? 1 : 0 }, uLight: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: 'attribute vec4 color; attribute float size; varying vec4 vC; varying float vD; uniform float uScale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = -mv.z; gl_PointSize = size * uScale / max(-mv.z, .1); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 uFogCol, uLight; uniform float uFogDen, uLit; varying vec4 vC; varying float vD; void main(){ vec4 t = texture2D(map, gl_PointCoord); vec3 c = vC.rgb * t.rgb * mix(vec3(1.), uLight, uLit); float f = 1. - exp(-uFogDen * vD * 1.2); c = mix(c, uFogCol * (uLit > .5 ? 1. : .0), f * uLit); gl_FragColor = vec4(c, t.a * vC.a * (1. - f * (1. - uLit) * .6)); if (gl_FragColor.a < .004) discard; }' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.geo = g; this.pts.renderOrder = 10; scene.add(this.pts);
  }
  emit(px, py, pz, vx, vy, vz, life, size, r, g, b, a, grav = 0, drag = 0, grow = 0, flags = 0) {
    let i = this.n; if (i >= this.max) { i = Math.floor(Math.random() * this.max); } else this.n++;
    const k = i * 3; this.P[k] = px; this.P[k + 1] = py; this.P[k + 2] = pz; this.Vv[k] = vx; this.Vv[k + 1] = vy; this.Vv[k + 2] = vz;
    this.L[i] = life; this.ML[i] = life; this.S[i] = size; this.GR[i] = grow; this.D[i] = drag; this.GV[i] = grav; const c = i * 4; this.C[c] = r; this.C[c + 1] = g; this.C[c + 2] = b; this.C[c + 3] = a; this.F[i] = flags;
  }
  update(dt) {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      let L = this.L[i] - dt; if (L <= 0) continue;
      const k = i * 3; let vx = this.Vv[k], vy = this.Vv[k + 1] - this.GV[i] * dt, vz = this.Vv[k + 2]; const dr = 1 - this.D[i] * dt; vx *= dr; vy *= dr; vz *= dr;
      let px = this.P[k] + vx * dt, py = this.P[k + 1] + vy * dt, pz = this.P[k + 2] + vz * dt;
      const fl = this.F[i];
      if (fl & 1) { const gh = hAt(px, pz) + .02; if (py < gh) { py = gh; if (fl & 2) { vy = -vy * .35; vx *= .55; vz *= .55; if (Math.abs(vy) < .3) { vy = 0; vx *= .5; vz *= .5; } } else { vx = vy = vz = 0; } if (fl & 4) L = Math.min(L, .6); } }
      if (fl & 8) { const wl = waterLevelAt(px, pz); if (py < wl && hAt(px, pz) < wl) { L = 0; continue; } }
      // compact into slot w
      const kw = w * 3; this.P[kw] = px; this.P[kw + 1] = py; this.P[kw + 2] = pz; this.Vv[kw] = vx; this.Vv[kw + 1] = vy; this.Vv[kw + 2] = vz; this.L[w] = L; this.ML[w] = this.ML[i]; this.S[w] = this.S[i]; this.GR[w] = this.GR[i]; this.D[w] = this.D[i]; this.GV[w] = this.GV[i]; this.F[w] = fl;
      const cw = w * 4, ci = i * 4; this.C[cw] = this.C[ci]; this.C[cw + 1] = this.C[ci + 1]; this.C[cw + 2] = this.C[ci + 2]; this.C[cw + 3] = this.C[ci + 3];
      const t = L / this.ML[w];
      this.pos[kw] = px; this.pos[kw + 1] = py; this.pos[kw + 2] = pz;
      this.col[cw] = this.C[cw]; this.col[cw + 1] = this.C[cw + 1]; this.col[cw + 2] = this.C[cw + 2]; this.col[cw + 3] = this.C[cw + 3] * (fl & 16 ? Math.min(1, (1 - t) * 5) * t : Math.min(1, t * 2.2));
      this.size[w] = this.S[w] + this.GR[w] * (1 - t);
      w++;
    }
    this.n = w; this.geo.setDrawRange(0, w);
    for (const a of ['position', 'color', 'size']) { const at = this.geo.attributes[a]; at.needsUpdate = true; if (at.clearUpdateRanges) { at.clearUpdateRanges(); at.addUpdateRange(0, w * at.itemSize); } }
    this.mat.uniforms.uScale.value = POST.h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / 2;
    this.mat.uniforms.uLight.value.copy(hemi.color).multiplyScalar(hemi.intensity * .7).add(_c1.copy(sun.color).multiplyScalar(sun.intensity * .25));
  }
}
const FX = {};
function softTex(fn, S = 64) { const c = cnv(S), x = c.getContext('2d'); fn(x, S); const t = new THREE.CanvasTexture(c); return t; }
function initFX() {
  const soft = softTex((x, S) => { const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); });
  const smoke = softTex((x, S) => { for (let i = 0; i < 18; i++) { const px = S / 2 + (Math.random() - .5) * S * .4, py = S / 2 + (Math.random() - .5) * S * .4, r = S * (.15 + Math.random() * .2); const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); } }, 128);
  const dot = softTex((x, S) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(S / 2, S / 2, S * .38, 0, TAU); x.fill(); }, 16);
  FX.spark = new PSys(Math.floor(3000 * Q.particles) + 200, soft, THREE.AdditiveBlending);
  FX.smoke = new PSys(Math.floor(1800 * Q.particles) + 200, smoke, THREE.NormalBlending, { lit: true });
  FX.blood = new PSys(1500, dot, THREE.NormalBlending, { lit: true });
  FX.grain = new PSys(Q.sand >= 3 ? 12000 : Q.sand >= 2 ? 4000 : 800, dot, THREE.NormalBlending, { lit: true });
  FX.water = new PSys(2000, soft, THREE.NormalBlending, { lit: true });
  initDecals(); initRain();
}
const fxk = () => Q.particles;
function sparks(p, n = 18, col = [1, .75, .35]) { n = Math.ceil(n * fxk()); for (let i = 0; i < n; i++) { const a = rand() * TAU, e = rr(-.3, 1.2), s = rr(3, 9); FX.spark.emit(p.x, p.y, p.z, Math.cos(a) * s * .7, e * s, Math.sin(a) * s * .7, rr(.2, .5), rr(.03, .07), col[0], col[1], col[2], 1, 14, 2, 0, 1); } FX.spark.emit(p.x, p.y, p.z, 0, 0, 0, .12, 1.1, 1, .85, .6, .9); }
function bloodFX(p, dir, n = 22) {
  if (SETTINGS.game.gore === 0) { dust(p, 4, .6); return; }
  n = Math.ceil(n * fxk());
  for (let i = 0; i < n; i++) { const s = rr(1.5, 5); FX.blood.emit(p.x, p.y, p.z, dir.x * s + rr(-1.5, 1.5), rr(.5, 3.2), dir.z * s + rr(-1.5, 1.5), rr(.5, 1.1), rr(.04, .1), .32, .012, .01, 1, 16, .5, 0, 1); }
  for (let i = 0; i < 3; i++) FX.smoke.emit(p.x, p.y, p.z, dir.x * 1.5, .3, dir.z * 1.5, .5, .2, .3, .02, .02, .35, 0, 3, .6);
}
function dust(p, n = 4, s = 1, col = [.72, .64, .5]) { n = Math.ceil(n * fxk()); for (let i = 0; i < n; i++) FX.smoke.emit(p.x + rr(-.3, .3), p.y + .1, p.z + rr(-.3, .3), rr(-.6, .6), rr(.2, .8), rr(-.6, .6), rr(.8, 1.6), .35 * s, col[0], col[1], col[2], .35, 0, 1.5, 1.4 * s); }
function fireFX(p, s = 1) { FX.spark.emit(p.x + rr(-.3, .3) * s, p.y + rr(0, .2), p.z + rr(-.3, .3) * s, rr(-.2, .2), rr(1.2, 2.4), rr(-.2, .2), rr(.4, .8), rr(.45, .85) * s, 1, .5, .18, .8, 0, 0, -.4); if (rand() < .3) FX.spark.emit(p.x, p.y + .5, p.z, rr(-.6, .6), rr(2, 4), rr(-.6, .6), rr(1, 2.4), .035, 1, .6, .25, 1, 0, .3); if (rand() < .25) FX.smoke.emit(p.x, p.y + 1.4 * s, p.z, rr(-.2, .2) + GU.uWindDir.value.x * .4, rr(.8, 1.4), rr(-.2, .2) + GU.uWindDir.value.y * .4, rr(3, 5), .6 * s, .18, .16, .15, .3, 0, 0, 3 * s); }
function splash(p, n = 20, s = 1) { n = Math.ceil(n * fxk()); for (let i = 0; i < n; i++) { const a = rand() * TAU, v = rr(1, 3.5) * s; FX.water.emit(p.x, p.y, p.z, Math.cos(a) * v * .5, rr(2, 4.5) * s, Math.sin(a) * v * .5, rr(.5, 1), rr(.05, .14) * s, .85, .9, .95, .75, 12, .3, .1, 8); } }
// sand: real ballistic grains (count scales with "Sand-Physik")
function sandKick(p, dir, power = 1) {
  if (!Q.sand) return; const n = Math.ceil((Q.sand >= 3 ? 90 : Q.sand >= 2 ? 30 : 8) * power);
  for (let i = 0; i < n; i++) { const s = rr(.6, 2.6) * power; FX.grain.emit(p.x + rr(-.12, .12), p.y + .03, p.z + rr(-.12, .12), dir.x * s * rr(.3, 1) + rr(-.5, .5), rr(.8, 2.8) * power, dir.z * s * rr(.3, 1) + rr(-.5, .5), rr(1.2, 3.0), rr(.008, .02) * (Q.sand >= 3 ? 1 : 1.8), .8, .72, .55, 1, 9.81, .35, 0, 1 | 2 | 8); }
  if (power > .6) dust(p, 2, .6, [.82, .75, .6]);
}
// ------------------------------------------------------------------ decals
const DECALS = { mesh: null, n: 0, max: 400, data: [] };
function initDecals() {
  const c = cnv(512, 256), x = c.getContext('2d');
  // 0 blood pool, 1 blood splatter, 2 footprint, 3 scorch
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 60); g.addColorStop(0, 'rgba(70,4,3,.95)'); g.addColorStop(.8, 'rgba(60,3,2,.85)'); g.addColorStop(1, 'rgba(60,3,2,0)'); x.fillStyle = g; x.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, r = 42 + Math.sin(i * 2.3) * 9 + Math.random() * 8; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill();
  for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(80,5,3,${.5 + Math.random() * .4})`; x.beginPath(); x.arc(128 + 64 + (Math.random() - .5) * 100, 64 + (Math.random() - .5) * 100, 2 + Math.random() * 9, 0, TAU); x.fill(); }
  x.fillStyle = 'rgba(40,30,20,.78)'; x.beginPath(); x.ellipse(256 + 64, 50, 22, 34, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(256 + 64, 92, 18, 19, 0, 0, TAU); x.fill();
  const g2 = x.createRadialGradient(384 + 64, 64, 0, 384 + 64, 64, 62); g2.addColorStop(0, 'rgba(10,8,6,.95)'); g2.addColorStop(1, 'rgba(10,8,6,0)'); x.fillStyle = g2; x.fillRect(384, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const ig = new THREE.InstancedBufferGeometry(); ig.index = geo.index; ig.setAttribute('position', geo.attributes.position); ig.setAttribute('uv', geo.attributes.uv); ig.setAttribute('normal', geo.attributes.normal);
  DECALS.tile = new THREE.InstancedBufferAttribute(new Float32Array(DECALS.max * 2), 2); ig.setAttribute('aTileD', DECALS.tile);
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: .3, metalness: 0 });
  tkPatch(mat, { key: 'decal', extra: s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTileD; varying vec2 vTileD;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvTileD = aTileD;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTileD;').replace('#include <map_fragment>', '#ifdef USE_MAP\n vec4 sampledDiffuseColor = texture2D(map, vec2(vMapUv.x * .25 + vTileD.x * .25, vMapUv.y * .5 + .5)); sampledDiffuseColor.a *= vTileD.y; diffuseColor *= sampledDiffuseColor;\n#endif'); } });
  DECALS.mesh = new THREE.InstancedMesh(ig, mat, DECALS.max); DECALS.mesh.count = 0; DECALS.mesh.frustumCulled = false; DECALS.mesh.receiveShadow = true; scene.add(DECALS.mesh);
}
const _dm = new THREE.Matrix4(), _dq = new THREE.Quaternion();
function addDecal(kind, x, z, size, rot = rand() * TAU, y = null, life = 90) {
  if (!DECALS.mesh) return; if (kind <= 1 && SETTINGS.game.gore === 0) return;
  const i = DECALS.n++ % DECALS.max; const n = normalAt(x, z, _v1); const yy = y ?? hAt(x, z);
  _dq.setFromUnitVectors(V3(0, 1, 0), n).multiply(_q1.setFromAxisAngle(V3(0, 1, 0), rot));
  _dm.compose(_v2.set(x, yy + .025, z), _dq, _v3.set(size, 1, size)); DECALS.mesh.setMatrixAt(i, _dm);
  DECALS.tile.setXY(i, kind, 1); DECALS.data[i] = { t: G.time, life, size, grow: kind === 0 ? 1 : 0, x, y: yy, z, rot, kind };
  DECALS.mesh.count = Math.min(DECALS.max, DECALS.n); DECALS.mesh.instanceMatrix.needsUpdate = true; DECALS.tile.needsUpdate = true;
}
function updateDecals(dt) {
  if (!DECALS.mesh) return; let ch = false;
  for (let i = 0; i < DECALS.mesh.count; i++) { const d = DECALS.data[i]; if (!d) continue; const age = G.time - d.t;
    if (d.grow && age < 4) { const s = d.size * (.15 + .85 * easeOut(age / 4)); const n = normalAt(d.x, d.z, _v1); _dq.setFromUnitVectors(V3(0, 1, 0), n).multiply(_q1.setFromAxisAngle(V3(0, 1, 0), d.rot)); _dm.compose(_v2.set(d.x, d.y + .025, d.z), _dq, _v3.set(s, 1, s)); DECALS.mesh.setMatrixAt(i, _dm); ch = true; }
    const a = 1 - smoothstep(d.life * .8, d.life, age); if (Math.abs(DECALS.tile.getY(i) - a) > .02) { DECALS.tile.setY(i, a); DECALS.tile.needsUpdate = true; } }
  if (ch) DECALS.mesh.instanceMatrix.needsUpdate = true;
}
// ------------------------------------------------------------------- rain
const RAIN = { mesh: null };
function initRain() {
  const n = Math.floor(9000 * Q.rain) + 500; const g = new THREE.PlaneGeometry(.012, .55); g.translate(0, .275, 0);
  const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; ig.setAttribute('position', g.attributes.position);
  const d = new Float32Array(n * 4); for (let i = 0; i < n; i++) { d[i * 4] = rand() * 60 - 30; d[i * 4 + 1] = rand() * 30; d[i * 4 + 2] = rand() * 60 - 30; d[i * 4 + 3] = rr(.8, 1.2); } ig.setAttribute('aD', new THREE.InstancedBufferAttribute(d, 4)); ig.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: GU.uTime, uAmt: { value: 0 }, uCam: { value: V3() }, uWind: GU.uWindDir, uCol: { value: new THREE.Color() } },
    vertexShader: `attribute vec4 aD; uniform float uTime, uAmt; uniform vec3 uCam; uniform vec2 uWind; varying float vA;
      void main(){ vec3 o = aD.xyz; float sp = 11.0 * aD.w; float y = mod(o.y - uTime * sp, 30.0); vec3 c = uCam; vec3 p = vec3(c.x + mod(o.x - c.x + 30., 60.) - 30., c.y - 8. + y, c.z + mod(o.z - c.z + 30., 60.) - 30.);
        vec3 pos = position; pos.xz += uWind * pos.y * .25; vec3 wp = p + pos; vA = uAmt * step(fract(aD.w * 13.7), uAmt) * smoothstep(30., 6., length(wp - cameraPosition));
        vec4 mv = viewMatrix * vec4(wp, 1.); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA * .35); }' });
  RAIN.mesh = new THREE.Mesh(ig, m); RAIN.mesh.frustumCulled = false; RAIN.mesh.renderOrder = 12; scene.add(RAIN.mesh);
}
function updateRain(dt) {
  if (!RAIN.mesh) return; const amt = clamp(WEATHER.cur.rain, 0, 1.5) * (G.indoorFull ? 0 : 1) * (Q.rain > 0 ? 1 : 0);
  RAIN.mesh.visible = amt > .02; const u = RAIN.mesh.material.uniforms; u.uAmt.value = Math.min(1, amt); u.uCam.value.copy(camera.position); u.uCol.value.copy(hemi.color).multiplyScalar(.6 + hemi.intensity * .5);
  if (amt > .05 && !G.indoorFull) { const k = Math.ceil(amt * 12 * fxk()); for (let i = 0; i < k; i++) { const x = camera.position.x + rr(-14, 14), z = camera.position.z + rr(-14, 14); const y = Math.max(hAt(x, z), surfaceAt(x, z)); FX.water.emit(x, y + .02, z, rr(-.3, .3), rr(.6, 1.4), rr(-.3, .3), .25, .05, .8, .85, .9, .5, 9.8, 0, .05); } }
}
// ------------------------------------------------------------ weapon trails
class Trail {
  constructor(color = 0xffffff, n = 14) {
    this.n = n; this.pts = []; this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6); this.alpha = new Float32Array(n * 2);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('a', new THREE.BufferAttribute(this.alpha, 1));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } this.geo.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float a; varying float vA; varying float vS; void main(){ vA = a; vS = float(gl_VertexID % 2); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 uC; varying float vA; varying float vS; void main(){ float e = smoothstep(0., 1., vS); gl_FragColor = vec4(uC * (.4 + e * 1.6), vA * vA * e * .8); }' });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; scene.add(this.mesh);
  }
  update(a, b, active) {
    if (active) this.pts.unshift([a.clone(), b.clone()]); else if (this.pts.length) this.pts.pop();
    if (this.pts.length > this.n) this.pts.length = this.n;
    this.mesh.visible = this.pts.length > 1; if (!this.mesh.visible) return;
    for (let i = 0; i < this.n; i++) { const p = this.pts[Math.min(i, this.pts.length - 1)]; const k = i * 6; this.pos[k] = p[0].x; this.pos[k + 1] = p[0].y; this.pos[k + 2] = p[0].z; this.pos[k + 3] = p[1].x; this.pos[k + 4] = p[1].y; this.pos[k + 5] = p[1].z; const al = i < this.pts.length ? 1 - i / this.n : 0; this.alpha[i * 2] = al; this.alpha[i * 2 + 1] = al; }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.a.needsUpdate = true;
  }
  dispose() { scene.remove(this.mesh); this.geo.dispose(); }
}
// ------------------------------------------------------- verlet cloth banners
class Cloth {
  constructor(cols, rows, w, h, mat, pinFn) {
    this.c = cols; this.r = rows; this.n = cols * rows; this.p = new Float32Array(this.n * 3); this.o = new Float32Array(this.n * 3); this.rest = []; this.pinFn = pinFn; this.dx = w / (cols - 1); this.dy = h / (rows - 1);
    this.geo = new THREE.PlaneGeometry(w, h, cols - 1, rows - 1); this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    const add = (a, b) => this.rest.push([a, b, 0]);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; if (x < cols - 1) add(i, i + 1); if (y < rows - 1) add(i, i + cols); if (x < cols - 1 && y < rows - 1) { add(i, i + cols + 1); add(i + 1, i + cols); } if (y < rows - 2) add(i, i + cols * 2); }
    this.init = false; this.impulse = null;
  }
  poke(p, f) { this.impulse = { p: p.clone(), f: f.clone(), t: .15 }; }
  update(dt, wind) {
    const P = this.p, O = this.o, pins = this.pinFn();
    if (!this.init) { for (let i = 0; i < this.n; i++) { const x = i % this.c, y = Math.floor(i / this.c); const pin = pins[x] || pins[0]; P[i * 3] = O[i * 3] = pin.x; P[i * 3 + 1] = O[i * 3 + 1] = pin.y - y * this.dy; P[i * 3 + 2] = O[i * 3 + 2] = pin.z; } for (const r of this.rest) { const a = r[0] * 3, b = r[1] * 3; r[2] = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); } this.init = true; }
    const steps = Q.clothPhys > 1 ? 3 : 2, h = Math.min(dt, .033) / steps;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < this.n; i++) { const k = i * 3; const vx = (P[k] - O[k]) * .985, vy = (P[k + 1] - O[k + 1]) * .985, vz = (P[k + 2] - O[k + 2]) * .985; O[k] = P[k]; O[k + 1] = P[k + 1]; O[k + 2] = P[k + 2]; const fl = Math.sin(G.time * 4 + i * .7) * .5 + .7;
        let fx = wind.x * fl, fy = -9.8, fz = wind.z * fl;
        if (this.impulse) { const ip = this.impulse; const d = Math.hypot(P[k] - ip.p.x, P[k + 1] - ip.p.y, P[k + 2] - ip.p.z); if (d < 1.2) { fx += ip.f.x * (1.2 - d) * 40; fy += ip.f.y * (1.2 - d) * 40; fz += ip.f.z * (1.2 - d) * 40; } }
        P[k] += vx + fx * h * h; P[k + 1] += vy + fy * h * h; P[k + 2] += vz + fz * h * h; }
      for (let it = 0; it < 3; it++) {
        for (const r of this.rest) { const a = r[0] * 3, b = r[1] * 3; const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2]; const d = Math.hypot(dx, dy, dz) || 1e-5, f = (d - r[2]) / d * .5; P[a] += dx * f; P[a + 1] += dy * f; P[a + 2] += dz * f; P[b] -= dx * f; P[b + 1] -= dy * f; P[b + 2] -= dz * f; }
        for (let x = 0; x < this.c; x++) { const pin = pins[x]; if (!pin) continue; const k = x * 3; P[k] = pin.x; P[k + 1] = pin.y; P[k + 2] = pin.z; }
        if (this.pinCol) for (let y = 0; y < this.r; y++) { const pin = this.pinCol(y); const k = y * this.c * 3; P[k] = pin.x; P[k + 1] = pin.y; P[k + 2] = pin.z; }
      }
    }
    if (this.impulse) { this.impulse.t -= dt; if (this.impulse.t < 0) this.impulse = null; }
    const pa = this.geo.attributes.position; pa.array.set(P); pa.needsUpdate = true; this.geo.computeVertexNormals();
  }
}
const BANNERS = [];
function buildBanners() {
  for (const b of SITES.banners) {
    const y = hAt(b.x, b.z); const h = b.h;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, h + 1.4, 6), weaponMats().wood); pole.position.set(b.x, y + (h + 1.4) / 2, b.z); pole.castShadow = true; scene.add(pole);
    const c = cnv(128, 512), cx = c.getContext('2d'); cx.fillStyle = b.col; cx.fillRect(0, 0, 128, 512); cx.fillStyle = 'rgba(240,230,210,.92)'; cx.beginPath(); cx.arc(64, 130, 44, 0, 7); cx.fill(); cx.fillStyle = b.col; cx.font = 'bold 60px "Shippori Mincho", serif'; cx.textAlign = 'center'; cx.fillText(b.sym, 64, 152); cx.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 40; i++) cx.fillRect(Math.random() * 128, Math.random() * 512, 2, Math.random() * 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const mat = stdMat({ map: t, side: THREE.DoubleSide, roughness: .9 });
    const cl = new Cloth(5, 12, 1, h, mat, () => { const a = []; for (let i = 0; i < 5; i++) a.push(V3(b.x + i * .25, y + h + 1.3, b.z)); return a; }); cl.pinCol = r => V3(b.x, y + h + 1.3 - r * (h / 11), b.z);
    scene.add(cl.mesh); BANNERS.push({ cloth: cl, x: b.x, z: b.z, y });
    PHYS.addStatic(RAPIER.ColliderDesc.cylinder((h + 1.4) / 2, .08).setTranslation(b.x, y + (h + 1.4) / 2, b.z));
  }
}
function updateBanners(dt) {
  if (!Q.clothPhys) return; const wd = GU.uWindDir.value, w = GU.uWind.value;
  for (const b of BANNERS) { if (Math.hypot(b.x - camera.position.x, b.z - camera.position.z) > 110) continue; b.cloth.update(dt, _v1.set(wd.x * 18 * w + Math.sin(G.time) * 6, 0, wd.y * 18 * w + Math.cos(G.time * .7) * 5)); }
}
