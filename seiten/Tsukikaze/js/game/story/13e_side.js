// =============================================================================
//  13e SIDE QUESTS: handcrafted side stories, procedural bounties, hunts,
//                   deliveries, duels and rumours
// =============================================================================
const SIDE = [];
const npcIn = (key, job) => ACTORS.find(a => a.kind === 'npc' && a.alive && a.settle === key && a.job === job && !a.story);
SIDE.push({ id: 's_cat', title: 'Der verlorene Kater', desc: 'Kentas Kater Tora ist verschwunden.', giver: n => n.story === 'kenta', offer: '„Hast du meinen Kater gesehen?“',
  steps: [async X => { const k = CHARS.kenta; await X.talk([[k, 'Tora ist weg! Mein Kater! Er ist orange und frech und hat nur ein halbes Ohr.'], [k, 'Er jagt immer Mäuse in den Bambusstauden am Weg nach Aoyama …']]);
    const p = freeSpot(V3(lerp(LOC.shiohama.x, LOC.aoyama.x, .35) + 30, 0, lerp(LOC.shiohama.z, LOC.aoyama.z, .35)), 30); const c = X.animal('cat', p.x, p.z, { variant: 0, name: 'Tora' }); c.mode = 'sit'; c.modeT = 9999; c.huntable = false; c.persist = true; STORY.tora = c;
    X.obj('Suche Tora in der Nähe des Weges nach Aoyama', V3(p.x + rr(-25, 25), 0, p.z + rr(-25, 25)), { label: 'Suchgebiet' });
    await X.until(() => c.dist(PLAYER) < 10); await X.interact(c.pos, 'Tora hochnehmen', 'Fang Tora ein (ducke dich, um ihn nicht zu verschrecken)', 1.8);
    c.follow = true; c.mode = 'follow'; SFX.animal('cat', 'happy'); },
    async X => { const k = CHARS.kenta; await X.reach(k, 3, 'Bring Tora zurück zu Kenta'); await X.talk([[k, 'TORA! Du dummer, dummer Kater!'], [k, 'Danke! Hier – meine Glücksmünzen. Alle!']]); STORY.tora.follow = false; STORY.tora.anchor.copy(k.pos); STORY.tora.keepAfter = true; addHonor(2); }],
  reward: { money: 35, xp: 60 } });
SIDE.push({ id: 's_pearl', title: 'Die Perle des Fischers', desc: 'Ein Fischer verlor seine Perlenkiste, als Piraten sein Boot versenkten.', giver: n => n.job === 'fisher' && n.settle === 'shiohama', offer: '„Ihr könnt doch schwimmen, oder?“',
  steps: [async X => { const sh = LOC.shiohama; let p = null; for (let i = 0; i < 30 && !p; i++) { const a = rand() * TAU; const x = sh.x + Math.cos(a) * rr(60, 110), z = sh.z + Math.sin(a) * rr(60, 110); const h = hAt(x, z); if (h < -3 && h > -10) p = V3(x, -.5, z); } p = p || V3(sh.x, -.5, sh.z + 80);
    await X.interact(p, 'Hinabtauchen', 'Schwimm zur Stelle, wo das Boot sank, und tauche', 4); splash(PLAYER.pos.clone().setY(0), 20, 1); addItem('pearl', 2); notify('Gefunden: Perlenkiste (2 Perlen)', 'blue'); },
    async X => { const f = X.giver; await X.reach(f, 3, 'Bring die Perlen zurück'); await X.talk([[f, 'Meine Perlen! Behaltet eine, Herr. Ihr habt sie Euch verdient.']]); addItem('pearl', -1); }],
  reward: { money: 80, xp: 80 } });
SIDE.push({ id: 's_wolves', title: 'Wolfsplage', desc: 'Wölfe reißen die Ziegen von Aoyama.', giver: n => n.job === 'farmer' && n.settle === 'aoyama', offer: '„Die Wölfe holen unsere Tiere …“',
  steps: [async X => { const c = freeSpot(V3(LOC.aoyama.x - 160, 0, LOC.aoyama.z - 120), 40); const ws = []; for (let i = 0; i < 4; i++) { const p = freeSpot(c, 10); const w = X.animal('wolf', p.x, p.z, { herd: 'plague' }); w.huntable = true; ws.push(w); }
    await X.killAll(ws, 'Jage das Wolfsrudel am Waldrand westlich von Aoyama', { count: true, pos: c }); },
    async X => { const f = X.giver; await X.reach(f, 3, 'Berichte dem Bauern'); await X.talk([[f, 'Alle vier? Die Götter segnen Euch! Nehmt diese Pfeile – mein Sohn braucht sie nicht mehr.']]); }],
  reward: { money: 90, xp: 120, items: { arrows: 15 } } });
