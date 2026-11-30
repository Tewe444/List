// =============================================================================
//  04 WATER: ocean (Gerstner), rivers, moat, swamp & paddies, underwater
// =============================================================================
const WATER = { ocean: null, rivers: [], uniforms: null, normTex: null };
const WAVES = [ // dirx, dirz, steepness, wavelength, speed
  [1, .3, .22, 46, 1.0], [.7, -.6, .18, 27, 1.15], [-.4, 1, .14, 15, 1.3], [.9, .9, .1, 8.5, 1.5], [-.8, .2, .08, 5, 1.7]];
function waveHeight(x, z, t = G.time, amp = 1) {
  let y = 0;
  for (const [dx, dz, st, wl, sp] of WAVES) { const l = Math.hypot(dx, dz), k = TAU / wl, c = Math.sqrt(9.8 / k) * sp * .55, a = st / k; y += a * Math.sin(k * ((dx / l) * x + (dz / l) * z) - c * k * t * .3) * amp; }
  return y * .6;
}
function seaWaveAmp(x, z) { const d = -hAt(x, z); return smoothstep(.5, 12, d) * (.55 + WEATHER.cur.storm * 1.1 + WEATHER.cur.wind * .15); }
function surfaceAt(x, z) { const wl = waterLevelAt(x, z); if (wl > .01) return wl; return waveHeight(x, z, G.time, seaWaveAmp(x, z)); }

