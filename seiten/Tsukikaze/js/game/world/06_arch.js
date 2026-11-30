// =============================================================================
//  06 ARCHITECTURE: texture atlas, single batched material, geometry builder,
//                   roofs, building types with real interiors & furniture
// =============================================================================
const AT = { plaster: 0, woodD: 1, woodL: 2, kawara: 3, thatch: 4, ishigaki: 5, tatami: 6, shoji: 7, boards: 8, cobble: 9, cloth: 10, bamboo: 11, lacquer: 12, metal: 13, straw: 14, log: 15 };
const AT_ROUGH = [.96, .9, .88, .62, 1, .93, .93, .93, .87, .9, .97, .72, .52, .45, .97, .97]; // matte, aged materials – nothing looks polished or modern
const AT_METAL = [0, 0, 0, .05, 0, 0, 0, 0, 0, 0, 0, 0, .05, .85, 0, 0];
const ARCH = { tex: null, mat: null, matGlass: null, signTex: null, signMat: null, buildings: [], byId: new Map(), chunks: new Map(), nextId: 1 };
function buildArchAtlas() {
  const T = IS_MOBILE || SETTINGS.preset === 'low' ? 256 : 512, W = T * 4, c = cnv(W, W), x = c.getContext('2d'); const R = RNG(31);
  const tile = (t, fn) => { const cx = (t % 4) * T, cy = Math.floor(t / 4) * T; x.save(); x.translate(cx, cy); x.scale(T / 512, T / 512); x.beginPath(); x.rect(0, 0, 512, 512); x.clip(); fn(x); x.restore(); };
  const noise = (x, base, amp, n = 2600, sz = 3) => { for (let i = 0; i < n; i++) { const g = base + (R() - .5) * amp; x.fillStyle = `rgba(${g},${g},${g},${.05 + R() * .08})`; x.fillRect(R() * 512, R() * 512, sz * R() + 1, sz * R() + 1); } };
  tile(AT.plaster, x => { x.fillStyle = '#e9e1cf'; x.fillRect(0, 0, 512, 512); noise(x, 200, 90, 5000, 4); for (let i = 0; i < 14; i++) { const g = x.createRadialGradient(R() * 512, R() * 512, 0, R() * 512, R() * 512, 40 + R() * 120); g.addColorStop(0, 'rgba(120,100,70,.12)'); g.addColorStop(1, 'rgba(120,100,70,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); } });
  const planks = (x, base, n, vertical) => { for (let i = 0; i < n; i++) { const g = base + (R() - .5) * 30; x.fillStyle = `rgb(${g},${g * .72},${g * .5})`; const w = 512 / n; vertical ? x.fillRect(i * w, 0, w, 512) : x.fillRect(0, i * w, 512, w);
      for (let k = 0; k < 70; k++) { x.strokeStyle = `rgba(30,16,6,${R() * .22})`; x.lineWidth = R() * 1.6; x.beginPath(); const o = i * w + R() * w; if (vertical) { x.moveTo(o, 0); x.bezierCurveTo(o + (R() - .5) * 8, 170, o + (R() - .5) * 8, 340, o + (R() - .5) * 4, 512); } else { x.moveTo(0, o); x.bezierCurveTo(170, o + (R() - .5) * 8, 340, o + (R() - .5) * 8, 512, o + (R() - .5) * 4); } x.stroke(); }
      x.fillStyle = 'rgba(15,8,3,.75)'; vertical ? x.fillRect(i * w, 0, 2, 512) : x.fillRect(0, i * w, 512, 2); } };
  tile(AT.woodD, x => planks(x, 92, 6, true));
  tile(AT.woodL, x => planks(x, 168, 5, true));
  tile(AT.kawara, x => { x.fillStyle = '#26282c'; x.fillRect(0, 0, 512, 512); for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { const gx = k * 64, gy = r * 64; const g = x.createLinearGradient(gx, 0, gx + 64, 0); const b = 70 + R() * 25; g.addColorStop(0, `rgb(${b * .35},${b * .37},${b * .42})`); g.addColorStop(.5, `rgb(${b},${b * 1.04},${b * 1.12})`); g.addColorStop(1, `rgb(${b * .35},${b * .37},${b * .42})`); x.fillStyle = g; x.fillRect(gx + 2, gy, 60, 60); x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(gx, gy + 56, 64, 8); } });
  tile(AT.thatch, x => { x.fillStyle = '#7a6440'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 4200; i++) { const px = R() * 512, py = R() * 512, g = 90 + R() * 90; x.strokeStyle = `rgba(${g},${g * .82},${g * .55},.7)`; x.lineWidth = 1 + R() * 1.5; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (R() - .5) * 6, py + 18 + R() * 26); x.stroke(); } for (let r = 0; r < 6; r++) { x.fillStyle = 'rgba(40,30,15,.35)'; x.fillRect(0, r * 86 + 80, 512, 5); } });
  tile(AT.ishigaki, x => { x.fillStyle = '#4a4744'; x.fillRect(0, 0, 512, 512); const pts = []; for (let i = 0; i < 46; i++) pts.push([R() * 512, R() * 512]);
    const im = x.getImageData(0, 0, 512, 512); for (let py = 0; py < 512; py += 2) for (let px = 0; px < 512; px += 2) { let b = 1e9, s2 = 1e9, id = 0; for (let k = 0; k < pts.length; k++) for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { const d = Math.hypot(px - pts[k][0] - ox, (py - pts[k][1] - oy) * 1.5); if (d < b) { s2 = b; b = d; id = k; } else if (d < s2) s2 = d; }
      const e = smoothstep(0, 7, s2 - b); const n = (hash2(px >> 3, py >> 3) - .5) * 20; const g = (115 + (id * 37 % 50) + n) * (.25 + .75 * e); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((py + dy) * 512 + px + dx) * 4; im.data[i] = g; im.data[i + 1] = g * .98; im.data[i + 2] = g * .94; im.data[i + 3] = 255; } }
    x.putImageData(im, 0, 0); });
  tile(AT.tatami, x => { x.fillStyle = '#b9b27a'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 512; i += 4) { x.fillStyle = `rgba(${90 + R() * 40},${90 + R() * 40},40,.25)`; x.fillRect(0, i, 512, 2); } noise(x, 160, 60, 2000, 2); x.fillStyle = '#2a2418'; x.fillRect(0, 0, 512, 26); x.fillRect(0, 486, 512, 26); });
  tile(AT.shoji, x => { x.fillStyle = '#f1e9d4'; x.fillRect(0, 0, 512, 512); noise(x, 230, 30, 1500, 3); x.fillStyle = '#3a2516'; for (let i = 0; i <= 4; i++) { x.fillRect(i * 128 - 6, 0, 12, 512); } for (let i = 0; i <= 6; i++) x.fillRect(0, i * 85.3 - 5, 512, 10); });
  tile(AT.boards, x => { planks(x, 150, 8, false); x.fillStyle = 'rgba(255,240,210,.08)'; x.fillRect(0, 0, 512, 512); });
  tile(AT.cobble, x => { x.fillStyle = '#3a3836'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 160; i++) { const px = R() * 512, py = R() * 512, r = 14 + R() * 22, g = 100 + R() * 60; x.fillStyle = `rgb(${g},${g * .97},${g * .93})`; x.beginPath(); x.ellipse(px, py, r, r * (.6 + R() * .4), R() * 3, 0, TAU); x.fill(); } });
  tile(AT.cloth, x => { x.fillStyle = '#e8e4da'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 512; i += 3) { x.fillStyle = 'rgba(0,0,0,.05)'; x.fillRect(i, 0, 1, 512); x.fillRect(0, i, 512, 1); } noise(x, 200, 50, 1500, 2); });
  tile(AT.bamboo, x => { for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(i * 64, 0, i * 64 + 64, 0); g.addColorStop(0, '#6a7a38'); g.addColorStop(.5, '#a8b46a'); g.addColorStop(1, '#5a6a2c'); x.fillStyle = g; x.fillRect(i * 64, 0, 64, 512); for (let k = 0; k < 4; k++) { x.fillStyle = 'rgba(40,50,15,.6)'; x.fillRect(i * 64, k * 128 + R() * 30, 64, 5); } } });
  tile(AT.lacquer, x => { x.fillStyle = '#f2f0ec'; x.fillRect(0, 0, 512, 512); noise(x, 240, 18, 800, 6); });
  tile(AT.metal, x => { x.fillStyle = '#8a8c90'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { const g = 110 + R() * 70; x.strokeStyle = `rgba(${g},${g},${g + 6},.2)`; x.beginPath(); const y = R() * 512; x.moveTo(0, y); x.lineTo(512, y + (R() - .5) * 6); x.stroke(); } });
  tile(AT.straw, x => { x.fillStyle = '#b39a5e'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 64; i++) { x.strokeStyle = `rgba(${120 + R() * 60},${100 + R() * 40},50,.7)`; x.lineWidth = 5; x.beginPath(); for (let k = 0; k <= 512; k += 16) x.lineTo(k, i * 8 + Math.sin(k * .05 + i) * 3); x.stroke(); } });
  tile(AT.log, x => { x.fillStyle = '#4a3a2c'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 1200; i++) { const g = 50 + R() * 60; x.fillStyle = `rgba(${g + 20},${g},${g * .7},.5)`; x.fillRect(R() * 512, R() * 512, 2 + R() * 4, 30 + R() * 140); } });
  ARCH.tex = new THREE.CanvasTexture(c); ARCH.tex.colorSpace = THREE.SRGBColorSpace; ARCH.tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); ARCH.tex.generateMipmaps = true; ARCH.tex.minFilter = THREE.LinearMipmapLinearFilter;
  // signs atlas (shop boards) 4x2
  const sc = cnv(1024, 512), sx = sc.getContext('2d'); const SIGNS = ['酒', '宿', '茶', '鍛冶', '馬', '魚', '薬', '湯'];
  SIGNS.forEach((t, i) => { const cx = (i % 4) * 256, cy = Math.floor(i / 4) * 256; sx.fillStyle = i % 2 ? '#2a1a10' : '#e8dcc0'; sx.fillRect(cx + 6, cy + 6, 244, 244); sx.strokeStyle = i % 2 ? '#c8a050' : '#3a2010'; sx.lineWidth = 8; sx.strokeRect(cx + 14, cy + 14, 228, 228); sx.fillStyle = i % 2 ? '#e8d2a0' : '#1a0e08'; sx.font = `bold ${t.length > 1 ? 100 : 160}px "Shippori Mincho", serif`; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.fillText(t, cx + 128, cy + 132); });
  ARCH.signTex = new THREE.CanvasTexture(sc); ARCH.signTex.colorSpace = THREE.SRGBColorSpace; ARCH.SIGNS = SIGNS;
  ARCH.signMat = stdMat({ map: ARCH.signTex, roughness: .7 }, { cut: true });
}
function archMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: ARCH.tex, vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: .4 });
  tkPatch(m, { cut: true, snow: true, key: 'arch', indoorDry: true, extra: s => {
    s.uniforms.uRough = { value: AT_ROUGH }; s.uniforms.uMetal = { value: AT_METAL }; s.uniforms.uGlow = ARCH.glowU || (ARCH.glowU = { value: 0 });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile; attribute float aEmit; varying float vTileI; varying float vEmit; varying vec2 vUvL;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTileI = aTile; vEmit = aEmit; vUvL = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRough[16]; uniform float uMetal[16]; uniform float uGlow; varying float vTileI; varying float vEmit; varying vec2 vUvL;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        int ti = int(vTileI + .5); vec2 to = vec2(mod(float(ti), 4.0) * .25, 1.0 - (floor(float(ti) / 4.0) + 1.0) * .25);
        vec2 _au = to + fract(vUvL) * .25; float _far = 1.0 + 90.0 * smoothstep(uDetailDist * .8, uDetailDist, length(vWPos - cameraPosition)); vec4 sampledDiffuseColor = textureGrad(map, _au, dFdx(vUvL) * .25 * _far, dFdy(vUvL) * .25 * _far); diffuseColor *= sampledDiffuseColor;
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = uRough[int(vTileI + .5)];')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = uMetal[int(vTileI + .5)];')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vEmit * mix(.25, 3.2, uGlow);');
  } });
  return m;
}
// ------------------------------------------------------------------ builder
const _ab_m = new THREE.Matrix4(), _ab_n = new THREE.Matrix3();
class AB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.t = []; this.e = []; this.base = new THREE.Matrix4(); this.cols = []; this.rot = 0; this.ox = 0; this.oy = 0; this.oz = 0; }
  at(x, y, z, rot = 0) { this.ox = x; this.oy = y; this.oz = z; this.rot = rot; this.base.makeRotationY(rot).setPosition(x, y, z); return this; }
  toWorld(lx, ly, lz, out = V3()) { return out.set(lx, ly, lz).applyMatrix4(this.base); }
  // raw geometry add (BufferGeometry with position/normal/uv) with local transform
  geo(g, tile, col, m = null, emit = 0, uvScale = 1) {
    const gg = g.index ? g.toNonIndexed() : g; const pa = gg.attributes.position, na = gg.attributes.normal, ua = gg.attributes.uv;
    const M = m ? _ab_m.multiplyMatrices(this.base, m) : this.base; _ab_n.getNormalMatrix(M);
    const C = col instanceof THREE.Color ? col : _c1.set(col);
    for (let i = 0; i < pa.count; i++) {
      _v1.set(pa.getX(i), pa.getY(i), pa.getZ(i)).applyMatrix4(M); this.p.push(_v1.x, _v1.y, _v1.z);
      _v2.set(na.getX(i), na.getY(i), na.getZ(i)).applyMatrix3(_ab_n).normalize(); this.n.push(_v2.x, _v2.y, _v2.z);
      this.uv.push(ua ? ua.getX(i) * uvScale : 0, ua ? ua.getY(i) * uvScale : 0); this.c.push(C.r, C.g, C.b); this.t.push(tile); this.e.push(emit);
    }
    if (gg !== g) gg.dispose();
  }
  // box with world-scaled UVs (texture density uvs per metre)
  box(x, y, z, w, h, d, tile, col = 0xffffff, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d); const ua = g.attributes.uv, pa = g.attributes.position, na = g.attributes.normal; const k = o.uv || .5;
    for (let i = 0; i < ua.count; i++) { const nx = Math.abs(na.getX(i)), ny = Math.abs(na.getY(i)); const px = pa.getX(i), py = pa.getY(i), pz = pa.getZ(i);
      if (ny > .5) ua.setXY(i, px * k, pz * k); else if (nx > .5) ua.setXY(i, pz * k, py * k); else ua.setXY(i, px * k, py * k);
      if (o.uvRot) ua.setXY(i, ua.getY(i), ua.getX(i)); }
    _m1.compose(_v3.set(x, y, z), _q1.setFromEuler(_e1.set(o.rx || 0, o.ry || 0, o.rz || 0)), _v4.set(1, 1, 1));
    this.geo(g, tile, col, _m1, o.emit || 0); g.dispose();
  }
  cyl(x, y, z, rt, rb, h, seg, tile, col = 0xffffff, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!o.open); const ua = g.attributes.uv; const k = o.uv || .5; const circ = Math.PI * 2 * Math.max(rt, rb);
    for (let i = 0; i < ua.count; i++) ua.setXY(i, ua.getX(i) * circ * k, ua.getY(i) * h * k);
    _m1.compose(_v3.set(x, y, z), _q1.setFromEuler(_e1.set(o.rx || 0, o.ry || 0, o.rz || 0)), _v4.set(o.sx || 1, 1, o.sz || 1));
    this.geo(g, tile, col, _m1, o.emit || 0); g.dispose();
  }
  sphere(x, y, z, r, tile, col, o = {}) { const g = new THREE.SphereGeometry(r, o.seg || 10, o.rings || 8); _m1.compose(_v3.set(x, y, z), _q1.identity(), _v4.set(o.sx || 1, o.sy || 1, o.sz || 1)); this.geo(g, tile, col, _m1, o.emit || 0, o.uv || 1); g.dispose(); }
  quad(a, b, c, d, tile, col, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]], emit = 0) {
    const n = _v4.subVectors(b, a).cross(_v3.subVectors(d, a)).normalize().clone();
    const P = [a, b, c, a, c, d], U = [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]]; const C = col instanceof THREE.Color ? col : _c1.set(col); _ab_n.getNormalMatrix(this.base);
    const nn = n.clone().applyMatrix3(_ab_n).normalize();
    for (let i = 0; i < 6; i++) { _v1.copy(P[i]).applyMatrix4(this.base); this.p.push(_v1.x, _v1.y, _v1.z); this.n.push(nn.x, nn.y, nn.z); this.uv.push(U[i][0], U[i][1]); this.c.push(C.r, C.g, C.b); this.t.push(tile); this.e.push(emit); }
  }
  // collider box in local coords (registered later)
  col(x, y, z, hx, hy, hz, kind = 'wall') { const w = this.toWorld(x, y, z); this.cols.push([w.x, w.y, w.z, hx, hy, hz, this.rot, kind]); }
  merge(other) { for (const k of ['p', 'n', 'uv', 'c', 't', 'e']) { const a = this[k], b = other[k]; for (let i = 0; i < b.length; i++) a.push(b[i]); } }
  get count() { return this.p.length / 3; }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aTile', new THREE.Float32BufferAttribute(this.t, 1)); g.setAttribute('aEmit', new THREE.Float32BufferAttribute(this.e, 1));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}