SIDE.push({ id: 's_sake', title: 'Sake für den Mönch', desc: 'Ein Mönch hat ein … spirituelles Bedürfnis.', giver: n => n.job === 'monk', offer: '„Psst … habt Ihr einen Moment?“',
  steps: [async X => { const m = X.giver; await X.talk([[m, 'Die Meditation fällt mir schwer in letzter Zeit. Ein Schluck Sake würde … die Erleuchtung beschleunigen.'], [m, 'Ihr bekommt ihn in jedem Teehaus. Aber erzählt es nicht dem Abt.']]);
    X.obj('Kaufe Sake in einer Izakaya'); await X.until(() => invCount('sake') > 0); await X.reach(m, 3, 'Bring den Sake zum Mönch'); addItem('sake', -1);
    await X.talk([[m, '*trinkt* Aaah. Ich sehe … ich sehe das Nirvana. Oder zwei davon.'], [m, 'Nehmt diesen Talisman. Er hat mir nie geholfen, aber vielleicht Euch.']]); }],
  reward: { money: 40, xp: 70, items: { tea: 2 } } });
SIDE.push({ id: 's_duel', title: 'Das Duell im Bambus', desc: 'Ein namenloser Rōnin sucht einen würdigen Gegner.', giver: n => n.job === 'innkeeper' || n.job === 'barkeep', cond: () => SAVE.level >= 3, offer: '„Ein Rōnin hat nach Euch gefragt …“',
  steps: [async X => { const g = X.giver; await X.talk([[g, 'Ein Rōnin mit einem Strohhut war hier. Er sagt, er wartet im Bambushain Takemori auf den Mann, der die Krähen schlug.']]);
    const T = LOC.takemori; const p = freeSpot(V3(T.x, 0, T.z), 40); await X.goto(p, 12, 'Triff den Rōnin im Bambushain Takemori');
    const d = X.enemy('duelist', p.x + 3, p.z + 3, { name: 'Namenloser Rōnin' }); d.yaw = Math.atan2(PLAYER.pos.x - d.pos.x, PLAYER.pos.z - d.pos.z);
    await X.talk([[d, 'Du bist es also. Keine Worte. Nur Stahl.']]); X.bossBar(d); const fin = bossDefeat(d, .1); d.becomeAware(PLAYER); await X.until(fin); freeze([d]); d.cinePose = POSES.kneel;
    await X.talk([[d, 'Gut. Sehr gut. Ich habe fünfzig Männer geschlagen und auf einen wie dich gewartet.'], [d, 'Nimm mein Schwert. Es soll jemandem dienen, der es verdient.']]); d.immortal = false; d.mode = 'flee'; d.data.spared = true; }],
  reward: { xp: 250, weapon: 'katana', money: 100 } });
SIDE.push({ id: 's_monkeys', title: 'Die Affen von Yumura', desc: 'Freche Makaken haben die Badetücher des Badehauses gestohlen.', giver: n => n.settle === 'yumura' && (n.job === 'innkeeper' || n.job === 'merchant' || n.job === 'housewife'), offer: '„Diese verfluchten Affen!“',
  steps: [async X => { const on = (SITES.onsen || [])[0] || LOC.yumura; const ms = []; for (let i = 0; i < 3; i++) { const p = freeSpot(V3(on.x, 0, on.z), 35); const m = X.animal('monkey', p.x, p.z, { team: 'civil' }); m.huntable = false; ms.push(m); }
    let got = 0; X.obj('Fang die drei Affen mit den Tüchern (0/3)', ms[0].pos);
    await X.until(() => { for (const m of ms) { if (m.caught) continue; if (m.dist(PLAYER) < 1.8) { m.caught = true; got++; SFX.animal('monkey', 'flee'); m.fleeFrom(PLAYER.pos, 60); notify('Badetuch zurückgeholt!', 'blue'); } } const next = ms.find(m => !m.caught); if (next && X.marker) X.marker.actor = next; $('mObj').textContent = 'Fang die drei Affen mit den Tüchern (' + got + '/3)'; return got >= 3; }); },
    async X => { const g = X.giver; await X.reach(g, 3, 'Bring die Badetücher zurück'); await X.talk([[g, 'Ihr seid schneller als ein Affe! Das Bad ist für Euch heute umsonst – und für immer.']]); SAVE.story.flags.freeBath = true; }],
  reward: { money: 60, xp: 90 } });
