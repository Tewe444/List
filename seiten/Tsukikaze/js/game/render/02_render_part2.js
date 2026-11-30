  SKY.mesh.position.copy(camera.position); SKY.mesh.scale.setScalar(camera.far * .9);
  renderer.setRenderTarget(POST.rt.scene); renderer.clear(); renderer.render(scene, camera);
  const sceneTex = POST.rt.scene.texture, depthTex = POST.rt.scene.depthTexture;
  const F = POST.m.final.uniforms;
  // bloom
  let bloomTex = POST.black;
  if (Q.bloom && POST.bloomMips.length > 2) {
    const mips = POST.bloomMips;
    POST.m.prefilter.uniforms.tSrc.value = sceneTex; POST.m.prefilter.uniforms.uTexel.value.set(1 / POST.w, 1 / POST.h); POST.m.prefilter.uniforms.uThr.value = .9;
    pass(POST.m.prefilter, mips[0]);
    for (let i = 1; i < mips.length; i++) { POST.m.down.uniforms.tSrc.value = mips[i - 1].texture; POST.m.down.uniforms.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height); pass(POST.m.down, mips[i]); }
    let prev = mips[mips.length - 1].texture;
    for (let i = mips.length - 2; i >= 0; i--) { const u = POST.m.up.uniforms; u.tSrc.value = prev; u.tPrev.value = mips[i].texture; u.uTexel.value.set(1 / mips[i + 1].width, 1 / mips[i + 1].height); u.uW.value = 1.0; pass(POST.m.up, POST.bloomUp[i]); prev = POST.bloomUp[i].texture; }
    bloomTex = prev;
  }
  // god rays
  let grTex = POST.black; F.uGR.value = 0;
  if (Q.godrays && !G.indoorFull) {
    _sunScreen.copy(camera.position).addScaledVector(GU.uSunDir.value, 1000).project(camera);
    const vis = _sunScreen.z < 1 && GU.uSunDir.value.y > -.05;
    const sx = _sunScreen.x * .5 + .5, sy = _sunScreen.y * .5 + .5;
    const edge = smoothstep(1.6, .6, Math.max(Math.abs(_sunScreen.x), Math.abs(_sunScreen.y)));
    if (vis && edge > 0) {
      const mm = POST.m.grMask.uniforms; mm.tSrc.value = sceneTex; mm.tDepth.value = depthTex; mm.uSun.value.set(sx, sy); mm.uAspect.value = camera.aspect; mm.uOn.value = 1;
      pass(POST.m.grMask, POST.rt.grA);
      const bu = POST.m.grBlur.uniforms; bu.uSun.value.set(sx, sy);
      bu.tSrc.value = POST.rt.grA.texture; bu.uLen.value = .95; pass(POST.m.grBlur, POST.rt.grB);
      bu.tSrc.value = POST.rt.grB.texture; bu.uLen.value = .45; pass(POST.m.grBlur, POST.rt.grA);
      grTex = POST.rt.grA.texture; F.uGR.value = .42 * edge * (1 - TOD.night) * (1 - WEATHER.cur.storm * .7);
    }
  }
  // volumetric light (needs shadow map)
  let volTex = POST.black; F.uVol.value = 0;
  if (Q.volumetric && Q.shadows && sun.shadow.map && TOD.sunInt > .05) {
    const u = POST.m.vol.uniforms; u.tDepth.value = depthTex; u.tShadow.value = sun.shadow.map.texture;
    u.uInvProj.value.copy(camera.projectionMatrixInverse); u.uInvView.value.copy(camera.matrixWorld); u.uShadowMat.value.copy(sun.shadow.matrix);
    u.uCam.value.copy(camera.position); u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
    u.uDen.value = GU.uFogDen.value * (Q.volumetric > 1 ? 70 : 55) * (1 + G.indoor * 2.5); u.uFall.value = GU.uFogFall.value * 1.2; u.uSteps.value = Q.volumetric > 1 ? 40 : 22; u.uMaxD.value = Q.shadowDist * .95;
    pass(POST.m.vol, POST.rt.vol); volTex = POST.rt.vol.texture; F.uVol.value = 1;
  }
  // focus / dof blur
  POST.haze = damp(POST.haze || 0, POST.hazeT || 0, 1.6, G.rdt || .016); const needBlur = POST.focus > .001 || POST.dof.on > .001 || POST.haze > .001;
  let blurTex = POST.black, maskTex = POST.black;
  if (needBlur) {
    POST.m.copy.uniforms.tSrc.value = sceneTex; pass(POST.m.copy, POST.rt.blurA);
    for (let i = 0; i < 2; i++) {
      POST.m.blur.uniforms.tSrc.value = POST.rt.blurA.texture; POST.m.blur.uniforms.uDir.value.set(1.6 / POST.rt.blurA.width, 0); pass(POST.m.blur, POST.rt.blurB);
      POST.m.blur.uniforms.tSrc.value = POST.rt.blurB.texture; POST.m.blur.uniforms.uDir.value.set(0, 1.6 / POST.rt.blurA.height); pass(POST.m.blur, POST.rt.blurA);
    }
    blurTex = POST.rt.blurA.texture;
    if (POST.focus > .001) {
      const oldMask = camera.layers.mask, oldOv = scene.overrideMaterial, oldBg = scene.background, oldFog = scene.fog;
      const focusRestore = [];
      const P = PLAYER;
      for (const a of ACTORS) {
        if (!a.rig || !a.spawned) continue;
        const target = a.kind === 'enemy' && a.alive && hostile(a, P) && a.dist(P) <= 20;
        a.rig.root.traverse(o => { focusRestore.push([o, o.layers.mask]); if (target) o.layers.enable(FOCUSABLE_LAYER); else o.layers.disable(FOCUSABLE_LAYER); });
      }
      camera.layers.set(FOCUSABLE_LAYER); scene.overrideMaterial = POST.maskMat;
      renderer.setRenderTarget(POST.rt.mask); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
      for (const [o, mask] of focusRestore) o.layers.mask = mask;
      camera.layers.mask = oldMask; scene.overrideMaterial = oldOv;
      maskTex = POST.rt.mask.texture;
    }
  }
  // final
  F.tScene.value = sceneTex; F.tBloom.value = bloomTex; F.tGR.value = grTex; F.tVol.value = volTex; F.tBlur.value = blurTex; F.tMask.value = maskTex; F.tDepth.value = depthTex;
  F.uBloom.value = Q.bloom ? .085 : 0; F.uFocus.value = Q.focus ? POST.focus : 0; F.uFocusRed.value = G.focusBlend || 0; F.uDof.value = Q.dof ? POST.dof.on : 0; F.uHaze.value = POST.haze; F.uDofD.value = POST.dof.dist; F.uDofR.value = POST.dof.range;
  F.uNear.value = camera.near; F.uFar.value = camera.far; F.uGrade.value = Q.grade ? 1 : 0;
  if (Q.aa) { pass(POST.m.final, POST.rt.ldr); POST.m.fxaa.uniforms.tSrc.value = POST.rt.ldr.texture; POST.m.fxaa.uniforms.uTexel.value.set(1 / POST.w, 1 / POST.h); pass(POST.m.fxaa, null); }
  else pass(POST.m.final, null);
}
