  const n = Math.floor(500 * Q.particles), g = new THREE.PlaneGeometry(.12, .12);
  const m = new THREE.MeshStandardMaterial({ map: ATLAS.tex, alphaTest: .4, side: THREE.DoubleSide, roughness: .7 }); tkPatch(m, { key: 'leaf' });
  const r = tileRect(TILE.maple); g.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 === 0 ? r[0] + .35 * r[2] + v * r[2] * .18 : r[1] + .35 * r[3] + v * r[3] * .18; });
  LEAVES.mesh = new THREE.InstancedMesh(g, m, n); LEAVES.mesh.frustumCulled = false;
  const cols = [srgb(.85, .2, .06), srgb(.95, .55, .1), srgb(.98, .75, .2), srgb(1, .75, .82), srgb(.7, .12, .05)];
  for (let i = 0; i < n; i++) { LEAVES.mesh.setColorAt(i, cols[i % cols.length]); LEAVES.p.push({ p: V3(rr(-40, 40), rr(0, 25), rr(-40, 40)), r: V3(rand() * 6, rand() * 6, rand() * 6), s: rr(.6, 1.4), ph: rand() * 6 }); }
  scene.add(LEAVES.mesh);
}
const _o3 = new THREE.Object3D();
function updateLeaves(dt) {
  if (!LEAVES.mesh) return; const c = camera.position, w = GU.uWind.value, wd = GU.uWindDir.value;
  LEAVES.mesh.visible = !G.indoorFull && Q.particles > .3;
  LEAVES.p.forEach((l, i) => {
    l.ph += dt; l.p.y -= dt * (.6 + Math.sin(l.ph * 2) * .3); l.p.x += dt * (wd.x * 1.4 * w + Math.sin(l.ph) * .8); l.p.z += dt * (wd.y * 1.4 * w + Math.cos(l.ph * 1.3) * .6);
    const x = c.x + ((l.p.x - c.x + 40) % 80 + 80) % 80 - 40, z = c.z + ((l.p.z - c.z + 40) % 80 + 80) % 80 - 40; l.p.x = x; l.p.z = z;
    const gh = hAt(x, z); if (l.p.y < gh || l.p.y > gh + 30) l.p.y = gh + rr(6, 24);
    l.r.x += dt * 2.2 * l.s; l.r.y += dt * 1.3; _o3.position.copy(l.p); _o3.rotation.set(l.r.x, l.r.y, l.r.z); _o3.scale.setScalar(l.s); _o3.updateMatrix(); LEAVES.mesh.setMatrixAt(i, _o3.matrix);
  });
  LEAVES.mesh.instanceMatrix.needsUpdate = true;
}
