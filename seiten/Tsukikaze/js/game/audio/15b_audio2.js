// =============================================================================
//  15b SOUND OVERHAUL: layered, physically-motivated procedural sounds
//      footsteps per surface (heel + roll + toe, debris), rustling vegetation,
//      blades, impacts, bow, water, fire, doors, coins; richer ambience
//      (bird species by place & time, cicadas, frogs, uguisu, temple bells,
//      wind chimes, crows, surf).
// =============================================================================
// short filtered noise grain
const sps = (p, b = 1) => p && p.isVector3 ? sp(p, b) : { v: b, pan: 0 };
function grain(t0, f, q, v, dur, o = {}) { noise(dur, Object.assign({ f, q, v, a: o.a || .002, delay: t0 }, o)); }
// a percussive resonant "body" (wood, stone, flesh): sine burst with fast pitch drop
function body(t0, f, v, dur, o = {}) { tone(f, dur, Object.assign({ v, f2: f * (o.drop ?? .55), glide: dur * .7, delay: t0, a: .002 }, o)); }
const STEP = {
  grass: (v, s) => { body(0, rr(70, 90), .2 * v, .09, s); grain(.005, rr(250, 380), .8, .22 * v, .06, Object.assign({ ft: 'lowpass' }, s)); for (let i = 0; i < 3; i++) grain(.01 + i * .025, rr(3200, 5200), 1.5, .05 * v, .05, s); grain(.06, rr(2200, 3000), .7, .04 * v, .12, s); },
  dirt: (v, s) => { body(0, rr(90, 120), .22 * v, .08, s); grain(.004, rr(400, 600), .9, .2 * v, .06, Object.assign({ ft: 'lowpass' }, s)); for (let i = 0; i < 4; i++) grain(.01 + i * .015, rr(1400, 2600), 2.2, .05 * v, .025, s); },
  stone: (v, s) => { grain(0, rr(3000, 4200), 2.5, .16 * v, .025, s); body(0, rr(140, 170), .12 * v, .05, s); tone(rr(850, 1250), .045, Object.assign({ v: .04 * v, delay: .004, type: 'triangle' }, s)); grain(.05, rr(5000, 7000), 3, .05 * v, .02, s); },
  wood: (v, s) => { body(0, rr(110, 135), .28 * v, .14, Object.assign({ drop: .8 }, s)); grain(0, rr(380, 460), 6, .16 * v, .1, s); grain(.01, rr(1600, 2200), 2, .05 * v, .03, s); if (rand() < .18) tone(rr(260, 320), .28, Object.assign({ type: 'sawtooth', v: .012 * v, f2: rr(220, 260), vib: 13, vibAmt: .02, lp: 900, delay: .04 }, s)); },
  tatami: (v, s) => { body(0, rr(80, 100), .12 * v, .08, s); grain(.003, rr(1500, 2200), .5, .08 * v, .09, s); },
  sand: (v, s) => { body(0, 75, .1 * v, .07, s); for (let i = 0; i < 7; i++) grain(i * .012, rr(2400, 5200), 1.2, .045 * v, .025, s); grain(.01, 700, .6, .08 * v, .12, Object.assign({ ft: 'lowpass' }, s)); },
  mud: (v, s) => { body(0, 85, .2 * v, .1, s); tone(rr(220, 260), .14, Object.assign({ v: .06 * v, f2: 110, delay: .03, lp: 700 }, s)); grain(.05, 600, .8, .12 * v, .16, Object.assign({ f2: 1600 }, s)); },
  snow: (v, s) => { for (let i = 0; i < 6; i++) grain(i * .015, rr(3500, 6000), 2, .05 * v, .03, s); body(0, 90, .1 * v, .08, s); },
  water: (v, s) => { grain(0, rr(900, 1400), .7, .16 * v, .18, Object.assign({ f2: 600 }, s)); for (let i = 0; i < 3; i++) tone(rr(1800, 3200), .03, Object.assign({ v: .025 * v, f2: rr(2500, 4200), delay: .04 + i * .03 }, s)); },
};
Object.assign(SFX_IMPL, {
  step(v = .6, surf = 'grass', pos) {
    const s = sps(pos, 1); if (s.v < .02) return; let k = surf; if (k === 'wood' && G.inBuilding && G.inBuilding.T && ['house', 'minka', 'inn', 'teahouse', 'dojo', 'temple'].includes(G.inBuilding.type) && rand() < .5) k = 'tatami';
    (STEP[k] || STEP.grass)(v * s.v, { pan: s.pan });
    // moving through tall grass, reeds or bamboo leaves: a swishing brush on top
    if ((surf === 'grass' || surf === 'mud') && pos && Q.grass > .05 && rand() < .55) { const wet = waterDepthAt(pos.x + 3, pos.z) > 0 || waterDepthAt(pos.x - 3, pos.z) > 0; SFX_IMPL.rustle(v * (wet ? 1.2 : .8), wet, pos); }
  },
  rustle(v = 1, reed = false, pos) { const s = sps(pos, 1); noise(reed ? .32 : .2, { f: reed ? 1400 : 3800, f2: reed ? 2600 : 5200, q: .7, v: .05 * v * s.v, pan: s.pan, a: .04 }); },
  swing(v = 1) { noise(.26, { f: 500, f2: 2600, q: 1.6, v: .15 * v, a: .03 }); noise(.18, { f: 2400, f2: 900, q: 2.5, v: .06 * v, a: .06, delay: .05 }); tone(rr(700, 900), .18, { type: 'sine', v: .012 * v, f2: 400, delay: .02 }); },
  whoosh(v = 1) { noise(.36, { f: 380, f2: 1600, q: .9, v: .13 * v, a: .06 }); noise(.25, { f: 1500, f2: 600, q: 1.2, v: .06 * v, a: .05, delay: .1 }); },
  hit(v = 1) { body(0, 95, .42 * v, .18); noise(.12, { f: 380, ft: 'lowpass', q: .8, v: .42 * v }); noise(.09, { f: 1200, q: 1.5, v: .14 * v, delay: .01 }); noise(.16, { f: 700, q: .7, v: .07 * v, delay: .04, f2: 300 }); },
  clang(v = 1) { const f = rr(1650, 2350); for (const [m, a, d] of [[1, .2, .9], [2.71, .11, .6], [5.2, .07, .4], [8.6, .04, .3], [12.1, .02, .2]]) tone(f * m * rr(.995, 1.005), d, { v: a * v, type: 'sine', wet: .25, a: .001 }); noise(.04, { f: 6000, ft: 'highpass', v: .22 * v }); noise(.12, { f: 3000, q: 4, v: .05 * v, delay: .01 }); },
  parry(v = 1) { SFX_IMPL.clang(1.25 * v); tone(3300, 1.4, { v: .07, f2: 2500, wet: .55 }); tone(4950, 1.0, { v: .045, wet: .55 }); noise(.3, { f: 8000, ft: 'highpass', v: .05, delay: .02 }); },
  bowDraw(v = 1) { tone(rr(90, 110), .7, { type: 'sawtooth', v: .01 * v, f2: 140, lp: 600, vib: 22, vibAmt: .03 }); noise(.6, { f: 900, q: 3, v: .03 * v, a: .2 }); },
  bowRelease(pos) { const s = sps(pos, 1.4); tone(rr(150, 190), .32, { type: 'triangle', v: .2 * s.v, f2: 95, pan: s.pan }); tone(rr(300, 360), .2, { v: .06 * s.v, f2: 200, pan: s.pan }); noise(.18, { f: 2600, f2: 800, q: 1, v: .1 * s.v, pan: s.pan }); },
  arrowHit(v = 1) { body(0, 160, .22 * v, .1); noise(.04, { f: 1800, q: 2, v: .14 * v }); tone(rr(240, 300), .2, { v: .04 * v, f2: 200, delay: .01, vib: 30, vibAmt: .05 }); },
  splash(v = 1) { noise(.45 * Math.max(.5, v), { f: 1100, f2: 400, q: .5, v: .2 * v, a: .01 }); noise(.25, { f: 3500, q: .8, v: .07 * v }); for (let i = 0; i < 5; i++) tone(rr(1600, 3600), .04, { v: .02 * v, f2: rr(2400, 5000), delay: .08 + rand() * .3 }); },
  swim() { noise(.4, { f: 700, f2: 1400, q: .7, v: .06, a: .1 }); for (let i = 0; i < 2; i++) tone(rr(1500, 2800), .04, { v: .012, delay: .15 + i * .07, f2: rr(2000, 3500) }); },
  cloth() { noise(.28, { f: 1600, f2: 2400, q: .6, v: .06, a: .05 }); noise(.15, { f: 3500, q: .8, v: .025, delay: .08 }); },
  door(pos) { const s = sps(pos); noise(.55, { f: 300, f2: 900, q: 2.5, v: .1 * s.v, pan: s.pan, a: .05 }); body(.5, 140, .1 * s.v, .1, { pan: s.pan }); },
  coins() { for (let i = 0; i < 5; i++) { const f = rr(3000, 5200); tone(f, .2, { v: .035, delay: i * rr(.04, .09), wet: .2 }); tone(f * 2.3, .12, { v: .015, delay: i * .06 }); } },
  fire(pos) { const s = sps(pos, 1); for (let i = 0; i < 3; i++) grain(rand() * .4, rr(1500, 4500), 3, .05 * s.v * rr(.3, 1), .015, { pan: s.pan }); },
  chop(pos) { const s = sps(pos, 1.2); body(0, 180, .3 * s.v, .12, { pan: s.pan }); noise(.08, { f: 1800, q: 1.2, v: .16 * s.v, pan: s.pan }); noise(.25, { f: 500, q: 1, v: .05 * s.v, delay: .05, pan: s.pan }); },
  anvil(pos) { const s = sps(pos, 1.2); const f = rr(900, 1100); for (const [m, a] of [[1, .14], [2.4, .08], [4.1, .05], [6.6, .03]]) tone(f * m, .7 / m + .2, { v: a * s.v, pan: s.pan, wet: .2 }); noise(.03, { f: 5000, ft: 'highpass', v: .15 * s.v }); },
  eat() { for (let i = 0; i < 3; i++) grain(i * .14, rr(800, 1600), 1.5, .04, .05); },
  breakProp(pos) { const s = pos && pos.isVector3 ? sps(pos, 1.2) : { v: 1, pan: 0 }; body(0, 120, .25 * s.v, .15); for (let i = 0; i < 6; i++) grain(i * .02, rr(1500, 4000), 2, .08 * s.v, .03); },
});
// ------------------------------------------------------------------ ambience 2: who sings where and when
const AMB2 = { t: 0, next: 1, bell: 40, chime: 8 };
const BIRDSONG = {
  uguisu: () => { tone(1400, .5, { v: .02, f2: 1500, a: .2, bus: 'amb' }); tone(1700, .12, { v: .022, delay: .55, bus: 'amb' }); tone(2600, .18, { v: .02, f2: 1900, delay: .7, bus: 'amb', vib: 12, vibAmt: .03 }); },           // hō-hokekyo
  suzume: () => { for (let i = 0; i < 3; i++) tone(rr(3800, 4500), .05, { v: .012, f2: rr(3000, 3600), delay: i * .09, bus: 'amb', pan: rr(-.6, .6) }); },
  mejiro: () => { for (let i = 0; i < 6; i++) tone(rr(4200, 5600), .035, { v: .009, f2: rr(4800, 6200), delay: i * .05, bus: 'amb' }); },
  karasu: () => { for (let i = 0; i < 2; i++) { noise(.28, { f: 900, q: 3, v: .03, delay: i * .4, bus: 'amb' }); tone(520, .28, { type: 'sawtooth', v: .012, f2: 420, lp: 1400, delay: i * .4, bus: 'amb' }); } },
  tombi: () => { tone(2200, .9, { v: .015, f2: 1500, a: .1, bus: 'amb', wet: .4 }); tone(1900, .7, { v: .012, f2: 1300, delay: .9, bus: 'amb', wet: .4 }); },          // black kite: pi-hyorororo
  kiji: () => { noise(.12, { f: 1500, q: 6, v: .03, bus: 'amb' }); noise(.12, { f: 1700, q: 6, v: .03, delay: .2, bus: 'amb' }); },
  fukuro: () => { tone(380, .35, { v: .02, f2: 360, bus: 'amb' }); tone(420, .25, { v: .016, delay: .6, bus: 'amb' }); tone(380, .5, { v: .02, delay: .95, f2: 340, bus: 'amb' }); },
  kaeru: () => { const f = rr(380, 520); for (let i = 0; i < 4; i++) tone(f, .05, { type: 'square', v: .006, lp: 1200, delay: i * .08, bus: 'amb', pan: rr(-.8, .8) }); },
  semi: () => { tone(rr(4000, 5200), rr(1.5, 3.5), { type: 'sawtooth', v: .006, lp: 7000, vib: rr(28, 45), vibAmt: .08, a: .4, bus: 'amb', pan: rr(-.7, .7) }); },   // cicadas
  suzumushi: () => { for (let i = 0; i < 4; i++) tone(rr(4300, 4600), .09, { v: .008, delay: i * .14, bus: 'amb', vib: 60, vibAmt: .02 }); },                        // bell cricket
};
AMB2.update = function (dt) {
  if (!AUDIO.ready || G.mode !== 'play' || !PLAYER) return; AMB2.t += dt; AMB2.next -= dt; AMB2.bell -= dt; AMB2.chime -= dt;
  const P = PLAYER.pos, reg = regionAt(P.x, P.z), night = TOD.night > .55, rain = WEATHER.cur.rain > .3, indoor = G.indoor > .5; if (rain) return;
  const nearWater = waterDepthAt(P.x + 10, P.z) > 0 || waterDepthAt(P.x - 10, P.z) > 0 || waterDepthAt(P.x, P.z + 10) > 0 || waterDepthAt(P.x, P.z - 10) > 0;
  const town = ['aoyama', 'shiohama', 'umibe', 'seiryu', 'yumura', 'ashihara'].some(k => LOC[k] && Math.hypot(LOC[k].x - P.x, LOC[k].z - P.z) < (LOC[k].r || 90));
  if (AMB2.next <= 0) { AMB2.next = rr(1.2, 4) * (indoor ? 2.5 : 1); const pool = [];
    if (night) { pool.push('suzumushi', 'suzumushi'); if (nearWater) pool.push('kaeru', 'kaeru', 'kaeru'); if (!town) pool.push('fukuro'); }
    else { pool.push('suzume'); if (town) pool.push('suzume', 'karasu', 'mejiro'); else pool.push('uguisu', 'tombi', 'mejiro', 'kiji'); if (G.hour > 9 && G.hour < 17 && !town) pool.push('semi', 'semi'); if (reg === 'swamp' && nearWater) pool.push('kaeru'); }
    const k = pick(pool); BIRDSONG[k] && BIRDSONG[k](); }
  // temple bell near shrines & temples, wind chimes (fūrin) in villages on breezy days
  if (AMB2.bell <= 0) { AMB2.bell = rr(50, 120); const b = ARCH.buildings.find(b => (b.type === 'temple' || b.type === 'shrine') && Math.hypot(b.x - P.x, b.z - P.z) < 300); if (b) { const f = 110; for (const [m, a] of [[1, .05], [2.0, .025], [2.76, .02], [5.4, .008]]) tone(f * m, 6, { v: a, wet: .7, bus: 'amb', a: .01 }); } }
  if (AMB2.chime <= 0) { AMB2.chime = rr(4, 12); if (town && !night && WEATHER.cur.wind > .6) for (let i = 0; i < 3; i++) tone(rr(2800, 3600), 1.4, { v: .008, delay: i * rr(.08, .2), wet: .5, bus: 'amb' }); }
};
// ------------------------------------------------------------------ voice limiter: never a wall of noise, never invalid values
const VOICES = { ends: [] };
(() => { const _t = tone, _n = noise;
  const admit = (v, dur, bus) => { if (!AUDIO.ready || !isFinite(v) || !isFinite(dur) || v <= 0 || dur <= 0) return false; const now = AUDIO.ctx.currentTime; if (VOICES.ends.length > 40) VOICES.ends = VOICES.ends.filter(e => e > now); const n = VOICES.ends.length;
    if (bus !== 'ui' && (n > 96 || (n > 60 && v < .05) || (n > 75 && v < .12))) return false; VOICES.ends.push(now + dur + .15); return true; };
  tone = function (f, dur, o = {}) { if (!isFinite(f) || f <= 0 || !admit(o.v ?? .3, dur + (o.delay || 0), o.bus)) return; if (o.f2 !== undefined && !(o.f2 > 0)) o.f2 = undefined; return _t(f, dur, o); };
  noise = function (dur, o = {}) { if ((o.f !== undefined && !(o.f > 0)) || !admit(o.v ?? .3, dur + (o.delay || 0), o.bus)) return; if (o.f2 !== undefined && !(o.f2 > 0)) o.f2 = undefined; return _n(dur, o); };
})();
// hard safety: an invalid number must never throw inside the audio engine
(() => { const AP = window.AudioParam && AudioParam.prototype; if (!AP) return;
  for (const k of ['setValueAtTime', 'setTargetAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime']) { const f = AP[k]; AP[k] = function (v, t, c) { if (!isFinite(v) || !isFinite(t) || (c !== undefined && !isFinite(c))) return this; if (k === 'exponentialRampToValueAtTime' && v <= 0) v = 1e-4; try { return f.call(this, v, t, c); } catch (e) { return this; } }; } })();
