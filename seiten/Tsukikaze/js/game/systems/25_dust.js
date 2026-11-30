// =============================================================================
//  25 DUST: rooms nobody has entered for a long time gather dust – a matte,
//     fibrous layer (Blender texture) that grows into thick, patchy powder,
//     cobwebs in the upper corners (Blender), floating motes; walking stirs up
//     puffs. Sweep it yourself or hire a cleaner. Your family home, your own
//     town house and the abandoned Lily Temple are affected.
// =============================================================================
const DUST = { tex: null, b: null, floor: null, webs: [], motes: null, puffT: 0, cleaner: null };
function dustTex() {
  if (DUST.tex) return DUST.tex; let src = null; try { src = JSON.parse(document.getElementById('asset-dust_blender').textContent).dust; } catch (e) { }
  const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (src) { const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = src; } return DUST.tex = t;
}
const nowDays = () => (SAVE.day || 0) + (G.hour || 0) / 24;
function dustable(b) { return b && (b === SITES.home || (SAVE.home && SAVE.home.id === b.id) || b.settle === 'lilytemple' || (LOC.lilytemple && Math.hypot(b.x - LOC.lilytemple.x, b.z - LOC.lilytemple.z) < 90)); }
function dustRec(b) { SAVE.dust = SAVE.dust || {}; let r = SAVE.dust[b.id]; if (!r) { const abandoned = b !== SITES.home && !(SAVE.home && SAVE.home.id === b.id); r = SAVE.dust[b.id] = { lvl: abandoned ? .85 : .0, t: nowDays() }; } return r; }
// level now = stored level + time since the last visit (fully dusty after ~5 days away; the first light film after half a day)
function dustLevel(b) { const r = dustRec(b); return clamp(r.lvl + Math.max(0, nowDays() - r.t - .5) / 5, 0, 1); }
function dustMaterial(lvl) {
  const m = new THREE.MeshStandardMaterial({ map: dustTex(), transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 0 });
  m.userData.lvl = { value: lvl };
  tkPatch(m, { key: 'dust', wet: false, extra: s => { s.uniforms.uLvl = m.userData.lvl; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLvl;')
    .replace('#include <map_fragment>', `#ifdef USE_MAP
      vec4 dt = texture2D(map, vMapUv); vec4 dt2 = texture2D(map, vMapUv * .37 + .21);
      float cov = dt.a * .6 + dt2.a * .4; float k = smoothstep(1.0 - uLvl * 1.15, 1.08 - uLvl * .95, cov) * (.25 + .75 * uLvl);   // patches grow together as the dust gets older
      diffuseColor.rgb = mix(dt.rgb, dt2.rgb, .4); diffuseColor.a = k * .92;
      #endif`); } });
  return m;
}
function buildDust(b, lvl) {
  clearDust(); if (lvl < .04) return; DUST.b = b;
  const g = new THREE.PlaneGeometry(b.w - .35, b.d - .35); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (b.w - .35) / 1.4, uv.getY(i) * (b.d - .35) / 1.4);
  const m = new THREE.Mesh(g, dustMaterial(lvl)); const c = b.local(0, 0); m.position.set(c.x, b.fy + .095, c.z); m.rotation.y = b.rot; m.renderOrder = 2; m.receiveShadow = true; scene.add(m); DUST.floor = m;
  if (lvl > .45) { const H = (b.H || 2.6) - .12; const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; const n = lvl > .8 ? 4 : 2;
    for (let i = 0; i < n; i++) { const [sx, sz] = corners[(i * 3 + b.id) % 4]; const p = b.local(sx * (b.w / 2 - .06), sz * (b.d / 2 - .06)); const web = propMesh('kumonosu', { white: 0xe8e8e4 }, false);
      web.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .55; o.material.depthWrite = false; } });
      web.position.set(p.x, b.fy + H, p.z); web.rotation.y = b.rot + Math.atan2(-sx, -sz) - Math.PI / 4; web.scale.setScalar(.7 + lvl * .7); scene.add(web); DUST.webs.push(web); } }
  if (lvl > .3) DUST.motes = makeDustMotes(V3(b.local(0, 0).x, b.fy + 1.4, b.local(0, 0).z), b.w / 2 - .4, 1.1, b.d / 2 - .4, Math.round(80 + lvl * 220));
}
function clearDust() { if (DUST.floor) { scene.remove(DUST.floor); DUST.floor = null; } for (const w of DUST.webs) scene.remove(w); DUST.webs = []; if (DUST.motes) { scene.remove(DUST.motes); DUST.motes = null; } DUST.b = null; }
function setDustLevel(b, lvl) { const r = dustRec(b); r.lvl = clamp(lvl, 0, 1); r.t = nowDays(); if (DUST.b === b) { if (DUST.floor) DUST.floor.material.userData.lvl.value = r.lvl; if (r.lvl < .4) { for (const w of DUST.webs) scene.remove(w); DUST.webs = []; } if (r.lvl < .04) clearDust(); } }
function puff(p, n = 6, k = 1) { try { for (let i = 0; i < n; i++) FX.smoke.emit(p.x + rr(-.25, .25), p.y + .08, p.z + rr(-.25, .25), rr(-.4, .4) * k, rr(.15, .5) * k, rr(-.4, .4) * k, rr(1.2, 2.4), .35 + .25 * k, .78, .74, .66, .35, 0, .4, 1.4); } catch (e) { } }
// sweeping by hand: broom in the hands, sweep pose, big puffs, a third of the dust gone each time
async function sweepDust(b) {
  const P = PLAYER; if (P.sweeping) return; P.sweeping = true; const br = makeTool('broom'); P.rig && P.rig.hand.r.add(br); if (P.weapon) P.weapon.visible = false;
  P.state = 'emote'; P.forcePose = POSES.sweep; SFX.whoosh && SFX.whoosh(.25);
  for (let i = 0; i < 6; i++) { await sleep(.4); puff(P.pos.clone().add(V3(Math.sin(P.yaw) * .8, 0, Math.cos(P.yaw) * .8)), 10, 1.3); noise(.35, { f: 2400, f2: 1200, q: .5, v: .08 }); }
  br.parent && br.parent.remove(br); P.forcePose = null; P.state = 'move'; P.sweeping = false;
  setDustLevel(b, dustLevel(b) - .34); notify(dustLevel(b) < .05 ? 'Der Raum ist sauber.' : 'Schon besser – noch einmal fegen.', 'blue');
}
// a cleaner comes, sweeps the whole room and leaves
function hireCleaner(b) {
  if (SAVE.money < 25) { notify('Nicht genug Mon.', 'red'); return; } SAVE.money -= 25; SFX.coins && SFX.coins(); const d = b.doorInside || b.local(0, b.d / 2 - .8);
  const n = makeStoryNPC({ name: 'Putzhilfe Ofuku', label: 'Putzhilfe', sex: 'f', outfit: 'woman', seed: 820, x: d.x, z: d.z, y: b.fy, colors: { top: '#5a5a6a', obi: '#c8b070' } }); n.job = 'housewife'; n.story = undefined; n.spawn(); n.talkable = false;
  if (n.rig) n.rig.hand.r.add(makeTool('broom')); try { attachGear(n, 'apron', 'hips', [0, .1, .02], { cloth: 0x5a5a6a }); } catch (e) { }
  n.say && n.say('Oh je, hier war lange niemand. Das haben wir gleich!', 4); let t = 0, spot = null; n.where = { pos: d.clone(), b };
  n.scriptUpdate = function (dt) { t += dt; if (!spot || this.pos.distanceTo(spot) < .5) { spot = b.local(rr(-b.w / 2 + .8, b.w / 2 - .8), rr(-b.d / 2 + .8, b.d / 2 - .8)); spot.y = b.fy; } this.steer(spot.x, spot.z, .8, dt, { arrive: .4 }); this.scriptPose = POSES.sweep; if (rand() < dt * 3) puff(this.pos, 4, 1);
    if (t > 12) { setDustLevel(b, 0); this.say && this.say('Fertig! Blitzblank.'); DUST.cleaner = null; setTimeout(() => { if (!this.removed) this.destroy(); }, 2500); this.scriptUpdate = () => { this.where = { pos: d.clone(), b }; storyNPCStep(this, .016); }; } };
  DUST.cleaner = n;
}
WORLD_SPOTS.push({ get x() { return PLAYER ? PLAYER.pos.x : 1e9; }, get z() { return PLAYER ? PLAYER.pos.z : 1e9; }, r: 1, prio: 1, text: 'Staub entfernen', cond: () => DUST.b && G.inBuilding === DUST.b && dustLevel(DUST.b) > .06 && !PLAYER.sweeping && !DUST.cleaner,
  act: async () => { const b = DUST.b; if (dustLevel(b) < .3) return sweepDust(b); const i = await showChoices('Der Raum ist staubig.', [{ t: 'Selbst fegen' }, { t: 'Eine Putzhilfe holen (25 Mon)' }, { t: 'Lassen' }]); if (i === 0) sweepDust(b); else if (i === 1) hireCleaner(b); } });
