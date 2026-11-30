// =============================================================================
//  13d MAIN STORY III: the star-iron mine, the castle town, the castle,
//                      the war council, the battle of Kurotetsu, the duel
// =============================================================================
// ------------------------------------------------------------ M13
MAIN.push({ id: 'm13', act: 'Akt III · Der Eiserne Mond', title: 'Sterneneisen', desc: 'In der Mine schmieden Gefangene Kuroganes Klingen. Einer von ihnen ist dein Vater.', start: () => V3(LOC.mine.x, 0, LOC.mine.z + 60), startR: 170, hint: 'Die Sterneneisen-Mine liegt im Nordwesten, hoch in den Bergen.',
  steps: [
    async X => { const M = LOC.mine;
      await X.cine([{ orbit: { c: V3(M.x, hAt(M.x, M.z + 30) + 4, M.z + 30), a0: 1.2, a1: 1.9, r0: 90, r1: 70, h0: 30, h1: 20 }, dur: 7, fov: 42, sub: [['', 'Die Sterneneisen-Mine. Hammerschläge hallen aus dem Berg – Tag und Nacht.'], ['', 'Irgendwo dort unten schmiedet dein Vater Waffen für den Mann, der ihn gefangen hält.']] }]);
      await X.goto(M.tunnel.entrance, 4, 'Dringe bis zum Stolleneingang vor'); },
    async X => { const M = LOC.mine, T = M.tunnel; const a = T.entrance, b = T.deep; const list = [];
      for (let i = 0; i < 3; i++) { const t = .3 + i * .2; const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t); list.push(X.enemy(i === 1 ? 'nodachi' : 'samurai', x, z, { y: a.y + .2, group: 'tunnel', post: { x, z, yaw: Math.atan2(a.x - b.x, a.z - b.z) } })); }
      const lamps = (SITES.lampsMine || []).map(p => addEmitter(p, 0xffa050, 8, 10, .3, 'lamp')); X.cleanups.push(() => { for (const l of lamps) { const i = LIGHTS.emitters.indexOf(l); if (i >= 0) LIGHTS.emitters.splice(i, 1); } });
      await X.killAll(list, 'Kämpfe dich durch den Stollen', { count: true });
      const tp = V3(lerp(a.x, b.x, .9), a.y + .2, lerp(a.z, b.z, .9)); const t = X.enemy('tetsuo', tp.x, tp.z, { y: tp.y, name: 'Tetsuo der Berg' }); X.bossBar(t);
      await X.cine([{ from: () => t.pos.clone().add(V3(Math.sin(t.yaw) * 5, 2.2, Math.cos(t.yaw) * 5)), look: headOf(t, 1.8), dur: 4.5, fov: 40, indoor: true, cut: 0, sub: [['Tetsuo', 'Kleiner Mann. Großes Schwert. Ich zerbreche beides.']] }]);
      t.becomeAware(PLAYER); hint('Tetsuo ist zu stark für Paraden gegen seine roten Angriffe. Weiche aus (' + INPUT.glyph('dodge') + ') und schlage zurück.');
      await X.killAll([t], 'Besiege Tetsuo den Berg'); },
    async X => { const T = LOC.mine.tunnel; const fp = V3(T.deep.x, T.deep.y + .2, T.deep.z);
      const f = X.npc(Object.assign({ key: 'takamori' }, CHAR_DEFS.takamori, { x: fp.x, z: fp.z, y: fp.y })); f.where = { pos: fp.clone(), pose: POSES.kneel }; f.keepAfter = false;
      await X.reach(f, 2.6, 'Ganz hinten im Stollen kniet ein Mann in Ketten …');
      await X.talk([[f, '…Noch ein Wächter? Ich schmiede schon, so schnell ich kann.'], ['P', 'Vater.'], [f, '*hebt den Kopf* Diese Stimme … ' + SAVE.name + '?!'], [f, 'Ich habe dich in jener Nacht über die Klippen stürzen sehen. Ich habe jeden Tag für deine Seele gebetet …'], ['P', 'Das Meer wollte mich nicht. Und jetzt hole ich dich nach Hause.'], [f, 'Hana? Deine Mutter?'], ['P', 'Beide in Aoyama. In Sicherheit.'], [f, '*schließt die Augen* Dann bin ich wieder ein freier Mann. Nimm dies – das letzte Sterneneisen. Daraus schmieden wir etwas, das Kurogane fürchten wird.']]);
      addItem('starIron', 1); const F = SAVE.story.flags; F.fatherFree = true; F.mineFreed = true; addHonor(4, 'Bergleute befreit'); syncGarrisons(); },
    async X => { const smith = bOf('aoyama', 'smith'); updateStoryWorld(); const f = CHARS.takamori;
      await X.goto(smith ? smith.doorWorld : V3(LOC.aoyama.x, 0, LOC.aoyama.z), 4, 'Bring das Sterneneisen zur Schmiede von Aoyama');
      await X.reach(f, 3, 'Sprich mit deinem Vater an der Schmiede');
      await X.talk([[f, 'Gonbei hat mir seine Esse geliehen. Gib mir das Sterneneisen – und den Rest der Nacht.']]);
      addItem('starIron', -1); await fadeTo(1, 1); G.hour = (G.hour + 7) % 24; updateTimeOfDay(1); refreshEnv(); await X.wait(.5); await fadeTo(0, 1);
      const anv = smith ? smith.doorWorld.clone() : f.pos.clone();
      await X.cine([{ from: () => anv.clone().add(V3(3, 1.6, 2)), look: () => anv.clone().add(V3(0, 1, 0)), dur: 5, fov: 38, every: (dt, t) => { if (Math.sin(t * 7) > .95) { sparks(anv.clone().add(V3(0, 1, 0)), 16, [1, .6, .2]); SFX.anvil(anv); } }, sub: [['', 'Funken tanzen in der Dämmerung. Hammerschlag um Hammerschlag faltet dein Vater das Sterneneisen.']] }]);
      await X.talk([[f, 'Hayate-maru. Das Schwert unserer Familie, neu geboren aus einem gefallenen Stern.'], [f, 'Und meine alte Rüstung. Sie ist dir jetzt nicht mehr zu groß.'], [f, 'Geh nach Seiryū. Der Widerstand dort sammelt sich in einem Teehaus. Das Losungswort lautet: „Der Wind kennt keinen Herrn.“']]);
      for (const w of ['hayate_maru']) if (!SAVE.inv.weapons.includes(w)) SAVE.inv.weapons.push(w); if (!SAVE.inv.armors.includes('hayate')) SAVE.inv.armors.push('hayate');
      SAVE.equip.w1 = 'hayate_maru'; PLAYER.equipWeapon('w1'); showBanner('Hayate-maru', 'Das Schwert deiner Familie – geschmiedet aus Sterneneisen'); notify('Die Rüstung der Hayate liegt in deinem Inventar (I).', 'blue'); },
  ], reward: { xp: 500, money: 150 } });
