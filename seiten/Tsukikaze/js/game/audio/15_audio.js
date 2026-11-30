// =============================================================================
//  15 AUDIO: procedural sound effects (WebAudio), positional panning,
//            adaptive pentatonic music (koto, shakuhachi, taiko), ambience
//            (wind, waves, rain, birds, crickets), speech, SoundCloud
// =============================================================================
const AUDIO = { ctx: null, master: null, bus: {}, noiseBuf: null, ready: false, mode: 'menu', modeT: 0, amb: {}, next: 0, bar: 0, scPlaying: false };
AUDIO.init = function () {
  if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
  try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const c = this.ctx; this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; this.master.connect(comp).connect(c.destination);
  // reverb (generated impulse) for music & big sounds
  const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = .35; this.verb.connect(vg).connect(this.master);
  for (const k of ['music', 'sfx', 'amb', 'ui']) { const g = c.createGain(); g.connect(this.master); this.bus[k] = g; }
  this.bus.musicVerb = c.createGain(); this.bus.musicVerb.gain.value = .6; this.bus.music.connect(this.bus.musicVerb).connect(this.verb);
  this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  this.ready = true; this.apply(); this.startAmbience(); setInterval(() => this.schedule(), 60);
};
AUDIO.apply = function () { if (!this.ready) return; const A = SETTINGS.audio, t = this.ctx.currentTime; this.master.gain.setTargetAtTime(A.master, t, .1); this.bus.sfx.gain.setTargetAtTime(A.sfx, t, .1); this.bus.amb.gain.setTargetAtTime(A.ambience, t, .3); this.bus.ui.gain.setTargetAtTime(A.ui, t, .1); this.bus.music.gain.setTargetAtTime(A.music * (SNDC.playing && A.scReplace ? 0 : 1), t, .6); };
addEventListener('pointerdown', () => AUDIO.init(), { once: false }); addEventListener('keydown', () => AUDIO.init(), { once: false });
// ---------------------------------------------------------------- helpers
function spatial(pos) { if (!pos || !camera) return { v: 1, pan: 0 }; const dx = pos.x - camera.position.x, dz = pos.z - camera.position.z, dy = pos.y - camera.position.y; const d = Math.hypot(dx, dy, dz); const r = _v4.set(1, 0, 0).applyQuaternion(camera.quaternion); return { v: 1 / (1 + d * d / 120), pan: clamp((dx * r.x + dz * r.z) / (d + 1), -1, 1) * .8, d }; }
function out(bus, pan, wet = 0) { const c = AUDIO.ctx; const p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan || 0; p.connect(AUDIO.bus[bus] || AUDIO.bus.sfx); if (wet > 0) { const w = c.createGain(); w.gain.value = wet; p.connect(w).connect(AUDIO.verb); } return p; }
function env(g, t, a, peak, d, sus = 0) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(1e-4, sus || 1e-4), t + a + d); }
function tone(f, dur, o = {}) { if (!AUDIO.ready) return; const c = AUDIO.ctx, t = c.currentTime + (o.delay || 0); const osc = c.createOscillator(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + (o.glide || dur)); if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = f * (o.vibAmt || .02); l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + dur + .1); }
  const g = c.createGain(); env(g, t, o.a || .005, o.v ?? .3, dur); let node = osc; if (o.lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; node.connect(fl); node = fl; } node.connect(g).connect(o.dest || out(o.bus || 'sfx', o.pan, o.wet)); osc.start(t); osc.stop(t + dur + .05); }
