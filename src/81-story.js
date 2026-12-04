/* ============================ STORY MODE ENGINE ============================= */
ARCH.general = Object.assign({}, ARCH.juggernaut, { name: 'General', w: 0, hp: 1250, spd: 0.82, weapons: ['ar1', 'bullpup'], traits: ['armor', 'boss', 'heal'], look: Object.assign({}, ARCH.juggernaut.look, { hatC: '#6a1a1a', vestC: '#6a1a1a' }) });
const BOSS_NAMES = { boss: ['WARDEN', 'HARBOUR MASTER', 'COLONEL RHODE'], general: ['GENERAL VOSS'] };
const SW = { on: false, saved: null, root: null, look0: null };

function storyEnter(def) {
  if (SW.on) storyLeave();
  SW.saved = { col: COL.slice(), grid: GRID.map((l) => l.slice()), signs: SIGNS.slice(), ships: SHIP_SPOTS.slice(), cars: CAR_SPOTS.slice(), veh: VEH_SPOTS.slice(), supply: SUPPLY.slice(), chunks: CHUNKS.slice(), nav: Object.assign({}, NAV), half: CFG.HALF, hot: HOTSPOTS, world: G.world, mm: MM.img };
  COL.length = 0; for (const l of GRID) l.length = 0; SIGNS.length = 0; SHIP_SPOTS.length = 0; CAR_SPOTS.length = 0; VEH_SPOTS.length = 0; SUPPLY.length = 0; CHUNKS.length = 0; for (const k of Object.keys(ACC)) delete ACC[k];
  if (G.world && G.world.root) G.world.root.visible = false;
  CFG.HALF = def.half; NAV.seeds = null; G.storyLive = true; SW.on = true;
  const M = def.build(); def._M = M;
  NAV.seeds = M.navSeeds; buildNav(); NAV.cap = 30000; NAV.hw = 1.5; mFinalize(M); finalizeWorld(); SW.root = G.world.root; HOTSPOTS = []; buildMinimapImage();
  for (const v of M.veh) VEH_SPOTS.push(v);
  storyLook(def.look);
  return M;
}
function storyEnv(k) { for (const m of Object.values(MAT)) { if (m.envMapIntensity === undefined) continue; if (m.userData._env0 === undefined) m.userData._env0 = m.envMapIntensity; m.envMapIntensity = m.userData._env0 * k; } }
function storyLook(look) {
  const s = G.scene; if (!s.fog || !look) return;
  if (!SW.look0) SW.look0 = { fog: s.fog.color.getHex(), fogD: s.fog.density, hemi: hemi.intensity, sun: sunLight.intensity, sunC: sunLight.color.getHex(), dim: skyMesh.material.uniforms.dim.value, hemiC: hemi.color.getHex() };
  const L0 = SW.look0; s.fog.color.setHex(look.fog !== undefined ? look.fog : L0.fog); s.fog.density = look.fogD !== undefined ? look.fogD : L0.fogD;
  hemi.intensity = L0.hemi * (look.hemi !== undefined ? look.hemi : 1); sunLight.intensity = L0.sun * (look.sun !== undefined ? look.sun : 1); sunLight.color.setHex(look.sunC !== undefined ? look.sunC : L0.sunC); storyEnv(look.env !== undefined ? look.env : 1); skyMesh.material.uniforms.dim.value = look.dim !== undefined ? look.dim : 1;
}
function storyLeave() {
  G.storyMission = null; if (!SW.on) return; SW.on = false; G.storyLive = false;
  if (SW.root) { G.scene.remove(SW.root); SW.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map && !o.material.userData.keep) { try { o.material.map.dispose(); } catch {} } }); SW.root = null; }
  const sv = SW.saved; if (sv) {
    COL.length = 0; for (const b of sv.col) COL.push(b); GRID.forEach((l, i) => { l.length = 0; for (const b of sv.grid[i]) l.push(b); });
    SIGNS.length = 0; sv.signs.forEach((x) => SIGNS.push(x)); SHIP_SPOTS.length = 0; sv.ships.forEach((x) => SHIP_SPOTS.push(x)); CAR_SPOTS.length = 0; sv.cars.forEach((x) => CAR_SPOTS.push(x)); VEH_SPOTS.length = 0; sv.veh.forEach((x) => VEH_SPOTS.push(x)); SUPPLY.length = 0; sv.supply.forEach((x) => SUPPLY.push(x)); CHUNKS.length = 0; sv.chunks.forEach((x) => CHUNKS.push(x));
    Object.assign(NAV, sv.nav); NAV.cap = undefined; NAV.hw = undefined; NAV.seeds = sv.nav.seeds; CFG.HALF = sv.half; HOTSPOTS = sv.hot; G.world = sv.world; MM.img = sv.mm; if (G.world && G.world.root) G.world.root.visible = true; SW.saved = null;
  }
  if (SW.look0 && G.scene.fog) { const L0 = SW.look0; G.scene.fog.color.setHex(L0.fog); G.scene.fog.density = L0.fogD; hemi.intensity = L0.hemi; sunLight.intensity = L0.sun; sunLight.color.setHex(L0.sunC); storyEnv(1); skyMesh.material.uniforms.dim.value = L0.dim; }
}
async function startStory(id) {
  const def = MISSIONS.find((m) => m.id === id); if (!def) return; if (G.needReload) { location.reload(); return; }
  const boot = document.getElementById('boot'), msg = document.getElementById('bootmsg'), bar = document.getElementById('bootbar'); closeModal();
  if (G.match) { G.match.dispose(); G.match = null; }
  if (boot) { boot.classList.remove('hide'); if (msg) msg.textContent = 'Building mission ' + id + ': ' + def.name + '…'; if (bar) bar.style.width = '50%'; } await new Promise((r) => setTimeout(r, 60));
  try { storyEnter(def); G.storyMission = def; G.profile.storySel = id; saveProfile(); } catch (e) { console.error(e); if (boot) boot.classList.add('hide'); toast('Could not build mission: ' + e.message); storyLeave(); return; }
  if (boot) boot.classList.add('hide'); startMatch();
}
const storyDone = (id) => (G.profile.story && G.profile.story.done || []).includes(id);
const storyOpen = (id) => id === 1 || storyDone(id - 1) || storyDone(id);
function storyPaneHTML() {
  const p = G.profile, sel = p.storySel || 1, done = (p.story && p.story.done || []).length;
  let h = `<h3>Campaign · ${done}/${MISSIONS.length} complete</h3><div class="stlist">`;
  for (const m of MISSIONS) { const open = storyOpen(m.id), d = storyDone(m.id), best = p.story && p.story.best && p.story.best[m.id]; h += `<button class="stc ${m.id === sel ? 'sel' : ''} ${open ? '' : 'lock'}" data-story="${m.id}"><i>${m.id}</i><b>${open ? m.name : 'LOCKED'}</b><span>${open ? m.sub : 'Complete mission ' + (m.id - 1)}</span><em>${d ? '✓ ' + (best ? Math.floor(best / 60) + ':' + String(Math.floor(best % 60)).padStart(2, '0') : 'DONE') : open ? DIFFS[m.diff].name : ''}</em></button>`; }
  h += '</div>'; const m = MISSIONS.find((q) => q.id === sel) || MISSIONS[0];
  if (storyOpen(m.id)) h += `<div class="brief"><small>MISSION ${m.id} · ${DIFFS[m.diff].name.toUpperCase()} · ${m.lives} LIVES</small><h4>${m.name}</h4><p>${m.desc}</p><div class="tags">${m.tags.map((t) => `<u>${t}</u>`).join('')}</div><p class="hint">Press DEPLOY to begin. Checkpoints heal you; enemies never respawn.</p></div>`;
  return h;
}
function storyUnlockedAll() { const s = G.profile.story || (G.profile.story = { done: [], best: {} }); for (const m of MISSIONS) if (!s.done.includes(m.id)) s.done.push(m.id); saveProfile(); }

