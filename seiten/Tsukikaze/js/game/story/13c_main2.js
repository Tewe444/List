// =============================================================================
//  13c MAIN STORY II: the harbour, the pirate ship, the Black Lily,
//                     the horse ranch, the old master, the shadow swamp
// =============================================================================
function pierLand(pier) { // land end of a pier (walk from the sea end towards town until dry)
  const U = LOC.umibe; const dx = U.x - pier.x, dz = U.z - pier.z, L = Math.hypot(dx, dz) || 1;
  for (let t = 0; t < 200; t += 2) { const x = pier.x + dx / L * t, z = pier.z + dz / L * t; if (hAt(x, z) > 1.2) return V3(x, hAt(x, z), z); } return V3(U.x, hAt(U.x, U.z), U.z);
}
function deckY(x, z, top = 8) { const f = PHYS.floorAt(x, top, z, 1, 14); return f !== null ? f : hAt(x, z); }
// story NPC -> temporary fighting ally (and back)
function allyClone(X, n, type = 'ally', o = {}) { if (!n) return null; const e = new Enemy(type, n.pos.x, n.pos.z, Object.assign({ name: n.name, y: n.pos.y }, o)); e.spec = n.spec; e.mission = X; X.spawned.push(e); e.team = 'ally'; e.immortal = true; e.spawn(); n.hiddenBy = e; n.despawn(); n.keepHidden = true; X.cleanups.push(() => { if (!n.removed) { n.keepHidden = false; n.hiddenBy = null; if (!e.removed) n.teleport(e.pos.x, e.pos.y, e.pos.z); } }); return e; }
// ------------------------------------------------------------ M7
MAIN.push({ id: 'm07', act: 'Akt II · Die Hafenstadt', title: 'Schatten im Hafen', desc: 'Ein Kurier bringt die Ladeliste der Kurozame ins Lagerhaus.', auto: true, start: () => PLAYER.pos.clone(),
  steps: [
    async X => { const pier = (SITES.piers || [])[0] || LOC.umibe; const meet = pierLand(pier); const y = CHARS.yuki; y.where = { pos: meet.clone(), yaw: Math.atan2(pier.x - meet.x, pier.z - meet.z) }; y.teleport(meet.x + 1, meet.y, meet.z + 1);
      await X.reach(y, 3, 'Triff Yuki am Pier');
      await X.talk([[y, 'Pünktlich. Das gefällt mir.'], [y, 'Siehst du den Mann mit der Laterne? Kurozame-Kurier. Er bringt die Ladeliste zum Lagerhaus.'], [y, 'Folge ihm – aber lass dich nicht sehen. Wenn er dich bemerkt, verschwindet die Liste im Hafenbecken.']]); },
    async X => { const F = SAVE.story.flags; const kura = bOf('umibe', 'kura', 1) || bOf('umibe', 'kura'); STORY.m7kura = kura;
      if (F.karasuSpared) {
        const k = X.npc(Object.assign({ key: 'karasu_n' }, CHAR_DEFS.karasu_n, { x: PLAYER.pos.x + 4, z: PLAYER.pos.z + 3 })); k.where = { pos: PLAYER.pos.clone().add(V3(2.5, 0, 2)) };
        await X.talk([[k, 'Hayate. Ich sagte doch, ich vergesse keine Schulden.'], [k, 'Du brauchst dem Kurier nicht zu folgen. Er geht immer zum roten Lagerhaus am Ostkai. Drei Wachen, Hintertür unverschlossen.'], ['P', 'Warum hilfst du mir?'], [k, 'Weil ein Mann, der verschont wurde, entweder Schuld oder Ehre lernt. Ich versuche es mit Ehre.']]);
        addHonor(2); return;
      }
      const L0 = pierLand((SITES.piers || [])[0] || LOC.umibe); const path = [L0, freeSpot(V3(lerp(L0.x, kura.x, .3) + 15, 0, lerp(L0.z, kura.z, .3)), 10), freeSpot(V3(lerp(L0.x, kura.x, .65) - 15, 0, lerp(L0.z, kura.z, .65)), 10), kura.doorWorld.clone()];
      for (let attempt = 0; ; attempt++) {
        const c = X.npc({ name: 'Kurier', label: 'Kurozame', sex: 'm', outfit: 'fisher', seed: 801, x: path[0].x + 8, z: path[0].z + 6 }); c.talkable = false; c.walkSpeed = 1.35; let wp = 1; c.where = { pos: path[1] }; const lamp = addEmitter(c.pos.clone().setY(c.pos.y + 1.3), 0xffb060, 6, 9, .3, 'lamp'); X.cleanups.push(() => { const i = LIGHTS.emitters.indexOf(lamp); if (i >= 0) LIGHTS.emitters.splice(i, 1); });
        X.obj('Folge dem Kurier unbemerkt (Abstand halten, nicht in sein Blickfeld)', null, { actor: c });
        let seen = 0, lost = 0; let fail = null;
        await X.until(dt => { lamp.pos.copy(c.pos).setY(c.pos.y + 1.3); const d = c.dist(PLAYER); if (d2(c.pos, path[wp]) < 1.5) { if (wp < path.length - 1) { wp++; c.where = { pos: path[wp] }; if (rand() < .5) { c.say(pick(['*pfeift*', 'Verdammter Nebel …', 'Hmm?'])); } } else return true; }
          const ang = Math.abs(angDiff(c.yaw, Math.atan2(PLAYER.pos.x - c.pos.x, PLAYER.pos.z - c.pos.z))); const vis = d < 4 || d < 11 && ang < 1.2 && !(PLAYER.crouch && grassAt(PLAYER.pos.x, PLAYER.pos.z) > .4);
          seen = vis ? seen + dt * (PLAYER.crouch ? .6 : 1.2) : Math.max(0, seen - dt * .5); if (seen > 1.3) { fail = 'Der Kurier hat dich bemerkt!'; return true; }
          lost = d > 48 ? lost + dt : 0; if (lost > 7) { fail = 'Du hast den Kurier aus den Augen verloren.'; return true; }
          $('mObj').textContent = 'Folge dem Kurier unbemerkt' + (seen > .3 ? ' – ⚠ er wird misstrauisch!' : ''); return false; });
        c.destroy(); const i = X.spawned.indexOf(c); if (i >= 0) X.spawned.splice(i, 1);
        if (!fail) break;
        notify(fail, 'red'); await fadeTo(1, .6); PLAYER.teleport(path[0].x - 6, groundHeightFast(path[0].x - 6, path[0].z - 6, path[0].y + 2), path[0].z - 6); await X.wait(.3); await fadeTo(0, .6);
      }
      await X.talk([['', 'Der Kurier verschwindet im roten Lagerhaus am Ostkai.']]); },
    async X => { const kura = STORY.m7kura; kura.keep = true; X.cleanups.push(() => kura.keep = false); loadInterior(kura);
      const guards = []; for (let i = 0; i < 3; i++) { const p = kura.local((i - 1) * kura.w * .25, rr(-kura.d * .25, kura.d * .2)); guards.push(X.enemy(i === 2 ? 'pirate_gun' : 'pirate', p.x, p.z, { y: p.y, group: 'kura', post: { x: p.x, z: p.z, yaw: rand() * TAU }, activity: i === 0 ? 'sit' : 'stand' })); }
      await X.goto(kura.doorWorld, 2.2, 'Schleich dich ins Lagerhaus');
      await X.killAll(guards, 'Schalte die Wachen im Lagerhaus aus', { count: true });
      const desk = kura.local(0, -kura.d * .3); await X.interact(desk, 'Ladeliste lesen', 'Durchsuche das Lagerhaus nach der Ladeliste', 2.2);
      addItem('letter', 1);
      await X.talk([['P', '„Fracht für den Herrn des Mondes: Sterneneisen, 40 Barren. Drei Mädchen aus Aoyama. Auslaufen: beim ersten Licht.“'], ['P', 'Und darunter … ein Siegel. Ein Halbmond. Kurogane selbst.']]);
      if (SAVE.story.flags.karasuKilled) {
        await X.goto(kura.doorWorld, 2, 'Verlass das Lagerhaus');
        const amb = []; for (let i = 0; i < 4; i++) { const p = freeSpot(kura.doorWorld, 9); amb.push(X.enemy(i === 3 ? 'archer' : 'bandit', p.x, p.z, { group: 'revenge' })); }
        amb[0].say('Für Karasu! Krähen, hackt ihm die Augen aus!'); for (const e of amb) e.becomeAware(PLAYER);
        await X.killAll(amb, 'Die letzten Krähen wollen Rache!', { count: true });
      } },
  ], reward: { xp: 180, money: 80 } });
