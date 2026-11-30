// =============================================================================
//  18b missions on and under the sea (Act IV main missions + side missions)
// =============================================================================
const pierPos = () => { const p = SEA.pier || LOC.shiohama; return V3(p.x, hAt(p.x, p.z), p.z); };
const fishTotal = () => SAVE.stats.fish || 0;
// ------------------------------------------------------------------ main: Act IV
MAIN.push({ id: 'm19', act: 'Akt IV · Das Meer', title: 'Der Ruf der Tiefe', desc: 'Die Kurozame-Piraten versenkten ihr Flaggschiff lieber, als es dem Fürsten zu überlassen. Darin: eine Seekarte.', start: () => pierPos(), startR: 8, hint: 'Sōbei wartet am Steg von Shiohama.',
  steps: [
    async X => { const s = CHARS.sobei; if (s) { s.where = { pos: pierPos().add(V3(1.5, 0, 0)) }; }
      await X.talk([[s, 'Ah, da bist du. Hör zu: Die Fischer reden von Lichtern draußen auf dem Meer. Schmuggler.'], [s, 'Gonzōs Flaggschiff liegt drüben auf dem Riff. Darin war seine Seekarte – mit dem Versteck, wo sie Sterneneisen verladen.'], [s, 'Ohne Boot kommst du da nicht hin. Und fahr nicht zu weit hinaus. Was da draußen lebt, kennt keine Gnade.']]);
      if (!SAVE.boat) { X.obj('Besorge dir ein Boot beim Bootsbauer am Steg (kaufen oder bauen)', SEA.yard); await X.until(() => !!SAVE.boat); }
      X.checkpoint(); },
    async X => { const w = SEA.wrecks[0]; const p = V3(w.x, 0, w.z);
      await X.goto(p, 14, 'Fahr zum Wrack der Kurozame (Boot oder schwimmend)');
      X.obj('Tauche zum Wrack hinab (Shift halten) und such die Seekarte', V3(w.x, w.y, w.z));
      await X.until(() => PLAYER.swimming && PLAYER.dive > 2.5 && Math.hypot(PLAYER.pos.x - w.x, PLAYER.pos.z - w.z) < 6);
      await X.interact(V3(w.x, w.y + 1, w.z), 'Seekarte aus der Kapitänskiste nehmen', 'Nimm die Seekarte an dich', 6); addItem('scroll', 1); notify('Gefunden: Gonzōs Seekarte', 'blue');
      bubbles(PLAYER.pos); },
    async X => { const s = CHARS.sobei; await X.goto(pierPos(), 6, 'Bring die Seekarte zu Sōbei');
      await X.talk([[s, 'Zeig her … Hier. Die Bucht hinter den Felsen im Westen. Da laden sie bei Neumond.'], ['P', 'Dann ist heute Nacht Neumond.'], [s, 'Natürlich ist er das. Die Götter haben Sinn für Theater.']]); G.hour = 22.5; },
    async X => { const c = cliffSpot(V3(-HALF * .6, 0, -200)); const cove = c.edge.clone().addScaledVector(c.sea, -10); cove.y = hAt(cove.x, cove.z);
      await X.goto(cove, 14, 'Schleich zur Schmugglerbucht im Westen');
      const list = []; for (let i = 0; i < 6; i++) { const p = freeSpot(cove, 10); list.push(X.enemy(i < 4 ? 'pirate' : 'pirate_gun', p.x, p.z, { group: 'smug', mode: 'idle', post: { x: p.x, z: p.z } })); }
      await X.killAll(list, 'Halte die Schmuggler auf');
      addHonor(5, 'Den Schmuggel beendet'); SAVE.money += 250; addItem('pearl', 2); notify('Die Kisten voller Sterneneisen gehen zurück an die Bergleute.', 'blue'); },
  ] });
MAIN.push({ id: 'm20', act: 'Akt IV · Das Meer', title: 'Das Fest des Meeres', desc: 'Zum ersten Mal seit Jahren feiert Umibe das Fest des Meeresgottes Ebisu.', start: () => V3(LOC.umibe.x, LOC.umibe.h || hAt(LOC.umibe.x, LOC.umibe.z), LOC.umibe.z), startR: 12, hint: 'In Umibe beginnt das Fest des Meeres.',
  steps: [
    async X => { await X.talk([['Ausrufer', 'Ebisu sei Dank! Wer bis zum Ende des Trommelns die meisten Fische fängt, gewinnt den goldenen Fächer!'], ['P', 'Mit Angel, Netz oder Speer?'], ['Ausrufer', 'Womit du willst – nur nicht mit dem Schwert!']]);
      if (!['rod', 'castnet', 'fishspear'].some(k => invCount(k))) { addItem('rod', 1); notify('Der Ausrufer leiht dir eine Angel.', 'blue'); updateWeaponHud(); }
      const f0 = fishTotal(); let t = 240; X.obj('Fang 4 Fische, bevor die Trommeln verstummen');
      await X.until(dt => { t -= dt; const n = fishTotal() - f0; $('mObj').textContent = 'Fang 4 Fische (' + Math.min(4, n) + '/4) – ' + Math.ceil(Math.max(0, t)) + ' s'; return n >= 4 || t <= 0; });
      if (fishTotal() - f0 >= 4) { await X.talk([['Ausrufer', 'Wir haben einen Sieger! Der goldene Fächer gehört dir!']]); if (!SAVE.inv.weapons.includes('tessen')) SAVE.inv.weapons.push('tessen'); notify('Erhalten: Tessen (Kampffächer)', 'blue'); addHonor(3); }
      else await X.talk([['Ausrufer', 'Knapp daneben! Aber Ebisu hat dich gesehen.']]); SAVE.money += 60; },
  ] });
