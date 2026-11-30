// =============================================================================
//  06b SETTLEMENTS: layouts along roads, castle, fortress, harbour & ships,
//                   shrines, bridges, camps, paddies; streaming of interiors,
//                   doors and indoor detection
// =============================================================================
const SITES = { list: [], byKey: {}, extraB: new AB(), torii: [], ships: [], paddies: [], banners: [], campfires: [], tents: [], spots: {} };
const BGRID = new Map(); // building spatial hash (64 m)
function bgKey(x, z) { return Math.floor(x / 64) * 10000 + Math.floor(z / 64); }
function nearbyBuildings(x, z, r = 64) { const out = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = BGRID.get(bgKey(x + i * 64, z + j * 64)); if (l) for (const b of l) if (Math.hypot(b.x - x, b.z - z) < r + Math.max(b.w, b.d)) out.push(b); } return out; }
function footprintOK(x, z, w, d, rot, maxDh = 2.8, pad = 1.5) {
  const c = Math.cos(rot), s = Math.sin(rot); let mn = 1e9, mx = -1e9;
  for (let i = -1; i <= 1; i += .5) for (let k = -1; k <= 1; k += .5) {
    const lx = i * (w / 2 + pad), lz = k * (d / 2 + pad); const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
    const h = hAt(px, pz); mn = Math.min(mn, h); mx = Math.max(mx, h);
    if (occAt(px, pz) >= 3) return false; if (roadDist(px, pz) < .6) return false; if (waterLevelAt(px, pz) > h - .3 && waterLevelAt(px, pz) > .05) return false; if (h < 1.0) return false;
  }
  return mx - mn < maxDh;
}
function roadPointsNear(cx, cz, r) { const out = []; for (const R of ROADS) for (let i = 1; i < R.pts.length - 1; i += 2) { const p = R.pts[i]; if (Math.hypot(p[0] - cx, p[1] - cz) < r) { const a = R.pts[i - 1], b = R.pts[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; out.push({ x: p[0], z: p[1], tx: dx / l, tz: dz / l, w: R.w }); } } return out; }
function placeAlongRoads(key, plan, opts = {}) {
  const L = LOC[key]; const pts = roadPointsNear(L.x, L.z, L.r * (opts.rmul || .95)); const R = RNG(key.length * 97 + 5);
  // shuffle by distance to centre so important buildings land near the middle
  pts.sort((a, b) => Math.hypot(a.x - L.x, a.z - L.z) - Math.hypot(b.x - L.x, b.z - L.z));
  const out = []; let pi = 0;
  for (const type of plan) {
    let placed = false;
    for (let tries = 0; tries < pts.length * 2 && !placed; tries++) {
      const p = pts[(pi + tries) % pts.length]; if (!p) break; const side = R() < .5 ? 1 : -1; const T = BTYPES[type];
      const w = R.range(T.w[0], T.w[1]), d = R.range(T.d[0], T.d[1]);
      const nx = -p.tz * side, nz = p.tx * side; const dist = p.w / 2 + d / 2 + R.range(1.6, 3.5);
      const along = R.range(-4, 4); const x = p.x + nx * dist + p.tx * along, z = p.z + nz * dist + p.tz * along;
      const rot = Math.atan2(-nx, -nz);
      if (!footprintOK(x, z, w, d, rot)) continue;
      if (nearbyBuildings(x, z, 30).some(b => Math.hypot(b.x - x, b.z - z) < (Math.max(b.w, b.d) + Math.max(w, d)) * .6 + 1.5)) continue;
      const b = makeBuilding(type, x, z, rot, { w, d, settle: key }); addToGrid(b); out.push(b); placed = true; pi = (pi + tries + 1) % Math.max(1, pts.length);
    }
    if (!placed) { // fallback: ring placement
      for (let tries = 0; tries < 40 && !placed; tries++) { const a = R() * TAU, r = R.range(.25, .85) * L.r; const x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; const T = BTYPES[type]; const w = R.range(T.w[0], T.w[1]), d = R.range(T.d[0], T.d[1]); const rot = Math.atan2(L.x - x, L.z - z);
        if (!footprintOK(x, z, w, d, rot) || nearbyBuildings(x, z, 30).some(b => Math.hypot(b.x - x, b.z - z) < (Math.max(b.w, b.d) + Math.max(w, d)) * .6 + 1.5)) continue;
        const b = makeBuilding(type, x, z, rot, { w, d, settle: key }); addToGrid(b); out.push(b); placed = true; }
    }
  }
  return out;
}
function addToGrid(b) { const k = bgKey(b.x, b.z); if (!BGRID.has(k)) BGRID.set(k, []); BGRID.get(k).push(b); }
function paintSplat(x, z, r, ch, v, arr = SPLAT_A) { const s = WORLD / SPN, n = Math.ceil(r / s); const cx = Math.floor((x + HALF) / s), cz = Math.floor((z + HALF) / s); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * s; if (d > r) continue; const xx = cx + i, zz = cz + j; if (xx < 0 || zz < 0 || xx >= SPN || zz >= SPN) continue; const o = (zz * SPN + xx) * 4; arr[o + ch] = Math.max(arr[o + ch], v * 255 * smoothstep(r, r * .6, d)); if (arr === SPLAT_A && ch === 0) SPLAT_B[o + 3] = Math.min(SPLAT_B[o + 3], 255 * (1 - v)); } }
// --------------------------------------------------------- special pieces
function torii(B, x, z, rot, s = 1, col = 0xc02a14) {
  const y = hAt(x, z); B.at(x, y, z, rot); const W = 5.4 * s, H = 4.8 * s;
  for (const sx of [-1, 1]) { B.cyl(sx * W * .39, H / 2, 0, .2 * s, .26 * s, H, 12, AT.lacquer, col); B.cyl(sx * W * .39, .25 * s, 0, .3 * s, .3 * s, .5 * s, 12, AT.lacquer, 0x111111); }
  B.box(0, H + .3 * s, 0, W * 1.28, .32 * s, .5 * s, AT.lacquer, 0x111111); B.box(0, H + .02 * s, 0, W * 1.15, .3 * s, .42 * s, AT.lacquer, col); B.box(0, H * .78, 0, W * .95, .26 * s, .26 * s, AT.lacquer, col); B.box(0, H * .88, 0, .25 * s, H * .2, .2 * s, AT.lacquer, col);
  for (const sx of [-1, 1]) B.col(sx * W * .39, H / 2, 0, .28 * s, H / 2, .28 * s);
  SITES.torii.push([x, z]);
}
function stoneLanternAt(B, x, z) { const y = hAt(x, z); B.at(x, y, z, 0); const p = FURN.stoneLantern(B, 0, 0, 0); B.col(0, 1, 0, .4, 1, .4); return B.toWorld(p[0], p[1], p[2]); }
function pagoda(B, x, z, rot, levels = 5, col = 0xb8321e) {
  const y = hAt(x, z) + .1; B.at(x, y, z, rot); B.box(0, .4, 0, 8, 1.2, 8, AT.cobble, 0x8a8680); let yy = 1.0; const sizes = [5.6, 4.8, 4.1, 3.5, 3.0].slice(0, levels);
  sizes.forEach((sz, i) => { const h = i ? 1.7 : 2.8; B.box(0, yy + h / 2, 0, sz, h, sz, i ? AT.lacquer : AT.plaster, i ? col : 0xece4d2); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box(a * sz / 2, yy + h / 2, b * sz / 2, .26, h, .26, AT.lacquer, col);
    B.box(0, yy + h + .12, 0, sz + .6, .3, sz + .6, AT.woodD, 0x3a2416); const g = hipRoofGeo(sz, sz, sz * .26, 1.5, .9, 12, 6); B.geo(g, AT.kawara, 0xb8c0cc, _m1.makeTranslation(0, yy + h + .25, 0)); g.dispose(); yy += h + sz * .26 * .62; });
  B.cyl(0, yy + 2.6, 0, .12, .16, 5.2, 8, AT.metal, 0xd8a840); for (let i = 0; i < 7; i++) B.cyl(0, yy + 1 + i * .46, 0, .3, .3, .06, 12, AT.metal, 0xd8a840);
  B.col(0, 4, 0, 3, 4, 3);
}
function fenceLine(B, ax, az, bx, bz, h = 1.2, tile = AT.woodD, col = 0x6a4a32, colliders = true) {
  const L = Math.hypot(bx - ax, bz - az); const n = Math.max(1, Math.round(L / 2.2)); const rot = Math.atan2(bx - ax, bz - az);
  for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t); const y = hAt(x, z); B.at(x, y, z, rot); B.box(0, h / 2, 0, .14, h, .14, tile, col); }
  for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t), y = hAt(x, z); B.at(x, y, z, rot); B.box(0, h * .75, 0, .07, .08, L / n, AT.woodL, col); B.box(0, h * .35, 0, .07, .08, L / n, AT.woodL, col); if (colliders) B.col(0, h / 2, 0, .1, h / 2, L / n / 2); }
}
function palisade(B, cx, cz, r, h, gapA, gapW, y0 = null) {
  const n = Math.floor(TAU * r / .62); const logs = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU; if (Math.abs(angDiff(a, gapA)) < gapW) continue; const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; const y = (y0 ?? hAt(x, z)) - .3; const hh = h + (hash2(i, 3) - .5) * .8; B.at(x, y, z, 0); B.cyl(0, hh / 2, 0, .3, .34, hh, 7, AT.log, 0x8a7a6a); B.cyl(0, hh + .18, 0, .02, .3, .36, 7, AT.log, 0x8a7a6a); }
  const m = Math.floor(TAU * r / 3); for (let i = 0; i < m; i++) { const a = (i + .5) / m * TAU; if (Math.abs(angDiff(a, gapA)) < gapW + .03) continue; const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; B.at(x, (y0 ?? hAt(x, z)), z, -a); B.col(0, h / 2, 0, .45, h / 2 + .5, 1.6); }
}
function watchtower(B, x, z, rot, H = 7, y = null) {
  const gy = y ?? hAt(x, z); B.at(x, gy, z, rot);
  for (const a of [-1, 1]) for (const b of [-1, 1]) B.cyl(a * 1.4, (H + 2.4) / 2, b * 1.4, .15, .2, H + 2.4, 7, AT.log, 0x6a5040);
  for (let k = 1; k < 3; k++) { B.box(0, k * 2.4, 1.4, 3, .12, .12, AT.woodL, 0x8a6a48, { rz: .7 }); B.box(0, k * 2.4, -1.4, 3, .12, .12, AT.woodL, 0x8a6a48, { rz: -.7 }); }
  B.box(0, H, 0, 3.6, .2, 3.6, AT.boards, 0x8a6a48); for (const s of [-1, 1]) { B.box(0, H + .55, s * 1.75, 3.6, .9, .1, AT.woodL, 0x8a6a48); B.box(s * 1.75, H + .55, 0, .1, .9, 3.6, AT.woodL, 0x8a6a48); }
  const g = hipRoofGeo(3.2, 3.2, 1.1, .7, .3, 8, 4); B.geo(g, AT.thatch, 0xcab896, _m1.makeTranslation(0, H + 2.4, 0)); g.dispose();
  B.col(0, H / 2, 0, 1.6, H / 2, 1.6); B.col(0, H, 0, 1.8, .1, 1.8, 'floor');
  return B.toWorld(0, H + .1, 0);
}
function tentAt(B, x, z, rot, col = 0xb8a888) { const y = hAt(x, z); B.at(x, y, z, rot); const g = new THREE.CylinderGeometry(0, 1, 1, 4, 1, true); g.rotateY(Math.PI / 4); g.scale(2.4, 2.6, 3.2); g.translate(0, 1.3, 0); const ua = g.attributes.uv; for (let i = 0; i < ua.count; i++) ua.setXY(i, ua.getX(i) * 4, ua.getY(i) * 2); B.geo(g, AT.cloth, col); g.dispose(); B.cyl(0, 1.4, 0, .05, .05, 3.0, 5, AT.woodD, 0x4a3020); B.col(0, 1, 0, 1.5, 1, 2.1); SITES.tents.push({ x, z, y, rot }); }
function bridgeAt(B, Bd) {
  let [ax, az] = Bd.a, [bx, bz] = Bd.b; { const L0 = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / L0, uz = (bz - az) / L0; // extend both ends until they meet the bank
    for (let k = 0; k < 70 && hAt(ax, az) < Bd.y - .6; k++) { ax -= ux; az -= uz; } for (let k = 0; k < 70 && hAt(bx, bz) < Bd.y - .6; k++) { bx += ux; bz += uz; } Bd.a = [ax, az]; Bd.b = [bx, bz]; }
  const L = Math.hypot(bx - ax, bz - az); const rot = Math.atan2(bx - ax, bz - az); const n = Math.ceil(L / 1.2);
  const ya = hAt(ax, az) + .04, yb = hAt(bx, bz) + .04;
  for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) / 2; const x = lerp(ax, bx, tm), z = lerp(az, bz, tm); const arch = Math.sin(tm * Math.PI) * Math.min(1.2, L * .05); const y = lerp(ya, yb, tm) * (1 - Math.sin(tm * Math.PI)) + (Bd.y) * Math.sin(tm * Math.PI) + arch;
    B.at(x, y, z, rot); B.box(0, -.08, 0, Bd.w, .16, L / n + .02, AT.boards, 0x8a6a48, { uvRot: true }); B.col(0, -.12, 0, Bd.w / 2, .12, L / n / 2 + .05, 'floor');
    for (const s of [-1, 1]) { B.box(s * (Bd.w / 2 - .06), .55, 0, .08, .08, L / n, AT.lacquer, 0xa83020); if (i % 2 === 0) B.box(s * (Bd.w / 2 - .06), .28, 0, .12, .62, .12, AT.lacquer, 0xa83020); B.col(s * (Bd.w / 2), .5, 0, .08, .5, L / n / 2); }
    if (i % 3 === 0) for (const s of [-1, 1]) { const wy = waterLevelAt(x, z); B.at(x, wy - 3, z, rot); B.cyl(s * (Bd.w / 2 - .3), (y - wy + 3) / 2, 0, .18, .22, y - wy + 3, 8, AT.log, 0x5a4a3a); }
  }
}
function ship(B, x, z, rot, kind) {
  const y = 0; B.at(x, y, z, rot); const big = kind === 'war', L = big ? 26 : kind === 'merchant' ? 20 : 7, W = big ? 7.5 : kind === 'merchant' ? 6 : 2.2, Hh = big ? 3.2 : kind === 'merchant' ? 2.6 : 1.0;
  const hullC = big ? 0x1e1a18 : 0x6a5038;
  // hull: tapered stacked boxes
  for (let k = 0; k < 5; k++) { const t = k / 4; const w = W * (.55 + t * .45), l = L * (.8 + t * .2); B.box(0, -1.2 + t * (Hh + 1.2), 0, w, (Hh + 1.2) / 4 + .05, l, AT.woodD, hullC, { uv: .4 }); }
  B.box(0, Hh * .5, L / 2 + .8, W * .4, Hh, 2.2, AT.woodD, hullC, { rx: -.5 });
  B.box(0, Hh + .02, 0, W - .3, .1, L - .6, AT.boards, 0x9a7a52);
  B.col(0, Hh - .1, 0, W / 2 - .15, .15, L / 2 - .3, 'floor'); for (const s of [-1, 1]) B.col(s * (W / 2 - .1), Hh + .6, 0, .12, .6, L / 2);
  if (kind === 'fishing') { B.box(0, Hh + .4, -L * .3, .1, .9, .1, AT.woodD, 0x4a3020); return { L, W, H: Hh }; }
  // mast & sail
  const mh = big ? 16 : 14; B.cyl(0, Hh + mh / 2, -L * .05, .22, .28, mh, 8, AT.log, 0x5a4030);
  const sw = big ? 9 : 8, sh = big ? 9 : 8; B.box(0, Hh + mh - sh / 2 - .4, -L * .05 + .35, sw, sh, .06, AT.cloth, big ? 0x2a2a2e : 0xe8e0c8); for (let i = 1; i < 6; i++) B.box(0, Hh + mh - .4 - i * sh / 6, -L * .05 + .38, sw, .05, .02, AT.woodD, 0x3a2a1a);
  if (big) { // tower cabin (atakebune)
    B.box(0, Hh + 1.6, L * .18, W * .8, 3.2, L * .4, AT.woodD, 0x2a2420); B.box(0, Hh + 4.2, L * .2, W * .5, 2.0, L * .22, AT.woodD, 0x2a2420); const g = hipRoofGeo(W * .5, L * .22, 1.4, .8, .5, 8, 4); B.geo(g, AT.kawara, 0x8a909c, _m1.makeTranslation(0, Hh + 5.3, L * .2)); g.dispose();
    for (let i = 0; i < 8; i++) B.box(W * .41 * (i % 2 ? 1 : -1), Hh + 1.2, L * .02 + Math.floor(i / 2) * 2.2, .1, .5, .7, AT.lacquer, 0x111111);
    B.col(0, Hh + 1.6, L * .18, W * .4, 1.6, L * .2);
    // below deck interior (hold) – accessible through a hatch at the bow
    B.box(0, .15, -L * .25, W - 1.2, .1, L * .4, AT.boards, 0x6a5038); B.col(0, .05, -L * .25, W / 2 - .6, .1, L * .2, 'floor');
  }
  return { L, W, H: Hh, mh };
}

