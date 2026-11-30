// =============================================================================
//  TSUKIKAZE  –  SKY GAMES  ·  Ein Spiel von Valle
//  01 CORE: imports, utilities, noise, settings, quality presets, input
// =============================================================================
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import RAPIER from 'rapier';

const ERRLOG = [];
const DEBUG = /[?&]debug/.test(location.search);
if (!DEBUG) { const nop = () => { }; console.log = console.info = console.debug = console.warn = console.error = nop; } // release: never pop the console with warnings or stats
function showErr(msg) { ERRLOG.push(msg); console.warn('[Tsukikaze]', msg); if (!DEBUG) return; const e = document.getElementById('err'); if (e) e.textContent = ERRLOG.slice(-6).join('\n'); }
window.addEventListener('error', e => showErr('Fehler: ' + (e.message || e) + (e.lineno ? ' @' + e.lineno : '')));
window.addEventListener('unhandledrejection', e => showErr('Fehler: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));

// ---------------------------------------------------------------- utilities
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
const smoothstep = (a, b, x) => { if (a === b) return x < a ? 0 : 1; const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIn = t => t * t * t;
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const dampAngle = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
const sleep = s => new Promise(r => { const t0 = performance.now(), id = setInterval(() => { if (performance.now() - t0 >= s * 1000 || CINE.active && CINE.skip) { clearInterval(id); r(); } }, 30); });
const _mc = new MessageChannel(); const _mcq = []; _mc.port1.onmessage = () => { const f = _mcq.shift(); if (f) f(); };
const yieldNow = () => new Promise(r => { _mcq.push(r); _mc.port2.postMessage(0); });
const nextFrame = () => new Promise(r => { let done = false; const f = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 40); });
// frame scheduler: requestAnimationFrame, with a timer fallback when the compositor pauses rAF (hidden panes)
function schedule(fn) { let fired = false; const run = t => { if (fired) return; fired = true; fn(typeof t === 'number' ? t : performance.now()); }; requestAnimationFrame(run); setTimeout(() => run(performance.now()), 40); }
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const srgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
const hex = h => new THREE.Color(h);
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const _v1 = V3(), _v2 = V3(), _v3 = V3(), _v4 = V3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m1 = new THREE.Matrix4(), _e1 = new THREE.Euler();
const fmt = n => Math.round(n).toLocaleString('de-DE');

// seeded RNG (mulberry32)
function RNG(seed = 1) { let a = seed >>> 0; const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.range = (a, b) => a + (b - a) * f(); f.int = (a, b) => Math.floor(a + (b - a + 1) * f()); f.pick = arr => arr[Math.floor(f() * arr.length)]; f.chance = p => f() < p; return f; }
let rand = RNG(1337);
const rr = (a, b) => a + (b - a) * rand();
const pick = arr => arr[Math.floor(rand() * arr.length)];
const hash2 = (x, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ------------------------------------------------------------ simplex noise
function makeNoiseGen(seed) {
  const grad = new Float32Array([1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1]);
  const p = new Uint8Array(512), perm = new Uint8Array(256); const r = RNG(seed);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const F2 = .5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  return (x, y) => {
    const s0 = (x + y) * F2, i = Math.floor(x + s0), j = Math.floor(y + s0);
    const t = (i + j) * G2, x0 = x - (i - t), y0 = y - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255; let n = 0, tt, g;
    tt = .5 - x0 * x0 - y0 * y0; if (tt > 0) { g = (p[ii + p[jj]] & 7) * 2; tt *= tt; n += tt * tt * (grad[g] * x0 + grad[g + 1] * y0); }
    tt = .5 - x1 * x1 - y1 * y1; if (tt > 0) { g = (p[ii + i1 + p[jj + j1]] & 7) * 2; tt *= tt; n += tt * tt * (grad[g] * x1 + grad[g + 1] * y1); }
    tt = .5 - x2 * x2 - y2 * y2; if (tt > 0) { g = (p[ii + 1 + p[jj + 1]] & 7) * 2; tt *= tt; n += tt * tt * (grad[g] * x2 + grad[g + 1] * y2); }
    return 70 * n;
  };
}
const SN = makeNoiseGen(99), SN2 = makeNoiseGen(7), SN3 = makeNoiseGen(4242);
const fbm = (x, y, o = 5, n = SN) => { let a = 1, f = 1, s = 0, t = 0; for (let i = 0; i < o; i++) { s += n(x * f, y * f) * a; t += a; a *= .5; f *= 2.03; } return s / t; };
const ridged = (x, y, o = 6, n = SN2) => { let a = .5, f = 1, s = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(n(x * f, y * f)); v *= v; v *= w; w = clamp(v * 1.8, 0, 1); s += v * a; a *= .5; f *= 2.1; } return s; };

// sound effects: safe proxy (audio module fills it in; missing sounds are silent no-ops)
const SFX_IMPL = {}; const SFX = new Proxy(SFX_IMPL, { get: (t, k) => t[k] || (() => { }) });
// ---------------------------------------------------------------- event bus
const BUS = { l: {}, on(e, f) { (this.l[e] = this.l[e] || []).push(f); }, off(e, f) { if (this.l[e]) this.l[e] = this.l[e].filter(x => x !== f); }, emit(e, ...a) { (this.l[e] || []).slice().forEach(f => { try { f(...a); } catch (err) { console.error(err); showErr(err.stack || err); } }); } };

// ----------------------------------------------------------- device sniffing
const IS_TOUCH = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (IS_TOUCH && Math.min(screen.width, screen.height) < 820);

// --------------------------------------------------------- quality presets
const PRESETS = {
  low: { label: 'Potato', scale: .65, maxPR: 1, shadows: 0, shadowRes: 1024, shadowDist: 40, viewDist: 1100, lod: .7, treeDist: 150, treeDensity: .45, impostorDist: 1400, grass: 0, grassDist: 35, flowers: 0, water: 1, bloom: 0, godrays: 0, volumetric: 0, dof: 0, ao: 0, aa: 1, clouds: 1, particles: .4, lights: 1, npcDensity: .45, animals: .45, hairPhys: 0, clothPhys: 0, fur: 0, sand: 0, reflections: 0, wind: 1, macroShadow: 0, cloudShadows: 0, detailDist: 60, animDist: 50, interiorHide: 1, fps: 60, interiorDist: 25, charDist: 90, focus: 1, rain: .4, fog: 1, grade: 1 },
  medium: { label: 'Mittel', scale: 1, maxPR: 1, shadows: 1, shadowRes: 2048, shadowDist: 70, viewDist: 2400, lod: 1.1, treeDist: 330, treeDensity: .8, impostorDist: 3000, grass: .6, grassDist: 60, flowers: .6, water: 1, bloom: 1, godrays: 1, volumetric: 0, dof: 1, ao: 0, aa: 1, clouds: 2, particles: .8, lights: 4, npcDensity: .85, animals: .85, hairPhys: 1, clothPhys: 1, fur: 1, sand: 1, reflections: 0, wind: 1, macroShadow: 1, cloudShadows: 1, detailDist: 150, animDist: 120, interiorHide: 1, fps: 60, interiorDist: 45, charDist: 150, focus: 1, rain: 1, fog: 1, grade: 1 },
  high: { label: 'Hoch', scale: 1, maxPR: 1.25, shadows: 1, shadowRes: 4096, shadowDist: 95, viewDist: 3600, lod: 1.35, treeDist: 460, treeDensity: 1, impostorDist: 4200, grass: .85, grassDist: 75, flowers: .85, water: 2, bloom: 1, godrays: 1, volumetric: 1, dof: 1, ao: 1, aa: 1, clouds: 2, particles: 1, lights: 6, npcDensity: 1, animals: 1, hairPhys: 1, clothPhys: 1, fur: 1, sand: 2, reflections: 1, wind: 1, macroShadow: 1, cloudShadows: 1, detailDist: 240, animDist: 190, interiorHide: 1, fps: 60, interiorDist: 55, charDist: 190, focus: 1, rain: 1, fog: 1, grade: 1 },
  ultra: { label: 'Ultra (wie echt)', scale: 1, maxPR: 2, shadows: 2, shadowRes: 4096, shadowDist: 130, viewDist: 5200, lod: 1.7, treeDist: 720, treeDensity: 1, impostorDist: 6000, grass: 1, grassDist: 100, flowers: 1, water: 3, bloom: 1, godrays: 1, volumetric: 2, dof: 1, ao: 2, aa: 1, clouds: 3, particles: 1.3, lights: 8, npcDensity: 1, animals: 1.2, hairPhys: 2, clothPhys: 2, fur: 2, sand: 3, reflections: 2, wind: 1, macroShadow: 1, cloudShadows: 1, detailDist: 340, animDist: 280, interiorHide: 1, fps: 0, interiorDist: 70, charDist: 240, focus: 1, rain: 1.4, fog: 1, grade: 1 },
};
const GFX_SCHEMA = [
  ['Bild', [
    { k: 'scale', l: 'Renderauflösung', t: 'range', min: .4, max: 1, step: .05, f: v => Math.round(v * 100) + ' %', d: 'Niedriger = schneller, unschärfer' },
    { k: 'maxPR', l: 'Max. Pixeldichte (Retina)', t: 'range', min: .75, max: 2, step: .25, f: v => v + '×' },
    { k: 'aa', l: 'Kantenglättung (FXAA)', t: 'toggle' },
    { k: 'autoRes', l: 'Automatische Auflösung', t: 'toggle', d: 'Senkt die Auflösung kurz, sobald es ruckelt' },
    { k: 'motionBlur', l: 'Bewegungsunschärfe (Motion Blur)', t: 'select', o: [[0, 'Aus'], [1, 'Leicht'], [2, 'Mittel'], [3, 'Stark']], d: 'Nur bei Kamerabewegung. Ist standardmäßig aus.' },
    { k: 'turbo', l: 'Turbo-Renderer', t: 'toggle', d: 'Zeichnet winzige, ferne Objekte nicht und begrenzt Schatten auf die Nähe – deutlich mehr FPS' },
    { k: 'fps', l: 'Bildraten-Limit', t: 'select', o: [[0, 'Unbegrenzt'], [30, '30 FPS'], [60, '60 FPS']] },
    { k: 'grade', l: 'Farbkorrektur (Film-Look)', t: 'toggle' },
  ]],
  ['Licht & Schatten', [
    { k: 'shadows', l: 'Schatten', t: 'select', o: [[0, 'Aus'], [1, 'Weich'], [2, 'Sehr weich (PCSS)']] },
    { k: 'shadowRes', l: 'Schattenauflösung', t: 'select', o: [[1024, '1024'], [2048, '2048'], [4096, '4096']] },
    { k: 'shadowDist', l: 'Schattenreichweite', t: 'range', min: 30, max: 160, step: 5, f: v => v + ' m' },
    { k: 'macroShadow', l: 'Berg-Schatten (Fernschatten)', t: 'toggle' },
    { k: 'cloudShadows', l: 'Wolkenschatten', t: 'toggle' },
    { k: 'lights', l: 'Dynamische Lichter (Laternen, Feuer)', t: 'range', min: 0, max: 8, step: 1 },
    { k: 'ao', l: 'Umgebungsverdeckung (AO)', t: 'select', o: [[0, 'Aus'], [1, 'Normal'], [2, 'Hoch']] },
  ]],
  ['Atmosphäre & Effekte', [
    { k: 'bloom', l: 'Leuchten (Bloom)', t: 'toggle' },
    { k: 'godrays', l: 'Sonnenstrahlen (God Rays)', t: 'toggle' },
    { k: 'volumetric', l: 'Volumetrisches Licht & Nebel', t: 'select', o: [[0, 'Aus'], [1, 'Normal'], [2, 'Ultra']] },
    { k: 'clouds', l: 'Wolkenqualität', t: 'select', o: [[1, 'Einfach'], [2, 'Detailliert'], [3, 'Volumetrisch']] },
    { k: 'fog', l: 'Nebel & Dunst', t: 'toggle' },
    { k: 'dof', l: 'Tiefenschärfe (Zwischensequenzen)', t: 'toggle' },
    { k: 'focus', l: 'Fokus-Effekt beim Zielen', t: 'toggle', d: 'Gegner & Tiere scharf, Rest leicht unscharf/entsättigt' },
    { k: 'particles', l: 'Partikelmenge', t: 'range', min: .2, max: 1.5, step: .1, f: v => Math.round(v * 100) + ' %' },
    { k: 'rain', l: 'Regendichte', t: 'range', min: 0, max: 1.5, step: .1, f: v => Math.round(v * 100) + ' %' },
  ]],
  ['Welt & Details', [
    { k: 'viewDist', l: 'Sichtweite', t: 'range', min: 600, max: 6000, step: 100, f: v => (v / 1000).toFixed(1) + ' km' },
    { k: 'lod', l: 'Detailstufe (LOD)', t: 'range', min: .6, max: 2, step: .1, f: v => v.toFixed(1) },
    { k: 'treeDist', l: 'Baum-Detailreichweite', t: 'range', min: 150, max: 1200, step: 50, f: v => v + ' m' },
    { k: 'treeDensity', l: 'Vegetationsdichte', t: 'range', min: .3, max: 1, step: .05, f: v => Math.round(v * 100) + ' %' },
    { k: 'grass', l: 'Grasdichte', t: 'range', min: 0, max: 1, step: .05, f: v => Math.round(v * 100) + ' %' },
    { k: 'grassDist', l: 'Grasreichweite', t: 'range', min: 25, max: 120, step: 5, f: v => v + ' m' },
    { k: 'flowers', l: 'Blumen', t: 'range', min: 0, max: 1, step: .05, f: v => Math.round(v * 100) + ' %' },
    { k: 'water', l: 'Wasserqualität', t: 'select', o: [[0, 'Einfach'], [1, 'Mittel'], [2, 'Hoch'], [3, 'Ultra (Spiegelungen)']] },
    { k: 'reflections', l: 'Echtzeit-Spiegelungen', t: 'select', o: [[0, 'Aus'], [1, 'Himmel'], [2, 'Szene (teuer)']] },
    { k: 'interiorDist', l: 'Innenräume laden ab', t: 'range', min: 20, max: 90, step: 5, f: v => v + ' m' },
    { k: 'interiorHide', l: 'Innenräume nur zeichnen, wenn du drin oder an der Tür bist', t: 'toggle' },
    { k: 'detailDist', l: 'Detail-Distanz (dahinter nur Farbe statt Textur)', t: 'range', min: 30, max: 800, step: 10, f: v => v + ' m' },
    { k: 'animDist', l: 'Animations-Distanz (dahinter stehen Wellen, Wind und Figuren still)', t: 'range', min: 30, max: 800, step: 10, f: v => v + ' m' },
  ]],
  ['Figuren & Physik', [
    { k: 'npcDensity', l: 'Menschen-Dichte', t: 'range', min: .3, max: 1, step: .05, f: v => Math.round(v * 100) + ' %' },
    { k: 'animals', l: 'Tier-Dichte', t: 'range', min: .3, max: 1.5, step: .05, f: v => Math.round(v * 100) + ' %' },
    { k: 'charDist', l: 'Figuren-Sichtweite', t: 'range', min: 60, max: 300, step: 10, f: v => v + ' m' },
    { k: 'hairPhys', l: 'Haar- & Fellphysik', t: 'select', o: [[0, 'Aus'], [1, 'Normal'], [2, 'Jedes Haar (Ultra)']] },
    { k: 'clothPhys', l: 'Stoffphysik (Schals, Banner, Zelte)', t: 'select', o: [[0, 'Aus'], [1, 'Normal'], [2, 'Hoch']] },
    { k: 'fur', l: 'Fell-Rendering bei Tieren', t: 'select', o: [[0, 'Aus'], [1, 'Normal'], [2, 'Dicht']] },
    { k: 'wind', l: 'Blätter & Gras im Wind', t: 'toggle' },
    { k: 'sand', l: 'Sand-Physik', t: 'select', o: [[0, 'Aus'], [1, 'Fußspuren'], [2, 'Körner'], [3, 'Jedes Sandkorn (Ultra)']] },
  ]],
];
const DEFAULT_SETTINGS = () => ({
  preset: IS_MOBILE ? 'low' : 'medium', gfx: Object.assign({}, PRESETS[IS_MOBILE ? 'low' : 'medium']),
  audio: { master: .85, music: .55, sfx: .9, ambience: .7, voice: .0, ui: .7, scUrl: '', scOn: false, scVol: .6, scReplace: true, tts: false },
  controls: { sens: 1, invertY: false, padSens: 1, deadzone: .15, touchSize: 1, touchOpacity: .8, keys: null, pad: null, touchLayout: null, autoLock: true, camShake: 1, fov: 60, holdBlock: true, toggleSprint: false, vibration: true },
  game: { difficulty: 1, subtitles: true, hud: 1, dayLen: 30, markers: true, gore: 1, lang: 'de', fpsShow: false, tutorial: true },
  char: null,
});
const SETTINGS = (() => {
  const d = DEFAULT_SETTINGS();
  try {
    const s = JSON.parse(localStorage.getItem('tk_settings') || 'null');
    if (s) { for (const k of ['audio', 'controls', 'game']) Object.assign(d[k], s[k] || {}); if (s.gfx) Object.assign(d.gfx, s.gfx); if (s.preset) d.preset = s.preset; if (s.char) d.char = s.char; }
  } catch (e) { }
  return d;
})();
function saveSettings() { try { localStorage.setItem('tk_settings', JSON.stringify(SETTINGS)); } catch (e) { } }
SETTINGS.game.difficulty = 1; try { if (localStorage.getItem('tk_voice_v') !== '1') { SETTINGS.audio.voice = 0; SETTINGS.audio.tts = false; localStorage.setItem('tk_voice_v', '1'); } } catch (e) { } if (SETTINGS.preset === 'mobile') SETTINGS.preset = 'low';
try {
  const keyVersion = localStorage.getItem('tk_keys_v');
  if (keyVersion !== '5' && keyVersion !== '6') { SETTINGS.controls.keys = null; SETTINGS.controls.holdCrouch = true; }
  if (keyVersion !== '6') {
    const keys = SETTINGS.controls.keys || (SETTINGS.controls.keys = {});
    if (keys.heavy && keys.heavy.length === 1 && keys.heavy[0] === 'KeyQ') keys.heavy = ['KeyV'];
    keys.focus = ['KeyQ'];
    localStorage.setItem('tk_keys_v', '6');
  }
} catch (e) { }
const Q = SETTINGS.gfx; // live quality object
try { if (localStorage.getItem('tk_gfx_ok') !== '4' && !IS_MOBILE && SETTINGS.preset === 'high') SETTINGS.preset = 'medium'; } catch (e) { }
try { if (PRESETS[SETTINGS.preset] && (localStorage.getItem('tk_gfx_ok') !== '4' || Q.label !== PRESETS[SETTINGS.preset].label)) { Object.assign(Q, PRESETS[SETTINGS.preset]); localStorage.setItem('tk_gfx_ok', '4'); } } catch (e) { }
if (Q.autoRes === undefined) Q.autoRes = 1;
if (Q.motionBlur === undefined) Q.motionBlur = 0;
const DYNRES = { k: 1, t: 0, ema: 16, cool: 0 }; // automatic resolution: keeps the game smooth on any machine
function applyPreset(name) { SETTINGS.preset = name; Object.assign(Q, PRESETS[name]); saveSettings(); BUS.emit('quality'); }

// -------------------------------------------------------------------- input
const ACTIONS = [
  ['forward', 'Vorwärts'], ['back', 'Rückwärts'], ['left', 'Links'], ['right', 'Rechts'], ['sprint', 'Sprinten'], ['crouch', 'Ducken / Schleichen'], ['jump', 'Springen / Abrollen'],
  ['dodge', 'Ausweichrolle'], ['attack', 'Leichter Angriff'], ['heavy', 'Schwerer Angriff'], ['block', 'Blocken / Zielen'], ['kick', 'Tritt (Deckung brechen)'],
  ['interact', 'Interagieren / Attentat'], ['heal', 'Heilen'], ['throw', 'Werfen (Kunai/Bombe)'], ['nextItem', 'Nächstes Wurfobjekt'],
  ['w1', 'Waffe 1 (Haupt)'], ['w2', 'Waffe 2 (Neben)'], ['w3', 'Bogen'], ['lock', 'Ziel fixieren'], ['view', 'Ego-Perspektive'],
  ['horse', 'Pferd rufen'], ['map', 'Karte'], ['inventory', 'Inventar'], ['journal', 'Tagebuch / Missionen'], ['skills', 'Training & Fähigkeiten'], ['lexikon', 'Lexikon (Suche)'], ['pause', 'Pause'],
  ['skip', 'Überspringen'], ['chat', 'Chat (Online)'], ['bow', 'Verbeugen (Emote)'], ['focus', 'Fährtensinn'], ['music', 'SoundCloud-Player ein/aus'], ['ability', 'Rang-Fähigkeit (Kiai / Schattenschritt)'],
];
const DEFAULT_KEYS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], sprint: ['KeyC'], crouch: ['ShiftLeft', 'ShiftRight'], jump: ['Space'],
  dodge: ['AltLeft', 'AltRight'], attack: ['Mouse0'], heavy: ['KeyV'], block: ['Mouse2'], kick: ['KeyG'], interact: ['KeyF'], heal: ['KeyR'], throw: ['KeyX'], nextItem: ['KeyZ'],
  w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'], w4: ['Digit4'], w5: ['Digit5'], w6: ['Digit6'], w7: ['Digit7'], w8: ['Digit8'], w9: ['Digit9'], lock: ['Mouse1', 'Tab'], view: ['F5', 'KeyV'], horse: ['KeyH'], map: ['KeyM'], inventory: ['KeyE'], journal: ['KeyL'], skills: ['KeyK'], lexikon: ['KeyJ'],
  pause: ['Escape'], skip: ['KeyX'], chat: ['KeyT'], bow: ['KeyB'], focus: ['KeyQ'], music: ['KeyP'], ability: ['KeyU'],
};
// standard gamepad: 0 A 1 B 2 X 3 Y 4 LB 5 RB 6 LT 7 RT 8 Back 9 Start 10 LS 11 RS 12 up 13 down 14 left 15 right
const DEFAULT_PAD = { jump: [0], dodge: [1], attack: [2], heavy: [3], block: [6], kick: [5], interact: [0], heal: [13], throw: [4], nextItem: [15], lock: [11], view: [12], horse: [14], map: [8], pause: [9], sprint: [10], crouch: [], w1: [], w2: [], w3: [], w4: [], skip: [2], inventory: [], journal: [], skills: [], bow: [], focus: [], chat: [], music: [], ability: [7] };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', '↑', '↓', '←', '→'];
const KEYNAMES = { Space: 'Leertaste', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Strg', AltLeft: 'Alt', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Mouse0: 'Linksklick', Mouse1: 'Mittelklick', Mouse2: 'Rechtsklick', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
const keyName = c => KEYNAMES[c] || (c || '').replace('Key', '').replace('Digit', '');
const INPUT = {
  keys: {}, prevKeys: {}, pad: null, padBtn: [], prevPadBtn: [], mouseDX: 0, mouseDY: 0, wheel: 0, device: IS_TOUCH ? 'touch' : 'kb',
  binds: Object.assign({}, DEFAULT_KEYS, SETTINGS.controls.keys || {}), padBinds: Object.assign({}, DEFAULT_PAD, SETTINGS.controls.pad || {}),
  touch: { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, btn: {}, prevBtn: {} }, rebinding: null, locked: false, blocked: false, typing: false,
  down(a) { if (this.blocked) return false; for (const k of this.binds[a] || []) if (this.keys[k]) return true; for (const b of this.padBinds[a] || []) if (this.padBtn[b]) return true; return !!this.touch.btn[a]; },
  hit: {},
  pressed(a) { if (this.blocked) return false; for (const k of this.binds[a] || []) if (this.hit[k] || this.keys[k] && !this.prevKeys[k]) return true; for (const b of this.padBinds[a] || []) if (this.padBtn[b] && !this.prevPadBtn[b]) return true; return !!(this.touch.btn[a] && !this.touch.prevBtn[a] || this.touch.hit && this.touch.hit[a]); },
  released(a) { for (const k of this.binds[a] || []) if (!this.keys[k] && this.prevKeys[k]) return true; for (const b of this.padBinds[a] || []) if (!this.padBtn[b] && this.prevPadBtn[b]) return true; return !!(!this.touch.btn[a] && this.touch.prevBtn[a]); },
  move() {
    let x = 0, y = 0;
    if (!this.blocked) {
      if (this.down('forward')) y += 1; if (this.down('back')) y -= 1; if (this.down('right')) x += 1; if (this.down('left')) x -= 1;
      if (this.pad) { const dz = SETTINGS.controls.deadzone; const ax = this.pad.axes[0] || 0, ay = this.pad.axes[1] || 0; const m = Math.hypot(ax, ay); if (m > dz) { const s = (m - dz) / (1 - dz) / m; x += ax * s; y -= ay * s; } }
      x += this.touch.move.x; y += this.touch.move.y;
    }
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    return { x, y, mag: Math.min(1, m) };
  },
  look(dt) {
    const c = SETTINGS.controls; let dx = this.mouseDX * .0022 * c.sens, dy = this.mouseDY * .0019 * c.sens;
    if (this.pad) { const dz = c.deadzone; let ax = this.pad.axes[2] || 0, ay = this.pad.axes[3] || 0; if (Math.abs(ax) < dz) ax = 0; if (Math.abs(ay) < dz) ay = 0; dx += Math.sign(ax) * ax * ax * 3.2 * dt * c.padSens; dy += Math.sign(ay) * ay * ay * 2.4 * dt * c.padSens; }
    dx += this.touch.look.x * .0042 * c.sens; dy += this.touch.look.y * .0036 * c.sens; this.touch.look.x = this.touch.look.y = 0;
    if (!this.typing) { const k = this.keys, r = 2.4 * dt * c.sens; if (k.ArrowLeft) dx -= r; if (k.ArrowRight) dx += r; if (k.ArrowUp) dy -= r * .7; if (k.ArrowDown) dy += r * .7; }
    if (c.invertY) dy = -dy; this.mouseDX = this.mouseDY = 0;
    if (this.blocked) return { dx: 0, dy: 0 };
    return { dx, dy };
  },
  update() {
    this.prevPadBtn = this.padBtn.slice();
    let pads = []; try { if (navigator.getGamepads && !this.noPads) pads = navigator.getGamepads() || []; } catch (e) { this.noPads = true; } this.pad = null;
    for (const p of pads) if (p && p.connected) { this.pad = p; break; }
    if (this.pad) { const b = this.pad.buttons.map(x => x.pressed || x.value > .5); if (b.some(Boolean) || Math.abs(this.pad.axes[0]) > .3 || Math.abs(this.pad.axes[2]) > .3) this.device = 'pad'; this.padBtn = b; } else this.padBtn = [];
  },
  // after update(): call at end of frame to clear one-shot keys like wheel
  endFrame() { this.wheel = 0; this.prevKeys = Object.assign({}, this.keys); this.touch.prevBtn = Object.assign({}, this.touch.btn); this.hit = {}; this.touch.hit = {}; },
  glyph(a) {
    if (this.device === 'pad') { const b = (this.padBinds[a] || [])[0]; return b !== undefined ? PAD_NAMES[b] : '?'; }
    if (this.device === 'touch') return '◉';
    return keyName((this.binds[a] || [])[0]);
  },
  rumble(strength = .5, ms = 120) { if (!SETTINGS.controls.vibration) return; try { const p = this.pad; if (p && p.vibrationActuator) p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * .6 }); else if (navigator.vibrate && IS_TOUCH) navigator.vibrate(ms * strength); } catch (e) { } },
};
addEventListener('keydown', e => {
  if (INPUT.typing) return;
  if (INPUT.rebinding) { e.preventDefault(); INPUT.rebinding(e.code); return; }
  if (!e.repeat && !INPUT.keys[e.code]) INPUT.hit[e.code] = true; INPUT.keys[e.code] = true; INPUT.device = 'kb';
  if (G.mode === 'play' && e.code === 'KeyW' && !e.repeat) { const n = performance.now(); if (n - (INPUT.lastW || 0) < 280) INPUT.dblW = true; INPUT.lastW = n; }
  if (['Space', 'Tab', 'KeyF', 'AltLeft', 'ArrowUp', 'ArrowDown', 'F5', 'AltRight'].includes(e.code) && document.activeElement && document.activeElement.tagName !== 'INPUT') e.preventDefault();
});
addEventListener('keyup', e => { INPUT.keys[e.code] = false; if (e.code === 'KeyW') INPUT.dblW = false; });
addEventListener('blur', () => { INPUT.keys = {}; });
addEventListener('mousedown', e => {
  if (INPUT.rebinding && e.target.closest && !e.target.closest('.keybtn')) { INPUT.rebinding('Mouse' + e.button); return; }
  if (e.target !== $('c')) return; INPUT.keys['Mouse' + e.button] = true; INPUT.hit['Mouse' + e.button] = true; INPUT.device = 'kb';
});
addEventListener('mouseup', e => { INPUT.keys['Mouse' + e.button] = false; });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (document.pointerLockElement === $('c')) { INPUT.mouseDX += e.movementX; INPUT.mouseDY += e.movementY; } else if (e.target === $('c') && G.mode === 'play' && !UI.modal && !G.choosing) { const k = e.buttons ? 1.6 : 1.2; INPUT.mouseDX += e.movementX * k; INPUT.mouseDY += e.movementY * k; } });
addEventListener('wheel', e => { INPUT.wheel += Math.sign(e.deltaY); }, { passive: true });
document.addEventListener('pointerlockchange', () => { INPUT.locked = document.pointerLockElement === $('c'); BUS.emit('lockchange', INPUT.locked); });
function lockPointer() { if (IS_TOUCH && !matchMedia('(pointer:fine)').matches) return; try { const p = $('c').requestPointerLock({ unadjustedMovement: false }); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
function unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }

// ---------------------------------------------------------------- game state
const G = {
  time: 0, rtime: 0, frame: 0, dt: 0, rdt: 0, timeScale: 1, slowmo: 0, slowmoScale: .3, hitstop: 0, shake: 0, focusBlend: 0, mode: 'loading', paused: false, cine: false,
  dmgFlash: 0, flash: 0, day: 0, hour: 7.5, weather: 'clear', weatherT: 0, wet: 0, indoor: 0, inBuilding: null, kills: 0, online: false, fps: 60,
};
const SAVE = { v: 3, slot: 0 }; // filled by game start/load