// ------------------------------------------------------------ M14
MAIN.push({ id: 'm14', act: 'Akt III · Der Eiserne Mond', title: 'Burgstadt Seiryū', desc: 'Die Stadt des Fürsten unter dem Stiefel des Mondes. Im Verborgenen wartet der Widerstand.', start: () => V3(LOC.seiryu.x, 0, LOC.seiryu.z), startR: 190, hint: 'Reise nach Norden zur Burgstadt Seiryū.',
  steps: [
    async X => { const S = LOC.seiryu, C = LOC.castle; updateStoryWorld();
      await X.cine([{ from: V3(S.x + 160, S.h + 70, S.z + 160), to: V3(S.x + 90, S.h + 40, S.z + 90), look: V3(C.x, C.h + 20, C.z), dur: 7, fov: 44, sub: [['', 'Seiryū. Die Burg des Blauen Drachen thront über der Stadt – mit schwarzen Bannern.']] }]);
      const tea = bOf('seiryu', 'teahouse'); await X.goto(tea.doorWorld, 3.3, 'Finde das Teehaus des Widerstands'); await X.goto(tea.doorInside, 1.6, 'Tritt ein', { inside: tea });
      const s = CHARS.sayo; await X.reach(s, 2.8, 'Sprich mit der Frau mit der Naginata');
      await X.talk([[s, 'Wir haben geschlossen. Für Fremde.'], ['P', 'Der Wind kennt keinen Herrn.'], [s, '…Das Losungswort der Hayate. Wer bist du?'], ['P', 'Takamoris Sohn.'], [s, 'Dann sind die Gerüchte wahr. Ich bin Sayo. Wir sind wenige – Bauern, Händler, ein paar Samurai ohne Herrn.'], [s, 'Fürst Hoshino lebt. Kurogane hält ihn im Bergfried der Burg gefangen. In drei Tagen soll er öffentlich hingerichtet werden.'], [s, 'Bevor wir die Burg angreifen, muss die Stadt atmen können. Drei Patrouillen des Mondes terrorisieren die Gassen. Und der Magistrat hat die Wachpläne der Burg.']]); },
    async X => { const S = LOC.seiryu; const all = [];
      for (let g = 0; g < 3; g++) { const a = g * 2.1 + .4; const c = freeSpot(V3(S.x + Math.cos(a) * S.r * .45, 0, S.z + Math.sin(a) * S.r * .45), 20); for (let i = 0; i < 3; i++) { const p = freeSpot(c, 4); all.push(X.enemy(i === 0 ? 'samurai' : i === 1 ? 'gunner' : 'ashigaru', p.x, p.z, { group: 'pat' + g, post: { x: p.x, z: p.z, yaw: rand() * TAU } })); } }
      await X.killAll(all, 'Zerschlage die drei Patrouillen des Mondes', { count: true }); addHonor(3, 'Seiryū entlastet'); },
    async X => { const mag = (SITES.byKey.seiryu || []).filter(b => b.type === 'machiya' || b.type === 'house').sort((a, b) => Math.hypot(a.x - LOC.castle.x, a.z - LOC.castle.z) - Math.hypot(b.x - LOC.castle.x, b.z - LOC.castle.z))[0];
      mag.keep = true; X.cleanups.push(() => mag.keep = false); loadInterior(mag);
      const gs = []; for (let i = 0; i < 2; i++) { const p = mag.local((i ? 1 : -1) * mag.w * .2, 0); gs.push(X.enemy('samurai', p.x, p.z, { y: p.y, group: 'mag', post: { x: p.x, z: p.z, yaw: mag.rot }, activity: i ? 'sit' : 'stand' })); }
      await X.goto(mag.doorWorld, 2.4, 'Schleiche ins Haus des Magistrats');
      const desk = mag.local(0, -mag.d * .3); await X.interact(desk, 'Wachpläne an dich nehmen', 'Finde die Wachpläne der Burg', 2.2);
      notify('Erhalten: Wachpläne der Burg Seiryū', 'blue'); SAVE.story.flags.plans = true; },
    async X => { const s = CHARS.sayo; const tea = bOf('seiryu', 'teahouse'); await X.goto(tea.doorWorld, 3, 'Kehre ins Teehaus zurück'); await X.reach(s, 3, 'Sprich mit Sayo');
      await X.talk([[s, 'Die Patrouillen sind weg, und du hast die Pläne. Die Leute flüstern deinen Namen.'], [s, 'Heute Nacht holen wir den Fürsten. Sammle deine Verbündeten – jeder, dem du geholfen hast, kann jetzt den Unterschied machen.']]);
      SAVE.story.flags.seiryuFree = true; updateStoryWorld(); },
  ], reward: { xp: 450, money: 300 } });
