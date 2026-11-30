// =============================================================================
//  11d ENEMIES: perception, suspicion/search/combat, attack tokens, blocking,
//               parrying, anti-spam counters, ranged units, ninjas, morale,
//               bosses with phases
// =============================================================================
const ETYPES = {
  bandit: { name: 'Rote Krähe', outfit: 'bandit', weapon: 'katana', hp: 70, poise: 38, team: 'bandit', xp: 18, speed: 4.4, block: .12, parry: 0, aggr: .7, band: '#8a1a10' },
  bandit_tanto: { name: 'Rote Krähe', outfit: 'bandit', weapon: 'tanto', hp: 60, poise: 30, team: 'bandit', xp: 16, speed: 5, block: .05, atkSpeed: 1.2, band: '#8a1a10' },
  bandit_spear: { name: 'Speerträger der Krähen', outfit: 'bandit', weapon: 'yari', hp: 75, poise: 40, team: 'bandit', xp: 20, speed: 4, block: .1, band: '#8a1a10' },
  brute: { name: 'Krähen-Schläger', outfit: 'bandit', weapon: 'kanabo', hp: 170, poise: 120, armor: .12, scale: 1.16, team: 'bandit', xp: 40, speed: 3.6, heavy: .45, hyper: true, band: '#1a1a1a' },
  archer: { name: 'Bogenschütze', outfit: 'bandit', weapon: 'hankyu', hp: 50, poise: 25, team: 'bandit', xp: 18, ranged: 'bow', keep: 15, band: '#8a1a10' },
  ashigaru: { name: 'Fußsoldat des Mondes', outfit: 'ashigaru', weapon: 'yari', hp: 85, poise: 45, armor: .12, team: 'moon', xp: 24, speed: 4.1, block: .2 },
  samurai: { name: 'Samurai des Mondes', outfit: 'warrior', weapon: 'katana', hp: 125, poise: 80, armor: .25, team: 'moon', xp: 45, speed: 4.4, block: .38, parry: .14, aggr: .8 },
  nodachi: { name: 'Nodachi-Krieger', outfit: 'warrior', weapon: 'nodachi', hp: 155, poise: 110, armor: .25, team: 'moon', xp: 50, speed: 3.8, heavy: .35, hyper: true },
  moon_archer: { name: 'Bogenschütze des Mondes', outfit: 'ashigaru', weapon: 'yumi', hp: 60, poise: 30, armor: .1, team: 'moon', xp: 22, ranged: 'bow', keep: 18 },
  gunner: { name: 'Langbogenschütze des Mondes', outfit: 'ashigaru', weapon: 'yumi', hp: 65, poise: 30, armor: .1, team: 'moon', xp: 26, ranged: 'bow', keep: 22 },
  ninja: { name: 'Schattenkrieger', outfit: 'ninja', weapon: 'tanto', hp: 75, poise: 35, team: 'moon', xp: 35, speed: 6, dodge: .45, kunai: true, atkSpeed: 1.25, smoke: true },
  guard: { name: 'Wache', outfit: 'ashigaru', weapon: 'yari', hp: 90, poise: 50, armor: .15, team: 'guard', xp: 0, speed: 4.2, block: .25 },
  // bosses
  karasu: { name: 'Karasu, Anführer der Roten Krähen', outfit: 'bandit', weapon: 'nodachi', hp: 650, poise: 260, armor: .15, scale: 1.12, team: 'bandit', xp: 300, speed: 4.6, block: .3, heavy: .35, boss: true, band: '#8a1a10', hair: 'hair_wild', beard: 'beard_full' },
  kuroyuri: { name: 'Kuroyuri, die Schwarze Lilie', outfit: 'ninja', sex: 'f', weapon: 'wakizashi', hp: 560, poise: 200, team: 'moon', xp: 350, speed: 6.4, dodge: .55, kunai: true, smoke: true, boss: true, atkSpeed: 1.3, parry: .2 },
  jinzo: { name: 'Jinzō der Wolf', outfit: 'ronin', weapon: 'naginata', hp: 720, poise: 260, armor: .15, team: 'moon', xp: 360, speed: 4.8, block: .3, boss: true, wolves: true, hair: 'hair_wild', beard: 'beard_goatee' },
  tetsuo: { name: 'Tetsuo der Berg', outfit: 'warrior', weapon: 'kanabo', hp: 980, poise: 420, armor: .35, scale: 1.32, team: 'moon', xp: 420, speed: 3.6, heavy: .55, hyper: true, boss: true },
  takeshi: { name: 'Takeshi, der Ronin', outfit: 'ronin', weapon: 'kurokiri', hp: 760, poise: 300, armor: .15, team: 'moon', xp: 300, speed: 4.6, block: .45, parry: .2, boss: true, hair: 'hair_wild', beard: 'beard_full' },
  kurogane: { name: 'Kurogane, der Eiserne Mond', outfit: 'general', weapon: 'master_katana', hp: 1500, poise: 480, armor: .3, scale: 1.14, team: 'moon', xp: 1000, speed: 4.9, block: .42, parry: .22, heavy: .35, boss: true, crest: 'crest_moon' },
};
const TOKENS = new Set();
function maxTokens() { return [1, 2, 3][SETTINGS.game.difficulty] || 2; }
class Enemy extends Actor {
  constructor(type, x, z, o = {}) {
    const T = ETYPES[type]; const sex = T.sex || 'm';
    const sp = randomHumanSpec(RNG(o.seed || Math.floor(rand() * 1e9)), { outfit: T.outfit, sex }); if (T.band) sp.colors.band.set(T.band); if (T.hair) sp.hair = T.hair; if (T.beard !== undefined) sp.beard = T.beard; if (T.crest) sp.crest = T.crest;
    if (T.team === 'moon') { sp.colors.armor.set(T.boss ? '#0e0e10' : '#1c1a1e'); sp.colors.lacing.set(T.boss ? '#6a0e0a' : '#3a3442'); sp.colors.top.set('#16161c'); sp.colors.pants.set('#22222a'); }
    if (type === 'kurogane') { sp.colors.metal.set('#9aa0b0'); sp.colors.gold.set('#c0c8d8'); }
    sp.height = (T.scale || 1) * (T.boss ? 1 : rr(.96, 1.05));
    super({ kind: 'enemy', team: o.team || T.team, name: o.name || T.name, spec: sp, hp: T.hp * (o.hpMul || 1), poise: T.poise, x, z, y: o.y, yaw: o.yaw ?? rand() * TAU, weapon: o.weapon || T.weapon });
    this.type = type; this.T = T; this.data = Object.assign({ xp: T.xp, boss: !!T.boss }, o.data || {}); this.armor = T.armor || 0; this.hyperArmor = !!T.hyper || !!T.boss; this.atkSpeed = (T.atkSpeed || 1) * .72;
    this.group = o.group || 'g' + this.id; this.post = o.post || null; this.patrol = o.patrol || null; this.pi = 0; this.waitT = rr(0, 3);
    this.aware = false; this.alert = 0; this.lastSeen = null; this.searchT = 0; this.cool = rr(1, 2.5); this.strafe = rand() < .5 ? 1 : -1; this.mode = o.mode || 'idle'; this.ai = this;
    this.spam = 0; this.spamT = 0; this.lastAtkKind = ''; this.losT = rand() * .3; this.canSee = false; this.blocking = 0; this.phase = 0; this.inactive = !!o.inactive; this.speedMul = 1;
    this.activity = o.activity || (this.post ? 'stand' : this.patrol ? 'patrol' : 'stand'); this.bodyR = .36;
  }
  reset() { this.mode = 'idle'; this.aware = false; this.alert = 0; this.state = 'move'; TOKENS.delete(this); if (this.post) this.teleport(this.post.x, hAt(this.post.x, this.post.z), this.post.z); else this.teleport(this.home.x, this.home.y, this.home.z); this.hp = this.maxHp; this.poise = this.maxPoise; }
  voice(k) { if (k === 'hurt') SFX.grunt(this.spec.sex); }
  becomeAware(src) {
    if (this.aware || this.inactive) return; this.aware = true; this.alert = 1; this.mode = 'combat'; this.shoutT = 1.4; SFX.alert(); this.say && 0;
    if (!this.armed && this.wcls !== 'bow' && this.wcls !== 'gun') { this.play('draw'); setTimeout(() => this.alive && this.draw(), 250); } else if (this.wcls === 'bow' || this.wcls === 'gun') this.draw();
    for (const e of ACTORS) if (e !== this && e.kind === 'enemy' && e.alive && !e.aware && !e.inactive && e.group === this.group && e.dist(this) < 40) { e.lastSeen = (src || PLAYER).pos.clone(); setTimeout(() => e.becomeAware(src), rr(200, 900)); }
    BUS.emit('alarm', this);
  }
  alarm(pos) { if (!this.aware) { this.lastSeen = pos.clone(); this.mode = 'search'; this.searchT = 14; this.alert = Math.max(this.alert, .6); } }
  onBlocked(att) { }
  onHit(att, h) {
    if (!this.aware) this.becomeAware(att);
    if (att === PLAYER) { this.spam += h.heavy ? 1.4 : .6; this.spamT = 2.5; if (this.lastAtkKind === h.kind) this.spam += .5; this.lastAtkKind = h.kind; }
    // morale
    if (!this.data.boss && this.team === 'bandit' && this.hp < this.maxHp * .22 && rand() < .25 && SAVE.honor > -20) { this.surrender(); }
  }
  surrender() { this.data.surrendered = true; this.mode = 'surrender'; this.state = 'move'; TOKENS.delete(this); if (this.weapon) { const w = this.weapon; scene.attach(w); const pr = PHYS.addProp(w, { type: 'box', hx: .03, hy: .03, hz: .45, off: { x: 0, y: 0, z: .45 } }, { density: 900, sleep: false, kind: 'weapon' }); pr.weaponId = this.weaponId; this.weapon = null; } this.armed = false; this.say('Gnade! Ich ergebe mich!'); }
  say(text, dur = 2.6) { if (!this.spawned || !PLAYER || this.dist(PLAYER) > 25) return; showBubble(this, text, dur); }
  telegraph(red) { this.glint = .5; this.glintRed = red; SFX.glint(red); }
  // ------------------------------------------------------------ perception
  perceive(dt) {
    const P = PLAYER; if (!P || !P.alive || this.inactive || G.cine) return;
    if (!hostile(this, P)) { this.alert = Math.max(0, this.alert - dt * .3); return; }
    const d = this.dist(P);
    // line of sight (throttled)
    this.losT -= dt; if (this.losT < 0 && d < 60) { this.losT = .25 + rand() * .1; const from = _v1.copy(this.pos).setY(this.pos.y + 1.6 * this.scale), to = _v2.copy(P.pos).setY(P.pos.y + (P.crouch ? .8 : 1.3)); const dir = _v3.subVectors(to, from); const L = dir.length(); dir.divideScalar(L); const h = PHYS.ray(from, dir, L - .3, igroups(0xffff, GRP.STATIC)); this.canSee = !h && !inSmoke(P.pos) && !inSmoke(this.pos); }
    const night = TOD.night, rain = WEATHER.cur.rain;
    let range = lerp(32, 13, night) * (1 - rain * .25) * (P.crouch ? .55 : 1) * clamp(1 - P.stealth(), .3, 1.2) * (G.inBuilding && G.inBuilding !== this.curB ? .5 : 1);
    const grass = P.crouch && grassAt(P.pos.x, P.pos.z) > .45 && !G.inBuilding; if (grass) range *= .22;
    if (P.mount) range *= 1.6; if (P.spd > 2.6) range *= 1.35; if (G.trackT > 0) range *= .9;
    const ang = Math.abs(angDiff(this.yaw, Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z)));
    let rate = 0;
    if (this.canSee && d < range && ang < 1.1) rate = 2.4 * Math.pow(1 - d / range, .5) + (d < 4 ? 2 : 0);
    else if (this.canSee && d < range * .5 && ang < 1.9) rate = .9 * (1 - d / (range * .5));
    if (d < 2.2 && !P.crouch) rate = 4;
    if (P.spd < .2 && P.crouch) rate *= .5;
    if (rate > 0) { this.alert += rate * dt * [.7, 1, 1.3][SETTINGS.game.difficulty]; this.lastSeen = P.pos.clone(); if (this.alert > .35 && this.mode === 'idle') { this.mode = 'suspicious'; this.suspT = 0; SFX.hmm(); } }
    else this.alert = Math.max(0, this.alert - dt * (this.mode === 'search' ? .05 : .12));
    // noises
    for (const n of NOISES) { if (G.time - n.t > .6 || n.heard === this) continue; const nd = n.pos.distanceTo(this.pos); if (nd < n.r && n.src !== this && !(n.src && n.src.team === this.team)) { n.heard = this; if (n.kind === 'explosion' || n.kind === 'gunshot' || n.kind === 'combat') { if (n.src === P && nd < n.r * .6) this.becomeAware(P); else this.alarm(n.pos); } else if (this.mode === 'idle' || this.mode === 'suspicious') { this.lastSeen = n.pos.clone(); this.mode = 'suspicious'; this.suspT = 0; this.alert = Math.max(this.alert, .4); } } }
    // corpses
    if (this.mode === 'idle' && rand() < dt * 2) for (const a of ACTORS) if (!a.alive && a.kind === 'enemy' && a.team === this.team && !a.corpseSeen && a.dist(this) < 16) { a.corpseSeen = true; this.mode = 'search'; this.lastSeen = a.pos.clone(); this.searchT = 15; this.say('Was …? Er ist tot!'); for (const e of ACTORS) if (e.kind === 'enemy' && e.group === this.group && e.alive) e.alert = Math.max(e.alert, .7); break; }
    if (this.alert >= 1) this.becomeAware(P);
  }
  // ------------------------------------------------------------ update
  update(dt) {
    const e = this; e.t += dt; e.stun = Math.max(0, e.stun - dt); e.staggerImmune = Math.max(0, e.staggerImmune - dt); e.glint = Math.max(0, (e.glint || 0) - dt); e.blocking = Math.max(0, e.blocking - dt); e.iframe = Math.max(0, e.iframe - dt); e.spamT -= dt; if (e.spamT < 0) e.spam = Math.max(0, e.spam - dt * 1.5); e.shoutT = Math.max(0, (e.shoutT || 0) - dt);
    if (e.hitFlash > 0) { e.hitFlash -= dt; if (e.hitFlash <= 0 && e.rig) e.rig.mat.userData.cu.uHit.value = 0; }
    if (!e.alive) { if (e.ragdolled && e.rig) updateRagdoll(e.rig, dt); TOKENS.delete(e); return; }
    if (e.burn > 0) { e.burn -= dt; e.hp -= dt * 9; fireFX(e.pos.clone().setY(e.pos.y + .8), .45); if (e.hp <= 0) { killActor(e, PLAYER, { dir: V3(0, 0, 1) }); return; } }
    if (e.mode === 'cine' || e.inactive) { e.vel.multiplyScalar(.85); e.finish(dt, e.cinePose || (e.armed ? GUARD : RELAX)); return; }
    e.pickFoe(dt); if (e.team !== 'ally' && !e.battle) e.perceive(dt);
    const P = e.foe && e.foe.alive && e.foe.spawned ? e.foe : PLAYER; const toP = _v1.set(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z); const dist = toP.length(); const angToP = Math.atan2(toP.x, toP.z);
    let base = e.armed ? (GUARDS[(MOVESETS[e.wcls] || MOVESETS.katana).guard] || GUARD) : RELAX; let tvx = 0, tvz = 0; let face = null;
    // states that lock movement
    if (['hurt', 'stagger', 'knockdown', 'guardbreak', 'parried', 'victim'].includes(e.state)) { e.vel.x = damp(e.vel.x, 0, 6, dt); e.vel.z = damp(e.vel.z, 0, 6, dt); if ((e.clipDone() || !e.clip) && e.stun <= 0 && e.state !== 'victim') { e.state = 'move'; e.clip = null; e.cool = rr(.2, .8); } e.finish(dt, base, true); return; }
    if (e.state === 'attack') { if (e.atk && e.clipT > e.atk.win[0] - .05 && e.atk.red !== undefined) { } attackUpdate(e, dt); e.finish(dt, base, true); return; }
    if (e.state === 'shoot') { e.shootUpdate(dt, dist, angToP); e.finish(dt, e.wcls === 'gun' ? GUN_AIM : BOW_AIM, true); return; }
    switch (e.mode) {
      case 'idle': {
        if (e.patrol && e.patrol.length) { const tp = e.patrol[e.pi % e.patrol.length]; if (e.steer(tp.x, tp.z, 1.4, dt, { arrive: 1 })) { e.vel.multiplyScalar(.5); e.waitT -= dt; if (e.waitT < 0) { e.pi++; e.waitT = rr(2, 5); } } }
        else if (e.post) { if (e.steer(e.post.x, e.post.z, 1.4, dt, { arrive: .6 })) { e.vel.multiplyScalar(.5); if (e.post.yaw !== undefined) e.yaw = dampAngle(e.yaw, e.post.yaw, 3, dt); base = e.activity === 'sit' ? SIT_CROSS : e.activity === 'warm' ? POSES.arms : e.activity === 'drink' ? SIT_CROSS : e.activity === 'sleep' ? LIE : RELAX; } }
        else { e.waitT -= dt; e.vel.multiplyScalar(.8); if (e.waitT < 0) { e.yaw += rr(-1.4, 1.4); e.waitT = rr(3, 7); } }
        if (e.alert > .05) face = angToP;
        break;
      }
      case 'suspicious': {
        e.suspT += dt; const tgt = e.lastSeen || P.pos; face = Math.atan2(tgt.x - e.pos.x, tgt.z - e.pos.z);
        if (e.suspT > 1.2 && e.alert > .25) e.steer(tgt.x, tgt.z, 1.5, dt, { arrive: 2 }); else e.vel.multiplyScalar(.85);
        if (e.alert <= .02 || e.suspT > 14) { e.mode = 'idle'; e.say(pick(['Nur der Wind …', 'Hm. Nichts.', 'Bilde ich mir das ein?'])); }
        break;
      }
      case 'search': {
        e.searchT -= dt; const tgt = e.lastSeen || e.home; if (!e.armed && e.wcls !== 'bow') e.draw();
        if (e.steer(tgt.x + Math.sin(e.t * .7) * 4, tgt.z + Math.cos(e.t * .5) * 4, 2.6, dt, { arrive: 1.5 })) { e.vel.multiplyScalar(.6); }
        if (e.searchT < 0) { e.mode = 'idle'; e.alert = 0; e.holster(); e.say(pick(['Weg. Zurück auf Posten.', 'Verschwunden …'])); }
        break;
      }
      case 'flee': { const away = _v2.set(-toP.x, 0, -toP.z).normalize(); e.steer(e.pos.x + away.x * 10, e.pos.z + away.z * 10, 5.2, dt); if (dist > 60) { e.despawnLater = true; } base = RELAX; break; }
      case 'surrender': { e.vel.multiplyScalar(.7); face = angToP; base = POSES.kneel; break; }
      case 'combat': {
        if (!P.alive || !hostile(e, P)) { if (e.team === 'ally' || e.battle) { e.foe = null; e.foeT = 0; e.vel.multiplyScalar(.8); break; } e.mode = 'search'; e.searchT = 8; TOKENS.delete(e); break; }
        face = angToP; e.cool -= dt;
        if (e.T.ranged) { e.rangedCombat(dt, dist, toP); break; }
        if (e.data.boss) e.bossPhase();
        // dodge / block reactions to the player's attack
        if (P.state === 'attack' && P.atk && dist < 4 && P.clipT < P.atk.win[0] && !e.reacted) {
          e.reacted = true; const spamBonus = Math.min(.5, e.spam * .14);
          if (e.T.dodge && rand() < e.T.dodge + spamBonus) { e.sidestep(toP); }
          else if (rand() < (e.T.block || .1) + spamBonus && e.state === 'move') { e.blocking = .7; e.blockStart = G.time - (rand() < (e.T.parry || 0) + spamBonus * .3 ? 0 : 1); }
        }
        if (P.state !== 'attack') e.reacted = false;
        const vsP = P === PLAYER; const has = !vsP || TOKENS.has(e) || e.data.boss;
        if (!has && TOKENS.size < maxTokens() && e.cool < 0) TOKENS.add(e);
        const range = (WEAPONS[e.weaponId] || WEAPONS.katana).reach * .82;
        const want = has ? range : rr(4.5, 5.5);
        if (dist > want + .5) { const s = dist > 10 ? (e.T.speed || 4.4) * 1.25 : (e.T.speed || 4.4) * .7; tvx = toP.x / dist * s; tvz = toP.z / dist * s; }
        else if (dist < want - .9) { tvx = -toP.x / dist * 2.2; tvz = -toP.z / dist * 2.2; }
        else if (!has) { tvx = toP.z / dist * e.strafe * 1.4; tvz = -toP.x / dist * e.strafe * 1.4; if (rand() < dt * .3) e.strafe *= -1; }
        const focusSpeed = lerp(1, .7, G.focusBlend || 0);
        e.vel.x = damp(e.vel.x, tvx * e.speedMul * focusSpeed, 8, dt); e.vel.z = damp(e.vel.z, tvz * e.speedMul * focusSpeed, 8, dt);
        if (e.blocking > 0) base = BLOCK;
        if (has && dist < range + .6 && e.cool < 0 && P.alive && e.blocking <= 0) e.beginAttack(dist, P);
        if (e.T.kunai && e.cool < -1 && dist > 6 && dist < 18 && rand() < dt * .6) e.throwKunai();
        if (e.T.smoke && e.hp < e.maxHp * .5 && !e.usedSmoke) { e.usedSmoke = true; fireProjectile('smoke', e.pos.clone().setY(e.pos.y + 1), V3(0, 2, 0), e, 0, { fuse: .2 }); e.sidestep(toP, 7); }
        if (e.T.wolves && !e.summoned && e.hp < e.maxHp * .6) { e.summoned = true; e.say('Meine Brüder! Zerreißt ihn!'); for (let i = 0; i < 3; i++) { const a = rand() * TAU; const w = spawnAnimal('wolf', e.pos.x + Math.cos(a) * 12, e.pos.z + Math.sin(a) * 12); w.huntTarget = P; w.attack(P, 40); } }
        break;
      }
    }
    if (e.mode !== 'combat') { TOKENS.delete(e); }
    if (face !== null && e.state === 'move') e.yaw = dampAngle(e.yaw, face, 7, dt);
    e.finish(dt, base);
  }
  finish(dt, base, locked) {
    const e = this; const hs = Math.hypot(e.vel.x, e.vel.z);
    if (!locked && e.mode !== 'combat' && hs > .3) e.yaw = dampAngle(e.yaw, Math.atan2(e.vel.x, e.vel.z), 7, dt);
    e.spd = damp(e.spd, hs < .2 ? 0 : hs < 2.5 ? 1 : hs < 5.5 ? 2 : 3, 7, dt); e.ph += dt * hs * 1.9;
    if (e.spawned) e.moveTo(dt, e.vel.x, e.vel.z);
    if (e.rig && e.updateAnim !== false) { const pose = e.state === 'move' && e.spd > .15 && !e.clip ? locoPose(e.ph, e.spd, base === RELAX ? RELAX : base, false, e.t, _ePose) : base; e.animate(dt, pose); e.rig.grip = e.armed ? 1 : .3; }
  }
  beginAttack(dist, T = PLAYER) {
    const e = this; const set = MOVESETS[e.wcls] || MOVESETS.katana; let clip = pick(set.light); let red = false;
    if (e.T.heavy && rand() < e.T.heavy) { clip = set.heavy; red = true; }
    else if (e.data.boss && rand() < .25 + e.phase * .1) { clip = rand() < .5 ? set.thrust : set.heavy; red = true; }
    if (e.spam > 2.2 && rand() < .6) { clip = set.thrust; red = rand() < .5; e.spam = 0; e.say(pick(['Zu durchschaubar!', 'Immer derselbe Trick?'])); }
    startAttack(e, clip, { speed: e.atkSpeed * (e.data.boss ? 1 + e.phase * .12 : 1), red, dmgMul: [.7, 1, 1.25][SETTINGS.game.difficulty] * (e.data.dmgMul || 1), target: T });
    if (T === PLAYER) e.telegraph(red); e.cool = e.data.boss ? rr(.5, 1.2) : rr(1.4, 3);
    if (!e.data.boss) { setTimeout(() => TOKENS.delete(e), 1600); }
    e.chain = e.data.boss ? Math.floor(rr(1, 3 + e.phase)) : 0;
  }
  sidestep(toP, dist = 3.5) { const e = this; const side = rand() < .5 ? 1 : -1; const v = _v2.set(toP.z * side, 0, -toP.x * side).normalize().multiplyScalar(dist * 2.2); e.vel.copy(v).addScaledVector(toP.clone().normalize(), -2); e.play('sidestep', 1.3); e.iframe = .35; SFX.whoosh(.5); }
  throwKunai() { const e = this; const T = e.foe && e.foe.alive ? e.foe : PLAYER; const from = e.pos.clone().setY(e.pos.y + 1.4); const to = T.pos.clone().setY(T.pos.y + 1.1); const d = to.sub(from); const t = d.length() / 28; d.y += 6 * t * t; fireProjectile('kunai', from, d.normalize().multiplyScalar(28), e, 14); e.play('throw'); e.cool = rr(1, 2); }
  rangedCombat(dt, dist, toP) {
    const e = this; const keep = e.T.keep || 15; const isGun = e.T.ranged === 'gun';
    if (!e.armed) e.draw();
    if (dist < keep * .5) { e.vel.x = damp(e.vel.x, -toP.x / dist * 3.6, 6, dt); e.vel.z = damp(e.vel.z, -toP.z / dist * 3.6, 6, dt); }
    else if (dist > keep * 1.6) { e.vel.x = damp(e.vel.x, toP.x / dist * 3.4, 6, dt); e.vel.z = damp(e.vel.z, toP.z / dist * 3.4, 6, dt); }
    else e.vel.multiplyScalar(.85);
    if (e.cool < 0 && dist < 55 && e.canSee) { e.state = 'shoot'; e.shotT = 0; e.shot = false; if (isGun) { e.telegraph(true); } }
  }
  shootUpdate(dt, dist, angToP) {
    const e = this; const isGun = e.T.ranged === 'gun'; e.shotT += dt; e.vel.multiplyScalar(.8); e.yaw = dampAngle(e.yaw, angToP, 8, dt);
    const aimT = isGun ? 1.3 : .9;
    if (e.shotT > aimT && !e.shot) {
      const T = e.foe && e.foe.alive ? e.foe : PLAYER;
      e.shot = true; const from = e.pos.clone().setY(e.pos.y + 1.5 * e.scale); const lead = T.pos.clone().setY(T.pos.y + 1.15).addScaledVector(T.vel, dist / (isGun ? 200 : 38) * (rand() < .5 ? 1 : .3));
      const d = lead.sub(from); const err = (isGun ? .025 : .045) * [1.4, 1, .7][SETTINGS.game.difficulty]; d.normalize().add(V3(rr(-err, err), rr(-err, err), rr(-err, err))).normalize();
      if (isGun) { fireProjectile('bullet', from, d.multiplyScalar(200), e, 32 * [.7, 1, 1.25][SETTINGS.game.difficulty]); SFX.gunshot(e.pos); sparks(from.clone().addScaledVector(d, .1), 8, [1, .8, .4]); for (let i = 0; i < 8; i++) FX.smoke.emit(from.x, from.y, from.z, d.x * 2, .5, d.z * 2, 2, .4, .75, .73, .7, .5, 0, 1, 1.5); makeNoise(e.pos, 60, 'gunshot', e); e.cool = 4.5; }
      else { const v = d.clone(); const t = dist / 36; v.multiplyScalar(36); v.y += 9.8 * t * .5; fireProjectile('arrow', from, v, e, 13 * [.7, 1, 1.25][SETTINGS.game.difficulty]); SFX.bowRelease(e.pos); e.cool = rr(2.2, 3.6); }
    }
    if (e.shotT > aimT + .5) { e.state = 'move'; }
  }
  // target selection: the player first, otherwise the nearest hostile actor (battles, allies)
  pickFoe(dt) {
    const e = this; e.foeT = (e.foeT || 0) - dt; if (e.foeT > 0 && e.foe && e.foe.alive) return; e.foeT = rr(.5, .9);
    const P = PLAYER; const pOk = P && P.alive && hostile(e, P) && (e.aware || e.battle) && e.dist(P) < 26;
    if (pOk && e.team !== 'ally') { e.foe = P; return; }
    if (e.team !== 'ally' && !e.battle) { e.foe = null; return; }
    let best = null, bd = e.battle ? 90 : 35; for (const o of ACTORS) { if (o === e || !o.alive || !o.spawned || (o.kind !== 'enemy' && o !== P)) continue; if (!hostile(e, o)) continue; const d = e.dist(o) + (o.foe === e ? -3 : 0) + (o === P ? -4 : 0); if (d < bd) { bd = d; best = o; } }
    e.foe = best; if (best && (e.team === 'ally' || e.battle)) { if (e.mode !== 'combat') { e.mode = 'combat'; e.aware = true; if (!e.armed) e.draw(); } }
  }
  bossPhase() {
    const e = this; const f = e.hp / e.maxHp; const ph = f < .3 ? 2 : f < .62 ? 1 : 0;
    if (ph > e.phase) { e.phase = ph; e.staggerImmune = 2; G.slowmo = .5; BUS.emit('bossPhase', e, ph); if (e.type === 'kurogane') { e.say(ph === 1 ? 'Genug gespielt. Spüre das Gewicht des Sterns!' : 'Ich bin der Mond … ich falle nicht!'); e.speedMul = 1 + ph * .15; if (ph === 1) { e.armor = .5; e.setWeapon('nodachi'); e.draw(); } } else e.say(pick(['Jetzt wird es ernst!', 'Du bist stärker als gedacht …', 'Ich werde dich zerquetschen!'])); }
  }
}
const _ePose = P0();
function spawnEnemy(type, x, z, o = {}) { const e = new Enemy(type, x, z, o); return e; }
