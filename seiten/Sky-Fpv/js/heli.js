// Sky FPV – Helikopter-Modus (Preset, nicht in der Werkstatt)
// Eigene Physik: Blattelement-/Strahltheorie für den Hauptrotor (Collective -> Blattanstellwinkel),
// Rotordrehzahl mit Turbine + Regler (Drehzahlabfall bei Überlast, Autorotation ohne Triebwerk),
// Taumelscheibe/Blattschlagen (Cyclic kippt die Rotorebene), Heckrotor gegen das Drehmoment,
// Bodeneffekt, Wirbelringstadium, Querströmungseffekt, Seitenflosse. Steuerung über dasselbe FPV-Radio.
// Rotorblätter gehen einzeln kaputt (Spitze angeschlagen -> Unwucht/Vibration, Bruch -> Blatt fliegt weg),
// Heckrotor kann abschlagen (-> Drehen um die Hochachse).
import * as THREE from 'three';
import { loadModel } from './assets.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const RHO = 1.225, G = 9.81;
const clamp = THREE.MathUtils.clamp, rad = THREE.MathUtils.degToRad;
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();

export const HELI_BUILD = { name: 'MH-6 Helikopter', heli: true };

export function heliParams() {
  return {
    heli: true, flyable: true, digital: true, mass: 1250, cells: 1, cap: 1, tw: 2.2, flightMin: 14,
    I: new THREE.Vector3(2200, 2000, 700),      // Nicken (x), Gieren (y), Rollen (z)
    R: 4.1, Nb: 5, sigma: 0.066, a: 5.8, cd0: 0.011, twist: -0.14, Om0: 51.2, Ir: 700,
    Pmax: 400e3, hubY: 1.29, Khub: 30000, trArm: 4.565, trMax: 2600,
    blades: 5, D: 8.2,
  };
}

// Kontaktpunkte (Körperkoordinaten: x rechts, y oben, z hinten), Ursprung = Schwerpunkt
const SKID = [[0.95, -1.4, -1.05], [-0.95, -1.4, -1.05], [0.95, -1.4, 0.75], [-0.95, -1.4, 0.75], [0.95, -1.25, -1.55], [-0.95, -1.25, -1.55]];
const BODY = [[0, -0.1, -1.0, 0.72], [0, 0.05, 0.1, 0.8], [0, 0.65, 0.5, 0.45], [0, 0.35, 2.2, 0.25], [0, 0.4, 3.4, 0.2], [0, 0.8, 4.6, 0.4], [0, -0.3, 4.6, 0.12]];

export class HeliSim {
  constructor(params, settings) {
    this.p = params; this.s = settings;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.w = new THREE.Vector3();
    this.omega = [0, 0, 0, 0]; this.thrust = [0, 0, 0, 0];
    this.beta = new THREE.Vector3(); this.integ = new THREE.Vector3();
    this.events = [];
    this.reset(new THREE.Vector3(), 0);
  }

  reset(pos, yaw) {
    this.pos.copy(pos); this.vel.set(0, 0, 0); this.w.set(0, 0, 0);
    this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.Nr = 0; this.vi = 0; this.psi = 0; this.trPsi = 0; this.spool = 0; this.coll = 0;
    this.beta.set(0, 0, 0); this.integ.set(0, 0, 0);
    this.armed = false; this.crashed = false; this.time = 0; this.impact = 0; this.vibration = 0; this.vrs = 0;
    this.propHealth = [1, 1, 1, 1, 1]; this.bladeCd = [0, 0, 0, 0, 0]; this.tailHealth = 1; this.tailCd = 0;
    this.fuel = 1; this.soc = 1; this.used = 0; this.volt = 0; this.amps = 0; this.brownout = false;
    this.T = 0; this.Q = 0; this.power = 0; this.trT = 0; this.ctl = { roll: 0, pitch: 0, yaw: 0, coll: 0 };
    this.turtleActive = false; this.n = 0; this.ground = -1e9; this.thrustSum = 0;
    this.omega.fill(0); this.events.length = 0; this.splash = 0; this.wet = 0;
    this.resetN = (this.resetN || 0) + 1;
  }

  liftOf(i) { const h = this.propHealth[i]; return h < 0.15 ? 0.05 : Math.pow(h, 1.5); }

