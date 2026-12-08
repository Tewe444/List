// Sky FPV – VR: WebXR für VR-Brillen (Meta Quest 3/3S u. a.) und Split-Screen für Google Cardboard.
// Die Spielkamera (FPV, Cockpit, Verfolger) wird zum "Rig"; der Kopf schaut sich darin frei um.
// Ein eigenes OSD-Panel ersetzt das HTML-HUD (das in der Brille nicht sichtbar ist).
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);

export class VR {
  constructor(app) {
    this.app = app;
    this.mode = null;               // null | 'xr' | 'cardboard'
    this.rig = new THREE.Group();
    this.head = new THREE.PerspectiveCamera(80, 1, 0.03, 6000);   // in WebXR: Kopfpose; bei Cardboard: Kopf aus Lagesensor
    this.rig.add(this.head);
    this.eyes = [new THREE.PerspectiveCamera(90, 1, 0.03, 6000), new THREE.PerspectiveCamera(90, 1, 0.03, 6000)];
    this.eyes.forEach((e) => this.head.add(e));
    // OSD-Panel vor den Augen
    this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 576;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.hud = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.54), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.hud.position.set(0, -0.04, -1.0); this.hud.renderOrder = 999; this.hud.frustumCulled = false;
    this.head.add(this.hud);
    this.hudT = 0; this.hudKey = '';
    this.qDev = new THREE.Quaternion(); this.qRef = null; this.hasSensor = false;
    this.onOrient = (e) => {
      if (e.alpha === null) return;
      this.hasSensor = true;
      const d = THREE.MathUtils.DEG2RAD, orient = (screen.orientation ? screen.orientation.angle : window.orientation || 0) * d;
      this.qDev.setFromEuler(new THREE.Euler(e.beta * d, e.alpha * d, -e.gamma * d, 'YXZ'));
      this.qDev.multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));
      this.qDev.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -orient));
      if (!this.qRef) this.recenter();
    };
    this.onTap = () => { if (this.mode === 'cardboard') this.recenter(); };   // Cardboard-Taste / Antippen = Blick zentrieren
    this.onFs = () => { if (this.mode === 'cardboard' && !document.fullscreenElement) this.exit(); };
  }

  get active() { return !!this.mode; }
  get xr() { return this.mode === 'xr'; }

  static async xrSupported() {
    try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-vr')); } catch { return false; }
  }

  recenter() {
    if (!this.hasSensor) return;
    // nur die Gier-Richtung zentrieren: Horizont bleibt echt, Blick geradeaus = Kamerarichtung
    const e = new THREE.Euler().setFromQuaternion(this.qDev, 'YXZ');
    this.qRef = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), e.y);
  }

  // Muss direkt im Klick-Handler aufgerufen werden (Browser verlangen eine Nutzeraktion)
  start(kind) {
    if (kind === 'xr') return this.startXR();
    if (kind === 'cardboard') return this.startCardboard();
    return Promise.resolve(true);
  }

  async startXR() {
    if (!navigator.xr) { this.app.toast('WebXR nicht verfügbar – Seite über https:// öffnen (QR-Code im Menü)'); return false; }
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'] });
    } catch (e) {
      this.app.toast('VR-Start abgelehnt: ' + (e.message || e)); return false;
    }
    const r = this.app.renderer.r;
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local');
    r.xr.setFramebufferScaleFactor(this.app.settings.vrScale ?? 1);
    if (r.xr.setFoveation) r.xr.setFoveation(1);
    await r.xr.setSession(session);
    this.session = session;
    this.mode = 'xr';
    this.prevTone = [r.toneMapping, r.toneMappingExposure];
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    this.head.near = 0.03; this.head.far = 6000;
    document.body.classList.add('vr-on');
    session.addEventListener('end', () => this.exit());
    r.setAnimationLoop((t) => this.app.loop(t, true));
    return true;
  }

  async startCardboard() {
    // beide Anfragen sofort (noch innerhalb des Klicks) stellen, erst danach warten
    const el = document.documentElement, DOE = typeof DeviceOrientationEvent !== 'undefined' ? DeviceOrientationEvent : null;
    const perm = DOE && DOE.requestPermission ? DOE.requestPermission().catch(() => {}) : null;   // iOS
    const fs = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}) : null;
    await fs; await perm;
    try { if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch { /* Desktop */ }
    if (!isSecureContext) this.app.toast('Ohne https:// gibt es kein Kopf-Tracking – QR-Code im Menü benutzen');
    addEventListener('deviceorientation', this.onOrient);
    addEventListener('pointerdown', this.onTap);
    document.addEventListener('fullscreenchange', this.onFs);
    this.qRef = null; this.hasSensor = false;
    this.mode = 'cardboard';
    document.body.classList.add('vr-on');
    return true;
  }

  exit() {
    if (!this.mode) return;
    const r = this.app.renderer.r, wasXR = this.mode === 'xr';
    this.mode = null;
    document.body.classList.remove('vr-on');
    removeEventListener('deviceorientation', this.onOrient);
    removeEventListener('pointerdown', this.onTap);
    document.removeEventListener('fullscreenchange', this.onFs);
    if (this.rig.parent) this.rig.parent.remove(this.rig);
    this.app.input.xrPad = null;
    if (wasXR) {
      if (this.session) { const s = this.session; this.session = null; s.end().catch(() => {}); }
      r.setAnimationLoop(null);
      r.xr.enabled = false;
      [r.toneMapping, r.toneMappingExposure] = this.prevTone;
      this.app.renderer.resize();
      requestAnimationFrame((t) => this.app.loop(t));
    } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  // Quest-Controller als Standard-Gamepad (Mode 2): linker Stick Gieren/Gas, rechter Stick Rollen/Nicken,
  // rechter Trigger = Gas, linker Trigger = Rückwärts (3D), A = Scharf, B = Reset, X = Turtle, Y = Kamera,
  // linker Griff = Flugmodus, rechter Griff = Clip
  pollControllers() {
    if (this.mode !== 'xr' || !this.session) return;
    let L = null, R = null;
    for (const src of this.session.inputSources) {
      if (!src.gamepad) continue;
      if (src.handedness === 'left') L = src.gamepad; else if (src.handedness === 'right') R = src.gamepad;
    }
    if (!L && !R) { this.app.input.xrPad = null; return; }
    const b = (g, i) => (g && g.buttons[i]) ? { pressed: g.buttons[i].pressed, value: g.buttons[i].value } : { pressed: false, value: 0 };
    const a = (g, i) => (g && g.axes[i]) || 0;
    const buttons = [b(R, 4), b(R, 5), b(L, 4), b(L, 5), b(L, 1), b(R, 1), b(L, 0), b(R, 0), { pressed: false, value: 0 }, { pressed: false, value: 0 }];
    this.app.input.xrPad = { id: 'Meta Quest Controller', mapping: 'standard', axes: [a(L, 2), a(L, 3), a(R, 2), a(R, 3)], buttons };
  }

  // Kamera der Szene übernehmen und stereo rendern
  render(scene, cam, fx, dt) {
    if (this.rig.parent !== scene) scene.add(this.rig);
    cam.updateMatrixWorld();
    cam.matrixWorld.decompose(this.rig.position, this.rig.quaternion, new THREE.Vector3());
    this.updateHud(dt);
    this.hud.material.color.setScalar(this.mode === 'xr' ? 1 : 2.2);   // Cardboard läuft durch das Tonemapping: Text heller ansetzen
    const s = this.app.settings;
    if (this.mode === 'xr') {
      this.app.renderer.r.render(scene, this.head);
      return;
    }
    // Cardboard: Kopf aus dem Lagesensor (relativ zur Startrichtung), zwei Augen nebeneinander
    if (this.hasSensor && this.qRef && Number(s.vrHead ?? 1) !== 0) this.head.quaternion.copy(this.qRef).invert().multiply(this.qDev);
    else this.head.quaternion.identity();
    this.head.position.set(0, 0, 0);
    const W = innerWidth, H = innerHeight, ipd = (s.cbIpd ?? 64) / 1000;
    const efx = { ...fx, uDof: 0, uFisheye: s.cbLens ?? 0.5 };
    this.eyes.forEach((e, i) => {
      e.position.set((i ? 1 : -1) * ipd / 2, 0, 0);
      e.fov = s.cbFov ?? 90; e.aspect = (W / 2) / H; e.near = cam.near; e.far = cam.far; e.updateProjectionMatrix();
      this.rig.updateMatrixWorld(true);
      this.app.renderer.render(scene, e, efx, [i * W / 2, 0, W / 2, H]);
    });
  }

  // OSD-Texte des HTML-HUD auf das Panel zeichnen (5x pro Sekunde, nur bei Änderung)
  updateHud(dt) {
    this.hudT -= dt;
    if (this.hudT > 0) return;
    this.hudT = 0.2;
    const st = this.app.state, txt = (id) => { const e = $(id); return e && st === 'flight' && !e.classList.contains('hidden') ? (e.innerText || '').trim() : ''; };
    const tut = $('tut'), toast = $('toast');
    const parts = {
      tl: txt('osd-tl'), tr: txt('osd-tr'), bl: txt('osd-bl'), br: txt('osd-br'), c: txt('osd-center'), w: txt('osd-warn'),
      race: txt('race'), tut: tut ? tut.innerText.trim() : '', toast: toast && toast.classList.contains('show') ? toast.textContent : '',
      st: st === 'flight' ? '' : st === 'pause' ? 'PAUSE' : st === 'loading' ? 'LADE …' : '',
    };
    const key = JSON.stringify(parts);
    if (key === this.hudKey) return;
    this.hudKey = key;
    const c = this.cv.getContext('2d'), W = this.cv.width, Hh = this.cv.height;
    c.clearRect(0, 0, W, Hh);
    c.font = '700 30px "Consolas", monospace'; c.textBaseline = 'top';
    c.shadowColor = 'rgba(0,0,0,0.9)';
    const block = (s, x, y, align, color = '#ffffff', lh = 34) => {
      if (!s) return; c.textAlign = align;
      s.split('\n').slice(0, 8).forEach((l, i) => {
        l = l.slice(0, 44);
        const w = c.measureText(l).width, x0 = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
        c.shadowBlur = 0; c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x0 - 6, y + i * lh - 3, w + 12, lh);   // dunkler Grund: lesbar vor hellem Himmel
        c.shadowBlur = 4; c.fillStyle = color; c.fillText(l, x, y + i * lh);
      });
    };
    block(parts.tl, 24, 20, 'left'); block(parts.tr, W - 24, 20, 'right');
    const nb = (s) => (s ? s.split('\n').length : 0);
    block(parts.bl, 24, Hh - 24 - nb(parts.bl) * 34, 'left'); block(parts.br, W - 24, Hh - 24 - nb(parts.br) * 34, 'right');
    block(parts.c, W / 2, Hh / 2 + 40, 'center');
    block(parts.w, W / 2, Hh / 2 - 90, 'center', '#ff5a3c');
    block(parts.race, W / 2, 20, 'center', '#ffb070');
    if (parts.tut) { c.font = '600 22px system-ui, sans-serif'; block(parts.tut, W / 2, 110, 'center', '#ffe3c8', 26); }
    if (parts.toast || parts.st) { c.font = '700 30px system-ui, sans-serif'; block(parts.st || parts.toast, W / 2, Hh / 2 - 20, 'center', '#ffffff'); }
    this.tex.needsUpdate = true;
  }
}
