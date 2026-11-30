// =============================================================================
//  13 STORY ENGINE: save games, async mission runner with checkpoints,
//                   objectives & markers, story characters, cinematics
//                   (camera shots, occlusion cut-out, subtitles, voice),
//                   talk scenes and choices with lasting consequences
// =============================================================================
// ------------------------------------------------------------ save games
let _beachSpot = null;
function beachSpot() { // dry sand a few metres above the waterline, facing the sea
  if (_beachSpot) return _beachSpot; const b = LOC.beach; let sea = 0, lo = 1e9; for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; const h = hAt(b.x + Math.sin(a) * 120, b.z + Math.cos(a) * 120); if (h < lo) { lo = h; sea = a; } }
  let x = b.x, z = b.z; for (let k = 0; k < 120 && hAt(x, z) > .9; k++) { x += Math.sin(sea) * 2; z += Math.cos(sea) * 2; } x -= Math.sin(sea) * 5; z -= Math.cos(sea) * 5;
  _beachSpot = { x, y: hAt(x, z), z, sea }; return _beachSpot;
}
function newSave(slot = 0) {
  const bs = beachSpot(); const b = { x: bs.x - 6, z: bs.z + 10 }; const y = hAt(b.x + 6, b.z - 10);
  return {
    v: 3, slot, created: Date.now(), saved: 0, playTime: 0, name: (SETTINGS.char && SETTINGS.char.name) || 'Kaito', day: 1, hour: 6.3, weather: 'clear',
    pos: { x: b.x + 6, y, z: b.z - 10 }, yaw: 0, hp: 0, money: 15, xp: 0, level: 1, skillPts: 1, honor: 0,
    stats: { str: 0, vit: 0, end: 0, agi: 0, bow: 0, stealth: 0, kills: 0, parries: 0, assassinations: 0 },
    skills: {}, mastery: {}, masteryLv: {},
    equip: { w1: null, w2: null, bow: null, gun: null, armor: 'wanderer', cur: 'fists', throw: 'kunai', arrowType: 'arrows' },
    inv: { weapons: [], armors: ['wanderer'], items: { onigiri: 2 } },
    horses: [], horse: null, horsePos: null, dog: false, dogName: null,
    checkpoint: { x: b.x + 6, y, z: b.z - 10 },
    story: { mainIdx: 0, step: 0, started: false, done: [], flags: {}, log: [] },
    side: { id: null, step: 0, done: [], counters: {}, bounty: null },
    world: { outposts: new Array(8).fill(false), discovered: {} },
    introDone: false,
  };
}
function setSave(data) { for (const slot of ['main', 'side']) { const s = typeof STORY !== 'undefined' && STORY[slot]; if (s) { s.cx.cancelled = true; try { s.cx.cleanup(false); } catch (e) {} STORY[slot] = null; } } if (typeof G !== 'undefined') G.cine = false; for (const k of Object.keys(SAVE)) delete SAVE[k]; Object.assign(SAVE, newSave(data.slot || 0), data); SAVE.story = Object.assign(newSave().story, data.story || {}); SAVE.world = Object.assign(newSave().world, data.world || {}); SAVE.side = Object.assign(newSave().side, data.side || {}); }
function saveGame(silent) {
  if (G.mode !== 'play' || !PLAYER || !PLAYER.alive || G.cine && !silent) return false;
  const P = PLAYER, src = P.mount || P; SAVE.pos = { x: src.pos.x, y: src.pos.y + .2, z: src.pos.z }; SAVE.yaw = P.yaw; SAVE.hp = P.hp; SAVE.hour = G.hour; SAVE.weather = WEATHER.kind; SAVE.saved = Date.now(); SAVE.name = SETTINGS.char.name; SAVE.char = Object.assign({}, SETTINGS.char);
  const h = ACTORS.find(a => a.horseKey && a.horseKey === SAVE.horse); if (h) SAVE.horsePos = { x: h.pos.x, z: h.pos.z };
  try { localStorage.setItem('tk_save_' + SAVE.slot, JSON.stringify(SAVE)); localStorage.setItem('tk_last', String(SAVE.slot)); } catch (e) { notify('Speichern fehlgeschlagen (Speicher voll?)', 'red'); return false; }
  if (!silent) notify('Spiel gespeichert.', 'blue'); return true;
}
function readSave(slot) { try { const s = localStorage.getItem('tk_save_' + slot); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function listSaves() { const out = []; for (let i = 0; i < 4; i++) { const s = readSave(i); out.push(s ? { slot: i, name: s.name, level: s.level, mission: (MAIN[s.story.mainIdx] || { title: 'Freies Spiel' }).title, saved: s.saved, play: s.playTime, honor: s.honor } : { slot: i, empty: true }); } return out; }
function deleteSave(slot) { try { localStorage.removeItem('tk_save_' + slot); } catch (e) { } }
function lastSlot() { const v = +(localStorage.getItem('tk_last') || -1); return readSave(v) ? v : listSaves().find(s => !s.empty)?.slot ?? -1; }
// ---------------------------------------------------------- async waits
class Abort extends Error { constructor() { super('abort'); } }
const WAITS = [];
function waitFor(fn, tok) { return new Promise((res, rej) => WAITS.push({ fn, res, rej, tok })); }
function waitSec(s, tok) { let t = 0; return waitFor(dt => (t += dt) >= s, tok); }
function updateWaits(dt) { for (let i = WAITS.length - 1; i >= 0; i--) { const w = WAITS[i]; if (!w) continue; if (w.tok && w.tok.cancelled) { WAITS.splice(i, 1); w.rej(new Abort()); continue; } let r; try { r = w.fn(dt); } catch (e) { WAITS.splice(i, 1); w.rej(e); continue; } if (r) { WAITS.splice(i, 1); w.res(r); } } }
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// ----------------------------------------------------- mission context
class Ctx {
  constructor(slot) { this.slot = slot; this.cancelled = false; this.spawned = []; this.spots = []; this.cleanups = []; this.marker = null; this.boss = null; }
  check() { if (this.cancelled) throw new Abort(); }
  until(fn, maxSec) { this.check(); if (!maxSec) return waitFor(fn, this); let t = 0; return waitFor(dt => { t += dt; return t > maxSec || fn(dt); }, this); }
  wait(s) { this.check(); return waitSec(s, this); }
  obj(text, pos = null, o = {}) { this.check(); this.objText = text; this.marker = pos ? { pos: pos.isVector3 ? pos : V3(pos.x, pos.y || 0, pos.z), r: o.r, label: o.label, actor: o.actor } : o.actor ? { pos: o.actor.pos, actor: o.actor, label: o.label } : null; if (STORY.track === this.slot || !STORY[STORY.track]) setObjective(this); if (text && !o.silent) SFX.objective(); }
  async goto(pos, r = 6, text, o = {}) { this.obj(text, pos, o); await this.until(() => PLAYER.alive && d2(PLAYER.pos, pos) < r && (!o.inside || o.inside.inside(PLAYER.pos, .3)) && (!o.y || Math.abs(PLAYER.pos.y - pos.y) < o.y)); }
  async reach(actor, r = 3, text) { this.obj(text, actor.pos, { actor }); await this.until(() => PLAYER.alive && actor.dist(PLAYER) < r); }
  enemy(type, x, z, o = {}) { const e = new Enemy(type, x, z, o); e.mission = this; this.spawned.push(e); if (o.spawn !== false && d2(e.pos, PLAYER.pos) < Q.charDist) e.spawn(); return e; }
  animal(sp, x, z, o = {}) { const a = sp === 'horse' ? new Horse(x, z, o) : new Animal(sp, x, z, o); a.wild = false; a.mission = this; this.spawned.push(a); a.spawn(); return a; }
  npc(o) { const n = makeStoryNPC(o); n.mission = this; this.spawned.push(n); n.spawn(); return n; }
  async killAll(list, text, o = {}) { this.obj(text, o.pos || null, { actor: list.find(e => e.alive) }); await this.until(() => { const alive = list.filter(e => e.alive && !e.data.surrendered && !e.data.spared && !e.removed); if (alive.length && this.marker && (!this.marker.actor || !this.marker.actor.alive)) this.marker.actor = alive[0]; if (o.count) $('mObj').textContent = text + ' (' + (list.length - alive.length) + '/' + list.length + ')'; return alive.length === 0; }); }
  async talk(lines, o = {}) { this.check(); await talkScene(lines, this, o); this.check(); }
  async cine(shots, o = {}) { this.check(); await CINE.play(shots, this, o); this.check(); }
  async choice(title, opts) { this.check(); const r = await showChoices(title, opts, this); this.check(); return r; }
  spot(pos, text, r = 2.4, o = {}) { const s = { x: pos.x, y: pos.y, z: pos.z, r, text, done: false, act: null, ctx: this, prio: o.prio }; s.act = () => { const i = MISSION_SPOTS.indexOf(s); if (i >= 0) MISSION_SPOTS.splice(i, 1); s.done = true; if (o.onAct) o.onAct(s); }; MISSION_SPOTS.push(s); this.spots.push(s); return s; }
  async interact(pos, text, objText, r = 2.4) { this.obj(objText || text, pos); const s = this.spot(pos, text, r); await this.until(() => s.done); }
  bossBar(e) { this.boss = e; STORY.boss = e; }
  async survive(sec, text) { let t = sec; this.obj(text); await this.until(dt => { t -= dt; $('mObj').textContent = text + ' – ' + Math.ceil(Math.max(0, t)) + ' s'; return t <= 0; }); }
  async fadeTo(pos, yaw, o = {}) { this.check(); await fadeTo(1, o.t || .6); const P = PLAYER; if (P.mount) P.dismount(); P.teleport(pos.x, pos.y ?? groundHeightFast(pos.x, pos.z, (pos.y ?? hAt(pos.x, pos.z)) + 1), pos.z); if (yaw !== undefined) { P.yaw = yaw; CAM.yaw = yaw + Math.PI; } P.vel.set(0, 0, 0); if (o.hour !== undefined) { G.hour = o.hour; updateTimeOfDay(1); refreshEnv(); } prebuildAt(pos); await waitSec(.3); await fadeTo(0, o.t || .6); this.check(); }
  checkpoint(pos) { const p = pos || PLAYER.pos; SAVE.checkpoint = { x: p.x, y: p.y, z: p.z }; }
  cleanup(done) { for (const a of this.spawned) if (!a.removed && !(done && a.keepAfter)) a.destroy(); this.spawned = []; for (const s of this.spots) { const i = MISSION_SPOTS.indexOf(s); if (i >= 0) MISSION_SPOTS.splice(i, 1); } this.spots = []; for (const f of this.cleanups) try { f(done); } catch (e) { } this.cleanups = []; if (STORY.boss && STORY.boss.mission === this) STORY.boss = null; }
}
function prebuildAt(p) { const c = camera.position.clone(); camera.position.set(p.x, hAt(p.x, p.z) + 2, p.z); camera.updateMatrixWorld(); for (let k = 0; k < 30; k++) if (!updateTerrain(30)) break; updateVegetation(0, true); updateInteriors(p, [p]); camera.position.copy(c); }
// --------------------------------------------------------- the runner
const STORY = { main: null, side: null, track: 'main', boss: null, startMarker: null };
function setObjective(cx) { const slot = cx.slot; const m = STORY[slot] && STORY[slot].m; $('mKind').textContent = slot === 'main' ? 'Hauptmission · ' + (m ? m.act : '') : 'Nebenmission'; $('mTitle').textContent = m ? m.title : '—'; $('mObj').textContent = cx.objText || ''; $('mission').classList.toggle('side', slot !== 'main'); }
function clearObjective() { const other = STORY.main || STORY.side; if (other) { STORY.track = other.cx.slot; setObjective(other.cx); return; } $('mKind').textContent = 'Freies Spiel'; $('mTitle').textContent = SAVE.story.mainIdx < MAIN.length ? 'Nächstes Kapitel: ' + MAIN[SAVE.story.mainIdx].title : 'Hoshijima ist frei'; $('mObj').textContent = SAVE.story.mainIdx < MAIN.length ? MAIN[SAVE.story.mainIdx].hint || 'Folge der goldenen Markierung.' : 'Erkunde die Insel, befreie Außenposten, hilf den Menschen.'; }
async function runMission(m, slot, step = 0) {
  const cx = new Ctx(slot); STORY[slot] = { m, cx, step }; STORY.track = slot;
  if (slot === 'main') { SAVE.story.started = true; SAVE.story.step = step; } else { SAVE.side.id = m.id; SAVE.side.step = step; }
  if (step === 0) { showBanner(slot === 'main' ? m.act : 'Nebenmission', m.title); SFX.missionStart(); journalLog(m.title + ' – ' + (m.desc || '')); }
  setObjective(cx);
  try {
    if (m.setup) m.setup(cx);
    for (let i = step; i < m.steps.length; i++) {
      STORY[slot].step = i; if (slot === 'main') SAVE.story.step = i; else SAVE.side.step = i;
      if (i > step || step > 0) { cx.checkpoint(); }
      await m.steps[i](cx); cx.check();
      if (i < m.steps.length - 1) setTimeout(() => saveGame(true), 50);
    }
    if (!STORY[slot] || STORY[slot].cx !== cx) return; cx.cleanup(true); STORY[slot] = null;
    if (slot === 'main') {
      SAVE.story.done.push(m.id);
      if (SAVE.story.done.includes('m01') && SAVE.story.done.includes('m02') && window.SkyAchievement) window.SkyAchievement.complete(2);
      SAVE.story.mainIdx++; SAVE.story.step = 0; SAVE.story.started = false;
    }
    else { SAVE.side.done.push(m.id); SAVE.side.id = null; SAVE.side.step = 0; }
    if (m.reward) giveReward(m.reward); showBanner(slot === 'main' ? 'Kapitel abgeschlossen' : 'Nebenmission abgeschlossen', m.title); SFX.missionDone();
    syncGarrisons(); updateStoryWorld(); clearObjective(); setTimeout(() => saveGame(true), 1500);
  } catch (e) { cx.cleanup(false); if (!(e instanceof Abort)) { console.error(e); showErr('Mission: ' + (e.stack || e.message)); if (STORY[slot] && STORY[slot].cx === cx) STORY[slot] = null; STORY.errT = G.time + 8; clearObjective(); } }
}
function giveReward(r) { if (r.money) { SAVE.money += r.money; notify('+' + r.money + ' Mon', 'blue'); } if (r.xp) addXP(r.xp); if (r.items) for (const k in r.items) { addItem(k, r.items[k]); notify(ITEMS[k].name + ' ×' + r.items[k], 'blue'); } if (r.weapon && !SAVE.inv.weapons.includes(r.weapon)) { SAVE.inv.weapons.push(r.weapon); notify('Neue Waffe: ' + WEAPONS[r.weapon].name, 'blue'); } if (r.armor && !SAVE.inv.armors.includes(r.armor)) { SAVE.inv.armors.push(r.armor); notify('Neue Rüstung: ' + ARMORS[r.armor].name, 'blue'); } if (r.skill) { SAVE.skillPts += r.skill; notify('+' + r.skill + ' Fähigkeitspunkt' + (r.skill > 1 ? 'e' : ''), 'blue'); } }
function restartMissions() { // after the player died: rerun current steps from their checkpoints
  for (const slot of ['main', 'side']) { const s = STORY[slot]; if (!s) continue; s.cx.cancelled = true; s.cx.cleanup(false); runMission(s.m, slot, s.step); }
}
function abandonSide() { const s = STORY.side; if (!s) return; s.cx.cancelled = true; s.cx.cleanup(false); STORY.side = null; SAVE.side.id = null; notify('Nebenmission abgebrochen.'); clearObjective(); }
function updateStoryStart(dt) { // main mission start markers
  if (STORY.main || G.cine || !SAVE.introDone || !PLAYER || !PLAYER.alive || G.time < (STORY.errT || 0)) { STORY.startMarker = null; return; }
  const m = MAIN[SAVE.story.mainIdx]; if (!m) { STORY.startMarker = null; return; }
  if (SAVE.story.started) { runMission(m, 'main', SAVE.story.step || 0); return; }
  const p = typeof m.start === 'function' ? m.start() : m.start; STORY.startMarker = { pos: p, label: m.title };
  if (m.auto || d2(PLAYER.pos, p) < (m.startR || 7) && (!m.cond || m.cond())) runMission(m, 'main', 0);
}
function journalLog(t) { SAVE.story.log.unshift({ d: SAVE.day, t }); if (SAVE.story.log.length > 60) SAVE.story.log.length = 60; }
BUS.on('respawn', () => restartMissions());
// ------------------------------------------------------ story characters
const CHARS = {}; // key -> NPC
const CHAR_DEFS = {
  sobei: { name: 'Sōbei', label: 'Alter Fischer', sex: 'm', outfit: 'fisher', old: .8, seed: 11, beard: 'beard_full', hair: 'hair_short', colors: { top: '#3a4a5a', hair: '#c8c4bc' } },
  chiyo: { name: 'Chiyo', label: 'Deine Mutter', sex: 'f', outfit: 'woman', old: .5, seed: 12, hair: 'hair_bun', colors: { top: '#4a3a5a', obi: '#8a6a3a', hair: '#5a4a3a' } },
  hana: { name: 'Hana', label: 'Deine Schwester', sex: 'f', outfit: 'woman', seed: 13, height: .9, hair: 'hair_long', colors: { top: '#c86a7a', obi: '#f0d8a0', hair: '#0c0b0a' } },
  genzo: { name: 'Genzō', label: 'Ältester von Aoyama', sex: 'm', outfit: 'noble', old: .9, seed: 14, beard: 'beard_full', hair: 'hair_topknot', colors: { top: '#3a3a2a', haori: '#2a2420', hair: '#e8e4dc' } },
  heikichi: { name: 'Heikichi', label: 'Reisbauer', sex: 'm', outfit: 'farmer', seed: 15, colors: { top: '#6a5a3a' } },
  gonbei: { name: 'Gonbei', label: 'Schmied von Aoyama', sex: 'm', outfit: 'farmer', seed: 16, muscle: .9, beard: 'beard_mustache', colors: { top: '#3a2a1a' } },
  aoi: { name: 'Aoi', label: 'Miko des Windschreins', sex: 'f', outfit: 'woman', seed: 17, hair: 'hair_long', colors: { top: '#f4f0ea', pants: '#b8201a', obi: '#b8201a', hair: '#0c0b0a' } },
  yuki: { name: 'Yuki', label: 'Informantin', sex: 'f', outfit: 'ronin', seed: 18, hair: 'hair_tied', colors: { top: '#1a2030', pants: '#2a2a3a', hair: '#0c0b0a' }, weapon: 'wakizashi' },
  ume: { name: 'Ume', label: 'Wirtin der Izakaya', sex: 'f', outfit: 'woman', old: .3, seed: 19, colors: { top: '#6a2a3a' } },
  kiyo: { name: 'Kiyo', label: 'Pferdezüchterin', sex: 'f', outfit: 'farmer', seed: 20, hair: 'hair_tied', colors: { top: '#5a4a3a', pants: '#3a3020' } },
  isamu: { name: 'Meister Isamu', label: 'Alter Schwertmeister', sex: 'm', outfit: 'samurai', old: .95, seed: 21, beard: 'beard_goatee', hair: 'hair_topknot', colors: { top: '#e8e4da', haori: '#2a2a2a', hair: '#e8e4dc' }, weapon: 'katana' },
  kayo: { name: 'Mutter Kayo', label: 'Älteste von Ashihara', sex: 'f', outfit: 'woman', old: .95, seed: 22, colors: { top: '#3a4a3a' } },
  sayo: { name: 'Sayo', label: 'Anführerin des Widerstands', sex: 'f', outfit: 'samurai', seed: 23, hair: 'hair_tied', colors: { top: '#2a3a5a', pants: '#1a1a2a' }, weapon: 'naginata' },
  hoshino: { name: 'Fürst Hoshino', label: 'Herr von Hoshijima', sex: 'm', outfit: 'noble', seed: 24, hair: 'hair_topknot', colors: { top: '#1a2a5a', haori: '#d8b46a' } },
  takamori: { name: 'Hayate Takamori', label: 'Dein Vater', sex: 'm', outfit: 'samurai', old: .55, seed: 25, beard: 'beard_full', hair: 'hair_topknot', colors: { top: '#3a2a22', haori: '#6a120c', hair: '#5a5a5a' } },
  kenta: { name: 'Kenta', label: 'Fischerjunge', sex: 'm', outfit: 'child', seed: 26, child: true },
  takeshi_n: { name: 'Takeshi', label: 'Rōnin', sex: 'm', outfit: 'ronin', seed: 27, beard: 'beard_full', hair: 'hair_wild', weapon: 'kurokiri' },
  kuroyuri_n: { name: 'Kuroyuri', label: 'Die Schwarze Lilie', sex: 'f', outfit: 'ninja', seed: 28, weapon: 'wakizashi' },
  karasu_n: { name: 'Karasu', label: 'Ehemaliger Bandit', sex: 'm', outfit: 'bandit', seed: 29, hair: 'hair_wild', beard: 'beard_full', colors: { band: '#8a1a10' } },
  kanetsugu: { name: 'Meister Kanetsugu', label: 'Schwertschmied von Seiryū', sex: 'm', outfit: 'townsman', old: .7, seed: 30, beard: 'beard_goatee' },
};
function charSpecFor(D) {
  const sp = randomHumanSpec(RNG(D.seed * 977), { sex: D.sex, outfit: D.outfit, age: D.child ? 'child' : undefined });
  sp.old = D.old || 0; if (D.hair !== undefined) sp.hair = D.hair; if (D.beard !== undefined) sp.beard = D.beard; if (D.muscle) sp.muscle = D.muscle; if (D.height) sp.height = D.height;
  if (D.child) { sp.height = .62; sp.child = true; sp.beard = null; }
  for (const k in D.colors || {}) if (sp.colors[k]) sp.colors[k].set(D.colors[k]);
  sp.pieces = sp.pieces.filter(p => p !== 'kasa' && p !== 'jingasa'); return sp;
}
function makeStoryNPC(o) {
  const D = typeof o === 'string' ? Object.assign({ key: o }, CHAR_DEFS[o]) : o; const sp = D.spec || charSpecFor(D);
  const n = new NPC({ name: D.name, job: D.job || 'elder', spec: sp, x: D.x ?? 0, z: D.z ?? 0, y: D.y, team: D.team || 'civil', hp: D.hp || 120 });
  n.J = Object.assign({}, JOBS[D.job || 'elder'], { label: D.label, shop: D.shop || null, weapon: D.weapon || null, tool: null }); n.story = D.key; n.scripted = true; n.data.brave = true; n.walkSpeed = 1.5;
  n.where = null; n.scriptUpdate = function (dt) { storyNPCStep(this, dt); };
  return n;
}
// stand -> squat -> seated pose over ~1 s instead of popping into the pose
function sitBlend(n, target, dt) {
  if (!target) return null; n.sitK = Math.min(1, (n.sitK || 0) + dt * 1.1); const k = n.sitK; if (k >= 1) return target;
  const out = n._sitOut || (n._sitOut = copyPose(RELAX, pose({}))); const mid = POSES.kneel || target;
  if (k < .5) return mixPose(RELAX, mid, ease(k * 2), out); return mixPose(mid, target, ease((k - .5) * 2), out);
}
function storyNPCStep(n, dt) {
  const W = n.where; n.scriptPose = null; if (!W) { n.vel.multiplyScalar(.8); return; }
  if (n.follow) { const P = PLAYER; const d = n.dist(P); if (d > 3) n.steer(P.pos.x, P.pos.z, d > 8 ? 4.2 : 1.6, dt, { arrive: 2.5 }); else n.vel.multiplyScalar(.8); if (d > 60) { const b = camForward().negate(); n.teleport(P.pos.x + b.x * 6, hAt(P.pos.x + b.x * 6, P.pos.z + b.z * 6), P.pos.z + b.z * 6); } return; }
  // settled at a posed spot: stay put (no shoving by neighbours), sit down smoothly once
  if (n.settled === W && Math.hypot(n.pos.x - W.pos.x, n.pos.z - W.pos.z) < 1.4) { n.vel.set(0, 0, 0); n.pos.x = damp(n.pos.x, W.pos.x, 3, dt); n.pos.z = damp(n.pos.z, W.pos.z, 3, dt); if (W.yaw !== undefined) n.yaw = dampAngle(n.yaw, W.yaw, 4, dt); else if (PLAYER && n.dist(PLAYER) < 6) n.faceTo(PLAYER.pos.x, PLAYER.pos.z, 2, dt); n.scriptPose = sitBlend(n, W.pose, dt); if (W.floor) n.floorY = W.pos.y; return; }
  if (n.settled && n.settled !== W) { if (n.settled.pose && n.sitK >= 1) n.unsit = { pose: n.settled.pose, k: 0 }; n.settled = null; n.sitK = 0; }
  if (n.unsit) { const U = n.unsit; U.k += dt * 1.1; n.vel.set(0, 0, 0); if (U.k >= 1) n.unsit = null; else { const out = n._sitOut || (n._sitOut = copyPose(RELAX, pose({}))); const mid = POSES.kneel || U.pose; n.scriptPose = U.k < .5 ? mixPose(U.pose, mid, ease(U.k * 2), out) : mixPose(mid, RELAX, ease((U.k - .5) * 2), out); return; } }
  const tgt = n.routeTarget({ pos: W.pos, b: W.b }); const tp = tgt.pos || tgt; const final = tp === W.pos;
  const arrived = n.steer(tp.x, tp.z, W.run ? 4 : n.walkSpeed, dt, { arrive: final ? .4 : .5 });
  if (final && arrived && W.pose) { n.settled = W; n.sitK = 0; }
  if (final && arrived) { n.vel.multiplyScalar(.6); if (W.yaw !== undefined) n.yaw = dampAngle(n.yaw, W.yaw, 4, dt); else if (PLAYER && n.dist(PLAYER) < 6) n.faceTo(PLAYER.pos.x, PLAYER.pos.z, 3, dt); n.scriptPose = W.pose || null; if (W.floor) n.floorY = W.pos.y; }
  else n.floorY = null;
}
function placeChar(key, where) { // where: {pos, b, pose, yaw}
  let n = CHARS[key]; if (!n || n.removed) { n = CHARS[key] = makeStoryNPC(key); n.persist = true; }
  if (!n.alive) return n; n.where = where; n.follow = false; const far = d2(n.pos, where.pos) > 25 && (!n.spawned || n.dist(PLAYER) > 40); if (far) n.teleport(where.pos.x, where.pos.y ?? hAt(where.pos.x, where.pos.z), where.pos.z); if (where.b) n.curB = where.b.inside(n.pos) ? where.b : null; return n;
}
function hideChar(key) { const n = CHARS[key]; if (n && !n.removed) { n.destroy(); } delete CHARS[key]; }
function inside(b, lx = 0, lz = 0, o = {}) { return Object.assign({ pos: b.local(lx, lz), b }, o); }
// where everyone lives at the current point of the story
function updateStoryWorld() {
  const S = SAVE.story, F = S.flags, i = S.mainIdx; const A = LOC.aoyama;
  if (SITES.home) placeChar('chiyo', inside(SITES.home, -1.5, -1, { pose: SEIZA }));
  if (F.hanaFree) placeChar('hana', inside(SITES.home, 1.5, -.5, { pose: SEIZA })); else hideChar('hana');
  if (SITES.elder) placeChar('genzo', inside(SITES.elder, 0, -1.5, { pose: SEIZA }));
  const sh = LOC.shiohama; const sobeiHut = STORY.sobeiHut || (STORY.sobeiHut = (SITES.byKey.shiohama || []).filter(b => b.type === 'fishhut').sort((a, b) => Math.hypot(a.x - LOC.beach.x, a.z - LOC.beach.z) - Math.hypot(b.x - LOC.beach.x, b.z - LOC.beach.z))[0] || null);
  if (sobeiHut) { const bs = beachSpot(); placeChar('sobei', i <= 0 ? { pos: V3(bs.x - Math.sin(bs.sea) * 14, 0, bs.z - Math.cos(bs.sea) * 14) } : inside(sobeiHut, 0, -.6, { pose: SEIZA })); }
  placeChar('kenta', { pos: V3(sh.x + 12, 0, sh.z + 30) });
  if (!STORY.heikPaddy) STORY.heikPaddy = (SITES.paddies || []).filter(p => Math.hypot(p.x - A.x, p.z - A.z) < 400).sort((a, b) => Math.hypot(a.x - A.x, a.z - A.z) - Math.hypot(b.x - A.x, b.z - A.z))[0] || { x: A.x + 40, z: A.z + 80, y: hAt(A.x + 40, A.z + 80) };
  placeChar('heikichi', { pos: V3(STORY.heikPaddy.x + 2, STORY.heikPaddy.y || hAt(STORY.heikPaddy.x, STORY.heikPaddy.z), STORY.heikPaddy.z + 2), pose: POSES.plant });
  const smith = (SITES.byKey.aoyama || []).find(b => b.type === 'smith'); if (smith) placeChar('gonbei', inside(smith, 0, 0, { pose: POSES.arms }));
  if (F.fatherFree && smith) placeChar('takamori', { pos: smith.doorWorld.clone().add(V3(2, 0, 1)), pose: POSES.arms }); else if (!F.fatherFree) hideChar('takamori');
  if (SITES.shrine) placeChar('aoi', { pos: SITES.spots.shrineFront.clone(), pose: POSES.pray });
  const U = (SITES.byKey.umibe || []); const iz = U.find(b => b.type === 'izakaya');
  if (iz) { placeChar('ume', inside(iz, 0, -iz.d * .25, { pose: POSES.arms })); if (!F.yukiDead) placeChar('yuki', F.yukiFollow ? { pos: PLAYER.pos.clone() } : inside(iz, iz.w * .3, iz.d * .2, { pose: SIT_STOOL })); if (F.yukiFollow && CHARS.yuki) CHARS.yuki.follow = true; }
  const ranch = (SITES.byKey.ranch || []).find(b => b.type === 'stable'); if (ranch) placeChar('kiyo', { pos: ranch.doorWorld.clone().add(V3(3, 0, 2)), pose: POSES.arms });
  const ym = LOC.yumura; const on = (SITES.onsen || [])[0]; placeChar('isamu', on ? { pos: V3(on.x, on.y - .55, on.z), pose: SEIZA, floor: true } : { pos: V3(ym.x, 0, ym.z) });
  const ash = (SITES.byKey.ashihara || [])[0]; if (ash) placeChar('kayo', inside(ash, 0, 0, { pose: SEIZA }));
  const sr = (SITES.byKey.seiryu || []); const tea = sr.find(b => b.type === 'teahouse'); if (tea && i >= 13) placeChar('sayo', inside(tea, 0, -tea.d * .2, { pose: SEIZA })); else hideChar('sayo');
  const smithS = sr.find(b => b.type === 'smith'); if (smithS) placeChar('kanetsugu', inside(smithS, 0, 0, { pose: POSES.arms }));
  if (F.castleFreed && LOC.castle.keep) placeChar('hoshino', { pos: LOC.castle.keep.clone(), pose: SEIZA, floor: true }); else hideChar('hoshino');
  if (F.karasuSpared && i >= 6 && i <= 7) { const kr = U.find(b => b.type === 'machiya'); if (kr) placeChar('karasu_n', { pos: kr.doorWorld.clone(), pose: POSES.arms }); } else hideChar('karasu_n');
  if (F.takeshiForgiven && i >= 12) { const c = LOC.castle; placeChar('takeshi_n', { pos: V3(c.gate.x + 6, 0, c.gate.z + 6), pose: POSES.arms }); } else if (!F.takeshiForgiven) hideChar('takeshi_n');
  if (F.kuroyuriSpared && i >= 9 && iz) placeChar('kuroyuri_n', inside(iz, -iz.w * .3, iz.d * .2, { pose: SIT_STOOL })); else hideChar('kuroyuri_n');
  // liberated towns: Iron Moon guards turn into Hoshino guards
  for (const a of ACTORS) if (a.kind === 'npc' && a.job === 'guard' && a.data.moonGuard && SAVE.story.flags[a.settle + 'Free']) { a.data.moonGuard = false; a.name = 'Wache des Fürsten'; }
}
// ------------------------------------------------------- story dialogue
STORY.npcTalk = function (n) {
  const F = SAVE.story.flags, i = SAVE.story.mainIdx;
  if (n.storyTalk) return n.storyTalk;
  const L = (lines) => ({ label: 'Über die Lage sprechen', act: () => talkScene(lines.map(l => [l[0] === 'P' ? 'P' : n, l[1]]), null, { npc: n }) });
  switch (n.story) {
    case 'chiyo': return F.hanaFree ? L([['n', 'Ihr seid beide zurück … Ich habe jeden Tag am Schrein gebetet.'], ['P', 'Ich gehe nicht wieder fort, Mutter. Nicht, bevor dies vorbei ist.'], ['n', 'Dein Vater wäre stolz. Iss etwas, bevor du gehst.']]) : L([['n', 'Bring sie nach Hause, mein Kind. Und komm selbst zurück.']]);
    case 'hana': return L(F.fatherFree ? [['n', 'Vater ist zurück! Er schmiedet Tag und Nacht. Er sagt, er schuldet dir ein Schwert.']] : [['n', 'Ich hatte solche Angst im Bauch dieses Schiffes … aber ich wusste, du kommst.'], ['P', 'Ruh dich aus, Hana. Niemand rührt dich mehr an.']]);
    case 'genzo': return L(i < 4 ? [['n', 'Die Krähen nehmen unseren Reis und nennen es Steuer. Ihr Lager liegt östlich der Goldenen Felder.']] : [['n', 'Seit du zurück bist, wagen die Bauern wieder zu lachen.'], ['n', 'Pass auf dich auf, ' + SAVE.name + '. Ein Dorf braucht seine Helden lebend.']]);
    case 'sobei': return L([['n', 'Das Meer gibt und das Meer nimmt. Dich hat es zurückgegeben – vergiss das nicht.'], ['n', 'Und schwimm nie zu weit raus. Da draußen jagen die Haie.']]);
    case 'kenta': return L([['n', 'Bist du wirklich ein Samurai? Kannst du mir zeigen, wie man pariert?'], ['P', 'Blocke im letzten Moment, Kenta. Nicht früher.'], ['n', 'Im letzten Moment … ich übe das mit einem Stock!']]);
    case 'gonbei': return { label: 'Schmiede (Handeln)', act: () => openShop('smith', n) };
    case 'kanetsugu': return { label: 'Meisterschmiede (Handeln)', act: () => openShop('master', n) };
    case 'kiyo': return SAVE.story.done.includes('m10') ? { label: 'Pferde kaufen', act: () => openShop('horses', n) } : L([['n', 'Meine besten Pferde wurden gestohlen. Wenn du mir hilfst, vergesse ich das nie.']]);
    case 'isamu': return i > 10 ? { label: 'Training (Fähigkeiten)', act: () => openScreen('skills') } : L([['n', 'Ein Schwert, das nicht zögert, ist ein Schwert, das zu früh schneidet.']]);
    case 'aoi': return L([['n', 'Der Wind erinnert sich an alles, was du tust.'], ['n', SAVE.honor > 30 ? 'Er weht dir freundlich entgegen.' : SAVE.honor < -30 ? 'Er ist kalt geworden um dich.' : 'Noch hat er sich nicht entschieden.']]);
    case 'yuki': return L(i < 9 ? [['n', 'In Umibe hat jede Wand Ohren. Und manche Ohren haben Messer.']] : [['n', 'Kuroyuri und ich … wir haben uns einmal geschworen, nie gegeneinander zu kämpfen. Schwüre altern schlecht.']]);
    case 'takamori': return { label: 'Mit deinem Vater sprechen', act: () => talkScene([[n, 'Ich habe dich in jener Nacht fallen sehen. Ich dachte, ich hätte dich verloren.'], ['P', 'Das Meer wollte mich nicht, Vater.'], [n, 'Dann will dich der Wind. Geh – und bring den Mond zu Fall.']], null, { npc: n }) };
    case 'hoshino': return L([['n', 'Ich stehe in deiner Schuld, Hayate. Ganz Hoshijima steht es.']]);
    case 'sayo': return L([['n', 'Der Widerstand hat Augen in jeder Gasse. Sag, wenn du bereit bist.']]);
    case 'ume': return { label: 'Izakaya (Handeln)', act: () => openShop('bar', n) };
  }
  return null;
};
// ------------------------------------------------------------ cinematics
const CINE = { cam: { pos: V3(0, 50, 0), look: V3(0, 0, 1), fov: 50 }, active: false, skip: false, skipT: 0, skipCooldown: 0, skipTransition: false, revealSkip: false, tok: null };
const _cp = V3(), _cl = V3();
const vget = v => typeof v === 'function' ? v() : v;
function cineGlide(dur = 1.2) { CINE.fromPos = camera.position.clone(); CINE.fromLook = camera.position.clone().add(camera.getWorldDirection(V3()).multiplyScalar(10)); CINE.blend = 1; CINE.blendDur = dur; }
// skip ring: hold Space/Enter/pad button (or press and hold the ring itself); runs every frame, independent of what the cutscene is doing
const SKIP_C = 163.36;
function skipFade(opacity) { const el = $('skipFade'); if (el) el.style.opacity = String(clamp(opacity, 0, 1)); }
function cineSkipTick(rdt) {
  const ring = $('skipRing'); if (!ring) return;
  if (!CINE.active) { if (CINE.skipT) { CINE.skipT = 0; ring.style.strokeDashoffset = SKIP_C; } skipFade(0); return; }
  if (CINE.skipCooldown > 0) { CINE.skipCooldown = Math.max(0, CINE.skipCooldown - rdt); CINE.skipT = 0; ring.style.strokeDashoffset = SKIP_C; return; }
  if (INPUT.down('skip') || CINE.ptr) CINE.skipT += rdt; else CINE.skipT = Math.max(0, CINE.skipT - rdt * 2);
  const progress = Math.min(1, CINE.skipT / 1);
  if (progress >= .7) skipFade((progress - .7) / .3); else skipFade(0);
  if (progress >= 1 && !CINE.skip) { CINE.skip = true; CINE.skipTransition = true; CINE.revealSkip = true; CINE.skipCooldown = 1; skipFade(1); }
  ring.style.strokeDashoffset = SKIP_C * (1 - progress);
}
{ const h = $('skipHint'); if (h) { h.addEventListener('pointerdown', e => { CINE.ptr = true; e.preventDefault(); }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) h.addEventListener(ev, () => { CINE.ptr = false; }); } }
function cineBegin() { if (!G.cine && G.mode === 'play' && !G.introRunning && PLAYER && PLAYER.spawned && G.time > 3) cineGlide(1.3); G.cine = true; CINE.active = true; CINE.skip = false; CINE.skipT = 0; CINE.skipCooldown = 0; CINE.skipTransition = false; CINE.revealSkip = false; skipFade(0); document.body.classList.add('cine'); hideDialogue(); setPrompt(null); CAM.lock = null; if (PLAYER) { PLAYER.aiming = false; POST.focus = 0; $('crosshair').classList.remove('on'); } }
function cineEnd() { G.cine = false; CINE.active = false; CINE.skipCooldown = 0; CINE.skipTransition = false; CINE.revealSkip = false; skipFade(0); document.body.classList.remove('cine'); subtitle(null); GU.uCutR.value = 0; GU.uHideBid.value = -1; POST.dof.on = 0; if (PLAYER) { CAM.yaw = PLAYER.yaw + Math.PI; CAM.pitch = .2; } }
function subtitle(name, text) { const s = $('sub'); if (!text) { s.classList.remove('on'); return; } $('subName').textContent = name || ''; $('subText').textContent = text; s.classList.add('on'); }
function lineDur(text) { return clamp(1.1 + text.length * .045, 1.8, 6.5); }
CINE.play = async function (shots, cx, o = {}) {
  const outer = !CINE.active; if (outer) cineBegin(); const tok = cx || { cancelled: false };
  try {
    let first = true;
    for (const s of shots) {
      if (tok.cancelled) throw new Abort();
      if (CINE.skipTransition) { CINE.skipTransition = false; CINE.skip = false; }
      // soft cut: dip to black, change time/weather/stream the new place unseen, then fade back in (no pops, no flicker)
      if (o.dissolve && !first && !CINE.skip && !s.hard) await fadeTo(1, .32);
      if (s.on) await s.on();
      if (CINE.skip && !s.must) { if (s.after) try { await s.after(); } catch (e) { console.error(e); } continue; }
      s._fadeIn = !!(o.dissolve && !first && !s.hard); first = false;
      await runShot(s, tok);
    }
  } finally { if (o.dissolve) fadeTo(0, .3); if (outer && !o.keep) cineEnd(); }
};
async function runShot(s, tok) {
  const dur = s.dur || 4; let t = 0; const subs = s.sub ? (Array.isArray(s.sub[0]) ? s.sub : [s.sub]) : []; let si = -1, st = 0;
  if (s.hour !== undefined) { G.hour = s.hour; updateTimeOfDay(1); refreshEnv(); }
  if (s.weather) setWeather(s.weather, true);
  const P0 = vget(s.from || s.pos), L0 = vget(s.lookFrom || s.look);
  if (s.warm !== false && P0) { prebuildAt(P0); const P1 = s.to ? vget(s.to) : null; if (P1 && P1.distanceTo(P0) > 40) prebuildAt(P1); prebuildAt(P0); }
  if (s.hide !== undefined) GU.uHideBid.value = s.hide;
  if (s._fadeIn) { let fr = 0; await waitFor(() => ++fr > 4); fadeTo(0, .55); }   // let a few frames settle under the black before revealing
  if (CINE.revealSkip) { CINE.revealSkip = false; await sleep(.08); skipFade(0); }
  POST.dof.on = s.dof ? 1 : 0; if (s.dof) { POST.dof.range = s.dof.range || 8; }
  await waitFor(dt => {
    if (tok.cancelled) return true; t += dt;
    const k = (s.ease || ease)(clamp(t / dur, 0, 1));
    if (s.orbit) { const O = s.orbit; const c = vget(O.c); const a = lerp(O.a0, O.a1, k); const r = lerp(O.r0 ?? O.r, O.r1 ?? O.r, k); const h = lerp(O.h0 ?? O.h, O.h1 ?? O.h, k); _cp.set(c.x + Math.cos(a) * r, c.y + h, c.z + Math.sin(a) * r); _cl.copy(c).add(V3(0, O.lh || 0, 0)); }
    else { const p0 = vget(s.from || s.pos), p1 = vget(s.to || s.from || s.pos); _cp.copy(p0).lerp(p1, k); const l0 = vget(s.lookFrom || s.look), l1 = vget(s.lookTo || s.look); _cl.copy(l0).lerp(l1, k); }
    if (s.track) { const a = vget(s.track); if (a && a.pos) _cl.lerp(_v1.copy(a.pos).setY(a.pos.y + (s.trackH ?? 1.5)), s.trackK ?? 1); }
    if (s.shake) { _cp.x += Math.sin(G.rtime * 31) * s.shake * .05; _cp.y += Math.sin(G.rtime * 23) * s.shake * .05; }
    const gh = hAt(_cp.x, _cp.z) + .4; if (_cp.y < gh && !s.indoor) _cp.y = gh;
    if (!s.indoor) { for (let it = 0; it < 24; it++) { let hit = false; for (let i = 2; i < 15; i++) { const t = i / 16; const x = _cp.x + (_cl.x - _cp.x) * t, z = _cp.z + (_cl.z - _cp.z) * t, y = _cp.y + (_cl.y - _cp.y) * t; if (hAt(x, z) + .5 > y) { hit = true; break; } } if (!hit) break; _cp.y += 1.5; } }
    if (!s.cut && !s.noClip && !s.orbit) { const dv = _v1.copy(_cp).sub(_cl); const L = dv.length(); if (L > .5 && L < 14) { dv.divideScalar(L); const o = _v2.copy(_cl).addScaledVector(dv, .35); const hh = PHYS.ray(o, dv, L - .35); if (hh) { const t = hh.d; if (t < L - .35) _cp.copy(o).addScaledVector(dv, Math.max(.2, t - .25)); } } }
    CINE.cam.pos.copy(_cp); CINE.cam.look.copy(_cl); CINE.cam.fov = s.fov1 !== undefined ? lerp(s.fov ?? 45, s.fov1, k) : (s.fov ?? 45);
    GU.uCutA.value.copy(_cp); GU.uCutB.value.copy(_cl); GU.uCutR.value = s.cut ?? 0;
    if (s.dof) POST.dof.dist = _cp.distanceTo(_cl);
    if (s.every) try { s.every(dt, t); } catch (e) { console.error(e); }
    // subtitles
    if (subs.length) { st -= dt; if (st <= 0 && si < subs.length - 1) { si++; const [nm, tx] = subs[si]; subtitle(nm, tx); st = lineDur(tx); if (SETTINGS.audio.tts) speak(tx, nm && /Yuki|Hana|Chiyo|Aoi|Kiyo|Sayo|Ume|Kayo|Kuroyuri|Mutter/.test(nm) ? 1.25 : .82); } }
    if (INPUT.pressed('interact') || INPUT.pressed('attack') || INPUT.pressed('jump')) { if (subs.length && si < subs.length - 1) st = 0; }
    return CINE.skip || t >= Math.max(dur, subs.length ? 0 : 0) && (si >= subs.length - 1 && st <= 0 || !subs.length);
  });
  if (subs.length) subtitle(null);
  if (s.after) await s.after();
}
// talk scene: alternating over-the-shoulder shots, auto-advance (or press)
async function talkScene(lines, cx, o = {}) {
  const P = PLAYER; const outer = !CINE.active; if (outer) cineBegin(); const tok = cx || { cancelled: false };
  const npcOf = l => l[0] === 'P' ? P : l[0] && l[0].pos ? l[0] : o.npc || null;
  const first = lines.map(npcOf).find(a => a && a !== P) || o.npc;
  if (first && P.alive) { P.vel.set(0, 0, 0); if (P.state !== 'sit' && P.state !== 'sleep' && !P.mount) P.state = 'cine'; first.state = first.kind === 'npc' ? 'talking' : first.state; }
  try {
    for (const l of lines) {
      if (tok.cancelled) throw new Abort(); if (CINE.skip) break;
      const spk = npcOf(l); const other = spk === P ? first : P; const text = l[1]; const nm = spk === P ? SAVE.name : spk ? spk.name : (l[0] || '');
      if (l[2]) await l[2]();
      if (spk && other && spk.pos && other.pos) {
        const mid = _v1.copy(spk.pos).lerp(other.pos, .5); const dir = _v2.set(spk.pos.x - other.pos.x, 0, spk.pos.z - other.pos.z); const dl = dir.length() || 1; dir.divideScalar(dl); const side = _v3.set(-dir.z, 0, dir.x);
        const eye = (spk.scale || 1) * 1.55; const cam = other.pos.clone().addScaledVector(dir, -.9).addScaledVector(side, .55 * (spk === P ? -1 : 1)); cam.y = other.pos.y + eye + .08;
        const look = spk.pos.clone(); look.y += eye - .05; const indoor = G.inBuilding || spk.curB;
        if (o.fixed) { CINE.cam.pos.copy(o.fixed.pos); CINE.cam.look.copy(o.fixed.look); CINE.cam.fov = o.fixed.fov || 58; cam.copy(o.fixed.pos); look.copy(o.fixed.look); } else { if (l !== lines[0] && CINE.cam.pos.distanceTo(cam) > .3) cineGlide(.65); CINE.cam.pos.copy(cam); CINE.cam.look.copy(look); CINE.cam.fov = 38; } GU.uCutA.value.copy(cam); GU.uCutB.value.copy(look); GU.uCutR.value = 0;
        if (spk !== P) { spk.faceTo(other.pos.x, other.pos.z, 30, 1); spk.lookAt = other.pos; } else { P.yaw = Math.atan2(other.pos.x - P.pos.x, other.pos.z - P.pos.z); }
        if (spk.rig) spk.rig.talk = lineDur(text) * .8; if (spk.kind === 'npc' && spk.state !== 'talking') spk.state = 'talking';
        if (spk.play && spk !== P && rand() < .3 && spk.kind === 'npc') spk.play(rand() < .5 ? 'wave' : 'ojigi', .8);
      } else if (!spk) { /* narrator */ }
      subtitle(nm, text); SFX.voice(spk && spk.spec ? spk.spec.sex : 'm', text.length); if (SETTINGS.audio.tts) speak(text, spk && spk.spec && spk.spec.sex === 'f' ? 1.25 : .82);
      let t = 0; const dur = lineDur(text);
      await waitFor(dt => { t += dt; return tok.cancelled || CINE.skip || t > dur || t > .35 && (INPUT.pressed('interact') || INPUT.pressed('attack') || INPUT.pressed('jump')); });
    }
  } finally {
    subtitle(null); if (first && first.kind === 'npc' && first.state === 'talking') first.state = 'idle'; if (P.state === 'cine') P.state = 'move';
    if (outer) cineEnd();
  }
}
// ---------------------------------------------------------------- choices
function showChoices(title, opts, tok) {
  return new Promise((res, rej) => {
    const box = $('choices'); box.innerHTML = ''; G.choosing = true; if (title) subtitle('', title);
    let sel = 0; const btns = [];
    const done = i => { G.choosing = false; box.innerHTML = ''; subtitle(null); clearInterval(iv); SFX.uiSelect(); res(i); };
    opts.forEach((o, i) => { const b = document.createElement('button'); const tag = o.tag === 'honor' ? '<span class="tag tHonor">EHRE</span>' : o.tag === 'shadow' ? '<span class="tag tShadow">SCHATTEN</span>' : o.tag ? '<span class="tag tNeutral">' + o.tag + '</span>' : ''; b.innerHTML = '<b>' + (i + 1) + '</b>' + o.t + tag + (o.d ? '<small>' + o.d + '</small>' : ''); b.style.animationDelay = (i * .08) + 's'; b.onclick = () => done(i); box.appendChild(b); btns.push(b); });
    const mark = () => btns.forEach((b, i) => b.classList.toggle('sel', i === sel)); mark();
    unlockPointer();
    const iv = setInterval(() => {
      if (tok && tok.cancelled) { G.choosing = false; box.innerHTML = ''; clearInterval(iv); rej(new Abort()); return; }
      for (let i = 0; i < opts.length; i++) if (INPUT.keys['Digit' + (i + 1)]) { done(i); return; }
      const m = INPUT.move(); if (INPUT.pad) { if (m.y < -.6 && !iv.l) { sel = (sel + 1) % opts.length; mark(); iv.l = 1; } else if (m.y > .6 && !iv.l) { sel = (sel + opts.length - 1) % opts.length; mark(); iv.l = 1; } else if (Math.abs(m.y) < .3) iv.l = 0; if (INPUT.padBtn[0] && !iv.a) { done(sel); return; } iv.a = INPUT.padBtn[0]; }
    }, 50);
  });
}
// ---------------------------------------------------------------- markers
function markerList() {
  const out = [];
  for (const slot of ['main', 'side']) { const s = STORY[slot]; if (!s || !s.cx.marker) continue; const mk = s.cx.marker; const p = mk.actor && mk.actor.alive ? mk.actor.pos : mk.pos; out.push({ pos: p, kind: slot, label: mk.label || s.m.title, track: STORY.track === slot }); }
  if (STORY.startMarker) out.push({ pos: STORY.startMarker.pos, kind: 'start', label: STORY.startMarker.label, track: !STORY.side });
  for (const q of SIDEQ.boardMarkers ? SIDEQ.boardMarkers() : []) out.push(q);
  return out;
}