// ------------------------------------------------------------ M15
MAIN.push({ id: 'm15', act: 'Akt III · Der Eiserne Mond', title: 'Die Burg des Blauen Drachen', desc: 'Befreie Fürst Hoshino aus seiner eigenen Burg.', auto: true, start: () => PLAYER.pos.clone(),
  steps: [
    async X => { const F = SAVE.story.flags, C = LOC.castle; const opts = [], keys = [];
      if (!F.yukiSad) { opts.push({ t: 'Der alte Wassergang (Yuki)', d: 'Yuki kennt einen Zugang durch den Burggraben. Leise, kaum Wachen.', tag: 'Schleichen' }); keys.push('water'); }
      if (F.kuroyuriSpared) { opts.push({ t: 'Gift im Sake der Wachen (Kuroyuri)', d: 'Kuroyuri hat die Küche der Garnison vergiftet. Die Hälfte der Wachen schläft.', tag: 'List' }); keys.push('poison'); }
      if (F.takeshiForgiven) { opts.push({ t: 'Ablenkung am Haupttor (Takeshi)', d: 'Takeshis Rōnin stürmen das Tor und ziehen die Garnison ab.', tag: 'Ablenkung' }); keys.push('decoy'); }
      opts.push({ t: 'Offener Angriff mit dem Widerstand', d: 'Sayo und ihre Kämpfer stürmen mit dir das Tor. Viele Gegner.', tag: 'Kampf' }); keys.push('assault');
      if (G.hour > 5 && G.hour < 20) { G.hour = 23; updateTimeOfDay(1); refreshEnv(); }
      const c = await X.choice('Wie dringst du in die Burg ein?', opts); STORY.m15 = keys[c];
      const ox = Math.cos(C.gateA), oz = Math.sin(C.gateA);
      if (keys[c] === 'water') { const p = V3(C.x + ox * 40 + oz * 25, 0, C.z + oz * 40 - ox * 25); await X.fadeTo(freeSpot(p, 8)); }
      else if (keys[c] === 'assault' || keys[c] === 'decoy') { const p = V3(C.gate.x + ox * 32, 0, C.gate.z + oz * 32); await X.fadeTo(freeSpot(p, 4), Math.atan2(-ox, -oz)); if (keys[c] === 'assault') for (let i = 0; i < 3; i++) { const q = freeSpot(PLAYER.pos, 4); const e = X.enemy(i ? 'ally_spear' : 'ally', q.x, q.z, { name: i ? 'Kämpfer des Widerstands' : 'Sayo' }); e.battle = true; } }
      else { const p = V3(C.gate.x - ox * 6, 0, C.gate.z - oz * 6); await X.fadeTo(freeSpot(p, 3)); } },
    async X => { const C = LOC.castle, k = STORY.m15; const n = k === 'water' ? 4 : k === 'poison' ? 5 : k === 'decoy' ? 6 : 10; const list = [];
      for (let i = 0; i < n; i++) { const a = C.gateA + Math.PI + rr(-1.2, 1.2); const p = freeSpot(V3(C.x + Math.cos(a) * rr(15, 40), 0, C.z + Math.sin(a) * rr(15, 40)), 6); const e = X.enemy(pick(['samurai', 'ashigaru', 'ashigaru', 'moon_archer', 'gunner']), p.x, p.z, { group: 'bailey' + (i % 3), post: { x: p.x, z: p.z, yaw: rand() * TAU } }); if (k === 'poison' && i % 2) { e.inactive = true; e.cinePose = LIE; e.mode = 'cine'; e.data.poisoned = true; } list.push(e); }
      if (k === 'decoy') { notify('Takeshis Rōnin greifen das Haupttor an!', 'blue'); SFX.danger(); for (const e of ACTORS) if (e.kind === 'enemy' && e.alive && /castle/.test(e.group || '')) { e.alarm(C.gate); } }
      if (k === 'water') hint('Der Wassergang endet in den Gärten. Bleib im Schatten – jeder Alarm ruft die ganze Garnison.');
      X.obj('Erreiche den Bergfried', C.keepBase); await X.until(() => d2(PLAYER.pos, C.keepBase) < 6 || list.filter(e => e.alive && !e.inactive).length === 0 && d2(PLAYER.pos, C.keepBase) < 30);
      await X.goto(C.keepDoor, 3, 'Steig die Treppe zum Bergfried hinauf', { y: 4 }); },
    async X => { const C = LOC.castle; const th = C.throne; const r = X.enemy('commander', th.x, th.z + 1, { y: th.y, name: 'Kommandant Raiden' }); const g2 = []; for (let i = 0; i < 2; i++) { const p = V3(th.x + (i ? 3 : -3), th.y, th.z + 4); g2.push(X.enemy('samurai', p.x, p.z, { y: p.y })); }
      const h = X.npc(Object.assign({ key: 'hoshino' }, CHAR_DEFS.hoshino, { x: th.x, z: th.z - 1.2, y: th.y })); h.where = { pos: V3(th.x, th.y, th.z - 1.2), pose: POSES.kneel, floor: true }; h.talkable = false;
      await X.cine([{ from: () => C.keepDoor.clone().add(V3(0, 1.8, 0)), look: () => r.pos.clone().setY(r.pos.y + 1.6), dur: 4.5, fov: 44, indoor: true, cut: 0, sub: [['Raiden', 'Der Geist von Shiohama. Kurogane wird mir deinen Kopf vergolden.'], ['Hoshino', 'Lauf, Junge! Rette dich!']] }]);
      r.becomeAware(PLAYER); for (const e of g2) e.becomeAware(PLAYER); X.bossBar(r);
      await X.killAll([r, ...g2], 'Besiege Kommandant Raiden', { count: true });
      await X.interact(h.pos, 'Fesseln des Fürsten lösen', 'Befreie Fürst Hoshino', 2.2);
      h.where = { pos: V3(th.x, th.y, th.z - 1.2), pose: RELAX };
      await X.talk([[h, 'Hayate … Takamoris Sohn. Ich dachte, die Hayate wären alle gefallen.'], ['P', 'Wir fallen nicht so leicht, Herr.'], [h, 'Nein. Das tut ihr nicht.']]); },
    async X => { const C = LOC.castle; SAVE.story.flags.castleFreed = true; syncGarrisons();
      await X.cine([{ hour: 5.8, orbit: { c: V3(C.keep.x, C.keep.y + 18, C.keep.z), a0: C.gateA - .4, a1: C.gateA + .4, r0: 90, r1: 70, h0: 25, h1: 15 }, dur: 8, fov: 44, sub: [['', 'Im Morgengrauen weht über Burg Seiryū wieder das blaue Banner der Hoshino.'], ['Hoshino', 'Volk von Seiryū! Die Nacht ist vorbei!']] }]);
      updateStoryWorld(); addHonor(5, 'Der Fürst ist frei'); },
  ], reward: { xp: 600, money: 500, armor: 'samurai' } });