function buildWaterNormalTex() {
  const S = 256;
  const h = noiseCanvas(S, (u, v) => clamp(128 + (tn(u, v, 4) * .5 + tn(u, v, 9) * .3 + tn(u, v, 19) * .2) * 160, 0, 255));
  const t = heightToNormal(h, 3.5); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; WATER.normTex = t; return t;
}
const WATER_COMMON = `
uniform vec3 uZen, uHor, uGlow, uSunDir, uSunCol, uFogCol, uHazeCol; uniform float uFogDen, uFogFall, uFogBase, uFogOn, uNight, uTime, uWet;
vec3 skyCol(vec3 d){ float y = max(d.y, 0.0); vec3 c = mix(uZen, uHor, pow(1.0 - y, 3.0)); float mu = max(dot(d, uSunDir), 0.0); c += uGlow * (pow(mu, 10.0) * .5 + pow(mu, 120.0) * 1.5) * (1.0 - uNight); return c; }
vec3 waterFog(vec3 col, vec3 wp){ vec3 d = wp - cameraPosition; float dist = length(d); float h0 = max(cameraPosition.y - uFogBase, -50.0); float k = uFogFall; float dy = d.y;
  float fh = abs(dy) > .05 ? (1.0 - exp(-k * dy)) / (k * dy) : 1.0; float f = 1.0 - exp(-max(uFogDen * exp(-k * h0) * dist * fh, 0.0));
  float sunAmt = pow(max(dot(d / max(dist, 1e-3), uSunDir), 0.0), 7.0); vec3 fc = mix(uFogCol, uFogCol * .6 + uSunCol * .45, sunAmt * (1.0 - uNight * .8));
  float haze = 1.0 - exp(-dist * .00018); col = mix(col, uHazeCol, haze * .35 * uFogOn); return mix(col, fc, f * uFogOn); }
`;
function waterUniforms() {
  return {
    uTime: GU.uTime, uAnimDist: GU.uAnimDist, uSunDir: GU.uSunDir, uSunCol: GU.uSunCol, uFogCol: GU.uFogCol, uHazeCol: GU.uHazeCol, uFogDen: GU.uFogDen, uFogFall: GU.uFogFall, uFogBase: GU.uFogBase, uFogOn: GU.uFogOn, uNight: GU.uNight, uWet: GU.uWet,
    uZen: SKY.mat.uniforms.uZen, uHor: SKY.mat.uniforms.uHor, uGlow: SKY.mat.uniforms.uGlow,
    uHeight: { value: TT.height }, uHN: { value: HN }, tNorm: { value: WATER.normTex }, uCenter: { value: new THREE.Vector2() }, uAmp: { value: 1 }, uQ: { value: 2 },
    uDeep: { value: srgb(.015, .09, .13) }, uShallow: { value: srgb(.08, .36, .37) }, uLevel: { value: 0 }, uMurk: { value: 0 }, uFoamCol: { value: new THREE.Color(.92, .95, .97) },
    uRefl: { value: null }, uReflOn: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uCloudTex: GU.uCloudTex, uCloudOff: GU.uCloudOff, uCloudCov: GU.uCloudCov,
  };
}
function buildOcean() {
  // radial grid: dense rings near the camera
  const rings = 160, seg = 180, pos = [], idx = [];
  const radius = r => r < 1 ? 0 : Math.pow(r / rings, 2.6) * 6000;
  pos.push(0, 0, 0);
  for (let r = 1; r <= rings; r++) { const R = radius(r); for (let s = 0; s < seg; s++) { const a = s / seg * TAU; pos.push(Math.cos(a) * R, 0, Math.sin(a) * R); } }
  for (let s = 0; s < seg; s++) idx.push(0, 1 + (s + 1) % seg, 1 + s);
  for (let r = 1; r < rings; r++) for (let s = 0; s < seg; s++) { const a = 1 + (r - 1) * seg + s, b = 1 + (r - 1) * seg + (s + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const U = waterUniforms(); WATER.uniforms = U;
  const wavesGLSL = WAVES.map(([dx, dz, st, wl, sp]) => { const l = Math.hypot(dx, dz); return `gw(p, vec2(${(dx / l).toFixed(4)}, ${(dz / l).toFixed(4)}), ${st.toFixed(3)}, ${wl.toFixed(2)}, ${sp.toFixed(2)}, amp, disp, tang, bino);`; }).join('\n');
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: true, side: THREE.FrontSide,
    vertexShader: `
      uniform float uTime, uAmp, uAnimDist; uniform vec2 uCenter; float gAnimK; varying vec3 vWP; varying vec3 vNrm; varying float vCrest; varying float vDepth; float gSpc;
      ${TER_GLSL}
      void gw(vec2 p, vec2 dir, float steep, float wl, float sp, float amp, inout vec3 disp, inout vec3 tang, inout vec3 bino){
        float lod = 1.0 - smoothstep(wl * .14, wl * .32, gSpc); steep *= lod * gAnimK; float k = 6.28318 / wl; float c = sqrt(9.8 / k) * sp * .55; float f = k * (dot(dir, p) - c * uTime * .3); float a = steep / k * amp;
        disp.x += dir.x * a * cos(f) * .6; disp.y += a * sin(f) * .6; disp.z += dir.y * a * cos(f) * .6;
        tang += vec3(-dir.x * dir.x * steep * sin(f), dir.x * steep * cos(f), -dir.x * dir.y * steep * sin(f)) * amp * .6;
        bino += vec3(-dir.x * dir.y * steep * sin(f), dir.y * steep * cos(f), -dir.y * dir.y * steep * sin(f)) * amp * .6;
      }
      void main(){
        float dC = length(position.xz); gAnimK = 1.0 - smoothstep(uAnimDist * .75, uAnimDist, dC); gSpc = max(97.5 * pow(max(dC, 1.0) / 6000.0, .615), 6.2832 * dC / 180.0) + .3;
        vec3 p0 = position; p0.xz += uCenter;
        vec2 p = p0.xz;
        float th = terH(p); float depth = -th; vDepth = depth;
        float dcam = length(p - cameraPosition.xz);
        float amp = uAmp * smoothstep(.3, 10.0, depth) * (1.0 - smoothstep(900.0, 2600.0, dcam));
        vec3 disp = vec3(0.), tang = vec3(1.,0.,0.), bino = vec3(0.,0.,1.);
        ${wavesGLSL}
        vec3 wp = p0 + disp;
        vCrest = disp.y; vNrm = normalize(cross(bino, tang)); vWP = wp;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `
      ${WATER_COMMON}
      uniform sampler2D tNorm, uRefl, uCloudTex; uniform vec3 uDeep, uShallow, uFoamCol; uniform float uQ, uReflOn, uAmp, uCloudCov; uniform vec2 uRes, uCloudOff;
      varying vec3 vWP; varying vec3 vNrm; varying float vCrest; varying float vDepth;
      ${TER_GLSL}
      void main(){
        vec3 V = normalize(cameraPosition - vWP); float dist = length(cameraPosition - vWP);
        vec2 uv = vWP.xz;
        vec3 n1 = texture2D(tNorm, uv * .043 + vec2(uTime * .011, uTime * .007)).xzy * 2. - 1.;
        vec3 n2 = texture2D(tNorm, uv * .11 - vec2(uTime * .017, -uTime * .013)).xzy * 2. - 1.;
        vec3 n3 = texture2D(tNorm, uv * .31 + vec2(-uTime * .03, uTime * .025)).xzy * 2. - 1.;
        float detail = (1.0 - smoothstep(30.0, 900.0, dist));
        vec3 N = normalize(vNrm + (n1 * .5 + n2 * .35 + n3 * .25 * uQ / 2.0) * vec3(1., 0., 1.) * (.35 + .5 * detail) * (.6 + uAmp * .4));
        float depth = max(0.0, vWP.y - terH(vWP.xz));
        // fresnel
        float ndv = max(dot(N, V), 0.0); float F = .02 + .98 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 refl = skyCol(R);
        // cloud reflections
        { vec2 cuv = R.xz / (R.y + .1) * .055 + uCloudOff * 3.0; float c = texture2D(uCloudTex, cuv).r; float dens = smoothstep(1.0 - uCloudCov - .12, 1.0 - uCloudCov + .35, c); refl = mix(refl, mix(uHor, vec3(1.0), .5) * (1.0 - uNight * .85), dens * .6); }
        if (uReflOn > .5) { vec2 suv = gl_FragCoord.xy / uRes + N.xz * .04; vec4 rr = texture2D(uRefl, vec2(suv.x, suv.y)); refl = mix(refl, rr.rgb, rr.a * .9); }
        // body colour (absorption)
        vec3 body = mix(uShallow, uDeep, smoothstep(.0, 9.0, depth));
        float sss = pow(max(dot(-V, uSunDir) * .5 + .5, 0.0), 3.0) * smoothstep(-.1, .6, vCrest);
        body += uShallow * sss * .6 * (1.0 - uNight);
        body *= mix(1.0, .25, uNight);
        vec3 col = mix(body, refl, F);
        // sun glitter (GGX-ish)
        vec3 H = normalize(uSunDir + V); float nh = max(dot(N, H), 0.0);
        col += uSunCol * (pow(nh, 900.0) * 28.0 + pow(nh, 120.0) * .8) * (1.0 - uNight * .7) * step(0.0, uSunDir.y + .02);
        // foam: shoreline + crests
        float fn = texture2D(tNorm, uv * .21 + vec2(uTime * .02, 0.)).r;
        float band = sin(depth * 4.5 - uTime * 1.7 + fn * 6.0) * .5 + .5;
        float shoreF = smoothstep(.9, .05, depth) * (.35 + band * .5) * smoothstep(.35, .75, fn + .3 * smoothstep(.5, .0, depth)) * .7;
        float crestF = smoothstep(.5, .95, vCrest * (1.1 + uAmp * .25) + (fn - .5) * .6) * .45 * (1.0 - smoothstep(60.0, 400.0, dist));
        float foam = clamp(shoreF + crestF, 0.0, 1.0);
        col = mix(col, uFoamCol * (.45 + .3 * max(uSunDir.y, .0)) * mix(1.0, .2, uNight), foam * .6);
        float alpha = mix(.18, .96, smoothstep(.0, 2.8, depth)); alpha = max(alpha, foam * .9); alpha = max(alpha, F * .9);
        col = waterFog(col, vWP);
        gl_FragColor = vec4(col, alpha);
      }`
  });
  WATER.ocean = new THREE.Mesh(g, mat); WATER.ocean.frustumCulled = false; WATER.ocean.renderOrder = 5;
  scene.add(WATER.ocean);
}
function buildRiverMeshes() {
  const U0 = waterUniforms();
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({}, U0, { uShallow: { value: srgb(.16, .26, .2) }, uDeep: { value: srgb(.04, .09, .08) } }), transparent: true, depthWrite: true,
    vertexShader: `attribute float aFlow; attribute vec2 aDir; varying vec3 vWP; varying float vFlow; varying vec2 vDir; void main(){ vWP = (modelMatrix * vec4(position,1.)).xyz; vFlow = aFlow; vDir = aDir; gl_Position = projectionMatrix * viewMatrix * vec4(vWP, 1.); }`,
    fragmentShader: `${WATER_COMMON} uniform sampler2D tNorm; uniform vec3 uDeep, uShallow, uFoamCol; varying vec3 vWP; varying float vFlow; varying vec2 vDir; ${TER_GLSL}
      void main(){
        vec3 V = normalize(cameraPosition - vWP); vec2 d = normalize(vDir + 1e-4); vec2 side = vec2(-d.y, d.x);
        vec2 uv = vec2(dot(vWP.xz, side), dot(vWP.xz, d));
        vec3 n1 = texture2D(tNorm, uv * .06 - vec2(0., uTime * .3 * vFlow)).xzy * 2. - 1.;
        vec3 n2 = texture2D(tNorm, uv * .17 - vec2(.1, uTime * .5 * vFlow)).xzy * 2. - 1.;
        vec3 N = normalize(vec3(0.,1.,0.) + (n1 + n2 * .6) * vec3(1.,0.,1.) * .18);
        float depth = max(0.0, vWP.y - terH(vWP.xz));
        float ndv = max(dot(N, V), 0.0); float F = .02 + .98 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 body = mix(uShallow, uDeep, smoothstep(0.0, 3.5, depth)) * mix(1.0, .25, uNight);
        vec3 col = mix(body, skyCol(R), F);
        vec3 H = normalize(uSunDir + V); col += uSunCol * pow(max(dot(N, H), 0.), 400.) * 10. * (1.0 - uNight);
        float fn = texture2D(tNorm, uv * .3 - vec2(0., uTime * .8 * vFlow)).r;
        float foam = (smoothstep(.25, .0, depth) * smoothstep(.55, .85, fn) * .35 + smoothstep(.72, .9, fn) * .15) * vFlow;
        col = mix(col, uFoamCol * .65, foam);
        float alpha = mix(.25, .93, smoothstep(0.0, 1.6, depth)); alpha = max(alpha, foam);
        gl_FragColor = vec4(waterFog(col, vWP), alpha);
      }`
  });
  WATER.riverMat = mat;
  for (const R of RIVERS) {
    const pts = R.path; const pos = [], flow = [], dir = [], idx = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const w = R.width[i] / 2 + 1.2, y = R.surf[i];
      pos.push(pts[i][0] - dz * w, y, pts[i][1] + dx * w, pts[i][0] + dz * w, y, pts[i][1] - dx * w);
      const fl = clamp(.4 + (R.surf[Math.max(0, i - 3)] - R.surf[Math.min(pts.length - 1, i + 3)]) * 2.5, .25, 2.2);
      flow.push(fl, fl); dir.push(dx, dz, dx, dz);
      if (i) { const k = (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2)); g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.renderOrder = 4; scene.add(m); WATER.rivers.push(m);
  }
  // moat ring
  { const C = LOC.castle, pos = [], idx = [], flow = [], dir = []; const n = 160;
    for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); pos.push(C.x + c * 103, C.moat, C.z + s * 103, C.x + c * 121, C.moat, C.z + s * 121); flow.push(.05, .05); dir.push(-s, c, -s, c); if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1)); g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 2)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.renderOrder = 4; scene.add(m); WATER.rivers.push(m); }
  // swamp pools: murky water disc slightly above sea level
  { const S = LOC.swamp; const g = new THREE.CircleGeometry(S.r * 1.15, 96); g.rotateX(-Math.PI / 2); const pa = g.attributes.position; const fl = new Float32Array(pa.count), dr = new Float32Array(pa.count * 2);
    for (let i = 0; i < pa.count; i++) { fl[i] = .03; dr[i * 2] = 1; }
    g.setAttribute('aFlow', new THREE.BufferAttribute(fl, 1)); g.setAttribute('aDir', new THREE.BufferAttribute(dr, 2));
    const sm = mat.clone(); sm.uniforms = Object.assign({}, mat.uniforms, { uShallow: { value: srgb(.12, .15, .08) }, uDeep: { value: srgb(.04, .06, .03) } });
    const m = new THREE.Mesh(g, sm); m.position.set(S.x, .62, S.z); m.renderOrder = 4; scene.add(m); WATER.swamp = m;
    // register swamp water level
    for (let gz = 0; gz < 1024; gz++) for (let gx = 0; gx < 1024; gx++) { const x = gx * 4 - HALF + 2, z = gz * 4 - HALF + 2; if (Math.hypot(x - S.x, z - S.z) < S.r * 1.12) { const i = gz * 1024 + gx; WATERL[i] = Math.max(WATERL[i], .62); } }
  }
}
// planar reflection (ultra)
const REFL = { rt: null, cam: new THREE.PerspectiveCamera(), plane: new THREE.Plane(V3(0, 1, 0), 0) };
function renderReflection() {
  if (Q.reflections < 2 || Q.water < 3 || camera.position.y < 0) { WATER.uniforms.uReflOn.value = 0; return; }
  const w = POST.w >> 1, h = POST.h >> 1;
  if (!REFL.rt || REFL.rt.width !== w) { if (REFL.rt) REFL.rt.dispose(); REFL.rt = makeRT(w, h, { depthBuffer: true, type: THREE.HalfFloatType }); }
  REFL.cam.copy(camera); REFL.cam.position.y = -camera.position.y; REFL.cam.up.set(0, -1, 0);
  const look = V3(0, 0, -1).applyQuaternion(camera.quaternion); const tgt = camera.position.clone().add(look); tgt.y = -tgt.y;
  REFL.cam.lookAt(tgt); REFL.cam.updateMatrixWorld(); REFL.cam.projectionMatrix.copy(camera.projectionMatrix);
  // flip handedness: scale x on projection
  REFL.cam.projectionMatrix.elements[0] *= -1; REFL.cam.projectionMatrixInverse.copy(REFL.cam.projectionMatrix).invert();
  const vis = WATER.ocean.visible; WATER.ocean.visible = false; const gv = GRASS.group ? GRASS.group.visible : true; if (GRASS.group) GRASS.group.visible = false;
  renderer.clippingPlanes = [REFL.plane];
  renderer.setRenderTarget(REFL.rt); renderer.clear(); renderer.render(scene, REFL.cam);
  renderer.clippingPlanes = [];
  WATER.ocean.visible = vis; if (GRASS.group) GRASS.group.visible = gv;
  WATER.uniforms.uRefl.value = REFL.rt.texture; WATER.uniforms.uReflOn.value = 1; WATER.uniforms.uRes.value.set(POST.w, POST.h);
}
function updateWater(dt) {
  if (!WATER.ocean) return;
  const step = 8; const cx = Math.round(camera.position.x / step) * step, cz = Math.round(camera.position.z / step) * step;
  WATER.uniforms.uCenter.value.set(cx, cz);
  WATER.uniforms.uAmp.value = .55 + WEATHER.cur.storm * 1.1 + WEATHER.cur.wind * .15;
  WATER.uniforms.uQ.value = Q.water;
  G.underwater = camera.position.y < surfaceAt(camera.position.x, camera.position.z) - .05 && waterDepthAt(camera.position.x, camera.position.z) > .2;
  POST.m.final.uniforms.uUnder.value = damp(POST.m.final.uniforms.uUnder.value, G.underwater ? 1 : 0, 12, dt);
}