// ------------------------------------------------------------------ side missions
SIDE.push({ id: 's_tai', title: 'Der Fang des Jahres', desc: 'Ein Fischer braucht eine Meerbrasse für die Hochzeit seiner Tochter.', giver: n => n.job === 'fisher' && (n.settle === 'shiohama' || n.settle === 'umibe'), offer: '„Ohne Tai keine Hochzeit … und ich fange seit Tagen nur Makrelen.“',
  steps: [async X => { X.obj('Fang eine Meerbrasse (Tai) – mit Angel, Netz oder Speer'); await X.until(() => invCount('tai') > 0); },
    async X => { const f = X.giver; await X.reach(f, 3, 'Bring die Tai zum Fischer'); addItem('tai', -1); await X.talk([[f, 'Rot wie die Morgensonne! Die Götter segnen diese Ehe – und dich.']]); }],
  reward: { money: 140, xp: 90 } });
SIDE.push({ id: 's_net', title: 'Volle Netze', desc: 'Die Fischer von Umibe haben ihre Männer im Krieg verloren. Hilf beim Fang.', giver: n => n.job === 'fisher' && n.settle === 'umibe', offer: '„Allein schaff ich das Netz nicht mehr.“',
  steps: [async X => { if (!invCount('castnet')) { addItem('castnet', 1); notify('Erhalten: Wurfnetz', 'blue'); updateWeaponHud(); } const f0 = fishTotal(); X.obj('Fang 8 Fische (am besten mit dem Wurfnetz)'); await X.until(() => { $('mObj').textContent = 'Fang 8 Fische (' + Math.min(8, fishTotal() - f0) + '/8)'; return fishTotal() - f0 >= 8; }); },
    async X => { const f = X.giver; await X.reach(f, 3, 'Kehre zum Fischer zurück'); await X.talk([[f, 'Das reicht für das ganze Dorf! Behalt das Netz.']]); addHonor(3); }],
  reward: { money: 90, xp: 70 } });
SIDE.push({ id: 's_wreck', title: 'Das Logbuch im Riff', desc: 'Ein alter Seemann will wissen, was aus seinem Bruder wurde, dessen Boot im Riff sank.', giver: n => n.settle === 'shiohama' && (n.job === 'elder' || n.job === 'fisher'), offer: '„Sein Boot liegt da draußen. Ich bin zu alt zum Tauchen.“',
  steps: [async X => { const w = SEA.wrecks[2] || SEA.wrecks[0]; X.obj('Tauche zum gesunkenen Boot', V3(w.x, w.y, w.z)); await X.until(() => PLAYER.swimming && PLAYER.dive > 2 && Math.hypot(PLAYER.pos.x - w.x, PLAYER.pos.z - w.z) < 7); await X.interact(V3(w.x, w.y + 1, w.z), 'Logbuch bergen', 'Birg das Logbuch', 6); addItem('letter', 1); },
    async X => { const f = X.giver; await X.reach(f, 3, 'Bring das Logbuch zurück'); addItem('letter', -1); await X.talk([[f, '„Ich habe den Kalmar gesehen. Fahrt nie über die dunklen Wasser hinaus.“ … Das hat er zuletzt geschrieben.'], [f, 'Danke. Jetzt kann ich ihn betrauern.']]); addHonor(3); }],
  reward: { money: 80, xp: 80, items: { pearl: 1 } } });
SIDE.push({ id: 's_turtle', title: 'Die Schildkröte im Netz', desc: 'Am Strand hat sich eine Meeresschildkröte in einem alten Netz verfangen.', giver: n => n.settle === 'shiohama' && n.job !== 'fisher', offer: '„Am Strand zappelt eine Schildkröte im Netz!“',
  steps: [async X => { const b = beachSpot(); const p = V3(b.x + 8, 0, b.z + 6); p.y = hAt(p.x, p.z); const m = propMesh('turtle', { shell: 0x5a4a2a, skin: 0x6a6a4a }); m.position.copy(p); scene.add(m); const net = propMesh('netopen'); net.scale.setScalar(.7); net.position.copy(p).setY(p.y + .35); scene.add(net); X.cleanups.push(() => { scene.remove(m); scene.remove(net); });
      await X.goto(p, 3, 'Geh zur Schildkröte am Strand');
      const c = await X.choice('Die Schildkröte ist erschöpft.', [{ t: 'Das Netz lösen und sie ins Meer tragen', tag: 'honor' }, { t: 'Den Panzer an einen Händler verkaufen (120 Mon)', tag: 'shadow' }]);
      scene.remove(net); if (c === 0) { PLAYER.play('pickup', 1); await X.wait(1.2); const sea = V3(Math.sin(b.sea), 0, Math.cos(b.sea)); for (let t = 0; t < 1; t += .02) { m.position.addScaledVector(sea, .3); m.position.y = hAt(m.position.x, m.position.z) + .1; await X.wait(.03); } splash(m.position, 20, .8); addHonor(6, 'Eine Schildkröte gerettet'); notify('Sie dreht sich noch einmal um, dann ist sie fort. Man sagt, Schildkröten bringen Glück.', 'blue'); }
      else { SAVE.money += 120; addHonor(-6, 'Eine Schildkröte getötet'); notify('+120 Mon. Die Fischer sehen dich nicht mehr an.', 'red'); } }],
  reward: { xp: 60 } });
