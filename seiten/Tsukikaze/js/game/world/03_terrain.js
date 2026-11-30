// =============================================================================
//  03 TERRAIN: island layout, heightfield (noise + hydraulic erosion), rivers,
//              settlements plateaus, road network (A*), splat maps, LOD meshes
// =============================================================================
const WORLD = 4096, HALF = WORLD / 2, HN = 2049, CELL = WORLD / (HN - 1);   // 2 m grid
const EN = 1025, ECELL = WORLD / (EN - 1);                                  // 4 m erosion grid
const SPN = 2048;                                                            // splat map size
const H2 = new Float32Array(HN * HN);
const SPLAT_A = new Uint8Array(SPN * SPN * 4), SPLAT_B = new Uint8Array(SPN * SPN * 4);
const ROADD = new Uint8Array(SPN * SPN).fill(255);   // distance to road edge in 0.25 m (255 = far)
const OCC = new Uint8Array(SPN * SPN);               // occupancy (buildings/fields/etc.)
const WATERL = new Float32Array(1024 * 1024);        // water level (river/moat/lake), -1e3 = none

// ------------------------------------------------------------------ layout
const LOC = {
  beach: { x: -40, z: 1540, r: 70, name: 'Strand von Shiohama', sub: 'Wo das Meer zurückgibt, was der Sturm nahm', kind: 'poi' },
  shiohama: { x: -430, z: 1440, r: 120, name: 'Shiohama', sub: 'Fischerdorf an der Südküste', kind: 'fishing', h: 3.4 },
  aoyama: { x: -360, z: 900, r: 150, name: 'Aoyama', sub: 'Dorf der Reisbauern', kind: 'village', h: 16 },
  fields: { x: 140, z: 860, r: 250, name: 'Goldene Felder', sub: 'Pampasgras im Abendwind', kind: 'fields' },
  crows: { x: 680, z: 1080, r: 70, name: 'Lager der Roten Krähen', sub: 'Banditenlager', kind: 'camp' },
  takemori: { x: -1120, z: 760, r: 260, name: 'Bambushain Takemori', sub: 'Der flüsternde Wald', kind: 'bamboo' },
  kazeyama: { x: 260, z: 60, r: 55, name: 'Schrein der Winde', sub: 'Gipfel des Kazeyama', kind: 'shrine' },
  umibe: { x: 1470, z: 260, r: 230, name: 'Hafenstadt Umibe', sub: 'Tor zum Festland', kind: 'port', h: 3.6 },
  yumura: { x: 900, z: -150, r: 100, name: 'Yumura', sub: 'Dorf der heißen Quellen', kind: 'onsen' },
  lilytemple: { x: 1240, z: 960, r: 60, name: 'Tempel der Lilie', sub: 'Verlassener Bergtempel', kind: 'temple' },
  swamp: { x: -1380, z: 60, r: 330, name: 'Kagenuma', sub: 'Der Schattensumpf', kind: 'swamp' },
  ashihara: { x: -1290, z: 170, r: 80, name: 'Pfahldorf Ashihara', sub: 'Zuflucht der Ausgestoßenen', kind: 'stilts', h: 1.2 },
  kuroimori: { x: -920, z: -520, r: 360, name: 'Kuroimori', sub: 'Der Schwarze Wald', kind: 'forest' },
  seiryu: { x: -220, z: -560, r: 240, name: 'Burgstadt Seiryū', sub: 'Sitz des Fürsten Hoshino', kind: 'castletown', h: 30 },
  castle: { x: -220, z: -790, r: 115, name: 'Burg Seiryū', sub: 'Die Burg des Blauen Drachen', kind: 'castle', h: 44 },
  ranch: { x: 1060, z: -760, r: 170, name: 'Ōyama-Weiden', sub: 'Pferdezucht der Hochebene', kind: 'ranch', h: 62 },
  mine: { x: -780, z: -1260, r: 90, name: 'Sterneneisen-Mine', sub: 'Wo der Stern fiel', kind: 'mine' },
  kurotetsu: { x: 560, z: -1540, r: 125, name: 'Festung Kurotetsu', sub: 'Sitz des Eisernen Mondes', kind: 'fortress', h: 34 },
};
const SETTLE = ['shiohama', 'aoyama', 'umibe', 'yumura', 'ashihara', 'seiryu', 'castle', 'ranch', 'kurotetsu'];
const RIDGES = [  // polylines with peak heights + widths
  { pts: [[-120, 330, 220], [120, 180, 380], [260, 60, 470], [430, -120, 380], [640, -320, 300], [760, -480, 200]], w: 260 },
  { pts: [[-1180, -1180, 420], [-940, -1280, 560], [-760, -1330, 600], [-430, -1380, 690], [-80, -1320, 760], [220, -1220, 620], [420, -1120, 380]], w: 300 },
  { pts: [[1300, 640, 190], [1240, 900, 240], [1080, 1180, 150]], w: 200 },
  { pts: [[-700, -300, 130], [-560, -160, 170], [-420, 60, 120]], w: 220 },
  { pts: [[1450, -400, 120], [1300, -1000, 180], [1000, -1250, 140]], w: 260 },
];
const RIVERS = [
  { name: 'Aoikawa', pts: [[170, 320], [40, 520], [-110, 700], [-185, 850], [-200, 1010], [-245, 1200], [-250, 1420], [-235, 1720]], w0: 6, w1: 20 },
  { name: 'Seiryūgawa', pts: [[-520, -1120], [-420, -960], [-330, -860], [-480, -620], [-760, -430], [-1040, -230], [-1260, -20], [-1500, 140], [-1980, 220]], w0: 7, w1: 30 },
  { name: 'Higashigawa', pts: [[720, -330], [930, -60], [1130, 120], [1330, 240], [1700, 300]], w0: 6, w1: 20 },
];
const ROAD_LINKS = [['shiohama', 'aoyama'], ['shiohama', 'beach'], ['aoyama', 'fields'], ['fields', 'crows'], ['aoyama', 'takemori'], ['takemori', 'ashihara'], ['aoyama', 'kazeyama'],
  ['fields', 'umibe'], ['umibe', 'yumura'], ['yumura', 'ranch'], ['umibe', 'lilytemple'], ['aoyama', 'seiryu'], ['seiryu', 'castle'], ['seiryu', 'ashihara'], ['seiryu', 'mine'],
  ['seiryu', 'ranch'], ['ranch', 'kurotetsu'], ['seiryu', 'kurotetsu'], ['yumura', 'kazeyama'], ['crows', 'lilytemple']];
const ROADS = [];    // {pts:[[x,z,y]...], w}
const BRIDGES = [];  // {a:[x,z], b:[x,z], y, w}

