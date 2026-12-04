/* ============================ HUD + INPUT ================================= */
const MM = { img: null, S: 2, R: 52 };
function buildMinimapImage() {
  const S = MM.S, size = CFG.HALF * 2 * S, c = cv(0, size, size), x = c.getContext('2d'); x.fillStyle = '#20262b'; x.fillRect(0, 0, size, size);
  const P = (v) => (v + CFG.HALF) * S; if (!G.storyLive) { x.fillStyle = '#343b42'; for (const r of [-42, 42]) { x.fillRect(0, P(r - 10), size, 20 * S); x.fillRect(P(r - 10), 0, 20 * S, size); }
  x.fillStyle = '#2b3238'; for (const bx of [-84, 0, 84]) for (const bz of [-84, 0, 84]) x.fillRect(P(bx - 32), P(bz - 32), 64 * S, 64 * S); }
  for (const b of COL) { if (b.y0 > 4 || b.y1 - b.y0 < 0.3) continue; const tall = b.y1 > 2.2; x.fillStyle = b.car ? '#3f474f' : b.ship ? '#7a5a3a' : tall ? '#7c8895' : '#515b64'; x.fillRect(P(b.x0), P(b.z0), Math.max(1, (b.x1 - b.x0) * S), Math.max(1, (b.z1 - b.z0) * S)); }
  MM.img = c;
}
class HUD {
  constructor() {
    this.el = {}; ['hud', 'mm', 'ov', 'score-b', 'score-r', 'timer', 'feed', 'cross', 'hitm', 'hp-fill', 'hp-text', 'hp-wrap', 'ammo-mag', 'ammo-res', 'wname', 'say', 'banner', 'kb', 'scope', 'hurt', 'uav', 'b-frag', 'b-tac', 'eq1n', 'eq2n', 'wslot', 'stick', 'knob', 'zone-l', 'zone-r', 'killcam', 'respawn', 'fps', 'mode-tag', 'streak'].forEach((id) => { this.el[id] = document.getElementById(id); });
    this.mmx = this.el.mm.getContext('2d'); this.ovx = this.el.ov.getContext('2d'); this.hitT = 0; this.sayT = 0; this.bannerT = 0; this.kbT = 0; this.hurtT = 0; this.fpsAcc = 0; this.fpsN = 0; this.tmpV = V3();
    this.stick = { id: null, ox: 0, oy: 0 }; this.look = { id: null, lx: 0, ly: 0 }; this.bind();
  }
  haptic(p) { if (!G.settings.haptics || !p || !navigator.vibrate) return; try { navigator.vibrate(p); } catch {} }
  say(t) { const e = this.el.say; e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); this.sayT = 1.3; }
  banner(t, s = '') { const e = this.el.banner; e.innerHTML = `<b>${t}</b><span>${s}</span>`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  killBanner(t, name, pts, head, multi) { const e = this.el.kb; e.innerHTML = `<small>${multi > 1 ? multi + 'X ' : ''}${t}${head ? ' · HEADSHOT' : ''}</small><b>${name}</b><i>+${pts}</i>`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
  deathBanner(name, kind) { const e = this.el.killcam; e.innerHTML = `<small>${kind === 'fall' ? 'YOU FELL' : kind === 'blast' ? 'BLOWN UP BY' : 'ELIMINATED BY'}</small><b>${name || 'the ruins'}</b><span id="rsp">Respawning…</span>`; e.classList.add('on'); }
  onRespawn() { this.el.killcam.classList.remove('on'); }
  hitMarker(kill, head) { const e = this.el.hitm; e.className = 'on' + (kill ? ' kill' : head ? ' head' : ''); this.hitT = kill ? 0.35 : 0.18; }
  hurt(amount) { this.hurtT = Math.min(1, 0.35 + amount / 60); if (G.composer && grade) grade.uniforms.hurt.value = this.hurtT; }
  pulseWeapon() { const e = this.el.wslot; e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); }
  feed(list) { this.el.feed.innerHTML = list.map((f) => `<div class="${f.side}"><b>${f.a}</b> <svg class="ic"><use href="#i-gun"/></svg> ${f.head ? '<svg class="ic head"><use href="#i-skull"/></svg>' : ''}<b>${f.b}</b></div>`).join(''); }
  matchStart(m) { this.el['mode-tag'].textContent = m.mode.name; this.el['score-b'].parentElement.classList.toggle('ffa', !m.mode.teams); this.feed([]); this.el.killcam.classList.remove('on'); this.setEquipIcons(); this.show(true); this.banner(m.mode.teams ? 'TEAM DEATHMATCH' : 'FREE FOR ALL', 'First to ' + m.mode.limit + ' · Take the ammo boxes enemies drop'); }
  setEquipIcons() { const P = G.player; [0, 1].forEach((i) => { const e = P.equip[i], b = this.el[i ? 'b-tac' : 'b-frag']; b.style.display = e ? '' : 'none'; if (e) b.querySelector('use').setAttribute('href', '#' + EQUIP[e.id].icon); }); }
  show(on) { this.el.hud.classList.toggle('on', on); }
  endMatch(r) { showEnd(r); }
  /* ------------------------------- input ---------------------------------- */
  bind() {
    const E = this.el, tap = (id, down, up) => { const e = document.getElementById(id); if (!e) return; e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); try { e.setPointerCapture(ev.pointerId); } catch {} e.classList.add('down'); down && down(ev); }); const rel = (ev) => { e.classList.remove('down'); up && up(ev); }; e.addEventListener('pointerup', rel); e.addEventListener('pointercancel', rel); };
    tap('b-fire', () => { IN.fire = true; }, () => { IN.fire = false; }); tap('b-fire2', () => { IN.fire = true; }, () => { IN.fire = false; });
    let adsOn = false; tap('b-ads', () => { adsOn = !adsOn; IN.ads = adsOn; document.getElementById('b-ads').classList.toggle('on', adsOn); }); this.adsReset = () => { adsOn = false; IN.ads = false; document.getElementById('b-ads').classList.remove('on'); };
    tap('b-jump', () => { IN.jump = true; }); tap('b-view', () => { IN.view = true; }); tap('b-crouch', () => { IN.crouch = true; }); tap('b-prone', () => { IN.prone = true; }); tap('b-car', () => { IN.use = true; }); tap('b-dodge', () => { IN.dodge = true; }); tap('b-reload', () => { IN.reload = true; }); tap('b-swap', () => { IN.swap = true; }); tap('b-frag', () => { IN.frag = true; }); tap('b-tac', () => { IN.tac = true; }); tap('b-pause', () => { openPause(); });
    // joystick
    const zl = E['zone-l'], st = this.stick;
    zl.addEventListener('pointerdown', (ev) => { if (st.id !== null) return; st.id = ev.pointerId; zl.setPointerCapture(ev.pointerId); const r = zl.getBoundingClientRect(); st.ox = ev.clientX; st.oy = ev.clientY; E.stick.style.cssText = `left:${ev.clientX - r.left}px;top:${ev.clientY - r.top}px`; E.stick.classList.add('on'); E.knob.style.transform = 'translate(0,0)'; });
    zl.addEventListener('pointermove', (ev) => { if (ev.pointerId !== st.id) return; const R = 56; let dx = ev.clientX - st.ox, dy = ev.clientY - st.oy; const l = hyp(dx, dy), m = Math.min(1, l / R); if (l > R) { dx = dx / l * R; dy = dy / l * R; } E.knob.style.transform = `translate(${dx}px,${dy}px)`; const k = m < 0.12 ? 0 : (m - 0.12) / 0.88; IN.mx = l > 0 ? dx / Math.max(hyp(dx, dy), 1e-4) * k : 0; IN.mz = l > 0 ? -dy / Math.max(hyp(dx, dy), 1e-4) * k : 0; IN.stickMag = m; });
    const endS = (ev) => { if (ev.pointerId !== st.id) return; st.id = null; IN.mx = IN.mz = 0; IN.stickMag = 0; E.stick.classList.remove('on'); }; zl.addEventListener('pointerup', endS); zl.addEventListener('pointercancel', endS);
    // look
    const zr = E['zone-r'], lk = this.look;
    zr.addEventListener('pointerdown', (ev) => { if (lk.id !== null) return; lk.id = ev.pointerId; zr.setPointerCapture(ev.pointerId); lk.lx = ev.clientX; lk.ly = ev.clientY; });
    zr.addEventListener('pointermove', (ev) => { if (ev.pointerId !== lk.id) return; IN.dx += (ev.clientX - lk.lx); IN.dy += (ev.clientY - lk.ly); lk.lx = ev.clientX; lk.ly = ev.clientY; });
    const endL = (ev) => { if (ev.pointerId === lk.id) lk.id = null; }; zr.addEventListener('pointerup', endL); zr.addEventListener('pointercancel', endL);
    // keyboard + mouse
    const keys = {}; const kd = (e) => {
      if (G.state !== 'play') return; if (e.repeat) return; const k = e.code; keys[k] = true;
      if (k === 'Space') IN.jump = true; else if (k === 'KeyR') IN.reload = true; else if (k === 'KeyC' || k === 'ControlLeft') IN.crouch = true; else if (k === 'KeyZ') IN.prone = true; else if (k === 'KeyE') IN.use = true; else if (k === 'AltLeft' || k === 'KeyX') { IN.dodge = true; e.preventDefault(); } else if (k === 'KeyQ' || k === 'Digit1' || k === 'Digit2') IN.swap = true; else if (k === 'KeyG') IN.frag = true; else if (k === 'KeyV') IN.view = true; else if (k === 'KeyT' || k === 'KeyF') IN.tac = true; else if (k === 'Escape') openPause();
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k)) e.preventDefault(); this.kbMove(keys);
    };
    addEventListener('keydown', kd); addEventListener('keyup', (e) => { keys[e.code] = false; this.kbMove(keys); });
    const cvs = document.getElementById('gl'); cvs.addEventListener('mousedown', (e) => { if (G.state !== 'play' || TOUCH) return; if (document.pointerLockElement !== cvs) { try { cvs.requestPointerLock(); } catch {} } if (e.button === 0) IN.fire = true; if (e.button === 2) IN.ads = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) IN.fire = false; if (e.button === 2) IN.ads = false; }); addEventListener('contextmenu', (e) => { if (G.state === 'play') e.preventDefault(); });
    addEventListener('mousemove', (e) => { if (G.state === 'play' && document.pointerLockElement === cvs) { IN.dx += e.movementX; IN.dy += e.movementY; } });
    document.addEventListener('pointerlockchange', () => { if (G.state === 'play' && !document.pointerLockElement && !TOUCH) openPause(); });
  }
  kbMove(k) { IN.mz = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0); IN.mx = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0); IN.sprint = !!(k.ShiftLeft || k.ShiftRight); IN.stickMag = 0; }
  resetInput() { IN.mx = IN.mz = IN.dx = IN.dy = 0; IN.fire = IN.ads = IN.sprint = IN.jump = IN.crouch = IN.prone = IN.dodge = IN.use = IN.reload = IN.swap = IN.frag = IN.tac = false; IN.stickMag = 0; this.stick.id = null; this.look.id = null; this.el.stick.classList.remove('on'); this.adsReset && this.adsReset(); }
  /* -------------------------------- frame --------------------------------- */
  update(dt) {
    const m = G.match, P = G.player, E = this.el; if (!m) return;
    // vitals
    const hpk = P.hp / P.maxHp; E['hp-fill'].style.width = (hpk * 100).toFixed(1) + '%'; E['hp-fill'].style.background = hpk < 0.3 ? 'var(--danger)' : 'var(--good)'; E['hp-text'].textContent = Math.ceil(P.hp); E['hp-wrap'].classList.toggle('low', hpk < 0.3 && P.alive);
    const s = P.ws, w = P.w; E['ammo-mag'].textContent = s.mag; E['ammo-res'].textContent = s.reserve; E.wname.textContent = w.name; E['ammo-mag'].classList.toggle('lowa', s.mag <= Math.ceil(w.mag * 0.25));
    [0, 1].forEach((i) => { const e = P.equip[i]; if (e) { E['eq' + (i + 1) + 'n'].textContent = e.n; E[i ? 'b-tac' : 'b-frag'].classList.toggle('empty', e.n <= 0); } });
    E['score-b'].textContent = m.mode.teams ? m.score.blue : P.stats.kills; E['score-r'].textContent = m.mode.teams ? m.score.red : Math.max(0, ...G.bots.map((b) => b.fscore || 0));
    const t = Math.ceil(m.time); E.timer.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); E.streak.textContent = P.stats.streak > 0 ? 'STREAK ' + P.stats.streak : '';
    E.uav.classList.toggle('on', m.uavT > 0); if (m.uavT > 0) E.uav.textContent = 'UAV ' + Math.ceil(m.uavT) + 's';
    // crosshair
    const spread = (lerp(w.spread, w.ads, P.ads) * (1 + clamp(hyp(P.vx, P.vz) / 8, 0, 1)) * (P.onGround ? 1 : 2) + P.bloom * 0.004) * 700; E.cross.style.setProperty('--g', (6 + spread * (w.cls === 'Shotgun' ? 1.6 : 1)).toFixed(1) + 'px'); E.cross.style.opacity = P.alive && !(w.scope && P.ads > 0.5) ? (1 - P.ads * 0.75) : 0;
    E.scope.classList.toggle('on', !!(w.scope && P.ads > 0.85 && P.alive));
    this.hitT -= dt; if (this.hitT <= 0) E.hitm.className = ''; this.hurtT = Math.max(0, this.hurtT - dt * 1.6); E.hurt.style.opacity = this.hurtT * 0.8 + (hpk < 0.3 && P.alive ? 0.2 + Math.sin(G.t * 6) * 0.08 : 0); if (grade) { grade.uniforms.hurt.value = this.hurtT * 0.6; grade.uniforms.low.value = hpk < 0.3 ? 1 - hpk / 0.3 : 0; }
    if (!P.alive) { const r = document.getElementById('rsp'); if (r) r.textContent = m.respawnAt > 0 ? 'Respawning in ' + Math.max(0, Math.ceil(m.respawnAt - G.t)) : ''; }
    // fps
    if (G.settings.showFps) { this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 0.5) { E.fps.textContent = Math.round(this.fpsN / this.fpsAcc) + ' fps'; this.fpsAcc = 0; this.fpsN = 0; } E.fps.style.display = ''; } else E.fps.style.display = 'none';
    if (m.story) m.hudUpdate(dt);
    this.drawMinimap(); this.drawOverlay(dt);
  }
  drawMinimap() {
    const x = this.mmx, P = G.player, m = G.match, W = 200, s = W / 2 / MM.R; x.clearRect(0, 0, W, W); x.save(); x.beginPath(); x.arc(100, 100, 99, 0, 6.283); x.clip(); x.fillStyle = '#12171b'; x.fillRect(0, 0, W, W);
    x.translate(100, 100); x.rotate(P.yaw); x.translate(-P.pos.x * s, -P.pos.z * s); x.imageSmoothingEnabled = true; x.drawImage(MM.img, -CFG.HALF * s, -CFG.HALF * s, CFG.HALF * 2 * s, CFG.HALF * 2 * s);
    if (m.story) m.mapMarks(x, s);
    for (const a of m.boxes) { x.fillStyle = '#ffd36a'; x.fillRect(a.x * s - 2.5, a.z * s - 2.5, 5, 5); }
    for (const v of G.vehicles) { x.save(); x.translate(v.x * s, v.z * s); x.rotate(-v.yaw); x.fillStyle = v.driver ? '#7dffb0' : '#e7b04a'; x.fillRect(-2.2, -3.6, 4.4, 7.2); x.restore(); }
    for (const b of G.bots) { if (!b.alive) continue; const ally = m.mode.teams && b.team === 'blue' && !m.story, show = ally || b.pingT > 0 || m.uavT > 0; if (!show) continue; x.fillStyle = ally ? '#5aa2ff' : '#ff4d4d'; x.beginPath(); x.arc(b.x * s, b.z * s, 3.4, 0, 6.283); x.fill(); }
    x.restore(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(100, 91); x.lineTo(95, 106); x.lineTo(100, 102); x.lineTo(105, 106); x.closePath(); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 2; x.beginPath(); x.arc(100, 100, 99, 0, 6.283); x.stroke();
  }
  drawOverlay(dt) {
    const c = this.el.ov, x = this.ovx, W = c.width = innerWidth, H = c.height = innerHeight, P = G.player, m = G.match, cam = G.camera; x.clearRect(0, 0, W, H); const v = this.tmpV;
    for (const b of G.bots) {
      if (!b.alive || (m.mode.teams && b.team === 'blue')) continue; const d = hyp(b.x - P.pos.x, b.z - P.pos.z); if (d > 70) continue; v.set(b.x, b.y + 2.15, b.z).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      const vis = m.uavT > 0 || losClear(cam.position.x, cam.position.y, cam.position.z, b.x, b.y + 1.4, b.z); if (!vis) continue; const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H, sz = clamp(26 - d * 0.18, 9, 20);
      x.fillStyle = m.uavT > 0 && !losClear(cam.position.x, cam.position.y, cam.position.z, b.x, b.y + 1.4, b.z) ? 'rgba(255,90,90,0.55)' : '#ff3b3b'; x.beginPath(); x.moveTo(sx, sy + sz * 0.5); x.lineTo(sx - sz * 0.5, sy - sz * 0.3); x.lineTo(sx + sz * 0.5, sy - sz * 0.3); x.closePath(); x.fill(); x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 1.5; x.stroke();
      if (d < 40) { x.fillStyle = '#fff'; x.font = '600 11px Arial'; x.textAlign = 'center'; x.fillText(b.name + ' · ' + Math.round(d) + 'm', sx, sy - sz * 0.6); }
    }
    // damage arcs
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.3; for (let i = P.hurtDirs.length - 1; i >= 0; i--) { const h = P.hurtDirs[i]; h.t -= dt; if (h.t <= 0) { P.hurtDirs.splice(i, 1); continue; } const rel = P.yaw + Math.PI - h.a, a = rel - Math.PI / 2; x.strokeStyle = `rgba(255,50,50,${clamp(h.t, 0, 1) * 0.9})`; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.arc(cx, cy, R, a - 0.28, a + 0.28); x.stroke(); }
  }
}
