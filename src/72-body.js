/* ============ CHARACTER POSES, TWO-HAND IK, FIRST/THIRD-PERSON BODY ============ */
const _A = V3(), _B = V3(), _C = V3(), _B2 = V3(), _T = V3(), _d1 = V3(), _d2 = V3(), _ax = V3(), _pole = V3(), _h = V3(), _gp = V3();
const _wq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _dq = new THREE.Quaternion();
function rotBone(bone, from, to) { _dq.setFromUnitVectors(from, to); bone.getWorldQuaternion(_wq); _wq.premultiply(_dq); bone.parent.getWorldQuaternion(_pq); _pq.invert(); bone.quaternion.copy(_pq.multiply(_wq)); bone.updateMatrixWorld(true); }
/* two-bone IK: wrist -> target, elbow toward pole. arm = {u, l, w} bones */
function solveArm(arm, target, pole, w = 1) {
  if (!arm || w < 0.01) return; const { u, l, w: wr } = arm; u.updateWorldMatrix(true, true);
  u.getWorldPosition(_A); l.getWorldPosition(_B); wr.getWorldPosition(_C); const L1 = _A.distanceTo(_B), L2 = _B.distanceTo(_C); if (L1 < 1e-4 || L2 < 1e-4) return;
  const qu = u.quaternion.clone(), ql = l.quaternion.clone();
  _T.copy(target).sub(_A); const D0 = _T.length() || 1e-4, D = clamp(D0, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3); _ax.copy(_T).divideScalar(D0);
  const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - x * x));
  _pole.copy(pole).addScaledVector(_ax, -pole.dot(_ax)); if (_pole.lengthSq() < 1e-6) _pole.set(0, -1, 0); _pole.normalize();
  _B2.copy(_A).addScaledVector(_ax, x).addScaledVector(_pole, h);
  _d1.copy(_B).sub(_A).normalize(); _d2.copy(_B2).sub(_A).normalize(); rotBone(u, _d1, _d2);
  l.getWorldPosition(_B); wr.getWorldPosition(_C); _d1.copy(_C).sub(_B).normalize(); _d2.copy(_A).addScaledVector(_ax, D).sub(_B).normalize(); rotBone(l, _d1, _d2);
  if (w < 0.999) { const nu = u.quaternion.clone(), nl = l.quaternion.clone(); u.quaternion.copy(qu).slerp(nu, w); l.quaternion.copy(ql).slerp(nl, w); }
  u.updateMatrixWorld(true);
}
function armChain(hand) { const l = hand && hand.parent && hand.parent.isBone ? hand.parent : null, u = l && l.parent && l.parent.isBone ? l.parent : null; return u && l ? { u, l, w: hand } : null; }
/* choose the animation state for any character. speed in m/s */
function driveRig(rig, speed, o = {}) {
  const I = rig.inp; speed = Number.isFinite(speed) ? speed : 0;
  I.sp = speed; I.fw = o.fwd != null ? o.fwd : speed; I.rt = o.rgt || 0; I.crouch = !!o.crouch; I.prone = !!o.prone; I.slide = !!o.slide; I.air = !!o.air; I.vy = o.vy || 0; I.sprint = !!o.sprint; I.ads = o.ads || 0; I.turn = o.turn || 0; I.climb = !!o.climb; I.pitch = o.pitch || 0; I.aim = o.aim ? 1 : 0;
}
/* gun held on the chest with both hands (two-bone IK), drawn smaller than the first-person model */
function holdGun(gun, rig, yaw, pitch, len, ikW = 1) { rig.gunPose(gun, yaw, pitch, len, ikW); }
function playerLook() { return lookOf(G.profile.look); }
/* The player's own character (first-person arms + third-person body) */
class Body {
  constructor() {
    this.rig = makePuppet(playerLook(), { height: 1.78, model: 'ely' }); this.root = this.rig.root; this.armR = { u: this.rig.j.uaR, l: this.rig.j.faR, w: this.rig.j.hR }; this.armL = { u: this.rig.j.uaL, l: this.rig.j.faL, w: this.rig.j.hL };
    this.mode = null; this.guns = []; this.speed = 0; this._lk = 0;
  }
  setMode(mode) {
    if (this.mode === mode) return; this.mode = mode; if (this.root.parent) this.root.parent.remove(this.root); (mode === 'fp' ? viewScene : G.scene).add(this.root);
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = mode === 'tp'; } }); this.rig.setFP(mode === 'fp'); this.root.rotation.set(0, 0, 0); this.rig.update(0.001);
  }
  setGuns(ids) { this.guns.forEach((g) => G.scene.remove(g)); this.guns = ids.map((id) => { const g = makeGun(id); g.visible = false; g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); G.scene.add(g); return g; }); }
  /* first person: the arms hang off the camera and reach the (animated) viewmodel gun */
  updateFP(dt, gun, w) {
    const r = this.rig, I = r.inp; I.sp = 0; I.fw = 0; I.rt = 0; I.crouch = I.prone = I.slide = I.air = I.sprint = false; r.update(dt);
    this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(1); this.root.updateMatrixWorld(true);
    (r.fpAnchor ? r.fpAnchor(_h) : r.j.head.getWorldPosition(_h)); this.root.position.set(0.0 - _h.x, -0.03 - _h.y, -0.12 - _h.z);
    this.root.updateMatrixWorld(true); gun.updateMatrix();
    const grip = V3(0.0, -0.03, 0.05).applyMatrix4(gun.matrix), fore = V3(0, -0.035, -w.len * 0.3).applyMatrix4(gun.matrix);
    solveArm(this.armR, grip, V3(0.6, -1, 0.3), 1); if (w.len > 0.3) solveArm(this.armL, fore, V3(-0.6, -1, 0.3), 1);
  }
  updateTP(dt, p, gunId) {
    const r = this.rig, sp = hyp(p.vx, p.vz); this.speed = damp(this.speed, sp, 12, dt); this.root.scale.setScalar(r.sc);
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    driveRig(r, this.speed, { fwd: -(p.vx * sy + p.vz * cy), rgt: p.vx * cy - p.vz * sy, crouch: p.crouched && !p.prone, prone: p.prone, slide: p.slideT > 0, air: !p.onGround && !p.mantle, vy: p.vy, sprint: p.sprinting, ads: p.ads, climb: !!p.mantle, pitch: p.pitch, aim: 1 });
    if (p.landKick > this._lk + 0.05) r.land(p.landKick); this._lk = p.landKick || 0;
    r.rel = p.reloadT > 0 ? clamp(1 - p.reloadT / Math.max(0.5, p.w.reload), 0, 1) : 0;
    r.update(dt); this.root.position.set(p.pos.x, p.pos.y, p.pos.z); this.root.rotation.set(0, p.yaw, 0); this.root.updateMatrixWorld(true);
    this.guns.forEach((g) => { g.visible = false; }); const g = this.guns[p.cur]; if (g) { g.visible = p.alive; holdGun(g, r, p.yaw, clamp(p.pitch + p.recoil, -0.9, 0.9), WEAPONS[gunId].len, 1); }
  }
}