// ------------------------------------------------------ height primitives
const _dpOut = [0, 0];
function polyPrep(pts) { if (pts._L) return; const L = []; let tot = 0; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); L.push(l); tot += l; } pts._L = L; pts._tot = tot; let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (const q of pts) { mnx = Math.min(mnx, q[0]); mxx = Math.max(mxx, q[0]); mnz = Math.min(mnz, q[1]); mxz = Math.max(mxz, q[1]); } pts._bb = [mnx, mxx, mnz, mxz]; }
function distPoly(x, z, pts) { polyPrep(pts); let best = 1e9, bt = 0, acc = 0; const L = pts._L, tot = pts._tot;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + dx * t - x, ez = az + dz * t - z; const d = ex * ex + ez * ez;
    if (d < best) { best = d; bt = (acc + t * L[i]) / tot; }
    acc += L[i];
  }
  _dpOut[0] = Math.sqrt(best); _dpOut[1] = bt; return _dpOut;
}
function landMask(x, z) {
  // union of ellipses with noisy boundary; >0 land
  const wx = x + fbm(x * .0011 + 3, z * .0011, 3) * 160, wz = z + fbm(x * .0011, z * .0011 - 7, 3) * 160;
  const E = (cx, cz, rx, rz) => 1 - Math.hypot((wx - cx) / rx, (wz - cz) / rz);
  let m = Math.max(E(0, -60, 1640, 1500), E(-260, 1180, 980, 470), E(1250, 40, 680, 950), E(560, -1450, 300, 280), E(-1480, 60, 470, 650), E(-1100, -1000, 600, 420), E(900, 1000, 650, 420));
  m = Math.min(m, -E(1900, 280, 450, 250) + .02);          // Umibe bay
  m = Math.min(m, -E(-30, 1760, 330, 230) + .05);          // beach cove
  m += fbm(x * .004, z * .004, 4) * .05;
  return m;
}
function baseHeight(x, z) {
  const land = landMask(x, z);
  if (land < -.25) return -40;
  const coast = smoothstep(-.06, .12, land);
  // lowland rolling hills
  let h = 3 + coast * (6 + Math.max(0, land) * 48) + fbm(x * .0022, z * .0022, 5) * 14 * coast + fbm(x * .009, z * .009, 3) * 3 * coast;
  // ridges
  for (const R of RIDGES) {
    polyPrep(R.pts); const bb = R.pts._bb, m = R.w * 2.4; if (x < bb[0] - m || x > bb[1] + m || z < bb[2] - m || z > bb[3] + m) continue;
    const dt = distPoly(x, z, R.pts); const d = dt[0], t = dt[1];
    if (d > m) continue;
    const k = Math.min(R.pts.length - 2, Math.floor(t * (R.pts.length - 1))), f = t * (R.pts.length - 1) - k;
    const peak = lerp(R.pts[k][2], R.pts[k + 1][2], f);
    const wx = x + SN3(x * .0025, z * .0025) * 120, wz = z + SN3(x * .0025 + 9, z * .0025) * 120;
    const rg = ridged(wx * .0021, wz * .0021, 5);
    const broad = fbm(x * .0012 + 30, z * .0012, 3);
    const prof = Math.exp(-Math.pow(d / R.w, 2) * 1.35);
    h += peak * prof * (.62 + rg * .42 + broad * .18) * coast;
  }
  // smooth highlands (ranch plateau, castle hill rise)
  h += 45 * Math.exp(-((x - 1060) ** 2 + (z + 760) ** 2) / (2 * 320 * 320)) * coast;
  h += 20 * Math.exp(-((x + 220) ** 2 + (z + 700) ** 2) / (2 * 380 * 380)) * coast;
  // swamp & delta lowland flatten
  const sw = Math.exp(-((x + 1380) ** 2 + (z - 60) ** 2) / (2 * 330 * 330));
  h = lerp(h, .9 + fbm(x * .02, z * .02, 3) * 1.1, sw * .92);
  // seabed
  const sea = smoothstep(.04, -.2, land);
  h = lerp(h, -2 - (1 - smoothstep(-.25, 0, land)) * 30 + SN(x * .01, z * .01) * 1.5, sea);
  return h;
}

// ----------------------------------------------------------------- erosion
function erode(H, N, drops, seed = 5) {
  const r = RNG(seed), inertia = .06, capF = 4, minCap = .01, erodeS = .32, depositS = .3, evap = .018, grav = 4, life = 36, rad = 3;
  const bw = [], bo = []; let ws = 0;
  for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) { const d = Math.hypot(x, y); if (d <= rad) { const w = 1 - d / rad; bo.push([x, y]); bw.push(w); ws += w; } }
  for (let i = 0; i < bw.length; i++) bw[i] /= ws;
  for (let n = 0; n < drops; n++) {
    let px = r() * (N - 2), py = r() * (N - 2);
    { const i0 = (py | 0) * N + (px | 0); if (H[i0] < 2) continue; }
    let dx = 0, dy = 0, sp = 1, w = 1, sed = 0;
    for (let l = 0; l < life; l++) {
      const ix = px | 0, iy = py | 0, u = px - ix, v = py - iy, i = iy * N + ix;
      const h00 = H[i], h10 = H[i + 1], h01 = H[i + N], h11 = H[i + N + 1];
      const gx = (h10 - h00) * (1 - v) + (h11 - h01) * v, gy = (h01 - h00) * (1 - u) + (h11 - h10) * u;
      const hOld = h00 * (1 - u) * (1 - v) + h10 * u * (1 - v) + h01 * (1 - u) * v + h11 * u * v;
      dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia);
      const len = Math.hypot(dx, dy); if (len < 1e-6) { const a = r() * TAU; dx = Math.cos(a); dy = Math.sin(a); } else { dx /= len; dy /= len; }
      px += dx; py += dy;
      if (px < 1 || py < 1 || px > N - 3 || py > N - 3) break;
      const jx = px | 0, jy = py | 0, uu = px - jx, vv = py - jy, j = jy * N + jx;
      const hNew = H[j] * (1 - uu) * (1 - vv) + H[j + 1] * uu * (1 - vv) + H[j + N] * (1 - uu) * vv + H[j + N + 1] * uu * vv;
      const dh = hNew - hOld;
      if (hNew < -1) { // into the sea – deposit and stop
        break;
      }
      const cap = Math.max(-dh * sp * w * capF, minCap);
      if (sed > cap || dh > 0) {
        const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depositS; sed -= dep;
        H[i] += dep * (1 - u) * (1 - v); H[i + 1] += dep * u * (1 - v); H[i + N] += dep * (1 - u) * v; H[i + N + 1] += dep * u * v;
      } else {
        const er = Math.min((cap - sed) * erodeS, -dh);
        for (let k = 0; k < bo.length; k++) { const xx = ix + bo[k][0], yy = iy + bo[k][1]; if (xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const kk = yy * N + xx; const e = er * bw[k]; const d = Math.min(e, Math.max(0, H[kk] + 5) * .5); H[kk] -= d; sed += d; }
      }
      sp = Math.sqrt(Math.max(0, sp * sp + dh * grav)); w *= 1 - evap;
    }
  }
}

