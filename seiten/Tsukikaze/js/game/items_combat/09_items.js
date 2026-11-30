// =============================================================================
//  09 ITEMS: weapons (stats + procedural models), armour sets, consumables
// =============================================================================
const WEAPONS = {
  fists: { name: 'Fäuste', cls: 'fists', dmg: 7, poise: 9, reach: 1.25, speed: 1.25, price: 0, desc: 'Für Raufereien in der Izakaya – oder wenn alles andere verloren ist.' },
  rusty_katana: { name: 'Rostiges Katana', cls: 'katana', dmg: 15, poise: 10, reach: 2.2, speed: 1, price: 0, desc: 'Vom Strand aufgelesen. Die Klinge ist schartig, aber ehrlich.' },
  katana: { name: 'Katana', cls: 'katana', dmg: 22, poise: 12, reach: 2.25, speed: 1, price: 900, desc: 'Ausgewogenes Schwert eines Samurai.' },
  master_katana: { name: 'Meisterklinge Kanetsugu', cls: 'katana', dmg: 30, poise: 14, reach: 2.3, speed: 1.05, price: 3200, desc: 'Geschmiedet von Meister Kanetsugu in Seiryū.' },
  hayate_maru: { name: 'Hayate-maru', cls: 'katana', dmg: 40, poise: 18, reach: 2.35, speed: 1.1, price: -1, special: 'wind', desc: 'Das Schwert deines Vaters, neu geschmiedet aus Sterneneisen. Es singt im Wind.' },
  wakizashi: { name: 'Wakizashi', cls: 'tanto', dmg: 15, poise: 7, reach: 1.7, speed: 1.35, price: 500, desc: 'Kurzschwert – schnell und präzise.' },
  tanto: { name: 'Tantō', cls: 'tanto', dmg: 12, poise: 5, reach: 1.45, speed: 1.5, price: 250, desc: 'Dolch für lautlose Attentate (+50 % Attentatsschaden).' },
  nodachi: { name: 'Nodachi', cls: 'nodachi', dmg: 38, poise: 24, reach: 2.9, speed: .78, price: 1800, desc: 'Gewaltiges Zweihandschwert. Bricht jede Deckung.' },
  kurokiri: { name: 'Kurokiri', cls: 'nodachi', dmg: 46, poise: 28, reach: 3.0, speed: .82, price: -1, desc: 'Die schwarze Klinge des Ronin Takeshi.' },
  yari: { name: 'Yari', cls: 'spear', dmg: 20, poise: 11, reach: 3.3, speed: 1, price: 600, desc: 'Speer mit großer Reichweite – hält Feinde auf Abstand.' },
  naginata: { name: 'Naginata', cls: 'naginata', dmg: 26, poise: 15, reach: 3.2, speed: .9, price: 1400, desc: 'Schwertlanze für weite Schwünge gegen Gruppen.' },
  kanabo: { name: 'Kanabō', cls: 'kanabo', dmg: 34, poise: 30, reach: 2.4, speed: .7, price: 1200, desc: 'Eisenbeschlagene Keule. Zertrümmert Rüstungen.' },
  bo: { name: 'Bō-Stab', cls: 'spear', dmg: 12, poise: 16, reach: 2.8, speed: 1.15, price: 120, blunt: true, desc: 'Kampfstab der Mönche – betäubt statt zu töten.' },
  hankyu: { name: 'Hankyū', cls: 'bow', dmg: 24, draw: .55, speed: 1, price: 400, desc: 'Kurzbogen – schnell gespannt.' },
  yumi: { name: 'Yumi', cls: 'bow', dmg: 42, draw: 1.1, speed: 1, price: 1500, desc: 'Langbogen der Samurai – tödlich auf große Distanz.' },
  ono: { name: 'Masakari (Kriegsaxt)', cls: 'kanabo', dmg: 31, poise: 26, reach: 2.2, speed: .82, price: 950, blender: true, desc: 'Schwere Axt der Bergkrieger. Spaltet Schilde und Deckungen.' },
  tessen: { name: 'Tessen (Kriegsfächer)', cls: 'tanto', dmg: 11, poise: 14, reach: 1.4, speed: 1.45, blunt: true, price: 380, blender: true, desc: 'Eiserner Fächer der Samurai – betäubt, statt zu töten.' },
  jitte: { name: 'Jitte', cls: 'tanto', dmg: 10, poise: 16, reach: 1.5, speed: 1.35, blunt: true, price: 240, blender: true, desc: 'Waffe der Stadtwachen. Der Haken fängt Klingen.' },
  kama: { name: 'Kama (Sichel)', cls: 'tanto', dmg: 16, poise: 8, reach: 1.6, speed: 1.3, price: 300, blender: true, desc: 'Bauernsichel, im Krieg zur Waffe geworden.' },
};
const ARMORS = {
  wanderer: { name: 'Kleidung des Heimkehrers', outfit: 'samurai', def: 0, stealth: .1, colors: { top: '#2a3550', pants: '#1c1c22', haori: '#3a2a22' }, price: 0, desc: 'Reisekleidung. Leicht und leise.' },
  ronin: { name: 'Ronin-Rüstung', outfit: 'warrior', def: .18, stealth: -.05, colors: { top: '#3a2e26', pants: '#2a2420', armor: '#4a3a2c', lacing: '#6a5a3a' }, price: 1100, desc: 'Abgetragene Lamellenrüstung.' },
  samurai: { name: 'Samurai-Rüstung', outfit: 'warrior', def: .32, stealth: -.12, colors: { top: '#1c2438', pants: '#3a1414', armor: '#1a1816', lacing: '#2a3a7a' }, price: 3000, desc: 'Lackierte Rüstung mit blauer Schnürung.' },
  hayate: { name: 'Rüstung der Hayate', outfit: 'warrior', def: .42, stealth: -.08, colors: { top: '#121a2a', pants: '#2a0e0c', armor: '#6a120c', lacing: '#d8b46a', metal: '#c8a050' }, price: -1, desc: 'Die rote Familienrüstung deines Vaters.' },
  shadow: { name: 'Gewand des Schattens', outfit: 'ninja', def: .1, stealth: .45, colors: { top: '#101216', pants: '#101216' }, price: 2200, desc: 'Lautlos. Im Dunkeln fast unsichtbar.' },
  monk: { name: 'Mönchsrobe', outfit: 'monk', def: .05, stealth: .2, colors: { top: '#9a5a1c', obi: '#4a2a10' }, price: 600, desc: 'Ki-Regeneration +30 %.', ki: .3 },
};
const ITEMS = {
  tea: { name: 'Heilkräutertee', heal: 45, price: 60, desc: 'Heilt 45 Leben.', use: true },
  onigiri: { name: 'Onigiri', heal: 20, price: 15, desc: 'Reisbällchen. Heilt 20 Leben.', use: true },
  sake: { name: 'Sake', price: 40, desc: 'Mut in der Flasche: +20 % Schaden, aber unscharfe Sicht (60 s).', use: true, buff: 'sake' },
  arrows: { name: 'Pfeile', price: 3, stack: 60, desc: 'Munition für Bögen.' },
  firearrows: { name: 'Brandpfeile', price: 12, stack: 20, desc: 'Setzen Gegner und Gras in Brand.' },
  shuriken: { name: 'Shuriken', price: 9, stack: 20, desc: 'Wurfsterne – leise und schnell.', throw: true },
  kunai: { name: 'Kunai', price: 12, stack: 15, desc: 'Wurfmesser – schnell und leise.', throw: true },
  smoke: { name: 'Metsubushi (Blendpulver)', price: 40, stack: 6, desc: 'Eierschale voll Asche und Pfeffer. Blendet Gegner – ideal zur Flucht oder für Attentate.', throw: true },
  bomb: { name: 'Abura-tsubo (Brandtopf)', price: 60, stack: 6, desc: 'Tonkrug mit Lampenöl und brennendem Docht. Zerbricht und setzt alles in Flammen.', throw: true },
  firecracker: { name: 'Kieselsteine', price: 2, stack: 20, desc: 'Ein Wurf, ein Klacken – lockt Wachen weg und verscheucht Tiere.', throw: true },
  hide: { name: 'Fell', price: 25, sell: true, desc: 'Von der Jagd. Händler zahlen gut.' }, meat: { name: 'Fleisch', price: 10, sell: true, heal: 10, use: true, desc: 'Gebraten heilt es 10 Leben.' },
  fish: { name: 'Fisch', price: 8, sell: true, heal: 8, use: true, desc: 'Frisch gefangen.' }, herb: { name: 'Heilkraut', price: 6, sell: true, desc: 'Daraus brauen Händler Tee.' },
  starIron: { name: 'Sterneneisen', price: -1, quest: true, desc: 'Schwarz, schwer und warm wie ein Herz.' },
  letter: { name: 'Versiegelter Brief', price: -1, quest: true, desc: 'Ein Brief mit dem Siegel des Eisernen Mondes.' },
  omamori: { name: 'Omamori der Mutter', price: -1, quest: true, desc: '+1 Entschlossenheit. Ein Glücksbringer deiner Mutter.' },
  key: { name: 'Eiserner Schlüssel', price: -1, quest: true, desc: 'Öffnet einen Käfig.' },
  pearl: { name: 'Perle', price: 120, sell: true, desc: 'Schimmert im Licht. Wertvoll.' }, jade: { name: 'Jadefigur', price: 260, sell: true, desc: 'Ein kleines Kunstwerk.' },
  scroll: { name: 'Alte Schriftrolle', price: -1, lore: true, desc: 'Erzählt von alten Zeiten auf Hoshijima.' },
};
const HORSES = {
  kuri: { name: 'Kuri', breed: 'Bauernpferd', variant: 1, speed: 13, stamina: 70, price: 0, desc: 'Geduldig und zuverlässig.' },
  arashi: { name: 'Arashi', breed: 'Kiso-Pferd', variant: 0, speed: 15.5, stamina: 90, price: 1200, desc: 'Ausdauernd, perfekt für Bergpfade.' },
  yuki: { name: 'Yuki', breed: 'Schimmel', variant: 4, speed: 16, stamina: 85, price: 2000, desc: 'Weiß wie Schnee – Liebling der Edelleute.' },
  kage: { name: 'Kage', breed: 'Rappe', variant: 2, speed: 17.5, stamina: 100, price: 3400, desc: 'Schwarz wie die Nacht, schnell wie der Wind.' },
  hinode: { name: 'Hinode', breed: 'Fuchs', variant: 5, speed: 16.5, stamina: 95, price: 2600, desc: 'Goldenes Fell, feuriges Temperament.' },
  madara: { name: 'Madara', breed: 'Schecke', variant: 6, speed: 15, stamina: 110, price: 1600, desc: 'Gefleckt und unermüdlich.' },
  kaze: { name: 'Kaze', breed: 'Kriegsross', variant: 2, speed: 19, stamina: 130, price: -1, desc: 'Das schnellste Pferd der Insel. Geschenk von Kiyo.' },
};
// --------------------------------------------------------------- models
const WMAT = {};
function weaponMats() {
  if (WMAT.steel) return WMAT;
  WMAT.steel = stdMat({ color: 0xdfe4ea, metalness: 1, roughness: .16, envMapIntensity: 1.6 });
  WMAT.rusty = stdMat({ color: 0x8a6a52, metalness: .7, roughness: .55 });
  WMAT.dark = stdMat({ color: 0x15100c, roughness: .7 }); WMAT.wood = stdMat({ color: 0x5a3a22, roughness: .7 }); WMAT.gold = stdMat({ color: 0xd8a840, metalness: 1, roughness: .3 });
  WMAT.iron = stdMat({ color: 0x2a2a2e, metalness: .85, roughness: .45 }); WMAT.wrap = stdMat({ color: 0x1a1a2e, roughness: .9 }); WMAT.string = new THREE.MeshBasicMaterial({ color: 0xe8e4d8 });
  WMAT.red = stdMat({ color: 0x7a1a10, roughness: .3, metalness: .2 }); WMAT.starBlade = stdMat({ color: 0x9aa6c8, metalness: 1, roughness: .12, emissive: 0x2244aa, emissiveIntensity: .25, envMapIntensity: 2 });
  return WMAT;
}
function bladeGeo(L, w = .032, curve = .03) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w * .35, L * .5, curve + w * .2, L); s.lineTo(curve - w * .1, L * 1.035); s.quadraticCurveTo(-w * .7, L * .5, -w * .9, 0); s.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: .006, bevelEnabled: true, bevelThickness: .004, bevelSize: .006, bevelSegments: 1, curveSegments: 12 }); g.translate(0, 0, -.003); return g;
}
const BLW = {};
function blenderWeapon(id) { // meshes modelled in Blender (blender/gen_weapons.py)
  if (!BLW._d) { const el = document.getElementById('asset-weapons_blender'); BLW._d = el ? JSON.parse(el.textContent) : {}; }
  const D = BLW._d[id]; if (!D) return null; const M = weaponMats(); if (!M.paper) { M.paper = stdMat({ color: 0xe8dcc0, roughness: .9, side: THREE.DoubleSide }); M.lacq = stdMat({ color: 0x1a1210, roughness: .25, metalness: .1, side: THREE.DoubleSide }); }
  const mats = [M.steel, M.wood, M.wrap, M.gold, M.iron, M.paper, M.lacq]; const g = new THREE.Group();
  if (!BLW[id]) { const groups = {}; for (let i = 0; i < D.m.length; i++) { const k = D.m[i]; (groups[k] = groups[k] || { p: [], n: [] }); groups[k].p.push(D.p[i * 3], D.p[i * 3 + 1], D.p[i * 3 + 2]); groups[k].n.push(D.n[i * 3], D.n[i * 3 + 1], D.n[i * 3 + 2]); } BLW[id] = Object.entries(groups).map(([k, v]) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(v.n, 3)); return [geo, +k]; }); }
  for (const [geo, k] of BLW[id]) { const m = new THREE.Mesh(geo, mats[k]); m.castShadow = true; g.add(m); } g.userData.zmax = D.zmax; return g; }