function noise(dur, o = {}) { if (!AUDIO.ready) return; const c = AUDIO.ctx, t = c.currentTime + (o.delay || 0); const s = c.createBufferSource(); s.buffer = AUDIO.noiseBuf; s.loop = true; s.playbackRate.value = o.rate || 1; const f = c.createBiquadFilter(); f.type = o.ft || 'bandpass'; f.frequency.setValueAtTime(o.f || 1200, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + dur); f.Q.value = o.q ?? 1; const g = c.createGain(); env(g, t, o.a || .003, o.v ?? .3, dur); s.connect(f).connect(g).connect(o.dest || out(o.bus || 'sfx', o.pan, o.wet)); s.start(t, Math.random()); s.stop(t + dur + .05); }
const sp = (pos, base = 1) => { const s = spatial(pos); return { v: s.v * base, pan: s.pan }; };
// ------------------------------------------------------------ sound bank
const SURF = { grass: [700, 2.5, .09], dirt: [900, 1.8, .11], stone: [2600, 3, .08], wood: [420, 4, .13], sand: [3200, .8, .12], mud: [500, 1.2, .14], snow: [2000, .7, .13], water: [1500, .6, .16] };
Object.assign(SFX_IMPL, {
  swing(v = 1) { noise(.22, { f: 900, f2: 3200, q: 1.2, v: .16 * v, a: .02 }); }, whoosh(v = 1) { noise(.3, { f: 500, f2: 1800, q: .8, v: .14 * v, a: .04 }); },
  clang(v = 1) { const f = rr(1800, 2400); for (const [m, a] of [[1, .22], [2.76, .12], [5.4, .07], [8.9, .04]]) tone(f * m, .5 / m + .15, { v: a * v, type: 'sine', wet: .2 }); noise(.05, { f: 5000, q: .7, v: .25 * v }); },
  parry(v = 1) { SFX_IMPL.clang(1.3 * v); tone(3200, 1.2, { v: .08, f2: 2400, wet: .5 }); tone(4800, .9, { v: .05, wet: .5 }); },
  glint(red) { tone(red ? 900 : 2600, .5, { v: .1, f2: red ? 600 : 3800, wet: .4 }); },
  hit(v = 1, part) { noise(.18, { f: 300, ft: 'lowpass', q: .7, v: .5 * v }); tone(90, .2, { v: .35 * v, f2: 50 }); noise(.08, { f: 2500, ft: 'highpass', v: .18 * v }); },
  hurt() { SFX_IMPL.grunt(SETTINGS.char ? SETTINGS.char.sex : 'm'); }, thud(v = 1) { tone(70, .35, { v: .45 * v, f2: 40 }); noise(.25, { f: 250, ft: 'lowpass', v: .4 * v }); },
  grunt(sex = 'm') { const f = sex === 'f' ? rr(330, 420) : rr(140, 190); const c = AUDIO.ctx; if (!AUDIO.ready) return; tone(f, .22, { type: 'sawtooth', v: .08, f2: f * .7, lp: 900 }); noise(.15, { f: 800, q: 2, v: .05 }); },
  scream(sex = 'm') { const f = sex === 'f' ? rr(600, 760) : rr(260, 330); tone(f, .7, { type: 'sawtooth', v: .07, f2: f * .75, lp: 1800, vib: 7, vibAmt: .03 }); },
  death(kind) { if (kind && kind !== 'human') return SFX_IMPL.animal(kind, 'death'); tone(160, .9, { type: 'sawtooth', v: .07, f2: 80, lp: 700 }); },
  step(v = .6, surf = 'grass', pos) { const S = SURF[surf] || SURF.grass; const s = sp(pos, 1); noise(S[2], { f: S[0] * rr(.85, 1.15), q: S[1], v: .09 * v * s.v, pan: s.pan }); if (surf === 'wood') tone(rr(110, 140), .08, { v: .06 * v * s.v }); if (surf === 'water' || surf === 'mud') noise(.12, { f: 900, q: .6, v: .05 * v * s.v, delay: .03 }); },
  hoof(v = .6, surf = 'dirt', pos) { const s = sp(pos, 1.3); const S = SURF[surf] || SURF.dirt; tone(rr(70, 95), .09, { v: .22 * v * s.v, pan: s.pan }); noise(.06, { f: S[0] * .8, q: S[1], v: .12 * v * s.v, pan: s.pan }); },
  roll() { noise(.35, { f: 400, ft: 'lowpass', v: .2 }); }, splash(v = 1) { noise(.6 * v + .2, { f: 1800, f2: 600, q: .5, v: .3 * v, wet: .2 }); }, swim() { noise(.4, { f: 900, f2: 500, q: .6, v: .07 }); },
  mount(v = 1) { noise(.2, { f: 600, q: .8, v: .12 * v }); tone(220, .12, { v: .05 }); }, whistle() { tone(1800, .35, { v: .12, f2: 2500, glide: .2 }); tone(2500, .3, { v: .1, f2: 1700, delay: .35 }); },
  bell() { for (const [m, a] of [[1, .25], [2.0, .12], [2.92, .1], [4.1, .05], [5.4, .03]]) tone(392 * m, 3 / m + .6, { v: a, wet: .7, bus: 'ui' }); },
  sheath() { noise(.35, { f: 3500, f2: 1800, q: 4, v: .08 }); tone(2600, .1, { v: .05, delay: .33 }); }, guardBreak() { noise(.3, { f: 700, q: .5, v: .5 }); tone(110, .4, { v: .3, f2: 55 }); },
  coins() { for (let i = 0; i < 5; i++) tone(rr(2600, 4200), .12, { v: .06, delay: i * .045, bus: 'ui' }); }, levelUp() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .6, { v: .1, delay: i * .1, wet: .5, bus: 'ui', type: 'triangle' })); },
  boom() { noise(1.6, { f: 1200, f2: 80, ft: 'lowpass', q: .3, v: .9, wet: .5 }); tone(60, 1.2, { v: .7, f2: 28 }); }, smoke() { noise(1.4, { f: 2500, f2: 900, q: .4, v: .15 }); },
  firecracker() { for (let i = 0; i < 6; i++) noise(.05, { f: 3000, q: .5, v: .4, delay: i * .12 }); }, fire() { for (let i = 0; i < 6; i++) noise(.03, { f: rr(1500, 4000), q: 2, v: .05, delay: rr(0, .6) }); },
  gunshot(pos) { const s = sp(pos, 2); noise(.5, { f: 3000, f2: 200, ft: 'lowpass', q: .2, v: .9 * Math.min(1, s.v * 3), pan: s.pan, wet: .6 }); tone(80, .4, { v: .4 * Math.min(1, s.v * 3), f2: 40 }); }, reload() { for (let i = 0; i < 3; i++) noise(.04, { f: 2500, q: 3, v: .1, delay: i * .5 + .2 }); },
  bowRelease(pos) { const s = sp(pos, 1.5); tone(rr(180, 220), .25, { type: 'triangle', v: .18 * s.v, f2: 120, pan: s.pan }); noise(.12, { f: 2200, f2: 900, v: .1 * s.v, pan: s.pan }); }, arrowHit(v = 1) { tone(150, .12, { v: .2 * v, f2: 90 }); noise(.05, { f: 1200, v: .12 * v }); },
  hitProp(kind) { if (kind === 'ceramic') { tone(rr(1800, 2600), .2, { v: .12 }); } else { tone(rr(160, 240), .15, { v: .2 }); noise(.1, { f: 600, v: .15 }); } }, breakProp(kind) { noise(.4, { f: kind === 'ceramic' ? 4000 : 900, q: .5, v: .35 }); for (let i = 0; i < 4; i++) tone(rr(2000, 4000), .1, { v: .05, delay: rr(0, .2) }); },
  cloth() { noise(.3, { f: 1500, q: .5, v: .08 }); }, door(pos) { const s = sp(pos); noise(.4, { f: 600, q: 2, v: .1 * s.v, pan: s.pan }); },
  voice(sex = 'm', len = 20) { if (!AUDIO.ready || !(SETTINGS.audio.voice > 0)) return; const n = clamp(Math.round(len / 12), 1, 6); const base = sex === 'f' ? 260 : 130; for (let i = 0; i < n; i++) tone(base * rr(.9, 1.3), .09, { type: 'sawtooth', v: .025, lp: 1100, delay: i * .11 + rr(0, .04), bus: 'ui' }); },
  anvil(pos) { const s = sp(pos, 1.2); tone(rr(2300, 2500), .6, { v: .14 * s.v, pan: s.pan, wet: .3 }); tone(3700, .3, { v: .06 * s.v, pan: s.pan }); }, dig(pos) { const s = sp(pos); noise(.15, { f: 500, v: .12 * s.v, pan: s.pan }); }, chop(pos) { const s = sp(pos, 1.2); tone(220, .12, { v: .22 * s.v, f2: 140, pan: s.pan }); noise(.08, { f: 1500, v: .12 * s.v, pan: s.pan }); },
  heartbeat() { for (let i = 0; i < 4; i++) { tone(55, .18, { v: .5, delay: i * .9 }); tone(48, .16, { v: .35, delay: i * .9 + .22 }); } }, sense() { tone(220, 1.6, { v: .08, f2: 660, wet: .8, bus: 'ui' }); noise(1.2, { f: 400, f2: 3000, v: .05, wet: .6 }); },
  alert() { tone(880, .18, { v: .12, type: 'triangle', bus: 'ui' }); tone(1320, .22, { v: .1, type: 'triangle', delay: .1, bus: 'ui' }); }, hmm() { tone(600, .2, { v: .05, type: 'triangle', f2: 700, bus: 'ui' }); },
  objective() { tone(784, .4, { v: .06, wet: .4, bus: 'ui' }); }, missionStart() { MUSIC.sting('start'); }, missionDone() { MUSIC.sting('done'); }, banner() { tone(98, 1.8, { v: .2, f2: 90, wet: .7 }); noise(.5, { f: 200, ft: 'lowpass', v: .3 }); },
  uiTick() { tone(1400, .04, { v: .04, bus: 'ui' }); }, uiSelect() { tone(900, .06, { v: .06, bus: 'ui' }); tone(1350, .08, { v: .05, delay: .04, bus: 'ui' }); }, uiOpen() { noise(.15, { f: 1200, f2: 2400, v: .05, bus: 'ui' }); }, uiClose() { noise(.15, { f: 2400, f2: 1200, v: .05, bus: 'ui' }); }, uiBad() { tone(220, .2, { v: .07, type: 'triangle', bus: 'ui' }); },
  discover() { [392, 523, 659].forEach((f, i) => tone(f, 1.2, { v: .07, delay: i * .18, wet: .7, type: 'triangle', bus: 'ui' })); }, titleHit() { tone(55, 2.5, { v: .8, f2: 40, wet: .8 }); noise(.6, { f: 150, ft: 'lowpass', v: .7, wet: .6 }); setTimeout(() => SFX_IMPL.bell(), 400); },
  danger() { tone(73, 2.2, { type: 'sawtooth', v: .1, lp: 400, wet: .5 }); tone(77.8, 2.2, { type: 'sawtooth', v: .08, lp: 400, wet: .5 }); }, warHorn() { tone(146, 2.8, { type: 'sawtooth', v: .14, lp: 700, vib: 4, vibAmt: .01, a: .3, wet: .7 }); tone(219, 2.4, { type: 'sawtooth', v: .07, lp: 800, a: .4, delay: .5, wet: .7 }); },
  eat() { noise(.1, { f: 900, v: .06 }); noise(.1, { f: 800, v: .05, delay: .2 }); }, musicStop() { MUSIC.duck(4); },
  animal(sp_, kind = 'idle', pos) { const s = spatial(pos); const v = (pos ? s.v : .6), pan = pos ? s.pan : 0; const T = (f, d, o) => tone(f, d, Object.assign({ v: .1 * v, pan }, o));
    switch (sp_) {
      case 'horse': if (kind === 'neigh' || kind === 'jump') { T(520, .9, { type: 'sawtooth', f2: 300, lp: 1800, vib: 11, vibAmt: .06 }); } else T(140, .35, { type: 'sawtooth', lp: 500, f2: 110 }); break;
      case 'dog': for (let i = 0; i < (kind === 'bark' ? 2 : 1); i++) { T(rr(380, 460), .12, { type: 'sawtooth', lp: 1400, f2: 250, delay: i * .22 }); noise(.1, { f: 900, q: 1.5, v: .08 * v, pan, delay: i * .22 }); } break;
      case 'cat': T(kind === 'hiss' ? 0 : 700, .5, { type: 'triangle', f2: 450, glide: .5, vib: 6 }); if (kind === 'hiss') noise(.5, { f: 4000, q: .5, v: .1 * v, pan }); if (kind === 'happy') T(60, .9, { type: 'sawtooth', lp: 200, vib: 22, vibAmt: .3 }); break;
      case 'wolf': if (kind === 'howl') T(420, 2.6, { f2: 560, glide: 1.2, vib: 5, vibAmt: .015, wet: .8, v: .09 * Math.max(v, .3) }); else { T(110, .6, { type: 'sawtooth', lp: 500, vib: 30, vibAmt: .1 }); } break;
      case 'bear': noise(1.2, { f: 220, q: 1.5, v: .3 * v, pan }); T(70, 1.2, { type: 'sawtooth', lp: 300, vib: 25, vibAmt: .2 }); break;
      case 'boar': for (let i = 0; i < 3; i++) T(rr(120, 160), .12, { type: 'sawtooth', lp: 600, delay: i * .15 }); break;
      case 'cow': T(130, 1.4, { type: 'sawtooth', lp: 700, f2: 115, a: .2 }); break; case 'goat': T(500, .5, { type: 'sawtooth', lp: 1500, vib: 14, vibAmt: .05 }); break;
      case 'deer': case 'stag': T(kind === 'alert' ? 900 : 700, .25, { type: 'triangle', f2: 500 }); break; case 'fox': T(900, .3, { type: 'sawtooth', lp: 2000, f2: 600 }); break;
      case 'crow': for (let i = 0; i < 2; i++) T(700, .18, { type: 'sawtooth', lp: 1600, f2: 550, delay: i * .25 }); break; case 'gull': T(1200, .5, { type: 'triangle', f2: 800, vib: 9, vibAmt: .05 }); break;
      case 'chicken': for (let i = 0; i < 3; i++) T(rr(600, 900), .1, { type: 'triangle', delay: i * .12 }); break; case 'crane': case 'heron': T(500, .6, { type: 'sawtooth', lp: 1200, f2: 420 }); break;
      case 'monkey': for (let i = 0; i < 3; i++) T(rr(900, 1300), .15, { type: 'triangle', f2: 700, delay: i * .14 }); break;
      default: if (kind === 'takeoff') noise(.4, { f: 1200, q: .5, v: .08 * v, pan }); }
    if (kind === 'takeoff' && sp_ !== 'chicken') for (let i = 0; i < 4; i++) noise(.06, { f: 900, q: .7, v: .06 * v, pan, delay: i * .07 }); },
});
BUS.on('thunder', (d = 1) => { noise(3.5, { f: 400, f2: 60, ft: 'lowpass', q: .3, v: .6 * d, wet: .8, bus: 'amb' }); tone(40, 3, { v: .4 * d, f2: 30, bus: 'amb' }); });
BUS.on('door', p => SFX_IMPL.door(p));
// ------------------------------------------------------------------ music
const SCALES = { in: [0, 1, 5, 7, 8], yo: [0, 2, 5, 7, 9], hira: [0, 2, 3, 7, 8] };
const MUSIC = { lastNote: 0, motif: [], step: 0, duckT: 0, intensity: 0,
  duck(sec) { this.duckT = sec; },
  sting(kind) { if (!AUDIO.ready) return; const r = 220; const S = kind === 'done' ? SCALES.yo : SCALES.in; (kind === 'done' ? [0, 2, 4, 5] : [0, 3, 4]).forEach((k, i) => koto(r * Math.pow(2, S[k % 5] / 12) * (k > 4 ? 2 : 1), i * .14, .25)); taiko(0, .6); },
};
function koto(f, delay = 0, v = .14) { tone(f, 1.6, { type: 'triangle', v, a: .004, delay, bus: 'music', lp: 3200 }); tone(f * 2.01, .7, { type: 'sine', v: v * .35, delay, bus: 'music' }); tone(f * 3.02, .3, { type: 'sine', v: v * .15, delay, bus: 'music' }); }
function flute(f, dur, delay = 0, v = .07) { tone(f, dur, { type: 'sine', v, a: .25, delay, bus: 'music', vib: 5, vibAmt: .008 }); noise(dur * .6, { f: f * 2, q: 8, v: v * .25, a: .2, delay, bus: 'music' }); }
function taiko(delay = 0, v = .5) { tone(rr(62, 70), .7, { v, f2: 42, delay, bus: 'music' }); noise(.12, { f: 400, ft: 'lowpass', v: v * .5, delay, bus: 'music' }); }
function drone(f, dur, v = .04) { tone(f, dur, { type: 'sawtooth', v, a: dur * .3, lp: 380, bus: 'music' }); tone(f * 1.5, dur, { type: 'sawtooth', v: v * .6, a: dur * .3, lp: 380, bus: 'music' }); }
AUDIO.schedule = function () {
  if (!this.ready) return; const c = this.ctx; const now = c.currentTime; if (now < this.next - .15) return;
  const P = PLAYER; let mode = G.mode === 'menu' || G.mode === 'creator' ? 'menu' : 'explore';
  if (G.mode === 'play' && P) { const enemies = ACTORS.some(a => a.kind === 'enemy' && a.alive && a.spawned && a.aware && hostile(a, P) && a.dist(P) < 35); if (STORY.boss && STORY.boss.alive && STORY.boss.aware) mode = 'boss'; else if (enemies) mode = 'combat'; else if (TOD.night > .6) mode = 'night'; else if (G.inBuilding) mode = 'indoor'; }
  if (G.cine) mode = this.mode === 'combat' || this.mode === 'boss' ? 'explore' : this.mode;
  this.mode = mode; MUSIC.duckT = Math.max(0, MUSIC.duckT - .3);
  const tempo = mode === 'boss' ? .28 : mode === 'combat' ? .32 : mode === 'menu' ? .62 : .55; this.next = Math.max(now, this.next) + tempo; const stepT = this.next - now;
  if (SNDC.playing && SETTINGS.audio.scReplace || MUSIC.duckT > 0 || SETTINGS.audio.music <= .01) return;
  const S = mode === 'night' ? SCALES.in : mode === 'combat' || mode === 'boss' ? SCALES.hira : mode === 'menu' ? SCALES.in : SCALES.yo; const root = mode === 'boss' ? 110 : 146.8; const st = MUSIC.step++;
  const note = (deg, oct = 0) => root * Math.pow(2, (S[((deg % 5) + 5) % 5] + 12 * (oct + Math.floor(deg / 5))) / 12);
  if (st % 32 === 0) drone(root / 2, tempo * 32, mode === 'boss' ? .05 : .03);
  if (mode === 'combat' || mode === 'boss') { if (st % 2 === 0) taiko(stepT, st % 8 === 0 ? .55 : .3); if (st % 8 === 4) taiko(stepT + tempo * .5, .25); if (rand() < .7) koto(note(Math.floor(rand() * 7), 1), stepT, .09); if (mode === 'boss' && st % 16 === 0) tone(root / 2, tempo * 8, { type: 'sawtooth', v: .06, lp: 600, delay: stepT, bus: 'music' }); return; }
  if (!MUSIC.motif.length || st % 16 === 0) { MUSIC.motif = []; let d = Math.floor(rand() * 5); for (let i = 0; i < 8; i++) { d += Math.floor(rr(-2, 3)); MUSIC.motif.push(rand() < .3 ? null : d); } }
  const m = MUSIC.motif[st % 8]; if (m !== null && rand() < (mode === 'indoor' ? .5 : .75)) koto(note(m, 1), stepT, mode === 'night' ? .07 : .1);
  if (st % 16 === 8 && rand() < .7) flute(note(Math.floor(rand() * 5), 2), tempo * rr(3, 6), stepT, mode === 'night' ? .06 : .05);
  if (mode === 'menu' && st % 8 === 0) taiko(stepT, .18);
};
// --------------------------------------------------------------- ambience
AUDIO.startAmbience = function () {
  const c = this.ctx; const mk = (f, type, q) => { const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.bus.amb); s.start(); return { g, fl }; };
  this.amb.wind = mk(500, 'lowpass', .5); this.amb.waves = mk(700, 'lowpass', .3); this.amb.rain = mk(3500, 'highpass', .3); this.amb.fire = mk(2500, 'bandpass', 2);
  setInterval(() => this.ambTick(), 200);
};
AUDIO.ambTick = function () {
  if (!this.ready || !PLAYER && G.mode !== 'menu') return; const c = this.ctx, t = c.currentTime; const p = PLAYER ? PLAYER.pos : camera.position; const W = WEATHER.cur; const indoor = G.indoor || 0;
  const wind = clamp(.05 + W.wind * .08 + Math.max(0, p.y - 60) / 400, 0, .4) * (1 - indoor * .7); this.amb.wind.g.gain.setTargetAtTime(wind * (.7 + Math.sin(t * .3) * .3), t, .8); this.amb.wind.fl.frequency.setTargetAtTime(350 + W.wind * 250 + Math.sin(t * .17) * 120, t, 1);
  let coast = 0; if (G.frame % 5 === 0 || this._coast === undefined) { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; if (hAt(p.x + Math.cos(a) * 60, p.z + Math.sin(a) * 60) < -1) coast++; } this._coast = coast / 8; }
  this.amb.waves.g.gain.setTargetAtTime(this._coast * .25 * (.6 + .4 * Math.sin(t * .5)) * (1 - indoor * .6), t, .6);
  this.amb.rain.g.gain.setTargetAtTime(W.rain * .12 * (1 - indoor * .5), t, 1);
  const fire = FIRES.length ? Math.max(...FIRES.map(f => 1 / (1 + f.pos.distanceTo(p) / 6))) : 0; this.amb.fire.g.gain.setTargetAtTime(fire * .08, t, .3);
  if (G.mode === 'play' && !indoor && rand() < .12) { if (TOD.night > .6) { if (rand() < .6) for (let i = 0; i < 3; i++) tone(rr(4200, 4800), .04, { v: .012, delay: i * .07, bus: 'amb', pan: rr(-.8, .8) }); } else if (W.rain < .3) { const f = rr(2200, 3800); tone(f, .08, { v: .02, f2: f * rr(1.1, 1.4), bus: 'amb', pan: rr(-.9, .9) }); tone(f * 1.2, .06, { v: .015, delay: .1, bus: 'amb' }); } }
};
// ------------------------------------------------------------------ speech
let _voice = null; function speak(text, pitch = 1) { if (!SETTINGS.audio.tts || !window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/\*[^*]*\*/g, '')); if (!_voice) _voice = speechSynthesis.getVoices().find(v => /^de/i.test(v.lang)) || null; if (_voice) u.voice = _voice; u.lang = 'de-DE'; u.pitch = clamp(pitch, .5, 1.8); u.rate = 1.02; u.volume = SETTINGS.audio.master; speechSynthesis.speak(u); } catch (e) { } }
// --------------------------------------------------------------- SoundCloud
const SNDC = { widget: null, playing: false, currentUrl: '', apiP: null,
  api() { if (window.SC && window.SC.Widget) return Promise.resolve(); if (this.apiP) return this.apiP; this.apiP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js'; s.onload = () => res(); s.onerror = () => rej(new Error('SoundCloud nicht erreichbar')); document.head.appendChild(s); }); return this.apiP; },
  async load(url, play) {
    url = (url || '').trim(); if (!/soundcloud\.com\//i.test(url)) { notify('Bitte einen SoundCloud-Link einfügen (z. B. https://soundcloud.com/künstler/sets/playlist).', 'red'); return; }
    if (!/^https?:/i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
    this.currentUrl = url.split('?')[0];
    const wrap = $('scWrap'); wrap.innerHTML = ''; wrap.classList.remove('mini');
    // Den Player sofort mit dem vom Benutzer angeforderten auto_play erzeugen.
    // Ein vorheriger oEmbed-fetch verliert sonst die Benutzeraktion und Browser blockieren play().
    const src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(url.split('?')[0]) + '&auto_play=' + (play ? 'true' : 'false') + '&visual=false&show_comments=false&hide_related=true&show_teaser=false&buying=false&sharing=false&download=false&color=%23d8b46a';
    const bar = document.createElement('div'); bar.className = 'scBar'; bar.innerHTML = '<span>♪ SOUNDCLOUD <i>[' + keyName((INPUT.binds.music || [])[0]) + ']</i></span>';
    const ctl = document.createElement('div'); ctl.className = 'scCtl'; const mk = (t, title, fn) => { const b = document.createElement('button'); b.textContent = t; b.title = title; b.onclick = fn; ctl.appendChild(b); return b; };
    mk('⏮', 'Vorheriger Titel', () => this.prev()); this.ppBtn = mk('▶', 'Abspielen / Pause', () => this.toggle()); mk('⏭', 'Nächster Titel', () => this.next()); mk('✕', 'Fenster schließen (Musik läuft weiter)', () => this.show(false));
    bar.appendChild(ctl); wrap.appendChild(bar);
    const f = document.createElement('iframe'); f.width = '100%'; f.height = '120'; f.allow = 'autoplay; encrypted-media'; f.style.border = '0'; f.src = src; wrap.appendChild(f);
    this.playing = false; let started = false; this.playRequested = !!play;
    try { await this.api(); const W = window.SC.Widget(f); this.widget = W; const E = window.SC.Widget.Events;
      W.bind(E.READY, () => { this.volume(); if (this.playRequested) { W.play(); setTimeout(() => { if (!started && this.playRequested) W.play(); }, 250); setTimeout(() => { if (!started && this.playRequested) notify('Falls die Musik nicht startet: im Player ▶ drücken oder die SoundCloud-Wiedergabe erlauben.', 'blue'); }, 3500); } });
      W.bind(E.PLAY, () => { started = true; this.playing = true; if (this.ppBtn) this.ppBtn.textContent = '⏸'; AUDIO.apply(); }); W.bind(E.PAUSE, () => { this.playing = false; if (this.ppBtn) this.ppBtn.textContent = '▶'; AUDIO.apply(); }); W.bind(E.FINISH, () => { W.next(); });
      W.bind(E.ERROR, () => notify('SoundCloud: Dieser Titel/diese Playlist kann nicht eingebettet werden.', 'red'));
    } catch (e) { notify('SoundCloud-Steuerung nicht erreichbar – öffne den Player mit ' + keyName((INPUT.binds.music || [])[0]) + ' und drück ▶.', 'red'); }
  },
  toggle() { if (this.widget) this.widget.toggle(); else if (SETTINGS.audio.scUrl) this.load(SETTINGS.audio.scUrl, true); }, next() { if (this.widget) { this.widget.next(); this.widget.play(); } }, prev() { if (this.widget) { this.widget.prev(); this.widget.play(); } },
  shown: false, show(on) { const w = $('scWrap'); if (on && !w.children.length) { if (SETTINGS.audio.scUrl) this.load(SETTINGS.audio.scUrl, false); else { notify('Füge zuerst unter Audio & Musik einen SoundCloud-Link ein.', 'blue'); return; } } this.shown = !!on; w.classList.toggle('show', this.shown); if (this.shown) unlockPointer(); else if (G.mode === 'play' && !UI.screen && !G.cine) lockPointer(); updateCursor && updateCursor(); },
  stop() { if (this.widget) try { this.widget.pause(); } catch (e) { } this.widget = null; this.currentUrl = ''; this.playing = false; $('scWrap').innerHTML = ''; AUDIO.apply(); },
  volume() { if (this.widget) this.widget.setVolume(Math.round(SETTINGS.audio.scVol * SETTINGS.audio.master * 100)); },
};