// ------------------------------------------------------------ M16
function allyCount() { const F = SAVE.story.flags; const out = SAVE.world.outposts.filter(Boolean).length; let n = 6 + out * 2 + Math.max(0, Math.round(SAVE.honor / 12)); if (F.takeshiForgiven) n += 5; if (F.raceWon || SAVE.story.done.includes('m10')) n += 3; if (F.karasuSpared) n += 2; return clamp(n, 4, 34); }
function enemyCount() { const F = SAVE.story.flags; let n = 18; if (F.fleetBurned) n -= 4; if (F.sabotage) n += 2; if (F.mineFreed) n -= 2; return clamp(Math.round(n * Math.max(.6, Q.npcDensity)), 8, 26); }
MAIN.push({ id: 'm16', act: 'Akt III · Der Eiserne Mond', title: 'Der Kriegsrat', desc: 'Hoshijima sammelt sich zum letzten Kampf.', start: () => LOC.castle.throne.clone(), startR: 6, hint: 'Begib dich in den Bergfried von Burg Seiryū zum Kriegsrat.',
  steps: [
    async X => { const F = SAVE.story.flags, C = LOC.castle, th = C.throne; const h = CHARS.hoshino || placeChar('hoshino', { pos: th.clone(), pose: SEIZA, floor: true });
      const seats = []; const add = (key, line) => { const D = CHAR_DEFS[key]; const i = seats.length; const p = V3(th.x + (i % 2 ? 2.4 : -2.4), th.y, th.z + 2 + Math.floor(i / 2) * 1.8); const n = X.npc(Object.assign({ key }, D, { x: p.x, z: p.z, y: p.y })); n.where = { pos: p, pose: SEIZA, floor: true, yaw: Math.atan2(th.x - p.x, th.z - p.z) }; n.talkable = false; seats.push([n, line]); };
      add('sayo', 'Der Widerstand von Seiryū steht bereit. Zweihundert Bauern mit Speeren – und Herzen aus Eisen.');
      if (F.fatherFree) add('takamori', 'Die Hayate reiten wieder. Ich führe die linke Flanke.');
      if (F.takeshiForgiven) add('takeshi_n', 'Meine Rōnin gehen voran. Wir haben eine Schuld zu begleichen.');
      if (!F.yukiSad) add('yuki', 'Meine Leute in Kurotetsu öffnen euch die Nebenpforte, wenn das Tor fällt.');
      if (F.kuroyuriSpared) add('kuroyuri_n', 'Kurogane schläft nie mehr als drei Stunden. Er wird im Hof kämpfen – er liebt Publikum.');
      if (SAVE.story.done.includes('m10')) add('kiyo', 'Sechzig Pferde von den Ōyama-Weiden. Die schnellsten der Insel.');
      if (F.karasuSpared) add('karasu_n', 'Die letzten Krähen kämpfen diesmal auf der richtigen Seite. Fragt nicht warum.');
      const n = allyCount(); STORY.allies = n;
      const lines = [[h, 'Wir sind hier, weil ein Junge aus dem Meer stieg und nicht aufgab.']]; for (const [a, l] of seats) lines.push([a, l]);
      lines.push([h, SAVE.honor > 30 ? 'Die Fürsten des Westens schicken uns ihre Samurai – sie sagen, sie folgen dem Hayate, von dem man sich Geschichten erzählt.' : SAVE.honor < -30 ? 'Manche Fürsten fürchten dich mehr als Kurogane. Sie bleiben fern.' : 'Nicht alle Fürsten folgen uns. Aber wir sind genug.']);
      lines.push([h, 'Morgen bei Sonnenaufgang marschieren wir auf Kurotetsu. ' + n * 30 + ' Krieger. Und an ihrer Spitze: du.']);
      await X.talk(lines); },
    async X => { X.obj('Bereite dich vor. Sprich mit Fürst Hoshino, wenn du zur Schlacht bereit bist.', LOC.castle.throne);
      const h = CHARS.hoshino; let go = false; h.storyTalk = { label: 'Zur Schlacht!', act: () => { go = true; } }; X.cleanups.push(() => { if (h) h.storyTalk = null; });
      hint('Letzte Gelegenheit: Besuche deine Familie, kaufe Ausrüstung, befreie Außenposten (jeder bringt Verbündete). Dann sprich mit dem Fürsten.');
      await X.until(() => go); },
  ], reward: { xp: 200 } });
