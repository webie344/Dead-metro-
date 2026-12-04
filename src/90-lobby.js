/* ================================== LOBBY ================================= */
const LOB = { scene: null, cam: null, avatar: null, gunObj: null, show: null, spin: 0, drag: null, tab: 'play', loading: false, cache: {} };
function initLobby() {
  const s = LOB.scene = new THREE.Scene(); s.background = new THREE.Color(0x0b0f13); s.fog = new THREE.FogExp2(0x0b0f13, 0.045);
  LOB.cam = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 60);
  s.add(new THREE.HemisphereLight(0x8fa6c4, 0x2a2420, 0.9));
  const key = new THREE.SpotLight(0xffd39a, 90, 16, 0.55, 0.6, 1.4); key.position.set(2.6, 4.5, 3.4); key.target.position.set(-0.6, 1, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); s.add(key, key.target);
  const rim = new THREE.SpotLight(0x5a8cff, 70, 16, 0.7, 0.7, 1.4); rim.position.set(-3.5, 3.2, -3.2); rim.target.position.set(-0.6, 1.2, 0); s.add(rim, rim.target);
  const warm = new THREE.PointLight(0xff8a3a, 12, 8, 2); warm.position.set(2, 0.6, -2); s.add(warm);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 40), new THREE.MeshStandardMaterial({ color: 0x1b1f23, roughness: 0.75, metalness: 0.3 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.14, 40), new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.5, metalness: 0.6 })); pod.position.set(-0.6, 0.07, 0); pod.receiveShadow = true; s.add(pod);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.018, 8, 60), new THREE.MeshBasicMaterial({ color: 0xe7b04a })); ring.rotation.x = Math.PI / 2; ring.position.set(-0.6, 0.15, 0); s.add(ring);
  // tunnel arch backdrop with metro tiles
  const wallT = new THREE.MeshStandardMaterial({ map: mkTex(texTile()), roughness: 0.5, metalness: 0.1, color: 0x8a8f94 }); wallT.map.repeat.set(10, 3);
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 30, 28, 1, true, Math.PI * 0.9, Math.PI * 1.2), wallT); arch.rotation.z = Math.PI / 2; arch.rotation.y = Math.PI / 2; arch.position.set(0, 0.2, -2); arch.material.side = THREE.BackSide; s.add(arch);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(24, 9), wallT); back.position.set(0, 4, -7.5); s.add(back);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.1), new THREE.MeshBasicMaterial({ map: signTexture('DEAD METRO', { bg: '#101820', fg: '#ffb43a', w: 512, h: 112, size: 70, sub: '' }) })); sg.position.set(1.4, 3.3, -7.4); s.add(sg);
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.8 })); c.position.set(-3.8 + i * 0.1, 0.45 + (i % 2) * 0.9, -3.4 - i * 0.2); c.rotation.y = i; c.castShadow = true; s.add(c); }
  LOB.dust = new Particles(60, true, glowTexture()); s.add(LOB.dust.pts); LOB.dust.mat.uniforms.scale.value = 500;
  LOB.root = new THREE.Group(); LOB.root.position.set(-0.6, 0.14, 0); s.add(LOB.root);
  LOB.show = new THREE.Group(); LOB.show.position.set(1.15, 1.35, 0.3); s.add(LOB.show);
  const cv_ = document.getElementById('gl'); cv_.addEventListener('pointerdown', (e) => { if (G.state === 'lobby') LOB.drag = { x: e.clientX, id: e.pointerId }; }); addEventListener('pointermove', (e) => { if (LOB.drag && e.pointerId === LOB.drag.id) { LOB.spin += (e.clientX - LOB.drag.x) * 0.012; LOB.drag.x = e.clientX; } }); addEventListener('pointerup', () => { LOB.drag = null; });
  lobbyResize(); setLobbyAvatar();
}
function lobbyResize() { if (!LOB.cam) return; const a = innerWidth / innerHeight; LOB.cam.aspect = a; LOB.cam.fov = a < 1.2 ? 52 : 36; LOB.cam.position.set(a < 1.2 ? 0.2 : 0.9, 1.45, a < 1.2 ? 5.6 : 4.3); LOB.cam.lookAt(0.2, 1.05, 0); LOB.cam.updateProjectionMatrix(); }
function setLobbyAvatar() {
  if (LOB.avatar) { LOB.root.remove(LOB.avatar.root); LOB.avatar = null; }
  const rig = new Puppet(lookOf(G.profile.look), { height: 1.78 }); const I = rig.inp; I.sp = 0; I.fw = 0; I.rt = 0; rig.update(0.016);
  const av = { root: rig.root, rig, hand: rig.handBone('r'), update: (dt) => { rig.update(dt); } };
  LOB.root.add(av.root); LOB.avatar = av; setLobbyGun();
}
const LOOK_SW = { skin: SKINS, hairC: HAIRS, shirt: SHIRTS, pants: PANTSC, hatC: SHIRTS, vestC: ['#3a4048', '#4a4f3c', '#5b4a37', '#222831', '#6d6a60', '#7a2f2f'] };
const LOOK_OPT = { camo: CAMO_STYLES, beard: BEARD_STYLES, hair: HAIR_STYLES, hat: HAT_STYLES, face: FACE_GEAR, shirtStyle: SHIRT_STYLES };
const LOOK_LBL = { camo: 'Camouflage', beard: 'Beard', skin: 'Skin tone', hair: 'Hair style', hairC: 'Hair colour', hat: 'Headwear', hatC: 'Headwear colour', face: 'Face gear', shirtStyle: 'Top', shirt: 'Shirt colour', pants: 'Trousers', vestC: 'Vest colour' };
const LOOK_PRESETS = [
  { n: 'Recon', l: { skin: '#e5b48a', hair: 'short', hairC: '#3a2416', hat: 'tactical', hatC: '#4a4f3c', face: 'goggles', shirtStyle: 'combat', shirt: '#7a6f52', pants: '#6b5d3f', camo: 'desert', vest: true, vestC: '#4a4f3c', pack: true, comms: true, beard: 'stubble' } },
  { n: 'Ghost', l: { skin: '#f3d2b3', hair: 'none', hat: 'tactical', hatC: '#3a3f30', face: 'skull', shirtStyle: 'combat', shirt: '#8a8f96', pants: '#4a4f3c', camo: 'woodland', vest: true, vestC: '#3a4048', pack: false, comms: true, beard: 'none' } },
  { n: 'Street', l: { skin: '#7b4a2d', hair: 'afro', hairC: '#15110e', hat: 'none', face: 'shades', shirtStyle: 'hoodie', shirt: '#b8443a', pants: '#1c1c1f', camo: 'none', vest: false, pack: false, comms: false, beard: 'goatee' } },
  { n: 'Operator', l: { skin: '#a56b45', hair: 'none', hat: 'balaclava', hatC: '#1b1d21', face: 'none', shirtStyle: 'combat', shirt: '#2b3340', pants: '#2b3340', camo: 'night', vest: true, vestC: '#222831', pack: true, comms: true, beard: 'none' } },
  { n: 'Medic', l: { skin: '#c98f66', hair: 'bun', hairC: '#6b4a2b', hat: 'boonie', hatC: '#6d6a60', face: 'none', shirtStyle: 'combat', shirt: '#d8d3c4', pants: '#5b4a37', camo: 'none', vest: true, vestC: '#6d6a60', pack: true, comms: false, beard: 'none' } },
  { n: 'Arctic', l: { skin: '#e5b48a', hair: 'short', hairC: '#3a2416', hat: 'helmet', hatC: '#dfe3e6', face: 'gaiter', shirtStyle: 'combat', shirt: '#cfd5da', pants: '#cfd5da', camo: 'snow', vest: true, vestC: '#8f98a2', pack: false, comms: true, beard: 'none' } },
];
function lookPane(p) {
  const L = lookOf(p.look); const sw = (k) => '<h3>' + LOOK_LBL[k] + '</h3><div class="swatches">' + LOOK_SW[k].map((c) => `<button class="sw ${L[k] === c ? 'sel' : ''}" data-look="${k}|${c}" style="background:${c}"></button>`).join('') + '</div>';
  const op = (k) => '<h3>' + LOOK_LBL[k] + '</h3><div class="seg wrapseg">' + LOOK_OPT[k].map((c) => `<button class="${L[k] === c ? 'sel' : ''}" data-look="${k}|${c}">${c}</button>`).join('') + '</div>';
  const tg = (k, n) => `<button class="${L[k] ? 'sel' : ''}" data-look="${k}|${L[k] ? '' : '1'}" data-tog="1">${n}</button>`;
  return '<h3>Presets</h3><div class="seg wrapseg">' + LOOK_PRESETS.map((q, i) => `<button data-preset="${i}">${q.n}</button>`).join('') + '<button data-rand="1">Random</button></div>' + sw('skin') + op('beard') + op('hair') + sw('hairC') + op('hat') + sw('hatC') + op('face') + op('shirtStyle') + sw('shirt') + op('camo') + sw('pants') + '<h3>Gear</h3><div class="seg wrapseg">' + tg('vest', 'Tac vest') + tg('pack', 'Backpack') + tg('comms', 'Radio headset') + tg('comms', 'Headset') + '</div>' + sw('vestC');
}
function setLobbyGun() {
  if (LOB.gunObj) { LOB.scene.remove(LOB.gunObj); LOB.gunObj = null; } if (!GUN_TMPL[G.profile.primary]) return; LOB.gunObj = makeGun(G.profile.primary); LOB.scene.add(LOB.gunObj);
  LOB.show.clear(); const big = makeGun(G.profile.primary), w = WEAPONS[G.profile.primary]; big.scale.setScalar(1.7 / Math.max(0.6, w.len) * 0.9); big.rotation.y = Math.PI / 2 * 0.0; LOB.show.add(big);
  const sec = makeGun(G.profile.secondary); sec.position.set(0, -0.55, 0); sec.scale.setScalar(2.3); LOB.show.add(sec);
}
function updateLobby(dt) {
  if (!LOB.scene) return; const av = LOB.avatar; LOB.root.rotation.y = LOB.spin + Math.sin(G.t * 0.35) * 0.12; if (av) { av.update(dt); av.root.updateMatrixWorld(true); if (av.hand && LOB.gunObj) { const w = WEAPONS[G.profile.primary]; LOB.root.updateMatrixWorld(true); holdGun(LOB.gunObj, av.rig, LOB.root.rotation.y, 0.04, w.len, 1); } }
  LOB.show.rotation.y += dt * 0.6; LOB.show.position.y = 1.35 + Math.sin(G.t * 1.3) * 0.04;
  if (Math.random() < dt * 10) LOB.dust.emit(rand(-4, 4), rand(0.2, 3), rand(-4, 2), rand(-0.05, 0.05), rand(0.02, 0.1), rand(-0.05, 0.05), rand(4, 8), 0.04, 0.05, 1, 0.85, 0.6, 0.5, 0, 0); LOB.dust.update(dt);
  const r = G.renderer; r.toneMappingExposure = G.settings.brightness; r.clear(); r.render(LOB.scene, LOB.cam);
}
/* -------------------------- lobby DOM ----------------------------------- */
const bar = (v) => `<i><u style="width:${v}%"></u></i>`;
function wCard(id, sel) { const w = WEAPONS[id]; return `<button class="wc ${sel ? 'sel' : ''}" data-w="${id}"><span class="wn">${w.name}</span><span class="wcl">${w.cls}</span><div class="stats"><label>DMG${bar(w.stat[0])}</label><label>RATE${bar(w.stat[1])}</label><label>RANGE${bar(w.stat[2])}</label><label>MOBILITY${bar(w.stat[3])}</label></div></button>`; }
function renderLobbyPane() {
  const p = G.profile, pane = document.getElementById('pane'), t = LOB.tab; let h = '';
  if (t === 'play') {
    h += '<h3>Game mode</h3><div class="grid2">' + Object.entries(MODES).filter(([, m]) => !m.hidden).map(([id, m]) => `<button class="mc ${p.mode === id ? 'sel' : ''}" data-mode="${id}"><b>${m.name}</b><span>${m.desc}</span></button>`).join('') + '</div>';
    h += '<h3>Enemy skill</h3><div class="seg">' + DIFFS.map((d, i) => d.hidden ? '' : `<button class="${p.diff === i ? 'sel' : ''}" data-diff="${i}">${d.name}</button>`).join('') + '</div>';
    h += `<h3>Map</h3><div class="mapcard"><b>DEAD METRO</b><span>A 232 m ruined city · central station · warehouses · garage · container port · crashed warships</span></div>`;
    h += `<div class="pstats"><div><b>${p.matches}</b><span>Matches</span></div><div><b>${p.wins}</b><span>Wins</span></div><div><b>${p.kills}</b><span>Kills</span></div><div><b>${p.deaths ? (p.kills / p.deaths).toFixed(2) : p.kills}</b><span>K/D</span></div></div>`;
  } else if (t === 'story') {
    h += storyPaneHTML();
  } else if (t === 'loadout') {
    h += '<h3>Primary</h3><div class="wgrid">' + SLOT_PRIMARY.map((id) => wCard(id, p.primary === id)).join('') + '</div><h3>Secondary</h3><div class="wgrid">' + SLOT_SECONDARY.map((id) => wCard(id, p.secondary === id)).join('') + '</div>';
  } else if (t === 'perks') {
    h += `<h3>Perks <small>${p.perks.length}/3</small></h3><div class="grid2">` + Object.entries(PERKS).map(([id, k]) => `<button class="pc ${p.perks.includes(id) ? 'sel' : ''}" data-perk="${id}"><svg class="ic"><use href="#${k.icon}"/></svg><b>${k.name}</b><span>${k.desc}</span></button>`).join('') + `</div><h3>Equipment <small>${p.equip.length}/2</small></h3><div class="grid2">` + Object.entries(EQUIP).map(([id, k]) => `<button class="pc ${p.equip.includes(id) ? 'sel' : ''}" data-equip="${id}"><svg class="ic"><use href="#${k.icon}"/></svg><b>${k.name}</b><span>${k.desc}</span></button>`).join('') + '</div>';
  } else if (t === 'operator') {
    h += '<h3>Callsign</h3><input id="nm" maxlength="14" value="' + p.name.replace(/"/g, '') + '" />' + lookPane(p);
  }
  pane.innerHTML = h; $$('.tab').forEach((b) => b.classList.toggle('sel', b.dataset.tab === t));
  const lv = levelOf(p.xp), a = xpForLevel(lv), b = xpForLevel(lv + 1); document.getElementById('lv').textContent = lv; document.getElementById('xpfill').style.width = ((p.xp - a) / (b - a) * 100).toFixed(0) + '%'; document.getElementById('pname').textContent = p.name;
  const w1 = WEAPONS[p.primary], w2 = WEAPONS[p.secondary]; document.getElementById('lo-sum').textContent = w1.name + ' · ' + w2.name;
}
function bindLobby() {
  document.getElementById('pane').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const p = G.profile; G.snd.start(); G.snd.ui('tap');
    if (b.dataset.story) { if (!b.classList.contains('lock')) p.storySel = +b.dataset.story; } else if (b.dataset.mode) p.mode = b.dataset.mode; else if (b.dataset.diff) p.diff = +b.dataset.diff;
    else if (b.dataset.w) { const id = b.dataset.w; if (SLOT_PRIMARY.includes(id)) p.primary = id; else p.secondary = id; setLobbyGun(); }
    else if (b.dataset.perk) { const i = p.perks.indexOf(b.dataset.perk); if (i >= 0) p.perks.splice(i, 1); else if (p.perks.length < 3) p.perks.push(b.dataset.perk); else { p.perks.shift(); p.perks.push(b.dataset.perk); } }
    else if (b.dataset.equip) { const i = p.equip.indexOf(b.dataset.equip); if (i >= 0) p.equip.splice(i, 1); else { if (p.equip.length >= 2) p.equip.shift(); p.equip.push(b.dataset.equip); } }
    else if (b.dataset.look) { const [k, v] = b.dataset.look.split('|'); p.look = lookOf(p.look); p.look[k] = b.dataset.tog ? !!v : v; setLobbyAvatar(); }
    else if (b.dataset.preset) { p.look = Object.assign(lookOf(p.look), LOOK_PRESETS[+b.dataset.preset].l); setLobbyAvatar(); }
    else if (b.dataset.rand) { const r = (a) => a[(Math.random() * a.length) | 0]; p.look = Object.assign(lookOf(p.look), { skin: r(SKINS), hair: r(HAIR_STYLES), hairC: r(HAIRS), hat: r(HAT_STYLES), hatC: r(SHIRTS), face: r(FACE_GEAR), shirtStyle: r(SHIRT_STYLES), shirt: r(SHIRTS), pants: r(PANTSC), vest: Math.random() < 0.8, pack: Math.random() < 0.4, camo: r(CAMO_STYLES), beard: r(BEARD_STYLES), comms: Math.random() < 0.5 }); setLobbyAvatar(); }
    saveProfile(); renderLobbyPane();
  });
  document.getElementById('pane').addEventListener('input', (e) => { if (e.target.id === 'nm') { G.profile.name = e.target.value.trim().slice(0, 14) || 'Operator'; saveProfile(); document.getElementById('pname').textContent = G.profile.name; } });
  $$('.tab').forEach((b) => b.addEventListener('click', () => { LOB.tab = b.dataset.tab; G.snd.start(); G.snd.ui('tap'); renderLobbyPane(); }));
  document.getElementById('deploy').addEventListener('click', () => { G.snd.start(); G.snd.ui('go'); if (LOB.tab === 'story') startStory(G.profile.storySel || 1); else startMatch(); });
}
