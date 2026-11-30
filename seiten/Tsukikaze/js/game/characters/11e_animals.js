// =============================================================================
//  11e ANIMALS: domestic & wild animal AI (graze, wander, sit, sleep, flee,
//               herds, packs, charge, bite, pets that follow), birds & flocks,
//               fish & koi, horses (riding, saddles, buying, calling),
//               the shark of the open sea
// =============================================================================
const AN = {
  horse: { cls: 'quad', hp: 260, walk: 1.7, run: 12, len: 2.0, y: 1.3, r: .4, temper: 'domestic', block: 1, back: 1.71, name: 'Pferd' },
  cow: { cls: 'quad', hp: 200, walk: 1.0, run: 5.5, len: 2.1, y: 1.15, r: .48, temper: 'domestic', block: 1, back: 1.62, name: 'Kuh' },
  goat: { cls: 'quad', hp: 55, walk: 1.1, run: 6.5, len: .95, y: .62, r: .24, temper: 'domestic', name: 'Ziege' },
  dog: { cls: 'quad', hp: 70, walk: 1.4, run: 8.5, len: .8, y: .42, r: .2, temper: 'dog', bite: 9, pet: 1, name: 'Hund' },
  cat: { cls: 'quad', hp: 30, walk: .8, run: 6.5, len: .5, y: .25, r: .12, temper: 'cat', pet: 1, name: 'Katze' },
  deer: { cls: 'quad', hp: 90, walk: 1.2, run: 11, len: 1.3, y: .92, r: .28, temper: 'prey', block: 1, name: 'Hirschkuh', sense: 34, herd: 1 },
  stag: { cls: 'quad', hp: 140, walk: 1.2, run: 11, len: 1.35, y: .96, r: .3, temper: 'prey', block: 1, bite: 18, name: 'Hirsch', sense: 30, brave: .35, herd: 1 },
  rabbit: { cls: 'quad', hp: 10, walk: .7, run: 8, len: .36, y: .19, r: .1, temper: 'prey', hop: 1, name: 'Hase', sense: 14 },
  fox: { cls: 'quad', hp: 35, walk: 1.2, run: 9, len: .7, y: .36, r: .15, temper: 'prey', name: 'Fuchs', sense: 22 },
  boar: { cls: 'quad', hp: 150, walk: 1.0, run: 8.5, len: 1.2, y: .68, r: .32, temper: 'boar', block: 1, bite: 18, name: 'Wildschwein', sense: 14 },
  wolf: { cls: 'quad', hp: 95, walk: 1.5, run: 10.5, len: 1.15, y: .7, r: .26, temper: 'wolf', bite: 13, name: 'Wolf', sense: 40 },
  bear: { cls: 'quad', hp: 420, walk: 1.1, run: 9, len: 1.65, y: .8, r: .46, temper: 'bear', block: 1, bite: 32, name: 'Bär', sense: 22 },
  monkey: { cls: 'quad', hp: 30, walk: 1.0, run: 6, len: .55, y: .47, r: .15, temper: 'prey', name: 'Makak', sense: 8 },
  chicken: { cls: 'bird', hp: 8, walk: .55, run: 3.4, fly: 0, len: .3, y: .27, r: .12, name: 'Huhn', sense: 2.6 },
  crow: { cls: 'bird', hp: 6, walk: .6, run: 2, fly: 9, len: .3, y: .12, r: .1, name: 'Krähe', sense: 9 },
  gull: { cls: 'bird', hp: 6, walk: .6, run: 2, fly: 10, len: .35, y: .13, r: .12, name: 'Möwe', sense: 7, circle: 1 },
  crane: { cls: 'bird', hp: 20, walk: .5, run: 2, fly: 8, len: .8, y: .95, r: .18, name: 'Kranich', sense: 18, wade: 1 },
  heron: { cls: 'bird', hp: 15, walk: .4, run: 2, fly: 7, len: .7, y: .7, r: .16, name: 'Graureiher', sense: 15, wade: 1 },
  fish: { cls: 'fish', hp: 4, walk: .6, run: 3.5, len: .4, y: 0, r: .06, name: 'Fisch', sense: 3 },
  koi: { cls: 'fish', hp: 4, walk: .35, run: 2.5, len: .5, y: 0, r: .07, name: 'Koi', sense: 2 },
};
const WILD_SPECIES = new Set(['wolf', 'bear', 'boar', 'deer', 'stag', 'rabbit', 'fox', 'monkey', 'crow', 'gull', 'crane', 'heron', 'fish']);
const STUN_STATES = new Set(['hurt', 'stagger', 'knockdown', 'guardbreak', 'parried']);
const _seat = V3(), _aw = V3();
let PACK_TOKENS = 0;
class Animal extends Actor {
  constructor(species, x, z, o = {}) {
    const S = AN[species]; const team = o.team || (WILD_SPECIES.has(species) ? 'wild' : 'civil');
    super({ kind: o.kind || 'animal', team, name: o.name || S.name, hp: S.hp * (o.hpMul || 1), poise: S.hp * .6, x, z, y: o.y, yaw: o.yaw ?? rand() * TAU });
    this.species = species; this.S = S; this.variant = o.variant ?? null; this.scale = (o.scale || 1) * (S.cls === 'fish' ? rr(.75, 1.35) : rr(.92, 1.08));
    this.ai = this; this.mode = o.mode || 'idle'; this.modeT = rr(1, 5); this.anchor = o.anchor ? o.anchor.clone() : V3(x, 0, z); this.range = o.range ?? 18; this.tether = o.tether || 0;
    this.tame = !!o.tame; this.pettable = !!S.pet; this.huntable = team === 'wild'; this.persist = !!o.persist; this.wild = !o.persist; this.herd = o.herd || null;
    this.bodyDir = V3(0, 0, 1); this.bodyLen = S.len * this.scale; this.bodyY = S.y * this.scale; this.bodyR = S.r; this.bodyH = S.y * 1.4; this.r = S.r;
    this.usePhys = !!S.block; this.gaitPh = rand(); this.speedNow = 0; this.turn = 0; this.lookYaw = 0; this.graze = 0; this.sitK = 0; this.lieK = 0; this.rearK = 0; this.rearT = 0; this.alertK = 0;
    this.spr = { roll: 0, vr: 0, head: 0, vh: 0 }; this.cool = 0; this.biteT = 0; this.fear = 0; this.follow = false; this.goal = null; this.goalSpeed = 0; this.atkTarget = null; this.lookAtP = null;
    this.night = !!o.night; this.data.lootMul = 1;
    if (S.cls === 'bird') { this.mode = o.mode || 'ground'; this.act = 'walk'; this.flock = o.flock || null; }
    if (S.cls === 'fish') { this.mode = 'swim'; this.depth = o.depth ?? rr(.25, .7); this.pos.y = Math.max(hAt(x, z) + .2, this.waterTop() - this.depth); }
    if (o.saddled) this.saddled = true;
  }
  get head() { return _v4.copy(this.pos).setY(this.pos.y + this.S.y * 1.25 * this.scale); }
  waterTop() { const wl = waterLevelAt(this.pos.x, this.pos.z); return wl > .01 ? wl : 0; }
  spawn() {
    if (this.spawned || (!this.alive && !this.corpse)) return; this.spawned = true;
    if (!this.rig) {
      this.rig = makeAnimal(this.species, this.variant); this.rig.root.scale.setScalar(this.scale); this.rig.root.rotation.order = 'YXZ'; this.rig.mesh.layers.enable(FOCUSABLE_LAYER);
      if (this.saddled) addSaddle(this);
      if (this.S.cls !== 'quad') this.rig.mesh.castShadow = this.S.len > .5;
    }
    scene.add(this.rig.root); this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw;
    if (this.usePhys && PHYS.world && this.alive && this.S.cls === 'quad') this.ch = PHYS.makeChar(this.pos.x, this.pos.y, this.pos.z, Math.min(.5, this.S.r * 1.1) * this.scale, Math.max(.2, this.S.y * .42) * this.scale, GRP.ACTOR, { climb: 44, step: .4, mass: 300, snap: .6 });
  }
  play(name) { // human clips don't exist for animals: map to reactions
    this.clip = null;
    if (name === 'parried' || name === 'stagger' || name === 'guardBreak' || name === 'knockdown') { this.stun = Math.max(this.stun, name === 'knockdown' ? 1.6 : .9); this.spr.vr += (rand() < .5 ? -1 : 1) * 3; this.spr.vh += (rand() < .5 ? -1 : 1) * 4; this.biteT = 0; }
    else if (name === 'hurt') { this.spr.vr += (rand() < .5 ? -1 : 1) * 2; this.spr.vh += (rand() < .5 ? -1 : 1) * 3; }
  }
  voice(k) { if (k === 'hurt') SFX.animal(this.species, 'hurt'); else if (k === 'death') SFX.animal(this.species, 'death'); }
  // ----------------------------------------------------------------- update
  update(dt) {
    const a = this; a.t += dt; a.stun = Math.max(0, a.stun - dt); a.cool -= dt; a.staggerImmune = Math.max(0, a.staggerImmune - dt); a.rearT = Math.max(0, a.rearT - dt);
    if (a.hitFlash > 0) { a.hitFlash -= dt; if (a.hitFlash <= 0 && a.rig) a.rig.mat.userData.cu.uHit.value = 0; }
    if (!a.alive) { a.deadUpdate(dt); return; }
    if (a.burn > 0) { a.burn -= dt; a.hp -= dt * 10; fireFX(a.pos.clone().setY(a.pos.y + a.S.y), .4); if (a.hp <= 0) { killActor(a, PLAYER, { dir: V3(0, 0, 1) }); return; } a.fear = 1; if (a.mode !== 'flee') a.fleeFrom(a.pos.clone().add(V3(rr(-1, 1), 0, rr(-1, 1))), 40); }
    if (a.immortal && a.hp < a.maxHp) a.hp = Math.min(a.maxHp, a.hp + dt * 2);
    if (a.S.cls === 'bird') { a.birdUpdate(dt); return; }
    if (a.S.cls === 'fish') { a.fishUpdate(dt); return; }
    if (a.rider) { a.animQuad(dt); return; }
    if (STUN_STATES.has(a.state)) { if (a.stun <= 0) a.state = 'move'; a.goalSpeed = 0; }
    else a.think(dt);
    a.moveQuad(dt);
    a.animQuad(dt);
  }
  // -------------------------------------------------------------- behaviour
  think(dt) {
    const a = this, S = a.S, P = PLAYER; a.modeT -= dt;
    const dP = P && P.alive ? a.dist(P) : 1e9; a.lookAtP = null;
    const night = TOD.night > .5;
    // loud noises scare everything except predators on the hunt
    if (a.mode !== 'flee' && a.mode !== 'attack' && rand() < dt * 4) for (const n of NOISES) { if (G.time - n.t > .7 || n.heardA === a) continue; const d = n.pos.distanceTo(a.pos); if ((n.kind === 'explosion' || n.kind === 'gunshot') && d < n.r * .7 || n.kind === 'combat' && d < 10 && S.temper !== 'wolf' && S.temper !== 'bear') { n.heardA = a; if (S.temper === 'dog' && a.follow) continue; a.fleeFrom(n.pos, a.persist ? 18 : 45); a.alarmHerd(n.pos); break; } }
    switch (S.temper) {
      case 'domestic': {
        if (a.horseKey && a.mode === 'call') { a.callUpdate(dt); return; }
        if (a.mode === 'flee') { if (a.modeT < 0 || !a.goal) { a.mode = 'idle'; a.modeT = rr(2, 5); a.goal = a.persist ? a.anchor.clone() : null; a.goalSpeed = S.walk; } return; }
        if (dP < 6 && P.spd > 2.6 && !a.tame && !a.tether && rand() < dt) { a.fleeFrom(P.pos, 8, .5); return; }
        a.calm(dt, dP, night); break;
      }
      case 'cat': {
        if (a.mode === 'flee') { if (a.modeT < 0 || !a.goal) { a.mode = 'idle'; a.modeT = rr(2, 4); } return; }
        if (dP < 4 && (P.spd > 2.6 || P.state === 'attack')) { a.fleeFrom(P.pos, 12, .9); SFX.animal('cat', 'hiss'); return; }
        if (dP < 6 && P.crouch && a.mode !== 'follow' && rand() < dt * .5) { a.mode = 'curious'; a.modeT = rr(4, 8); }
        if (a.mode === 'curious') { a.lookAtP = P.pos; if (dP > 1.2) { a.goal = P.pos.clone(); a.goalSpeed = S.walk; } else { a.goal = null; a.mode = 'sit'; a.modeT = rr(4, 9); } return; }
        if (a.follow) { a.followUpdate(dt, dP, 2.2); return; }
        a.calm(dt, dP, night); break;
      }
      case 'dog': {
        if (a.mode === 'flee') { if (a.modeT < 0 || !a.goal) { a.mode = 'idle'; a.modeT = 2; } return; }
        // protect: bite enemies that fight the player (or the village)
        if (a.mode !== 'attack' && rand() < dt * 2) { const e = ACTORS.find(o => o.alive && o.spawned && o.kind === 'enemy' && o.aware && o.dist(a) < (a.follow ? 16 : 11)); if (e) { a.attack(e); SFX.animal('dog', 'bark'); } }
        if (a.mode === 'attack') { a.attackUpdate(dt); return; }
        if (P.angry || (P.wanted && a.persist)) { if (dP < 10 && rand() < dt * 1.5) { SFX.animal('dog', 'bark'); a.lookAtP = P.pos; } }
        if (a.follow) { a.followUpdate(dt, dP, 2.6); return; }
        if (dP < 5 && night && !a.metP && rand() < dt) { a.metP = true; SFX.animal('dog', 'bark'); a.mode = 'alert'; a.modeT = 2; }
        if (a.mode === 'alert') { a.lookAtP = P.pos; a.goal = null; if (a.modeT < 0) a.mode = 'idle'; return; }
        a.calm(dt, dP, night); break;
      }
      case 'prey': {
        if (a.mode === 'attack') { a.attackUpdate(dt); if (a.modeT < 0) a.fleeFrom(P.pos, 50); return; }
        if (a.mode === 'flee') { if (a.modeT < 0 || !a.goal) { a.mode = 'idle'; a.modeT = rr(1, 3); a.alertK = 1; } return; }
        const sense = a.senseRange(P);
        if (dP < sense) {
          if (a.mode !== 'alert') { a.mode = 'alert'; a.modeT = S.hop ? .25 : rr(.6, 1.6); a.goal = null; SFX.animal(a.species, 'alert'); }
          a.lookAtP = P.pos; if (a.modeT < 0 || dP < sense * .55 || P.spd > 2.6 || P.aiming && P.drawT > .3 && rand() < dt * 2) { a.fleeFrom(P.pos, rr(45, 80)); a.alarmHerd(P.pos); }
          return;
        }
        if (a.mode === 'alert') { a.lookAtP = P.pos; if (a.modeT < -2) { a.mode = 'idle'; a.modeT = rr(1, 3); } return; }
        a.calm(dt, dP, night); break;
      }
      case 'boar': {
        if (a.mode === 'attack') { a.attackUpdate(dt); if (a.modeT < 0 && a.dist(a.atkTarget || P) > 8) { a.mode = 'idle'; a.atkTarget = null; } return; }
        if (a.mode === 'flee') { if (a.modeT < 0) a.mode = 'idle'; return; }
        if (dP < a.senseRange(P) * .55 && !P.mount) { SFX.animal('boar', 'angry'); a.attack(P, 14); return; }
        if (dP < a.senseRange(P)) { a.lookAtP = P.pos; a.goal = null; a.mode = 'alert'; return; }
        a.calm(dt, dP, night); break;
      }
      case 'wolf': {
        if (a.mode === 'attack') { a.attackUpdate(dt); if (a.hp < a.maxHp * .3) { a.fleeFrom(P.pos, 70); PACK_TOKENS = Math.max(0, PACK_TOKENS - 1); } return; }
        if (a.mode === 'flee') { if (a.modeT < 0) a.mode = 'idle'; return; }
        const pack = a.herd ? ACTORS.filter(o => o.herd === a.herd && o.alive && o.spawned).length : 1;
        const hunting = a.huntTarget || ((night || regionAt(a.pos.x, a.pos.z) === 'kuroimori' || regionAt(a.pos.x, a.pos.z) === 'swamp') && pack >= 2);
        if (hunting && dP < (a.huntTarget ? 200 : S.sense) && !P.mount) {
          if (a.mode !== 'stalk') { a.mode = 'stalk'; a.stalkA = Math.atan2(a.pos.z - P.pos.z, a.pos.x - P.pos.x); a.modeT = rr(4, 9); if (rand() < .5) SFX.animal('wolf', 'growl'); }
          a.stalkA += dt * .35 * (a.id % 2 ? 1 : -1); const R = dP > 14 ? 7 : 9; a.goal = V3(P.pos.x + Math.cos(a.stalkA) * R, 0, P.pos.z + Math.sin(a.stalkA) * R); a.goalSpeed = dP > 16 ? S.run * .8 : S.walk * 2.2; a.lookAtP = P.pos;
          if (a.modeT < 0 && PACK_TOKENS < 2) { PACK_TOKENS++; a.hasToken = true; a.attack(P, 10); }
          return;
        }
        if (dP < 22 && !hunting) { a.lookAtP = P.pos; if (dP < 14) { a.fleeFrom(P.pos, 40, .7); return; } }
        if (night && rand() < dt * .01) SFX.animal('wolf', 'howl');
        a.calm(dt, dP, night); break;
      }
      case 'bear': {
        if (a.mode === 'attack') { a.attackUpdate(dt); if (a.hp < a.maxHp * .25) a.fleeFrom(P.pos, 80); else if (a.modeT < 0 && dP > 18) { a.mode = 'idle'; } return; }
        if (a.mode === 'flee') { if (a.modeT < 0) a.mode = 'idle'; return; }
        if (a.mode === 'warn') { a.lookAtP = P.pos; a.goal = null; a.rearT = Math.max(a.rearT, .2); if (a.modeT < 0) { if (dP < 11) { SFX.animal('bear', 'roar'); a.attack(P, 20); } else { a.mode = 'idle'; a.modeT = 3; } } return; }
        if (dP < 13 && !P.mount) { a.mode = 'warn'; a.modeT = 1.8; SFX.animal('bear', 'roar'); a.rearT = 1.6; shake(.15); return; }
        a.calm(dt, dP, night); break;
      }
    }
  }
  senseRange(P) { const S = this.S; let r = S.sense || 15; if (P.crouch) r *= .5; if (P.spd > 2.6) r *= 1.4; if (P.mount) r *= 1.3; if (grassAt(P.pos.x, P.pos.z) > .45 && P.crouch) r *= .6; r *= 1 - clamp(P.stealth(), 0, .6) * .6; if (TOD.night > .5) r *= .75; return r; }
  // relaxed behaviours: idle / graze / wander / sit / sleep
  calm(dt, dP, night) {
    const a = this, S = a.S;
    if (a.modeT > 0 && a.mode !== 'follow') { if (a.mode === 'wander' && !a.goal) a.modeT = 0; if (a.mode === 'idle' && dP < 5) a.lookAtP = PLAYER.pos; return; }
    const sp = a.species; const r = rand(); a.goal = null; a.goalSpeed = 0;
    const grazer = ['horse', 'cow', 'goat', 'deer', 'stag', 'rabbit'].includes(sp);
    if ((sp === 'cat' || sp === 'dog') && (night || r < .25)) { a.mode = r < .5 || night ? 'sleep' : 'sit'; a.modeT = rr(night ? 20 : 8, night ? 60 : 25); return; }
    if (sp === 'bear' && r < .15) { a.mode = 'sleep'; a.modeT = rr(15, 40); return; }
    if (sp === 'wolf' && r < .2) { a.mode = 'sit'; a.modeT = rr(5, 15); return; }
    if (grazer && r < .55) { a.mode = 'graze'; a.modeT = rr(4, 14); return; }
    if (r < .78 || a.tether) { a.mode = 'idle'; a.modeT = rr(2, 7); if (a.tether) a.yaw += rr(-.4, .4); return; }
    // wander: herds stay together
    const lead = a.herd ? ACTORS.find(o => o.herd === a.herd && o.alive && o !== a && o.mode === 'wander' && o.goal) : null;
    const g = lead ? V3(lead.goal.x + rr(-5, 5), 0, lead.goal.z + rr(-5, 5)) : a.pickGoal(a.persist ? a.range : 30, a.persist ? a.anchor : a.pos);
    if (g) { a.mode = 'wander'; a.goal = g; a.goalSpeed = S.walk * (S.hop ? 1.6 : 1); a.modeT = rr(8, 20); }
  }
  pickGoal(range, from) { for (let i = 0; i < 8; i++) { const ang = rand() * TAU, d = Math.sqrt(rand()) * range; const x = from.x + Math.cos(ang) * d, z = from.z + Math.sin(ang) * d; if (waterDepthAt(x, z) < .05 && slopeAt(x, z) < .55 && (!this.persist || occAt(x, z) < 3)) return V3(x, 0, z); } return null; }
  fleeFrom(p, dist = 40, speedK = 1) {
    const a = this; let dx = a.pos.x - p.x, dz = a.pos.z - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let best = null;
    for (let i = 0; i < 9; i++) { const ang = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .4; const c = Math.cos(ang), s = Math.sin(ang); const fx = dx * c - dz * s, fz = dx * s + dz * c; const x = a.pos.x + fx * dist, z = a.pos.z + fz * dist; if (waterDepthAt(x, z) < .15 && waterDepthAt(a.pos.x + fx * 6, a.pos.z + fz * 6) < .2 && slopeAt(a.pos.x + fx * 6, a.pos.z + fz * 6) < .6) { best = V3(x, 0, z); break; } }
    a.goal = best || V3(a.pos.x + dx * dist, 0, a.pos.z + dz * dist); a.goalSpeed = a.S.run * speedK; a.mode = 'flee'; a.modeT = rr(4, 8) * (a.persist ? .6 : 1); a.fear = 1;
    if (a.hasToken) { a.hasToken = false; PACK_TOKENS = Math.max(0, PACK_TOKENS - 1); }
    if (a.S.temper === 'prey' && rand() < .6) SFX.animal(a.species, 'flee');
  }
  alarmHerd(p) { if (!this.herd) return; for (const o of ACTORS) if (o !== this && o.herd === this.herd && o.alive && o.mode !== 'flee' && o.mode !== 'attack' && o.dist(this) < 40) setTimeout(() => { if (o.alive && o.mode !== 'attack') o.fleeFrom(p, rr(45, 80)); }, rr(80, 450)); }
  followUpdate(dt, dP, keep) { const a = this, P = PLAYER; a.mode = 'follow'; if (dP > 60) { const b = camForward().negate(); a.teleport(P.pos.x + b.x * 12, hAt(P.pos.x + b.x * 12, P.pos.z + b.z * 12), P.pos.z + b.z * 12); } if (dP > keep + 1.5) { a.goal = P.pos.clone(); a.goalSpeed = dP > 9 ? a.S.run * .85 : a.S.walk * 1.6; } else { a.goal = null; a.goalSpeed = 0; a.lookAtP = P.pos; if (P.spd < .1 && rand() < dt * .1) { a.mode = 'sit'; } } if (G.inBuilding && dP < 20) { a.goal = null; } }
  petted() { const a = this; a.mode = a.species === 'cat' ? 'sit' : 'idle'; a.modeT = rr(4, 8); a.fear = 0; a.lookAtP = PLAYER.pos; a.happyT = 3; if (a.species === 'dog') { a.follow = true; SAVE.dogName = SAVE.dogName || pick(['Shiro', 'Kuro', 'Hachi', 'Pochi', 'Taro', 'Goro']); a.name = SAVE.dogName; } if (a.species === 'cat' && rand() < .3) a.follow = true; if (a.species === 'horse' || a.species === 'cow') { a.spr.vh += .6; } }
  // attack a target (bite / charge)
  attack(t, dur = 12) { const a = this; a.mode = 'attack'; a.atkTarget = t; a.modeT = dur; a.cool = rr(.2, .7); a.biteT = 0; a.goal = null; }
  attackUpdate(dt) {
    const a = this, S = a.S, T = a.atkTarget;
    if (!T || !T.alive || T === PLAYER && PLAYER.mount && a.species !== 'wolf') { a.mode = 'idle'; a.atkTarget = null; if (a.hasToken) { a.hasToken = false; PACK_TOKENS = Math.max(0, PACK_TOKENS - 1); } return; }
    const d = a.dist(T); const reach = S.len * .55 * a.scale + .9; a.lookAtP = T.pos;
    if (a.biteT > 0) {
      a.biteT += dt; const lunge = S.temper === 'boar' || a.species === 'stag' ? 1.35 : 1;
      if (!a.bitten && a.biteT > .2) { a.bitten = true; const ang = Math.abs(angDiff(a.yaw, Math.atan2(T.pos.x - a.pos.x, T.pos.z - a.pos.z)));
        if (d < reach + .5 * lunge && ang < 1.1) { const dir = V3(T.pos.x - a.pos.x, 0, T.pos.z - a.pos.z).normalize(); const r = resolveHit(a, T, { dmg: (S.bite || 8) * a.scale * [.7, 1, 1.25][SETTINGS.game.difficulty], poise: S.temper === 'bear' || S.temper === 'boar' ? 70 : 25, dir, part: 'chest', heavy: S.temper === 'bear' || S.temper === 'boar', point: T.pos.clone().setY(T.pos.y + .9), weapon: 'bite', kind: 'bite' }); if (r === 'hit' || r === 'kill') SFX.animal(a.species, 'bite'); } }
      if (a.biteT > .6) { a.biteT = 0; a.cool = S.temper === 'boar' ? rr(1.6, 2.6) : rr(.7, 1.6); if (a.hasToken && a.species === 'wolf') { a.hasToken = false; PACK_TOKENS = Math.max(0, PACK_TOKENS - 1); a.mode = 'stalk'; a.modeT = rr(2, 5); } }
      return;
    }
    if (d < reach && a.cool <= 0) { a.biteT = .001; a.bitten = false; const dir = _aw.set(T.pos.x - a.pos.x, 0, T.pos.z - a.pos.z).normalize(); a.vel.addScaledVector(dir, S.temper === 'boar' ? 7 : 4.5); a.yaw = Math.atan2(dir.x, dir.z); SFX.animal(a.species, 'attack'); return; }
    if (a.cool > 0 && d < 4 && S.temper !== 'boar') { const side = a.id % 2 ? 1 : -1; const ang = Math.atan2(a.pos.z - T.pos.z, a.pos.x - T.pos.x) + side * .9 * dt * 3; a.goal = V3(T.pos.x + Math.cos(ang) * 3.5, 0, T.pos.z + Math.sin(ang) * 3.5); a.goalSpeed = S.walk * 2.5; return; }
    if (S.temper === 'boar' && a.cool > 0) { // run past and turn
      if (!a.goal || a.dist(T) < 3) { const away = Math.atan2(a.pos.x - T.pos.x, a.pos.z - T.pos.z); a.goal = V3(a.pos.x + Math.sin(away) * 10, 0, a.pos.z + Math.cos(away) * 10); } a.goalSpeed = S.run * .6; return; }
    a.goal = T.pos.clone(); a.goalSpeed = d > 5 ? S.run : S.run * .55;
  }
  onHit(att, h) {
    const a = this, S = a.S; const side = h.dir ? Math.sign(h.dir.x * Math.cos(a.yaw) - h.dir.z * Math.sin(a.yaw)) || 1 : 1;
    a.spr.vr += side * (h.heavy ? 4 : 2.2); a.spr.vh += -side * (h.part === 'head' ? 6 : 2.5);
    if (S.cls !== 'quad') return;
    if (a.immortal && a.hp < a.maxHp * .25) { a.fleeFrom(att.pos, 50); return; }
    if (S.temper === 'boar' || S.temper === 'bear' || S.temper === 'wolf' || (S.temper === 'dog' && att !== PLAYER) || (S.temper === 'dog' && att === PLAYER && a.hp > a.maxHp * .5 && !a.follow)) { a.attack(att, 18); return; }
    if (a.species === 'stag' && rand() < (S.brave || 0) && a.hp > a.maxHp * .4) { a.attack(att, 6); return; }
    if (a.horseKey && att === PLAYER) { a.rearT = 1.2; SFX.animal('horse', 'neigh'); }
    a.fleeFrom(att.pos, a.persist ? 25 : 70); a.alarmHerd(att.pos);
    if (a.follow && att === PLAYER) a.follow = false;
  }
  // -------------------------------------------------------------- movement
  moveQuad(dt) {
    const a = this, S = a.S;
    if (a.tether && a.goal && Math.hypot(a.goal.x - a.anchor.x, a.goal.z - a.anchor.z) > a.tether) { a.goal.x = a.anchor.x + (a.goal.x - a.anchor.x) * .1; a.goal.z = a.anchor.z + (a.goal.z - a.anchor.z) * .1; }
    if (a.goal && a.goalSpeed > 0 && a.biteT <= 0 && a.rearT <= 0) {
      const arrive = a.mode === 'attack' ? .3 : Math.max(.5, S.len * .45);
      const arrived = a.steer(a.goal.x, a.goal.z, a.goalSpeed, dt, { arrive });
      const ax = a.pos.x + a.vel.x * .7, az = a.pos.z + a.vel.z * .7;
      if (waterDepthAt(ax, az) > .45 || slopeAt(ax, az) > .75) { a.vel.multiplyScalar(-.25); a.goal = null; if (a.mode === 'flee') a.modeT = 0; }
      if (arrived) { a.goal = null; if (a.mode === 'wander') a.modeT = 0; }
    } else if (a.biteT <= 0) { const k = a.rearT > 0 ? 9 : 5; a.vel.x = damp(a.vel.x, 0, k, dt); a.vel.z = damp(a.vel.z, 0, k, dt); }
    const hs = Math.hypot(a.vel.x, a.vel.z);
    if (hs > .12 && a.biteT <= 0) { const want = Math.atan2(a.vel.x, a.vel.z); const d = angDiff(a.yaw, want); const maxT = (S.len > 1.5 ? 2.4 : 4.5) * dt * (hs < 2 ? 1.6 : 1); const t = clamp(d, -maxT, maxT); a.yaw += t; a.turn = damp(a.turn, clamp(t / dt / 2, -1, 1), 6, dt); if (S.len > .8 && hs > .5) { const f = Math.max(0, Math.cos(d)); a.vel.x = Math.sin(a.yaw) * hs * f; a.vel.z = Math.cos(a.yaw) * hs * f; } }
    else if (a.lookAtP && a.mode !== 'sleep' && a.biteT <= 0) { const want = Math.atan2(a.lookAtP.x - a.pos.x, a.lookAtP.z - a.pos.z); if (Math.abs(angDiff(a.yaw, want)) > 1.3) a.yaw = dampAngle(a.yaw, want, 1.5, dt); }
    a.speedNow = Math.hypot(a.vel.x, a.vel.z);
    if (a.spawned) a.moveTo(dt, a.vel.x, a.vel.z); else { a.pos.x += a.vel.x * dt; a.pos.z += a.vel.z * dt; a.pos.y = hAt(a.pos.x, a.pos.z); }
    a.bodyDir.set(Math.sin(a.yaw), 0, Math.cos(a.yaw));
    // hoof / paw steps
    if (a.speedNow > .6 && a.distCam < 30) { const n = Math.floor(a.gaitPh * 4); if (n !== a.lastStep) { a.lastStep = n; if (S.len > 1) SFX.hoof(a.speedNow > 6 ? .9 : .45, surfaceType(a.pos), a.pos); if (a.speedNow > 7 && a.distCam < 40) { if (onSand(a.pos)) sandKick(a.pos, a.bodyDir, .6); else if (rand() < .4) dust(a.pos, 1, .6); } } }
  }
  callUpdate(dt) {
    const a = this, P = a.callTarget || PLAYER; const d = a.dist(P); a.lookAtP = P.pos;
    if (d > 5) { const off = _aw.set(P.pos.x - a.pos.x, 0, P.pos.z - a.pos.z).normalize(); a.goal = V3(P.pos.x - off.x * 3, 0, P.pos.z - off.z * 3); a.goalSpeed = d > 25 ? (a.H ? a.H.speed * .85 : 11) : d > 10 ? 6 : 2.5; }
    else { a.goal = null; a.goalSpeed = 0; if (a.speedNow < .5) { a.mode = 'idle'; a.modeT = 30; SFX.animal('horse', 'snort'); } }
    if (a.modeT < 0) { a.mode = 'idle'; }
  }
  // -------------------------------------------------------------- animation
  animQuad(dt) {
    const a = this, rig = a.rig; if (!rig) return;
    rig.root.position.copy(a.pos); rig.root.rotation.y = a.yaw;
    if (a.updateAnim === false) return;
    const S = a.S, sp = a.speedNow / a.scale;
    const gs = sp <= S.walk ? sp / S.walk * 1.2 : 1.2 + (sp - S.walk) / Math.max(.1, S.run - S.walk) * 9.8;
    const stride = S.len * (.7 + smoothstep(1.5, 9, gs) * 1.3);
    a.gaitPh = (a.gaitPh + dt * sp / Math.max(.15, stride) * (S.hop ? 1.5 : 1)) % 1;
    a.sitK = damp(a.sitK, a.mode === 'sit' ? 1 : 0, 3, dt); a.lieK = damp(a.lieK, a.mode === 'sleep' ? 1 : 0, 1.8, dt); a.graze = damp(a.graze, a.mode === 'graze' && sp < .3 ? 1 : 0, 2.2, dt);
    a.alertK = damp(a.alertK, a.mode === 'alert' || a.mode === 'warn' || a.mode === 'stalk' ? 1 : 0, 6, dt); a.rearK = damp(a.rearK, a.rearT > 0 ? 1 : 0, a.rearT > 0 ? 5 : 3, dt);
    a.idleLookT = (a.idleLookT || 0) - dt; if (a.idleLookT < 0) { a.idleLookT = rr(1.5, 5); a.idleLook = rand() < .55 ? rr(-.9, .9) : 0; a.sniff = rand() < .25 ? rr(.8, 1.6) : 0; } a.sniff = Math.max(0, (a.sniff || 0) - dt);
    const look = a.lookAtP ? clamp(angDiff(a.yaw, Math.atan2(a.lookAtP.x - a.pos.x, a.lookAtP.z - a.pos.z)), -1.2, 1.2) : (a.mode === 'sleep' ? 0 : a.idleLook || 0); a.lookYaw = damp(a.lookYaw, look, 4, dt);
    const L = (S.len * .5);
    const low = (a.sitK * .42 + a.lieK * .6) * S.y;
    quadGait(rig, a.gaitPh, gs, dt, { graze: a.graze, look: a.lookYaw, headUp: -a.alertK * .3 - (a.mode === 'stalk' ? -.45 : 0), lower: -low });
    const R = rig.rot;
    if (a.sitK > .01 && R.pelvis) { const k = a.sitK; const th = Math.asin(Math.min(.85, .42 * S.y / L)) * k; R.pelvis[0] -= th; R.lFU[0] += th; R.rFU[0] += th; R.lHU[0] -= 1.0 * k; R.rHU[0] -= 1.0 * k; R.lHL[0] += 1.7 * k; R.rHL[0] += 1.7 * k; R.lHF[0] -= .7 * k; R.rHF[0] -= .7 * k; }
    if (a.lieK > .01) { const k = a.lieK; R.lFU[0] -= 1.25 * k; R.rFU[0] -= 1.25 * k; R.lFL[0] += .2 * k; R.rFL[0] += .2 * k; R.lHU[0] -= 1.3 * k; R.rHU[0] -= 1.3 * k; R.lHL[0] += 2.3 * k; R.rHL[0] += 2.3 * k; R.lHF[0] -= 1.0 * k; R.rHF[0] -= 1.0 * k; if (R.neck1) { R.neck1[0] += .35 * k; R.head[0] += .2 * k; } if (R.tail1) R.tail1[1] = .6 * k; }
    if (a.biteT > 0 && R.neck1) { const k = Math.sin(clamp(a.biteT / .5, 0, 1) * Math.PI); R.neck1[0] += .35 * k; R.head[0] -= .5 * k; R.lFU[0] -= .3 * k; R.rFU[0] -= .3 * k; }
    if (a.rearK > .01 && R.lFU) { const k = a.rearK; R.lFU[0] -= .9 * k; R.rFU[0] -= .6 * k; R.lFL[0] -= 1.4 * k * (1 + Math.sin(a.t * 9) * .2); R.rFL[0] -= 1.2 * k; R.neck1[0] -= .4 * k; }
    if (a.happyT > 0 && R.tail1) { a.happyT -= dt; const w = Math.sin(a.t * 18) * .6; R.tail1[1] = w; R.tail2[1] = w; R.tail1[0] -= .6; }
    if (a.mode === 'sleep' && R.head) { R.head[0] += Math.sin(a.t * 1.2) * .02; }
    if (R.jaw) { // mouth: bite, snarl/warn, call, chew while grazing, the odd yawn when resting
      let j = 0; if (a.biteT > 0) j = .55 * Math.sin(clamp(a.biteT / .5, 0, 1) * Math.PI); else if (a.mode === 'warn' || a.mode === 'attack') j = .22 + Math.sin(a.t * 9) * .05;
      else if (a.graze > .4) j = (Math.sin(a.t * 6.5) * .5 + .5) * .1; else if (a.callT > 0) j = .4;
      if ((a.sitK > .5 || a.lieK > .5) && Math.sin(a.t * .13 + a.id) > .985) j = Math.max(j, .6);
      a.jawS = damp(a.jawS || 0, j, 14, dt); R.jaw[0] = a.jawS; }
    { const br = Math.sin(a.t * (a.speedNow > 4 ? 5 : a.mode === 'sleep' ? 1.1 : 1.8) + a.id); if (R.spine) R.spine[0] += br * .025; if (R.chest) R.chest[0] -= br * .02; if (R.neck1 && a.sniff > 0 && a.speedNow < .5) { R.neck1[0] += .45 * Math.min(1, a.sniff); R.head[0] += Math.sin(a.t * 14) * .06; } if (R.tail1 && a.speedNow < .5 && !a.happyT) { const w = Math.sin(a.t * 1.3 + a.id) * .25; R.tail1[1] += w; R.tail2[1] += w * 1.3; } if (R.lEar && Math.sin(a.t * 3.1 + a.id) > .96) { R.lEar[2] += .35; } }
    // hit springs
    const s = a.spr; s.vr += (-s.roll * 55 - s.vr * 7) * dt; s.roll += s.vr * dt; s.vh += (-s.head * 45 - s.vh * 6) * dt; s.head += s.vh * dt;
    if (R.neck2) { R.neck2[1] += s.head; R.head[1] += s.head * .6; }
    applyAnimalPose(rig);
    // body orientation: slope pitch, rearing around the hind hooves, hit roll
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); const hf = a.floorY ?? hAt(a.pos.x + fx * L, a.pos.z + fz * L), hb = a.floorY ?? hAt(a.pos.x - fx * L, a.pos.z - fz * L);
    const pitch = a.onGround ? Math.atan2(hf - hb, L * 2 * a.scale) : 0; a.pitchS = damp(a.pitchS || 0, clamp(pitch, -.5, .5), 6, dt);
    const ra = -a.rearK * (a.species === 'bear' ? 1.15 : .8); const H = rig.holder;
    H.rotation.set(-a.pitchS + ra, 0, s.roll * .3 + a.turn * -.12 * smoothstep(3, 10, a.speedNow));
    H.position.set(0, -(L) * Math.sin(ra), -L + L * Math.cos(ra));
    if (a.jumpT > 0) { a.jumpT += dt; if (a.onGround && a.jumpT > .2) a.jumpT = 0; }
  }
  // ------------------------------------------------------------------ death
  deadUpdate(dt) {
    const a = this; if (!a.rig || !a.spawned) return; const S = a.S; a.fallT = (a.fallT || 0) + dt; const k = smoothstep(0, .75, a.fallT);
    if (S.cls === 'bird' || S.cls === 'fish') {
      if (!a.onFloor) { a.vy = (a.vy || 0) - (S.cls === 'fish' ? 2 : 12) * dt; a.pos.y += a.vy * dt; const g = S.cls === 'fish' ? hAt(a.pos.x, a.pos.z) + .05 : Math.max(hAt(a.pos.x, a.pos.z), waterLevelAt(a.pos.x, a.pos.z)); if (a.pos.y <= g) { a.pos.y = g; a.onFloor = true; if (S.cls === 'bird') { dust(a.pos, 3, .4); for (let i = 0; i < 6; i++) FX.smoke.emit(a.pos.x, a.pos.y + .2, a.pos.z, rr(-.8, .8), rr(.2, 1), rr(-.8, .8), rr(1.5, 3), .06, .1, .1, .1, .9, 1.5, 1.5, 0); } } }
      a.rig.root.position.copy(a.pos); a.rig.root.rotation.z = k * 1.5; if (S.cls === 'bird') { birdPose(a.rig, 'glide', 0, 0); a.rig.rot.lWing1[2] = .3; applyAnimalPose(a.rig); } return;
    }
    if (a.fallSide === undefined) { const fd = a.fallDir || V3(1, 0, 0); a.fallSide = (fd.x * Math.cos(a.yaw) - fd.z * Math.sin(a.yaw)) > 0 ? -1 : 1; }
    if (a.fallT < 3) { quadGait(a.rig, 0, 0, dt, { graze: .5 * k }); const R = a.rig.rot; const tw = Math.exp(-a.fallT * 1.5) * Math.sin(a.fallT * 14) * .25; for (const L of ['lF', 'rF', 'lH', 'rH']) if (R[L + 'U']) { R[L + 'U'][0] += (L[1] === 'F' ? -.4 : .4) * k + tw; R[L + 'L'][0] += .3 * k; } if (R.tail1) R.tail1[1] = .4 * k; applyAnimalPose(a.rig); }
    const H = a.rig.holder; H.rotation.set(0, 0, a.fallSide * k * 1.45); H.position.set(0, S.r * .9 * Math.sin(k * 1.45), 0);
    a.pos.y = damp(a.pos.y, hAt(a.pos.x, a.pos.z), 8, dt); a.rig.root.position.copy(a.pos);
  }
  // ------------------------------------------------------------------ birds
  birdUpdate(dt) {
    const a = this, S = a.S, P = PLAYER; const dP = P ? Math.hypot(P.pos.x - a.pos.x, P.pos.z - a.pos.z) : 1e9; a.modeT -= dt;
    const g = hAt(a.pos.x, a.pos.z); const wl = waterLevelAt(a.pos.x, a.pos.z); let pose = 'walk', spd = 0;
    if (a.mode === 'ground') {
      if (a.modeT < 0) { a.modeT = rr(1.2, 5); a.act = rand() < .55 ? 'peck' : 'walk'; a.goal = a.act === 'walk' ? (() => { for (let i = 0; i < 6; i++) { const ang = rand() * TAU, d = rr(1, 6); const x = a.pos.x + Math.cos(ang) * d, z = a.pos.z + Math.sin(ang) * d; const wd = waterDepthAt(x, z); if (S.wade ? wd < .45 : wd < .02) return V3(x, 0, z); } return null; })() : null; }
      if (a.goal) { const dx = a.goal.x - a.pos.x, dz = a.goal.z - a.pos.z, d = Math.hypot(dx, dz); if (d < .2) a.goal = null; else { const v = (a.flee ? S.run : S.walk) * a.scale; a.pos.x += dx / d * v * dt; a.pos.z += dz / d * v * dt; a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 8, dt); spd = 1; } }
      pose = a.act === 'peck' && !a.goal ? 'peck' : 'walk';
      a.pos.y = S.wade && wl > g ? Math.max(g, wl - .32 * a.scale) : g;
      const sense = (S.sense || 6) * (P.crouch ? .55 : 1) * (P.spd > 2.6 || P.mount ? 1.6 : 1);
      let scare = dP < sense && P.alive;
      if (!scare) for (const n of NOISES) if (G.time - n.t < .5 && n.pos.distanceTo(a.pos) < n.r * 1.2 && n.kind !== 'step') { scare = true; break; }
      if (scare) { if (S.fly) a.takeOff(P.pos); else { a.flee = 1; const away = Math.atan2(a.pos.x - P.pos.x, a.pos.z - P.pos.z); a.goal = V3(a.pos.x + Math.sin(away) * 4, 0, a.pos.z + Math.cos(away) * 4); a.modeT = 1.5; if (rand() < dt * 8) SFX.animal(a.species, 'flee'); a.flapT = .6; } }
      else a.flee = 0;
      if (a.flapT > 0) { a.flapT -= dt; pose = 'fly'; a.pos.y += Math.sin(a.flapT * 9) * .15 + .1; }
    } else if (a.mode === 'fly') {
      if (!a.goal || a.modeT < -30) a.newFlightGoal();
      const tgt = a.goal; const dx = tgt.x - a.pos.x, dz = tgt.z - a.pos.z, dh = Math.hypot(dx, dz);
      const cruise = a.landing ? Math.max(hAt(tgt.x, tgt.z), waterLevelAt(tgt.x, tgt.z)) + (dh > 12 ? Math.min(dh * .35, 18) : 0) : tgt.y;
      const vs = (S.fly || 8) * (a.landing && dh < 15 ? .45 + dh / 30 : 1); const want = Math.atan2(dx, dz);
      if (a.circle) { a.circA += dt * vs / a.circR; const cx = a.circle.x + Math.cos(a.circA) * a.circR, cz = a.circle.z + Math.sin(a.circA) * a.circR; a.yaw = dampAngle(a.yaw, Math.atan2(cx - a.pos.x, cz - a.pos.z), 3, dt); }
      else a.yaw = dampAngle(a.yaw, want, 2.2, dt);
      a.vel.x = damp(a.vel.x, Math.sin(a.yaw) * vs, 2, dt); a.vel.z = damp(a.vel.z, Math.cos(a.yaw) * vs, 2, dt); a.vel.y = damp(a.vel.y, clamp((cruise - a.pos.y) * .8, -4, 5), 3, dt);
      a.pos.addScaledVector(a.vel, dt); const floor = Math.max(g, wl) + .3; if (a.pos.y < floor && !a.landing) { a.pos.y = floor; a.vel.y = Math.max(0, a.vel.y); }
      pose = a.vel.y < -.6 || (a.circle && Math.sin(a.t * .7 + a.id) > .2) ? 'glide' : 'fly'; spd = 1;
      if (a.landing && dh < 1.2 && a.pos.y - Math.max(g, wl) < .5) { a.mode = 'ground'; a.landing = false; a.goal = null; a.modeT = rr(1, 4); a.vel.set(0, 0, 0); }
      if (!a.circle && !a.landing && dh < 4) { a.goal = null; }
      if (a.circle && a.modeT < 0) { a.circle = null; a.newFlightGoal(true); }
      if (dP > 220 && a.wild) a.gone = true;
    }
    if (a.rig && a.updateAnim !== false) {
      birdPose(a.rig, pose, a.t + a.id, spd); applyAnimalPose(a.rig);
      a.rig.root.position.copy(a.pos); a.rig.root.rotation.y = a.yaw; a.rig.root.rotation.x = a.mode === 'fly' ? clamp(-a.vel.y * .08, -.5, .5) : 0; a.rig.root.rotation.z = a.mode === 'fly' ? clamp(angDiff(a.yaw, Math.atan2(a.vel.x, a.vel.z)) * -1.5, -.6, .6) : 0;
    }
    a.bodyDir.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); a.bodyY = S.y * a.scale;
  }
  takeOff(from) { const a = this; a.mode = 'fly'; a.landing = false; const away = Math.atan2(a.pos.x - from.x, a.pos.z - from.z) + rr(-.6, .6); a.yaw = away; a.vel.set(Math.sin(away) * 3, 4.5, Math.cos(away) * 3); a.goal = null; a.modeT = rr(8, 20); SFX.animal(a.species, 'takeoff', a.pos); a.newFlightGoal(); if (a.flock) for (const o of ACTORS) if (o !== a && o.flock === a.flock && o.mode === 'ground' && o.alive) setTimeout(() => o.alive && o.mode === 'ground' && o.takeOff(from), rr(30, 350)); }
  newFlightGoal(land) {
    const a = this, S = a.S; const ang = a.yaw + rr(-1, 1); const d = rr(50, 120);
    if (S.circle && !land && rand() < .6) { a.circle = V3(a.pos.x + Math.sin(ang) * 20, 0, a.pos.z + Math.cos(ang) * 20); a.circR = rr(14, 30); a.circA = rand() * TAU; a.goal = V3(a.circle.x, Math.max(hAt(a.circle.x, a.circle.z), 0) + rr(14, 28), a.circle.z); a.modeT = rr(15, 40); return; }
    const x = a.pos.x + Math.sin(ang) * d, z = a.pos.z + Math.cos(ang) * d; const g = Math.max(hAt(x, z), waterLevelAt(x, z));
    const okLand = S.wade ? waterDepthAt(x, z) > 0 && waterDepthAt(x, z) < .4 : waterDepthAt(x, z) < .02 && g > .5;
    a.landing = okLand && (land || rand() < .6); a.goal = V3(x, g + rr(12, 25), z); a.modeT = 40;
  }
  // ------------------------------------------------------------------- fish
  fishUpdate(dt) {
    const a = this, S = a.S, P = PLAYER; a.modeT -= dt; const top = a.waterTop(); const floor = hAt(a.pos.x, a.pos.z);
    if (top - floor < .25 && !a.goal) { a.gone = true; }
    const dP = P ? a.pos.distanceTo(P.pos) : 1e9; let spd = S.walk;
    if (dP < (S.sense || 3) + (P.swimming ? 2 : 0) && a.modeT < 3) { const away = Math.atan2(a.pos.x - P.pos.x, a.pos.z - P.pos.z) + rr(-.5, .5); a.goal = V3(a.pos.x + Math.sin(away) * 6, 0, a.pos.z + Math.cos(away) * 6); a.modeT = 4; a.dart = 1; }
    if (!a.goal || a.modeT < 0) { for (let i = 0; i < 6; i++) { const ang = rand() * TAU, d = rr(1, a.range || 10); const x = a.anchor.x + Math.cos(ang) * d, z = a.anchor.z + Math.sin(ang) * d; const wl = waterLevelAt(x, z) > .01 ? waterLevelAt(x, z) : 0; if (wl - hAt(x, z) > .5) { a.goal = V3(x, 0, z); break; } } a.modeT = rr(3, 9); a.dart = 0; }
    if (a.dart) { spd = S.run; a.dart = Math.max(0, a.dart - dt * .5); }
    if (a.goal) { const dx = a.goal.x - a.pos.x, dz = a.goal.z - a.pos.z, d = Math.hypot(dx, dz); if (d < .3) a.goal = null; else { a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), a.dart ? 8 : 2.5, dt); const v = spd * Math.min(1, d); const nx = a.pos.x + Math.sin(a.yaw) * v * dt, nz = a.pos.z + Math.cos(a.yaw) * v * dt; const t2 = waterLevelAt(nx, nz) > .01 ? waterLevelAt(nx, nz) : 0; if (t2 - hAt(nx, nz) > .3) { a.pos.x = nx; a.pos.z = nz; } else a.goal = null; a.speedNow = v; } } else a.speedNow = damp(a.speedNow, 0, 2, dt);
    const ty = clamp(top - a.depth - Math.sin(a.t * .5 + a.id) * .1, floor + .12, top - .1); a.pos.y = damp(a.pos.y, ty, 2, dt);
    if (a.rig && a.updateAnim !== false) { const R = a.rig.rot; for (const k in R) { R[k][0] = 0; R[k][1] = 0; R[k][2] = 0; } fishPose(a.rig, a.t * (1 + (a.dart || 0) * 2), a.speedNow); applyAnimalPose(a.rig); a.rig.root.position.copy(a.pos); a.rig.root.rotation.y = a.yaw; a.rig.root.rotation.x = Math.sin(a.t * .8 + a.id) * .08; }
    a.bodyDir.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); a.bodyY = 0;
  }
}
// ------------------------------------------------------------------- horses
class Horse extends Animal {
  constructor(x, z, o = {}) {
    const H = o.key ? HORSES[o.key] : null;
    super('horse', x, z, Object.assign({ kind: 'horse', variant: H ? H.variant : o.variant, persist: true }, o));
    this.H = H || { speed: rr(11.5, 13.5), stamina: rr(50, 70) }; this.horseKey = o.key || null; this.tame = o.tame ?? !!H; this.rideable = this.tame; this.saddled = !!H || !!o.saddled;
    if (H) { this.name = H.name; this.maxHp = this.hp = 420; this.immortal = true; this.huntable = false; }
    this.hst = this.maxHst = this.H.stamina; this.forSale = !!o.forSale; this.exhausted = false; this.hstDelay = 0; this.lastStepH = 0;
  }
  rideInput(dt, mv, sprint, jump) {
    const h = this; const f = camForward(), r = camRight();
    const wx = f.x * mv.y + r.x * mv.x, wz = f.z * mv.y + r.z * mv.x; const m = Math.min(1, Math.hypot(wx, wz));
    h.hstDelay -= dt; if (h.hstDelay < 0) h.hst = Math.min(h.maxHst, h.hst + dt * 9); if (h.exhausted && h.hst > h.maxHst * .35) h.exhausted = false;
    let tgt = 0;
    if (m > .08) { tgt = m < .55 ? 1.9 : 6.2; if (sprint && !h.exhausted && h.hst > 0) { tgt = h.H.speed * (1 + (SAVE.skills.reiten || 0) * .05); h.hst -= dt * 10; h.hstDelay = 1.4; if (h.hst <= 0) { h.exhausted = true; notify(h.name + ' ist erschöpft – lass es kurz verschnaufen.', 'red'); SFX.animal('horse', 'snort'); } } }
    if (m > .08) { const want = Math.atan2(wx, wz); const d = angDiff(h.yaw, want); const rate = lerp(3.6, 1.5, smoothstep(3, 15, h.speedNow)); const t = clamp(d, -rate * dt, rate * dt); h.yaw += t; h.turn = damp(h.turn, clamp(t / dt / rate, -1, 1), 5, dt); if (Math.abs(d) > 1.9 && h.speedNow < 4) tgt = Math.min(tgt, 1.6); }
    else h.turn = damp(h.turn, 0, 5, dt);
    // deep water & cliffs: the horse refuses
    const ax = h.pos.x + Math.sin(h.yaw) * 2.4, az = h.pos.z + Math.cos(h.yaw) * 2.4; const wd = waterDepthAt(ax, az), sea = hAt(ax, az) < -1.1 && waterLevelAt(ax, az) <= .01;
    if (wd > 1.3 || sea) { if (h.speedNow > 7 && h.rearT <= 0) h.rear(); tgt = 0; } else if (wd > .4) tgt = Math.min(tgt, 3.2);
    if (slopeAt(ax, az) > .62 && hAt(ax, az) > h.pos.y + .5) tgt = Math.min(tgt, 1.5);
    const acc = tgt > h.speedNow ? (h.speedNow < 6 ? 5 : 3.3) : 8.5; h.speedNow += clamp(tgt - h.speedNow, -acc * dt, acc * dt); if (h.rearT > 0) h.speedNow = Math.max(0, h.speedNow - 22 * dt);
    if (jump && h.onGround && h.rearT <= 0 && h.speedNow > .5) { h.vy = 6.4; h.onGround = false; h.jumpT = .01; SFX.animal('horse', 'jump'); }
    const vx = Math.sin(h.yaw) * h.speedNow, vz = Math.cos(h.yaw) * h.speedNow; const bx = h.pos.x, bz = h.pos.z;
    if (h.spawned) h.moveTo(dt, vx, vz); else { h.pos.x += vx * dt; h.pos.z += vz * dt; h.pos.y = hAt(h.pos.x, h.pos.z); }
    const moved = Math.hypot(h.pos.x - bx, h.pos.z - bz) / Math.max(dt, 1e-4);
    if (h.speedNow > 9.5 && moved < h.speedNow * .3 && h.rearT <= 0) { h.rear(); shake(.4); SFX.thud(1); }
    h.speedNow = Math.min(h.speedNow, moved + 2.2); h.vel.set(vx, 0, vz); h.bodyDir.set(Math.sin(h.yaw), 0, Math.cos(h.yaw));
    // trample
    if (h.speedNow > 8) for (const o of ACTORS) { if (o === h || o === PLAYER || !o.alive || !o.spawned || (o.trampledT || 0) > G.time) continue; if (o.kind !== 'enemy' && o.kind !== 'npc' && o.kind !== 'animal') continue; const d = Math.hypot(o.pos.x - h.pos.x - h.bodyDir.x * 1.1, o.pos.z - h.pos.z - h.bodyDir.z * 1.1); if (d < .85 + (o.bodyR || .3)) { o.trampledT = G.time + 1; resolveHit(PLAYER, o, { dmg: h.speedNow * 2.6, poise: 140, dir: h.bodyDir.clone(), part: 'chest', heavy: true, point: o.pos.clone().setY(o.pos.y + 1), weapon: 'horse', kind: 'trample' }); h.speedNow *= .8; } }
    const sn = Math.floor(h.gaitPh * 4); if (h.speedNow > .5 && sn !== h.lastStepH) { h.lastStepH = sn; SFX.hoof(h.speedNow > 9 ? 1 : .55, surfaceType(h.pos), h.pos); if (h.speedNow > 8) { if (onSand(h.pos)) sandKick(h.pos, h.bodyDir, .9); else if (rand() < .5) dust(h.pos, 1, .8); if (waterDepthAt(h.pos.x, h.pos.z) > .1) splash(h.pos.clone().setY(waterLevelAt(h.pos.x, h.pos.z)), 6, .6); } if (sn === 0) makeNoise(h.pos, h.speedNow > 8 ? 25 : 9, 'step', PLAYER); }
    GRASS_PUSH[1] = { x: h.pos.x, y: h.pos.y, z: h.pos.z, r: 1.5 };
  }
  rear() { this.rearT = 1.15; SFX.animal('horse', 'neigh', this.pos); }
  seat() {
    const h = this, s = h.scale, P = PLAYER; const g = smoothstep(4, 12, h.speedNow); const b = Math.sin(h.gaitPh * TAU * 2) * (.018 + g * .05);
    const rear = h.rearK * (h.S.len * .5) * Math.sin(.8) * .9; const back = h.S.back || 1.6;
    return _seat.set(h.pos.x + h.bodyDir.x * (.02 - h.rearK * .25), h.pos.y + back * s + .1 - .54 * (P ? P.scale : 1) + b + rear, h.pos.z + h.bodyDir.z * (.02 - h.rearK * .25));
  }
  callTo(P) { this.mode = 'call'; this.callTarget = P; this.modeT = 90; if (!this.spawned) this.spawn(); SFX.animal('horse', 'neigh', this.pos); }
}
function addSaddle(a) {
  const M = weaponMats(); const g = new THREE.Group(); const key = a.horseKey;
  const lac = stdMat({ color: key === 'kaze' ? 0x0c0a0a : 0x3a0c08, roughness: .32, metalness: .1 });
  const cloth = stdMat({ color: key === 'kaze' ? 0x6a0e0a : key === 'yuki' ? 0x2a3a6a : 0x1c2a4a, roughness: .9 }); const leather = stdMat({ color: 0x2a1a12, roughness: .65 });
  const sc = new THREE.Mesh(new THREE.BoxGeometry(.66, .025, .72), cloth); g.add(sc);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.02, .44, .6), cloth); f.position.set(s * .31, -.21, 0); f.rotation.z = s * .1; g.add(f); const fr = new THREE.Mesh(new THREE.BoxGeometry(.022, .05, .62), M.gold); fr.position.set(s * .315, -.42, 0); fr.rotation.z = s * .1; g.add(fr); }
  const arch = (z, h) => { const m = new THREE.Mesh(new THREE.TorusGeometry(.19, .035, 6, 14, Math.PI), lac); m.position.set(0, .015, z); m.scale.set(1, h, 1); return m; };
  g.add(arch(.24, .75), arch(-.25, .95));
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.3, .05, .46), leather); seat.position.y = .04; g.add(seat);
  for (const s of [-1, 1]) { const strap = new THREE.Mesh(new THREE.BoxGeometry(.02, .6, .035), leather); strap.position.set(s * .34, -.32, .06); g.add(strap); const ab = new THREE.Mesh(new THREE.BoxGeometry(.1, .05, .28), M.iron); ab.position.set(s * .35, -.64, .1); g.add(ab); }
  const cord = stdMat({ color: 0x9a1a10, roughness: .8 });
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .95, 5), cord); c.rotation.x = Math.PI / 2 - .22; c.position.set(s * .25, -.06, -.66); g.add(c); for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.ConeGeometry(.03, .14, 6), cord); t.position.set(s * .27, -.2, -.45 - i * .18); t.rotation.x = Math.PI; g.add(t); } }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  const pk = PACKS['animal_' + a.species]; const sp = pk.bones.find(b => b.n === 'spine').h; const back = a.S.back || 1.6;
  a.rig.bones.spine.add(g); g.position.set(0, back + .01 - sp[1], .1 - sp[2]);
  // bridle: noseband + brow band
  const hb = pk.bones.find(b => b.n === 'head').h, sn = pk.bones.find(b => b.n === 'snout').h; const br = new THREE.Group(); a.rig.bones.head.add(br);
  const nb = new THREE.Mesh(new THREE.TorusGeometry(.1, .012, 5, 16), leather); nb.position.set(0, sn[1] - hb[1] + .08, sn[2] - hb[2] - .1); nb.rotation.x = Math.PI / 2 + .9; br.add(nb);
  const bb = new THREE.Mesh(new THREE.TorusGeometry(.12, .012, 5, 16), cord); bb.position.set(0, .02, .02); bb.rotation.x = .6; br.add(bb);
  a.saddle = g;
}
function spawnOwnedHorse(key, x, z) { const h = new Horse(x, z, { key, tame: true, saddled: true, persist: true }); h.spawn(); return h; }
function buyHorse(key, stableNpc) {
  const H = HORSES[key]; if (!H || SAVE.money < H.price) { notify('Nicht genug Mon.', 'red'); return false; }
  SAVE.money -= H.price; if (!SAVE.horses.includes(key)) SAVE.horses.push(key); SAVE.horse = key; SFX.coins();
  const old = ACTORS.filter(a => a.horseKey && a.horseKey !== key); for (const o of old) { if (o !== PLAYER.mount) o.destroy(); }
  const p = stableNpc && stableNpc.workB ? stableNpc.workB.doorWorld : PLAYER.pos; const x = p.x + 3, z = p.z + 3; const h = spawnOwnedHorse(key, x, z); h.yaw = Math.atan2(PLAYER.pos.x - x, PLAYER.pos.z - z);
  showBanner(H.name + ' gehört jetzt dir', H.breed + ' · Rufe es jederzeit mit ' + INPUT.glyph('horse')); return true;
}
function chooseHorse(key) { if (!SAVE.horses.includes(key)) return; SAVE.horse = key; for (const o of ACTORS.filter(a => a.horseKey && a.horseKey !== key)) if (o !== PLAYER.mount) o.destroy(); notify(HORSES[key].name + ' ist jetzt dein Reittier.', 'blue'); }
// ------------------------------------------------------------------- spawn
function spawnAnimal(species, x, z, o = {}) { const a = species === 'horse' ? new Horse(x, z, o) : new Animal(species, x, z, o); a.spawn(); return a; }
// ------------------------------------------------------------- the shark
const SHARK = { active: false, leave: false, rig: null, pos: V3(), vel: V3(), yaw: 0, pitch: 0, phase: 'approach', t: 0, ang: 0, grab: 0, kind: 'shark', team: 'wild', data: {} };
function spawnShark() {
  const P = PLAYER; if (SHARK.active) return; const rig = makeAnimal('shark'); rig.root.rotation.order = 'YXZ'; rig.mesh.layers.enable(FOCUSABLE_LAYER); rig.root.scale.setScalar(1.15); scene.add(rig.root);
  let a = rand() * TAU, sx = P.pos.x + Math.cos(a) * 120, sz = P.pos.z + Math.sin(a) * 120;
  for (let i = 0; i < 24; i++) { const r = 120 + i * 8, x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r; if (hAt(x, z) < -13 && waterDepthAt(x, z) > 8) { sx = x; sz = z; break; } a += .45; }
  Object.assign(SHARK, { active: true, leave: false, rig, pos: V3(sx, -1.6, sz), vel: V3(), yaw: a + Math.PI, pitch: 0, phase: 'approach', t: 0, circ: 0, grab: 0, t2: 0 });
  hint('Eine Flosse durchschneidet das Wasser … Schwimm sofort zurück zum Ufer!'); SFX.danger();
}
function despawnShark() { if (SHARK.rig) { scene.remove(SHARK.rig.root); SHARK.rig.mesh.geometry.dispose(); SHARK.rig.mat.dispose(); } SHARK.active = false; SHARK.rig = null; SHARK.grab = 0; if (PLAYER && PLAYER.grabbedBy === SHARK) PLAYER.grabbedBy = null; }
const _shJaw = V3();
function updateShark(dt) {
  const S = SHARK; if (!S.active || !S.rig) return; const P = PLAYER; S.t += dt;
  const sl = surfaceAt(S.pos.x, S.pos.z); let tx, ty, tz, spd = 6; const dP = Math.hypot(P.pos.x - S.pos.x, P.pos.z - S.pos.z);
  if (S.grab > 0) {
    S.grab += dt; S.yaw += Math.sin(S.grab * 11) * dt * 2.4; S.pos.y = Math.max(hAt(S.pos.x, S.pos.z) + 1, S.pos.y - dt * (S.grab < 1.5 ? .9 : 1.6)); S.pos.x += Math.sin(S.yaw) * dt * 1.5; S.pos.z += Math.cos(S.yaw) * dt * 1.5; S.pitch = damp(S.pitch, .5, 3, dt);
    S.rig.bones.jaw.getWorldPosition(_shJaw); P.pos.copy(_shJaw).setY(_shJaw.y - .9); if (P.rig) { P.rig.root.position.copy(P.pos); P.rig.root.rotation.y = S.yaw + Math.PI / 2; const p = copyPose(FALL, _poseTmp3); const w = Math.max(0, 1 - S.grab / 3); p.lSh[2] += Math.sin(S.grab * 13) * w; p.rSh[2] -= Math.sin(S.grab * 11 + 1) * w; p.lHip[0] += Math.sin(S.grab * 9) * .6 * w; applyPoseToRig(P.rig, p); }
    if (rand() < .6) FX.blood.emit(_shJaw.x + rr(-.4, .4), Math.min(_shJaw.y, sl - .1), _shJaw.z + rr(-.4, .4), rr(-.3, .3), rr(-.1, .3), rr(-.3, .3), rr(1.5, 3), rr(.3, .7), .28, .01, .01, .55, 0, 1.5, .8);
    if (S.grab < 1.6 && rand() < .5) splash(_v1.copy(_shJaw).setY(sl), 6, 1);
    if (S.grab > 1.3 && P.alive) { killActor(P, S, { kind: 'shark', noRagdoll: true, dir: V3(Math.sin(S.yaw), 0, Math.cos(S.yaw)) }); }
    if (S.grab > 6) { S.rig.root.visible = false; return; }
  } else if (S.leave || !P.alive) {
    const away = Math.atan2(S.pos.x - P.pos.x, S.pos.z - P.pos.z); tx = S.pos.x + Math.sin(away) * 20; tz = S.pos.z + Math.cos(away) * 20; ty = sl - 5; spd = 6; S.t2 += dt; if (S.t2 > 9 || dP > 80) { despawnShark(); return; }
  } else {
    if (!P.swimming) { S.phase = 'circle'; }
    if (S.phase === 'approach') { tx = P.pos.x; tz = P.pos.z; ty = sl - .6; spd = 6.5; if (dP < 15) { S.phase = 'circle'; S.circ = 0; S.ang = Math.atan2(S.pos.z - P.pos.z, S.pos.x - P.pos.x); SFX.danger(); } }
    else if (S.phase === 'circle') { S.circ += dt; const R = lerp(13, 6.5, Math.min(1, S.circ / 8)); S.ang += dt * 5.5 / R; tx = P.pos.x + Math.cos(S.ang) * R; tz = P.pos.z + Math.sin(S.ang) * R; ty = sl - .6; spd = 6; if (S.circ > 7.5 && P.swimming) { S.phase = 'dive'; S.t2 = 0; } }
    else if (S.phase === 'dive') { S.t2 += dt; tx = P.pos.x + Math.cos(S.ang) * 9; tz = P.pos.z + Math.sin(S.ang) * 9; ty = sl - 4.5; spd = 5; if (S.t2 > 2.2) { S.phase = 'strike'; SFX.danger(); } }
    else if (S.phase === 'strike') { tx = P.pos.x; tz = P.pos.z; ty = P.pos.y + .3; spd = 15; S.rig.bones.jaw.getWorldPosition(_shJaw); if (_shJaw.distanceTo(_v1.copy(P.pos).setY(P.pos.y + .8)) < 1.9 || dP < 1.4) sharkBite(); }
  }
  if (S.grab <= 0) {
    const dx = tx - S.pos.x, dz = tz - S.pos.z, dy = ty - S.pos.y; const want = Math.atan2(dx, dz); S.yaw = dampAngle(S.yaw, want, S.phase === 'strike' ? 4 : 1.8, dt);
    const hd = Math.hypot(dx, dz); S.pitch = damp(S.pitch, clamp(-Math.atan2(dy, Math.max(hd, 1)), -.8, .8), 3, dt);
    S.vel.set(Math.sin(S.yaw) * spd, clamp(dy, -3, 3) * (S.phase === 'strike' ? 2.5 : 1), Math.cos(S.yaw) * spd); S.pos.addScaledVector(S.vel, dt);
    const fl = hAt(S.pos.x, S.pos.z) + .6; if (S.pos.y < fl) S.pos.y = fl; if (S.pos.y > sl - .35) S.pos.y = sl - .35;
    if (S.pos.y > sl - .9 && rand() < dt * 18) FX.water.emit(S.pos.x + Math.sin(S.yaw) * .9, sl + .05, S.pos.z + Math.cos(S.yaw) * .9, rr(-.4, .4), rr(.3, .9), rr(-.4, .4), rr(.4, .9), rr(.15, .35), .9, .95, 1, .7, 9.8, .5, 1);
  }
  const R = S.rig.rot; for (const k in R) { R[k][0] = 0; R[k][1] = 0; R[k][2] = 0; } fishPose(S.rig, S.t * 1.4, S.grab > 0 ? 3 : spd / 3, S.phase === 'strike' || S.grab > 0 && S.grab < 1.5 ? 1 : 0); applyAnimalPose(S.rig);
  S.rig.root.position.copy(S.pos); S.rig.root.rotation.y = S.yaw; S.rig.root.rotation.x = S.pitch;
}
function sharkBite() {
  const S = SHARK, P = PLAYER; if (!P.swimming || !P.alive) { S.phase = 'circle'; S.circ = 4; return; }
  S.grab = .001; S.phase = 'grab'; P.grabbedBy = S; P.swimming = false; P.state = 'grabbed'; P.vel.set(0, 0, 0); P.mount = null; if (P.ch) PHYS.setCharEnabled(P.ch, false);
  SFX.hit(1.6); SFX.scream(SETTINGS.char.sex); shake(1.1); G.dmgFlash = 1; INPUT.rumble(1, 600);
  const sl = surfaceAt(P.pos.x, P.pos.z); splash(P.pos.clone().setY(sl), 60, 2); bloodFX(P.pos.clone().setY(sl + .2), V3(0, 1, 0), 30);
}
// --------------------------------------------- village & domestic animals
function createAnimals() {
  const R = RNG(4242); const dens = Q.animals;
  const put = (species, x, z, o = {}) => { o.persist = true; const a = species === 'horse' ? new Horse(x, z, o) : new Animal(species, x, z, o); a.persist = true; a.wild = false; return a; };
  const outdoor = (L, rmin, rmax) => { for (let i = 0; i < 12; i++) { const a = R() * TAU, d = R.range(rmin, rmax); const x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d; if (occAt(x, z) < 3 && waterDepthAt(x, z) < .05 && slopeAt(x, z) < .4) return [x, z]; } return null; };
  const counts = { // cats, dogs, chickens, cows, goats
    shiohama: [4, 1, 4, 0, 0], aoyama: [3, 2, 8, 4, 2], umibe: [6, 3, 2, 0, 0], seiryu: [5, 3, 2, 0, 0], yumura: [2, 1, 3, 0, 3], ashihara: [2, 1, 3, 0, 1], ranch: [1, 2, 5, 3, 2], castle: [1, 2, 0, 0, 0],
  };
  for (const key in counts) {
    const L = LOC[key]; if (!L) continue; const [nc, nd, nh, nw, ng] = counts[key].map(n => Math.round(n * dens + (n > 0 ? .3 : 0)));
    const bs = SITES.byKey[key] || [];
    const nearHouse = () => { const b = bs.length ? bs[Math.floor(R() * bs.length)] : null; if (!b) return outdoor(L, 5, L.r * .5); const p = b.local(R.range(-b.w * .4, b.w * .4), b.d / 2 + R.range(1, 3)); return occAt(p.x, p.z) < 3 ? [p.x, p.z] : outdoor(L, 5, L.r * .5); };
    for (let i = 0; i < nc; i++) { const p = nearHouse(); if (p) put('cat', p[0], p[1], { range: 14 }); }
    for (let i = 0; i < nd; i++) { const p = nearHouse(); if (p) put('dog', p[0], p[1], { range: 30 }); }
    const hen = `hens_${key}`; for (let i = 0; i < nh; i++) { const p = i % 4 === 0 ? nearHouse() : null; const q = p || outdoor(L, 8, L.r * .45); if (q) put('chicken', q[0] + R.range(-2, 2), q[1] + R.range(-2, 2), { range: 6, flock: hen }); }
    for (let i = 0; i < nw; i++) { const q = outdoor(L, L.r * .55, L.r * .95); if (q) put('cow', q[0], q[1], { range: 12, herd: 'cows_' + key }); }
    for (let i = 0; i < ng; i++) { const q = outdoor(L, L.r * .4, L.r * .9); if (q) put('goat', q[0], q[1], { range: 14, herd: 'goats_' + key }); }
    // stables: horses tied at the front rail (some for sale)
    for (const b of bs.filter(b => b.type === 'stable')) { const n = key === 'castle' ? 3 : 2; for (let i = 0; i < n; i++) { const p = b.local((i - (n - 1) / 2) * 2.4, b.d / 2 + 1.7); put('horse', p.x, p.z, { tether: 1.0, anchor: p, yaw: b.rot + Math.PI, forSale: key !== 'castle', saddled: key === 'castle' }); } }
  }
  // the ranch herd roaming in the corrals
  for (const c of SITES.corrals || []) for (let i = 0; i < Math.round(4 * dens + 1); i++) { const x = c.x + R.range(-c.hw * .8, c.hw * .8), z = c.z + R.range(-c.hd * .8, c.hd * .8); put('horse', x, z, { range: Math.min(c.hw, c.hd) * .7, anchor: V3(c.x, 0, c.z), herd: 'ranch' + c.x }); }
  // farms: a cow or goat plus hens
  for (const f of SITES.farms || []) { if (R() < .6) put(R() < .5 ? 'cow' : 'goat', f.x + R.range(-8, 8), f.z + R.range(-8, 8), { range: 10 }); for (let i = 0; i < 3; i++) put('chicken', f.x + R.range(-5, 5), f.z + R.range(-5, 5), { range: 5, flock: 'farm' + f.x }); if (R() < .4) put('dog', f.x, f.z, { range: 15 }); }
  // monkeys bathing at the hot springs
  for (const o of SITES.onsen || []) for (let i = 0; i < 3; i++) { const a = R() * TAU; put('monkey', o.x + Math.cos(a) * (o.r + 1), o.z + Math.sin(a) * (o.r + 1), { range: 8, herd: 'onsen' + o.x, team: 'wild' }); }
  // koi in the castle moat and garden ponds, fish in village rivers
  const C = LOC.castle; for (let i = 0; i < Math.round(10 * dens); i++) { const a = R() * TAU; const x = C.x + Math.cos(a) * 112, z = C.z + Math.sin(a) * 112; put('koi', x, z, { range: 14, depth: R.range(.3, .6), anchor: V3(x, 0, z) }); }
  console.log('animals', ACTORS.filter(a => a.kind === 'animal' || a.kind === 'horse').length);
}