function updateDust(dt) {
  const P = PLAYER; if (!P) return; const b = G.inBuilding;
  if (b && dustable(b)) { if (DUST.b !== b) { const lvl = dustLevel(b); buildDust(b, lvl); if (lvl > .5 && !G.cine) notify(lvl > .85 ? 'Dicker Staub, Spinnweben … hier war lange niemand mehr.' : 'Staub liegt auf allem. Hier war eine Weile niemand.'); }
    // walking through dust stirs it up – the more dust and the faster, the bigger the puffs
    const lvl = dustLevel(b), spd = Math.hypot(P.vel.x, P.vel.z); DUST.puffT -= dt; if (lvl > .15 && spd > .8 && DUST.puffT <= 0) { DUST.puffT = .28 / Math.min(2, spd / 2); puff(P.pos, Math.round(2 + lvl * 5), .5 + lvl * .6); } }
  else if (DUST.b && (!b || b !== DUST.b)) { const r = dustRec(DUST.b); r.lvl = dustLevel(DUST.b); r.t = nowDays(); clearDust(); }
  // being inside keeps the clock from running: refresh the visit time while you stay
  if (b && DUST.b === b) { const r = dustRec(b); const L = dustLevel(b); r.lvl = L; r.t = nowDays(); }
}
if (DEBUG) window.__DUST = { DUST, dustLevel, setDustLevel, dustRec };