// ------------------------------------------------------------------ layout
async function buildSettlements(progress) {
  const plans = {
    shiohama: ['inn', 'fishhut', 'fishhut', 'fishhut', 'fishhut', 'house', 'house', 'fishhut', 'kura', 'shop', 'fishhut', 'house', 'teahouse', 'fishhut', 'stable'],
    aoyama: ['minka', 'minka', 'minka', 'teahouse', 'smith', 'minka', 'minka', 'kura', 'minka', 'stable', 'minka', 'kura', 'minka', 'house', 'minka', 'minka', 'shop', 'minka', 'kura', 'minka', 'house', 'minka'],
    umibe: ['izakaya', 'inn', 'machiya', 'machiya', 'shop', 'machiya', 'smith', 'kura', 'kura', 'machiya', 'machiya', 'teahouse', 'machiya', 'stable', 'machiya', 'kura', 'machiya', 'bathhouse', 'machiya', 'shop', 'machiya', 'kura', 'machiya', 'machiya', 'house', 'machiya', 'house', 'kura', 'machiya', 'machiya', 'shop', 'machiya', 'house', 'machiya', 'izakaya', 'machiya', 'kura', 'house', 'machiya', 'machiya'],
    seiryu: ['izakaya', 'inn', 'dojo', 'machiya', 'machiya', 'smith', 'shop', 'machiya', 'teahouse', 'machiya', 'bathhouse', 'stable', 'machiya', 'kura', 'machiya', 'machiya', 'shop', 'house', 'machiya', 'machiya', 'kura', 'machiya', 'house', 'machiya', 'temple', 'machiya', 'shop', 'machiya', 'izakaya', 'machiya', 'house', 'machiya', 'kura', 'machiya', 'house', 'machiya', 'machiya', 'shop', 'machiya', 'house'],
    yumura: ['inn', 'bathhouse', 'house', 'teahouse', 'house', 'minka', 'kura', 'shop', 'house'],
    ranch: ['minka', 'stable', 'stable', 'kura', 'house', 'minka'],
  };
  for (const [k, plan] of Object.entries(plans)) { const bs = placeAlongRoads(k, plan, { rmul: k === 'seiryu' ? .9 : 1 }); SITES.byKey[k] = bs; await progress(.505 + Object.keys(plans).indexOf(k) * .006, 'Dörfer und Städte werden errichtet …'); }
  // ---- swamp stilt village
  { const L = LOC.ashihara, R = RNG(9); const bs = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + R() * .3, r = R.range(18, 60); const x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; const b = makeBuilding('stilt', x, z, Math.atan2(L.x - x, L.z - z), { y: .6, fy: 1.6, settle: 'ashihara' }); addToGrid(b); bs.push(b); }
    SITES.byKey.ashihara = bs;
    // boardwalks between stilt houses
    const B = SITES.extraB; for (let i = 0; i < bs.length; i++) { const a = bs[i], b2 = bs[(i + 1) % bs.length]; const da = a.doorWorld, db = b2.doorWorld; const L2 = Math.hypot(db.x - da.x, db.z - da.z); const n = Math.ceil(L2 / 1.5); const rot = Math.atan2(db.x - da.x, db.z - da.z);
      for (let k = 0; k < n; k++) { const t = (k + .5) / n; const x = lerp(da.x, db.x, t), z = lerp(da.z, db.z, t); B.at(x, 1.85, z, rot); B.box(0, 0, 0, 1.4, .1, L2 / n + .02, AT.boards, 0x7a6448, { uvRot: true }); B.col(0, -.05, 0, .7, .1, L2 / n / 2, 'floor'); if (k % 2 === 0) for (const s of [-1, 1]) B.cyl(s * .6, -1.2, 0, .08, .1, 2.6, 5, AT.log, 0x4a3a2a); } }
  }
  // ---- Aoyama: elder house + shrine + paddies
  { const A = LOC.aoyama; const eld = makeBuilding('minka', A.x - 4, A.z - 52, 0, { w: 13, d: 10, label: 'Haus des Ältesten', settle: 'aoyama', owner: 'Genzō' }); addToGrid(eld); SITES.elder = eld;
    const home = makeBuilding('minka', A.x + 46, A.z + 10, -Math.PI / 2, { w: 11, d: 8, label: 'Haus der Familie Hayate', settle: 'aoyama', owner: 'Hayate' }); addToGrid(home); SITES.home = home;
    const B = SITES.extraB; torii(B, A.x - 40, A.z - 70, 0, .8); const sh = makeBuilding('shrine', A.x - 40, A.z - 84, 0, { settle: 'aoyama' }); addToGrid(sh); SITES.byKey.aoyama.push(sh, eld, home);
    stoneLanternAt(B, A.x - 44, A.z - 74); stoneLanternAt(B, A.x - 36, A.z - 74);
    // well
    { const y = hAt(A.x + 6, A.z + 2); B.at(A.x + 6, y, A.z + 2, 0); B.cyl(0, .45, 0, 1, 1, .9, 14, AT.cobble, 0x8a8680); for (const s of [-1, 1]) B.box(s * .9, 1.2, 0, .15, 2.4, .15, AT.woodD, 0x4a3020); const g = hipRoofGeo(2.2, 1.4, .6, .3, .1, 6, 3); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 2.4, 0)); g.dispose(); B.col(0, .5, 0, 1, .5, 1); SITES.spots.well = V3(A.x + 6, y, A.z + 2); }
    // rice paddies (terraced plots with water)
    buildPaddies(A.x + 95, A.z + 45, 6, 4);
  }
  await progress(.53, 'Burg Seiryū wird errichtet …');
  buildCastle(); buildShrineKazeyama(); buildHarbor(); buildFortress(); buildCamps(); buildMine(); buildOnsen(); buildRanchFences(); buildFarmsteads(); buildRoadShrines(); buildLilyTemple(); buildShiohamaExtras();
  { const built = []; for (const Bd of BRIDGES) { const mx = (Bd.a[0] + Bd.b[0]) / 2, mz = (Bd.a[1] + Bd.b[1]) / 2; if (built.some(q => Math.hypot(q[0] - mx, q[1] - mz) < 12)) { Bd.dup = true; continue; } built.push([mx, mz]); bridgeAt(SITES.extraB, Bd); } }
  // trodden paths in front of every house, paving in towns
  for (const b of ARCH.buildings) { if (b.type === 'stilt') continue; paintSplat(b.doorWorld.x, b.doorWorld.z, ['umibe', 'seiryu', 'castle'].includes(b.settle) ? 3.5 : 2.6, 0, ['umibe', 'seiryu'].includes(b.settle) ? .7 : .5); if (['umibe', 'seiryu', 'castle'].includes(b.settle)) paintSplat(b.doorWorld.x, b.doorWorld.z, 3.2, 1, .5, SPLAT_B); }
  await progress(.545, 'Häuser werden eingerichtet …');
}
function buildPaddies(cx, cz, nx, nz) {
  const B = SITES.extraB; const s = 16, R = RNG(77);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = cx + (i - nx / 2) * (s + 2), z = cz + (k - nz / 2) * (s + 2); if (!footprintOK(x, z, s, s, 0, 4, 0)) continue;
    const y = hAt(x, z); flattenBox(x, z, s / 2, s / 2, 0, y - .25, 1.5); markOccBox(x, z, s / 2, s / 2, 0, 2, 1);
    B.at(x, y, z, 0); for (const sg of [-1, 1]) { B.box(0, -.05, sg * (s / 2 + .3), s + 1.2, .4, .6, AT.thatch, 0x6a6a3a); B.box(sg * (s / 2 + .3), -.05, 0, .6, .4, s, AT.thatch, 0x6a6a3a); }
    SITES.paddies.push({ x, z, y: y - .08, s });
    paintSplat(x, z, s * .6, 2, 1);
  }
}
function buildCastle() {
  const C = LOC.castle, B = SITES.extraB, lv = C.moat;
  // outer ishigaki ring (sloped stone base with curved profile) + plaster wall (dobei) on top
  const segs = 72, rO = 99;
  const gateA = Math.atan2(LOC.seiryu.z - C.z, LOC.seiryu.x - C.x); C.gateA = gateA;
  for (let i = 0; i < segs; i++) {
    const a0 = i / segs * TAU, a1 = (i + 1) / segs * TAU, am = (a0 + a1) / 2; if (Math.abs(angDiff(am, gateA)) < .09) continue;
    const top = C.h + 1.2, bot = lv - 1.5, hgt = top - bot; const L = rO * (a1 - a0) + .3;
    const x = C.x + Math.cos(am) * rO, z = C.z + Math.sin(am) * rO; B.at(x, bot, z, -am + Math.PI / 2);
    for (let k = 0; k < 4; k++) { const t = k / 4, lean = Math.pow(t, 1.6) * 3.2; B.box(0, hgt * (t + .125), 2.2 - lean, L, hgt / 4 + .05, 4.4 - t * 2, AT.ishigaki, 0xb0aaa4, { uv: .22 }); }
    B.col(0, hgt / 2, 1.2, L / 2, hgt / 2, 1.2);
    // dobei wall on top
    B.at(x, top, z, -am + Math.PI / 2); B.box(0, 1.2, .4, L, 2.4, .5, AT.plaster, 0xf2eee4); B.box(0, .3, .4, L, .6, .52, AT.lacquer, 0x2a2622); B.box(0, 2.55, .4, L + .1, .25, 1.3, AT.kawara, 0xbfc6d4); B.col(0, 1.3, .4, L / 2, 1.3, .3);
    if (i % 2 === 0) B.box(0, 1.4, .66, .3, .3, .02, AT.lacquer, 0x111111);
  }
  // corner turrets (yagura)
  for (const a of [gateA + Math.PI / 4, gateA + 3 * Math.PI / 4, gateA - Math.PI / 4, gateA - 3 * Math.PI / 4]) { const x = C.x + Math.cos(a) * (rO - 4), z = C.z + Math.sin(a) * (rO - 4); B.at(x, C.h + 1.2, z, -a); B.box(0, 2.5, 0, 9, 5, 7, AT.plaster, 0xf2eee4); B.box(0, .4, 0, 9.05, .8, 7.05, AT.lacquer, 0x2a2622); let g = hipRoofGeo(9, 7, 2.6, 1.3, .7); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 5.2, 0)); g.dispose(); B.box(0, 7, 0, 6, 2.2, 4.6, AT.plaster, 0xf2eee4); g = hipRoofGeo(6, 4.6, 1.8, 1.1, .7); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 8.2, 0)); g.dispose(); B.col(0, 3, 0, 4.5, 3, 3.5); }
  // main gate (masugata) + moat bridge
  { const gx = C.x + Math.cos(gateA) * rO, gz = C.z + Math.sin(gateA) * rO, rot = -gateA + Math.PI / 2; C.gate = V3(gx, C.h, gz);
    B.at(gx, C.h + .1, gz, rot); B.box(0, 3.4, 0, 12, 1.6, 6, AT.plaster, 0xf2eee4); for (const s of [-1, 1]) { B.box(s * 4.8, 1.5, 0, 2.4, 3, 6, AT.ishigaki, 0xb0aaa4, { uv: .25 }); B.col(s * 4.8, 1.5, 0, 1.2, 2, 3); } let g = hipRoofGeo(12, 6, 2.6, 1.4, .8); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 4.3, 0)); g.dispose();
    for (const s of [-1, 1]) B.box(s * 1.8, 1.4, -2.4, 1.8, 2.8, .2, AT.woodD, 0x2a1a12); // open gate doors
    const ox = Math.cos(gateA), oz = Math.sin(gateA); const bridgeA = [gx + ox * 2, gz + oz * 2], bridgeB = [gx + ox * 26, gz + oz * 26];
    bridgeAt(B, { a: bridgeA, b: bridgeB, y: C.h - .2, w: 5 });
    // ramp from bridge end down to town level
    flattenBox(gx + ox * 34, gz + oz * 34, 4, 9, -gateA + Math.PI / 2, LOC.seiryu.h + 2, 6);
  }
  // inner bailey (honmaru): second ishigaki ring
  const rI = 50, topI = C.h + 10;
  for (let i = 0; i < 48; i++) { const a0 = i / 48 * TAU, a1 = (i + 1) / 48 * TAU, am = (a0 + a1) / 2; if (Math.abs(angDiff(am, gateA)) < .12) continue; const L = rI * (a1 - a0) + .3; const x = C.x + Math.cos(am) * rI, z = C.z + Math.sin(am) * rI; B.at(x, C.h - .5, z, -am + Math.PI / 2);
    for (let k = 0; k < 3; k++) { const t = k / 3; B.box(0, 11 * (t + .166), 1.6 - Math.pow(t, 1.5) * 2.2, L, 11 / 3 + .05, 3.2 - t * 1.4, AT.ishigaki, 0xb4aea8, { uv: .22 }); } B.col(0, 5.5, .8, L / 2, 5.5, 1);
    B.at(x, topI, z, -am + Math.PI / 2); B.box(0, 1.1, .3, L, 2.2, .45, AT.plaster, 0xf2eee4); B.box(0, 2.35, .3, L + .1, .24, 1.2, AT.kawara, 0xbfc6d4); B.col(0, 1.1, .3, L / 2, 1.1, .3); }
  // stair ramp up to honmaru through the gap
  { const ox = Math.cos(gateA), oz = Math.sin(gateA); const sx = C.x + ox * (rI + 10), sz = C.z + oz * (rI + 10); const rot = -gateA + Math.PI / 2 + Math.PI / 2;
    const n = 16; for (let i = 0; i < n; i++) { const t = i / (n - 1); const x = lerp(C.x + ox * (rI + 18), C.x + ox * (rI - 2), t), z = lerp(C.z + oz * (rI + 18), C.z + oz * (rI - 2), t); const y = lerp(C.h, topI - .5, t); B.at(x, y, z, -gateA + Math.PI / 2); B.box(0, -.3, 0, 5, .6, 1.4, AT.cobble, 0x9a948e); }
    const L = 20, ang = Math.atan2(10.5, L); const mx = C.x + ox * (rI + 8), mz = C.z + oz * (rI + 8); const d = RAPIER.ColliderDesc.cuboid(2.5, .3, L / 2 / Math.cos(ang)).setTranslation(mx, (C.h + topI - .5) / 2 - .35, mz);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(ang * 1, -gateA + Math.PI / 2, 0, 'YXZ')); SITES.castleRamp = { desc: d, q };
    flattenDisk(C.x, C.z, rI - 3, topI - .5, 4, 1, 0);
    B.at(C.x + ox * (rI + 1), topI, C.z + oz * (rI + 1), -gateA + Math.PI / 2); B.box(0, 3, 0, 8, 1.4, 4, AT.plaster, 0xf2eee4); let g = hipRoofGeo(8, 4, 2, 1.2, .7); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 3.7, 0)); g.dispose(); for (const s of [-1, 1]) { B.box(s * 3.4, 1.2, 0, 1.2, 2.4, 4, AT.plaster, 0xf2eee4); B.col(s * 3.4, 1.2, 0, .6, 1.2, 2); }
  }
  // tenshu (main keep): stone base + 5 stories
  { const kx = C.x - Math.cos(gateA) * 14, kz = C.z - Math.sin(gateA) * 14, rot = -gateA - Math.PI / 2 + Math.PI; C.keep = V3(kx, topI, kz); const base = 6;
    B.at(kx, topI - .5, kz, rot); for (let k = 0; k < 3; k++) { const t = k / 3; B.box(0, base * (t + .166), 0, 24 - t * 2.4, base / 3 + .05, 20 - t * 2.4, AT.ishigaki, 0xb4aea8, { uv: .22 }); }
    B.col(0, base / 2, 0, 11.5, base / 2, 9.5);
    // entrance stair on front (+z local)
    for (let i = 0; i < 10; i++) B.box(0, (i + .5) * base / 10, 10 + 6 - i * .6, 4, base / 10, .6, AT.cobble, 0x9a948e);
    const stairD = RAPIER.ColliderDesc.cuboid(2, .25, 3.4); SITES.keepStair = { x: 0, y: base / 2 - .3, z: 13, ang: Math.atan2(base, 6), base: [kx, topI - .5, kz, rot] };
    const sizes = [[22, 18, 4.2], [19, 15, 3.4], [16, 12, 3.2], [12, 9.5, 3.0], [8.5, 7, 3.2]]; let yy = base;
    sizes.forEach(([w, d, h], i) => { for (const [lx, lz, sw, sd] of [[0, -d / 2 + .1, w, .2], [0, d / 2 - .1, w, .2], [-w / 2 + .1, 0, .2, d - .4], [w / 2 - .1, 0, .2, d - .4]]) B.box(lx, yy + h / 2, lz, sw, h, sd, AT.plaster, 0xf4f0e8); for (let k = 0; k <= Math.round(w / 2.6); k++) B.box(-w / 2 + k * w / Math.round(w / 2.6), yy + h / 2, d / 2 + .02, .2, h, .06, AT.lacquer, 0x1a1816);
      for (let k = 0; k < Math.round(w / 3); k++) B.box(-w / 2 + (k + .5) * w / Math.round(w / 3), yy + h * .55, d / 2 + .05, .9, .7, .04, AT.woodD, 0x1a1210);
      for (const [lx, lz, sw, sd] of [[0, -d / 2, w + .05, .3], [0, d / 2, w + .05, .3], [-w / 2, 0, .3, d], [w / 2, 0, .3, d]]) B.box(lx, yy + .3, lz, sw, .6, sd, AT.lacquer, 0x1a1816);
      const rr2 = i === 4 ? 2.6 : .5; const g = hipRoofGeo(w, d, rr2, 1.6, .9); B.geo(g, AT.kawara, 0xb8c0cc, _m1.makeTranslation(0, yy + h + .1, 0)); g.dispose();
      if (i < 4) for (const s of [-1, 1]) B.quad(V3(s * 2.2, yy + h + .3, d / 2 + 1.2), V3(-s * 2.2, yy + h + .3, d / 2 + 1.2), V3(0, yy + h + 2.2, d / 2 + .2), V3(0, yy + h + 2.2, d / 2 + .2), AT.woodD, 0xd8d0c0);
      yy += h + (i === 4 ? 0 : .6); });
    for (const s of [-1, 1]) B.box(s * 2.5, yy + 3.2, 0, .5, 1.1, .7, AT.metal, 0xe0b040, { rz: s * .3 }); // golden shachihoko
    // keep floor 1 interior (throne room) – walkable
    B.box(0, base + .05, 0, 21.6, .1, 17.6, AT.boards, 0xa07a52); B.col(0, base - .05, 0, 11, .12, 9, 'floor'); keepFloors(B, base, sizes, C);
    for (const [lx, lz, hx, hz] of [[0, -8.9, 11, .15], [-10.9, 0, .15, 9], [10.9, 0, .15, 9], [-6.5, 8.9, 4.5, .15], [6.5, 8.9, 4.5, .15]]) B.col(lx, base + 2, lz, hx, 2, hz);
    B.box(0, base + .3, -6, 8, .4, 4, AT.tatami, 0xffffff); FURN.byobu(B, 0, -8.3, base + .5, 0); FURN.armor(B, -3.5, -7.5, base + .5); FURN.armor(B, 3.5, -7.5, base + .5);
    for (let i = 0; i < 6; i++) { const a2 = FURN.andon(B, -9 + (i % 3) * 9, -4 + Math.floor(i / 3) * 8, base + .1); }
    C.throne = B.toWorld(0, base + .5, -6); C.keepDoor = B.toWorld(0, base, 9.4); C.keepBase = B.toWorld(0, 0, 15);
  }
  // palace & bailey buildings
  const pal = makeBuilding('hall', C.x + Math.cos(gateA + 1.6) * 24, C.z + Math.sin(gateA + 1.6) * 24, Math.atan2(Math.cos(gateA), Math.sin(gateA)), { y: topI - .5, label: 'Palast des Fürsten', settle: 'castle' }); addToGrid(pal); C.palace = pal;
  const bk = []; for (const [a, r, t] of [[gateA + 1.2, 78, 'barracks'], [gateA - 1.2, 78, 'barracks'], [gateA + 2.2, 76, 'kura'], [gateA - 2.3, 76, 'stable'], [gateA + Math.PI, 76, 'dojo'], [gateA - 2.8, 75, 'kura']]) {
    const x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r; const b = makeBuilding(t, x, z, Math.atan2(C.x - x, C.z - z), { y: C.h, settle: 'castle' }); addToGrid(b); bk.push(b); }
  SITES.byKey.castle = [pal, ...bk];
  for (let i = 0; i < 8; i++) { const a = gateA + .4 + i * .7; stoneLanternAt(B, C.x + Math.cos(a) * 62, C.z + Math.sin(a) * 62); }
}
function buildShrineKazeyama() {
  const S = LOC.kazeyama, B = SITES.extraB; const y = S.h;
  const toAo = Math.atan2(LOC.aoyama.x - S.x, LOC.aoyama.z - S.z);
  const hon = makeBuilding('temple', S.x - Math.sin(toAo) * 10, S.z - Math.cos(toAo) * 10, toAo, { y, label: 'Schrein der Winde', settle: 'kazeyama', red: true }); addToGrid(hon);
  const monk = makeBuilding('house', S.x + Math.cos(toAo) * 16, S.z - Math.sin(toAo) * 16, toAo - Math.PI / 2, { y, label: 'Klause des Mönchs', settle: 'kazeyama', owner: 'Hōsen' }); addToGrid(monk);
  SITES.byKey.kazeyama = [hon, monk]; SITES.shrine = hon; SITES.monkHouse = monk;
  pagoda(B, S.x - Math.cos(toAo) * 16, S.z + Math.sin(toAo) * 14, toAo);
  torii(B, S.x + Math.sin(toAo) * 22, S.z + Math.cos(toAo) * 22, toAo + Math.PI / 2, 1.2);
  for (let i = 0; i < 6; i++) { const t = 10 + i * 3.2; stoneLanternAt(B, S.x + Math.sin(toAo) * t + Math.cos(toAo) * 3.2 * (i % 2 ? 1 : -1), S.z + Math.cos(toAo) * t - Math.sin(toAo) * 3.2 * (i % 2 ? 1 : -1)); }
  // bell tower
  { const x = S.x + Math.cos(toAo) * -6 + Math.sin(toAo) * 8, z = S.z - Math.sin(toAo) * -6 + Math.cos(toAo) * 8; B.at(x, hAt(x, z), z, toAo); for (const s of [-1, 1]) B.box(s * 1.3, 1.75, 0, .25, 3.5, .25, AT.lacquer, 0xb8321e); const g = hipRoofGeo(2.8, 2, .8, .6, .4); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 3.5, 0)); g.dispose(); B.cyl(0, 2.3, 0, .45, .6, 1.2, 14, AT.metal, 0x5a5040); SITES.spots.bell = V3(x, hAt(x, z), z); }
  SITES.spots.shrineFront = V3(S.x + Math.sin(toAo) * 4, y, S.z + Math.cos(toAo) * 4);
}
function buildHarbor() {
  const U = LOC.umibe, B = SITES.extraB;
  // find sea direction from town centre
  let best = 0, bd = -1; for (let a = 0; a < TAU; a += .1) { let d = 0; for (let r = 20; r < 300; r += 10) { if (hAt(U.x + Math.cos(a) * r, U.z + Math.sin(a) * r) < -1) { d = 300 - r; break; } } if (d > bd) { bd = d; best = a; } }
  const sx = Math.cos(best), sz = Math.sin(best); U.seaDir = best;
  let shoreR = 30; for (let r = 20; r < 300; r += 2) if (hAt(U.x + sx * r, U.z + sz * r) < .4) { shoreR = r; break; }
  const qx = U.x + sx * shoreR, qz = U.z + sz * shoreR; const tx = -sz, tz = sx; U.quay = V3(qx, 2.2, qz);
  // stone quay along shore
  for (let i = -14; i <= 14; i++) { const x = qx + tx * i * 4.2 - sx * 2, z = qz + tz * i * 4.2 - sz * 2; B.at(x, -3, z, Math.atan2(tx, tz)); B.box(0, 2.6, 0, 4.4, 5.2, 4, AT.ishigaki, 0xa8a29c, { uv: .3 }); B.col(0, 2.6, 0, 2.2, 2.6, 2); }
  // wooden piers
  SITES.piers = [];
  for (const off of [-30, 0, 30]) { const px = qx + tx * off, pz = qz + tz * off; const n = 14; for (let i = 0; i < n; i++) { const x = px + sx * (i * 2 + 2), z = pz + sz * (i * 2 + 2); B.at(x, 2.1, z, Math.atan2(sx, sz)); B.box(0, 0, 0, 3, .16, 2.05, AT.boards, 0x8a6a48); B.col(0, -.05, 0, 1.5, .1, 1.05, 'floor'); if (i % 2 === 0) for (const s of [-1, 1]) B.cyl(s * 1.4, -1.6, 0, .14, .16, 3.6, 6, AT.log, 0x4a3a2a); }
    SITES.piers.push({ x: px + sx * 30, z: pz + sz * 30, dir: best }); }
  // ships
  const placeShip = (kind, x, z, rot, name) => { const info = ship(B, x, z, rot, kind); SITES.ships.push({ kind, x, z, rot, name, ...info }); return info; };
  placeShip('merchant', qx + tx * -15 + sx * 22, qz + tz * -15 + sz * 22, Math.atan2(tx, tz), 'Shiokaze-maru');
  placeShip('merchant', qx + tx * 15 + sx * 22, qz + tz * 15 + sz * 22, Math.atan2(tx, tz), 'Ebisu-maru');
  placeShip('war', qx + sx * 70 + tx * 10, qz + sz * 70 + tz * 10, Math.atan2(tx, tz) + .2, 'Kurozame');
  placeShip('war', qx + sx * 95 + tx * -40, qz + sz * 95 + tz * -40, Math.atan2(tx, tz) - .3, 'Tsukiyomi');
  for (let i = 0; i < 4; i++) placeShip('fishing', qx + tx * (i * 9 - 40) + sx * 8, qz + tz * (i * 9 - 40) + sz * 8, best + .3, 'Boot');
  // lighthouse lantern on the headland
  { const lx = qx + tx * 70 + sx * 10, lz = qz + tz * 70 + sz * 10; const y = Math.max(hAt(lx, lz), 1); B.at(lx, y, lz, 0); B.cyl(0, 2, 0, 1.6, 2.2, 4, 10, AT.ishigaki, 0xa8a29c); B.box(0, 5, 0, 1.8, 2, 1.8, AT.shoji, 0xffe0a0, { emit: 2.5 }); const g = hipRoofGeo(2, 2, 1.2, .6, .5); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 6.1, 0)); g.dispose(); SITES.spots.lighthouse = V3(lx, y + 5, lz); }
}
function buildFortress() {
  const K = LOC.kurotetsu, B = SITES.extraB; const y = K.h; const R = 62;
  const toSea = (() => { let best = 0, bd = -1; for (let a = 0; a < TAU; a += .1) { const h = hAt(K.x + Math.cos(a) * 180, K.z + Math.sin(a) * 180); if (-h > bd) { bd = -h; best = a; } } return best; })();
  const gateA = toSea + Math.PI; K.gateA = gateA;
  // stone base ring + log palisade
  for (let i = 0; i < 56; i++) { const a = i / 56 * TAU; if (Math.abs(angDiff(a, gateA)) < .1) continue; const x = K.x + Math.cos(a) * R, z = K.z + Math.sin(a) * R; B.at(x, y - 3, z, -a + Math.PI / 2); B.box(0, 2, 0, R * TAU / 56 + .3, 4, 3, AT.ishigaki, 0x8a8580, { uv: .25 }); }
  palisade(B, K.x, K.z, R, 5.2, gateA, .1, y + 1);
  // gate towers
  const gx = K.x + Math.cos(gateA) * R, gz = K.z + Math.sin(gateA) * R, side = V3(-Math.sin(gateA), 0, Math.cos(gateA));
  K.gate = V3(gx, y, gz); K.out = V3(gx + Math.cos(gateA) * 22, 0, gz + Math.sin(gateA) * 22); K.out.y = hAt(K.out.x, K.out.z);
  watchtower(B, gx + side.x * 5.5, gz + side.z * 5.5, -gateA, 7, y); watchtower(B, gx - side.x * 5.5, gz - side.z * 5.5, -gateA, 7, y);
  B.at(gx, y, gz, -gateA + Math.PI / 2); B.box(0, 6.3, 0, 9, .6, .7, AT.woodD, 0x2a2420); const g = hipRoofGeo(9, 2.4, 1.2, .8, .6); B.geo(g, AT.kawara, 0x8a909c, _m1.makeTranslation(0, 6.6, 0)); g.dispose();
  K.gateCol = { x: gx, y: y + 2.5, z: gz, rot: -gateA + Math.PI / 2 };
  // keep (commander hall) on a stone base
  const kx = K.x - Math.cos(gateA) * 28, kz = K.z - Math.sin(gateA) * 28; B.at(kx, y - .5, kz, -gateA + Math.PI / 2); B.box(0, 1.8, 0, 22, 3.6, 18, AT.ishigaki, 0x8a8580, { uv: .25 });
  for (let i = 0; i < 6; i++) B.box(0, (i + .5) * .6, 9 + 3.5 - i * .6, 4, .6, .6, AT.cobble, 0x8a8580);
  const hall = makeBuilding('hall', kx, kz, Math.atan2(Math.cos(gateA), Math.sin(gateA)), { y: y + 3.1, label: 'Halle des Eisernen Mondes', settle: 'kurotetsu' }); addToGrid(hall); K.hall = hall; K.yard = V3(K.x, y, K.z);
  SITES.keepStairK = { base: [kx, y - .5, kz, -gateA + Math.PI / 2], z: 12.5, h: 3.6 };
  const bs = [hall]; const sideV = side;
  for (const [o, a, t] of [[30, 1.57, 'barracks'], [-30, 1.57, 'barracks'], [20, 2.6, 'kura'], [-22, 2.6, 'smith'], [34, 3.4, 'stable'], [-34, 3.2, 'barracks']]) {
    const x = K.x + sideV.x * o - Math.cos(gateA) * (a * 6 - 8), z = K.z + sideV.z * o - Math.sin(gateA) * (a * 6 - 8); const b = makeBuilding(t, x, z, Math.atan2(K.x - x, K.z - z), { y, settle: 'kurotetsu' }); addToGrid(b); bs.push(b); }
  SITES.byKey.kurotetsu = bs;
  for (const a of [gateA + 2.2, gateA - 2.2, gateA + Math.PI]) { const tx = K.x + Math.cos(a) * (R - 5), tz = K.z + Math.sin(a) * (R - 5); const p = watchtower(B, tx, tz, 0, 7, y); (K.towers = K.towers || []).push(p); }
  // banners with moon crest
  for (let i = 0; i < 6; i++) { const a = gateA + (i - 2.5) * .45; SITES.banners.push({ x: K.x + Math.cos(a) * (R - 3), z: K.z + Math.sin(a) * (R - 3), col: '#141418', sym: '月', h: 5 }); }
  // war camp tents outside
  for (let i = 0; i < 10; i++) { const a = gateA + (i - 4.5) * .14, r = R + 26 + (i % 2) * 9; tentAt(B, K.x + Math.cos(a) * r, K.z + Math.sin(a) * r, a, 0x2a2a30); }
  SITES.campfires.push(V3(K.out.x + side.x * 8, 0, K.out.z + side.z * 8), V3(K.x + side.x * 12, 0, K.z + side.z * 12));
  // docks + warships below
  const dx = K.x + Math.cos(toSea) * (R + 60), dz = K.z + Math.sin(toSea) * (R + 60); if (hAt(dx, dz) < -2) { ship(B, dx, dz, toSea + Math.PI / 2, 'war'); SITES.ships.push({ kind: 'war', x: dx, z: dz, rot: toSea + Math.PI / 2, name: 'Tetsuryū' }); }
}
function buildCamps() {
  const B = SITES.extraB;
  // Red Crows bandit camp
  { const C = LOC.crows; const toV = Math.atan2(LOC.fields.z - C.z, LOC.fields.x - C.x);
    palisade(B, C.x, C.z, 34, 3.2, toV, .35);
    [[0, -14, .2], [13, -6, -1.2], [-13, -4, 1.3], [-8, 13, 2.6], [10, 13, -2.5], [18, 6, -1.6], [-18, 6, 1.8]].forEach(([dx, dz, r], i) => tentAt(B, C.x + dx, C.z + dz, r, i % 2 ? 0x8a2016 : 0xb8a888));
    C.tower = watchtower(B, C.x - 22, C.z - 20, .4); SITES.campfires.push(V3(C.x, 0, C.z));
    for (let i = 0; i < 3; i++) SITES.banners.push({ x: C.x + [4, -10, 22][i], z: C.z + [-4, 6, 18][i], col: '#5a120c', sym: '鴉', h: 4.2 });
    // prisoner cage
    { const x = C.x + 6, z = C.z + 22, y = hAt(x, z); B.at(x, y, z, .3); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; B.cyl(Math.cos(a) * 1.6, 1.2, Math.sin(a) * 1.6, .06, .06, 2.4, 5, AT.bamboo, 0x8a8a4a); } B.box(0, 2.45, 0, 3.6, .12, 3.6, AT.bamboo, 0x8a8a4a); B.col(0, 1.2, 0, 1.7, 1.2, 1.7); SITES.spots.cage = V3(x, y, z); }
  }
  // Iron Moon outposts
  SITES.outposts = [];
  const OP = [[-560, 620, 'Außenposten am Bambusweg'], [420, 520, 'Außenposten der Felder'], [980, 420, 'Hafenwacht'], [-640, -260, 'Waldwacht'], [520, -680, 'Passwache'], [-1000, -900, 'Minenwacht'], [1250, -320, 'Hochlandwacht'], [-60, -1180, 'Nordwacht']];
  for (const [x0, z0, name] of OP) {
    // move to nearest flat spot
    let x = x0, z = z0; for (let t = 0; t < 30; t++) { if (slopeAt(x, z) < .12 && hAt(x, z) > 3 && roadDist(x, z) > 8 && !occAt(x, z)) break; x += rr(-30, 30); z += rr(-30, 30); }
    flattenDisk(x, z, 16, hAt(x, z), 10, .9, .2); markOcc(x, z, 20, 3);
    palisade(B, x, z, 18, 2.8, rr(0, TAU), .4); for (let i = 0; i < 3; i++) tentAt(B, x + Math.cos(i * 2.1) * 8, z + Math.sin(i * 2.1) * 8, i * 2.1, 0x2a2a30);
    const tw = watchtower(B, x + 10, z - 8, .3); SITES.campfires.push(V3(x, 0, z)); SITES.banners.push({ x: x - 4, z: z + 3, col: '#141418', sym: '月', h: 4 });
    SITES.outposts.push({ x, z, name, tower: tw, freed: false });
  }
}
function buildMine() {
  const M = LOC.mine, B = SITES.extraB; const cy = hAt(M.x, M.z + 60);
  // find the mountain face north of camp
  const mx = M.x, mz = M.z + 30; const y = cy;
  flattenBox(mx, mz - 24, 3.6, 27, Math.PI, y, 2); flattenBox(mx, mz + 6, 6, 8, Math.PI, y, 6);
  B.at(mx, y, mz, Math.PI); // tunnel entrance facing south (+z)
  for (const s of [-1, 1]) B.box(s * 2.4, 2, 0, .4, 4, .4, AT.log, 0x5a4a3a); B.box(0, 4.1, 0, 5.4, .4, .5, AT.log, 0x5a4a3a);
  // tunnel interior (walkable cave)
  for (let i = 0; i < 12; i++) { const z = -i * 4 - 2; B.box(0, -.05, z, 5, .1, 4.1, AT.cobble, 0x5a5550); for (const s of [-1, 1]) { B.box(s * 2.6, 2, z, .5, 4.4, 4.1, AT.ishigaki, 0x6a6560, { uv: .3 }); B.col(s * 2.6, 2, z, .25, 2.2, 2.05); } B.box(0, 4.3, z, 5.6, .5, 4.1, AT.ishigaki, 0x5a5550, { uv: .3 }); if (i % 2 === 0) { for (const s of [-1, 1]) B.box(s * 2.2, 2, z, .25, 4, .25, AT.log, 0x5a4a3a); B.box(0, 3.95, z, 4.6, .25, .25, AT.log, 0x5a4a3a); } }
  B.col(0, -.1, -24, 2.5, .1, 25, 'floor'); B.col(0, 4.6, -24, 3, .2, 25, 'ceiling'); B.col(0, 2, -50, 3, 2.2, .3);
  M.tunnel = { entrance: B.toWorld(0, 0, 3), deep: B.toWorld(0, 0, -44) };
  for (let i = 0; i < 5; i++) SITES.lampsMine = (SITES.lampsMine || []).concat([B.toWorld(1.8, 3, -i * 9 - 5)]);
  // camp buildings
  const bs = []; for (const [dx, dz, t] of [[-18, 18, 'barracks'], [16, 22, 'kura'], [0, 40, 'smith'], [-22, 44, 'house']]) { const b = makeBuilding(t, M.x + dx, M.z + 60 + dz - 30, Math.atan2(-dx, -(dz)), { settle: 'mine' }); addToGrid(b); bs.push(b); }
  SITES.byKey.mine = bs;
  // ore piles & carts
  for (let i = 0; i < 5; i++) { const x = M.x + rr(-12, 12), z = M.z + 45 + rr(-8, 8); B.at(x, hAt(x, z), z, rr(0, 3)); B.sphere(0, .2, 0, 1.2, AT.cobble, 0x3a3640, { sy: .5 }); }
  SITES.campfires.push(V3(M.x, 0, M.z + 50));
}
function buildOnsen() {
  const Y = LOC.yumura, B = SITES.extraB; SITES.onsen = [];
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5; const x = Y.x + Math.cos(a) * 36, z = Y.z + Math.sin(a) * 36; const y = hAt(x, z); flattenDisk(x, z, 6, y - .2, 3, 1, 0); B.at(x, y, z, 0);
    for (let k = 0; k < 16; k++) { const aa = k / 16 * TAU; B.sphere(Math.cos(aa) * 4.4, .1, Math.sin(aa) * 4.4, .8, AT.cobble, 0x6a6460, { sy: .6 }); }
    SITES.onsen.push({ x, z, y: y + .15, r: 4.2 }); markOcc(x, z, 6, 3); }
}
function buildRanchFences() {
  const Rn = LOC.ranch, B = SITES.extraB; SITES.corrals = [];
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + .4, r = 70; const cx = Rn.x + Math.cos(a) * r, cz = Rn.z + Math.sin(a) * r; const hw = 22, hd = 16;
    const P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [cx + x, cz + z]);
    for (let k = 0; k < 4; k++) { const [ax, az] = P[k], [bx, bz] = P[(k + 1) % 4]; if (k === 2) { fenceLine(B, ax, az, lerp(ax, bx, .4), lerp(az, bz, .4)); fenceLine(B, lerp(ax, bx, .6), lerp(az, bz, .6), bx, bz); } else fenceLine(B, ax, az, bx, bz); }
    SITES.corrals.push({ x: cx, z: cz, hw, hd }); markOccBox(cx, cz, hw, hd, 0, 1, 0); }
}
function buildFarmsteads() {
  const R = RNG(404); SITES.farms = [];
  let tries = 0;
  while (SITES.farms.length < 14 && tries++ < 400) {
    const r = ROADS[Math.floor(R() * ROADS.length)]; const p = r.pts[Math.floor(R() * r.pts.length)]; const off = R.range(18, 40) * (R() < .5 ? 1 : -1);
    const i = r.pts.indexOf(p); const q = r.pts[Math.min(r.pts.length - 1, i + 1)]; const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
    const x = p[0] - dz / l * off, z = p[1] + dx / l * off; if (hAt(x, z) < 4 || hAt(x, z) > 160) continue;
    if (SETTLE.some(k => Math.hypot(LOC[k].x - x, LOC[k].z - z) < LOC[k].r + 80) || SITES.farms.some(f => Math.hypot(f.x - x, f.z - z) < 180)) continue;
    const rot = Math.atan2(p[0] - x, p[1] - z); if (!footprintOK(x, z, 12, 10, rot, 2.2)) continue;
    const b = makeBuilding('minka', x, z, rot, { settle: 'farm' }); addToGrid(b);
    const b2 = makeBuilding(R() < .5 ? 'kura' : 'stable', x + Math.cos(rot) * 14, z - Math.sin(rot) * 14, rot, { settle: 'farm' }); addToGrid(b2);
    SITES.farms.push({ x, z, b: [b, b2] });
    buildPaddies(x - Math.sin(rot) * 26, z - Math.cos(rot) * 26, 2, 1);
  }
}
function buildRoadShrines() {
  const B = SITES.extraB; const R = RNG(55); SITES.smallShrines = [];
  const spots = [];
  for (const r of ROADS) for (let i = 30; i < r.pts.length - 30; i += 90) spots.push(r.pts[i]);
  for (const p of spots.slice(0, 16)) {
    const x = p[0] + R.range(6, 9), z = p[1] + R.range(6, 9); if (occAt(x, z) || hAt(x, z) < 2 || slopeAt(x, z) > .2) continue;
    const y = hAt(x, z); const rot = Math.atan2(p[0] - x, p[1] - z); B.at(x, y, z, rot);
    B.box(0, .4, 0, 1.4, .8, 1.2, AT.cobble, 0x8a8680); B.box(0, 1.15, 0, .9, .7, .8, AT.woodL, 0xa07a50); const g = hipRoofGeo(.9, .8, .4, .25, .2, 6, 3); B.geo(g, AT.kawara, 0xbfc6d4, _m1.makeTranslation(0, 1.5, 0)); g.dispose();
    B.box(0, 1.0, .42, .5, .3, .04, AT.lacquer, 0xd83020); B.col(0, .8, 0, .75, .8, .65);
    torii(B, x + Math.sin(rot) * 3, z + Math.cos(rot) * 3, rot + Math.PI / 2, .45);
    markOcc(x, z, 4, 3); SITES.smallShrines.push({ x, z, y, rot, used: false });
  }
}
function buildLilyTemple() {
  const L = LOC.lilytemple; const t = makeBuilding('temple', L.x, L.z - 8, Math.atan2(LOC.crows.x - L.x, LOC.crows.z - L.z), { y: L.h, label: 'Tempel der Lilie', settle: 'lilytemple' }); addToGrid(t); SITES.lily = t; SITES.byKey.lilytemple = [t];
  pagoda(SITES.extraB, L.x + 14, L.z + 6, .4, 3, 0x6a3a2a); torii(SITES.extraB, L.x - 6, L.z + 20, .3, .9, 0x7a3a2a);
}
function buildShiohamaExtras() {
  const S = LOC.shiohama, B = SITES.extraB;
  // beach: find shoreline south of village for the stranding point
  let bx = LOC.beach.x, bz = LOC.beach.z; for (let r = 0; r < 400; r += 2) { const h = hAt(bx, bz + r); if (h < .7) { LOC.beach.z = bz + r - 14; break; } }
  LOC.beach.y = hAt(LOC.beach.x, LOC.beach.z);
  // fishing boats on the sand, drying racks, small pier
  let sx = S.x, sz = S.z; let shore = 0; for (let r = 0; r < 300; r += 2) if (hAt(S.x, S.z + r) < .5) { shore = r; break; }
  const qx = S.x, qz = S.z + shore; S.shore = V3(qx, 0, qz);
  for (let i = 0; i < 10; i++) { const x = qx + 8, z = qz + i * 2 + 2; B.at(x, 1.6, z, 0); B.box(0, 0, 0, 2.6, .14, 2.05, AT.boards, 0x8a6a48); B.col(0, -.05, 0, 1.3, .1, 1.05, 'floor'); if (i % 2 === 0) for (const s of [-1, 1]) B.cyl(s * 1.2, -1.4, 0, .12, .14, 3.2, 6, AT.log, 0x4a3a2a); }
  for (let i = 0; i < 4; i++) { const x = qx - 20 + i * 9, z = qz - 4; ship(B, x, z, .2 + i * .1, 'fishing'); }
  for (let i = 0; i < 3; i++) { const x = qx - 30 + i * 6, z = qz - 18; const y = hAt(x, z); B.at(x, y, z, .3); for (const s of [-1, 1]) B.box(s * 1.8, 1, 0, .1, 2, .1, AT.bamboo, 0x8a8a4a); B.box(0, 1.9, 0, 3.8, .06, .06, AT.bamboo, 0x8a8a4a); for (let k = 0; k < 6; k++) B.box(-1.5 + k * .6, 1.6, 0, .14, .5, .03, AT.lacquer, 0x8a8a90); }
  torii(B, S.x - 60, S.z - 20, .5, .7); const sh = makeBuilding('shrine', S.x - 64, S.z - 30, .5, { settle: 'shiohama' }); addToGrid(sh); SITES.byKey.shiohama.push(sh);
}
// --------------------------------------------- finalize: chunks & colliders
async function finalizeSettlements(progress) {
  // building shells into chunk geometry (one draw call per chunk)
  const chunks = new Map();
  const add = (B, key) => { if (!chunks.has(key)) chunks.set(key, new AB()); chunks.get(key).merge(B); };
  for (const b of ARCH.buildings) add(b.B, Math.floor(b.x / 160) + ',' + Math.floor(b.z / 160));
  // split the extra builder by triangle position into chunks
  { const E = SITES.extraB; const tri = E.p.length / 9; const per = new Map();
    for (let t = 0; t < tri; t++) { const cx = (E.p[t * 9] + E.p[t * 9 + 3] + E.p[t * 9 + 6]) / 3, cz = (E.p[t * 9 + 2] + E.p[t * 9 + 5] + E.p[t * 9 + 8]) / 3; const key = Math.floor(cx / 160) + ',' + Math.floor(cz / 160); if (!per.has(key)) per.set(key, []); per.get(key).push(t); }
    for (const [key, list] of per) { const A = new AB(); for (const t of list) { for (let k = 0; k < 3; k++) { const v = t * 3 + k; A.p.push(E.p[v * 3], E.p[v * 3 + 1], E.p[v * 3 + 2]); A.n.push(E.n[v * 3], E.n[v * 3 + 1], E.n[v * 3 + 2]); A.uv.push(E.uv[v * 2], E.uv[v * 2 + 1]); A.c.push(E.c[v * 3], E.c[v * 3 + 1], E.c[v * 3 + 2]); A.t.push(E.t[v]); A.e.push(E.e[v]); } } add(A, key); } }
  ARCH.mat = archMaterial();
  for (const [key, A] of chunks) { if (!A.count) continue; const m = new THREE.Mesh(A.geometry(), ARCH.mat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.layers.enable(3); scene.add(m); ARCH.chunks.set(key, m); }
  // signs
  { const sb = []; for (const b of ARCH.buildings) if (b.signAt) { const [lx, ly, lz, si] = b.signAt; const g = new THREE.PlaneGeometry(.9, .9); const ua = g.attributes.uv; const c = si % 4, r = Math.floor(si / 4); for (let i = 0; i < ua.count; i++) ua.setXY(i, (c + ua.getX(i)) / 4, 1 - (r + 1 - ua.getY(i)) / 2); const M = new THREE.Matrix4().makeRotationY(b.rot).setPosition(b.B.toWorld(lx, ly, lz)); g.applyMatrix4(M); sb.push(g); }
    if (sb.length) { const m = new THREE.Mesh(mergeGeometries(sb), ARCH.signMat); m.castShadow = false; scene.add(m); } }
  // colliders
  const allCols = []; for (const b of ARCH.buildings) allCols.push(...b.B.cols); allCols.push(...SITES.extraB.cols);
  for (const [x, y, z, hx, hy, hz, rot, kind] of allCols) PHYS.box(x, y, z, hx, hy, hz, rot, GRP.STATIC, { kind });
  if (SITES.castleRamp) { const r = SITES.castleRamp; r.desc.setRotation({ x: r.q.x, y: r.q.y, z: r.q.z, w: r.q.w }); PHYS.addStatic(r.desc); }
  if (SITES.keepStair) { const s = SITES.keepStair; const [bx, by, bz, br] = s.base; const p = V3(s.x, s.y, s.z).applyAxisAngle(V3(0, 1, 0), br).add(V3(bx, by, bz)); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.ang, br, 0, 'YXZ')); PHYS.addStatic(RAPIER.ColliderDesc.cuboid(2, .25, 3.6).setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })); }
  if (SITES.keepStairK) { const s = SITES.keepStairK; const [bx, by, bz, br] = s.base; const p = V3(0, s.h / 2 - .2, s.z - 1.6).applyAxisAngle(V3(0, 1, 0), br).add(V3(bx, by, bz)); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan2(s.h, 3.6), br, 0, 'YXZ')); PHYS.addStatic(RAPIER.ColliderDesc.cuboid(2, .25, 2.4).setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })); }
  // emitters (exterior lights)
  for (const b of ARCH.buildings) for (const l of b.lights) addEmitter(l.p, l.col, l.i, l.r, .25);
  for (const f of SITES.campfires) { f.y = hAt(f.x, f.z); addEmitter(V3(f.x, f.y + 1.2, f.z), 0xff7a2a, 26, 20, .4, 'fire'); }
  // paddy water
  if (SITES.paddies.length) { const gs = SITES.paddies.map(p => { const g = new THREE.PlaneGeometry(p.s, p.s); g.rotateX(-Math.PI / 2); g.translate(p.x, p.y + .2, p.z); return g; }); const g = mergeGeometries(gs); const fl = new Float32Array(g.attributes.position.count).fill(.02), dr = new Float32Array(g.attributes.position.count * 2).fill(.7);
    g.setAttribute('aFlow', new THREE.BufferAttribute(fl, 1)); g.setAttribute('aDir', new THREE.BufferAttribute(dr, 2)); const m = new THREE.Mesh(g, WATER.riverMat); m.renderOrder = 4; scene.add(m);
  }
  // onsen water (steaming)
  if (SITES.onsen.length) { const gs = SITES.onsen.map(o => { const g = new THREE.CircleGeometry(o.r, 24); g.rotateX(-Math.PI / 2); g.translate(o.x, o.y, o.z); return g; }); const g = mergeGeometries(gs); const fl = new Float32Array(g.attributes.position.count).fill(.01), dr = new Float32Array(g.attributes.position.count * 2).fill(.7);
    g.setAttribute('aFlow', new THREE.BufferAttribute(fl, 1)); g.setAttribute('aDir', new THREE.BufferAttribute(dr, 2)); const mat = WATER.riverMat.clone(); mat.uniforms = Object.assign({}, WATER.riverMat.uniforms, { uShallow: { value: srgb(.35, .6, .6) }, uDeep: { value: srgb(.2, .45, .5) } }); const m = new THREE.Mesh(g, mat); m.renderOrder = 4; scene.add(m); }
  for (const b of ARCH.buildings) { b.B = null; }
  SITES.extraB = null;
  console.log('buildings', ARCH.buildings.length, 'chunks', ARCH.chunks.size);
}
// ---------------------------------------------------- interior streaming
const INTERIORS = { loaded: new Set() };
// ---- walkable upper stories of the keep: floors with stairwells, inner walls, steep stairs, furniture; Blender decor listed for lazy loading
function keepFloors(B, base, sizes, C) {
  const ys = []; let yy = base; sizes.forEach(([w, d, h], i) => { ys.push(yy); yy += h + (i === 4 ? 0 : .6); });
  const decor = []; const D = (kind, lx, y, lz, rot = 0) => decor.push({ kind, p: B.toWorld(lx, y, lz), rot });
  const slab = (w, d, y, hole, col, noCol) => { // floor/ceiling slab with a rectangular hole [x0,x1,z0,z1]
    const W = w / 2, Dd = d / 2; const parts = hole ? [[-W, W, -Dd, hole[2]], [-W, W, hole[3], Dd], [hole[1], W, hole[2], hole[3]], [-W, hole[0], hole[2], hole[3]]] : [[-W, W, -Dd, Dd]];
    for (const [x0, x1, z0, z1] of parts) { if (x1 - x0 < .05 || z1 - z0 < .05) continue; B.box((x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, .12, z1 - z0, AT.boards, col); if (!noCol) B.col((x0 + x1) / 2, y - .2, (z0 + z1) / 2, (x1 - x0) / 2, .24, (z1 - z0) / 2, 'floor'); } };
  for (let i = 1; i < sizes.length; i++) {
    const [w, d, h] = sizes[i]; const y0 = i === 1 ? base + .05 : ys[i - 1] + .62, yb = ys[i], y1 = ys[i] + .62; const R = y1 - y0; const n = Math.ceil(R / .36), r = R / n, dep = .34;
    const zs = d / 2 - 1.0, x0 = -w / 2 + .9, x1 = x0 + n * dep; const hole = [x0 - .15, x1 - .02, zs - .72, zs + .72];
    slab(w - .35, d - .35, y1, hole, 0xa07a52);   // walkable floor of this story (above the lacquer band)
    for (let k = 0; k < n; k++) { const x = x0 + (k + .5) * dep, top = (k + 1) * r; B.box(x, y0 + top / 2, zs, dep + .01, top, 1.3, AT.woodD, 0x5a3e28); B.col(x, y0 + top / 2, zs, dep / 2, top / 2, .65, 'step'); }
    for (const s of [-1, 1]) B.box((x0 + x1) / 2, y0 + R / 2 + .5, zs + s * .68, x1 - x0, .06, .06, AT.lacquer, 0x1a1816);   // handrails
    // inner walls (visible from inside) + colliders
    for (const [lx, lz, hx, hz] of [[0, -d / 2 + .12, w / 2, .06], [0, d / 2 - .12, w / 2, .06], [-w / 2 + .12, 0, .06, d / 2], [w / 2 - .12, 0, .06, d / 2]]) { const hh = yb + h - y1; B.box(lx, y1 + hh / 2, lz, hx * 2, hh, hz * 2, AT.plaster, 0xece4d2); B.col(lx, y1 + hh / 2, lz, hx, hh / 2, hz); }
    for (let k = 0; k <= Math.round(w / 2.6); k++) B.box(-w / 2 + .2 + k * (w - .4) / Math.round(w / 2.6), y1 + (yb + h - y1) / 2, -d / 2 + .2, .16, yb + h - y1, .12, AT.woodD, 0x4a3426); // posts
    // windows seen from inside (shoji panels letting light in)
    for (let k = 0; k < Math.round(w / 3.4); k++) B.box(-w / 2 + (k + .5) * w / Math.round(w / 3.4), y1 + 1.3, -d / 2 + .2, 1.0, .8, .03, AT.shoji, 0xffffff);
    // furniture per story
    const fy = y1 + .06; D('light', 0, fy + 2.1, -d * .15); D('light', w * .25, fy + 2.1, d * .2); FURN.andon(B, w / 2 - .8, -d / 2 + .8, fy); FURN.andon(B, -w / 2 + .8, d / 2 - 1.8, fy);
    if (i === 1) { for (let k = 0; k < 4; k++) FURN.armor(B, -w / 2 + 2.5 + k * 3.6, -d / 2 + 1, fy); FURN.byobu(B, w / 2 - 1.2, 0, fy, 1); for (let k = 0; k < 5; k++) D('rack', -w / 2 + 2 + k * 3, fy, d / 2 - 2.6, Math.PI); D('torch', -w / 2 + .3, fy + 1.9, 0, Math.PI / 2); D('torch', w / 2 - .3, fy + 1.9, 0, -Math.PI / 2); }
    if (i === 2) { for (let k = 0; k < 5; k++) D('shelf', -w / 2 + 1.6 + k * 2.1, fy, -d / 2 + .5, 0); D('desk', 0, fy, 1, Math.PI); D('scrolls', 0, fy + .35, 1, 0); B.box(0, fy + .03, 1.2, 4, .06, 3, AT.tatami, 0xffffff); D('torch', w / 2 - .3, fy + 1.8, -1, -Math.PI / 2); D('dust', 0, fy + 1.4, 0); }
    if (i === 3) { B.box(0, fy + .03, -.5, w - 2, .06, d - 3, AT.tatami, 0xffffff); FURN.table(B, 0, -.5, fy, 1.0, .8); FURN.andon(B, -w / 2 + 1, -d / 2 + 1, fy); FURN.byobu(B, 0, -d / 2 + .5, fy, 0); D('teaset', 0, fy + .37, -.5, 0); }
    if (i === 4) { B.box(0, fy + .03, -.6, w - 1.6, .06, d - 2.6, AT.tatami, 0xffffff); FURN.armor(B, 0, -d / 2 + .9, fy); D('torch', -w / 2 + .3, fy + 1.8, -1, Math.PI / 2); D('torch', w / 2 - .3, fy + 1.8, -1, -Math.PI / 2); slab(w - .35, d - .35, yb + h - .05, null, 0x6a4a30); }
  }
  // ceilings of every story (visual), open where the stairs lead up
  for (let i = 0; i < sizes.length - 1; i++) { const [w, d, h] = sizes[i], [w2, d2] = sizes[i + 1]; const n = Math.ceil(((ys[i + 1] + .62) - (i === 0 ? base + .05 : ys[i] + .62)) / .36); const zs = d2 / 2 - 1.0, x0 = -w2 / 2 + .9, x1 = x0 + n * .34; slab(w - .4, d - .4, ys[i] + h - .06, [x0 - .15, x1 - .02, zs - .72, zs + .72], 0x6a4a30, true); }
  // floor 1 torches
  D('torch', -10.6, base + 2.1, -3, Math.PI / 2); D('torch', 10.6, base + 2.1, -3, -Math.PI / 2); D('torch', -10.6, base + 2.1, 4, Math.PI / 2); D('torch', 10.6, base + 2.1, 4, -Math.PI / 2);
  C.keepDecor = decor; C.keepRot = B.rot; C.keepTop = B.toWorld(0, ys[4] + .7, 0);
}
function loadInterior(b) {
  if (b.loaded) return; b.loaded = true;
  const B = buildInterior(b);
  if (B.count) { const m = new THREE.Mesh(B.geometry(), ARCH.mat); m.castShadow = true; m.receiveShadow = true; m.layers.enable(3); scene.add(m); b.mesh = m; }
  b.icol = B.cols.map(([x, y, z, hx, hy, hz, rot, kind]) => PHYS.box(x, y, z, hx, hy, hz, rot, GRP.STATIC, { kind }));
  b.iemit = b.lights.filter(l => l.interior).map(l => addEmitter(l.p, l.col, l.i, l.r, .12));
  // doors (sliding panels)
  b.doorMeshes = [];
  for (const dd of b.doors) { if (b.T.open || b.doorParts !== false) continue; // static Blender doors replace the old animated panels const D = new AB().at(b.x, b.gy, b.z, b.rot); const fy = b.fy - b.gy; for (const s of [-1, 1]) D.box(dd.x + s * dd.w / 4, fy + 1.02, dd.z - .04 * s, dd.w / 2, 2.04, .05, b.type === 'kura' ? AT.woodD : AT.shoji, b.type === 'kura' ? 0x3a2a1a : 0xffffff, { emit: b.type === 'kura' ? 0 : .3 });
    const m = new THREE.Mesh(D.geometry(), ARCH.mat); m.castShadow = true; scene.add(m); b.doorMeshes.push({ m, d: dd, open: 0, axis: V3(Math.cos(b.rot), 0, -Math.sin(b.rot)) }); }
  // dynamic props
  b.dprops = [];
  if (b.propSpots) for (const [lx, lz, kind] of b.propSpots) { const p = b.B2 || null; const w = new AB().at(b.x, b.gy, b.z, b.rot).toWorld(lx, b.fy - b.gy, lz); const pr = spawnProp(kind, w.x, w.y + (kind === 'cup' || kind === 'bottle' ? (b.type === 'izakaya' || b.type === 'machiya' || b.type === 'inn' ? 1.06 : .42) : 0), w.z, rr(0, 3)); b.dprops.push(pr); }
  INTERIORS.loaded.add(b);
}
function unloadInterior(b) {
  if (!b.loaded) return; b.loaded = false;
  if (b.mesh) { scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh = null; }
  for (const c of b.icol || []) PHYS.removeStatic(c); b.icol = [];
  for (const e of b.iemit || []) { const i = LIGHTS.emitters.indexOf(e); if (i >= 0) LIGHTS.emitters.splice(i, 1); } b.iemit = [];
  b.lights = b.lights.filter(l => !l.interior);
  for (const dm of b.doorMeshes || []) { scene.remove(dm.m); dm.m.geometry.dispose(); } b.doorMeshes = [];
  for (const pr of b.dprops || []) { scene.remove(pr.mesh); PHYS.removeProp(pr); } b.dprops = [];
  b.anchors = { bed: [], sit: [], work: [], eat: [], stand: [] };
  INTERIORS.loaded.delete(b);
}
const _indoorTmp = V3();
function updateInteriors(focus, actors) {
  const D = Q.interiorDist;
  for (const b of nearbyBuildings(focus.x, focus.z, D + 10)) { const d = Math.hypot(b.x - focus.x, b.z - focus.z); if (d < D && !b.loaded) { loadInterior(b); break; } }
  for (const b of INTERIORS.loaded) { const d = Math.hypot(b.x - focus.x, b.z - focus.z); if (d > D + 30 && !b.keep) unloadInterior(b); }
  // doors open for nearby actors
  for (const b of INTERIORS.loaded) for (const dm of b.doorMeshes) {
    const dw = _indoorTmp.set(dm.d.x, 0, dm.d.z).applyAxisAngle(V3(0, 1, 0), b.rot).add(V3(b.x, b.fy, b.z));
    let near = false; for (const a of actors) if (a && Math.hypot(a.x - dw.x, a.z - dw.z) < 2.6 && Math.abs(a.y - b.fy) < 2.5) { near = true; break; }
    const tgt = near ? 1 : 0; const prev = dm.open; dm.open = damp(dm.open, tgt, 6, G.rdt);
    if (Math.abs(prev - dm.open) > .001) { dm.m.position.copy(dm.axis).multiplyScalar(dm.open * dm.d.w * .45); if (Math.abs(tgt - prev) > .5 && tgt === 1) BUS.emit('door', dw); }
  }
  // indoor detection for the focus actor
  let inb = null; for (const b of nearbyBuildings(focus.x, focus.z, 20)) if (b.inside(focus)) { inb = b; break; }
  G.inBuilding = inb; G.indoor = damp(G.indoor, inb ? 1 : 0, 3, G.rdt); G.indoorFull = G.indoor > .97;
  GU.uIndoor.value = lerp(1, .34, G.indoor);
}