// ------------------------------------------------------------ M8
MAIN.push({ id: 'm08', act: 'Akt II · Die Hafenstadt', title: 'Die Kurozame', desc: 'Das schwarze Schiff läuft im Morgengrauen aus. Hana ist an Bord.', auto: true, start: () => PLAYER.pos.clone(),
  steps: [
    async X => { const s = SITES.ships.find(q => q.name === 'Kurozame'); STORY.kz = s; if (G.hour > 4 && G.hour < 20) { G.hour = 2.5; updateTimeOfDay(1); refreshEnv(); }
      const climb = shipWorld(s, s.W / 2 + 1.4, .2, 0); X.obj('Erreiche die Kurozame – schwimm hinüber', climb);
      hint('Schwimmen: Sprinten (' + INPUT.glyph('sprint') + ') ist schneller, kostet aber Ausdauer. Bleib nah an der Küste – im tiefen Wasser jagen Haie.');
      await X.interact(climb, 'An Bord klettern', 'Klettere an Bord der Kurozame', 4);
      const deck = shipWorld(s, -s.W * .25, 0, -s.L * .38); deck.y = deckY(deck.x, deck.z); const P = PLAYER; P.swimming = false; if (P.ch) P.ch.cc.enableSnapToGround(.5); await X.fadeTo(deck, s.rot);
      STORY.m8pirates = []; for (let i = 0; i < 6; i++) { const p = shipWorld(s, rr(-s.W * .3, s.W * .3), 0, rr(-s.L * .2, s.L * .1)); p.y = deckY(p.x, p.z); STORY.m8pirates.push(X.enemy(i === 4 || i === 5 ? 'pirate_gun' : 'pirate', p.x, p.z, { y: p.y, group: 'deck', post: { x: p.x, z: p.z, yaw: rand() * TAU } })); }
      const gp2 = shipWorld(s, 0, 0, s.L * .05); gp2.y = deckY(gp2.x, gp2.z); STORY.m8gonzo = X.enemy('gonzo', gp2.x, gp2.z, { y: gp2.y, group: 'deck', post: { x: gp2.x, z: gp2.z, yaw: s.rot + Math.PI } });
      hint('Leise ausschalten oder offen kämpfen – deine Wahl. Gonzō, der Kapitän, ist kein leichter Gegner.'); },
    async X => { const g = STORY.m8gonzo; const done = bossDefeat(g, .01); g.immortal = false;
      X.bossBar(g); await X.killAll([...STORY.m8pirates, g], 'Übernimm das Deck der Kurozame', { count: true }); },
    async X => { const s = STORY.kz; const hatch = shipWorld(s, 0, 0, -s.L * .05); hatch.y = deckY(hatch.x, hatch.z); await X.interact(hatch, 'In den Laderaum steigen', 'Steig in den Laderaum hinab', 2.6);
      const hold = shipWorld(s, 0, .3, -s.L * .3); hold.y = deckY(hold.x, hold.z, s.H - .5); await X.fadeTo(hold, s.rot + Math.PI);
      const lamp = addEmitter(hold.clone().setY(hold.y + 2), 0xffa050, 9, 10, .25, 'lamp'); X.cleanups.push(() => { const i = LIGHTS.emitters.indexOf(lamp); if (i >= 0) LIGHTS.emitters.splice(i, 1); });
      const hp = shipWorld(s, .8, 0, -s.L * .42); hp.y = hold.y; const h = X.npc(Object.assign({ key: 'hana' }, CHAR_DEFS.hana, { x: hp.x, z: hp.z, y: hp.y })); h.where = { pos: hp, pose: POSES.cower }; STORY.m8hana = h;
      await X.reach(h, 2.4, 'Finde Hana');
      await X.talk([[h, '…Wer ist da? Bleib weg!'], ['P', 'Hana. Ich bin es.'], [h, SAVE.name + '?! Aber … du bist tot! Alle haben gesagt …'], ['P', 'Das Meer hat mich zurückgeschickt. Um dich zu holen.'], [h, '*weint* Ich wusste es … ich wusste, du kommst.'], [h, 'Hier unten sind Fässer voller Schießpulver. Und das Sterneneisen für Kurotetsu.']]); },
    async X => { const s = STORY.kz;
      const c = await X.choice('Was geschieht mit der Kurozame?', [{ t: 'Das Lampenöl im Laderaum entzünden – das Schiff soll brennen', d: 'Die Flotte des Mondes wird geschwächt. Doch das Feuer kann auf den Hafen übergreifen.', tag: 'Zerstörung' }, { t: 'Leise sabotieren: Ruder zerschlagen, Rumpf anbohren', d: 'Niemand in Umibe kommt zu Schaden. Doch die Piraten werden sich erholen.', tag: 'honor' }]);
      const F = SAVE.story.flags;
      if (c === 0) { F.fleetBurned = true; F.umibeBurned = true; addHonor(-2);
        await X.fadeTo(pierLand((SITES.piers || [])[0] || LOC.umibe), s.rot);
        STORY.m8hana.teleport(PLAYER.pos.x + 1.5, PLAYER.pos.y, PLAYER.pos.z + 1); STORY.m8hana.where = { pos: PLAYER.pos.clone().add(V3(1.5, 0, 1)) };
        for (let i = 0; i < 8; i++) { const p = shipWorld(s, rr(-s.W * .3, s.W * .3), s.H + .3, rr(-s.L * .4, s.L * .4)); setTimeout(() => fireAt(p, 70), i * 250); }
        await X.cine([{ from: () => PLAYER.pos.clone().add(V3(0, 3, 0)), look: V3(s.x, 6, s.z), dur: 2.5, fov: 40, after: () => { detonate(V3(s.x, s.H + 1, s.z)); for (let k = 0; k < 4; k++) setTimeout(() => detonate(shipWorld(s, rr(-2, 2), s.H + 1, rr(-s.L * .4, s.L * .4))), 300 + k * 400); shake(1); } }, { from: () => PLAYER.pos.clone().add(V3(-4, 4, -4)), look: V3(s.x, 8, s.z), dur: 6, fov: 50, shake: .5, sub: [['', 'Die Kurozame zerbirst in einem Feuerball. Funken regnen auf den Hafen.'], [STORY.m8hana.name, 'Die Lagerhäuser … sie brennen!']] }]);
        for (let i = 0; i < 6; i++) { const p = freeSpot(pierLand((SITES.piers || [])[0] || LOC.umibe), 25); fireAt(p, 40); }
        notify('Die Flotte des Mondes ist geschwächt. Doch Teile des Hafens brannten nieder.', 'red');
      } else { F.sabotage = true; addHonor(5, 'Umibe verschont');
        const r1 = shipWorld(s, -1.5, 0, -s.L * .4); r1.y = deckY(r1.x, r1.z, s.H - .5); const r2 = shipWorld(s, 1.5, 0, -s.L * .15); r2.y = r1.y;
        await X.interact(r1, 'Rumpf anbohren', 'Bohre den Rumpf an', 2); SFX.chop(); await X.interact(r2, 'Ruderseile durchtrennen', 'Durchtrenne die Ruderseile', 2); SFX.chop();
        await X.fadeTo(pierLand((SITES.piers || [])[0] || LOC.umibe), s.rot); STORY.m8hana.teleport(PLAYER.pos.x + 1.5, PLAYER.pos.y, PLAYER.pos.z + 1); STORY.m8hana.where = { pos: PLAYER.pos.clone().add(V3(1.5, 0, 1)) };
        await X.cine([{ from: () => PLAYER.pos.clone().add(V3(0, 3, 0)), look: V3(s.x, 5, s.z), dur: 6, fov: 45, sub: [['', 'Im ersten Licht legt die Kurozame ab – und treibt manövrierunfähig auf die Riffe zu.'], ['', 'Niemand in Umibe wird je erfahren, wer es war.']] }]);
      }
      G.hour = 5.6; await X.talk([[STORY.m8hana, 'Bring mich nach Hause, Bruder. Ich will Mutter sehen.'], ['P', 'Ein Fischer bringt dich nach Aoyama. Ich habe hier noch etwas zu erledigen.'], [STORY.m8hana, 'Komm zurück. Versprich es.']]);
      F.hanaFree = true; updateStoryWorld(); },
  ], reward: { xp: 320, money: 150, items: { tea: 2 } } });