SIDE.push({ id: 's_tax', title: 'Falsche Steuer', desc: 'Ein Steuereintreiber des Mondes erpresst eine Bauernfamilie.', giver: n => n.job === 'housewife' && (n.settle === 'aoyama' || n.settle === 'farm'), cond: () => SAVE.story.mainIdx >= 4, offer: '„Bitte … helft uns!“',
  steps: [async X => { const f = (SITES.farms || [])[Math.floor(rand() * (SITES.farms || [1]).length)] || LOC.fields; const c = V3(f.x, 0, f.z); await X.goto(c, 15, 'Geh zum Gehöft, wo der Steuereintreiber wartet');
    const t = X.enemy('samurai', c.x + 3, c.z, { name: 'Steuereintreiber' }); const g = [t, X.enemy('ashigaru', c.x + 5, c.z + 2), X.enemy('ashigaru', c.x + 5, c.z - 2)];
    await X.talk([[t, 'Noch ein Bauer, der nicht zahlen will? Hundert Mon – oder das Haus brennt.']]);
    const ch = await X.choice('Der Steuereintreiber verlangt 100 Mon.', [{ t: 'Zahle die 100 Mon für die Familie', d: 'Kein Blut, aber teuer.', tag: 'honor' }, { t: 'Zeig ihm, was du von seiner Steuer hältst', d: 'Kampf.', tag: 'Kampf' }]);
    if (ch === 0 && SAVE.money >= 100) { SAVE.money -= 100; addHonor(4, 'Großzügigkeit'); await X.talk([[t, 'Kluger Mann. Wir gehen.']]); for (const e of g) { e.mode = 'flee'; } }
    else { if (ch === 0) notify('Du hast nicht genug Mon!', 'red'); for (const e of g) e.becomeAware(PLAYER); await X.killAll(g, 'Vertreibe den Steuereintreiber', { count: true }); addHonor(2); } }],
  reward: { money: 70, xp: 120 } });
SIDE.push({ id: 's_ghosts', title: 'Die Geister von Kuroimori', desc: 'Holzfäller sehen nachts Geisterlichter im Schwarzen Wald.', giver: n => n.job === 'woodcutter', offer: '„Habt Ihr keine Angst vor Geistern?“',
  steps: [async X => { const K = LOC.kuroimori; const c = freeSpot(V3(K.x + 60, 0, K.z + 80), 60); X.obj('Untersuche die Lichter im Schwarzen Wald (nachts)', c);
    await X.until(() => (G.hour > 20 || G.hour < 4) && d2(PLAYER.pos, c) < 35);
    const gs = []; for (let i = 0; i < 4; i++) { const p = freeSpot(c, 10); const e = X.enemy('bandit', p.x, p.z, { name: 'Geist' }); e.spec.colors.top.set('#e8e4dc'); e.spec.colors.pants.set('#e8e4dc'); e.glow = addEmitter(p.clone().setY(p.y + 1.2), 0x9ad0ff, 4, 6, .5, 'spirit'); gs.push(e); }
    X.cleanups.push(() => { for (const e of gs) if (e.glow) { const i = LIGHTS.emitters.indexOf(e.glow); if (i >= 0) LIGHTS.emitters.splice(i, 1); } });
    await X.talk([['Geist', 'Huuuuh … verlasst den Wald, Sterblicher …'], ['P', 'Geister tragen keine Sandalen aus Umibe.']]); for (const e of gs) e.becomeAware(PLAYER);
    await X.killAll(gs, 'Entlarve die „Geister“', { count: true }); }],
  reward: { money: 120, xp: 160 } });
