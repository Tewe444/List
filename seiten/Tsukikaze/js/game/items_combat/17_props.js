// =============================================================================
//  17 Blender props (assets/props_blender.json), 9-slot hotbar, items held in
//     the hand (tools / food & drink with animations), first-person hands
// =============================================================================
const PROPS = { d: null, geo: {}, merged: {}, mats: {} };
const PROP_COL = { wood: 0x8a6a48, woodD: 0x4a3424, iron: 0x3c3a3a, rope: 0xb8a47a, cloth: 0xd8d0c0, skin: 0x6a7a8a, belly: 0xe6e2d6, coral: 0xd8705e, kelp: 0x3a5a2a, stone: 0x6e6a64, glaze: 0x5e6a52, white: 0xf0ece0, leaf: 0x34522a, flower: 0xe8789e, ore: 0xc0a070, shell: 0x6a5a3a, rice: 0xf4f0e8, liquid: 0x7a9a3a };
function propData() { if (!PROPS.d) { try { PROPS.d = JSON.parse(document.getElementById('asset-props_blender').textContent); } catch (e) { PROPS.d = {}; } } return PROPS.d; }
function propParts(name) {
  if (PROPS.geo[name]) return PROPS.geo[name]; const pc = propData()[name] || {};
  return PROPS.geo[name] = Object.entries(pc).map(([m, d]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); g.computeBoundingSphere(); return [m, g]; });
}
function propMat(m, col) {
  const k = m + ':' + (col ?? ''); if (PROPS.mats[k]) return PROPS.mats[k];
  const metal = m === 'iron' || m === 'ore'; const mat = stdMat({ color: col ?? PROP_COL[m] ?? 0x888888, roughness: m === 'glaze' || m === 'liquid' ? .25 : metal ? .45 : m === 'skin' || m === 'shell' ? .45 : .8, metalness: metal ? .6 : 0, side: m === 'kelp' || m === 'leaf' || m === 'rope' ? THREE.DoubleSide : THREE.FrontSide });
  return PROPS.mats[k] = mat;
}
// a Group with one mesh per material; tint = { material: color }
function propMesh(name, tint = {}, shadow = true) {
  const g = new THREE.Group(); g.name = name;
  for (const [m, geo] of propParts(name)) { const me = new THREE.Mesh(geo, propMat(m, tint[m])); me.castShadow = shadow; me.receiveShadow = true; me.userData.mat = m; g.add(me); }
  return g;
}
// merged geometry with vertex colours (for InstancedMesh)
function propMerged(name, tint = {}) {
  const key = name + JSON.stringify(tint); if (PROPS.merged[key]) return PROPS.merged[key];
  const parts = propParts(name); let n = 0; for (const [, g] of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0; const c = new THREE.Color();
  for (const [m, g] of parts) { c.set(tint[m] ?? PROP_COL[m] ?? 0x888888); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.attributes.position.count; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; } o += g.attributes.position.count; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeBoundingSphere();
  return PROPS.merged[key] = geo;
}
// ------------------------------------------------------------------ new items
Object.assign(ITEMS, {
  rod: { name: 'Angelrute (Tsurizao)', price: 120, desc: 'Bambusrute. Am Ufer oder im Boot auswerfen (Linksklick), bei Biss einholen.', tool: 'rod' },
  pickaxe: { name: 'Spitzhacke (Tsuruhashi)', price: 150, desc: 'Zum Erzabbau in der Mine (Linksklick an Erzadern).', tool: 'pickaxe' },
  fishspear: { name: 'Fischspeer (Mori)', price: 90, desc: 'Dreizackiger Speer. Im Wasser oder beim Tauchen nach Fischen stoßen.', tool: 'spear' },
  castnet: { name: 'Wurfnetz (Toami)', price: 160, desc: 'Vom Ufer oder Boot auswerfen und einholen – fängt mehrere Fische.', tool: 'netfold' },
  tai: { name: 'Meerbrasse (Tai)', price: 30, sell: true, heal: 14, use: true, desc: 'Der Glücksfisch. Händler zahlen gut.' },
  saba: { name: 'Makrele (Saba)', price: 12, sell: true, heal: 9, use: true, desc: 'Fettig und lecker gegrillt.' },
  aji: { name: 'Stöcker (Aji)', price: 8, sell: true, heal: 7, use: true, desc: 'Kleiner Schwarmfisch.' },
  fugu: { name: 'Kugelfisch (Fugu)', price: 45, sell: true, desc: 'Giftig! Nur für Händler und kundige Köche.' },
  tako: { name: 'Krake (Tako)', price: 22, sell: true, heal: 10, use: true, desc: 'Mit dem Speer erbeutet.' },
  ayu: { name: 'Süßfisch (Ayu)', price: 14, sell: true, heal: 9, use: true, desc: 'Aus Flüssen. Gegrillt am Spieß.' },
  ore: { name: 'Eisenerz', price: 18, sell: true, desc: 'Aus der Mine. Schmiede und Vorarbeiter kaufen es.' },
  starore: { name: 'Sterneneisen-Erz', price: 90, sell: true, desc: 'Selten. Kurogane will alles davon.' },
  wood: { name: 'Holz', price: 4, sell: true, desc: 'Gespaltenes Brennholz. Bootsbauer brauchen es.' },
  rope: { name: 'Hanfseil', price: 12, desc: 'Für Netze und Boote.' },
  matcha: { name: 'Grüner Tee', price: 8, heal: 12, use: true, drink: true, desc: 'Im Teehaus aufgebrüht.' },
  dango: { name: 'Dango', price: 10, heal: 14, use: true, desc: 'Drei Reisklößchen am Spieß.' },
  soba: { name: 'Soba', price: 18, heal: 26, use: true, desc: 'Buchweizennudeln in Brühe.' },
});
for (const k of ['tea', 'sake', 'matcha']) if (ITEMS[k]) ITEMS[k].drink = true;
ITEMS.tea && (ITEMS.tea.drink = true);
const HAND_MODEL = { rod: 'rod', pickaxe: 'pickaxe', fishspear: 'spear', castnet: 'netfold', tea: 'cup', matcha: 'cup', sake: 'tokkuri', onigiri: 'onigiri', soba: 'bowl', dango: 'onigiri', tai: 'fish', saba: 'fish', aji: 'fish', ayu: 'fish', fish: 'fish', meat: 'onigiri', tako: 'onigiri' };
const ITEM_USE = {}; // tool id -> fn(P) (filled by the sea / life modules)
// ------------------------------------------------------------------ hotbar (1-9 + mouse wheel)
function hotbar() {
  const E = SAVE.equip, out = [];
  out.push(E.w1 ? { key: 'w1', label: WEAPONS[E.w1].name } : null, E.w2 ? { key: 'w2', label: WEAPONS[E.w2].name } : null, E.bow ? { key: 'bow', label: WEAPONS[E.bow].name } : null);
  out.push(E.throw && ITEMS[E.throw] && invCount(E.throw) ? { key: 'throw', item: E.throw, label: ITEMS[E.throw].name, n: invCount(E.throw) } : null);
  const tools = ['rod', 'castnet', 'fishspear', 'pickaxe'].filter(k => invCount(k) > 0);
  const food = Object.keys(SAVE.inv.items).filter(k => ITEMS[k] && ITEMS[k].use && ITEMS[k].heal && invCount(k) > 0).sort((a, b) => (ITEMS[b].heal || 0) - (ITEMS[a].heal || 0));
  for (const k of tools.concat(food)) { if (out.length >= 9) break; out.push({ key: 'hand', item: k, label: ITEMS[k].name, n: ITEMS[k].tool ? null : invCount(k) }); }
  while (out.length < 9) out.push(null);
  return out;
}
function hotIndex() { const E = SAVE.equip; const hb = hotbar(); return hb.findIndex(s => s && (s.key === 'hand' ? PLAYER && PLAYER.handItem === s.item : s.key === E.cur && !(PLAYER && PLAYER.handItem))); }
function selectHot(i) {
  const P = PLAYER; if (!P || P.mount) return; const s = hotbar()[i]; if (!s) return;
  if (s.key === 'hand') { setHandItem(P, s.item); }
  else if (s.key === 'throw') { notify(ITEMS[s.item].name + ': mit ' + INPUT.glyph('throw') + ' werfen.'); }
  else { setHandItem(P, null); P.equipWeapon(s.key); }
  updateWeaponHud();
}
function cycleHot(d) { const hb = hotbar(); let i = hotIndex(); for (let k = 0; k < 9; k++) { i = (i + d + 9) % 9; if (hb[i] && hb[i].key !== 'throw') { selectHot(i); return; } } }
function setHandItem(P, id) {
  if (P.handModel) { P.handModel.parent && P.handModel.parent.remove(P.handModel); P.handModel = null; }
  P.handItem = id || null; if (!id) return;
  P.holster(); P.setWeapon && (P.weapon && P.weapon.visible !== undefined) && 0;
  if (P.weapon) P.weapon.visible = false; if (P.sheath) P.sheath.visible = true;
  const mdl = HAND_MODEL[id]; if (mdl && P.rig) { const m = propMesh(mdl, id === 'sake' ? { glaze: 0xe8e0cc } : ['tai'].includes(id) ? { skin: 0xd8604a } : {}); if (mdl === 'fish') m.scale.setScalar(.32); P.rig.hand.r.add(m); P.handModel = m; m.rotation.set(mdl === 'netfold' ? 0 : mdl === 'rod' ? 2.55 : mdl === 'fish' ? 0 : Math.PI - .15, 0, 0); if (mdl === 'cup' || mdl === 'bowl' || mdl === 'tokkuri' || mdl === 'onigiri') m.rotation.set(0, 0, 0); }
}
// redraw the weapon HUD as 9 slots
updateWeaponHud = function () {
  const el = $('weaponHud'); if (!el || !SAVE.equip || !SAVE.inv) return; const hb = hotbar(); const cur = hotIndex(); let html = '';
  hb.forEach((s, i) => { if (!s && i > 4) return; html += '<div class="w' + (i === cur ? ' on' : '') + (s ? '' : ' empty') + '"><small>' + (i + 1) + '</small><b>' + (s ? s.label : '—') + '</b>' + (s && s.n ? '<small>×' + s.n + '</small>' : s && s.key === 'bow' ? '<small>×' + invCount('arrows') + '</small>' : '') + '</div>'; });
  el.innerHTML = html;
};
// ------------------------------------------------------------------ eating & drinking from the hand
function consumeHand(P) {
  const id = P.handItem; const I = ITEMS[id]; if (!I || invCount(id) <= 0) { setHandItem(P, null); return; }
  if (P.hp >= P.maxHp && !I.drink) { notify('Du bist satt.'); return; }
  const drink = !!I.drink; P.state = 'emote'; P.play(drink ? 'drinkCup' : 'eatBowl', 1); P.consumeT = drink ? 3.3 : 2.9; P.consuming = id;
  if (P.handModel) { P.handModel.position.set(0, .02, .03); }
  setTimeout(() => { SFX.eat && SFX.eat(); }, drink ? 1000 : 600);
}
function updateConsume(P, dt) {
  if (!P.consuming) return; P.consumeT -= dt;
  if (P.consumeT <= 0 || P.state !== 'emote') { const id = P.consuming; P.consuming = null; if (P.consumeT <= 0) { const I = ITEMS[id]; addItem(id, -1); if (I.heal) { P.hp = Math.min(P.maxHp, P.hp + I.heal); notify(I.name + ': +' + I.heal + ' Leben', 'blue'); } if (id === 'sake') { P.buff = P.buff || {}; P.buff.sake = 30; } } if (P.state === 'emote') P.state = 'move'; if (invCount(id) <= 0) setHandItem(P, null); updateWeaponHud(); }
}
// ------------------------------------------------------------------ player hooks
(() => {
  const PR = Player.prototype, _upd = PR.update, _eq = PR.equipWeapon;
  PR.equipWeapon = function (slot) { if (this.handItem) setHandItem(this, null); const r = _eq.call(this, slot); if (this.weapon) this.weapon.visible = true; return r; };
  PR.update = function (dt) {
    const P = this; const ctl = G.mode === 'play' && !G.cine && !UI.modal && !G.choosing && P.alive;
    if (ctl && !P.mount && P.handItem && P.state === 'move' && (INPUT.pressed('attack'))) {
      delete INPUT.hit.Mouse0; INPUT.prevKeys.Mouse0 = true; // swallow the click so no sword swing starts
      const I = ITEMS[P.handItem]; if (I && I.tool && ITEM_USE[I.tool]) ITEM_USE[I.tool](P); else if (I && I.use) consumeHand(P);
    }
    _upd.call(this, dt); updateConsume(P, dt);
    if (P.handItem && P.weapon && P.weapon.visible && P.state !== 'attack') P.weapon.visible = false;
    // first-person: optionally hide the arms (and what they hold)
    if (P.rig) { const hide = CAM.fp && !G.cine && SETTINGS.controls.fpHands === false ? .001 : 1; for (const b of ['rSh', 'lSh']) if (P.rig.bones[b] && P.rig.bones[b].scale.x !== hide) P.rig.bones[b].scale.setScalar(hide); }
  };
})();
if (SETTINGS.controls.fpHands === undefined) SETTINGS.controls.fpHands = true;