// ------------------------------------------------------------ M9
MAIN.push({ id: 'm09', act: 'Akt II · Die Hafenstadt', title: 'Die Schwarze Lilie', desc: 'Yuki wird gejagt – von einer Frau, die sie einmal Schwester nannte.', start: () => CHARS.yuki ? CHARS.yuki.pos.clone() : V3(LOC.umibe.x, 0, LOC.umibe.z), startR: 3, hint: 'Sprich mit Yuki in der Izakaya von Umibe.',
  steps: [
    async X => { const y = CHARS.yuki;
      await X.talk([[y, 'Du hast deine Schwester. Gut. Jetzt brauche ich etwas von dir.'], [y, 'Kurogane hat jemanden auf mich angesetzt: Kuroyuri – die Schwarze Lilie. Seine beste Klinge.'], [y, 'Wir wuchsen im selben Schattenclan auf. Sie war wie eine Schwester. Heute will sie meinen Kopf.'], [y, 'Sie versteckt sich im verlassenen Tempel der Lilie, nördlich von hier. Komm mit mir – oder ich gehe allein.']]);
      SAVE.story.flags.yukiFollow = true; y.follow = true;
      await X.goto(V3(LOC.lilytemple.x, 0, LOC.lilytemple.z), 45, 'Reise mit Yuki zum Tempel der Lilie'); },
    async X => { const L = LOC.lilytemple; if (G.hour > 6 && G.hour < 17) { G.hour = 18.6; updateTimeOfDay(1); refreshEnv(); }
      const yA = allyClone(X, CHARS.yuki, 'ally', { name: 'Yuki' }); yA.setWeapon('wakizashi');
      await X.cine([{ orbit: { c: V3(L.x, hAt(L.x, L.z) + 3, L.z), a0: 0, a1: .7, r0: 45, r1: 35, h0: 14, h1: 8 }, dur: 6, fov: 42, sub: [['Yuki', 'Zu still. Kein Vogel, keine Zikade.'], ['Yuki', 'Sie wissen, dass wir hier sind.']] }]);
      const ninjas = []; for (let i = 0; i < 5; i++) { const p = freeSpot(V3(L.x + Math.cos(i) * 14, 0, L.z + Math.sin(i) * 14), 4); ninjas.push(X.enemy('ninja', p.x, p.z, { group: 'lily' })); }
      for (const e of ninjas) e.becomeAware(PLAYER);
      await X.killAll(ninjas, 'Überlebe den Hinterhalt der Schattenkrieger', { count: true }); },
    async X => { const t = SITES.lily; await X.goto(t.doorWorld, 3, 'Betritt den Tempel'); t.keep = true; X.cleanups.push(() => t.keep = false);
      const p = t.local(0, -t.d * .2); const k = X.enemy('kuroyuri', p.x, p.z, { y: p.y, name: 'Kuroyuri' }); const fin = bossDefeat(k, .1);
      await X.cine([{ from: () => k.pos.clone().add(V3(3.5, 1.7, 3.5)), look: headOf(k, 1.5), dur: 5, fov: 36, indoor: true, sub: [['Kuroyuri', 'Yuki. Du hast dir einen Hund gesucht, der für dich bellt.'], ['Kuroyuri', 'Und du, Hayate … man sagte mir, du seist ertrunken. Ich korrigiere das gern.']] }]);
      k.becomeAware(PLAYER); X.bossBar(k); await X.until(fin); freeze([k]); k.cinePose = POSES.kneel;
      for (const e of ACTORS) if (e.kind === 'enemy' && e.alive && e.group === 'lily') e.mode = 'flee';
      const y = CHARS.yuki.hiddenBy || CHARS.yuki;
      await X.talk([[k, '*hustet Blut* Nun? Bring es zu Ende, Yuki. Wie im Clan gelehrt.'], [y, '…Wir haben uns geschworen, nie gegeneinander zu kämpfen.'], [k, 'Schwüre altern schlecht, Schwester.']]);
      const c = await X.choice('Kuroyuris Schicksal liegt in deiner Hand.', [{ t: 'Verschone sie', d: 'Vielleicht kann auch eine Lilie neu erblühen.', tag: 'honor' }, { t: 'Töte sie', d: 'Sie wird nie aufhören, Yuki zu jagen.', tag: 'shadow' }]);
      const F = SAVE.story.flags;
      if (c === 0) { F.kuroyuriSpared = true; addHonor(6, 'Kuroyuri verschont'); await X.talk([[k, 'Gnade … von einem Samurai. Wie lächerlich.'], [k, '…Kurogane hält den Fürsten im Kerker von Seiryū. Ich kenne die Wachwechsel. Wenn du die Burg stürmst, werde ich da sein.'], [y, 'Danke, ' + SAVE.name + '. Ich hätte es nicht gekonnt – in keine Richtung.']]); }
      else { F.kuroyuriKilled = true; addHonor(-4, 'Kuroyuri getötet'); k.immortal = false; startAttack(PLAYER, 'thrust'); await X.wait(.4); killActor(k, PLAYER, { dir: V3(Math.sin(PLAYER.yaw), 0, Math.cos(PLAYER.yaw)) }); await X.wait(1.5); await X.talk([[y, '…'], [y, 'Es musste sein. Ich weiß. Lass mich einen Moment allein.']]); F.yukiSad = true; }
      F.yukiFollow = false; },
  ], reward: { xp: 400, money: 200, items: { smoke: 3, kunai: 8 } } });