function makeWeaponModel(id) {
  if (WEAPONS[id] && WEAPONS[id].blender) { const g = blenderWeapon(id); if (g) { g.userData.id = id; const tip = new THREE.Object3D(), base = new THREE.Object3D(); tip.position.z = g.userData.zmax; base.position.z = g.userData.zmax * .45; g.add(tip, base); g.userData.tip = tip; g.userData.base = base; g.userData.len = g.userData.zmax; return g; } }
  const W = WEAPONS[id] || WEAPONS.katana, M = weaponMats(); const g = new THREE.Group(); g.userData.id = id;
  const tip = new THREE.Object3D(), base = new THREE.Object3D(); g.add(tip, base);
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  const blade = id === 'hayate_maru' ? M.starBlade : id === 'rusty_katana' ? M.rusty : M.steel;
  if (W.cls === 'katana' || W.cls === 'tanto' || W.cls === 'nodachi') {
    const L = W.cls === 'nodachi' ? 1.45 : W.cls === 'tanto' ? (id === 'tanto' ? .3 : .55) : .96; const handle = W.cls === 'nodachi' ? .42 : W.cls === 'tanto' ? .14 : .26;
    add(bladeGeo(L, W.cls === 'tanto' ? .026 : .032, W.cls === 'tanto' ? .008 : .035), id === 'kurokiri' ? M.iron : blade, 0, 0, .06, Math.PI / 2);
    add(new THREE.CylinderGeometry(.052, .052, .012, 16), id === 'hayate_maru' ? M.gold : M.iron, 0, 0, .055, Math.PI / 2);
    add(new THREE.CylinderGeometry(.018, .021, handle, 8), M.wrap, 0, 0, .05 - handle / 2, Math.PI / 2);
    for (let i = 0; i < Math.round(handle / .03); i++) add(new THREE.TorusGeometry(.021, .004, 4, 8), M.dark, 0, 0, .04 - i * .03, 0);
    add(new THREE.SphereGeometry(.022, 8, 6), M.gold, 0, 0, .05 - handle);
    tip.position.z = .06 + L; base.position.z = .16; g.userData.len = L;
  } else if (W.cls === 'spear' || W.cls === 'naginata') {
    const blunt = W.blunt; const shaft = blunt ? 1.9 : 2.3;
    add(new THREE.CylinderGeometry(.02, .022, shaft, 7), blunt ? M.wood : M.dark, 0, 0, shaft / 2 - .7, Math.PI / 2);
    if (W.cls === 'naginata') add(bladeGeo(.6, .045, .07), M.steel, 0, 0, shaft - .72, Math.PI / 2); else if (!blunt) add(new THREE.ConeGeometry(.032, .34, 4), M.steel, 0, 0, shaft - .52, Math.PI / 2);
    if (!blunt) add(new THREE.CylinderGeometry(.03, .03, .06, 8), M.gold, 0, 0, shaft - .72, Math.PI / 2);
    tip.position.z = shaft - (W.cls === 'naginata' ? .1 : .35); base.position.z = shaft - .9; g.userData.len = shaft;
  } else if (W.cls === 'kanabo') {
    add(new THREE.CylinderGeometry(.05, .03, .5, 8), M.wood, 0, 0, -.12, Math.PI / 2); add(new THREE.CylinderGeometry(.09, .06, 1.0, 8), M.iron, 0, 0, .62, Math.PI / 2);
    for (let i = 0; i < 24; i++) { const a = i / 8 * TAU, z = .3 + Math.floor(i / 8) * .3; add(new THREE.ConeGeometry(.015, .04, 4), M.gold, Math.cos(a) * .085, Math.sin(a) * .085, z, 0, 0, a - Math.PI / 2); }
    tip.position.z = 1.1; base.position.z = .3; g.userData.len = 1.1;
  } else if (W.cls === 'bow') {
    const L = id === 'yumi' ? 1.1 : .75; const c = new THREE.QuadraticBezierCurve3(V3(0, -L * .7, 0), V3(0, 0, .28), V3(0, L, 0));
    add(new THREE.TubeGeometry(c, 16, .016, 5), M.dark); const str = add(new THREE.CylinderGeometry(.002, .002, L * 1.7, 3), M.string, 0, L * .15, 0); g.userData.string = str;
    add(new THREE.CylinderGeometry(.022, .022, .16, 6), M.wrap, 0, 0, .1); tip.position.set(0, 0, .3); g.userData.len = L;
  } else if (W.cls === 'gun') {
    add(new THREE.BoxGeometry(.05, .08, .45), M.wood, 0, -.02, -.12); add(new THREE.CylinderGeometry(.016, .018, 1.0, 8), M.iron, 0, .02, .55, Math.PI / 2); add(new THREE.BoxGeometry(.03, .04, .08), M.gold, 0, .05, .1);
    tip.position.set(0, .02, 1.05); g.userData.len = 1.1;
  }
  g.userData.tip = tip; g.userData.base = base; g.userData.cls = W.cls;
  return g;
}
function makeSheath(cls) { const M = weaponMats(); const g = new THREE.Group(); const L = cls === 'nodachi' ? 1.45 : cls === 'tanto' ? .45 : .98; const m = new THREE.Mesh(new THREE.CylinderGeometry(.024, .029, L, 8), stdMat({ color: 0x120c0a, roughness: .25, metalness: .2 })); m.position.y = -L / 2; m.castShadow = true; g.add(m); g.userData.L = L; return g; }
function makeThrowableModel(kind) {
  const M = weaponMats();
  if (kind === 'shuriken') { const g = blenderWeapon('shuriken'); if (g) return g; }
  if (kind === 'kunai') { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.ConeGeometry(.018, .14, 4), M.steel); b.rotation.x = Math.PI / 2; b.position.z = .07; g.add(b); const h = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, .1, 5), M.wrap); h.rotation.x = Math.PI / 2; h.position.z = -.04; g.add(h); const r = new THREE.Mesh(new THREE.TorusGeometry(.015, .004, 4, 8), M.iron); r.position.z = -.1; g.add(r); return g; }
  if (kind === 'bomb' || kind === 'smoke' || kind === 'firecracker') return propMesh({ bomb: 'abura_tsubo', smoke: 'metsubushi', firecracker: 'koishi' }[kind], kind === 'bomb' ? { glaze: 0x8a5a3a } : {});
  if (kind === 'arrow') { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .85, 4), M.wood); s.rotation.x = Math.PI / 2; g.add(s); const h = new THREE.Mesh(new THREE.ConeGeometry(.014, .07, 4), M.steel); h.rotation.x = Math.PI / 2; h.position.z = .45; g.add(h); const fl = new THREE.Mesh(new THREE.PlaneGeometry(.04, .12), new THREE.MeshStandardMaterial({ color: 0xe8e4d8, side: THREE.DoubleSide })); fl.rotation.x = Math.PI / 2; fl.position.z = -.36; g.add(fl); return g; }
  return new THREE.Group();
}
// shared crosshair-free arrow geometry for many arrows (merged)
let ARROW_GEO = null;
function arrowGeo() { if (ARROW_GEO) return ARROW_GEO; const s = new THREE.CylinderGeometry(.006, .006, .85, 4); s.rotateX(Math.PI / 2); const h = new THREE.ConeGeometry(.014, .07, 4); h.rotateX(Math.PI / 2); h.translate(0, 0, .45); const f = new THREE.PlaneGeometry(.04, .12); f.rotateX(Math.PI / 2); f.translate(0, 0, -.36); ARROW_GEO = mergeGeometries([s.toNonIndexed(), h.toNonIndexed(), f.toNonIndexed()].map(g => { g.deleteAttribute('uv'); return g; })); return ARROW_GEO; }
