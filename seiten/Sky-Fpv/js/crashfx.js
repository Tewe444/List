// Sky FPV – Crash-Effekte: Funken (Props/Metall auf hartem Untergrund), Staub, Rauch, abfliegende Teile,
// bei harten Crashs ein kurzer LiPo-/Triebwerksbrand mit Rauchsäule.
import * as THREE from 'three';

const VS = `attribute float aSize; attribute float aAlpha; attribute vec3 aCol; varying float vA; varying vec3 vC; uniform float uScale;
  void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uScale / max(0.05, -mv.z), 0.0, 300.0); vA = aAlpha; vC = aCol; }`;
const FS = `varying float vA; varying vec3 vC;
  void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard;
    gl_FragColor = vec4(vC, vA * (1.0 - r)); }`;

class Pool {
  constructor(scene, n, additive) {
    this.n = n; this.next = 0;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.life = new Float32Array(n).fill(1); this.max = new Float32Array(n).fill(1); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    this.kind = new Uint8Array(n); this.s0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 600 } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 7 : 6;
    scene.add(this.pts);
  }
  emit(p, v, col, size, life, kind) {
    const i = this.next, o = i * 3; this.next = (this.next + 1) % this.n;
    this.pos[o] = p.x; this.pos[o + 1] = p.y; this.pos[o + 2] = p.z;
    this.vel[o] = v.x; this.vel[o + 1] = v.y; this.vel[o + 2] = v.z;
    this.col[o] = col[0]; this.col[o + 1] = col[1]; this.col[o + 2] = col[2];
    this.life[i] = 0; this.max[i] = life; this.size[i] = size; this.s0[i] = size; this.kind[i] = kind;
  }
}

