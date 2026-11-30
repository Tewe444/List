// =============================================================================
//  16 ONLINE: peer-to-peer co-op & PvP via PeerJS (host relays to all),
//             remote player avatars with interpolation, chat, duels
// =============================================================================
const NET = { peer: null, conns: new Map(), host: false, code: null, id: null, remotes: new Map(), pvp: false, t: 0, lib: null, duel: null,
  status() { return this.connected() ? (this.host ? 'Host · Raum ' + this.code + ' · ' + this.conns.size + ' Mitspieler' : 'Verbunden mit Raum ' + this.code) : 'Nicht verbunden.'; },
  connected() { return !!this.peer && (this.host || this.conns.size > 0); },
  async loadLib() { if (window.Peer) return; if (this.lib) return this.lib; this.lib = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'; s.onload = () => res(); s.onerror = () => rej(new Error('PeerJS konnte nicht geladen werden (Internet?)')); document.head.appendChild(s); }); return this.lib; },
  async host() { await this.loadLib(); this.leave(); const code = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join(''); this.code = code; this.host = true;
    await new Promise((res, rej) => { this.peer = new window.Peer('tsukikaze-' + code); this.peer.on('open', id => { this.id = id; res(); }); this.peer.on('error', e => rej(e)); this.peer.on('connection', c => this.attach(c)); });
    G.online = true; notify('Raum erstellt: ' + code, 'blue'); return code; },
  async join(code) { if (!code) throw new Error('Kein Code'); await this.loadLib(); this.leave(); this.code = code; this.host = false;
    await new Promise((res, rej) => { this.peer = new window.Peer(); this.peer.on('error', e => rej(e)); this.peer.on('open', id => { this.id = id; const c = this.peer.connect('tsukikaze-' + code, { reliable: false }); c.on('open', () => { this.attach(c); res(); }); setTimeout(() => rej(new Error('Raum nicht gefunden')), 9000); }); });
    G.online = true; notify('Verbunden mit Raum ' + code, 'blue'); },
  attach(c) { this.conns.set(c.peer, c); c.on('data', d => this.recv(d, c)); c.on('close', () => { this.conns.delete(c.peer); this.drop(c.peer); }); this.sendState(true); },
  leave() { for (const c of this.conns.values()) try { c.close(); } catch (e) { } this.conns.clear(); for (const id of [...this.remotes.keys()]) this.drop(id); if (this.peer) try { this.peer.destroy(); } catch (e) { } this.peer = null; G.online = false; },
  send(msg, except) { for (const [id, c] of this.conns) if (id !== except && c.open) try { c.send(msg); } catch (e) { } },
  recv(d, c) {
    if (this.host && d.from !== this.id) this.send(d, c.peer); // relay
    if (d.from === this.id) return;
    if (d.t === 'state') this.applyState(d);
    else if (d.t === 'chat') chatLine(d.name, d.text);
    else if (d.t === 'bye') this.drop(d.from);
    else if (d.t === 'hit' && d.to === this.id && PLAYER.alive) { const att = this.remotes.get(d.from); if (att && (this.pvp || this.duel === d.from)) resolveHit(att, PLAYER, { dmg: d.dmg, poise: d.poise || 20, dir: V3(d.dir[0], 0, d.dir[1]), part: d.part, heavy: d.heavy, point: PLAYER.pos.clone().setY(PLAYER.pos.y + 1.2), weapon: d.w, kind: d.k }); }
    else if (d.t === 'duel' && d.to === this.id) { const r = this.remotes.get(d.from); if (!r) return; if (d.accept) { this.duel = d.from; r.angry = true; r.team = 'duel'; notify('Duell gegen ' + r.name + ' – kämpft!', 'red'); } else openDialogue(r.name, r.name + ' fordert dich zum Duell heraus!', [['Annehmen', () => { hideDialogue(); this.duel = d.from; r.angry = true; this.send({ t: 'duel', from: this.id, to: d.from, accept: true }); notify('Duell angenommen!', 'red'); }, 'gold'], ['Ablehnen', () => hideDialogue(), null]], null); }
    else if (d.t === 'down' && this.duel === d.from) { const r = this.remotes.get(d.from); notify((r ? r.name : 'Gegner') + ' ist besiegt. Du gewinnst das Duell!', 'blue'); this.duel = null; if (r) r.angry = false; }
  },
  applyState(d) {
    let r = this.remotes.get(d.from);
    if (!r) { r = new RemotePlayer(d); this.remotes.set(d.from, r); notify(d.name + ' ist der Insel beigetreten.', 'blue'); }
    if (d.look && JSON.stringify(d.look) !== r.lookKey) r.setLook(d.look, d.armor);
    const pv = (this.pvp && d.pvp) || this.duel === d.from; r.team = pv ? 'duel' : 'player'; r.angry = pv;
    r.boatP = d.bt || null; r.kz = !!d.kz; if (!d.bt) r.boatSink = 0;
    r.target.set(d.p[0], d.p[1], d.p[2]); r.tYaw = d.yaw; r.rspd = d.spd; r.rstate = d.st; r.armedR = d.arm; r.hp = d.hp; r.maxHp = d.mhp; r.alive = d.alive !== false; r.lastT = G.rtime; r.pvpOk = d.pvp;
    if (d.w && d.w !== r.weaponId && r.rig) { r.setWeapon(d.w); if (d.arm) r.draw(); }
    if (d.arm && !r.armed && r.rig) r.draw(); else if (!d.arm && r.armed && r.rig) r.holster();
    if (d.clip && d.clip !== r.lastClip) { r.lastClip = d.clip; r.play(d.clip, 1); } if (!d.clip) r.lastClip = null;
  },
  drop(id) { const r = this.remotes.get(id); if (r) { notify(r.name + ' hat die Insel verlassen.'); if (r.boatMesh) { scene.remove(r.boatMesh); r.boatMesh = null; } r.destroy(); this.remotes.delete(id); } if (this.duel === id) this.duel = null; },
  sendState(force) { if (!this.connected() || !PLAYER) return; const P = PLAYER; this.send({ t: 'state', from: this.id, name: SETTINGS.char.name, p: [+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)], yaw: +P.yaw.toFixed(3), spd: +P.spd.toFixed(2), st: P.mount ? 'ride' : P.swimming ? 'swim' : P.state, arm: P.armed, w: P.weaponId, bt: P.boat ? [+P.boat.x.toFixed(1), 0, +P.boat.z.toFixed(1), +P.boat.yaw.toFixed(2)] : null, kz: !!((P.boat || P.swimming) && typeof krakenZone === 'function' && krakenZone(P.pos.x, P.pos.z)), clip: P.clip ? P.clipName : null, hp: Math.round(P.hp), mhp: P.maxHp, alive: P.alive, pvp: this.pvp, look: force || (this.t | 0) % 50 === 0 ? SETTINGS.char : null, armor: SAVE.equip.armor }); },
  update(dt) { if (!this.connected()) return; this.t += dt * 10; if ((this.t | 0) !== this._lt) { this._lt = this.t | 0; this.sendState(); } for (const r of this.remotes.values()) { if (G.rtime - r.lastT > 12) { this.drop([...this.remotes.entries()].find(e => e[1] === r)[0]); break; } r.update(dt); }
    const lst = $('netList'); if (lst) lst.innerHTML = this.remotes.size ? '◉ ONLINE · ' + this.code + '<br>' + [...this.remotes.values()].map(r => r.name + (r.angry ? ' ⚔' : '')).join('<br>') : ''; },
  chat(text) { if (!text) return; chatLine(SETTINGS.char.name, text); this.send({ t: 'chat', from: this.id, name: SETTINGS.char.name, text }); },
};
class RemotePlayer extends Actor {
  constructor(d) { super({ kind: 'remote', team: 'player', name: d.name || 'Mitspieler', hp: d.mhp || 100, x: d.p[0], z: d.p[2], y: d.p[1] }); this.remoteId = d.from; this.target = this.pos.clone(); this.tYaw = d.yaw || 0; this.rspd = 0; this.ai = this; this.talkable = false; this.usePhys = false; this.lookKey = ''; this.setLook(d.look || DEFAULT_CHAR(), d.armor); this.spawned = false; this.spawn(); this.persist = true; this.keepSpawned = true; }
  setLook(look, armor) { this.lookKey = JSON.stringify(look); const was = this.spawned; if (was) this.despawn(); if (this.rig) { this.rig.mesh.geometry.dispose(); this.rig = null; } this.weapon = null; this.sheath = null; this.spec = charSpec(Object.assign(DEFAULT_CHAR(), look), armor || 'wanderer'); if (was) this.spawn(); }
  onHit(att, h) { if (att === PLAYER) NET.send({ t: 'hit', from: NET.id, to: this.remoteId, dmg: h.dmg * PLAYER.dmgMul(), poise: h.poise, dir: [h.dir.x, h.dir.z], part: h.part, heavy: h.heavy, w: h.weapon, k: h.kind }); this.hp = Math.max(1, this.hp); }
  update(dt) { const r = this; r.t += dt; if (!r.spawned) return; const k = 1 - Math.exp(-12 * dt); r.pos.lerp(r.target, k); if (r.pos.distanceTo(r.target) > 8) r.pos.copy(r.target); r.yaw = dampAngle(r.yaw, r.tYaw, 12, dt); r.spd = damp(r.spd, r.rspd, 8, dt); r.ph += dt * r.spd * 3.2;
    if (!r.alive) { if (!r.ragdolled && r.rig) { startRagdoll(r.rig, V3(0, .5, 0), V3(0, 10, 0)); r.ragdolled = true; } if (r.rig) updateRagdoll(r.rig, dt); return; } else if (r.ragdolled) { r.ragdolled = false; r.despawn(); r.rig = null; r.spawn(); }
    const W = WEAPONS[r.weaponId || 'fists'] || WEAPONS.fists; const g = r.armedR ? (GUARDS[(MOVESETS[W.cls] || MOVESETS.katana).guard] || GUARD) : RELAX;
    if (r.boatP) { if (!r.boatMesh) { r.boatMesh = propMesh('boat'); scene.add(r.boatMesh); } const sl = surfaceAt(r.boatP[0], r.boatP[2]); r.boatMesh.position.set(r.boatP[0], sl - .22 - (r.boatSink || 0), r.boatP[2]); r.boatMesh.rotation.set(0, r.boatP[3], Math.sin(G.time * 1.1) * .03, 'YXZ'); } else if (r.boatMesh) { scene.remove(r.boatMesh); r.boatMesh = null; }
    const base = r.rstate === 'boat' ? SIT_CROSS : r.rstate === 'ride' ? RIDE : r.rstate === 'swim' ? swimPose(r.ph, r.spd, r.t, _rpPose) : r.rstate === 'block' ? BLOCK : locoPose(r.ph, r.spd, g, false, r.t, _rpPose); r.distCam = camera.position.distanceTo(r.pos); r.animate(dt, base); }
}
const _rpPose = P0();
function chatLine(name, text) { const box = $('chatLog'); const d = document.createElement('div'); d.innerHTML = '<b style="color:var(--gold2)">' + String(name).replace(/[<>&]/g, '') + ':</b> ' + String(text).replace(/[<>&]/g, ''); box.appendChild(d); while (box.children.length > 8) box.firstChild.remove(); setTimeout(() => d.remove(), 30000); }
function openChat() { if (!NET.connected() || $('chatInput')) return; const i = document.createElement('input'); i.id = 'chatInput'; i.maxLength = 120; i.placeholder = 'Nachricht … (Enter senden, Esc abbrechen)'; document.body.appendChild(i); INPUT.typing = true; unlockPointer(); i.focus();
  i.addEventListener('keydown', e => { if (e.key === 'Enter') { NET.chat(i.value.trim()); close(); } else if (e.key === 'Escape') close(); e.stopPropagation(); }); const close = () => { i.remove(); INPUT.typing = false; INPUT.keys = {}; if (G.mode === 'play' && !IS_TOUCH) lockPointer(); }; }
BUS.on('kill', (tgt) => { if (tgt === PLAYER && NET.duel) { NET.send({ t: 'down', from: NET.id, to: NET.duel }); NET.duel = null; } });
addEventListener('beforeunload', () => { if (NET.connected()) NET.send({ t: 'bye', from: NET.id }); });