// -------------------------------------------------------- generation steps
const DNA = new Float32Array(256 * 256), DNB = new Float32Array(256 * 256);
function buildDetailNoise() { for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const u = i / 256, v = j / 256; DNA[j * 256 + i] = tn(u, v, 16, SN2); DNB[j * 256 + i] = tn(u, v, 48, SN); } }
const dnoise = (gx, gz) => DNA[(gz & 255) * 256 + (gx & 255)];
function idx2(x, z) { const gx = clamp(Math.round((x + HALF) / CELL), 0, HN - 1), gz = clamp(Math.round((z + HALF) / CELL), 0, HN - 1); return gz * HN + gx; }
function hAt(x, z) {
  const gx = clamp((x + HALF) / CELL, 0, HN - 1.001), gz = clamp((z + HALF) / CELL, 0, HN - 1.001);
  const ix = gx | 0, iz = gz | 0, fx = gx - ix, fz = gz - iz, i = iz * HN + ix;
  // match triangle split used by the terrain meshes (diagonal from (0,0) to (1,1))
  const a = H2[i], b = H2[i + 1], c = H2[i + HN], d = H2[i + HN + 1];
  if (fx > fz) return a + (b - a) * fx + (d - b) * fz; else return a + (d - c) * fx + (c - a) * fz;
}
function normalAt(x, z, out = V3()) { const e = 1.5; return out.set(hAt(x - e, z) - hAt(x + e, z), 2 * e, hAt(x, z - e) - hAt(x, z + e)).normalize(); }
function slopeAt(x, z) { return 1 - normalAt(x, z, _v4).y; }
function splatIdx(x, z) { return clamp(Math.floor((z + HALF) / WORLD * SPN), 0, SPN - 1) * SPN + clamp(Math.floor((x + HALF) / WORLD * SPN), 0, SPN - 1); }
function roadDist(x, z) { return ROADD[splatIdx(x, z)] * .25; }
function occAt(x, z) { return OCC[splatIdx(x, z)]; }
function markOcc(x, z, r, v = 1) { const s = WORLD / SPN, n = Math.ceil(r / s); const cx = Math.floor((x + HALF) / s), cz = Math.floor((z + HALF) / s); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { if ((i * i + j * j) * s * s > r * r) continue; const xx = cx + i, zz = cz + j; if (xx < 0 || zz < 0 || xx >= SPN || zz >= SPN) continue; OCC[zz * SPN + xx] = Math.max(OCC[zz * SPN + xx], v); } }
function markOccBox(x, z, hw, hd, rot, v = 1, pad = 1) { const s = WORLD / SPN, R = Math.hypot(hw, hd) + pad, n = Math.ceil(R / s); const cx = Math.floor((x + HALF) / s), cz = Math.floor((z + HALF) / s); const c = Math.cos(rot), sn = Math.sin(rot); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const wx = (cx + i + .5) * s - HALF - x, wz = (cz + j + .5) * s - HALF - z; const lx = wx * c - wz * sn, lz = wx * sn + wz * c; if (Math.abs(lx) > hw + pad || Math.abs(lz) > hd + pad) continue; const xx = cx + i, zz = cz + j; if (xx < 0 || zz < 0 || xx >= SPN || zz >= SPN) continue; OCC[zz * SPN + xx] = Math.max(OCC[zz * SPN + xx], v); } }
function waterLevelAt(x, z) { const gx = clamp(Math.floor((x + HALF) / 4), 0, 1023), gz = clamp(Math.floor((z + HALF) / 4), 0, 1023); const w = WATERL[gz * 1024 + gx]; return w > -999 ? w : 0; }
function waterDepthAt(x, z) { return waterLevelAt(x, z) - hAt(x, z); }
function regionAt(x, z) { let best = null, bd = 1e9; for (const k in LOC) { const L = LOC[k]; const d = Math.hypot(x - L.x, z - L.z) / L.r; if (d < 1 && d < bd) { bd = d; best = k; } } return best; }

// flatten helper on H2 (in place) with smooth falloff
function flattenDisk(cx, cz, r, h, fall = 30, amount = 1, noise = .3) {
  const R = r + fall, g0x = Math.max(0, Math.floor((cx - R + HALF) / CELL)), g1x = Math.min(HN - 1, Math.ceil((cx + R + HALF) / CELL));
  const g0z = Math.max(0, Math.floor((cz - R + HALF) / CELL)), g1z = Math.min(HN - 1, Math.ceil((cz + R + HALF) / CELL));
  for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
    const x = gx * CELL - HALF, z = gz * CELL - HALF; const d = Math.hypot(x - cx, z - cz) + SN(x * .02, z * .02) * fall * .35;
    const t = smoothstep(R, r, d) * amount; if (!(t > 0)) continue; const i = gz * HN + gx;
    H2[i] = lerp(H2[i], h + SN(x * .05, z * .05) * noise, t);
  }
}
// gently sloping sand beach: from hLand (inland) to hSea (offshore) along direction dirA
function beachRamp(cx, cz, dirA, halfW, landLen, seaLen, hLand, hSea) {
  const fx = Math.sin(dirA), fz = Math.cos(dirA), sx = fz, sz = -fx; const R = Math.max(halfW, landLen, seaLen) + 45;
  const g0x = Math.max(0, Math.floor((cx - R + HALF) / CELL)), g1x = Math.min(HN - 1, Math.ceil((cx + R + HALF) / CELL)), g0z = Math.max(0, Math.floor((cz - R + HALF) / CELL)), g1z = Math.min(HN - 1, Math.ceil((cz + R + HALF) / CELL));
  for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
    const x = gx * CELL - HALF, z = gz * CELL - HALF; const u = (x - cx) * fx + (z - cz) * fz, v = (x - cx) * sx + (z - cz) * sz;
    const wv = smoothstep(halfW + 40, halfW, Math.abs(v) + SN(x * .01, z * .01) * 18), wu = smoothstep(-landLen - 35, -landLen, u) * smoothstep(seaLen + 40, seaLen, u); const w = wv * wu; if (w <= 0) continue;
    const t = clamp((u + landLen) / (landLen + seaLen), 0, 1); const target = lerp(hLand, hSea, Math.pow(t, 1.25)) + SN(x * .04, z * .04) * .2 + Math.sin(u * .5 + v * .05) * .04;
    const i = gz * HN + gx; H2[i] = lerp(H2[i], target, w);
  }
}
function flattenBox(cx, cz, hw, hd, rot, h, fall = 6) {
  const c = Math.cos(rot), s = Math.sin(rot), R = Math.hypot(hw, hd) + fall;
  const g0x = Math.max(0, Math.floor((cx - R + HALF) / CELL)), g1x = Math.min(HN - 1, Math.ceil((cx + R + HALF) / CELL)), g0z = Math.max(0, Math.floor((cz - R + HALF) / CELL)), g1z = Math.min(HN - 1, Math.ceil((cz + R + HALF) / CELL));
  for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
    const x = gx * CELL - HALF - cx, z = gz * CELL - HALF - cz; const lx = x * c - z * s, lz = x * s + z * c;
    const dd = Math.max(Math.abs(lx) - hw, Math.abs(lz) - hd, 0); const t = smoothstep(fall, 0, dd); if (!(t > 0)) continue;
    const i = gz * HN + gx; H2[i] = lerp(H2[i], h, t);
  }
}

