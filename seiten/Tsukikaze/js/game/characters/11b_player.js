// =============================================================================
//  11b PLAYER: controller (move/sprint/crouch/jump/fall damage & roll/dodge/
//              block/parry/attacks/aim/throw/heal), swimming & sharks, riding,
//              interactions, first person, death & respawn
// =============================================================================
const DEFAULT_CHAR = () => ({ name: 'Kaito', sex: 'm', skin: 1, hair: 'hair_topknot', hairColor: '#0c0b0a', beard: null, eyes: '#2a1a10', height: 1, muscle: .4, heavy: 0, scarf: '#8a120c', headband: true, top: '#2a3550', pants: '#1c1c22', haori: '#3a2a22', pattern: 0 });
function charSpec(c, armorId) {
  const A = ARMORS[armorId] || ARMORS.wanderer;
  const sp = randomHumanSpec(RNG(17), { outfit: A.outfit, sex: c.sex });
  sp.height = (c.sex === 'f' ? .95 : 1.0) * c.height; sp.muscle = c.muscle; sp.heavy = c.heavy; sp.female = c.sex === 'f' ? 1 : 0; sp.old = 0;
  sp.hair = c.hair || null; sp.beard = c.sex === 'f' ? null : c.beard; sp.pattern = c.pattern || 0;
  sp.colors.skin.set(SKIN_TONES[c.skin] || SKIN_TONES[1]); sp.colors.lips.copy(sp.colors.skin).lerp(new THREE.Color('#9a4a42'), c.sex === 'f' ? .55 : .3);
  sp.colors.hair.set(c.hairColor); sp.colors.brow.set(c.hairColor).multiplyScalar(.8); sp.colors.iris.set(c.eyes);
  sp.colors.top.set(c.top); sp.colors.pants.set(c.pants); sp.colors.haori.set(c.haori); sp.colors.band.set('#e8e4da');
  for (const k in A.colors) if (sp.colors[k]) sp.colors[k].set(A.colors[k]);
  if (c.headband && !sp.pieces.includes('kabuto') && !sp.pieces.includes('hood')) sp.pieces.push('hachimaki');
  sp.pieces = sp.pieces.filter(p => p !== 'kasa' && p !== 'jingasa' && p !== 'haori');
  if (armorId === 'hayate') { sp.pieces.push('kabuto', 'crest_moon'); sp.pieces = sp.pieces.filter(p => p !== 'hachimaki'); }
  sp.ponytail = c.hair === 'hair_tied';
  return sp;
}
class Player extends Actor {
  constructor() {
    super({ kind: 'player', team: 'player', name: SAVE.name, hp: 100, x: SAVE.pos.x, z: SAVE.pos.z, y: SAVE.pos.y, yaw: SAVE.yaw });
    this.spec = charSpec(SETTINGS.char, SAVE.equip.armor); this.maxHp = this.calcMaxHp(); this.hp = Math.min(SAVE.hp || this.maxHp, this.maxHp);
    this.st = this.maxSt = 100; this.stDelay = 0; this.ki = 0; this.resolve = 1; this.crouch = false; this.state = 'move'; this.combo = 0; this.blockStart = -9;
    this.fallMinVy = 0; this.rollBuffer = 0; this.swimming = false; this.breath = 1; this.sharkT = 0; this.mount = null; this.aiming = false; this.drawT = 0; this.loaded = true; this.wishDir = V3(); this.counterT = 0; this.perfectT = 0;
    this.buff = {}; this.usePhys = true; this.bodyR = .34; this.distCam = 0;
  }
  calcMaxHp() { return 100 + SAVE.stats.vit * 12 + (SAVE.skills.leben || 0) * 15 + (SAVE.story.flags.blessing === 'mountain' ? 50 : 0); }
  calcMaxSt() { return 100 + SAVE.stats.end * 10 + (SAVE.skills.ausdauer || 0) * 12; }
  dmgMul() { const cls = this.wcls || 'fists'; return (1 + SAVE.stats.str * .05 + (SAVE.masteryLv[this.weaponId] || 0) * .05 + (SAVE.skills.schwert || 0) * .06) * (SAVE.story.flags.blessing === 'wind' ? 1.3 : 1) * (this.buff.sake > 0 ? 1.2 : 1); }
  defense() { return clamp((ARMORS[SAVE.equip.armor] || ARMORS.wanderer).def + (SAVE.skills.ruestung || 0) * .04, 0, .7); }
  stealth() { return (ARMORS[SAVE.equip.armor] || ARMORS.wanderer).stealth + (SAVE.skills.schatten || 0) * .08 + SAVE.stats.stealth * .02; }
  kiMul() { return (SAVE.story.flags.blessing === 'flame' ? 1.5 : 1) * (1 + ((ARMORS[SAVE.equip.armor] || {}).ki || 0)); }
  maxResolve() { return 3 + (SAVE.skills.geist || 0); }
  rebuildLook() { const pos = this.pos.clone(), was = this.spawned; if (was) this.despawn(); if (this.rig) { this.rig.mesh.geometry.dispose(); this.rig = null; } this.weapon = null; this.sheath = null; this.spec = charSpec(SETTINGS.char, SAVE.equip.armor); if (was) { this.spawn(); this.teleport(pos.x, pos.y, pos.z); } this.equipWeapon(SAVE.equip.cur || 'w1'); }
  equipWeapon(slot) {
    const id = slot === 'w1' ? SAVE.equip.w1 : slot === 'w2' ? SAVE.equip.w2 : slot === 'bow' ? SAVE.equip.bow : slot === 'gun' ? SAVE.equip.gun : 'fists';
    if (!id) { notify('Keine Waffe in diesem Platz.'); return; }
    SAVE.equip.cur = slot; this.setWeapon(id); if (this.rig && id !== 'fists') { if (slot === 'bow' || slot === 'gun') this.holster(); } this.armedT = 0; updateWeaponHud();
  }
  // ------------------------------------------------------------------ update
  update(dt) {
    const P = this; P.t += dt; P.iframe = Math.max(0, P.iframe - dt); P.stun = Math.max(0, P.stun - dt); P.counterT = Math.max(0, P.counterT - dt); P.perfectT = Math.max(0, P.perfectT - dt); P.staggerImmune = Math.max(0, P.staggerImmune - dt);
    for (const k in P.buff) P.buff[k] = Math.max(0, P.buff[k] - dt);
    if (P.hitFlash > 0) { P.hitFlash -= dt; if (P.hitFlash <= 0) P.rig.mat.userData.cu.uHit.value = 0; }
    if (P.burn > 0) { P.burn -= dt; P.hp -= dt * 6; fireFX(P.pos.clone().setY(P.pos.y + .8), .4); if (P.hp <= 0) killActor(P, P, {}); }
    if (!P.alive) { if (P.ragdolled && P.rig) updateRagdoll(P.rig, dt); return; }
    if (P.grabbedBy) return;
    P.maxHp = P.calcMaxHp(); P.maxSt = P.calcMaxSt();
    // stamina
    P.stDelay -= dt; if (P.stDelay < 0 && P.state !== 'block') P.st = Math.min(P.maxSt, P.st + dt * (28 + SAVE.stats.end * 2));
    if (P.ki >= 100 && P.resolve < P.maxResolve()) { P.ki -= 100; P.resolve++; SFX.bell(); notify('Entschlossenheit +1', 'blue'); }
    const ctl = canControl();
    // quick keys
    if (ctl) {
      for (let i = 1; i <= 9; i++) if (INPUT.pressed('w' + i)) selectHot(i - 1);
      if (INPUT.wheel && !P.aiming) cycleHot(INPUT.wheel > 0 ? 1 : -1);
      if (INPUT.pressed('view')) { CAM.mode = ((CAM.mode || 0) + 1) % 3; CAM.fp = CAM.mode === 1; notify(['Kamera hinten', 'Ego-Perspektive', 'Kamera vorne'][CAM.mode]); }
      if (INPUT.pressed('horse')) callHorse();
      if (INPUT.pressed('nextItem')) cycleThrowable();
      if (INPUT.pressed('lock')) toggleLock();
      if (INPUT.pressed('focus')) trackingSense();
    }
    if (P.rig) P.rig.bones.head.scale.setScalar(CAM.fp && !G.cine ? .001 : (P.spec.child ? 1.28 : 1));
    // input direction (camera relative)
    const mv = ctl ? INPUT.move() : { x: 0, y: 0, mag: 0 }; const f = camForward(), r = camRight();
    P.wishDir.set(f.x * mv.y + r.x * mv.x, 0, f.z * mv.y + r.z * mv.x); const wl = P.wishDir.length(); if (wl > 1) P.wishDir.divideScalar(wl);
    P.checkWater(dt);
    if (P.mount) { P.ride(dt, ctl); P.finish(dt); return; }
    if (P.swimming) { P.swim(dt, ctl); P.finish(dt); return; }
    if (P.state === 'climb') { P.climbUpdate(dt, ctl); P.finish(dt); return; }
    const W = WEAPONS[P.weaponId || 'fists'] || WEAPONS.fists; const ranged = W.cls === 'bow' || W.cls === 'gun';
    const enemiesNear = ACTORS.some(a => a.alive && a.spawned && a.kind === 'enemy' && a.aware && a.dist(P) < 18);
    let speed = 0, face = null;
    switch (P.state) {
      case 'move': case 'block': {
        if (ctl) {
          if (SETTINGS.controls.holdCrouch !== false) P.crouch = INPUT.down('crouch') && !INPUT.down('sprint') && !INPUT.dblW; else if (INPUT.pressed('crouch')) P.crouch = !P.crouch;
          if (!INPUT.down('block')) P.blockLatch = false;
          if ((INPUT.pressed('interact') || INPUT.pressed('block') && !P.aiming) && P.tryInteract()) { if (INPUT.down('block')) P.blockLatch = true; break; }
          if (INPUT.pressed('jump') && mv.mag > .3 && tryStartClimb(P, true)) break;
          if (mv.mag > .5 && P.ch && P.ch.hits > 0 && P.ch.lastMove && Math.hypot(P.ch.lastMove.x, P.ch.lastMove.z) < dt * 1.5) { P.pushT = (P.pushT || 0) + dt; if (P.pushT > .35) { P.pushT = 0; if (tryStartClimb(P, false)) break; } } else P.pushT = 0;
          if (INPUT.pressed('jump') && P.onGround) { P.vy = 7.4 + SAVE.stats.agi * .08; P.onGround = false; P.state = 'air'; P.play('jump', 1, { hold: true }); SFX.whoosh(.4); P.fallMinVy = 0; P.crouch = false; break; }
          if (INPUT.pressed('dodge') && P.st > 10) { P.startRoll(); break; }
          if (ranged) { if (INPUT.down('block') || (IS_TOUCH && INPUT.down('attack'))) { P.state = 'aim'; P.draw(); P.drawT = 0; SFX.bowDraw && SFX.bowDraw(); break; } if (INPUT.pressed('attack') && !IS_TOUCH) { P.state = 'aim'; P.draw(); P.drawT = 0; P.quickShot = true; break; } }
          else {
            if (INPUT.pressed('attack') && P.st > 3) { const set = MOVESETS[W.cls] || MOVESETS.katana; const sprinting = P.spd > 2.6; P.combo = 0; startAttack(P, sprinting ? set.dash : P.counterT > 0 ? set.thrust : set.light[0]); P.st -= ATK[P.atk.clip].st; P.stDelay = .7; break; }
            if (INPUT.pressed('heavy') && P.st > 12) { const set = MOVESETS[W.cls] || MOVESETS.katana; startAttack(P, set.heavy); P.st -= ATK[P.atk.clip].st; P.stDelay = 1; break; }
            if (INPUT.pressed('kick') && P.st > 10) { startAttack(P, 'kick'); P.st -= 12; P.stDelay = .8; break; }
            if (INPUT.down('block') && !P.blockLatch) { if (P.state !== 'block') { P.state = 'block'; P.blockStart = G.time; if (!P.armed && W.cls !== 'fists') P.draw(); } }
            else if (P.state === 'block') P.state = 'move';
          }
          if (INPUT.pressed('heal')) P.tryHeal();
          if (INPUT.pressed('throw')) P.throwItem();
          if (INPUT.pressed('bow')) { P.state = 'emote'; P.play('ojigi'); bowNearby(); }
        }
        const sprint = ctl && (SETTINGS.controls.toggleSprint ? P.sprintToggle : (INPUT.down('sprint') || INPUT.dblW)) && P.st > 1 && P.state !== 'block';
        if (ctl && SETTINGS.controls.toggleSprint && INPUT.pressed('sprint')) P.sprintToggle = !P.sprintToggle;
        if (sprint && mv.mag > .1) { P.crouch = false; P.st -= dt * 10; P.stDelay = .4; }
        speed = mv.mag < .05 ? 0 : P.state === 'block' ? 1.7 : P.crouch ? 2.2 * mv.mag : sprint ? (7.6 + SAVE.stats.agi * .12) : (mv.mag < .55 ? 1.8 : 4.6 * mv.mag);
        if (P.buff.sake > 0) speed *= .9;
        speed *= lerp(1, .8, G.focusBlend || 0);
        face = (P.state === 'block' || CAM.lock || (P.armed && enemiesNear && !sprint && W.cls !== 'bow')) ? (CAM.lock && CAM.lock.alive ? Math.atan2(CAM.lock.pos.x - P.pos.x, CAM.lock.pos.z - P.pos.z) : (P.state === 'block' ? Math.atan2(f.x, f.z) : null)) : null;
        if (P.state === 'block') P.st = Math.min(P.maxSt, P.st + dt * 6);
        // auto sheathe out of combat
        if (P.armed && !enemiesNear && P.state === 'move' && !ranged) { P.armedT = (P.armedT || 0) + dt; if (P.armedT > 7) { P.play('sheathe'); P.state = 'sheathe'; P.armedT = 0; } } else P.armedT = 0;
        break;
      }
      case 'air': {
        speed = 4.2 * mv.mag; P.fallMinVy = Math.min(P.fallMinVy, P.vy);
        if (ctl && mv.mag > .3 && P.vy < 3 && G.time > (P.noGrabT || 0) && (P.grabT = (P.grabT || 0) + dt) > .12 && tryStartClimb(P, false)) { P.grabT = 0; break; }
        if (ctl && (INPUT.pressed('jump') || INPUT.pressed('dodge'))) P.rollBuffer = .35;
        if (ctl && INPUT.pressed('attack') && P.vy < -2 && !ranged) { startAttack(P, (MOVESETS[W.cls] || MOVESETS.katana).air); P.plunging = true; }
        break;
      }
      case 'attack': {
        if (ctl) { if (INPUT.pressed('attack')) P.atk && (P.atk.queued = true); if (INPUT.pressed('dodge') && P.atk && P.clipT > P.atk.win[1] && P.st > 10) { P.atk = null; P.startRoll(); break; } }
        const A = P.atk;
        if (A && A.queued && P.clipT > A.win[1] + .04) { const set = MOVESETS[W.cls] || MOVESETS.katana; const i = set.light.indexOf(A.clip); if (i >= 0 && i < set.light.length - 1 + (SAVE.masteryLv[P.weaponId] >= 2 ? 0 : -0) && P.st > 3) { const next = set.light[(i + 1) % set.light.length]; if (i + 1 < set.light.length) { startAttack(P, next); P.st -= ATK[next].st; P.stDelay = .7; P.combo = i + 1; break; } } }
        attackUpdate(P, dt);
        if (P.plunging && P.onGround) { P.plunging = false; dust(P.pos, 8, 1); shake(.35); }
        break;
      }
      case 'roll': {
        P.rollT += dt; const k = Math.max(0, 1 - P.rollT / .55); P.vel.x = P.rollDir.x * 9.2 * k; P.vel.z = P.rollDir.z * 9.2 * k; P.iframe = P.rollT > .05 && P.rollT < .42 ? 1 : 0;
        if (P.rollT > .55) { P.state = 'move'; P.iframe = 0; }
        if (onSand(P.pos)) sandKick(P.pos, P.rollDir, .9);
        break;
      }
      case 'aim': P.aim(dt, ctl, mv, W); speed = mv.mag * (P.drawT > .1 ? 1.4 : 2.4); face = Math.atan2(f.x, f.z); break;
      case 'heal': { P.vel.multiplyScalar(.8); const h = Math.min(P.healLeft, dt * 1.2); P.healLeft -= h; P.hp = Math.min(P.maxHp, P.hp + h * (40 + (SAVE.skills.geist || 0) * 10)); if (rand() < .5) FX.spark.emit(P.pos.x + rr(-.5, .5), P.pos.y + rr(0, 1.8), P.pos.z + rr(-.5, .5), 0, rr(.5, 1.5), 0, 1, .08, 1, .8, .35, 1, 0, 0, 0, 16); if (P.clipDone()) P.state = 'move'; break; }
      case 'throw': if (P.clipT > .2 && !P.thrown) { P.thrown = true; P.releaseThrow(); } if (P.clipDone()) P.state = 'move'; break;
      case 'hurt': case 'stagger': case 'knockdown': case 'guardbreak': case 'parried': case 'emote': case 'sheathe': case 'land': {
        P.vel.x = damp(P.vel.x, 0, 8, dt); P.vel.z = damp(P.vel.z, 0, 8, dt);
        if (P.state === 'sheathe' && P.clipT > .32 && P.armed) { P.holster(); SFX.sheath(); }
        if (P.clip ? P.clipDone() : P.stun <= 0) { P.state = 'move'; P.clip = null; }
        break;
      }
      case 'assassin': { P.vel.set(0, 0, 0); if (P.clipT > .52 && P.victim && P.victim.alive) { const v = P.victim; const dir = _v1.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)).clone(); killActor(v, P, { dir, heavy: false, point: v.pos.clone().setY(v.pos.y + 1.3) }); bloodFX(v.pos.clone().setY(v.pos.y + 1.3), dir, 40); SFX.hit(1.3); shake(.3); P.victim = null; addHonor(-1); trainUse('tanto'); } if (P.clipDone()) { P.state = 'move'; P.clip = null; } break; }
      case 'cine': case 'sit': case 'sleep': P.vel.multiplyScalar(.85); break;
    }
    // locomotion integration
    if (['move', 'block', 'air', 'aim'].includes(P.state)) {
      const tv = _v1.copy(P.wishDir).multiplyScalar(speed);
      const accel = P.onGround ? 10 : 2.5; P.vel.x = damp(P.vel.x, tv.x, accel, dt); P.vel.z = damp(P.vel.z, tv.z, accel, dt);
      const hs = Math.hypot(P.vel.x, P.vel.z);
      if (face !== null) P.yaw = dampAngle(P.yaw, face, 12, dt); else if (hs > .3) P.yaw = dampAngle(P.yaw, Math.atan2(P.vel.x, P.vel.z), 11, dt);
      P.spd = damp(P.spd, hs < .2 ? 0 : hs < 2.5 ? 1 : hs < 6 ? 2 : 3, 8, dt); P.ph += dt * hs * 1.9 / (1 + (P.spd > 2 ? .15 : 0));
      // footsteps
      const stepN = Math.floor(P.ph / Math.PI); if (hs > .8 && P.onGround && stepN !== P.lastStep) { P.lastStep = stepN; const surf = surfaceType(P.pos); SFX.step(hs > 6 ? 1 : P.crouch ? .35 : .65, surf); if (surf === 'sand') { sandKick(P.pos, _v2.copy(P.vel).normalize(), hs > 6 ? 1 : .5); if (rand() < .8) addDecal(2, P.pos.x + Math.cos(P.yaw) * (stepN % 2 ? .1 : -.1), P.pos.z - Math.sin(P.yaw) * (stepN % 2 ? .1 : -.1), .32, P.yaw + Math.PI, null, 40); } else if (surf === 'mud' || surf === 'snow') addDecal(2, P.pos.x, P.pos.z, .32, P.yaw + Math.PI, null, 60); if (hs > 6) dust(P.pos, 1, .6); makeNoise(P.pos, hs > 6 ? 11 : P.crouch ? 1.5 : 5, 'step', P); }
    } else P.spd = damp(P.spd, 0, 6, dt);
    P.finish(dt);
  }
  finish(dt) {
    const P = this;
    if (!P.mount && !P.swimming && P.state !== 'climb') {
      const landed = P.moveTo(dt, P.vel.x, P.vel.z);
      if (!P.onGround && P.state !== 'air' && P.state !== 'attack' && P.state !== 'roll' && P.vy < -6) { P.state = 'air'; P.fallMinVy = P.vy; }
      if (P.state === 'air') P.fallMinVy = Math.min(P.fallMinVy, P.vy);
      if (landed || (P.state === 'air' && P.onGround)) P.onLand();
      P.rollBuffer = Math.max(0, P.rollBuffer - dt);
      if (P.pos.y < -60) { P.teleport(SAVE.checkpoint.x, hAt(SAVE.checkpoint.x, SAVE.checkpoint.z) + .5, SAVE.checkpoint.z); }
    }
    // pushers for grass
    // animation
    P.distCam = 0;
    let base;
    const W = WEAPONS[P.weaponId || 'fists'] || WEAPONS.fists; const g = P.armed ? (GUARDS[(MOVESETS[W.cls] || MOVESETS.katana).guard] || GUARD) : RELAX;
    if (P.state === 'climb') { base = P.climbPose(); P.onGround = true; }
    else if (P.mount) base = P.ridePose(dt);
    else if (P.swimming) base = swimPose(P.ph, P.spd, P.t, _poseTmp2);
    else if (P.state === 'air') base = mixPose(locoPose(P.ph, 0, g, false, P.t, _poseTmp2), FALL, clamp(-P.vy / 12, .2, 1), _poseTmp3);
    else if (P.state === 'block') base = mixPose(locoPose(P.ph, P.spd, g, false, P.t, _poseTmp2), W.cls === 'fists' ? BLOCK_FIST : BLOCK, .85, _poseTmp3);
    else if (P.state === 'aim') base = P.aimPose();
    else if (P.state === 'sit') base = SIT_CROSS; else if (P.state === 'sleep') base = LIE;
    else base = locoPose(P.ph, P.spd, g, P.crouch, P.t, _poseTmp2);
    P.rig.grip = P.armed || P.state === 'aim' ? 1 : .3;
    P.animate(dt, base);
    GRASS_PUSH[0] = { x: P.pos.x, y: P.pos.y, z: P.pos.z, r: P.mount ? 1.6 : 1.1 };
  }
  onLand() {
    const P = this; const vy = P.fallMinVy; P.fallMinVy = 0; if (P.state === 'air') { P.state = 'move'; P.clip = null; }
    if (P.plunging) return;
    const fallSpeed = -vy;
    if (fallSpeed > 9.5) {
      const rolled = P.rollBuffer > 0 || (SAVE.skills.akrobatik && fallSpeed < 14);
      let dmg = Math.pow(fallSpeed - 9.5, 1.55) * 3.2; if (rolled) dmg *= .25;
      if (fallSpeed > 24 && !rolled || fallSpeed > 30) dmg = 9999;
      if (rolled) { P.state = 'roll'; P.play('landRoll'); P.rollT = 0; P.rollDir = _v1.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)).clone(); notify('Abgerollt!', 'blue'); SFX.roll(); }
      else { P.state = 'land'; P.play('hardLand'); SFX.thud(1.2); shake(.5); }
      dust(P.pos, 10, 1.2); if (onSand(P.pos)) sandKick(P.pos, _v1.set(0, 0, 0), 1.5);
      if (dmg > 2) { P.hp -= dmg; G.dmgFlash = 1; SFX.hurt(); if (P.hp <= 0) killActor(P, P, { dir: _v1.set(0, 0, 1), heavy: true, kind: 'fall' }); else if (!rolled) notify('Fallschaden: -' + Math.round(dmg), 'red'); }
    } else if (fallSpeed > 4) { SFX.step(1.1, surfaceType(P.pos)); dust(P.pos, 4, .8); if (onSand(P.pos)) sandKick(P.pos, _v1.set(0, 0, 0), .8); }
  }
  startRoll() { const P = this; P.state = 'roll'; P.play('roll', 1.05); P.rollT = 0; P.st -= 18; P.stDelay = .8; P.rollDir = P.wishDir.lengthSq() > .01 ? P.wishDir.clone().normalize() : _v1.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)).clone().negate(); P.yaw = Math.atan2(P.rollDir.x, P.rollDir.z); SFX.roll(); dust(P.pos, 5); if (P.atk) { P.atk = null; P.hitActive = false; } }
  tryHeal() { const P = this; if (P.resolve < 1 || P.hp >= P.maxHp) { notify(P.resolve < 1 ? 'Keine Entschlossenheit – kämpfe, um sie aufzuladen.' : 'Du bist unverletzt.'); return; } P.resolve--; P.state = 'heal'; P.play('heal', 1.6); P.healLeft = 1.2; SFX.bell(); }
  // ----------------------------------------------------------- ranged
  aim(dt, ctl, mv, W) {
    const P = this; P.aiming = true; POST.focus = damp(POST.focus, W.cls === 'bow' ? smoothstep(.1, .6, P.drawT) : .6, 8, dt);
    $('crosshair').classList.add('on');
    const want = ctl && (INPUT.down('block') || P.quickShot || (IS_TOUCH && INPUT.down('attack')));
    if (W.cls === 'bow') {
      const ammo = SAVE.equip.arrowType === 'firearrows' && invCount('firearrows') > 0 ? 'firearrows' : 'arrows';
      const drawing = ctl && (INPUT.down('attack') || P.quickShot); if (drawing && invCount(ammo) > 0) P.drawT = Math.min(1.4, P.drawT + dt / (W.draw * (1 - SAVE.stats.bow * .04))); else if (!drawing && P.drawT > .25 && invCount(ammo) > 0) { P.shootArrow(W, ammo); P.drawT = 0; P.quickShot = false; } else if (!drawing) P.drawT = 0;
      if (invCount(ammo) <= 0 && INPUT.pressed('attack')) notify('Keine Pfeile!', 'red');
      if (P.weapon && P.weapon.userData.string) P.weapon.userData.string.position.z = -smoothstep(0, 1, P.drawT) * .3;
    } else if (W.cls === 'gun') {
      if (ctl && INPUT.pressed('attack')) { if (P.loaded) P.fireGun(W); else notify('Nachladen …'); }
      if (!P.loaded && !P.reloading && invCount('bullets') > 0) { P.reloading = true; P.play('reload', 2.6 / (W.reload)); SFX.reload(); setTimeout(() => { P.loaded = true; P.reloading = false; }, W.reload * 1000); }
    }
    if (!want && !(P.drawT > .25)) { P.state = 'move'; P.aiming = false; P.quickShot = false; P.drawT = 0; $('crosshair').classList.remove('on'); }
  }
  aimPose() { const P = this; const W = WEAPONS[P.weaponId] || {}; const pitch = clamp(-CAM.pitch, -1, 1); const p = copyPose(W.cls === 'gun' ? GUN_AIM : mixPose(BOW_AIM, BOW_DRAW, smoothstep(0, .9, P.drawT), _poseTmp3), _poseTmp2); p.chest[0] -= pitch * .5; p.spine[0] -= pitch * .3; p.head[0] -= pitch * .3; p.lSh[0] -= pitch * .2; p.rSh[0] -= pitch * .2; const mv = P.spd; p.lHip[0] += Math.sin(P.ph) * .3 * Math.min(mv, 1); p.rHip[0] -= Math.sin(P.ph) * .3 * Math.min(mv, 1); return p; }
  aimRay() { const o = camera.position.clone(); const d = V3(0, 0, -1).applyQuaternion(camera.quaternion); const h = PHYS.ray(o, d, 300, igroups(0xffff, GRP.STATIC | GRP.PROP | GRP.ACTOR)); return h ? h.point : o.addScaledVector(d, 300); }
  shootArrow(W, ammo) {
    const P = this; const from = P.rig.hand.l.getWorldPosition(V3()).add(V3(0, .05, 0)); const tgt = P.aimRay(); const sway = (1 - smoothstep(.3, 1, P.drawT)) * .03 * (1 - SAVE.stats.bow * .05);
    const dir = tgt.sub(from).normalize().add(V3(rr(-sway, sway), rr(-sway, sway), rr(-sway, sway))).normalize(); const spd = 34 + 30 * smoothstep(.2, 1, P.drawT) + (W.dmg > 30 ? 12 : 0);
    fireProjectile(ammo === 'firearrows' ? 'firearrow' : 'arrow', from.addScaledVector(dir, .5), dir.multiplyScalar(spd), P, W.dmg * (.4 + .6 * smoothstep(.2, 1, P.drawT)) * (1 + SAVE.stats.bow * .05));
    addItem(ammo, -1); P.play('bowshot', 1, { t: .6 }); SFX.bowRelease(); trainUse(P.weaponId); makeNoise(P.pos, 4, 'bow', P);
  }
  fireGun(W) {
    const P = this; if (invCount('bullets') <= 0) { notify('Kein Pulver!', 'red'); return; } addItem('bullets', -1); P.loaded = false;
    const from = P.weapon ? P.weapon.userData.tip.getWorldPosition(V3()) : P.head.clone(); const tgt = P.aimRay(); const dir = tgt.sub(from).normalize();
    fireProjectile('bullet', from, dir.multiplyScalar(220), P, W.dmg); P.play('gunfire'); SFX.gunshot(); CAM.recoil = 1; shake(.35);
    for (let i = 0; i < 14; i++) FX.smoke.emit(from.x, from.y, from.z, dir.x * rr(1, 4) + rr(-.5, .5), dir.y * 2 + rr(0, .8), dir.z * rr(1, 4) + rr(-.5, .5), rr(1.5, 3), .4, .75, .73, .7, .55, 0, 1.2, 1.5);
    sparks(from, 10, [1, .8, .4]); addEmitter(from, 0xffc070, 30, 10, 0, 'flash').ttl = .08; makeNoise(P.pos, 80, 'gunshot', P);
  }
  throwItem() {
    const P = this; const it = SAVE.equip.throw || 'kunai'; if (invCount(it) <= 0) { notify('Keine ' + ITEMS[it].name + ' mehr.'); return; }
    P.state = 'throw'; P.play('throw', 1.2); P.thrown = false; P.throwKind = it; addHonor(it === 'smoke' ? -.3 : 0);
  }
  releaseThrow() {
    const P = this, it = P.throwKind; addItem(it, -1); const from = P.rig.hand.r.getWorldPosition(V3()); const tgt = P.aimRay(); const dir = tgt.sub(from).normalize();
    if (it === 'kunai' || it === 'shuriken') { const t = softTarget(P, 22, .6); const d = t ? t.pos.clone().setY(t.pos.y + 1.2).sub(from).normalize() : dir; fireProjectile(it, from, d.multiplyScalar(it === 'shuriken' ? 34 : 30), P, it === 'shuriken' ? 16 : 22); }
    else { const v = dir.clone(); v.y = Math.max(v.y, .25); fireProjectile(it, from, v.normalize().multiplyScalar(14), P, 0, { fuse: it === 'bomb' ? 2.2 : it === 'smoke' ? 1.2 : 1.5, life: 8 }); }
    SFX.whoosh(.7);
  }
  // ----------------------------------------------------------- water
  checkWater(dt) {
    const P = this; const sl = surfaceAt(P.pos.x, P.pos.z), floor = hAt(P.pos.x, P.pos.z); const depth = sl - floor;
    if (!P.swimming && depth > 1.45 && P.pos.y < sl - 1.0 && !P.mount) { P.swimming = true; P.state = 'move'; P.atk = null; P.crouch = false; if (P.ch) P.ch.cc.disableSnapToGround(); splash(P.pos.clone().setY(sl), 26, 1); SFX.splash(1); P.holster(); }
    else if (P.swimming && (depth < 1.25 || P.pos.y > sl - .6 && depth < 1.6)) { P.swimming = false; if (P.ch) P.ch.cc.enableSnapToGround(.5); P.sharkT = 0; }
    // sharks: deep open sea far from coast
    const deep = waterLevelAt(P.pos.x, P.pos.z) <= .01 && floor < -13;
    if (P.swimming && deep) { P.sharkT += dt; if (P.sharkT > 4 && !SHARK.active) spawnShark(); }
    else { P.sharkT = Math.max(0, P.sharkT - dt * 2); if (SHARK.active && P.sharkT <= 0) SHARK.leave = true; }
  }
  swim(dt, ctl) {
    const P = this; const sl = surfaceAt(P.pos.x, P.pos.z); const sprint = ctl && INPUT.down('sprint') && P.st > 2;
    const speed = P.wishDir.length() * (sprint ? 4.1 : 2.4); if (sprint) { P.st -= dt * 14; P.stDelay = .5; }
    P.vel.x = damp(P.vel.x, P.wishDir.x * speed, 3, dt); P.vel.z = damp(P.vel.z, P.wishDir.z * speed, 3, dt);
    const hs = Math.hypot(P.vel.x, P.vel.z); if (hs > .2) P.yaw = dampAngle(P.yaw, Math.atan2(P.vel.x, P.vel.z), 5, dt);
    P.spd = damp(P.spd, hs / 3, 4, dt); P.ph += dt * (2 + hs * 1.4);
    const ty = sl - 1.2 + Math.sin(P.t * 2) * .04; const dy = (ty - P.pos.y) * Math.min(1, dt * 6); P.vy = 0;
    if (P.ch) { PHYS.moveChar(P.ch, P.vel.x * dt, dy, P.vel.z * dt); P.pos.copy(P.ch.pos); } else { P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; P.pos.y += dy; }
    if (rand() < hs * dt * 3) splash(P.pos.clone().setY(sl), 3, .4);
    if (Math.floor(P.ph / Math.PI) !== P.lastStroke) { P.lastStroke = Math.floor(P.ph / Math.PI); SFX.swim(); }
    if (ctl && INPUT.pressed('interact')) P.tryInteract();
    if (P.st <= 0 && sprint) P.st = 0;
  }
  // ----------------------------------------------------------- riding
  mountOn(h) {
    const P = this; if (!h || !h.alive) return; P.mount = h; h.rider = P; P.state = 'ride'; P.crouch = false; P.holster(); if (P.ch) PHYS.setCharEnabled(P.ch, false); SFX.mount(); h.ai && (h.ai.mode = 'ridden');
    if (h.species === 'horse' && SAVE.horse !== h.horseKey && !h.horseKey) notify('Du reitest ' + (h.name || 'ein Tier') + '.');
  }
  dismount() {
    const P = this; const h = P.mount; if (!h) return; P.mount = null; h.rider = null; h.ai && (h.ai.mode = 'idle');
    const side = _v1.set(Math.cos(h.yaw), 0, -Math.sin(h.yaw)); const x = h.pos.x - side.x * 1.3, z = h.pos.z - side.z * 1.3; const y = groundHeightFast(x, z, h.pos.y + 1);
    if (P.ch) { PHYS.setCharEnabled(P.ch, true); } P.teleport(x, y + .05, z); P.state = 'move'; P.yaw = h.yaw; SFX.mount(.6);
  }
  ride(dt, ctl) {
    const P = this, h = P.mount; if (!h.alive) { P.dismount(); return; }
    if (ctl && INPUT.pressed('interact')) { P.dismount(); return; }
    h.rideInput(dt, ctl ? INPUT.move() : { x: 0, y: 0, mag: 0 }, ctl && INPUT.down('sprint'), ctl && INPUT.pressed('jump'));
    // seat
    const seat = h.seat(); P.pos.copy(seat); P.yaw = h.yaw; if (P.ch) PHYS.teleportChar(P.ch, seat.x, seat.y, seat.z);
    if (ctl && INPUT.pressed('attack')) { const side = INPUT.move().x; startAttack(P, side < 0 ? 'slash2' : 'slash1'); P.rideAtk = true; }
    if (P.state === 'attack') { const A = P.atk; if (A) { P.hitActive = P.clipT >= A.win[0] && P.clipT <= A.win[1]; if (P.hitActive) weaponSweep(P); } if (P.clipDone()) { P.state = 'ride'; P.atk = null; P.hitActive = false; P.holster(); } }
    P.spd = 0;
  }
  ridePose(dt) { const P = this, h = P.mount; const p = copyPose(RIDE, _poseTmp2); const b = Math.sin(h.gaitPh * TAU * 2) * Math.min(1, h.speedNow / 8); p.hy += b * .03; p.spine[0] += h.speedNow > 10 ? .35 : .05; p.head[0] -= h.speedNow > 10 ? .25 : 0; p.chest[1] += h.turn * -.3; return p; }
  // ----------------------------------------------------------- interact
  tryInteract() {
    const I = INTERACT.cur; if (!I) return false; I.act(); return true;
  }
}
const _poseTmp2 = P0(), _poseTmp3 = P0();
const GRASS_PUSH = [];
function canControl() { return G.mode === 'play' && !G.cine && !G.paused && !UI.modal && PLAYER && PLAYER.alive; }
function surfaceType(p) { const i = splatIdx(p.x, p.z) * 4; if (G.inBuilding || p.y > hAt(p.x, p.z) + .3) return G.inBuilding && G.inBuilding.T.open ? 'dirt' : 'wood'; if (SPLAT_A[i + 1] > 140) return 'sand'; if (SPLAT_B[i] > 140) return 'mud'; if (SPLAT_B[i + 1] > 130) return 'stone'; if (SPLAT_A[i] > 140) return 'dirt'; if (p.y > GU.uSnow.value) return 'snow'; return 'grass'; }
function onSand(p) { return p.y < hAt(p.x, p.z) + .3 && SPLAT_A[splatIdx(p.x, p.z) * 4 + 1] > 120; }
function invCount(k) { return SAVE.inv.items[k] || 0; }
function addItem(k, n = 1) { SAVE.inv.items[k] = Math.max(0, (SAVE.inv.items[k] || 0) + n); if (!SAVE.inv.items[k]) delete SAVE.inv.items[k]; updateWeaponHud(); }
function cycleThrowable() { const list = ['kunai', 'shuriken', 'smoke', 'bomb', 'firecracker'].filter(k => invCount(k) > 0); if (!list.length) { notify('Keine Wurfgegenstände.'); return; } const i = list.indexOf(SAVE.equip.throw); SAVE.equip.throw = list[(i + 1) % list.length]; notify('Wurfobjekt: ' + ITEMS[SAVE.equip.throw].name); updateWeaponHud(); }
function toggleLock() { if (CAM.lock) { CAM.lock = null; return; } let best = null, bs = 1e9; const f = camForward(); for (const a of ACTORS) { if (!a.alive || !a.spawned || (!hostile(PLAYER, a) && !a.attackedByPlayer)) continue; const d = a.dist(PLAYER); if (d > 25) continue; const dir = _v1.set(a.pos.x - PLAYER.pos.x, 0, a.pos.z - PLAYER.pos.z).normalize(); const sc = d * (2 - dir.dot(f)); if (sc < bs) { bs = sc; best = a; } } CAM.lock = best; if (!best) notify('Kein Ziel in der Nähe.'); }
function bowNearby() { for (const a of ACTORS) if (a.kind === 'npc' && a.alive && a.spawned && a.dist(PLAYER) < 4) { a.respond && a.respond('bow'); if (!a.data.bowedDay || a.data.bowedDay !== SAVE.day) { a.data.bowedDay = SAVE.day; addHonor(.5); } } }
function trackingSense() { // "Fährtensinn": highlights enemies, animals and clues briefly (focus mask)
  if (G.trackT > 0) return; G.trackT = 6; notify('Fährtensinn – Geräusche und Spuren werden deutlich.', 'blue'); SFX.sense();
}
// --------------------------------------------------------------- interact
const INTERACT = { cur: null };
function updateInteract() {
  const P = PLAYER; let best = null, bd = 1e9; const f = _v1.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  const consider = (d, prio, text, act) => { const s = d - prio; if (s < bd) { bd = s; best = { text, act }; } };
  if (!canControl() || P.state === 'attack') { INTERACT.cur = null; setPrompt(null); return; }
  for (const a of ACTORS) {
    if (!a.spawned || a === P) continue; const d = a.dist(P); if (d > 3.2) continue;
    if (a.alive && a.kind === 'enemy' && !a.aware && !a.data.boss && d < 2.2 && !P.mount) { const behind = Math.abs(angDiff(a.yaw, Math.atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z))) > 1.9; if (behind || (P.crouch && a.alert < .6)) consider(d, 10, glyph('interact') + 'Attentat', () => assassinate(a)); }
    else if (a.alive && a.kind === 'npc' && !a.angry && a.talkable !== false && d < 2.8 && !P.mount) consider(d, 3, glyph('interact') + 'Mit ' + a.name + ' sprechen', () => talkTo(a));
    else if (a.alive && (a.kind === 'horse' || a.rideable) && a.tame && !a.rider && d < 2.6 && !P.mount) consider(d, 4, glyph('interact') + (a.species === 'horse' ? 'Aufsitzen' : 'Reiten'), () => P.mountOn(a));
    else if (a.alive && a.kind === 'animal' && a.pettable && d < 1.8 && !P.mount) consider(d, 1, glyph('interact') + 'Streicheln', () => petAnimal(a));
    else if (!a.alive && a.loot && (a.loot.money || Object.keys(a.loot.items || {}).length) && d < 2.2 && !P.mount) consider(d, 2, glyph('interact') + 'Durchsuchen', () => { takeLoot(a.loot, a); });
    else if (a.alive && a.kind === 'remote' && d < 3 && !NET.duel && !P.mount) consider(d, 2, glyph('interact') + a.name + ' zum Duell fordern', () => { NET.send({ t: 'duel', from: NET.id, to: a.remoteId }); notify('Herausforderung an ' + a.name + ' gesendet.'); })
    else if (a.alive && a.data.surrendered && d < 2.5) consider(d, 6, glyph('interact') + 'Verschonen  ·  ' + glyph('attack') + 'Hinrichten', () => spareEnemy(a));
  }
  for (let i = DROPS.length - 1; i >= 0; i--) { const dd = DROPS[i]; const d = dd.mesh.position.distanceTo(P.pos); if (d < 1.8) consider(d, 2, glyph('interact') + 'Aufheben', () => { takeLoot(dd.loot); scene.remove(dd.mesh); DROPS.splice(DROPS.indexOf(dd), 1); }); }
  for (const pr of PHYS.props) if (pr.weaponId && !pr.removed) { const t = pr.body.translation(); const d = Math.hypot(t.x - P.pos.x, t.z - P.pos.z); if (d < 1.6 && !SAVE.inv.weapons.includes(pr.weaponId) && WEAPONS[pr.weaponId].price > 0) consider(d, 1, glyph('interact') + WEAPONS[pr.weaponId].name + ' aufheben', () => { SAVE.inv.weapons.push(pr.weaponId); notify('Neue Waffe: ' + WEAPONS[pr.weaponId].name + ' (Inventar: I)', 'blue'); scene.remove(pr.mesh); PHYS.removeProp(pr); }); }
  for (const s of WORLD_SPOTS) { const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); if (d < (s.r || 2) && Math.abs((s.y ?? P.pos.y) - P.pos.y) < 2.5 && (!s.cond || s.cond())) consider(d, s.prio || 2, glyph('interact') + s.text, () => s.act(s)); }
  if (MISSION_SPOTS.length) for (const s of MISSION_SPOTS) { const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); if (d < (s.r || 2.4)) consider(d, 8, glyph('interact') + s.text, () => s.act(s)); }
  INTERACT.cur = best; setPrompt(best ? best.text : null);
}
const WORLD_SPOTS = [], MISSION_SPOTS = [];
function glyph(a) { const g = INPUT.glyph(a); return '<kbd>' + g + '</kbd>'; }
function assassinate(e) {
  const P = PLAYER; const dir = _v1.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)); const x = e.pos.x - dir.x * 1.0, z = e.pos.z - dir.z * 1.0;
  P.teleport(x, P.pos.y, z); P.yaw = e.yaw; if (!P.armed) P.draw(); P.state = 'assassin'; P.play('assassin', 1.1); P.victim = e;
  e.state = 'victim'; e.play('victim'); e.stun = 3; e.ai && (e.ai.mode = 'victim'); G.slowmo = .5; SAVE.stats.assassinations = (SAVE.stats.assassinations || 0) + 1; makeNoise(P.pos, 3, 'assassin', P);
}
function petAnimal(a) { a.ai && a.ai.petted && a.ai.petted(); PLAYER.state = 'emote'; PLAYER.play('ojigi', 1.4); SFX.animal(a.species, 'happy'); notify(a.species === 'cat' ? 'Die Katze schnurrt.' : a.species === 'dog' ? 'Der Hund wedelt mit dem Schwanz.' : 'Das Tier beruhigt sich.'); if (a.species === 'dog' && !SAVE.dog) { a.ai.follow = true; } }
function spareEnemy(a) { a.data.surrendered = false; a.data.spared = true; a.team = 'civil'; a.kind = 'npc'; a.talkable = false; a.ai && (a.ai.mode = 'flee'); addHonor(5, 'Gnade gezeigt'); notify(a.name + ' flieht und schwört, nie zurückzukehren.'); }
// ------------------------------------------------------------- horse call
function callHorse() {
  const P = PLAYER; if (!SAVE.horse) { notify('Du besitzt kein Pferd. Kaufe eines in einem Stall (Ōyama-Weiden, Umibe, Seiryū).', 'red'); return; }
  if (P.mount) return; P.state = P.state === 'move' ? 'emote' : P.state; P.play('wave', 1.4); SFX.whistle();
  let h = ACTORS.find(a => a.horseKey === SAVE.horse && a.alive);
  if (h && h.dist(P) < 120 && h.spawned) { h.ai.callTo(P); notify((h.name || 'Dein Pferd') + ' kommt!'); return; }
  // spawn out of view behind the player
  const back = _v1.copy(camForward()).negate(); let x = P.pos.x + back.x * 45, z = P.pos.z + back.z * 45;
  for (let i = 0; i < 12 && (waterDepthAt(x, z) > .3 || occAt(x, z) >= 3); i++) { const a = rand() * TAU; x = P.pos.x + Math.cos(a) * 40; z = P.pos.z + Math.sin(a) * 40; }
  if (h) { h.teleport(x, hAt(x, z), z); if (!h.spawned) h.spawn(); } else h = spawnOwnedHorse(SAVE.horse, x, z);
  h.ai.callTo(P); notify((h.name || 'Dein Pferd') + ' kommt!');
}
// ---------------------------------------------------------------- death
function playerDied(h) {
  const P = PLAYER; G.slowmo = 1.4; G.slowmoScale = .25; CAM.lock = null; P.aiming = false; $('crosshair').classList.remove('on'); POST.focus = 0;
  SFX.heartbeat(); SFX.musicStop && SFX.musicStop();
  const shark = h && h.kind === 'shark';
  showDeath(shark ? 'Ein Hai hat dich in die Tiefe gerissen' : h && h.kind === 'kraken' ? 'Der Riesenkalmar zog dich in die Tiefe' : h && h.kind === 'drown' ? 'Dir ging die Luft aus' : h && h.kind === 'fall' ? 'Der Sturz war zu tief' : 'Du bist gefallen');
  setTimeout(async () => {
    await fadeTo(1, 1.4);
    // respawn at checkpoint
    if (P.rig && P.rig.ragdoll) freezeRagdoll(P.rig);
    P.despawn(); if (P.rig) { P.rig.mesh.geometry.dispose(); P.rig = null; } P.weapon = null; P.sheath = null; P.ragdolled = false;
    P.alive = true; P.grabbedBy = null; if (P.ch) PHYS.setCharEnabled(P.ch, true); P.hp = P.maxHp; P.st = P.maxSt; P.state = 'move'; P.vel.set(0, 0, 0); P.burn = 0; P.swimming = false; P.mount = null; P.resolve = Math.max(P.resolve, 1); P.blood = 0;
    const c = SAVE.checkpoint; P.pos.set(c.x, groundHeightFast(c.x, c.z, (c.y ?? hAt(c.x, c.z)) + 1), c.z); P.spawn(); P.equipWeapon(SAVE.equip.cur || 'w1');
    for (const a of ACTORS) if (a.kind === 'enemy' && a.alive) { a.aware = false; a.alert = 0; a.hp = a.maxHp; a.ai && a.ai.reset && a.ai.reset(); }
    if (SHARK.active) despawnShark();
    BUS.emit('respawn'); hideDeath(); G.dmgFlash = 0; await fadeTo(0, 1.2);
  }, 3800);
}
