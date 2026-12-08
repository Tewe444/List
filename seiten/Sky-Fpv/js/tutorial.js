// Sky FPV – geführtes Tutorial (Drohne und Heli): Schritt für Schritt mit Live-Prüfung im Flug.
// Startet im selbststabilisierenden Modus (Angle/ATT), stellt den vorherigen Flugmodus danach wieder her.
const $ = (id) => document.getElementById(id);
const KT = 1.944;

const DRONE = [
  { t: 'Scharf schalten', x: 'Gas ganz nach unten, dann den Arm-Schalter umlegen (oder Leertaste). Die Props drehen langsam im Leerlauf.', ok: (c) => c.armed, arm: false },
  { t: 'Abheben', x: 'Gib langsam Gas (linker Stick hoch), bis die Drohne steigt. Ziel: 2 m Höhe.', ok: (c) => c.alt > 2 },
  { t: 'Schweben', x: 'Halte die Höhe zwischen 1,5 und 6 m – mit kleinen Gas-Korrekturen. 5 Sekunden lang ruhig bleiben.', ok: (c) => c.alt > 1.5 && c.alt < 6 && c.speed < 3, hold: 5 },
  { t: 'Drehen (Yaw)', x: 'Linker Stick zur Seite: Drehe dich einmal um 180°, die Höhe dabei halten.', ok: (c) => Math.abs(c.yawSum) > Math.PI },
  { t: 'Vorwärts fliegen', x: 'Rechter Stick nach vorn: Die Drohne neigt sich und fliegt los. Entferne dich 40 m vom Start.', ok: (c) => c.dist > 40 },
  { t: 'Zurück und landen', x: 'Fliege zurück zum Start (unter 10 m) und setze sanft auf – Gas langsam raus.', ok: (c) => c.dist < 10 && c.alt < 0.4 && c.speed < 1 && !c.crashed, hold: 1 },
  { t: 'Entschärfen', x: 'Arm-Schalter aus – die Motoren stoppen.', ok: (c) => !c.armed, arm: false },
  { t: 'Acro-Modus', x: 'Drücke M, bis „Acro“ erscheint. Jetzt hält die Drohne die Lage nicht mehr selbst – der Stick steuert die Drehgeschwindigkeit. Schalte scharf und steige auf 10 m.', ok: (c) => c.mode === 'acro' && c.armed && c.alt > 10, arm: false },
  { t: 'Rolle', x: 'Kurz Gas geben, dann rechten Stick ganz zur Seite: einmal komplett um die Längsachse rollen. Danach Stick mittig und Gas fangen.', ok: (c) => Math.abs(c.rollSum) > Math.PI * 1.85 },
  { t: 'Geschafft!', x: 'Du kannst schweben, drehen, fliegen, landen und eine Rolle. Fliege jetzt frei weiter – Esc → Hauptmenü beendet das Tutorial.', ok: () => false, arm: false, end: true },
];

const HELI = [
  { t: 'Turbine starten', x: 'Collective (Gas) ganz runter – im 3D-Modus in die Mitte – und den Arm-Schalter umlegen.', ok: (c) => c.armed, arm: false },
  { t: 'Rotor hochlaufen lassen', x: 'Warte, bis die Rotordrehzahl NR oben links 100 % erreicht. Collective unten lassen.', ok: (c) => c.nr > 95 },
  { t: 'Abheben', x: 'Collective langsam erhöhen, bis der Heli abhebt. Das Drehmoment dreht den Rumpf – mit den Pedalen (Yaw) gegenhalten.', ok: (c) => c.alt > 1.5 },
  { t: 'Schweben', x: 'Halte den Heli zwischen 1 und 8 m Höhe ruhig über einer Stelle. Kleine Cyclic-Korrekturen! 6 Sekunden.', ok: (c) => c.alt > 1 && c.alt < 8 && c.speed < 3, hold: 6 },
  { t: 'Pedale', x: 'Drehe den Heli im Schwebeflug mit den Pedalen um 90°.', ok: (c) => Math.abs(c.yawSum) > Math.PI / 2 },
  { t: 'Vorwärtsflug', x: 'Cyclic nach vorn und etwas Collective dazu: beschleunige auf über 30 Knoten. Ab ca. 15 Knoten trägt der Rotor spürbar besser.', ok: (c) => c.speed * KT > 30 },
  { t: 'Landen', x: 'Fahrt rausnehmen (Cyclic zurück), Collective langsam runter und sanft aufsetzen – unter 1,5 m/s.', ok: (c) => c.alt < 0.3 && c.speed < 1.5 && !c.crashed, hold: 1 },
  { t: 'Abstellen', x: 'Arm-Schalter aus – die Turbine läuft aus.', ok: (c) => !c.armed, arm: false },
  { t: 'Geschafft!', x: 'Du kannst starten, schweben, drehen, vorwärts fliegen und landen. Tipp: Ohne Triebwerk (Arm aus in der Luft) kannst du eine Autorotation üben. Esc → Hauptmenü beendet das Tutorial.', ok: () => false, arm: false, end: true },
];

