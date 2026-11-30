// =============================================================================
//  02 RENDER: renderer, global shader patching, sky, time of day, weather,
//             light pool, post-processing (bloom, god rays, volumetrics, focus)
// =============================================================================
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false, preserveDrawingBuffer: false });
// GPU reset by the browser (overload): stay black instead of flashing, then continue
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G.ctxLost = true; const f = document.getElementById('fade'); if (f) { f.style.transition = 'none'; f.style.opacity = 1; } }, false);
canvas.addEventListener('webglcontextrestored', () => { G.ctxLost = false; try { resizePost(); refreshEnv(); } catch (e) { } if (typeof DYNRES !== 'undefined') DYNRES.k = Math.max(.5, DYNRES.k - .2); setTimeout(() => fadeTo(0, .6), 300); }, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // final pass converts manually
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = true;
renderer.info.autoReset = false;
const GL = renderer.getContext();
const MAX_TEX = renderer.capabilities.maxTextureSize;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.2, 5000);
camera.position.set(0, 300, 1800);
scene.add(camera);

// ------------------------------------------------- global shader uniforms
const GU = {
  uTime: { value: 0 }, uAnimDist: { value: 250 }, uDetailDist: { value: 300 }, uSunDir: { value: V3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogCol: { value: new THREE.Color(.6, .7, .8) }, uFogDen: { value: .0006 }, uFogFall: { value: .012 }, uFogBase: { value: 0 }, uFogOn: { value: 1 },
  uHazeCol: { value: new THREE.Color(.55, .65, .8) },
  uCloudTex: { value: null }, uCloudOff: { value: new THREE.Vector2() }, uCloudCov: { value: .35 },
  uMacroSh: { value: null }, uWorldSize: { value: 4096 }, uMacroFade: { value: new THREE.Vector2(60, 90) },
  uIndoor: { value: 1 }, uWet: { value: 0 }, uSnow: { value: 640 }, uWind: { value: 1 }, uWindDir: { value: new THREE.Vector2(1, .4) },
  uCutA: { value: V3(0, -1e5, 0) }, uCutB: { value: V3(0, -1e5, 0) }, uCutR: { value: 0 },
  uImp: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e5, 0, -100)) },
  uHideBid: { value: -1 }, uNight: { value: 0 },
};
const TK_PARS = `
uniform float uAnimDist, uDetailDist;
uniform float uTime, uFogDen, uFogFall, uFogBase, uFogOn, uCloudCov, uWorldSize, uIndoor, uWet, uSnow, uWind, uCutR, uHideBid, uNight;
uniform vec3 uSunDir, uSunCol, uFogCol, uHazeCol, uCutA, uCutB;
uniform vec2 uCloudOff, uMacroFade, uWindDir;
uniform vec4 uImp[8];
uniform sampler2D uCloudTex, uMacroSh;
`;
const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = SC.fog_pars_vertex + `
#ifdef TK_PATCHED
varying vec3 vWPos;
#endif
`;
SC.fog_vertex = SC.fog_vertex + `
#ifdef TK_PATCHED
{ vec4 _wp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  _wp = instanceMatrix * _wp;
#endif
  vWPos = ( modelMatrix * _wp ).xyz; }
#endif
`;
SC.fog_pars_fragment = SC.fog_pars_fragment + `
#ifdef TK_PATCHED
varying vec3 vWPos;
float tkBayer(vec2 p){ ivec2 i = ivec2(mod(p, 4.0)); int b[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[i.y*4+i.x]) + .5) / 16.0; }
float tkSunAtten(){
  float a = 1.0;
#ifdef TK_CLOUDSH
  vec2 cuv = (vWPos.xz + uSunDir.xz / max(uSunDir.y, .12) * (1100.0 - vWPos.y)) * .00022 + uCloudOff;
  float c = texture2D(uCloudTex, cuv).r;
  a *= 1.0 - smoothstep(1.02 - uCloudCov, 1.32 - uCloudCov, c) * .82;
#endif
#ifdef TK_MACRO
  float dcam = length(vWPos - cameraPosition);
  float m = texture2D(uMacroSh, vWPos.xz / uWorldSize + .5).r;
  a *= mix(1.0, m, smoothstep(uMacroFade.x, uMacroFade.y, dcam));
#endif
  return a;
}
vec3 tkFog(vec3 col){
  vec3 d = vWPos - cameraPosition; float dist = length(d);
  vec3 vd = d / max(dist, 1e-3);
  float h0 = max(cameraPosition.y - uFogBase, -50.0);
  float k = uFogFall; float dy = d.y;
  float fh = abs(dy) > .05 ? (1.0 - exp(-k * dy)) / (k * dy) : 1.0;
  float f = uFogDen * exp(-k * h0) * dist * fh;
  float fogF = 1.0 - exp(-max(f, 0.0));
  float sunAmt = pow(max(dot(vd, uSunDir), 0.0), 7.0);
  vec3 fc = mix(uFogCol, uFogCol * .6 + uSunCol * .45, sunAmt * (1.0 - uNight * .8));
  float haze = 1.0 - exp(-dist * .00018);
  col = mix(col, uHazeCol, haze * .35 * uFogOn);
  return mix(col, fc, fogF * uFogOn);
}
#ifdef TK_CUT
void tkCutout(){
  vec3 ab = uCutB - uCutA; float t = clamp(dot(vWPos - uCutA, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  float d = length(vWPos - (uCutA + ab * t));
  float k = smoothstep(uCutR, uCutR * .55, d) * smoothstep(0.02, 0.12, t) * step(t, .97);
  if (k > tkBayer(gl_FragCoord.xy)) discard;
}
#endif
#endif
`;
SC.fog_fragment = `
#ifdef TK_PATCHED
  gl_FragColor.rgb = tkFog(gl_FragColor.rgb);
#else
` + SC.fog_fragment + `
#endif
`;
SC.clipping_planes_fragment = `
#ifdef TK_CUT
  tkCutout();
#endif
` + SC.clipping_planes_fragment;
SC.lights_fragment_begin = SC.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
		#ifdef TK_PATCHED
		directLight.color *= tkSunAtten();
		#endif`);
