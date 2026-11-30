// =============================================================================
//  22 OUTFITS & GEAR: the Red Crows wear one uniform (lacquered red dō with a
//     black crow crest, red headband); trades are recognisable at a glance
//     (fisher & farmer: sedge hat, innkeeper/waitress/tea lady/merchant/smith:
//     apron in the colour of the trade, miners: white headband & sooty clothes)
// =============================================================================
const CROW_COLORS = { top: '#2a1a16', pants: '#1e1a18', band: '#b01e14', armor: '#7a1610', lacing: '#1a1a1a', haori: '#2a1a16' };
for (const k of ['bandit', 'bandit_tanto', 'bandit_spear', 'brute', 'archer']) if (ETYPES[k]) { ETYPES[k].band = CROW_COLORS.band; ETYPES[k].look = e => { const c = e.spec && e.spec.colors; if (!c) return; for (const [n, v] of Object.entries(CROW_COLORS)) if (c[n]) c[n].set(v); }; }
// attach a Blender gear piece to a bone so that it sits upright in the character's own frame (done once, in the rest pose)
function attachGear(a, kind, boneName, off, tint = {}, scale = 1) {
  const rig = a.rig; const bone = rig && rig.bones[boneName]; if (!bone) return null;
  rig.root.updateMatrixWorld(true); const m = propMesh(kind, tint); m.scale.setScalar(scale * (a.scale || 1));
  const rq = rig.root.getWorldQuaternion(new THREE.Quaternion()), bq = bone.getWorldQuaternion(new THREE.Quaternion());
  const wp = bone.getWorldPosition(V3()).add(V3(off[0], off[1], off[2]).applyQuaternion(rq).multiplyScalar(a.scale || 1));
  bone.add(m); m.position.copy(bone.worldToLocal(wp)); m.quaternion.copy(bq.invert().multiply(rq));
  m.traverse(o => { if (o.isMesh) o.castShadow = true; }); (a.gear || (a.gear = [])).push(m); return m;
}
const APRON = { innkeeper: 0x2a3a5a, barkeep: 0x3a2a4a, tea: 0x6a2a3a, merchant: 0x2a3a5a, smith: 0x4a3020, armorer: 0x4a3020, housewife: 0x5a5a6a, cook: 0xe8e4d8 };
function dressUp(a) {
  if (a._dressed || !a.rig) return; a._dressed = true;
  if (a.kind === 'enemy' && ['bandit', 'bandit_tanto', 'bandit_spear', 'brute', 'archer'].includes(a.type)) { attachGear(a, 'crow_do', 'chest', [0, -.05, .005], { cloth: 0x8a1610, rope: 0x1a1414, glaze: 0xc8a050, iron: 0x0a0a0a, ore: 0xd8a040 }, 1.07); return; } // the red headband comes with the outfit itself (ETYPES.band)
  if (a.kind !== 'npc' || a.story) return; const job = a.J && Object.keys(JOBS).find(k => JOBS[k] === a.J) || a.job;
  if (job === 'fisher' || job === 'farmer' || job === 'woodcutter' || job === 'sailor') attachGear(a, 'sugegasa', 'head', [0, .17, .01], { rope: job === 'fisher' ? 0xb8a070 : 0xc8b080 });
  else if (APRON[job]) attachGear(a, 'apron', 'hips', [0, .1, .02], { cloth: APRON[job] });
  if (job === 'miner') attachGear(a, 'hachimaki', 'head', [0, .138, .012], { cloth: 0xe8e4d8 }, .86);
}
for (const C of [Actor, NPC, Enemy]) if (Object.prototype.hasOwnProperty.call(C.prototype, 'spawn')) { const _sp = C.prototype.spawn; C.prototype.spawn = function () { const r = _sp.apply(this, arguments); try { if (this.rig && !this._dressed) dressUp(this); } catch (e) { console.warn('dressUp', e); } return r; }; }
// miners working the veins of the Sterneneisen mine (scripted, swinging picks)
const MINERS = { list: [], on: false };
function updateMiners(dt) {
  const P = PLAYER, M = LOC.mine; if (!P || !M) return; const near = Math.hypot(P.pos.x - M.x, P.pos.z - M.z - 60) < 140;
  if (near && !MINERS.on) { MINERS.on = true; (LIFE.ore || []).slice(0, 5).forEach((o, i) => { const x = o.x + 1.1, z = o.z + .3; const n = makeStoryNPC({ name: 'Bergmann', label: 'Bergmann', sex: 'm', outfit: 'farmer', seed: 600 + i, x, z, colors: { top: '#3a3632', pants: '#2a2826' } }); n.job = 'miner'; n.spawn(); n.talkable = false; n.where = { pos: V3(x, hAt(x, z), z), yaw: Math.atan2(o.x - x, o.z - z) }; n.t0 = rand() * 2; const pk = propMesh('pickaxe'); pk.rotation.set(Math.PI - .15, 0, 0); n.rig && n.rig.hand.r.add(pk); if (n.rig && !n.gear) attachGear(n, 'hachimaki', 'head', [0, .138, .012], { cloth: 0xe8e4d8 }, .86); MINERS.list.push(n); }); }
  else if (!near && MINERS.on) { MINERS.on = false; for (const n of MINERS.list) if (!n.removed) n.destroy(); MINERS.list = []; }
  for (const n of MINERS.list) { n.t0 -= dt; if (n.t0 <= 0 && n.alive) { n.t0 = 1.5 + rand() * .6; n.play('mine', 1); setTimeout(() => { if (!n.rig) return; const hp = n.pos.clone().add(V3(Math.sin(n.yaw) * .9, .5, Math.cos(n.yaw) * .9)); if (hp.distanceTo(P.pos) < 40) { sparks(hp, 6, [1, .8, .5]); SFX.anvil && SFX.anvil(hp); } }, 760); } }
}
