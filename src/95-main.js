/* ============================ MAIN / BOOTSTRAP ============================ */
const PATROLS = [];
function buildPatrols() {
  const specs = [{ i: 5, sc: 7, R: 92, h: 88, sp: 0.03, a: 0.5 }, { i: 3, sc: 5, R: 58, h: 64, sp: -0.045, a: 2.4 }, { i: 2, sc: 4, R: 128, h: 104, sp: 0.022, a: 4.2 }];
  const dotT = glowTexture();
  for (const s of specs) {
    const g = G.assets.ships[s.i]; if (!g) continue; const grp = new THREE.Group(), o = g.scene.clone(true); o.scale.setScalar(s.sc); o.traverse((c) => { if (c.isMesh) { c.castShadow = false; } }); grp.add(o); const D = SHIP_DIM[s.i];
    const lights = [[D.hx * s.sc * 0.9, 0xff2a2a], [-D.hx * s.sc * 0.9, 0x2aff5a], [0, 0xffffff]].map(([x, c], k) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotT, color: c, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); sp.scale.setScalar(3.2 * s.sc / 5); sp.position.set(x, D.h * s.sc * 0.4, k === 2 ? D.hz * s.sc * 0.2 : -D.hz * s.sc * 0.1); grp.add(sp); return sp; });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(s.sc * 1.3, s.h, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); cone.position.y = -s.h / 2; grp.add(cone);
    G.scene.add(grp); PATROLS.push({ grp, lights, ...s });
  }
}
function updatePatrols(dt) { for (const p of PATROLS) { p.a += p.sp * dt; const x = Math.cos(p.a) * p.R, z = Math.sin(p.a) * p.R; p.grp.position.set(x, p.h + Math.sin(G.t * 0.3 + p.a) * 1.5, z); const vx = -Math.sin(p.a) * Math.sign(p.sp), vz = Math.cos(p.a) * Math.sign(p.sp); p.grp.rotation.y = Math.atan2(vx, vz); p.grp.rotation.z = Math.sin(G.t * 0.4) * 0.03; p.lights.forEach((l, i) => { l.material.opacity = i === 2 ? (Math.sin(G.t * 5 + p.a) > 0.7 ? 1 : 0.1) : 0.9; }); } }

