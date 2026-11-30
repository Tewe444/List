  const edge = (list) => { const start = k; for (const vi of list) { pos[k * 3] = pos[vi * 3]; pos[k * 3 + 1] = pos[vi * 3 + 1] - skirt; pos[k * 3 + 2] = pos[vi * 3 + 2]; nor[k * 3] = nor[vi * 3]; nor[k * 3 + 1] = nor[vi * 3 + 1]; nor[k * 3 + 2] = nor[vi * 3 + 2]; k++; } return start; };
  const top = [], bot = [], lef = [], rig = [];
  for (let t = 0; t <= n; t++) { top.push(t); bot.push(n * (n + 1) + t); lef.push(t * (n + 1)); rig.push(t * (n + 1) + n); }
  const addSkirt = (list, flip) => { const s0 = edge(list); for (let t = 0; t < n; t++) { const a = list[t], b = list[t + 1], c = s0 + t, d = s0 + t + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); } };
  addSkirt(top, true); addSkirt(bot, false); addSkirt(lef, false); addSkirt(rig, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
  g.boundingBox = new THREE.Box3(V3(x0, ymin - skirt, z0), V3(x0 + size, ymax, z0 + size)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  const m = new THREE.Mesh(g, TERRAIN.mat); m.receiveShadow = true; m.castShadow = size <= 512; m.matrixAutoUpdate = false; m.userData.terrain = true;
  return m;
}
const _box = new THREE.Box3();
function updateTerrain(maxBuild = 6) {
  const cam = camera.position; const want = []; const K = 1.9 * Q.lod;
  const visit = (l, i, j) => {
    const size = WORLD / (1 << l), x0 = -HALF + i * size, z0 = -HALF + j * size;
    const dx = Math.max(x0 - cam.x, 0, cam.x - (x0 + size)), dz = Math.max(z0 - cam.z, 0, cam.z - (z0 + size));
    const d = Math.hypot(dx, dz, Math.max(0, cam.y - 300) * .5);
    if (d > camera.far + size) return;
    if (l < LEVELS && d < size * K) {
      // only split if all children exist (or schedule them)
      let ready = true; const ch = [];
      for (let jj = 0; jj < 2; jj++) for (let ii = 0; ii < 2; ii++) { const key = nodeKey(l + 1, i * 2 + ii, j * 2 + jj); ch.push([l + 1, i * 2 + ii, j * 2 + jj]); if (!TERRAIN.nodes.has(key)) { ready = false; TERRAIN.buildQueue.push([l + 1, i * 2 + ii, j * 2 + jj, d]); } }
      if (ready || !TERRAIN.nodes.has(nodeKey(l, i, j))) { for (const c of ch) visit(...c); return; }
    }
    const key = nodeKey(l, i, j); if (!TERRAIN.nodes.has(key)) { TERRAIN.buildQueue.push([l, i, j, d]); return; }
    want.push(key);
  };
  TERRAIN.buildQueue.length = 0;
  visit(0, 0, 0);
  // build nearest first
  TERRAIN.buildQueue.sort((a, b) => a[3] - b[3]);
  let built = 0; const seen = new Set();
  for (const [l, i, j] of TERRAIN.buildQueue) { const key = nodeKey(l, i, j); if (seen.has(key) || TERRAIN.nodes.has(key)) continue; seen.add(key); const m = buildNodeMesh(l, i, j); m.userData.key = key; TERRAIN.nodes.set(key, m); if (++built >= maxBuild) break; }
  // visibility
  const ws = new Set(want);
  for (const [key, m] of TERRAIN.nodes) { const v = ws.has(key); if (v && !m.parent) TERRAIN.group.add(m); else if (!v && m.parent) TERRAIN.group.remove(m); m.userData.lastUse = v ? G.rtime : (m.userData.lastUse || G.rtime); }
  // cache eviction
  if (TERRAIN.nodes.size > 900) { for (const [key, m] of TERRAIN.nodes) { if (!m.parent && G.rtime - m.userData.lastUse > 20 && key > 2e6) { m.geometry.dispose(); TERRAIN.nodes.delete(key); } } }
  return built;
}
function prebuildTerrainAround(x, z) { camera.position.set(x, hAt(x, z) + 2, z); for (let k = 0; k < 40; k++) if (!updateTerrain(40)) break; }

// ------------------------------------------------------------ macro shadow
const MACRO = { rt: null, mat: null, lastDir: V3(0, -1, 0) };
function initMacroShadow() {
  MACRO.rt = makeRT(1024, 1024, { type: THREE.UnsignedByteType });
  MACRO.mat = fsMat(`uniform sampler2D uHeight; uniform float uHN; uniform vec3 uSun; varying vec2 vUv;
    ${TER_GLSL.replace('uniform sampler2D uHeight; uniform float uHN;', '')}
    void main(){ vec2 wp = vUv * 4096.0 - 2048.0; float h0 = terH(wp) + 1.5; vec3 d = normalize(uSun); if (d.y <= 0.01) { gl_FragColor = vec4(0.,0.,0.,1.); return; }
      vec2 dir = normalize(d.xz + 1e-5); float slope = d.y / max(length(d.xz), 1e-4); float t = 6.0; float lit = 1.0;
      for (int i = 0; i < 64; i++) { vec2 p = wp + dir * t; if (abs(p.x) > 2040.0 || abs(p.y) > 2040.0) break; float hh = terH(p); float ray = h0 + t * slope; lit = min(lit, clamp((ray - hh) / (t * .045) + .5, 0.0, 1.0)); if (lit <= 0.0) break; t *= 1.075; t += 4.0; if (t > 2400.0) break; }
      gl_FragColor = vec4(vec3(lit), 1.); }`, { uHeight: { value: null }, uHN: { value: HN }, uSun: { value: V3() } });
  GU.uMacroSh.value = MACRO.rt.texture;
}
function updateMacroShadow(force) {
  if (!Q.macroShadow) { if (!MACRO.off) { renderer.setRenderTarget(MACRO.rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.setClearColor(0x000000, 1); MACRO.off = true; } return; }
  const d = GU.uSunDir.value; if (!force && !MACRO.off && d.distanceTo(MACRO.lastDir) < .012) return;
  MACRO.off = false; MACRO.lastDir.copy(d);
  MACRO.mat.uniforms.uHeight.value = TT.height; MACRO.mat.uniforms.uSun.value.copy(d);
  pass(MACRO.mat, MACRO.rt);
}

// ---------------------------------------------------------------- minimap
let MAPIMG = null;
function buildMapImage() {
  const S = 1024, c = cnv(S), ctx = c.getContext('2d'), im = ctx.createImageData(S, S), d = im.data, s = WORLD / S;
  for (let gz = 0; gz < S; gz++) for (let gx = 0; gx < S; gx++) {
    const x = (gx + .5) * s - HALF, z = (gz + .5) * s - HALF, h = hAt(x, z), i = (gz * S + gx) * 4, wl = waterLevelAt(x, z);
    const n = normalAt(x, z, _v4); const shade = clamp(.62 + (n.x * -.65 + n.z * -.45) * 1.6, .3, 1.35);
    let r, g, b;
    const si = splatIdx(x, z) * 4;
    if (h < wl - .1 || h < -.2) { const dd = clamp((wl - h) / 25, 0, 1); r = lerp(92, 30, dd); g = lerp(134, 64, dd); b = lerp(140, 92, dd); }
    else {
      const fo = SPLAT_A[si + 3] / 255, rd = SPLAT_A[si] / 255, sa = SPLAT_A[si + 1] / 255, fi = SPLAT_A[si + 2] / 255, go = SPLAT_B[si + 2] / 255, mu = SPLAT_B[si] / 255;
      r = 128 + go * 40; g = 140 + go * 10; b = 86;
      r = lerp(r, 70, fo * .8); g = lerp(g, 96, fo * .8); b = lerp(b, 60, fo * .8);
      r = lerp(r, 150, mu * .5); g = lerp(g, 140, mu * .5); b = lerp(b, 100, mu * .5);
      r = lerp(r, 214, sa); g = lerp(g, 196, sa); b = lerp(b, 150, sa);
      r = lerp(r, 150, fi * .7); g = lerp(g, 136, fi * .7); b = lerp(b, 90, fi * .7);
      const rk = smoothstep(.3, .55, 1 - n.y); r = lerp(r, 140, rk); g = lerp(g, 132, rk); b = lerp(b, 122, rk);
      const sn = smoothstep(600, 680, h); r = lerp(r, 236, sn); g = lerp(g, 238, sn); b = lerp(b, 242, sn);
      r = lerp(r, 120, rd * .85); g = lerp(g, 92, rd * .85); b = lerp(b, 62, rd * .85);
      r *= shade; g *= shade; b *= shade;
      // contour lines
      if (Math.abs((h % 50) - 25) > 24.2 && h > 20) { r *= .88; g *= .88; b *= .88; }
    }
    d[i] = clamp(r, 0, 255); d[i + 1] = clamp(g, 0, 255); d[i + 2] = clamp(b, 0, 255); d[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  // paper tint
  ctx.fillStyle = 'rgba(160,120,60,.10)'; ctx.fillRect(0, 0, S, S);
  MAPIMG = c;
}
// safety pass after all flattening: no invalid heights may ever reach meshes, physics or actors
function sanitizeHeights() { let n = 0; for (let i = 0; i < H2.length; i++) { if (isFinite(H2[i])) continue; let s = 0, c = 0; for (const o of [-1, 1, -HN, HN, -HN - 1, HN + 1]) { const v = H2[i + o]; if (isFinite(v)) { s += v; c++; } } H2[i] = c ? s / c : 0; n++; } if (n) console.warn('sanitizeHeights fixed', n); return n; }