// ------------------------------------------------------------ M17
MAIN.push({ id: 'm17', act: 'Akt III · Der Eiserne Mond', title: 'Die Schlacht von Kurotetsu', desc: 'Alles, was du getan hast, hat zu diesem Morgen geführt.', auto: true, start: () => PLAYER.pos.clone(),
  steps: [
    async X => { const K = LOC.kurotetsu; const fw = V3(-Math.cos(K.gateA), 0, -Math.sin(K.gateA)), side = V3(-fw.z, 0, fw.x); const field = K.out.clone().addScaledVector(fw, -60); STORY.kfield = { field, fw, side };
      await X.fadeTo(freeSpot(field.clone().addScaledVector(fw, -18), 3), Math.atan2(fw.x, fw.z), { hour: 5.9 }); setWeather('cloudy', true);
      const allies = [], foes = []; const nA = Math.min(STORY.allies || allyCount(), Math.round(22 * Math.max(.5, Q.npcDensity))), nE = enemyCount();
      for (let i = 0; i < nA; i++) { const p = field.clone().addScaledVector(fw, -14 - Math.floor(i / 6) * 3).addScaledVector(side, ((i % 6) - 2.5) * 3); const e = X.enemy(i % 5 === 4 ? 'ally_archer' : i % 3 === 2 ? 'ally_spear' : 'ally', p.x, p.z, { yaw: Math.atan2(fw.x, fw.z) }); e.battle = true; e.mode = 'cine'; allies.push(e); }
      if (SAVE.story.flags.fatherFree) { const p = field.clone().addScaledVector(fw, -12).addScaledVector(side, -5); const e = X.enemy('ally', p.x, p.z, { name: 'Hayate Takamori', yaw: Math.atan2(fw.x, fw.z) }); e.immortal = true; e.battle = true; e.mode = 'cine'; allies.push(e); }
      for (let i = 0; i < nE; i++) { const p = field.clone().addScaledVector(fw, 14 + Math.floor(i / 6) * 3).addScaledVector(side, ((i % 6) - 2.5) * 3); const e = X.enemy(pick(['ashigaru', 'ashigaru', 'samurai', 'moon_archer', 'nodachi', SAVE.story.flags.sabotage ? 'pirate_gun' : 'gunner']), p.x, p.z, { yaw: Math.atan2(-fw.x, -fw.z) }); e.battle = true; e.mode = 'cine'; foes.push(e); }
      STORY.kfoes = foes; STORY.kallies = allies;
      await X.cine([{ from: () => field.clone().addScaledVector(fw, -45).add(V3(0, 18, 0)), to: () => field.clone().addScaledVector(fw, -30).addScaledVector(side, 10).add(V3(0, 7, 0)), look: () => field.clone().addScaledVector(fw, 12).add(V3(0, 2, 0)), dur: 7, fov: 46, sub: [['Hoshino', 'Krieger von Hoshijima! Vor sieben Monden standen wir hier – und wurden verraten.'], ['Hoshino', 'Heute steht kein Verräter in unseren Reihen. Heute steht hier ein Volk!']] },
        { from: () => PLAYER.pos.clone().addScaledVector(fw, 3).add(V3(0, 1.7, 0)), look: () => PLAYER.pos.clone().setY(PLAYER.pos.y + 1.6), dur: 3.5, fov: 38, sub: [[SAVE.name, 'Für die, die gefallen sind. Und für die, die noch leben. VORWÄRTS!']] }]);
      for (const e of [...allies, ...foes]) { e.mode = 'combat'; e.aware = true; e.draw(); }
      SFX.warHorn(); await X.killAll(foes, 'Durchbrich die Schlachtreihen des Mondes', { count: true }); },
    async X => { const K = LOC.kurotetsu; const g = K.gate; const rot = K.gateCol ? K.gateCol.rot : 0; const doors = [];
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(5.4, 5, .35), stdMat({ color: 0x2a1e16, roughness: .85 })); m.position.set(g.x + Math.cos(rot) * s * 2.75, g.y + 2.6, g.z - Math.sin(rot) * s * 2.75); m.rotation.y = rot; m.castShadow = true; scene.add(m); const pr = PHYS.addProp(m, { type: 'box', hx: 2.7, hy: 2.5, hz: .18 }, { density: 900, kind: 'gate' }); doors.push(pr); }
      X.cleanups.push(() => { for (const d of doors) { scene.remove(d.mesh); PHYS.removeProp(d); } });
      await X.interact(g.clone().add(V3(Math.cos(K.gateA) * 3, 0, Math.sin(K.gateA) * 3)), 'Öl und Reisig ans Tor schichten', 'Setze das Tor von Kurotetsu in Brand', 3.2);
      notify('Das Öl fängt Feuer – weg vom Tor!', 'red'); X.obj('Geh in Deckung!'); await X.wait(3.2);
      const bp = g.clone().add(V3(Math.cos(K.gateA) * 1.5, 1, Math.sin(K.gateA) * 1.5)); detonate({ kind: 'bomb', pos: bp, owner: PLAYER }); detonate({ kind: 'bomb', pos: bp.clone().add(V3(1, 0, 1)), owner: PLAYER }); shake(1.2);
      for (const d of doors) { d.body.wakeUp(); PHYS.impulse(d, V3(-Math.cos(K.gateA) * 2600, 600, -Math.sin(K.gateA) * 2600), d.mesh.position.clone().add(V3(rr(-1, 1), 1.5, 0))); }
      await X.cine([{ from: () => bp.clone().add(V3(Math.cos(K.gateA) * 22, 5, Math.sin(K.gateA) * 22)), look: bp, dur: 3.5, fov: 48, shake: 1, sub: [['', 'Das Tor von Kurotetsu brennt lichterloh – und bricht krachend ein.']] }]);
      const yard = []; for (let i = 0; i < Math.round(10 * Math.max(.6, Q.npcDensity)); i++) { const p = freeSpot(V3(K.x + rr(-25, 25), 0, K.z + rr(-25, 25)), 6); const e = X.enemy(pick(['samurai', 'ashigaru', 'nodachi', 'ninja', 'gunner']), p.x, p.z); e.battle = true; e.aware = true; e.mode = 'combat'; yard.push(e); }
      for (const a of STORY.kallies || []) if (a.alive) { a.foe = null; a.foeT = 0; }
      await X.killAll(yard, 'Erobere den Hof der Festung', { count: true }); },
  ], reward: { xp: 600 } });
