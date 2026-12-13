/* =====================================================================================
   MIXAMO SKINNED CHARACTERS
   - 'ely'  : the player's soldier (one skinned mesh, Mixamo "Ely")
   - 'remy' : every enemy (Mixamo "Remy"), re-tinted + accessories so no two look alike
   Animation = real Mixamo clips (idle / walk / run / back / strafe / jump / hit / throw ...) blended on one
   shared stride phase, plus direction-based limb aiming for the poses that have no clip (crouch, slide, prone,
   roll, death). Two-hand gun IK is the same solver the old puppet used (Puppet.prototype.gunPose).
   Same public API as Puppet, so the player body, the bots and the lobby do not care which one they hold.
   ===================================================================================== */
const SKIN = { acc: { hy: 0.085, hz: 0.02, hs: 0.93, cy: -0.13, cz: -0.02, cs: 1.0 }, ok: false, d: {}, bin: {}, tex: {}, clips: {}, geo: {}, arm: {}, H: { ely: 1.79, remy: 1.87 } };
const SKIN_BASE = './assets/skin/';
const SKIN_CLIPS = ['idle', 'walk', 'run', 'walkb', 'runb', 'strafeL', 'strafeR', 'jump', 'hit', 'throw', 'standup'];
const ARM_RX = /^(Left|Right)(Arm|ForeArm|Hand.*)$/, UP_RX = /^(Spine.*|Neck|Head|(Left|Right)(Shoulder|Arm|ForeArm|Hand.*))$/;

async function loadSkins(onProg) {
  try {
    const jf = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.json(); });
    const bf = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); });
    const tl = new THREE.TextureLoader(), lt = (u) => new Promise((res) => tl.load(u, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, () => res(null)));
    const jobs = [];
    for (const k of ['ely', 'remy']) {
      jobs.push(Promise.all([jf(SKIN_BASE + k + '.json'), bf(SKIN_BASE + k + '.bin')]).then(async ([d, b]) => {
        SKIN.d[k] = d; SKIN.bin[k] = b; SKIN.tex[k] = {}; SKIN.geo[k] = []; SKIN.arm[k] = [];
        const bi = {}; d.bones.forEach((bn, i) => { bi[bn.n] = i; }); d.ix = bi; d.up = []; d.armB = new Uint8Array(d.bones.length);
        d.bones.forEach((bn, i) => { if (UP_RX.test(bn.n)) d.up.push(i); if (ARM_RX.test(bn.n)) d.armB[i] = 1; });
        for (const m of d.meshes) {
          if (m.tex) SKIN.tex[k][m.name] = await lt(SKIN_BASE + (k === 'remy' ? 'remy_' : '') + m.tex);
          const g = new THREE.BufferGeometry(), n = m.n, sw8 = new Uint8Array(b, m.sw, n * 4), si8 = new Uint8Array(b, m.si, n * 4), swf = new Float32Array(n * 4), si16 = new Uint16Array(n * 4);
          for (let q = 0; q < n * 4; q++) { swf[q] = sw8[q] / 255; si16[q] = si8[q]; }
          g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, m.pos, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b, m.nrm, n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b, m.uv, n * 2), 2));
          g.setAttribute('skinIndex', new THREE.BufferAttribute(si16, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(swf, 4));
          const idx = new Uint16Array(b, m.idx, m.ni); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
          // arms-only index (first-person view): triangles whose three corners are mostly driven by arm / hand bones
          const keep = []; for (let t = 0; t < m.ni; t += 3) { let ok = true; for (let c = 0; c < 3 && ok; c++) { const v = idx[t + c]; let bw = 0, bb = 0; for (let q = 0; q < 4; q++) if (swf[v * 4 + q] > bw) { bw = swf[v * 4 + q]; bb = si16[v * 4 + q]; } if (!d.armB[bb]) ok = false; } if (ok) keep.push(idx[t], idx[t + 1], idx[t + 2]); }
          const ga = new THREE.BufferGeometry(); for (const nm in g.attributes) ga.setAttribute(nm, g.attributes[nm]); ga.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1)); ga.boundingSphere = g.boundingSphere;
          SKIN.geo[k].push(g); SKIN.arm[k].push(ga);
        }
      }));
    }
    jobs.push(...SKIN_CLIPS.map((n) => jf(SKIN_BASE + 'clips/' + n + '.json').then((c) => { SKIN.clips[n] = c; })));
    await Promise.all(jobs); onProg && onProg(1);
    for (const n of SKIN_CLIPS) { const c = SKIN.clips[n]; c.hy = c.pos.Hips ? Float32Array.from({ length: c.n }, (_, i) => c.pos.Hips[i * 3 + 1]) : null; c.tr = {}; }
    SKIN.ok = true;
  } catch (e) { console.warn('Mixamo characters not loaded, using the built-in puppets', e); SKIN.ok = false; }
}
function clipTracks(c, model) { // bone-index lists per model (clips are keyed by bone name)
  let t = c.tr[model]; if (t) return t; const ix = SKIN.d[model].ix; t = { bi: [], arr: [] };
  for (const bn in c.rot) { const i = ix[bn]; if (i != null) { t.bi.push(i); t.arr.push(c.rot[bn]); } } return (c.tr[model] = t);
}
/* a character for any combatant: model 'ely' (player) or 'remy' (enemies); falls back to the old puppet */
function makePuppet(look, opt = {}) {
  if (SKIN.ok && opt.model !== 'puppet') { try { return new SkinPuppet(look, opt); } catch (e) { console.error(e); } }
  return new Puppet(look, opt);
}

