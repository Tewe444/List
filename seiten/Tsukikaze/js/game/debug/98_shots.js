// =============================================================================
//  98 PHOTO STUDIO (debug only, ?debug): stages any character, animal, plant,
//      object or place in front of a fixed camera and grabs the frame – used to
//      build the illustrated catalogue of everything in the game
// =============================================================================
const SHOT = { noGrass: true, cam: null, want: 0, res: null, hold: [], objs: [], hideP: true, hour: null, url: 'http://127.0.0.1:8777/save?n=' };
if (DEBUG) (() => {
  const _uc = updateCamera; updateCamera = function (dt, rdt) { if (SHOT.cam) { camera.position.copy(SHOT.cam.pos); camera.lookAt(SHOT.cam.look); camera.fov = SHOT.cam.fov || 40; camera.near = .05; camera.updateProjectionMatrix(); return; } return _uc(dt, rdt); };
  const _rf = renderFrame; renderFrame = function (dt) {
    const P = PLAYER; const hp = P && P.rig && SHOT.cam && SHOT.hideP; if (hp) P.rig.root.visible = false;
    if (SHOT.cam && (G.paused || UI.modal === 'pause')) { if (UI.screen) closeScreen(); G.paused = false; }
    const ng = SHOT.cam && SHOT.noGrass && GRASS.group; if (ng) GRASS.group.visible = false;
    if (SHOT.hour !== null) G.hour = SHOT.hour;
    for (const h of SHOT.hold) { const a = h.a; if (!a.rig) continue; a.pos.copy(h.p); a.vel && a.vel.set(0, 0, 0); a.yaw = h.yaw; a.rig.root.position.copy(h.p); a.rig.root.rotation.y = h.yaw; a.updateAnim = true; if (a.kind === 'animal') { a.mode = h.mode || 'idle'; a.modeT = 99; a.rearK = 0; a.alertK = 0; a.fear = 0; a.atkTarget = null; } if (h.pose) a.forcePose = h.pose; }
    _rf(dt); if (hp) P.rig.root.visible = true; if (ng) GRASS.group.visible = true;
    if (SHOT.want > 0 && --SHOT.want === 0) { const u = canvas.toDataURL('image/jpeg', .88); const r = SHOT.res; SHOT.res = null; r && r(u); }
  };
})();
SHOT.snap = (name, frames = 8) => new Promise(res => { SHOT.want = frames; SHOT.res = u => fetch(SHOT.url + encodeURIComponent(name), { method: 'POST', body: u }).then(() => res(name)).catch(e => res('ERR ' + e)); });
SHOT.save = (name, obj) => fetch(SHOT.url + encodeURIComponent(name), { method: 'POST', body: JSON.stringify(obj) });
SHOT.clear = () => { for (const h of SHOT.hold) { try { h.a.destroy ? h.a.destroy() : h.a.remove && h.a.remove(); } catch (e) { } } SHOT.hold = []; for (const o of SHOT.objs) { if (o.prop && !o.prop.removed) PHYS.removeProp(o.prop); scene.remove(o.m || o); } SHOT.objs = []; };
SHOT.end = () => { SHOT.clear(); SHOT.cam = null; SHOT.hour = null; };
// studio spot: open flat meadow (Golden Fields) or any given point
SHOT.setStudio = (x, z) => { SHOT.S = V3(x, hAt(x, z), z); return SHOT.S; };
SHOT.frame = (c, R, yaw = .6, pitch = .18, k = 2.4, fov = 35) => { const d = R * k + .3; SHOT.cam = { pos: V3(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d), look: c.clone(), fov }; };
SHOT.bounds = o => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); const c = b.getCenter(V3()); const s = b.getSize(V3()); return { c, R: Math.max(.05, s.length() / 2), s }; };
SHOT.object = (o, opt = {}) => { const S = SHOT.S; o.position.set(S.x, S.y + (opt.lift || 0), S.z); if (opt.rot) o.rotation.set(...opt.rot); scene.add(o); SHOT.objs.push(o); o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; } }); const B = SHOT.bounds(o); SHOT.frame(B.c, B.R, opt.yaw ?? .6, opt.pitch ?? .25, opt.k ?? 2.2, opt.fov ?? 35); return B; };
SHOT.prop = (name, tint = {}, opt = {}) => SHOT.object(propMesh(name, tint), opt);
SHOT.hold1 = (a, opt = {}) => { const S = SHOT.S; const p = V3(S.x + (opt.dx || 0), opt.y ?? S.y, S.z + (opt.dz || 0)); a.teleport && a.teleport(p.x, p.y, p.z); SHOT.hold.push({ a, p, yaw: opt.yaw ?? 0, pose: opt.pose || null }); return a; };
// frame a character (human: ~1.75 m) from the front-left
SHOT.frameActor = (a, opt = {}) => { const S = SHOT.S; const h = opt.h || (a.kind === 'animal' ? Math.max(.3, (a.S.y || .5) * 2 * (a.scale || 1)) : 1.75 * (a.scale || 1)); const L = a.kind === 'animal' ? Math.max(h, (a.S.len || .5) * (a.scale || 1)) : h; const c = V3(S.x + (opt.dx || 0), (opt.y ?? S.y) + h * (opt.cy ?? .55), S.z + (opt.dz || 0)); SHOT.frame(c, L * .6, opt.cyaw ?? .5, opt.pitch ?? .08, opt.k ?? 3.5, opt.fov ?? 32); };
SHOT.npc = (D, opt = {}) => { const S = SHOT.S; const n = makeStoryNPC(Object.assign({ x: S.x, z: S.z, seed: 7 }, D)); if (D.job) { n.job = D.job; n.story = undefined; } n.spawn(); n.talkable = false; n.where = { pos: S.clone(), yaw: 0 }; SHOT.hold1(n, opt); SHOT.frameActor(n, opt); return n; };
SHOT.enemy = (type, opt = {}) => { const S = SHOT.S; const e = new Enemy(type, S.x, S.z, { inactive: true, seed: 11 }); e.spawn(); SHOT.hold1(e, opt); SHOT.frameActor(e, opt); return e; };
SHOT.animal = (sp, opt = {}) => { const S = SHOT.S; PLAYER.teleport(S.x - 45, groundHeightFast(S.x - 45, S.z + 45, hAt(S.x - 45, S.z + 45) + 2), S.z + 45); const a = spawnAnimal(sp, S.x, S.z, { persist: true, yaw: 0, range: 0, tame: true }); if (a.S.cls === 'fish') opt.y = opt.y ?? a.pos.y; SHOT.hold1(a, opt); SHOT.frameActor(a, opt); return a; };
SHOT.tree = (name, v = 0, opt = {}) => { const p = PROTO_BY[name][v]; const m = new THREE.Mesh(p.l0, p.rock ? VEG.matRock : VEG.mat); if (!p.rock) m.customDepthMaterial = vegDepthMaterial(); return SHOT.object(m, Object.assign({ k: 2.3, pitch: .1 }, opt)); };
SHOT.weapon = (id, opt = {}) => { const m = makeWeaponModel(id); return SHOT.object(m, Object.assign({ lift: .9, rot: [0, 0, Math.PI / 2], k: 1.5, pitch: .5 }, opt)); };
// a place: camera at pos looking at look, at a given hour; the player waits nearby so the world streams in
SHOT.view = async (pos, look, hour = 11, wait = 6, fov = 55) => { const P = PLAYER; SHOT.hour = hour; const ax = look.x, az = look.z; P.teleport(ax, groundHeightFast(ax, az, hAt(ax, az) + 3), az); prebuildAt(P.pos); SHOT.cam = { pos: V3(...pos), look: V3(...[look.x, look.y, look.z]), fov }; await sleep(wait); };
// meta data for the catalogue: every animation the rigs know
SHOT.meta = () => { const o = { packs: {}, poses: Object.keys(POSES), an: {}, etypes: {}, jobs: {}, chars: {}, weapons: {}, armors: {}, items: {}, horses: {}, species: SPECIES.map(s => s[0]), btypes: Object.keys(BTYPES), outfits: Object.keys(OUTFITS), props: Object.keys(propData()), loc: {} };
  for (const k in PACKS) { const p = PACKS[k]; o.packs[k] = p && (p.clips ? Object.keys(p.clips) : p.anims ? Object.keys(p.anims) : Object.keys(p)); }
  for (const k in AN) o.an[k] = { name: AN[k].name, cls: AN[k].cls, temper: AN[k].temper || '' }; for (const k in ETYPES) o.etypes[k] = { name: ETYPES[k].name, outfit: ETYPES[k].outfit, weapon: ETYPES[k].weapon, team: ETYPES[k].team, boss: !!ETYPES[k].boss };
  for (const k in JOBS) o.jobs[k] = JOBS[k]; if (typeof CHAR_DEFS !== 'undefined') for (const k in CHAR_DEFS) o.chars[k] = { name: CHAR_DEFS[k].name, label: CHAR_DEFS[k].label, job: CHAR_DEFS[k].job };
  for (const k in WEAPONS) o.weapons[k] = WEAPONS[k]; for (const k in ARMORS) o.armors[k] = { name: ARMORS[k].name, price: ARMORS[k].price, desc: ARMORS[k].desc }; for (const k in ITEMS) o.items[k] = ITEMS[k]; for (const k in HORSES) o.horses[k] = HORSES[k]; for (const k in LOC) o.loc[k] = LOC[k];
  o.clips = Object.keys(K); o.menu = MENU; o.shops = SHOPS; return o; };