// ------------------------------------------------------------ M18
MAIN.push({ id: 'm18', act: 'Akt III · Der Eiserne Mond', title: 'Der Eiserne Mond', desc: 'Kurogane erwartet dich.', auto: true, start: () => PLAYER.pos.clone(),
  steps: [
    async X => { const K = LOC.kurotetsu; const hall = K.hall; const p = hall ? hall.doorWorld.clone() : K.yard.clone();
      if (d2(PLAYER.pos, p) > 45) { const out = hall ? p.clone().add(V3(p.x - hall.x, 0, p.z - hall.z).normalize().multiplyScalar(9)) : p.clone().add(V3(0, 0, 9)); out.y = groundHeightFast(out.x, out.z, p.y + 3); await X.fadeTo(out, Math.atan2(p.x - out.x, p.z - out.z)); }
      const kg = X.enemy('kurogane', p.x, p.z, { name: 'Kurogane, der Eiserne Mond' }); STORY.kuro = kg; const fin = bossDefeat(kg, .05);
      for (const a of ACTORS) if (a.kind === 'enemy' && a.alive && a.team === 'ally') { a.mode = 'cine'; a.cinePose = POSES.arms; }
      await X.cine([{ from: () => kg.pos.clone().add(V3(Math.sin(kg.yaw) * 6, 2.6, Math.cos(kg.yaw) * 6)), look: headOf(kg, 1.7), dur: 5, fov: 36, sub: [['Kurogane', 'Der Junge von den Klippen. Ich hätte nachsehen sollen, ob das Meer dich wirklich nimmt.'], ['P', 'Das Meer hat mich zurückgegeben. Mit einer Botschaft.'], ['Kurogane', 'Dann sprich sie – mit deiner Klinge.']] },
        { from: () => PLAYER.pos.clone().add(V3(0, 1.8, 0)).addScaledVector(V3(Math.sin(PLAYER.yaw), 0, Math.cos(PLAYER.yaw)), -3), look: headOf(kg, 1.6), dur: 3, fov: 42, sub: [['Kurogane', 'Niemand mischt sich ein! Dies ist ein Duell!']] }]);
      kg.becomeAware(PLAYER); X.bossBar(kg); SFX.bossMusic && SFX.bossMusic();
      await X.until(fin); freeze([kg]); kg.cinePose = POSES.kneel; STORY.kuroDown = true; },
    async X => { const kg = STORY.kuro;
      await X.talk([[kg, '*keucht* Unmöglich … ein Bauernjunge mit einem Stern in der Hand.'], [kg, 'Na los. Hayate. Nimm dir, was dir zusteht.']]);
      const c = await X.choice('Kurogane kniet im Staub von Kurotetsu.', [{ t: 'Übergib ihn Fürst Hoshinos Gericht', d: 'Gerechtigkeit statt Rache.', tag: 'honor' }, { t: 'Gewähre ihm den ehrenvollen Tod (Seppuku)', d: 'Ein Krieger stirbt durch die eigene Hand.', tag: 'Neutral' }, { t: 'Richte ihn hin – hier und jetzt', d: 'Für deinen Vater. Für jeden Toten dieser Insel.', tag: 'shadow' }]);
      const F = SAVE.story.flags; F.kuroganeEnd = ['trial', 'seppuku', 'execute'][c]; F.kuroganeDead = true; F.kurotetsuTaken = true;
      if (c === 0) { addHonor(10, 'Gerechtigkeit'); await X.talk([[kg, 'Ein Gericht … Du demütigst mich mehr, als dein Schwert es könnte.'], ['P', 'Dann lerne Demut. Du hast noch viele Jahre Zeit dafür.']]); kg.immortal = true; kg.team = 'civil'; }
      else if (c === 1) { addHonor(3); await X.talk([[kg, '…Du verstehst mehr von Kriegern, als ich dachte.'], ['', 'Kurogane zieht sein kurzes Schwert. Er blickt ein letztes Mal zum Mond, der blass im Morgenlicht hängt.']]); kg.immortal = false; killActor(kg, kg, { dir: V3(0, 0, 1) }); await X.wait(1.5); }
      else { addHonor(-12, 'Hinrichtung'); kg.immortal = false; startAttack(PLAYER, 'heavy'); await X.wait(.45); killActor(kg, PLAYER, { dir: V3(Math.sin(PLAYER.yaw), 0, Math.cos(PLAYER.yaw)), heavy: true }); await X.wait(1.5); }
      for (const e of ACTORS) if (e.kind === 'enemy' && e.alive && e.team === 'moon') e.surrender && e.surrender();
      syncGarrisons(); },
    async X => { await playEnding(X); },
  ], reward: { xp: 1500, money: 2000 } });