async function generateTerrain(progress) {
  // ---- 1. base heights on 4 m grid
  const BN = 513, BC = WORLD / (BN - 1); const HB = new Float32Array(BN * BN);
  for (let gz = 0; gz < BN; gz++) {
    for (let gx = 0; gx < BN; gx++) HB[gz * BN + gx] = baseHeight(gx * BC - HALF, gz * BC - HALF);
    if (gz % 64 === 0) { await progress(.02 + gz / BN * .18, 'Berge erheben sich aus dem Meer …'); }
  }
  const HE = new Float32Array(EN * EN);
  for (let gz = 0; gz < EN; gz++) { const fz = gz / 2, iz = Math.min(BN - 2, fz | 0), tz = fz - iz; for (let gx = 0; gx < EN; gx++) { const fx = gx / 2, ix = Math.min(BN - 2, fx | 0), tx = fx - ix, i = iz * BN + ix; const x = gx * ECELL - HALF, z = gz * ECELL - HALF;
    const hb = lerp(lerp(HB[i], HB[i + 1], tx), lerp(HB[i + BN], HB[i + BN + 1], tx), tz);
    HE[gz * EN + gx] = hb + (hb > 30 ? SN2(x * .021, z * .021) * Math.min(1, (hb - 30) / 150) * 7 : 0); } }
  // ---- 2. hydraulic erosion (3 batches)
  const DROPS = 140000;
  for (let b = 0; b < 7; b++) { erode(HE, EN, DROPS / 7, 11 + b); await progress(.2 + b / 7 * .16, 'Regen formt Täler und Schluchten …'); }
  // thermal erosion: limit slopes to a natural talus angle (~36°), softens needles into massive ridges
  { const talus = Math.tan(36 * Math.PI / 180) * ECELL, talusD = talus * Math.SQRT2, NB = [1, -1, EN, -EN, EN + 1, EN - 1, -EN + 1, -EN - 1];
    for (let it = 0; it < 14; it++) { for (let gz = 1; gz < EN - 1; gz++) for (let gx = 1; gx < EN - 1; gx++) { const i = gz * EN + gx; const h = HE[i]; if (h < 25) continue;
      for (let k = 0; k < 8; k++) { const j = i + NB[k]; const lim = k < 4 ? talus : talusD; const d = h - HE[j]; if (d > lim) { const m = (d - lim) * .25; HE[i] -= m; HE[j] += m; } } }
      if (it % 4 === 3) await progress(.36 + it / 14 * .02, 'Regen formt Täler und Schluchten …'); }
    for (let gz = 1; gz < EN - 1; gz++) for (let gx = 1; gx < EN - 1; gx++) { const i = gz * EN + gx; if (HE[i] < 40) continue; HE[i] = HE[i] * .6 + (HE[i - 1] + HE[i + 1] + HE[i - EN] + HE[i + EN]) * .1; } }
  // ---- 3. upsample to 2 m with detail (tileable precomputed detail noise)
  buildDetailNoise();
  for (let gz = 0; gz < HN; gz++) {
    const fz = gz / 2, iz = Math.min(EN - 2, fz | 0), tz = fz - iz;
    for (let gx = 0; gx < HN; gx++) {
      const fx = gx / 2, ix = Math.min(EN - 2, fx | 0), tx = fx - ix, i = iz * EN + ix;
      let h = lerp(lerp(HE[i], HE[i + 1], tx), lerp(HE[i + EN], HE[i + EN + 1], tx), tz);
      const x = gx * CELL - HALF, z = gz * CELL - HALF;
      const rocky = h < 60 ? 0 : h > 260 ? 1 : (h - 60) / 200;
      const dn = DNA[(gz & 255) * 256 + (gx & 255)], dn2 = DNB[((gz * 3) & 255) * 256 + ((gx * 3) & 255)];
      h += dn * (.18 + rocky * .9) + dn2 * (.05 + rocky * .25);
      H2[gz * HN + gx] = h;
    }
    if (gz % 128 === 0) await progress(.36 + gz / HN * .08, 'Feinste Details werden gemeißelt …');
  }
  // ---- 4. settlement plateaus & special features
  WATERL.fill(-1e3);
  for (const k of SETTLE) { const L = LOC[k]; const h = L.h !== undefined ? L.h : Math.max(4, hAt(L.x, L.z)); L.h = h; flattenDisk(L.x, L.z, L.r * .82, h, L.r * .45, 1, .25); }
  // castle hill: raised plateau
  { const C = LOC.castle; flattenDisk(C.x, C.z, 95, C.h, 50, 1, 0); flattenDisk(C.x, C.z, 52, C.h + 10, 18, 1, 0); }
  { const S = LOC.kazeyama; S.h = hAt(S.x, S.z); flattenDisk(S.x, S.z, 38, S.h, 22, 1, .2); }
  { const L = LOC.crows; L.h = hAt(L.x, L.z); flattenDisk(L.x, L.z, 55, L.h, 25, .9, .3); }
  { const L = LOC.lilytemple; L.h = hAt(L.x, L.z); flattenDisk(L.x, L.z, 40, L.h, 20, 1, .2); }
  { const L = LOC.mine; L.h = hAt(L.x, L.z + 60); flattenDisk(L.x, L.z + 60, 60, L.h, 30, 1, .3); }
  { const L = LOC.yumura; L.h = Math.max(8, hAt(L.x, L.z)); flattenDisk(L.x, L.z, 80, L.h, 40, 1, .3); }
  { const B = LOC.beach; beachRamp(B.x, B.z + 20, 0, 100, 55, 120, 3.6, -7); }
  // ---- 5. rivers carve through the final landscape
  for (const R of RIVERS) carveRiver(R);
  await progress(.46, 'Flüsse suchen ihren Weg zum Meer …');
  // castle moat (water level stored)
  { const C = LOC.castle; const lv = LOC.seiryu.h - 3; C.moat = lv; for (let a = 0; a < TAU; a += .008) { const x = C.x + Math.cos(a) * 112, z = C.z + Math.sin(a) * 112; carvePoint(x, z, 7, lv - 4.5, lv); } }
  await progress(.5, 'Dörfer und Burgen bekommen festen Grund …');
  // ---- 6. road network
  buildRoads();
  await progress(.56, 'Straßen werden angelegt …');
  // ---- 7. splat & masks
  await buildSplat(progress);
  await progress(.62, 'Gras, Sand und Fels …');
}
function carvePoint(x, z, w, bed, surface) {
  const R = w + 10, g0x = Math.max(0, Math.floor((x - R + HALF) / CELL)), g1x = Math.min(HN - 1, Math.ceil((x + R + HALF) / CELL)), g0z = Math.max(0, Math.floor((z - R + HALF) / CELL)), g1z = Math.min(HN - 1, Math.ceil((z + R + HALF) / CELL));
  for (let gz = g0z; gz <= g1z; gz++) for (let gx = g0x; gx <= g1x; gx++) {
    const px = gx * CELL - HALF, pz = gz * CELL - HALF, d = Math.hypot(px - x, pz - z);
    if (d > R) continue; const i = gz * HN + gx;
    const prof = d < w ? lerp(bed, surface + .4, Math.pow(d / w, 2.2)) : lerp(surface + .5, H2[i], smoothstep(w, R, d));
    if (prof < H2[i]) H2[i] = prof;
    if (d < w + 1.5) { const wi = clamp(Math.floor((pz + HALF) / 4), 0, 1023) * 1024 + clamp(Math.floor((px + HALF) / 4), 0, 1023); WATERL[wi] = Math.max(WATERL[wi], surface); }
  }
}
function carveRiver(R) {
  // resample path & compute monotonically decreasing surface
  const pts = []; for (let i = 0; i < R.pts.length - 1; i++) { const a = R.pts[i], b = R.pts[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.ceil(L / 3); for (let k = 0; k < n; k++) { const t = k / n; pts.push([lerp(a[0], b[0], t) + SN(a[0] + t * 9, a[1]) * 0, lerp(a[1], b[1], t)]); } }
  pts.push(R.pts[R.pts.length - 1]);
  // meander
  for (let i = 0; i < pts.length; i++) { const p = pts[i]; const m = SN(p[0] * .004, p[1] * .004) * 40 * Math.sin(Math.PI * i / pts.length); const j = Math.min(pts.length - 1, i + 1), k = Math.max(0, i - 1); const dx = pts[j][0] - pts[k][0], dz = pts[j][1] - pts[k][1], l = Math.hypot(dx, dz) || 1; p[0] += -dz / l * m; p[1] += dx / l * m; }
  let surf = 1e9; const surfs = [];
  for (let i = 0; i < pts.length; i++) { const h = hAt(pts[i][0], pts[i][1]); surf = Math.min(surf - .02, h - 1.2); surfs.push(Math.max(surf, .15)); }
  // smooth surface
  for (let it = 0; it < 3; it++) for (let i = 1; i < surfs.length - 1; i++) surfs[i] = Math.min(surfs[i - 1], (surfs[i - 1] + surfs[i] + surfs[i + 1]) / 3);
  R.path = pts; R.surf = surfs; R.width = [];
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1), w = lerp(R.w0, R.w1, t);
    R.width.push(w);
    carvePoint(pts[i][0], pts[i][1], w / 2, surfs[i] - lerp(1.2, 3.2, t), surfs[i]);
  }
}