// ------------------------------------------------------------------- roofs
function hipRoofGeo(w, d, rise, o = 1, up = .4, segU = 12, segV = 6, gableTop = 0) {
  const ridge = Math.max(0, (w - d) / 2); const P = [], UV = [], I = [];
  for (let f = 0; f < 4; f++) {
    const base = P.length / 3;
    for (let j = 0; j <= segV; j++) {
      const v = j / segV, sx = lerp(w / 2 + o, ridge, v), sz = lerp(d / 2 + o, 0, v), y = rise * Math.pow(v, 1.35);
      for (let i = 0; i <= segU; i++) {
        const u = i / segU * 2 - 1; let x, z;
        if (f % 2 === 0) { x = u * sx; z = sz; } else { z = -u * sz; x = sx; }
        if (f >= 2) { x = -x; z = -z; }
        const yy = y + up * Math.pow(Math.abs(u), 4) * Math.pow(1 - v, 2.2);
        P.push(x, yy, z); UV.push(u * (f % 2 ? sz : sx) * .5, v * Math.hypot(rise, d / 2 + o) * .5);
      }
    }
    for (let j = 0; j < segV; j++) for (let i = 0; i < segU; i++) { const a = base + j * (segU + 1) + i, b = a + 1, c = a + segU + 1, e = c + 1; I.push(a, b, c, b, e, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
function gableRoofGeo(w, d, rise, o = .8) {
  const P = [], UV = [], I = []; const hw = w / 2 + o, hd = d / 2 + o * .6;
  for (const s of [-1, 1]) { const b = P.length / 3; P.push(-hw, 0, s * hd, hw, 0, s * hd, hw, rise, 0, -hw, rise, 0); const L = Math.hypot(rise, hd); UV.push(0, 0, w * .5, 0, w * .5, L * .5, 0, L * .5); if (s > 0) I.push(b, b + 1, b + 2, b, b + 2, b + 3); else I.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function roof(B, kind, w, d, y, o = {}) {
  const rise = o.rise || Math.min(w, d) * (kind === 'thatch' ? .62 : .42);
  const tile = kind === 'thatch' ? AT.thatch : kind === 'wood' ? AT.woodD : AT.kawara;
  const col = o.col ?? (kind === 'thatch' ? 0xcabd96 : kind === 'wood' ? 0x9a8a7a : 0xbfc6d4);
  if (kind === 'gable') { const g = gableRoofGeo(w, d, rise, o.over ?? .8); B.geo(g, AT.kawara, col, _m1.makeTranslation(0, y, 0)); g.dispose(); B.box(0, y + rise + .08, 0, w + (o.over ?? .8) * 2, .2, .3, AT.kawara, 0x7a808c); // gable ends
    for (const s of [-1, 1]) B.quad(V3(s * w / 2, y, -d / 2), V3(s * w / 2, y, d / 2), V3(s * w / 2, y + rise * .98, 0), V3(s * w / 2, y + rise * .98, 0), AT.plaster, 0xe8e0d0, [[0, 0], [d * .5, 0], [d * .25, rise * .5], [d * .25, rise * .5]]);
    return rise; }
  const g = hipRoofGeo(w, d, rise, o.over ?? (kind === 'thatch' ? .9 : 1.1), o.up ?? (kind === 'thatch' ? .08 : .45));
  B.geo(g, tile, col, _m1.makeTranslation(0, y, 0)); g.dispose();
  // thickness/eave underside
  B.box(0, y - .03, 0, w + (o.over ?? 1.1) * 2 - .2, .08, d + (o.over ?? 1.1) * 2 - .2, AT.woodD, 0x6a5a4a, { uv: .8 });
  if (kind !== 'thatch') { B.box(0, y + rise + .1, 0, Math.max(.4, w - d) + .8, .28, .38, AT.kawara, 0x7a808c); for (const s of [-1, 1]) if (w - d > .2) B.box(s * (w - d) / 2, y + rise + .32, 0, .3, .32, .32, AT.kawara, 0x6a707c); }
  else B.box(0, y + rise - .05, 0, Math.max(.6, w - d) + 1.2, .5, .9, AT.thatch, 0x8a7a5a);
  if (kind === 'irimoya' || o.gable) { // small gable on top of the hip (hip-and-gable)
    const gw = Math.max(.6, (w - d) * .9 + d * .25), gy = y + rise * .55;
    for (const s of [-1, 1]) B.quad(V3(s * gw / 2, gy, -d * .2), V3(s * gw / 2, gy, d * .2), V3(s * gw / 2, y + rise + .1, 0), V3(s * gw / 2, y + rise + .1, 0), AT.woodD, 0x5a3a2a);
  }
  return rise;
}
// ------------------------------------------------------------- furniture
const FURN = {
  irori(B, x, z, fy) { B.box(x, fy - .02, z, 1.3, .1, 1.3, AT.woodD, 0x4a3022); B.box(x, fy - .06, z, 1.0, .1, 1.0, AT.cobble, 0x6a6560); for (let i = 0; i < 6; i++) B.box(x + rr(-.25, .25), fy, z + rr(-.25, .25), .12, .06, .08, AT.log, 0xff7a30, { emit: 1.2 }); B.cyl(x, fy + 1.6, z, .015, .015, 2.2, 5, AT.bamboo, 0x8a7a4a); B.sphere(x, fy + .45, z, .17, AT.metal, 0x2a2a2c, { sy: .85 }); return [x, fy + .4, z]; },
  futon(B, x, z, fy, rot = 0, col = 0x3a4a7a) { const c = Math.cos(rot), s = Math.sin(rot); B.box(x, fy + .05, z, rot ? 2 : .95, .1, rot ? .95 : 2, AT.cloth, 0xe8e0d0); B.box(x + (rot ? .3 * c : 0), fy + .13, z + (rot ? 0 : .3), rot ? 1.4 : .9, .08, rot ? .9 : 1.4, AT.cloth, col); B.box(x - (rot ? .8 : 0), fy + .14, z - (rot ? 0 : .8), rot ? .2 : .45, .12, rot ? .45 : .2, AT.cloth, 0xd8d0c0); },
  table(B, x, z, fy, w = 1.2, d = .8) { B.box(x, fy + .32, z, w, .05, d, AT.boards, 0x8a5a3a); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(x + a * (w / 2 - .08), fy + .15, z + b * (d / 2 - .08), .06, .3, .06, AT.woodD, 0x5a3a2a); B.cyl(x + .2, fy + .38, z, .05, .04, .07, 8, AT.lacquer, 0x8a1a10); B.cyl(x - .25, fy + .37, z + .1, .07, .05, .05, 8, AT.lacquer, 0x1a1a1a); return [x, fy, z]; },
  zabuton(B, x, z, fy, col = 0x7a2a2a) { B.box(x, fy + .04, z, .55, .08, .55, AT.cloth, col); },
  tansu(B, x, z, fy, rot = 0) { B.box(x, fy + .55, z, rot ? .45 : 1.0, 1.1, rot ? 1.0 : .45, AT.woodL, 0x9a6a42); for (let i = 0; i < 4; i++) B.box(x + (rot ? .23 : 0), fy + .2 + i * .27, z + (rot ? 0 : .23), rot ? .02 : .9, .02, rot ? .9 : .02, AT.woodD, 0x2a1a10); for (let i = 0; i < 4; i++) B.box(x + (rot ? .24 : 0), fy + .3 + i * .27, z + (rot ? 0 : .24), rot ? .03 : .12, .04, rot ? .12 : .03, AT.metal, 0x2a2a2a); },
  shelf(B, x, z, fy, rot = 0, w = 1.4) { const hw = rot ? .18 : w / 2, hd = rot ? w / 2 : .18; for (let i = 0; i < 4; i++) B.box(x, fy + .1 + i * .5, z, hw * 2, .04, hd * 2, AT.boards, 0x7a5232); for (const a of [-1, 1]) B.box(x + (rot ? 0 : a * hw), fy + .85, z + (rot ? a * hd : 0), .05, 1.7, .05, AT.woodD, 0x4a3020);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) { const t = (k + .5) / 4 * 2 - 1; const px = x + (rot ? 0 : t * hw * .85), pz = z + (rot ? t * hd * .85 : 0); const c = [0x8a5a3a, 0x2a3a5a, 0xd8d0c0, 0x5a2a1a][(i + k) % 4]; if (rand() < .8) B.cyl(px, fy + .2 + i * .5, pz, .06 + rand() * .04, .08, .14 + rand() * .1, 8, AT.lacquer, c); } },
  kamado(B, x, z, fy, rot = 0) { B.box(x, fy + .4, z, rot ? .8 : 1.6, .8, rot ? 1.6 : .8, AT.plaster, 0x8a6a52); for (const a of [-1, 1]) { const px = x + (rot ? 0 : a * .4), pz = z + (rot ? a * .4 : 0); B.cyl(px, fy + .82, pz, .28, .28, .04, 12, AT.metal, 0x1a1a1a); B.cyl(px, fy + .95, pz, .22, .18, .22, 12, AT.metal, 0x2a2a2a); B.box(px + (rot ? .41 : 0), fy + .25, pz + (rot ? 0 : .41), rot ? .02 : .25, .2, rot ? .25 : .02, AT.log, 0xff6020, { emit: .8 }); } return [x, fy + .5, z]; },
  andon(B, x, z, fy) { B.box(x, fy + .35, z, .32, .55, .32, AT.shoji, 0xffe6b0, { emit: 1.6 }); B.box(x, fy + .05, z, .38, .1, .38, AT.woodD, 0x3a2a1a); return [x, fy + .4, z]; },
  scroll(B, x, z, fy, rot = 0) { B.box(x, fy + 1.35, z, rot ? .02 : .5, 1.3, rot ? .5 : .02, AT.cloth, 0xe8dcc0); B.box(x, fy + .72, z, rot ? .04 : .58, .05, rot ? .58 : .04, AT.woodD, 0x2a1a10); B.cyl(x + (rot ? .3 : 0), fy + .18, z + (rot ? 0 : .3), .08, .12, .3, 10, AT.lacquer, 0x2a4a6a); },
  byobu(B, x, z, fy, rot = 0) { for (let i = 0; i < 4; i++) { const t = (i - 1.5) * .48; const px = x + (rot ? (i % 2 ? .08 : -.08) : t), pz = z + (rot ? t : (i % 2 ? .08 : -.08)); B.box(px, fy + .75, pz, rot ? .03 : .46, 1.5, rot ? .46 : .03, AT.lacquer, i % 2 ? 0xd8b060 : 0xc8a050); } },
  swordrack(B, x, z, fy, rot = 0) { B.box(x, fy + .2, z, rot ? .2 : .6, .4, rot ? .6 : .2, AT.lacquer, 0x1a1a1a); for (let i = 0; i < 2; i++) B.box(x, fy + .45 + i * .14, z, rot ? .04 : 1.0, .03, rot ? 1.0 : .04, AT.lacquer, i ? 0x2a1a1a : 0x1a1010); },
  armor(B, x, z, fy) { B.box(x, fy + .12, z, .5, .24, .5, AT.lacquer, 0x1a1a1a); B.box(x, fy + .85, z, .42, .55, .3, AT.lacquer, 0x7a1a10); for (const a of [-1, 1]) B.box(x + a * .3, fy + 1.0, z, .18, .3, .3, AT.lacquer, 0x7a1a10); B.sphere(x, fy + 1.32, z, .16, AT.metal, 0x2a2a2c, { sy: .8 }); B.box(x, fy + .45, z, .5, .3, .34, AT.lacquer, 0x6a1a10); },
  barrel(B, x, z, fy, s = 1) { B.cyl(x, fy + .45 * s, z, .36 * s, .36 * s, .9 * s, 14, AT.woodL, 0xb08860); B.cyl(x, fy + .7 * s, z, .37 * s, .37 * s, .06, 14, AT.straw, 0x8a7a50); B.cyl(x, fy + .2 * s, z, .37 * s, .37 * s, .06, 14, AT.straw, 0x8a7a50); },
  ricebale(B, x, z, fy, rot = 0) { B.cyl(x, fy + .25, z, .25, .25, .75, 10, AT.straw, 0xc8b070, { rz: Math.PI / 2, ry: rot }); },
  counter(B, x, z, fy, len = 4, rot = 0) { B.box(x - (rot ? .1 : 0), fy + .5, z - (rot ? 0 : .1), rot ? .42 : len, 1.0, rot ? len : .42, AT.woodD, 0x5a3a22); /* recessed body: knee space for guests on the stools */ B.box(x, fy + 1.02, z, rot ? .75 : len + .1, .06, rot ? len + .1 : .75, AT.boards, 0x9a6a42); },
  stool(B, x, z, fy) { B.cyl(x, fy + .25, z, .18, .16, .5, 10, AT.woodL, 0x9a6a42); },
  anvil(B, x, z, fy) { B.cyl(x, fy + .25, z, .28, .32, .5, 10, AT.log, 0x5a4a3a); B.box(x, fy + .62, z, .62, .22, .26, AT.metal, 0x3a3a3c); B.box(x + .38, fy + .66, z, .2, .12, .14, AT.metal, 0x3a3a3c); },
  forge(B, x, z, fy) { B.box(x, fy + .45, z, 1.4, .9, 1.2, AT.cobble, 0x7a6a60); B.box(x, fy + .92, z, .8, .06, .6, AT.log, 0xff5010, { emit: 2.5 }); B.box(x, fy + 1.9, z - .3, .7, 2, .5, AT.cobble, 0x6a5a50); B.box(x + .9, fy + .5, z, .5, .3, .9, AT.woodD, 0x4a3022); return [x, fy + 1.1, z]; },
  hay(B, x, z, fy) { B.box(x, fy + .4, z, 1.2, .8, .9, AT.thatch, 0xd8c080); },
  stall(B, x, z, fy, rot = 0) { B.box(x, fy + .7, z, rot ? .08 : 2.6, 1.4, rot ? 2.6 : .08, AT.woodL, 0x8a6a4a); },
  trough(B, x, z, fy, rot = 0) { B.box(x, fy + .3, z, rot ? .6 : 1.8, .4, rot ? 1.8 : .6, AT.woodD, 0x5a4030); },
  altar(B, x, z, fy) { B.box(x, fy + .45, z, 2.2, .9, 1.0, AT.lacquer, 0x6a0a08); B.box(x, fy + .95, z, 2.4, .1, 1.2, AT.lacquer, 0x1a1010); B.sphere(x, fy + 1.45, z, .32, AT.metal, 0xd8a840, { sy: 1.1 }); B.sphere(x, fy + 1.95, z, .2, AT.metal, 0xd8a840); B.box(x, fy + 1.2, z, .5, .25, .4, AT.metal, 0xc89838);
    for (const a of [-1, 1]) { B.cyl(x + a * .8, fy + 1.15, z + .3, .03, .03, .25, 6, AT.lacquer, 0xf0e8d0); B.box(x + a * .8, fy + 1.3, z + .3, .03, .05, .03, AT.lacquer, 0xffd080, { emit: 3 }); } B.cyl(x, fy + 1.05, z + .4, .12, .1, .12, 10, AT.metal, 0x6a5a3a); return [x, fy + 1.3, z + .3]; },
  bath(B, x, z, fy) { B.box(x, fy + .35, z, 1.6, .7, 1.2, AT.woodL, 0xb08a60); B.box(x, fy + .66, z, 1.45, .04, 1.05, AT.lacquer, 0x6a9aa0, { emit: .2 }); },
  nets(B, x, z, fy, rot = 0) { for (let i = 0; i < 3; i++) B.box(x + (rot ? i * .02 : i * .3 - .3), fy + 1.4, z + (rot ? i * .3 - .3 : i * .02), rot ? .02 : .25, 1.8, rot ? .25 : .02, AT.cloth, 0x6a6a58); },
  crateStack(B, x, z, fy) { B.box(x, fy + .4, z, .8, .8, .8, AT.woodL, 0x9a7a52); B.box(x + .1, fy + 1.15, z - .05, .7, .7, .7, AT.woodL, 0xa88a60, { ry: .3 }); },
  lanternHang(B, x, y, z, col = 0xff4422) { B.cyl(x, y, z, .28, .28, .6, 12, AT.shoji, col, { emit: 2.2 }); B.cyl(x, y + .33, z, .2, .2, .08, 10, AT.lacquer, 0x111111); B.cyl(x, y - .33, z, .2, .2, .08, 10, AT.lacquer, 0x111111); return [x, y, z]; },
  stoneLantern(B, x, z, y) { B.cyl(x, y + .15, z, .42, .5, .3, 8, AT.cobble, 0x8a8682); B.cyl(x, y + .85, z, .13, .17, 1.1, 8, AT.cobble, 0x8a8682); B.box(x, y + 1.45, z, .6, .18, .6, AT.cobble, 0x8a8682); B.box(x, y + 1.75, z, .4, .4, .4, AT.shoji, 0xffd8a0, { emit: 1.4 }); B.cyl(x, y + 2.15, z, .02, .62, .45, 4, AT.cobble, 0x8a8682, { ry: Math.PI / 4 }); B.sphere(x, y + 2.42, z, .11, AT.cobble, 0x8a8682); return [x, y + 1.75, z]; },
};
// ---------------------------------------------------------- building types
const BTYPES = {
  minka: { w: [9, 12], d: [7, 9], H: 2.6, roof: 'thatch', fy: .55, label: 'Bauernhaus', beds: 3 },
  house: { w: [7, 9.5], d: [6, 7.5], H: 2.6, roof: 'kawara', fy: .5, label: 'Wohnhaus', beds: 2 },
  machiya: { w: [5.5, 7], d: [10, 13], H: 5.4, loft: true, roof: 'kawara', fy: .35, label: 'Stadthaus', beds: 2, shop: true },
  izakaya: { w: [10, 12], d: [8, 9], H: 3.0, roof: 'kawara', fy: .3, label: 'Izakaya', sign: 0, lanterns: true },
  inn: { w: [14, 16], d: [10, 12], H: 5.6, loft: true, roof: 'irimoya', fy: .55, label: 'Gasthaus', sign: 1, beds: 6 },
  teahouse: { w: [7, 8], d: [6, 7], H: 2.6, roof: 'kawara', fy: .5, label: 'Teehaus', sign: 2 },
  smith: { w: [8, 9], d: [7, 8], H: 3.0, roof: 'kawara', fy: .1, label: 'Schmiede', sign: 3 },
  stable: { w: [12, 15], d: [6, 7], H: 2.8, roof: 'thatch', fy: .05, label: 'Stall', sign: 4, open: true },
  kura: { w: [5, 6], d: [6, 7.5], H: 3.6, roof: 'gable', fy: .6, label: 'Speicher' },
  temple: { w: [13, 15], d: [10, 12], H: 3.6, roof: 'irimoya', fy: 1.0, label: 'Tempel', red: true },
  shrine: { w: [5, 6], d: [4.5, 5.5], H: 2.6, roof: 'irimoya', fy: .9, label: 'Schrein', red: true },
  barracks: { w: [14, 16], d: [7, 8], H: 2.8, roof: 'kawara', fy: .3, label: 'Kaserne', beds: 8 },
  hall: { w: [16, 18], d: [12, 14], H: 3.6, roof: 'irimoya', fy: .8, label: 'Halle' },
  fishhut: { w: [6, 7], d: [5, 6], H: 2.4, roof: 'thatch', fy: .4, label: 'Fischerhütte', beds: 2 },
  bathhouse: { w: [10, 12], d: [8, 9], H: 3.0, roof: 'kawara', fy: .3, label: 'Badehaus', sign: 7 },
  stilt: { w: [6, 7], d: [5, 6], H: 2.4, roof: 'thatch', fy: 1.6, label: 'Pfahlhaus', beds: 2 },
  dojo: { w: [14, 16], d: [10, 11], H: 3.4, roof: 'irimoya', fy: .5, label: 'Dōjō' },
  shop: { w: [6, 7], d: [7, 8], H: 3.0, roof: 'kawara', fy: .35, label: 'Laden', shop: true },
};
const FAMILY = ['Tanaka', 'Suzuki', 'Sato', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato', 'Yoshida', 'Yamada', 'Sasaki', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Mori', 'Abe', 'Ikeda', 'Hashimoto', 'Ishikawa', 'Ogawa', 'Fujita', 'Okada', 'Goto', 'Hasegawa', 'Murakami', 'Kondo', 'Ishii', 'Sakamoto', 'Endo', 'Aoki', 'Fujii', 'Nishimura', 'Fukuda', 'Ota', 'Miura', 'Takeuchi', 'Nakano', 'Harada', 'Matsuda', 'Ono'];
function makeBuilding(type, x, z, rot, opts = {}) {
  const T = BTYPES[type]; const R = RNG(Math.floor(x * 13.7 + z * 7.3) >>> 0);
  const w = opts.w || +R.range(T.w[0], T.w[1]).toFixed(1), d = opts.d || +R.range(T.d[0], T.d[1]).toFixed(1);
  const gy = opts.y ?? Math.max(hAt(x, z), hAt(x + Math.cos(rot) * w / 2, z - Math.sin(rot) * w / 2), hAt(x - Math.cos(rot) * w / 2, z + Math.sin(rot) * w / 2)) + (opts.dy || 0);
  const id = ARCH.nextId++;
  const b = { id, type, x, z, rot, w, d, gy, fy: gy + (opts.fy ?? T.fy), H: opts.H || T.H, T, label: opts.label || T.label, owner: opts.owner || (T.beds ? R.pick(FAMILY) : null), settle: opts.settle,
    anchors: { bed: [], sit: [], work: [], eat: [], stand: [] }, doors: [], lights: [], interior: null, loaded: false, cols: [], props: [], sign: opts.sign ?? T.sign, red: opts.red ?? T.red, roofKind: opts.roof || T.roof, R };
  // flatten ground under footprint
  flattenBox(x, z, w / 2 + 1.2, d / 2 + 1.2, rot, gy - .05, 3);
  markOccBox(x, z, w / 2 + .5, d / 2 + .5, rot, 3, 2);
  const B = new AB().at(x, gy, z, rot); b.B = B;
  buildShell(b, B);
  const cR = Math.cos(rot), sR = Math.sin(rot);
  b.local = (lx, lz, out = V3()) => out.set(x + lx * cR + lz * sR, b.fy, z - lx * sR + lz * cR);
  b.toLocal = (p) => { const dx = p.x - x, dz = p.z - z; return [dx * cR - dz * sR, dx * sR + dz * cR]; };
  b.inside = (p, pad = 0) => { const [lx, lz] = b.toLocal(p); return Math.abs(lx) < w / 2 - .1 + pad && Math.abs(lz) < d / 2 - .1 + pad && p.y > b.fy - .7 && p.y < b.fy + b.H + .5; };
  b.doorWorld = b.doors.length ? b.local(b.doors[0].x, b.doors[0].z + 1.4).setY(gy) : V3(x, gy, z);
  b.doorInside = b.doors.length ? b.local(b.doors[0].x, b.doors[0].z - 1.2) : V3(x, b.fy, z);
  ARCH.buildings.push(b); ARCH.byId.set(id, b);
  return b;
}
// ---- Blender-modelled sliding doors (assets/doors_blender.json): frame + one panel slid open beside the opening
let _doorP = null; const _doorGeo = {}; const _dmx = new THREE.Matrix4(), _dsx = new THREE.Matrix4();
const DOOR_MAT = { woodD: ['woodD', 0x3a281a], woodL: ['woodL', 0x9a7650], shoji: ['shoji', 0xf4ecda], metal: ['metal', 0x26221e] };
function doorPiece(name) {
  if (_doorGeo[name]) return _doorGeo[name];
  if (!_doorP) { try { _doorP = JSON.parse(document.getElementById('asset-doors_blender').textContent); } catch (e) { _doorP = {}; } }
  const pc = _doorP[name] || {}; return _doorGeo[name] = Object.entries(pc).map(([m, d]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); const uv = []; for (let i = 0; i < d.p.length; i += 3) uv.push((d.p[i] + d.p[i + 2]) * 1.4, d.p[i + 1] * 1.4); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return [m, g]; });
}
function putDoorPiece(B, name, x, y, z, sx = 1, sy = 1) { for (const [m, g] of doorPiece(name)) { const dm = DOOR_MAT[m] || DOOR_MAT.woodD; _dmx.makeTranslation(x, y, z).multiply(_dsx.makeScale(sx, sy, 1)); B.geo(g, AT[dm[0]], dm[1], _dmx); } }
function doorParts(B, b, door, w, d, fy, win) {
  const c = door.c, ow = door.w, z = d / 2; if (!doorPiece('post').length) return;
  for (const s of [-1, 1]) putDoorPiece(B, 'post', c + s * (ow / 2 + .06), fy, z);
  putDoorPiece(B, 'kamoi', c, fy + 2.05, z, ow + .24); putDoorPiece(B, 'shikii', c, fy, z, ow + .12);
  if (ow > w - 1.5) return; // open shop fronts: frame only
  // a half-open sliding door IN the opening: the closed leaf (lattice outside, paper inside) covers ~42 % and has a collider, the rest is the way in
  const paper = ['temple', 'inn', 'teahouse', 'hall', 'dojo', 'shrine'].includes(b.type); const pw = ow * .36, sy = 2.0 / 1.95; const s = door.c >= 0 ? -1 : 1; const xs = c + s * (ow / 2 - pw / 2);
  putDoorPiece(B, paper ? 'shoji' : 'koshi', xs, fy + .02, z + .045, pw + .04, sy); putDoorPiece(B, 'hikite', xs - s * (pw / 2 - .08), fy + .02, z + .065);
  putDoorPiece(B, 'shoji', xs, fy + .02, z - .045, pw + .04, sy); putDoorPiece(B, 'hikite', xs - s * (pw / 2 - .08), fy + .02, z - .065);
  B.col(xs, fy + 1.0, z, pw / 2, 1.0, .07);
  B.box(c, fy - .02, z + .55, Math.min(ow * .7, 1.2), .14, .45, AT.cobble, 0x8a8680);   // kutsunugi-ishi: the stone step to take off sandals

}
function wallSeg(B, side, w, d, fy, H, openings, tileLow, tileHigh, postCol, wallCol, lowH = .9, thick = .14) {
  // side: 'front'(+z) 'back'(-z) 'left'(-x) 'right'(+x); openings: [{c, w, h, kind}]
  const len = side === 'front' || side === 'back' ? w : d; const sgn = side === 'front' || side === 'right' ? 1 : -1;
  const place = (a0, a1, y0, y1, tile, col) => { if (a1 - a0 < .02 || y1 - y0 < .02) return; const c = (a0 + a1) / 2, L = a1 - a0, hh = y1 - y0;
    if (side === 'front' || side === 'back') B.box(c, y0 + hh / 2, sgn * (d / 2), L, hh, thick, tile, col); else B.box(sgn * (w / 2), y0 + hh / 2, c, thick, hh, L, tile, col); };
  const colSeg = (a0, a1, y0, y1) => { if (a1 - a0 < .05) return; const c = (a0 + a1) / 2; if (side === 'front' || side === 'back') B.col(c, y0 + (y1 - y0) / 2, sgn * (d / 2), (a1 - a0) / 2, (y1 - y0) / 2, thick / 2 + .02); else B.col(sgn * (w / 2), y0 + (y1 - y0) / 2, c, thick / 2 + .02, (y1 - y0) / 2, (a1 - a0) / 2); };
  const ops = openings.slice().sort((a, b) => a.c - b.c); let a = -len / 2;
  const y0 = fy, y1 = fy + H;
  for (const o of ops) {
    const o0 = o.c - o.w / 2, o1 = o.c + o.w / 2;
    place(a, o0, y0, y0 + lowH, tileLow, wallCol); place(a, o0, y0 + lowH, y1, tileHigh, wallCol); colSeg(a, o0, y0 - .6, y1);
    if (o.kind === 'door') { place(o0, o1, y0 + o.h, y1, tileHigh, wallCol); colSeg(o0, o1, y0 + o.h, y1); }
    else { const sill = y0 + (o.sill ?? 1.0); place(o0, o1, y0, sill, tileLow, wallCol); place(o0, o1, sill + o.h, y1, tileHigh, wallCol); colSeg(o0, o1, y0 - .6, y1);
      // window: lattice (koshi) or shoji
      const c = o.c; const t = thick * .4;
      for (let k = 0; k < Math.max(3, Math.round(o.w / .12)); k++) { const p = o0 + (k + .5) * o.w / Math.max(3, Math.round(o.w / .12)); if (side === 'front' || side === 'back') B.box(p, sill + o.h / 2, sgn * (d / 2), .04, o.h, t, AT.woodD, postCol); else B.box(sgn * (w / 2), sill + o.h / 2, p, t, o.h, .04, AT.woodD, postCol); }
      if (o.shoji) { if (side === 'front' || side === 'back') B.box(c, sill + o.h / 2, sgn * (d / 2 - .03), o.w, o.h, .02, AT.shoji, 0xffffff, { emit: .5 }); else B.box(sgn * (w / 2 - .03), sill + o.h / 2, c, .02, o.h, o.w, AT.shoji, 0xffffff, { emit: .5 }); }
    }
    a = o1;
  }
  place(a, len / 2, y0, y0 + lowH, tileLow, wallCol); place(a, len / 2, y0 + lowH, y1, tileHigh, wallCol); colSeg(a, len / 2, y0 - .6, y1);
}
function buildShell(b, B) {
  const { w, d, T } = b; const fy = b.fy - b.gy, H = b.H; const R = b.R;
  const post = b.red ? 0xa82a1a : 0x4a3426, wallC = b.type === 'kura' ? 0xf4f0e6 : 0xece4d2;
  const lowTile = b.type === 'kura' ? AT.lacquer : AT.woodD, lowCol = b.type === 'kura' ? 0x1a1a1a : 0x7a5a42;
  // foundation & floor
  if (b.type === 'stilt') { for (const a of [-1, 1]) for (const c of [-1, 0, 1]) B.cyl(a * (w / 2 - .2), fy / 2 - .6, c * (d / 2 - .2), .12, .15, fy + 1.2, 6, AT.log, 0x5a4a3a); }
  else B.box(0, fy / 2 - .25, 0, w + .3, fy + .5, d + .3, AT.cobble, 0x8a8680, { uv: .6 });
  B.box(0, fy + .02, 0, w - .1, .06, d - .1, T.open ? AT.cobble : AT.boards, T.open ? 0x6a5a4a : 0xa07a52, { uv: .6 });
  B.col(0, fy - .1, 0, w / 2, .14, d / 2, 'floor');
  // ceiling (visible from inside)
  B.box(0, fy + H - .04, 0, w - .2, .06, d - .2, AT.boards, 0x6a4a30, { uv: .5 });
  B.col(0, fy + H + .1, 0, w / 2, .1, d / 2, 'ceiling');
  // posts & beams
  const nx = Math.max(2, Math.round(w / 2)), nz = Math.max(2, Math.round(d / 2));
  for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) B.box(-w / 2 + i * w / nx, fy + H / 2, s * d / 2, .2, H, .2, AT.woodD, post);
  for (let i = 1; i < nz; i++) for (const s of [-1, 1]) B.box(s * w / 2, fy + H / 2, -d / 2 + i * d / nz, .2, H, .2, AT.woodD, post);
  for (const s of [-1, 1]) { B.box(0, fy + H + .08, s * d / 2, w + .3, .2, .24, AT.woodD, post); B.box(s * w / 2, fy + H + .08, 0, .24, .2, d + .3, AT.woodD, post); }
  // openings
  const door = { c: (T.shop || b.type === 'izakaya' ? 0 : R.range(-w * .2, w * .2)), w: T.open ? w - 1.2 : b.type === 'temple' || b.type === 'hall' || b.type === 'dojo' ? 3.2 : 1.8, h: 2.05, kind: 'door' };
  const front = [door];
  if (!T.open && w > 7) { const wc = door.c > 0 ? -w / 2 + 1.4 : w / 2 - 1.4; front.push({ c: wc, w: 1.3, h: .9, sill: 1.0, kind: 'win', shoji: true }); }
  const back = T.open ? [] : [{ c: R.range(-w * .25, w * .25), w: 1.4, h: .8, sill: 1.1, kind: 'win', shoji: true }];
  const left = T.open ? [] : d > 6 ? [{ c: 0, w: 1.2, h: .8, sill: 1.1, kind: 'win', shoji: true }] : [];
  const right = T.open ? [] : d > 8 ? [{ c: d * .2, w: 1.2, h: .8, sill: 1.1, kind: 'win', shoji: true }] : [];
  wallSeg(B, 'front', w, d, fy, H, front, lowTile, AT.plaster, post, b.type === 'kura' ? 0xffffff : wallC, b.type === 'kura' ? 1.4 : .9);
  if (!T.open) { wallSeg(B, 'back', w, d, fy, H, back, lowTile, AT.plaster, post, wallC, b.type === 'kura' ? 1.4 : .9); }
  else { wallSeg(B, 'back', w, d, fy, H, [], AT.woodL, AT.woodL, post, 0xa08060, H); }
  wallSeg(B, 'left', w, d, fy, H, left, lowTile, AT.plaster, post, wallC, b.type === 'kura' ? 1.4 : .9);
  wallSeg(B, 'right', w, d, fy, H, right, lowTile, AT.plaster, post, wallC, b.type === 'kura' ? 1.4 : .9);
  b.doors.push({ x: door.c, z: d / 2, w: door.w, side: 'front' }); doorParts(B, b, door, w, d, fy, front.find(o => o.kind === 'win'));
  // entrance step + engawa (veranda) on front
  if (fy > .25) { B.box(door.c, fy * .5 - .02, d / 2 + .55, Math.min(door.w + .6, w), fy, 1.0, AT.cobble, 0x8a8680); B.col(door.c, fy * .25, d / 2 + .55, Math.min(door.w + .6, w) / 2, fy * .25 + .02, .5, 'step'); }
  if (['minka', 'house', 'temple', 'inn', 'teahouse', 'shrine', 'hall', 'dojo'].includes(b.type)) { B.box(0, fy - .06, d / 2 + .6, w + .4, .1, 1.1, AT.boards, 0x8a6a48); B.col(0, fy - .12, d / 2 + .6, w / 2 + .2, .08, .55, 'floor'); for (let i = 0; i <= nx; i++) B.box(-w / 2 + i * w / nx, fy / 2 - .1, d / 2 + 1.05, .12, fy, .12, AT.woodD, post); }
  // roof
  const rk = b.roofKind; const roofY = fy + H + .18;
  b.rise = roof(B, rk === 'irimoya' ? 'irimoya' : rk, w, d, roofY, { up: rk === 'thatch' ? .08 : b.type === 'temple' || b.type === 'shrine' ? .9 : .5, over: rk === 'thatch' ? 1.0 : 1.25, col: b.red && rk !== 'thatch' ? 0xc0c8d6 : undefined });
  // sign board / noren / lanterns
  if (b.sign !== undefined) {
    const sx = door.c + (door.w / 2 + .55) * (door.c > 0 ? -1 : 1);
    b.signAt = [sx, fy + H * .72, d / 2 + .12, b.sign];
  }
  if (T.shop || b.type === 'izakaya' || b.type === 'inn' || b.type === 'teahouse' || b.type === 'bathhouse') { const nc = b.type === 'izakaya' ? 0x2a2a6a : b.type === 'bathhouse' ? 0x2a4a8a : b.type === 'inn' ? 0x7a2a1a : 0x3a5a3a; for (let i = 0; i < 3; i++) B.box(door.c - door.w / 3 + i * door.w / 3, fy + 1.75, d / 2 + .1, door.w / 3 - .04, .6, .02, AT.cloth, nc); }
  if (T.lanterns || b.type === 'inn') { for (const s of [-1, 1]) { const p = FURN.lanternHang(B, door.c + s * (door.w / 2 + .5), fy + H - .5, d / 2 + .45, 0xff3a1a); b.lights.push({ p: B.toWorld(p[0], p[1], p[2]), col: 0xff6a3a, i: 6, r: 10 }); } }
  // rooms (inner volume for indoor detection)
  b.room = { hw: w / 2 - .1, hd: d / 2 - .1 };
}
function buildInterior(b) {
  // generated lazily when the player comes close
  const B = new AB().at(b.x, b.gy, b.z, b.rot); const { w, d } = b, fy = b.fy - b.gy, H = b.H, R = RNG(b.id * 977 + 3);
  const A = b.anchors; const W = (lx, lz, y = 0) => B.toWorld(lx, fy + y, lz); const F = (lx, lz, tx, tz) => { const p = W(lx, lz), c = W(tx, tz); p.yaw = Math.atan2(c.x - p.x, c.z - p.z); return p; };
  const dx = b.doors[0] ? b.doors[0].x : 0;
  const col = (lx, lz, hx, hz, h = .5) => B.col(lx, fy + h / 2, lz, hx, h / 2, hz, 'furn');
  const lamp = (p, i = 5, r = 8, c = 0xffb060) => b.lights.push({ p: B.toWorld(p[0], p[1], p[2]), col: c, i, r, interior: true });
  const tat = (x0, z0, x1, z1) => { const nx = Math.max(1, Math.round((x1 - x0) / .9)), nz = Math.max(1, Math.round((z1 - z0) / 1.8)); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) B.box(x0 + (i + .5) * (x1 - x0) / nx, fy + .07, z0 + (k + .5) * (z1 - z0) / nz, (x1 - x0) / nx - .02, .04, (z1 - z0) / nz - .02, AT.tatami, 0xffffff, { uv: .55, uvRot: true }); };
  const partition = (x, z0, z1, withDoor = true) => { const L = z1 - z0; if (withDoor) { B.box(x, fy + H / 2, z0 + L * .2, .06, H, L * .4, AT.plaster, 0xd8ccb0); B.box(x, fy + H / 2, z1 - L * .2, .06, H, L * .4, AT.plaster, 0xd8ccb0); B.box(x, fy + H - .3, (z0 + z1) / 2, .06, .6, L * .2, AT.plaster, 0xd8ccb0); B.col(x, fy + H / 2, z0 + L * .2, .05, H / 2, L * .2); B.col(x, fy + H / 2, z1 - L * .2, .05, H / 2, L * .2); } else { B.box(x, fy + H / 2, (z0 + z1) / 2, .06, H, L, AT.plaster, 0xd8ccb0); B.col(x, fy + H / 2, (z0 + z1) / 2, .05, H / 2, L / 2); } };
  const t = b.type;
  if (t === 'minka' || t === 'house' || t === 'fishhut' || t === 'stilt') {
    // earthen entrance (doma) on the door side, raised tatami rooms behind
    const doma = Math.min(2.2, d * .32);
    B.box(0, fy + .045, d / 2 - doma / 2, w - .2, .03, doma - .1, AT.cobble, 0x6a5a48);
    tat(-w / 2 + .1, -d / 2 + .1, w / 2 - .1, d / 2 - doma - .05);
    B.box(0, fy + .1, d / 2 - doma, w - .2, .1, .12, AT.woodD, 0x4a3020);
    const h = FURN.irori(B, 0, -d * .08, fy + .1); lamp(h, 4, 7, 0xff8a40); col(0, -d * .08, .65, .65, .2); A.sit.push(F(1.05, -d * .08, 0, -d * .08), F(-1.05, -d * .08, 0, -d * .08)); A.eat.push(F(.8, -d * .08 + .85, 0, -d * .08), F(-.8, -d * .08 - .85, 0, -d * .08));
    FURN.kamado(B, w / 2 - .7, d / 2 - doma / 2, fy, 1); col(w / 2 - .7, d / 2 - doma / 2, .4, .8, .9); A.work.push(W(w / 2 - 1.5, d / 2 - doma / 2));
    for (let i = 0; i < (b.T.beds || 2); i++) { const bx = -w / 2 + 1.2 + i * 1.15; if (bx > w / 2 - 1) break; FURN.futon(B, bx, -d / 2 + 1.3, fy + .1, 0, [0x3a4a7a, 0x7a3a3a, 0x3a6a4a, 0x6a5a3a][i % 4]); A.bed.push(W(bx, -d / 2 + 1.3)); }
    FURN.tansu(B, w / 2 - .4, -d / 2 + 1.0, fy + .1, 1); col(w / 2 - .4, -d / 2 + 1.0, .25, .5, 1.1);
    FURN.shelf(B, -w / 2 + .3, d / 2 - doma / 2, fy, 1, 1.4);
    FURN.andon(B, -w / 2 + .5, -.5, fy + .1); lamp([-w / 2 + .5, fy + .6, -.5], 3, 6);
    FURN.scroll(B, 0, -d / 2 + .12, fy + .1);
    for (let i = 0; i < 3; i++) FURN.zabuton(B, R.range(-1.5, 1.5), -d * .08 + R.pick([-1, 1]) * 1.1, fy + .1, R.pick([0x7a2a2a, 0x2a3a6a, 0x5a4a2a]));
    if (t === 'fishhut') FURN.nets(B, -w / 2 + .2, 0, fy, 1);
    b.propSpots = [[w / 2 - 1.2, d / 2 - .6, 'bucket'], [-w / 2 + .8, d / 2 - .5, 'pot'], [1.2, -d * .08 + .2, 'cup']];
  } else if (t === 'machiya' || t === 'shop') {
    // shop front with counter & goods, living room behind
    B.box(0, fy + .045, d / 2 - 2.2, w - .2, .03, 4.2, AT.boards, 0x8a6a48);
    FURN.counter(B, 0, d / 2 - 2.6, fy, w - 2.2); col(0, d / 2 - 2.6, (w - 2.2) / 2, .3, 1.0); A.work.push(W(0, d / 2 - 3.3));
    FURN.shelf(B, -w / 2 + .3, d / 2 - 2.0, fy, 1, 2.6); FURN.shelf(B, w / 2 - .3, d / 2 - 2.0, fy, 1, 2.6);
    partition(0, -d / 2, d / 2 - 4.6, true);
    tat(-w / 2 + .1, -d / 2 + .1, w / 2 - .1, d / 2 - 4.6);
    FURN.futon(B, -w / 4, -d / 2 + 1.3, fy + .1, 0); A.bed.push(W(-w / 4, -d / 2 + 1.3)); FURN.futon(B, w / 4, -d / 2 + 1.3, fy + .1, 0, 0x7a3a3a); A.bed.push(W(w / 4, -d / 2 + 1.3));
    FURN.table(B, 0, -d / 4, fy + .1); A.eat.push(F(0, -d / 4 + .85, 0, -d / 4)); A.sit.push(F(1.05, -d / 4, 0, -d / 4));
    FURN.andon(B, w / 2 - .5, -d / 4, fy + .1); lamp([w / 2 - .5, fy + .6, -d / 4], 3, 6);
    lamp([0, fy + H - .6, d / 2 - 2], 4, 9);
    b.propSpots = [[1.3, d / 2 - 2.6, 'bottle'], [-1.0, d / 2 - 2.6, 'cup'], [w / 2 - .8, d / 2 - .8, 'barrel'], [-w / 2 + .8, d / 2 - .8, 'crate']];
  } else if (t === 'izakaya') {
    FURN.counter(B, 0, -d / 2 + 2.0, fy, w - 2.5); col(0, -d / 2 + 2.0, (w - 2.5) / 2, .3, 1.0);
    for (let i = 0; i < 5; i++) { const sx = -w / 2 + 2 + i * (w - 4) / 4; FURN.stool(B, sx, -d / 2 + 3.05, fy); { const p = F(sx, -d / 2 + 3.05, sx, -d / 2); p.stool = true; A.sit.push(p); } }
    for (let i = 0; i < 6; i++) FURN.barrel(B, -w / 2 + 1 + i * .8, -d / 2 + .5, fy, .8);
    A.work.push(W(0, -d / 2 + 1.2));
    for (let k = 0; k < 2; k++) { const tx = k ? w / 4 : -w / 4; FURN.table(B, tx, d / 4, fy, 1.6, .9); col(tx, d / 4, .8, .45, .4); for (const s of [-1, 1]) { FURN.zabuton(B, tx + s * .5, d / 4 + .75, fy, 0x6a2a2a); FURN.zabuton(B, tx - s * .5, d / 4 - .75, fy, 0x2a2a5a); A.sit.push(F(tx + s * .5, d / 4 + .8, tx + s * .5, d / 4), F(tx - s * .5, d / 4 - .8, tx - s * .5, d / 4)); } }
    for (let i = 0; i < 4; i++) { const p = FURN.lanternHang(B, -w / 2 + 1.5 + i * (w - 3) / 3, fy + H - .55, 0, i % 2 ? 0xff5a2a : 0xffa040); lamp(p, 5, 7, 0xff8040); }
    b.propSpots = [[-1, -d / 2 + 2.0, 'bottle'], [.5, -d / 2 + 2.0, 'cup'], [1.5, -d / 2 + 2.0, 'bottle'], [-w / 4, d / 4, 'cup'], [w / 4, d / 4, 'bottle'], [w / 2 - .8, d / 2 - .8, 'crate']];
  } else if (t === 'inn') {
    B.box(0, fy + .045, d / 2 - 1.5, w - .2, .03, 2.8, AT.boards, 0x8a6a48);
    FURN.counter(B, -w / 2 + 2.5, d / 2 - 1.8, fy, 2.6); A.work.push(W(-w / 2 + 2.5, d / 2 - 2.6));
    const rooms = 3; const rw = w / rooms;
    for (let r = 0; r < rooms; r++) { const x0 = -w / 2 + r * rw, x1 = x0 + rw; if (r) partition(x0, -d / 2, d / 2 - 3.0, true); tat(x0 + .1, -d / 2 + .1, x1 - .1, d / 2 - 3.05);
      FURN.futon(B, (x0 + x1) / 2 - .6, -d / 2 + 1.4, fy + .1, 0, [0x3a4a7a, 0x7a3a3a, 0x3a6a4a][r]); FURN.futon(B, (x0 + x1) / 2 + .6, -d / 2 + 1.4, fy + .1, 0, 0x6a5a3a); A.bed.push(W((x0 + x1) / 2 - .6, -d / 2 + 1.4), W((x0 + x1) / 2 + .6, -d / 2 + 1.4));
      FURN.table(B, (x0 + x1) / 2, -.2, fy + .1, .9, .7); FURN.andon(B, x1 - .5, -d / 2 + .5, fy + .1); lamp([x1 - .5, fy + .6, -d / 2 + .5], 3, 6); FURN.scroll(B, (x0 + x1) / 2, -d / 2 + .12, fy + .1); }
    B.box(0, fy + .08, d / 2 - 3.0, w - .2, .06, .1, AT.woodD, 0x3a2416);
    lamp([0, fy + H - .6, d / 2 - 1.5], 4, 9);
    b.propSpots = [[-w / 2 + 3.2, d / 2 - 1.8, 'bottle'], [w / 2 - .8, d / 2 - .8, 'barrel'], [0, -.2, 'cup']];
  } else if (t === 'teahouse') {
    tat(-w / 2 + .1, -d / 2 + .1, w / 2 - .1, d / 2 - .1);
    FURN.table(B, 0, 0, fy, 1.0, .8); A.sit.push(F(0, .85, 0, 0), F(0, -.85, 0, 0), F(1.0, 0, 0, 0)); A.work.push(W(-w / 2 + 1, -d / 2 + 1));
    FURN.kamado(B, -w / 2 + .9, -d / 2 + .7, fy, 0); FURN.byobu(B, w / 2 - .4, 0, fy, 1); FURN.scroll(B, 0, -d / 2 + .12, fy); FURN.andon(B, w / 2 - .6, -d / 2 + .6, fy); lamp([w / 2 - .6, fy + .6, -d / 2 + .6], 3, 6);
    b.propSpots = [[.2, 0, 'cup'], [-.2, .1, 'cup']];
  } else if (t === 'smith') {
    const f = FURN.forge(B, -w / 2 + 1.4, -d / 2 + 1.2, fy); lamp(f, 9, 10, 0xff6a20); col(-w / 2 + 1.4, -d / 2 + 1.2, .7, .6, 1.0);
    FURN.anvil(B, 0, -.4, fy); col(0, -.4, .35, .2, .7); A.work.push(W(.9, -.4));
    FURN.swordrack(B, w / 2 - .4, -d / 4, fy, 1); FURN.swordrack(B, w / 2 - .4, d / 4 - .5, fy, 1); FURN.barrel(B, -w / 2 + .6, d / 2 - 1.2, fy); FURN.shelf(B, 0, -d / 2 + .3, fy, 0, 2.4);
    b.propSpots = [[w / 2 - 1.2, d / 2 - 1, 'crate'], [-1.2, .5, 'bucket']];
  } else if (t === 'stable') {
    const n = Math.floor(w / 2.6); for (let i = 0; i <= n; i++) FURN.stall(B, -w / 2 + i * w / n, -.6, fy, 1);
    for (let i = 0; i < n; i++) { FURN.trough(B, -w / 2 + (i + .5) * w / n, -d / 2 + .6, fy, 0); A.stand.push(W(-w / 2 + (i + .5) * w / n, -.2)); }
    FURN.hay(B, w / 2 - 1.2, d / 2 - 1.0, fy); FURN.hay(B, w / 2 - 1.2, d / 2 - 1.0, fy + .8); A.work.push(W(-w / 2 + 1.5, d / 2 - 1.0));
    b.stalls = A.stand.slice(); b.propSpots = [[w / 2 - 2.5, d / 2 - .8, 'bucket']];
  } else if (t === 'kura') {
    if (b.settle === 'castle') { lamp([0, fy + 2, 0], 2.2, 6, 0xffc080); b.library = true; } // the castle archive: shelves, desk & scrolls come from 20_interiors
    else { // rice bales stacked properly along the back wall: a row on the floor, a row resting on top of it
      const n0 = Math.max(2, Math.floor((w - 1.4) / .8)); for (let i = 0; i < n0; i++) { const x = -w / 2 + .8 + i * .8; FURN.ricebale(B, x, -d / 2 + .55, fy + .05, Math.PI / 2); if (i < n0 - 1 && R() < .8) FURN.ricebale(B, x + .4, -d / 2 + .55, fy + .05 + .3, Math.PI / 2); }
      FURN.crateStack(B, w / 2 - .7, d / 2 - 1.6, fy); FURN.barrel(B, -w / 2 + .6, d / 2 - 1.6, fy); lamp([0, fy + 2, 0], 1.5, 5); }
    b.propSpots = [[0, d / 2 - 1, 'crate'], [-.8, d / 2 - 1.2, 'pot']];
  } else if (t === 'temple' || t === 'shrine') {
    B.box(0, fy + .045, 0, w - .2, .03, d - .2, AT.boards, 0x9a7048);
    const a = FURN.altar(B, 0, -d / 2 + 1.2, fy); lamp(a, 4, 9, 0xffc070); col(0, -d / 2 + 1.2, 1.1, .5, 1.0); A.stand.push(W(0, -d / 2 + 2.6));
    for (let i = 0; i < (t === 'temple' ? 6 : 2); i++) FURN.zabuton(B, -w / 3 + (i % 3) * w / 3, (i < 3 ? 0 : 1.2), fy, 0x7a2a1a), A.sit.push(W(-w / 3 + (i % 3) * w / 3, i < 3 ? 0 : 1.2));
    if (t === 'temple') { FURN.byobu(B, -w / 2 + .5, -d / 4, fy, 1); FURN.byobu(B, w / 2 - .5, -d / 4, fy, 1); for (const s of [-1, 1]) { FURN.andon(B, s * (w / 2 - 1), -d / 2 + .6, fy); lamp([s * (w / 2 - 1), fy + .6, -d / 2 + .6], 3, 7); } }
    b.propSpots = [[1.3, -d / 2 + 2.0, 'pot']];
  } else if (t === 'barracks') {
    tat(-w / 2 + .1, -d / 2 + .1, w / 2 - .1, d / 2 - 2.0); B.box(0, fy + .045, d / 2 - 1.0, w - .2, .03, 1.9, AT.boards, 0x7a5a3a);
    const n = Math.floor((w - 1) / 1.6); for (let i = 0; i < n; i++) { FURN.futon(B, -w / 2 + 1 + i * 1.6, -d / 2 + 1.3, fy + .1, 0, 0x4a4a4a); A.bed.push(W(-w / 2 + 1 + i * 1.6, -d / 2 + 1.3)); }
    for (let i = 0; i < 3; i++) { FURN.swordrack(B, -w / 2 + 2 + i * (w - 4) / 2, d / 2 - .5, fy, 0); FURN.armor(B, -w / 2 + 3 + i * (w - 4) / 2, d / 2 - 2.6, fy); }
    FURN.table(B, 0, 0, fy + .1, 2, .9); A.sit.push(W(-.8, .8), W(.8, .8), W(0, -.8)); FURN.andon(B, 0, -1.6, fy + .1); lamp([0, fy + .6, -1.6], 3, 7);
    b.propSpots = [[1.5, d / 2 - 1.2, 'crate'], [-1.5, d / 2 - 1.2, 'barrel'], [.3, 0, 'bottle']];
  } else if (t === 'hall' || t === 'dojo') {
    B.box(0, fy + .045, 0, w - .2, .03, d - .2, AT.boards, 0x9a7048);
    if (t === 'hall') { B.box(0, fy + .25, -d / 2 + 1.6, w * .5, .4, 2.6, AT.tatami, 0xffffff); FURN.byobu(B, 0, -d / 2 + .5, fy + .45, 0); FURN.armor(B, -w / 4, -d / 2 + .9, fy); FURN.armor(B, w / 4, -d / 2 + .9, fy); A.sit.push(W(0, -d / 2 + 1.8)); A.stand.push(W(-w / 3, 0), W(w / 3, 0), W(-w / 3, d / 4), W(w / 3, d / 4)); for (const s of [-1, 1]) FURN.zabuton(B, s * 2, 0, fy, 0x6a1a1a); }
    else { FURN.swordrack(B, -w / 2 + .4, 0, fy, 1); FURN.swordrack(B, w / 2 - .4, 0, fy, 1); FURN.scroll(B, 0, -d / 2 + .12, fy); for (let i = 0; i < 4; i++) A.stand.push(W(-w / 3 + (i % 2) * w / 3 * 2, -d / 6 + Math.floor(i / 2) * d / 3)); A.work.push(W(0, -d / 2 + 1.5)); }
    for (const s of [-1, 1]) { FURN.andon(B, s * (w / 2 - .8), -d / 2 + .8, fy); lamp([s * (w / 2 - .8), fy + .6, -d / 2 + .8], 4, 9); }
    b.propSpots = [[w / 2 - 1, d / 2 - 1, 'crate']];
  } else if (t === 'bathhouse') {
    B.box(0, fy + .045, 0, w - .2, .03, d - .2, AT.boards, 0x8a6a48); FURN.bath(B, -w / 4, -d / 4, fy); FURN.bath(B, w / 4, -d / 4, fy); FURN.counter(B, 0, d / 2 - 1.6, fy, 2.0); A.work.push(W(0, d / 2 - 2.3)); A.sit.push(W(-w / 4, -d / 4 + 1), W(w / 4, -d / 4 + 1)); lamp([0, fy + 2, 0], 4, 9);
    b.propSpots = [[1, d / 2 - 1, 'bucket'], [-1.5, -d / 4 + 1, 'bucket']];
  }
  // two-storey town houses & inns: upper floor over the back part, steep box stairs (tansu-kaidan style) along the right wall, railing
  if (b.T.loft) {
    const LY = fy + 2.75, zE = d * .08, Ld = zE + d / 2 - .15, zc = (-d / 2 + .15 + zE) / 2; const n = Math.ceil((LY - fy) / .36), r = (LY - fy) / n, dep = .3, sx = w / 2 - .62;
    B.box(0, LY, zc, w - .3, .12, Ld, AT.boards, 0x8a6a48); B.col(0, LY - .2, zc, (w - .3) / 2, .24, Ld / 2, 'floor');
    B.box(0, LY - .1, zc, w - .3, .06, Ld, AT.woodD, 0x4a3424);                                     // ceiling of the ground floor
    for (let k = 0; k < n; k++) { const top = (k + 1) * r, z = zE + (n - k - .5) * dep; B.box(sx, fy + top / 2, z, .95, top, dep + .01, AT.woodD, 0x5a3e28); B.col(sx, fy + top / 2, z, .47, top / 2, dep / 2, 'step'); }
    B.box(-.6, LY + .5, zE - .05, w - 2.2, .06, .06, AT.woodD, 0x3a2818); B.col(-.6, LY + .5, zE - .05, (w - 2.2) / 2, .5, .05);           // railing
    for (const x of [-w / 2 + .3, sx - .6]) B.box(x, LY + .25, zE - .05, .07, .5, .07, AT.woodD, 0x3a2818);
    for (const x of [-w / 2 + .3, w / 2 - .3]) B.box(x, (fy + LY) / 2, zE, .16, LY - fy, .16, AT.woodD, 0x4a3426);                    // posts under the loft edge
    const up = LY + .06; for (let k = 0; k < Math.max(1, Math.floor((w - 2) / 2.2)); k++) FURN.futon(B, -w / 2 + 1.4 + k * 2.2, -d / 2 + 1.4, up);
    FURN.tansu(B, w / 2 - .7, -d / 2 + .6, up); FURN.andon(B, -w / 2 + .6, zE - .8, up); lamp([0, up + 1.6, zc], 3, 7);
  }
  // generic: a hanging lamp or light so interiors are never pitch black
  if (!b.lights.some(l => l.interior)) lamp([0, fy + H - .6, 0], 3, 8);
  return B;
}
// ----------------------------------------------------------- simple props
const PROPGEO = {};
function propGeo(kind) {
  if (PROPGEO[kind]) return PROPGEO[kind];
  const B = new AB(); let shape;
  switch (kind) {
    case 'crate': B.box(0, 0, 0, .8, .8, .8, AT.woodL, 0xa08060, { uv: 1.2 }); B.box(0, 0, .405, .8, .1, .02, AT.woodD, 0x5a3a2a); B.box(0, 0, -.405, .8, .1, .02, AT.woodD, 0x5a3a2a); shape = { type: 'box', hx: .4, hy: .4, hz: .4 }; break;
    case 'barrel': B.cyl(0, 0, 0, .34, .34, .9, 14, AT.woodL, 0xa88a60); B.cyl(0, .25, 0, .35, .35, .06, 14, AT.straw, 0x7a6a40); B.cyl(0, -.25, 0, .35, .35, .06, 14, AT.straw, 0x7a6a40); shape = { type: 'cyl', hh: .45, r: .35 }; break;
    case 'pot': { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(Math.sin(t * Math.PI) * .27 + .06 + (t > .85 ? .04 : 0), t * .62 - .31)); } const g = new THREE.LatheGeometry(pts, 14); B.geo(g, AT.lacquer, 0x6a3a22); g.dispose(); shape = { type: 'cyl', hh: .3, r: .27 }; break; }
    case 'bucket': B.cyl(0, 0, 0, .2, .17, .3, 12, AT.woodL, 0x9a7a52, { open: true }); B.cyl(0, -.14, 0, .17, .17, .02, 12, AT.woodL, 0x8a6a42); shape = { type: 'cyl', hh: .15, r: .2 }; break;
    case 'bottle': B.cyl(0, -.02, 0, .07, .09, .2, 10, AT.lacquer, 0xe8e0d0); B.cyl(0, .12, 0, .025, .04, .1, 8, AT.lacquer, 0xe8e0d0); shape = { type: 'cyl', hh: .12, r: .08 }; break;
    case 'cup': B.cyl(0, 0, 0, .045, .035, .06, 10, AT.lacquer, 0x2a1a10); shape = { type: 'cyl', hh: .03, r: .045 }; break;
    case 'basket': B.cyl(0, 0, 0, .3, .22, .3, 12, AT.bamboo, 0xc8b070, { open: true }); shape = { type: 'cyl', hh: .15, r: .3 }; break;
    case 'lanternProp': B.cyl(0, 0, 0, .2, .2, .45, 10, AT.shoji, 0xffaa60, { emit: 1.5 }); shape = { type: 'cyl', hh: .23, r: .2 }; break;
    default: B.box(0, 0, 0, .5, .5, .5, AT.woodL, 0xffffff); shape = { type: 'box', hx: .25, hy: .25, hz: .25 };
  }
  return (PROPGEO[kind] = { geo: B.geometry(), shape });
}
const PROPMASS = { crate: 300, barrel: 380, pot: 900, bucket: 250, bottle: 600, cup: 700, basket: 120, lanternProp: 200 };
function spawnProp(kind, x, y, z, rot = 0, opts = {}) {
  const pg = propGeo(kind); const m = new THREE.Mesh(pg.geo, ARCH.mat); m.castShadow = true; m.receiveShadow = true;
  const sh = pg.shape; const hy = sh.hy || sh.hh || sh.r;
  m.position.set(x, y + hy + .01, z); m.rotation.y = rot; scene.add(m);
  const breakable = ['pot', 'bottle', 'cup', 'lanternProp'].includes(kind) || kind === 'crate' && opts.breakable !== false;
  const pr = PHYS.addProp(m, sh, { density: PROPMASS[kind] || 400, breakable, kind, hp: kind === 'crate' ? 45 : 8, breakForce: kind === 'crate' ? 9000 : 1200, sound: ['pot', 'bottle', 'cup'].includes(kind) ? 'ceramic' : 'wood' });
  m.userData.prop = pr; pr.mesh.layers.enable(3);
  return pr;
}
