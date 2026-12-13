/* ---- bot appearance + archetype helpers ---- */
const cssHex = (n) => '#' + (typeof n === 'number' ? n : 0x888888).toString(16).padStart(6, '0');
const botPants = (i) => PANTSC[(i * 3 + 1) % PANTSC.length];
function botLook(A, team, i, tc) {
  const l = Object.assign({}, DEFAULT_LOOK, { skin: SKINS[(i * 5 + 2) % SKINS.length], hairC: HAIRS[(i * 3) % HAIRS.length], hair: (A.hairs || HAIR_STYLES)[(i * 7) % (A.hairs || HAIR_STYLES).length] }, A.look);
  if (A.hats) l.hat = A.hats[i % A.hats.length]; if (!A.look.hatC) l.hatC = ['#2b3038', '#3a3f30', '#4a4f3c', '#5b4a37'][i % 4];
  if (!A.look.hat && !A.hats) l.hat = ['tactical', 'helmet', 'boonie', 'tactical', 'balaclava', 'cap'][(i * 5 + team) % 6];
  if (!A.look.shirtStyle) l.shirtStyle = 'combat'; l.beard = ['none', 'stubble', 'full', 'goatee', 'none'][(i * 3) % 5]; l.comms = i % 2 === 0 && l.hat !== 'headset';
  if (!A.look.camo) l.camo = ['desert', 'woodland', 'urban'][(team + (i % 3 === 0 ? 1 : 0)) % 3]; l.pants = ['#6b5d3f', '#4a4f3c', '#4a4e52'][CAMO_STYLES.indexOf(l.camo) - 1] || l.pants; l.boots = '#241f1a';
  l.shirt = cssHex(tc); return l;
}
function pickArch(counts) {
  let tot = 0; const w = ARCH_IDS.map((k) => { let x = ARCH[k].w; if (k === 'juggernaut' && (counts[k] | 0) >= 1) x = 0; if (k === 'heavy' && (counts[k] | 0) >= 2) x *= 0.2; if ((counts[k] | 0) >= 3) x *= 0.3; tot += x; return x; });
  let r = Math.random() * tot; for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return ARCH_IDS[i]; } return 'grunt';
}
/* ================================== BOTS ================================== */
const CALLSIGNS = ['Viper', 'Ghost', 'Nova', 'Reaper', 'Hex', 'Rook', 'Blaze', 'Echo', 'Dagger', 'Onyx', 'Havoc', 'Raven', 'Cobra', 'Frost', 'Talon', 'Zero', 'Atlas', 'Mako'];
const BOT_WEAPONS = ['ar1', 'ar1', 'ar2', 'ar2', 'smg', 'smg', 'bullpup', 'shotgun', 'sniper'];
let HOTSPOTS = [];
function makeHotspots() {
  const raw = [[0, -20], [0, 5], [0, 20], [-20, 12], [20, 21], [-84, 0], [-84, -20], [-90, 40], [90, 0], [94, -8], [70, 24], [0, -84], [-6, -92], [30, -66], [-84, -84], [-70, -72], [96, -88], [78, -68], [-84, 84], [-60, 70], [0, 84], [10, 70], [84, 84], [80, 62], [-42, 0], [42, 0], [0, -42], [0, 42], [-42, -42], [42, 42], [42, -42], [-42, 42]];
  HOTSPOTS = raw.map(([x, z]) => { const c = navNearest(x, z); return navPos(c, {}); });
}
class Bot {
  constructor(i, team, name, arch) {
    this.i = i; this.id = 'b' + i; this.team = team; this.name = name; this.x = 0; this.y = 0; this.z = 0; this.yaw = 0; this.alive = false; this.arch = arch || 'grunt'; this.A = ARCH[this.arch]; this.maxHp = this.A.hp; this.hp = this.maxHp; this.spdK = this.A.spd; this.traits = new Set(this.A.traits); this.stance = 0; this.stanceT = 0; this.slideT = 0; this.rollT = 0; this.rollCd = 0; this.hopT = 0; this.healT = 0; this.lastHurtT = -99; this.eyeH = 1.6; this.hgt = 1.75; this.rad = 0.4; this.headR = 0.2; this.headDrop = 0.13; this._vx = 0; this._vz = 0; this.kills = 0; this.deaths = 0;
    const tc = TEAM_COL[team] || [0xc4493f, 0x3f78c4, 0xc49a3f, 0x7a3fc4, 0x3fc48a, 0xc43f8a, 0x8ac43f, 0x3fa0c4, 0xb0b0b0, 0xc47a3f, 0x5a7ac4, 0xc4c43f][i % 12];
    this.rig = makePuppet(botLook(this.A, team, i, tc), Object.assign({ model: 'remy', height: CFG.BOT_H, scale: this.A.scale, bulk: this.A.bulk, teamC: cssHex(tc), shirt: this.A.opt && this.A.opt.shirtFix || cssHex(tc), pants: botPants(i) }, this.A.opt || {})); this.root = this.rig.root; this.root.visible = false; G.scene.add(this.root);
    this.gun = null; this.wid = 'ar1'; this.state = 'ROAM'; this.path = null; this.pi = 0; this.goal = null; this.target = null; this.seenT = -99; this.lastSeen = null; this.thinkT = rand(0, 0.3); this.fireCd = 0; this.burst = 0; this.strafe = 1; this.strafeT = 0; this.react = 0; this.idleT = 0; this.stuckT = 0; this.lastPos = { x: 0, z: 0 }; this.respawnAt = 0; this.pingT = 0; this.aimYaw = 0; this.aimPitch = 0; this.hit = 0; this.deadT = 0; this.vis = 1; this.moveSp = 0; this.repathT = 0;
    if (team === 'blue') this.makeTag();
  }
  detach() { G.scene.remove(this.root); if (this.gun) G.scene.remove(this.gun); this.alive = false; }
  makeTag() { const c = cv(0, 256, 64), x = c.getContext('2d'); x.fillStyle = 'rgba(8,16,28,0.55)'; x.fillRect(0, 12, 256, 40); x.fillStyle = '#7fb4ff'; x.font = 'bold 30px Arial'; x.textAlign = 'center'; x.fillText(this.name, 128, 43); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); this.tag.scale.set(1.1, 0.28, 1); this.tag.renderOrder = 20; this.root.add(this.tag); this.tag.position.y = 2.25; }
  isEnemyOf(o) { return G.match.mode.teams ? this.team !== o.team : this !== o; }
  spawnAt(p) {
    this.x = p.x; this.z = p.z; this.y = groundAt(p.x, p.z, 0.4, 5); this.yaw = rand(0, 6.28); this.hp = this.maxHp; this.alive = true; this.stance = 0; this.slideT = 0; this.rollT = 0; this.hopT = 0; this.lastHurtT = -99; this.state = 'ROAM'; this.target = null; this.path = null; this.goal = null; this.deadT = 0; this.root.visible = true; this.root.scale.setScalar(this.rig.sc); this.rig.reset(); driveRig(this.rig, 0);
    if (this.gun) G.scene.remove(this.gun); this.wid = pick(this.A.weapons); this.gun = makeGun(this.wid); this.gun.traverse((o) => { if (o.isMesh) o.castShadow = true; }); G.scene.add(this.gun); this.fireCd = 0.5; this.invuln = 1.5; this.ammo = WEAPONS[this.wid].mag; this.reloading = 0;
  }
  pickGoal() {
    const m = G.match; let g; const r = Math.random();
    if (this.hunt && m.player.alive) { g = { x: m.player.pos.x + rand(-8, 8), z: m.player.pos.z + rand(-8, 8) }; this.goal = g; this.path = navPath(this.x, this.z, g.x, g.z); this.pi = 0; if (!this.path) this.goal = null; return; }
    if (this.post) { const p = this.post, a = rand(0, 6.28), rd = rand(0, p.r || 3); g = { x: p.x + Math.cos(a) * rd, z: p.z + Math.sin(a) * rd }; this.goal = g; this.path = navPath(this.x, this.z, g.x, g.z); this.pi = 0; if (!this.path) this.goal = null; return; }
    if (r < 0.5 && HOTSPOTS.length) { let pool = HOTSPOTS; if (m.mode.teams) pool = HOTSPOTS.filter((h) => this.team === 'blue' ? h.x > -30 : h.x < 30); g = pick(pool.length ? pool : HOTSPOTS); }
    else if (r < 0.75 && m.player.alive && this.isEnemyOf(m.player)) { g = { x: m.player.pos.x + rand(-14, 14), z: m.player.pos.z + rand(-14, 14) }; }
    else g = randomNavPoint(); this.goal = g; this.path = navPath(this.x, this.z, g.x, g.z); this.pi = 0; if (!this.path) this.goal = null;
  }
  hear(x, z) { if (this.state === 'COMBAT' || !this.alive) return; if (Math.random() < 0.7) { this.goal = { x: x + rand(-6, 6), z: z + rand(-6, 6) }; this.path = navPath(this.x, this.z, this.goal.x, this.goal.z); this.pi = 0; this.state = 'SEARCH'; this.idleT = 0; } }
  perceive() {
    const m = G.match, D = DIFFS[G.profile.diff], eye = this.y + this.eyeH; let best = null, bd = 1e9, fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    for (const t of m.combatants()) {
      if (t === this || !t.alive && t.alive !== undefined || !this.isEnemyOf(t)) continue; const tx = t.pos ? t.pos.x : t.x, tz = t.pos ? t.pos.z : t.z, ty = t.pos ? t.pos.y : t.y;
      const dx = tx - this.x, dz = tz - this.z, d = hyp(dx, dz); if (d > D.sight || d > bd) continue; const engaged = G.t - this.seenT < 2.5; if (!engaged && (dx * fx + dz * fz) / d < 0.25 && d > 6) continue;
      if (t === m.player && m.player.perks.has('ghost') && d > 40) continue;
      if (losClear(this.x, eye, this.z, tx, ty + 1.25, tz)) { best = t; bd = d; }
    }
    if (best) { if (this.target !== best || G.t - this.seenT > 1.5) { this.react = G.t + DIFFS[G.profile.diff].react * rand(0.7, 1.3); } this.target = best; this.seenT = G.t; this.lastSeen = { x: best.pos ? best.pos.x : best.x, z: best.pos ? best.pos.z : best.z }; this.pingT = 0.6; }
  }
  think() {
    this.perceive(); const t = this.target;
    if (t && G.t - this.seenT < 0.5 && t.alive) { if (this.state !== 'COMBAT') { this.state = 'COMBAT'; this.path = null; this.repathT = 0; if (G.match.onSpotted) G.match.onSpotted(this); } }
    else if (this.state === 'COMBAT') { this.state = 'SEARCH'; this.goal = this.lastSeen; if (this.goal) { this.path = navPath(this.x, this.z, this.goal.x, this.goal.z); this.pi = 0; } this.target = null; this.idleT = 0; }
    if (this.state === 'ROAM' && (!this.path || this.pi >= this.path.length)) { if (this.post && !this.hunt) { this.holdT = (this.holdT || 0) + 0.25; if (this.holdT > (this.holdMax || 2)) { this.holdT = 0; this.holdMax = rand(2.5, 7); this.pickGoal(); } } else this.pickGoal(); }
    if (this.state === 'SEARCH' && (!this.path || this.pi >= this.path.length)) { this.idleT += 0.25; if (this.idleT > 2.2) { this.state = 'ROAM'; this.path = null; } }
  }
  damage(amt, by, head) {
    if (!this.alive || this.invuln > 0) return false;
    if (by) { const bx = by.pos ? by.pos.x : by.x, bz = by.pos ? by.pos.z : by.z, dx = bx - this.x, dz = bz - this.z, dl = hyp(dx, dz) || 1, front = (-Math.sin(this.yaw) * dx - Math.cos(this.yaw) * dz) / dl;
      if (this.traits.has('shield') && front > 0.3 && !head) { amt *= 0.2; G.fx && G.fx.spark && G.fx.spark(V3(this.x - Math.sin(this.yaw) * 0.6, this.y + 1.2, this.z - Math.cos(this.yaw) * 0.6)); }
      if (this.traits.has('armor') && !head) amt *= this.traits.has('boss') ? 0.6 : 0.75; this.rig.hit(Math.sign(front) || 1); }
    this.hp -= amt; this.hit = 0.12; this.lastHurtT = G.t;
    if (this.traits.has('roll') && this.rollCd <= 0 && this.rollT <= 0 && this.hp > 0 && Math.random() < 0.45) { this.rollT = 0.55; this.rollCd = rand(2.4, 4); this.rollSide = Math.random() < 0.5 ? -1 : 1; this.rig.doAct('roll', 0.55, { side: this.rollSide }); }
    if (by && this.state !== 'COMBAT') { const bx = by.pos ? by.pos.x : by.x, bz = by.pos ? by.pos.z : by.z; this.goal = { x: bx, z: bz }; this.path = navPath(this.x, this.z, bx, bz); this.pi = 0; this.state = 'SEARCH'; this.seenT = G.t; this.target = by; this.react = G.t + 0.25; }
    if (this.hp <= 0) { this.die(by, head); return true; } return false;
  }
  die(by, head) { this.alive = false; this.deadT = 0; this.deaths++; { let v = (Math.random() * 4) | 0; if (by) { const bx = by.pos ? by.pos.x : by.x, bz = by.pos ? by.pos.z : by.z, dl = hyp(bx - this.x, bz - this.z) || 1, front = (-Math.sin(this.yaw) * (bx - this.x) - Math.cos(this.yaw) * (bz - this.z)) / dl; v = front > 0.4 ? (Math.random() < 0.8 ? 0 : 3) : front < -0.4 ? 1 : 2; } this.rig.die(v); } this.state = 'DEAD'; if (by === G.match.player) { /* kill counted by match */ } else if (by && by.kills !== undefined) by.kills++; G.match.onBotDown(this, by, head); }
  update(dt) {
    const m = G.match, D = DIFFS[G.profile.diff];
    if (!this.alive) { this.deadT += dt; if (this.deadT > 1.0) { const k = clamp((this.deadT - 1.0) / 0.6, 0, 1); this.root.scale.setScalar(this.rig.sc * (1 - k)); if (k >= 1) { this.root.visible = false; if (this.gun) this.gun.visible = false; } } this.rig.update(dt); if (this.gun && this.deadT < 1.6) this.alignGun(); if (G.t > this.respawnAt && this.respawnAt > 0 && m.running) { m.respawnBot(this); } return; }
    this.invuln = Math.max(0, (this.invuln || 0) - dt); this.hit = Math.max(0, this.hit - dt); this.pingT = Math.max(0, this.pingT - dt); this.fireCd = Math.max(0, this.fireCd - dt);
    this.thinkT -= dt; if (this.thinkT <= 0) { this.thinkT = 0.22 + Math.random() * 0.08; this.think(); }
    let mvx = 0, mvz = 0, speed = 0, faceT = null;
    if (this.state === 'COMBAT' && this.target) {
      const t = this.target, tx = t.pos ? t.pos.x : t.x, tz = t.pos ? t.pos.z : t.z, dx = tx - this.x, dz = tz - this.z, d = hyp(dx, dz) || 1, w = WEAPONS[this.wid], pref = Math.min(w.range * 0.4, 26);
      faceT = Math.atan2(-dx, -dz); this.strafeT -= dt; if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = rand(0.9, 2.2); }
      if (d > pref + 6) { this.repathT -= dt; if (this.repathT <= 0 || !this.path) { this.path = navPath(this.x, this.z, tx, tz); this.pi = 0; this.repathT = 1.4; } if (this.path && this.pi < this.path.length) { const wp = this.path[this.pi], ex = wp.x - this.x, ez = wp.z - this.z, el = hyp(ex, ez); if (el < 1.0) this.pi++; else { mvx = ex / el; mvz = ez / el; speed = 4.2; } } }
      else if (d < pref - 7) { mvx = -dx / d; mvz = -dz / d; speed = 3.2; }
      else { mvx = -dz / d * this.strafe; mvz = dx / d * this.strafe; speed = 2.6; }
      this.aimAt(t, dt, D);
    } else if (this.path && this.pi < this.path.length) {
      const wp = this.path[this.pi], ex = wp.x - this.x, ez = wp.z - this.z, el = hyp(ex, ez); if (el < 1.1) this.pi++; else { mvx = ex / el; mvz = ez / el; speed = this.state === 'SEARCH' ? 4.6 : this.post && !this.hunt ? 2.3 : 5.0; faceT = Math.atan2(-mvx, -mvz); }
    }
    // stance + tricks
    const combat = this.state === 'COMBAT'; this.rollCd -= dt; this.hopT = Math.max(0, this.hopT - dt);
    if (this.traits.has('prone') || this.traits.has('crouch')) { this.stanceT -= dt; if (combat) { const far = this.target && hyp(this.target.x - this.x, this.target.z - this.z) > 24; if (this.stanceT <= 0) { this.stance = far && this.traits.has('prone') ? 2 : 1; this.stanceT = rand(1.5, 3); } } else if (this.stanceT <= 0) { this.stance = 0; this.stanceT = 0.5; } }
    else if (combat && !this.traits.has('boss')) { this.stanceT -= dt; if (this.stanceT <= 0) { this.stance = Math.random() < 0.18 ? 1 : 0; this.stanceT = rand(1.2, 3); } } else this.stance = 0;
    if (this.traits.has('hop') && combat && this.hopT <= 0 && this.slideT <= 0 && Math.random() < dt * 0.35) this.hopT = 0.6;
    if (this.traits.has('slide') && this.slideT <= 0 && this.rollT <= 0 && this.moveSp > 4 && combat && this.target && hyp(this.target.x - this.x, this.target.z - this.z) > 9 && Math.random() < dt * 0.22) { this.slideT = 0.7; this.sdx = -Math.sin(this.yaw); this.sdz = -Math.cos(this.yaw); }
    speed *= this.spdK * (this.stance === 2 ? 0.3 : this.stance === 1 ? 0.62 : 1);
    if (this.slideT > 0) { this.slideT -= dt; const k = this.slideT / 0.7; mvx = this.sdx; mvz = this.sdz; speed = 3 + 7.5 * k; faceT = null; }
    if (this.rollT > 0) { this.rollT -= dt; const tx = this.target ? this.target.x - this.x : -Math.sin(this.yaw), tz = this.target ? this.target.z - this.z : -Math.cos(this.yaw), tl = hyp(tx, tz) || 1; mvx = -tz / tl * this.rollSide; mvz = tx / tl * this.rollSide; speed = 8.5; this.invuln = Math.max(this.invuln || 0, 0.2); }
    if (this.traits.has('heal')) { this.healT -= dt; if (this.healT <= 0) { this.healT = 0.5; if (G.t - this.lastHurtT > 3) this.hp = Math.min(this.maxHp, this.hp + 3); for (const o of G.bots) if (o !== this && o.alive && o.team === this.team && o.hp < o.maxHp && hyp(o.x - this.x, o.z - this.z) < 9) o.hp = Math.min(o.maxHp, o.hp + 5); } }
    if (faceT !== null) this.yaw = dampAngle(this.yaw, faceT, this.state === 'COMBAT' ? 10 : 7, dt);
    if (speed > 0) {
      const nx = this.x + mvx * speed * dt, nz = this.z + mvz * speed * dt, g0 = groundAt(this.x, this.z, 0.4, this.y), res = resolveXZ(nx, nz, 0.4, g0, 1.7); this.x = res.x; this.z = res.z;
      // separation from other bots
      for (const o of G.bots) { if (o === this || !o.alive) continue; const ox = this.x - o.x, oz = this.z - o.z, od = hyp(ox, oz); if (od < 0.8 && od > 0.001) { this.x += ox / od * (0.8 - od) * 0.5; this.z += oz / od * (0.8 - od) * 0.5; } }
    }
    this.y = damp(this.y, groundAt(this.x, this.z, 0.4, this.y + 0.1), 18, dt);
    this.moveSp = damp(this.moveSp, speed, 10, dt);
    // stuck watchdog
    this.stuckT += dt; if (this.stuckT > 1.6) { if (speed > 0 && hyp(this.x - this.lastPos.x, this.z - this.lastPos.z) < 0.5) { this.path = null; if (this.state !== 'COMBAT') this.state = 'ROAM'; this.goal = null; } this.lastPos = { x: this.x, z: this.z }; this.stuckT = 0; }
    // shooting
    if (this.state === 'COMBAT' && this.target && this.target.alive && G.t > this.react) this.tryShoot(dt, D);
    // animation
    const r = this.rig, sy_ = Math.sin(this.yaw), cy_ = Math.cos(this.yaw), cmb = this.state === 'COMBAT';
    this._vx = damp(this._vx, mvx * speed, 10, dt); this._vz = damp(this._vz, mvz * speed, 10, dt);
    const hopK = this.hopT > 0 ? Math.sin((1 - this.hopT / 0.6) * Math.PI) : 0, low = this.slideT > 0 ? 0.45 : this.stance === 2 ? 0.36 : this.stance === 1 ? 0.72 : 1, sc_ = this.A.scale;
    this.hgt = 1.75 * sc_ * low; this.eyeH = 1.6 * sc_ * (this.slideT > 0 ? 0.45 : this.stance === 2 ? 0.3 : this.stance === 1 ? 0.68 : 1); this.rad = 0.4 * Math.max(1, this.A.bulk * 0.92); this.headR = 0.2 * Math.max(0.9, sc_); this.headDrop = 0.13 * sc_;
    driveRig(r, this.moveSp, { fwd: -(this._vx * sy_ + this._vz * cy_), rgt: this._vx * cy_ - this._vz * sy_, crouch: this.stance === 1, prone: this.stance === 2, slide: this.slideT > 0, air: this.hopT > 0, vy: this.hopT > 0 ? (this.hopT > 0.3 ? 4 : -4) : 0, sprint: !cmb && speed > 4.6, aim: cmb, ads: cmb ? 0.55 : 0, pitch: cmb ? this.aimPitch : 0 });
    r.rel = this.reloading > 0 ? clamp(1 - this.reloading / Math.max(0.5, WEAPONS[this.wid].reload * 1.1), 0, 1) : 0;
    const dCam = G.camera ? hyp(this.x - G.camera.position.x, this.z - G.camera.position.z) : 0; this._af = (this._af || 0) + 1;
    if (dCam < 30 || this._af % (dCam < 60 ? 2 : 4) === 0) { r.update(dt * (dCam < 30 ? 1 : dCam < 60 ? 2 : 4)); this.root.position.set(this.x, this.y + hopK * 0.85, this.z); this.root.rotation.y = this.yaw; this.alignGun(); }
    else { this.root.position.set(this.x, this.y + hopK * 0.85, this.z); this.root.rotation.y = this.yaw; }
    if (this.tag) this.tag.visible = m.player.alive && hyp(this.x - m.player.pos.x, this.z - m.player.pos.z) < 60;
  }
  aimAt(t, dt, D) {
    const tx = t.pos ? t.pos.x : t.x, tz = t.pos ? t.pos.z : t.z, ty = (t.pos ? t.pos.y : t.y) + 1.2, dx = tx - this.x, dz = tz - this.z, dy = ty - (this.y + 1.45), d = hyp(dx, dz) || 1;
    this.aimYaw = dampAngle(this.aimYaw, Math.atan2(-dx, -dz), 14, dt); this.aimPitch = damp(this.aimPitch, Math.atan2(dy, d), 14, dt);
  }
  alignGun() {
    const g = this.gun; if (!g) return; g.visible = this.root.visible; if (!g.visible) return; this.root.updateMatrixWorld(true);
    const combat = this.state === 'COMBAT' && this.alive, d = G.camera ? hyp(this.x - G.camera.position.x, this.z - G.camera.position.z) : 0;
    holdGun(g, this.rig, combat ? this.aimYaw : this.yaw, combat ? this.aimPitch : 0, WEAPONS[this.wid].len, this.alive && d < 55 ? 1 : 0);
  }
  tryShoot(dt, D) {
    const w = WEAPONS[this.wid]; if (this.reloading > 0) { this.reloading -= dt; if (this.reloading <= 0) this.ammo = w.mag; return; } if (this.ammo <= 0) { this.reloading = w.reload * 1.1; return; }
    if (this.fireCd > 0) return; const t = this.target, tx = t.pos ? t.pos.x : t.x, tz = t.pos ? t.pos.z : t.z, ty = (t.pos ? t.pos.y : t.y) + 1.2, dx = tx - this.x, dz = tz - this.z, dist = hyp(dx, dz); if (dist > w.range * 1.1) return;
    if (Math.abs(angDiff(this.aimYaw, Math.atan2(-dx, -dz))) > 0.12) return;
    const org = V3(this.x - Math.sin(this.aimYaw) * 0.7, this.y + this.eyeH - 0.15, this.z - Math.cos(this.aimYaw) * 0.7), dir = V3(tx - org.x, ty - org.y, tz - org.z).normalize();
    const tmov = t.pos ? hyp(t.vx || 0, t.vz || 0) : (t.moveSp || 0), cone = (w.spread * 1.1 + (1 - D.aim) * 0.05 + (1 - D.aim) * dist * 0.0014 + tmov * 0.004) * (this.moveSp > 1 ? 1.4 : 1);
    const dmg = w.dmg * (t === G.match.player ? D.dmg : 0.55); G.match.botFire(this, org, dir, w, dmg, cone); this.ammo--;
    this.rig.fire && this.rig.fire(); this.burst--; this.fireCd = 60 / w.rpm;
    if (this.burst <= 0) { const auto = w.auto; this.burst = auto ? Math.floor(rand(3, 8)) : 1; this.fireCd += rand(0.25, 0.9) * (1.2 - D.aim) * (w.cls === 'Sniper' ? 2.5 : 1); }
  }
}
