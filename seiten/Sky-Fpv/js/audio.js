// Sky FPV – Ton (Web Audio)
// Motoren: eigene sample-genaue Synthese im AudioWorklet (js/motor-worklet.js) – je Motor
// Blattfrequenz mit Obertönen, Motorpfeifen, zerhacktes Luftrauschen, Unwucht, Wirbelring-Flattern, Doppler.
// Wind: CC0-Loop (gefiltert). Ereignisse: CC0-Sounds (siehe assets/sounds/CREDITS.txt).
const FILES = {
  air: 'air_loop.wav', crash: 'crash.ogg', hit: 'hit.wav', arm: 'arm.ogg',
  disarm: 'disarm.ogg', gate: 'gate.ogg', lap: 'lap.ogg', click: 'click.ogg', glitch: 'glitch.ogg',
};

const pvUnder = (a) => !!a._under;

export class AudioEngine {
  constructor(settings) { this.s = settings; this.ctx = null; this.buf = {}; this.prev = {}; this.glitchT = 0; }

  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    // Unterwasser-Dämpfung für alles (Tiefpass + leichte Absenkung), normal offen
    this.underLP = ctx.createBiquadFilter(); this.underLP.type = 'lowpass'; this.underLP.frequency.value = 20000; this.underLP.Q.value = 0.4;
    this.master.connect(this.underLP).connect(ctx.destination);
    this.streamDest = ctx.createMediaStreamDestination();   // Spielton für Clips
    this.underLP.connect(this.streamDest);
    // Rauschpuffer für synthetische Wasser-/Windgeräusche
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
    let br = 0;
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; br = (br + 0.02 * w) / 1.02; nd[i] = w * 0.6 + br * 3.5; }
    this.noise = nb;
    const loop = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
      const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(flt).connect(g).connect(this.master); src.start(0, Math.random() * 2);
      return { src, flt, g };
    };
    this.spray = loop('bandpass', 1800, 0.5);      // Gischt unter dem Abwind / Bugwelle
    this.whistle = loop('bandpass', 900, 6);       // Pfeifen des Fahrtwinds an Kanten
    this.gust = 0; this.gustT = 0;
    this.setVolume();
    await Promise.all(Object.entries(FILES).map(async ([k, f]) => {
      try { this.buf[k] = await ctx.decodeAudioData(await (await fetch('assets/sounds/' + f)).arrayBuffer()); } catch (e) { console.warn('Sound', f, e); }
    }));
    // Motor-Synthese
    try {
      await ctx.audioWorklet.addModule('js/motor-worklet.js');
      this.motors = new AudioWorkletNode(ctx, 'skyfpv-motors', { outputChannelCount: [2] });
      // leichte "Raum"-Färbung: Hochpass gegen Dröhnen, sanfter Höhenabfall
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
      this.motorLP = ctx.createBiquadFilter(); this.motorLP.type = 'lowpass'; this.motorLP.frequency.value = 9000;
      this.motors.connect(hp).connect(this.motorLP).connect(this.master);
    } catch (e) { console.warn('AudioWorklet nicht verfügbar', e); }
    // Fahrtwind
    if (this.buf.air) {
      const src = ctx.createBufferSource();
      src.buffer = this.buf.air; src.loop = true;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 400;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(flt).connect(g).connect(this.master);
      src.start(0, Math.random() * src.buffer.duration);
      this.wind = { src, flt, g };
    }
  }

  setVolume() { if (this.master) this.master.gain.value = this.s.volume; }

  play(name, vol = 1, rate = 1) {
    if (!this.ctx || !this.buf[name]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buf[name]; src.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(g).connect(this.master);
    src.start();
  }

  // Wasser-Aufschlag: harter Klatsch + Spritzrauschen + gluckernder Nachhall (k = Stärke 0..1, big = Heli)
  splash(k, big, att = 1) {
    const ctx = this.ctx, t = ctx.currentTime;
    const burst = (dur, f0, f1, type, vol, q = 0.7, delay = 0) => {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const flt = ctx.createBiquadFilter(); flt.type = type; flt.Q.value = q;
      flt.frequency.setValueAtTime(f0, t + delay); flt.frequency.exponentialRampToValueAtTime(f1, t + delay + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.exponentialRampToValueAtTime(vol, t + delay + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      src.connect(flt).connect(g).connect(this.master); src.start(t + delay, Math.random()); src.stop(t + delay + dur + 0.05);
    };
    const v = Math.min(1, 0.25 + k) * att;
    burst(0.12, big ? 2500 : 5000, big ? 300 : 900, 'lowpass', 0.9 * v);                    // Klatsch
    burst(big ? 1.6 : 0.6, big ? 4000 : 7000, big ? 600 : 1500, 'bandpass', 0.55 * v, 0.6, 0.03);   // Spritzwasser
    burst(big ? 1.2 : 0.4, big ? 400 : 900, big ? 120 : 300, 'lowpass', 0.6 * v, 1.5, 0.08);   // Wasserschwall / Plumps
    for (let i = 0; i < (big ? 6 : 3); i++)                                                    // Tropfen / Gluckern
      burst(0.05, 1200 + Math.random() * 2500, 600 + Math.random() * 800, 'bandpass', 0.18 * v, 8, 0.25 + Math.random() * (big ? 1.2 : 0.5));
  }

  send(motors, blades, gain, vrs, doppler) {
    if (this.motors) this.motors.port.postMessage({ motors, blades, gain, vrs, doppler });
  }

  silence() {
    if (!this.ctx) return;
    this.send([0, 1, 2, 3].map(() => ({ f: 0, load: 0, dmg: 0 })), 3, 0, 0, 1);
    if (this.motors) this.motors.port.postMessage({ heli: null, gain: 0, doppler: 1 });
    if (this.wind) this.wind.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    for (const l of [this.spray, this.whistle]) if (l) l.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    if (this.underLP) this.underLP.frequency.setTargetAtTime(20000, this.ctx.currentTime, 0.05);
  }

  // Wird jeden Frame während des Flugs aufgerufen
  update(f, dt) {
    if (!this.ctx) return;
    this.setVolume();
    const sim = f.sim, p = f.params, t = this.ctx.currentTime;
    const tPer = p.mass * 9.81 * Math.max(2, p.tw) / 4;
    const speed = sim.vel.length();
    // Entfernung + Doppler (Verfolger-/Sichtflug-Kamera)
    let att = 1, doppler = 1;
    if (f.camMode !== 'fpv') {
      const d = sim.pos.clone().sub(f.camera.position);
      const dist = Math.max(0.5, d.length());
      att = f.camMode === 'los' ? 1 / (1 + dist / 10) : 1 / (1 + dist / 6);
      const vr = sim.vel.dot(d.normalize());
      doppler = 343 / (343 + Math.max(-150, Math.min(150, vr)));
    }
    if (f.heli) {
      this.motors && this.motors.port.postMessage({ heli: { nr: sim.Nr / 51.2, tr: sim.omega[1] / (51.2 * 5.6), load: Math.min(1.5, Math.max(0, sim.T) / 12300),
        turb: sim.spool, dmg: 1 - Math.min(...sim.propHealth), vrs: sim.vrs || 0 }, gain: 0.9 * att * (f.camMode === 'fpv' ? 0.7 : 1), doppler, inside: f.camMode === 'fpv' });
      if (this.motorLP) this.motorLP.frequency.setTargetAtTime(f.camMode === 'fpv' ? 2200 : f.camMode === 'los' ? 2500 + 6000 * att : 9000, t, 0.1);
    } else {
    const motors = [0, 1, 2, 3].map((i) => ({
      f: sim.omega[i] / (2 * Math.PI),
      load: Math.min(1, sim.thrust[i] / tPer),
      dmg: 1 - (sim.propHealth ? sim.propHealth[i] : 1),
    }));
    this.send(motors, p.blades || 3, 0.9 * att * (p.D < 0.09 ? 0.8 : 1), sim.vrs || 0, doppler);
    if (this.motorLP) this.motorLP.frequency.setTargetAtTime(f.camMode === 'los' ? 2500 + 6000 * att : 9000, t, 0.1);
    }
    // Böen: langsam schwankende Windstärke, im Cockpit/FPV deutlicher als von außen
    this.gustT -= dt;
    if (this.gustT <= 0) { this.gustT = 0.6 + Math.random() * 2.2; this.gustTarget = 0.75 + Math.random() * 0.6; }
    this.gust += ((this.gustTarget || 1) - this.gust) * Math.min(1, dt * 1.5);
    const wv = (speed / 40) ** 1.5 * this.gust, camF = f.camMode === 'los' ? 0.15 : f.heli && f.camMode === 'fpv' ? 0.55 : 1;
    if (this.wind) {
      this.wind.src.playbackRate.setTargetAtTime(0.45 + Math.min(1.5, speed / 45), t, 0.05);
      this.wind.flt.frequency.setTargetAtTime(300 + speed * 25 * this.gust, t, 0.05);
      this.wind.g.gain.setTargetAtTime(Math.min(0.6, wv) * camF, t, 0.05);
    }
    if (this.whistle) {
      this.whistle.flt.frequency.setTargetAtTime(500 + speed * 28 + 200 * this.gust, t, 0.08);
      this.whistle.g.gain.setTargetAtTime(Math.min(0.12, Math.max(0, speed - 12) / 400) * this.gust * camF, t, 0.08);
    }
    // Wasser: Aufschlag, Gischt unter dem Rotor-Abwind, Bugwelle, Unterwasser-Dumpf
    const wl = f.world && f.world.coll.water;
    if (sim.splashSnd) { this.splash(sim.splashSnd, !!f.heli, Math.max(att, 0.35)); sim.splashSnd = 0; }
    let sprayV = 0;
    if (wl != null) {
      if (f.heli && sim.Nr > 15) { const h = sim.pos.y + 1.3 - wl, lim = 9; if (h > 0 && h < lim) sprayV = (1 - h / lim) * Math.min(1.5, Math.max(0, sim.T) / 12300) * (sim.Nr / 51.2) * 0.45; }
      const hs = Math.hypot(sim.vel.x, sim.vel.z);
      if ((sim.wet || 0) > 0.01) sprayV += Math.min(0.5, hs / 20) * (f.heli ? 1 : 0.5);
      if (sim.rotorSpray > 0) sprayV += 0.6;
    }
    if (this.spray) {
      this.spray.flt.frequency.setTargetAtTime(1200 + 1800 * Math.min(1, sprayV), t, 0.1);
      this.spray.g.gain.setTargetAtTime(Math.min(0.7, sprayV) * Math.max(att, 0.3), t, 0.12);
    }
    const under = (f.fx?.uUnder || 0) > 0.5;
    if (this.underLP) {
      this.underLP.frequency.setTargetAtTime(under ? 380 : 20000, t, under ? 0.04 : 0.15);
      if (under && !pvUnder(this)) this.splash(0.4, !!f.heli, 0.6);
      this._under = under;
    }

    // Ereignisse
    const pv = this.prev;
    if (sim.armed && !pv.armed) this.play('arm', 0.6);
    if (!sim.armed && pv.armed && !sim.crashed) this.play('disarm', 0.5);
    if (sim.propHit) { sim.propHit = false; this.play('hit', 0.6 * att, 1.6 + Math.random() * 0.4); }
    if (sim.crashed && !pv.crashed) this.play('crash', 0.9 * Math.max(att, 0.3), 0.9 + Math.random() * 0.2);
    else if (sim.impact > 1.2 && (pv.impactCd || 0) <= 0) { this.play('hit', Math.min(1, sim.impact / 6) * att, 0.8 + Math.random() * 0.4); pv.impactCd = 0.15; }
    pv.impactCd = (pv.impactCd || 0) - dt;
    if (f.race) {
      if (pv.next !== undefined && f.race.next !== pv.next) this.play(f.race.lap !== pv.lap ? 'lap' : 'gate', 0.7);
      pv.next = f.race.next; pv.lap = f.race.lap;
    }
    // Analoges Rauschen: Störgeräusche im Videoempfänger
    const n = f.fx?.uNoise || 0;
    this.glitchT -= dt;
    if (n > 0.35 && this.glitchT <= 0 && !p.digital) { this.play('glitch', n * 0.35, 0.7 + Math.random() * 0.6); this.glitchT = 0.15 + Math.random() * (1.2 - n); }
    pv.armed = sim.armed; pv.crashed = sim.crashed;
  }
}