// ------------------------------------------------------------ M10
MAIN.push({ id: 'm10', act: 'Akt II · Die Hafenstadt', title: 'Die Weiden von Ōyama', desc: 'Kiyo, die Pferdezüchterin, braucht Hilfe – und hat ein Pferd, das schneller ist als der Wind.', start: () => CHARS.kiyo ? CHARS.kiyo.pos.clone() : V3(LOC.ranch.x, 0, LOC.ranch.z), startR: 4, hint: 'Reite zu den Ōyama-Weiden im Osten der Hochebene und sprich mit Kiyo.',
  steps: [
    async X => { const k = CHARS.kiyo;
      await X.talk([[k, 'Ein Samurai? Hier oben? Dann bist du entweder verirrt oder verzweifelt.'], ['P', 'Ich brauche Pferde. Für einen Krieg.'], [k, 'Hah! Die Plünderer des Mondes haben mir schon die besten gestohlen. Drei Stuten. Sie halten sie in einem Lager östlich der Weiden.'], [k, 'Bring sie zurück – und ich zeige dir ein Pferd, wie du noch keines gesehen hast.']]);
      if (!SAVE.horse) { const sb = bOf('ranch', 'stable'); const p = freeSpot(sb ? sb.doorWorld : PLAYER.pos, 5); const h = X.animal('horse', p.x, p.z, { tame: true, saddled: true, name: 'Leihpferd' }); h.rideable = true; h.tame = true; h.huntable = false; h.immortal = true; h.keepAfter = false; await X.talk([[k, 'Hier, nimm Momo. Sie ist brav. Aufsitzen mit ' + INPUT.glyph('interact') + ', galoppieren mit ' + INPUT.glyph('sprint') + '.']]); }
      const R = LOC.ranch; STORY.m10camp = freeSpot(V3(R.x + 240, 0, R.z + 160), 40);
      await X.goto(STORY.m10camp, 45, 'Reite zum Lager der Pferdediebe'); },
    async X => { const c = STORY.m10camp; const list = []; for (let i = 0; i < 5; i++) { const p = freeSpot(c, 10); list.push(X.enemy(i === 4 ? 'moon_archer' : 'raider', p.x, p.z, { group: 'raiders', post: { x: p.x, z: p.z, yaw: rand() * TAU }, activity: i % 2 ? 'warm' : 'stand' })); }
      const hs = []; for (let i = 0; i < 3; i++) { const p = freeSpot(c, 6); hs.push(X.animal('horse', p.x, p.z, { tether: 1.2, variant: [0, 4, 5][i] })); } STORY.m10horses = hs;
      await X.killAll(list, 'Vertreibe die Plünderer', { count: true }); },
    async X => { const hs = STORY.m10horses; const R = LOC.ranch; const cor = (SITES.corrals || [])[0] || R; const goal = V3(cor.x, 0, cor.z);
      for (const h of hs) { h.tether = 0; h.horseKey = 'lead'; h.H = { speed: 11 }; h.mode = 'call'; h.callTarget = PLAYER; h.modeT = 999; }
      X.obj('Führe die drei Stuten zurück zur Weide', goal);
      await X.until(() => { for (const h of hs) if (h.mode !== 'call' && h.dist(PLAYER) > 7) { h.mode = 'call'; h.callTarget = PLAYER; h.modeT = 999; } return d2(PLAYER.pos, goal) < 25 && hs.every(h => d2(h.pos, goal) < 40); });
      for (const h of hs) { h.horseKey = null; h.mode = 'idle'; h.anchor.copy(goal); h.range = 15; h.persist = true; h.keepAfter = true; } },
    async X => { const k = CHARS.kiyo; const R = LOC.ranch;
      await X.talk([[k, 'Meine Mädchen! Du hast sie wirklich zurückgebracht.'], [k, 'Ein Versprechen ist ein Versprechen. Aber zuerst will ich sehen, ob du reiten kannst. Ein Rennen um die Weiden!']]);
      const cps = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cps.push(freeSpot(V3(R.x + Math.cos(a) * 150, 0, R.z + Math.sin(a) * 120), 20)); } cps.push(freeSpot(k.pos, 4));
      for (let attempt = 0; attempt < 99; attempt++) {
        X.obj('Steig auf dein Pferd für das Rennen', k.pos); await X.until(() => PLAYER.mount);
        let t = 95, i = 0; const beacon = addEmitter(cps[0].clone().setY(cps[0].y + 3), 0xffd070, 30, 20, .1, 'beacon'); X.cleanups.push(() => { const j = LIGHTS.emitters.indexOf(beacon); if (j >= 0) LIGHTS.emitters.splice(j, 1); });
        X.obj('Rennen! Reite durch alle Wegpunkte', cps[0]); SFX.bell();
        const ok = await X.until(dt => { t -= dt; if (d2(PLAYER.pos, cps[i]) < 12) { i++; SFX.objective(); if (i >= cps.length) return 'win'; beacon.pos.copy(cps[i]).setY(cps[i].y + 3); X.marker.pos = cps[i]; } FX.spark.emit(cps[i].x + rr(-1, 1), cps[i].y + rr(0, 6), cps[i].z + rr(-1, 1), 0, 2, 0, 1, .4, 1, .8, .3, 1); $('mObj').textContent = 'Wegpunkt ' + (i + 1) + '/' + cps.length + ' · ' + Math.ceil(t) + ' s'; return t <= 0 ? 'lose' : false; });
        const j = LIGHTS.emitters.indexOf(beacon); if (j >= 0) LIGHTS.emitters.splice(j, 1);
        if (ok === 'win') { SAVE.story.flags.raceWon = true; break; }
        const r = await X.choice('Zu langsam! Noch einmal?', [{ t: 'Noch einmal versuchen' }, { t: 'Aufgeben' }]); if (r === 1) break;
      }
      await X.talk([[k, SAVE.story.flags.raceWon ? 'Du reitest wie der Sturm selbst! Wie dein Vater.' : 'Kein Rennreiter – aber du hast ein gutes Herz für Pferde.'], [k, 'Das hier ist Kaze. Kriegsross aus der Linie der Kiso. Er hat nie jemanden auf seinem Rücken geduldet … bis heute, hoffe ich.'], [k, 'Rufe ihn mit ' + INPUT.glyph('horse') + ', wo immer du bist. Er wird kommen.']]);
      if (!SAVE.horses.includes('kaze')) SAVE.horses.push('kaze'); chooseHorse('kaze'); const p = freeSpot(k.pos, 6); spawnOwnedHorse('kaze', p.x, p.z);
      showBanner('Kaze gehört jetzt dir', 'Das schnellste Pferd der Insel'); },
  ], reward: { xp: 300, money: 250 } });