// ------------------------------------------------------------------- roads
function buildRoads() {
  const G = 256, S = WORLD / G;  // 16 m cells
  const cost = new Float32Array(G * G), hg = new Float32Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = i * S - HALF + S / 2, z = j * S - HALF + S / 2; hg[j * G + i] = hAt(x, z); }
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i, x = i * S - HALF + S / 2, z = j * S - HALF + S / 2;
    let c = 1; const h = hg[k];
    if (h < .6) c += 400; // sea
    if (waterLevelAt(x, z) > h + .3 && h > .6) c += 30; // river: bridge cost
    const sl = Math.max(Math.abs(hg[Math.min(k + 1, G * G - 1)] - h), Math.abs(hg[Math.min(k + G, G * G - 1)] - h)) / S;
    c += sl * sl * 220 + sl * 18;
    if (h > 450) c += 20;
    cost[k] = c;
  }
  const astar = (sx, sz, tx, tz) => {
    const si = clamp(Math.floor((sx + HALF) / S), 0, G - 1), sj = clamp(Math.floor((sz + HALF) / S), 0, G - 1), ti = clamp(Math.floor((tx + HALF) / S), 0, G - 1), tj = clamp(Math.floor((tz + HALF) / S), 0, G - 1);
    const gS = new Float32Array(G * G).fill(1e30), from = new Int32Array(G * G).fill(-1), closed = new Uint8Array(G * G);
    const hf = new Float32Array(G * G * 8), hn = new Int32Array(G * G * 8); let hs = 0;
    const push = (n, f) => { let i = hs++; hf[i] = f; hn[i] = n; while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; const tf = hf[p], tn_ = hn[p]; hf[p] = hf[i]; hn[p] = hn[i]; hf[i] = tf; hn[i] = tn_; i = p; } };
    const pop = () => { const top = hn[0]; hs--; if (hs > 0) { hf[0] = hf[hs]; hn[0] = hn[hs]; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < hs && hf[l] < hf[m]) m = l; if (r < hs && hf[r] < hf[m]) m = r; if (m === i) break; const tf = hf[m], tn_ = hn[m]; hf[m] = hf[i]; hn[m] = hn[i]; hf[i] = tf; hn[i] = tn_; i = m; } } return top; };
    const s = sj * G + si, t = tj * G + ti; gS[s] = 0; push(s, 0);
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    while (hs > 0) {
      const n = pop(); if (n === t) break; if (closed[n]) continue; closed[n] = 1;
      const ni = n % G, nj = (n / G) | 0;
      for (const [di, dj, dl] of NB) {
        const ii = ni + di, jj = nj + dj; if (ii < 0 || jj < 0 || ii >= G || jj >= G) continue; const m = jj * G + ii; if (closed[m]) continue;
        const dh = Math.abs(hg[m] - hg[n]) / (S * dl); const g = gS[n] + dl * (cost[m] + cost[n]) * .5 * (1 + dh * dh * 40) + (ROADMASK[m] ? -.35 * dl : 0);
        if (g < gS[m]) { gS[m] = g; from[m] = n; push(m, g + Math.hypot(ii - ti, jj - tj) * 1.0); }
      }
    }
    const path = []; let c = t; while (c >= 0 && c !== s) { path.push(c); c = from[c]; } path.push(s); path.reverse();
    return path.map(n => [(n % G) * S - HALF + S / 2, ((n / G) | 0) * S - HALF + S / 2]);
  };
  const ROADMASK = new Uint8Array(G * G);
  for (const [a, b] of ROAD_LINKS) {
    const A = LOC[a], Bb = LOC[b];
    let p = astar(A.x, A.z, Bb.x, Bb.z);
    p[0] = [A.x, A.z]; p[p.length - 1] = [Bb.x, Bb.z];
    for (const q of p) ROADMASK[clamp(Math.floor((q[1] + HALF) / S), 0, G - 1) * G + clamp(Math.floor((q[0] + HALF) / S), 0, G - 1)] = 1;
    // chaikin smoothing
    for (let it = 0; it < 3; it++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a2 = p[i], b2 = p[i + 1]; o.push([a2[0] * .75 + b2[0] * .25, a2[1] * .75 + b2[1] * .25], [a2[0] * .25 + b2[0] * .75, a2[1] * .25 + b2[1] * .75]); } o.push(p[p.length - 1]); p = o; }
    // resample 4 m
    const rs = [p[0]]; let acc = 0;
    for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); acc += d; if (acc >= 4) { rs.push(p[i]); acc = 0; } }
    rs.push(p[p.length - 1]);
    const major = ['seiryu', 'umibe', 'aoyama', 'kurotetsu', 'castle'].includes(a) && ['seiryu', 'umibe', 'aoyama', 'kurotetsu', 'fields', 'castle', 'ranch'].includes(b);
    ROADS.push({ pts: rs.map(q => [q[0], q[1], 0]), w: major ? 5.5 : 3.8, from: a, to: b });
  }
  // road heights: smoothed terrain along the path (bridges keep a straight line over water)
  for (const R of ROADS) {
    const n = R.pts.length; const raw = R.pts.map(q => hAt(q[0], q[1]));
    const wl = R.pts.map(q => waterLevelAt(q[0], q[1]));
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -6; k <= 6; k++) { const j = clamp(i + k, 0, n - 1); s += raw[j]; c++; } R.pts[i][2] = Math.max(s / c, wl[i] > raw[i] + .2 ? wl[i] + 1.6 : -1e9); }
    // detect bridges
    let inW = -1;
    for (let i = 0; i < n; i++) {
      const wet = wl[i] > raw[i] + .25 && wl[i] > .2;
      if (wet && inW < 0) inW = Math.max(0, i - 3);
      if (!wet && inW >= 0) { const j = Math.min(n - 1, i + 3); const y = Math.max(R.pts[inW][2], R.pts[j][2], ...wl.slice(inW, j + 1).map(v => v + 1.8)); for (let k = inW; k <= j; k++) R.pts[k][2] = y; BRIDGES.push({ a: [R.pts[inW][0], R.pts[inW][1]], b: [R.pts[j][0], R.pts[j][1]], y, w: R.w + 1.2 }); inW = -1; }
    }
  }
  // flatten terrain along roads + distance field
  const s = WORLD / SPN;
  for (const R of ROADS) {
    for (let i = 0; i < R.pts.length - 1; i++) {
      const [ax, az, ay] = R.pts[i], [bx, bz, by] = R.pts[i + 1];
      const bridge = BRIDGES.some(B => Math.hypot(B.a[0] - ax, B.a[1] - az) + Math.hypot(B.b[0] - ax, B.b[1] - az) < Math.hypot(B.a[0] - B.b[0], B.a[1] - B.b[1]) + 2);
      const ext = R.w / 2 + 8;
      const mnx = Math.min(ax, bx) - ext, mxx = Math.max(ax, bx) + ext, mnz = Math.min(az, bz) - ext, mxz = Math.max(az, bz) + ext;
      // terrain (2 m grid)
      if (!bridge) for (let gz = Math.max(0, Math.floor((mnz + HALF) / CELL)); gz <= Math.min(HN - 1, Math.ceil((mxz + HALF) / CELL)); gz++) for (let gx = Math.max(0, Math.floor((mnx + HALF) / CELL)); gx <= Math.min(HN - 1, Math.ceil((mxx + HALF) / CELL)); gx++) {
        const x = gx * CELL - HALF, z = gz * CELL - HALF, dx = bx - ax, dz = bz - az; const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        const d = Math.hypot(ax + dx * t - x, az + dz * t - z); const y = lerp(ay, by, t) - .12;
        const k = smoothstep(R.w / 2 + 6, R.w / 2 + .5, d); if (k <= 0) continue; const ii = gz * HN + gx;
        H2[ii] = lerp(H2[ii], y, k);
      }
      // distance field (splat grid)
      for (let gz = Math.max(0, Math.floor((mnz + HALF) / s)); gz <= Math.min(SPN - 1, Math.ceil((mxz + HALF) / s)); gz++) for (let gx = Math.max(0, Math.floor((mnx + HALF) / s)); gx <= Math.min(SPN - 1, Math.ceil((mxx + HALF) / s)); gx++) {
        const x = (gx + .5) * s - HALF, z = (gz + .5) * s - HALF, dx = bx - ax, dz = bz - az; const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        const d = Math.max(0, Math.hypot(ax + dx * t - x, az + dz * t - z) - R.w / 2); const q = Math.min(255, Math.round(d * 4)); const ii = gz * SPN + gx; if (q < ROADD[ii]) ROADD[ii] = q;
      }
    }
  }
}

