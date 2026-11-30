// =============================================================================
//  08 CHARACTERS: Blender packs loader, human/animal assembly, materials,
//                 pose mapping, procedural animation, IK, hit springs, ragdolls
// =============================================================================
const PACKS = {};
function b64ToBuf(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
function loadPack(name) {
  if (PACKS[name]) return PACKS[name];
  const el = document.getElementById('asset-' + name); if (!el) throw new Error('Asset fehlt: ' + name);
  const J = JSON.parse(el.textContent); el.textContent = '';
  const pack = { name, bones: J.bones, extra: J.extra || {}, meshes: {} };
  for (const m of J.meshes) {
    const q = new Uint16Array(b64ToBuf(m.p)), nr = new Int8Array(b64ToBuf(m.nr)), n = m.c;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = m.lo[k] + q[i * 3 + k] * m.sc[k]; nor[i * 3 + k] = nr[i * 3 + k] / 127; }
    const idx = m.i32 ? new Uint32Array(b64ToBuf(m.i)) : new Uint16Array(b64ToBuf(m.i));
    const morphs = {}; for (const k in m.mo) { const d = new Int16Array(b64ToBuf(m.mo[k])); const f = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) f[i] = d[i] * m.sc[i % 3]; morphs[k] = f; }
    pack.meshes[m.n] = { n, pos, nor, idx: Array.from(idx), z: new Uint8Array(b64ToBuf(m.z)), mat: new Uint8Array(b64ToBuf(m.m)), ji: new Uint8Array(b64ToBuf(m.ji)), jw: new Uint8Array(b64ToBuf(m.jw)), morphs };
  }
  return (PACKS[name] = pack);
}
// ---------------------------------------------------------- pose mapping
const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'lSh', 'lEl', 'lWr', 'rSh', 'rEl', 'rWr', 'lHip', 'lKn', 'lAnk', 'rHip', 'rKn', 'rAnk'];
const P0 = () => { const p = {}; for (const j of JOINTS) p[j] = [0, 0, 0]; p.hy = 0; p.hz = 0; p.hx = 0; return p; };
function pose(o) { const p = P0(); for (const k in o) p[k] = Array.isArray(o[k]) ? [...o[k]] : o[k]; return p; }
function copyPose(src, out = P0()) { for (const j of JOINTS) { out[j][0] = src[j][0]; out[j][1] = src[j][1]; out[j][2] = src[j][2]; } out.hy = src.hy; out.hz = src.hz; out.hx = src.hx || 0; return out; }
function mixPose(a, b, t, out = P0()) { for (const j of JOINTS) for (let i = 0; i < 3; i++) out[j][i] = a[j][i] + (b[j][i] - a[j][i]) * t; out.hy = lerp(a.hy, b.hy, t); out.hz = lerp(a.hz, b.hz, t); out.hx = lerp(a.hx || 0, b.hx || 0, t); return out; }
function addPose(a, b, w = 1) { for (const j of JOINTS) for (let i = 0; i < 3; i++) a[j][i] += b[j][i] * w; a.hy += b.hy * w; a.hz += b.hz * w; a.hx = (a.hx || 0) + (b.hx || 0) * w; return a; }
function blendTo(cur, target, k, dt) { const f = 1 - Math.exp(-k * dt); for (const j of JOINTS) for (let i = 0; i < 3; i++) cur[j][i] += (target[j][i] - cur[j][i]) * f; cur.hy += (target.hy - cur.hy) * f; cur.hz += (target.hz - cur.hz) * f; cur.hx += ((target.hx || 0) - (cur.hx || 0)) * f; }
function samplePose(keys, t, out = P0()) {
  if (t <= keys[0][0]) return copyPose(keys[0][1], out);
  for (let i = 0; i < keys.length - 1; i++) { const [t0, a] = keys[i], [t1, b] = keys[i + 1]; if (t <= t1) { let f = (t - t0) / Math.max(1e-4, t1 - t0); f = keys[i + 1][2] === 'lin' ? f : i === 0 ? f * f * (3 - 2 * f) : easeOut(f); return mixPose(a, b, f, out); } }
  return copyPose(keys[keys.length - 1][1], out);
}
const keyLen = k => k[k.length - 1][0];
const _eq = new THREE.Quaternion(), _eu = new THREE.Euler();
function eulerQ(e, out) { return out.setFromEuler(_eu.set(e[0], e[1], e[2], 'XYZ')); }
function setupBindMapping(rig, bindPose) {
  // K(bone) = C_PA(bone)^-1  where C_PA is the virtual frame at bind
  const C = {}; rig.K = {}; rig.Kinv = {};
  for (const name of rig.order) {
    const b = rig.bones[name]; const par = b.userData.parentName;
    const e = bindPose[name] || [0, 0, 0]; const R = eulerQ(e, new THREE.Quaternion());
    C[name] = par && C[par] ? C[par].clone().multiply(R) : R;
    rig.Kinv[name] = C[name].clone(); rig.K[name] = C[name].clone().invert();
  }
}
const _qA = new THREE.Quaternion(), _qB = new THREE.Quaternion();
function applyPoseToRig(rig, p) {
  for (const j of JOINTS) {
    const b = rig.bones[j]; if (!b) continue; const par = b.userData.parentName;
    eulerQ(p[j], _qA);
    if (rig.springs) { const s = rig.springs[j]; if (s && (s.ax || s.ay || s.az)) _qA.multiply(_qB.setFromEuler(_eu.set(s.ax, s.ay, s.az, 'XYZ'))); }
    if (par && rig.Kinv[par]) b.quaternion.copy(rig.Kinv[par]).multiply(_qA).multiply(rig.K[j]); else b.quaternion.copy(_qA).multiply(rig.K[j]);
  }
  const h = rig.bones.hips; if (h) h.position.set(rig.rest.hips.x + (p.hx || 0), rig.rest.hips.y + p.hy, rig.rest.hips.z + p.hz);
}
// --------------------------------------------------------- skeleton build
function buildSkeleton(pack) {
  const bones = []; const byName = {}; const order = [];
  pack.bones.forEach((bd, i) => { const b = new THREE.Bone(); b.name = bd.n; byName[bd.n] = b; bones.push(b); order.push(bd.n); });
  pack.bones.forEach((bd, i) => { const b = bones[i]; const h = bd.h; if (bd.p >= 0) { const ph = pack.bones[bd.p].h; b.position.set(h[0] - ph[0], h[1] - ph[1], h[2] - ph[2]); bones[bd.p].add(b); b.userData.parentName = pack.bones[bd.p].n; } else b.position.set(h[0], h[1], h[2]); });
  const roots = bones.filter((b, i) => pack.bones[i].p < 0);
  const rest = {}; for (const n of order) rest[n] = byName[n].position.clone();
  return { bones, byName, order, roots, rest };
}
// ------------------------------------------------------- character material
const MATCLS = { skin: 0, cloth: 1, metal: 2, hair: 3, leather: 4, eye: 5, straw: 6, lacquer: 7, silk: 8 };
function charMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0, side: THREE.DoubleSide, envMapIntensity: .7 });
  m.userData.cu = { uCollar: { value: new THREE.Color(.92, .9, .85) }, uTrim: { value: new THREE.Color(.1, .1, .1) }, uPat: { value: 0 }, uPatCol: { value: new THREE.Color(1, 1, 1) }, uPatScale: { value: 1 }, uFur: { value: 0 }, uFurPat: { value: 0 }, uFurCol: { value: new THREE.Color() }, uBlood: { value: 0 }, uDirt: { value: 0 }, uHit: { value: 0 }, uShell: { value: 0 }, uFurLen: { value: .01 }, uFurDen: { value: 420 }, uFeather: { value: 0 } };
  tkPatch(m, { key: 'char' + (o.animal ? 'A' : 'H'), macro: true, extra: s => {
    Object.assign(s.uniforms, m.userData.cu);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMat; attribute vec3 aBind; attribute float aTop; varying float vMat; varying vec3 vBind; varying float vTop;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vBind = aBind; vTop = aTop;');
    if (o.animal) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uShell;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\n  transformed += normalize(objectNormal) * uShell * aTop;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uCollar, uTrim, uPatCol, uFurCol; uniform float uPat, uPatScale, uFur, uFurPat, uBlood, uDirt, uHit, uShell, uFurLen, uFurDen, uFeather; varying float vMat; varying vec3 vBind; varying float vTop;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float tkRough = .8; float tkMetal = 0.0; float tkSheen = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        int mc = int(vMat + .5);
        vec3 bp = vBind;
        if (uShell > 0.0) { // fur shells: strands leaning back & down, thinning towards the tips
          float k = uShell / uFurLen; vec3 q = (bp + vec3(0., -.35, -.7) * uShell) * uFurDen;
          float h = h3(floor(q)) * .6 + h3(floor(q * 1.7 + 3.1)) * .4;
          if (mc == 5 || mc == 7 || mc == 2 || vTop < .2 || h < .18 + k * .72 + (1. - vTop) * .5) discard;
        }
        if (mc == 1 || mc == 8) { // cloth: weave + pattern + V collar
          float weave = (sin(bp.x * 900.) * sin(bp.y * 900.)) * .03 + (n3(bp * 40.) - .5) * .08;
          diffuseColor.rgb *= 1.0 + weave;
          if (vTop > .5) {
            float ax = mix(-.004, -.02, smoothstep(1.07, 1.45, bp.y));
            float front = smoothstep(.02, .06, bp.z - ax);
            float edge = (bp.y - 1.2) * .33; float vin = step(abs(bp.x), edge) * step(bp.y, 1.5);
            float band = (1.0 - smoothstep(.0, .016, abs(abs(bp.x) - edge))) * step(1.2, bp.y) * step(bp.y, 1.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, uCollar, vin * front);
            diffuseColor.rgb = mix(diffuseColor.rgb, uTrim, band * front * .9);
          }
          float pm = 0.0; vec3 pp = bp * 18.0 * uPatScale;
          if (uPat > .5 && uPat < 1.5) pm = step(.5, fract(pp.y * .5 + pp.x * .0));                                    // stripes
          else if (uPat > 1.5 && uPat < 2.5) pm = mod(floor(pp.x) + floor(pp.y) + floor(pp.z), 2.0);                      // checks
          else if (uPat > 2.5 && uPat < 3.5) { vec2 q = vec2(pp.x + pp.z, pp.y) * 1.3; vec2 c = vec2(floor(q.x), floor(q.y * 2.) * .5); float r = length(fract(q) - .5); pm = step(.42, fract(r * 4.0)) * .8; } // waves
          else if (uPat > 3.5) pm = step(length(fract(pp.xy * .8 + pp.z * .3) - .5), .16);                              // dots
          if (vTop > .5 || mc == 8) diffuseColor.rgb = mix(diffuseColor.rgb, uPatCol, pm * .85);
          tkRough = mc == 8 ? .45 : .9; tkSheen = .25;
        } else if (mc == 0) { // skin
          diffuseColor.rgb *= .96 + (n3(bp * 60.) - .5) * .08;
          tkRough = .55;
        } else if (mc == 3) { // hair / fur strands
          float strand = n3(vec3(bp.x * 260., bp.y * 22., bp.z * 260.));
          diffuseColor.rgb *= .75 + strand * .5; tkRough = .42; tkSheen = .5;
        } else if (mc == 2) { tkRough = .32; tkMetal = .85; diffuseColor.rgb *= .9 + n3(bp * 30.) * .2; }
        else if (mc == 7) { tkRough = .2; diffuseColor.rgb *= .95 + n3(bp * 50.) * .1; }
        else if (mc == 4) { tkRough = .62; }
        else if (mc == 5) { tkRough = .04; }
        else if (mc == 6) { float w = sin(length(bp.xz) * 400.) * .1; diffuseColor.rgb *= 1.0 + w; tkRough = .95; }
        if (uFur > .5) { // animal coat patterns
          float pn = n3(bp * 6.0) * .6 + n3(bp * 14.) * .4;
          if (uFurPat > .5 && uFurPat < 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, uFurCol, smoothstep(.5, .56, pn));          // patches (pinto/calico/holstein)
          else if (uFurPat > 1.5 && uFurPat < 2.5) diffuseColor.rgb = mix(diffuseColor.rgb, uFurCol, step(.55, fract(bp.z * 14. + pn * 1.5)) * .7); // tabby stripes
          else if (uFurPat > 2.5 && uFurPat < 3.5) diffuseColor.rgb = mix(diffuseColor.rgb, uFurCol, step(length(fract(bp.xz * 9. + pn) - .5), .13) * step(.0, bp.y - .5)); // deer spots
          else if (uFurPat > 3.5) diffuseColor.rgb = mix(diffuseColor.rgb, uFurCol, smoothstep(.45, .7, n3(bp * 9.)) * .6); // dapple
          float strand = n3(vec3(bp.x * 260., bp.y * 90., bp.z * 45.)) * .6 + n3(vec3(bp.x * 520., bp.y * 200., bp.z * 90.)) * .4; diffuseColor.rgb *= .78 + strand * .42; tkRough = .85;
          diffuseColor.rgb *= mix(.82, 1.06, smoothstep(.0, .5, bp.y + .1)) * (1. - smoothstep(.55, 1.6, bp.y) * .12); // darker legs & dorsal line, lighter flanks
          if (uShell > 0.0) diffuseColor.rgb *= .72 + (uShell / uFurLen) * .38;                     // roots darker, tips catch light
        }
        if (uFeather > .5 && mc != 5 && mc != 7) { // feathers: overlapping scallops with a darker rim and a shaft
          vec2 fq = vec2(bp.x * 70. + floor(bp.z * 55.) * .5, bp.z * 55. + bp.y * 30.);
          float sc = length(vec2(fract(fq.x) - .5, fract(fq.y) * .9)); float rimF = smoothstep(.38, .5, sc);
          float shaft = 1. - smoothstep(.0, .05, abs(fract(fq.x) - .5)); diffuseColor.rgb *= .9 + n3(bp * 140.) * .18 - rimF * .16 + shaft * .05; tkRough = .55; tkSheen = .35;
        }
        // blood & dirt
        float bl = smoothstep(1.0 - uBlood, 1.0 - uBlood + .15, n3(bp * 7.0) * .7 + n3(bp * 23.) * .3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.25,.01,.008), bl * .9);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.55,.48,.4), uDirt * smoothstep(.6, .1, bp.y));
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tkRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = tkMetal;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 V = normalize(cameraPosition - vWPos); vec3 Nw = normalize((vec4(normal,0.) * viewMatrix).xyz); float rim = pow(1.0 - max(dot(Nw, V), 0.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * rim * (.08 + tkSheen * .1) * uIndoor + vec3(1.,.2,.1) * uHit * .6;
          if (int(vMat + .5) == 5) { vec3 Rr = reflect(-V, Nw); float gl = pow(max(dot(Rr, normalize(uSunDir + vec3(0., .4, 0.))), 0.), 90.) * 3.0 + pow(max(Rr.y, 0.), 8.) * .25; totalEmissiveRadiance += vec3(gl) * uIndoor + vec3(pow(max(dot(Rr, normalize(vec3(.3, 1., .2))), 0.), 200.)) * 1.2; } // wet eye: sun glint + sky reflection
          if (int(vMat + .5) == 0) { float wrap = max(dot(Nw, uSunDir) * .5 + .5, 0.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(.35,.08,.04) * wrap * .12 * uIndoor; } }`);
  } });
  return m;
}
// --------------------------------------------------------- human assembly
const SKIN_TONES = ['#f1d1b5', '#e8bf9c', '#dcae86', '#c99670', '#b07d58', '#8c5e3f'];
const HAIR_COLS = ['#0c0b0a', '#1c1612', '#2a1d14', '#3a2a1c', '#5a4a3a', '#8a8580', '#c8c4bc', '#6a3a1a'];
const CLOTH_COLS = ['#2a3550', '#1c2438', '#5a1e18', '#7a2a1c', '#3a4a32', '#4a3a28', '#6a5a3a', '#2a2a2a', '#8a7a5a', '#3a2a4a', '#1a3a4a', '#7a6a4a', '#b8a888', '#e0d8c8', '#4a5a6a', '#6a2a3a'];
const HUMAN_PARTS = ['body_torso', 'body_arms', 'body_hands', 'body_legs', 'body_feet', 'body_neck', 'head', 'face'];
const COVERS = { kimono_top: ['body_torso', 'body_arms'], kimono_wide: ['body_torso', 'body_arms'], robe_long: ['body_torso', 'body_arms', 'body_legs'], haori: ['body_torso', 'body_arms'], ninja: ['body_torso', 'body_arms', 'body_legs'], happi: ['body_torso'], hakama: ['body_legs'], pants: ['body_legs'], do: ['body_torso'] };
const HIDE_HAIR = { kabuto: 1, hood: 1, jingasa: .5 };
function zoneColor(part, z, sp) {
  // returns THREE.Color for (mesh part, zone) given the spec palette
  const C = sp.colors;
  if (part.startsWith('body') || part === 'head') { if (z === 1) return C.loin; if (z === 2) return sp.barefoot ? C.skin : C.tabi; if (z === 3) return C.lips; return C.skin; }
  if (part === 'face') { if (z === 4) return C.sclera; if (z === 5) return C.iris; if (z === 6) return C.pupil; if (z === 7) return C.brow; return C.skin; }
  if (part.startsWith('hair') || part.startsWith('beard')) { if (z === 6) return C.gold; if (z === 14) return C.red; if (z === 3) return C.trim; return C.hair; }
  if (part === 'sandals') return z === 8 ? C.straw : C.strap;
  if (part === 'kasa') return z === 11 ? C.strawDark : C.straw;
  if (part === 'hachimaki') return C.band;
  if (['do', 'sode', 'kusazuri', 'kote', 'suneate', 'kabuto', 'menpo', 'jingasa', 'crest_moon', 'crest_horns'].includes(part)) { if (z === 1) return C.armor; if (z === 2) return C.lacing; if (z === 3) return C.metal; if (z === 6) return C.gold; return C.armor; }
  if (part === 'obi' || part === 'obi_bow') return z === 4 ? C.obi : C.obi;
  if (part === 'hood' || part === 'mask_cloth') return C.top;
  // clothes
  if (z === 1) return C.top; if (z === 3) return C.trim; if (z === 4) return C.obi; if (z === 6) return C.gold; if (z === 11) return C.pants; if (z === 12) return C.wraps; if (z === 13) return C.haori;
  return C.top;
}
const _col = new THREE.Color();
function randomHumanSpec(R = rand, o = {}) {
  const female = o.sex ? o.sex === 'f' : R() < .45; const old = o.age === 'old' || (!o.age && R() < .15); const child = o.age === 'child';
  const pickC = arr => arr[Math.floor(R() * arr.length)];
  const skin = pickC(SKIN_TONES.slice(0, 5)); const hair = old ? pickC(['#8a8580', '#c8c4bc', '#5a4a3a']) : pickC(HAIR_COLS.slice(0, 5));
  const top = pickC(CLOTH_COLS), pants = pickC(CLOTH_COLS), trim = pickC(['#1a1a1a', '#e0d8c8', '#8a2a1a', '#2a2a5a']);
  const sp = {
    sex: female ? 'f' : 'm', female: female ? 1 : 0, heavy: R() < .25 ? R() * .8 : 0, muscle: !female && R() < .4 ? R() * .8 : 0, old: old ? .6 + R() * .4 : 0, child,
    height: child ? .6 : (female ? .93 : 1) * (R.range ? R.range(.95, 1.05) : .95 + R() * .1),
    hair: female ? pickC(['hair_bun', 'hair_long', 'hair_bun']) : old ? pickC(['hair_topknot', 'hair_short', null]) : pickC(['hair_topknot', 'hair_short', 'hair_tied', 'hair_wild', 'hair_topknot']),
    beard: female || child ? null : R() < .4 ? pickC(['beard_mustache', 'beard_goatee', 'beard_full']) : null,
    pieces: [], pattern: R() < .35 ? 1 + Math.floor(R() * 4) : 0, patScale: .6 + R() * .8,
    colors: { skin: new THREE.Color(skin), hair: new THREE.Color(hair), brow: new THREE.Color(hair).multiplyScalar(.8), lips: new THREE.Color(skin).lerp(new THREE.Color('#9a4a42'), female ? .55 : .3), sclera: new THREE.Color('#e8e4dc'), iris: new THREE.Color(pickC(['#2a1a10', '#3a2a18', '#1a1208', '#4a3a28'])), pupil: new THREE.Color('#050505'),
      loin: new THREE.Color('#e8e4da'), tabi: new THREE.Color('#e8e4da'), top: new THREE.Color(top), pants: new THREE.Color(pants), trim: new THREE.Color(trim), obi: new THREE.Color(pickC(CLOTH_COLS)), haori: new THREE.Color(pickC(CLOTH_COLS)), wraps: new THREE.Color('#d8d0c0'),
      gold: new THREE.Color('#d8a840'), red: new THREE.Color('#c02a1a'), straw: new THREE.Color('#c8b078'), strawDark: new THREE.Color('#8a7448'), strap: new THREE.Color('#3a2a1a'), band: new THREE.Color(pickC(['#e8e4da', '#9a1a10', '#1a1a3a'])),
      armor: new THREE.Color('#1a1816'), lacing: new THREE.Color('#2a3a7a'), metal: new THREE.Color('#5a5a5e'), collar: new THREE.Color(pickC(['#efeae0', '#e6dcc8', '#c8c0b0'])) },
  };
  if (o.outfit) applyOutfit(sp, o.outfit, R); else applyOutfit(sp, female ? pickC(['woman', 'woman', 'merchantF']) : pickC(['farmer', 'townsman', 'farmer', 'fisher', 'merchant']), R);
  return sp;
}
const OUTFITS = {
  farmer: { pieces: ['happi', 'pants', 'obi', 'sandals'], hat: .5, hatKind: 'kasa' },
  fisher: { pieces: ['happi', 'obi', 'sandals'], barefoot: true, legs: true, hat: .3, hatKind: 'hachimaki' },
  townsman: { pieces: ['kimono_top', 'hakama', 'obi', 'sandals'], hat: .1 },
  merchant: { pieces: ['robe_long', 'obi', 'haori', 'sandals'] },
  merchantF: { pieces: ['robe_long', 'obi_bow', 'sandals'] },
  woman: { pieces: ['robe_long', 'obi_bow', 'sandals'] },
  monk: { pieces: ['robe_long', 'obi', 'sandals'], monk: true },
  samurai: { pieces: ['kimono_top', 'hakama', 'obi', 'sandals', 'haori'] },
  warrior: { pieces: ['kimono_top', 'hakama', 'do', 'sode', 'kusazuri', 'kote', 'suneate', 'sandals'] },
  ashigaru: { pieces: ['kimono_top', 'pants', 'do', 'kote', 'sandals'], hat: 1, hatKind: 'jingasa' },
  general: { pieces: ['kimono_top', 'hakama', 'do', 'sode', 'kusazuri', 'kote', 'suneate', 'kabuto', 'menpo', 'sandals'] },
  ninja: { pieces: ['ninja', 'hood', 'mask_cloth', 'sandals'] },
  bandit: { pieces: ['happi', 'pants', 'obi', 'sandals'], hat: .6, hatKind: 'hachimaki' },
  ronin: { pieces: ['kimono_wide', 'hakama', 'obi', 'sandals'], hat: .4, hatKind: 'kasa' },
  child: { pieces: ['happi', 'pants', 'obi', 'sandals'] },
  noble: { pieces: ['kimono_wide', 'hakama', 'haori', 'obi', 'sandals'] },
};
function applyOutfit(sp, name, R = rand) {
  const O = OUTFITS[name] || OUTFITS.farmer; sp.outfit = name; sp.pieces = O.pieces.slice(); sp.barefoot = !!O.barefoot;
  if (O.hat && R() < O.hat) sp.pieces.push(O.hatKind);
  if (O.monk) { sp.hair = null; sp.beard = null; sp.colors.top.set('#a8601c'); sp.colors.obi.set('#5a3a1a'); }
  if (name === 'ninja') { sp.colors.top.set('#121418'); sp.colors.pants.set('#121418'); sp.colors.trim.set('#1a1c22'); sp.pattern = 0; }
  if (name === 'bandit') { sp.colors.band.set('#8a1a10'); sp.colors.top.offsetHSL(0, -.2, -.1); }
  if (name === 'ashigaru') { sp.colors.armor.set('#3a2a1e'); sp.colors.lacing.set('#6a2a1a'); }
  return sp;
}
function buildHumanGeometry(sp) {
  const pack = loadPack('human');
  const covered = new Set(); for (const p of sp.pieces) for (const c of COVERS[p] || []) covered.add(c);
  if (sp.legsBare) covered.delete('body_legs');
  const names = HUMAN_PARTS.filter(n => !covered.has(n));
  const hatHide = sp.pieces.some(p => HIDE_HAIR[p] === 1);
  if (sp.hair && !hatHide) names.push(sp.hair); if (sp.beard && !sp.pieces.includes('menpo') && !sp.pieces.includes('mask_cloth')) names.push(sp.beard);
  names.push(...sp.pieces);
  if (sp.crest) names.push(sp.crest);
  let nv = 0; const parts = names.map(n => pack.meshes[n]).filter(Boolean); for (const m of parts) nv += m.n;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), mat = new Float32Array(nv), bind = new Float32Array(nv * 3), top = new Float32Array(nv);
  const LIVE = ['blink', 'talk', 'grip']; const live = LIVE.map(() => new Float32Array(nv * 3)); const idx = [];
  const STATIC = { female: sp.female, heavy: sp.heavy, muscle: sp.muscle, old: sp.old };
  let o = 0;
  names.forEach((n) => {
    const m = pack.meshes[n]; if (!m) return;
    const isTop = ['kimono_top', 'kimono_wide', 'happi', 'haori', 'robe_long'].includes(n);
    for (let i = 0; i < m.n; i++) {
      const v = o + i; let x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
      bind[v * 3] = x; bind[v * 3 + 1] = y; bind[v * 3 + 2] = z;
      for (const k in STATIC) { const w = STATIC[k]; const d = m.morphs[k]; if (w && d) { x += d[i * 3] * w; y += d[i * 3 + 1] * w; z += d[i * 3 + 2] * w; } }
      pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
      nor[v * 3] = m.nor[i * 3]; nor[v * 3 + 1] = m.nor[i * 3 + 1]; nor[v * 3 + 2] = m.nor[i * 3 + 2];
      const c = zoneColor(n, m.z[i], sp); col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
      for (let k = 0; k < 4; k++) { si[v * 4 + k] = m.ji[i * 4 + k]; sw[v * 4 + k] = m.jw[i * 4 + k] / 255; }
      mat[v] = m.mat[i]; top[v] = isTop && m.z[i] === 1 ? 1 : 0;
      LIVE.forEach((k, li) => { const d = m.morphs[k]; if (d) { live[li][v * 3] = d[i * 3]; live[li][v * 3 + 1] = d[i * 3 + 1]; live[li][v * 3 + 2] = d[i * 3 + 2]; } });
    }
    for (const t of m.idx) idx.push(t + o);
    o += m.n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 1)); g.setAttribute('aBind', new THREE.BufferAttribute(bind, 3)); g.setAttribute('aTop', new THREE.BufferAttribute(top, 1));
  g.setIndex(idx); g.morphAttributes.position = live.map(a => new THREE.BufferAttribute(a, 3)); g.morphTargetsRelative = true;
  g.computeBoundingSphere(); g.boundingSphere.radius = 1.4; g.boundingSphere.center.set(0, .9, 0);
  return g;
}
function makeHuman(sp) {
  const pack = loadPack('human'); const sk = buildSkeleton(pack);
  const root = new THREE.Group(); root.name = 'human';
  const holder = new THREE.Group(); root.add(holder); for (const r of sk.roots) holder.add(r);
  const geo = buildHumanGeometry(sp); const mat = charMaterial();
  const cu = mat.userData.cu; cu.uCollar.value.copy(sp.colors.collar); cu.uTrim.value.copy(sp.colors.trim); cu.uPat.value = sp.pattern || 0; cu.uPatCol.value.copy(sp.colors.trim).lerp(new THREE.Color(1, 1, 1), .4); cu.uPatScale.value = sp.patScale || 1;
  const mesh = new THREE.SkinnedMesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  holder.add(mesh); root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(sk.bones); mesh.bind(skel);
  mesh.morphTargetInfluences = [0, 0, 0];
  const rig = { kind: 'human', root, holder, mesh, skel, bones: sk.byName, order: sk.order, rest: sk.rest, spec: sp, springs: {}, mat, blink: 0, nextBlink: rr(1, 5), talk: 0, grip: .3, lookYaw: 0, lookPitch: 0 };
  for (const j of JOINTS) rig.springs[j] = { ax: 0, ay: 0, az: 0, vx: 0, vy: 0, vz: 0 };
  const bind = {}; const bx = pack.extra.bind || {}; for (const k in bx) bind[k] = bx[k];
  setupBindMapping(rig, bind);
  root.scale.setScalar(sp.height || 1);
  if (sp.child) { rig.bones.head.scale.setScalar(1.28); }
  // attachment points
  rig.hand = { r: new THREE.Object3D(), l: new THREE.Object3D() }; rig.bones.rWr.add(rig.hand.r); rig.bones.lWr.add(rig.hand.l);
  const A = .7; // A-pose angle: hand offsets along the forearm direction in bind space
  rig.hand.r.position.set(-Math.sin(A) * .075, -Math.cos(A) * .075, .02); rig.hand.l.position.set(Math.sin(A) * .075, -Math.cos(A) * .075, .02);
  // hand frames: attachment rotation = C_PA (virtual frame) so weapons use the pose convention (blade along +z with arm down)
  rig.hand.r.quaternion.copy(rig.Kinv.rWr); rig.hand.l.quaternion.copy(rig.Kinv.lWr);
  rig.hip = new THREE.Object3D(); rig.bones.hips.add(rig.hip);
  rig.back = new THREE.Object3D(); rig.bones.chest.add(rig.back); rig.back.position.set(0, .12, -.17);
  rig.headTop = new THREE.Object3D(); rig.bones.head.add(rig.headTop); rig.headTop.position.set(0, .16, 0);
  // ponytail chain (verlet) for tied/long/wild hair
  if (sp.hair === 'hair_tied' || sp.hair === 'hair_wild' || (sp.hair === 'hair_topknot' && sp.ponytail)) rig.tail = makeHairChain(rig, sp);
  return rig;
}
// -------------------------------------------------------- hair chain (verlet)
const _hc = V3(), _hd = V3();
function makeHairChain(rig, sp) {
  const n = 6, seg = .07; const pts = [], old = [];
  const mat = new THREE.MeshStandardMaterial({ color: sp.colors.hair, roughness: .45 }); tkPatch(mat, { key: 'hair' });
  const tube = new THREE.Mesh(new THREE.BufferGeometry(), mat); tube.castShadow = true; tube.frustumCulled = false;
  const anchor = new THREE.Object3D(); rig.bones.head.add(anchor); anchor.position.set(0, .06, -.115);
  for (let i = 0; i < n; i++) { pts.push(V3()); old.push(V3()); }
  return { n, seg, pts, old, mesh: tube, anchor, init: false, radius: [.022, .024, .022, .019, .015, .008] };
}
function updateHairChain(rig, dt) {
  const T = rig.tail; if (!T) return;
  if (!T.mesh.parent) scene.add(T.mesh);
  T.anchor.getWorldPosition(_hc);
  if (!T.init) { for (let i = 0; i < T.n; i++) { T.pts[i].copy(_hc).add(_v1.set(0, -i * T.seg, 0)); T.old[i].copy(T.pts[i]); } T.init = true; }
  const h = Math.min(dt, .033); const wind = GU.uWindDir.value, ws = GU.uWind.value;
  for (let i = 1; i < T.n; i++) { const p = T.pts[i], o = T.old[i]; _hd.subVectors(p, o).multiplyScalar(.96); o.copy(p); p.add(_hd); p.y -= 9.8 * h * h; p.x += wind.x * ws * .4 * h * h * (1 + Math.sin(G.time * 3 + i)); p.z += wind.y * ws * .4 * h * h; }
  T.pts[0].copy(_hc);
  const headC = rig.bones.head.getWorldPosition(_v2).add(_v3.set(0, .07, 0));
  for (let it = 0; it < 3; it++) {
    for (let i = 1; i < T.n; i++) { const a = T.pts[i - 1], b = T.pts[i]; _hd.subVectors(b, a); const d = _hd.length() || 1e-5; b.copy(a).addScaledVector(_hd, T.seg / d); }
    for (let i = 1; i < T.n; i++) { const p = T.pts[i]; _hd.subVectors(p, headC); const d = _hd.length(); if (d < .14) p.copy(headC).addScaledVector(_hd, .14 / d); }
  }
  // rebuild tube
  const sides = 6, pos = [], idx = [];
  for (let i = 0; i < T.n; i++) { const p = T.pts[i]; const t = (i < T.n - 1 ? _v1.subVectors(T.pts[i + 1], p) : _v1.subVectors(p, T.pts[i - 1])).normalize(); const nn = _v2.set(0, 1, 0).cross(t); if (nn.lengthSq() < 1e-4) nn.set(1, 0, 0); nn.normalize(); const bn = _v3.crossVectors(t, nn);
    for (let k = 0; k < sides; k++) { const a = k / sides * TAU; pos.push(p.x + (nn.x * Math.cos(a) + bn.x * Math.sin(a)) * T.radius[i], p.y + (nn.y * Math.cos(a) + bn.y * Math.sin(a)) * T.radius[i], p.z + (nn.z * Math.cos(a) + bn.z * Math.sin(a)) * T.radius[i]); } }
  for (let i = 0; i < T.n - 1; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + (k + 1) % sides, c = a + sides, d = b + sides; idx.push(a, c, b, b, c, d); }
  const g = T.mesh.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
}
// ----------------------------------------------------------- hit springs
function hitSpring(rig, joint, ax, ay, az, strength = 1) {
  const s = rig.springs[joint]; if (!s) return; s.vx += ax * strength; s.vy += ay * strength; s.vz += az * strength;
}
function hitReact(rig, part, dirLocal, power = 1) {
  // dirLocal: hit direction in the character's local frame (x right, z forward). part: 'head','chest','arm','leg'
  const p = power * 9;
  if (part === 'head') { hitSpring(rig, 'head', -dirLocal.z * p * .55, dirLocal.x * p * .9, -dirLocal.x * p * .5); hitSpring(rig, 'neck', -dirLocal.z * p * .3, dirLocal.x * p * .4, -dirLocal.x * p * .25); hitSpring(rig, 'chest', -dirLocal.z * p * .12, dirLocal.x * p * .1, 0); }
  else if (part === 'chest') { hitSpring(rig, 'chest', -dirLocal.z * p * .5, dirLocal.x * p * .5, -dirLocal.x * p * .25); hitSpring(rig, 'spine', -dirLocal.z * p * .3, dirLocal.x * p * .2, 0); hitSpring(rig, 'head', dirLocal.z * p * .25, -dirLocal.x * p * .3, 0); for (const a of ['lSh', 'rSh']) hitSpring(rig, a, rr(-1, 1) * p * .4, 0, rr(-1, 1) * p * .4); }
  else if (part === 'arm') { const s = dirLocal.x > 0 ? 'l' : 'r'; hitSpring(rig, s + 'Sh', rr(-1, 1) * p * .6, 0, dirLocal.x * p * .7); hitSpring(rig, s + 'El', -p * .5, 0, 0); hitSpring(rig, 'chest', 0, dirLocal.x * p * .25, 0); }
  else if (part === 'leg') { const s = dirLocal.x > 0 ? 'l' : 'r'; hitSpring(rig, s + 'Hip', -dirLocal.z * p * .6, 0, dirLocal.x * p * .3); hitSpring(rig, s + 'Kn', p * .6, 0, 0); hitSpring(rig, 'hips', 0, 0, -dirLocal.x * p * .15); }
}
function updateSprings(rig, dt) {
  const k = 160, c = 15; const h = Math.min(dt, .033);
  for (const j in rig.springs) { const s = rig.springs[j]; if (!s.vx && !s.vy && !s.vz && !s.ax && !s.ay && !s.az) continue;
    s.vx += (-k * s.ax - c * s.vx) * h; s.vy += (-k * s.ay - c * s.vy) * h; s.vz += (-k * s.az - c * s.vz) * h;
    s.ax += s.vx * h; s.ay += s.vy * h; s.az += s.vz * h;
    s.ax = clamp(s.ax, -1, 1); s.ay = clamp(s.ay, -1.2, 1.2); s.az = clamp(s.az, -1, 1);
    if (Math.abs(s.ax) + Math.abs(s.ay) + Math.abs(s.az) + Math.abs(s.vx) + Math.abs(s.vy) + Math.abs(s.vz) < 1e-3) { s.ax = s.ay = s.az = s.vx = s.vy = s.vz = 0; } }
}
// ------------------------------------------------------ face (blink/talk/eyes)
function updateFace(rig, dt, lookAt) {
  if (rig.kind !== 'human' || rig.dead) { if (rig.dead && rig.mesh.morphTargetInfluences) rig.mesh.morphTargetInfluences[0] = .85; return; }
  rig.nextBlink -= dt; if (rig.nextBlink < 0) { rig.blink = 1; rig.nextBlink = rr(2, 6); }
  rig.blink = Math.max(0, rig.blink - dt * 5); if (rig.nextBlink > 0 && rig.nextBlink < .05 && rand() < .25) rig.nextBlink = .18; // occasional double blink
  const mi = rig.mesh.morphTargetInfluences; mi[0] = Math.sin(rig.blink * Math.PI); mi[1] = rig.talk > 0 ? (.3 + .7 * Math.abs(Math.sin(G.time * 13 + Math.sin(G.time * 5)))) * Math.min(1, rig.talk * 3) : 0; mi[2] = rig.grip;
  if (rig.talk > 0) rig.talk -= dt;
  // eyes look at target
  const le = rig.bones.lEye, re = rig.bones.rEye;
  if (le && re) { let yaw = 0, pitch = 0; if (lookAt) { const h = rig.bones.head; h.updateWorldMatrix(true, false); const lp = _v1.copy(lookAt); h.worldToLocal(lp); yaw = clamp(Math.atan2(lp.x, lp.z), -.5, .5); pitch = clamp(-Math.atan2(lp.y - .07, Math.hypot(lp.x, lp.z)), -.35, .35); } else { yaw = Math.sin(G.time * .37 + rig.nextBlink) * .15; }
    le.rotation.set(pitch, yaw, 0); re.rotation.set(pitch, yaw, 0); }
}
// ---------------------------------------------------------------- foot IK
const _ikA = V3(), _ikB = V3();
function footIK(rig, p, actorPos, groundFn, yaw, scale = 1) {
  // adjusts pose p (hy, hip/knee/ankle pitch) so feet rest on uneven ground; groundFn(x,z) -> height
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const fx = .1 * scale, fz = .05 * scale;
  const gL = groundFn(actorPos.x + c * fx + s * fz, actorPos.z - s * fx + c * fz), gR = groundFn(actorPos.x - c * fx + s * fz, actorPos.z + s * fx + c * fz);
  const base = actorPos.y; const dL = clamp(gL - base, -.35, .35), dR = clamp(gR - base, -.35, .35);
  const drop = Math.min(dL, dR, 0); p.hy += drop / scale;
  const bend = (d) => { const lift = (d - drop) / scale; if (lift <= 0) return 0; return clamp(Math.acos(clamp(1 - lift / .82, -1, 1)) , 0, 1.4); };
  const bl = bend(dL), br = bend(dR);
  p.lHip[0] -= bl; p.lKn[0] += bl * 2; p.lAnk[0] -= bl; p.rHip[0] -= br; p.rKn[0] += br * 2; p.rAnk[0] -= br;
}
// -------------------------------------------------------------- ragdoll
const RAGDOLLS = [];
const RD_PARTS = [ // bone, child bone (for length), shape radius, kind
  ['hips', 'spine', .13, 'box'], ['chest', 'neck', .15, 'box'], ['head', null, .11, 'ball'],
  ['lSh', 'lEl', .05, 'cap'], ['lEl', 'lWr', .045, 'cap'], ['rSh', 'rEl', .05, 'cap'], ['rEl', 'rWr', .045, 'cap'],
  ['lHip', 'lKn', .07, 'cap'], ['lKn', 'lAnk', .055, 'cap'], ['rHip', 'rKn', .07, 'cap'], ['rKn', 'rAnk', .055, 'cap'],
];
const RD_JOINTS = [['hips', 'chest', 'chest'], ['chest', 'head', 'neck'], ['chest', 'lSh', 'lSh'], ['lSh', 'lEl', 'lEl'], ['chest', 'rSh', 'rSh'], ['rSh', 'rEl', 'rEl'], ['hips', 'lHip', 'lHip'], ['lHip', 'lKn', 'lKn'], ['hips', 'rHip', 'rHip'], ['rHip', 'rKn', 'rKn']];
const _rq = new THREE.Quaternion(), _rp = V3(), _rs = V3(), _rm = new THREE.Matrix4();
function startRagdoll(rig, vel, impulse, impPoint) {
  if (!PHYS.world || rig.ragdoll) return;
  const sc = rig.root.scale.x; rig.root.updateMatrixWorld(true);
  const W = PHYS.world; const parts = {};
  for (const [bn, cn, r, kind] of RD_PARTS) {
    const b = rig.bones[bn]; if (!b) continue;
    b.updateWorldMatrix(true, false); b.matrixWorld.decompose(_rp, _rq, _rs);
    const p0 = _rp.clone(); let len = .3 * sc, mid = p0.clone();
    if (cn) { const c = rig.bones[cn].getWorldPosition(V3()); len = c.distanceTo(p0); mid.lerpVectors(p0, c, .5); }
    else mid.add(V3(0, .08 * sc, 0).applyQuaternion(_rq));
    // body orientation: align local Y with bone direction
    const dir = cn ? rig.bones[cn].getWorldPosition(V3()).sub(p0).normalize() : V3(0, 1, 0).applyQuaternion(_rq);
    const bq = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), dir);
    const body = W.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(mid.x, mid.y, mid.z).setRotation({ x: bq.x, y: bq.y, z: bq.z, w: bq.w }).setLinearDamping(.25).setAngularDamping(1.4).setCcdEnabled(true));
    let cd; const rr2 = r * sc;
    if (kind === 'ball') cd = RAPIER.ColliderDesc.ball(rr2); else if (kind === 'box') cd = RAPIER.ColliderDesc.cuboid(rr2 * 1.1, Math.max(.06, len / 2), rr2 * .75); else cd = RAPIER.ColliderDesc.capsule(Math.max(.02, len / 2 - rr2), rr2);
    cd.setDensity(kind === 'box' ? 1100 : 1000).setFriction(.9).setRestitution(.05).setCollisionGroups(igroups(GRP.RAGDOLL, GRP.STATIC | GRP.PROP));
    W.createCollider(cd, body);
    body.setLinvel({ x: vel.x, y: vel.y, z: vel.z }, true);
    // offset: bone world quat relative to body quat
    const off = bq.clone().invert().multiply(_rq.clone());
    const posOff = p0.clone().sub(mid).applyQuaternion(bq.clone().invert());
    parts[bn] = { body, off, posOff, len };
  }
  const joints = [];
  for (const [a, b, at] of RD_JOINTS) {
    const A = parts[a], B = parts[b]; if (!A || !B) continue;
    const jp = rig.bones[at].getWorldPosition(V3());
    const ta = A.body.translation(), ra = A.body.rotation(), tb = B.body.translation(), rb = B.body.rotation();
    const la = jp.clone().sub(V3(ta.x, ta.y, ta.z)).applyQuaternion(new THREE.Quaternion(ra.x, ra.y, ra.z, ra.w).invert());
    const lb = jp.clone().sub(V3(tb.x, tb.y, tb.z)).applyQuaternion(new THREE.Quaternion(rb.x, rb.y, rb.z, rb.w).invert());
    let jd;
    if (b.endsWith('El') || b.endsWith('Kn')) { jd = RAPIER.JointData.revolute({ x: la.x, y: la.y, z: la.z }, { x: lb.x, y: lb.y, z: lb.z }, { x: 1, y: 0, z: 0 }); }
    else jd = RAPIER.JointData.spherical({ x: la.x, y: la.y, z: la.z }, { x: lb.x, y: lb.y, z: lb.z });
    const j = W.createImpulseJoint(jd, A.body, B.body, true); try { j.setContactsEnabled(false); } catch (e) { }
    if (b.endsWith('Kn')) try { j.setLimits(0, 2.4); } catch (e) { }
    if (b.endsWith('El')) try { j.setLimits(-2.4, 0); } catch (e) { }
    joints.push(j);
  }
  if (impulse && parts.chest) { const t = impPoint || parts.chest.body.translation(); parts.chest.body.applyImpulseAtPoint({ x: impulse.x, y: impulse.y, z: impulse.z }, { x: t.x, y: t.y, z: t.z }, true); if (parts.head) parts.head.body.applyImpulse({ x: impulse.x * .25, y: impulse.y * .25, z: impulse.z * .25 }, true); }
  rig.ragdoll = { parts, joints, t: 0, sleeping: 0 }; rig.dead = true; RAGDOLLS.push(rig);
  if (RAGDOLLS.length > 10) freezeRagdoll(RAGDOLLS[0]);
}
function updateRagdoll(rig, dt) {
  const R = rig.ragdoll; if (!R || R.frozen) return;
  R.t += dt; let sleeping = true;
  rig.root.updateMatrixWorld(true);
  // place root at pelvis so frustum & shadows behave
  for (const bn of rig.order) {
    const P = R.parts[bn]; if (!P) continue; const b = rig.bones[bn];
    const t = P.body.translation(), r = P.body.rotation(); if (!P.body.isSleeping()) sleeping = false;
    const wq = _rq.set(r.x, r.y, r.z, r.w).multiply(P.off); // bone world rotation
    const parent = b.parent; parent.updateWorldMatrix(true, false); parent.matrixWorld.decompose(_rp, _q2, _rs);
    b.quaternion.copy(_q2).invert().multiply(wq);
    if (bn === 'hips') { const wp = V3(t.x, t.y, t.z).add(P.posOff.clone().applyQuaternion(_rq.set(r.x, r.y, r.z, r.w))); b.position.copy(parent.worldToLocal(wp)); }
    b.updateMatrixWorld(true);
  }
  if (sleeping) R.sleeping += dt; if (R.t > 9 || R.sleeping > 1.2) freezeRagdoll(rig);
}
function freezeRagdoll(rig) {
  const R = rig.ragdoll; if (!R || R.frozen) return; R.frozen = true;
  for (const j of R.joints) try { PHYS.world.removeImpulseJoint(j, false); } catch (e) { }
  for (const k in R.parts) try { PHYS.world.removeRigidBody(R.parts[k].body); } catch (e) { }
  const i = RAGDOLLS.indexOf(rig); if (i >= 0) RAGDOLLS.splice(i, 1);
}
// ---------------------------------------------------------------- animals
const ANIMAL_PAL = {
  horse: [['#5a3a22', '#2a1a10', '#1a120c'], ['#7a4a26', '#c8b090', '#2a1a10'], ['#1a1614', '#1a1614', '#0a0808'], ['#9a9894', '#e8e4dc', '#3a3634', 4], ['#e8e2d8', '#f4f0ea', '#8a8480'], ['#c8a060', '#e8d8b0', '#4a3a28'], ['#6a4a2a', '#e8e4dc', '#2a1a10', 1]],
  cow: [['#1a1614', '#2a2420', '#0a0808'], ['#6a4028', '#e8c8b0', '#2a1a10'], ['#e8e4dc', '#f4c8b8', '#2a2420', 1]],
  dog: [['#c87a3a', '#f0e4d0', '#1a1410'], ['#1a1614', '#c8823a', '#0a0808'], ['#e8e2d6', '#f4f0e8', '#3a3430'], ['#8a6a4a', '#d8c8a8', '#2a1a10']],
  cat: [['#d88a3a', '#f4e8d8', '#3a2010', 2], ['#3a3634', '#e8e4dc', '#0a0808', 2], ['#f0ece4', '#f8f4f0', '#3a3a3a', 1], ['#1a1816', '#2a2624', '#0a0808'], ['#9a8a7a', '#e8e0d4', '#2a2420', 2]],
  deer: [['#8a5a32', '#e8dcc8', '#2a1a10', 3]], stag: [['#7a4e2a', '#e8dcc8', '#2a1a10']], boar: [['#3a2e26', '#4a3a30', '#1a1410']], wolf: [['#6a6460', '#c8c0b4', '#1a1816'], ['#4a4440', '#a8a098', '#141210']],
  bear: [['#141210', '#e8e4dc', '#0a0808']], fox: [['#c8622a', '#f4ece0', '#1a120c']], rabbit: [['#8a7a6a', '#e8e0d4', '#3a2a20'], ['#f0ece6', '#f8f6f2', '#d8a0a0']], monkey: [['#8a7a6a', '#e8a090', '#3a2a20']], goat: [['#e8e4dc', '#f4f0ea', '#4a4440'], ['#6a5a4a', '#a8988a', '#2a2420']],
  chicken: [['#e8e0d4', '#f4f0ea', '#c8a040'], ['#8a4a22', '#c8823a', '#c8a040']], crane: [['#f4f2ee', '#f4f2ee', '#141414']], heron: [['#8a9098', '#e8e8e8', '#2a2a2a']], crow: [['#0e0e10', '#1a1a1e', '#0a0a0a']], gull: [['#f0f0f0', '#ffffff', '#2a2a2a']],
  fish: [['#6a7a8a', '#e8e8e8', '#2a2a2a']], koi: [['#e8742a', '#f4f0ea', '#1a1a1a', 1], ['#f4f0ea', '#f8f6f2', '#d83a1a', 1]], shark: [['#5a6670', '#e8ecef', '#2a2e32']],
};
const IRIS = { wolf: '#c8901a', fox: '#c87a12', cat: '#9ab830', dog: '#5a3010', fukuro: '#f0b010', goat: '#b89020', kamoshika: '#3a2410', gull: '#d8c040', heron: '#e8c020', sagi: '#e8d020', crane: '#7a2010', kiji: '#b8701a', tanuki: '#4a2a10', bear: '#2a1408', itachi: '#1a0e06', sansho: '#5a5a2a', monkey: '#6a4018', boar: '#3a1a08' };
const FUR_LEN = { bear: .035, wolf: .02, fox: .015, tanuki: .024, dog: .014, cat: .01, rabbit: .012, monkey: .016, goat: .018, kamoshika: .02, boar: .016, itachi: .008, deer: .006, stag: .007, horse: .004, cow: .005 };
const FUR_DEN = { bear: 340, wolf: 520, fox: 650, tanuki: 480, dog: 480, cat: 650, rabbit: 700, itachi: 900, horse: 900, cow: 800, deer: 800, stag: 750 };
const BIRD_SP = new Set(['chicken', 'crane', 'heron', 'crow', 'gull', 'kiji', 'suzume', 'mejiro', 'fukuro', 'sagi']);
function makeAnimal(species, variant = null) {
  const pack = loadPack('animal_' + species); const sk = buildSkeleton(pack);
  const root = new THREE.Group(); const holder = new THREE.Group(); root.add(holder); for (const r of sk.roots) holder.add(r);
  const m0 = Object.values(pack.meshes)[0];
  const pals = ANIMAL_PAL[species] || [['#888', '#ccc', '#222']]; const pal = variant !== null ? pals[variant % pals.length] : pals[Math.floor(rand() * pals.length)];
  const cBase = new THREE.Color(pal[0]), cLight = new THREE.Color(pal[1]), cDark = new THREE.Color(pal[2]); const tint = .9 + rand() * .2; cBase.multiplyScalar(tint);
  const n = m0.n; const pos = m0.pos, col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), mat = new Float32Array(n), bind = pos.slice(), top = new Float32Array(n);
  const ZC = [cBase, cLight, cDark, new THREE.Color('#d8ccb0'), cDark.clone().lerp(cBase, .3), new THREE.Color('#030202'), new THREE.Color('#c81a10'), new THREE.Color('#d8a030'), new THREE.Color('#e8e0d0'), new THREE.Color(IRIS[species] || '#3a2010')];
  if (species === 'horse') ZC[4] = cDark.clone(); if (species === 'crane') { ZC[2] = new THREE.Color('#141414'); ZC[6] = new THREE.Color('#c81a10'); } if (species === 'crow' || species === 'koumori') ZC[7] = new THREE.Color('#121214'); if (species === 'sagi' || species === 'heron') ZC[7] = new THREE.Color('#d8b020');
  for (let i = 0; i < n; i++) { const c = ZC[m0.z[i]] || cBase; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; for (let k = 0; k < 4; k++) { si[i * 4 + k] = m0.ji[i * 4 + k]; sw[i * 4 + k] = m0.jw[i * 4 + k] / 255; } mat[i] = m0.z[i] === 5 || m0.z[i] === 9 ? 5 : m0.z[i] === 3 || m0.z[i] === 8 ? 7 : m0.mat[i] === 3 ? 3 : 0; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m0.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 1)); g.setAttribute('aBind', new THREE.BufferAttribute(bind, 3)); g.setAttribute('aTop', new THREE.BufferAttribute(top, 1));
  { // fur length per vertex (aTop): none on eyes, lids, nose, lips, hooves, horns; short around the eyes and on the muzzle
    const ez = []; for (let i = 0; i < n; i++) if (m0.z[i] === 5 || m0.z[i] === 9) ez.push(i);
    const cent = []; if (ez.length) { const L = [], Rr = []; for (const i of ez) (pos[i * 3] >= 0 ? L : Rr).push(i); for (const S of [L, Rr]) if (S.length) { let x = 0, y = 0, z = 0; for (const i of S) { x += pos[i * 3]; y += pos[i * 3 + 1]; z += pos[i * 3 + 2]; } cent.push([x / S.length, y / S.length, z / S.length]); } }
    let er = 0; for (const i of ez) { const c = cent[pos[i * 3] >= 0 ? 0 : cent.length - 1]; er = Math.max(er, Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2])); }
    for (let i = 0; i < n; i++) { const z = m0.z[i]; let f = z === 2 || z === 3 || z === 5 || z === 8 || z === 9 ? 0 : 1;
      for (const c of cent) { const d = Math.hypot(pos[i * 3] - c[0], pos[i * 3 + 1] - c[1], pos[i * 3 + 2] - c[2]); f = Math.min(f, smoothstep(er * 1.25, er * 2.6, d)); }
      top[i] = f; }
  }
  g.setIndex(m0.idx); g.computeBoundingSphere();
  const material = charMaterial({ animal: true }); const cu = material.userData.cu; cu.uFur.value = ['fish', 'koi', 'shark', 'crane', 'heron', 'crow', 'gull', 'chicken'].includes(species) ? 0 : 1; cu.uFurPat.value = pal[3] || 0; cu.uFurCol.value.copy(pal[3] === 1 ? cLight : pal[3] === 2 ? cDark : pal[3] === 3 ? cLight : pal[3] === 4 ? cLight : cDark);
  cu.uFeather.value = BIRD_SP.has(species) ? 1 : 0;
  const mesh = new THREE.SkinnedMesh(g, material); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; holder.add(mesh); root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(sk.bones); mesh.bind(skel);
  // fur shells: a few slightly inflated copies with strand cut-outs give the coat real depth (near animals only)
  const shells = []; const fl = FUR_LEN[species];
  if (cu.uFur.value > .5 && fl && (Q.fur || 0) > 0) { const n = Q.fur >= 2 ? 5 : 3; cu.uFurLen.value = fl; cu.uFurDen.value = FUR_DEN[species] || 420;
    for (let k = 1; k <= n; k++) { const sm = charMaterial({ animal: true }); sm.userData.cu = Object.assign({}, cu, { uShell: { value: fl * k / n } }); const sh = new THREE.SkinnedMesh(g, sm); sh.frustumCulled = false; sh.castShadow = false; sh.receiveShadow = true; sh.renderOrder = k; holder.add(sh); sh.bind(skel); shells.push(sh); } }
  const rig = { kind: 'animal', species, root, holder, mesh, skel, bones: sk.byName, order: sk.order, rest: sk.rest, mat: material, rot: {}, shells };
  for (const n2 of sk.order) rig.rot[n2] = [0, 0, 0];
  const s = sk.byName; const len = (a, b) => s[a] && s[b] ? s[a].getWorldPosition(V3()).distanceTo(s[b].getWorldPosition(V3())) : 0;
  rig.legLen = len('lFU', 'lFE') + len('lFL', 'lFF') * 0; rig.height = (pack.bones.find(b => b.n === 'chest') || { h: [0, 1, 0] }).h[1];
  return rig;
}
function applyAnimalPose(rig) { for (const n of rig.order) { const e = rig.rot[n]; rig.bones[n].rotation.set(e[0], e[1], e[2]); } }
// quadruped gait: phase 0..1 per cycle; speed in m/s; returns nothing (writes rig.rot)
function quadGait(rig, ph, speed, dt, o = {}) {
  const R = rig.rot; for (const k in R) { R[k][0] = 0; R[k][1] = 0; R[k][2] = 0; }
  const gallop = smoothstep(4.5, 9, speed), trot = smoothstep(1.4, 3.2, speed) * (1 - gallop), walk = 1 - trot - gallop, mv = smoothstep(.05, .6, speed);
  const legs = [['lF', 0], ['rF', .5], ['lH', .75], ['rH', .25]]; // walk phase offsets
  const tro = { lF: 0, rH: 0, rF: .5, lH: .5 }, gal = { lH: 0, rH: .1, lF: .45, rF: .55 };
  for (const [L, w0] of legs) {
    const off = w0 * walk + tro[L] * trot + gal[L] * gallop; const p = (ph + off) % 1; const a = p * TAU;
    const amp = (.35 + trot * .2 + gallop * .45) * mv; const front = L[1] === 'F';
    const swing = Math.sin(a), lift = Math.max(0, Math.cos(a));
    const up = L + 'U', lo = L + 'L', ft = L + 'F';
    if (!R[up]) continue;
    R[up][0] = (front ? -1 : 1) * swing * amp * -1;
    R[lo][0] = front ? -lift * (.9 + gallop * .6) * mv : lift * (.7 + gallop * .5) * mv;
    R[ft][0] = front ? lift * .6 * mv : -lift * .7 * mv;
  }
  const bob = Math.sin(ph * TAU * 2) * (.02 + gallop * .06) * mv;
  if (R.spine) { R.spine[0] = Math.sin(ph * TAU) * gallop * .18; R.chest[0] = -Math.sin(ph * TAU) * gallop * .1; }
  if (R.neck1) { R.neck1[0] = (Math.sin(ph * TAU * 2) * .06 * (walk + trot * .5) - gallop * .15) * mv + (o.graze || 0) * 1.0 + (o.headUp || 0); R.head[0] = (o.graze || 0) * .3 + Math.sin(G.time * 1.3) * .03; if (o.look) { R.neck2[1] = o.look * .5; R.head[1] = o.look * .4; } }
  if (R.tail1) { const sw = Math.sin(G.time * (2 + speed)) * .25; R.tail1[1] = sw; R.tail2[1] = sw * 1.2; R.tail3[1] = sw * 1.4; R.tail1[0] = -gallop * .5; }
  if (R.lEar) { const tw = Math.sin(G.time * 7) > .97 ? .4 : 0; R.lEar[2] = tw; R.rEar[2] = -tw; }
  if (rig.bones.pelvis) rig.bones.pelvis.position.y = rig.rest.pelvis.y + bob + (o.lower || 0);
  if (o.dead) { for (const k in R) R[k][0] += 0; }
}
function birdPose(rig, mode, t, speed) {
  const R = rig.rot; for (const k in R) { R[k][0] = 0; R[k][1] = 0; R[k][2] = 0; }
  if (mode === 'fly') { const f = Math.sin(t * 9) * .9; R.lWing1[2] = f; R.rWing1[2] = -f; R.lWing2[2] = f * .6; R.rWing2[2] = -f * .6; R.neck1[0] = -.4; R.lLeg[0] = 1.2; R.rLeg[0] = 1.2; }
  else if (mode === 'glide') { R.lWing1[2] = .1; R.rWing1[2] = -.1; R.neck1[0] = -.4; R.lLeg[0] = 1.2; R.rLeg[0] = 1.2; }
  else { // folded wings
    R.lWing1[1] = -1.35; R.rWing1[1] = 1.35; R.lWing1[2] = -.25; R.rWing1[2] = .25; R.lWing2[1] = -1.6; R.rWing2[1] = 1.6;
    const step = Math.sin(t * 8) * Math.min(1, speed); R.lLeg[0] = step * .5; R.rLeg[0] = -step * .5; R.neck1[0] = Math.sin(t * 8) * .15 * Math.min(1, speed) + (mode === 'peck' ? .9 + Math.sin(t * 14) * .2 : 0); }
  if (R.tail) R.tail[0] = Math.sin(t * 2) * .05;
}
function fishPose(rig, t, speed, bite = 0) {
  const R = rig.rot; const k = ['head', 'b1', 'b2', 'b3', 'tail']; k.forEach((n, i) => { if (R[n]) { R[n][1] = Math.sin(t * (4 + speed) - i * .9) * (.08 + i * .07) * (.6 + Math.min(1, speed) * .6); R[n][0] = 0; } });
  if (R.jaw) R.jaw[0] = bite * .8;
}