// ------------------------------------------------------------ M11
MAIN.push({ id: 'm11', act: 'Akt II · Die Hafenstadt', title: 'Der alte Meister', desc: 'In den heißen Quellen von Yumura badet ein Mann, der einst Kurogane besiegte.', start: () => CHARS.isamu ? CHARS.isamu.pos.clone() : V3(LOC.yumura.x, 0, LOC.yumura.z), startR: 5, hint: 'Suche den alten Schwertmeister Isamu in den heißen Quellen von Yumura.',
  steps: [
    async X => { const m = CHARS.isamu;
      await X.talk([[m, 'Wer stört mein Bad? …Ah. Takamoris Welpe.'], ['P', 'Ihr kanntet meinen Vater?'], [m, 'Ich habe ihn unterrichtet. Und vor dreißig Jahren einen jungen Hitzkopf vom Festland: Kurogane.'], [m, 'Er war mein bester Schüler. Und mein größter Fehler.'], [m, 'Du willst ihn schlagen? Dann zeig mir, was du kannst. Trockne dich ab – ich meine, ich trockne mich ab.']]);
      const p = freeSpot(V3(LOC.yumura.x + 20, 0, LOC.yumura.z + 10), 10); m.teleport(p.x, p.y, p.z);
      const s = allyClone(X, m, 'isamu_spar', { name: 'Meister Isamu' }); s.team = 'moon'; s.battle = false; s.atkSpeed = .5; s.data.dmgMul = .35; s.mode = 'cine'; STORY.spar = s;
      PLAYER.immortal = true; X.cleanups.push(() => { PLAYER.immortal = false; });
      await X.goto(p, 6, 'Folge Meister Isamu auf den Übungsplatz'); },
    async X => { const s = STORY.spar; const p0 = SAVE.stats.parries || 0;
      await X.talk([[s, 'Erste Lektion: Parieren. Block erst, wenn meine Klinge dich fast berührt. Nicht früher. Drei Mal.']]);
      s.mode = 'combat'; s.aware = true; s.foe = PLAYER; X.obj('Pariere drei Angriffe (blocken im letzten Moment)');
      await X.until(() => { const n = (SAVE.stats.parries || 0) - p0; $('mObj').textContent = 'Pariere drei Angriffe (' + Math.min(3, n) + '/3)'; if (PLAYER.hp < PLAYER.maxHp * .3) PLAYER.hp = PLAYER.maxHp * .6; return n >= 3; });
      freeze([s]); await X.talk([[s, 'Gut. Dein Vater brauchte zwölf Versuche.']]); },
    async X => { const s = STORY.spar; s.T = Object.assign({}, s.T, { block: .9, parry: 0 }); s.atkSpeed = .4;
      await X.talk([[s, 'Zweite Lektion: Eine Deckung ist eine Tür. Ein Tritt (' + INPUT.glyph('kick') + ') oder ein schwerer Hieb (' + INPUT.glyph('heavy') + ') öffnet sie.']]);
      unfreeze([s]); X.obj('Durchbrich Isamus Deckung'); await X.until(() => s.state === 'guardbreak'); freeze([s]); await X.talk([[s, 'Hm! Nicht schlecht.']]); },
    async X => { const s = STORY.spar; s.T = Object.assign({}, ETYPES.isamu_spar); s.atkSpeed = .62; s.hp = s.maxHp;
      await X.talk([[s, 'Letzte Lektion. Kein Unterricht mehr. Kämpfe, als stünde Kurogane vor dir.']]); unfreeze([s]); X.bossBar(s);
      await X.until(() => s.hp <= s.maxHp * .15 || (PLAYER.hp <= 1.5)); freeze([s]);
      if (PLAYER.hp <= 1.5) { PLAYER.hp = PLAYER.maxHp; await X.talk([[s, 'Tot. Wenn das hier echt gewesen wäre. Steh auf. Noch einmal.']]); s.hp = s.maxHp; unfreeze([s]); await X.until(() => s.hp <= s.maxHp * .15); freeze([s]); }
      PLAYER.hp = PLAYER.maxHp;
      await X.talk([[s, '*lacht* Genug, genug! Meine alten Knochen.'], [s, 'Du kämpfst wie dein Vater – mit dem Herzen zuerst. Das ist deine Stärke. Und deine Schwäche.'], [s, 'Kurogane kämpft mit nichts als Hass. Hass ermüdet nicht. Aber er sieht nicht nach links und rechts.'], [s, 'Komm jederzeit zurück. Ich lehre dich, was ich weiß.']]);
      SAVE.story.flags.isamuTrained = true; },
  ], reward: { xp: 350, skill: 2 } });