// ------------------------------------------------------------------ splat
function forestDensity(x, z) {
  let f = fbm(x * .0026 + 50, z * .0026 - 20, 4) * .9 + .12;
  const K = LOC.kuroimori; f += Math.exp(-((x - K.x) ** 2 + (z - K.z) ** 2) / (2 * K.r * K.r)) * 1.1;
  const T = LOC.takemori; f += Math.exp(-((x - T.x) ** 2 + (z - T.z) ** 2) / (2 * T.r * T.r)) * .7;
  const F = LOC.fields; f -= Math.exp(-((x - F.x) ** 2 + (z - F.z) ** 2) / (2 * 230 * 230)) * 1.2;
  const R = LOC.ranch; f -= Math.exp(-((x - R.x) ** 2 + (z - R.z) ** 2) / (2 * 260 * 260)) * 1.0;
  return f;
}
const goldness = (x, z) => clamp(Math.exp(-((x - LOC.fields.x) ** 2 + (z - LOC.fields.z) ** 2) / (2 * 260 * 260)) * 1.2 + smoothstep(.2, .55, fbm(x * .0018 - 20, z * .0018 + 9, 3)) * .5, 0, 1);
const FD = new Float32Array(513 * 513), GD = new Float32Array(513 * 513);
function coarse(arr, x, z) { const g = 512 / WORLD, fx = clamp((x + HALF) * g, 0, 511.999), fz = clamp((z + HALF) * g, 0, 511.999), ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, i = iz * 513 + ix; return lerp(lerp(arr[i], arr[i + 1], tx), lerp(arr[i + 513], arr[i + 514], tx), tz); }
const forestAt = (x, z) => coarse(FD, x, z), goldAt = (x, z) => coarse(GD, x, z);
async function buildSplat(progress) {
  const s = WORLD / SPN;
  for (let j = 0; j <= 512; j++) for (let i = 0; i <= 512; i++) { const x = i * WORLD / 512 - HALF, z = j * WORLD / 512 - HALF; FD[j * 513 + i] = forestDensity(x, z); GD[j * 513 + i] = goldness(x, z); }
  const bbs = SETTLE.map(k => { const L = LOC[k]; return [L.x - L.r, L.x + L.r, L.z - L.r, L.z + L.r, L, k === 'castle' || k === 'kurotetsu' ? .5 : .22, k === 'castle' ? .9 : k === 'seiryu' ? .35 : k === 'umibe' ? .3 : 0]; });
  const SW = LOC.swamp, A = LOC.aoyama, KZ = LOC.kazeyama;
  for (let gz = 0; gz < SPN; gz++) {
    if (gz % 256 === 0 && progress) await progress(.56 + gz / SPN * .06, 'Gras, Sand und Fels …');
    const z = (gz + .5) * s - HALF; const hz = Math.min(gz, HN - 2);
    for (let gx = 0; gx < SPN; gx++) {
      const x = (gx + .5) * s - HALF, i = gz * SPN + gx, o = i * 4;
      const hi = hz * HN + Math.min(gx, HN - 2);
      const h = H2[hi], ddx = H2[hi + 1] - h, ddz = H2[hi + HN] - h; const ny = 2 / Math.sqrt(ddx * ddx + ddz * ddz + 4); const slope = 1 - ny;
      const rd = ROADD[i] * .25; const wli = WATERL[(gz >> 1) * 1024 + (gx >> 1)]; const wl = wli > -999 ? wli : 0;
      const nz = DNA[(gz & 255) * 256 + (gx & 255)], nzL = DNA[((gz >> 3) & 255) * 256 + ((gx >> 3) & 255)], nzF = DNB[((gz >> 4) & 255) * 256 + ((gx >> 4) & 255)];
      let road = smoothstep(1.6, -.4, rd + nz * .6);
      let sand = wl <= .01 ? smoothstep(2.6, 1.0, h + nz * .7) : smoothstep(2.2, .3, h - wl + nz * .5) * .8;
      let field = 0, forest = clamp((forestAt(x, z) - .05) * 1.6, 0, 1) * (1 - smoothstep(.25, .5, slope));
      let mud = 0, stone = 0, gold = goldAt(x, z), grass = 1;
      const dsx = x - SW.x, dsz = z - SW.z; const sw2 = (dsx * dsx + dsz * dsz) / (SW.r * SW.r);
      if (sw2 < 1.44) { const sw = Math.sqrt(sw2); mud = smoothstep(1.2, .5, sw) * smoothstep(-.3, .5, nzF + .3); }
      for (const b of bbs) { if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; const L = b[4]; const d = Math.hypot(x - L.x, z - L.z) / L.r; if (d < 1) { road = Math.max(road, smoothstep(.7, .3, d + nz * .12) * b[5]); if (b[6] && d < .8) stone = Math.max(stone, smoothstep(.75, .4, d + nz * .08) * b[6]); } }
      { const dk = Math.abs(x - KZ.x) < 40 && Math.abs(z - KZ.z) < 40 ? Math.hypot(x - KZ.x, z - KZ.z) : 99; stone = Math.max(stone, smoothstep(34, 22, dk + nz * 3) * .9); }
      // farmland is painted later where paddies are actually built
      grass = (1 - road) * (1 - sand) * (1 - smoothstep(.3, .55, slope)) * smoothstep(-.4, .8, h) * (1 - mud * .6) * (1 - stone) * (1 - field * .9) * (wl > h - .2 ? 0 : 1);
      grass *= smoothstep(-.5, -.05, nzL + gold * .5 + .2);
      grass *= 1 - forest * .55;
      SPLAT_A[o] = road * 255; SPLAT_A[o + 1] = sand * 255; SPLAT_A[o + 2] = field * 255; SPLAT_A[o + 3] = forest * 255;
      SPLAT_B[o] = mud * 255; SPLAT_B[o + 1] = stone * 255; SPLAT_B[o + 2] = gold * 255; SPLAT_B[o + 3] = clamp(grass, 0, 1) * 255;
      if (field > .3 && OCC[i] < 2) OCC[i] = 2;
    }
  }
}
function grassAt(x, z) { return SPLAT_B[splatIdx(x, z) * 4 + 3] / 255; }

