// =============================================================================
//  05 VEGETATION: procedural trees (3 LODs incl. baked impostors), bushes,
//                 reeds, rocks, GPU grass / pampas / flowers, falling leaves
// =============================================================================
const VEG = { protos: [], inst: null, n: 0, cells: null, meshes: [], impMesh: null, impRT: null, lastCam: V3(1e9, 0, 0), lastDir: V3(), timer: 0, colliders: new Map(), impIdx: 0 };
const ATLAS = { tex: null, tiles: {} };
// atlas 4 x 3 tiles of 512
const TILE = { barkA: 0, barkB: 1, broad: 2, maple: 3, needle: 4, bamboo: 5, sakura: 6, ginkgo: 7, rock: 8, fern: 9, moss: 10, reed: 11 };
function tileRect(t) { const c = t % 4, r = Math.floor(t / 4); return [c * .25, 1 - (r + 1) / 3, .25, 1 / 3]; }
function buildAtlas() {
  const W = 2048, H = 1536, c = cnv(W, H), x = c.getContext('2d');
  const R = RNG(77);
  const tile = (t, fn) => { const cx = (t % 4) * 512, cy = Math.floor(t / 4) * 512; x.save(); x.translate(cx, cy); x.beginPath(); x.rect(0, 0, 512, 512); x.clip(); fn(x, R); x.restore(); };
  // bark A: reddish fibrous cedar
  tile(0, (x) => { x.fillStyle = '#5a3f2e'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 520; i++) { const px = R() * 512, w = 2 + R() * 7, l = 60 + R() * 260, py = R() * 512; const g = 50 + R() * 70; x.fillStyle = `rgba(${g + 40},${g * .72},${g * .5},${.25 + R() * .4})`; x.fillRect(px, py, w, l); x.fillRect(px, py - 512, w, l); } for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(20,10,5,${.3 + R() * .4})`; x.fillRect(R() * 512, R() * 512, 1 + R() * 2, 40 + R() * 200); } });
  // bark B: plated pine / grey
  tile(1, (x) => { x.fillStyle = '#4a4440'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 260; i++) { const px = R() * 512, py = R() * 512, w = 20 + R() * 50, h = 14 + R() * 40, g = 70 + R() * 60; x.fillStyle = `rgb(${g},${g * .92},${g * .85})`; x.beginPath(); x.ellipse(px, py, w / 2, h / 2, R() * .4 - .2, 0, TAU); x.fill(); x.strokeStyle = 'rgba(15,12,10,.7)'; x.lineWidth = 2; x.stroke(); } });
  const leafCluster = (x, n, draw) => { for (let i = 0; i < n; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 220; const px = 256 + Math.cos(a) * r, py = 256 + Math.sin(a) * r; const g = 175 + R() * 80; x.save(); x.translate(px, py); x.rotate(R() * TAU); draw(x, g, R); x.restore(); } };
  tile(2, (x) => leafCluster(x, 150, (x, g) => { x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.ellipse(0, 0, 22, 11, 0, 0, TAU); x.fill(); x.strokeStyle = `rgba(0,0,0,.18)`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-20, 0); x.lineTo(20, 0); x.stroke(); }));
  tile(3, (x) => leafCluster(x, 120, (x, g) => { x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); for (let k = 0; k < 7; k++) { const an = k / 7 * TAU - Math.PI / 2, s = 22 * (k === 0 ? 1.15 : 1); x.lineTo(Math.cos(an) * s, Math.sin(an) * s); x.lineTo(Math.cos(an + .45) * s * .38, Math.sin(an + .45) * s * .38); } x.closePath(); x.fill(); }));
  tile(4, (x) => { for (let i = 0; i < 1400; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 230, px = 256 + Math.cos(a) * r, py = 256 + Math.sin(a) * r * .7; const g = 140 + R() * 115; x.strokeStyle = `rgb(${g},${g},${g})`; x.lineWidth = 2.2; x.beginPath(); x.moveTo(px, py); const aa = a + (R() - .5) * 1.2; x.lineTo(px + Math.cos(aa) * 26, py + Math.sin(aa) * 26 * .7); x.stroke(); } });
  tile(5, (x) => leafCluster(x, 110, (x, g) => { x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.ellipse(0, 0, 42, 7, 0, 0, TAU); x.fill(); }));
  tile(6, (x) => { leafCluster(x, 40, (x, g) => { x.fillStyle = `rgb(${g * .55},${g * .7},${g * .45})`; x.beginPath(); x.ellipse(0, 0, 16, 8, 0, 0, TAU); x.fill(); }); leafCluster(x, 170, (x, g) => { for (let k = 0; k < 5; k++) { x.save(); x.rotate(k / 5 * TAU); x.fillStyle = `rgb(255,${200 + R() * 40},${215 + R() * 30})`; x.beginPath(); x.ellipse(0, -9, 6, 9, 0, 0, TAU); x.fill(); x.restore(); } x.fillStyle = '#e05a7a'; x.beginPath(); x.arc(0, 0, 3, 0, TAU); x.fill(); }); });
  tile(7, (x) => leafCluster(x, 120, (x, g) => { x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.moveTo(0, 14); x.arc(0, 14, 24, -Math.PI * .85, -Math.PI * .15); x.closePath(); x.fill(); }));
  tile(8, (x) => { const im = x.createImageData(512, 512); for (let py = 0; py < 512; py++) for (let px = 0; px < 512; px++) { const u = px / 512, v = py / 512; const n = tn(u, v, 4) * .5 + tn(u, v, 12) * .3 + tn(u, v, 40) * .2; const cr = Math.abs(tn(u, v, 7)) < .03 ? -50 : 0; const g = 125 + n * 70 + cr; const i = (py * 512 + px) * 4; im.data[i] = g; im.data[i + 1] = g * .97; im.data[i + 2] = g * .92; im.data[i + 3] = 255; } x.putImageData(im, 0, 1024); });
  tile(9, (x) => { for (let f = 0; f < 6; f++) { x.save(); x.translate(256, 470); x.rotate((f - 2.5) * .28); const g = 160 + R() * 80; x.strokeStyle = `rgb(${g},${g},${g})`; x.fillStyle = `rgb(${g},${g},${g})`; x.lineWidth = 4; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -430); x.stroke(); for (let k = 0; k < 26; k++) { const y = -30 - k * 15.5, l = 70 * Math.sin((k + 2) / 30 * Math.PI); for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * l * .5, y, l * .5, 5, s * .35, 0, TAU); x.fill(); } } x.restore(); } });
  tile(10, (x) => { for (let i = 0; i < 300; i++) { const px = R() * 512, py = R() * 120, g = 150 + R() * 90; x.strokeStyle = `rgba(${g},${g},${g * .9},.9)`; x.lineWidth = 1 + R() * 2; x.beginPath(); x.moveTo(px, py); x.bezierCurveTo(px + (R() - .5) * 40, py + 120, px + (R() - .5) * 60, py + 260, px + (R() - .5) * 80, py + 200 + R() * 300); x.stroke(); } });
  tile(11, (x) => { for (let i = 0; i < 90; i++) { const px = 20 + R() * 472, g = 150 + R() * 100; x.strokeStyle = `rgb(${g},${g},${g * .85})`; x.lineWidth = 3 + R() * 4; x.beginPath(); x.moveTo(px, 512); x.quadraticCurveTo(px + (R() - .5) * 60, 260, px + (R() - .5) * 120, 10 + R() * 120); x.stroke(); } for (let i = 0; i < 18; i++) { const px = 40 + R() * 430, py = 40 + R() * 140; x.fillStyle = '#5a3a22'; x.beginPath(); x.ellipse(px, py, 7, 30, 0, 0, TAU); x.fill(); } });
  ATLAS.tex = new THREE.CanvasTexture(c); ATLAS.tex.colorSpace = THREE.SRGBColorSpace; ATLAS.tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  ATLAS.tex.minFilter = THREE.LinearMipmapLinearFilter; ATLAS.tex.generateMipmaps = true;
}
// shadow pass for leaf cards: alpha-cut with the atlas tile, so shadows have the shape of the leaves (not squares)
function vegDepthMaterial() {
  if (VEG.depthMat) return VEG.depthMat;
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: ATLAS.tex, alphaTest: .45, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTile; varying vec4 vTile; varying vec2 vUvL;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvTile = aTile; vUvL = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTile; varying vec2 vUvL;').replace('#include <map_fragment>', 'vec2 _au = vTile.xy + fract(vUvL) * vTile.zw; diffuseColor *= textureGrad(map, _au, dFdx(vUvL) * vTile.zw, dFdy(vUvL) * vTile.zw);');
  };
  return VEG.depthMat = m;
}
function vegMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map: ATLAS.tex, alphaTest: .45, side: THREE.DoubleSide, vertexColors: true, roughness: .78, metalness: 0, envMapIntensity: .55 });
  tkPatch(m, { cut: true, wind: 'leaf', stiff: opts.stiff || .0016, impR: 4.5, key: 'veg' + (opts.key || ''), snow: true, extra: s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTile; attribute float aLeaf; varying vec4 vTile; varying vec2 vUvL; varying float vLeaf;\n#define TK_LEAFW aLeaf')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTile = aTile; vUvL = uv; vLeaf = aLeaf;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTile; varying vec2 vUvL; varying float vLeaf;')
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n vec2 _au = vTile.xy + fract(vUvL) * vTile.zw; float _far = 1.0 + (vLeaf < .5 ? 160.0 : 0.0) * smoothstep(uDetailDist * .8, uDetailDist, length(vWPos - cameraPosition)); vec4 sampledDiffuseColor = textureGrad(map, _au, dFdx(vUvL) * vTile.zw * _far, dFdy(vUvL) * vTile.zw * _far); diffuseColor *= sampledDiffuseColor;\n#endif')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float back = pow(max(dot(normalize(vWPos - cameraPosition), uSunDir), 0.0), 3.0) * vLeaf; totalEmissiveRadiance += diffuseColor.rgb * uSunCol * back * .35 * (1.0 - uNight) * uIndoor; }`);
  } });
  m.userData.veg = true;
  return m;
}
// ------------------------------------------------------------ geometry kit
class VB { // vegetation geometry builder
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.t = []; this.l = []; this.i = []; }
  vert(p, n, u, v, col, tile, leaf) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(u, v); this.c.push(col.r, col.g, col.b); const r = tileRect(tile); this.t.push(r[0], r[1], r[2], r[3]); this.l.push(leaf); return this.p.length / 3 - 1; }
  tube(pts, radii, sides, col, tile = TILE.barkA, vScale = .6, uRep = 1) {
    const n = pts.length; let prevN = V3(1, 0, 0); let len = 0; const base = this.p.length / 3;
    for (let i = 0; i < n; i++) {
      const p = pts[i], tan = (i < n - 1 ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])).normalize();
      let nn = prevN.clone().sub(tan.clone().multiplyScalar(prevN.dot(tan))); if (nn.lengthSq() < 1e-6) nn = V3(0, 0, 1).cross(tan); nn.normalize(); prevN = nn;
      const bn = tan.clone().cross(nn); if (i) len += p.distanceTo(pts[i - 1]);
      const shade = .75 + .25 * (i / (n - 1));
      for (let k = 0; k <= sides; k++) { const a = k / sides * TAU; const dir = nn.clone().multiplyScalar(Math.cos(a)).add(bn.clone().multiplyScalar(Math.sin(a))); this.vert(p.clone().addScaledVector(dir, radii[i]), dir, k / sides * uRep, len * vScale, _c1.copy(col).multiplyScalar(shade), tile, 0); }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * (sides + 1) + k, b = a + sides + 1; this.i.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  card(center, w, h, right, up, tile, col, nCenter, nBlend = .7, leaf = 1, bottom = false) {
    const c = center, hw = w / 2, hh = h / 2; const base = this.p.length / 3;
    const corners = bottom ? [[-hw, 0], [hw, 0], [hw, h], [-hw, h]] : [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    const fn = right.clone().cross(up).normalize();
    corners.forEach(([a, b], k) => {
      const p = c.clone().addScaledVector(right, a).addScaledVector(up, b);
      const sn = nCenter ? p.clone().sub(nCenter).normalize() : fn; const n = fn.clone().lerp(sn, nBlend).normalize();
      const ao = nCenter ? clamp(.62 + (p.y - nCenter.y) * .08 + p.distanceTo(nCenter) * .05, .45, 1.1) : 1;
      this.vert(p, n, k === 0 || k === 3 ? 0 : 1, k < 2 ? 0 : 1, _c1.copy(col).multiplyScalar(ao), tile, leaf);
    });
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  cluster(center, radius, count, size, tile, colFn, flat = 0, nCenter = null) {
    const nc = nCenter || center.clone().add(V3(0, -radius * .4, 0));
    for (let k = 0; k < count; k++) {
      const dir = V3(rand() * 2 - 1, (rand() * 2 - 1) * (1 - flat), rand() * 2 - 1).normalize();
      const p = center.clone().addScaledVector(dir, radius * Math.cbrt(rand()) * .8);
      let right, up;
      if (flat) { right = V3(1, 0, 0).applyAxisAngle(V3(0, 1, 0), rand() * TAU); up = V3(0, 0, 1).applyAxisAngle(V3(0, 1, 0), Math.atan2(right.x, right.z) + Math.PI / 2); up.y = rr(-.25, .25); up.normalize(); right = right.normalize(); }
      else { const fwd = dir.clone(); right = V3(0, 1, 0).cross(fwd); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize().applyAxisAngle(fwd, rand() * TAU); up = fwd.clone().cross(right).normalize(); }
      const s = size * rr(.8, 1.2);
      this.card(p, s, s, right, up, tile, colFn(), nc, .75);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aTile', new THREE.Float32BufferAttribute(this.t, 4)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.l, 1));
    g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
const curve = (pts, n) => { const c = new THREE.CatmullRomCurve3(pts); return c.getPoints(n); };
const radiiAlong = (n, r0, r1, p = 1) => Array.from({ length: n + 1 }, (_, i) => lerp(r0, r1, Math.pow(i / n, p)));

// ---------------------------------------------------------------- species
const BARK_COL = { cedar: srgb(.62, .48, .4), pine: srgb(.55, .52, .5), maple: srgb(.48, .45, .42), sakura: srgb(.38, .3, .28), dead: srgb(.32, .3, .28), bamboo: srgb(.55, .62, .32) };
function spCedar(lod, R) {
  const B = new VB(); const H = R.range(20, 30), lean = V3(R.range(-.3, .3), 0, R.range(-.3, .3));
  const trunk = curve([V3(0, 0, 0), V3(lean.x * .2, H * .35, lean.z * .2), V3(lean.x * .6, H * .7, lean.z * .6), V3(lean.x, H, lean.z)], lod ? 5 : 10);
  B.tube(trunk, radiiAlong(trunk.length - 1, R.range(.42, .55), .05, .8), lod ? 6 : 10, BARK_COL.cedar, TILE.barkA, .35, 2);
  const crown0 = H * R.range(.28, .4); const whorls = lod ? 9 : 22;
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1), y = lerp(crown0, H * .97, t); const tp = trunk[Math.min(trunk.length - 1, Math.floor(y / H * (trunk.length - 1)))];
    const L = (1 - t) * R.range(3.6, 4.8) + .6; const nb = lod ? 3 : (t > .8 ? 2 : 4);
    for (let b = 0; b < nb; b++) {
      const a = b / nb * TAU + w * 1.3 + R() * .5, dir = V3(Math.cos(a), -.18 - R() * .15, Math.sin(a)).normalize();
      const end = tp.clone().addScaledVector(dir, L);
      if (!lod) B.tube([tp, tp.clone().lerp(end, .5).add(V3(0, .1, 0)), end], [.07 * (1 - t * .6), .045, .015], 3, BARK_COL.cedar, TILE.barkA, .6);
      const col = () => srgb(.14, .24, .12).multiplyScalar(R.range(.8, 1.15));
      const cards = lod ? 1 : 3;
      for (let k = 0; k < cards; k++) {
        const c = tp.clone().lerp(end, lod ? .55 : .3 + k * .3);
        const right = dir.clone(); const up = V3(0, 1, 0).cross(right).normalize().applyAxisAngle(right, R.range(-.4, .4));
        const s = (lod ? L * 1.2 : L * .62) + 1.2;
        B.card(c, s, s * .75, right, up, TILE.needle, col(), tp.clone().add(V3(0, -.5, 0)), .6);
        B.card(c.clone().add(V3(0, .25, 0)), s * .8, s * .8, right, V3(0, 1, 0).cross(right).normalize().cross(right).normalize(), TILE.needle, col(), tp.clone().add(V3(0, -.5, 0)), .6);
      }
    }
  }
  B.card(trunk[trunk.length - 1].clone().add(V3(0, -.6, 0)), 2.2, 2.6, V3(1, 0, 0), V3(0, 1, 0), TILE.needle, srgb(.14, .25, .12), null, 0);
  return { geo: B.geometry(), h: H, r: 5.5, trunk: .5, bark: true };
}
function spPine(lod, R) {
  const B = new VB(); const H = R.range(8, 13);
  const pts = [V3(0, 0, 0)]; let p = V3(0, 0, 0), dir = V3(R.range(-.4, .4), 1, R.range(-.4, .4)).normalize();
  for (let i = 1; i <= 6; i++) { dir.add(V3(R.range(-.35, .35), 0, R.range(-.35, .35))).normalize(); dir.y = Math.max(.55, dir.y); p = p.clone().addScaledVector(dir.normalize(), H / 6); pts.push(p); }
  const trunk = curve(pts, lod ? 6 : 14); B.tube(trunk, radiiAlong(trunk.length - 1, R.range(.28, .38), .08, .9), lod ? 5 : 9, BARK_COL.pine, TILE.barkB, .45, 2);
  const pads = lod ? 5 : 9;
  for (let k = 0; k < pads; k++) {
    const t = R.range(.4, 1), base = trunk[Math.floor(t * (trunk.length - 1))]; const a = R() * TAU, L = R.range(1.5, 3.8) * (1.2 - t * .5);
    const end = base.clone().add(V3(Math.cos(a) * L, R.range(-.2, .7), Math.sin(a) * L));
    if (!lod) B.tube([base, base.clone().lerp(end, .5).add(V3(0, .4, 0)), end], [.1, .07, .03], 4, BARK_COL.pine, TILE.barkB, .5);
    const col = () => srgb(.16, .26, .14).multiplyScalar(R.range(.8, 1.15));
    const n = lod ? 3 : 9; const r = R.range(1.4, 2.1);
    for (let c = 0; c < n; c++) { const off = V3(R.range(-r, r), R.range(-.15, .3), R.range(-r, r)).multiplyScalar(.6); const s = R.range(1.4, 2.2) * (lod ? 1.6 : 1); B.card(end.clone().add(off), s, s, V3(1, 0, 0).applyAxisAngle(V3(0, 1, 0), R() * TAU), V3(0, rr(-.2, .2), 1).normalize().applyAxisAngle(V3(0, 1, 0), R() * TAU), TILE.needle, col(), end.clone().add(V3(0, -.8, 0)), .8); }
  }
  return { geo: B.geometry(), h: H + 1, r: 4.5, trunk: .35, bark: true };
}
function spBroad(lod, R, kind) {
  const B = new VB(); const cfg = {
    maple: { H: R.range(6, 9), tile: TILE.maple, cols: [[.78, .12, .05], [.85, .3, .06], [.62, .08, .05], [.92, .45, .1], [.7, .2, .06]], bark: BARK_COL.maple, nb: 5, spread: 3.2, crown: .5, size: 1.9 },
    ginkgo: { H: R.range(11, 16), tile: TILE.ginkgo, cols: [[.98, .78, .18], [.94, .66, .12], [1, .85, .35]], bark: BARK_COL.pine, nb: 6, spread: 2.2, crown: .35, size: 2.0, cone: true },
    sakura: { H: R.range(5, 7), tile: TILE.sakura, cols: [[1, .82, .88], [1, .9, .93], [.98, .75, .84]], bark: BARK_COL.sakura, nb: 6, spread: 4.2, crown: .55, size: 2.1 },
    broad: { H: R.range(10, 15), tile: TILE.broad, cols: [[.36, .45, .14], [.5, .5, .16], [.62, .52, .18], [.7, .45, .14], [.42, .38, .12], [.3, .4, .13]], bark: BARK_COL.pine, nb: 6, spread: 3.6, crown: .4, size: 2.4 },
    willow: { H: R.range(7, 10), tile: TILE.bamboo, cols: [[.45, .55, .18], [.55, .6, .22], [.62, .58, .2]], bark: BARK_COL.dead, nb: 6, spread: 3, crown: .5, size: 2, willow: true },
  }[kind];
  const H = cfg.H;
  const tp = [V3(0, 0, 0)]; for (let i = 1; i <= 4; i++) tp.push(V3(SN(i, H) * .5 * i / 4, H * cfg.crown * i / 4 * 1.15, SN(H, i) * .5 * i / 4));
  const trunk = curve(tp, lod ? 4 : 8); B.tube(trunk, radiiAlong(trunk.length - 1, kind === 'sakura' ? .42 : .34, .16, .8), lod ? 5 : 9, cfg.bark, kind === 'sakura' ? TILE.barkB : TILE.barkB, .5, 2);
  const top = trunk[trunk.length - 1]; const pick = () => srgb(...cfg.cols[Math.floor(R() * cfg.cols.length)]).multiplyScalar(R.range(.85, 1.1));
  const crownC = top.clone().add(V3(0, cfg.cone ? H * .3 : H * .22, 0));
  for (let b = 0; b < cfg.nb; b++) {
    const a = b / cfg.nb * TAU + R.range(-.3, .3), out = cfg.spread * R.range(.7, 1.1), up = cfg.cone ? R.range(1.5, H * .45) : R.range(.8, 2.6);
    const st = trunk[Math.floor(R.range(.5, 1) * (trunk.length - 1))]; const end = top.clone().add(V3(Math.cos(a) * out, up, Math.sin(a) * out));
    const mid = st.clone().lerp(end, .5).add(V3(0, .5, 0));
    B.tube(curve([st, mid, end], lod ? 2 : 5), radiiAlong(lod ? 2 : 5, .15, .04), lod ? 3 : 5, cfg.bark, TILE.barkB, .6);
    if (!lod) for (let s2 = 0; s2 < 3; s2++) { const s0 = st.clone().lerp(end, R.range(.4, .9)); const e2 = s0.clone().add(V3(R.range(-1.4, 1.4), R.range(.2, 1.2), R.range(-1.4, 1.4))); B.tube([s0, e2], [.05, .015], 3, cfg.bark, TILE.barkB, .6); B.cluster(e2, 1.1, 5, cfg.size * .8, cfg.tile, pick, 0, crownC); }
    if (cfg.willow) { for (let k = 0; k < (lod ? 3 : 9); k++) { const c = end.clone().add(V3(R.range(-1, 1), R.range(-.5, .5), R.range(-1, 1))); const right = V3(Math.cos(R() * TAU), 0, Math.sin(R() * TAU)); B.card(c, R.range(.8, 1.3), R.range(3, 5), right, V3(0, -1, 0), TILE.bamboo, pick(), null, 0, 1, true); } }
    B.cluster(end, lod ? 2.3 : 1.75, lod ? 6 : 17, cfg.size * (lod ? 1.75 : 1.12), cfg.tile, pick, 0, crownC);
  }
  const nCrown = lod ? 5 : (cfg.cone ? 12 : 9);
  for (let i = 0; i < nCrown; i++) B.cluster(crownC.clone().add(V3(R.range(-1.8, 1.8), R.range(-1, cfg.cone ? 3 : 1.7), R.range(-1.8, 1.8))), lod ? 2.7 : 2.1, lod ? 7 : 15, cfg.size * (lod ? 1.7 : 1.12), cfg.tile, pick, 0, crownC);
  return { geo: B.geometry(), h: H * (cfg.cone ? 1.15 : 1), r: cfg.spread + 1.5, trunk: .32, bark: true };
}
function spBamboo(lod, R) {
  const B = new VB(); const n = lod ? 7 : 13;
  for (let k = 0; k < n; k++) {
    const ox = R.range(-1.6, 1.6), oz = R.range(-1.6, 1.6), H = R.range(10, 16), lx = R.range(-.07, .07) + ox * .02, lz = R.range(-.07, .07) + oz * .02, r = R.range(.05, .09);
    const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V3(ox + lx * H * t * t, H * t, oz + lz * H * t * t)); }
    const col = srgb(.42, .55, .2).lerp(srgb(.62, .6, .3), R());
    B.tube(pts, radiiAlong(6, r, r * .65), lod ? 4 : 6, col, TILE.barkB, 1.4, 1);
    for (let l = 0; l < (lod ? 2 : 5); l++) { const t = R.range(.55, 1); const c = V3(ox + lx * H * t * t, H * t, oz + lz * H * t * t); B.cluster(c, 1.3, lod ? 3 : 6, 1.7 * (lod ? 1.5 : 1), TILE.bamboo, () => srgb(.4, .55, .18).multiplyScalar(R.range(.8, 1.2)), 0, c.clone().add(V3(0, -1, 0))); }
  }
  // fix bamboo tile for culms: use tube colour on bark B but with nodes stripes via v-scale
  return { geo: B.geometry(), h: 15, r: 3, trunk: 1.2, bark: true };
}
function spDead(lod, R) {
  const B = new VB(); const H = R.range(6, 11);
  const trunk = curve([V3(0, 0, 0), V3(R.range(-.5, .5), H * .4, R.range(-.5, .5)), V3(R.range(-1, 1), H * .8, R.range(-1, 1)), V3(R.range(-1, 1), H, R.range(-1, 1))], 6);
  B.tube(trunk, radiiAlong(6, .35, .05), lod ? 5 : 7, BARK_COL.dead, TILE.barkB, .5, 2);
  for (let b = 0; b < (lod ? 3 : 7); b++) { const st = trunk[Math.floor(R.range(.3, .9) * 6)]; const end = st.clone().add(V3(R.range(-3, 3), R.range(.5, 2.5), R.range(-3, 3))); B.tube(curve([st, st.clone().lerp(end, .5).add(V3(R.range(-.4, .4), .3, R.range(-.4, .4))), end], 3), [.12, .08, .05, .02], 4, BARK_COL.dead, TILE.barkB, .6);
    if (!lod && R() < .7) B.card(end.clone().add(V3(0, -.2, 0)), 1.6, 2.4, V3(1, 0, 0).applyAxisAngle(V3(0, 1, 0), R() * TAU), V3(0, -1, 0), TILE.moss, srgb(.42, .45, .32), null, 0, 1, true); }
  return { geo: B.geometry(), h: H, r: 3, trunk: .35, bark: true };
}
// Blender-modelled bushes (assets/props_blender.json): twig skeleton + rounded leaf balls (+ blossoms for azaleas)
// avenues of great cherry trees along the roads of the wealthy places (castle town, harbour town, castle, hot springs)
function richRoad(x, z) { for (const k of ['seiryu', 'umibe', 'castle', 'yumura']) { const L = LOC[k]; if (L && Math.hypot(L.x - x, L.z - z) < (L.r || 100) * 2.2) return true; } return false; }
function spBushBl(lod, R, kind) {
  const d = (typeof propData === 'function' ? propData() : {})[kind === 'azalea' ? 'azalea' : 'bush']; if (!d || !d.leaf) return spBush(lod, R, kind);
  const B = new VB(); const s = R.range(.85, 1.3); const leafCols = kind === 'red' ? [[.62, .16, .06], [.74, .28, .08]] : [[.26, .4, .12], [.32, .46, .15], [.22, .36, .11]]; const base = leafCols[Math.floor(R() * leafCols.length)];
  const add = (arr, nrm, tile, colFn, leaf, scale = 1, uvs = 1.6) => { for (let i = 0; i < arr.length; i += 9) { for (let k = 0; k < 3; k++) { const o = i + k * 3; const p = V3(arr[o] * s * scale, arr[o + 1] * s * (scale === 1 ? 1 : (1 - (1 - scale) * .5)), arr[o + 2] * s * scale); const n = V3(nrm[o], nrm[o + 1], nrm[o + 2]); B.i.push(B.vert(p, n, (p.x + p.z) * uvs, p.y * uvs, colFn(p), tile, leaf)); } } };
  if (d.woodD) add(d.woodD.p, d.woodD.n, TILE.barkA, () => srgb(.3, .22, .14), 0);
  add(d.leaf.p, d.leaf.n, TILE.barkA, () => srgb(base[0] * .45, base[1] * .45, base[2] * .45), .5, .86, .6);       // dense inner volume (no see-through)
  add(d.leaf.p, d.leaf.n, TILE.broad, p => srgb(...base).multiplyScalar(.8 + p.y * .25 + R() * .12), 1, 1, 1.4);  // leafy outer shell
  if (d.flower) add(d.flower.p, d.flower.n, TILE.broad, () => (R() < .5 ? srgb(.86, .24, .42) : srgb(.95, .55, .7)), 1, 1, 2.2);
  return { geo: B.geometry(), h: 1.3 * s, r: 1.0 * s, trunk: 0, bark: false };
}
function spBush(lod, R, kind) {
  const B = new VB(); const n = lod ? 2 : 4; const cols = kind === 'azalea' ? [[.3, .42, .14], [.72, .16, .22], [.28, .4, .13]] : kind === 'red' ? [[.7, .16, .06], [.8, .3, .08]] : [[.28, .4, .13], [.34, .45, .15], [.4, .42, .14]];
  for (let i = 0; i < n; i++) B.cluster(V3(R.range(-.7, .7), R.range(.5, 1.0), R.range(-.7, .7)), R.range(.8, 1.1), lod ? 4 : 9, 1.3 * (lod ? 1.5 : 1), kind === 'azalea' ? TILE.broad : TILE.broad, () => srgb(...cols[Math.floor(R() * cols.length)]).multiplyScalar(R.range(.8, 1.15)), 0, V3(0, 0, 0));
  return { geo: B.geometry(), h: 1.8, r: 1.3, trunk: 0, bark: false };
}
function spFern(lod, R) {
  const B = new VB(); const n = lod ? 4 : 8;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * .3, d = V3(Math.cos(a), 0, Math.sin(a)); const up = d.clone().multiplyScalar(.9).add(V3(0, .55, 0)).normalize(); const right = V3(0, 1, 0).cross(d).normalize(); B.card(V3(0, .05, 0), .9, 1.3, right, up, TILE.fern, srgb(.26, .4, .14).multiplyScalar(R.range(.8, 1.2)), V3(0, -.5, 0), .5, 1, true); }
  return { geo: B.geometry(), h: 1.1, r: .9, trunk: 0, bark: false };
}
function spReed(lod, R) {
  const B = new VB(); const n = lod ? 3 : 6;
  for (let i = 0; i < n; i++) { const a = R() * TAU, right = V3(Math.cos(a), 0, Math.sin(a)); B.card(V3(R.range(-.5, .5), 0, R.range(-.5, .5)), R.range(1, 1.6), R.range(1.6, 2.6), right, V3(0, 1, 0), TILE.reed, srgb(.45, .5, .25).multiplyScalar(R.range(.8, 1.2)), null, .2, 1, true); }
  return { geo: B.geometry(), h: 2.6, r: .8, trunk: 0, bark: false };
}
function spRock(lod, R) {
  const g = new THREE.IcosahedronGeometry(1, lod ? 1 : 3); const p = g.attributes.position; const seed = R() * 100;
  for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const n = fbm(v.x * 1.1 + seed, v.y * 1.3 + v.z * .7, 4); v.multiplyScalar(1 + n * .5); v.y *= .62; if (v.y < -.25) v.y = -.25 + (v.y + .25) * .3; p.setXYZ(i, v.x, v.y, v.z); }
  const ng = g.index ? g.toNonIndexed() : g; ng.computeVertexNormals();
  const B = new VB(); const pa = ng.attributes.position, na = ng.attributes.normal;
  for (let i = 0; i < pa.count; i++) { const n = V3(na.getX(i), na.getY(i), na.getZ(i)); const moss = smoothstep(.55, .9, n.y); const col = srgb(.6, .58, .55).lerp(srgb(.32, .4, .16), moss * .8).multiplyScalar(.85 + R() * .2); const P = V3(pa.getX(i), pa.getY(i), pa.getZ(i)); B.vert(P, n, P.x * .6 + P.z * .3, P.y * .6 + P.z * .2, col, TILE.rock, 0); }
  for (let i = 0; i < pa.count; i++) B.i.push(i);
  return { geo: B.geometry(), h: 1.4, r: 1.2, trunk: 0, rock: true, bark: false };
}
// ------------------------------------------------------------- prototypes
const SPECIES = [ // name, builder, variants, impostor?
  ['cedar', spCedar, 3, true], ['pine', spPine, 3, true], ['maple', (l, R) => spBroad(l, R, 'maple'), 3, true], ['ginkgo', (l, R) => spBroad(l, R, 'ginkgo'), 2, true],
  ['sakura', (l, R) => spBroad(l, R, 'sakura'), 2, true], ['broad', (l, R) => spBroad(l, R, 'broad'), 3, true], ['willow', (l, R) => spBroad(l, R, 'willow'), 2, true],
  ['bamboo', spBamboo, 2, true], ['dead', spDead, 2, true], ['bush', (l, R) => spBushBl(l, R, 'g'), 3, false], ['azalea', (l, R) => spBushBl(l, R, 'azalea'), 2, false], ['bushred', (l, R) => spBushBl(l, R, 'red'), 1, false],
  ['fern', spFern, 2, false], ['reed', spReed, 2, false], ['rock', spRock, 4, false],
];
const PROTO_BY = {};
// ---- Blender assets: rendered leaf sprig tiles (into the atlas) and modelled trees & shrubs
async function loadLeafTiles() {
  let d = null; try { d = JSON.parse(document.getElementById('asset-leaves_blender').textContent); } catch (e) { return; }
  const c = ATLAS.tex.image, x = c.getContext('2d'); const map = { broad: 2, maple: 3, needle: 4, bamboo: 5, sakura: 6, ginkgo: 7 };
  await Promise.all(Object.entries(map).map(([k, t]) => new Promise(res => { if (!d[k]) return res(); const im = new Image(); im.onload = () => { const cx = (t % 4) * 512, cy = Math.floor(t / 4) * 512; x.clearRect(cx, cy, 512, 512); x.drawImage(im, cx + 4, cy + 4, 504, 504); res(); }; im.onerror = res; im.src = d[k]; })));
  ATLAS.tex.needsUpdate = true;
}
const TREEDATA = { d: null };
async function loadTreeData() {
  try { const el = document.getElementById('asset-trees_blender'); if (!el) return; const z = JSON.parse(el.textContent).z; const bin = Uint8Array.from(atob(z), ch => ch.charCodeAt(0));
    const txt = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate'))).text(); TREEDATA.d = JSON.parse(txt); } catch (e) { console.warn('trees', e); }
}
function treeGeo(L) {
  const u8 = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0)); const n = L.c;
  const q = new Uint16Array(u8(L.p).buffer), nn = new Int8Array(u8(L.n).buffer), uq = new Uint16Array(u8(L.uv).buffer), cc = u8(L.col), tt = u8(L.t), ll = u8(L.l);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), tile = new Float32Array(n * 4), leaf = new Float32Array(n);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = L.lo[k] + q[i * 3 + k] * L.sc[k]; nor[i * 3 + k] = nn[i * 3 + k] / 127; col[i * 3 + k] = cc[i * 3 + k] / 255 * 1.2; }
    uv[i * 2] = L.ulo[0] + uq[i * 2] * L.usc[0]; uv[i * 2 + 1] = L.ulo[1] + uq[i * 2 + 1] * L.usc[1]; const r = tileRect(tt[i]); tile.set(r, i * 4); leaf[i] = ll[i] / 255; }
  const idx = L.i32 ? new Uint32Array(u8(L.i).buffer) : new Uint16Array(u8(L.i).buffer);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aTile', new THREE.BufferAttribute(tile, 4)); g.setAttribute('aLeaf', new THREE.BufferAttribute(leaf, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