export class Tutorial {
  constructor(flight) {
    this.f = flight;
    this.steps = flight.heli ? HELI : DRONE;
    this.i = 0; this.held = 0; this.yawSum = 0; this.rollSum = 0; this.prevYaw = null; this.doneT = 0;
    const s = flight.app.settings;
    this.prevMode = s.flightMode;
    s.flightMode = 'angle'; s.angleMode = true;          // Einstieg selbststabilisierend
    const el = document.createElement('div'); el.id = 'tut';
    el.innerHTML = '<div class="tut-head"><span id="tut-n"></span><b id="tut-t"></b></div><p id="tut-x"></p><div class="tut-bar"><i id="tut-p"></i></div><div id="tut-w" class="tut-w"></div>';
    $('hud').appendChild(el);
    this.el = el;
    this.show();
  }

  show() {
    const st = this.steps[this.i];
    $('tut-n').textContent = st.end ? '✓' : `${this.i + 1}/${this.steps.length - 1}`;
    $('tut-t').textContent = st.t; $('tut-x').textContent = st.x;
    this.el.classList.toggle('end', !!st.end);
    this.held = 0; this.yawSum = 0; this.rollSum = 0;
  }

  update(dt) {
    const f = this.f, sim = f.sim, st = this.steps[this.i];
    // Messwerte
    const ground = sim.ground > -1e8 ? sim.ground : f.world.coll.groundHeight(sim.pos.x, sim.pos.z);
    const alt = sim.pos.y - ground - (f.heli ? 1.45 : 0.05);
    const yaw = Math.atan2(2 * (sim.q.w * sim.q.y + sim.q.x * sim.q.z), 1 - 2 * (sim.q.y * sim.q.y + sim.q.x * sim.q.x));
    if (this.prevYaw !== null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yawSum += d; }
    this.prevYaw = yaw;
    this.rollSum += (sim.w ? sim.w.z : 0) * dt;
    const sp = f.world.spawn;
    const c = {
      armed: sim.armed, crashed: sim.crashed, alt, speed: sim.vel.length(), yawSum: this.yawSum, rollSum: this.rollSum,
      dist: Math.hypot(sim.pos.x - sp.x, sim.pos.z - sp.z), nr: f.heli ? sim.Nr / 51.2 * 100 : 0, mode: f.app.settings.flightMode,
    };
    // nach Absturz/Reset: zurück zum Scharfschalten, falls der Schritt Flug voraussetzt
    let warn = '';
    if (sim.crashed) warn = 'Abgestürzt – R drücken, das Tutorial macht dort weiter.';
    else if (st.arm !== false && !sim.armed) {
      let back = this.i; while (back > 0 && this.steps[back].arm !== false) back--;
      if (this.i > back) { this.i = back; this.show(); return; }
    }
    $('tut-w').textContent = warn;
    if (st.end) return;
    if (st.ok(c)) {
      this.held += dt;
      if (this.held >= (st.hold || 0.15)) { this.i++; this.f.app.audio.play('gate', 0.6); this.show(); return; }
    } else this.held = Math.max(0, this.held - dt * 2);
    $('tut-p').style.width = st.hold ? `${Math.min(100, this.held / st.hold * 100)}%` : '0%';
  }

  dispose() {
    const s = this.f.app.settings;
    if (this.prevMode && this.prevMode !== s.flightMode && s.flightMode === 'angle') { s.flightMode = this.prevMode; s.angleMode = this.prevMode === 'angle'; }
    this.el.remove();
  }
}
