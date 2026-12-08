// Sky FPV – Wasser-Effekte: Spritzfontäne beim Aufschlag, Schaumringe, Gischt unter dem Rotor-Abwind,
// Bugwelle beim Gleiten/Treiben. Ein Partikel-Pool (Points mit eigener Größe/Transparenz) + Ring-Pool.
import * as THREE from 'three';

const N = 2500;

export class WaterFx {
  constructor(scene) {
    this.scene = scene;
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3);
    this.life = new Float32Array(N); this.max = new Float32Array(N); this.size = new Float32Array(N); this.alpha = new Float32Array(N);
    this.drag = new Float32Array(N);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uScale / max(0.1, -mv.z), 0.0, 220.0); vA = aAlpha; }`,
      fragmentShader: `varying float vA;
        void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard;
          gl_FragColor = vec4(vec3(0.86, 0.91, 0.93), vA * (1.0 - r) * (1.0 - r)); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 5;
    scene.add(this.points);
    // Schaumringe auf der Oberfläche
    const ringTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const gr = x.createRadialGradient(64, 64, 20, 64, 64, 63);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.15)');
      gr.addColorStop(0.8, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    this.rings = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, opacity: 0, color: 0xe8eef0 }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4;
      scene.add(m); this.rings.push({ m, t: 1, dur: 1, r0: 1, r1: 2 });
    }
    this.ringNext = 0;
    this.acc = 0;
  }

  emit(x, y, z, vx, vy, vz, size, life, drag = 0.6) {
    const i = this.next; this.next = (this.next + 1) % N;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = 0; this.max[i] = life; this.size[i] = size; this.drag[i] = drag;
  }

  ring(x, y, z, r0, r1, dur) {
    const R = this.rings[this.ringNext]; this.ringNext = (this.ringNext + 1) % this.rings.length;
    R.m.position.set(x, y + 0.03, z); R.t = 0; R.dur = dur; R.r0 = r0; R.r1 = r1; R.m.visible = true;
  }

  // Aufschlag: Krone aus Tropfen + zentrale Säule + Schaumring. k = 0..1 Stärke, s = Objektgröße (m)
  burst(p, v, wl, k, s) {
    const n = Math.round(60 + 500 * k * Math.min(1, s / 3));
    for (let j = 0; j < n; j++) {
      const a = Math.random() * Math.PI * 2, out = (1.5 + Math.random() * 5) * (0.4 + k) * Math.sqrt(s);
      const up = (2 + Math.random() * 9) * (0.3 + k) * Math.min(1.4, 0.5 + s * 0.3);
      const rr = s * (0.3 + Math.random() * 0.4);
      this.emit(p.x + Math.cos(a) * rr, wl + 0.05, p.z + Math.sin(a) * rr,
        Math.cos(a) * out + v.x * 0.3, up, Math.sin(a) * out + v.z * 0.3, (0.04 + Math.random() * 0.14) * Math.sqrt(s), 1.2 + Math.random() * 1.3);
    }
    for (let j = 0; j < n * 0.25; j++)       // feiner Nebel
      this.emit(p.x + (Math.random() - 0.5) * s, wl + Math.random() * s * 0.5, p.z + (Math.random() - 0.5) * s,
        (Math.random() - 0.5) * 3, 1 + Math.random() * 3 * k, (Math.random() - 0.5) * 3, 0.5 * Math.sqrt(s), 1.5 + Math.random(), 2.5);
    this.ring(p.x, wl, p.z, s * 0.6, s * (2.5 + 4 * k), 2.5);
    this.ring(p.x, wl, p.z, s * 0.3, s * (1.5 + 2 * k), 1.6);
  }

  update(dt, cam) {
    if (cam) this.mat.uniforms.uScale.value = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    for (let i = 0; i < N; i++) {
      if (this.life[i] >= this.max[i]) { this.alpha[i] = 0; continue; }
      this.life[i] += dt;
      const o = i * 3, d = Math.exp(-this.drag[i] * dt);
      this.vel[o] *= d; this.vel[o + 2] *= d; this.vel[o + 1] = this.vel[o + 1] * d - 9.81 * dt * (this.drag[i] > 2 ? 0.1 : 1);
      this.pos[o] += this.vel[o] * dt; this.pos[o + 1] += this.vel[o + 1] * dt; this.pos[o + 2] += this.vel[o + 2] * dt;
      const t = this.life[i] / this.max[i];
      this.alpha[i] = Math.min(1, this.life[i] * 12) * (1 - t) * (this.drag[i] > 2 ? 0.35 : 0.8);
      if (this.drag[i] > 2) this.size[i] *= 1 + dt * 0.8;           // Nebel quillt auf
      if (this.wl !== undefined && this.pos[o + 1] < this.wl - 0.1 && this.vel[o + 1] < 0) this.life[i] = this.max[i];
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true;
    for (const R of this.rings) {
      if (!R.m.visible) continue;
      R.t += dt; const t = R.t / R.dur;
      if (t >= 1) { R.m.visible = false; continue; }
      const r = R.r0 + (R.r1 - R.r0) * (1 - (1 - t) * (1 - t));
      R.m.scale.set(r, r, 1); R.m.material.opacity = 0.55 * (1 - t);
    }
  }

  // laufende Effekte je Frame: Rotor-Abwind-Gischt und Bugwelle
  tick(dt, sim, wl, heli, R) {
    this.wl = wl;
    this.acc += dt;
    if (sim.splash > 0) {
      if (sim.pos.y - wl < 3) { this.burst(sim.pos, sim.vel, wl, sim.splash, heli ? 3.2 : 0.35); sim.splashSnd = sim.splash; }
      sim.splash = 0;
    }
    // Abwind: kreisförmige Gischt-Walze, die nach außen rollt (stärker je näher und je mehr Schub)
    if (heli && sim.Nr > 15) {
      const h = sim.pos.y + 1.3 - wl, lim = 2.2 * R;
      if (h > 0 && h < lim) {
        const k = (1 - h / lim) * Math.min(1.5, (sim.T || 0) / (1250 * 9.81)) * (sim.Nr / 51.2);
        const n = Math.floor(k * 900 * dt + Math.random());
        for (let j = 0; j < n; j++) {
          const a = Math.random() * Math.PI * 2, rr = R * (0.5 + Math.random() * 0.7), out = 6 + Math.random() * 10 * k;
          this.emit(sim.pos.x + Math.cos(a) * rr, wl + 0.1, sim.pos.z + Math.sin(a) * rr,
            Math.cos(a) * out, 0.5 + Math.random() * 2.5, Math.sin(a) * out, 0.6 + Math.random() * 0.8, 1.2 + Math.random(), 2.6);
        }
        if (this.acc > 0.5 && k > 0.25) { this.acc = 0; this.ring(sim.pos.x, wl, sim.pos.z, R * 0.6, R * 2.2, 2.2); }
      }
    }
    if (sim.rotorSpray > 0) {                       // Blätter peitschen ins Wasser
      for (let j = 0; j < 40; j++) {
        const a = Math.random() * Math.PI * 2;
        this.emit(sim.pos.x + Math.cos(a) * R * 0.8, wl + 0.1, sim.pos.z + Math.sin(a) * R * 0.8,
          Math.cos(a) * 12 + (Math.random() - 0.5) * 8, 3 + Math.random() * 10, Math.sin(a) * 12 + (Math.random() - 0.5) * 8, 0.15 + Math.random() * 0.3, 1.5);
      }
    }
    // Bugwelle / Kielwasser beim Gleiten über/durch die Oberfläche
    const hs = Math.hypot(sim.vel.x, sim.vel.z);
    if ((sim.wet || 0) > 0.01 && hs > 1.2) {
      const s = heli ? 2 : 0.25, n = Math.floor(Math.min(1, hs / 10) * (heli ? 300 : 60) * dt + Math.random());
      for (let j = 0; j < n; j++) {
        const side = Math.random() < 0.5 ? -1 : 1, nx = -sim.vel.z / hs * side, nz = sim.vel.x / hs * side;
        this.emit(sim.pos.x + nx * s * 0.5, wl + 0.05, sim.pos.z + nz * s * 0.5,
          nx * hs * 0.4 + sim.vel.x * 0.3, 0.8 + Math.random() * hs * 0.25, nz * hs * 0.4 + sim.vel.z * 0.3, 0.12 * Math.sqrt(s) + Math.random() * 0.1, 0.9 + Math.random() * 0.6);
      }
      if (this.acc > 0.35) { this.acc = 0; this.ring(sim.pos.x, wl, sim.pos.z, s * 0.5, s * 1.8, 1.8); }
    }
  }

  dispose() {
    this.scene.remove(this.points); this.points.geometry.dispose(); this.mat.dispose();
    for (const R of this.rings) { this.scene.remove(R.m); R.m.geometry.dispose(); R.m.material.dispose(); }
  }
}
