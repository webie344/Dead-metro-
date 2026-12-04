/* ============================ ASSET LOADING =============================== */
function loadGLB(url) { return new Promise((res) => { try { new GLTFLoader().load(url, (g) => res(g), undefined, () => res(null)); } catch { res(null); } }); }
async function loadAssets(onProg) {
  const gunIds = [...new Set(Object.values(WEAPONS).map((w) => w.glb))];
  let done = 0, total = gunIds.length + 5; const tick = () => { done++; onProg && onProg(done / total); };
  const jobs = [];
  gunIds.forEach((id) => jobs.push(loadGLB(CFG.GUN_DIR + id + '.glb').then((g) => { if (g) G.assets.guns[id] = g; tick(); })));
  jobs.push(loadGLB('./assets/car.glb').then((g) => { if (g) G.assets.car = g; }));
  for (const f of ['bluecar', 'car2']) jobs.push(loadGLB('./assets/cars/' + f + '.glb').then((g) => { if (g) G.assets.cars[f] = g; }));
  for (let i = 1; i <= 5; i++) jobs.push(loadGLB(CFG.SHIP_DIR + 'ship' + i + '.glb').then((g) => { if (g) G.assets.ships[i] = g; tick(); }));
  await Promise.all(jobs);
  // normalise every gun: origin at the grip, barrel toward -Z, scaled to its real length
  for (const [id, w] of Object.entries(WEAPONS)) {
    const src = G.assets.guns[w.glb]; const grp = new THREE.Group(); let muzzle = V3(0, 0.03, -w.len * 0.6);
    if (src) {
      const m = src.scene.clone(true); m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
      const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(V3()); const s = w.len / sz.z;
      const gx = 0, gy = bb.min.y + (bb.max.y - bb.min.y) * w.grip[0], gz = bb.max.z - sz.z * w.grip[1];
      m.scale.setScalar(s); m.position.set(-gx * s, -gy * s, -gz * s); grp.add(m);
      muzzle = V3(0, (bb.min.y + sz.y * 0.74 - gy) * s, (bb.min.z - gz) * s);
    } else {
      const mt = new THREE.MeshStandardMaterial({ color: 0x23272d, metalness: 0.6, roughness: 0.4 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, w.len), mt); b.position.z = -w.len * 0.35; grp.add(b);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.06), mt); h.position.set(0, -0.1, 0.02); grp.add(h);
    }
    GUN_TMPL[id] = { group: grp, muzzle };
  }
}
function makeGun(id) {
  const t = GUN_TMPL[id]; const g = new THREE.Group(); g.add(t.group.clone(true));
  const mz = new THREE.Object3D(); mz.position.copy(t.muzzle); g.add(mz); g.userData.muzzle = mz; return g;
}