// ------------------------------------------------------------ M12
MAIN.push({ id: 'm12', act: 'Akt III · Der Eiserne Mond', title: 'Kagenuma', desc: 'Im Schattensumpf heulen nachts die Wölfe – und ein alter Freund wartet.', start: () => V3(LOC.ashihara.x, 0, LOC.ashihara.z), startR: 60, hint: 'Reise in den Schattensumpf Kagenuma, zum Pfahldorf Ashihara im Westen.',
  steps: [
    async X => { const k = CHARS.kayo; await X.reach(k, 3, 'Sprich mit Mutter Kayo, der Ältesten von Ashihara');
      await X.talk([[k, 'Ein Fremder mit einem Schwert. Bist du gekommen, um zu nehmen oder um zu geben?'], ['P', 'Um zu helfen.'], [k, 'Dann bleib bis zur Nacht. Jede Nacht kommen die Wölfe – und mit ihnen Jinzō, der Wolfsmann. Er dient dem Rōnin, der jetzt diesen Sumpf beherrscht.'], ['P', 'Wie heißt dieser Rōnin?'], [k, 'Takeshi. Ein Mann mit einer schwarzen Klinge und einem toten Blick.'], ['P', '…Takeshi. Der Schüler meines Vaters.']]);
      const c = await X.choice('Die Nacht abwarten?', [{ t: 'Ja – bis zur Nacht warten', d: 'Bereite dich auf die Verteidigung vor.' }, { t: 'Später zurückkommen' }]);
      if (c === 0) { await fadeTo(1, 1); G.hour = 21.5; updateTimeOfDay(1); refreshEnv(); setWeather('mist', true); await X.wait(.4); await fadeTo(0, 1); }
      else { X.obj('Kehre nachts nach Ashihara zurück (nach Einbruch der Nacht)', V3(LOC.ashihara.x, 0, LOC.ashihara.z)); await X.until(() => (G.hour > 20 || G.hour < 4) && d2(PLAYER.pos, LOC.ashihara) < 60); } },
    async X => { const A = LOC.ashihara; const from = V3(A.x - 60, 0, A.z - 40);
      const w1 = []; for (let i = 0; i < 5; i++) { const p = freeSpot(from, 12); const w = X.animal('wolf', p.x, p.z, { herd: 'jinzoPack' }); w.huntTarget = PLAYER; w.attack(PLAYER, 60); w.huntable = true; w1.push(w); }
      SFX.animal('wolf', 'howl'); await X.killAll(w1, 'Verteidige Ashihara – Welle 1: Wölfe', { count: true });
      const w2 = []; for (let i = 0; i < 4; i++) { const p = freeSpot(from, 12); const e = X.enemy('raider', p.x, p.z, { group: 'swamp' }); e.becomeAware(PLAYER); w2.push(e); }
      for (let i = 0; i < 3; i++) { const p = freeSpot(from, 12); const w = X.animal('wolf', p.x, p.z, { herd: 'jinzoPack' }); w.huntTarget = PLAYER; w.attack(PLAYER, 60); w2.push(w); }
      await X.killAll(w2, 'Welle 2: Plünderer und Wölfe', { count: true });
      const p = freeSpot(from, 6); const j = X.enemy('jinzo', p.x, p.z, { name: 'Jinzō der Wolf' }); X.bossBar(j);
      await X.cine([{ from: () => j.pos.clone().add(V3(4, 2, 4)), look: headOf(j), dur: 4.5, fov: 38, sub: [['Jinzō', 'Du tötest meine Kinder? Dann reiße ich dir das Herz heraus und füttere sie damit!']] }]);
      j.becomeAware(PLAYER); await X.killAll([j], 'Besiege Jinzō den Wolf');
      addHonor(3, 'Ashihara verteidigt'); },
    async X => { const S = LOC.swamp; const sp = freeSpot(V3(S.x - 120, 0, S.z - 80), 30); STORY.m12spot = sp;
      const fire = addEmitter(sp.clone().setY(sp.y + .6), 0xff8030, 10, 12, .4, 'fire'); X.cleanups.push(() => { const i = LIGHTS.emitters.indexOf(fire); if (i >= 0) LIGHTS.emitters.splice(i, 1); });
      const t = X.npc(Object.assign({ key: 'takeshi_n' }, CHAR_DEFS.takeshi_n, { x: sp.x + 2, z: sp.z })); t.where = { pos: sp.clone().add(V3(2, 0, 0)), pose: POSES.arms }; t.talkable = false; STORY.m12t = t;
      X.cleanups.push(() => {});
      await X.reach(t, 6, 'Finde Takeshi im Herzen des Sumpfes');
      await X.cine([{ from: () => t.pos.clone().add(V3(-4, 1.8, 3)), look: headOf(t), dur: 4, fov: 36, sub: [['Takeshi', 'Ich wusste, dass du kommst. Takamori hat dich gut erzogen.']] }]);
      await X.talk([['P', 'Warum dienst du dem Mond, Takeshi? Du warst wie ein Bruder für mich.'], [t, 'Weil Hoshino schwach war. Weil ich zusah, wie sein Zögern Hunderte das Leben kostete.'], [t, 'In jener Nacht vor Kurotetsu … öffnete ich die Flanke. Ich gab Kurogane das Signal.'], ['P', 'Du … warst der Verräter?'], [t, 'Ich dachte, ein schneller Sieg rettet Leben. Stattdessen sah ich deinen Vater fallen. Und dich in die Tiefe stürzen.'], [t, 'Seitdem schlafe ich nicht mehr. Also – tu, was du tun musst.']]);
      const c = await X.choice('Takeshi steht vor dir, die Hand am Schwert.', [{ t: 'Vergib ihm', d: '„Kämpfe an meiner Seite. Mach es wieder gut.“', tag: 'honor' }, { t: 'Duell auf Leben und Tod', d: 'Verrat wird mit Blut bezahlt.', tag: 'shadow' }]);
      const F = SAVE.story.flags;
      if (c === 0) { F.takeshiForgiven = true; addHonor(8, 'Takeshi vergeben'); await X.talk([[t, '…Vergebung. Das ist schwerer zu tragen als jedes Schwert.'], [t, 'Meine Rōnin gehören dir. Wenn du gegen Kurotetsu ziehst, werden wir in der ersten Reihe stehen.'], [t, 'Und noch etwas: Dein Vater … er lebt. Kurogane hält ihn in der Sterneneisen-Mine gefangen. Er zwingt ihn, Klingen zu schmieden.'], ['P', 'Er lebt?!']]); t.keepAfter = false; }
      else { const p = t.pos.clone(); const yaw = t.yaw; t.destroy(); const i = X.spawned.indexOf(t); if (i >= 0) X.spawned.splice(i, 1); const d = X.enemy('takeshi', p.x, p.z, { name: 'Takeshi', yaw }); X.bossBar(d); d.becomeAware(PLAYER);
        await X.killAll([d], 'Duell gegen Takeshi'); F.takeshiDead = true; addHonor(-2); await X.wait(1);
        await X.talk([['', 'Im Sterben drückt Takeshi dir etwas in die Hand: einen Zettel mit dem Siegel der Mine.'], ['P', '„Takamori – Schmiede, Ebene drei.“ …Vater lebt?!']]);
        if (!SAVE.inv.weapons.includes('kurokiri')) { SAVE.inv.weapons.push('kurokiri'); notify('Erhalten: Kurokiri (Nodachi)', 'blue'); } }
      F.knowFather = true; },
  ], reward: { xp: 450, money: 220 } });
