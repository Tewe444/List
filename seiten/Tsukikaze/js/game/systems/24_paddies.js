// =============================================================================
//  24 RICE PADDIES: muddy paddy water (no blue veil), thousands of Blender rice
//      hills swaying in the wind, red dragonflies, farmers at work, harvesting
//      sheaves for Mon, children chasing dragonflies with insect nets
// =============================================================================
Object.assign(ITEMS, { inaho: { name: 'Reisgarbe (Inaho)', price: 8, sell: true, desc: 'Frisch geschnittener Reis. Die Bauern von Aoyama zahlen gut dafür.' } });
HAND_MODEL.inaho = 'inaho'; ITEM_MODEL.inaho = 'inaho';
const RICE = { mesh: null, last: V3(1e9, 0, 0), cells: [], tonbo: null, flies: [], farmers: [], kids: [], on: false, kidsOn: false };
function paddyWaterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x5a5438, roughness: .18, metalness: 0, transparent: true, opacity: .62, depthWrite: false, envMapIntensity: .35 });
  tkPatch(m, { key: 'paddyW', wet: false, extra: s => { s.uniforms.uTime = GU.uTime; s.fragmentShader = s.fragmentShader    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec2 q = vWPos.xz * 2.2; float r = sin(q.x * 1.3 + uTime * 1.1) * cos(q.y * 1.1 - uTime * .9) + sin((q.x + q.y) * 2.7 + uTime * 1.7) * .4; normal = normalize(normal + vec3(r * .025, 0., r * .02)); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      { float n = fract(sin(dot(floor(vWPos.xz * 3.), vec2(12.9, 78.2))) * 43758.5); diffuseColor.rgb *= .9 + n * .12; }`); } });
  return m;
}
// replace the old blue river-water planes over the paddies
function fixPaddyWater() {
  scene.traverse(o => { if (o.isMesh && o.material === (WATER && WATER.riverMat) && o.geometry && o.geometry.attributes.aFlow && SITES.paddies.length && !o.userData.paddyFixed) {
    const p = o.geometry.attributes.position; let inP = 0; for (let i = 0; i < Math.min(p.count, 8); i++) if (SITES.paddies.some(q => Math.abs(p.getX(i) - q.x) <= q.s / 2 + .1 && Math.abs(p.getZ(i) - q.z) <= q.s / 2 + .1)) inP++;
    if (inP >= Math.min(p.count, 8) - 1) { o.material = paddyWaterMaterial(); o.userData.paddyFixed = true; o.renderOrder = 3; o.position.y = -.1; } } });
}
function riceMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75, side: THREE.DoubleSide });
  tkPatch(m, { key: 'rice', extra: s => { s.uniforms.uTime = GU.uTime; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(instanceMatrix[3][0], 0., instanceMatrix[3][2]); float h = max(position.y, 0.) * max(position.y, 0.);
        float g = sin(uTime * 1.6 + ip.x * .35 + ip.z * .22) * .5 + sin(uTime * .7 + ip.x * .08) * .5; transformed.x += g * .12 * h; transformed.z += g * .06 * h; }`); } });
  return m;
}
function inPaddy(p, pad = 0) { for (let i = 0; i < SITES.paddies.length; i++) { const q = SITES.paddies[i]; if (Math.abs(p.x - q.x) <= q.s / 2 - pad && Math.abs(p.z - q.z) <= q.s / 2 - pad) return i; } return -1; }
function riceSave() { SAVE.rice = SAVE.rice || {}; return SAVE.rice; }
function riceCut(pi, gx, gz) { const R = riceSave()[pi]; if (!R) return false; if (R.day !== undefined && (SAVE.day || 0) - R.day >= 2) { delete riceSave()[pi]; return false; } return !!R.c[gx + ',' + gz]; }
function refreshRice() {
  if (!RICE.mesh) { const n = 14000; RICE.mesh = new THREE.InstancedMesh(propMerged('rice_hill', { leaf: 0x7a8a34, ore: 0xc8a44a }), riceMaterial(), n); RICE.mesh.count = 0; RICE.mesh.frustumCulled = false; RICE.mesh.castShadow = false; RICE.mesh.receiveShadow = true; RICE.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); scene.add(RICE.mesh); }
  const c = G.cine ? camera.position : PLAYER.pos; RICE.last.copy(c); const M = RICE.mesh, cap = M.instanceMatrix.count; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3(), col = new THREE.Color(); let n = 0;
  const sp = .52 / Math.sqrt(clamp(Q.grass || .5, .35, 1)); RICE.cells = [];
  const pads = SITES.paddies.map((p, i) => ({ p, i, d: Math.hypot(p.x - c.x, p.z - c.z) })).filter(o => o.d < 110).sort((a, b) => a.d - b.d);
  for (const { p, i } of pads) { const k = Math.floor((p.s - .6) / sp); const ox = p.x - (k - 1) * sp / 2, oz = p.z - (k - 1) * sp / 2;
    for (let gx = 0; gx < k && n < cap; gx++) for (let gz = 0; gz < k && n < cap; gz++) { if (riceCut(i, gx, gz)) continue; const h = seaHash(gx * 7 + i * 13, gz * 5 + i);
      const x = ox + gx * sp + (h - .5) * .08, z = oz + gz * sp + (seaHash(gz, gx + i) - .5) * .08; q.setFromAxisAngle(_v1.set(0, 1, 0), h * 40); const sc = .85 + h * .3; s.set(sc, sc * (.9 + seaHash(gx + 3, gz) * .25), sc);
      m.compose(_v2.set(x, p.y + .02, z), q, s); M.setMatrixAt(n, m); col.setRGB(.9 + h * .2, .95 + seaHash(gz + 9, gx) * .1, .85 + h * .15); M.setColorAt(n, col); RICE.cells.push({ i, gx, gz, x, z }); n++; } }
  M.count = n; M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true;
}
// ---- harvest: stand in the paddy and cut the rice around you (with a sickle you cut twice as much)
WORLD_SPOTS.push({ get x() { return PLAYER ? PLAYER.pos.x : 1e9; }, get z() { return PLAYER ? PLAYER.pos.z : 1e9; }, r: 1, prio: 0, get text() { return SAVE.inv && SAVE.inv.weapons.includes('kama') ? 'Reis mit der Sichel ernten' : 'Reis ernten'; },
  cond: () => PLAYER && !PLAYER.mount && inPaddy(PLAYER.pos, .2) >= 0 && RICE.cells.some(c => Math.hypot(c.x - PLAYER.pos.x, c.z - PLAYER.pos.z) < 1.2),
  act: () => harvestRice() });