  step(dt, input, world) {
    const p = this.p, s = this.s, Om0 = p.Om0;
    const ctl = this.ctl;
    ctl.roll = input.roll; ctl.pitch = input.pitch; ctl.yaw = input.yaw;
    // ---------- Triebwerk + Rotordrehzahl
    const engineOn = this.armed && !this.crashed && this.fuel > 0;
    this.spool = engineOn ? Math.min(1, this.spool + dt / 5) : Math.max(0, this.spool - dt / 3);
    this.coll += (clamp(input.thr, 0, 1) - this.coll) * Math.min(1, dt * 10);
    ctl.coll = this.coll;
    const th0 = s.mode3d ? rad(40 * (this.coll - 0.5)) : rad(2 + 22 * this.coll);   // 3D: Mitte = 0° Pitch, unten = negativer Pitch (Rückwärtsschub)
    const Om = this.Nr, OR = Math.max(1, Om * p.R), A = Math.PI * p.R * p.R;
    const qi = _q.copy(this.q).invert();
    const vb = _v.copy(this.vel).applyQuaternion(qi);
    // Rotorebene (gekippt durch Cyclic/Blattschlagen)
    const nb = _v2.set(-Math.sin(this.beta.z), 1, Math.sin(this.beta.x)).normalize();
    const vzUp = vb.dot(nb);
    const vinX = vb.x - nb.x * vzUp, vinZ = vb.z - nb.z * vzUp;
    const vin = Math.hypot(vinX, vinZ), mu = vin / OR;
    let lift = 0; for (let i = 0; i < 5; i++) lift += this.liftOf(i); lift /= 5;
    const lam = (this.vi + vzUp) / OR;                           // Steigen erhöht den Durchfluss, Sinken treibt den Rotor an
    const sa2 = p.sigma * p.a / 2;
    let Ct = sa2 * (th0 * (1 / 3 + mu * mu / 2) + p.twist / 4 * (1 + mu * mu) - lam / 2);
    Ct = clamp(Ct, s.mode3d ? -p.sigma * 0.1 : -0.004, p.sigma * 0.14);                       // Strömungsabriss am Blatt
    // Bodeneffekt
    this.ground = world ? world.groundHeight(this.pos.x, this.pos.z) : -1e9;
    const hz = Math.max(0.3, this.pos.y + p.hubY - this.ground);
    const ge = 1 + 0.22 * Math.max(0, 1 - hz / (1.6 * p.R)) ** 2;
    // Wirbelringstadium: schnelles senkrechtes Sinken ohne Vorwärtsfahrt
    const vh = Math.sqrt(Math.max(1, Math.abs(this.T)) / (2 * RHO * A));
    const d = -vzUp / vh;
    const vrs = d > 0.35 && d < 1.7 ? Math.sin(Math.PI * (d - 0.35) / 1.35) * Math.max(0, 1 - vin / (0.9 * vh)) : 0;
    this.vrs = vrs;
    const T = Ct * RHO * A * OR * OR * lift * ge * (1 - 0.35 * vrs) * (Om > 2 ? 1 : 0);
    this.T = T;
    // induzierte Geschwindigkeit (Strahltheorie, mit Einlaufdynamik)
    const vh2 = Math.abs(T) / (2 * RHO * A);
    const Vt = Math.hypot(vin, this.vi + vzUp);
    const viT = Math.sign(T) * vh2 / Math.max(Vt, 0.6 * Math.sqrt(vh2) + 1e-3);
    this.vi += (viT - this.vi) * Math.min(1, dt / 0.12);
    // Drehmoment: Profilwiderstand + induzierter Anteil (negativ im Sinkflug -> Autorotation)
    const Cq = p.sigma * p.cd0 / 8 * (1 + 4.6 * mu * mu) * (1 + 1.5 * (1 - lift)) + lam * Ct + vrs * 0.0004;
    const Q = Cq * RHO * A * OR * OR * p.R * (Om > 0.5 ? 1 : 0);
    this.Q = Q;
    const Qtr = Math.abs(this.trT) * 0.06;
    const Pav = p.Pmax * this.spool;
    const Qgov = Q + Qtr + p.Ir * (Om0 * this.spool - Om) * 4;
    const Qe = engineOn ? clamp(Qgov, 0, Pav / Math.max(Om, 6)) : 0;
    this.power = Qe * Om;
    this.Nr = clamp(Om + (Qe - Q - Qtr - 20 - 1.2 * Om) / p.Ir * dt, 0, Om0 * 1.25);
    this.psi = (this.psi + this.Nr * dt) % (Math.PI * 2);
    this.trPsi = (this.trPsi + this.Nr * 5.6 * dt) % (Math.PI * 2);
    this.fuel = Math.max(0, this.fuel - dt * (0.25 + 0.75 * this.power / p.Pmax) / (p.flightMin * 60 * 0.7));
    this.soc = this.fuel; this.used = (1 - this.fuel) * 100;
    this.omega[0] = this.Nr; this.omega[1] = this.Nr * 5.6 * this.tailHealth; this.omega[2] = this.coll * 100; this.omega[3] = 0;

    // ---------- Stabilitätssystem (SAS) -> Sollkippung der Rotorebene + Heckrotorschub
    const sp = new THREE.Vector3();
    const f = (x) => x * (0.45 + 0.55 * x * x);
    if (s.angleMode) {
      const e = new THREE.Matrix4().makeRotationFromQuaternion(this.q).elements;
      const roll = Math.asin(clamp(-e[1], -1, 1)), pitch = Math.asin(clamp(-e[9], -1, 1));
      sp.z = clamp(-(input.roll * rad(32) - roll) * 2.5, -1.3, 1.3);
      sp.x = clamp((-input.pitch * rad(25) - pitch) * 2.5, -1, 1);
    } else {
      sp.z = -f(input.roll) * rad(75);
      sp.x = -f(input.pitch) * rad(55);
    }
    sp.y = -f(input.yaw) * rad(85);
    const err = sp.clone().sub(this.w);
    const live = this.armed && !this.crashed;
    if (live && this.Nr > Om0 * 0.6) this.integ.addScaledVector(err, dt).clampLength(0, 0.6);
    const Kb = p.Khub * (this.Nr / Om0) ** 2 + Math.max(0, T) * p.hubY + 1;
    const Kd = { x: 5000, z: 3000 };
    const muF = -vb.z / OR, muS = vb.x / OR;
    const fb = 2 * (4 / 3 * th0 - lam) * 0.3;          // Blattschlagen nach hinten/seitlich mit Fahrt
    let bx = 0, bz = 0;
    if (live) {
      bx = (p.I.x * (4 * err.x + 3 * this.integ.x) + Kd.x * this.w.x) / Kb - muF * fb * 0.85;
      bz = (p.I.z * (5 * err.z + 3 * this.integ.z) + Kd.z * this.w.z) / Kb - muS * fb * 0.85;
    }
    // Rotormast leicht nach links geneigt: gleicht den Seitenschub des Heckrotors aus (kein Wegdriften)
    const mast = T > 500 ? clamp(this.trT / T, -0.08, 0.08) : 0;
    bx = clamp(bx, -0.14, 0.14) + muF * fb; bz = clamp(bz, -0.12, 0.12) + muS * fb + mast;
    this.mast = mast;
    this.beta.x += (bx - this.beta.x) * Math.min(1, dt / 0.05);
    this.beta.z += (bz - this.beta.z) * Math.min(1, dt / 0.05);
    // Heckrotor: Gegenmoment + Gierregelung (Pedale)
    const trEff = (this.tailHealth < 0.2 ? 0 : this.tailHealth) * (this.Nr / Om0) ** 2;
    let trCmd = 0;
    if (live) trCmd = (Q + p.I.y * (4 * err.y + 2 * this.integ.y) + 2500 * this.w.y) / p.trArm;
    else trCmd = Q * 0.9 / p.trArm;
    this.trT = clamp(trCmd, -p.trMax, p.trMax) * trEff;

    // ---------- Kräfte (Körper)
    const nbx = _v2.x, nby = _v2.y, nbz = _v2.z;
    const Fb = new THREE.Vector3(nbx * T, nby * T, nbz * T);
    Fb.x += this.trT;                                             // Heckrotorschub (Querversatz)
    // Unwucht durch beschädigte Blätter (1/U)
    const M = new THREE.Vector3();
    let imbX = 0, imbZ = 0, liftX = 0, liftZ = 0;
    for (let i = 0; i < 5; i++) {
      const a = this.psi + i * Math.PI * 2 / 5, c = Math.cos(a), sn = Math.sin(a);
      const dm = 1 - this.propHealth[i], dl = 1 - this.liftOf(i);
      imbX -= dm * c; imbZ += dm * sn; liftX += dl * sn; liftZ += dl * c;
    }
    const Fimb = 0.06 * 25 * 1.8 * this.Nr * this.Nr;
    Fb.x += imbX * Fimb; Fb.z += imbZ * Fimb;
    const Tn = p.mass * G / 5 * 0.7 * p.R * 0.35 * (this.Nr / Om0) ** 2;
    M.x -= liftX * Tn; M.z -= liftZ * Tn;
    this.vibration = clamp((1 - lift) * 2.5 + Math.hypot(imbX, imbZ) * 0.6 + vrs * 0.4 + (this.tailHealth < 0.2 ? 0.3 : 0), 0, 3);
    // Rumpfwiderstand + Seitenflosse
    const sp2 = vb.length();
    Fb.x -= 0.5 * RHO * 5.5 * sp2 * vb.x;
    Fb.y -= 0.5 * RHO * 8.0 * sp2 * vb.y;
    Fb.z -= 0.5 * RHO * 1.3 * sp2 * vb.z;
    M.y -= 0.5 * RHO * 1.1 * sp2 * vb.x * 4.4;                     // Seitenflosse: Nase in den Fahrtwind
    // Höhenleitwerk: Nicken mit Fahrt dämpfen
    M.x += -0.5 * RHO * 1.2 * sp2 * (vb.y + this.w.x * 4.2) * 4.2 * 0.4;
    // Rotormomente
    M.x += Kb * this.beta.x - Kd.x * this.w.x;
    M.z += Kb * (this.beta.z - (this.mast || 0)) - Kd.z * this.w.z;      // Mastneigung ist eingebaut -> kein Rollmoment
    M.y += -Q * (this.Nr > 0.5 ? 1 : 0) + this.trT * p.trArm - 900 * this.w.y;
    const F = Fb.applyQuaternion(this.q);
    F.y -= p.mass * G;
    this.vel.addScaledVector(F, dt / p.mass);
    this.pos.addScaledVector(this.vel, dt);
    const I = p.I, w = this.w;
    M.sub(new THREE.Vector3().crossVectors(w, new THREE.Vector3(I.x * w.x, I.y * w.y, I.z * w.z)));
    w.x += M.x / I.x * dt; w.y += M.y / I.y * dt; w.z += M.z / I.z * dt;
    const wq = new THREE.Quaternion(w.x * dt * 0.5, w.y * dt * 0.5, w.z * dt * 0.5, 0);
    const dq = this.q.clone().multiply(wq);
    this.q.set(this.q.x + dq.x, this.q.y + dq.y, this.q.z + dq.z, this.q.w + dq.w).normalize();
    for (let i = 0; i < 5; i++) this.bladeCd[i] -= dt;
    this.tailCd -= dt;
    if (world) { this.collide(world); this.waterForces(world, dt); }
    this.thrustSum = T; this.thrust[0] = T;
    this.time += dt; this.n++;
  }

