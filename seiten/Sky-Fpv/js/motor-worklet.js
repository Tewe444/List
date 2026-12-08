// Sky FPV – Motor-Synthese im Audio-Thread (AudioWorklet)
// Pro Motor: Blattfrequenz mit Obertönen (Propeller-Brummen), Motorpfeifen (elektrische Frequenz),
// rotierendes Luftrauschen (vom Blatt "zerhackt"), Unwucht-Rattern bei beschädigten Props,
// Flattern im Wirbelring. Werte kommen ~60x pro Sekunde vom Spiel und werden geglättet.
class MotorProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.m = [0, 1, 2, 3].map((i) => ({ f: 0, ft: 0, load: 0, lt: 0, dmg: 0, ph: Math.random(), pe: Math.random(), lp: 0, hp: 0, hpx: 0, det: 1 + (i - 1.5) * 0.004 }));
    this.blades = 3; this.gain = 0; this.gt = 0; this.vrs = 0; this.doppler = 1; this.lpOut = 0; this.t = 0;
    this.port.onmessage = (e) => {
      const d = e.data;
      if ('heli' in d) { this.heli = d.heli; this.gt = d.gain; this.doppler = d.doppler; this.inside = d.inside; return; }
      this.heli = null;
      d.motors.forEach((mm, i) => { this.m[i].ft = mm.f; this.m[i].lt = mm.load; this.m[i].dmg = mm.dmg; });
      this.blades = d.blades; this.gt = d.gain; this.vrs = d.vrs; this.doppler = d.doppler;
    };
  }

  process(_in, outputs) {
    const out = outputs[0][0];
    const sr = sampleRate, ny = sr * 0.45;
    const sm = 1 - Math.exp(-1 / (sr * 0.012));    // ~12 ms Glättung
    if (this.heli) { this.processHeli(out, sr, sm); for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out); return true; }
    for (let n = 0; n < out.length; n++) {
      this.gain += (this.gt - this.gain) * sm;
      this.t += 1 / sr;
      let s = 0;
      for (const m of this.m) {
        m.f += (m.ft - m.f) * sm;
        m.load += (m.lt - m.load) * sm;
        const fr = m.f * this.doppler * m.det;
        if (fr < 2) continue;
        m.ph = (m.ph + fr / sr) % 1;
        const bp = (m.ph * this.blades) % 1;
        const fb = fr * this.blades;
        // Propeller: Obertonreihe der Blattfrequenz (bandbegrenzt)
        let tone = 0;
        for (let k = 1; k <= 7; k++) {
          if (fb * k > ny) break;
          tone += Math.sin(6.2831853 * k * bp) / Math.pow(k, 1.15);
        }
        // Unwucht / beschädigter Prop: Amplitudenmodulation mit der Drehfrequenz
        const am = 1 + (0.08 + m.dmg * 0.9) * Math.sin(6.2831853 * m.ph) + this.vrs * 0.5 * Math.sin(6.2831853 * this.t * (9 + fr * 0.002));
        // Motorpfeifen: elektrische Frequenz (7 Polpaare), leise, lastabhängig
        m.pe = (m.pe + fr * 7 / sr) % 1;
        const whine = fr * 7 < ny ? Math.sin(6.2831853 * m.pe + 0.6 * Math.sin(6.2831853 * bp)) : 0;
        // Luftrauschen, vom Blatt zerhackt
        const wn = Math.random() * 2 - 1;
        const a = Math.min(0.95, fb * 6 / sr);
        m.lp += (wn - m.lp) * a;
        const hpv = m.lp - m.hpx; m.hpx += hpv * 0.02;
        const chop = 0.55 + 0.45 * Math.sin(3.14159 * bp) ** 2;
        const air = hpv * chop;
        const level = Math.min(1, fr / 120);
        s += level * ((0.35 + 0.65 * m.load) * tone * 0.22 * am + whine * (0.02 + 0.05 * m.load) + air * (0.12 + 0.5 * m.load + this.vrs * 0.3));
      }
      s *= this.gain;
      this.lpOut += (s - this.lpOut) * 0.6;
      out[n] = Math.tanh(this.lpOut * 1.4) * 0.8;
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out);
    return true;
  }
}
// Helikopter: Blattschlag (5 Blätter, ~41 Hz Grundton als dumpfes "Wop"), Heckrotor-Brummen,
// Turbinenpfeifen (Ng), Luftrauschen; Unwucht bei beschädigten Blättern, Flattern im Wirbelring.
MotorProcessor.prototype.processHeli = function (out, sr, sm) {
  const h = this.heli, H = (this.H ||= { nr: 0, tr: 0, load: 0, turb: 0, ph: 0, tph: 0, wph: 0, w2: 0, lp: 0, lp2: 0, hp: 0 });
  for (let n = 0; n < out.length; n++) {
    this.gain += (this.gt - this.gain) * sm;
    H.nr += (h.nr - H.nr) * sm * 0.3; H.tr += (h.tr - H.tr) * sm * 0.3; H.load += (h.load - H.load) * sm; H.turb += (h.turb - H.turb) * sm * 0.2;
    const fr = 8.15 * H.nr * this.doppler;                         // Rotor-Drehfrequenz (Hz)
    H.ph = (H.ph + fr / sr) % 1;
    const bp = (H.ph * 5) % 1;
    // Blattschlag: kurzer, tiefer Impuls je Blattdurchgang
    const env = Math.exp(-bp * (9 - 4 * H.load));
    const wn = Math.random() * 2 - 1;
    H.lp += (wn - H.lp) * 0.08; H.lp2 += (H.lp - H.lp2) * 0.08;
    const slap = env * (Math.sin(6.2831853 * bp * 1.5) * 0.7 + H.lp2 * 3.0) * (0.25 + 0.9 * H.load) * Math.min(1, H.nr * 1.4);
    const am = 1 + h.dmg * 0.9 * Math.sin(6.2831853 * H.ph) + h.vrs * 0.6 * Math.sin(6.2831853 * n / sr * 7);
    // Heckrotor (5,6x, 2 Blätter)
    H.tph = (H.tph + 8.15 * 5.6 * H.tr * this.doppler / sr) % 1;
    const tb = (H.tph * 2) % 1;
    const tail = (Math.sin(6.2831853 * tb) + 0.4 * Math.sin(6.2831853 * 2 * tb)) * 0.08 * Math.min(1, H.tr);
    // Turbine: Pfeifen + Brummen
    H.wph = (H.wph + (900 + 2600 * H.turb) * this.doppler / sr) % 1;
    H.w2 = (H.w2 + (120 + 300 * H.turb) / sr) % 1;
    const turb = (Math.sin(6.2831853 * H.wph) * 0.03 + Math.sin(6.2831853 * H.w2) * 0.05) * H.turb * (this.inside ? 1.6 : 1);
    const hpv = wn - H.hp; H.hp += hpv * 0.05;
    const air = hpv * 0.05 * H.nr * (0.6 + 0.6 * Math.sin(3.14159 * bp) ** 2);
    let s = (slap * am + tail + turb + air) * this.gain;
    this.lpOut += (s - this.lpOut) * 0.6;
    out[n] = Math.tanh(this.lpOut * 1.3) * 0.85;
  }
};
registerProcessor('skyfpv-motors', MotorProcessor);
