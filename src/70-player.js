/* ================================ PLAYER ================================== */
const IN = { use: false, view: false, mx: 0, mz: 0, dx: 0, dy: 0, fire: false, ads: false, sprint: false, jump: false, crouch: false, prone: false, dodge: false, reload: false, swap: false, frag: false, tac: false, pause: false, stickMag: 0 };
const _fwd = V3(), _right = V3();
class Player {
  constructor() {
    this.pos = V3(0, 0, 0); this.vx = 0; this.vz = 0; this.vy = 0; this.yaw = 0; this.pitch = 0; this.recoil = 0; this.recoilYaw = 0; this.onGround = true; this.crouchK = 0; this.proneK = 0; this.prone = false; this.veh = null; this.dodgeCd = 0; this.dodgeT = 0; this.slideT = 0; this.sprinting = false; this.ads = 0;
    this.alive = true; this.hp = 100; this.maxHp = 100; this.lastHurt = -99; this.mantle = null; this.bob = 0; this.stepD = 0; this.roll = 0; this.fireCd = 0; this.reloadT = 0; this.swapT = 0; this.bloom = 0; this.invuln = 0; this.boostT = 0; this.vm = null;
    this.stats = { kills: 0, deaths: 0, head: 0, shots: 0, hits: 0, streak: 0, best: 0 }; this.hurtDirs = []; this.deadT = 0; this.cur = 0; this.weapons = []; this.equip = []; this.perks = new Set(); this.eye = CFG.EYE; this.fallT = 0;
  }
  setLoadout(p) {
    this.perks = new Set(p.perks); this.maxHp = 100 + (this.perks.has('juggernaut') ? 40 : 0);
    const mk = (id) => ({ id, mag: WEAPONS[id].mag, reserve: WEAPONS[id].reserve }); this.weapons = [mk(p.primary), mk(p.secondary)]; this.cur = 0;
    this.equip = p.equip.map((id) => ({ id, n: EQUIP[id].count })); this.buildVM();
  }
  get w() { return WEAPONS[this.weapons[this.cur].id]; } get ws() { return this.weapons[this.cur]; }
  spawn(x, z, yaw) { this.chute = false; if (this.veh) this.exitVeh(true); this.pos.set(x, groundAt(x, z, CFG.RADIUS, 5), z); this.yaw = yaw; this.pitch = 0; this.vx = this.vz = this.vy = 0; this.hp = this.maxHp; this.alive = true; this.invuln = 2.2; this.mantle = null; this.slideT = 0; this.recoil = 0; this.reloadT = 0; this.swapT = 0.4; this.deadT = 0; this.fallT = 0; this.weapons.forEach((s) => { s.mag = WEAPONS[s.id].mag; s.reserve = Math.max(s.reserve, WEAPONS[s.id].reserve * 0.6); }); this.equip.forEach((e) => { e.n = EQUIP[e.id].count; }); this.prone = false; this.proneK = 0; this.dodgeCd = 0; this.dodgeT = 0; this.crouched = false; if (this.body) this.body.rig.reset(); }
  /* ---------------------------- first-person viewmodel ------------------- */
  buildVM() {
    if (this.vm) viewScene.remove(this.vm.root);
    const root = new THREE.Group(), camo = new THREE.Color(lookOf(G.profile.look).shirt).getHex(); viewScene.add(root);
    const sleeve = new THREE.MeshStandardMaterial({ color: new THREE.Color(camo).multiplyScalar(0.55), roughness: 0.9 }), glove = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.6 });
    const limb = (m) => { const l = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); root.add(l); return l; };
    const guns = this.weapons.map((s) => { const g = makeGun(s.id); g.visible = false; root.add(g); return g; });
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), new THREE.MeshBasicMaterial({ map: G.fx ? G.fx.glow : glowTexture(), color: 0xffd08a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); flash.visible = false; root.add(flash);
    this.vm = { root, guns, flash, rArm: limb(sleeve), lArm: limb(sleeve), rHand: limb(glove), lHand: limb(glove), pos: V3(), rot: V3(), kick: 0, kickZ: 0, sway: V3(), flashT: 0, reloadAnim: 0, swapAnim: 1 };
    this.vm.rHand.scale.set(0.085, 0.085, 0.11); this.vm.lHand.scale.set(0.085, 0.085, 0.11);
    guns.forEach((g, i) => { g.visible = i === this.cur; });
    [this.vm.rArm, this.vm.lArm, this.vm.rHand, this.vm.lHand].forEach((m) => { m.visible = false; });
    if (this.body) { if (this.body.root.parent) this.body.root.parent.remove(this.body.root); this.body.guns.forEach((g) => G.scene.remove(g)); }
    this.body = new Body(); this.body.setGuns(this.weapons.map((s) => s.id)); this.view = G.settings.view === 'tp' ? 'tp' : 'fp'; this.body.setMode(this.view); this.vm.root.visible = this.view === 'fp';
  }
  toggleView() { this.view = this.view === 'fp' ? 'tp' : 'fp'; G.settings.view = this.view; saveSettings(); if (this.body) this.body.setMode(this.view); this.vm.root.visible = this.view === 'fp'; if (this.view === 'fp' && this.body) this.body.guns.forEach((g) => { g.visible = false; }); G.hud && G.hud.say(this.view === 'tp' ? 'THIRD PERSON' : 'FIRST PERSON'); }
  vmUpdate(dt) {
    const v = this.vm; if (!v) return; const w = this.w, gun = v.guns[this.cur], T = GUN_TMPL[this.ws.id] || { muzzle: V3(0, 0.03, -0.4) }, mz = T.muzzle; const ads = this.ads, moving = hyp(this.vx, this.vz);
    v.guns.forEach((g, i) => { g.visible = i === this.cur && this.alive && !(w.scope && ads > 0.8); });
    v.kick = damp(v.kick, 0, 18, dt); v.kickZ = damp(v.kickZ, 0, 16, dt); v.swapAnim = Math.min(1, v.swapAnim + dt / 0.35);
    const bobA = moving > 0.5 && this.onGround ? Math.min(1, moving / 8) : 0, bx = Math.sin(this.bob) * 0.012 * bobA * (1 - ads * 0.9), by = Math.abs(Math.cos(this.bob)) * 0.012 * bobA * (1 - ads * 0.9);
    v.sway.x = damp(v.sway.x, -IN.dx * 0.0006, 7, dt); v.sway.y = damp(v.sway.y, IN.dy * 0.0006, 7, dt); v.sway.x = clamp(v.sway.x, -0.04, 0.04); v.sway.y = clamp(v.sway.y, -0.04, 0.04);
    const sprint = this.sprinting && this.onGround && !this.slideT ? 1 : 0, adsY = -(mz.y + 0.036), hip = V3(0.17, -0.19 - 0.02 * (1 - ads), -0.34 - w.len * 0.18);
    const px = lerp(hip.x, 0, ads), py = lerp(hip.y, adsY, ads), pz = lerp(hip.z, -0.26 - w.len * 0.1, ads);
    const rel = (v.reloadAnim > 0 ? Math.sin((1 - v.reloadAnim) * Math.PI) : 0), sw = 1 - v.swapAnim;
    gun.position.set(px + bx + v.sway.x + sprint * 0.06, py - by + v.sway.y - rel * 0.14 - sw * 0.35 - sprint * 0.05, pz + v.kickZ + rel * 0.04);
    gun.rotation.set(v.kick * 0.5 + rel * 0.5 + sprint * 0.35 + sw * 0.8 + v.sway.y * 1.5, v.sway.x * 2 + sprint * -0.5, rel * -0.25 + this.roll * 0.4 + sprint * 0.2);
    v.reloadAnim = Math.max(0, v.reloadAnim - dt / Math.max(0.5, w.reload)); gun.updateMatrix();
    // arms follow the gun
    const rp = V3(0.0, -0.03, 0.03).applyMatrix4(gun.matrix), lp = V3(0, -0.035, -w.len * 0.36).applyMatrix4(gun.matrix);
    const place = (arm, hand, h, sx) => { hand.position.copy(h); hand.rotation.copy(gun.rotation); const s = V3(sx, -0.52, 0.28), mid = V3().addVectors(h, s).multiplyScalar(0.5), d = V3().subVectors(s, h), L = d.length(); arm.position.copy(mid); arm.scale.set(0.075, 0.075, L); arm.lookAt(V3().copy(mid).add(d)); };
    place(v.rArm, v.rHand, rp, 0.36); place(v.lArm, v.lHand, w.len > 0.3 ? lp : rp.clone().add(V3(-0.05, 0, 0)), -0.3);
    if (w.len <= 0.3) v.lHand.visible = false; else v.lHand.visible = true; v.lArm.visible = w.len > 0.3;
    [v.rArm, v.lArm, v.rHand, v.lHand].forEach((m) => { m.visible = false; });
    if (this.body) { if (this.view === 'fp') { if (this.alive || this.deadT < 0.1) this.body.updateFP(dt, gun, w); } else this.body.updateTP(dt, this, this.ws.id); }
    v.flashT -= dt; v.flash.visible = v.flashT > 0 && this.alive && this.view === 'fp'; if (v.flash.visible) { const m = V3(mz.x, mz.y, mz.z).applyMatrix4(gun.matrix); v.flash.position.copy(m); v.flash.rotation.z = Math.random() * 6; v.flash.scale.setScalar(rand(0.8, 1.5) * (w.cls === 'Shotgun' ? 1.6 : 1)); v.flash.lookAt(V3(0, 0, 0)); }
    viewCam.fov = lerp(60, 52, ads); viewCam.updateProjectionMatrix();
  }
  muzzleWorld(out) { if (this.view === 'tp' && this.body && this.body.guns[this.cur]) { const g = this.body.guns[this.cur]; g.updateMatrixWorld(true); return g.userData.muzzle.getWorldPosition(out); } const v = this.vm, gun = v.guns[this.cur], T = GUN_TMPL[this.ws.id]; gun.updateMatrix(); out.copy(T.muzzle).applyMatrix4(gun.matrix); viewCam.updateMatrixWorld(); out.applyMatrix4(viewCam.matrixWorld); return out; }
  /* ------------------------------- update -------------------------------- */
  update(dt) {
    const m = G.match; if (!this.alive) { this.deadT += dt; this.deadUpdate(dt); return; }
    if (this.veh) { this.updateDrive(dt); updateCamera(this, dt); return; }
    { const nv = nearestVehicle(this); vehHud(nv ? 'ENTER' : null, null); if (IN.use) { IN.use = false; if (nv && !this.mantle) { this.enterVeh(nv); return; } } }
    // look
    const sens = G.settings.sens * (TOUCH ? 0.0038 : 0.0021) * lerp(1, 0.55, this.ads) * (this.w.scope ? lerp(1, 0.5, this.ads) : 1);
    this.yaw -= IN.dx * sens; this.pitch = clamp(this.pitch - IN.dy * sens * (G.settings.invertY ? -1 : 1), -1.45, 1.45); IN.dx = IN.dy = 0; if (this.yaw > 6.2832) this.yaw -= 6.2832; if (this.yaw < -6.2832) this.yaw += 6.2832;
    this.invuln = Math.max(0, this.invuln - dt); this.boostT = Math.max(0, this.boostT - dt); this.fireCd = Math.max(0, this.fireCd - dt); this.swapT = Math.max(0, this.swapT - dt);
    // ADS
    const wantAds = IN.ads && this.reloadT <= 0 && !this.sprinting; this.ads = clamp(this.ads + (wantAds ? 1 : -1) * dt / (this.w.scope ? 0.25 : 0.14), 0, 1);
    // stance
    if (IN.crouch) { IN.crouch = false; if (this.sprinting && hyp(this.vx, this.vz) > 6.2 && this.onGround && !this.slideT) { this.slideT = 0.85; const s = CFG.SLIDE * (this.perks.has('marathon') ? 1.04 : 1); this.vx = -Math.sin(this.yaw) * s; this.vz = -Math.cos(this.yaw) * s; G.snd.slide(); G.hud.haptic(10); } else this.crouched = !this.crouched; }
    if (IN.prone) { IN.prone = false; if (this.sprinting && this.onGround && this.slideT <= 0 && !this.prone) { this.vy = 3.2; this.onGround = false; const s_ = CFG.SPRINT * 1.1; this.vx = -Math.sin(this.yaw) * s_; this.vz = -Math.cos(this.yaw) * s_; this.prone = true; this.crouched = false; this.body && this.body.rig.doAct('dive', 0.7); G.snd.slide(); } else { this.prone = !this.prone; if (this.prone) { this.crouched = false; this.slideT = 0; } } }
    this.dodgeCd = Math.max(0, this.dodgeCd - dt); this.dodgeT = Math.max(0, this.dodgeT - dt);
    if (IN.dodge) { IN.dodge = false; if (this.dodgeCd <= 0 && this.onGround && !this.mantle && this.slideT <= 0) {
      let dx_ = -Math.sin(this.yaw) * IN.mz + Math.cos(this.yaw) * IN.mx, dz_ = -Math.cos(this.yaw) * IN.mz - Math.sin(this.yaw) * IN.mx; const dl_ = hyp(dx_, dz_); if (dl_ < 0.2) { dx_ = Math.sin(this.yaw); dz_ = Math.cos(this.yaw); } else { dx_ /= dl_; dz_ /= dl_; }
      const side = IN.mx * (IN.mz > 0.4 ? 0 : 1), back = IN.mz < -0.4 && Math.abs(IN.mx) < 0.5, dv = 10.5; this.vx = dx_ * dv; this.vz = dz_ * dv; this.dodgeT = 0.5; this.dodgeCd = 1.5; this.prone = false; this.crouched = false; this.invuln = Math.max(this.invuln, 0.35); this.ads = 0;
      if (this.body) this.body.rig.doAct('roll', 0.55, { side: Math.sign(side) * (Math.abs(side) > 0.5 ? 1 : 0), back }); G.snd.slide(); G.hud.haptic(15); this.dodgeKick = 1; } }
    if (this.slideT > 0) { this.slideT -= dt; if (hyp(this.vx, this.vz) < 3.4) this.slideT = 0; }
    const crouchWant = this.crouched || this.slideT > 0 || this.prone ? 1 : 0; this.crouchK = damp(this.crouchK, crouchWant, 14, dt); this.proneK = damp(this.proneK, this.prone ? 1 : 0, 10, dt);
    this.eye = lerp(lerp(CFG.EYE, this.slideT > 0 ? CFG.EYE_SLIDE : CFG.EYE_CROUCH, this.crouchK), 0.5, this.proneK);
    // wish dir
    _fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let wx = _fwd.x * IN.mz + _right.x * IN.mx, wz = _fwd.z * IN.mz + _right.z * IN.mx; const wl = hyp(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    const mag = Math.min(1, wl), movingIn = mag > 0.05;
    const wantSprint = (IN.sprint || IN.stickMag > 0.93 || G.settings.autoSprint) && IN.mz > 0.2 && !IN.ads && !(IN.fire && this.fireCd > 0) && this.reloadT <= 0 && !this.crouched && !this.prone && this.dodgeT <= 0;
    this.sprinting = wantSprint && movingIn; if (this.sprinting && this.ads > 0) this.ads = 0;
    let sp = this.slideT > 0 ? 0 : (this.prone ? 1.6 : this.crouched ? CFG.CROUCH : (this.ads > 0.4 ? lerp(CFG.WALK, CFG.ADS, this.ads) : (this.sprinting ? CFG.SPRINT : CFG.WALK)));
    sp *= this.w.move * (this.perks.has('marathon') ? 1.06 : 1) * (this.boostT > 0 ? 1.28 : 1) * (mag < 1 ? Math.max(0.5, mag) : 1);
    if (this.mantle) { this.mantleStep(dt); }
    else {
      const acc = this.slideT > 0 || this.dodgeT > 0.15 ? 0 : this.onGround ? 70 : this.chute ? 22 : 11;
      if (this.dodgeT > 0.15) { const k = Math.exp(-dt * 2.2); this.vx *= k; this.vz *= k; } else if (this.slideT > 0) { const k = Math.exp(-dt * 1.7); this.vx *= k; this.vz *= k; }
      else if (this.dodgeT > 0.15) { /* committed dodge */ }
      else if (movingIn) { const tx = wx / Math.max(wl, 1e-4) * sp * mag, tz = wz / Math.max(wl, 1e-4) * sp * mag, dx = tx - this.vx, dz = tz - this.vz, dl = hyp(dx, dz), st = Math.min(dl, acc * dt); if (dl > 1e-5) { this.vx += dx / dl * st; this.vz += dz / dl * st; } }
      else { const l = hyp(this.vx, this.vz), st = Math.min(l, (this.onGround ? 55 : 2) * dt); if (l > 1e-5) { this.vx -= this.vx / l * st; this.vz -= this.vz / l * st; } }
      if (IN.jump) { IN.jump = false; if (this.prone) { this.prone = false; } else if (this.onGround && this.slideT <= 0) { this.vy = CFG.JUMP; this.onGround = false; this.crouched = false; G.snd.jump(); } else if (!this.onGround) this.tryMantle(wx, wz, wl); }
      if (!this.onGround) { this.vy -= CFG.GRAV * dt; if (this.chute) this.vy = Math.max(this.vy, -5.4); }
      // horizontal move + collision
      const feet = this.pos.y, r = CFG.RADIUS, hgt = lerp(lerp(CFG.HEIGHT, 1.2, this.crouchK), 0.65, this.proneK); let nx = this.pos.x + this.vx * dt, nz = this.pos.z + this.vz * dt;
      nx = clamp(nx, -CFG.HALF + 0.6, CFG.HALF - 0.6); nz = clamp(nz, -CFG.HALF + 0.6, CFG.HALF - 0.6);
      const res = resolveXZ(nx, nz, r, feet, hgt);
      if (res.hit) { const dot = this.vx * res.nx + this.vz * res.nz; if (dot < 0) { this.vx -= dot * res.nx; this.vz -= dot * res.nz; } if (!this.onGround || IN.jump) this.tryMantle(wx, wz, wl); }
      this.pos.x = res.x; this.pos.z = res.z;
      // vertical
      const g = groundAt(this.pos.x, this.pos.z, r * 0.9, this.pos.y);
      if (this.vy > 0) { const c = ceilingAt(this.pos.x, this.pos.z, r * 0.9, this.pos.y + hgt - 0.1); if (this.pos.y + hgt + this.vy * dt > c && c < 1e8) { this.vy = 0; this.pos.y = Math.min(this.pos.y, c - hgt - 0.01); } }
      this.pos.y += this.vy * dt;
      if (this.vy <= 0 && this.pos.y <= g + 0.03) { this.chute = false; if (!this.onGround && this.vy < -4) { G.snd.land(); this.landKick = clamp(-this.vy / 12, 0, 1); if (this.vy < -15) this.hurt((-this.vy - 15) * 9, null, 'fall'); } this.pos.y = g; this.vy = 0; this.onGround = true; }
      else if (this.onGround && this.pos.y - g < 0.7 && this.vy <= 0) { this.pos.y = g; }   // walking down stairs
      else if (this.pos.y > g + 0.03) { this.onGround = false; }
      if (this.pos.y < -30) this.hurt(999, null, 'void');
    }
    // footsteps + bob
    const hs = hyp(this.vx, this.vz); if (this.onGround && hs > 1) { this.bob += hs * dt * 1.25; this.stepD += hs * dt; if (this.stepD > (this.sprinting ? 2.6 : 2.0)) { this.stepD = 0; if (!this.perks.has('ghost')) { G.snd.step(clamp(hs / 8, 0.3, 1)); } G.noise && G.noise(this.pos.x, this.pos.z, this.perks.has('ghost') ? 4 : this.sprinting ? 22 : 10, 'step'); G.hud.haptic(0); } }
    this.roll = damp(this.roll, clamp(-IN.mx * 0.03 - (this.slideT > 0 ? 0.06 : 0), -0.08, 0.08), 8, dt);
    // regen
    const delay = this.perks.has('quickfix') ? 2.2 : 5; if (this.hp < this.maxHp && G.t - this.lastHurt > delay) this.hp = Math.min(this.maxHp, this.hp + (this.perks.has('quickfix') ? 42 : 24) * dt);
    // weapons
    this.recoil = damp(this.recoil, 0, 9, dt); this.recoilYaw = damp(this.recoilYaw, 0, 9, dt); this.bloom = damp(this.bloom, 0, 5, dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.finishReload(); }
    if (IN.view) { IN.view = false; this.toggleView(); }
    if (IN.reload) { IN.reload = false; this.startReload(); }
    if (IN.swap) { IN.swap = false; this.swapWeapon(); }
    if (IN.frag) { IN.frag = false; this.useEquip('frag') || this.useEquipSlot(0); }
    if (IN.tac) { IN.tac = false; this.useEquipSlot(1); }
    const wantFire = IN.fire || (G.settings.autoFire && this.ads > 0.9 && m && m.enemyInSight);
    if (wantFire && this.swapT <= 0) { if (this.w.auto || !this.fireHeld) this.tryFire(); this.fireHeld = true; } else this.fireHeld = false;
    this.landKick = damp(this.landKick || 0, 0, 10, dt);
    this.vmUpdate(dt); updateCamera(this, dt);
  }
  tryMantle(wx, wz, wl) {
    if (this.mantle) return; const dx = wl > 0.1 ? wx / wl : -Math.sin(this.yaw), dz = wl > 0.1 ? wz / wl : -Math.cos(this.yaw), px = this.pos.x + dx * 0.55, pz = this.pos.z + dz * 0.55;
    const g = groundAt(px, pz, 0.22, this.pos.y + 1.55); if (g <= this.pos.y + CFG.STEP + 0.02 || g > this.pos.y + 1.55) return; const c = ceilingAt(px, pz, 0.3, g + 0.1); if (c < g + 1.75) return;
    this.mantle = { t: 0, from: this.pos.clone(), to: V3(px, g, pz) }; this.vx *= 0.3; this.vz *= 0.3; this.vy = 0; G.snd.jump();
  }
  mantleStep(dt) { const m = this.mantle; m.t += dt / 0.3; const k = Math.min(1, m.t), e = k * k * (3 - 2 * k); this.pos.x = lerp(m.from.x, m.to.x, e); this.pos.z = lerp(m.from.z, m.to.z, e); this.pos.y = lerp(m.from.y, m.to.y, Math.min(1, e * 1.35)); if (k >= 1) { this.mantle = null; this.onGround = true; this.vy = 0; } }
  /* ------------------------------ combat --------------------------------- */
  startReload() { const s = this.ws, w = this.w; if (this.reloadT > 0 || s.mag >= w.mag || s.reserve <= 0 || this.swapT > 0) return; this.reloadT = w.reload; this.vm.reloadAnim = 1; this.ads = 0; G.snd.mag('out'); setTimeout(() => G.snd.mag('in'), w.reload * 650); G.hud.haptic(15); G.hud.say('RELOADING'); }
  finishReload() { const s = this.ws, w = this.w, need = w.mag - s.mag, take = Math.min(need, s.reserve); s.mag += take; s.reserve -= take; G.snd.bolt(); }
  swapWeapon() { if (this.swapT > 0 || this.weapons.length < 2) return; this.reloadT = 0; this.cur = (this.cur + 1) % this.weapons.length; this.swapT = 0.4; this.vm.swapAnim = 0; G.snd.bolt(); G.hud.pulseWeapon(); }
  tryFire() {
    const s = this.ws, w = this.w; if (this.fireCd > 0 || this.reloadT > 0 || this.sprinting && false) return;
    if (s.mag <= 0) { if (this.fireCd <= 0) { G.snd.dry(); this.fireCd = 0.3; if (s.reserve > 0) this.startReload(); else G.hud.say('NO AMMO'); } return; }
    s.mag--; if (this.body) this.body.rig.fire(); this.fireCd = 60 / w.rpm; this.stats.shots++; this.sprinting = false;
    const air = !this.onGround ? 2 : 1, move = 1 + clamp(hyp(this.vx, this.vz) / 8, 0, 1) * 0.9, steady = this.perks.has('coldblood') ? 0.78 : 1;
    const spread = (lerp(w.spread, w.ads, this.ads) * move * air * steady * lerp(1, 0.75, this.crouchK) + this.bloom * 0.004);
    G.camera.updateMatrixWorld(); const org = G.camera.position, fw = V3(0, 0, -1).applyQuaternion(G.camera.quaternion), rt = V3(1, 0, 0).applyQuaternion(G.camera.quaternion), up = V3(0, 1, 0).applyQuaternion(G.camera.quaternion);
    const mzp = this.muzzleWorld(V3()); let hits = 0, killed = false, head = false, any = false;
    for (let p = 0; p < w.pellets; p++) {
      const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * spread, dir = fw.clone().addScaledVector(rt, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize(); if (TOUCH && G.settings.aimAssist !== false) this.assist(org, dir);
      const res = G.match.hitscan(org, dir, w, 'player'); if (res.hit) { hits++; any = true; if (res.head) head = true; if (res.kill) killed = true; }
      G.fx.tracer(mzp, res.point, true); if (!res.hit && res.n) G.fx.impact(res.point, res.n, 'wall');
    }
    if (hits) { this.stats.hits++; G.hud.hitMarker(killed, head); G.snd.hitTick(killed, head); G.hud.haptic(killed ? 40 : 12); }
    this.recoil += w.kick * 0.0042 * (this.perks.has('coldblood') ? 0.75 : 1) * (1 - this.ads * 0.3); this.pitch += w.kick * 0.0042 * 0.55; this.recoilYaw = (Math.random() - 0.5) * w.kick * 0.004; this.yaw += this.recoilYaw * 0.4; this.bloom = Math.min(8, this.bloom + 1);
    const v = this.vm; v.kick = w.kick * 0.045; v.kickZ = 0.03 + w.kick * 0.012; v.flashT = 0.045; G.fx.muzzle(mzp, fw, w.cls === 'Shotgun' ? 1.4 : 0.9); G.fx.shell(mzp.clone().addScaledVector(fw, 0.2), rt); G.snd.shot(w.sound, null, true); G.hud.haptic(w.cls === 'Shotgun' || w.cls === 'Sniper' ? 25 : 8); G.noise && G.noise(this.pos.x, this.pos.z, w.sound === 'sniper' ? 70 : 52, 'shot');
    G.fx.shake = Math.max(G.fx.shake, w.kick * 0.012); if (w.cls === 'Sniper' || w.cls === 'Shotgun') { setTimeout(() => G.snd.bolt(), 330); }
    if (s.mag === 0 && s.reserve > 0) setTimeout(() => { if (this.alive) this.startReload(); }, 250);
  }
  assist(org, dir) { let best = null, bd = 0.045; for (const b of G.bots) { if (!b.alive || (G.match.mode.teams && b.team === 'blue')) continue; const t = V3(b.x, b.y + 1.2, b.z).sub(org), d = t.length(); if (d > 60) continue; t.divideScalar(d); const ang = Math.acos(clamp(t.dot(dir), -1, 1)); if (ang < bd) { bd = ang; best = t; } } if (best) dir.lerp(best, 0.5).normalize(); }
  useEquipSlot(i) { const e = this.equip[i]; if (e) this.useEquip(e.id); }
  useEquip(id) {
    const e = this.equip.find((q) => q.id === id); if (!e || e.n <= 0 || !this.alive) return false;
    if (id === 'frag') { e.n--; if (this.body) this.body.rig.doAct('throw', 0.55); G.match.throwGrenade(this); G.snd.pin(); G.hud.haptic(20); }
    else if (id === 'medkit') { if (this.hp >= this.maxHp) return false; e.n--; this.hp = Math.min(this.maxHp, this.hp + 70); G.snd.heal(); G.hud.say('+70 HEALTH'); G.hud.haptic(30); }
    else if (id === 'uav') { e.n--; G.match.uavT = 10; G.snd.streak(); G.hud.banner('UAV ONLINE', 'Enemies revealed for 10s'); }
    else if (id === 'boost') { e.n--; this.boostT = 7; G.snd.heal(); G.hud.say('ADRENALINE'); G.hud.haptic(30); }
    return true;
  }
  addAmmo(mult = 1) { const sc = this.perks.has('scavenger') ? 2 : 1; this.weapons.forEach((s, i) => { const w = WEAPONS[s.id]; s.reserve = Math.min(w.reserve * 2, s.reserve + Math.ceil(w.mag * (i === 0 ? 1.6 : 1.2) * sc * mult)); }); G.snd.pickup(); G.hud.say('+AMMO'); G.hud.haptic(15); }
  hurt(amount, from, kind, attacker) {
    if (!this.alive || this.invuln > 0) return; if (this.veh) amount *= 0.5; this.hp -= amount; this.lastHurt = G.t; if (this.body) this.body.rig.hit(1); G.snd.hurt(); G.hud.hurt(amount); G.hud.haptic(amount > 30 ? 60 : 25);
    if (from) this.hurtDirs.push({ a: Math.atan2(from.x - this.pos.x, from.z - this.pos.z), t: 1.6 });
    if (this.reloadT > 0 && amount > 20) { /* keep reloading */ }
    if (this.hp <= 0) { this.hp = 0; this.die(attacker, kind); }
  }
  die(by, kind) { if (this.veh) this.exitVeh(true); if (this.body && this.view === 'tp') this.body.rig.play('Death', { loop: false, fade: 0.1 }); this.alive = false; this.deadT = 0; this.stats.deaths++; this.stats.streak = 0; this.deadYaw = by ? Math.atan2(by.x - this.pos.x, by.z - this.pos.z) : this.yaw; this.deadFrom = by ? { x: by.x, z: by.z } : null; G.match.onPlayerDown(by, kind); this.vx = this.vz = 0; G.hud.haptic([80, 40, 120]); }
  deadUpdate(dt) { const k = Math.min(1, this.deadT / 0.6); this.eye = lerp(this.eye, 0.35, 6 * dt); this.roll = damp(this.roll, 0.9, 3, dt); if (this.deadFrom) { const t = Math.atan2(-(this.deadFrom.x - this.pos.x), -(this.deadFrom.z - this.pos.z)); this.yaw = dampAngle(this.yaw, t, 2, dt); } this.pitch = damp(this.pitch, -0.35, 3, dt); void k; this.vmUpdate(dt); updateCamera(this, dt); }
}
function updateCamera(p, dt) {
  if (p.veh) { driveCam(p, dt); return; }
  const c = G.camera, bobY = p.onGround ? Math.sin(p.bob * 2) * 0.022 * Math.min(1, hyp(p.vx, p.vz) / 7) : 0, shake = G.fx ? G.fx.shake : 0, k = 1 - (p.landKick || 0) * 0.08;
  const sh = shake * 0.05; c.position.set(p.pos.x + (Math.random() - 0.5) * sh, p.pos.y + p.eye * k + bobY + (Math.random() - 0.5) * sh, p.pos.z + (Math.random() - 0.5) * sh);
  c.rotation.order = 'YXZ'; c.rotation.set(p.pitch + p.recoil * 1.0 + (Math.random() - 0.5) * sh * 0.3, p.yaw, p.roll + (Math.random() - 0.5) * sh * 0.2);
  if (p.view === 'tp') {
    const pit = p.pitch + p.recoil, cp = Math.cos(pit), fx = -Math.sin(p.yaw) * cp, fy = Math.sin(pit), fz = -Math.cos(p.yaw) * cp, rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), side = 0.55 * (1 - p.ads * 0.5), back = lerp(3.0, 1.7, p.ads);
    const ex = c.position.x, ey = c.position.y + 0.15, ez = c.position.z; let dx = -fx * back + rx * side, dy = -fy * back + 0.2, dz = -fz * back + rz * side; const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
    const t = rayWorld(ex, ey, ez, dx, dy, dz, L); const dist = t > 0 ? Math.max(0.35, t - 0.3) : L; c.position.set(ex + dx * dist, ey + dy * dist, ez + dz * dist);
  }
  const w = p.w, zoom = p.ads > 0 ? lerp(1, w.zoom, p.ads) : 1; const fov = (G.settings.fov + (p.sprinting ? 5 : 0) + (p.slideT > 0 ? 6 : 0)) / zoom; c.fov = damp(c.fov, fov, 16, dt || 0.016); c.updateProjectionMatrix();
}