SIDE.push({ id: 's_child', title: 'Das gestohlene Kind', desc: 'Menschenhändler haben ein Kind aus Umibe entführt.', giver: n => n.settle === 'umibe' && n.job === 'housewife', cond: () => SAVE.story.mainIdx >= 6, offer: '„Mein Sohn … sie haben meinen Sohn!“',
  steps: [async X => { const U = LOC.umibe; let c = null; for (let i = 0; i < 40 && !c; i++) { const a = rand() * TAU; const x = U.x + Math.cos(a) * rr(300, 500), z = U.z + Math.sin(a) * rr(300, 500); if (hAt(x, z) > 2 && hAt(x, z) < 12 && isCoast(x, z)) c = V3(x, hAt(x, z), z); } c = c || freeSpot(V3(U.x + 300, 0, U.z - 200), 50);
    const gs = []; for (let i = 0; i < 4; i++) { const p = freeSpot(c, 8); gs.push(X.enemy(i === 3 ? 'pirate_gun' : 'pirate', p.x, p.z, { post: { x: p.x, z: p.z, yaw: rand() * TAU }, activity: 'warm' })); }
    const k = X.npc({ name: 'Shō', label: 'Kind', sex: 'm', outfit: 'child', child: true, seed: 991, x: c.x, z: c.z }); k.where = { pos: c.clone(), pose: POSES.cower };
    await X.killAll(gs, 'Finde das Lager der Menschenhändler an der Küste', { count: true, pos: c });
    await X.reach(k, 2.5, 'Befreie das Kind'); await X.talk([[k, '*schluchzt* Bringst du mich zu Mama?']]); k.follow = true; },
    async X => { const g = X.giver; await X.reach(g, 4, 'Bring Shō zurück nach Umibe'); await X.talk([[g, 'Shō! Mein Shō!'], [g, 'Ich habe nichts, Herr … nur meine Dankbarkeit. Und dieses Erbstück.']]); addHonor(6, 'Kind gerettet'); }],
  reward: { money: 50, xp: 200, items: { jade: 1 } } });
SIDE.push({ id: 's_letter', title: 'Ein Brief für den Fürsten', desc: 'Genzō hat eine Botschaft für Fürst Hoshino.', giver: n => n.story === 'genzo', cond: () => SAVE.story.flags.castleFreed, offer: '„Würdest du einem alten Mann einen Gefallen tun?“',
  steps: [async X => { const g = CHARS.genzo; await X.talk([[g, 'Bring diesen Brief zum Fürsten. Aoyama bittet um Saatgut für den Frühling – und um Vergebung für die Steuern, die wir dem Mond zahlen mussten.']]); addItem('letter', 1);
    const h = CHARS.hoshino; await X.reach(h, 3, 'Bring den Brief zu Fürst Hoshino in Burg Seiryū'); addItem('letter', -1); await X.talk([[h, 'Aoyama soll Saatgut bekommen. Und keine Steuern für drei Jahre. Sag Genzō, das Haus Hoshino vergisst nicht.']]); addHonor(3); }],
  reward: { money: 150, xp: 120 } });
// -------------------------------------------------------- procedural quests
const QGEN = { offers: new Map() };
function genBounty() { const R = rand; const regs = Object.keys(LOC).filter(k => !SETTLE.includes(k) && k !== 'beach'); const L = LOC[pick(regs)]; const c = freeSpot(V3(L.x + rr(-L.r, L.r) * .6, 0, L.z + rr(-L.r, L.r) * .6), 40);
  const names = ['Hiroshi der Narbige', 'Einauge Gorō', 'Die Schlange von ' + L.name, 'Rotbart Jūbei', 'Kaiken-Kiyo', 'Der Schlächter Masa'];
  const nm = pick(names); const pay = 120 + SAVE.level * 25;
  return { id: 'b_' + Date.now(), title: 'Kopfgeld: ' + nm, desc: nm + ' terrorisiert die Gegend um ' + L.name + '.', proc: true,
    steps: [async X => { X.obj('Finde ' + nm + ' bei ' + L.name, c, { label: 'Kopfgeld' }); await X.until(() => d2(PLAYER.pos, c) < 70); const gs = [X.enemy(pick(['brute', 'samurai', 'nodachi']), c.x, c.z, { name: nm, hpMul: 1.4 })]; for (let i = 0; i < 3; i++) { const p = freeSpot(c, 8); gs.push(X.enemy(pick(['bandit', 'bandit_spear', 'archer']), p.x, p.z)); } gs[0].data.lootMul = 3;
      await X.killAll(gs, 'Erledige ' + nm + ' und seine Bande', { count: true }); }], reward: { money: pay, xp: 150 + SAVE.level * 10 } }; }
function genHunt() { const n = 2 + Math.floor(rand() * 3); const have = invCount('hide'); return { id: 'h_' + Date.now(), title: 'Jagdauftrag: ' + n + ' Felle', desc: 'Ein Händler braucht Felle für den Winter.', proc: true,
  steps: [async X => { X.obj('Jage Tiere und sammle ' + n + ' Felle (Hirsche, Wildschweine, Füchse, Wölfe)'); await X.until(() => { $('mObj').textContent = 'Sammle Felle (' + Math.min(n, invCount('hide') - have) + '/' + n + ')'; return invCount('hide') - have >= n; }); const g = X.giver; await X.reach(g, 3, 'Bring die Felle zu ' + g.name); addItem('hide', -n); }], reward: { money: n * 45, xp: 60 + n * 20 } }; }
