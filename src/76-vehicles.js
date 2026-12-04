/* ================================= VEHICLES ================================== */
/* Drivable cars (the two Turbo Rush GLBs). Parked cars are normal static colliders; when the
   player gets in, the collider is pulled out of the grid and the car is driven with arcade physics. */
const VEH_DEFS = [
  { id: 'kaze', file: 'bluecar', name: 'KAZE 74', len: 4.6, wid: 1.9, vmax: 30, acc: 13, paint: true },
  { id: 'apex', file: 'car2', name: 'APEX GT', len: 4.8, wid: 2.14, vmax: 33, acc: 14.5, paint: false },
];
const VEH_PAINTS = ['#2f6fb0', '#d62839', '#f7b32b', '#1fa97a', '#e8eaf0', '#2b2d42', '#ff7a18', '#6b7a3a', '#8a5a2a'];
const VEH_SPOTS = [];      // {x,z,yaw}
const YARD_HINTS = [];     // extra candidate spots pushed by set pieces
G.vehicles = [];

/* ----- collision grid helpers (a collider can be pulled out and re-inserted) ----- */
function _cells(b) { return [clamp(Math.floor((b.x0 + GOFF) / CELL), 0, GN - 1), clamp(Math.floor((b.x1 + GOFF) / CELL), 0, GN - 1), clamp(Math.floor((b.z0 + GOFF) / CELL), 0, GN - 1), clamp(Math.floor((b.z1 + GOFF) / CELL), 0, GN - 1)]; }
function gridRemove(b) { const [i0, i1, k0, k1] = _cells(b); for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) { const l = GRID[k * GN + i], j = l.indexOf(b); if (j >= 0) l.splice(j, 1); } }
function gridAdd(b) { const [i0, i1, k0, k1] = _cells(b); for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) GRID[k * GN + i].push(b); }

