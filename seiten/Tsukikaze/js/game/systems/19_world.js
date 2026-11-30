// =============================================================================
//  19 WUPD UPDATE: new Japanese fauna & biome life, companion animals by rank,
//     clothing & abilities by honour/shadow rank, home & respawn, regeneration,
//     campfire cooking, wild fruit, wandering traders, combat polish (lunge,
//     sneak focus, assassination & arrow cams, F5 cameras), shark & kraken fights,
//     Kurotetsu lock-out, rockslides & breaking branches, side-mission unlocks
// =============================================================================
// ------------------------------------------------------------------ fauna
Object.assign(AN, {
  tanuki: { cls: 'quad', hp: 30, walk: .9, run: 6.5, len: .5, y: .3, r: .14, temper: 'prey', name: 'Tanuki', sense: 12 },
  kamoshika: { cls: 'quad', hp: 110, walk: 1.0, run: 8, len: 1.0, y: .75, r: .26, temper: 'prey', block: 1, name: 'Kamoshika (Gämse)', sense: 26 },
  itachi: { cls: 'quad', hp: 8, walk: 1.2, run: 7, len: .35, y: .12, r: .06, temper: 'prey', name: 'Wiesel', sense: 10 },
  sansho: { cls: 'quad', hp: 40, walk: .25, run: .8, len: .9, y: .09, r: .14, temper: 'prey', name: 'Riesensalamander', sense: 3 },
  kiji: { cls: 'bird', hp: 10, walk: .6, run: 4, fly: 7, len: .6, y: .27, r: .12, name: 'Fasan', sense: 9 },
  suzume: { cls: 'bird', hp: 3, walk: .4, run: 2, fly: 7, len: .14, y: .06, r: .04, name: 'Spatz', sense: 4 },
  mejiro: { cls: 'bird', hp: 3, walk: .3, run: 2, fly: 6, len: .12, y: .055, r: .04, name: 'Mejiro (Brillenvogel)', sense: 4 },
  fukuro: { cls: 'bird', hp: 10, walk: .4, run: 2, fly: 7, len: .4, y: .2, r: .1, name: 'Eule', sense: 12 },
  koumori: { cls: 'bird', hp: 2, walk: .2, run: 1, fly: 8, len: .1, y: .05, r: .04, name: 'Fledermaus', sense: 6, circle: 1 },
  sagi: { cls: 'bird', hp: 14, walk: .4, run: 2, fly: 7, len: .65, y: .62, r: .14, name: 'Silberreiher', sense: 15, wade: 1 },
});
Object.assign(ANIMAL_PAL, {
  tanuki: [['#6a5a4a', '#3a3028', '#141210']], kamoshika: [['#3a3632', '#6a6660', '#141210']], itachi: [['#b8782a', '#f0e0c0', '#2a1a10']], sansho: [['#3a3226', '#4a4030', '#141210']],
  kiji: [['#2a5a3a', '#7a2a1a', '#c8a040']], suzume: [['#7a5a3a', '#e8dcc8', '#2a2018']], mejiro: [['#7a9a3a', '#e8e8c8', '#2a2a1a']], fukuro: [['#8a7a62', '#d8ccb0', '#2a2420']],
  koumori: [['#2a2422', '#3a322e', '#0a0808']], sagi: [['#f4f4f0', '#ffffff', '#1a1a1a']],
});
for (const k of ['tanuki', 'kamoshika', 'itachi', 'sansho', 'kiji', 'suzume', 'mejiro', 'fukuro', 'koumori', 'sagi']) WILD_SPECIES.add(k);
const night = () => TOD.night > .5, day = () => TOD.night < .5;
WILD_TABLE.forest.push(['tanuki', 1, 2, 1.4], ['itachi', 1, 1, .8], ['kiji', 1, 2, 1.2, day], ['fukuro', 1, 1, 1, night], ['suzume', 3, 6, 1, day]);
WILD_TABLE.bamboo.push(['tanuki', 1, 2, 1.5], ['kiji', 1, 3, 1.6, day], ['suzume', 4, 8, 1.2, day], ['fukuro', 1, 1, .8, night]);
WILD_TABLE.fields.push(['kiji', 1, 2, 1.6, day], ['suzume', 5, 9, 2, day], ['sagi', 1, 3, 1.2], ['tanuki', 1, 1, .8, night]);
WILD_TABLE.swamp.push(['sagi', 2, 4, 2], ['sansho', 1, 1, .8], ['koumori', 3, 6, 1, night]);
WILD_TABLE.mountain.push(['kamoshika', 1, 2, 1.8], ['fukuro', 1, 1, .6, night], ['itachi', 1, 1, .6]);
WILD_TABLE.village.push(['suzume', 4, 8, 2, day], ['mejiro', 2, 4, 1, day], ['koumori', 2, 5, 1, night]);
WILD_TABLE.coast.push(['sagi', 1, 2, 1]);
if (WILD_TABLE.water) WILD_TABLE.water.push(['sansho', 1, 1, .3]);
// fixed populations: bats in the mine, sparrows & white-eyes in sakura groves, egrets on rice paddies, koi in castle ponds
function seedFixedFauna() {
  const R = RNG(808); const put = (sp, x, z, o = {}) => { const a = new Animal(sp, x, z, Object.assign({ team: 'wild' }, o)); a.persist = true; a.wild = false; return a; };
  const M = LOC.mine; for (let i = 0; i < 8; i++) put('koumori', M.x + R.range(-20, 20), M.z + 60 + R.range(-20, 20), { mode: 'fly', range: 25 });
  for (const k of ['seiryu', 'castle', 'umibe', 'aoyama']) { const L = LOC[k]; if (!L) continue; for (let i = 0; i < 5; i++) put(i % 2 ? 'mejiro' : 'suzume', L.x + R.range(-40, 40), L.z + R.range(-40, 40), { range: 30 }); }
  const F = LOC.fields; if (F) for (let i = 0; i < 4; i++) put('sagi', F.x + R.range(-60, 60), F.z + R.range(-60, 60), { range: 40 });
  const A = LOC.aoyama; for (let i = 0; i < 3; i++) put('sagi', A.x + R.range(-50, 50), A.z + R.range(-50, 50), { range: 30 });
}
// ------------------------------------------------------------------ ranks, clothing, abilities, companions
const RANKS = [[-80, 'Ohne Namen', 'shadow'], [-50, 'Geist', 'shadow'], [-25, 'Schatten', 'shadow'], [25, 'Unbekannt', 'none'], [50, 'Ehrenhaft', 'honor'], [80, 'Angesehen', 'honor'], [101, 'Legende', 'honor']];
function rankOf(h = SAVE.honor || 0) { if (h <= -80) return { tier: 3, side: 'shadow', name: 'Ohne Namen' }; if (h <= -50) return { tier: 2, side: 'shadow', name: 'Geist' }; if (h <= -25) return { tier: 1, side: 'shadow', name: 'Schatten' }; if (h >= 80) return { tier: 3, side: 'honor', name: 'Legende' }; if (h >= 50) return { tier: 2, side: 'honor', name: 'Angesehen' }; if (h >= 25) return { tier: 1, side: 'honor', name: 'Ehrenhaft' }; return { tier: 0, side: 'none', name: 'Unbekannt' }; }
Object.assign(ARMORS, {
  hakama: { name: 'Hakama & Kosode', outfit: 'samurai', def: .06, stealth: .05, colors: { top: '#2a3a5a', pants: '#3a3a40', haori: '#1a2030' }, price: 0, desc: 'Weite Faltenhose und Kurzärmel-Kimono – die Kleidung eines jungen Samurai.' },
  montsuki: { name: 'Montsuki mit Familienwappen', outfit: 'noble', def: .1, stealth: -.02, colors: { top: '#1a1a24', pants: '#4a4a52', haori: '#101018' }, price: 0, desc: 'Schwarzer Haori mit dem Wappen der Hayate. Man verneigt sich vor dir.' },
  kamishimo: { name: 'Kamishimo aus Seide', outfit: 'noble', def: .14, stealth: -.08, colors: { top: '#e8e0d0', pants: '#2a3a6a', haori: '#2a3a6a' }, price: 0, desc: 'Steife Schulterflügel, feinste Seide – Kleidung eines bekannten, reichen Mannes.' },
  daimyo: { name: 'Gewand eines Daimyō', outfit: 'noble', def: .18, stealth: -.12, ki: .2, colors: { top: '#4a1a4a', pants: '#2a1a2a', haori: '#c8a050' }, price: 0, desc: 'Purpur und Gold. Wo du gehst, wird geflüstert.' },
  shinobi: { name: 'Shinobi-Shōzoku', outfit: 'ninja', def: .05, stealth: .3, colors: { top: '#1a1e2a', pants: '#1a1e2a' }, price: 0, desc: 'Dunkles Indigo. Man sieht dich kaum.' },
  kage: { name: 'Gewand des Schattens', outfit: 'ninja', def: .06, stealth: .5, colors: { top: '#08080a', pants: '#08080a' }, price: 0, desc: 'Schwärzer als die Nacht. Du bist nur noch ein Huschen.' },
});
function rankRewards() {
  const r = rankOf(); const own = id => SAVE.inv.armors.includes(id); const give = (id, why) => { if (own(id)) return; SAVE.inv.armors.push(id); notify(why + ' Neue Kleidung: ' + ARMORS[id].name + ' (Inventar).', 'blue'); };
  if (SAVE.story.mainIdx >= 2) give('hakama', 'Deine Mutter hat dir die Kleidung deines Vaters geändert.');
  if (r.side === 'honor' && r.tier >= 1) give('montsuki', 'Ehrenrang „' + r.name + '“.'); if (r.side === 'honor' && r.tier >= 2) give('kamishimo', 'Ehrenrang „' + r.name + '“.'); if (r.side === 'honor' && r.tier >= 3) give('daimyo', 'Ehrenrang „' + r.name + '“.');
  if (r.side === 'shadow' && r.tier >= 1) give('shinobi', 'Schattenrang „' + r.name + '“.'); if (r.side === 'shadow' && r.tier >= 3) give('kage', 'Schattenrang „' + r.name + '“.');
}
// abilities (key U): shadow = Schattenschritt (dash + invisibility), honour = Kiai (shout that breaks enemies' guard)
const ABIL = { cd: 0, invisT: 0 };
function useAbility() {
  const P = PLAYER, r = rankOf(); if (ABIL.cd > 0) { notify('Noch nicht bereit (' + Math.ceil(ABIL.cd) + ' s).'); return; } if (r.tier === 0) { notify('Erst ein Ehren- oder Schattenrang verleiht dir eine Fähigkeit.'); return; }
  if (r.side === 'shadow') { // shadow step: a few metres in a blink, unseen for a while
    const f = camForward(); f.y = 0; f.normalize(); const d = 4 + r.tier * 2; const to = P.pos.clone().addScaledVector(f, d); to.y = groundHeightFast(to.x, to.z, P.pos.y + 2);
    if (occAt(to.x, to.z) > 2 || Math.abs(to.y - P.pos.y) > 3) { to.copy(P.pos).addScaledVector(f, d * .4); to.y = groundHeightFast(to.x, to.z, P.pos.y + 2); }
    for (let i = 0; i < 18; i++) FX.smoke && FX.smoke.emit(P.pos.x + rr(-.3, .3), P.pos.y + rr(.2, 1.6), P.pos.z + rr(-.3, .3), rr(-.5, .5), rr(.2, .8), rr(-.5, .5), rr(.6, 1.2), .35, .08, .08, .1, .6, 0, 1, 1);
    P.teleport(to.x, to.y, to.z); ABIL.invisT = 1.5 + r.tier * 1.5; ABIL.cd = 14 - r.tier * 2; SFX.whoosh && SFX.whoosh(); for (const a of ACTORS) if (a.kind === 'enemy' && a.alive && a.dist(P) < 25 && a.aware && r.tier >= 2) { a.aware = false; a.alert = .4; }
    notify('Schattenschritt', 'blue');
  } else { // kiai
    P.state = 'emote'; P.play('ojigi', 2.2); SFX.alert && SFX.alert(); shake(.4); const rad = 6 + r.tier * 2;
    for (const a of ACTORS) if (a.kind === 'enemy' && a.alive && a.dist(P) < rad) { a.state = 'stagger'; a.play && a.play('stagger'); a.stun = .8 + r.tier * .4; a.poise = 0; if (a.data && !a.data.boss && r.tier >= 3 && rand() < .5) { a.data.surrendered = true; } }
    P.hp = Math.min(P.maxHp, P.hp + 10 * r.tier); ABIL.cd = 18 - r.tier * 2; notify('Kiai! Deine Gegner wanken.', 'blue');
  }
}
// companions by rank
const COMP = { a: null, kind: null };
function companionKind() { const r = rankOf(); if (r.side === 'honor') return r.tier >= 3 ? 'crane' : r.tier >= 2 ? 'sagi' : r.tier >= 1 ? 'dog' : null; if (r.side === 'shadow') return r.tier >= 2 ? 'crow' : 'cat'; return null; }
function updateCompanion(dt) {
  const P = PLAYER; const want = SAVE.story.mainIdx >= 1 ? companionKind() : null;
  if (COMP.kind !== want) { if (COMP.a && !COMP.a.removed) COMP.a.destroy(); COMP.a = null; COMP.kind = want;
    if (want) { const b = camForward().negate(); const a = new Animal(want, P.pos.x + b.x * 4, P.pos.z + b.z * 4, { range: 6, variant: want === 'cat' ? 3 : want === 'dog' ? 0 : null }); a.keepSpawned = true; a.wild = false; a.companion = true; a.spawn(); COMP.a = a;
      notify({ dog: 'Ein Shiba-Hund folgt dir jetzt – die Leute sagen, Hunde spüren Ehre.', sagi: 'Ein Silberreiher begleitet dich.', crane: 'Ein weißer Kranich – Symbol eines langen, ehrenvollen Lebens – folgt dir.', cat: 'Eine schwarze Katze streicht dir um die Beine.', crow: 'Ein Rabe hat dich zu seinem Herrn erwählt.' }[want], 'blue'); } }
  const a = COMP.a; if (!a || a.removed || !a.alive) return; const d = a.dist(P);
  if (d > 70) { const b = camForward().negate(); a.teleport(P.pos.x + b.x * 5, groundHeightFast(P.pos.x + b.x * 5, P.pos.z + b.z * 5, P.pos.y + 3), P.pos.z + b.z * 5); }
  if (a.S && a.S.cls === 'bird' && a.S.fly) { a.mode = 'fly'; a.circle = P.pos.clone(); a.circR = 5; a.goal = P.pos.clone().add(V3(0, 7, 0)); a.modeT = 99; }
  else if (d > 3.5) { a.mode = 'flee'; a.modeT = 1; a.goal = P.pos.clone().addScaledVector(V3(Math.sin(P.yaw + 2.4), 0, Math.cos(P.yaw + 2.4)), 1.6); a.goalSpeed = d > 9 ? (a.S.run || 5) : (a.S.walk || 1.4) * 1.6; }
}
// ------------------------------------------------------------------ home & respawn
function homeHouse() { const bs = (SITES.byKey.aoyama || []).filter(b => b.type === 'minka' || b.type === 'house'); return bs.sort((p, q) => p.w * p.d - q.w * q.d)[0]; }
function setupHomes() {
  const hb = homeHouse(); if (hb) { const d = hb.doorWorld; WORLD_SPOTS.push({ x: d.x, y: d.y, z: d.z, r: 2.6, prio: 4, text: 'Das alte Haus deiner Eltern – Schlüssel vom Ältesten Genzō', cond: () => !SAVE.home && SAVE.story.mainIdx >= 1, act: () => { SAVE.home = { x: hb.doorInside.x, y: hb.fy, z: hb.doorInside.z, name: 'Elternhaus in Aoyama', id: hb.id }; notify('Genzō drückt dir den Schlüssel in die Hand: „Es ist klein und das Dach leckt. Aber es gehört dir.“ Hier wachst du künftig auf.', 'blue'); } });
    const ins = hb.local(0, -hb.d * .2); WORLD_SPOTS.push({ x: ins.x, y: hb.fy, z: ins.z, r: 2.4, text: 'Schlafen bis zum Morgen (speichert)', cond: () => SAVE.home && SAVE.home.id === hb.id, act: () => sleepHome() }); }
  for (const [k, price] of [['umibe', 2200], ['seiryu', 4500]]) { const b = (SITES.byKey[k] || []).find(b => b.type === 'machiya'); if (!b) continue; const d = b.doorWorld;
    WORLD_SPOTS.push({ x: d.x, y: d.y, z: d.z, r: 2.6, text: 'Stadthaus kaufen (' + price + ' Mon)', cond: () => !SAVE.home || SAVE.home.id !== b.id, act: async () => { if (SAVE.money < price) { notify('Nicht genug Mon.', 'red'); return; } if (!(await askConfirm('Dieses Stadthaus für ' + price + ' Mon kaufen?', 'Kaufen'))) return; SAVE.money -= price; SAVE.home = { x: b.doorInside.x, y: b.fy, z: b.doorInside.z, name: 'Stadthaus in ' + LOC[k].name, id: b.id }; notify('Dein neues Zuhause! Hier wachst du künftig auf.', 'blue'); addHonor(2); } });
    const ins = b.local(0, -b.d * .2); WORLD_SPOTS.push({ x: ins.x, y: b.fy, z: ins.z, r: 2.4, text: 'Schlafen bis zum Morgen (speichert)', cond: () => SAVE.home && SAVE.home.id === b.id, act: () => sleepHome() }); }
}
async function sleepHome() { const P = PLAYER; await fadeTo(1, .8); G.hour = 6.2; SAVE.day++; P.hp = P.maxHp; P.st = P.maxSt; await sleep(.6); saveGame(true); fadeTo(0, 1.2); notify('Ausgeschlafen. Gespeichert.', 'blue'); }
function respawnPoint() {
  if (SAVE.home) return V3(SAVE.home.x, SAVE.home.y, SAVE.home.z);
  const P = PLAYER; let best = null, bd = 1e9; for (const k of ['aoyama', 'shiohama', 'umibe', 'seiryu', 'yumura', 'ashihara']) { const L = LOC[k]; if (!L) continue; const d = Math.hypot(L.x - P.pos.x, L.z - P.pos.z); if (d < bd) { bd = d; best = L; } }
  return best ? V3(best.x + 4, hAt(best.x + 4, best.z + 4), best.z + 4) : V3(SAVE.checkpoint.x, SAVE.checkpoint.y, SAVE.checkpoint.z);
}
// free-roam deaths (no mission running) wake you at home / in the nearest village and cost 10 % of your Mon
BUS.on('respawn', () => {
  if (STORY.main || STORY.side) return; const P = PLAYER; const p = respawnPoint(); P.teleport(p.x, p.y + .1, p.z); if (P.boat) P.boat = null; P.dive = 0; P.breath = 1;
  const lost = Math.floor((SAVE.money || 0) * .1); SAVE.money -= lost; G.hour = (G.hour + 6) % 24; setTimeout(() => notify('Du erwachst ' + (SAVE.home ? 'in deinem Haus' : 'im Dorf') + '. ' + (lost ? lost + ' Mon sind fort.' : ''), 'blue'), 1500);
});
// ------------------------------------------------------------------ regeneration (up to 55 %), campfire, fruit, cooking
Object.assign(ITEMS, {
  rawmeat: { name: 'Rohes Wildfleisch', price: 6, sell: true, desc: 'Am Lagerfeuer braten (Feuerstein + 3 Holz).' },
  yakizakana: { name: 'Gegrillter Fisch', price: 16, heal: 28, use: true, desc: 'Am Feuer gegrillt. Duftet herrlich.' },
  kaki: { name: 'Kaki (Persimone)', price: 4, heal: 8, use: true, desc: 'Süße Frucht aus dem Wald.' },
  kuri_nut: { name: 'Esskastanien', price: 3, heal: 6, use: true, desc: 'Im Herbstwald gesammelt.' },
  himono: { name: 'Getrockneter Fisch (Himono)', price: 9, heal: 12, use: true, desc: 'Haltbarer Proviant.' },
  flint: { name: 'Feuerstein (Hiuchi-ishi)', price: 25, desc: 'Mit 3 Holz ein Lagerfeuer entzünden (Linksklick).', tool: 'flint' },
});
HAND_MODEL.flint = 'flint'; HAND_MODEL.kaki = 'kaki'; HAND_MODEL.kuri_nut = 'kaki'; HAND_MODEL.himono = 'fish'; HAND_MODEL.yakizakana = 'fish';
const CAMPFIRES = [];
ITEM_USE.flint = P => {
  if (invCount('wood') < 3) { notify('Du brauchst 3 Holz (Holz hacken auf Bauernhöfen, Händler).'); return; } const f = V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); const p = P.pos.clone().addScaledVector(f, 1.4); p.y = groundHeightFast(p.x, p.z, P.pos.y + 1);
  if (waterDepthAt(p.x, p.z) > 0) { notify('Hier ist es zu nass.'); return; } addItem('wood', -3); P.state = 'emote'; P.play('pickup', .8);
  const m = propMesh('campfire'); m.position.copy(p); m.scale.setScalar(.01); scene.add(m); const F = { m, p, t: 0, life: 240, lit: false }; CAMPFIRES.push(F);
  setTimeout(() => { sparks(p.clone().setY(p.y + .2), 12, [1, .7, .3]); SFX.fire && SFX.fire(p); }, 700);
  WORLD_SPOTS.push(F.spot = { x: p.x, y: p.y, z: p.z, r: 2.2, prio: 6, get text() { return ['rawmeat', 'aji', 'saba', 'tai', 'ayu', 'fish'].some(k => invCount(k)) ? 'Am Feuer braten & ausruhen' : 'Am Feuer ausruhen'; }, cond: () => F.lit, act: () => cookAtFire(F) });
};
async function cookAtFire(F) {
  const P = PLAYER; P.state = 'sit'; P.forcePose = SIT_CROSS; P.yaw = Math.atan2(F.p.x - P.pos.x, F.p.z - P.pos.z); let cooked = 0;
  for (const [raw, done] of [['rawmeat', 'meat'], ['aji', 'yakizakana'], ['saba', 'yakizakana'], ['tai', 'yakizakana'], ['ayu', 'yakizakana'], ['fish', 'yakizakana']]) { const n = invCount(raw); if (n) { addItem(raw, -n); addItem(done, n); cooked += n; } }
  if (cooked) { const sk = propMesh('fish'); sk.scale.setScalar(.35); sk.position.copy(F.p).setY(F.p.y + .6); sk.rotation.z = Math.PI / 2; scene.add(sk); setTimeout(() => scene.remove(sk), 5000); notify(cooked + '× gebraten – es knistert und duftet.', 'blue'); }
  F.rest = true;
}
function updateCampfires(dt) {
  const P = PLAYER;
  for (let i = CAMPFIRES.length - 1; i >= 0; i--) { const F = CAMPFIRES[i]; F.t += dt; const s = Math.min(1, F.t / .7); F.m.scale.setScalar(s); if (F.t > .9 && !F.lit) { F.lit = true; F.light = addEmitter(F.p.clone().setY(F.p.y + .4), 0xff8a3a, 8, 9, .35, 'fire'); }
    if (F.lit) { if (rand() < dt * 14) fireFX(F.p.clone().setY(F.p.y + .18), .25); if (rand() < dt * 3) FX.smoke && FX.smoke.emit(F.p.x, F.p.y + .5, F.p.z, rr(-.1, .1), rr(.6, 1), rr(-.1, .1), rr(2, 4), .4, .4, .38, .36, .3, 0, 1, 1); if (rand() < dt * 2 && SFX.fire) SFX.fire(F.p); }
    if (F.rest && P.state === 'sit' && P.pos.distanceTo(F.p) < 3) { P.hp = Math.min(P.maxHp, P.hp + dt * 6); } else F.rest = false;
    if (F.t > F.life || P.pos.distanceTo(F.p) > 200) { scene.remove(F.m); if (F.light) F.light.ttl = .01; const j = WORLD_SPOTS.indexOf(F.spot); if (j >= 0) WORLD_SPOTS.splice(j, 1); CAMPFIRES.splice(i, 1); } }
}
// fruit trees & chestnuts in the forests (regrow daily)
const FRUIT = { list: [], last: V3(1e9, 0, 0) };
function refreshFruit(p) {
  for (const f of FRUIT.list) { scene.remove(f.m); const j = WORLD_SPOTS.indexOf(f.spot); if (j >= 0) WORLD_SPOTS.splice(j, 1); } FRUIT.list = []; const V = VEG; if (!V.inst) return;
  for (let i = 0; i < V.n && FRUIT.list.length < 10; i += 7) { const o = i * 6; const x = V.inst[o], z = V.inst[o + 2]; if (Math.abs(x - p.x) > 90 || Math.abs(z - p.z) > 90) continue; const pr = V.protos[V.inst[o + 5] | 0]; const nm = pr && pr.name; if (nm !== 'broad' && nm !== 'maple') continue; if (seaHash(Math.floor(x), Math.floor(z)) > .25) continue;
    const id = 'fruit' + Math.round(x) + '_' + Math.round(z); const kind = nm === 'broad' ? 'kaki' : 'kuri_nut'; const y = V.inst[o + 1];
    const m = new THREE.Group(); for (let k = 0; k < 7; k++) { const f = propMesh('kaki', { flower: kind === 'kaki' ? 0xe8702a : 0x6a4a2a }, false); f.position.set(rr(-1.2, 1.2), rr(2.2, 3.4), rr(-1.2, 1.2)); f.scale.setScalar(kind === 'kaki' ? 1.4 : 1.1); m.add(f); } m.position.set(x, y, z); scene.add(m);
    const spot = { x, y, z, r: 2.4, text: kind === 'kaki' ? 'Kaki pflücken' : 'Kastanien sammeln', cond: () => SAVE.story.flags[id] !== SAVE.day, act: () => { SAVE.story.flags[id] = SAVE.day; m.visible = false; PLAYER.play('pickup', 1); addItem(kind, 3); notify('+3 ' + ITEMS[kind].name, 'blue'); updateWeaponHud(); } };
    WORLD_SPOTS.push(spot); FRUIT.list.push({ m, spot, id }); if (SAVE.story.flags[id] === SAVE.day) m.visible = false; }
}
// raw meat from hunted game
BUS.on('kill', (v, att) => { if (att === PLAYER && v && v.kind === 'animal' && ['deer', 'stag', 'boar', 'rabbit', 'kiji', 'kamoshika'].includes(v.species)) { addItem('rawmeat', v.species === 'rabbit' || v.species === 'kiji' ? 1 : 3); notify('+ Rohes Wildfleisch – am Lagerfeuer braten.', 'blue'); } });
// ------------------------------------------------------------------ wandering traders with a stall
const TRADER = { t: null, cool: 60 };
const TRADER_GOODS = [['onigiri', 6], ['himono', 9], ['kaki', 4], ['dango', 10], ['matcha', 8], ['arrows', 3], ['flint', 25], ['rope', 12], ['tea', 60], ['wood', 5]];
function updateTrader(dt) {
  const P = PLAYER; TRADER.cool -= dt;
  if (!TRADER.t && TRADER.cool <= 0) { TRADER.cool = 150; const r = ROADS[Math.floor(rand() * ROADS.length)]; if (!r) return; let best = null; for (const p of r.pts) { const d = Math.hypot(p[0] - P.pos.x, p[1] - P.pos.z); if (d > 40 && d < 140) { best = p; break; } } if (!best) return;
    const name = pick(['Hanzō', 'Tome', 'Kichibei', 'Oyone', 'Matsu']); const n = makeStoryNPC({ name, label: 'Wanderhändler', sex: ['Tome', 'Oyone', 'Matsu'].includes(name) ? 'f' : 'm', outfit: 'merchant', seed: 900 + Math.floor(rand() * 99), x: best[0] + 2.5, z: best[1] + 2.5 }); n.spawn(); n.talkable = false;
    const stall = propMesh('stall'); stall.position.set(best[0] + 3.5, hAt(best[0] + 3.5, best[1] + 4), best[1] + 4); stall.rotation.y = Math.atan2(best[0] - stall.position.x, best[1] - stall.position.z); stall.scale.set(1, .01, 1); scene.add(stall);
    const T = TRADER.t = { n, stall, t: 0, up: 0, haggle: 0, name, stock: TRADER_GOODS.filter(() => rand() < .7) };
    T.spot = { get x() { return T.stall.position.x; }, get z() { return T.stall.position.z; }, get y() { return T.stall.position.y; }, r: 3, prio: 5, text: 'Wanderhändler ' + name + ': handeln', cond: () => T.up >= 1, act: () => tradeWith(T) };
    T.steal = { get x() { return T.stall.position.x; }, get z() { return T.stall.position.z; }, get y() { return T.stall.position.y; }, r: 2.4, prio: 7, text: 'Etwas vom Stand stibitzen (Schatten)', cond: () => T.up >= 1 && PLAYER.crouch && Math.abs(angDiff(T.n.yaw, Math.atan2(PLAYER.pos.x - T.n.pos.x, PLAYER.pos.z - T.n.pos.z))) > 1.7, act: () => stealFrom(T) };
    WORLD_SPOTS.push(T.spot, T.steal); }
  const T = TRADER.t; if (!T) return; T.t += dt;
  if (T.t > 1 && T.up < 1) { T.up = Math.min(1, T.up + dt * .45); T.stall.scale.set(1, easeOut(T.up), 1); if (!T.anim) { T.anim = 1; T.n.play('pickup', .7); setTimeout(() => T.n.play && T.n.play('pickup', .7), 1300); } }
  if (T.up >= 1 && T.n.alive) { T.n.faceTo(P.pos.x, P.pos.z, 2, dt); if (P.pos.distanceTo(T.n.pos) < 8 && !T.greeted) { T.greeted = 1; T.n.say && T.n.say(pick(['Frische Ware! Reiskugeln, Fisch, Pfeile!', 'Kommt näher, Herr – beste Preise auf der ganzen Insel!', 'Kaki direkt vom Baum!'])); } }
  if (T.t > 300 || P.pos.distanceTo(T.stall.position) > 260 || !T.n.alive) { T.up -= dt * .5; T.stall.scale.set(1, Math.max(.01, T.up), 1); if (T.up <= 0 || !T.n.alive || P.pos.distanceTo(T.stall.position) > 260) { scene.remove(T.stall); if (!T.n.removed) T.n.destroy(); for (const s of [T.spot, T.steal]) { const j = WORLD_SPOTS.indexOf(s); if (j >= 0) WORLD_SPOTS.splice(j, 1); } TRADER.t = null; } }
}
async function tradeWith(T) {
  const items = T.stock; const i = await showChoices(T.name + ': „Was darf es sein?“', items.map(([k, p]) => ({ t: ITEMS[k].name + ' – ' + p + ' Mon' })).concat([{ t: 'Nichts, danke' }])); const it = items[i]; if (!it) return;
  const [k, base] = it; const m = await showChoices('Preis: ' + base + ' Mon für ' + ITEMS[k].name, [{ t: 'Zahlen' }, { t: 'Feilschen (−20 %)', tag: 'shadow' }, { t: 'Hart feilschen (−45 %)', tag: 'shadow' }, { t: 'Mit Trinkgeld zahlen (+25 %)', tag: 'honor' }]);
  let price = base; if (m === 1) { if (rand() < .7) { price = Math.ceil(base * .8); addHonor(-.5); } else { T.n.say && T.n.say('Nein, nein – so billig geht das nicht.'); } } else if (m === 2) { T.haggle++; if (rand() < .45) { price = Math.ceil(base * .55); addHonor(-2, 'Den Händler ausgenommen'); } else { T.n.say && T.n.say('Wollt Ihr mich ruinieren?!'); if (T.haggle > 1) { notify(T.name + ' will dir nichts mehr verkaufen.', 'red'); T.t = 9999; } return; } } else if (m === 3) { price = Math.ceil(base * 1.25); addHonor(1.5, 'Großzügig'); T.n.play && T.n.play('ojigi', 1.2); }
  if (SAVE.money < price) { notify('Nicht genug Mon.', 'red'); return; } SAVE.money -= price; addItem(k, 1); SFX.coins && SFX.coins(); T.n.play && T.n.play('offer', 1.6); setTimeout(() => { T.n.clip = null; }, 1500); notify('Gekauft: ' + ITEMS[k].name + ' für ' + price + ' Mon', 'blue'); updateWeaponHud();
}
function stealFrom(T) { const [k] = pick(T.stock); PLAYER.play('pickup', 1.6); const seen = rand() < .25; addItem(k, 1); addHonor(seen ? -5 : -2, seen ? 'Beim Stehlen erwischt' : null); notify('Gestohlen: ' + ITEMS[k].name, seen ? 'red' : 'blue'); if (seen) { T.n.say && T.n.say('Dieb! DIEB!'); T.t = 9999; } }
// ------------------------------------------------------------------ combat polish
// lunge: the hero steps after an evading target
(() => { const _sa = startAttack; startAttack = function (a, clip, o = {}) { const r = _sa(a, clip, o); if (a === PLAYER) { let t = CAM.lock && CAM.lock.alive ? CAM.lock : null; if (!t) { let bd = 4.5; const f = V3(Math.sin(a.yaw), 0, Math.cos(a.yaw)); for (const e of ACTORS) { if (e.kind !== 'enemy' || !e.alive || e === a) continue; const dx = e.pos.x - a.pos.x, dz = e.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d < bd && (dx * f.x + dz * f.z) / d > .5) { bd = d; t = e; } } } a.lungeT = t ? .3 : 0; a.lungeTgt = t; } return r; }; })();
function updateLunge(P, dt) { if (!(P.lungeT > 0) || P.state !== 'attack') { P.lungeT = 0; return; } P.lungeT -= dt; const t = P.lungeTgt; if (!t || !t.alive) return; const dx = t.pos.x - P.pos.x, dz = t.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > 1.5) { const s = Math.min(d - 1.4, 7 * dt); if (P.ch) { PHYS.moveChar(P.ch, dx / d * s, 0, dz / d * s); P.pos.copy(P.ch.pos); } P.yaw = Math.atan2(dx, dz); } }
// sneaking near unaware enemies: they stand out (world goes grey & soft)
function sneakFocus(P) { if (!P.crouch || P.aiming || G.cine) return false; for (const a of ACTORS) if (a.kind === 'enemy' && a.alive && !a.aware && a.spawned && a.dist(P) < 12) return true; return false; }
// camera overrides: assassination close-up, arrow cam, front view (F5)
CAM.mode = CAM.mode || 0; // 0 third, 1 first, 2 front
(() => { const _uc = updateCamera; updateCamera = function (dt, rdt) {
  _uc(dt, rdt); const P = PLAYER; if (G.cine || !P || !P.rig) return;
  if (CAM.ovr && CAM.ovr.t > 0) { CAM.ovr.t -= rdt; const r = CAM.ovr.fn(); if (r) { camera.position.lerp(r.pos, CAM.ovr.snap ? 1 : 1 - Math.exp(-rdt * 10)); CAM.ovr.snap = false; camera.lookAt(r.look); camera.fov = damp(camera.fov, r.fov || 45, 8, rdt); camera.updateProjectionMatrix(); } if (CAM.ovr.t <= 0) CAM.ovr = null; return; }
  if (CAM.mode === 2 && !CAM.fp) { const h = P.rig.bones.head.getWorldPosition(V3()); const dir = camera.position.clone().sub(h); camera.position.copy(h).sub(dir); camera.lookAt(h); }
}; })();
(() => { const PR = Player.prototype, _sh = PR.shootArrow;
  PR.shootArrow = function (W, ammo) {
    const P = this; let tgt = null; const o = camera.position.clone(), d = V3(0, 0, -1).applyQuaternion(camera.quaternion);
    if (P.drawT > .8) for (const e of ACTORS) { if (e.kind !== 'enemy' || !e.alive || !e.rig) continue; const h = e.rig.bones.head.getWorldPosition(V3()); const t = h.clone().sub(o).dot(d); if (t < 8 || t > 75) continue; if (o.clone().addScaledVector(d, t).distanceTo(h) < .3) { tgt = e; break; } }
    _sh.call(this, W, ammo); P.nockT = .45;
    if (tgt) { const pr = PROJ[PROJ.length - 1]; if (pr && pr.owner === P) { pr.camFollow = true; G.slowmo = 2.2; G.slowmoScale = .18; CAM.ovr = { t: 2.4, snap: true, fn: () => { if (pr.life <= 0 || !PROJ.includes(pr)) { CAM.ovr.t = Math.min(CAM.ovr.t, .5); return { pos: camera.position.clone(), look: tgt.pos.clone().setY(tgt.pos.y + 1.5), fov: 40 }; } const v = pr.vel.clone().normalize(); const side = V3(v.z, 0, -v.x).normalize(); return { pos: pr.pos.clone().addScaledVector(v, -1.1).addScaledVector(side, .35).add(V3(0, .18, 0)), look: pr.pos.clone().addScaledVector(v, 2), fov: 50 }; } }; SFX.whoosh && SFX.whoosh(); } }
  };
})();
K.nock = C([0, RELAX], [.22, pose({ rSh: [-2.9, .3, .8], rEl: [-2.3, 0, 0], head: [0, .35, 0], lSh: [-1.2, 0, -.2], lEl: [-.3, 0, 0] })], [.45, pose({ rSh: [-1.4, 0, .4], rEl: [-1.9, 0, 0], lSh: [-1.3, 0, -.2], lEl: [-.3, 0, 0] })], [.7, RELAX]);
// assassination close-up: slow, low and to the side
(() => { const _as = assassinate; assassinate = function (e) { _as(e); const P = PLAYER; CAM.ovr = { t: 1.6, snap: false, fn: () => { const s = V3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)); return { pos: P.pos.clone().addScaledVector(s, 2.2).add(V3(0, 1.25, 0)).addScaledVector(V3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), .6), look: e.pos.clone().setY(e.pos.y + 1.2), fov: 38 }; } }; }; })();
// ------------------------------------------------------------------ shark & kraken can be hurt (never killed)
function updateSeaFights(P, dt) {
  if (!(P.state === 'attack' && P.hitActive) && !(P.spearT > .5)) return; const tip = P.pos.clone().add(V3(Math.sin(P.yaw) * 1.3, .9, Math.cos(P.yaw) * 1.3));
  if (SHARK.active && SHARK.pos.distanceTo(tip) < 2.6 && !(SHARK.hurtT > 0)) { SHARK.hurtT = 1.2; SHARK.hits = (SHARK.hits || 0) + 1; bloodFX(SHARK.pos.clone(), V3(0, 1, 0), 20); SFX.hit(1); SHARK.phase = 'circle'; SHARK.t = 0; SHARK.weak = Math.min(.5, (SHARK.weak || 0) + .1); if (SHARK.hits % 4 === 0) notify('Der Hai weicht zurück – aber er kommt wieder.', 'red'); }
  const K = SEA.kraken; if (K) for (const a of K.arms) { const base = a.position.clone().setY(Math.max(a.position.y, -1)); if (base.distanceTo(tip) < 3.2 && !(a.userData.hurt > 0)) { a.userData.hurt = 1.5; K.t = Math.max(3, K.t - 2.5); K.dmg = (K.dmg || 0) + 1; bloodFX(base, V3(0, 1, 0), 18); SFX.hit(1.2); if (K.dmg % 5 === 0) notify('Der Tentakel zuckt zurück … doch es sind zu viele.', 'red'); } }
  if (SHARK.hurtT > 0) SHARK.hurtT -= dt;
}
// the giant squid now drowns you (no more washing up): you wake at home / in the village
krakenTakes = async function (P) { const K = SEA.kraken; if (K) { for (const a of K.arms) scene.remove(a); if (K.body) scene.remove(K.body); SEA.kraken = null; } if (P.boat) { P.boat = null; if (P.ch) PHYS.setCharEnabled(P.ch, true); } P.forcePose = null; if (SEA.boat) { SEA.boat.sink = 0; SEA.boat.x = SEA.moor.x; SEA.boat.z = SEA.moor.z; SEA.boat.yaw = SEA.moor.dir; SAVE.boat = { x: SEA.boat.x, z: SEA.boat.z, yaw: SEA.boat.yaw }; } P.immortal = false; killActor(P, P, { kind: 'kraken', dir: V3(0, -1, 0) }); };
// ------------------------------------------------------------------ Kurotetsu cannot be stormed alone before the great battle
const LOCK = { t: 0, warned: false, spawned: [] };
function updateFortressLock(dt) {
  const P = PLAYER, K = LOC.kurotetsu; if (!K || SAVE.story.mainIdx >= 16 || G.cine) return; const d = Math.hypot(P.pos.x - K.x, P.pos.z - K.z); if (d > 170) return;
  if (!LOCK.warned) { LOCK.warned = true; notify('Kurotetsu ist eine Festung voller Krieger. Allein hast du keine Chance.', 'red'); }
  LOCK.t -= dt; LOCK.spawned = LOCK.spawned.filter(e => e.alive && !e.removed); if (LOCK.t > 0 || LOCK.spawned.length > 14) return; LOCK.t = 12;
  for (let i = 0; i < 4; i++) { const a = rand() * TAU; const x = P.pos.x + Math.cos(a) * 16, z = P.pos.z + Math.sin(a) * 16; const e = new Enemy(pick(['samurai', 'nodachi', 'moon_archer', 'ashigaru']), x, z, {}); e.temp = true; e.spawn(); e.becomeAware && e.becomeAware(P); e.hp *= 1.5; LOCK.spawned.push(e); }
}
// ------------------------------------------------------------------ climbing hazards: rockslides on mountain faces, thin branches break
(() => { const PR = Player.prototype, _cu = PR.climbUpdate; PR.climbUpdate = function (dt, ctl) {
  const P = this, C = P.climb; if (C && C.y0 === undefined) { C.y0 = P.pos.y; C.perchT = 0; }
  _cu.call(this, dt, ctl); const C2 = P.climb; if (!C2 || C2.mantle) return;
  if (C2.type === 'rock' && (P.pos.y - C2.y0 > 16 || P.pos.y > 150) && !C2.slid) { C2.slid = true; rockslide(P); return; }
  if (C2.type === 'tree' && C2.perch) { C2.perchT += dt; if ((C2.r || .3) < .24 && C2.perchT > 1.2 && !C2.broke) { C2.broke = true; SFX.breakProp ? SFX.breakProp(P.pos) : SFX.hit(.8); vegImpulse(P.pos.clone().setY(P.pos.y + 1), 2); for (let i = 0; i < 12; i++) FX.leaf && FX.leaf.emit && FX.leaf.emit(P.pos.x, P.pos.y + 1.5, P.pos.z, rr(-1, 1), rr(-1, 1), rr(-1, 1), 2, .1); notify('Knack! Der Ast ist zu dünn.', 'red'); endClimb(P, V3(C2.n.x * 1.5, -1, C2.n.z * 1.5)); } }
}; })();
function rockslide(P) {
  notify('Geröll löst sich über dir!', 'red'); SFX.boom && SFX.boom(.4); shake(.6); const up = P.pos.clone().add(V3(0, 4, 0));
  for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(rr(.12, .35)), stdMat({ color: 0x6e6a64, roughness: .95 })); m.position.copy(up).add(V3(rr(-1.5, 1.5), rr(0, 3), rr(-1.5, 1.5))); m.castShadow = true; scene.add(m); const pr = PHYS.addProp(m, { type: 'ball', r: .2 }, { density: 2200, sleep: false, kind: 'rock' }); PHYS.impulse(pr, V3(rr(-1, 1), -2, rr(-1, 1)).addScaledVector(P.climb.n, 3)); setTimeout(() => { PHYS.removeProp(pr); scene.remove(m); }, 12000); }
  dust(up, 14, 2); setTimeout(() => { if (P.climb) { P.hp -= 8; endClimb(P, V3(P.climb.n.x * 2.5, -1, P.climb.n.z * 2.5)); } }, 500);
}
// ------------------------------------------------------------------ side missions unlock with the story
const SIDE_UNLOCK = { s_wolves: 2, s_tax: 3, s_duel: 4, s_child: 5, s_ghosts: 6, s_letter: 10, s_monkeys: 8, s_sake: 2, s_wreck: 2, s_net: 3, s_tai: 1, s_turtle: 1, s_pearl: 1, s_cat: 0 };
for (const q of SIDE) { const lvl = SIDE_UNLOCK[q.id]; if (lvl === undefined) continue; const c0 = q.cond; q.cond = () => SAVE.story.mainIdx >= lvl && (!c0 || c0()); }
// ------------------------------------------------------------------ per frame
const WUPD = { regenIdle: 0, lastHp: 0, rankT: 0, fruitT: 0 };
WUPD.init = function () { seedFixedFauna(); setupHomes(); setupContracts(); };
WUPD.update = function (dt) {
  const P = PLAYER; if (!P || !P.alive) return;
  if (!isFinite(P.pos.x) || !isFinite(P.pos.y) || !isFinite(P.pos.z)) { const p = respawnPoint(); P.vel.set(0, 0, 0); P.vy = 0; P.teleport(p.x, p.y + .5, p.z); } // safety net: never lose the player into NaN
  // natural healing up to 55 %
  if (P.hp < WUPD.lastHp - .01) WUPD.regenIdle = 0; WUPD.regenIdle += dt; WUPD.lastHp = P.hp;
  if (WUPD.regenIdle > 7 && P.hp < P.maxHp * .55 && !ACTORS.some(a => a.kind === 'enemy' && a.alive && a.aware && a.dist(P) < 25)) P.hp = Math.min(P.maxHp * .55, P.hp + dt * 2.2);
  WUPD.rankT -= dt; if (WUPD.rankT <= 0) { WUPD.rankT = 5; rankRewards(); }
  if (P.pos.distanceTo(FRUIT.last) > 60) { FRUIT.last.copy(P.pos); refreshFruit(P.pos); }
  ABIL.cd = Math.max(0, ABIL.cd - dt); if (ABIL.invisT > 0) { ABIL.invisT -= dt; for (const a of ACTORS) if (a.kind === 'enemy' && a.alive && a.aware && a.dist(P) > 3) { a.alert = Math.min(a.alert, .3); } }
  if (P.rig) { const r = rankOf(); const op = ABIL.invisT > 0 ? .25 : (r.side === 'shadow' && P.crouch ? 1 - r.tier * .18 : 1); if (op !== P._lastOp) { P._lastOp = op; P.rig.root.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material)) { if (op < 1 && !o.material.transparent) { o.userData._op = o.material; o.material = o.material.clone(); o.material.transparent = true; } if (o.material.transparent && o.userData._op) o.material.opacity = op; if (op >= 1 && o.userData._op) { o.material = o.userData._op; o.userData._op = null; } } }); } }
  if (INPUT.pressed('ability') && G.mode === 'play' && !G.cine && !UI.modal) useAbility();
  if (P.nockT > 0) { P.nockT -= dt; if (P.nockT <= 0 && !P.aiming && P.state === 'move') P.play('nock', 1); }
  AMB2.update(dt); updateTurbo(dt); DECOR.update(dt); updateRoadLeaves(dt); updateMiners(dt); try { updatePaddies(dt); } catch (e) { console.warn("paddies", e); } try { updateDust(dt); } catch (e) { console.warn("dust", e); } updateLunge(P, dt); updateCompanion(dt); updateCampfires(dt); updateTrader(dt); updateSeaFights(P, dt); updateFortressLock(dt);
  P.sneakFocus = sneakFocus(P);
};
// ------------------------------------------------------------------ castle & fortress rooms: dusty libraries (kura) and armouries (barracks)
(() => { const _li = loadInterior, _ul = unloadInterior;
  loadInterior = function (b) { const was = b.loaded; _li(b); if (was || !b.loaded) return; if (b.settle !== 'castle' && b.settle !== 'kurotetsu') return; b.extra = [];
    const add = (m, lx, lz, rot = 0, y = 0) => { const p = b.local(lx, lz); m.position.set(p.x, b.fy + y, p.z); m.rotation.y = b.rot + rot; scene.add(m); b.extra.push(m); return m; };
    if (b.type === 'kura') { // library / archive
      const n = Math.max(2, Math.floor((b.w - 1.5) / 2)); for (let i = 0; i < n; i++) add(propMesh('shelf'), -b.w / 2 + 1.3 + i * 2.05, -b.d / 2 + .35, 0);
      for (const s of [-1, 1]) for (let i = 0; i < Math.max(1, Math.floor((b.d - 3) / 2.1)); i++) add(propMesh('shelf'), s * (b.w / 2 - .35), -b.d / 2 + 1.6 + i * 2.1, -s * Math.PI / 2);
      add(propMesh('desk'), 0, .2, Math.PI); for (let k = 0; k < 7; k++) { const m = propMesh('scroll'); const p = b.local(rr(-b.w * .3, b.w * .3), rr(-b.d * .2, b.d * .3)); m.position.set(p.x, b.fy + .3 + k * .02, p.z); m.rotation.y = rand() * TAU; scene.add(m); const pr = PHYS.addProp(m, { type: 'cyl', hh: .16, r: .045, off: { x: 0, y: .04, z: 0 } }, { density: 200, kind: 'scroll', sound: 'wood' }); b.extra.push({ prop: pr, m }); }
      const N = 120, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const p = b.local(rr(-b.w / 2 + .5, b.w / 2 - .5), rr(-b.d / 2 + .5, b.d / 2 - .5)); pos[i * 3] = p.x; pos[i * 3 + 1] = b.fy + rr(.3, 2.6); pos[i * 3 + 2] = p.z; } g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe8d8b0, size: .025, transparent: true, opacity: .55, depthWrite: false })); scene.add(dust); b.extra.push(dust);
      const lp = b.local(0, 0).setY(b.fy + 2.2); b.iemit.push(addEmitter(lp, 0xffb060, 3, 7, .12));
    } else if (b.type === 'barracks') { // armoury racks
      for (let i = 0; i < Math.floor(b.w / 1.4); i++) { const id = pick(['yari', 'katana', 'naginata', 'yumi', 'nodachi'].filter(k => WEAPONS[k])); if (!id) continue; const m = makeWeaponModel(id); const p = b.local(-b.w / 2 + .9 + i * 1.4, -b.d / 2 + .25); m.position.set(p.x, b.fy + 1.2, p.z); m.rotation.set(id === 'yumi' ? 0 : -Math.PI / 2 + .15, b.rot, 0); scene.add(m); b.extra.push(m); }
      add(propMesh('shelf'), b.w / 2 - .4, 0, -Math.PI / 2);
    }
  };
  unloadInterior = function (b) { if (b.extra) { for (const e of b.extra) { if (e.prop) { if (!e.prop.removed) PHYS.removeProp(e.prop); scene.remove(e.m); } else scene.remove(e); } b.extra = null; } _ul(b); };
})();