/* --------------------------- mission match ------------------------------- */
class StoryMatch extends Match {
  constructor(def) {
    super('story', def.diff); this.story = true; this.def = def; this.M = def._M; this.time = def.time; this.lives = def.lives; this.t0 = G.t; this.diff0 = G.profile.diff; G.profile.diff = def.diff;
    this.recs = []; this.kills = { all: 0 }; this.objI = -1; this.obj = null; this.fuse = null; this.planted = []; this.beacons = []; this.pending = []; this.chan = null; this.cp = null; this.checkpoint = null; this.finale = 0; this.zoneT = 0; this.strT = 0; this.hostageFx = []; this.bombFx = []; this.landed = false; this.nextCpMsg = 0; this.deaths = 0; this.alarm = 0;
  }
  start() {
    const P = this.player, M = this.M; G.bots.forEach((b) => b.detach && b.detach()); G.bots = []; spawnVehicles();
    P.team = 'blue'; P.id = 'p'; P.setLoadout(G.profile); this.recs = M.troops.map((t, i) => ({ ...t, i, alive: true, bot: null, hp: null }));
    this.supply = SUPPLY.map((s) => ({ ...s, cd: 0 })); this.hostageFx = (M.hostages || []).map((h, i) => this.makeHostage(h, i));
    this.spawnPlayer(true); this.running = true; this.banner0 = 3; G.hud.matchStart(this); this.beginObjective(0);
    for (let k = 0; k < 8; k++) this.streamTroops(true);
    G.hud.banner(this.def.name, 'Mission ' + this.def.id + ' · ' + this.def.sub);
  }
  spawnPlayer(first) {
    const P = this.player, M = this.M, s = first ? M.spawn : (this.checkpoint || M.respawn), yaw = s.yaw || 0; P.spawn(s.x, s.z, yaw);
    if (first && M.spawn.chute) { P.pos.y = M.spawn.y; P.onGround = false; P.chute = true; P.vx = -Math.sin(yaw) * 7; P.vz = -Math.cos(yaw) * 7; P.vy = -2; }
    else if (s.y !== undefined && s.y > 5) { P.pos.y = s.y + 0.05; P.onGround = false; }
    P.crouched = false; G.hud.onRespawn && G.hud.onRespawn(); this.landed = !P.chute;
  }
  /* ------------------------- troop streaming ------------------------------ */
  makeBot(r) {
    const nm = r.tag === 'general' ? BOSS_NAMES.general[0] : r.tag === 'boss' ? BOSS_NAMES.boss[(this.def.id + r.i) % 3] : CALLSIGNS[r.i % CALLSIGNS.length];
    const b = new Bot(r.i, 'red', nm, r.arch); b.rec = r; b.post = r.hunt ? null : r.post; b.hunt = !!r.hunt; G.bots.push(b); b.spawnAt({ x: r.x, z: r.z }); b.invuln = 0.3; if (r.hp) b.hp = r.hp; r.bot = b; if (r.hunt) { b.state = 'ROAM'; b.path = null; }
    return b;
  }
  streamTroops(force) {
    const P = this.player, px = P.pos.x, pz = P.pos.z; let active = 0; for (const b of G.bots) if (b.alive) active++; let made = 0; const CAP = 18;
    for (const r of this.recs) {
      if (!r.alive) continue; const d = hyp(r.x - px, r.z - pz);
      if (!r.bot) { if ((r.hunt && active < CAP + 8 || d < 58 && active < CAP) && made < (force ? 3 : 1)) { this.makeBot(r); active++; made++; } }
      else if (r.bot.alive && !r.hunt && d > 105 && r.bot.state !== 'COMBAT' && G.t - r.bot.seenT > 6) { r.x = r.bot.x; r.z = r.bot.z; r.hp = r.bot.hp; r.bot.detach(); const k = G.bots.indexOf(r.bot); if (k >= 0) G.bots.splice(k, 1); r.bot = null; active--; }
    }
    for (let i = G.bots.length - 1; i >= 0; i--) { const b = G.bots[i]; if (!b.alive && b.deadT > 2.6) { if (b.rec) b.rec.bot = null; b.detach(); G.bots.splice(i, 1); } }
  }
  onSpotted(bot) { if (G.t - this.alarm < 4) return; this.alarm = G.t; const P = this.player; for (const o of G.bots) { if (o === bot || !o.alive || o.state === 'COMBAT') continue; if (hyp(o.x - bot.x, o.z - bot.z) < 24) { o.hear(P.pos.x, P.pos.z); } } }
  onBotDown(bot, by, head) { const rec = bot.rec; super.onBotDown(bot, by, head); bot.respawnAt = 0; if (rec) { rec.alive = false; rec.bot = null; this.kills.all++; this.kills[rec.tag] = (this.kills[rec.tag] || 0) + 1; } }
  checkEnd() {}
  noise(x, z, r, src, srcBot) { super.noise(x, z, r * 0.6, src, srcBot); }
  remaining(tag) { let n = 0; for (const r of this.recs) if (r.alive && (!tag || r.tag === tag)) n++; return n; }
  spawnWaves(list) {
    for (const w of list) { if (w.delay) { this.pending.push({ t: G.t + w.delay, w }); continue; } this.spawnWave(w); }
  }
  spawnWave(w) {
    const R = Math.random; let n = 0; for (let k = 0; k < w.n; k++) { const at = w.at[k % w.at.length], x = at.x + (R() - 0.5) * 8, z = at.z + (R() - 0.5) * 8; if (!navFree(x, z)) continue; this.recs.push({ x, z, arch: armyPick(R, w.tier), tag: w.tag || 'wave', post: null, hunt: true, i: 500 + this.recs.length, alive: true, bot: null, hp: null }); n++; }
    if (n) G.hud.say('REINFORCEMENTS!');
  }
  /* ----------------------------- objectives ------------------------------- */
  beginObjective(i) {
    this.objI = i; const o = this.M.objs[i]; if (!o) { this.winMission(); return; }
    this.obj = Object.assign({}, o, { sites: o.sites ? o.sites.map((s) => ({ ...s, done: false })) : null }); this.zoneT = 0; this.chan = null; this.clearBeacons(); this.makeBeacons();
    if (o.onStart) this.spawnWaves(o.onStart); G.hud.banner('OBJECTIVE ' + (i + 1) + '/' + this.M.objs.length, o.label); G.snd.ui('go');
  }
  completeObjective() {
    const o = this.obj; if (!o) return; G.hud.haptic([40, 40, 80]); G.snd.streak();
    if (o.act === 'plant') { this.fuse = o.fuse || 90; this.planted = o.sites.map((s) => ({ x: s.x, z: s.z, y: s.y })); G.hud.banner('BOMB ARMED', 'Detonation in ' + this.fuse + ' seconds — GET OUT!'); }
    if (o.onDone) this.spawnWaves(o.onDone); const P = this.player; if (P.alive && !P.veh && this.objI + 1 < this.M.objs.length && !this.fuse) this.checkpoint = { x: P.pos.x, z: P.pos.z, yaw: P.yaw, y: P.pos.y };
    this.beginObjective(this.objI + 1);
  }
  makeBeacons() {
    const o = this.obj; if (!o) return; const mk = (x, z, y, r, col) => { const g = new THREE.Group(), beam = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12 + 0.35, r * 0.12 + 0.35, 60, 12, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); beam.position.y = 30;
      const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.88, r, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(beam, ring); g.position.set(x, y, z); G.scene.add(g); this.beacons.push({ g, x, z, ring, beam }); };
    if (o.t === 'use') for (const s of o.sites) mk(s.x, s.z, s.y !== undefined ? s.y : groundAt(s.x, s.z, 0.5, 3), 1.8, o.act === 'plant' ? 0xff5a3a : o.act === 'free' ? 0x5ad0ff : 0xffd23a);
    else if (o.t === 'zone') mk(o.at.x, o.at.z, o.y !== undefined ? o.y : (o.at.y !== undefined ? o.at.y : groundAt(o.at.x, o.at.z, 0.5, 3)), o.r, 0x5dff8a);
  }
  clearBeacons() { for (const b of this.beacons) { G.scene.remove(b.g); b.g.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); } this.beacons = []; }
  makeHostage(h, i) {
    let rig = null; try { const look = Object.assign({}, lookOf(null), { hat: 'none', face: 'none', shirt: '#e0701c', shirtStyle: 'tee', pants: '#e0701c', vest: false, camo: 'none', comms: false }); rig = new Puppet(look, { height: 1.7 }); rig.root.position.set(h.x + 0.9, groundAt(h.x, h.z, 0.4, 3), h.z + 0.9); rig.root.rotation.y = Math.random() * 6; rig.update(0.016); G.scene.add(rig.root); } catch (e) { rig = null; }
    return { h, rig, freed: false, t: 0 };
  }
  siteNear(P) {
    const o = this.obj; if (!o || o.t !== 'use' || !P.alive || P.veh) return null; let best = null, bd = 3.6;
    for (const s of o.sites) { if (s.done) continue; const d = hyp(s.x - P.pos.x, s.z - P.pos.z); if (d < bd && (s.y === undefined || Math.abs(s.y - P.pos.y) < 3) && Math.abs(P.pos.y - groundAt(s.x, s.z, 0.5, P.pos.y + 0.5)) < 3.2) { bd = d; best = s; } } return best;
  }
  updateObjective(dt) {
    const o = this.obj, P = this.player; if (!o) return;
    if (o.t === 'kill') { const v = o.tag ? (this.kills[o.tag] || 0) : this.kills.all; o.prog = Math.min(o.n, v); if (v >= o.n) this.completeObjective(); return; }
    if (o.t === 'use') {
      if (this.chan) { const c = this.chan, s = c.s, d = hyp(s.x - P.pos.x, s.z - P.pos.z); if (!P.alive || d > 4.2 || P.veh) { this.chan = null; G.hud.say('INTERRUPTED'); } else { c.t += dt; if (c.t >= o.hold) { s.done = true; this.chan = null; this.onSiteDone(o, s); if (o.sites.every((q) => q.done)) { this.completeObjective(); return; } } } }
      o.prog = o.sites.filter((s) => s.done).length; return;
    }
    if (o.t === 'zone') {
      const a = o.at, inZ = P.alive && hyp(P.pos.x - a.x, P.pos.z - a.z) < o.r && (o.y === undefined || Math.abs(P.pos.y - o.y) < 3.5) && (!o.veh || !!P.veh);
      if (inZ) { this.zoneT += dt; if (this.zoneT >= (o.hold || 0.05)) { this.completeObjective(); return; } } else this.zoneT = Math.max(0, this.zoneT - dt * 0.5);
      o.prog = this.zoneT;
    }
  }
  onSiteDone(o, s) {
    G.snd.ui('go'); G.hud.haptic([30, 30, 30]); const names = { plant: 'CHARGE PLANTED', sabotage: 'PUMP DISABLED', free: 'HOSTAGE FREED', intel: 'DATA SECURED' }; G.hud.banner(names[o.act] || 'DONE', s.name || '');
    if (o.act === 'plant') { const y = s.y !== undefined ? s.y : groundAt(s.x, s.z, 0.5, 3), g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.55), new THREE.MeshStandardMaterial({ color: 0x2a2f2a, roughness: 0.6, metalness: 0.4 }))); const led = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.16), new THREE.MeshBasicMaterial({ color: 0xff2a1a })); led.position.set(0.2, 0.24, 0); g.add(led); g.position.set(s.x, y + 0.2, s.z); G.scene.add(g); this.bombFx.push({ g, led }); }
    if (o.act === 'free') { const hf = this.hostageFx.find((q) => !q.freed && q.h.x === s.x && q.h.z === s.z); if (hf) hf.freed = true; }
  }
  tryUse() {
    if (!IN.use || !this.player.alive) return; const s = this.siteNear(this.player); if (!s || this.chan) return; IN.use = false; this.chan = { s, t: 0 }; G.snd.ui('tap'); G.hud.say(this.obj.act === 'plant' ? 'PLANTING…' : this.obj.act === 'free' ? 'CUTTING BONDS…' : 'WORKING…');
  }
  /* ------------------------------ life cycle ------------------------------- */
  onPlayerDown(by, kind) {
    const P = this.player; this.deaths++; this.lives--; if (by && by.kills !== undefined) by.kills++; this.feedPush(by ? by.name : 'The blast', 'You', false, 'red', this.weaponOf(by)); G.hud.deathBanner(by ? by.name : null, kind); if (this.chan) this.chan = null;
    if (kind === 'blast' || this.lives <= 0) { this.respawnAt = 0; setTimeout(() => this.finish(false, kind === 'blast' ? 'You were caught in the blast.' : 'Out of lives.'), 1800); this.running = false; return; }
    this.respawnAt = G.t + 3.2; G.hud.banner('LIVES LEFT: ' + this.lives, 'Respawning at the last checkpoint');
  }
  detonate(success) {
    const pts = this.planted.length ? this.planted : []; pts.forEach((p, i) => setTimeout(() => { if (!G.match || G.match !== this) return; const pos = V3(p.x, (p.y || 0) + 1.5, p.z); G.fx.explosion(pos, 3); G.snd.explosion({ x: pos.x, y: pos.y, z: pos.z }); G.fx.shake = 1.4; }, i * 350 + 100));
    if (!success) { const P = this.player; for (const p of pts) if (P.alive && hyp(P.pos.x - p.x, P.pos.z - p.z) < 48) { P.hurt(9999, null, 'blast'); break; } }
  }
  winMission() { if (this.over || this.finale > 0) return; this.finale = this.fuse !== null ? 2.8 : 0.4; this.running = true; if (this.fuse !== null) { this.detonate(true); G.hud.banner('BOOM', 'Target destroyed'); } this.fuse = null; }
  failMission(why) { if (this.over) return; if (this.fuse !== null && this.fuse <= 0) this.detonate(false); this.running = false; setTimeout(() => this.finish(false, why), this.fuse !== null ? 1600 : 200); this.over = true; }
  end() { if (this.over) return; this.over = true; this.running = false; this.finish(false, 'Time ran out.'); }
  finish(win, why) {
    if (this.over && this.done) return; this.over = true; this.done = true; this.running = false; const P = this.player, s = P.stats, secs = Math.round(G.t - this.t0), pr = G.profile; let xp = 0, next = false;
    if (win) { xp = 400 + this.def.id * 150 + s.kills * 10 - this.deaths * 40; xp = Math.max(100, xp); pr.xp += xp; const st = pr.story || (pr.story = { done: [], best: {} }); if (!st.done.includes(this.def.id)) st.done.push(this.def.id); if (!st.best[this.def.id] || secs < st.best[this.def.id]) st.best[this.def.id] = secs; pr.kills += s.kills; pr.deaths += s.deaths; next = this.def.id < MISSIONS.length; pr.storySel = next ? this.def.id + 1 : this.def.id; saveProfile(); }
    showStoryEnd({ win, why, xp, secs, kills: s.kills, deaths: this.deaths, head: s.head, def: this.def, next });
  }
  update(dt) {
    const P = this.player;
    if (this.running || this.finale > 0) { this.tryUse(); }
    if (this.running) { this.time = Math.max(0, this.time - dt); if (this.time <= 0) { this.end(); return; } }
    P.update(dt); for (const b of G.bots) b.update(dt);
    if (!P.alive && this.running && G.t > this.respawnAt && this.respawnAt > 0) { this.respawnAt = 0; this.spawnPlayer(); }
    this.updateNades(dt); this.updateGunship(dt); this.uavT = Math.max(0, this.uavT - dt);
    for (let i = this.boxes.length - 1; i >= 0; i--) { const b = this.boxes[i]; b.update(dt); if (P.alive && Math.abs(P.pos.y - b.y) < 2 && hyp(P.pos.x - b.x, P.pos.z - b.z) < 1.5) { P.addAmmo(); b.dispose(); this.boxes.splice(i, 1); continue; } if (b.life <= 0) { b.dispose(); this.boxes.splice(i, 1); } }
    for (const s of this.supply) { s.cd = Math.max(0, s.cd - dt); if (s.cd <= 0 && P.alive && Math.abs(P.pos.y - s.y) < 2 && hyp(P.pos.x - s.x, P.pos.z - s.z) < 1.4) { P.addAmmo(0.8); s.cd = 40; } }
    this.enemyInSight = false; for (const b of G.bots) if (b.alive && b.root.visible) { const d = hyp(b.x - P.pos.x, b.z - P.pos.z); if (d < 45 && losClear(G.camera.position.x, G.camera.position.y, G.camera.position.z, b.x, b.y + 1.3, b.z)) { this.enemyInSight = true; break; } }
    for (const f of this.feed) f.t -= dt; if (this.feed.length && this.feed[this.feed.length - 1].t <= 0) { this.feed.pop(); G.hud.feed(this.feed); }
    updateSun(P.pos.x, P.pos.z);
    // story logic
    this.strT -= dt; if (this.strT <= 0) { this.strT = 0.25; this.streamTroops(false); }
    for (let i = this.pending.length - 1; i >= 0; i--) if (G.t >= this.pending[i].t) { this.spawnWave(this.pending[i].w); this.pending.splice(i, 1); }
    if (this.running) {
      if (!this.landed && !P.chute && P.alive) { this.landed = true; G.hud.banner('TOUCHDOWN', 'Find a way inside'); }
      this.updateObjective(dt); this.updateCheckpoints(P);
      if (this.fuse !== null) { this.fuse -= dt; if (this.fuse <= 0) { this.fuse = 0; this.detonate(false); this.failMission('The bomb went off before you escaped.'); } }
    }
    if (this.finale > 0) { this.finale -= dt; if (this.finale <= 0) { this.running = false; this.finish(true); } }
    for (const b of this.beacons) { const k = 0.5 + Math.sin(G.t * 4) * 0.5; b.beam.material.opacity = 0.18 + k * 0.2; b.ring.material.opacity = 0.35 + k * 0.4; }
    for (const b of this.bombFx) b.led.visible = Math.sin(G.t * (this.fuse !== null && this.fuse < 20 ? 14 : 5)) > 0;
    for (const h of this.hostageFx) { if (!h.rig) continue; h.rig.update(dt); if (h.freed) { h.t += dt; h.rig.root.position.y += dt * 0.0; if (h.t > 2.4) { h.rig.root.visible = false; } } }
  }
  updateCheckpoints(P) { if (!P.alive) return; for (const c of this.M.cps) { if (c === this.cp) continue; if (hyp(P.pos.x - c.x, P.pos.z - c.z) < c.r && Math.abs(P.pos.y - groundAt(c.x, c.z, 0.5, P.pos.y + 0.5)) < 2.5) { this.cp = c; this.checkpoint = { x: c.x, z: c.z, yaw: P.yaw }; P.hp = P.maxHp; P.addAmmo(0.6); G.hud.banner('CHECKPOINT', c.name + ' · health restored'); G.snd.ui('go'); } } }
  /* -------------------------------- hud ----------------------------------- */
  mapMarks(x, s) {
    const o = this.obj; if (o) { if (o.t === 'use') for (const q of o.sites) { x.fillStyle = q.done ? '#7dff9a' : '#ffd23a'; x.save(); x.translate(q.x * s, q.z * s); x.rotate(0.785); x.fillRect(-3.4, -3.4, 6.8, 6.8); x.restore(); } else if (o.t === 'zone') { x.strokeStyle = '#5dff8a'; x.lineWidth = 2; x.beginPath(); x.arc(o.at.x * s, o.at.z * s, Math.max(5, o.r * s), 0, 6.283); x.stroke(); } }
    x.fillStyle = '#ff4030'; for (const p of this.planted) x.fillRect(p.x * s - 3, p.z * s - 3, 6, 6);
  }
  target() {
    const o = this.obj, P = this.player; if (!o) return null; if (o.t === 'zone') return { x: o.at.x, z: o.at.z };
    if (o.t === 'use') { let b = null, bd = 1e9; for (const s of o.sites) { if (s.done) continue; const d = hyp(s.x - P.pos.x, s.z - P.pos.z); if (d < bd) { bd = d; b = s; } } return b; }
    let b = null, bd = 1e9; for (const r of this.recs) { if (!r.alive || (o.tag && r.tag !== o.tag)) continue; const d = hyp(r.x - P.pos.x, r.z - P.pos.z); if (d < bd) { bd = d; b = r; } } return b;
  }
  hudUpdate(dt) {
    const E = this._e || (this._e = { p: document.getElementById('story'), n: document.getElementById('st-name'), o: document.getElementById('st-obj'), g: document.getElementById('st-prog'), a: document.getElementById('st-arrow'), d: document.getElementById('st-dist'), f: document.getElementById('st-fuse'), bar: document.getElementById('st-bar'), pr: document.getElementById('st-prompt'), ch: document.getElementById('chute'), btn: document.getElementById('b-car') });
    if (!E.p) return; const P = this.player, o = this.obj; E.p.classList.add('on'); document.body.classList.add('story');
    const gb = document.getElementById('score-b'), gr = document.getElementById('score-r'); if (gb) gb.textContent = '♥' + this.lives; if (gr) gr.textContent = this.remaining('troop') + this.remaining('boss') + this.remaining('general') + this.remaining('yard') + this.remaining('bridge');
    E.n.textContent = 'MISSION ' + this.def.id + ' · ' + this.def.name;
    if (o) {
      E.o.textContent = o.label; let pr = ''; if (o.t === 'kill') pr = (o.prog || 0) + ' / ' + o.n; else if (o.t === 'use') pr = (o.prog || 0) + ' / ' + o.sites.length; else if (o.hold) pr = Math.floor(this.zoneT) + ' / ' + o.hold + ' s'; E.g.textContent = pr;
      const t = this.target(); if (t && P.alive) { const dx = t.x - P.pos.x, dz = t.z - P.pos.z, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw), ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz); E.a.style.transform = 'rotate(' + (ang * 57.3).toFixed(0) + 'deg)'; E.d.textContent = Math.round(hyp(dx, dz)) + ' m'; E.a.style.visibility = 'visible'; } else { E.a.style.visibility = 'hidden'; E.d.textContent = ''; }
    }
    if (this.fuse !== null) { const f = Math.ceil(this.fuse); E.f.textContent = 'BOMB  ' + Math.floor(f / 60) + ':' + String(f % 60).padStart(2, '0'); E.f.classList.add('on'); E.f.classList.toggle('hot', f <= 20); } else E.f.classList.remove('on');
    const near = this.siteNear(P); let bar = 0, prompt = '';
    if (this.chan) { bar = this.chan.t / o.hold; prompt = o.act === 'plant' ? 'PLANTING…' : o.act === 'free' ? 'FREEING…' : 'WORKING…'; } else if (near) { prompt = (TOUCH ? 'TAP ' : 'E — ') + (o.act === 'plant' ? 'PLANT BOMB' : o.act === 'free' ? 'FREE HOSTAGE' : o.act === 'sabotage' ? 'SABOTAGE' : 'HACK TERMINAL'); }
    else if (o && o.t === 'zone' && o.hold && this.zoneT > 0) { bar = this.zoneT / o.hold; prompt = 'HOLD THE POSITION'; }
    E.pr.textContent = prompt; E.pr.classList.toggle('on', !!prompt); E.bar.style.width = (clamp(bar, 0, 1) * 100).toFixed(0) + '%'; E.bar.parentElement.classList.toggle('on', bar > 0);
    if (E.btn) { if (near || this.chan) { E.btn.classList.add('on'); this._btn = true; if (E.btn.firstElementChild) E.btn.firstElementChild.textContent = near ? 'USE' : '…'; } else if (this._btn) { this._btn = false; if (!nearestVehicle(P)) E.btn.classList.remove('on'); } }
    E.ch.classList.toggle('on', !!P.chute && P.alive); if (P.chute) E.ch.firstElementChild.textContent = 'ALT ' + Math.max(0, Math.round(P.pos.y - groundAt(P.pos.x, P.pos.z, 0.4, P.pos.y))) + ' m';
  }
  dispose() {
    super.dispose(); this.clearBeacons(); for (const b of this.bombFx) G.scene.remove(b.g); this.bombFx = []; for (const h of this.hostageFx) if (h.rig) G.scene.remove(h.rig.root); this.hostageFx = []; for (const b of G.bots) if (b.detach) b.detach(); G.bots = [];
    G.profile.diff = this.diff0; document.body.classList.remove('story'); const p = document.getElementById('story'); if (p) p.classList.remove('on'); const f = document.getElementById('st-fuse'); if (f) f.classList.remove('on'); const c = document.getElementById('chute'); if (c) c.classList.remove('on'); const pr = document.getElementById('st-prompt'); if (pr) pr.classList.remove('on');
    const btn = document.getElementById('b-car'); if (btn && this._btn) btn.classList.remove('on');
  }
}
function showStoryEnd(r) {
  G.state = 'end'; G.hud.resetInput(); try { document.exitPointerLock(); } catch {} G.snd.streak(); G.hud.haptic([60, 40, 60, 40, 120]);
  const t = Math.floor(r.secs / 60) + ':' + String(r.secs % 60).padStart(2, '0'), m = document.getElementById('modal'); m.dataset.ctx = 'end';
  openModal(`<div class="endhead ${r.win ? 'win' : 'lose'}"><small>MISSION ${r.def.id} · ${r.def.name}</small><h1>${r.win ? 'MISSION COMPLETE' : 'MISSION FAILED'}</h1>${r.win ? '' : `<div class="sc">${r.why || ''}</div>`}</div><div class="stat4"><div><b>${r.kills}</b><span>Kills</span></div><div><b>${r.deaths}</b><span>Deaths</span></div><div><b>${t}</b><span>Time</span></div><div><b>${r.win ? '+' + r.xp : '—'}</b><span>XP</span></div></div><div class="menu">${r.win && r.next ? `<button class="btn pri" data-act="next" data-id="${r.def.id + 1}">Next mission</button>` : ''}${r.win && !r.next ? '<div class="sc">CAMPAIGN COMPLETE — you finished Dead Metro.</div>' : ''}<button class="btn ${r.win ? '' : 'pri'}" data-act="again">${r.win ? 'Replay' : 'Retry'}</button><button class="btn" data-act="lobby">Menu</button></div>`, 'end');
}