SC.lights_fragment_maps = SC.lights_fragment_maps + `
#ifdef TK_PATCHED
#if defined( RE_IndirectDiffuse )
  irradiance *= uIndoor;
  iblIrradiance *= uIndoor;
#endif
#if defined( RE_IndirectSpecular )
  radiance *= mix(1.0, uIndoor, .8);
#endif
#endif
`;
// vegetation wind + impulses (begin_vertex)
SC.begin_vertex = SC.begin_vertex + `
#ifdef TK_WIND
{
#ifdef USE_INSTANCING
  vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
  float isc = length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2]));
#else
  vec3 ip = (modelMatrix * vec4(0.,0.,0.,1.)).xyz; float isc = 1.0;
#endif
  float hh = max(position.y, 0.0) * isc;
  float ph = ip.x * .071 + ip.z * .053;
  float gust = .65 + .35 * sin(uTime * .37 + ip.x * .004) * sin(uTime * .23 + ip.z * .005);
  float animK = 1.0 - smoothstep(uAnimDist * .8, uAnimDist, distance(ip, cameraPosition));
  float sway = (sin(uTime * 1.05 + ph) * .6 + sin(uTime * 2.1 + ph * 1.7) * .25) * uWind * gust * animK;
  vec2 wdir = normalize(uWindDir);
  float bend = TK_WIND_STIFF * hh * hh;
  transformed.xz += wdir * (sway * .5 + .35 * uWind) * bend / max(isc, .2);
#ifdef TK_LEAF
#ifndef TK_LEAFW
#define TK_LEAFW 1.0
#endif
  transformed += normal * sin(uTime * 6.0 + position.x * 3.1 + position.z * 2.3 + ph * 5.0) * .045 * uWind * gust * smoothstep(0.5, 3.0, hh) * TK_LEAFW * animK;
#endif
  for (int i = 0; i < 8; i++) {
    vec4 im = uImp[i]; float age = uTime - im.w;
    if (age < 0.0 || age > 3.0) continue;
    vec3 dd = ip - im.xyz; float dl = length(dd.xz);
    float r = TK_IMP_R;
    if (dl > r) continue;
    float s = (1.0 - dl / r) * exp(-age * 2.6) * sin(age * 13.0) ;
    vec2 dir = dl > .01 ? dd.xz / dl : vec2(1.0, 0.0);
    transformed.xz += dir * s * (.15 + bend * 2.5) / max(isc, .2);
  }
}
#endif
`;
const _patched = new WeakSet();
function tkPatch(mat, o = {}) {
  if (!mat || _patched.has(mat)) return mat; _patched.add(mat);
  const prev = mat.onBeforeCompile;
  const defs = ['TK_PATCHED'];
  if (o.cut) defs.push('TK_CUT');
  if (o.wind) { defs.push('TK_WIND'); defs.push('TK_WIND_STIFF ' + (o.stiff || .004).toFixed(5)); defs.push('TK_IMP_R ' + (o.impR || 3).toFixed(2)); if (o.wind === 'leaf') defs.push('TK_LEAF'); }
  if (o.cloudsh !== false) defs.push('TK_CLOUDSH');
  if (o.macro !== false) defs.push('TK_MACRO');
  const key = defs.join('|') + (o.key || '');
  mat.onBeforeCompile = (s, r) => {
    Object.assign(s.uniforms, GU);
    const head = defs.map(d => '#define ' + d).join('\n') + '\n' + TK_PARS;
    s.vertexShader = head + s.vertexShader; s.fragmentShader = head + s.fragmentShader;
    let inj = '';
    if (o.snow) inj += `{ vec3 wn = normalize((vec4(normal,0.) * viewMatrix).xyz); float sn = smoothstep(uSnow - 40.0, uSnow + 60.0, vWPos.y + sin(vWPos.x * .05) * 25.0) * smoothstep(.35, .8, wn.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.92, .94, .98), sn); }\n`;
    if (o.wet !== false && mat.isMeshStandardMaterial) inj += `{ float up = smoothstep(.3, .9, normalize((vec4(normal,0.) * viewMatrix).xyz).y); float w = uWet * up ${o.indoorDry ? '* uIndoor' : ''};
          roughnessFactor = mix(roughnessFactor, .12, w * .85); diffuseColor.rgb *= 1.0 - w * .38; }\n`;
    if (inj) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', inj + '#include <emissivemap_fragment>');
    if (o.hideBid) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBid; varying float vBid;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBid = aBid;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBid;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (abs(vBid - uHideBid) < .5) discard;');
    }
    if (prev) prev(s, r);
    if (o.extra) o.extra(s);
  };
  const pk = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : null;
  mat.customProgramCacheKey = () => key + (pk ? pk() : '');
  mat.needsUpdate = true;
  return mat;
}
function stdMat(p = {}, o = {}) { return tkPatch(new THREE.MeshStandardMaterial(p), o); }