// -------------------------------------------------------------- textures
const TT = {};
function buildTerrainTextures() {
  const S = SETTINGS.preset === 'low' ? 256 : 512, L = 9; // layers: 0 grass 1 forest 2 dirt 3 sand 4 rock 5 snow 6 mud 7 stone 8 field
  const col = new Uint8Array(S * S * 4 * L), nrm = new Uint8Array(S * S * 4 * L);
  const heightL = new Float32Array(S * S);
  const gen = (l, fn) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S; const r = fn(u, v, x, y); const i = (l * S * S + y * S + x) * 4; col[i] = r[0]; col[i + 1] = r[1]; col[i + 2] = r[2]; col[i + 3] = r[3]; heightL[y * S + x] = r[4]; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const hx = heightL[y * S + ((x + 1) % S)] - heightL[y * S + ((x - 1 + S) % S)], hy = heightL[((y + 1) % S) * S + x] - heightL[((y - 1 + S) % S) * S + x];
      const k = 2.2, nx = -hx * k, ny = hy * k, nl = Math.hypot(nx, ny, 1); const i = (l * S * S + y * S + x) * 4;
      nrm[i] = (nx / nl * .5 + .5) * 255; nrm[i + 1] = (ny / nl * .5 + .5) * 255; nrm[i + 2] = (1 / nl * .5 + .5) * 255; nrm[i + 3] = clamp(heightL[y * S + x] * 255, 0, 255);
    }
  };
  gen(0, (u, v) => { const n = tn(u, v, 8) * .5 + tn(u, v, 24) * .3 + tn(u, v, 64) * .2; const b = tn(u, v, 120) * .5 + .5; const dry = smoothstep(.1, .5, tn(u, v, 5)); const h = clamp(.5 + n * .4 + b * .2, 0, 1); return [78 + n * 26 + b * 16 + dry * 34, 86 + n * 28 + b * 16 + dry * 12, 40 + n * 12 + dry * 4, 235, h]; });
  gen(1, (u, v) => { const n = tn(u, v, 6) * .5 + tn(u, v, 20) * .3 + tn(u, v, 70) * .2; const leaf = Math.max(0, tn(u, v, 45)) ; const h = clamp(.45 + n * .4 + leaf * .4, 0, 1); return [72 + n * 28 + leaf * 50, 58 + n * 20 + leaf * 18, 36 + n * 12, 240, h]; });
  gen(2, (u, v) => { const n = tn(u, v, 7) * .5 + tn(u, v, 30) * .3 + tn(u, v, 90) * .2; const peb = Math.pow(Math.max(0, tn(u, v, 55)), 3) * 3; const h = clamp(.4 + n * .3 + peb * .5, 0, 1); return [118 + n * 30 + peb * 30, 96 + n * 24 + peb * 26, 70 + n * 18 + peb * 20, 230, h]; });
  gen(3, (u, v) => { const n = tn(u, v, 9) * .4 + tn(u, v, 60) * .3 + tn(u, v, 160) * .3; const rip = Math.sin((u * 2 + tn(u, v, 3) * .25) * 70) * .5 + .5; const h = clamp(.5 + n * .3 + rip * .15, 0, 1); return [206 + n * 20 + rip * 8, 186 + n * 18 + rip * 6, 146 + n * 16, 200, h]; });
  gen(4, (u, v) => { const n = tn(u, v, 4) * .45 + tn(u, v, 14) * .3 + tn(u, v, 48) * .25; const cr = Math.abs(tn(u, v, 10)) < .05 ? -.4 : 0; const str = tn(u * 3, v * .5, 6) * .2; const h = clamp(.55 + n * .45 + cr + str, 0, 1); return [116 + n * 50 + cr * 60 + str * 30, 112 + n * 46 + cr * 60 + str * 28, 106 + n * 42 + cr * 60 + str * 24, 200, h]; });
  gen(5, (u, v) => { const n = tn(u, v, 6) * .5 + tn(u, v, 40) * .5; const h = clamp(.6 + n * .25, 0, 1); return [232 + n * 14, 236 + n * 12, 245 + n * 8, 90, h]; });
  gen(6, (u, v) => { const n = tn(u, v, 6) * .5 + tn(u, v, 25) * .3 + tn(u, v, 80) * .2; const puddle = smoothstep(.15, .3, tn(u, v, 3)); const h = clamp(.45 + n * .3 - puddle * .3, 0, 1); return [64 + n * 20 - puddle * 20, 56 + n * 16 - puddle * 16, 40 + n * 12 - puddle * 8, 120 - puddle * 100, h]; });
  gen(7, (u, v, x, y) => { // cobblestone
    const cs = 32; const cx = Math.floor(x / cs), cy = Math.floor(y / cs); let best = 1e9, sec = 1e9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const gx = cx + i, gy = cy + j; const px = (gx + .2 + hash2(gx & 15, gy & 15) * .6) * cs, py = (gy + .2 + hash2((gy & 15) + 7, (gx & 15) + 3) * .6) * cs; const d = Math.hypot(x - px, y - py); if (d < best) { sec = best; best = d; id = hash2(gx & 15, gy & 15); } else if (d < sec) sec = d; }
    const edge = smoothstep(0, 5, sec - best); const n = tn(u, v, 30) * .5; const h = clamp(edge * .8 + n * .2, 0, 1); const c = 120 + id * 40 + n * 30;
    return [c * edge + 60 * (1 - edge), c * .97 * edge + 56 * (1 - edge), c * .92 * edge + 50 * (1 - edge), 190, h]; });
  gen(8, (u, v) => { const n = tn(u, v, 8) * .5 + tn(u, v, 40) * .5; const row = Math.sin(v * TAU * 24) * .5 + .5; const h = clamp(.4 + row * .4 + n * .2, 0, 1); return [96 + n * 22 + row * 18, 74 + n * 18 + row * 12, 50 + n * 12, 220, h]; });
  const mk = (data, srgbSpace) => { const t = new THREE.DataArrayTexture(data, S, S, L); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); if (srgbSpace) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  TT.albedo = mk(col, true); TT.normal = mk(nrm, false);
  const sp = (arr) => { const t = new THREE.DataTexture(arr, SPN, SPN, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  TT.splatA = sp(SPLAT_A); TT.splatB = sp(SPLAT_B);
  TT.height = new THREE.DataTexture(H2, HN, HN, THREE.RedFormat, THREE.FloatType); TT.height.minFilter = TT.height.magFilter = THREE.NearestFilter; TT.height.needsUpdate = true;
  // macro variation
  const mv = noiseCanvas(256, (u, v) => clamp(128 + (tn(u, v, 3) * .6 + tn(u, v, 9) * .4) * 150, 0, 255)); TT.macro = texFrom(mv, 1, false); TT.macro.colorSpace = THREE.NoColorSpace;
}
const TER_GLSL = `
uniform sampler2D uHeight; uniform float uHN;
float terH(vec2 wp){ vec2 g = clamp((wp + 2048.0) / 4096.0 * (uHN - 1.0), vec2(0.), vec2(uHN - 1.001)); ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
  float a = texelFetch(uHeight, i, 0).r, b = texelFetch(uHeight, i + ivec2(1,0), 0).r, c = texelFetch(uHeight, i + ivec2(0,1), 0).r, d = texelFetch(uHeight, i + ivec2(1,1), 0).r;
  return f.x > f.y ? a + (b - a) * f.x + (d - b) * f.y : a + (d - c) * f.x + (c - a) * f.y; }
`;

// ------------------------------------------------------------ terrain mesh
const TERRAIN = { nodes: new Map(), mat: null, group: new THREE.Group(), buildQueue: [], visible: [], built: 0 };
const CAUST_U = { value: 0 };
function buildTerrainMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, metalness: 0, envMapIntensity: .55 });
  tkPatch(m, { snow: false, key: 'terrain', extra: s => {
    // sunlight caustics dancing on the sea floor (only from 'high' water quality upward, cheap analytic pattern)
    s.uniforms.uCaust = CAUST_U; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uCaust;\nvoid main() {').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uCaust > 0.01 && vWPos.y < -.3) { float dd = -vWPos.y; vec2 cp = vWPos.xz * .55; float tt = uTime * .8;
        float c1 = sin(cp.x * 1.3 + sin(cp.y * 1.7 + tt)) * sin(cp.y * 1.1 + sin(cp.x * 1.9 - tt * 1.2)); float c2 = sin((cp.x + cp.y) * 2.1 + tt * 1.6) * sin((cp.x - cp.y) * 1.7 - tt);
        float cs = pow(abs(c1 * c2), 2.5) * 3.0; totalEmissiveRadiance += vec3(.55, .8, .85) * cs * uCaust * smoothstep(.3, 1.5, dd) * (1. - smoothstep(6., 16., dd)) * (1. - uNight) * diffuseColor.rgb; }`);
    Object.assign(s.uniforms, { tAlb: { value: TT.albedo }, tNrm: { value: TT.normal }, tSA: { value: TT.splatA }, tSB: { value: TT.splatB }, tMacro: { value: TT.macro }, uHeight: { value: TT.height }, uHN: { value: HN } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTN;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvTN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray tAlb, tNrm; uniform sampler2D tSA, tSB, tMacro; varying vec3 vTN;
      ${TER_GLSL}
      vec4 triA(float layer, vec3 p, vec3 n, float sc){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; return texture(tAlb, vec3(p.zy * sc, layer)) * w.x + texture(tAlb, vec3(p.xz * sc, layer)) * w.y + texture(tAlb, vec3(p.xy * sc, layer)) * w.z; }
      vec4 triN(float layer, vec3 p, vec3 n, float sc){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; return texture(tNrm, vec3(p.zy * sc, layer)) * w.x + texture(tNrm, vec3(p.xz * sc, layer)) * w.y + texture(tNrm, vec3(p.xy * sc, layer)) * w.z; }
      float tRough = .9; vec3 tNormalW = vec3(0.,1.,0.);`)
      .replace('#include <map_fragment>', `
      {
        vec2 suv = (vWPos.xz + 2048.0) / 4096.0;
        vec4 sa = texture2D(tSA, suv), sb = texture2D(tSB, suv);
        // detail normal from height texture (crisp at any LOD)
        float e = 1.0; float hl = terH(vWPos.xz - vec2(e,0.)), hr = terH(vWPos.xz + vec2(e,0.)), hd = terH(vWPos.xz - vec2(0.,e)), hu = terH(vWPos.xz + vec2(0.,e));
        vec3 N = normalize(vec3(hl - hr, 2.0 * e, hd - hu));
        float dcam = length(vWPos - cameraPosition);
        N = normalize(mix(N, normalize(vTN), smoothstep(400.0, 1600.0, dcam) * .5));
        float slope = 1.0 - N.y;
        float macro = texture2D(tMacro, vWPos.xz * .0011).r; float macro2 = texture2D(tMacro, vWPos.xz * .0067).r;
        float sc = .24;
        vec2 uv = vWPos.xz * sc;
        // layer weights
        float wRock = smoothstep(.28, .5, slope + (macro - .5) * .18);
        float wSnow = smoothstep(uSnow - 30.0, uSnow + 60.0, vWPos.y + (macro - .5) * 70.0) * (1.0 - smoothstep(.45, .7, slope));
        float wSand = sa.g, wRoad = sa.r, wField = sa.b, wForest = sa.a, wMud = sb.r, wStone = sb.g;
        float wGrass = 1.0;
        vec4 hGrass = texture(tNrm, vec3(uv, 0.)), hForest = texture(tNrm, vec3(uv, 1.)), hDirt = texture(tNrm, vec3(uv, 2.)), hSand = texture(tNrm, vec3(uv * .7, 3.)), hMud = texture(tNrm, vec3(uv, 6.)), hStone = texture(tNrm, vec3(uv * .6, 7.)), hField = texture(tNrm, vec3(uv * .5, 8.));
        // height-based blending
        float acc[9]; acc[0] = wGrass * .5 + hGrass.a * .3; acc[1] = wForest * 1.2 + hForest.a * .3 - .3; acc[2] = wRoad * 1.3 + hDirt.a * .3 - .2; acc[3] = wSand * 1.4 + hSand.a * .2 - .2;
        acc[4] = -10.0; acc[5] = -10.0; acc[6] = wMud * 1.3 + hMud.a * .3 - .2; acc[7] = wStone * 1.4 + hStone.a * .4 - .25; acc[8] = wField * 1.3 + hField.a * .3 - .2;
        float mx = -1.0; for (int i = 0; i < 9; i++) mx = max(mx, acc[i]);
        float ws[9]; float tw = 0.0; for (int i = 0; i < 9; i++) { ws[i] = max(acc[i] - mx + .18, 0.0); tw += ws[i]; }
        vec3 alb = vec3(0.); vec3 nt = vec3(0.); float rough = 0.0;
        vec2 uvs[9]; uvs[0] = uv; uvs[1] = uv; uvs[2] = uv; uvs[3] = uv * .7; uvs[4] = uv; uvs[5] = uv; uvs[6] = uv; uvs[7] = uv * .6; uvs[8] = uv * .5;
        for (int i = 0; i < 9; i++) { if (ws[i] <= 0.0) continue; float w = ws[i] / tw; vec4 a = texture(tAlb, vec3(uvs[i], float(i))); vec4 n = texture(tNrm, vec3(uvs[i], float(i))); alb += a.rgb * w; nt += (n.rgb * 2. - 1.) * w; rough += a.a / 255.0 * 255.0 * w; }
        // golden pampas tint & grass variation
        alb = mix(alb, alb * vec3(1.55, 1.18, .62), sb.b * ws[0] / tw * .85);
        alb *= mix(.82, 1.14, macro) * mix(.92, 1.06, macro2);
        // rock (triplanar) + snow
        if (wRock > .01) { vec4 ra = triA(4., vWPos, N, .12); vec4 rn = triN(4., vWPos, N, .12); float k = smoothstep(.0, .6, wRock + (rn.a - .5) * .5); alb = mix(alb, ra.rgb * mix(.85, 1.1, macro), k); nt = mix(nt, rn.rgb * 2. - 1., k); rough = mix(rough, .82, k); }
        if (wSnow > .01) { vec4 sn = texture(tAlb, vec3(uv * .8, 5.)); float k = smoothstep(.0, .5, wSnow); alb = mix(alb, sn.rgb, k); rough = mix(rough, .55, k); nt = mix(nt, vec3(0.,0.,1.), k * .6); }
        // wet shoreline
        float shore = smoothstep(1.2, 0.0, vWPos.y) * (1.0 - wSnow); alb *= 1.0 - shore * .35; rough = mix(rough, .25, shore);
        diffuseColor.rgb *= alb;
        tRough = clamp(rough, .2, 1.0);
        // perturb normal with tangent-space detail (world-aligned)
        vec3 T = normalize(vec3(1.,0.,0.) - N * N.x), B = normalize(cross(N, T));
        float dk = 1.0 - smoothstep(60.0, 260.0, dcam) * .7;
        tNormalW = normalize(N + (T * nt.x + B * -nt.y) * .55 * dk);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(tNormalW, 0.)).xyz);');
  } });
  TERRAIN.mat = m;
  TERRAIN.group.name = 'terrain'; scene.add(TERRAIN.group);
}
const NODE_SEG = 32, LEAF = 64, LEVELS = 6; // root 4096 -> leaf 64
function nodeKey(l, i, j) { return l * 1e6 + j * 1000 + i; }
function buildNodeMesh(l, i, j) {
  const size = WORLD / (1 << l), x0 = -HALF + i * size, z0 = -HALF + j * size, n = NODE_SEG, step = size / n;
  const vcount = (n + 1) * (n + 1) + 4 * (n + 1);
  const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3);
  const gstep = step / CELL; // grid cells per vertex
  const H = (gx, gz) => H2[clamp(Math.round(gz), 0, HN - 1) * HN + clamp(Math.round(gx), 0, HN - 1)];
  let k = 0; let ymin = 1e9, ymax = -1e9;
  const gx0 = (x0 + HALF) / CELL, gz0 = (z0 + HALF) / CELL;
  for (let zz = 0; zz <= n; zz++) for (let xx = 0; xx <= n; xx++) {
    const gx = gx0 + xx * gstep, gz = gz0 + zz * gstep, h = H(gx, gz);
    pos[k * 3] = x0 + xx * step; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z0 + zz * step;
    const e = Math.max(1, gstep); const nx = H(gx - e, gz) - H(gx + e, gz), nz = H(gx, gz - e) - H(gx, gz + e), ny = 2 * e * CELL; const L = Math.hypot(nx, ny, nz);
    nor[k * 3] = nx / L; nor[k * 3 + 1] = ny / L; nor[k * 3 + 2] = nz / L;
    ymin = Math.min(ymin, h); ymax = Math.max(ymax, h); k++;
  }
  const idx = [];
  for (let zz = 0; zz < n; zz++) for (let xx = 0; xx < n; xx++) { const a = zz * (n + 1) + xx, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, d, a, d, b); }
  // skirts
  const skirt = 1.5 + size * .012;