function harvestRice() {
  const P = PLAYER; const k = SAVE.inv.weapons.includes('kama') ? 1.5 : 1.05; const cut = RICE.cells.filter(c => Math.hypot(c.x - P.pos.x, c.z - P.pos.z) < k); if (!cut.length) return;
  for (const c of cut) { const R = riceSave()[c.i] || (riceSave()[c.i] = { c: {}, day: SAVE.day || 0 }); R.c[c.gx + ',' + c.gz] = 1; R.day = SAVE.day || 0; }
  P.state = 'emote'; P.play('pickup', 1.1); SFX.whoosh && SFX.whoosh(.35); try { for (let i = 0; i < 6; i++) FX.water.emit(P.pos.x + rr(-.6, .6), P.pos.y + .2, P.pos.z + rr(-.6, .6), rr(-.5, .5), rr(.8, 1.6), rr(-.5, .5), rr(.4, .8), .05, .6, .58, .45, .5, -1, .3, .1, 8); } catch (e) { }
  const sheaves = Math.max(1, Math.round(cut.length / 6)); addItem('inaho', sheaves); notify('+' + sheaves + ' Reisgarbe' + (sheaves > 1 ? 'n' : '') + ' – die Bauern kaufen sie für 8 Mon', 'blue'); refreshRice();
}
// ---- dragonflies (aka-tonbo): hover, dart, hover again – over paddies and water by day
function updateTonbo(dt) {
  const c = G.cine ? camera.position : PLAYER.pos; const day = TOD.night < .4;
  if (!RICE.tonbo) { RICE.tonbo = new THREE.InstancedMesh(propMerged('tonbo', { coral: 0xc8341a, liquid: 0xe8eef0, iron: 0x3a1a10 }), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, transparent: true, opacity: .92, side: THREE.DoubleSide }), 40); RICE.tonbo.frustumCulled = false; RICE.tonbo.count = 0; scene.add(RICE.tonbo); }
  const near = SITES.paddies.filter(p => Math.hypot(p.x - c.x, p.z - c.z) < 70);
  const want = day && near.length ? 28 : 0;
  while (RICE.flies.length < want) { const p = near[Math.floor(rand() * near.length)]; RICE.flies.push({ p: V3(p.x + rr(-8, 8), p.y + rr(.6, 1.6), p.z + rr(-8, 8)), t: V3(), wait: rand() * 2, yaw: rand() * TAU, home: p, ph: rand() * 9 }); }
  if (RICE.flies.length > want) RICE.flies.length = want;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3(1.6, 1.6, 1.6); let n = 0;
  for (const f of RICE.flies) { f.ph += dt; f.wait -= dt;
    if (f.wait <= 0) { f.wait = rr(.6, 2.5); f.t.set(f.home.x + rr(-9, 9), f.home.y + rr(.5, 1.8), f.home.z + rr(-9, 9)); for (const k of RICE.kids) if (k.alive && k.pos.distanceTo(f.p) < 2.5) f.t.add(V3(rr(-4, 4), 1, rr(-4, 4))); }
    const d = f.t.clone().sub(f.p); const L = d.length(); if (L > .05) { f.p.addScaledVector(d, Math.min(1, dt * 3.2)); f.yaw = dampAngle(f.yaw, Math.atan2(d.x, d.z), 10, dt); }
    q.setFromEuler(new THREE.Euler(Math.sin(f.ph * 3) * .08, f.yaw, 0)); m.compose(_v2.copy(f.p).setY(f.p.y + Math.sin(f.ph * 9) * .03), q, s); RICE.tonbo.setMatrixAt(n++, m); }
  RICE.tonbo.count = n; RICE.tonbo.instanceMatrix.needsUpdate = true;
}
// ---- farmers working the Aoyama paddies; they buy your sheaves and hand out harvest work
function spawnFarmers() {
  const A = LOC.aoyama; const pads = SITES.paddies.filter(p => Math.hypot(p.x - A.x, p.z - A.z) < 220); if (!pads.length) return;
  for (let k = 0; k < 3; k++) { const p = pads[(k * 5) % pads.length]; const x = p.x + rr(-4, 4), z = p.z + rr(-4, 4);
    const n = makeStoryNPC({ name: ['Bauer Tasuke', 'Bäuerin Okane', 'Bauer Yohei'][k], label: 'Reisbauer', sex: k === 1 ? 'f' : 'm', outfit: 'farmer', job: 'farmer', seed: 700 + k, x, z }); n.job = 'farmer'; n.story = undefined; n.spawn();
    n.where = { pos: V3(x, hAt(x, z), z), yaw: rand() * TAU }; n.paddy = p; n.workT = rand() * 3; n.workPose = k % 2 ? POSES.plant : POSES.hoe;
    if (n.rig) { const t = makeTool('hoe'); if (k % 2 === 0) n.rig.hand.r.add(t); }
    n.scriptUpdate = function (dt) { const W = this.where; this.workT -= dt; if (this.workT <= 0) { this.workT = rr(4, 9); const pp = this.paddy; W.pos.set(pp.x + rr(-pp.s / 2 + 1, pp.s / 2 - 1), 0, pp.z + rr(-pp.s / 2 + 1, pp.s / 2 - 1)); W.pos.y = hAt(W.pos.x, W.pos.z); W.yaw = rand() * TAU; }
      const d = Math.hypot(this.pos.x - W.pos.x, this.pos.z - W.pos.z); if (d > .6) { this.steer(W.pos.x, W.pos.z, .9, dt, { arrive: .5 }); this.scriptPose = null; } else { this.vel.multiplyScalar(.7); this.scriptPose = this.workPose; this.yaw = dampAngle(this.yaw, W.yaw, 2, dt); } };
    n.storyTalk = { label: 'Mit dem Bauern reden', act: async () => { const have = invCount('inaho');
      const i = await showChoices(n.name + ': „Der Reis steht gut dieses Jahr. Hilfst du bei der Ernte?“', [{ t: have ? 'Reisgarben verkaufen (' + have + ' × 8 Mon)' : 'Wie ernte ich?' }, { t: 'Einen Ernteauftrag annehmen (10 Garben → 120 Mon + Ehre)' }, { t: 'Auf Wiedersehen' }]);
      if (i === 0) { if (have) { addItem('inaho', -have); SAVE.money += have * 8; SFX.coins && SFX.coins(); notify('Verkauft: ' + have + ' Reisgarben für ' + have * 8 + ' Mon', 'blue'); n.say && n.say('Dank dir! Das gibt guten Reis für den Winter.'); } else n.say && n.say('Stell dich ins Feld und drück die Aktionstaste. Mit einer Sichel geht es doppelt so schnell.', 5); }
      else if (i === 1) { if (n.riceJobActive) { notify('Du hast bereits einen aktiven Ernteauftrag.', 'red'); return; } n.riceJobActive = true; SAVE.story.flags.riceJob = (SAVE.story.flags.riceJob || 0) + 1; const base = invCount('inaho'); notify('Ernteauftrag: Bring ' + n.name + ' 10 Reisgarben.', 'blue');
        const chk = setInterval(() => { if (!SAVE.story || n.removed) { n.riceJobActive = false; clearInterval(chk); return; } if (invCount('inaho') - base >= 10 && n.alive && n.spawned && n.dist(PLAYER) < 6) { clearInterval(chk); n.riceJobActive = false; addItem('inaho', -10); SAVE.money += 120; addHonor(2); SFX.coins && SFX.coins(); notify('Ernteauftrag erfüllt: +120 Mon, +Ehre', 'blue'); n.say && n.say('Du hast die Hände eines Bauern und das Herz eines Samurai.', 5); } }, 1500); } } };
    RICE.farmers.push(n); }
}
// ---- children chasing dragonflies with insect nets (Aoyama paddies, by day)
function spawnKids() {
  const A = LOC.aoyama; const pads = SITES.paddies.filter(p => Math.hypot(p.x - A.x, p.z - A.z) < 220); if (!pads.length) return; const p0 = pads[0];
  for (let k = 0; k < 3; k++) { const x = p0.x - p0.s / 2 - 1.5 + k * 1.5, z = p0.z - p0.s / 2 - 1.5;
    const n = makeStoryNPC({ name: ['Taro', 'Hanako', 'Jiro'][k], label: 'Kind', sex: k === 1 ? 'f' : 'm', outfit: 'child', child: true, job: 'child', seed: 750 + k, x, z, colors: { top: ['#6a8ac8', '#c86a8a', '#8aa04a'][k] } }); n.job = 'child'; n.story = undefined; n.spawn(); n.talkable = false; n.walkSpeed = 2.6;
    if (n.rig) { const net = propMesh('mushiami', { kelp: 0x8a9a4a, woodD: 0x6a4a2a, white: 0xf0eee6 }); net.rotation.set(Math.PI - .5, 0, 0); n.rig.hand.r.add(net); }
    n.where = { pos: V3(x, hAt(x, z), z), yaw: 0 }; n.chase = null; n.swingT = 0;
    n.scriptUpdate = function (dt) { // run after a dragonfly, swing the net, cheer
      if (!this.chase || rand() < dt * .15) this.chase = RICE.flies[Math.floor(rand() * Math.max(1, RICE.flies.length))] || null;
      const t = this.chase ? this.chase.p : this.where.pos; const d = Math.hypot(this.pos.x - t.x, this.pos.z - t.z);
      let tx = t.x, tz = t.z; const pi = inPaddy(V3(tx, 0, tz), -1.2); if (pi >= 0) { const pp = SITES.paddies[pi]; const ex = tx - pp.x, ez = tz - pp.z; if (Math.abs(ex) > Math.abs(ez)) tx = pp.x + Math.sign(ex) * (pp.s / 2 + 1.1); else tz = pp.z + Math.sign(ez) * (pp.s / 2 + 1.1); } // stay on the dikes
      this.swingT -= dt; if (d < 1.8 && this.swingT <= 0) { this.swingT = 1.6; this.play && this.play('slash1', .9); if (rand() < .3) { this.scriptPose = POSES.cheer; this.say && this.say(pick(['Hab dich!', 'Eine rote Libelle!', 'Da – noch eine!', 'Fast!'])); } }
      if (Math.hypot(this.pos.x - tx, this.pos.z - tz) > .8) { this.steer(tx, tz, 2.6, dt, { arrive: .6 }); if (this.swingT < 1.2) this.scriptPose = null; } else this.vel.multiplyScalar(.7); };
    RICE.kids.push(n); }
}
function despawnList2(L) { for (const n of L) if (!n.removed) { try { n.destroy(); } catch (e) { } } L.length = 0; }
function updatePaddies(dt) {
  const P = PLAYER; if (!P || !SITES.paddies.length) return; fixPaddyWater.done || (fixPaddyWater(), fixPaddyWater.done = true);
  const c = G.cine ? camera.position : P.pos; if (c.distanceTo(RICE.last) > 18) refreshRice();
  if (RICE.mesh) RICE.mesh.visible = !G.indoorFull;
  updateTonbo(dt);
  const A = LOC.aoyama; const nearA = Math.hypot(c.x - A.x - 95, c.z - A.z - 45) < 160; const day = G.hour > 6.5 && G.hour < 18;
  if (nearA && !RICE.on) { RICE.on = true; spawnFarmers(); } else if (!nearA && RICE.on) { RICE.on = false; despawnList2(RICE.farmers); }
  const kidsWant = nearA && day && SAVE.story && ((SAVE.story.mainIdx || 0) >= 2 || G.introRunning || !SAVE.introDone);
  if (kidsWant && !RICE.kidsOn) { RICE.kidsOn = true; spawnKids(); } else if (!kidsWant && RICE.kidsOn) { RICE.kidsOn = false; despawnList2(RICE.kids); }
}
if (DEBUG) window.__RICE = RICE;
