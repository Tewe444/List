// =============================================================================
//  11c NPC LIFE: residents with jobs, daily schedules, activities & tools,
//                conversations, reactions to danger, travellers
// =============================================================================
const NAMES_M = ['Haruto', 'Sōta', 'Yūto', 'Riku', 'Hiroshi', 'Takeshi', 'Kenji', 'Daichi', 'Ren', 'Shōta', 'Jirō', 'Saburō', 'Gorō', 'Isamu', 'Kazuo', 'Minoru', 'Noboru', 'Osamu', 'Tadashi', 'Yoshio', 'Hideo', 'Masaru', 'Tetsuya', 'Ichirō', 'Kōji', 'Makoto', 'Shin', 'Tarō', 'Yasuo', 'Genta', 'Heikichi', 'Bunta', 'Toshirō', 'Rokurō'];
const NAMES_F = ['Yui', 'Hana', 'Aoi', 'Sakura', 'Mei', 'Rin', 'Yuna', 'Emi', 'Keiko', 'Michiko', 'Naoko', 'Sachiko', 'Tomoko', 'Yōko', 'Akemi', 'Chiyo', 'Fumiko', 'Haru', 'Kiku', 'Natsu', 'Sumi', 'Ume', 'Kaede', 'Otsuru', 'Omitsu', 'Tama', 'Shino', 'Masa'];
const JOBS = {
  farmer: { label: 'Reisbauer', outfit: 'farmer', work: 'field', tool: 'hoe' }, fisher: { label: 'Fischer', outfit: 'fisher', work: 'pier', tool: 'rod' },
  smith: { label: 'Schmied', outfit: 'farmer', work: 'smith', tool: 'hammer' }, merchant: { label: 'Händler', outfit: 'merchant', work: 'counter', shop: 'general' },
  innkeeper: { label: 'Wirt', outfit: 'merchant', work: 'counter', shop: 'inn' }, barkeep: { label: 'Wirtin', outfit: 'woman', work: 'counter', shop: 'bar', female: true },
  tea: { label: 'Teehausdame', outfit: 'woman', work: 'counter', shop: 'tea', female: true }, monk: { label: 'Mönch', outfit: 'monk', work: 'shrine', tool: 'broom' },
  stable: { label: 'Stallmeister', outfit: 'farmer', work: 'stable', shop: 'horses' }, guard: { label: 'Wache', outfit: 'ashigaru', work: 'patrol', weapon: 'yari' },
  housewife: { label: 'Hausfrau', outfit: 'woman', work: 'home', tool: null, female: true }, woodcutter: { label: 'Holzfäller', outfit: 'farmer', work: 'chop', tool: 'axe' },
  elder: { label: 'Alter', outfit: 'townsman', work: 'sit', old: true }, child: { label: 'Kind', outfit: 'child', work: 'play', child: true }, armorer: { label: 'Rüstungsmacher', outfit: 'townsman', work: 'counter', shop: 'armor' },
  sailor: { label: 'Seemann', outfit: 'fisher', work: 'pier', tool: null }, priestess: { label: 'Miko', outfit: 'woman', work: 'shrine', tool: 'broom', female: true },
};
const TOOLS = {};
function makeTool(kind) {
  const M = weaponMats(); const g = new THREE.Group();
  const stick = (L, r = .02) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 6), M.wood); m.rotation.x = Math.PI / 2; m.position.z = L / 2 - .2; g.add(m); return m; };
  if (kind === 'hoe') { stick(1.4); const b = new THREE.Mesh(new THREE.BoxGeometry(.18, .02, .22), M.iron); b.position.set(0, -.08, 1.15); g.add(b); }
  else if (kind === 'broom') { stick(1.3); const b = new THREE.Mesh(new THREE.ConeGeometry(.14, .4, 8), stdMat({ color: 0xb09a60, roughness: 1 })); b.rotation.x = -Math.PI / 2; b.position.z = 1.2; g.add(b); }
  else if (kind === 'hammer') { stick(.4); const b = new THREE.Mesh(new THREE.BoxGeometry(.07, .07, .16), M.iron); b.position.z = .2; b.rotation.y = Math.PI / 2; g.add(b); }
  else if (kind === 'axe') { stick(.8); const b = new THREE.Mesh(new THREE.BoxGeometry(.015, .14, .12), M.iron); b.position.set(0, .05, .55); g.add(b); }
  else if (kind === 'rod') { const m = new THREE.Mesh(new THREE.CylinderGeometry(.008, .015, 2.6, 5), stdMat({ color: 0x8a8a4a })); m.rotation.x = Math.PI / 2; m.position.z = 1.1; g.add(m); }
  else if (kind === 'cup') { const m = new THREE.Mesh(new THREE.CylinderGeometry(.04, .03, .06, 8), stdMat({ color: 0x1a1210 })); m.position.z = .03; g.add(m); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}