const _sv1 = new THREE.Vector3(), _sv2 = new THREE.Vector3(), _sq1 = new THREE.Quaternion(), _sq2 = new THREE.Quaternion(), _sq3 = new THREE.Quaternion(), _sAx = new THREE.Vector3(1, 0, 0);
const HEAD_COVER = { helmet: 1, tactical: 1, boonie: 1, balaclava: 1, hood: 1, beanie: 1, cap: 1 };
class SkinPuppet {
  constructor(look, opt = {}) {
    const L = this.look = Object.assign({}, DEFAULT_LOOK, look || {}), O = this.opt = Object.assign({ bulk: 1, scale: 1, model: 'remy' }, opt), M = this.model = O.model, D = this.D = SKIN.d[M], nb = this.nb = D.bones.length;
    this.sc = (O.height || 1.78) / SKIN.H[M] * O.scale; this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.inner = new THREE.Group(); this.inner.rotation.y = PI; this.inner.scale.set(O.bulk, 1, O.bulk);
    this.root.add(this.pivot); this.pivot.add(this.inner); this.root.scale.setScalar(this.sc);
    // skeleton
    this.bones = D.bones.map((b) => { const o = new THREE.Bone(); o.name = b.n; o.position.set(b.t[0], b.t[1], b.t[2]); o.quaternion.set(b.q[0], b.q[1], b.q[2], b.q[3]); return o; });
    D.bones.forEach((b, i) => { if (b.p >= 0) this.bones[b.p].add(this.bones[i]); else this.inner.add(this.bones[i]); });
    this.inner.updateMatrixWorld(true); this.skel = new THREE.Skeleton(this.bones, D.inv.map((a) => new THREE.Matrix4().fromArray(a)));
    const B = (n) => this.bones[D.ix[n]], j = this.j = { hips: B('Hips'), spine: B('Spine'), chest: B('Spine1'), neck: B('Neck'), head: B('Head') };
    for (const [s, n] of [['L', 'Left'], ['R', 'Right']]) { j['ua' + s] = B(n + 'Arm'); j['fa' + s] = B(n + 'ForeArm'); j['h' + s] = B(n + 'Hand'); j['th' + s] = B(n + 'UpLeg'); j['sh' + s] = B(n + 'Leg'); j['ft' + s] = B(n + 'Foot'); j['to' + s] = B(n + 'ToeBase'); }
    this.bindQ = D.bones.map((b) => new THREE.Quaternion(b.q[0], b.q[1], b.q[2], b.q[3])); this.hipBase = D.bones[D.ix.Hips].t.slice(); this.ky = this.hipBase[1] / 0.94;
    this.gunDy = M === 'ely' ? 0.12 : 0.1; this.acc = new Float32Array(nb * 4); this.wsum = new Float32Array(nb);
    // meshes + materials (shared geometry, per-character material so enemies can be tinted)
    this.meshes = []; this.mats = [];
    D.meshes.forEach((m, mi) => {
      const mat = this.makeMat(m.name); if (!mat) { this.meshes.push(null); return; }
      const sm = new THREE.SkinnedMesh(SKIN.geo[M][mi], mat); sm.frustumCulled = false; sm.castShadow = true; sm.name = m.name; this.inner.add(sm); sm.bind(this.skel, new THREE.Matrix4()); this.meshes.push(sm); this.mats.push(mat);
    });
    this.parts = {}; this.addAccessories();
    this.S = { sp: 0, fw: 0, rt: 0, cr: 0, pr: 0, sl: 0, air: 0, vy: 0, spr: 0, ads: 0, turn: 0, clm: 0, fire: 0, hit: 0, land: 0, hitDir: 1, rel: 0, pitch: 0 };
    this.inp = { sp: 0, fw: 0, rt: 0, crouch: false, prone: false, slide: false, air: false, vy: 0, sprint: false, ads: 0, turn: 0, climb: false, pitch: 0, armed: true, aim: 0 };
    this.cyc = Math.random(); this.t = Math.random() * 10; this.act = null; this.dead = false; this.rollQ = new THREE.Quaternion(); this.cur = null; this.fpMode = false; this.ikOff = false; this.rel = 0; this.hurtT = 0;
    this.update(0.001);
  }
  makeMat(name) {
    const L = this.look, M = this.model, tex = SKIN.tex[M][name], o = { roughness: 0.82, metalness: 0.0 }; if (tex) o.map = tex;
    if (M === 'ely') return new THREE.MeshStandardMaterial(o);
    const c = new THREE.Color(0xffffff);
    if (name === 'Tops') c.set(L.shirt || L.pants).multiplyScalar(1.7); else if (name === 'Bottoms') c.set(L.pants).multiplyScalar(1.7); else if (name === 'Shoes') c.set(L.boots || '#222222').multiplyScalar(1.7);
    else if (name === 'Body') { const mn = SKIN.d.remy.meanSkin || [0.62, 0.45, 0.36], m0 = new THREE.Color().setRGB(mn[0], mn[1], mn[2], THREE.SRGBColorSpace), sk = new THREE.Color(L.skin); c.setRGB(clamp(sk.r / m0.r, 0.3, 2.2), clamp(sk.g / m0.g, 0.3, 2.2), clamp(sk.b / m0.b, 0.3, 2.2)); }
    else if (name === 'Eyelashes') c.set(0x080605);
    else if (name === 'Hair') { if (L.hair === 'none' || HEAD_COVER[L.hat]) return null; c.set(L.hairC).multiplyScalar(1.9); o.alphaTest = 0.4; o.side = THREE.DoubleSide; }
    o.color = c; return new THREE.MeshStandardMaterial(o);
  }
  addAccessories() { // helmets, masks, plate carrier, pack: the same builders the old puppets used, hung on the real bones
    if (this.model === 'ely') return; const L = this.look, O = Object.assign({}, this.opt, { accOnly: true, shirt: L.shirt, pants: L.pants }), mat = puppetMat();
    const mk = (geo, bone, x, y, z, s) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true; m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = PI; bone.add(m); return m; }; // bones live in the model's own frame (it faces +Z); the part builders face -Z
    const A = SKIN.acc; this.parts.head = mk(buildHead(L, O), this.j.head, 0, A.hy, A.hz, A.hs); this.parts.chest = mk(buildChest(L, O), this.j.chest, 0, A.cy, A.cz, A.cs);
    if (this.opt.shield) this.buildShield(this.opt.shield);
  }
  buildShield(col) {
    const pb = new PB(); pb.B(col, 0, 0.0, 0, 0.56, 0.92, 0.045); pb.B('#8fb8d8', 0, 0.2, -0.026, 0.4, 0.22, 0.012); pb.B(shade(col, 0.6), 0, -0.1, -0.03, 0.5, 0.05, 0.02); pb.B(shade(col, 0.6), 0, 0.0, 0.03, 0.05, 0.6, 0.03);
    const m = new THREE.Mesh(pb.build(), puppetMat()); m.frustumCulled = false; m.castShadow = true; m.position.set(0.28, -0.12, 0.3); m.rotation.y = PI + 0.18; this.j.chest.add(m); this.parts.shield = m;
  }
  handBone(side = 'r') { return side === 'r' ? this.j.hR : this.j.hL; }
  headBone() { return this.j.head; }
  setVisible(v) { this.root.visible = v; }
  fpAnchor(v) { this.j.head.getWorldPosition(v); v.y += 0.09; return v; }
  /* first person: only the arms are drawn */
  setFP(on) {
    this.fpMode = on; this.meshes.forEach((sm, i) => { if (!sm) return; sm.geometry = on ? SKIN.arm[this.model][i] : SKIN.geo[this.model][i]; });
    for (const n of ['head', 'chest', 'shield']) if (this.parts[n]) this.parts[n].visible = !on;
  }
  fire() { this.S.fire = 1; }
  hit(dir = 1) { this.S.hit = 1; this.S.hitDir = dir; }
  land(k = 1) { this.S.land = Math.max(this.S.land, clamp(k, 0, 1)); }
  reset() { this.act = null; this.dead = false; this.pivot.rotation.set(0, 0, 0); this.pivot.position.set(0, 0, 0); this.root.visible = true; this.rollQ.identity(); const S = this.S; S.hit = S.fire = S.land = S.cr = S.pr = S.sl = S.air = 0; this.ikOff = false; }
  doAct(name, dur, o = {}) { this.act = Object.assign({ name, t: 0, dur }, o); }
  die(variant = 0) { this.dead = true; this.act = { name: 'death', t: 0, dur: 0.95, v: variant, side: Math.random() < 0.5 ? -1 : 1 }; }
  play(name, o) { if (name === 'Death') this.die(o && o.variant != null ? o.variant : (Math.random() * 4) | 0); }
  once() { return Promise.resolve(); } cancelOnce() {} _dropLayers() {}
  dispose() { for (const m of this.mats) m.dispose(); }

  /* ---- pose sampling ---- */
  _add(c, f, w, loop) { // accumulate one clip (frame f, weight w) into the blend buffer
    if (w < 0.002) return; const t = clipTracks(c, this.model), n = c.n, acc = this.acc, ws = this.wsum;
    let f0, f1, a; if (loop) { f = ((f % n) + n) % n; f0 = Math.floor(f); f1 = (f0 + 1) % n; a = f - f0; } else { f = clamp(f, 0, n - 1); f0 = Math.floor(f); f1 = Math.min(n - 1, f0 + 1); a = f - f0; }
    for (let k = 0; k < t.bi.length; k++) {
      const b = t.bi[k], r = t.arr[k], i0 = f0 * 4, i1 = f1 * 4; let x = r[i0] + (r[i1] - r[i0]) * a, y = r[i0 + 1] + (r[i1 + 1] - r[i0 + 1]) * a, z = r[i0 + 2] + (r[i1 + 2] - r[i0 + 2]) * a, ww = r[i0 + 3] + (r[i1 + 3] - r[i0 + 3]) * a;
      if (r[i0] * r[i1] + r[i0 + 1] * r[i1 + 1] + r[i0 + 2] * r[i1 + 2] + r[i0 + 3] * r[i1 + 3] < 0) { x = r[i0] - (r[i1] + r[i0]) * a; y = r[i0 + 1] - (r[i1 + 1] + r[i0 + 1]) * a; z = r[i0 + 2] - (r[i1 + 2] + r[i0 + 2]) * a; ww = r[i0 + 3] - (r[i1 + 3] + r[i0 + 3]) * a; }
      const l = 1 / (Math.hypot(x, y, z, ww) || 1), o = b * 4; x *= l; y *= l; z *= l; ww *= l;
      if (ws[b] > 0 && acc[o] * x + acc[o + 1] * y + acc[o + 2] * z + acc[o + 3] * ww < 0) { x = -x; y = -y; z = -z; ww = -ww; }
      acc[o] += x * w; acc[o + 1] += y * w; acc[o + 2] += z * w; acc[o + 3] += ww * w; ws[b] += w;
    }
  }
  _hipY(c, f, loop) { if (!c.hy) return this.hipBase[1]; const n = c.n; f = loop ? ((f % n) + n) % n : clamp(f, 0, n - 1); const f0 = Math.floor(f), f1 = loop ? (f0 + 1) % n : Math.min(n - 1, f0 + 1); return (c.hy[f0] + (c.hy[f1] - c.hy[f0]) * (f - f0)) * this.ky; }
  _layer(c, f, w, bones) { // overlay a clip on part of the body (hit flinch, grenade toss)
    if (w < 0.01) return; const t = clipTracks(c, this.model), n = c.n; f = clamp(f, 0, n - 1); const f0 = Math.floor(f), f1 = Math.min(n - 1, f0 + 1), a = f - f0;
    for (let k = 0; k < t.bi.length; k++) { const b = t.bi[k]; if (!bones.has(b)) continue; const r = t.arr[k]; _sq1.set(r[f0 * 4], r[f0 * 4 + 1], r[f0 * 4 + 2], r[f0 * 4 + 3]); _sq2.set(r[f1 * 4], r[f1 * 4 + 1], r[f1 * 4 + 2], r[f1 * 4 + 3]); _sq1.slerp(_sq2, a); this.bones[b].quaternion.slerp(_sq1, w); }
  }
  /* rotate a bone so its child points along a direction given in the character's own frame (forward = -Z); w = blend weight */
  _aim(bone, child, x, y, z, w) {
    if (w < 0.01) return; bone.getWorldPosition(_sv1); child.getWorldPosition(_sv2); _sv2.sub(_sv1).normalize(); this.pivot.getWorldQuaternion(_sq3); _sv1.set(x, y, z).normalize().applyQuaternion(_sq3);
    const q0 = bone.quaternion.clone(); rotBone(bone, _sv2, _sv1); if (w < 0.999) { _sq1.copy(bone.quaternion); bone.quaternion.copy(q0).slerp(_sq1, w); bone.updateMatrixWorld(true); }
  }
  _tilt(bone, ang) { // rotate about the character's lateral axis (+ = lean back / look up)
    if (Math.abs(ang) < 1e-4) return; this.pivot.getWorldQuaternion(_sq3); _sv1.copy(_sAx).applyQuaternion(_sq3); _sq1.setFromAxisAngle(_sv1, ang); bone.getWorldQuaternion(_sq2); _sq2.premultiply(_sq1); bone.parent.getWorldQuaternion(_sq3).invert(); bone.quaternion.copy(_sq3.multiply(_sq2)); bone.updateMatrixWorld(true);
  }

  update(dt) {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.05); const S = this.S, I = this.inp, j = this.j, t = (this.t += dt), C = SKIN.clips; this.acc.fill(0); this.wsum.fill(0);
    const sm = (k, v, r) => { S[k] += (v - S[k]) * (1 - Math.exp(-r * dt)); };
    sm('sp', I.sp, 12); sm('fw', I.fw, 10); sm('rt', I.rt, 10); sm('cr', I.crouch ? 1 : 0, 12); sm('pr', I.prone ? 1 : 0, 8); sm('sl', I.slide ? 1 : 0, 18); sm('air', I.air ? 1 : 0, 15); sm('vy', clamp(I.vy / 7, -1, 1), 10);
    sm('spr', I.sprint ? 1 : 0, 9); sm('ads', I.ads, 12); sm('turn', clamp(I.turn, -1, 1), 8); sm('clm', I.climb ? 1 : 0, 12); sm('pitch', I.pitch, 14);
    S.fire = Math.max(0, S.fire - dt * 9); S.hit = Math.max(0, S.hit - dt * 5); S.land = Math.max(0, S.land - dt * 4.5);
    const { cr, pr, sl, air, spr, clm } = S, ground = 1 - air, sp = S.sp;
    this.cyc = (this.cyc + dt * (sp > 0.25 ? Math.min(3.4, 0.5 + 0.32 * sp) : 0)) % 1;
    // ---- locomotion blend: idle <-> 4-way walk/run on one stride phase
    const mv = smooth01(0.15, 1.3, sp) * ground * (1 - 0.35 * pr), run = smooth01(2.6, 5.4, sp), inv = sp > 0.3 ? 1 / sp : 0, u = S.fw * inv, v = S.rt * inv;
    let wf = Math.max(0, u), wb = Math.max(0, -u), wr = Math.max(0, v), wl = Math.max(0, -v); wf *= wf; wb *= wb; wr *= wr; wl *= wl; let ws = wf + wb + wr + wl; if (ws < 1e-4) { wf = 1; ws = 1; } wf /= ws; wb /= ws; wr /= ws; wl /= ws;
    const frame = (c) => this.cyc * c.n, wIdle = (1 - mv) * ground; let hy = 0;
    const put = (c, w, f, loop) => { if (w < 0.002) return; this._add(c, f, w, loop); hy += this._hipY(c, f, loop) * w; };
    put(C.idle, wIdle, (t * 30) % C.idle.n, true);
    put(C.walk, mv * wf * (1 - run), frame(C.walk), true); put(C.run, mv * wf * run, frame(C.run), true);
    put(C.walkb, mv * wb * (1 - run), frame(C.walkb), true); put(C.runb, mv * wb * run, frame(C.runb), true);
    put(C.strafeR, mv * wr, frame(C.strafeR), true); put(C.strafeL, mv * wl, frame(C.strafeL), true);
    put(C.jump, air, clamp(0.5 - S.vy * 0.42, 0.04, 0.96) * (C.jump.n - 1), false);
    // missing tracks (fingers etc.) fall back to the bind pose
    const W = wIdle + mv + air || 1, acc = this.acc, wsum = this.wsum;
    for (let i = 0; i < this.nb; i++) { const o = i * 4, q = this.bindQ[i], rest = W - wsum[i]; let x = acc[o], y = acc[o + 1], z = acc[o + 2], w = acc[o + 3]; if (rest > 0.001) { const sg = (x * q.x + y * q.y + z * q.z + w * q.w) < 0 ? -1 : 1; x += q.x * rest * sg; y += q.y * rest * sg; z += q.z * rest * sg; w += q.w * rest * sg; } const l = 1 / (Math.hypot(x, y, z, w) || 1); this.bones[i].quaternion.set(x * l, y * l, z * l, w * l); }
    hy = hy / W;
    // ---- whole-body offsets
    const hipDrop = 0.36 * cr + 0.4 * sl + 0.2 * S.land + 0.12 * clm;
    j.hips.position.set(this.hipBase[0], hy - hipDrop * this.ky + (air > 0.5 ? 0 : 0), this.hipBase[2]);
    const pv = this.pivot; pv.rotation.set(-1.5 * pr + 0.75 * sl, 0, 0.05 * S.turn * clamp(sp / 6, 0, 1)); pv.position.set(0, 0.17 * pr - 0.07 * sl, 0.07 * cr); this.rollQ.identity();
    // ---- upper-body layers: hit flinch, grenade toss
    const A = this.act; if (A) A.t += dt; const upper = this.upperSet || (this.upperSet = new Set(this.D.up));
    if (S.hit > 0.02) this._layer(C.hit, (1 - S.hit) * (C.hit.n - 1), Math.min(1, S.hit * 1.4) * 0.85, upper);
    if (A && A.name === 'throw') { const n = clamp(A.t / A.dur, 0, 1); this._layer(C.throw, n * (C.throw.n - 1), Math.sin(clamp(n * 1.3, 0, 1) * PI * 0.5) * (n > 0.92 ? (1 - n) / 0.08 : 1), upper); A.noIKR = true; if (n >= 1) this.act = null; }
    // ---- poses with no clip: aim limbs by direction
    this.root.updateMatrixWorld(true);
    const flex = (R, th, sh, w, toe = -0.25) => { // thigh forward by th, knee bend sh (Puppet convention), foot flat
      const T = R ? j.thR : j.thL, K = R ? j.shR : j.shL, F = R ? j.ftR : j.ftL, TO = R ? j.toR : j.toL, a = th, b = th + sh;
      this._aim(T, K, 0, -Math.cos(a), -Math.sin(a), w); this._aim(K, F, 0, -Math.cos(b), -Math.sin(b), w); this._aim(F, TO, 0, toe, -0.97, w);
    };
    if (cr > 0.02) for (const R of [0, 1]) flex(R, 1.15, -1.7, cr * (1 - sl));
    if (sl > 0.02) { flex(1, 1.35, -0.1, sl); flex(0, 0.7, -1.9, sl); }
    if (S.land > 0.02) for (const R of [0, 1]) flex(R, 0.7, -1.1, Math.min(1, S.land) * 0.8 * (1 - cr));
    if (A && A.name === 'roll') this.applyRoll(A, flex);
    else if (A && A.name === 'dive') { const n = clamp(A.t / A.dur, 0, 1), k = Math.min(1, n * 2.5); pv.rotation.x = -1.25 * k; pv.position.y = 0.35 * k * (1 - n * 0.6); flex(0, -0.25 * k, 0, k); flex(1, -0.25 * k, 0, k); if (n >= 1) this.act = null; }
    else if (A && A.name === 'death') this.deathPose(A, flex);
    // ---- aim / recoil / sprint lean on the spine and head
    this._tilt(j.spine, -0.2 * spr * (1 - cr) + 0.1 * S.fire + 0.08 * S.pitch - 0.1 * S.land); this._tilt(j.chest, 0.06 * S.fire + 0.1 * S.pitch); this._tilt(j.head, clamp(S.pitch, -0.9, 0.9) * 0.4 + 0.45 * pr - 0.1 * spr);
    if (this.parts.shield) this.parts.shield.visible = !this.fpMode && !this.dead;
    this.root.updateMatrixWorld(true);
  }
  applyRoll(a, flex) {
    const pv = this.pivot, j = this.j, n = clamp(a.t / a.dur, 0, 1), e = smoothE(n), tuck = Math.sin(clamp(n * 1.15, 0, 1) * PI) ** 0.6, side = a.side || 0, ang = e * PI * 2 * (a.sgn || 1);
    if (side) pv.rotation.set(0, 0, ang * -side); else pv.rotation.set(-ang * (a.back ? -1 : 1), 0, 0);
    pv.position.y = 0.5 * tuck; j.hips.position.y -= 0.5 * tuck * this.ky * 0.5; flex(0, 1.9, -2.3, tuck); flex(1, 1.9, -2.3, tuck);
    for (const R of [0, 1]) { this._aim(R ? j.uaR : j.uaL, R ? j.faR : j.faL, (R ? 1 : -1) * 0.2, -0.3, -0.95, tuck); this._aim(R ? j.faR : j.faL, R ? j.hR : j.hL, (R ? 1 : -1) * 0.1, 0.2, -0.97, tuck); }
    this._tilt(j.spine, 0.9 * tuck); this.rollQ.setFromEuler(pv.rotation); this.ikOff = tuck > 0.55; if (n >= 1) { this.act = null; pv.rotation.set(0, 0, 0); this.ikOff = false; }
  }
  deathPose(a, flex) {
    const j = this.j, pv = this.pivot, sd = a.side, v = a.v, n = clamp(a.t / a.dur, 0, 1), e = smoothE(n); this.ikOff = true; const hop = Math.sin(clamp(n * 1.6, 0, 1) * PI) * 0.12;
    const arm = (R, x, y, z, w) => { const U = R ? j.uaR : j.uaL, F = R ? j.faR : j.faL, H = R ? j.hR : j.hL; this._aim(U, F, x * (R ? 1 : -1), y, z, w); this._aim(F, H, x * (R ? 1 : -1), y + 0.1, z - 0.2, w); };
    const drop = (k) => { j.hips.position.y -= this.ky * k; };
    if (v === 0) { pv.rotation.set(1.5 * e, 0, 0.15 * sd * e); pv.position.y = 0.17 * e + hop; drop(0.05 * e); flex(1, 0.3, -0.3, e); flex(0, 0.1, -0.5, e); arm(1, 0.95, -0.2, -0.1, e); arm(0, 0.9, -0.4, -0.1, e); this._tilt(j.head, -0.35 * e); }
    else if (v === 1) { pv.rotation.set(-1.5 * e, 0, 0.1 * sd * e); pv.position.y = 0.17 * e + hop; flex(1, -0.1, -0.6, e); flex(0, -0.2, -0.2, e); arm(1, 0.9, -0.35, -0.25, e); arm(0, 0.6, 0.2, -0.8, e); this._tilt(j.head, 0.5 * e); }
    else if (v === 2) { pv.rotation.set(0, 0, 1.5 * sd * e); pv.position.y = 0.17 * e + hop; drop(0.1 * e); flex(1, 1.0, -1.4, e); flex(0, 0.6, -1.0, e); arm(1, 0.5, -0.8, -0.3, e); arm(0, 0.4, 0.2, -0.9, e); }
    else { const k1 = clamp(n / 0.45, 0, 1), k2 = clamp((n - 0.4) / 0.6, 0, 1), e2 = smoothE(k2); drop(0.33 * smoothE(k1)); flex(1, 1.15, -1.7, smoothE(k1)); flex(0, 1.15, -1.7, smoothE(k1)); pv.rotation.set(-1.5 * e2, 0, 0); pv.position.y = 0.17 * e2 + 0.07 * smoothE(k1) * (1 - e2); arm(1, 0.3, -0.8, -0.6, smoothE(k1)); arm(0, 0.3, -0.8, -0.6, smoothE(k1)); this._tilt(j.head, 0.4 * e2); }
  }
}
const smooth01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
SkinPuppet.prototype.gunPose = Puppet.prototype.gunPose;