/* ------------------------------- modals ---------------------------------- */
function openModal(html, cls = '') { const m = document.getElementById('modal'); m.className = 'on ' + cls; m.querySelector('.card').innerHTML = html; }
function closeModal() { const m = document.getElementById('modal'); m.className = ''; m.querySelector('.card').innerHTML = ''; }
function settingsHTML() {
  const s = G.settings, row = (k, label, min, max, step) => `<label class="row"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${s[k]}"><em>${s[k]}</em></label>`, tg = (k, label) => `<label class="row"><span>${label}</span><button class="tg ${s[k] ? 'on' : ''}" data-t="${k}"><i></i></button></label>`;
  return `<h2>Settings</h2><button class="x" data-close aria-label="Close"><svg class="ic"><use href="#i-close"/></svg></button><div class="scroll"><label class="row"><span>Graphics</span><div class="seg sm" id="qseg">${['low', 'medium', 'high'].map((q) => `<button data-q="${q}" class="${s.quality === q ? 'sel' : ''}">${q}</button>`).join('')}</div></label>${row('fov', 'Field of view', 60, 105, 1)}${row('sens', 'Look sensitivity', 0.3, 2.5, 0.05)}${row('brightness', 'Brightness', 0.7, 1.6, 0.05)}${row('volume', 'Volume', 0, 1, 0.05)}${tg('haptics', 'Vibration')}${tg('invertY', 'Invert look')}${tg('autoFire', 'Auto-fire when aiming at enemy')}${tg('showFps', 'Show FPS')}</div><div class="btns"><button class="btn" data-close>Done</button></div>`;
}
function bindModal() {
  const m = document.getElementById('modal');
  m.addEventListener('pointerup', (e) => {
    const t = e.target, c = t.closest('[data-close]'); if (c || t === m) { e.preventDefault(); const was = m.dataset.ctx; closeModal(); if (was === 'pause') { /* back to pause menu */ } if (G.state === 'paused' && m.dataset.ctx !== 'pause-menu') {} return; }
    const q = t.closest('[data-q]'); if (q) { G.settings.quality = q.dataset.q; saveSettings(); $$('#qseg button').forEach((b) => b.classList.toggle('sel', b === q)); toast('Graphics apply after restart'); G.needReload = true; return; }
    const tg = t.closest('[data-t]'); if (tg) { const k = tg.dataset.t; G.settings[k] = !G.settings[k]; tg.classList.toggle('on', G.settings[k]); saveSettings(); return; }
    const a = t.closest('[data-act]'); if (a) { e.preventDefault(); const act = a.dataset.act; if (act === 'resume') resumeGame(); else if (act === 'settings') { m.dataset.ctx = 'settings'; openModal(settingsHTML()); } else if (act === 'quit') exitToLobby(); else if (act === 'again') { closeModal(); startMatch(); } else if (act === 'next') { closeModal(); startStory(+a.dataset.id); } else if (act === 'lobby') exitToLobby(); }
  });
  m.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.k; if (!k) return; G.settings[k] = +e.target.value; e.target.nextElementSibling.textContent = e.target.value; saveSettings(); if (k === 'volume') G.snd.setVolume(+e.target.value); if (k === 'fov' && G.camera) { G.camera.fov = +e.target.value; G.camera.updateProjectionMatrix(); } });
}
function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => e.classList.remove('on'), 2200); }
function openPause() { if (G.state !== 'play') return; G.state = 'paused'; G.hud.resetInput(); try { document.exitPointerLock(); } catch {} const m = document.getElementById('modal'); m.dataset.ctx = 'pause-menu'; openModal(`<h2>Paused</h2><div class="menu"><button class="btn pri" data-act="resume">Resume</button><button class="btn" data-act="settings">Settings</button><button class="btn danger" data-act="quit">Leave match</button></div>`, 'pause'); }
function resumeGame() { closeModal(); if (G.state === 'paused') { G.state = 'play'; if (!TOUCH) { try { document.getElementById('gl').requestPointerLock(); } catch {} } } }
function showEnd(r) {
  G.state = 'end'; G.hud.resetInput(); try { document.exitPointerLock(); } catch {} G.snd.streak(); G.hud.haptic([60, 40, 60, 40, 120]);
  setTimeout(() => { const m = document.getElementById('modal'); m.dataset.ctx = 'end'; openModal(`<div class="endhead ${r.win ? 'win' : 'lose'}"><small>${G.match.mode.name}</small><h1>${r.win ? 'VICTORY' : 'DEFEAT'}</h1>${r.score ? `<div class="sc"><b class="b">${r.score.blue}</b> – <b class="r">${r.score.red}</b></div>` : ''}</div><div class="stat4"><div><b>${r.kills}</b><span>Kills</span></div><div><b>${r.deaths}</b><span>Deaths</span></div><div><b>${r.head}</b><span>Headshots</span></div><div><b>${r.acc}%</b><span>Accuracy</span></div></div><div class="xpgain">+${r.xp} XP ${r.lvlUp ? '<b>LEVEL UP!</b>' : ''}</div><div class="btns"><button class="btn pri" data-act="again">Play again</button><button class="btn" data-act="lobby">Lobby</button></div>`, 'end'); }, 900);
}
function startMatch() {
  if (G.needReload) { location.reload(); return; }
  if (!G.player) G.player = new Player(); if (G.match) G.match.dispose(); G.fx.clear(); G.hud.resetInput(); closeModal();
  document.getElementById('lobby').classList.add('hide'); document.body.classList.add('playing'); G.match = G.storyMission ? new StoryMatch(G.storyMission) : new Match(G.profile.mode, G.profile.diff); G.state = 'play'; G.match.start(); G.hud.show(true);
  if (TOUCH) { try { const d = document.documentElement; if (d.requestFullscreen && !document.fullscreenElement) d.requestFullscreen().catch(() => {}); screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch {} } else { try { document.getElementById('gl').requestPointerLock(); } catch {} }
}
function exitToLobby() { closeModal(); try { document.exitPointerLock(); } catch {} if (G.match) { G.match.dispose(); G.match = null; } storyLeave(); G.fx.clear(); G.hud.show(false); G.hud.resetInput(); document.body.classList.remove('playing'); document.getElementById('lobby').classList.remove('hide'); G.state = 'lobby'; if (G.needReload) { location.reload(); return; } renderLobbyPane(); }

/* --------------------------------- loop ---------------------------------- */
let lastT = 0, _ema = 0.016, _dynT = 0, _dynWait = 3;
function dynRes(now) {   // keep the frame rate playable: drop render resolution when slow, restore when fast
  const d = Math.min(0.1, (now - (dynRes.p || now)) / 1000); dynRes.p = now; if (d <= 0) return; _ema += (d - _ema) * 0.04; _dynT += d; if (_dynT < 1.2) return; _dynT = 0;
  if (_dynWait > 0) { _dynWait -= 1.2; return; }
  if (_ema > 1 / 38 && G.dyn > 0.45) { G.dyn = Math.max(0.45, G.dyn - 0.12); applySize(); _dynWait = 1.2; }
  else if (_ema < 1 / 56 && G.dyn < 1) { G.dyn = Math.min(1, G.dyn + 0.06); applySize(); _dynWait = 2.4; }
  if (G.settings.showFps) { const e = document.getElementById('toast'); if (e) { e.textContent = (1 / _ema).toFixed(0) + ' fps  ·  res ' + (G.dyn * 100).toFixed(0) + '%'; e.classList.add('on'); } }
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now; G.t += dt;
  try {
    if (G.state === 'lobby') updateLobby(dt);
    else if (G.state === 'play') { dynRes(now); G.match.update(dt); G.hud.update(dt); G.fx.update(dt, G.player.pos.x, G.player.pos.z); updatePatrols(dt); G.snd.update(); renderFrame(); }
    else if (G.state === 'paused' || G.state === 'end') { if (G.state === 'end') { G.player.vmUpdate(dt); for (const b of G.bots) b.rig.update(dt * 0.0); G.fx.update(dt, G.player.pos.x, G.player.pos.z); } updatePatrols(dt); renderFrame(); }
  } catch (e) { if (!frame.err) { frame.err = true; console.error(e); const t = document.getElementById('toast'); if (t) { t.textContent = 'Error: ' + e.message; t.classList.add('on'); } } }
}
async function boot() {
  const bar_ = document.getElementById('bootbar'), msg = document.getElementById('bootmsg'), wait = () => new Promise((r) => setTimeout(r, 30)); const prog = (p, t) => { bar_.style.width = (p * 100).toFixed(0) + '%'; if (t) msg.textContent = t; };
  try {
    { const v = document.getElementById('ver'); if (v) v.textContent = 'v' + CFG.VERSION + ' · ' + G.settings.quality; } G.quality = G.settings.quality; initRenderer(document.getElementById('gl')); prog(0.05, 'Starting engine…'); await wait();
    buildMaterials(); prog(0.1, 'Loading models…'); await loadAssets((p) => prog(0.1 + p * 0.5)); prog(0.62, 'Building city…'); await wait();
    buildCity(); prog(0.78, 'Mapping streets…'); await wait(); buildNav(); finalizeWorld(); buildPatrols(); setupLighting(); makeHotspots(); buildMinimapImage(); prog(0.9, 'Lighting…'); await wait();
    G.fx = new FX(G.scene); G.snd = new Snd(); G.snd.setVolume(G.settings.volume); initPost(); G.hud = new HUD(); initLobby(); bindLobby(); bindModal(); renderLobbyPane(); updateSun(0, 0);
    prog(1, 'Ready'); await wait(); document.getElementById('boot').classList.add('hide'); G.state = 'lobby'; requestAnimationFrame(frame);
  } catch (e) { console.error(e); msg.textContent = 'Could not start: ' + e.message; bar_.style.background = '#e5484d'; }
}
const setU = () => document.documentElement.style.setProperty('--u', clamp(innerHeight / 390, 0.72, 1.35).toFixed(3));
addEventListener('resize', () => { setU(); if (G.renderer) { applySize(); lobbyResize(); } }); setU(); if (TOUCH) document.body.classList.add('touch');
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') openPause(); });
let deferredPrompt = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; const b = document.getElementById('install'); if (b) b.style.display = ''; });
addEventListener('DOMContentLoaded', () => { const b = document.getElementById('install'); if (b) b.addEventListener('click', async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt = null; b.style.display = 'none'; }); const g = document.getElementById('open-settings'); if (g) g.addEventListener('pointerup', () => { document.getElementById('modal').dataset.ctx = 'settings'; openModal(settingsHTML()); }); boot(); });
if ('serviceWorker' in navigator) addEventListener('load', () => {
  const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('./sw.js?v=' + CFG.VERSION).then((reg) => { reg.update().catch(() => {}); }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && G.state !== 'play') location.reload(); });
});
window.__G = G;
