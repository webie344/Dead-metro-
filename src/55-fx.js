/* ================================== FX ==================================== */
class Particles {
  constructor(max, additive, tex) {
    this.max = max; this.i = 0; this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.a0 = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('pcol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('psize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false, uniforms: { map: { value: tex }, scale: { value: 600 } },
      vertexShader: 'attribute vec4 pcol; attribute float psize; uniform float scale; varying vec4 vC; void main(){ vC = pcol; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(psize * scale / max(0.1, -mv.z), 0.0, 220.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb, 1.0) * vec4(1.0,1.0,1.0,t.a * vC.a); if (gl_FragColor.a < 0.004) discard; }' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.g = g; this.col.fill(0); this.pos.fill(-9999);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0) {
    const i = this.i++ % this.max, p = i * 3; this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz; this.life[i] = life; this.ml[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a; this.grav[i] = grav; this.drag[i] = drag; this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.col[i * 4 + 3] !== 0) { this.col[i * 4 + 3] = 0; this.size[i] = 0; } continue; }
      this.life[i] -= dt; const p = i * 3, k = 1 - Math.max(0, this.life[i]) / this.ml[i], dr = Math.exp(-this.drag[i] * dt);
      this.vel[p] *= dr; this.vel[p + 1] = this.vel[p + 1] * dr - this.grav[i] * dt; this.vel[p + 2] *= dr; this.pos[p] += this.vel[p] * dt; this.pos[p + 1] += this.vel[p + 1] * dt; this.pos[p + 2] += this.vel[p + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k; this.col[i * 4 + 3] = this.a0[i] * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.pcol.needsUpdate = true; this.g.attributes.psize.needsUpdate = true;
  }
}
class FX {
  constructor(scene) {
    const q = QUAL[G.quality] || QUAL.medium; this.scene = scene; this.glow = glowTexture(); this.smokeT = smokeTexture();
    this.sparks = new Particles(q.parts, true, this.glow); this.smoke = new Particles(q.parts, false, this.smokeT); scene.add(this.sparks.pts, this.smoke.pts);
    this.tr = []; const tg = new THREE.BoxGeometry(1, 1, 1), tm = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(tg, tm); m.visible = false; m.frustumCulled = false; scene.add(m); this.tr.push({ m, a: V3(), d: V3(), dist: 0, t: 0, on: false, own: false }); }
    this.dec = []; const dm = new THREE.MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true }), dg = new THREE.PlaneGeometry(0.2, 0.2);
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(dg, dm); m.visible = false; scene.add(m); this.dec.push(m); } this.di = 0;
    this.firePool = []; for (let i = 0; i < (q.fireLights ? 2 : 0); i++) { const l = new THREE.PointLight(0xff7a30, 0, 16, 2); scene.add(l); this.firePool.push(l); }
    this.shake = 0; this.flashT = 0; this.fireT = 0; this.setScale();
  }
  setScale() { if (!G.renderer) return; const h = G.renderer.domElement.height, s = h / (2 * Math.tan(THREE.MathUtils.degToRad(G.camera.fov / 2))); this.sparks.mat.uniforms.scale.value = s; this.smoke.mat.uniforms.scale.value = s; }
  tracer(a, b, own = false) {
    const t = this.tr.find((x) => !x.on) || this.tr[0]; t.a.copy(a); t.d.subVectors(b, a); t.dist = t.d.length(); if (t.dist < 0.5) return; t.d.divideScalar(t.dist); t.t = 0; t.on = true; t.own = own; t.m.visible = true;
  }
  decal(p, n, big = 1) { const m = this.dec[this.di++ % this.dec.length]; m.visible = true; m.position.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012); m.quaternion.setFromUnitVectors(V3(0, 0, 1), n); m.rotateZ(Math.random() * 6); m.scale.setScalar(big * rand(0.8, 1.3)); }
  impact(p, n, kind = 'wall') {
    const flesh = kind === 'flesh';
    for (let i = 0; i < (flesh ? 5 : 7); i++) this.sparks.emit(p.x, p.y, p.z, n.x * 2 + rand(-2, 2), n.y * 2 + rand(0, 2.5), n.z * 2 + rand(-2, 2), rand(0.15, 0.4), 0.07, 0.01, flesh ? 1 : 1, flesh ? 0.15 : 0.75, flesh ? 0.1 : 0.4, 1, 9, 0.5);
    this.smoke.emit(p.x, p.y, p.z, n.x * 0.5, 0.4, n.z * 0.5, rand(0.5, 0.9), 0.1, 0.55, flesh ? 0.5 : 0.62, flesh ? 0.1 : 0.58, flesh ? 0.08 : 0.52, flesh ? 0.5 : 0.4, -0.2, 2);
    if (!flesh && n) this.decal(p, n);
  }
  muzzle(p, d, big = 1) { for (let i = 0; i < 3; i++) this.sparks.emit(p.x, p.y, p.z, d.x * rand(6, 14) + rand(-1, 1), d.y * rand(6, 14) + rand(-1, 1), d.z * rand(6, 14) + rand(-1, 1), 0.07, 0.5 * big, 0.1, 1, 0.8, 0.45, 0.9, 0, 3); flashLight.position.copy(p); flashLight.intensity = 14 * big; this.flashT = 0.05; }
  shell(p, right) { this.sparks.emit(p.x, p.y, p.z, right.x * rand(1.5, 2.6) + rand(-0.3, 0.3), rand(1.5, 2.6), right.z * rand(1.5, 2.6), 0.6, 0.035, 0.03, 1, 0.8, 0.35, 0.9, 11, 0.3); }
  explosion(p, big = 1) {
    for (let i = 0; i < 46; i++) { const a = rand(0, 6.28), e = rand(0.2, 1), sp = rand(4, 16) * big; this.sparks.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * sp * e, rand(2, 12) * big, Math.sin(a) * sp * e, rand(0.35, 0.9), 0.6 * big, 0.1, 1, rand(0.45, 0.8), 0.25, 1, 12, 0.8); }
    for (let i = 0; i < 18; i++) { const a = rand(0, 6.28); this.smoke.emit(p.x, p.y + 0.5, p.z, Math.cos(a) * rand(0.5, 3), rand(1, 4), Math.sin(a) * rand(0.5, 3), rand(1.6, 3.4), 1.2 * big, 5.5 * big, 0.2, 0.19, 0.18, 0.65, -0.3, 0.9); }
    flashLight.position.set(p.x, p.y + 1, p.z); flashLight.intensity = 140; flashLight.distance = 40; this.flashT = 0.16; this.shakeAt(p, 1.0 * big);
  }
  shakeAt(p, s) { const d = G.player ? hyp(p.x - G.player.pos.x, p.z - G.player.pos.z) : 30; this.shake = Math.max(this.shake, s * clamp(1 - d / 40, 0, 1)); }
  update(dt, px, pz) {
    this.shake = Math.max(0, this.shake - dt * 2.2); this.flashT -= dt; if (this.flashT <= 0 && flashLight) { flashLight.intensity = 0; flashLight.distance = 14; }
    for (const t of this.tr) { if (!t.on) continue; t.t += dt; const head = t.t * 280, tail = Math.max(0, head - (t.own ? 5 : 8)); if (tail >= t.dist) { t.on = false; t.m.visible = false; continue; } const h = Math.min(head, t.dist), len = Math.max(0.05, h - tail); t.m.position.copy(t.a).addScaledVector(t.d, tail + len / 2); t.m.scale.set(t.own ? 0.012 : 0.02, t.own ? 0.012 : 0.02, len); t.m.lookAt(t.m.position.x + t.d.x, t.m.position.y + t.d.y, t.m.position.z + t.d.z); }
    // fires
    this.fireT -= dt; let near = [];
    for (const f of FIRES) { const d = hyp(f.x - px, f.z - pz); if (d > 90) continue; near.push([d, f]); if (d < 65 && Math.random() < dt * 9 * f.s) { if (f.burn) this.sparks.emit(f.x + rand(-0.4, 0.4) * f.s, f.y, f.z + rand(-0.4, 0.4) * f.s, rand(-0.3, 0.3), rand(1.4, 2.6), rand(-0.3, 0.3), rand(0.5, 0.9), 0.55 * f.s, 0.1, 1, rand(0.4, 0.65), 0.15, 0.9, -1.2, 0.5); this.smoke.emit(f.x + rand(-0.4, 0.4), f.y + 0.2, f.z + rand(-0.4, 0.4), 0.5 + rand(-0.2, 0.3), rand(1.0, 1.9), rand(-0.3, 0.3), rand(3, 5.5), 0.7 * f.s, 4.2 * f.s, 0.17, 0.16, 0.15, f.burn ? 0.55 : 0.28, -0.1, 0.25); } }
    near.sort((a, b) => a[0] - b[0]); this.firePool.forEach((l, i) => { const f = near[i] && near[i][0] < 30 && near[i][1].burn ? near[i][1] : null; if (f) { l.position.set(f.x, f.y + 0.5, f.z); l.intensity = (6 + Math.sin(G.t * 23 + i) * 2 + Math.random()) * f.s; } else l.intensity = 0; });
    this.sparks.update(dt); this.smoke.update(dt);
  }
  clear() { this.sparks.life.fill(0); this.smoke.life.fill(0); this.tr.forEach((t) => { t.on = false; t.m.visible = false; }); this.dec.forEach((m) => { m.visible = false; }); }
}