  // Wasser: Kabine schwimmt (Auftrieb bis 1,6x Gewicht, wenn ganz eingetaucht) -> Heli liegt halb im Wasser
  // und kann wieder abheben. Harter Aufschlag = Absturz, Rotorkopf unter Wasser = Triebwerk/Rotor aus.
  waterForces(world, dt) {
    const wl = world.water, p = this.p;
    if (wl === null || wl === undefined || this.pos.y - wl > 6) { this.wet = 0; return; }
    let sub = 0;
    const qi = this.q.clone().invert();
    // Auftriebs-Gewicht und angeströmte Fläche (m²) je Rumpfpunkt; Kufen tragen kaum, bremsen aber
    const W = [0.42, 0.36, 0.1, 0.03, 0.02, 0.03, 0.0], A = [2.4, 2.6, 0.8, 0.35, 0.3, 0.5, 0.1];
    const pts = BODY.map((b, i) => [...b, W[i], A[i]]).concat(SKID.map((s) => [s[0], s[1], s[2], 0.08, 0.004, 0.3]));
    const vin = Math.max(0, -this.vel.y), F = new THREE.Vector3(), M = new THREE.Vector3(), r = new THREE.Vector3(), vp = new THREE.Vector3();
    for (const [x, y, z, r0, wgt, area] of pts) {
      r.set(x, y, z);
      const c = r.clone().applyQuaternion(this.q).add(this.pos);
      const f = clamp((wl - (c.y - r0)) / (2 * r0), 0, 1);
      if (!f) continue;
      sub += f * wgt;
      const f1 = new THREE.Vector3(0, 1.6 * p.mass * G * wgt * f, 0);
      // Wasserwiderstand quadratisch (ρ=1000): senkrecht stumpf (Cd 1.0), längs/seitlich etwas schlanker
      vp.copy(this.w).applyQuaternion(this.q).cross(c.clone().sub(this.pos)).add(this.vel);
      const sp = vp.length();
      if (sp > 1e-3) {
        const cd = 0.45 + 0.55 * Math.abs(vp.y) / sp;
        f1.addScaledVector(vp, -0.5 * 1000 * cd * area * f * sp);
      }
      F.add(f1);
      M.add(new THREE.Vector3().crossVectors(r, f1.clone().applyQuaternion(qi)));
    }
    if (sub > 0) {
      if (!this.wet) {
        // Aufschlag: mitbewegte Wassermasse bremst schlagartig (Slam), harter Aufprall = Absturz
        this.impact = Math.max(this.impact, vin);
        if (this.armed && this.s.crashSpeed < 1e3 && vin > this.s.crashSpeed * 0.8) { this.crashed = true; this.armed = false; }
        this.splash = Math.min(1, 0.15 + (vin + 0.3 * Math.hypot(this.vel.x, this.vel.z)) / 14);
        this.vel.y *= 0.55;
      }
      // Kräfte begrenzen, damit der Widerstand die Bewegung nie umkehrt (semi-implizit)
      const dv = F.clone().multiplyScalar(dt / p.mass);
      const vmax = this.vel.length() + G * dt * 2;
      if (dv.length() > vmax) dv.setLength(vmax);
      this.vel.add(dv);
      this.w.x += clamp(M.x / p.I.x * dt, -Math.abs(this.w.x) - 0.05, Math.abs(this.w.x) + 0.05);
      this.w.y += clamp(M.y / p.I.y * dt, -Math.abs(this.w.y) - 0.05, Math.abs(this.w.y) + 0.05);
      this.w.z += clamp(M.z / p.I.z * dt, -Math.abs(this.w.z) - 0.05, Math.abs(this.w.z) + 0.05);
      this.w.multiplyScalar(Math.exp(-1.5 * sub * dt));
    }
    // Rotorblätter schlagen ins Wasser (Scheibe tief/schräg über der Oberfläche)
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q);
    const hub = up.clone().multiplyScalar(p.hubY).add(this.pos);
    const low = hub.y - p.R * Math.sqrt(Math.max(0, 1 - up.y * up.y));
    if (wl > low && this.Nr > 6) {
      this.damageBlade(Math.floor(Math.random() * 5), 0.05 + 0.2 * this.Nr / p.Om0);
      this.Nr *= Math.exp(-6 * dt);
      this.rotorSpray = Math.min(1, this.Nr / p.Om0 + 0.2);
    } else this.rotorSpray = 0;
    if (wl > hub.y - 0.2) {                                         // Rotorkopf unter Wasser
      this.Nr *= Math.exp(-4 * dt);
      if (this.armed) { this.crashed = true; this.armed = false; }
    }
    this.wet = sub;
  }

  bladeAt(az) {
    let best = 0, bd = 9;
    for (let i = 0; i < 5; i++) {
      let d = Math.abs(((this.psi + i * Math.PI * 2 / 5 - az) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  damageBlade(i, amt) {
    if (!this.s.propDamage || this.bladeCd[i] > 0 || this.propHealth[i] <= 0) return;
    const before = this.propHealth[i];
    this.propHealth[i] = Math.max(0, before - amt);
    this.bladeCd[i] = 0.06; this.propHit = true;
    if (before >= 0.15 && this.propHealth[i] < 0.15) this.events.push({ t: 'blade', i });
  }

  collide(world) {
    const p = this.p;
    const pts = [];
    for (const [x, y, z] of SKID) pts.push([x, y + 0.05, z, 0.05, 'skid']);
    for (const [x, y, z, r] of BODY) pts.push([x, y, z, r, 'body']);
    pts.push([-0.34, 0.41, 4.565, 0.75, 'tail']);
    if (this.n % 4 === 0 && this.Nr > 3) {
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8, r = k % 2 ? 2.6 : p.R - 0.1;
        pts.push([r * Math.cos(a), p.hubY - 0.05, -r * Math.sin(a), 0.12, 'rotor', a, r]);
      }
    }
    const Rm = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(this.q));
    const Iinv = new THREE.Matrix3().set(1 / p.I.x, 0, 0, 0, 1 / p.I.y, 0, 0, 0, 1 / p.I.z);
    const IinvW = Rm.clone().multiply(Iinv).multiply(Rm.clone().transpose());
    const wW = this.w.clone().applyQuaternion(this.q);
    const upY = _v.set(0, 1, 0).applyQuaternion(this.q).y;
    let maxImpact = 0, bodyImpact = 0, touching = false;
    for (const pt of pts) {
      const [x, y, z, rad_, kind] = pt;
      const r = new THREE.Vector3(x, y, z).applyQuaternion(this.q);
      const c = r.clone().add(this.pos);
      const contacts = world.contacts(c, rad_);
      for (const ct of contacts) {
        if (ct.water) {
          if (kind === 'rotor') { this.damageBlade(this.bladeAt(pt[5]), 0.08 + 0.25 * this.Nr / p.Om0); this.Nr *= 0.985; this.splash = 1; }
          continue;                                                  // Rumpf im Wasser: waterForces()
        }
        const n = ct.n;
        if (kind === 'tail') {
          if (this.tailHealth > 0 && this.tailCd <= 0 && this.Nr > 3 && this.s.propDamage) {
            const before = this.tailHealth;
            this.tailHealth = Math.max(0, this.tailHealth - (0.25 + 0.5 * this.Nr / p.Om0)); this.tailCd = 0.1; this.propHit = true;
            if (before >= 0.2 && this.tailHealth < 0.2) this.events.push({ t: 'tail' });
          }
          continue;
        }
        if (kind === 'rotor') {
          const i = this.bladeAt(pt[5]);
          this.damageBlade(i, 0.18 + 0.55 * this.Nr / p.Om0);
          // Blattschlag: Rotor reißt den Heli herum (gegen die Drehrichtung) und bremst
          const tdir = new THREE.Vector3(Math.sin(pt[5]), 0, Math.cos(pt[5])).applyQuaternion(this.q);
          const J = 25 * this.Nr / p.Om0;
          this.vel.addScaledVector(tdir, J / p.mass * 6);
          this.vel.addScaledVector(n, J / p.mass * 4);
          wW.add(new THREE.Vector3().crossVectors(r, tdir.multiplyScalar(J * 6)).applyMatrix3(IinvW));
          this.Nr *= 0.97;
          continue;
        }
        touching = true;
        this.pos.addScaledVector(n, ct.depth * 0.9);
        const vp = this.vel.clone().add(new THREE.Vector3().crossVectors(wW, r));
        const vn = vp.dot(n);
        if (vn >= 0) continue;
        maxImpact = Math.max(maxImpact, -vn);
        if (kind === 'body') bodyImpact = Math.max(bodyImpact, -vn);
        const rn = new THREE.Vector3().crossVectors(r, n);
        const k = 1 / p.mass + n.dot(new THREE.Vector3().crossVectors(rn.clone().applyMatrix3(IinvW), r));
        const e = Math.abs(vn) > 2 ? 0.2 : 0.02;
        const jn = -(1 + e) * vn / k;
        const vt = vp.clone().addScaledVector(n, -vn);
        const vtl = vt.length();
        const imp = n.clone().multiplyScalar(jn);
        const mu = kind === 'skid' ? 0.45 : 0.6;
        if (vtl > 1e-4) imp.addScaledVector(vt, -Math.min(mu * jn, vtl / k) / vtl);
        this.vel.addScaledVector(imp, 1 / p.mass);
        wW.add(new THREE.Vector3().crossVectors(r, imp).applyMatrix3(IinvW));
      }
    }
    // Bodenkontakt: Restbewegung dämpfen (Kufen stehen ruhig)
    if (touching && this.vel.length() < 0.5) { this.vel.multiplyScalar(0.995); wW.multiplyScalar(0.99); }
    this.w.copy(wW.applyQuaternion(this.q.clone().invert()));
    this.impact = maxImpact;
    const cs = this.s.crashSpeed;
    if (this.armed && cs < 1e3 && (bodyImpact > cs * 0.55 || maxImpact > cs * 0.8 || (touching && upY < 0.35))) this.crashed = true;
    if (this.crashed) this.armed = false;
  }
}

// ----------------------------------------------------------------------------- Modell + Rig
const clone = async (name) => (await loadModel('heli/' + name)).scene.clone(true);

function screenCanvas() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 200;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return { c, g: c.getContext('2d'), tex };
}