// ------------------------------------------------------------- schedules
// each entry: [fromHour, activity]
const SCHED = {
  default: [[0, 'sleep'], [6, 'wake'], [6.5, 'eat'], [7.5, 'work'], [12, 'eat'], [13, 'work'], [18, 'social'], [20.5, 'home'], [22, 'sleep']],
  worker: [[0, 'sleep'], [5.5, 'eat'], [6.5, 'work'], [12, 'eat'], [12.8, 'work'], [18.5, 'drink'], [21.5, 'home'], [22.5, 'sleep']],
  keeper: [[0, 'sleep'], [6.5, 'eat'], [7, 'work'], [23.5, 'sleep']],
  guard: [[0, 'work'], [24, 'work']], child: [[0, 'sleep'], [7, 'eat'], [8, 'play'], [12, 'eat'], [13, 'play'], [18, 'home'], [20, 'sleep']],
  elder: [[0, 'sleep'], [7, 'eat'], [8, 'sit'], [12, 'eat'], [13, 'sit'], [17, 'social'], [20, 'home'], [21, 'sleep']],
};
function schedFor(job) { if (job === 'guard') return SCHED.guard; if (job === 'child') return SCHED.child; if (job === 'elder') return SCHED.elder; if (['merchant', 'innkeeper', 'barkeep', 'tea', 'armorer', 'stable'].includes(job)) return SCHED.keeper; if (['farmer', 'fisher', 'smith', 'woodcutter', 'sailor'].includes(job)) return SCHED.worker; return SCHED.default; }
function currentActivity(n) { const h = (G.hour + n.shift + 24) % 24; let a = n.sched[0][1]; for (const [t, act] of n.sched) if (h >= t) a = act; return a; }
// ----------------------------------------------------------------- NPC
class NPC extends Actor {
  constructor(o) {
    super(Object.assign({ kind: 'npc', team: o.team || 'civil', hp: o.hp || 50 }, o));
    this.job = o.job || 'farmer'; this.J = JOBS[this.job] || JOBS.farmer; this.homeB = o.home || null; this.workB = o.workB || null; this.settle = o.settle;
    this.sched = schedFor(this.job); this.shift = rr(-.6, .6); this.act = null; this.target = null; this.actT = 0; this.tool = null; this.mood = rand(); this.ai = this;
    this.lines = 0; this.partner = null; this.fear = 0; this.walkSpeed = this.J.old ? 1.0 : this.J.child ? 2.4 : 1.45; this.talkable = true; this.pettable = false;
    this.patrol = o.patrol || null; this.pi = 0;
  }
  spawn() { super.spawn(); if (this.J.tool && !this.tool && this.rig) { this.tool = makeTool(this.J.tool); this.rig.hand.r.add(this.tool); this.tool.visible = false; } if (this.J.weapon && this.rig) { this.setWeapon(this.J.weapon); } }
  // pick a target location for the current activity
  planActivity(act) {
    this.act = act; this.actT = 0; this.target = null; const b = this.homeB, w = this.workB; const R = rand;
    const anchor = (bb, kind) => { if (!bb) return null; if (!bb.loaded) return { pos: bb.doorInside.clone(), b: bb, kind }; const list = bb.anchors[kind] && bb.anchors[kind].length ? bb.anchors[kind] : bb.anchors.stand.length ? bb.anchors.stand : null; if (!list) return { pos: bb.doorInside.clone(), b: bb, kind }; const p = list[(this.id + (kind === 'sit' ? 1 : 0)) % list.length]; return { pos: p.clone(), b: bb, kind, yaw: p.yaw, stool: p.stool }; };
    const L = LOC[this.settle] || { x: this.home.x, z: this.home.z, r: 40 };
    const outdoor = (r = .5) => { for (let i = 0; i < 8; i++) { const a = R() * TAU, d = R() * L.r * r; const x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d; if (occAt(x, z) < 3 && waterDepthAt(x, z) < .1) return { pos: V3(x, hAt(x, z), z), b: null, kind: 'stand' }; } return { pos: this.home.clone(), b: null, kind: 'stand' }; };
    switch (act) {
      case 'sleep': this.target = anchor(b, 'bed') || outdoor(.2); this.target.kind = 'bed'; break;
      case 'eat': this.target = anchor(b, 'eat') || anchor(b, 'sit') || outdoor(); this.target.kind = 'eat'; break;
      case 'home': this.target = anchor(b, 'sit') || anchor(b, 'stand'); if (this.target) this.target.kind = 'sit'; else this.target = outdoor(.3); break;
      case 'wake': this.target = b ? { pos: b.doorWorld.clone(), b: null, kind: 'stand' } : outdoor(.3); break;
      case 'drink': { const bars = (SITES.byKey[this.settle] || []).filter(x => x.type === 'izakaya' || x.type === 'teahouse' || x.type === 'inn'); const bar = bars.length ? bars[this.id % bars.length] : null; this.target = anchor(bar, 'sit') || outdoor(.4); this.target.kind = bar ? 'drink' : 'stand'; break; }
      case 'social': { this.target = outdoor(.35); this.target.kind = 'talk'; break; }
      case 'sit': { this.target = b ? { pos: b.local(0, b.d / 2 + .6).setY(b.fy - .02), b: null, kind: 'sitEdge', yaw: b.rot } : outdoor(.3); if (!b) this.target.kind = 'sit'; break; }
      case 'play': this.target = outdoor(.45); this.target.kind = 'play'; break;
      case 'work': {
        const W = this.J.work;
        if (W === 'field' && SITES.paddies.length) { const pd = SITES.paddies.filter(p => Math.hypot(p.x - L.x, p.z - L.z) < L.r * 2.2); const p = pd.length ? pd[this.id % pd.length] : null; if (p) { this.target = { pos: V3(p.x + rr(-p.s * .4, p.s * .4), p.y + .05, p.z + rr(-p.s * .4, p.s * .4)), b: null, kind: 'plant' }; break; } this.target = outdoor(.6); this.target.kind = 'hoe'; break; }
        if (W === 'pier') { const S = LOC[this.settle]; const sh = S.shore || (SITES.piers && SITES.piers[0]) || null; if (sh) { const x = (sh.x || sh.pos?.x) + rr(-12, 12), z = (sh.z) - rr(2, 6); this.target = { pos: V3(x, hAt(x, z), z), b: null, kind: 'fish', yaw: 0 }; break; } }
        if (W === 'smith') { this.target = anchor(w || b, 'work'); this.target.kind = 'hammer'; break; }
        if (W === 'counter') { this.target = anchor(w || b, 'work'); this.target.kind = 'counter'; break; }
        if (W === 'shrine') { const sb = w || (SITES.byKey[this.settle] || []).find(x => x.type === 'shrine' || x.type === 'temple'); if (sb && this.id % 2) { this.target = anchor(sb, 'stand'); this.target.kind = 'pray'; } else { const p = sb ? sb.doorWorld.clone().add(V3(rr(-6, 6), 0, rr(-6, 6))) : this.home.clone(); p.y = hAt(p.x, p.z); this.target = { pos: p, b: null, kind: 'sweep' }; } break; }
        if (W === 'stable') { this.target = anchor(w || b, 'work') || outdoor(.4); this.target.kind = 'counter'; break; }
        if (W === 'chop') { const p = outdoor(.9); p.kind = 'chop'; this.target = p; break; }
        if (W === 'home') { if (R() < .5) { this.target = anchor(b, 'work') || outdoor(.3); this.target.kind = 'stir'; } else { this.target = outdoor(.3); this.target.kind = 'sweep'; this.J.tool = 'broom'; } break; }
        if (W === 'patrol') { this.target = null; this.patrolling = true; break; }
        if (W === 'sit') { this.planActivity('sit'); return; }
        if (W === 'play') { this.planActivity('play'); return; }
        this.target = outdoor(); break;
      }
      default: this.target = outdoor();
    }
  }
  update(dt) {
    const n = this; n.t += dt; n.stun = Math.max(0, n.stun - dt);
    if (n.hitFlash > 0) { n.hitFlash -= dt; if (n.hitFlash <= 0 && n.rig) n.rig.mat.userData.cu.uHit.value = 0; }
    if (!n.alive) { if (n.ragdolled && n.rig) updateRagdoll(n.rig, dt); return; }
    if (n.burn > 0) { n.burn -= dt; n.hp -= dt * 8; fireFX(n.pos.clone().setY(n.pos.y + .8), .4); n.fear = 1; if (n.hp <= 0) killActor(n, n, {}); }
    if (n.scripted) { n.scriptUpdate && n.scriptUpdate(dt); n.finishMove(dt, n.scriptPose || (n.restPose ? SIT_CROSS : RELAX)); return; }
    // danger perception
    const P = PLAYER; const dP = P ? n.dist(P) : 999;
    if (n.state !== 'flee') { const danger = ACTORS.find(a => a.alive && a.spawned && a.kind === 'enemy' && a.aware && a.dist(n) < 18) || (P && P.armed && P.state === 'attack' && dP < 8 && !n.data.brave ? P : null) || (NOISES.find(z => G.time - z.t < 1 && (z.kind === 'explosion' || z.kind === 'gunshot') && z.pos.distanceTo(n.pos) < z.r * .6));
      if (danger && n.job !== 'guard') { n.state = 'flee'; n.fear = 1; n.fleeFrom = danger.pos ? danger.pos.clone() : danger.pos; SFX.scream(n.spec.sex); n.say(pick(['Hilfe!', 'Lauft!', 'Banditen!', 'Bei den Göttern!', 'Ahh!'])); } }
    if (n.state === 'flee') {
      const home = n.homeB ? n.homeB.doorInside : n.home; const tgt = n.routeTarget({ pos: home, b: n.homeB }); const rt = tgt.pos || tgt;
      const arrived = n.steer(rt.x, rt.z, 4.6, dt, { arrive: .5 });
      n.fear -= dt * .05; if ((arrived && (!n.homeB || n.homeB.inside(n.pos))) || n.fear <= 0) { n.state = 'cower'; n.play('stagger'); n.cowerT = rr(8, 14); }
      n.finishMove(dt, POSES.cower, 3.8); return;
    }
    if (n.state === 'cower') { n.vel.multiplyScalar(.8); n.cowerT -= dt; if (n.cowerT < 0) { n.state = 'idle'; n.act = null; } n.finishMove(dt, POSES.cower); return; }
    if (n.state === 'talking') { n.vel.multiplyScalar(.8); if (P) { n.faceTo(P.pos.x, P.pos.z, 6, dt); n.lookAt = P.pos; } n.finishMove(dt, n.talkPose()); return; }
    // routine
    const act = currentActivity(n); if (act !== n.act || !n.target && !n.patrolling) n.planActivity(act);
    let base = RELAX, speed = 0;
    if (n.patrolling) { const pts = n.patrol; if (pts && pts.length) { const tp = pts[n.pi % pts.length]; if (n.steer(tp.x, tp.z, 1.3, dt, { arrive: 1 })) { n.waitT = (n.waitT || 0) + dt; if (n.waitT > 4) { n.waitT = 0; n.pi++; } } } base = POSES.guard; speed = 1; }
    else if (n.target) {
      const T = n.target; const step = n.routeTarget({ pos: T.pos, b: T.b }); const sp = step.pos || step;
      const final = sp === T.pos; const SEAT = final && (T.kind === 'sit' || T.kind === 'eat' || T.kind === 'bed' || T.kind === 'drink') && T.b; const arrive = final ? (SEAT ? 1.1 : .35) : .5;
      if (!SEAT && n.seated) n.seated = false; if (!(final && T.kind && (T.kind === 'sit' || T.kind === 'eat') && n.atSpot)) n.sitK = 0;
      const arrived = n.steer(sp.x, sp.z, n.walkSpeed * (n.J.child && T.kind === 'play' ? 1.4 : 1), dt, { arrive, goalB: T.b });
      // stuck watchdog: walking but not getting anywhere -> slip past (unseen) or pick something else
      if (!arrived) { n.stuckT = (n.stuckT || 0) + dt; if (n.stuckT > 2.5) { const moved = n._sp ? Math.hypot(n.pos.x - n._sp.x, n.pos.z - n._sp.z) : 9; if (moved < .6) { const toN = _v4.set(n.pos.x - camera.position.x, 0, n.pos.z - camera.position.z); const dn = toN.length() || 1; const fwd = camera.getWorldDirection(_v3); const inView = (toN.x * fwd.x + toN.z * fwd.z) / dn > .55; const seen = P && dn < 18 && inView; if (!seen || (n.stuckN || 0) >= 2 && dn > 7) { const k = Math.min(1, 2.5 / Math.max(.1, Math.hypot(sp.x - n.pos.x, sp.z - n.pos.z))); const nx = n.pos.x + (sp.x - n.pos.x) * k, nz = n.pos.z + (sp.z - n.pos.z) * k; n.teleport(nx, final && T.pos.y ? T.pos.y : hAt(nx, nz), nz); } else { n.stuckN = (n.stuckN || 0) + 1; if (n.stuckN > 2) { n.stuckN = 0; n.target = null; n.act = null; } else { n.vel.x += (rand() - .5) * 3; n.vel.z += (rand() - .5) * 3; } } } n.stuckT = 0; n._sp = n.pos.clone(); } } else { n.stuckT = 0; n._sp = null; }
      if (final && arrived && SEAT) { if (!n.seated) { n.seated = true; if (n.ch) { PHYS.removeChar(n.ch); n.ch = null; } } n.vel.set(0, 0, 0); n.pos.x = damp(n.pos.x, T.pos.x, 5, dt); n.pos.z = damp(n.pos.z, T.pos.z, 5, dt); }
      if (final && arrived) { n.vel.multiplyScalar(.6); n.atSpot = true; if (T.yaw !== undefined) n.yaw = dampAngle(n.yaw, T.yaw, 4, dt); else if (T.b && T.kind === 'counter') n.yaw = dampAngle(n.yaw, T.b.rot, 4, dt); base = n.activityPose(T.kind, dt); }
      else { n.atSpot = false; if (n.tool) n.tool.visible = false; }
      n.floorY = null;
    }
    // greet / look at player
    if (P && dP < 6 && P.alive && n.state !== 'talking') { n.lookAt = P.pos; if (!n.greeted && dP < 3.5) { n.greeted = true; if (rand() < .45) n.say(greeting(n)); if (SAVE.honor > 40 && rand() < .5 && !n.atSpot) { n.play('ojigi', 1.3); } } } else { n.lookAt = n.partner && n.partner.spawned ? n.partner.pos : null; if (dP > 14) n.greeted = false; }
    n.finishMove(dt, base);
  }
  finishMove(dt, base = RELAX, spdOverride) {
    const n = this; const hs = Math.hypot(n.vel.x, n.vel.z);
    if (hs > .2) n.yaw = dampAngle(n.yaw, Math.atan2(n.vel.x, n.vel.z), 8, dt);
    n.spd = damp(n.spd, hs < .15 ? 0 : hs < 2.5 ? 1 : hs < 5 ? 2 : 3, 8, dt); n.ph += dt * hs * 1.9;
    if (n.spawned) { n.moveTo(dt, n.vel.x, n.vel.z); if (n.ch && n.curB && n.curB.inside(n.pos)) n.floorY = null; }
    if (n.rig && n.updateAnim) { const pose = n.spd > .15 ? locoPose(n.ph, n.spd, n.carryArms ? CARRY_ARMS : n.J.weapon ? POSES.guard : RELAX, false, n.t, _npcPose) : base; n.animate(dt, pose); n.rig.grip = n.tool && n.tool.visible ? 1 : .3; }
    if (n.sayT > 0) { n.sayT -= dt; }
  }
  activityPose(kind, dt) {
    const n = this; n.actT += dt; const t = n.actT; const tv = v => { if (n.tool) n.tool.visible = v; };
    switch (kind) {
      case 'bed': tv(false); n.floorY = n.target.pos.y; return LIE;
      case 'eat': case 'sit': tv(false); if (n.target.stool) { n.floorY = n.target.pos.y; return Math.sin(t * .5 + n.id) > .5 ? mixPose(SIT_STOOL, POSES.drink, .8, _npcPose) : SIT_STOOL; } n.floorY = n.target.pos.y; { const sp = sitBlend(n, SEIZA, G.dt || .016); if (n.sitK < 1) return sp; } return Math.sin(t * .7 + n.id) > .6 && kind === 'eat' ? mixPose(SEIZA, POSES.eat, .7, _npcPose) : SEIZA;
      case 'sitEdge': tv(false); return SIT_STOOL;
      case 'drink': tv(false); return Math.sin(t * .5 + n.id) > .5 ? mixPose(SIT_STOOL, POSES.drink, .8, _npcPose) : SIT_STOOL;
      case 'plant': tv(false); { const p = copyPose(POSES.plant, _npcPose); p.spine[0] += Math.sin(t * 1.6) * .15; p.rSh[0] += Math.sin(t * 1.6) * .3; if (Math.sin(t * 1.6) > .98) splash(n.pos.clone().add(V3(Math.sin(n.yaw) * .6, .1, Math.cos(n.yaw) * .6)), 3, .3); return p; }
      case 'hoe': tv(true); { const s = Math.sin(t * 2.2); const p = mixPose(POSES.hoe, POSES.chop, Math.max(0, s), _npcPose); if (s < -.97 && !n._hit) { n._hit = true; dust(n.pos.clone().add(V3(Math.sin(n.yaw) * 1.1, 0, Math.cos(n.yaw) * 1.1)), 2, .5); SFX.dig(n.pos); } if (s > 0) n._hit = false; return p; }
      case 'hammer': tv(true); { const s = Math.sin(t * 3.4); const p = copyPose(POSES.hammer, _npcPose); p.rSh[0] = -2.2 + Math.max(0, -s) * 1.4; p.rEl[0] = -1.2 + Math.max(0, -s) * .6; if (s > .97 && !n._hit) { n._hit = true; const hp = n.pos.clone().add(V3(Math.sin(n.yaw) * .7, .75, Math.cos(n.yaw) * .7)); sparks(hp, 10, [1, .6, .25]); SFX.anvil(hp); } if (s < 0) n._hit = false; return p; }
      case 'fish': tv(true); n.floorY = null; return POSES.fish;
      case 'counter': tv(false); { const k = Math.floor(t / 2.5 + n.id) % 3; return k === 0 ? POSES.talkA : k === 1 ? POSES.arms : RELAX; }
      case 'pray': tv(false); return POSES.pray;
      case 'sweep': tv(true); { const p = copyPose(POSES.sweep, _npcPose); const s = Math.sin(t * 2.6); p.rSh[2] += s * .3; p.lSh[2] += s * .3; p.chest[1] = s * .25; if (Math.abs(s) > .95 && rand() < .3) dust(n.pos.clone().add(V3(Math.sin(n.yaw) * 1.1, 0, Math.cos(n.yaw) * 1.1)), 1, .4); return p; }
      case 'chop': tv(true); { const s = Math.sin(t * 2.0); const p = mixPose(POSES.chop, POSES.hoe, Math.max(0, -s), _npcPose); if (s < -.98 && !n._hit) { n._hit = true; SFX.chop(n.pos); } if (s > 0) n._hit = false; return p; }
      case 'stir': tv(false); { const p = copyPose(POSES.stir, _npcPose); p.rSh[2] += Math.sin(t * 3) * .2; return p; }
      case 'talk': tv(false); { if (!n.partner || !n.partner.spawned || n.partner.act !== 'social' || n.partner.dist(n) > 4) { n.partner = ACTORS.find(a => a !== n && a.kind === 'npc' && a.alive && a.spawned && a.act === 'social' && a.dist(n) < 25 && (!a.partner || a.partner === n)); if (n.partner) { n.partner.partner = n; const m = n.partner.pos; n.target.pos.set((n.pos.x + m.x) / 2 + 1, n.pos.y, (n.pos.z + m.z) / 2); } }
        if (n.partner) { n.faceTo(n.partner.pos.x, n.partner.pos.z, 5, dt); n.lookAt = n.partner.pos; const k = Math.floor(t / 3 + n.id) % 4; if (n.rig) n.rig.talk = k < 2 ? .5 : 0; return k === 0 ? POSES.talkA : k === 1 ? POSES.talkB : POSES.arms; } return RELAX; }
      case 'play': tv(false); { if (t > 3 + (n.id % 3)) { n.actT = 0; const L = LOC[n.settle]; if (L) { const a = rand() * TAU; n.target.pos.set(L.x + Math.cos(a) * L.r * .3, 0, L.z + Math.sin(a) * L.r * .3); n.target.pos.y = hAt(n.target.pos.x, n.target.pos.z); } } return Math.sin(t * 5) > .7 ? POSES.cheer : RELAX; }
      default: tv(false); return RELAX;
    }
  }
  talkPose() { const k = Math.floor(this.t / 2.2) % 3; return k === 0 ? POSES.talkA : k === 1 ? POSES.talkB : RELAX; }
  say(text, dur = 3) { if (!this.spawned || !PLAYER || this.dist(PLAYER) > 14) return; this.sayText = text; this.sayT = dur; if (this.rig) this.rig.talk = Math.min(dur, 2.4); showBubble(this, text, dur); }
  respond(kind) { if (kind === 'bow') { this.play('ojigi', 1.3); this.say(pick(['*verbeugt sich*', 'Ehre sei mit Euch.', 'Zu gütig.', 'Möge der Wind Euch tragen.'])); } }
  voice(k) { if (k === 'hurt') SFX.grunt(this.spec.sex); }
}
const _npcPose = P0();
// ---------------------------------------------------------------- dialogue
function greeting(n) {
  const h = G.hour, w = WEATHER.kind, hon = SAVE.honor, nm = SAVE.name;
  const pool = [];
  pool.push(h < 10 ? 'Guten Morgen.' : h < 17 ? 'Einen guten Tag.' : 'Guten Abend.');
  if (w === 'rain' || w === 'storm') pool.push('Was für ein Wetter …', 'Der Regen tut wenigstens den Feldern gut.');
  if (hon > 40) pool.push('Ihr seid ' + nm + ', nicht wahr? Man spricht gut über Euch.', 'Ehre sei mit Euch, Samurai.');
  if (hon < -40) pool.push('*weicht Eurem Blick aus*', 'Man sagt, ein Geist geht um … mit Augen wie Ihr.');
  if (PLAYER && PLAYER.blood > .3) pool.push('Ihr seid voller Blut!', 'Ist das … Euer Blut?');
  if (n.job === 'child') pool.push('Bist du ein echter Samurai?', 'Fang mich doch!');
  if (n.job === 'merchant' || n.job === 'innkeeper') pool.push('Tretet näher, schaut Euch um!', 'Gute Ware zu ehrlichen Preisen!');
  return pick(pool);
}
const LINES = {
  farmer: ['Der Reis steht gut dieses Jahr – wenn uns die Krähen etwas davon lassen.', 'Früher kam der Fürst jeden Herbst zum Erntefest. Jetzt kommen nur noch Steuereintreiber des Eisernen Mondes.', 'Mein Rücken … vierzig Jahre Reis pflanzen und kein Tag Ruhe.'],
  fisher: ['Weit draußen im tiefen Wasser jagen die Haie. Schwimm nie zu weit hinaus!', 'Die Flotte des Eisernen Mondes kam in einer Sturmnacht. Wir haben ihre Laternen von hier gesehen.', 'Der Fang war gut heute. Die Götter des Meeres sind gnädig.'],
  smith: ['Eine gute Klinge braucht Feuer, Geduld und Wut.', 'Sterneneisen? Davon habe ich nur in Legenden gehört. Wer es schmiedet, schmiedet das Schicksal.', 'Die Schergen des Mondes beschlagnahmen meine Klingen. Ich schmiede jetzt heimlich.'],
  merchant: ['Seide aus Umibe, Tee aus den Bergen – alles, was das Herz begehrt.', 'Die Straßen sind gefährlich geworden. Händler reisen nur noch in Gruppen.', 'Kauft, bevor die Steuereintreiber alles nehmen!'],
  innkeeper: ['Ein warmes Bad und ein weiches Futon – mehr braucht ein Reisender nicht.', 'Hier könnt Ihr Euch ausruhen und die Zeit vergehen lassen.', 'Wir hatten seit Wochen keine Gäste aus dem Norden.'],
  barkeep: ['Sake? Oder etwas Stärkeres?', 'In meiner Izakaya hört man alles. Wollt Ihr Gerüchte hören?', 'Wer hier Ärger macht, fliegt raus. Auch Samurai.'],
  tea: ['Tee beruhigt den Geist vor dem Kampf.', 'Setzt Euch, die Kirschblüten sind schön heute.'], monk: ['Der Wind kennt alle Wege. Hört ihm zu.', 'Auch der Schatten gehört zum Licht.', 'Zorn ist eine stumpfe Klinge.'],
  guard: ['Weitergehen.', 'Keine Waffen ziehen in der Stadt.', 'Wir haben die Straßen im Blick.'], stable: ['Ein gutes Pferd ist mehr wert als zehn Schwerter.', 'Pfeift nach Eurem Pferd (H), und es kommt.'],
  housewife: ['Mein Mann ist auf den Feldern, die Kinder am Fluss … und ich hier.', 'Habt Ihr Hunger? Es gibt Misosuppe.'], woodcutter: ['Im Schwarzen Wald heulen nachts die Wölfe.', 'Bambus wächst schneller als Sorgen.'],
  elder: ['Ich erinnere mich an den letzten Krieg … er war genauso sinnlos.', 'Der junge Fürst Hoshino ist ein guter Mann. Ich hoffe, er lebt noch.'], child: ['Mein Vater sagt, Samurai haben keine Angst. Stimmt das?', 'Ich habe einen Fuchs gesehen! Einen echten!'],
  armorer: ['Eine Rüstung ist nur so gut wie der, der sie trägt.'], sailor: ['Die Kurozame ist das größte Schiff, das ich je gesehen habe.'], priestess: ['Möge der Kami Euch beschützen.'],
};
function talkTo(n) {
  const P = PLAYER; n.state = 'talking'; n.vel.set(0, 0, 0); n.faceTo(P.pos.x, P.pos.z, 30, 1); P.faceTo(n.pos.x, n.pos.z, 30, 1); P.state = 'move';
  const opts = [];
  const quest = SIDEQ.offerFor ? SIDEQ.offerFor(n) : null;
  const story = STORY.npcTalk ? STORY.npcTalk(n) : null;
  if (story) opts.push([story.label, () => { closeDialogue(n); story.act(); }, 'gold']);
  opts.push(['Reden', () => showLine(n, pick(LINES[n.job] || LINES.farmer)), null]);
  opts.push(['Gerüchte?', () => { const r = SIDEQ.rumor ? SIDEQ.rumor(n) : null; showLine(n, r || 'Ich weiß nichts Neues.'); }, null]);
  if (quest) opts.push([quest.label, () => { quest.accept(); closeDialogue(n); }, 'gold']);
  if (n.storyTalk) opts.push([n.storyTalk.label || 'Handeln', () => { closeDialogue(n); n.storyTalk.act(); }, 'gold']);
  if (n.J.shop) opts.push(['Handeln', () => { closeDialogue(n, true); openShop(n.J.shop, n); }, null]);
  if (n.J.shop === 'inn') opts.push(['Übernachten (30 Mon)', () => { closeDialogue(n, true); sleepAtInn(n); }, null]);
  opts.push(['Verbeugen', () => { n.respond('bow'); bowNearby(); P.play('ojigi'); closeDialogue(n); }, null]);
  if (SAVE.honor < 10 && !n.robbed && !n.robbedOnce) opts.push(['Bedrohen', () => { n.robbed = true; n.robbedOnce = true; const g = Math.floor(rr(5, 25)); SAVE.money += g; addHonor(-3, 'Erpressung'); showLine(n, 'Hier … nehmt es! Aber tut mir nichts!'); n.data.fear = 1; notify('+' + g + ' Mon'); setTimeout(() => closeDialogue(n), 1800); }, 'red']);
  opts.push(['Auf Wiedersehen', () => closeDialogue(n), null]);
  openDialogue(n.name + ' · ' + (n.J.label || ''), greeting(n), opts, n);
}
function showLine(n, text) { const el = $('dlgText'); if (el) el.textContent = text; if (n.rig) n.rig.talk = Math.min(4, text.length * .05); SFX.voice(n.spec.sex, text.length); speak(text, n.spec.sex === 'f' ? 1.25 : .85); }
function closeDialogue(n, keep) { hideDialogue(!keep); if (n) { n.state = 'idle'; n.act = null; } }
function sleepAtInn(n) { if (SAVE.money < 30) { notify('Nicht genug Mon.', 'red'); return; } SAVE.money -= 30; restAndSave(8); }
async function restAndSave(hours = 8) { G.paused = true; await fadeTo(1, 1); G.hour = (G.hour + hours) % 24; SAVE.day++; PLAYER.hp = PLAYER.maxHp; PLAYER.resolve = Math.max(PLAYER.resolve, 2); SAVE.checkpoint = { x: PLAYER.pos.x, y: PLAYER.pos.y, z: PLAYER.pos.z }; saveGame(); notify('Ausgeruht. Spiel gespeichert.', 'blue'); await sleep(.8); G.paused = false; await fadeTo(0, 1); }
// -------------------------------------------------------------- residents
function createResidents() {
  const R = RNG(808);
  const mk = (o) => { const sex = o.female || (JOBS[o.job] && JOBS[o.job].female) ? 'f' : o.sex || (R() < .45 && !['smith', 'guard', 'woodcutter', 'fisher', 'monk', 'sailor', 'stable'].includes(o.job) ? 'f' : 'm');
    const J = JOBS[o.job]; const outfit = sex === 'f' && ['farmer', 'merchant', 'townsman', 'fisher'].includes(J.outfit) ? 'woman' : J.outfit;
    const sp = randomHumanSpec(RNG(o.seed || Math.floor(R() * 1e9)), { sex, outfit, age: J.old ? 'old' : J.child ? 'child' : undefined }); if (J.child) { sp.height = R.range(.55, .7); sp.child = true; sp.beard = null; }
    const name = (sex === 'f' ? R.pick(NAMES_F) : R.pick(NAMES_M)) + (o.home && o.home.owner && !J.child ? ' ' + o.home.owner : '');
    const p = o.home ? o.home.doorWorld : V3(o.x, 0, o.z);
    const n = new NPC({ name, job: o.job, spec: sp, x: p.x + R.range(-1, 1), z: p.z + R.range(-1, 1), home: o.home, workB: o.workB, settle: o.settle, team: o.team, patrol: o.patrol });
    n.pettable = false; return n; };
  for (const key of Object.keys(SITES.byKey)) {
    const bs = SITES.byKey[key]; if (!bs || ['kurotetsu', 'mine', 'lilytemple'].includes(key)) continue;
    const homes = bs.filter(b => b.T.beds); let hi = 0; const nextHome = () => homes.length ? homes[hi++ % homes.length] : null;
    for (const b of bs) {
      const t = b.type, dens = Q.npcDensity;
      if (t === 'smith') mk({ job: 'smith', home: nextHome(), workB: b, settle: key });
      else if (t === 'izakaya') mk({ job: 'barkeep', home: nextHome(), workB: b, settle: key });
      else if (t === 'inn') mk({ job: 'innkeeper', home: b, workB: b, settle: key });
      else if (t === 'teahouse') mk({ job: 'tea', home: nextHome(), workB: b, settle: key });
      else if (t === 'machiya' || t === 'shop') { if (R() < .7) mk({ job: R() < .15 ? 'armorer' : 'merchant', home: b, workB: b, settle: key }); }
      else if (t === 'temple' || t === 'shrine') { if (R() < .8) mk({ job: R() < .5 ? 'monk' : 'priestess', home: nextHome(), workB: b, settle: key }); }
      else if (t === 'stable' && key !== 'castle') mk({ job: 'stable', home: nextHome(), workB: b, settle: key });
      if (b.T.beds && b.type !== 'inn' && b.type !== 'barracks') { const fam = Math.max(1, Math.round((1 + R() * 2.5) * dens)); for (let i = 0; i < fam; i++) { const job = key === 'shiohama' ? R.pick(['fisher', 'fisher', 'housewife', 'child']) : ['aoyama', 'farm'].includes(b.settle) || key === 'ranch' ? R.pick(['farmer', 'farmer', 'housewife', 'child', 'elder', 'woodcutter']) : R.pick(['merchant', 'housewife', 'child', 'elder', 'sailor', 'woodcutter']); mk({ job, home: b, settle: key }); } }
    }
    // town guards (Iron Moon occupation patrols until liberated)
    if (['umibe', 'seiryu'].includes(key)) { const L = LOC[key]; for (let g = 0; g < Math.round(4 * Q.npcDensity); g++) { const pts = []; for (let k = 0; k < 4; k++) { const a = (g + k / 4) * TAU / 4 + R() * .5; const r = L.r * R.range(.25, .6); pts.push({ x: L.x + Math.cos(a) * r, z: L.z + Math.sin(a) * r }); } const n = mk({ job: 'guard', x: pts[0].x, z: pts[0].z, settle: key, patrol: pts, team: 'guard' }); n.data.moonGuard = !SAVE.story.flags[key + 'Free']; n.walkSpeed = 1.3; if (n.data.moonGuard) { n.spec.colors.armor.set('#1a1a20'); n.spec.colors.lacing.set('#3a3a4a'); n.name = 'Wache des Mondes'; } } }
  }
  // farm families
  for (const f of SITES.farms || []) { for (let i = 0; i < 2; i++) mk({ job: i ? 'housewife' : 'farmer', home: f.b[0], settle: 'farm', x: f.x, z: f.z }).settle = null; }
  console.log('residents', ACTORS.filter(a => a.kind === 'npc').length);
}
// speech bubbles (subtitles above heads)
const BUBBLES = [];
function showBubble(actor, text, dur) { let b = BUBBLES.find(x => x.a === actor); if (!b) { const el = document.createElement('div'); el.className = 'tag'; el.innerHTML = '<div class="nm"></div>'; $('tags').appendChild(el); b = { a: actor, el }; BUBBLES.push(b); } b.el.firstChild.textContent = text; b.t = dur; }
function updateBubbles(dt) { for (let i = BUBBLES.length - 1; i >= 0; i--) { const b = BUBBLES[i]; b.t -= dt; if (b.t <= 0 || !b.a.spawned) { b.el.remove(); BUBBLES.splice(i, 1); continue; } const s = toScreen(_v1.copy(b.a.pos).setY(b.a.pos.y + 2.1 * b.a.scale)); b.el.style.display = s.vis && !G.cine ? '' : 'none'; b.el.style.left = s.x + 'px'; b.el.style.top = (s.y - 26) + 'px'; b.el.style.opacity = Math.min(1, b.t * 2); } }