// --------------------------------------------------------- canvas textures
function cnv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texFrom(c, rep = 1, srgbSpace = true, aniso = 8) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy()); if (srgbSpace) t.colorSpace = THREE.SRGBColorSpace; return t; }
const tn = (u, v, f, n = SN) => { const a = u * TAU, b = v * TAU; return n(Math.cos(a) * f + Math.sin(b) * f * .37, Math.sin(a) * f + Math.cos(b) * f * .61) * .5 + n(Math.cos(b) * f * .8 + 11, Math.sin(b) * f * .8 + Math.cos(a) * f * .3) * .5; };
function noiseCanvas(size, fn) {
  const c = cnv(size), ctx = c.getContext('2d'), im = ctx.createImageData(size, size), d = im.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = fn(x / size, y / size, x, y), i = (y * size + x) * 4;
    if (typeof v === 'number') { d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } else { d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = v[3] ?? 255; }
  }
  ctx.putImageData(im, 0, 0); return c;
}
function heightToNormal(src, strength = 2) {
  const w = src.width, h = src.height, d = src.getContext('2d').getImageData(0, 0, w, h).data;
  const out = cnv(w, h), oc = out.getContext('2d'), od = oc.createImageData(w, h);
  const H = (x, y) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    od.data[i] = (-dx / l * .5 + .5) * 255; od.data[i + 1] = (dy / l * .5 + .5) * 255; od.data[i + 2] = (1 / l * .5 + .5) * 255; od.data[i + 3] = 255;
  }
  oc.putImageData(od, 0, 0); return texFrom(out, 1, false);
}
// tileable cloud noise (for cloud shadows + sky)
function buildCloudTexture() {
  const S = 256;
  const c = noiseCanvas(S, (u, v) => { const n = tn(u, v, 3) * .5 + tn(u, v, 7) * .28 + tn(u, v, 15) * .14 + tn(u, v, 31) * .08; return clamp(128 + n * 190, 0, 255); });
  const t = texFrom(c, 1, false, 4); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  GU.uCloudTex.value = t; return t;
}