function buildProtos() {
  VEG.mat = vegMaterial(); VEG.matRock = vegMaterial({ key: 'rock' }); VEG.matRock.alphaTest = 0; VEG.matRock.side = THREE.FrontSide; VEG.matRock.roughness = .9;
  for (const [name, fn, nv, imp] of SPECIES) {
    PROTO_BY[name] = [];
    for (let v = 0; v < nv; v++) {
      const seed = name.length * 1000 + v * 77 + 13; const TD = TREEDATA.d && TREEDATA.d[name];
      if (TD && TD.length) { const e = TD[v % TD.length]; const p = { name, id: VEG.protos.length, l0: treeGeo(e.l0), l1: treeGeo(e.l1), h: e.h, r: e.r, trunk: e.trunk, imp, rock: false, impIndex: -1 }; VEG.protos.push(p); PROTO_BY[name].push(p); continue; }
      const l0 = fn(0, RNG(seed)), l1 = fn(1, RNG(seed));
      const p = { name, id: VEG.protos.length, l0: l0.geo, l1: l1.geo, h: l0.h, r: l0.r, trunk: l0.trunk, imp, rock: !!l0.rock, impIndex: -1 };
      VEG.protos.push(p); PROTO_BY[name].push(p);
    }
  }
}
// -------------------------------------------------------------- impostors
const IMP_VIEWS = 8;
function bakeImpostors() {
  const list = VEG.protos.filter(p => p.imp);
  const fw = IS_MOBILE ? 64 : 128, fh = fw * 2, cols = 32; const rows = Math.ceil(list.length * IMP_VIEWS / cols);
  VEG.impRT = new THREE.WebGLRenderTarget(cols * fw, rows * fh, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
  VEG.impCols = cols; VEG.impRows = rows;
  const sc = new THREE.Scene(); const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200);
  sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x403528, 1.3)); const dl = new THREE.DirectionalLight(0xfff2e0, 2.2); sc.add(dl, dl.target);
  const mat = new THREE.MeshStandardMaterial({ map: ATLAS.tex, alphaTest: .5, side: THREE.DoubleSide, vertexColors: true, roughness: .8 });
  mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTile; varying vec4 vTile; varying vec2 vUvL;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvTile = aTile; vUvL = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTile; varying vec2 vUvL;').replace('#include <map_fragment>', '#ifdef USE_MAP\n vec2 _au = vTile.xy + fract(vUvL) * vTile.zw; vec4 sampledDiffuseColor = textureGrad(map, _au, dFdx(vUvL) * vTile.zw, dFdy(vUvL) * vTile.zw); diffuseColor *= sampledDiffuseColor;\n#endif'); };
  const prevEnv = sc.environment; renderer.setRenderTarget(VEG.impRT); renderer.setClearColor(0x000000, 0); renderer.clear();
  let f = 0;
  for (const p of list) {
    p.impIndex = f; const mesh = new THREE.Mesh(p.l1, mat); sc.add(mesh);
    const w = p.r * 1.25, h = p.h * 1.08; p.impW = w * 2; p.impH = h;
    for (let v = 0; v < IMP_VIEWS; v++) {
      const a = v / IMP_VIEWS * TAU; const cx = Math.sin(a) * 80, cz = Math.cos(a) * 80;
      cam.left = -w; cam.right = w; cam.top = h; cam.bottom = 0; cam.position.set(cx, 0, cz); cam.lookAt(0, 0, 0); cam.position.y = 0; cam.updateProjectionMatrix();
      dl.position.set(cx * .4 + 30, 60, cz * .4 + 10); dl.target.position.set(0, h * .5, 0);
      const col = f % cols, row = Math.floor(f / cols);
      VEG.impRT.viewport.set(col * fw, row * fh, fw, fh); VEG.impRT.scissor.set(col * fw, row * fh, fw, fh); VEG.impRT.scissorTest = true;
      renderer.setRenderTarget(VEG.impRT); renderer.render(sc, cam); f++;
    }
    sc.remove(mesh);
  }
  VEG.impRT.viewport.set(0, 0, VEG.impRT.width, VEG.impRT.height); VEG.impRT.scissorTest = false; renderer.setRenderTarget(null);
  renderer.setClearColor(0x000000, 1);
  // impostor instanced mesh
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, .5, 0);
  const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; ig.setAttribute('position', g.attributes.position); ig.setAttribute('uv', g.attributes.uv);
  const MAXI = 120000; const ia = new Float32Array(MAXI * 4), ib = new Float32Array(MAXI * 4);
  ig.setAttribute('aI0', new THREE.InstancedBufferAttribute(ia, 4).setUsage(THREE.DynamicDrawUsage)); ig.setAttribute('aI1', new THREE.InstancedBufferAttribute(ib, 4).setUsage(THREE.DynamicDrawUsage)); ig.instanceCount = 0;
  const im = new THREE.ShaderMaterial({ transparent: false, alphaTest: .5, side: THREE.DoubleSide,
    uniforms: { tImp: { value: VEG.impRT.texture }, uGrid: { value: new THREE.Vector2(cols, rows) }, uSunCol: GU.uSunCol, uSunDir: GU.uSunDir, uHemi: { value: new THREE.Color() }, uSunI: { value: 1 },
      uFogCol: GU.uFogCol, uHazeCol: GU.uHazeCol, uFogDen: GU.uFogDen, uFogFall: GU.uFogFall, uFogBase: GU.uFogBase, uFogOn: GU.uFogOn, uNight: GU.uNight, uZen: SKY.mat.uniforms.uZen, uHor: SKY.mat.uniforms.uHor, uGlow: SKY.mat.uniforms.uGlow, uTime: GU.uTime, uWet: GU.uWet, uFade: { value: new THREE.Vector2(400, 460) } },
    vertexShader: `attribute vec4 aI0; attribute vec4 aI1; uniform vec2 uGrid; uniform vec2 uFade; varying vec2 vAt; varying vec3 vWP; varying float vTint; varying float vFadeK;
      void main(){ vec3 ip = aI0.xyz; float rot = aI0.w; float scl = aI1.x, w = aI1.y, h = aI1.z, idx = aI1.w;
        vec3 toC = cameraPosition - ip; float ang = atan(toC.x, toC.z) - rot; float fr = mod(floor(ang / 6.2831853 * 8.0 + .5), 8.0); float fi = idx + fr;
        vec2 cell = vec2(mod(fi, uGrid.x), floor(fi / uGrid.x)); vAt = (cell + uv) / uGrid;
        vec3 right = normalize(vec3(toC.z, 0., -toC.x)); vec3 p = ip + right * (position.x * w * scl) + vec3(0., position.y * h * scl, 0.);
        vWP = p; vTint = fract(sin(dot(ip.xz, vec2(12.9, 78.2))) * 437.5); float d = length(toC.xz); vFadeK = smoothstep(uFade.x, uFade.y, d);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: `${WATER_COMMON} uniform sampler2D tImp; uniform vec3 uHemi; uniform float uSunI; varying vec2 vAt; varying vec3 vWP; varying float vTint; varying float vFadeK;
      float bay(vec2 p){ ivec2 i = ivec2(mod(p, 4.0)); int b[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[i.y*4+i.x]) + .5) / 16.0; }
      void main(){ vec4 c = texture2D(tImp, vAt); if (c.a < .5) discard; if (vFadeK < bay(gl_FragCoord.xy)) discard;
        vec3 col = c.rgb * (uHemi * .55 + uSunCol * uSunI * .32) * (.9 + vTint * .2);
        gl_FragColor = vec4(waterFog(col, vWP), 1.); }` });
  VEG.impMesh = new THREE.Mesh(ig, im); VEG.impMesh.frustumCulled = false; VEG.impMesh.castShadow = false; VEG.impMesh.receiveShadow = false; scene.add(VEG.impMesh);
}
// --------------------------------------------------------------- placement
const CELLV = 128, NCV = WORLD / CELLV;
function placeVegetation() {
  const MAX = 160000; const inst = new Float32Array(MAX * 6); let n = 0; // x y z rot scale proto
  const R = RNG(2024);
  const add = (proto, x, z, s, rot) => { if (n >= MAX) return; const y = hAt(x, z); const o = n * 6; inst[o] = x; inst[o + 1] = y - .1; inst[o + 2] = z; inst[o + 3] = rot ?? R() * TAU; inst[o + 4] = s; inst[o + 5] = proto.id; n++; };
  const pickP = name => PROTO_BY[name][Math.floor(R() * PROTO_BY[name].length)];
  const step = 5.5;
  for (let z = -HALF + 20; z < HALF - 20; z += step) for (let x = -HALF + 20; x < HALF - 20; x += step) {
    const px = x + (R() - .5) * step * .95, pz = z + (R() - .5) * step * .95;
    const h = hAt(px, pz); if (h < 1.3) { // swamp & shores
      const sw = Math.hypot(px - LOC.swamp.x, pz - LOC.swamp.z) / LOC.swamp.r;
      if (h > .2 && sw < 1.1 && R() < .35) add(pickP('reed'), px, pz, R.range(.8, 1.3));
      else if (sw < 1 && h > .5 && R() < .02) add(pickP('dead'), px, pz, R.range(.8, 1.2));
      continue;
    }
    const wl = waterLevelAt(px, pz); if (wl > h - .3 && wl > 0) { if (R() < .3) add(pickP('reed'), px, pz, R.range(.8, 1.2)); continue; }
    const sl = slopeAt(px, pz); if (sl > .42) continue;
    const rd = roadDist(px, pz); const occ = occAt(px, pz); if (occ) continue;
    const fd = forestAt(px, pz); const reg = regionAt(px, pz);
    let kind = null, s = R.range(.82, 1.2);
    const nearWater = waterLevelAt(px + 8, pz) > hAt(px + 8, pz) || waterLevelAt(px - 8, pz) > hAt(px - 8, pz);
    if (reg === 'takemori' && R() < smoothstep(1, .3, Math.hypot(px - LOC.takemori.x, pz - LOC.takemori.z) / LOC.takemori.r) * .75) kind = 'bamboo';
    else if (reg === 'swamp') { if (R() < .06) kind = 'dead'; else if (R() < .05) kind = 'willow'; else if (R() < .2) kind = 'reed'; }
    else if (fd > .12 + R() * .28) {
      if (h > 520) kind = R() < .3 ? 'pine' : null;
      else if (h > 220) kind = R() < .7 ? 'cedar' : 'pine';
      else if (reg === 'kuroimori') kind = R() < .75 ? 'cedar' : R() < .5 ? 'broad' : 'pine';
      else { const sel = SN(px * .006 + 3, pz * .006), sk = SN(px * .004 - 7, pz * .004 + 2), bb = SN(px * .005 + 11, pz * .005 - 4);
        // wild sakura groves and dense bamboo stands scattered through the lowland forests
        kind = sk > .45 && h < 160 ? (R() < .8 ? 'sakura' : 'maple') : bb > .5 && h < 200 ? (R() < .85 ? 'bamboo' : 'fern') : sel > .4 ? 'ginkgo' : sel < -.35 ? 'cedar' : R() < .35 ? 'maple' : R() < .5 ? 'broad' : 'pine'; if (h < 12 && R() < .4 && kind !== 'sakura') kind = 'pine'; }
      if (kind && R() < .18) kind = R() < .5 ? 'fern' : 'bush';
    } else if (nearWater && R() < .05) kind = 'willow';
    else if (rd < 9 && rd > 3.2 && richRoad(px, pz) && ((Math.floor(px / 7) + Math.floor(pz / 7)) % 3 === 0) && R() < .5) { kind = 'sakura'; s = R.range(1.05, 1.35); }
    else if (R() < .012) kind = h < 10 ? 'pine' : R() < .5 ? 'maple' : 'broad';
    else if (fd > -.1 && R() < .05) kind = R() < .15 ? 'bushred' : R() < .25 ? 'azalea' : 'bush';
    else if (h > 40 && sl > .2 && R() < .05) kind = 'rock';
    if (!kind) continue;
    const proto = pickP(kind);
    // clearance from roads scaled by crown
    const clr = proto.trunk ? Math.min(proto.r * .55, 3.2) + 1.2 : .6;
    if (rd < clr) continue;
    if (kind === 'cedar') s = R.range(.75, 1.15);
    add(proto, px, pz, s);
  }
  // rocks on slopes & coast
  for (let i = 0; i < 9000; i++) {
    const x = R.range(-HALF + 30, HALF - 30), z = R.range(-HALF + 30, HALF - 30), h = hAt(x, z); if (h < -1.5) continue;
    const sl = slopeAt(x, z); const coast = h < 2.5 && h > -1;
    if (!(sl > .3 || coast || R() < .05)) continue;
    if (roadDist(x, z) < 2.5 || occAt(x, z)) continue;
    add(pickP('rock'), x, z, sl > .3 ? R.range(1.2, 4.2) : coast ? R.range(.6, 2.6) : R.range(.4, 1.3));
  }
  { // nothing grows on the roads: drop any instance within the road surface (+ margin)
    const H = new Map(), K = (x, z) => Math.floor(x / 8) * 100003 + Math.floor(z / 8); for (const r of ROADS) for (const p of r.pts) { const k = K(p[0], p[1]); if (!H.has(k)) H.set(k, []); H.get(k).push(p[0], p[1], (r.w || 3.8) / 2 + .7); }
    let w = 0; for (let i = 0; i < n; i++) { const o = i * 6, x = inst[o], z = inst[o + 2]; let hit = false; for (let dx = -1; dx <= 1 && !hit; dx++) for (let dz = -1; dz <= 1 && !hit; dz++) { const L = H.get(K(x + dx * 8, z + dz * 8)); if (L) for (let j = 0; j < L.length; j += 3) if ((L[j] - x) ** 2 + (L[j + 1] - z) ** 2 < L[j + 2] * L[j + 2]) { hit = true; break; } }
      if (!hit) { if (w !== i) for (let k = 0; k < 6; k++) inst[w * 6 + k] = inst[o + k]; w++; } } n = w; }
  VEG.inst = inst; VEG.n = n;
  // cell lists
  VEG.cells = Array.from({ length: NCV * NCV }, () => []);
  for (let i = 0; i < n; i++) { const o = i * 6; const cx = clamp(Math.floor((inst[o] + HALF) / CELLV), 0, NCV - 1), cz = clamp(Math.floor((inst[o + 2] + HALF) / CELLV), 0, NCV - 1); VEG.cells[cz * NCV + cx].push(i); }
  VEG.cells = VEG.cells.map(a => Int32Array.from(a));
  // instanced meshes per proto per lod (lod0, lod1 near-shadow, lod1 far)
  const counts = new Int32Array(VEG.protos.length); for (let i = 0; i < n; i++) counts[inst[i * 6 + 5]]++;
  VEG.meshes = VEG.protos.map((p, k) => {
    const cap0 = Math.min(counts[k], 1200) + 1, cap1 = Math.min(counts[k], 3000) + 1, cap2 = Math.min(counts[k], 9000) + 1;
    const mk = (geo, cap, shadow) => { const m = new THREE.InstancedMesh(geo, p.rock ? VEG.matRock : VEG.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; if (!p.rock) m.customDepthMaterial = vegDepthMaterial(); m.receiveShadow = true; m.visible = false; m.layers.enable(3); scene.add(m); return m; };
    return [mk(p.l0, cap0, true), mk(p.l1, cap1, true), mk(p.l1, cap2, false)];
  });
  console.log('vegetation instances', n);
}
const _frus = new THREE.Frustum(), _pm = new THREE.Matrix4(), _cellBox = new THREE.Box3();
function updateVegetation(dt, force) {
  if (!VEG.inst) return;
  VEG.timer -= dt; const cam = camera.position; const dir = camera.getWorldDirection(_v1);
  const moved = cam.distanceTo(VEG.lastCam), turned = dir.angleTo(VEG.lastDir);
  if (!force && VEG.timer > 0 && moved < 4 && turned < .07) return;
  VEG.timer = .3; VEG.lastCam.copy(cam); VEG.lastDir.copy(dir);
  _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _frus.setFromProjectionMatrix(_pm);
  const DD = Q.detailDist || 300, L0 = clamp(DD * .15, 22, 55), L1 = Math.min(Q.treeDist, Math.max(70, DD * .95)), LI = Math.min(Q.impostorDist, camera.far), SH = Q.turbo ? Q.shadowDist * .75 : Q.shadowDist + 30;
  const dens = Q.treeDensity;
  for (const ms of VEG.meshes) for (const m of ms) m.count = 0;
  const inst = VEG.inst; const ia = VEG.impMesh ? VEG.impMesh.geometry.attributes.aI0.array : null, ib = VEG.impMesh ? VEG.impMesh.geometry.attributes.aI1.array : null; let ni = 0; const maxImp = ia ? ia.length / 4 : 0;
  const c0x = Math.max(0, Math.floor((cam.x - LI + HALF) / CELLV)), c1x = Math.min(NCV - 1, Math.floor((cam.x + LI + HALF) / CELLV)), c0z = Math.max(0, Math.floor((cam.z - LI + HALF) / CELLV)), c1z = Math.min(NCV - 1, Math.floor((cam.z + LI + HALF) / CELLV));
  for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
    const x0 = cx * CELLV - HALF, z0 = cz * CELLV - HALF;
    const dx = Math.max(x0 - cam.x, 0, cam.x - x0 - CELLV), dz = Math.max(z0 - cam.z, 0, cam.z - z0 - CELLV); const dmin = Math.hypot(dx, dz);
    if (dmin > LI) continue;
    _cellBox.min.set(x0 - 30, -50, z0 - 30); _cellBox.max.set(x0 + CELLV + 30, 900, z0 + CELLV + 30); // safety margin: nothing pops in when turning fast
    if (dmin > 40 && !_frus.intersectsBox(_cellBox)) continue;
    const list = VEG.cells[cz * NCV + cx];
    for (let k = 0; k < list.length; k++) {
      const i = list[k], o = i * 6; const proto = VEG.protos[inst[o + 5]];
      if (dens < 1 && (i * 2654435761 >>> 0) / 4294967296 > dens && !proto.rock) continue;
      const x = inst[o], y = inst[o + 1], z = inst[o + 2], d = Math.hypot(x - cam.x, z - cam.z);
      const smallK = proto.imp ? 1 : proto.rock ? .7 : .35;
      let lod = d < L0 ? 0 : d < L1 * smallK ? 1 : (proto.imp && d < LI) ? 2 : 3;
      if (lod === 3) continue;
      if (lod === 2) { if (ni < maxImp) { const q = ni * 4; ia[q] = x; ia[q + 1] = y; ia[q + 2] = z; ia[q + 3] = inst[o + 3]; ib[q] = inst[o + 4]; ib[q + 1] = proto.impW; ib[q + 2] = proto.impH; ib[q + 3] = proto.impIndex; ni++; } continue; }
      const m = VEG.meshes[proto.id][lod === 0 ? 0 : (d < SH ? 1 : 2)];
      if (m.count >= m.instanceMatrix.count) continue;
      const s = inst[o + 4], r = inst[o + 3], c = Math.cos(r) * s, sn = Math.sin(r) * s, e = m.instanceMatrix.array, q = m.count * 16;
      e[q] = c; e[q + 1] = 0; e[q + 2] = -sn; e[q + 3] = 0; e[q + 4] = 0; e[q + 5] = s; e[q + 6] = 0; e[q + 7] = 0; e[q + 8] = sn; e[q + 9] = 0; e[q + 10] = c; e[q + 11] = 0; e[q + 12] = x; e[q + 13] = y; e[q + 14] = z; e[q + 15] = 1;
      m.count++;
    }
  }
  for (const ms of VEG.meshes) for (const m of ms) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceMatrix.clearUpdateRanges) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); } } }
  if (VEG.impMesh) { const g = VEG.impMesh.geometry; g.instanceCount = ni; for (const a of [g.attributes.aI0, g.attributes.aI1]) { a.needsUpdate = true; if (a.clearUpdateRanges) { a.clearUpdateRanges(); a.addUpdateRange(0, ni * 4); } } VEG.impMesh.material.uniforms.uFade.value.set(L1 * .92, L1 * 1.02); }
}
function updateImpostorLighting() { if (!VEG.impMesh) return; const u = VEG.impMesh.material.uniforms; u.uHemi.value.copy(hemi.color).multiplyScalar(hemi.intensity).lerp(hemi.groundColor, .2); u.uSunI.value = sun.intensity * (GU.uSunDir.value.y > 0 ? 1 : .5); }
// tree colliders streamed near the player
function updateVegColliders(px, pz) {
  if (!PHYS.world || !VEG.inst) return;
  const R = 70, inst = VEG.inst; const keep = new Set();
  const c0x = Math.max(0, Math.floor((px - R + HALF) / CELLV)), c1x = Math.min(NCV - 1, Math.floor((px + R + HALF) / CELLV)), c0z = Math.max(0, Math.floor((pz - R + HALF) / CELLV)), c1z = Math.min(NCV - 1, Math.floor((pz + R + HALF) / CELLV));
  for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) for (const i of VEG.cells[cz * NCV + cx]) {
    const o = i * 6, proto = VEG.protos[inst[o + 5]]; if (!proto.trunk && !proto.rock) continue;
    const x = inst[o], z = inst[o + 2]; if (Math.hypot(x - px, z - pz) > R) continue;
    keep.add(i);
    if (!VEG.colliders.has(i)) {
      const s = inst[o + 4], y = inst[o + 1];
      let c;
      if (proto.rock) { if (s < 1.1) continue; c = PHYS.addStatic(RAPIER.ColliderDesc.ball(s * .78).setTranslation(x, y + s * .15, z)); }
      else { const r = Math.min(proto.trunk * s, 1.6), hh = Math.min(proto.h * s, 12) / 2; c = PHYS.addStatic(RAPIER.ColliderDesc.cylinder(hh, r).setTranslation(x, y + hh, z)); }
      if (c) { c.userData = { kind: proto.rock ? 'rock' : 'tree', inst: i }; VEG.colliders.set(i, c); }
    }
  }
  for (const [i, c] of VEG.colliders) if (!keep.has(i)) { PHYS.removeStatic(c); VEG.colliders.delete(i); }
}
function vegNearest(x, z, maxD) { // nearest tree trunk (for hit reactions/obstacle checks)
  const inst = VEG.inst; let best = -1, bd = maxD; const cx = clamp(Math.floor((x + HALF) / CELLV), 0, NCV - 1), cz = clamp(Math.floor((z + HALF) / CELLV), 0, NCV - 1);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = cx + i, zz = cz + j; if (xx < 0 || zz < 0 || xx >= NCV || zz >= NCV) continue; for (const k of VEG.cells[zz * NCV + xx]) { const o = k * 6; const d = Math.hypot(inst[o] - x, inst[o + 2] - z); if (d < bd) { bd = d; best = k; } } }
  return best;
}
// interaction impulses (shake leaves/branches/grass)
function vegImpulse(pos, strength = 1) { const a = GU.uImp.value[VEG.impIdx++ % 8]; a.set(pos.x, pos.y, pos.z, G.time); }

// ------------------------------------------------------------------- grass
const GRASS = { fields: [], group: new THREE.Group(), push: Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e5, 0, 1)) };
function makeField(o) {
  // o: { kind, count, radius, segs, densCh, height, width, colorBase, colorTip }
  let base;
  if (o.kind === 'flower') {
    const parts = []; const stem = new THREE.PlaneGeometry(.012, .55, 1, 3); stem.translate(0, .275, 0); parts.push(stem);
    for (let k = 0; k < 6; k++) { const pg = new THREE.PlaneGeometry(.018, .16, 1, 2); pg.translate(0, .08, 0); pg.rotateX(-.5); pg.rotateY(k / 6 * TAU); pg.translate(0, .55, 0); parts.push(pg); }
    for (let k = 0; k < 6; k++) { const pg = new THREE.PlaneGeometry(.004, .14, 1, 1); pg.translate(0, .07, 0); pg.rotateX(-.25); pg.rotateY(k / 6 * TAU + .3); pg.translate(0, .57, 0); parts.push(pg); }
    base = mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; }));
  } else if (o.kind === 'pampas') {
    const parts = []; const stem = new THREE.PlaneGeometry(.018, .95, 1, 4); stem.translate(0, .475, 0); parts.push(stem);
    for (let k = 0; k < 5; k++) { const L = .24 + (k % 3) * .04; const pg = new THREE.PlaneGeometry(.05, L, 1, 6); const pa = pg.attributes.position; for (let i = 0; i < pa.count; i++) { const t = (pa.getY(i) + L / 2) / L; pa.setX(i, pa.getX(i) * Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), .7) * (1 - t * .35)); pa.setZ(i, Math.sin(t * 2.2) * .05); } pg.translate(0, L / 2, 0); pg.rotateZ(.12 + (k % 4) * .09); pg.rotateY(k / 5 * TAU); pg.translate(0, .78 + (k % 2) * .04, 0); parts.push(pg); }
    for (let k = 0; k < 4; k++) { const pg = new THREE.PlaneGeometry(.03, .9, 1, 3); pg.translate(0, .45, 0); pg.rotateZ(.35 + k * .1); pg.rotateY(k / 4 * TAU); parts.push(pg); }
    base = mergeGeometries(parts.map(g => { g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; }));
  } else {
    const pos = [], idx = []; const S = o.segs;
    for (let i = 0; i <= S; i++) { const t = i / S, w = o.width * (1 - t * .9); pos.push(-w, t, t * t * .22, w, t, t * t * .22); }
    for (let i = 0; i < S; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); base.setIndex(idx);
  }
  base.computeVertexNormals();
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('normal', base.attributes.normal);
  const R = RNG(o.seed || 5); const data = new Float32Array(o.count * 4);
  const size = o.radius * 2;
  for (let i = 0; i < o.count; i++) { data[i * 4] = R() * size; data[i * 4 + 1] = R() * size; data[i * 4 + 2] = R() * TAU; data[i * 4 + 3] = R.range(.6, 1.35); }
  g.setAttribute('aData', new THREE.InstancedBufferAttribute(data, 4)); g.instanceCount = o.count;
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .85, metalness: 0, color: 0xffffff, envMapIntensity: .35 });
  tkPatch(mat, { key: 'grass' + o.kind, wet: true, extra: s => {
    Object.assign(s.uniforms, { uHeight: { value: TT.height }, uHN: { value: HN }, tSB: { value: TT.splatB }, tSA: { value: TT.splatA }, uSize: { value: size }, uCenter: { value: new THREE.Vector2() }, uPush: { value: GRASS.push }, uDensity: { value: 1 }, uFar: { value: o.radius } });
    o.uniforms = s.uniforms;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${TER_GLSL}
      uniform sampler2D tSB, tSA; uniform float uSize, uDensity, uFar; uniform vec2 uCenter; uniform vec4 uPush[8]; attribute vec4 aData; varying float vH; varying vec3 vTint; varying float vGold;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.,1.,0.);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.,0.,0.);\n#endif')
      .replace('#include <begin_vertex>', `
        vec2 off = aData.xy; vec2 k = floor((uCenter - off) / uSize + .5); vec2 wp = off + k * uSize;
        vec2 suv = (wp + 2048.0) / 4096.0; vec4 sb = texture2D(tSB, suv); vec4 sa = texture2D(tSA, suv);
        float dens = ${o.kind === 'pampas' ? 'smoothstep(.55, .9, sb.b) * sb.a * .55' : o.kind === 'flower' ? 'sb.a * smoothstep(.3, .6, fract(sin(dot(floor(wp / 9.0), vec2(12.9,78.2))) * 437.5)) * .55' : 'sb.a'};
        float r = hs(wp);
        float s = aData.w * step(r, dens * uDensity * 1.15) * step(.3, dens); // no stray blades bleeding onto roads
        float dist = length(wp - cameraPosition.xz);
        s *= smoothstep(uFar, uFar * .72, dist);${o.inner ? ' s *= smoothstep(' + (o.inner - 1.5).toFixed(1) + ', ' + (o.inner + .5).toFixed(1) + ', dist);' : ''}
        float tall = ${o.kind === 'grass' ? 'mix(.32, 1.0, sb.b * .8 + sa.a * .25) * (.55 + .5 * hs(wp + 3.1)) * ' + o.height.toFixed(2) : o.height.toFixed(2)};
        vec3 p = position; p.y *= s * tall; p.xz *= mix(.5, 1., s);
        float c = cos(aData.z), sn = sin(aData.z); p.xz = mat2(c, -sn, sn, c) * p.xz;
        float hy = position.y;
        float wv = (sin(uTime * 1.6 + wp.x * .09 + wp.y * .07) * .55 + sin(uTime * 2.9 + wp.x * .31 + wp.y * .17) * .2 + sin(uTime * .6 + wp.x * .02) * .35) * uWind;
        p.xz += uWindDir * (wv + uWind * .4) * hy * hy * .3 * s * tall;
        for (int i = 0; i < 8; i++) { vec3 pp = uPush[i].xyz; float pr = uPush[i].w; vec2 dp = wp - pp.xz; float pd = length(dp); float push = smoothstep(pr, pr * .2, pd) * step(abs(terH(wp) - pp.y), 2.5);
          p.xz += normalize(dp + 1e-4) * push * hy * .9 * s * tall; p.y *= 1. - push * .55; }
        vec3 transformed = vec3(wp.x, terH(wp) - .03, wp.y) + p;
        vH = hy; vGold = sb.b; vTint = vec3(.85 + .3 * hs(wp + 1.7), .85 + .3 * hs(wp + 5.3), .9 + .2 * hs(wp + 9.1));
        if (s < .001) transformed.y -= 1000.0;
      `);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying vec3 vTint; varying float vGold;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', o.kind === 'flower' ? `
        vec3 petal = vTint.x > 1.05 ? vec3(.95,.92,.85) : vTint.y > 1.08 ? vec3(.55,.3,.75) : vec3(.78,.03,.02);
        vec4 diffuseColor = vec4(mix(vec3(.07,.12,.03), petal, smoothstep(.49, .53, vH)), 1.);` : o.kind === 'pampas' ? `
        vec4 diffuseColor = vec4(mix(vec3(.22,.2,.09), mix(vec3(.42,.34,.2), vec3(.62,.52,.36), smoothstep(.85, 1.0, vH)) * vTint, smoothstep(.72, .86, vH)), 1.);` : `
        vec3 baseC = mix(vec3(.03,.045,.014), vec3(.1,.08,.03), vGold);
        vec3 tipC = mix(mix(vec3(.2,.27,.07), vec3(.34,.3,.1), smoothstep(1.0, 1.12, vTint.x)), vec3(.62,.46,.18), vGold) * vTint;
        vec4 diffuseColor = vec4(mix(baseC, tipC, pow(vH, .85)), 1.);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float back = pow(max(dot(normalize(vWPos - cameraPosition), uSunDir), 0.0), 4.0); totalEmissiveRadiance += diffuseColor.rgb * (vH * vH * .06 + uSunCol * back * vH * .45 * (1.0 - uNight)); }`);
  } });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.o = o;
  GRASS.group.add(mesh); GRASS.fields.push(mesh); return mesh;
}
function buildGrass() {
  scene.add(GRASS.group);
  const k = Math.max(Q.grass, .05);
  // grass LOD rings: fine 4-segment blades only right around you, cheaper 2-segment blades further out (no overlap)
  GRASS.near = makeField({ kind: 'grass', count: Math.floor(40000 * k), radius: Math.min(14, Q.grassDist), segs: 4, width: .04, height: .72, seed: 3 });
  GRASS.mid = makeField({ kind: 'grass', count: Math.floor(135000 * k), radius: Math.min(30, Q.grassDist), inner: 13, segs: 2, width: .045, height: .72, seed: 9 });
  GRASS.far = makeField({ kind: 'grass', count: Math.floor(130000 * k), radius: Q.grassDist, segs: 1, width: .065, height: .7, seed: 4 });
  GRASS.pampas = makeField({ kind: 'pampas', count: Math.floor(3000 * k), radius: Math.max(45, Q.grassDist * .9), segs: 3, width: .05, height: 1.0, seed: 6 });
  GRASS.flowers = makeField({ kind: 'flower', count: Math.floor(10000 * Math.max(Q.flowers, .05)), radius: Math.min(55, Q.grassDist), segs: 1, width: .05, height: 1, seed: 8 });
}
function updateGrass(pushers) {
  const on = Q.grass > 0.01; GRASS.group.visible = on && !G.indoorFull;
  if (!on) return;
  for (const f of GRASS.fields) { const u = f.userData.o.uniforms; if (!u) continue; u.uCenter.value.set(camera.position.x, camera.position.z); u.uDensity.value = f === GRASS.flowers ? Q.flowers / Math.max(Q.grass, .01) : 1; }
  GRASS.flowers.visible = Q.flowers > .01;
  for (let i = 0; i < 8; i++) { const p = pushers[i]; if (p) GRASS.push[i].set(p.x, p.y, p.z, p.r || 1.2); else GRASS.push[i].set(0, -1e5, 0, 1); }
}
// -------------------------------------------------------------- falling leaves
const LEAVES = { mesh: null, p: [] };
function buildLeaves() {