export async function assembleHeli() {
  const meta = (await loadModel('heli/mh_body')).info;
  const group = new THREE.Group();
  const body = await clone('mh_body');
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    if (/H_Glass/.test(o.material.name)) {
      o.material = new THREE.MeshStandardMaterial({ name: 'H_Glass', color: 0x9fb0b8, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
      o.castShadow = false; o.renderOrder = 3;
    } else if (o.material.emissive) { o.material.emissive.set(0); o.material.emissiveMap = null; }
  });
  group.add(body);
  const noGlow = (obj) => obj.traverse((o) => { if (o.isMesh && o.material.emissive) { o.material.emissive.set(0); o.material.emissiveMap = null; o.castShadow = true; } });

  // Hauptrotor: Nabe + 5 Blätter (je Blatt eigener Knoten -> Anstellwinkel, Konus, Bruch)
  const rotor = new THREE.Group(); rotor.position.set(...meta.hub);
  const rsrc = await clone('mh_rotor'); noGlow(rsrc);
  const blades = [];
  const kids = [...rsrc.children];
  for (const ch of kids) {
    if (/^Blade/.test(ch.name)) {
      // Azimut aus der Blattrichtung (Euler.y kippt bei >90° um -> Blätter lagen übereinander)
      const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(ch.quaternion);
      const holder = new THREE.Group(); holder.rotation.y = Math.atan2(-dir.z, dir.x);
      ch.rotation.set(0, 0, 0);
      const pitch = new THREE.Group(); pitch.add(ch); holder.add(pitch);
      rotor.add(holder);
      blades.push({ holder, pitch, mesh: ch, broken: false });
    } else rotor.add(ch);
  }
  blades.sort((a, b) => a.holder.rotation.y - b.holder.rotation.y);
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.5, meta.R, 64), new THREE.MeshBasicMaterial({ color: 0x15171a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.0; rotor.add(disc);
  // Drehachse exakt in die Nabenmitte legen (im Modell sitzt die Nabe etwas neben dem Ursprung -> Rotor eierte)
  const hubMesh = rsrc.getObjectByName('Hub') || rotor.children.find((c) => /Hub/.test(c.name));
  if (hubMesh) {
    rotor.updateMatrixWorld(true);
    const c = new THREE.Box3().setFromObject(hubMesh).getCenter(new THREE.Vector3()); rotor.worldToLocal(c); c.y = 0;
    const inner = new THREE.Group(); inner.position.copy(c).negate();
    [...rotor.children].forEach((ch) => { if (ch !== disc) inner.add(ch); });
    rotor.add(inner); rotor.position.add(c);
  }
  group.add(rotor);
  const spin = new THREE.Group(); rotor.add(spin);
  // Heckrotor
  const tail = new THREE.Group(); tail.position.set(...meta.tr);
  const tsrc = await clone('mh_tail'); noGlow(tsrc);
  {   // Heckrotor ebenfalls um seine Mitte drehen (Drehachse = lokale X)
    const c = new THREE.Box3().setFromObject(tsrc).getCenter(new THREE.Vector3()); c.x = 0;
    const tin = new THREE.Group(); tin.position.copy(c).negate(); [...tsrc.children].forEach((ch) => tin.add(ch)); tsrc.add(tin); tail.position.add(c);
  }
  tail.add(tsrc);
  const tdisc = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40), disc.material.clone());
  tdisc.rotation.y = Math.PI / 2; tail.add(tdisc);
  group.add(tail);
  // Steuerorgane (Doppelsteuer: beide Cyclics + Pedalpaare bewegen sich)
  const cyclics = [], pilot = [];
  const pm = (await loadModel('heli/heli_pilot')).info || {};
  meta.cyclics.forEach((c, k) => {
    const piv = new THREE.Group(); piv.position.set(...(k === 0 && pm.cyclic ? pm.cyclic : c));
    cyclics.push(piv); group.add(piv);
  });
  for (const piv of cyclics) { const st = await clone('heli_cyclic'); st.rotation.x = 0.06; piv.add(st); }
  const collG = new THREE.Group(); collG.position.set(...(pm.collective || meta.collective));
  const cl = await clone('heli_collective'); cl.scale.setScalar(0.8); collG.add(cl); group.add(collG);
  const pedals = [];
  for (const c of meta.pedals) {
    const pd = await clone('heli_pedal'); pd.position.set(...c); pd.scale.setScalar(0.9); group.add(pd);
    pedals.push({ obj: pd, z: c[2] });
  }
  // Pilot (aus echtem Körpermodell, geriggt): Hände folgen Cyclic und Collective per 2-Gelenk-IK
  const SHOW_PILOT = false;   // Pilotenkörper ausgeblendet – Steuerknüppel, Collective und Pedale bewegen sich weiter
  const pilotObj = SkeletonUtils.clone((await loadModel('heli/heli_pilot')).scene); if (SHOW_PILOT) { group.add(pilotObj); pilot.push(pilotObj); }
  pilotObj.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
  group.updateMatrixWorld(true);
  const bone = (n) => { let b = null; pilotObj.traverse((o) => { if (o.isBone && o.name === n) b = o; }); return b; };
  const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion()), wp = (o) => o.getWorldPosition(new THREE.Vector3());
  // Gliedmaßen: Arme an Cyclic/Collective, Beine an den Pedalen (Fuß folgt dem Pedalweg)
  const pedalFor = (b) => { const x = wp(b).x; return pedals.slice(0, 2).reduce((m, pd) => (Math.abs(pd.obj.position.x - x) < Math.abs(m.obj.position.x - x) ? pd : m)).obj; };
  const limbs = [['R_up', 'R_fore', 'R_hand', () => cyclics[0], true], ['L_up', 'L_fore', 'L_hand', () => collG, true],
    ['R_thigh', 'R_shin', 'R_foot', (b) => pedalFor(b), false], ['L_thigh', 'L_shin', 'L_foot', (b) => pedalFor(b), false]];
  const arms = limbs.map(([n1, n2, n3, drvF, isArm]) => {
    const up = bone(n1), fo = bone(n2), ha = bone(n3);
    if (!up || !fo || !ha) return null;
    const drv = drvF(ha);
    drv.updateMatrix();
    return { up, fo, ha, drv, isArm, P0: up.position.clone(), S: wp(up), E: wp(fo), W: wp(ha), Qp: wq(up.parent), Qu: wq(up), Qf: wq(fo), Qh: wq(ha), M0: drv.matrix.clone().invert() };
  }).filter(Boolean);
  const _D = new THREE.Matrix4(), _qd = new THREE.Quaternion(), _sc = new THREE.Vector3(), _t = new THREE.Vector3();
  const solveArms = () => {
    for (const A of arms) {
      A.drv.updateMatrix();
      _D.multiplyMatrices(A.drv.matrix, A.M0); _D.decompose(_t, _qd, _sc);
      const W = A.W.clone().applyMatrix4(_D), Qh = _qd.clone().multiply(A.Qh);
      const a = A.E.distanceTo(A.S), b = A.W.distanceTo(A.E);
      let S = A.S;
      const dv = W.clone().sub(S);
      // außer Reichweite: Schulter lehnt sich mit (statt die Hand vom Griff zu reißen)
      const over = A.isArm ? Math.min(0.15, dv.length() - (a + b - 0.01)) : 0;
      if (over > 0) { const sh = dv.clone().setLength(over); S = A.S.clone().add(sh); A.up.position.copy(A.P0).add(sh.applyQuaternion(A.Qp.clone().invert())); dv.sub(dv.clone().setLength(over)); }
      else A.up.position.copy(A.P0);
      const d = Math.min(dv.length(), a + b - 1e-3); dv.normalize();
      const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
      const pole = A.E.clone().sub(A.S); pole.addScaledVector(dv, -pole.dot(dv)).normalize();
      const E = S.clone().addScaledVector(dv, x).addScaledVector(pole, h);
      const qU = new THREE.Quaternion().setFromUnitVectors(A.E.clone().sub(A.S).normalize(), E.clone().sub(S).normalize());
      const Qu = qU.clone().multiply(A.Qu);
      const f0 = A.W.clone().sub(A.E).applyQuaternion(qU).normalize();
      const Qf = new THREE.Quaternion().setFromUnitVectors(f0, W.clone().sub(E).normalize()).multiply(qU).multiply(A.Qf);
      A.up.quaternion.copy(A.Qp.clone().invert().multiply(Qu));
      A.fo.quaternion.copy(Qu.clone().invert().multiply(Qf));
      A.ha.quaternion.copy(Qf.clone().invert().multiply(Qh));
    }
  };
  // Glas-Cockpit-Anzeige über dem Instrumentenbrett (live: Horizont, NR, TQ, Speed, Höhe)
  const scr = screenCanvas();
  const scrMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.172), new THREE.MeshBasicMaterial({ map: scr.tex, toneMapped: false }));
  scrMesh.position.set(meta.eye[0] - 0.17, meta.eye[1] - 0.43, meta.eye[2] - 0.66);
  scrMesh.rotation.x = -0.45;
  group.add(scrMesh);
  group.traverse((o) => { if (o.isMesh && o !== disc && o !== tdisc && o.material.name !== 'H_Glass') { o.castShadow = true; o.receiveShadow = true; } });
  disc.castShadow = tdisc.castShadow = false;

  const debris = [];
  let lastReset = -1;
  let scrT = 0;
  // Instrumententafel im Stil eines echten Kleinhelis: analoge Rundinstrumente + LED-Balkenanzeigen
  const drawScreen = (sim) => {
    const g = scr.g, W = 256, H = 200;
    g.fillStyle = '#1c1d1a'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#262723'; for (let k = 0; k < 6; k++) g.fillRect(0, k * 34, W, 1);
    const e = new THREE.Euler().setFromQuaternion(sim.q, 'YXZ');
    const dial = (cx, cy, r, v, max, label, marks, warnFrom) => {
      g.fillStyle = '#0b0c0b'; g.beginPath(); g.arc(cx, cy, r + 3, 0, 7); g.fill();
      g.strokeStyle = '#555'; g.lineWidth = 2; g.stroke();
      if (warnFrom) { g.strokeStyle = '#c0392b'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r - 3, -Math.PI * 1.25 + 1.5 * Math.PI * warnFrom / max, Math.PI * 0.25); g.stroke(); }
      g.strokeStyle = '#ddd'; g.lineWidth = 1;
      for (let k = 0; k <= marks; k++) { const a = -Math.PI * 1.25 + 1.5 * Math.PI * k / marks; g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7)); g.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2)); g.stroke(); }
      const a = -Math.PI * 1.25 + 1.5 * Math.PI * clamp(v / max, 0, 1);
      g.strokeStyle = '#f4f4f0'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)); g.stroke();
      g.fillStyle = '#ccc'; g.font = '9px monospace'; g.textAlign = 'center'; g.fillText(label, cx, cy + r * 0.55); g.textAlign = 'left';
    };
    // künstlicher Horizont
    const hx = 128, hy = 52, hr = 40;
    g.save(); g.beginPath(); g.arc(hx, hy, hr, 0, 7); g.clip();
    g.translate(hx, hy); g.rotate(-e.z); g.translate(0, e.x * 90);
    g.fillStyle = '#3f74a8'; g.fillRect(-80, -120, 160, 120); g.fillStyle = '#6b4424'; g.fillRect(-80, 0, 160, 120);
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-80, 0); g.lineTo(80, 0); g.stroke();
    for (const k of [-2, -1, 1, 2]) { g.beginPath(); g.moveTo(-10, -k * 15.7); g.lineTo(10, -k * 15.7); g.stroke(); }
    g.restore();
    g.strokeStyle = '#555'; g.lineWidth = 3; g.beginPath(); g.arc(hx, hy, hr + 1, 0, 7); g.stroke();
    g.strokeStyle = '#ffb020'; g.lineWidth = 3; g.beginPath(); g.moveTo(hx - 22, hy); g.lineTo(hx - 7, hy); g.lineTo(hx, hy + 6); g.lineTo(hx + 7, hy); g.lineTo(hx + 22, hy); g.stroke();
    const kt = sim.vel.length() * 1.944, alt = Math.max(0, sim.pos.y - 1.45 - sim.ground) * 3.281;
    dial(42, 52, 36, kt, 160, 'KNOTS', 16, 130);
    dial(214, 52, 36, alt % 1000, 1000, `ALT ${Math.round(alt)}`, 10, 0);
    // LED-Balken: NR, TQ, TOT, FUEL, VSI
    const nr = sim.Nr / 51.2 * 100, tq = sim.power / 400e3 * 100;
    const bars = [['NR', nr, 120, 108, 95], ['TQ', tq, 120, 100, 85], ['TOT', 30 + sim.spool * 40 + tq * 0.35, 120, 100, 90], ['FUEL', sim.fuel * 100, 100, -1, -1], ['N2', sim.spool * 100, 120, 108, 104]];
    bars.forEach(([lb, v, max, red, yel], i) => {
      const x = 16 + i * 48, segs = 14;
      for (let k = 0; k < segs; k++) {
        const sv = (k + 0.5) / segs * max, on = v >= sv;
        let col = '#1fd15a';
        if (lb === 'FUEL') col = sv < 15 ? '#e02a1f' : sv < 30 ? '#f2c230' : '#1fd15a';
        else if (red > 0 && sv > red) col = '#e02a1f'; else if (yel > 0 && sv > yel) col = '#f2c230';
        g.fillStyle = on ? col : '#2a2b27'; g.fillRect(x, 182 - k * 6.4, 22, 5);
      }
      g.fillStyle = '#ccc'; g.font = '9px monospace'; g.fillText(lb, x, 194);
      g.fillStyle = '#eee'; g.fillText(String(Math.round(v)), x + 25, 182 - 13 * 6.4 + 6);
    });
    if (sim.vrs > 0.3 || nr < 90 && sim.armed) { g.fillStyle = (performance.now() % 600) < 300 ? '#e02a1f' : '#400'; g.beginPath(); g.arc(128, 104, 6, 0, 7); g.fill(); }
    scr.tex.needsUpdate = true;
  };

  const vis = {
    group, slots: {}, props: [], heli: true, meta,
    camPos: pm.eye ? new THREE.Vector3(pm.eye[0], pm.eye[1] - 0.02, pm.eye[2] + 0.02) : new THREE.Vector3(0.4, 0.36, -0.64),   // Augen des Piloten
    setPilot(v) { pilot.forEach((o) => (o.visible = v)); },
    update(dt, omegas, sim) {
      const Nr = omegas ? omegas[0] : 0, Om0 = 51.2;
      const coll = sim ? sim.ctl.coll : (omegas ? omegas[2] / 100 : 0);
      rotor.rotation.y = sim ? sim.psi : (rotor.rotation.y + Nr * dt) % (Math.PI * 2);
      const fast = Nr / Om0;
      disc.material.opacity = clamp((fast - 0.5) * 0.35, 0, 0.14);
      const th0 = sim && sim.s.mode3d ? rad(40 * (coll - 0.5)) : rad(2 + 22 * coll);
      const cone = Nr > 5 ? 0.025 + 0.035 * coll * fast : -0.015 * (1 - fast);
      blades.forEach((b, i) => {
        b.pitch.rotation.x = th0 * 0.7;
        b.holder.rotation.z = cone;
        if (sim) {
          const h = sim.propHealth[i];
          if (h < 0.15 && !b.broken) { b.broken = true; b.mesh.scale.x = 0.3; }
          else if (h >= 0.15 && b.broken) { b.broken = false; b.mesh.scale.x = 1; }
          else if (!b.broken) b.mesh.scale.x = 0.55 + 0.45 * Math.min(1, h / 0.85 + 0.15);   // abgeschlagene Spitze
        }
      });
      const tr = omegas ? omegas[1] : 0;
      tsrc.rotation.x = sim ? -sim.trPsi : (tsrc.rotation.x - tr * dt) % (Math.PI * 2);
      tdisc.material.opacity = clamp((tr / (Om0 * 5.6) - 0.5) * 0.3, 0, 0.12);
      tsrc.visible = !(sim && sim.tailHealth < 0.2);
      if (sim && sim.resetN !== lastReset) {        // Reset: alles wieder heil (Blätter, Heckrotor), Trümmer weg
        lastReset = sim.resetN;
        blades.forEach((b) => { b.broken = false; b.mesh.scale.set(1, 1, 1); b.mesh.visible = true; b.holder.visible = true; });
        debris.forEach((d) => d.o.parent && d.o.parent.remove(d.o)); debris.length = 0;
      }
      if (sim) {
        const c = sim.ctl;
        cyclics.forEach((cy) => { cy.rotation.x = -c.pitch * 0.2; cy.rotation.z = -c.roll * 0.2; });
        collG.rotation.x = c.coll * 0.32;
        if (SHOW_PILOT && pilotObj.visible) solveArms();
        pedals.forEach((pd, i) => { pd.obj.position.z = pd.z + (i % 2 ? -1 : 1) * c.yaw * 0.06; });
        // Bruchstücke
        while (sim.events.length) {
          const ev = sim.events.shift();
          if (ev.t !== 'blade' || !group.parent) continue;
          const b = blades[ev.i];
          const piece = b.mesh.clone(); piece.scale.x = 0.7;
          b.mesh.updateWorldMatrix(true, false);
          b.mesh.matrixWorld.decompose(piece.position, piece.quaternion, _v2.set(1, 1, 1));
          const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(piece.quaternion);
          const tang = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
          piece.position.addScaledVector(dir, 1.2);
          group.parent.add(piece);
          debris.push({ o: piece, v: tang.multiplyScalar(-Nr * 2.2).addScaledVector(dir, Nr * 1.2).add(sim.vel).add(new THREE.Vector3(0, 6, 0)), w: new THREE.Vector3(Math.random() * 6, 20 + Math.random() * 10, Math.random() * 6), t: 0 });
        }
        if ((scrT += dt) > 0.07) { scrT = 0; drawScreen(sim); }
      }
      for (let k = debris.length - 1; k >= 0; k--) {
        const d = debris[k];
        d.t += dt; d.v.y -= G * dt; d.v.multiplyScalar(1 - 0.3 * dt);
        d.o.position.addScaledVector(d.v, dt);
        d.o.rotateX(d.w.x * dt); d.o.rotateY(d.w.y * dt); d.o.rotateZ(d.w.z * dt);
        if (d.t > 8) { d.o.parent && d.o.parent.remove(d.o); debris.splice(k, 1); }
      }
    },
  };
  return vis;
}