// ------------------------------------------------------------------ sky
const SKY = {};
function buildSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uSunDir: GU.uSunDir, uMoonDir: { value: V3(0, -1, 0) }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
      uSunCol: GU.uSunCol, uNight: { value: 0 }, uTime: GU.uTime, uCloudTex: GU.uCloudTex, uCloudOff: GU.uCloudOff, uCloudCov: GU.uCloudCov, uCloudQ: { value: 2 }, uEnv: { value: 0 },
      uStorm: { value: 0 }, uFlash: { value: 0 }, uFocusGray: { value: 0 }, uGround: { value: new THREE.Color(.1, .1, .1) } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * .99999; }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uSunDir, uMoonDir, uSunCol; uniform vec3 uZen, uHor, uGlow, uGround; uniform float uNight, uTime, uCloudCov, uCloudQ, uEnv, uStorm, uFlash, uFocusGray; uniform sampler2D uCloudTex; uniform vec2 uCloudOff;
      float h1(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      float stars(vec3 d){ vec3 p = d * 260.0; vec3 i = floor(p); float s = h1(i); float b = step(.9965, s); vec3 f = fract(p) - .5; return b * smoothstep(.5, .0, length(f)) * (.5 + .5 * sin(uTime * 2.0 + s * 90.0)); }
      float cloudAt(vec2 uv){ float c = texture2D(uCloudTex, uv).r * .62 + texture2D(uCloudTex, uv * 2.7 + .3).r * .26 + texture2D(uCloudTex, uv * 6.1 - .2).r * .12; return c; }
      void main(){
        vec3 d = normalize(vDir);
        float y = d.y;
        float hz = pow(1.0 - max(y, 0.0), 3.2);
        vec3 col = mix(uZen, uHor, hz);
        float mu = dot(d, uSunDir);
        // mie glow around sun + horizon glow
        col += uGlow * (pow(max(mu, 0.0), 10.0) * .55 + pow(max(mu, 0.0), 120.0) * 1.6) * (1.0 - uNight);
        col += uGlow * .35 * pow(1.0 - abs(y), 8.0) * max(0.0, mu * .5 + .5) * (1.0 - uNight);
        // ground below horizon
        col = mix(col, uGround, smoothstep(0.0, -.08, y));
        // sun disk
        float sd = smoothstep(.99955, .99985, mu);
        col += uSunCol * sd * (uEnv > .5 ? 4.0 : 70.0) * step(-.02, y) * (1.0 - uStorm);
        // moon
        float md = dot(d, uMoonDir);
        float moon = smoothstep(.99935, .9996, md);
        col += vec3(.85, .88, 1.0) * moon * 2.2 * uNight + vec3(.2,.25,.4) * pow(max(md,0.), 60.) * .4 * uNight;
        // stars
        col += vec3(.9, .95, 1.0) * stars(d) * uNight * smoothstep(0.0, .25, y) * (1.0 - uCloudCov) * 1.6;
        // clouds (2.5D layer)
        if (y > 0.0 && uCloudQ > .5) {
          vec2 uv = d.xz / (y + .08) * .055 + uCloudOff * 3.0;
          float c = cloudAt(uv);
          float cov = uCloudCov;
          float dens = smoothstep(1.0 - cov - .12, 1.0 - cov + .35, c);
          float light = .55;
          if (uCloudQ > 1.5) { vec2 sv = uSunDir.xz * .025; float c2 = cloudAt(uv + sv); light = clamp(1.0 - (c2 - c) * 3.5, .2, 1.4); }
          if (uCloudQ > 2.5) { float acc = 0.0; for (int i = 1; i < 6; i++){ acc += cloudAt(uv + uSunDir.xz * .012 * float(i)); } light *= clamp(1.25 - acc / 5.0 * .9, .25, 1.2); }
          vec3 lit = mix(uHor * .9, uSunCol * 1.15 + uZen * .25, light) ;
          vec3 cc = mix(lit, uZen * .5 + uHor * .3, .25);
          cc = mix(cc, vec3(.25,.27,.3) * (uZen + uHor), uStorm * .75);
          cc *= mix(1.0, .12, uNight);
          cc += uGlow * pow(max(mu, 0.0), 6.0) * .6 * (1.0 - uNight) * dens;
          float fade = smoothstep(0.0, .18, y);
          col = mix(col, cc, dens * fade * .92);
        }
        col += uFlash * vec3(.8, .85, 1.0) * smoothstep(-.1, .4, y);
        if (uEnv > .5) col = min(col, vec3(6.0));
        if (uFocusGray > 0.001) { float skyLum = dot(col, vec3(.2126,.7152,.0722)); col = mix(col, vec3(skyLum), uFocusGray); }
        gl_FragColor = vec4(col, 1.0);
      }`
  });
  const geo = new THREE.SphereGeometry(1, 48, 24);
  SKY.mesh = new THREE.Mesh(geo, mat); SKY.mesh.renderOrder = -1000; SKY.mesh.frustumCulled = false; SKY.mesh.scale.setScalar(3000); SKY.mat = mat;
  scene.add(SKY.mesh);
  // environment scene for PBR reflections
  SKY.envScene = new THREE.Scene(); const envMat = mat.clone(); envMat.uniforms = THREE.UniformsUtils.clone(mat.uniforms);
  // share live uniforms but env flag
  for (const k in mat.uniforms) if (k !== 'uEnv') envMat.uniforms[k] = mat.uniforms[k];
  envMat.uniforms.uEnv = { value: 1 };
  SKY.envMesh = new THREE.Mesh(geo, envMat); SKY.envMesh.scale.setScalar(100); SKY.envScene.add(SKY.envMesh);
  SKY.pmrem = new THREE.PMREMGenerator(renderer); SKY.envRT = null; SKY.envTimer = 0;
}
function refreshEnv() {
  const old = SKY.envRT; SKY.envRT = SKY.pmrem.fromScene(SKY.envScene, 0, .1, 200); scene.environment = SKY.envRT.texture; if (old) old.dispose();
}

// ------------------------------------------------------ lights & time of day
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true; sun.shadow.bias = -0.00018; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x4a4030, .6); scene.add(hemi);
const amb = new THREE.AmbientLight(0xffffff, 0); scene.add(amb);
const TOD = { sunDir: V3(), moonDir: V3(), elev: 0, night: 0, lastEnvDir: V3(0, -1, 0), lastEnvW: -1, exposure: 1, sunInt: 3 };
const WEATHER = { cur: { cov: .35, fog: 1, rain: 0, storm: 0, wind: 1 }, target: null, kind: 'clear', timer: 300, lightning: 0, nextBolt: 0, forced: null };
const WEATHER_TYPES = {
  clear: { cov: .22, fog: .8, rain: 0, storm: 0, wind: .8 }, cloudy: { cov: .62, fog: 1.1, rain: 0, storm: 0, wind: 1.2 },
  rain: { cov: .85, fog: 1.6, rain: 1, storm: .5, wind: 1.6 }, storm: { cov: .97, fog: 1.9, rain: 1.5, storm: 1, wind: 2.6 }, mist: { cov: .45, fog: 4.2, rain: 0, storm: 0, wind: .4 },
};
function setWeather(kind, instant = false) { WEATHER.kind = kind; WEATHER.target = Object.assign({}, WEATHER_TYPES[kind]); if (instant) Object.assign(WEATHER.cur, WEATHER.target); }
setWeather('clear', true);
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
function colLerp(stops, t, out) { // stops: [[t, hex], ...]
  if (t <= stops[0][0]) return out.set(stops[0][1]);
  for (let i = 0; i < stops.length - 1; i++) { const [a, ca] = stops[i], [b, cb] = stops[i + 1]; if (t <= b) { _c3.set(ca); return out.copy(_c3).lerp(_c2.set(cb), (t - a) / (b - a)); } }
  return out.set(stops[stops.length - 1][1]);
}
function updateTimeOfDay(dt, regionFog = 0) {
  // hour 0..24  -> sun path (east at 6h, south-high at 12h, west at 18h)
  const h = G.hour; const a = (h - 6) / 12 * Math.PI; // 0 at sunrise, PI at sunset
  const elevAng = Math.sin(a) * 0.98; // radians-ish
  const az = a; // east->west
  TOD.sunDir.set(Math.cos(az) * Math.cos(elevAng), Math.sin(elevAng), -Math.sin(az) * Math.cos(elevAng) * .35 + .45 * Math.cos(elevAng)).normalize();
  TOD.moonDir.copy(TOD.sunDir).negate(); TOD.moonDir.y = Math.abs(TOD.moonDir.y) * .9 + .1; TOD.moonDir.normalize();
  const e = TOD.sunDir.y; TOD.elev = e;
  const day = smoothstep(-.12, .2, e), low = 1 - smoothstep(.04, .45, e), night = smoothstep(.02, -.16, e); TOD.night = night;
  // weather blending
  const W = WEATHER.cur, Tg = WEATHER.target; for (const k in Tg) W[k] = damp(W[k], Tg[k], .08, dt);
  const storm = W.storm, cov = clamp(W.cov, 0, 1);
  // sky colours
  const zen = colLerp([[-.3, 0x02040a], [-.1, 0x0b1630], [.0, 0x2a3a66], [.1, 0x4a6fb0], [.3, 0x3d6fc2], [1, 0x2a5fc0]], e, _c1);
  SKY.mat.uniforms.uZen.value.copy(zen).lerp(_c2.set(0x6a7078), storm * .7 + cov * .2);
  const hor = colLerp([[-.3, 0x03050c], [-.08, 0x1a2036], [0, 0xd8885a], [.08, 0xf0b080], [.25, 0xb8cde0], [1, 0xa8c4e4]], e, _c1);
  SKY.mat.uniforms.uHor.value.copy(hor).lerp(_c2.set(0x8a9098), storm * .75 + cov * .15);
  const glow = colLerp([[-.2, 0x000000], [0, 0xff6a2a], [.1, 0xffa050], [.4, 0xfff0d0], [1, 0xfff6e8]], e, _c1);
  SKY.mat.uniforms.uGlow.value.copy(glow).multiplyScalar(1 - storm * .8);
  SKY.mat.uniforms.uNight.value = night; GU.uNight.value = night; SKY.mat.uniforms.uMoonDir.value.copy(TOD.moonDir);
  SKY.mat.uniforms.uGround.value.copy(SKY.mat.uniforms.uHor.value).multiplyScalar(.35);
  SKY.mat.uniforms.uStorm.value = storm; SKY.mat.uniforms.uCloudQ.value = Q.clouds;
  // sun / moon light
  const sunCol = colLerp([[-.05, 0xff5a20], [.05, 0xff9050], [.2, 0xffd8a8], [.5, 0xfff2e0]], e, _c1);
  GU.uSunCol.value.copy(sunCol);
  const shadowFade = 1 - cov * .35 - storm * .45;
  if (e > -.04) { sun.position.copy(TOD.sunDir); sun.color.copy(sunCol); sun.intensity = 3.6 * smoothstep(-.04, .12, e) * shadowFade; GU.uSunDir.value.copy(TOD.sunDir); }
  else { sun.position.copy(TOD.moonDir); sun.color.set(0x8fa6ff); sun.intensity = .38 * night * (1 - cov * .7); GU.uSunDir.value.copy(TOD.moonDir); }
  TOD.sunInt = sun.intensity;
  hemi.color.copy(SKY.mat.uniforms.uZen.value).lerp(_c2.set(0xffffff), .35).multiplyScalar(1); hemi.groundColor.set(0x5a4a34).lerp(_c2.set(0x0a0a12), night);
  hemi.intensity = lerp(.12, .9, day) * (1 + cov * .25) + night * .1;
  // fog
  const fogC = _c1.copy(SKY.mat.uniforms.uHor.value).lerp(_c2.copy(SKY.mat.uniforms.uZen.value), .25);
  GU.uFogCol.value.copy(fogC); GU.uHazeCol.value.copy(SKY.mat.uniforms.uZen.value).lerp(SKY.mat.uniforms.uHor.value, .6);
  const fogMul = W.fog * (1 + regionFog) * (1 + low * .6);
  GU.uFogDen.value = .00042 * fogMul; GU.uFogFall.value = .0075 / (1 + regionFog * .5); GU.uFogBase.value = regionFog > .5 ? -5 : 0;
  GU.uFogOn.value = Q.fog ? 1 : .15;
  GU.uCloudCov.value = cov; GU.uWind.value = Q.wind ? W.wind : 0;
  GU.uCloudOff.value.x += dt * .0016 * (.5 + W.wind * .6); GU.uCloudOff.value.y += dt * .0007 * (.5 + W.wind * .6);
  G.wet = damp(G.wet, W.rain > .1 ? 1 : 0, W.rain > .1 ? .08 : .015, dt); GU.uWet.value = G.wet;
  TOD.exposure = lerp(.62, .82, low) + night * 1.6 - storm * .05;
  // lightning
  if (storm > .6) { WEATHER.nextBolt -= dt; if (WEATHER.nextBolt < 0) { WEATHER.nextBolt = rr(6, 22); WEATHER.lightning = 1; BUS.emit('thunder', rr(.6, 3)); } }
  WEATHER.lightning = Math.max(0, WEATHER.lightning - dt * 3.5);
  const fl = WEATHER.lightning > 0 ? (Math.sin(WEATHER.lightning * 40) > 0 ? WEATHER.lightning : 0) : 0;
  SKY.mat.uniforms.uFlash.value = fl * 1.5; if (fl) { hemi.intensity += fl * 3; }
  // env map refresh when sun moves or weather changes
  SKY.envTimer -= dt;
  if (SKY.envTimer < 0 && (TOD.lastEnvDir.distanceTo(TOD.sunDir) > .02 || Math.abs(TOD.lastEnvW - cov - storm) > .04)) { refreshEnv(); TOD.lastEnvDir.copy(TOD.sunDir); TOD.lastEnvW = cov + storm; SKY.envTimer = Q.preset === 'mobile' ? 10 : 2.5; }
}

// ------------------------------------------------------------- light pool
const LIGHTS = { pool: [], emitters: [], timer: 0 };
function initLightPool() {
  for (const l of LIGHTS.pool) scene.remove(l);
  LIGHTS.pool = [];
  for (let i = 0; i < Q.lights; i++) { const l = new THREE.PointLight(0xffaa55, 0, 18, 1.6); l.castShadow = false; scene.add(l); LIGHTS.pool.push(l); }
}
function addEmitter(pos, color = 0xffa050, intensity = 12, range = 14, flicker = .25, kind = 'lamp') { const e = { pos: pos.clone(), color: new THREE.Color(color), intensity, range, flicker, ph: rand() * 10, on: true, kind, night: kind === 'lamp' }; LIGHTS.emitters.push(e); return e; }
function updateLightPool(dt) {
  LIGHTS.timer -= dt;
  const cp = camera.position;
  if (LIGHTS.timer < 0) {
    LIGHTS.timer = .25;
    LIGHTS.active = LIGHTS.emitters.filter(e => e.on && e.pos.distanceToSquared(cp) < 120 * 120).sort((a, b) => a.pos.distanceToSquared(cp) - b.pos.distanceToSquared(cp)).slice(0, LIGHTS.pool.length);
  }
  const act = LIGHTS.active || [];
  for (let i = 0; i < LIGHTS.pool.length; i++) {
    const l = LIGHTS.pool[i], e = act[i];
    if (!e) { l.intensity = 0; continue; }
    const nightBoost = e.night ? lerp(.15, 1, smoothstep(.25, -.05, TOD.elev) + G.indoor * .8) : 1;
    const fl = 1 - e.flicker * (.5 + .5 * Math.sin(G.time * 13 + e.ph) * Math.sin(G.time * 7.3 + e.ph * 2));
    const d = e.pos.distanceTo(cp); const fade = 1 - smoothstep(90, 120, d);
    l.position.copy(e.pos); l.color.copy(e.color); l.distance = e.range; l.intensity = e.intensity * fl * nightBoost * fade;
  }
}

// ---------------------------------------------------------------- post FX
const POST = { rt: {}, quad: null, ocam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), focus: 0, focusTarget: 0, vign: 1, desat: 0, ca: .0008, sharp: 0, blurAmt: 0, dof: { on: 0, dist: 10, range: 6 } };
const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
function fsMat(frag, uniforms) { return new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }); }
function makeRT(w, h, o = {}) { const rt = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), Object.assign({ type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false }, o)); rt.texture.generateMipmaps = false; return rt; }
function initPost() {
  POST.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); POST.quad.frustumCulled = false; POST.qscene = new THREE.Scene(); POST.qscene.add(POST.quad);
  const SAN = `vec3 san(vec3 c){ c = max(c, vec3(0.)); if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); return min(c, vec3(60.)); }`;
  POST.m = {};
  POST.m.prefilter = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr; varying vec2 vUv; ${SAN}
    void main(){ vec3 a = san(texture2D(tSrc, vUv + uTexel * vec2(-.5,-.5)).rgb), b = san(texture2D(tSrc, vUv + uTexel * vec2(.5,-.5)).rgb), c = san(texture2D(tSrc, vUv + uTexel * vec2(-.5,.5)).rgb), d = san(texture2D(tSrc, vUv + uTexel * vec2(.5,.5)).rgb);
      vec3 m = (a + b + c + d) * .25; float l = dot(m, vec3(.2126,.7152,.0722)); m *= max(l - uThr, 0.0) / max(l, 1e-4); gl_FragColor = vec4(m / (1.0 + l * .08), 1.); }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: 1.0 } });
  POST.m.down = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tSrc, vUv).rgb * .5; c += texture2D(tSrc, vUv + uTexel * vec2(-1.,-1.)).rgb * .125; c += texture2D(tSrc, vUv + uTexel * vec2(1.,-1.)).rgb * .125; c += texture2D(tSrc, vUv + uTexel * vec2(-1.,1.)).rgb * .125; c += texture2D(tSrc, vUv + uTexel * vec2(1.,1.)).rgb * .125; gl_FragColor = vec4(c, 1.); }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
  POST.m.up = fsMat(`uniform sampler2D tSrc, tPrev; uniform vec2 uTexel; uniform float uW; varying vec2 vUv;
    void main(){ vec3 c = vec3(0.); c += texture2D(tSrc, vUv + uTexel * vec2(-1.,0.)).rgb; c += texture2D(tSrc, vUv + uTexel * vec2(1.,0.)).rgb; c += texture2D(tSrc, vUv + uTexel * vec2(0.,-1.)).rgb; c += texture2D(tSrc, vUv + uTexel * vec2(0.,1.)).rgb; c *= .25;
      gl_FragColor = vec4(texture2D(tPrev, vUv).rgb + c * uW, 1.); }`, { tSrc: { value: null }, tPrev: { value: null }, uTexel: { value: new THREE.Vector2() }, uW: { value: 1 } });
  POST.m.copy = fsMat(`uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }`, { tSrc: { value: null } });
  // god rays: occlusion mask from depth + radial blur
  POST.m.grMask = fsMat(`uniform sampler2D tSrc, tDepth; uniform vec2 uSun; uniform float uAspect, uOn; varying vec2 vUv; ${SAN}
    void main(){ float d = texture2D(tDepth, vUv).r; vec3 c = san(texture2D(tSrc, vUv).rgb); vec2 dv = (vUv - uSun) * vec2(uAspect, 1.); float r = length(dv);
      float sky = step(.99999, d); gl_FragColor = vec4(min(c, vec3(6.)) * sky * (exp(-r * 3.5) * 1.0 + .08) * uOn, 1.); }`, { tSrc: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uOn: { value: 1 } });
  POST.m.grBlur = fsMat(`uniform sampler2D tSrc; uniform vec2 uSun; uniform float uLen; varying vec2 vUv;
    void main(){ vec2 dir = (uSun - vUv) * uLen / 24.0; vec2 uv = vUv; vec3 acc = vec3(0.); float w = 1.0, tw = 0.;
      for (int i = 0; i < 24; i++){ acc += texture2D(tSrc, uv).rgb * w; tw += w; w *= .955; uv += dir; } gl_FragColor = vec4(acc / tw, 1.); }`, { tSrc: { value: null }, uSun: { value: new THREE.Vector2() }, uLen: { value: .9 } });
  // volumetric light: march view ray through the sun shadow map
  POST.m.vol = fsMat(`uniform sampler2D tDepth, tShadow; uniform mat4 uInvProj, uInvView, uShadowMat; uniform vec3 uCam, uSunDir, uSunCol, uFogCol; uniform float uDen, uFall, uSteps, uTime, uMaxD, uNight, uIndoor; varying vec2 vUv;
    #include <packing>
    float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    float unpackD(vec4 v){ return unpackRGBAToDepth(v); }
    void main(){
      float d = texture2D(tDepth, vUv).r;
      vec4 ndc = vec4(vUv * 2. - 1., d * 2. - 1., 1.); vec4 vp = uInvProj * ndc; vp /= vp.w; vec3 wp = (uInvView * vp).xyz;
      vec3 rd = wp - uCam; float L = min(length(rd), uMaxD); rd = normalize(rd);
      float stepL = L / uSteps; float j = h1(gl_FragCoord.xy + fract(uTime) * 61.7);
      float mu = dot(rd, uSunDir); float g = .62; float phase = (1. - g*g) / pow(1. + g*g - 2.*g*mu, 1.5) * .08 + .02;
      vec3 acc = vec3(0.); float trans = 1.0;
      for (int i = 0; i < 48; i++){
        if (float(i) >= uSteps) break;
        float t = (float(i) + j) * stepL; vec3 p = uCam + rd * t;
        float dens = uDen * exp(-uFall * max(p.y, -20.)) * 1.0;
        vec4 sc = uShadowMat * vec4(p, 1.); sc.xyz /= sc.w;
        float lit = 1.0;
        if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z < 1.) { float sd = unpackD(texture2D(tShadow, sc.xy)); lit = step(sc.z - .002, sd); }
        acc += trans * dens * stepL * lit * uSunCol * phase;
        trans *= exp(-dens * stepL * .5);
      }
      gl_FragColor = vec4(acc * (1. - uIndoor * .0), 1.);
    }`, { tDepth: { value: null }, tShadow: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uInvView: { value: new THREE.Matrix4() }, uShadowMat: { value: new THREE.Matrix4() }, uCam: { value: V3() }, uSunDir: GU.uSunDir, uSunCol: { value: new THREE.Color() }, uFogCol: GU.uFogCol, uDen: { value: .02 }, uFall: { value: .02 }, uSteps: { value: 24 }, uTime: GU.uTime, uMaxD: { value: 120 }, uNight: GU.uNight, uIndoor: GU.uIndoor });
  // focus mask (render override material) – depth tested against scene depth
  // Focus targets are intentionally rendered through walls; the final pass colors them red.
  POST.maskMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false });
  POST.maskDepth = { value: null }; POST.maskRes = { value: new THREE.Vector2() };
  // gaussian blur (separable) for focus/dof
  POST.m.blur = fsMat(`uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tSrc, vUv).rgb * .227; c += texture2D(tSrc, vUv + uDir * 1.385).rgb * .316; c += texture2D(tSrc, vUv - uDir * 1.385).rgb * .316; c += texture2D(tSrc, vUv + uDir * 3.231).rgb * .07; c += texture2D(tSrc, vUv - uDir * 3.231).rgb * .07; gl_FragColor = vec4(c, 1.); }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  // final composite: exposure, tone map, grading, vignette, CA, grain, focus, damage
  POST.m.final = fsMat(`uniform sampler2D tScene, tBloom, tGR, tVol, tBlur, tMask, tDepth; uniform float uExpo, uBloom, uGR, uVol, uVig, uDesat, uCA, uTime, uDmg, uFlash, uFocus, uFocusRed, uGrade, uWarm, uLowHP, uDof, uDofD, uDofR, uNear, uFar, uUnder, uSat, uContrast, uFade, uHaze;
    uniform vec2 uRes, uMB; uniform vec3 uTint; varying vec2 vUv; ${SAN}
    float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    vec3 aces(vec3 x){ const float a = 2.51, b = .03, c = 2.43, d = .59, e = .14; return clamp((x*(a*x+b))/(x*(c*x+d)+e), 0., 1.); }
    float linD(float d){ float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
    void main(){
      vec2 uv = vUv; vec2 cc = uv - .5; float r = length(cc);
      vec2 off = cc * uCA * (1. + r * 2.);
      vec3 col = vec3(texture2D(tScene, uv + off).r, texture2D(tScene, uv).g, texture2D(tScene, uv - off).b);
      if (uMB.x != 0. || uMB.y != 0.) { vec3 acc = col; for (int i = 1; i < 8; i++) acc += texture2D(tScene, uv + uMB * (float(i) / 7. - .5)).rgb; col = acc / 8.; }
      col = san(col);
      if (uVol > 0.) col += san(texture2D(tVol, uv).rgb) * uVol;
      // focus mode (bow): sharp targets, rest blurred & desaturated
      if (uFocus > 0.001) { float m = texture2D(tMask, uv).r; vec3 bl = san(texture2D(tBlur, uv).rgb); float lb = dot(bl, vec3(.2126,.7152,.0722)); bl = mix(bl, vec3(lb), .45) * vec3(.93,.96,1.04);
        col = mix(col, bl, (1. - m) * uFocus); col += col * m * uFocus * .12; }
      if (uDof > 0.001) { float z = linD(texture2D(tDepth, uv).r); float coc = clamp(abs(z - uDofD) / uDofR - .15, 0., 1.); col = mix(col, san(texture2D(tBlur, uv).rgb), coc * uDof); }
      if (uHaze > 0.001) { vec2 o = vec2(.012 * uHaze, 0.); vec3 b = (san(texture2D(tBlur, uv + o).rgb) + san(texture2D(tBlur, uv - o).rgb) + san(texture2D(tBlur, uv + o.yx * 1.6).rgb) + san(texture2D(tBlur, uv - o.yx * 1.6).rgb)) * .25; col = mix(col, b, clamp(uHaze * 1.3, 0., 1.)); col = mix(col, vec3(dot(col, vec3(.3, .59, .11))), uHaze * .3); }
      col += san(texture2D(tBloom, uv).rgb) * uBloom;
      col += san(texture2D(tGR, uv).rgb) * uGR;
      col *= uExpo;
      col = aces(col);
      // grading
      float l = dot(col, vec3(.2126,.7152,.0722));
      if (uGrade > .5) {
        col = mix(col, col * col * (3. - 2. * col), uContrast);
        vec3 sh = vec3(.93,1.0,1.07), hi = vec3(1.06,1.0,.92); col *= mix(sh, hi, smoothstep(.1, .85, l)) * mix(vec3(1.), vec3(1.03,1.,.96), uWarm);
        col = mix(vec3(l), col, uSat);
      }
      col *= uTint;
      col = mix(col, vec3(l), uDesat);
      if (uFocusRed > 0.001) { float em = texture2D(tMask, uv).r; col = mix(col, vec3(1.0, .025, .012), em * uFocusRed); }
      // underwater
      if (uUnder > .01) { // under water: absorption with distance, soft light shafts from above, no glaring surface
        float zz = linD(texture2D(tDepth, uv).r); float fogU = 1. - exp(-zz * .085);
        vec3 deep = vec3(.015, .07, .095), lit = vec3(.05, .2, .24);
        vec3 uc = min(col, vec3(.55)) * vec3(.32, .62, .72);
        uc = mix(uc, mix(deep, lit, smoothstep(.25, 1., uv.y)), fogU);
        uc += vec3(.02, .07, .08) * pow(max(0., sin(uv.x * 23. + uTime * .6) * sin(uv.x * 9. - uTime * .4)), 4.) * smoothstep(.3, 1., uv.y);
        col = mix(col, uc, uUnder); }
      float vg = smoothstep(.25, .9, r);
      col = mix(col, vec3(.4,.02,.01), vg * max(uDmg, uLowHP) * .8);
      col *= 1. - vg * vg * .6 * uVig;
      col += uFlash;
      col = toSRGB(clamp(col, 0., 1.));
      col += (h1(uv * uRes + fract(uTime) * 91.7) - .5) * .028;
      col = mix(col, vec3(0.), uFade);
      gl_FragColor = vec4(col, 1.);
    }`, {
    tScene: { value: null }, tBloom: { value: null }, tGR: { value: null }, tVol: { value: null }, tBlur: { value: null }, tMask: { value: null }, tDepth: { value: null },
    uExpo: { value: 1 }, uBloom: { value: .12 }, uGR: { value: .6 }, uVol: { value: 0 }, uVig: { value: 1 }, uDesat: { value: 0 }, uCA: { value: .0008 }, uTime: GU.uTime, uDmg: { value: 0 }, uFlash: { value: 0 }, uFocus: { value: 0 }, uFocusRed: { value: 0 },
    uGrade: { value: 1 }, uWarm: { value: 0 }, uLowHP: { value: 0 }, uDof: { value: 0 }, uDofD: { value: 10 }, uDofR: { value: 6 }, uNear: { value: .2 }, uFar: { value: 5000 }, uUnder: { value: 0 }, uSat: { value: 1.08 }, uContrast: { value: .22 }, uFade: { value: 0 }, uHaze: { value: 0 },
    uRes: { value: new THREE.Vector2() }, uMB: { value: new THREE.Vector2() }, uTint: { value: new THREE.Vector3(1, 1, 1) } });
  POST.m.fxaa = fsMat(`uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
    void main(){ vec3 rgbNW = texture2D(tSrc, vUv + vec2(-1.,-1.) * uTexel).rgb, rgbNE = texture2D(tSrc, vUv + vec2(1.,-1.) * uTexel).rgb, rgbSW = texture2D(tSrc, vUv + vec2(-1.,1.) * uTexel).rgb, rgbSE = texture2D(tSrc, vUv + vec2(1.,1.) * uTexel).rgb, rgbM = texture2D(tSrc, vUv).rgb;
      vec3 luma = vec3(.299,.587,.114); float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma), lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma), lM = dot(rgbM, luma);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
      float red = max((lNW + lNE + lSW + lSE) * .03125, .0078125); float rcp = 1. / (min(abs(dir.x), abs(dir.y)) + red);
      dir = clamp(dir * rcp, -8., 8.) * uTexel;
      vec3 a = .5 * (texture2D(tSrc, vUv + dir * (1./3. - .5)).rgb + texture2D(tSrc, vUv + dir * (2./3. - .5)).rgb);
      vec3 b = a * .5 + .25 * (texture2D(tSrc, vUv + dir * -.5).rgb + texture2D(tSrc, vUv + dir * .5).rgb);
      float lb = dot(b, luma); gl_FragColor = vec4((lb < lMin || lb > lMax) ? a : b, 1.); }`, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
  POST.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); POST.black.needsUpdate = true;
  resizePost();
}
function disposeRT(rt) { if (rt) rt.dispose(); }
function resizePost() {
  // the canvas itself keeps a stable size (resizing it clears it -> white flashes in embedded views); only the internal targets scale
  const pr0 = Math.min(devicePixelRatio || 1, Q.maxPR) * Q.scale; let cw = Math.max(2, Math.floor(innerWidth * pr0)), ch = Math.max(2, Math.floor(innerHeight * pr0));
  const mx = Math.min(MAX_TEX, 8192); if (cw > mx || ch > mx) { const s = mx / Math.max(cw, ch); cw = Math.floor(cw * s); ch = Math.floor(ch * s); }
  if (canvas.width !== cw || canvas.height !== ch) { renderer.setPixelRatio(1); renderer.setSize(cw, ch, false); }
  const k = DYNRES.k; let w = Math.max(2, Math.floor(cw * k)), h = Math.max(2, Math.floor(ch * k));
  if (POST.w === w && POST.h === h && POST.rt && POST.rt.scene) { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); return; }
  canvas.style.width = innerWidth + 'px'; canvas.style.height = innerHeight + 'px';
  POST.w = w; POST.h = h;
  for (const k in POST.rt) disposeRT(POST.rt[k]); POST.rt = {}; for (const m of (POST.bloomMips || []).concat(POST.bloomUp || [])) disposeRT(m);
  const depthTex = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); depthTex.format = THREE.DepthFormat;
  POST.rt.scene = makeRT(w, h, { depthBuffer: true, depthTexture: depthTex, type: THREE.HalfFloatType });
  POST.rt.ldr = makeRT(w, h, { type: THREE.UnsignedByteType });
  POST.bloomMips = [];
  let bw = w >> 1, bh = h >> 1;
  for (let i = 0; i < 6 && bw > 4 && bh > 4; i++) { POST.bloomMips.push(makeRT(bw, bh)); bw >>= 1; bh >>= 1; }
  POST.bloomUp = POST.bloomMips.map(m => makeRT(m.width, m.height));
  POST.rt.grA = makeRT(w >> 2, h >> 2); POST.rt.grB = makeRT(w >> 2, h >> 2);
  POST.rt.vol = makeRT(w >> 1, h >> 1);
  POST.rt.blurA = makeRT(w >> 2, h >> 2); POST.rt.blurB = makeRT(w >> 2, h >> 2);
  POST.rt.mask = makeRT(w >> 1, h >> 1, { type: THREE.UnsignedByteType, depthBuffer: false });
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  POST.m.final.uniforms.uRes.value.set(w, h);
  try { const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 1); for (const rt of Object.values(POST.rt).concat(POST.bloomMips, POST.bloomUp)) { renderer.setRenderTarget(rt); renderer.clear(); } renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); } catch (e) { }
}
addEventListener('resize', () => { resizePost(); BUS.emit('resize'); });
function pass(mat, target) { POST.quad.material = mat; renderer.setRenderTarget(target); renderer.render(POST.qscene, POST.ocam); }
const _sunScreen = V3();
const FOCUSABLE_LAYER = 2;
function renderFrame(dt) {
  if (SKY.mat && SKY.mat.uniforms.uFocusGray) SKY.mat.uniforms.uFocusGray.value = G.focusBlend || 0;
  renderer.info.reset();
  // main scene