// kind: 0 Funke, 1 Staub, 2 Rauch, 3 Flamme
export class CrashFx {
  constructor(scene, coll) {
    this.scene = scene; this.coll = coll;
    this.add = new Pool(scene, 900, true);      // Funken + Flammen
    this.norm = new Pool(scene, 1400, false);   // Staub + Rauch
    this.debris = []; this.fires = [];
    this.debrisMat = [new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.5, metalness: 0.3 }), new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.35, metalness: 0.8 })];
    this.debrisGeo = [new THREE.BoxGeometry(1, 0.12, 0.35), new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.CylinderGeometry(0.25, 0.25, 0.6, 8)];
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3();
  }

  sparks(p, v, n, speed = 6) {
    for (let k = 0; k < n; k++) {
      const d = this._w.set(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random()));
      d.addScaledVector(v, 0.4);
      const h = Math.random();
      this.add.emit(p, d, [1.0, 0.55 + 0.35 * h, 0.15 + 0.25 * h * h], 0.025 + Math.random() * 0.03, 0.25 + Math.random() * 0.5, 0);
    }
  }

  dust(p, n, size, col = [0.55, 0.5, 0.43]) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, s = (0.5 + Math.random() * 2.5) * size;
      this.norm.emit(this._v.set(p.x + Math.cos(a) * 0.1 * size, p.y + 0.05, p.z + Math.sin(a) * 0.1 * size), this._w.set(Math.cos(a) * s, 0.3 + Math.random() * 1.2 * size, Math.sin(a) * s),
        col, (0.25 + Math.random() * 0.35) * size, 1.2 + Math.random() * 1.2, 1);
    }
  }

  // Abfliegende Teile (Carbon-Splitter, Schrauben, Props / beim Heli Blechteile)
  parts(p, v, n, scale) {
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(this.debrisGeo[k % 3], this.debrisMat[k % 5 === 0 ? 1 : 0]);
      m.scale.setScalar(scale * (0.5 + Math.random() * 0.8)); m.position.copy(p); m.castShadow = true;
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.scene.add(m);
      const vel = new THREE.Vector3(Math.random() - 0.5, 0.4 + Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(4 + Math.random() * 5).addScaledVector(v, 0.35);
      this.debris.push({ m, v: vel, w: new THREE.Vector3(Math.random() * 20 - 10, Math.random() * 20 - 10, Math.random() * 20 - 10), t: 0, r: 0.05 * scale });
    }
  }

  // Rauch (+ Flammen bei fire) an einem Wrack, folgt der Position (getPos) für dur Sekunden
  smoke(getPos, dur, big, fire) { this.fires.push({ getPos, t: 0, dur, big, fire, acc: 0 }); }

  // Auswertung je Frame aus dem Simulator
  tick(dt, sim, heli, prev, cam) {
    const hard = sim.impact || 0, v = sim.vel, p = sim.pos;
    const g = this.coll.groundHeight(p.x, p.z), nearGround = p.y - g < (heli ? 2.2 : 0.6);
    const water = this.coll.water != null && p.y - this.coll.water < (heli ? 1.5 : 0.3) && g <= this.coll.water + 0.05;
    prev.cd = (prev.cd || 0) - dt;
    if (sim.propHit && !water) { this.sparks(this._v.copy(p).add(this._w.set(0, heli ? 1.2 : 0, 0)), v, heli ? 40 : 10, heli ? 9 : 5); }
    if (hard > 2.5 && prev.cd <= 0 && !water) {
      prev.cd = 0.25;
      const k = Math.min(1, hard / 15);
      this.sparks(p, v, Math.round((heli ? 50 : 14) * k + 4), 3 + 6 * k);
      if (nearGround) this.dust(this._v.set(p.x, g, p.z), Math.round((heli ? 30 : 10) * k + 3), heli ? 1.6 : 0.4);
    }
    if (sim.crashed && !prev.crashed) {
      const k = Math.min(1, Math.max(hard, v.length()) / 14);
      if (!water) {
        this.sparks(p, v, heli ? 160 : 40, heli ? 10 : 6);
        if (nearGround) this.dust(this._v.set(p.x, g, p.z), heli ? 60 : 18, heli ? 1.8 : 0.5);
        this.parts(p, v, heli ? 14 : 6, heli ? 0.35 : 0.06);
        // harter Crash: Brand (LiPo / Treibstoff) – sonst nur Rauch
        const wp = sim.pos.clone(); this.smoke(() => wp, heli ? 25 : 6, heli, k > 0.55);
      }
    }
    prev.crashed = sim.crashed;
    this.update(dt, cam);
  }

  update(dt, cam) {
    if (cam) { const s = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)); this.add.mat.uniforms.uScale.value = s; this.norm.mat.uniforms.uScale.value = s; }
    // Brände / Rauchsäulen
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const F = this.fires[i]; F.t += dt;
      if (F.t > F.dur) { this.fires.splice(i, 1); continue; }
      const p = F.getPos(), fade = 1 - F.t / F.dur;
      F.acc += dt * (F.big ? 30 : 10) * (0.4 + 0.6 * fade);
      while (F.acc > 1) {
        F.acc--;
        const sp = this._v.set(p.x + (Math.random() - 0.5) * (F.big ? 1.6 : 0.15), p.y + (F.big ? 0.3 : 0.02), p.z + (Math.random() - 0.5) * (F.big ? 1.6 : 0.15));
        const dark = F.fire ? 0.12 + Math.random() * 0.08 : 0.35 + Math.random() * 0.15;
        this.norm.emit(sp, this._w.set((Math.random() - 0.5) * 0.6 + 0.6, (F.big ? 2.2 : 0.8) + Math.random(), (Math.random() - 0.5) * 0.6), [dark, dark, dark * 1.02],
          F.big ? 0.9 : 0.12, (F.big ? 4 : 2.5) + Math.random() * 2, 2);
        if (F.fire && F.t < F.dur * 0.6) for (let k = 0; k < 2; k++)
          this.add.emit(sp, this._w.set((Math.random() - 0.5) * 0.5, (F.big ? 2.5 : 0.9) + Math.random() * 1.5, (Math.random() - 0.5) * 0.5), [1.0, 0.45 + Math.random() * 0.25, 0.08],
            F.big ? 0.55 : 0.07, 0.35 + Math.random() * 0.35, 3);
      }
    }
    for (const P of [this.add, this.norm]) {
      for (let i = 0; i < P.n; i++) {
        if (P.life[i] >= P.max[i]) { P.alpha[i] = 0; continue; }
        P.life[i] += dt;
        const o = i * 3, t = P.life[i] / P.max[i], kd = P.kind[i];
        if (kd === 0) { P.vel[o + 1] -= 9.81 * dt; P.vel[o] *= 1 - dt; P.vel[o + 2] *= 1 - dt; }
        else { const dr = Math.exp(-(kd === 1 ? 2.5 : 1.2) * dt); P.vel[o] *= dr; P.vel[o + 2] *= dr; P.vel[o + 1] = P.vel[o + 1] * dr + (kd === 1 ? -0.3 : 0.4) * dt; }
        P.pos[o] += P.vel[o] * dt; P.pos[o + 1] += P.vel[o + 1] * dt; P.pos[o + 2] += P.vel[o + 2] * dt;
        if (kd === 0) {                                         // Funken springen vom Boden ab
          const gy = this.coll.groundHeight(P.pos[o], P.pos[o + 2]);
          if (P.pos[o + 1] < gy) { P.pos[o + 1] = gy; P.vel[o + 1] *= -0.35; P.vel[o] *= 0.6; P.vel[o + 2] *= 0.6; }
          P.alpha[i] = (1 - t) * 1.6;
        } else if (kd === 3) { P.size[i] = P.s0[i] * (1 - t * 0.6); P.alpha[i] = (1 - t) * 0.9; P.col[o + 1] = Math.max(0.15, P.col[o + 1] - dt * 0.8); }
        else { P.size[i] = P.s0[i] * (1 + t * (kd === 2 ? 3.5 : 2)); P.alpha[i] = Math.min(1, P.life[i] * 6) * (1 - t) * (kd === 2 ? 0.55 : 0.45); }
      }
      const g = P.pts.geometry.attributes;
      g.position.needsUpdate = g.aSize.needsUpdate = g.aAlpha.needsUpdate = g.aCol.needsUpdate = true;
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i]; d.t += dt;
      d.v.y -= 9.81 * dt; d.m.position.addScaledVector(d.v, dt);
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
      const gy = this.coll.groundHeight(d.m.position.x, d.m.position.z) + d.r;
      if (d.m.position.y < gy) { d.m.position.y = gy; d.v.y *= -0.3; d.v.x *= 0.6; d.v.z *= 0.6; d.w.multiplyScalar(0.6); }
      if (d.t > 12) { this.scene.remove(d.m); this.debris.splice(i, 1); }
    }
  }

  clear() { for (const d of this.debris) this.scene.remove(d.m); this.debris.length = 0; this.fires.length = 0; }

  dispose() {
    this.clear();
    for (const P of [this.add, this.norm]) { this.scene.remove(P.pts); P.pts.geometry.dispose(); P.mat.dispose(); }
    this.debrisGeo.forEach((g) => g.dispose()); this.debrisMat.forEach((m) => m.dispose());
  }
}
