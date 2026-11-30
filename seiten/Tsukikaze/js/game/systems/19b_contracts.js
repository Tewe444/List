// =============================================================================
//  19b CONTRACTS: important characters hand out their own kind of repeatable
//      missions (Yuki → shadow work, Genzō → deeds of honour, Ume → mixed,
//      Isamu → duels, Gonbei → deliveries); teahouse & izakaya boards too
// =============================================================================
let CONTRACT_N = 0;
function roadPointAway(from, dmin, dmax) { for (let i = 0; i < 40; i++) { const r = ROADS[Math.floor(rand() * ROADS.length)]; const p = r && r.pts[Math.floor(rand() * r.pts.length)]; if (!p) continue; const d = Math.hypot(p[0] - from.x, p[1] - from.z); if (d > dmin && d < dmax) return V3(p[0] + 6, hAt(p[0] + 6, p[1] + 6), p[1] + 6); } const a = rand() * TAU; return V3(from.x + Math.cos(a) * dmin, 0, from.z + Math.sin(a) * dmin); }
const CONTRACTS = {
  bounty: (giver) => { const p = roadPointAway(PLAYER.pos, 180, 450); const boss = pick(['Einauge Gorō', 'Kenji die Klinge', 'Rote Hana', 'Der Fleischer von Ashihara']); return { title: 'Kopfgeld: ' + boss, desc: boss + ' überfällt Reisende auf der Straße.', tag: 'honor', reward: { money: 160, xp: 90 },
    steps: [async X => { await X.goto(p, 18, 'Finde das Lager von ' + boss); const list = []; for (let i = 0; i < 4; i++) { const q = freeSpot(p, 8); list.push(X.enemy(i ? pick(['bandit', 'bandit_spear', 'bandit_tanto']) : 'bandit', q.x, q.z, { group: 'bounty', name: i ? undefined : boss })); } list[0].hp *= 2; await X.killAll(list, 'Besiege ' + boss + ' und seine Leute'); addHonor(4, 'Die Straße ist sicher'); }] }; },
  rescue: (giver) => { const p = roadPointAway(PLAYER.pos, 160, 380); return { title: 'Die Entführte Tochter', desc: 'Banditen halten die Tochter eines Händlers fest.', tag: 'honor', reward: { money: 120, xp: 100 },
    steps: [async X => { await X.goto(p, 18, 'Finde das Versteck'); const g = X.npc({ name: 'Osen', label: 'Gefangene', sex: 'f', outfit: 'woman', seed: 777, x: p.x + 1, z: p.z }); g.where = { pos: V3(p.x + 1, 0, p.z), pose: POSES.cower }; const list = []; for (let i = 0; i < 3; i++) { const q = freeSpot(p, 9); list.push(X.enemy(pick(['bandit', 'bandit_spear']), q.x, q.z, { group: 'resc' })); }
      await X.killAll(list, 'Befreie die Gefangene'); await X.talk([[g, 'Ihr … Ihr seid gekommen! Mein Vater wird Euch reich belohnen.']]); addHonor(5, 'Eine Gefangene befreit'); }] }; },
  theft: (giver) => { const bs = ARCH.buildings.filter(b => (b.type === 'shop' || b.type === 'kura' || b.type === 'machiya') && Math.hypot(b.x - PLAYER.pos.x, b.z - PLAYER.pos.z) > 120); const b = pick(bs); return { title: 'Das Kontobuch', desc: 'Ein Händler schmuggelt für den Mond. Sein Kontobuch beweist es – oder bringt Yuki Geld.', tag: 'shadow', reward: { money: 180, xp: 80 },
    steps: [async X => { if (!b.loaded) loadInterior(b); const p = b.local(rr(-b.w * .3, b.w * .3), -b.d * .25); p.y = b.fy; const guards = []; for (let i = 0; i < 2; i++) { const q = b.local((i - .5) * 3, b.d / 2 + 3); guards.push(X.enemy('ashigaru', q.x, q.z, { group: 'theft', mode: 'idle', post: { x: q.x, z: q.z } })); }
      await X.interact(p, 'Kontobuch an dich nehmen', 'Stiehl das Kontobuch aus dem Haus (unentdeckt bleiben!)', 2.2); addItem('letter', 1); const seen = guards.some(g => g.aware); addHonor(seen ? -4 : -2, seen ? 'Beim Einbruch gesehen' : null); },
      async X => { const y = X.giver; if (!y || !y.alive) { addItem('letter', -1); notify('Du verkaufst das Buch an einen Hehler.'); return; } await X.reach(y, 3, 'Bring das Buch zu ' + y.name); addItem('letter', -1); await X.talk([[y, 'Saubere Arbeit. Niemand wird wissen, dass du es warst … außer mir.']]); }] }; },
  assassinate: (giver) => { const p = roadPointAway(PLAYER.pos, 200, 420); const nm = pick(['Steuervogt Akagi', 'Hauptmann Tetsu', 'Kaufmann Daikoku']); return { title: 'Ein Name auf der Liste: ' + nm, desc: nm + ' presst die Bauern aus. Yuki will, dass er verschwindet – leise.', tag: 'shadow', reward: { money: 260, xp: 120 },
    steps: [async X => { await X.goto(p, 25, 'Finde ' + nm); const t = X.enemy('samurai', p.x, p.z, { name: nm, mode: 'idle', post: { x: p.x, z: p.z } }); const gs = [0, 1].map(i => { const q = freeSpot(p, 5); return X.enemy('ashigaru', q.x, q.z, { mode: 'idle', post: { x: q.x, z: q.z } }); });
      let quiet = true; await X.until(() => { if (gs.some(g => g.aware) || t.aware) quiet = false; return !t.alive; }); addHonor(quiet ? -5 : -3, quiet ? 'Lautlos getötet' : null); if (quiet) { SAVE.money += 120; notify('Lautlos – Yuki zahlt einen Bonus: +120 Mon', 'blue'); } }] }; },
  delivery: (giver) => { const keys = ['aoyama', 'shiohama', 'umibe', 'seiryu', 'yumura', 'ashihara'].filter(k => LOC[k] && Math.hypot(LOC[k].x - PLAYER.pos.x, LOC[k].z - PLAYER.pos.z) > 250); const k = pick(keys); const L = LOC[k]; return { title: 'Eine Lieferung nach ' + L.name, desc: 'Gonbei hat Klingen für den Ältesten von ' + L.name + ' geschmiedet.', tag: 'neutral', reward: { money: 110, xp: 60 },
    steps: [async X => { let t = 420; const dest = V3(L.x, hAt(L.x, L.z), L.z); X.obj('Bring die Klingen nach ' + L.name, dest); await X.until(dt => { t -= dt; $('mObj').textContent = 'Bring die Klingen nach ' + L.name + ' – ' + Math.ceil(Math.max(0, t)) + ' s'; return d2(PLAYER.pos, dest) < 20 || t <= 0; }); if (t <= 0) { notify('Zu spät – der Älteste ist enttäuscht. (halber Lohn)', 'red'); SAVE.money -= 55; } else addHonor(2); }] }; },
  debt: (giver) => { const p = roadPointAway(PLAYER.pos, 120, 300); return { title: 'Schulden eintreiben', desc: 'Ein Spieler schuldet Ume 200 Mon.', tag: 'mixed', reward: { xp: 70 },
    steps: [async X => { await X.goto(p, 10, 'Finde den Schuldner'); const d = X.npc({ name: 'Rokubei', label: 'Spieler', sex: 'm', outfit: 'farmer', seed: 912, x: p.x, z: p.z }); d.where = { pos: p.clone() };
      const c = await X.choice('„Ich hab das Geld nicht! Meine Kinder hungern!“', [{ t: 'Ihm die Schuld erlassen und selbst 100 Mon an Ume zahlen', tag: 'honor' }, { t: 'Ihm drohen, bis er zahlt (200 Mon)', tag: 'shadow' }, { t: 'Einen Teil nehmen (80 Mon)' }]);
      if (c === 0) { SAVE.money -= 100; addHonor(5, 'Barmherzigkeit'); } else if (c === 1) { SAVE.money += 120; addHonor(-4, 'Einen Armen erpresst'); } else { SAVE.money += 40; } }] }; },
  duel: (giver) => { const p = roadPointAway(PLAYER.pos, 150, 350); const nm = pick(['Sasaki der Lange', 'Ronin Mugen', 'Tsubame-gaeshi Kotarō']); return { title: 'Duell: ' + nm, desc: 'Isamu schickt dich zu einem wandernden Schwertmeister.', tag: 'honor', reward: { money: 90, xp: 150 },
    steps: [async X => { await X.goto(p, 12, 'Triff ' + nm + ' an der Straße'); const e = X.enemy('duelist', p.x, p.z, { name: nm }); X.bossBar(e); await X.talk([[e, 'Isamu schickt Kinder? Gut. Zieh.']]); e.becomeAware && e.becomeAware(PLAYER); await X.until(bossDefeat(e, .1)); await X.talk([[e, '… Genug. Du hast gewonnen. Sag Isamu, er hat gut gewählt.']]); e.data.surrendered = true; addHonor(3); }] }; },
};
const GIVERS = { yuki: { label: 'Auftrag (Schatten)', pool: ['theft', 'assassinate', 'theft'], min: 6 }, genzo: { label: 'Bitte des Ältesten (Ehre)', pool: ['bounty', 'rescue'], min: 2 }, ume: { label: 'Umes Anliegen (gemischt)', pool: ['debt', 'bounty', 'theft'], min: 5 }, isamu: { label: 'Duell-Auftrag', pool: ['duel'], min: 11 }, gonbei: { label: 'Lieferauftrag', pool: ['delivery'], min: 3 } };
function startContract(kind, giver) {
  if (STORY.side) { notify('Beende erst deine aktuelle Nebenmission (oder brich sie im Tagebuch ab).'); return; }
  const def = CONTRACTS[kind](giver); const m = Object.assign({ id: 'c_' + kind + '_' + (++CONTRACT_N), contract: true }, def); m.giverN = giver; SIDE_TMP.push(m);
  notify('Neuer Auftrag: ' + m.title, 'blue'); runMissionWithGiver(m, giver);
}
const SIDE_TMP = [];
function setupContracts() {
  for (const key in GIVERS) { const G2 = GIVERS[key];
    const spot = { get x() { const c = CHARS[key]; return c && c.alive && c.spawned ? c.pos.x : 1e9; }, get z() { const c = CHARS[key]; return c && c.alive && c.spawned ? c.pos.z : 1e9; }, get y() { const c = CHARS[key]; return c ? c.pos.y : 0; }, r: 2.6, prio: 3,
      get text() { return G2.label + ' – ' + (CHARS[key] ? CHARS[key].name : ''); }, cond: () => SAVE.story.mainIdx >= G2.min && !STORY.main && SAVE.story.flags['contract_' + key] !== SAVE.day, act: () => { SAVE.story.flags['contract_' + key] = SAVE.day; startContract(pick(G2.pool), CHARS[key]); } };
    WORLD_SPOTS.push(spot); }
  // boards in teahouses & izakaya: mixed jobs of the house
  for (const b of ARCH.buildings.filter(b => b.type === 'teahouse' || b.type === 'izakaya')) { const p = b.local(b.w * .35, -b.d * .3); p.y = b.fy;
    WORLD_SPOTS.push({ x: p.x, y: p.y, z: p.z, r: 2, text: (b.type === 'izakaya' ? 'Zettelwand der Izakaya' : 'Aushang im Teehaus') + ': Aufträge', cond: () => SAVE.story.mainIdx >= 2 && SAVE.story.flags['board' + b.id] !== SAVE.day, act: async () => {
      const kinds = b.type === 'izakaya' ? ['bounty', 'debt', 'theft'] : ['rescue', 'delivery', 'bounty']; const opts = kinds.map(k => { const d = CONTRACTS[k](null); return { t: d.title + ' (' + ({ honor: 'Ehre', shadow: 'Schatten', mixed: 'gemischt', neutral: 'neutral' }[d.tag]) + ')', k }; });
      const i = await showChoices('Zettel an der Wand', opts.map(o => ({ t: o.t })).concat([{ t: 'Nichts' }])); if (!opts[i]) return; SAVE.story.flags['board' + b.id] = SAVE.day; startContract(opts[i].k, null); } }); }
}
// generated contracts are not saved half-done (they are regenerated freshly)
(() => { const _sg = saveGame; saveGame = function (...a) { const keep = SAVE.side.id; if (keep && String(keep).startsWith('c_')) SAVE.side.id = null; const r = _sg.apply(this, a); SAVE.side.id = keep; return r; }; })();
