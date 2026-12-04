/* ================================== MATCH ================================= */
class AmmoBox {
  constructor(x, y, z) {
    this.x = x; this.y = y; this.z = z; this.life = 40; this.t = rand(0, 6); this.pop = 0; const g = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.42), new THREE.MeshStandardMaterial({ color: 0x4d5a2e, roughness: 0.7, metalness: 0.3 })); crate.position.y = 0.2; crate.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.46), new THREE.MeshStandardMaterial({ color: 0x343f1f, roughness: 0.6 })); lid.position.y = 0.4;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.2), new THREE.MeshStandardMaterial({ color: 0xe6b84a, emissive: 0xe6b84a, emissiveIntensity: 0.55 })); band.position.y = 0.2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.025, 6, 28), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.04;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 12, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.position.y = 6;
    g.add(crate, lid, band, ring, beam); g.position.set(x, y, z); g.scale.setScalar(0.01); this.mesh = g; this.ring = ring; this.beam = beam; G.scene.add(g);
  }
  update(dt) { this.life -= dt; this.t += dt; this.pop = Math.min(1, this.pop + dt * 4); const s = this.pop < 1 ? 1 - Math.pow(1 - this.pop, 3) * (1 + 0.5 * (1 - this.pop)) : 1; this.mesh.scale.setScalar(Math.max(0.01, s) * (this.life < 4 ? (Math.sin(this.t * 18) > 0 ? 1 : 0.4) : 1)); this.mesh.position.y = this.y + 0.15 + Math.sin(this.t * 2.4) * 0.07; this.mesh.rotation.y += dt * 1.2; this.ring.scale.setScalar(1 + Math.sin(this.t * 4) * 0.08); }
  dispose() { G.scene.remove(this.mesh); this.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
}
class Match {
  constructor(modeId, diff) {
    this.mode = MODES[modeId]; this.modeId = modeId; this.diff = diff; this.running = false; this.time = this.mode.time; this.score = { blue: 0, red: 0 }; this.player = G.player; this.boxes = []; this.nades = []; this.uavT = 0; this.gunship = null; this.supply = []; this.over = false; this.enemyInSight = false;
    this.nBots = this.mode.teams ? 11 : 11; this.spawns = makeSpawns(); this.feed = []; this.lastKillT = -9; this.multi = 0;
    G.noise = (x, z, r, src) => this.noise(x, z, r, src);
  }
  combatants() { return [this.player, ...G.bots]; }
  start() {
    G.bots.forEach((b) => { G.scene.remove(b.root); if (b.gun) G.scene.remove(b.gun); }); G.bots = []; spawnVehicles(); const names = [...CALLSIGNS].sort(() => Math.random() - 0.5);
    const cnt = {}; for (let i = 0; i < this.nBots; i++) { const team = this.mode.teams ? (i < 5 ? 'blue' : 'red') : 'ffa' + i; const cc = cnt[team] || (cnt[team] = {}), ar = pickArch(cc); cc[ar] = (cc[ar] | 0) + 1; const b = new Bot(i, team, names[i % names.length], ar); G.bots.push(b); }
    this.player.team = this.mode.teams ? 'blue' : 'player'; this.player.id = 'p'; this.player.setLoadout(G.profile); this.spawnPlayer(true); G.bots.forEach((b) => b.spawnAt(this.pickSpawn(b.team, b))); this.running = true; G.hud.matchStart(this);
    this.supply = SUPPLY.map((s) => ({ ...s, cd: 0 })); this.banner0 = 3;
  }
  pickSpawn(team, who) {
    const enemies = this.combatants().filter((c) => c !== who && c.alive !== false && (this.mode.teams ? c.team !== team : true)); let best = null, bs = -1;
    for (let k = 0; k < 28; k++) { const p = pick(this.spawns); if (this.mode.teams && (team === 'blue' ? p.x > 20 : p.x < -20)) { if (Math.random() < 0.85) continue; } let md = 1e9; for (const e of enemies) { const ex = e.pos ? e.pos.x : e.x, ez = e.pos ? e.pos.z : e.z; md = Math.min(md, hyp(p.x - ex, p.z - ez)); } const sc = Math.min(md, 70) + Math.random() * 10; if (sc > bs) { bs = sc; best = p; } }
    return best || { x: 0, z: -42 };
  }
  spawnPlayer(first) { const p = this.pickSpawn(this.player.team, this.player); this.player.spawn(p.x, p.z, Math.atan2(-(0 - p.x), -(0 - p.z)) + Math.PI * 0 + (Math.random() - 0.5) * 0.6); this.player.crouched = false; G.hud.onRespawn && G.hud.onRespawn(); void first; }
  respawnBot(b) { b.respawnAt = 0; b.spawnAt(this.pickSpawn(b.team, b)); }
  /* ---------------------------- combat core ------------------------------ */
  isEnemy(a, b) { return this.mode.teams ? a.team !== b.team : a !== b; }
  hitscan(org, dir, w, shooter, dmgOverride) {
    const range = w.range, dmgBase = dmgOverride ?? w.dmg; let tWall = rayWorld(org.x, org.y, org.z, dir.x, dir.y, dir.z, range); const wallN = V3(RAY.nx, RAY.ny, RAY.nz); if (tWall < 0) tWall = range; const out = { hit: false, head: false, kill: false, point: V3(), n: tWall < range ? wallN : null };
    let best = null, bt = tWall;
    for (const t of this.combatants()) {
      if (t === shooter || t.alive === false || !this.isEnemy(shooter, t)) continue; const cx = t.pos ? t.pos.x : t.x, cz = t.pos ? t.pos.z : t.z, fy = t.pos ? t.pos.y : t.y, hgt = t.pos ? (t.prone ? 0.65 : lerp(1.75, 1.2, t.crouchK || 0)) : (t.hgt || 1.75), hr = t.headR || 0.2, hd = t.headDrop || 0.13, rad = t.rad || 0.4;
      const dx = org.x - cx, dz = org.z - cz, a = dir.x * dir.x + dir.z * dir.z; if (a < 1e-6) continue;
      // head sphere
      const hy = fy + hgt - hd, hx = cx - org.x, hyy = hy - org.y, hz = cz - org.z, proj = hx * dir.x + hyy * dir.y + hz * dir.z; if (proj > 0) { const d2 = hx * hx + hyy * hyy + hz * hz - proj * proj; if (d2 < hr * hr) { const th = proj - Math.sqrt(hr * hr - d2); if (th > 0 && th < bt) { bt = th; best = { t, head: true }; continue; } } }
      const b = 2 * (dir.x * dx + dir.z * dz), c = dx * dx + dz * dz - rad * rad, disc = b * b - 4 * a * c; if (disc < 0) continue; const tt = (-b - Math.sqrt(disc)) / (2 * a); if (tt < 0 || tt >= bt) continue; const y = org.y + dir.y * tt; if (y < fy || y > fy + hgt) continue; bt = tt; best = { t, head: false, low: y < fy + 0.7 };
    }
    out.point.copy(org).addScaledVector(dir, bt);
    if (best) {
      const t = best.t, fall = 1 - clamp((bt - range * 0.45) / (range * 0.9), 0, 0.45); let dmg = dmgBase * fall * (best.head ? 2.0 : best.low ? 0.85 : 1); out.hit = true; out.head = best.head; G.fx.impact(out.point, V3(-dir.x, 0.3, -dir.z).normalize(), 'flesh'); out.n = null;
      if (t === this.player) { t.hurt(dmg, shooter, 'bullet', shooter); }
      else { out.kill = t.damage(dmg, shooter, best.head); if (shooter === this.player) { this.player.stats.hits += 0; if (best.head && out.kill) this.player.stats.head++; } G.snd.flesh({ x: out.point.x, y: out.point.y, z: out.point.z }); }
    }
    return out;
  }
  botFire(bot, org, dir, w, dmg, cone) {
    const n = w.pellets > 1 ? 6 : 1, near = hyp(this.player.pos.x - bot.x, this.player.pos.z - bot.z); let hurtP = false;
    for (let p = 0; p < n; p++) {
      const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * cone, up = V3(0, 1, 0), rt = V3().crossVectors(dir, up).normalize(), u2 = V3().crossVectors(rt, dir).normalize(); const d = dir.clone().addScaledVector(rt, Math.cos(a) * r).addScaledVector(u2, Math.sin(a) * r).normalize();
      const res = this.hitscan(org, d, { ...w, range: w.range * 1.2 }, bot, dmg / (n > 1 ? 1 : 1)); G.fx.tracer(org, res.point, false); if (res.n) G.fx.impact(res.point, res.n, 'wall');
      if (!res.hit && near < 25 && !hurtP) { const toP = V3(this.player.pos.x - org.x, this.player.pos.y + 1.2 - org.y, this.player.pos.z - org.z); const proj = toP.dot(d); if (proj > 0) { const closest = toP.clone().addScaledVector(d, -proj).length(); if (closest < 1.6) { G.snd.whiz({ x: this.player.pos.x + (Math.random() - 0.5), y: this.player.pos.y + 1.4, z: this.player.pos.z }); hurtP = true; if (closest < 0.9) this.player.hurtDirs.push({ a: Math.atan2(bot.x - this.player.pos.x, bot.z - this.player.pos.z), t: 0.6 }); } } }
    }
    G.snd.shot(w.sound, { x: bot.x, y: bot.y + 1.4, z: bot.z }); G.fx.muzzle(org, dir, 0.5); bot.pingT = 2.5; this.noise(bot.x, bot.z, 48, bot.team, bot);
  }
  noise(x, z, r, src, srcBot) { for (const b of G.bots) { if (!b.alive || b === srcBot) continue; if (src === 'step' && hyp(b.x - x, b.z - z) > r) continue; const d = hyp(b.x - x, b.z - z); if (d > r) continue; if (src === b.team) continue; if (this.mode.teams && (src === 'blue' || src === 'red') && src === b.team) continue; b.hear(x, z); } }
  /* ---------------------------- events ---------------------------------- */
  onBotDown(bot, by, head) {
    bot.respawnAt = G.t + 4.5; const killerIsPlayer = by === this.player, ally = this.mode.teams && by && by.team === bot.team; if (ally) return;
    const team = by ? by.team : null; if (this.mode.teams) { if (team === 'blue') this.score.blue++; else if (team === 'red') this.score.red++; } else if (by) { by.fscore = (by.fscore || 0) + 1; }
    this.feedPush(by ? by.name || 'You' : '?', bot.name, head, by === this.player || (by && by.team === 'blue' && this.mode.teams) ? 'blue' : 'red', this.weaponOf(by));
    // ammo box
    this.boxes.push(new AmmoBox(bot.x, bot.y, bot.z));
    if (killerIsPlayer) {
      const P = this.player; P.stats.kills++; P.stats.streak++; P.stats.best = Math.max(P.stats.best, P.stats.streak); this.multi = G.t - this.lastKillT < 3.5 ? this.multi + 1 : 1; this.lastKillT = G.t; const pts = 100 + (head ? 50 : 0) + (this.multi > 1 ? this.multi * 25 : 0);
      G.hud.killBanner(pick(killMsgs), bot.name, pts, head, this.multi); G.hud.haptic([30, 30, 50]);
      const need = (n) => n - (P.perks.has('hardline') ? 1 : 0); if (P.stats.streak === need(3)) { this.uavT = 10; G.hud.banner('UAV ONLINE', 'Enemies revealed 10s'); G.snd.streak(); } if (P.stats.streak === need(6)) this.callGunship();
      if (head) G.hud.say('HEADSHOT');
    }
    this.checkEnd();
  }
  onPlayerDown(by, kind) {
    const P = this.player; this.respawnAt = G.t + 3.2; if (by && by.kills !== undefined) by.kills++; if (this.mode.teams) { if (by && by.team === 'red') this.score.red++; } else if (by) by.fscore = (by.fscore || 0) + 1;
    this.feedPush(by ? by.name : 'The fall', 'You', false, 'red', this.weaponOf(by)); G.hud.deathBanner(by ? by.name : null, kind); if (by) this.boxes.push(new AmmoBox(P.pos.x, P.pos.y, P.pos.z)); this.checkEnd();
  }
  weaponOf(who) { return who === this.player ? this.player.w.name : who && who.wid ? WEAPONS[who.wid].name : ''; }
  feedPush(a, b, head, side, w) { this.feed.unshift({ a, b, head, side, w, t: 6 }); if (this.feed.length > 5) this.feed.pop(); G.hud.feed(this.feed); }
  checkEnd() { if (this.over) return; const lim = this.mode.limit; let win = null; if (this.mode.teams) { if (this.score.blue >= lim) win = true; else if (this.score.red >= lim) win = false; } else { const me = this.player.stats.kills; const top = Math.max(0, ...G.bots.map((b) => b.fscore || 0)); if (me >= lim) win = true; else if (top >= lim) win = false; } if (win !== null) this.end(win); }
  end(win) {
    if (this.over) return; this.over = true; this.running = false; const P = this.player, s = P.stats; if (win === undefined) { win = this.mode.teams ? this.score.blue >= this.score.red : s.kills >= Math.max(0, ...G.bots.map((b) => b.fscore || 0)); }
    const xp = s.kills * 20 + s.head * 10 + (win ? 150 : 40) + Math.floor(this.mode.time - this.time) / 6 | 0; const pr = G.profile; const lv0 = levelOf(pr.xp); pr.xp += xp; pr.kills += s.kills; pr.deaths += s.deaths; pr.matches++; if (win) pr.wins++; saveProfile();
    G.hud.endMatch({ win, xp, kills: s.kills, deaths: s.deaths, head: s.head, acc: s.shots ? Math.round(s.hits / s.shots * 100) : 0, best: s.best, lvlUp: levelOf(pr.xp) > lv0, score: this.mode.teams ? this.score : null });
  }
  /* ---------------------------- grenades --------------------------------- */
  throwGrenade(p) {
    G.camera.updateMatrixWorld(); const dir = V3(0, 0.12, -1).applyQuaternion(G.camera.quaternion).normalize(), pos = G.camera.position.clone().addScaledVector(dir, 0.6); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 8), new THREE.MeshStandardMaterial({ color: 0x2f3a24, roughness: 0.6, metalness: 0.4 })); m.position.copy(pos); G.scene.add(m);
    this.nades.push({ m, pos, vel: dir.multiplyScalar(17).add(V3(p.vx * 0.5, 2.5, p.vz * 0.5)), t: 2.4, owner: p, spin: V3(rand(-8, 8), rand(-8, 8), rand(-8, 8)) }); G.hud.say('FRAG OUT');
  }
  updateNades(dt) {
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const n = this.nades[i]; n.t -= dt; n.vel.y -= 20 * dt; const step = n.vel.clone().multiplyScalar(dt), L = step.length(); if (L > 0.0001) { const d = step.clone().divideScalar(L); const t = rayWorld(n.pos.x, n.pos.y, n.pos.z, d.x, d.y, d.z, L + 0.08); if (t >= 0) { const nn = V3(RAY.nx, RAY.ny, RAY.nz); n.pos.addScaledVector(d, Math.max(0, t - 0.05)); n.vel.reflect(nn).multiplyScalar(0.45); if (nn.y > 0.5) { n.vel.x *= 0.7; n.vel.z *= 0.7; } } else n.pos.add(step); }
      n.m.position.copy(n.pos); n.m.rotation.x += n.spin.x * dt; n.m.rotation.z += n.spin.z * dt;
      if (n.t <= 0) { this.explode(n.pos, n.owner, 7.5, 160); G.scene.remove(n.m); this.nades.splice(i, 1); }
    }
  }
  explode(p, owner, R, dmg) {
    G.fx.explosion(p, 1); G.snd.explosion({ x: p.x, y: p.y, z: p.z }); this.noise(p.x, p.z, 60, 'boom');
    for (const t of this.combatants()) { if (t.alive === false) continue; const tx = t.pos ? t.pos.x : t.x, ty = (t.pos ? t.pos.y : t.y) + 1.0, tz = t.pos ? t.pos.z : t.z, d = Math.hypot(tx - p.x, ty - p.y, tz - p.z); if (d > R) continue; if (!losClear(p.x, p.y + 0.4, p.z, tx, ty, tz)) { if (d > R * 0.4) continue; } const self = t === owner, k = (1 - d / R); const dm = dmg * k * k * (self ? 0.5 : 1) * (owner !== this.player && t === this.player ? DIFFS[G.profile.diff].dmg : 1); if (!self && owner && !this.isEnemy(owner, t)) continue; if (t === this.player) { t.hurt(dm, p, 'blast', owner); } else { const killed = t.damage(dm, owner, false); if (killed && owner === this.player) G.hud.hitMarker(true, false); else if (owner === this.player) G.hud.hitMarker(false, false); } }
  }
  /* ---------------------------- killstreak gunship ---------------------- */
  callGunship() {
    G.hud.banner('ATTACK SHIP INBOUND', '14 seconds of fire support'); G.snd.streak(); const g = G.assets.ships[2]; let obj = null; if (g) { obj = g.scene.clone(true); obj.scale.setScalar(3.2); G.scene.add(obj); }
    this.gunship = { obj, t: 14, a: rand(0, 6.28), cd: 0, pos: V3(this.player.pos.x, 34, this.player.pos.z) }; G.snd.shipFlyby({ x: this.player.pos.x, y: 30, z: this.player.pos.z });
  }
  updateGunship(dt) {
    const g = this.gunship; if (!g) return; g.t -= dt; g.a += dt * 0.35; const P = this.player, tx = P.pos.x + Math.cos(g.a) * 26, tz = P.pos.z + Math.sin(g.a) * 26; g.pos.x = damp(g.pos.x, tx, 1.5, dt); g.pos.z = damp(g.pos.z, tz, 1.5, dt); g.pos.y = 34 + Math.sin(g.a * 2) * 2;
    if (g.obj) { g.obj.position.copy(g.pos); g.obj.rotation.y = -g.a + Math.PI; }
    g.cd -= dt; if (g.cd <= 0) { g.cd = 0.45; const tg = G.bots.filter((b) => b.alive && this.isEnemy(P, b) && hyp(b.x - g.pos.x, b.z - g.pos.z) < 62 && losClear(g.pos.x, g.pos.y - 2, g.pos.z, b.x, b.y + 1.3, b.z)).sort((a, b) => hyp(a.x - g.pos.x, a.z - g.pos.z) - hyp(b.x - g.pos.x, b.z - g.pos.z))[0]; if (tg) { for (let i = 0; i < 3; i++) setTimeout(() => { if (!tg.alive) return; G.fx.tracer(V3(g.pos.x, g.pos.y - 1.5, g.pos.z), V3(tg.x + rand(-0.4, 0.4), tg.y + 1.0, tg.z + rand(-0.4, 0.4)), false); G.snd.shot('ar', { x: g.pos.x, y: g.pos.y, z: g.pos.z }); }, i * 90); setTimeout(() => { if (tg.alive) { const k = tg.damage(70, P, false); G.fx.impact(V3(tg.x, tg.y + 1, tg.z), V3(0, 1, 0), 'flesh'); if (k) G.hud.hitMarker(true, false); } }, 200); } }
    if (g.t <= 0) { if (g.obj) { G.scene.remove(g.obj); } this.gunship = null; }
  }
  /* ------------------------------- update -------------------------------- */
  update(dt) {
    const P = this.player;
    if (this.running) { this.time = Math.max(0, this.time - dt); if (this.time <= 0) this.end(undefined); }
    P.update(dt); for (const b of G.bots) b.update(dt);
    if (!P.alive && this.running && G.t > this.respawnAt && this.respawnAt > 0) { this.respawnAt = 0; this.spawnPlayer(); G.hud.onRespawn && G.hud.onRespawn(); }
    this.updateNades(dt); this.updateGunship(dt); this.uavT = Math.max(0, this.uavT - dt);
    // ammo boxes
    for (let i = this.boxes.length - 1; i >= 0; i--) { const b = this.boxes[i]; b.update(dt); if (P.alive && Math.abs(P.pos.y - b.y) < 2 && hyp(P.pos.x - b.x, P.pos.z - b.z) < 1.5) { P.addAmmo(); b.dispose(); this.boxes.splice(i, 1); continue; } if (b.life <= 0) { b.dispose(); this.boxes.splice(i, 1); } }
    for (const s of this.supply) { s.cd = Math.max(0, s.cd - dt); if (s.cd <= 0 && P.alive && Math.abs(P.pos.y - s.y) < 2 && hyp(P.pos.x - s.x, P.pos.z - s.z) < 1.4) { P.addAmmo(0.8); s.cd = 40; } }
    // does the player see an enemy (autofire / assist)
    this.enemyInSight = false; for (const b of G.bots) if (b.alive && this.isEnemy(P, b) && b.root.visible) { const d = hyp(b.x - P.pos.x, b.z - P.pos.z); if (d < 45 && losClear(G.camera.position.x, G.camera.position.y, G.camera.position.z, b.x, b.y + 1.3, b.z)) { this.enemyInSight = true; break; } }
    for (const f of this.feed) f.t -= dt; if (this.feed.length && this.feed[this.feed.length - 1].t <= 0) { this.feed.pop(); G.hud.feed(this.feed); }
    updateSun(P.pos.x, P.pos.z);
  }
  dispose() { this.boxes.forEach((b) => b.dispose()); this.boxes = []; this.nades.forEach((n) => G.scene.remove(n.m)); this.nades = []; if (this.gunship && this.gunship.obj) G.scene.remove(this.gunship.obj); G.bots.forEach((b) => { G.scene.remove(b.root); if (b.gun) G.scene.remove(b.gun); }); G.bots = []; G.noise = null; disposeVehicles(); }
}