function genDelivery(from) { const keys = SETTLE.filter(k => k !== from.settle && SITES.byKey[k] && k !== 'kurotetsu' && k !== 'castle'); const k = pick(keys); const to = ACTORS.find(a => a.kind === 'npc' && a.settle === k && a.alive && !a.story && a.job !== 'guard' && a.job !== 'child'); if (!to) return null;
  return { id: 'd_' + Date.now(), title: 'Lieferung nach ' + LOC[k].name, desc: from.name + ' bittet dich, ein Paket zu ' + to.name + ' zu bringen.', proc: true,
    steps: [async X => { await X.reach(to, 3, 'Bring das Paket zu ' + to.name + ' in ' + LOC[k].name); await X.talk([[to, 'Endlich! Danke, Reisender. ' + from.name + ' denkt also noch an mich.']]); }], reward: { money: 40 + Math.round(Math.hypot(to.pos.x - from.pos.x, to.pos.z - from.pos.z) / 18), xp: 50 } }; }
// ----------------------------------------------------------------- SIDEQ api
const SIDEQ = {
  offerFor(n) {
    if (STORY.side || G.cine || !n.alive) return null;
    for (const q of SIDE) { if (SAVE.side.done.includes(q.id)) continue; if (q.cond && !q.cond()) continue; if (!q.giver(n)) continue; if (ACTORS.some(a => a !== n && a.alive && a.sideGiver === q.id)) continue; return { label: 'Auftrag: ' + q.title + ' – ' + q.offer, accept: () => { n.sideGiver = q.id; startSide(q, n); } }; }
    if (n.story || n.traveller) return null;
    let o = QGEN.offers.get(n.id); if (o && o.day !== SAVE.day) o = null;
    if (!o) { const j = n.job; const q = j === 'guard' || j === 'innkeeper' ? genBounty() : (j === 'woodcutter' || j === 'merchant') && rand() < .5 ? genHunt() : (j === 'merchant' || j === 'housewife' || j === 'fisher') && rand() < .4 ? genDelivery(n) : null; if (!q) return null; o = { q, day: SAVE.day }; QGEN.offers.set(n.id, o); }
    return { label: 'Auftrag: ' + o.q.title, accept: () => { QGEN.offers.delete(n.id); startSide(o.q, n); } };
  },
  rumor(n) {
    const F = SAVE.story.flags; const R = [];
    const op = (SITES.outposts || []).find((o, i) => !SAVE.world.outposts[i]); if (op) R.push('Man sagt, der Eiserne Mond hält einen Posten: „' + op.name + '“. Wer ihn befreit, macht die Straßen sicherer.');
    if (!SAVE.horse) R.push('In jedem Stall kann man Pferde kaufen. Auf den Ōyama-Weiden gibt es die besten.');
    R.push('Weit draußen im tiefen Meer jagen Haie. Ein Fischer aus Shiohama verlor dort sein Bein.', 'Im Schwarzen Wald leben Bären. Wenn einer sich aufrichtet, geh langsam rückwärts.', 'Die heißen Quellen von Yumura heilen alles – außer Liebeskummer.', 'Hört man den Kranichen zu, sagen die Alten, erfährt man, wo es regnen wird.');
    if (F.umibeBurned) R.push('Der Brand im Hafen von Umibe … viele haben alles verloren. Die Preise sind seitdem gestiegen.');
    if (F.karasuSpared) R.push('Ein Mann mit Narben, der früher bei den Krähen war, hilft jetzt Reisenden. Seltsame Zeiten.');
    if (F.karasuKilled) R.push('Seit Karasu tot ist, sind seine Krähen noch wilder geworden. Reist nicht allein.');
    if (SAVE.honor > 40) R.push('Man singt schon Lieder über Euch, wisst Ihr das?'); if (SAVE.honor < -40) R.push('Mütter erschrecken ihre Kinder mit Eurem Namen.');
    return pick(R);
  },
  boardMarkers() { return []; },
};
function startSide(q, giver) { if (STORY.side) { notify('Du hast bereits eine Nebenmission. Brich sie im Tagebuch (J) ab.', 'red'); return; } const m = Object.assign({}, q); runMissionWithGiver(m, giver); }
function runMissionWithGiver(m, giver) { const steps = m.steps.map(fn => async X => { X.giver = giver; return fn(X); }); runMission(Object.assign({}, m, { steps }), 'side', 0); if (m.proc) SAVE.side.proc = { title: m.title }; }