/* ----- spot picking (called at the end of buildCity) ----- */
function _vehFree(x, z, hx, hz) {
  if (Math.abs(x) > CFG.HALF - 7 || Math.abs(z) > CFG.HALF - 7) return false; let ok = true;
  forBoxes(x - hx, z - hz, x + hx, z + hz, (b) => { if (b.y1 < 0.25 || b.y0 > 2.2) return; if (b.x0 < x + hx && b.x1 > x - hx && b.z0 < z + hz && b.z1 > z - hz) { ok = false; return false; } });
  return ok;
}
function vehSpot(x, z, yaw, minGap = 22) {
  if (VEH_SPOTS.length >= 18) return false; const alongZ = Math.abs(Math.cos(yaw)) > 0.5, hx = (alongZ ? 1.15 : 2.5) + 0.45, hz = (alongZ ? 2.5 : 1.15) + 0.45;
  if (VEH_SPOTS.some((s) => Math.hypot(s.x - x, s.z - z) < minGap)) return false; if (!_vehFree(x, z, hx, hz)) return false;
  VEH_SPOTS.push({ x, z, yaw }); return true;
}
function placeVehicles() {
  VEH_SPOTS.length = 0; const c = [];
  for (const r of [-42, 42]) for (let t = -104; t <= 104; t += 6) for (const lane of [-4.6, 4.6, -7.8, 7.8]) {
    c.push([r + lane, t, lane < 0 ? 0 : Math.PI]);       // road running along z
    c.push([t, r + lane, lane < 0 ? Math.PI / 2 : -Math.PI / 2]);  // road running along x
  }
  for (const h of YARD_HINTS) vehSpot(h[0], h[1], h[2], 14);
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(RNG() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  for (const s of c) { if (VEH_SPOTS.length >= 16) break; vehSpot(s[0], s[1], s[2], 26); }
}

/* ----- visual ----- */
function makeVehVisual(def, paint) {
  const tilt = new THREE.Group(), root = new THREE.Group(); root.add(tilt); const src = G.assets.cars && G.assets.cars[def.file];
  const V = { root, tilt, wheels: [], tails: [], paints: [] };
  if (src) {
    const model = src.scene.clone(true);
    model.traverse((n) => {
      if (!n.isMesh) return; n.castShadow = true; n.receiveShadow = false; const m = n.material.clone(); n.material = m;
      if (m.name === 'paint' && def.paint) { m.color.set(paint); V.paints.push(m); } if (m.name === 'tail') V.tails.push(m);
      m.envMapIntensity = 0.9; if (def.file === 'car2' && m.map) { m.transparent = true; m.alphaTest = 0.02; m.depthWrite = true; m.side = THREE.FrontSide; }
    });
    V.wheels = ['FL', 'FR', 'RL', 'RR'].map((k) => { const w = model.getObjectByName('wheel_' + k); if (w) w.rotation.order = 'YXZ'; return w; }); tilt.add(model);
  } else {   // fallback box car
    const mt = new THREE.MeshStandardMaterial({ color: paint, roughness: 0.5, metalness: 0.4 }), a = new THREE.Mesh(new THREE.BoxGeometry(def.wid, 0.7, def.len), mt); a.position.y = 0.6; const b = new THREE.Mesh(new THREE.BoxGeometry(def.wid * 0.85, 0.55, def.len * 0.5), mt); b.position.set(0, 1.2, 0.2); tilt.add(a, b);
  }
  return V;
}

class Vehicle {
  constructor(def, spot, paint) {
    this.def = def; this.x = spot.x; this.z = spot.z; this.y = 0; this.yaw = spot.yaw; this.vx = 0; this.vz = 0; this.vy = 0; this.driver = null; this.wheel = 0; this.steer = 0; this.nitro = 100; this.hbT = 0; this.smokeT = 0; this.kmh = 0; this.brake = 0; this.acc = 0; this._fs = 0;
    this.inp = { thr: 0, str: 0, hb: false, boost: false }; this.vis = makeVehVisual(def, paint); this.root = this.vis.root; G.scene.add(this.root);
    this.col = addCollider(0, 0, 0, 0.1, 1.5, 0.1, { veh: this, car: true }); gridRemove(this.col); this.setSolid(true); this.sync();
  }
  extents() { const s = Math.abs(Math.sin(this.yaw)), c = Math.abs(Math.cos(this.yaw)); return [s * this.def.len / 2 + c * this.def.wid / 2, c * this.def.len / 2 + s * this.def.wid / 2]; }
  setSolid(on) {
    gridRemove(this.col); const b = this.col;
    if (on) { const [ex, ez] = this.extents(); b.x0 = this.x - ex; b.x1 = this.x + ex; b.z0 = this.z - ez; b.z1 = this.z + ez; b.y0 = this.y; b.y1 = this.y + 1.5; gridAdd(b); } else { b.y0 = 0; b.y1 = 0.05; }
  }
  sync() { this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw; }
  dispose() { gridRemove(this.col); this.col.y0 = -9; this.col.y1 = -8; G.scene.remove(this.root); }
  update(dt) {
    if (!this.driver) return; const d = this.def, I = this.inp; let fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let fs = this.vx * fx + this.vz * fz, ls = this.vx * rx + this.vz * rz; const fs0 = fs;
    this.hbT = Math.max(0, this.hbT - dt); const hb = I.hb || this.hbT > 0, boost = I.boost && this.nitro > 2 && fs > 2.5;
    this.nitro = clamp(this.nitro + (boost ? -32 : 8) * dt, 0, 100);
    const vmax = d.vmax * (boost ? 1.4 : 1), acc = d.acc * (boost ? 2 : 1); this.brake = 0;
    if (I.thr > 0.05) { if (fs < -0.6) { fs += 28 * dt * I.thr; this.brake = 1; } else fs += acc * I.thr * Math.max(0.1, 1 - fs / vmax) * dt; }
    else if (I.thr < -0.05) { if (fs > 0.6) { fs -= 30 * dt * -I.thr; this.brake = 1; } else fs = Math.max(-9, fs - 8 * -I.thr * dt); }
    else { const dr = 3.4 * dt; fs = Math.abs(fs) < dr ? 0 : fs - Math.sign(fs) * dr; fs *= Math.exp(-0.2 * dt); }
    if (boost && I.thr <= 0.05) fs += acc * 0.6 * dt;
    if (hb) { fs *= Math.exp(-1.7 * dt); this.brake = 1; }
    ls *= Math.exp(-(hb ? 1.3 : 7.5 - Math.min(3, Math.abs(fs) * 0.07)) * dt);
    const sp = Math.abs(fs), rate = (2.0 / (1 + sp / 15)) * clamp(sp / 4, 0, 1) * (hb ? 1.55 : 1); this.steer = damp(this.steer, I.str, 9, dt);
    this.yaw -= this.steer * rate * (fs < -0.3 ? -1 : 1) * dt; fx = -Math.sin(this.yaw); fz = -Math.cos(this.yaw); rx = Math.cos(this.yaw); rz = -Math.sin(this.yaw);
    this.vx = fx * fs + rx * ls; this.vz = fz * fs + rz * ls;
    // move + world collision with three circles along the car
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt, impact = 0;
    for (const off of [1.5, -1.5, 0]) {
      const cx = nx + fx * off, cz = nz + fz * off, r = resolveXZ(cx, cz, 0.95, this.y, 1.4);
      if (r.hit) { const px = r.x - cx, pz = r.z - cz; nx += px; nz += pz; const vn = this.vx * r.nx + this.vz * r.nz; if (vn < -0.8) { impact = Math.max(impact, -vn); this.vx -= 1.3 * vn * r.nx; this.vz -= 1.3 * vn * r.nz; } }
    }
    const lim = CFG.HALF - 2.2; nx = clamp(nx, -lim, lim); nz = clamp(nz, -lim, lim); this.x = nx; this.z = nz;
    if (impact > 3) { this.vx *= 0.8; this.vz *= 0.8; if (G.fx) G.fx.shake = Math.max(G.fx.shake || 0, Math.min(1.4, impact * 0.12)); if (impact > 6 && G.snd && G.snd.ctx) { try { G.snd._burst({ type: 'brown', freq: 140, q: 0.8, filt: 'lowpass', dur: 0.3, peak: 0.55 }); } catch { /* audio is optional */ } } if (impact > 11 && this.driver.hurt) this.driver.hurt(Math.min(40, (impact - 9) * 4), null, 'crash'); }
    // vertical
    const gy = groundAt(this.x, this.z, 1.0, this.y);
    if (this.y > gy + 0.03) { this.vy -= 24 * dt; this.y += this.vy * dt; if (this.y <= gy) { if (this.vy < -7 && G.fx) G.fx.shake = Math.max(G.fx.shake || 0, 0.8); this.y = gy; this.vy = 0; } } else { this.vy = 0; this.y = damp(this.y, gy, 18, dt); }
    // visuals
    const nfs = this.vx * fx + this.vz * fz; this.acc = damp(this.acc, (nfs - fs0) / Math.max(dt, 1e-3), 6, dt); this._fs = nfs; this.kmh = Math.abs(nfs) * 3.6; this.wheel += nfs * dt / 0.37;
    const V = this.vis, str = this.steer * 0.42; if (V.wheels[0]) V.wheels[0].rotation.y = -str; if (V.wheels[1]) V.wheels[1].rotation.y = -str; for (const w of V.wheels) if (w) w.rotation.x = this.wheel;
    V.tilt.rotation.set(clamp(-this.acc * 0.006, -0.06, 0.06) - clamp(this.vy * 0.01, -0.1, 0.1), 0, clamp(-this.steer * Math.min(sp, 30) * 0.0042 - ls * 0.012, -0.12, 0.12), 'YXZ');
    for (const t of V.tails) t.emissiveIntensity = this.brake ? 3.2 : 0.7;
    this.sync();
    // tyre smoke / dust
    this.smokeT -= dt; if (this.smokeT <= 0 && G.fx && G.fx.smoke && (Math.abs(ls) > 3.2 || (hb && sp > 6) || (boost && sp > 8) || (I.thr > 0.9 && sp < 6 && sp > 0.5))) {
      this.smokeT = 0.05; for (const sx of [-0.8, 0.8]) G.fx.smoke.emit(this.x - fx * 1.4 + rx * sx, this.y + 0.25, this.z - fz * 1.4 + rz * sx, rand(-0.4, 0.4), rand(0.4, 1), rand(-0.4, 0.4), rand(0.7, 1.2), 0.35, 1.7, 0.78, 0.7, 0.58, 0.32, -0.2, 2);
    }
    // run people over
    if (sp > 6.5) for (const b of G.bots) {
      if (!b.alive || G.t - (b._runT || -9) < 0.5) continue; const dx = b.x - this.x, dz = b.z - this.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
      const lf = dx * fx + dz * fz, lr = dx * rx + dz * rz; if (Math.abs(lf) < d.len / 2 + 0.3 && Math.abs(lr) < d.wid / 2 + 0.45 && Math.abs(b.y - this.y) < 1.5) {
        b._runT = G.t; const dm = sp * 9 + 20; b.damage(dm, this.driver, false); if (b.rig && b.rig.hit) b.rig.hit(1); this.vx *= 0.93; this.vz *= 0.93; if (G.fx) G.fx.shake = Math.max(G.fx.shake || 0, 0.7);
        if (G.snd && G.snd.ctx) { try { G.snd._burst({ type: 'brown', freq: 220, q: 1, filt: 'lowpass', dur: 0.18, peak: 0.45 }); } catch { /* optional */ } }
      }
    }
  }
}

function spawnVehicles() {
  disposeVehicles(); if (!G.assets.cars || !Object.keys(G.assets.cars).length) return;
  const paints = [...VEH_PAINTS].sort(() => Math.random() - 0.5);
  VEH_SPOTS.forEach((s, i) => { const def = VEH_DEFS[Math.random() < 0.55 ? 0 : 1]; G.vehicles.push(new Vehicle(def, s, paints[i % paints.length])); });
}
function disposeVehicles() { for (const v of G.vehicles) { if (v.driver) v.driver.veh = null; v.dispose(); } G.vehicles = []; vehHud._l = undefined; if (typeof document !== 'undefined') vehHud(null, null); if (G.snd && G.snd.engineSet) G.snd.engineSet(0, false, false); }
function nearestVehicle(p) {
  let best = null, bd = 3.6; for (const v of G.vehicles) { if (v.driver) continue; const d = Math.hypot(v.x - p.pos.x, v.z - p.pos.z); if (d < bd && Math.abs(v.y - p.pos.y) < 2) { bd = d; best = v; } } return best;
}

/* ----- HUD bits ----- */
const _vh = {};
function vehHud(label, v) {
  if (!v && vehHud._l === label) return; vehHud._l = v ? '#' : label;
  const g = (id) => _vh[id] || (_vh[id] = document.getElementById(id)); const btn = g('b-car'), pr = g('veh-prompt'), hud = g('veh-hud');
  if (btn) { btn.classList.toggle('on', !!label); btn.firstElementChild && (btn.firstElementChild.textContent = label || ''); }
  if (pr) { pr.classList.toggle('on', !!label && !TOUCH); pr.textContent = label ? (label === 'EXIT' ? 'E — EXIT CAR' : 'E — ENTER CAR') : ''; }
  document.body.classList.toggle('driving', !!v);
  if (hud) { hud.classList.toggle('on', !!v); if (v) { g('veh-spd').textContent = Math.round(v.kmh); g('veh-nit').style.width = v.nitro.toFixed(0) + '%'; g('veh-name').textContent = v.def.name; } }
}

/* ----- player side ----- */
Player.prototype.enterVeh = function (v) {
  this.veh = v; v.driver = this; v.setSolid(false); v.vx = v.vz = 0; this.prone = false; this.crouched = false; this.slideT = 0; this.sprinting = false; this.ads = 0; this.camYaw = v.yaw; this.lookOff = 0; this.lookPit = 0; IN.fire = false; IN.ads = false;
  if (G.hud && G.hud.adsReset) G.hud.adsReset(); this.vm.root.visible = false; if (this.body) { this.body.root.visible = false; this.body.guns.forEach((g) => { g.visible = false; }); }
  this.eye = 1.25; if (G.snd) G.snd.start(); vehHud('EXIT', v);
};
Player.prototype.exitVeh = function (force) {
  const v = this.veh; if (!v) return; this.veh = null; v.driver = null; v.inp.thr = v.inp.str = 0; v.inp.boost = v.inp.hb = false; v.vx *= 0.3; v.vz *= 0.3;
  const rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw), fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), side = v.def.wid / 2 + 0.9; let px = v.x, pz = v.z, found = false;
  for (const [a, b] of [[-side, 0], [side, 0], [0, -(v.def.len / 2 + 0.9)], [0, v.def.len / 2 + 0.9], [-side - 1, 0], [side + 1, 0]]) {
    const x = v.x + rx * a + fx * b, z = v.z + rz * a + fz * b, r = resolveXZ(x, z, CFG.RADIUS, v.y, CFG.HEIGHT); if (Math.hypot(r.x - x, r.z - z) < 0.05) { px = x; pz = z; found = true; break; }
  }
  if (!found) { px = v.x + rx * side; pz = v.z + rz * side; }
  v.setSolid(true); this.pos.set(px, groundAt(px, pz, CFG.RADIUS, v.y + 0.6), pz); this.vx = this.vz = this.vy = 0; this.onGround = true; this.yaw = v.yaw + (this.lookOff || 0); this.pitch = 0; this.eye = CFG.EYE;
  this.vm.root.visible = this.view === 'fp'; if (this.body) { this.body.setMode(this.view); } if (G.snd && G.snd.engineSet) G.snd.engineSet(0, false, false);
  vehHud(null, null); void force;
};
Player.prototype.updateDrive = function (dt) {
  const v = this.veh, I = v.inp, sens = G.settings.sens * (TOUCH ? 0.0038 : 0.0021);
  this.lookOff = (this.lookOff || 0) - IN.dx * sens; this.lookPit = clamp((this.lookPit || 0) - IN.dy * sens * (G.settings.invertY ? -1 : 1), -0.45, 0.6);
  if (IN.dx || IN.dy) this.lookIdle = 0; else this.lookIdle = (this.lookIdle || 0) + dt; IN.dx = IN.dy = 0;
  if (this.lookIdle > 1.1) { this.lookOff = damp(this.lookOff, 0, 3, dt); this.lookPit = damp(this.lookPit, 0, 3, dt); } this.lookOff = clamp(this.lookOff, -3.3, 3.3);
  this.invuln = Math.max(0, this.invuln - dt);
  I.thr = IN.mz; I.str = IN.mx; I.boost = IN.fire; if (IN.jump || IN.crouch) { v.hbT = 0.6; } IN.jump = IN.crouch = IN.prone = IN.dodge = IN.reload = IN.swap = IN.frag = IN.tac = IN.view = false;
  if (IN.use) { IN.use = false; if (Math.hypot(v.vx, v.vz) < 14) { this.exitVeh(); return; } }
  v.update(dt); this.pos.set(v.x, v.y, v.z); this.yaw = v.yaw; this.pitch = 0; this.vx = v.vx; this.vz = v.vz; this.onGround = true; this.vy = 0;
  const delay = this.perks.has('quickfix') ? 2.2 : 5; if (this.hp < this.maxHp && G.t - this.lastHurt > delay) this.hp = Math.min(this.maxHp, this.hp + (this.perks.has('quickfix') ? 42 : 24) * dt);
  if (G.snd && G.snd.engineSet) G.snd.engineSet(clamp(v.kmh / 125, 0, 1), I.boost && v.nitro > 2, true);
  vehHud('EXIT', v);
};
function driveCam(p, dt) {
  const v = p.veh, c = G.camera, sp = Math.hypot(v.vx, v.vz); p.camYaw = dampAngle(p.camYaw === undefined ? v.yaw : p.camYaw, v.yaw, 5.5, dt);
  const yaw = p.camYaw + (p.lookOff || 0), pit = 0.2 + (p.lookPit || 0) + Math.min(0.08, sp * 0.0022), back = 6.3 + sp * 0.045, tx = v.x, ty = v.y + 1.4, tz = v.z;
  const dx = Math.sin(yaw) * Math.cos(pit), dy = Math.sin(pit), dz = Math.cos(yaw) * Math.cos(pit), t = rayWorld(tx, ty, tz, dx, dy, dz, back), dist = t > 0 ? Math.max(1.6, t - 0.35) : back;
  const sh = (G.fx ? G.fx.shake : 0) * 0.05; c.position.set(tx + dx * dist + (Math.random() - 0.5) * sh, ty + dy * dist + (Math.random() - 0.5) * sh, tz + dz * dist + (Math.random() - 0.5) * sh); c.lookAt(tx, ty + 0.4, tz);
  const fov = G.settings.fov * 0.95 + Math.min(14, sp * 0.4) + (v.inp.boost && v.nitro > 2 ? 8 : 0); c.fov = damp(c.fov, fov, 6, dt || 0.016); c.updateProjectionMatrix();
}

/* ----- engine sound (procedural, very cheap) ----- */
Snd.prototype.engineSet = function (k, boost, on) {
  if (!this.ctx) return; const x = this.ctx;
  if (!this._eng) {
    const o1 = x.createOscillator(), o2 = x.createOscillator(), f = x.createBiquadFilter(), g = x.createGain(); o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfx); o1.start(); o2.start(); this._eng = { o1, o2, f, g };
    this._engTimer = setInterval(() => { if (this._eng && performance.now() - (this._engLast || 0) > 350) this._eng.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08); }, 200);
  }
  const e = this._eng, t = x.currentTime, hz = 46 + k * 120 + (boost ? 16 : 0);
  e.o1.frequency.setTargetAtTime(hz, t, 0.06); e.o2.frequency.setTargetAtTime(hz * 0.5, t, 0.06); e.f.frequency.setTargetAtTime(360 + k * 1500, t, 0.08); e.g.gain.setTargetAtTime(on ? 0.06 + 0.05 * k + (boost ? 0.02 : 0) : 0, t, 0.08); this._engLast = performance.now();
};