// ---------------------------------------------------------------- endings
async function playEnding(X) {
  const H = SAVE.honor, F = SAVE.story.flags, A = LOC.aoyama, C = LOC.castle, B = LOC.beach;
  const kind = H >= 30 ? 'dawn' : H <= -30 ? 'shadow' : 'wanderer'; F.ending = kind;
  const fam = F.fatherFree ? 'Dein Vater, deine Mutter und Hana' : 'Deine Mutter und Hana';
  const shots = { dawn: [
    { hour: 7, weather: 'clear', orbit: { c: V3(C.keep.x, C.keep.y + 20, C.keep.z), a0: 0, a1: 1.2, r0: 140, r1: 110, h0: 50, h1: 35 }, dur: 9, fov: 44, sub: [['', 'Der Morgenwind trägt den Rauch von Kurotetsu davon.'], ['', 'Fürst Hoshino ernennt ' + SAVE.name + ' Hayate zum ersten General von Hoshijima.']] },
    { hour: 18.5, orbit: { c: V3(A.x, A.h + 3, A.z), a0: 2, a1: 2.8, r0: 90, r1: 60, h0: 30, h1: 18 }, dur: 9, fov: 44, sub: [['', 'In Aoyama feiern sie das erste Erntefest seit Jahren. Laternen treiben auf dem Fluss.'], ['', fam + ' sitzen am Feuer. Niemand muss mehr zu Boden schauen.']] },
    { hour: 21, from: V3(B.x + 40, 8, B.z + 50), to: V3(B.x + 10, 3, B.z + 14), look: V3(B.x, 1, B.z), dur: 8, fov: 42, sub: [['', 'Und manchmal, wenn der Wind vom Meer kommt, steht ein Samurai am Strand von Shiohama …'], ['', '… und dankt dem Meer, das ihn zurückgab.']] } ],
  wanderer: [
    { hour: 6.5, weather: 'clear', orbit: { c: V3(C.keep.x, C.keep.y + 20, C.keep.z), a0: .5, a1: 1.3, r0: 140, r1: 120, h0: 50, h1: 40 }, dur: 8, fov: 44, sub: [['', 'Hoshijima ist frei. Doch der Held von Shiohama lehnt jeden Titel ab.']] },
    { hour: 17.8, from: V3(LOC.umibe.x - 100, 20, LOC.umibe.z + 80), to: V3(LOC.umibe.x - 40, 8, LOC.umibe.z + 30), look: V3(LOC.umibe.x + 60, 4, LOC.umibe.z), dur: 9, fov: 44, sub: [['', 'Im Hafen von Umibe legt ein kleines Schiff ab.' + (F.yukiSad ? '' : ' An Deck: ein Samurai und eine Frau mit einem Messer im Ärmel.')], ['', 'Das Festland ist groß. Und der Wind kennt keinen Herrn.']] } ],
  shadow: [
    { hour: 20, weather: 'cloudy', orbit: { c: V3(C.keep.x, C.keep.y + 20, C.keep.z), a0: 3, a1: 3.8, r0: 130, r1: 100, h0: 45, h1: 30 }, dur: 8, fov: 44, sub: [['', 'Kurogane ist tot. Doch die Insel fürchtet den, der ihn schlug, noch mehr.'], ['', 'Die Fürsten beugen das Knie – nicht aus Treue, sondern aus Angst.']] },
    { hour: 21.5, orbit: { c: V3(A.x, A.h + 3, A.z), a0: 2.2, a1: 2.6, r0: 70, r1: 55, h0: 20, h1: 14 }, dur: 8, fov: 44, sub: [['', 'In Aoyama verstummen die Gespräche, wenn du vorbeigehst.'], ['', 'Hana hat die Insel verlassen. Sie schrieb nur einen Satz: „Ich erkenne meinen Bruder nicht mehr.“']] },
    { hour: 23.5, from: V3(LOC.kurotetsu.x + 60, LOC.kurotetsu.h + 30, LOC.kurotetsu.z + 60), look: V3(LOC.kurotetsu.x, LOC.kurotetsu.h + 5, LOC.kurotetsu.z), dur: 7, fov: 40, sub: [['', 'Ein neuer Mond geht über Kurotetsu auf. Er trägt dein Gesicht.']] } ] }[kind];
  await X.cine(shots);
  await fadeTo(1, 1.5); await showCredits(kind); G.hour = 9; updateTimeOfDay(1); refreshEnv(); await fadeTo(0, 1.5);
  showBanner('Hoshijima ist frei', 'Die Insel gehört dir. Erkunde sie weiter – es gibt noch viel zu tun.');
}
async function showCredits(kind) {
  const el = document.createElement('div'); el.className = 'screen'; el.style.cssText = 'z-index:97;background:#000;flex-direction:column;align-items:center;justify-content:center;text-align:center;transition:opacity 1s';
  const title = { dawn: 'ENDE · Der Morgenwind', wanderer: 'ENDE · Der Wanderer', shadow: 'ENDE · Der neue Mond' }[kind];
  el.innerHTML = '<div style="font-family:Shippori Mincho;font-size:clamp(40px,7vw,90px);font-weight:800;letter-spacing:.15em">月風</div><div style="color:var(--gold);letter-spacing:.6em;margin-top:8px">TSUKIKAZE</div><div style="margin-top:30px;letter-spacing:.3em;color:var(--dim)">' + title + '</div><div id="crRoll" style="margin-top:40px;line-height:2.1;font-size:15px;color:var(--paper)"></div>';
  document.body.appendChild(el);
  const roll = ['SKY GAMES PRESENT', 'EIN SPIEL VON VALLE', '', 'Idee, Welt & Regie — Valle', 'Figuren, Tiere & Animationen — prozedural in Blender erzeugt', 'Musik — Prozedurales Orchester · eigene SoundCloud-Playlist', '', 'Ehre: ' + Math.round(SAVE.honor) + ' · Stufe ' + SAVE.level + ' · Besiegte Gegner: ' + (SAVE.stats.kills || 0) + ' · Paraden: ' + (SAVE.stats.parries || 0), '', 'Danke fürs Spielen.'];
  const r = el.querySelector('#crRoll'); for (const l of roll) { const d = document.createElement('div'); d.textContent = l || ' '; d.style.cssText = 'opacity:0;transition:opacity 1.2s'; r.appendChild(d); await sleep(.05); d.style.opacity = 1; await sleep(1.1); }
  await sleep(4); el.style.opacity = 0; await sleep(1.2); el.remove();
}