if (DEBUG) window.__S = SHOT;
// ------------------------------------------------------------------ the full catalogue run
SHOT.log = []; SHOT.done = 0; SHOT.total = 0; SHOT.running = false;
SHOT.pose = (n, pose) => { n.scriptUpdate = function () { this.vel.set(0, 0, 0); this.scriptPose = pose || null; }; };
SHOT.studioAt = async (x, z, hour = 11) => { SHOT.setStudio(x, z); SHOT.hour = hour; const P = PLAYER; P.teleport(x - 6, groundHeightFast(x - 6, z + 6, hAt(x - 6, z + 6) + 2), z + 6); prebuildAt(P.pos); await sleep(4); };
SHOT.building = async (b, inside) => {
  const P = PLAYER; const H = BTYPES[b.type] ? BTYPES[b.type].H : 3; SHOT.clear();
  if (!inside) { const D = Math.max(b.w, b.d) * 1.25 + 4; let cp = b.local(-b.w * .35, b.d / 2 + D), bestS = -1;
    for (const [lx, lz] of [[-b.w * .35, b.d / 2 + D], [b.w * .35, b.d / 2 + D], [b.w / 2 + D, b.d * .3], [-b.w / 2 - D, b.d * .3], [b.w * .3, -b.d / 2 - D], [0, b.d / 2 + D * 1.4]]) { const c = b.local(lx, lz), o = b.local(0, 0); let free = 0; for (let k = 1; k <= 12; k++) { const t = k / 13; const x = c.x + (o.x - c.x) * t * .8, z = c.z + (o.z - c.z) * t * .8; if (!ARCH.buildings.some(q => q !== b && q.inside && q.inside(V3(x, q.fy + 1, z), 1.2)) && occAt(x, z) < 3) free++; } const sc = free - (waterDepthAt(c.x, c.z) > 0 ? 20 : 0) + (lz > 0 ? .5 : 0); if (sc > bestS) { bestS = sc; cp = c; } } const ch = Math.max(hAt(cp.x, cp.z) + 1.7, b.fy + H * .6); const lk = b.local(0, 0); P.teleport(cp.x, groundHeightFast(cp.x, cp.z, hAt(cp.x, cp.z) + 2), cp.z); prebuildAt(P.pos); SHOT.cam = { pos: V3(cp.x, ch, cp.z), look: V3(lk.x, b.fy + H * .45, lk.z), fov: 50 }; await sleep(3); return; }
  loadInterior(b); const ip = b.local(0, 0); P.teleport(ip.x, b.fy + .1, ip.z); const cp = b.local(-b.w / 2 + .5, b.d / 2 - .6), lk = b.local(b.w * .2, -b.d * .3);
  SHOT.cam = { pos: V3(cp.x, b.fy + 1.65, cp.z), look: V3(lk.x, b.fy + .9, lk.z), fov: 70 }; await sleep(3);
};
SHOT.runAll = async (cats) => {
  if (SHOT.running) return 'busy'; SHOT.running = true; SHOT.log = []; Q.dof = 0; const P = PLAYER; P.immortal = true; const L = []; const add = (cat, id, fn, wait = .8) => { if (!cats || cats.includes(cat)) L.push({ cat, id, fn, wait }); };
  const F = LOC.fields, SX = F.x + 40, SZ = F.z - 30;
  // ---- people
  add('setup', 'studio', async () => { await SHOT.studioAt(SX, SZ); }, 0);
  for (const k in CHAR_DEFS) add('story', k, () => { const n = SHOT.npc(Object.assign({ key: k }, CHAR_DEFS[k], { x: SHOT.S.x, z: SHOT.S.z })); SHOT.pose(n, null); });
  const JOBPOSE = { farmer: 'hoe', fisher: 'fish', smith: 'hammer', woodcutter: 'chop', monk: 'sweep', priestess: 'sweep', housewife: 'scrub', tea: 'offer', barkeep: 'offer', innkeeper: 'ojigi', merchant: 'talkA', armorer: 'inspect', stable: 'arms', guard: 'guard', elder: 'lean', child: 'cheer', sailor: 'carry' };
  for (const j in JOBS) add('job', j, () => { const J = JOBS[j]; const n = SHOT.npc({ name: J.label, label: J.label, job: j, outfit: J.outfit, sex: J.female ? 'f' : 'm', child: !!J.child, old: J.old ? 1 : 0, seed: 40 + Object.keys(JOBS).indexOf(j) }); SHOT.pose(n, POSES[JOBPOSE[j]] || null); if (J.tool && n.rig) { const t = makeTool(J.tool); n.rig.hand.r.add(t); } if (J.weapon && n.rig) { const w = makeWeaponModel(J.weapon); n.rig.hand.r.add(w); } });
  add('job', 'miner', () => { const n = SHOT.npc({ name: 'Bergmann', label: 'Bergmann', sex: 'm', outfit: 'farmer', seed: 601, colors: { top: '#3a3632', pants: '#2a2826' } }); n.job = 'miner'; SHOT.pose(n, POSES.chop); const pk = propMesh('pickaxe'); pk.rotation.set(Math.PI - .15, 0, 0); n.rig.hand.r.add(pk); attachGear(n, 'hachimaki', 'head', [0, .138, .012], { cloth: 0xe8e4d8 }, .86); });
  for (const k in ARMORS) add('armor', k, () => { const A = ARMORS[k]; const n = SHOT.npc({ name: A.name, label: A.name, outfit: A.outfit, sex: 'm', seed: 3, colors: A.colors }); SHOT.pose(n, POSES.guard); });
  for (const t in ETYPES) add('enemy', t, () => { const e = SHOT.enemy(t); e.armed = true; });
  // ---- animals
  for (const sp in AN) if (sp !== 'fish' && sp !== 'koi') add('animal', sp, () => { SHOT.animal(sp); }, 1.2);
  for (const k in HORSES) add('horse', k, () => { const S = SHOT.S; const a = spawnAnimal('horse', S.x, S.z, { persist: true, tame: true, variant: HORSES[k].variant ?? k, name: HORSES[k].name }); SHOT.hold1(a, { yaw: 0 }); SHOT.frameActor(a); }, 1.2);
  // ---- sea creatures & reef (props)
  for (const [id, tint, sc] of [['fish', { skin: 0x9aa8b4 }, .5], ['turtle', { shell: 0x5a4a2a, skin: 0x6a6a4a }, 1], ['crab', { shell: 0xb84a2a }, 1], ['squid', {}, .25], ['tentacle', {}, .25], ['jellyfish', { white: 0xf0d8e8 }, 1], ['ray', { skin: 0x3a3a44, belly: 0xd8d8d0 }, 1], ['coral_a', { coral: 0xd8705e }, 1], ['coral_b', { coral: 0xc85a8a }, 1], ['kelp', {}, 1], ['kelp_giant', {}, 4], ['anemone', {}, 3], ['starfish', { coral: 0xe86030 }, 3], ['urchin', {}, 3], ['wreck', { woodD: 0x3a3a2e, wood: 0x4a4636 }, 1], ['boat', {}, 1]])
    add('sea', id, () => { const m = propMesh(id, tint); m.scale.setScalar(sc); SHOT.object(m, { yaw: .7 }); });
  for (const [sp, S] of Object.entries(FISH_SPECIES)) add('fishsp', sp, () => { const m = propMesh('fish', { skin: S.col }); m.scale.setScalar(S.len * 1.5); SHOT.object(m, { lift: .3, yaw: 1.4, pitch: .2 }); });
  // ---- plants
  for (const [name, , nv] of SPECIES) add('plant', name, () => SHOT.tree(name, 0, { yaw: .5 }), 1);
  for (const id of ['bush', 'azalea', 'kaki']) add('plant', 'p_' + id, () => SHOT.prop(id, {}, { yaw: .6 }));
  add('plant', 'grass', async () => { SHOT.noGrass = false; SHOT.cam = { pos: V3(SHOT.S.x + 3, SHOT.S.y + 1.3, SHOT.S.z + 3), look: V3(SHOT.S.x - 4, SHOT.S.y + .3, SHOT.S.z - 4), fov: 50 }; });
  add('plant', 'grass_end', async () => { SHOT.noGrass = true; }, 0);
  // ---- weapons, tools, items, objects
  for (const id in WEAPONS) if (id !== 'fists') add('weapon', id, () => SHOT.weapon(id));
  for (const k of ['hoe', 'broom', 'hammer', 'axe', 'rod', 'cup']) add('tool', k, () => SHOT.object(makeTool(k), { lift: .5, rot: [-Math.PI / 2, 0, 0], k: 1.6, pitch: .4 }));
  for (const id in ITEMS) add('item', id, () => { const mdl = ITEM_MODEL[id] || (id === 'tea' || id === 'matcha' ? 'cup' : null); if (!mdl) { SHOT.prop('scroll'); return; } const m = propMesh(mdl, ITEM_TINT[id] || {}); if (mdl === 'fish') m.scale.setScalar(.45); SHOT.object(m, { yaw: .6, pitch: .45, k: 2.4 }); if (mdl === 'cup') { const l = propMesh('liquid', { liquid: id === 'matcha' ? 0x6a9a3a : 0x8a6a2a }); l.position.set(SHOT.S.x, SHOT.S.y + .07, SHOT.S.z); scene.add(l); SHOT.objs.push(l); } });
  for (const id of ['tray', 'bowl', 'tokkuri', 'teaset', 'stall', 'campfire', 'shelf', 'scroll', 'desk', 'torch', 'rack', 'toro', 'netfold', 'netopen', 'ore', 'chunk', 'crow_do', 'hachimaki', 'sugegasa', 'apron', 'rice_hill', 'inaho', 'tonbo', 'mushiami', 'kumonosu', 'abura_tsubo', 'metsubushi', 'koishi']) add('object', id, () => { const m = propMesh(id, id === 'tonbo' ? { coral: 0xc8341a, liquid: 0xe8eef0, iron: 0x3a1a10 } : id === 'rice_hill' ? { leaf: 0x7a8a34, ore: 0xc8a44a } : id === 'abura_tsubo' ? { glaze: 0x8a5a3a } : {}); if (id === 'netopen') m.scale.setScalar(1.2); if (id === 'tonbo') m.scale.setScalar(4); SHOT.object(m, { yaw: .6 }); });
  // ---- buildings: one of each type, outside and inside
  const seen = new Set(); for (const b of ARCH.buildings) { if (seen.has(b.type)) continue; seen.add(b.type); add('building', b.type, () => SHOT.building(b, false), .5); add('interior', b.type, () => SHOT.building(b, true), .5); }
  // ---- places (every location) & biomes
  for (const k in LOC) add('place', k, async () => { SHOT.clear(); const Lc = LOC[k]; const h = Lc.h ?? hAt(Lc.x, Lc.z); const d = Math.max(60, Lc.r * 1.05); const cx = Lc.x + d * .7, cz = Lc.z + d * .7; const cy = Math.max(hAt(cx, cz) + 8, h + Math.max(25, Lc.r * .45)); await SHOT.view([cx, cy, cz], V3(Lc.x, h + 4, Lc.z), 10.5, 6, 55); }, .5);
  add('place', 'night_seiryu', async () => { const Lc = LOC.seiryu; await SHOT.view([Lc.x + 40, Lc.h + 14, Lc.z + 60], V3(Lc.x, Lc.h + 4, Lc.z), 21.5, 6, 60); }, .5);
  add('biome', 'sea_kelp', async () => { const p = SHOT.findZone('kelp'); if (!p) return; PLAYER.teleport(p.x, -1, p.z); refreshReef(PLAYER.pos); SHOT.hour = 11; const fl = hAt(p.x, p.z); SHOT.cam = { pos: V3(p.x, Math.min(-1.5, fl + 4), p.z), look: V3(p.x + 10, fl + 3, p.z + 6), fov: 65 }; await sleep(5); }, .5);
  add('biome', 'sea_reef', async () => { const p = SHOT.findZone('reef'); if (!p) return; PLAYER.teleport(p.x, -1, p.z); refreshReef(PLAYER.pos); SHOT.hour = 11; const fl = hAt(p.x, p.z); SHOT.cam = { pos: V3(p.x, Math.min(-.8, fl + 2.2), p.z), look: V3(p.x + 8, fl + .5, p.z + 5), fov: 65 }; await sleep(5); }, .5);
  SHOT.total = L.length; SHOT.done = 0;
  for (const it of L) { try { SHOT.cur = it.cat + '_' + it.id; if (it.cat !== 'grass_end') { } await it.fn(); if (it.wait > 0) { await sleep(it.wait); await SHOT.snap(it.cat + '_' + it.id); } SHOT.log.push([it.cat, it.id, 'ok']); } catch (e) { SHOT.log.push([it.cat, it.id, 'ERR ' + (e.message || e)]); } SHOT.done++; if (!['place', 'biome', 'building', 'interior', 'setup'].includes(it.cat)) SHOT.clear(); if (it.cat === 'interior') { for (const b of ARCH.buildings) if (b.loaded) unloadInterior(b); await SHOT.studioAt(SX, SZ); } }
  await SHOT.save('shotlog', SHOT.log); SHOT.end(); SHOT.running = false; return SHOT.log.length;
};
SHOT.findZone = kind => { for (let r = 200; r < HALF; r += 60) for (let a = 0; a < TAU; a += .15) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (seaZone(x, z) === kind && seaZone(x + 15, z + 15) === kind && seaZone(x - 15, z - 15) === kind) return { x, z }; } return null; };
// ------------------------------------------------------------------ activities with the player in view
SHOT.runActs = async () => {
  const P = PLAYER; SHOT.hideP = false; P.immortal = true; Q.dof = 0; SHOT.hour = 11; const res = [];
  const go = async (x, z, w = 3) => { if (P.mount) P.dismount(); P.state = 'move'; P.forcePose = null; P.teleport(x, groundHeightFast(x, z, hAt(x, z) + 2), z); prebuildAt(P.pos); await sleep(w); };
  const fp = (yaw = 2.4, k = 3.2, h = 1.75, pitch = .15) => { SHOT.frame(V3(P.pos.x, P.pos.y + h * .5, P.pos.z), h * .6, P.yaw + yaw, pitch, k, 40); };
  const shot = async (n, w = 1.2) => { await sleep(w); await SHOT.snap('act_' + n); res.push(n); SHOT.clear(); setHandItem(P, null); P.forcePose = null; P.state = 'move'; P.crouch = false; };
  const beachP = () => { const b = beachSpot(); return b; };
  const T = async (n, f) => { try { await f(); } catch (e) { res.push(n + ' ERR ' + e.message); } };
  // ordering food: teahouse interior, menu open, waitress at the counter
  await T('essen', async () => { const b = ARCH.buildings.find(x => x.type === 'teahouse'); loadInterior(b); const ip = b.local(0, 0); await go(ip.x, ip.z, 3); P.teleport(ip.x, b.fy + .1, ip.z);
    const seat = (b.anchors.sit || [])[0]; if (seat) sitAt(seat, false); setHandItem(P, 'dango'); P.play('eatBowl', .4, { hold: true });
    const k = propMesh('tray'); k.position.set(P.pos.x + Math.sin(P.yaw) * .55, P.pos.y + .02, P.pos.z + Math.cos(P.yaw) * .55); scene.add(k); SHOT.objs.push(k); const c = propMesh('cup'); c.position.copy(k.position).setY(k.position.y + .03); scene.add(c); SHOT.objs.push(c);
    SHOT.cam = { pos: V3(P.pos.x + Math.sin(P.yaw + 2.2) * 2.4, P.pos.y + 1.5, P.pos.z + Math.cos(P.yaw + 2.2) * 2.4), look: V3(P.pos.x, P.pos.y + .5, P.pos.z), fov: 55 }; await shot('essen', 2);
    LIFE.seat = null; b.loaded && unloadInterior(b); });
  await T('trinken', async () => { await go(SHOT.S.x, SHOT.S.z); setHandItem(P, 'sake'); P.play('drinkCup', .3, { hold: true }); fp(2.6, 2.6); await shot('trinken', 1.4); });
  await T('angeln', async () => { const b = beachP(); await go(b.x, b.z); P.yaw = b.sea; setHandItem(P, 'rod'); P.play('rodCast', .5, { hold: true }); fp(2.5, 3.6); await shot('angeln', 1.6); });
  await T('netzfischen', async () => { const b = beachP(); await go(b.x, b.z, 1); P.yaw = b.sea; setHandItem(P, 'castnet'); P.play('netCast', .5, { hold: true }); fp(2.3, 3.6); await shot('netzfischen', 1.4); });
  await T('speerfischen', async () => { const b = beachP(); const x = b.x + Math.sin(b.sea) * 5, z = b.z + Math.cos(b.sea) * 5; await go(x, z, 1); P.yaw = b.sea; setHandItem(P, 'fishspear'); P.play('spear', .4, { hold: true }); fp(2.3, 3.6); await shot('speerfischen', 1.4); });
  await T('boot', async () => { const Mo = SEA.moor; SAVE.boat = { x: Mo.x, z: Mo.z, yaw: Mo.dir }; placeBoat(); await go(Mo.x - Math.sin(Mo.dir) * 3, Mo.z - Math.cos(Mo.dir) * 3, 2); boardBoat(); await sleep(1.5); const B = SEA.boat; SHOT.cam = { pos: V3(B.x + Math.sin(B.yaw + 1.2) * 7, 3, B.z + Math.cos(B.yaw + 1.2) * 7), look: V3(B.x, .6, B.z), fov: 50 }; await shot('boot', 1.5); if (P.boat) leaveBoat(P); P.boat = null; P.state = 'move'; if (P.ch) PHYS.setCharEnabled(P.ch, true); });
  await T('bergbau', async () => { const o = (LIFE.ore || [])[0] || LOC.mine; await go(o.x + 1.2, o.z + .4, 3); P.yaw = Math.atan2(o.x - P.pos.x, o.z - P.pos.z); setHandItem(P, 'pickaxe'); P.play('mine', .5, { hold: true }); fp(2.0, 3.2); await shot('bergbau', 1.6); });
  await T('lagerfeuer', async () => { const c = (SITES.campfires || [])[0]; if (!c) return; await go(c.x + 1.6, c.z, 3); P.yaw = Math.atan2(c.x - P.pos.x, c.z - P.pos.z); P.forcePose = CROUCH; setHandItem(P, 'yakizakana'); SHOT.cam = { pos: V3(c.x - 3, P.pos.y + 1.6, c.z + 2.6), look: V3(c.x + .6, P.pos.y + .4, c.z), fov: 50 }; SHOT.hour = 20.5; await shot('lagerfeuer', 2.5); SHOT.hour = 11; });
  await T('reiten', async () => { await go(SHOT.S.x, SHOT.S.z); const h = spawnAnimal('horse', P.pos.x + 2, P.pos.z, { persist: true, tame: true }); await sleep(1); P.mountOn(h); for (let i = 0; i < 20 && P.state !== 'ride'; i++) await sleep(.2); await sleep(2); SHOT.cam = { pos: V3(P.pos.x + 4, P.pos.y + 1.2, P.pos.z + 4), look: V3(P.pos.x, P.pos.y + .2, P.pos.z), fov: 45 }; await shot('reiten', 1.5); P.dismount && P.dismount(); await sleep(1.5); h.destroy && h.destroy(); });
  await T('klettern', async () => { const K = LOC.kazeyama; let best = null; for (let r = 30; r < 260 && !best; r += 6) for (let a = 0; a < TAU; a += .1) { const x = K.x + Math.cos(a) * r, z = K.z + Math.sin(a) * r; const h0 = hAt(x, z), h1 = hAt(x - Math.cos(a) * 1.5, z - Math.sin(a) * 1.5); if (h1 - h0 > 2.2 && waterDepthAt(x, z) <= 0) { best = { x, z, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }; break; } }
    if (best) { await go(best.x, best.z, 2); P.yaw = best.yaw; P.st = 100; tryStartClimb(P, true); await sleep(1.2); } fp(2.6, 3.6, 1.75, .1); await shot('klettern', .6); if (P.climb) endClimb(P); });
  await T('schleichen', async () => { await go(SHOT.S.x, SHOT.S.z); const e = new Enemy('bandit', P.pos.x + Math.sin(P.yaw) * 1.4, P.pos.z + Math.cos(P.yaw) * 1.4, { inactive: true, yaw: P.yaw }); e.spawn(); SHOT.hold.push({ a: e, p: e.pos.clone(), yaw: P.yaw }); P.crouch = true; P.forcePose = CROUCH; fp(2.1, 3.4); await shot('schleichen', 1.4); });
  await T('kampf', async () => { await go(SHOT.S.x, SHOT.S.z); const e = new Enemy('samurai', P.pos.x + Math.sin(P.yaw) * 2.2, P.pos.z + Math.cos(P.yaw) * 2.2, { inactive: true, yaw: P.yaw + Math.PI }); e.spawn(); e.armed = true; SHOT.hold.push({ a: e, p: e.pos.clone(), yaw: P.yaw + Math.PI }); P.equipWeapon && P.equipWeapon('w1'); P.draw && P.draw(); P.play('slash2', .3, { hold: true }); e.play && e.play('parried', .3, { hold: true }); SHOT.frame(V3(P.pos.x + Math.sin(P.yaw) * 1.1, P.pos.y + .9, P.pos.z + Math.cos(P.yaw) * 1.1), 1.6, P.yaw + 1.7, .15, 2.6, 45); await shot('kampf', 1.6); });
  await T('reisernte', async () => { const p = SITES.paddies[0]; await go(p.x - p.s / 2 + 2, p.z - p.s / 2 + 2, 3); P.yaw = Math.PI / 4; P.play('pickup', .4, { hold: true }); SHOT.hour = 10; SHOT.cam = { pos: V3(p.x - p.s / 2 - 1.5, p.y + 2, p.z - p.s / 2 - 1.5), look: V3(P.pos.x + 1, P.pos.y + .6, P.pos.z + 1), fov: 50 }; await shot('reisernte', 2.5); });
  await T('libellen', async () => { const p = SITES.paddies[0]; await go(p.x - p.s / 2 - 2, p.z - p.s / 2 - 2, 2); SHOT.hideP = true; SHOT.cam = { pos: V3(p.x - p.s / 2 - 6, p.y + 2.2, p.z - p.s / 2 - 5), look: V3(p.x - p.s / 2, p.y + .8, p.z - p.s / 2 + 2), fov: 50 }; await shot('libellen', 6); SHOT.hideP = false; });
  await T('staub', async () => { const b = SITES.home; SAVE.dust = SAVE.dust || {}; SAVE.dust[b.id] = { lvl: .9, t: SAVE.day || 0 }; const ip = b.local(0, 0); await go(ip.x, ip.z, 1); P.teleport(ip.x, b.fy + .1, ip.z); await sleep(2.5); const br = makeTool('broom'); P.rig.hand.r.add(br); P.forcePose = POSES.sweep; for (let i = 0; i < 8; i++) puff(P.pos.clone().add(V3(Math.sin(P.yaw) * .8, 0, Math.cos(P.yaw) * .8)), 10, 1.3); SHOT.cam = { pos: b.local(-b.w / 2 + .5, b.d / 2 - .5).add(V3(0, 1.9, 0)), look: V3(P.pos.x, P.pos.y + .8, P.pos.z), fov: 62 }; await shot('staub', 1.5); br.parent && br.parent.remove(br); SAVE.dust[b.id] = { lvl: 0, t: SAVE.day || 0 }; });
  await T('bibliothek', async () => { const lib = (SITES.byKey.castle || []).find(b => b.type === 'kura'); if (!lib) return; loadInterior(lib); const ip = lib.local(0, 0); await go(ip.x, ip.z, 1); P.teleport(ip.x, lib.fy + .1, ip.z); SHOT.hideP = true; SHOT.cam = { pos: lib.local(lib.w * .3, lib.d * .38).add(V3(0, 1.7, 0)), look: lib.local(-lib.w * .1, -lib.d / 2).add(V3(0, 1.2, 0)), fov: 62 }; await shot('bibliothek', 3); SHOT.hideP = false; unloadInterior(lib); });
  await T('handel', async () => { await go(LOC.seiryu.x, LOC.seiryu.z); openShop('master'); await sleep(1.5); res.push('handel_ui'); });
  return res;
};
SHOT.closeUI = () => { if (UI.screen) closeScreen(); };
SHOT.orderUI = () => { const b = ARCH.buildings.find(x => x.type === 'teahouse'); orderFood(b); };
SHOT.choHanUI = () => choHan();
SHOT.shopUI = t => openShop(t || 'master');
SHOT.screen = n => openScreen(n);
SHOT.izTest = async () => { const iz = ARCH.buildings.find(b => b.type === 'izakaya' && b.settle === 'umibe') || ARCH.buildings.find(b => b.type === 'izakaya'); loadInterior(iz); const ip = iz.local(0, 0); PLAYER.teleport(ip.x, iz.fy + .1, ip.z); SHOT.hideP = true; SHOT.hour = 12.5;
  const seats = (iz.anchors.sit || []); seats.forEach((p, k) => { const n = makeStoryNPC({ name: 'Gast', sex: k % 2 ? 'f' : 'm', outfit: k % 2 ? 'woman' : 'farmer', seed: 400 + k, x: p.x, z: p.z, y: p.y }); n.spawn(); n.talkable = false; n.where = { pos: p.clone(), pose: p.stool ? SIT_STOOL : SEIZA, yaw: p.yaw }; n.teleport(p.x, p.y, p.z); n.yaw = p.yaw || 0; n.settled = n.where; n.sitK = 1; n.floorY = p.y; SHOT.hold.push({ a: n, p: p.clone(), yaw: p.yaw || 0 }); });
  SHOT.cam = { pos: iz.local(-iz.w * .35, -iz.d * .35).add(V3(0, 1.7, 0)), look: iz.local(iz.w * .2, iz.d * .2).add(V3(0, 1.1, 0)), fov: 55 }; await sleep(3); await SHOT.snap('dbg_iz1');
  SHOT.cam = { pos: iz.local(iz.w * .4, iz.d * .42).add(V3(0, 2.2, 0)), look: iz.local(-iz.w * .1, -iz.d * .1).add(V3(0, .5, 0)), fov: 60 }; await sleep(1.5); await SHOT.snap('dbg_iz2'); return seats.length; };
