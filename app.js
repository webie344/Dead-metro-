/* ============================================================================
   DEAD METRO · CITY BATTLE  —  app.js   (single ES module, three.js r160 via importmap)
   Optional files you can drop into  ./assets/  :   Soldier.glb  (your lobby avatar)
   Everything else (guns, ships, mannequin bots) is already in ./assets/
   ============================================================================ */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CFG = {
  VERSION: '1.6.0',
  GUN_DIR: './assets/guns/', SHIP_DIR: './assets/ships/',
  HALF: 156,                 // playable area is 312 x 312 m (232 m dense city + 40 m desert yard all round)
  EYE: 1.64, EYE_CROUCH: 1.0, EYE_SLIDE: 0.8, HEIGHT: 1.8, RADIUS: 0.36, STEP: 0.56,
  GRAV: 21, JUMP: 6.6,
  WALK: 5.6, SPRINT: 8.4, ADS: 3.4, CROUCH: 3.0, SLIDE: 11.5,
  BOT_H: 1.78,
};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const dampAngle = (a, b, l, dt) => a + angDiff(a, b) * (1 - Math.exp(-l * dt));
const hyp = Math.hypot;
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const RNG = mulberry32(20261127);
const rr = (a = 0, b = 1) => a + RNG() * (b - a);          // deterministic (world building)
const rpick = (a) => a[Math.floor(RNG() * a.length)];
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* Global game state */
const G = {
  state: 'boot', t: 0, scene: null, camera: null, renderer: null, composer: null, bloom: null, grain: null,
  assets: { guns: {}, ships: {}, cars: {} },
  profile: null, settings: null, quality: 'medium', world: null, match: null, player: null, bots: [], hud: null, snd: null, fx: null,
};

/* ---------- persistent profile / settings ---------- */
const DEFAULT_PROFILE = {
  name: 'Operator', xp: 0, kills: 0, deaths: 0, matches: 0, wins: 0,
  primary: 'ar1', secondary: 'pistol', perks: ['juggernaut', 'quickfix', 'scavenger'], equip: ['frag', 'medkit'],
  camo: 0, mode: 'tdm', diff: 1,
  look: null,
};
const DEFAULT_SETTINGS = { quality: 'high', sens: 1, fov: 78, brightness: 1.05, volume: 0.9, haptics: true, invertY: false, autoFire: false, showFps: false };
function loadJSON(k, d) { try { return Object.assign({}, d, JSON.parse(localStorage.getItem(k) || '{}')); } catch { return { ...d }; } }
function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
G.profile = loadJSON('dm_profile', DEFAULT_PROFILE);
G.settings = loadJSON('dm_settings', DEFAULT_SETTINGS);
if (G.settings.qv !== 3) {            // v1.3: graphics back up (characters are cheap now, adaptive resolution protects the frame rate)
  G.settings.quality = TOUCH ? 'high' : 'high'; G.settings.qv = 3; try { localStorage.setItem('dm_settings', JSON.stringify(G.settings)); } catch {}
}
G.dyn = 1;
const saveProfile = () => saveJSON('dm_profile', G.profile);
const saveSettings = () => saveJSON('dm_settings', G.settings);
const levelOf = (xp) => Math.floor(Math.sqrt(xp / 120)) + 1;
const xpForLevel = (l) => (l - 1) * (l - 1) * 120;
/* ============================ GAME DATA =================================== */
const WEAPONS = {
  pistol:  { name: 'M9 Sidearm',   cls: 'Pistol',  glb: 'pistol',  len: 0.24, dmg: 27, rpm: 430, mag: 15, reserve: 75,  reload: 1.25, spread: 0.014, ads: 0.004, kick: 1.0, range: 55, auto: false, move: 1.04, pellets: 1, stat: [45, 55, 40, 90], grip: [0.36, 0.30], zoom: 1.25, sound: 'pistol' },
  revolver:{ name: 'Marshal .357', cls: 'Pistol',  glb: 'revolver',len: 0.30, dmg: 58, rpm: 175, mag: 6,  reserve: 36,  reload: 2.1,  spread: 0.012, ads: 0.003, kick: 3.2, range: 70, auto: false, move: 1.03, pellets: 1, stat: [85, 25, 55, 90], grip: [0.33, 0.30], zoom: 1.25, sound: 'magnum' },
  smg:     { name: 'Vector-9 SMG', cls: 'SMG',     glb: 'smg',     len: 0.52, dmg: 19, rpm: 930, mag: 32, reserve: 192, reload: 1.7,  spread: 0.020, ads: 0.0075, kick: 0.55, range: 38, auto: true,  move: 1.08, pellets: 1, stat: [32, 92, 40, 96], grip: [0.36, 0.40], zoom: 1.35, sound: 'smg' },
  ar1:     { name: 'KR-47 Assault',cls: 'Assault', glb: 'ar1',     len: 0.90, dmg: 31, rpm: 600, mag: 30, reserve: 150, reload: 2.0,  spread: 0.018, ads: 0.0045, kick: 1.15, range: 75, auto: true,  move: 1.0,  pellets: 1, stat: [64, 62, 72, 74], grip: [0.30, 0.40], zoom: 1.5, sound: 'ar' },
  ar2:     { name: 'M4-C Carbine', cls: 'Assault', glb: 'ar2',     len: 0.86, dmg: 27, rpm: 720, mag: 30, reserve: 180, reload: 1.9,  spread: 0.016, ads: 0.004, kick: 0.85, range: 70, auto: true,  move: 1.02, pellets: 1, stat: [52, 72, 68, 82], grip: [0.30, 0.38], zoom: 1.5, sound: 'ar' },
  bullpup: { name: 'Hawk Bullpup', cls: 'Assault', glb: 'bullpup', len: 0.80, dmg: 34, rpm: 540, mag: 28, reserve: 140, reload: 2.2,  spread: 0.015, ads: 0.0035, kick: 1.0, range: 85, auto: true,  move: 0.98, pellets: 1, stat: [72, 54, 82, 70], grip: [0.30, 0.46], zoom: 1.6, sound: 'ar' },
  shotgun: { name: 'Breaker-12',   cls: 'Shotgun', glb: 'shotgun', len: 1.02, dmg: 13, rpm: 78,  mag: 8,  reserve: 40,  reload: 2.6,  spread: 0.060, ads: 0.040, kick: 4.0, range: 22, auto: false, move: 0.97, pellets: 9, stat: [96, 18, 18, 66], grip: [0.30, 0.42], zoom: 1.2, sound: 'shotgun' },
  sniper:  { name: 'Longshot DMR', cls: 'Sniper',  glb: 'sniper',  len: 1.25, dmg: 110, rpm: 62, mag: 5,  reserve: 30,  reload: 2.8,  spread: 0.040, ads: 0.0004, kick: 4.5, range: 200, auto: false, move: 0.90, pellets: 1, stat: [100, 12, 98, 38], grip: [0.30, 0.46], zoom: 3.2, sound: 'sniper', scope: true },
};
const SLOT_PRIMARY = ['smg', 'ar1', 'ar2', 'bullpup', 'shotgun', 'sniper'];
const SLOT_SECONDARY = ['pistol', 'revolver'];
const PERKS = {
  juggernaut: { name: 'Juggernaut',  desc: '+40 max health.',                    icon: 'i-shield' },
  quickfix:   { name: 'Quick Fix',   desc: 'Health regenerates much sooner.',    icon: 'i-heart' },
  scavenger:  { name: 'Scavenger',   desc: 'Ammo boxes give double ammo.',        icon: 'i-ammo' },
  marathon:   { name: 'Marathon',    desc: 'Unlimited sprint and +6% speed.',     icon: 'i-bolt' },
  ghost:      { name: 'Ghost',       desc: 'Silent steps, hidden from enemy UAV.', icon: 'i-ghost' },
  hardline:   { name: 'Hardline',    desc: 'Killstreaks need one less kill.',     icon: 'i-star' },
  coldblood:  { name: 'Steady Aim',  desc: 'Less recoil and tighter spread.',     icon: 'i-target' },
};
const EQUIP = {
  frag:   { name: 'Frag Grenade', desc: 'Throwable. Big blast.', icon: 'i-grenade', count: 2 },
  medkit: { name: 'Medkit',       desc: 'Heal 70 health.',        icon: 'i-medkit',  count: 2 },
  uav:    { name: 'UAV Ping',     desc: 'Reveal all enemies for 10s.', icon: 'i-radar', count: 1 },
  boost:  { name: 'Adrenaline',   desc: '7s speed boost.',        icon: 'i-bolt',    count: 2 },
};
const MODES = {
  tdm: { name: 'Team Deathmatch', desc: '6 v 6 across the ruined city. First team to 40.', limit: 40, time: 600, teams: true },
  ffa: { name: 'Free For All',    desc: 'Every bot for themselves. First to 25.',           limit: 25, time: 600, teams: false },
};
const DIFFS = [
  { name: 'Recruit', aim: 0.45, react: 0.85, dmg: 0.45, sight: 55 },
  { name: 'Regular', aim: 0.62, react: 0.55, dmg: 0.62, sight: 70 },
  { name: 'Veteran', aim: 0.80, react: 0.35, dmg: 0.80, sight: 85 },
  { name: 'Nightmare', aim: 0.95, react: 0.2, dmg: 1.0, sight: 100 },
  { name: 'Elite', aim: 0.97, react: 0.16, dmg: 1.12, sight: 110, hidden: true },
  { name: 'Mythic', aim: 0.99, react: 0.12, dmg: 1.25, sight: 120, hidden: true },
];
const CAMOS = [
  { name: 'Slate', c: 0x7d8a96 }, { name: 'Olive', c: 0x6f7d4a }, { name: 'Desert', c: 0xb59a6a },
  { name: 'Arctic', c: 0xc9d3da }, { name: 'Crimson', c: 0xa84a3f }, { name: 'Midnight', c: 0x3a4a6a },
];
const TEAM_COL = { blue: 0x3f78c4, red: 0xc4493f };
const GUN_TMPL = {};   // per-weapon normalised template info (built after assets load)
const killMsgs = ['ELIMINATED', 'DOWN', 'DROPPED', 'TAKEN OUT', 'SMOKED'];

/* ============================ ENEMY / SQUAD ARCHETYPES ============================
   Every bot gets one of these. They differ in silhouette, gear, health, speed, weapon pool and tricks. */
const ARCH = {
  grunt:    { name: 'Rifleman',   w: 4,   scale: 1.0,  bulk: 1.0,  hp: 100, spd: 1.0,  weapons: ['ar1', 'ar2', 'bullpup'], traits: [],                       look: { vest: true }, hats: ['helmet', 'cap', 'beanie', 'none'] },
  rusher:   { name: 'Rusher',     w: 2.4, scale: 0.97, bulk: 0.96, hp: 85,  spd: 1.3,  weapons: ['smg', 'shotgun'],        traits: ['slide', 'roll', 'hop'], look: { shirtStyle: 'hoodie', hat: 'bandana', face: 'mask', vest: false, gloves: '#2a2a2e' }, opt: { holster: true } },
  heavy:    { name: 'Heavy',      w: 1.6, scale: 1.1,  bulk: 1.28, hp: 200, spd: 0.8,  weapons: ['ar1', 'bullpup'],        traits: ['armor'],                look: { hat: 'helmet', vest: true, pack: true, shirtStyle: 'jacket' }, opt: { plates: '#454b52', pad: '#3a4046', kneepad: '#30353a', elbow: '#30353a' } },
  marksman: { name: 'Marksman',   w: 1.3, scale: 1.0,  bulk: 0.98, hp: 85,  spd: 0.95, weapons: ['sniper', 'bullpup'],     traits: ['prone', 'crouch'],      look: { hat: 'hood', hatC: '#4b5a2e', face: 'mask', shirtStyle: 'hoodie', vest: false, pants: '#4a4f3c' }, opt: { ghillie: true, longSleeve: true } },
  riot:     { name: 'Riot',       w: 1.1, scale: 1.07, bulk: 1.15, hp: 160, spd: 0.88, weapons: ['shotgun', 'smg'],        traits: ['shield'],               look: { hat: 'helmet', hatC: '#22303c', vest: true, shirtStyle: 'jacket' }, opt: { visor: '#1d2a38', shield: '#3b4a5a', pad: '#26303a', kneepad: '#26303a', shieldFront: true } },
  phantom:  { name: 'Phantom',    w: 1.2, scale: 1.0,  bulk: 0.94, hp: 75,  spd: 1.38, weapons: ['smg', 'ar2'],            traits: ['roll', 'slide', 'hop'], look: { hat: 'hood', hatC: '#15161a', face: 'mask', pants: '#15161a', vest: false, shirtStyle: 'jacket', gloves: '#101012', boots: '#101012', hair: 'none' }, opt: { glowEyes: '#38e8ff', shirtFix: '#17181c' } },
  medic:    { name: 'Medic',      w: 1.2, scale: 1.0,  bulk: 1.0,  hp: 110, spd: 1.0,  weapons: ['smg', 'ar2'],            traits: ['heal'],                 look: { hat: 'cap', hatC: '#e6e6e6', vest: true, vestC: '#d8dde0', pack: true }, opt: { cross: true } },
  juggernaut: { name: 'Juggernaut', w: 0.35, scale: 1.26, bulk: 1.55, hp: 420, spd: 0.68, weapons: ['shotgun', 'ar1', 'bullpup'], traits: ['armor', 'boss'], look: { hat: 'helmet', hatC: '#2c3034', vest: true, vestC: '#2c3034', shirtStyle: 'jacket', gloves: '#111', boots: '#111' }, opt: { plates: '#2f3338', pad: '#3a3f45', elbow: '#3a3f45', guard: '#30353a', kneepad: '#3a3f45', slit: true, longSleeve: true } },
  scout:    { name: 'Scout',      w: 1.6, scale: 0.93, bulk: 0.9,  hp: 80,  spd: 1.2,  weapons: ['revolver', 'smg', 'pistol'], traits: ['roll'],              look: { hat: 'cap', face: 'goggles', shirtStyle: 'jacket', vest: false }, opt: { cargo: true, lens: '#7fe0ff' } },
  commando: { name: 'Commando',   w: 1.0, scale: 1.04, bulk: 1.06, hp: 145, spd: 1.12, weapons: ['bullpup', 'ar2', 'ar1'], traits: ['roll', 'armor', 'elite'], look: { hat: 'helmet', hatC: '#2b2f26', face: 'mask', vest: true, vestC: '#2b2f26', pack: true, shirtStyle: 'jacket' }, opt: { nvg: true, kneepad: '#22261e', pad: '#22261e', holster: true } },
  bandit:   { name: 'Bandit',     w: 2.0, scale: 1.0,  bulk: 1.04, hp: 95,  spd: 1.05, weapons: ['ar1', 'shotgun', 'smg', 'revolver'], traits: ['hop'], look: { hat: 'none', face: 'goggles', shirtStyle: 'jacket', vest: false }, opt: { bandolier: true, cargo: true }, hairs: ['mohawk', 'afro', 'long', 'bun'] },
};
const ARCH_IDS = Object.keys(ARCH);
/* =====================================================================================
   CUSTOM CHARACTERS  -  hand-built "puppet" rig (no GLB, no skinning).
   Every character is ~12 merged vertex-coloured meshes on a joint hierarchy, animated by
   a procedural pose blender: walk / jog / sprint / strafe / backpedal / crouch / prone crawl /
   slide / jump / land / dolphin-dive / dodge-roll / climb / throw / reload / hit / 4 death types.
   Convention: character faces -Z, right hand = +X, joint rotation.x > 0 swings limbs FORWARD.
   ===================================================================================== */
const SKINS = ['#f3d2b3', '#e5b48a', '#c98f66', '#a56b45', '#7b4a2d', '#4f2f1f', '#f7dccb', '#8fbf8a'];
const HAIRS = ['#15110e', '#3a2416', '#6b4a2b', '#b8893c', '#d8d0c0', '#a8382a', '#2b5fa8', '#6a3ab0'];
const SHIRTS = ['#3f6fb5', '#b8443a', '#5f7a3c', '#222831', '#d8d3c4', '#c98c2a', '#7a4cb0', '#2a8f87', '#d05a8a', '#8a8f96'];
const PANTSC = ['#2b3038', '#4a4f3c', '#5b4a37', '#3a4a66', '#1c1c1f', '#6d6a60', '#7a2f2f'];
const HAIR_STYLES = ['none', 'buzz', 'short', 'mohawk', 'afro', 'long', 'bun'];
const HAT_STYLES = ['none', 'cap', 'beanie', 'helmet', 'tactical', 'boonie', 'balaclava', 'bandana', 'headset', 'hood'];
const FACE_GEAR = ['none', 'shades', 'goggles', 'mask', 'skull', 'gaiter', 'gas'];
const SHIRT_STYLES = ['tee', 'combat', 'hoodie', 'jacket'];
const DEFAULT_LOOK = { skin: '#c98f66', hair: 'short', hairC: '#15110e', hat: 'tactical', hatC: '#4a4f3c', face: 'none', shirtStyle: 'combat', shirt: '#7a6f52', pants: '#6b5d3f', vest: true, vestC: '#4a4f3c', gloves: '#1b1b1d', boots: '#1d1b19', pack: false, beard: 'none', camo: 'desert', comms: true };
const GUN_AV = 0.7;           // held guns are drawn this much smaller on characters (they were far too big)
const H0 = 0.98;              // hip joint height when standing
const PI = Math.PI;
const smoothE = (t) => t * t * (3 - 2 * t);
const shade = (c, f) => { const k = new THREE.Color(c); k.multiplyScalar(f); return k; };

/* ---------- tiny merged-geometry builder with vertex colours ---------- */
const _m4 = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _ee = new THREE.Euler(), _ss = new THREE.Vector3(), _pp = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _vv = new THREE.Vector3(), _cc = new THREE.Color();
const GCACHE = {};
function prim(kind, a = 0, b = 0, c = 0) {
  const k = kind + '|' + a + '|' + b + '|' + c; if (GCACHE[k]) return GCACHE[k]; let g;
  if (kind === 's') g = new THREE.SphereGeometry(1, 12, 9);
  else if (kind === 'h') g = new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, 0, a);       // cap, a = theta length
  else if (kind === 'b') g = new THREE.BoxGeometry(1, 1, 1);
  else if (kind === 'y') g = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
  else if (kind === 'k') g = new THREE.ConeGeometry(1, 1, 7, 1);
  else if (kind === 't') g = new THREE.TorusGeometry(1, a || 0.12, 6, 18);
  else g = new THREE.CapsuleGeometry(a, b, 3, 10);                                    // 'c'
  return (GCACHE[k] = g);
}
class PB {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.v = 0; }
  add(g, col, x, y, z, sx, sy, sz, rot) {
    _ee.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0); _qq.setFromEuler(_ee); _pp.set(x, y, z); _ss.set(sx, sy, sz); _m4.compose(_pp, _qq, _ss); _n3.getNormalMatrix(_m4); _cc.set(col);
    const pa = g.attributes.position, na = g.attributes.normal, n = pa.count;
    for (let k = 0; k < n; k++) { _vv.fromBufferAttribute(pa, k).applyMatrix4(_m4); this.p.push(_vv.x, _vv.y, _vv.z); _vv.fromBufferAttribute(na, k).applyMatrix3(_n3).normalize(); this.n.push(_vv.x, _vv.y, _vv.z); this.c.push(_cc.r, _cc.g, _cc.b); }
    const ix = g.index; if (ix) for (let k = 0; k < ix.count; k++) this.i.push(ix.getX(k) + this.v); else for (let k = 0; k < n; k++) this.i.push(k + this.v);
    this.v += n; return this;
  }
  E(col, x, y, z, rx, ry, rz, rot) { return this.add(prim('s'), col, x, y, z, rx, ry, rz, rot); }
  S(col, x, y, z, rx, ry, rz, th, rot) { return this.add(prim('h', th), col, x, y, z, rx, ry, rz, rot); }
  B(col, x, y, z, sx, sy, sz, rot) { return this.add(prim('b'), col, x, y, z, sx, sy, sz, rot); }
  Y(col, x, y, z, rx, h, rz, rot) { return this.add(prim('y'), col, x, y, z, rx, h, rz == null ? rx : rz, rot); }
  K(col, x, y, z, r, h, rot) { return this.add(prim('k'), col, x, y, z, r, h, r, rot); }
  T(col, x, y, z, rx, ry, rz, tube, rot) { return this.add(prim('t', tube), col, x, y, z, rx, ry, rz, rot); }
  C(col, x, y, z, r, len, sx = 1, sz = 1, rot) { return this.add(prim('c', r, len), col, x, y, z, sx, 1, sz, rot); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.v > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
let PUP_MAT = null;
const puppetMat = () => PUP_MAT || (PUP_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.06 }));

/* ---------- part builders (all in joint-local space) ---------- */
/* camouflage: palettes + blotches laid over a part (flat boxes, deterministic) */
const CAMO = {
  desert: ['#b9a479', '#8f7c55', '#d1c196', '#6b5d3f'], woodland: ['#55603a', '#2f3a22', '#7a7a45', '#262a1c'],
  urban: ['#6d7276', '#3d4145', '#9a9ea2', '#292c2f'], snow: ['#e6e9ec', '#b9c0c8', '#8f98a2', '#f7f9fb'], night: ['#2b3340', '#1b212b', '#3a4556', '#12161d'],
};
const CAMO_STYLES = ['none', 'desert', 'woodland', 'urban', 'snow', 'night'];
const BEARD_STYLES = ['none', 'stubble', 'goatee', 'full'];
/* n blotches around an elliptic cylinder (rx, rz) between y0..y1 centred at (cx,cz); front-biased when front=true */
function camoSplat(pb, pal, n, rx, rz, y0, y1, seed, cx = 0, cz = 0, sz = 0.07) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const ph = rand0(r, -PI, PI), y = rand0(r, y0, y1), c = pal[1 + Math.floor(r() * (pal.length - 1))], w = sz * rand0(r, 0.6, 1.4), h = sz * rand0(r, 0.5, 1.3);
    pb.B(c, cx + rx * Math.sin(ph), y, cz + rz * Math.cos(ph), w, h, 0.012, [0, ph, rand0(r, -0.5, 0.5)]);
  }
}
const camoPal = (L, key, base) => { const p = CAMO[L.camo]; if (!p) return null; return key === 'team' ? [base, shade(base, 0.72), shade(base, 1.22), shade(base, 0.5)] : p; };

function buildHead(L, O) {
  const pb = new PB(), skin = L.skin, skinD = shade(skin, 0.82), skinL = shade(skin, 1.08), hairC = L.hairC, hc = L.hatC, hd = shade(hc, 0.66), hl = shade(hc, 1.18);
  const balac = L.hat === 'balaclava', fgear = L.face, hideEyes = fgear === 'shades' || fgear === 'goggles' || fgear === 'skull' || fgear === 'gas';
  const cover = balac ? hc : skin;
  if (!O.accOnly) {
  // skull, jaw, chin, nose, ears
  pb.E(cover, 0, 0.012, 0.004, 0.1, 0.118, 0.108); pb.E(cover, 0, -0.058, -0.02, 0.086, 0.08, 0.088); pb.E(cover, 0, -0.1, -0.05, 0.045, 0.034, 0.04);
  if (!balac) {
    pb.E(skinD, 0, -0.02, -0.098, 0.017, 0.032, 0.026); pb.E(skinL, 0, -0.046, -0.114, 0.019, 0.016, 0.018); pb.E(skinD, 0, 0.034, -0.087, 0.088, 0.028, 0.03);
    for (const s of [-1, 1]) { pb.E(skinD, s * 0.104, -0.005, 0.0, 0.016, 0.036, 0.025); pb.E(skinD, s * 0.027, -0.049, -0.107, 0.008, 0.007, 0.01); }
  } else for (const s of [-1, 1]) pb.E(hd, s * 0.104, -0.005, 0.0, 0.016, 0.036, 0.025);
  if (!hideEyes) {
    if (balac) pb.B(skin, 0, 0.022, -0.1, 0.15, 0.036, 0.016);
    for (const s of [-1, 1]) { pb.E('#f4f2ee', s * 0.04, 0.022, -0.096, 0.021, 0.013, 0.01); pb.E(O.eye || '#2a1a10', s * 0.04, 0.022, -0.104, 0.0105, 0.011, 0.006); pb.B(hairC, s * 0.04, 0.05, -0.1, 0.048, 0.01, 0.012, [0, 0, -s * 0.13]); }
  }
  if (!(L.face === 'mask' || L.face === 'skull' || L.face === 'gas' || L.face === 'gaiter' || balac)) { pb.B('#8a4a40', 0, -0.072, -0.097, 0.04, 0.008, 0.01); pb.B('#74403a', 0, -0.082, -0.095, 0.03, 0.007, 0.01); }
  // beards
  if (!balac && fgear !== 'mask' && fgear !== 'skull' && fgear !== 'gas' && fgear !== 'gaiter') {
    const bd = shade(hairC, 0.95), st = L.beard;
    if (st === 'stubble') pb.E(shade(skin, 0.7), 0, -0.07, -0.022, 0.09, 0.07, 0.092);
    if (st === 'full') { pb.E(bd, 0, -0.082, -0.024, 0.094, 0.075, 0.094); pb.B(bd, 0, -0.058, -0.104, 0.07, 0.016, 0.012); }
    if (st === 'goatee') { pb.E(bd, 0, -0.105, -0.05, 0.04, 0.04, 0.036); pb.B(bd, 0, -0.058, -0.104, 0.06, 0.012, 0.01); }
  }
  // hair
  const hs = L.hair;
  if (hs === 'buzz' || hs === 'short' || hs === 'bun' || hs === 'long' || hs === 'mohawk') pb.S(hairC, 0, 0.014, 0.006, 0.106, 0.124, 0.113, hs === 'buzz' || hs === 'mohawk' ? 1.6 : 1.85, [-0.26, 0, 0]);
  if (hs === 'short') pb.B(hairC, 0, 0.1, -0.075, 0.15, 0.03, 0.05, [0.3, 0, 0]);
  if (hs === 'mohawk') for (let i = 0; i < 7; i++) pb.B(hairC, 0, 0.125 + (i === 0 || i === 6 ? -0.01 : 0.01), -0.09 + i * 0.03, 0.03, 0.06, 0.04);
  if (hs === 'afro') pb.E(hairC, 0, 0.065, 0.03, 0.17, 0.165, 0.17);
  if (hs === 'long') { pb.E(hairC, 0, -0.08, 0.098, 0.09, 0.18, 0.05); for (const s of [-1, 1]) pb.E(hairC, s * 0.096, -0.03, 0.03, 0.025, 0.11, 0.06); }
  if (hs === 'bun') pb.E(hairC, 0, 0.14, 0.05, 0.05, 0.05, 0.05);
  }
  // headgear
  switch (L.hat) {
    case 'cap': pb.S(hc, 0, 0.03, 0, 0.113, 0.113, 0.12, 1.65, [-0.12, 0, 0]); pb.E(hc, 0, 0.045, -0.13, 0.085, 0.011, 0.075, [0.1, 0, 0]); pb.B(hd, 0, 0.115, -0.04, 0.02, 0.012, 0.02); break;
    case 'beanie': pb.S(hc, 0, 0.025, 0.002, 0.116, 0.13, 0.122, 1.95, [-0.15, 0, 0]); pb.Y(hd, 0, 0.05, 0.004, 0.117, 0.045, 0.122); pb.E(hd, 0, 0.135, 0.01, 0.025, 0.025, 0.025); break;
    case 'helmet': case 'tactical': {
      pb.S(hc, 0, 0.03, 0.006, 0.131, 0.138, 0.136, 1.98, [-0.1, 0, 0]); pb.Y(hd, 0, 0.052, 0.006, 0.133, 0.016, 0.138); pb.E(hc, 0, 0.0, 0.1, 0.1, 0.07, 0.05);   // shell, rim band, rear flare
      for (const s of [-1, 1]) { pb.B('#1b1b1d', s * 0.126, 0.03, -0.02, 0.012, 0.045, 0.08); pb.B(hd, s * 0.092, -0.07, -0.03, 0.012, 0.11, 0.012, [0, 0, s * 0.22]); }   // side rails + chin strap
      pb.B(hd, 0, -0.118, -0.05, 0.07, 0.01, 0.03);
      if (L.hat === 'tactical') { pb.B('#222', 0, 0.098, -0.14, 0.095, 0.045, 0.05); pb.B('#111', 0, 0.098, -0.168, 0.05, 0.03, 0.012); for (const s of [-1, 1]) pb.Y('#0b0b0b', s * 0.026, 0.1, -0.172, 0.016, 0.03, 0.016, [PI / 2, 0, 0]); pb.B(hl, 0, 0.11, 0.12, 0.05, 0.05, 0.03); pb.B('#e9c648', 0, 0.12, 0.138, 0.02, 0.02, 0.005); }
      else pb.B(hd, 0, 0.1, -0.135, 0.05, 0.04, 0.05);
      break;
    }
    case 'boonie': pb.Y(hc, 0, 0.056, 0.0, 0.215, 0.012, 0.215); pb.S(hc, 0, 0.05, 0.0, 0.125, 0.115, 0.128, 1.7); pb.Y(hd, 0, 0.066, 0.0, 0.128, 0.02, 0.132); break;
    case 'bandana': pb.Y(hc, 0, 0.07, 0.003, 0.111, 0.045, 0.118); pb.E(hc, 0, 0.07, 0.125, 0.035, 0.03, 0.02); pb.B(hc, 0.03, 0.03, 0.14, 0.035, 0.07, 0.01, [0, 0, 0.3]); break;
    case 'headset': pb.B('#1b1b1d', 0, 0.128, 0, 0.215, 0.013, 0.02); for (const s of [-1, 1]) pb.E('#1b1b1d', s * 0.115, 0, 0, 0.028, 0.045, 0.045); pb.B('#1b1b1d', 0.09, -0.05, -0.07, 0.012, 0.012, 0.075); break;
    case 'hood': pb.S(hc, 0, -0.005, 0.02, 0.138, 0.165, 0.14, 2.35, [-0.15, 0, 0]); pb.E(hd, 0, -0.07, 0.1, 0.1, 0.13, 0.05); break;
    case 'balaclava': pb.S(hc, 0, 0.012, 0.004, 0.106, 0.122, 0.112, 1.8, [-0.2, 0, 0]); break;
    default: break;
  }
  if (L.comms && L.hat !== 'headset') { pb.B('#1b1b1d', 0, 0.138, 0.0, 0.22, 0.012, 0.02); for (const s of [-1, 1]) { pb.E('#202226', s * 0.118, 0.0, 0, 0.03, 0.048, 0.048); pb.E('#2b2e33', s * 0.13, 0.0, 0, 0.012, 0.034, 0.034); } pb.B('#1b1b1d', -0.1, -0.055, -0.06, 0.011, 0.011, 0.09); pb.E('#111', -0.1, -0.058, -0.11, 0.014, 0.014, 0.012); }
  if (O.visor) { pb.B(O.visor, 0, 0.012, -0.11, 0.205, 0.07, 0.022); pb.B('#101418', 0, 0.075, -0.115, 0.21, 0.018, 0.03); }
  if (O.nvg) { pb.B('#222', 0, 0.105, -0.13, 0.09, 0.035, 0.04); for (const s of [-1, 1]) pb.Y('#0b0b0b', s * 0.025, 0.1, -0.155, 0.017, 0.04, 0.017, [PI / 2, 0, 0]); }
  if (O.slit) { pb.B('#0c0c0c', 0, 0.02, -0.12, 0.17, 0.035, 0.03); pb.B('#ff3b2a', 0, 0.02, -0.136, 0.15, 0.01, 0.005); }
  switch (L.face) {
    case 'shades': for (const s of [-1, 1]) pb.B('#0e0e10', s * 0.047, 0.022, -0.106, 0.07, 0.036, 0.014); pb.B('#0e0e10', 0, 0.026, -0.106, 0.03, 0.009, 0.012); pb.B('#0e0e10', 0, 0.026, -0.0, 0.215, 0.008, 0.012); break;
    case 'goggles': pb.T('#222a30', 0, 0.02, 0, 0.115, 0.115, 0.12, 0.12, [PI / 2, 0, 0]); for (const s of [-1, 1]) pb.B(O.lens || '#ffb43a', s * 0.047, 0.02, -0.108, 0.075, 0.052, 0.016); pb.B('#222a30', 0, 0.02, -0.11, 0.025, 0.04, 0.02); break;
    case 'mask': pb.E('#23272d', 0, -0.05, -0.012, 0.108, 0.085, 0.106); pb.E('#23272d', 0, 0.045, -0.002, 0.106, 0.04, 0.108); break;
    case 'skull': pb.E('#ebe7da', 0, -0.055, -0.012, 0.1, 0.075, 0.098); for (const x of [-0.045, -0.015, 0.015, 0.045]) pb.B('#2a2a2a', x, -0.07, -0.108, 0.008, 0.035, 0.006); for (const s of [-1, 1]) pb.E('#111', s * 0.04, 0.02, -0.1, 0.027, 0.03, 0.012); pb.B('#111', 0, -0.03, -0.112, 0.014, 0.022, 0.008); pb.E('#d9d4c4', 0, 0.04, -0.01, 0.102, 0.045, 0.1); break;
    case 'gaiter': pb.E(shade(L.shirt || '#8a8f96', 0.9), 0, -0.058, -0.016, 0.092, 0.085, 0.094); pb.Y(shade(L.shirt || '#8a8f96', 0.8), 0, -0.13, 0, 0.075, 0.04, 0.078); break;
    case 'gas': pb.E('#2a2d2b', 0, -0.03, -0.02, 0.108, 0.115, 0.108); for (const s of [-1, 1]) { pb.E('#0e1315', s * 0.045, 0.02, -0.112, 0.036, 0.034, 0.014); pb.Y('#333a36', s * 0.075, -0.07, -0.1, 0.034, 0.05, 0.034, [PI / 2, 0, 0.2 * s]); } pb.Y('#1f2220', 0, -0.075, -0.125, 0.025, 0.03, 0.025, [PI / 2, 0, 0]); break;
    default: break;
  }
  if (O.glowEyes) for (const s of [-1, 1]) pb.B(O.glowEyes, s * 0.042, 0.02, -0.108, 0.04, 0.012, 0.012);
  return pb.build();
}

function buildChest(L, O) {
  const pb = new PB(), b = O.bulk, sh = O.shirt, st = L.shirtStyle, dk = shade(sh, 0.62), lt = shade(sh, 1.15), cp = camoPal(L, O.teamC || O.teamShirt ? 'team' : 'abs', sh);
  const shc = (cp && !(O.teamC || O.teamShirt)) ? cp[0] : sh;
  if (!O.accOnly) {
  pb.E(shc, 0, -0.05, 0, 0.168 * b, 0.17, 0.108 * b); pb.E(shc, 0, 0.2, -0.005, 0.208 * b, 0.248, 0.134 * b);
  for (const s of [-1, 1]) { pb.E(shc, s * 0.225 * b, 0.335, 0, 0.092 * b, 0.092, 0.092 * b); pb.E(shc, s * 0.11 * b, 0.4, 0.0, 0.1 * b, 0.05, 0.085 * b); }
  pb.Y(L.skin, 0, 0.445, 0, 0.052, 0.1, 0.052); pb.Y(shade(shc, 0.8), 0, 0.405, 0, 0.078, 0.05, 0.08);
  if (cp) camoSplat(pb, cp, 16, 0.2 * b, 0.128 * b, 0.0, 0.38, 11, 0, -0.005, 0.085);
  if (st === 'hoodie') { pb.E(dk, 0, 0.4, 0.075, 0.115, 0.07, 0.07); pb.B(dk, 0, 0.0, -0.11 * b, 0.19 * b, 0.07, 0.04); pb.B(dk, 0, 0.12, -0.134 * b, 0.015, 0.1, 0.01); }
  if (st === 'jacket') { pb.B(dk, 0, 0.18, -0.138 * b, 0.022, 0.5, 0.008); pb.B(dk, 0, 0.42, 0, 0.17, 0.05, 0.12); for (const s of [-1, 1]) pb.B(lt, s * 0.1 * b, 0.12, -0.14 * b, 0.07, 0.07, 0.012); }
  if (st === 'combat') { for (const s of [-1, 1]) { pb.B(shade(shc, 0.85), s * 0.1 * b, 0.2, -0.14 * b, 0.075, 0.075, 0.014); pb.B(dk, s * 0.1 * b, 0.235, -0.147 * b, 0.075, 0.016, 0.01); } pb.B(dk, 0, 0.4, -0.06, 0.15, 0.03, 0.08); }
  if (st === 'tee') pb.E(L.skin, 0, 0.385, -0.06, 0.07, 0.04, 0.05);
  }
  if (L.vest) {
    const vc = O.vestC || L.vestC, vd = shade(vc, 0.68), vl = shade(vc, 1.18), mp = '#c9a24a';
    pb.E(vc, 0, 0.205, -0.01, 0.224 * b, 0.262, 0.15 * b);
    pb.B(vl, 0, 0.255, -0.162 * b, 0.26 * b, 0.28, 0.04); pb.B(vd, 0, 0.255, -0.18 * b, 0.215 * b, 0.235, 0.014);        // front plate + plate face
    pb.B(vl, 0, 0.255, 0.16 * b, 0.26 * b, 0.28, 0.04);                                                                      // back plate
    for (const s of [-1, 1]) {
      pb.B(vc, s * 0.125 * b, 0.375, -0.02, 0.075, 0.032, 0.17); pb.E(vd, s * 0.205 * b, 0.375, -0.01, 0.07, 0.036, 0.1);   // straps + padded epaulettes
      pb.B(vd, s * 0.228 * b, 0.08, -0.01, 0.045, 0.15, 0.13); pb.B(vc, s * 0.228 * b, 0.17, -0.01, 0.048, 0.03, 0.134);    // side dump pouch
    }
    pb.Y(vd, 0, -0.005, 0, 0.19 * b, 0.1, 0.13 * b);                                                                          // cummerbund
    for (let i = -1; i <= 1; i++) { pb.B(vd, i * 0.088 * b, 0.03, -0.17 * b, 0.075, 0.115, 0.05); pb.B(vc, i * 0.088 * b, 0.092, -0.176 * b, 0.078, 0.03, 0.054); pb.B(mp, i * 0.088 * b, 0.104, -0.17 * b, 0.026, 0.014, 0.03); }   // 3 mag pouches
    pb.B(vd, 0.08 * b, 0.36, -0.185 * b, 0.1, 0.07, 0.04); pb.B('#222', -0.1 * b, 0.34, -0.19 * b, 0.05, 0.11, 0.035); pb.Y('#1a1a1a', -0.115 * b, 0.45, -0.19 * b, 0.007, 0.16, 0.007);   // admin pouch + radio + antenna
    for (const yy of [0.14, 0.2, 0.26, 0.32]) pb.B(vd, 0, yy, 0.186 * b, 0.22 * b, 0.012, 0.008);                               // molle rows (back)
    if (O.teamC) pb.B(O.teamC, 0, 0.33, -0.2 * b, 0.1, 0.03, 0.008);
  }
  if (L.pack) { pb.B(O.packC || '#3a3f30', 0, 0.19, 0.2 * b + 0.04, 0.29, 0.38, 0.15); pb.B(shade(O.packC || '#3a3f30', 0.7), 0, 0.2, 0.28 * b + 0.04, 0.2, 0.2, 0.04); pb.Y('#2a2e24', 0, 0.4, 0.24 * b + 0.04, 0.075, 0.28, 0.075, [0, 0, PI / 2]); for (const s of [-1, 1]) pb.B('#23261d', s * 0.15, 0.15, 0.2 * b + 0.04, 0.03, 0.3, 0.12); }
  if (O.cross) { pb.B('#f4f4f4', 0, 0.22, -0.2 * b, 0.12, 0.12, 0.01); pb.B('#d12a2a', 0, 0.22, -0.206 * b, 0.1, 0.03, 0.006); pb.B('#d12a2a', 0, 0.22, -0.206 * b, 0.03, 0.1, 0.006); pb.B('#f4f4f4', 0, 0.22, 0.23 * b, 0.12, 0.12, 0.01); }
  if (O.bandolier) { pb.Y('#4a3a26', 0, 0.2, -0.17 * b, 0.025, 0.55, 0.03, [0, 0, 0.62]); for (let i = 0; i < 6; i++) pb.Y('#c9a24a', -0.12 + i * 0.045, 0.34 - i * 0.075, -0.2 * b, 0.014, 0.05, 0.014); }
  if (O.plates) { pb.B(O.plates, 0, 0.25, -0.2 * b, 0.3 * b, 0.3, 0.06); pb.B(O.plates, 0, 0.0, -0.14 * b, 0.26 * b, 0.12, 0.05); for (const s of [-1, 1]) pb.E(O.plates, s * 0.265 * b, 0.36, 0, 0.12 * b, 0.1, 0.12 * b); }
  if (O.ghillie) { const r = mulberry32(O.seed || 7); for (let i = 0; i < 34; i++) { const c = ['#4b5a2e', '#5f6b36', '#3b3a26', '#6b5a3a'][i % 4]; pb.B(c, rand0(r, -0.22, 0.22), rand0(r, -0.05, 0.45), rand0(r, -0.15, 0.2), 0.05, 0.1, 0.012, [rand0(r, -1, 1), rand0(r, -1, 1), rand0(r, -1, 1)]); } }
  return pb.build();
}
const rand0 = (r, a, b) => a + r() * (b - a);
function buildHips(L, O) {
  const pb = new PB(), b = O.bulk, pc = O.pants, cp = camoPal(L, 'abs', pc), pcc = cp ? cp[0] : pc;
  pb.E(pcc, 0, 0, 0, 0.19 * b, 0.12, 0.13 * b); pb.Y('#1c1c1f', 0, 0.075, 0, 0.194 * b, 0.05, 0.132 * b); pb.B('#cdb67a', 0, 0.075, -0.134 * b, 0.05, 0.04, 0.02);
  for (const s of [-1, 1]) { pb.B(shade(pcc, 0.75), s * 0.2 * b, -0.04, -0.01, 0.05, 0.13, 0.11); }
  pb.B('#23262a', 0.12 * b, 0.07, 0.13 * b, 0.07, 0.09, 0.05); pb.B('#23262a', -0.12 * b, 0.07, 0.13 * b, 0.07, 0.09, 0.05); pb.B('#2b2e33', -0.16 * b, 0.08, -0.1 * b, 0.025, 0.12, 0.016, [0, 0.3, 0]);   // butt pouches + knife sheath
  if (O.holster) { pb.B('#222', 0.2 * b + 0.035, -0.12, 0.0, 0.05, 0.18, 0.09); pb.B('#2c2c2c', 0.2 * b + 0.035, -0.04, 0.0, 0.056, 0.03, 0.095); }
  if (cp) camoSplat(pb, cp, 8, 0.19 * b, 0.13 * b, -0.05, 0.04, 21, 0, 0, 0.06);
  return pb.build();
}
function buildArm(L, O, side) {
  const b = O.bulk, long = L.shirtStyle !== 'tee' || O.longSleeve, sh = O.shirt, skin = L.skin, sg = side === 'r' ? 1 : -1, cp = camoPal(L, 'abs', sh), shc = (cp && !(O.teamC || O.teamShirt)) ? cp[0] : sh;
  const ua = new PB(), fa = new PB(), hand = new PB(), gl = L.gloves, gd = shade(gl, 1.45);
  if (long) ua.C(shc, 0, -0.15, 0, 0.062 * b, 0.19, 1, 1); else { ua.C(shc, 0, -0.085, 0, 0.064 * b, 0.07); ua.C(skin, 0, -0.215, 0, 0.05 * b, 0.12); }
  ua.E(shc, 0, 0, 0, 0.088 * b, 0.088, 0.088 * b);
  if (O.pad) ua.E(O.pad, 0, 0.012, 0, 0.12 * b, 0.08, 0.11 * b);
  if (O.teamC) ua.Y(O.teamC, 0, -0.1, 0, 0.066 * b, 0.05, 0.066 * b);
  if (cp && long && !(O.teamC || O.teamShirt)) camoSplat(ua, cp, 5, 0.062 * b, 0.062 * b, -0.22, -0.06, side === 'r' ? 31 : 32, 0, 0, 0.05);
  fa.E(long ? shc : skin, 0, 0, 0, 0.054 * b, 0.054, 0.054 * b); fa.C(long ? shc : skin, 0, -0.14, 0, 0.049 * b, 0.17);
  fa.Y(long ? shade(shc, 0.8) : skin, 0, -0.245, 0, 0.049 * b, 0.03, 0.049 * b); fa.B('#1d1f22', 0.0, -0.245, 0.0, 0.056, 0.026, 0.056);   // cuff + watch
  fa.B('#6b7f8f', sg * 0.0, -0.245, -0.03, 0.026, 0.016, 0.008);
  if (O.elbow !== false) fa.E(O.elbow || shade(shc, 0.7), 0, 0.0, 0.02, 0.058, 0.058, 0.05);
  if (O.guard) fa.C(O.guard, 0, -0.16, 0, 0.058 * b, 0.13);
  hand.E(gl, 0, -0.05, -0.012, 0.046, 0.066, 0.042); hand.E(gl, -sg * 0.034, -0.042, -0.026, 0.018, 0.034, 0.022);              // palm + thumb
  hand.B(gd, 0, -0.025, -0.036, 0.074, 0.03, 0.018); for (let i = 0; i < 4; i++) hand.E(gl, (i - 1.5) * 0.019, -0.092, -0.022, 0.0095, 0.03, 0.012);   // knuckle guard + fingers
  return [ua.build(), fa.build(), hand.build()];
}
function buildLeg(L, O, side) {
  const b = O.bulk, pc = O.pants, sg = side === 'r' ? 1 : -1, cp = camoPal(L, 'abs', pc), pcc = cp ? cp[0] : pc, th = new PB(), sh = new PB(), ft = new PB(), pd = shade(pcc, 0.78), kp = O.kneepad || (L.vest ? '#2b2e27' : null);
  th.E(pcc, 0, 0, 0, 0.098 * b, 0.098, 0.098 * b); th.C(pcc, 0, -0.225, 0, 0.09 * b, 0.28); th.E(pcc, 0, -0.44, 0, 0.076 * b, 0.076, 0.076 * b);
  th.B(pd, sg * 0.092 * b, -0.2, 0.0, 0.045, 0.17, 0.125); th.B(shade(pcc, 0.62), sg * 0.092 * b, -0.125, 0.0, 0.048, 0.02, 0.128); th.B(shade(pcc, 0.62), sg * 0.116 * b, -0.2, 0.0, 0.012, 0.1, 0.04);   // cargo pocket + flap + button
  if (O.holster && side === 'r') { th.B('#222', 0.1 * b + 0.045, -0.2, 0.01, 0.04, 0.2, 0.1); th.B('#2c2c2c', 0.1 * b + 0.045, -0.12, 0.01, 0.046, 0.03, 0.105); }
  if (cp) camoSplat(th, cp, 9, 0.09 * b, 0.09 * b, -0.36, -0.04, side === 'r' ? 41 : 42, 0, 0, 0.06);
  sh.C(pcc, 0, -0.17, 0, 0.07 * b, 0.22); sh.C(L.boots, 0, -0.345, 0, 0.074 * b, 0.12); sh.Y(shade(pcc, 0.9), 0, -0.285, 0, 0.082 * b, 0.04, 0.082 * b);   // trouser blousing
  sh.Y(shade(L.boots, 1.5), 0, -0.4, 0, 0.074 * b, 0.014, 0.074 * b);
  if (kp) { sh.B(kp, 0, 0.0, -0.075, 0.13, 0.13, 0.05); sh.B(shade(kp, 1.35), 0, -0.02, -0.1, 0.1, 0.06, 0.012); sh.B(shade(kp, 0.7), 0, 0.0, 0.0, 0.14, 0.022, 0.14); sh.B(shade(kp, 0.7), 0, -0.1, 0.0, 0.14, 0.022, 0.14); }
  if (cp) camoSplat(sh, cp, 6, 0.07 * b, 0.07 * b, -0.26, 0.02, side === 'r' ? 43 : 44, 0, 0, 0.055);
  ft.E(L.boots, 0, -0.045, -0.05, 0.066 * b, 0.054, 0.13); ft.E(shade(L.boots, 1.25), 0, -0.04, -0.12, 0.05 * b, 0.04, 0.05); ft.B('#141414', 0, -0.088, -0.05, 0.12 * b, 0.026, 0.27); ft.B('#141414', 0, -0.075, 0.06, 0.11 * b, 0.04, 0.06);
  for (let i = 0; i < 3; i++) ft.B('#2f2c28', 0, -0.0, -0.03 - i * 0.025, 0.07, 0.006, 0.01);
  return [th.build(), sh.build(), ft.build()];
}

/* ---------- the puppet ---------- */
const _cw = V3(), _bq = new THREE.Quaternion(), _gq = new THREE.Quaternion(), _pitchQ = new THREE.Quaternion(), _off = V3(), _tg = V3(), _pl = V3();
class Puppet {
  constructor(look, opt = {}) {
    const L = this.look = Object.assign({}, DEFAULT_LOOK, look || {}); const O = this.opt = Object.assign({ bulk: 1, scale: 1 }, opt);
    O.shirt = O.shirt || L.shirt; O.pants = O.pants || L.pants;
    this.sc = (O.height || 1.78) / 1.82 * O.scale; this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.root.add(this.pivot); this.root.scale.setScalar(this.sc);
    const j = this.j = {}, mk = (n, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); g.isBone = true; parent.add(g); j[n] = g; return g; };
    mk('hips', this.pivot, 0, H0, 0); mk('spine', j.hips, 0, 0.06, 0); mk('chest', j.spine, 0, 0.1, 0); mk('neck', j.chest, 0, 0.44, 0); mk('head', j.neck, 0, 0.14, 0);
    mk('uaL', j.chest, -0.235 * O.bulk, 0.335, 0); mk('uaR', j.chest, 0.235 * O.bulk, 0.335, 0); mk('faL', j.uaL, 0, -0.3, 0); mk('faR', j.uaR, 0, -0.3, 0); mk('hL', j.faL, 0, -0.28, 0); mk('hR', j.faR, 0, -0.28, 0);
    mk('thL', j.hips, -0.1, -0.02, 0); mk('thR', j.hips, 0.1, -0.02, 0); mk('shL', j.thL, 0, -0.46, 0); mk('shR', j.thR, 0, -0.46, 0); mk('ftL', j.shL, 0, -0.44, 0); mk('ftR', j.shR, 0, -0.44, 0);
    const mat = puppetMat(); this.parts = {};
    const add = (n, geo) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false; j[n].add(m); this.parts[n] = m; return m; };
    add('hips', buildHips(L, O)); add('chest', buildChest(L, O)); add('head', buildHead(L, O));
    const aR = buildArm(L, O, 'r'), aL = buildArm(L, O, 'l'); add('uaR', aR[0]); add('faR', aR[1]); add('hR', aR[2]); add('uaL', aL[0]); add('faL', aL[1]); add('hL', aL[2]);
    const lgR = buildLeg(L, O, 'r'), lgL = buildLeg(L, O, 'l'); add('thR', lgR[0]); add('shR', lgR[1]); add('ftR', lgR[2]); add('thL', lgL[0]); add('shL', lgL[1]); add('ftL', lgL[2]);
    if (O.shield) this.buildShield(O.shield);
    this.S = { sp: 0, fw: 0, rt: 0, cr: 0, pr: 0, sl: 0, air: 0, vy: 0, spr: 0, ads: 0, turn: 0, clm: 0, fire: 0, hit: 0, land: 0, hitDir: 1, rel: 0, pitch: 0 };
    this.inp = { sp: 0, fw: 0, rt: 0, crouch: false, prone: false, slide: false, air: false, vy: 0, sprint: false, ads: 0, turn: 0, climb: false, pitch: 0, armed: true, aim: 0 };
    this.ph = Math.random() * 6; this.t = Math.random() * 10; this.act = null; this.dead = false; this.rollQ = new THREE.Quaternion(); this.cur = null; this.fpMode = false; this.ikOff = false; this.rel = 0;
    this.update(0.001);
  }
  buildShield(col) {
    const pb = new PB(); pb.B(col, 0, 0.0, 0, 0.56, 0.92, 0.045); pb.B('#8fb8d8', 0, 0.2, -0.026, 0.4, 0.22, 0.012); pb.B(shade(col, 0.6), 0, -0.1, -0.03, 0.5, 0.05, 0.02); pb.B(shade(col, 0.6), 0, 0.0, 0.03, 0.05, 0.6, 0.03);
    const m = new THREE.Mesh(pb.build(), puppetMat()); m.frustumCulled = false; m.castShadow = true; m.position.set(-0.28, 0.02, -0.3); m.rotation.y = 0.18; this.j.chest.add(m); this.parts.shield = m;
  }
  handBone(side = 'r') { return side === 'r' ? this.j.hR : this.j.hL; }
  headBone() { return this.j.head; }
  setVisible(v) { this.root.visible = v; }
  /* first-person: only the arms are drawn */
  setFP(on) { this.fpMode = on; const hide = ['hips', 'chest', 'head', 'thL', 'thR', 'shL', 'shR', 'ftL', 'ftR', 'shield']; for (const n of hide) if (this.parts[n]) this.parts[n].visible = !on; }
  /* ---- event hooks ---- */
  fire() { this.S.fire = 1; }
  hit(dir = 1) { this.S.hit = 1; this.S.hitDir = dir; }
  land(k = 1) { this.S.land = Math.max(this.S.land, clamp(k, 0, 1)); }
  reset() { this.act = null; this.dead = false; this.pivot.rotation.set(0, 0, 0); this.pivot.position.set(0, 0, 0); this.root.visible = true; this.rollQ.identity(); const S = this.S; S.hit = S.fire = S.land = S.cr = S.pr = S.sl = S.air = 0; this.ikOff = false; }
  doAct(name, dur, o = {}) { this.act = Object.assign({ name, t: 0, dur }, o); }
  die(variant = 0) { this.dead = true; this.act = { name: 'death', t: 0, dur: 0.95, v: variant, side: Math.random() < 0.5 ? -1 : 1 }; }
  play(name, o) { if (name === 'Death') this.die(o && o.variant != null ? o.variant : (Math.random() * 4) | 0); }
  once() { return Promise.resolve(); } cancelOnce() {} _dropLayers() {} dispose() {}
  /* ---- the pose blender ---- */
  update(dt) {
    if (!(dt > 0)) return; dt = Math.min(dt, 0.05); const S = this.S, I = this.inp, j = this.j, t = (this.t += dt);
    const sm = (k, v, r) => { S[k] += (v - S[k]) * (1 - Math.exp(-r * dt)); };
    sm('sp', I.sp, 12); sm('fw', I.fw, 10); sm('rt', I.rt, 10); sm('cr', I.crouch ? 1 : 0, 12); sm('pr', I.prone ? 1 : 0, 8); sm('sl', I.slide ? 1 : 0, 18); sm('air', I.air ? 1 : 0, 15); sm('vy', clamp(I.vy / 7, -1, 1), 10);
    sm('spr', I.sprint ? 1 : 0, 9); sm('ads', I.ads, 12); sm('turn', clamp(I.turn, -1, 1), 8); sm('clm', I.climb ? 1 : 0, 12); sm('pitch', I.pitch, 14);
    S.fire = Math.max(0, S.fire - dt * 9); S.hit = Math.max(0, S.hit - dt * 5); S.land = Math.max(0, S.land - dt * 4.5);
    const { cr, pr, sl, air, spr, ads, clm } = S, ground = 1 - air, rise = Math.max(0, S.vy), fall = Math.max(0, -S.vy);
    const A = Math.pow(clamp(S.sp / 6.6, 0, 1.05), 0.8) * (1 - 0.5 * cr) * ground * (1 - pr * 0.75) * (1 - sl) * (1 - clm);
    this.ph += dt * (S.sp > 0.25 ? Math.min(3.6, 0.5 + 0.34 * S.sp) : 0) * PI * 2; const ph = this.ph;
    const fwk = S.sp > 0.3 ? clamp(S.fw / Math.max(S.sp, 1), -1, 1) : 1, rtk = S.sp > 0.3 ? clamp(S.rt / Math.max(S.sp, 1), -1, 1) : 0;
    const crawl = clamp(S.sp / 2, 0, 1) * pr;
    // hips / spine
    const hipTwist = A * 0.15 * Math.sin(ph) * fwk;
    let hy = H0 - 0.02 - 0.33 * cr - 0.38 * sl - 0.22 * S.land - 0.1 * clm - A * 0.045 * (0.5 + 0.5 * Math.cos(2 * ph)) - 0.03 * spr;
    j.hips.position.y = hy; j.hips.rotation.set(0.0, hipTwist - 0.1 * crawl * Math.sin(ph), A * 0.05 * Math.sin(ph) + 0.015 * Math.sin(t * 0.6) * (1 - A) + 0.05 * rtk * A);
    j.spine.rotation.set(-(0.04 + 0.27 * spr + 0.08 * A + 0.15 * cr + 0.12 * sl + 0.3 * S.land + 0.45 * clm) + 0.35 * S.hit + 0.05 * S.fire + 0.18 * pr, -hipTwist * 0.9 + 0.15 * ads, 0.0);
    j.chest.rotation.set(0.012 * Math.sin(t * 1.8) + 0.12 * pr + 0.5 * S.hit * 0.3, -hipTwist * 0.4 + 0.22 * ads + 0.1 * I.aim, 0.2 * S.hit * S.hitDir + 0.04 * Math.sin(t * 0.7) * (1 - A));
    const look = 0.12 * Math.sin(t * 0.43) * (1 - ads) * (1 - A) * (1 - I.aim);
    j.neck.rotation.set(-j.spine.rotation.x * 0.45 + 0.55 * pr + 0.12 * spr, -j.chest.rotation.y * 0.5 + look, -j.chest.rotation.z * 0.5);
    j.head.rotation.set(clamp(S.pitch, -0.9, 0.9) * 0.55 + 0.45 * pr - 0.05 * spr + 0.3 * S.hit, -j.neck.rotation.y * 0.3, 0);
    // legs
    for (let s = 0; s < 2; s++) {
      const R = s === 1, phs = ph + (R ? PI : 0), sg = R ? 1 : -1;
      let th = A * 0.85 * Math.sin(phs) * fwk, sh = -(0.08 + A * 1.25 * Math.max(0, Math.cos(phs - 0.45))) * (1 - pr);
      th += cr * 1.15; sh -= cr * 1.7;
      th += sl * (R ? 1.35 : 0.7); sh -= sl * (R ? 0.1 : 1.9);
      th += air * ((R ? 0.25 : 0.85) * (0.55 + 0.6 * rise) + 0.3 * fall * (R ? 1 : 0.4)); sh -= air * ((R ? 0.4 : 1.0) * (0.8 + 0.5 * rise) - 0.3 * fall);
      th += 0.7 * S.land; sh -= 1.1 * S.land;
      th += clm * (R ? 0.2 : 1.5); sh -= clm * (R ? 0.2 : 1.6);
      th += crawl * 0.32 * Math.sin(phs); sh -= crawl * (0.3 + 0.35 * Math.max(0, Math.sin(phs + 1)));
      let rz = sg * (0.04 + 0.1 * air * (0.5 + fall)) + A * 0.4 * (0.5 + 0.5 * Math.sin(phs)) * rtk + sg * 0.1 * pr + sg * 0.14 * sl * (R ? 0 : 1);
      const tj = R ? j.thR : j.thL, sj = R ? j.shR : j.shL, fj = R ? j.ftR : j.ftL;
      tj.rotation.set(th, 0, rz); sj.rotation.set(sh, 0, 0); fj.rotation.set(-(th + sh) * 0.85 + 0.25 * pr + 0.15 * A * Math.sin(phs + 1.2), 0, 0);
    }
    // arms (base pose; IK overrides them when a gun is held)
    for (let s = 0; s < 2; s++) {
      const R = s === 1, phs = ph + (R ? 0 : PI), sg = R ? 1 : -1, uj = R ? j.uaR : j.uaL, fj = R ? j.faR : j.faL;
      const sw = A * 0.75 * Math.sin(phs) * fwk;
      uj.rotation.set(sw + 0.3 * air * (fall - rise) + 2.7 * clm + 0.2 * S.land, 0, sg * (0.1 + 0.7 * air + 0.3 * sl + 0.4 * pr)); fj.rotation.set(0.3 + A * 0.6 + 0.5 * air + 0.2 * clm, 0, 0);
    }
    // pivot (whole-body rotation)
    const pv = this.pivot; let prx = -1.5 * pr + 0.75 * sl, pz = 0.15 * sl, py = 0.17 * pr - 0.07 * sl, pzz = 0.1 * cr * 0 + 0.07 * cr; pv.rotation.set(prx, 0, pz + 0.05 * S.turn * A - 0.03 * rtk * A); pv.position.set(0, py, pzz);
    this.rollQ.identity();
    if (this.act) this.applyAct(dt);
    if (this.parts.shield) this.parts.shield.visible = !this.fpMode && !this.dead;
  }
  applyAct(dt) {
    const a = this.act, j = this.j, pv = this.pivot; a.t += dt; const n = clamp(a.t / a.dur, 0, 1), e = smoothE(n);
    if (a.name === 'roll') {
      const tuck = Math.sin(clamp(n * 1.15, 0, 1) * PI) ** 0.6, side = a.side || 0, ang = e * PI * 2 * (a.sgn || 1);
      if (side) pv.rotation.set(0, 0, ang * -side); else pv.rotation.set(-ang * (a.back ? -1 : 1), 0, 0);
      pv.position.y = 0.5 * tuck; j.hips.position.y = H0 - 0.5 * tuck;
      for (const R of [0, 1]) { (R ? j.thR : j.thL).rotation.set(1.9 * tuck, 0, 0); (R ? j.shR : j.shL).rotation.set(-2.3 * tuck, 0, 0); (R ? j.uaR : j.uaL).rotation.set(1.3 * tuck, 0, (R ? 1 : -1) * 0.3); (R ? j.faR : j.faL).rotation.set(1.6 * tuck, 0, 0); }
      j.spine.rotation.x = -0.9 * tuck; j.head.rotation.x = 0.4 * tuck; this.rollQ.setFromEuler(pv.rotation); this.ikOff = tuck > 0.55;
      if (n >= 1) { this.act = null; pv.rotation.set(0, 0, 0); this.ikOff = false; }
    } else if (a.name === 'dive') {
      const k = Math.min(1, n * 2.5);
      pv.rotation.x = -1.25 * k; pv.position.y = 0.35 * k * (1 - n * 0.6); j.hips.position.y = H0; for (const R of [0, 1]) { (R ? j.thR : j.thL).rotation.set(-0.25 * k, 0, (R ? 1 : -1) * 0.08); (R ? j.shR : j.shL).rotation.set(-0.15 * k, 0, 0); }
      j.neck.rotation.x += 0.6 * k; j.head.rotation.x += 0.5 * k; if (n >= 1) this.act = null;
    } else if (a.name === 'throw') {
      const U = j.uaR, F = j.faR; this.ikOff = false; const wind = clamp(n / 0.38, 0, 1), swing = clamp((n - 0.38) / 0.2, 0, 1);
      U.rotation.set(lerp(0, -1.1, smoothE(wind)) + swing * 3.6, 0, 0.3); F.rotation.set(lerp(0.5, 1.9, smoothE(wind)) - swing * 1.5, 0, 0); j.chest.rotation.y -= 0.5 * wind - 0.9 * swing * 0.5; j.spine.rotation.x -= 0.15 * swing;
      a.noIKR = true; if (n >= 1) this.act = null;
    } else if (a.name === 'death') this.deathPose(a, n, e);
  }
  deathPose(a, n, e) {
    const j = this.j, pv = this.pivot, sd = a.side, v = a.v; this.ikOff = true; const hop = Math.sin(clamp(n * 1.6, 0, 1) * PI) * 0.12;
    const lim = (R, th, sh, rz) => { (R ? j.thR : j.thL).rotation.set(th, 0, rz * (R ? 1 : -1)); (R ? j.shR : j.shL).rotation.set(sh, 0, 0); (R ? j.ftR : j.ftL).rotation.set(0.4, 0, 0); };
    const arm = (R, rx, rz) => { (R ? j.uaR : j.uaL).rotation.set(rx, 0, rz * (R ? 1 : -1)); (R ? j.faR : j.faL).rotation.set(0.3, 0, 0); };
    if (v === 0) { pv.rotation.set(1.5 * e, 0, 0.15 * sd * e); pv.position.y = 0.17 * e + hop; j.hips.position.y = H0 - 0.05 * e; lim(true, 0.3 * e, -0.3 * e, 0.25 * e); lim(false, 0.1 * e, -0.5 * e, 0.3 * e); arm(true, 0.2, 1.4 * e); arm(false, -0.2, 1.1 * e); j.head.rotation.x = -0.35 * e; }
    else if (v === 1) { pv.rotation.set(-1.5 * e, 0, 0.1 * sd * e); pv.position.y = 0.17 * e + hop; j.hips.position.y = H0; lim(true, -0.1 * e, -0.6 * e, 0.2 * e); lim(false, -0.2 * e, -0.2 * e, 0.3 * e); arm(true, 0.5, 1.2 * e); arm(false, 1.5, 0.8 * e); j.head.rotation.x = 0.5 * e; j.neck.rotation.z = 0.3 * sd * e; }
    else if (v === 2) { pv.rotation.set(0, 0, 1.5 * sd * e); pv.position.y = 0.17 * e + hop; j.hips.position.y = H0 - 0.1 * e; lim(true, 1.0 * e, -1.4 * e, 0.1); lim(false, 0.6 * e, -1.0 * e, 0.1); arm(true, 0.4 * e, 0.6); arm(false, 1.0 * e, 0.4); j.head.rotation.z = 0.2 * sd * e; }
    else { const k1 = clamp(n / 0.45, 0, 1), k2 = clamp((n - 0.4) / 0.6, 0, 1), e2 = smoothE(k2); j.hips.position.y = H0 - 0.33 * smoothE(k1); lim(true, 1.15 * smoothE(k1), -1.7 * smoothE(k1), 0); lim(false, 1.15 * smoothE(k1), -1.7 * smoothE(k1), 0); pv.rotation.set(-1.5 * e2, 0, 0); pv.position.y = 0.17 * e2 + 0.07 * smoothE(k1) * (1 - e2); arm(true, 0.6 * e2 + 0.2, 0.9 * e2); arm(false, 0.6 * e2 + 0.2, 0.9 * e2); j.spine.rotation.x = -0.35 * smoothE(k1); j.head.rotation.x = 0.4 * e2; }
  }
  /* ---- held gun + two-hand IK ---- */
  gunPose(gun, yaw, pitch, len, ikW = 1) {
    const S = this.S, j = this.j, sc = this.sc; gun.scale.setScalar(GUN_AV * sc / (gun.userData.baseScale || 1));
    this.root.updateMatrixWorld(true); j.chest.getWorldPosition(_cw);
    const sy = Math.sin(yaw), cy = Math.cos(yaw), spr = S.spr * (1 - S.ads), ads = S.ads, pr = S.pr, rel = this.rel, rk = rel > 0 ? Math.sin(rel * PI) : 0;
    const R = lerp(0.17, 0.05, ads) + 0.04 * spr, U = lerp(-0.15, 0.13, ads) - 0.19 * spr + 0.2 * pr * (1 - ads) - 0.05 * S.land + (this.gunDy || 0), F = lerp(0.3, 0.43, ads) - 0.1 * spr - 0.07 * S.fire + 0.04 * S.sl;
    // body-frame right = (cy,0,-sy); forward = (-sy,0,-cy)
    _off.set(cy * R - sy * F, U, -sy * R - cy * F).multiplyScalar(sc);
    if (this.rollQ && this.act && this.act.name === 'roll') _off.applyQuaternion(this.rollQ);
    gun.position.copy(_cw).add(_off);
    _pitchQ.setFromEuler(new THREE.Euler(pitch - 0.5 * spr + 0.12 * S.fire + 0.3 * rk, yaw + 0.38 * spr, 0.1 * spr + 0.25 * rk, 'YXZ'));
    gun.quaternion.copy(_pitchQ); if (this.act && this.act.name === 'roll') gun.quaternion.premultiply(this.rollQ);
    gun.updateMatrixWorld(true);
    if (this.ikOff || this.dead || ikW <= 0) return;
    const aR = this._aR || (this._aR = { u: j.uaR, l: j.faR, w: j.hR }), aL = this._aL || (this._aL = { u: j.uaL, l: j.faL, w: j.hL });
    _pl.set(cy * 0.55 + sy * 0.25, -1, -sy * 0.55 + cy * 0.25); if (!(this.act && this.act.noIKR)) { _tg.set(0, -0.012, 0.075); gun.localToWorld(_tg); solveArm(aR, _tg, _pl, ikW); }
    if (len > 0.3) {
      if (rel > 0) { // reload: left hand goes to the mag pouch, then back to the magwell, then foregrip
        const k = rel; let tx, ty, tz; const grip = V3(0, -0.035, -len * 0.32), pouch = V3(-0.12, -0.34, -0.1), well = V3(0, -0.12, -len * 0.05);
        let from, to, f; if (k < 0.3) { from = grip; to = pouch; f = smoothE(k / 0.3); } else if (k < 0.55) { from = pouch; to = pouch; f = 0; } else if (k < 0.8) { from = pouch; to = well; f = smoothE((k - 0.55) / 0.25); } else { from = well; to = grip; f = smoothE((k - 0.8) / 0.2); }
        _tg.copy(from).lerp(to, f); if (k >= 0.3 && k < 0.55) { _tg.copy(pouch); gun.localToWorld(_tg); _tg.copy(_cw).add(V3(-0.1 * cy, -0.38, 0.1 * sy).multiplyScalar(sc)); } else gun.localToWorld(_tg);
      } else { _tg.set(0, -0.035, -len * 0.32); gun.localToWorld(_tg); }
      _pl.set(-cy * 0.55 + sy * 0.25, -1, sy * 0.55 + cy * 0.25); solveArm(aL, _tg, _pl, ikW);
    }
  }
}
/* build a Puppet for any combatant (player / bot / lobby) */
function lookOf(p) { return Object.assign({}, DEFAULT_LOOK, p || {}); }
/* ============================ ASSET LOADING =============================== */
function loadGLB(url) { return new Promise((res) => { try { new GLTFLoader().load(url, (g) => res(g), undefined, () => res(null)); } catch { res(null); } }); }
async function loadAssets(onProg) {
  const gunIds = [...new Set(Object.values(WEAPONS).map((w) => w.glb))];
  let done = 0, total = gunIds.length + 5; const tick = () => { done++; onProg && onProg(done / total); };
  const jobs = [];
  gunIds.forEach((id) => jobs.push(loadGLB(CFG.GUN_DIR + id + '.glb').then((g) => { if (g) G.assets.guns[id] = g; tick(); })));
  jobs.push(loadGLB('./assets/car.glb').then((g) => { if (g) G.assets.car = g; }));
  for (const f of ['bluecar', 'car2']) jobs.push(loadGLB('./assets/cars/' + f + '.glb').then((g) => { if (g) G.assets.cars[f] = g; }));
  for (let i = 1; i <= 5; i++) jobs.push(loadGLB(CFG.SHIP_DIR + 'ship' + i + '.glb').then((g) => { if (g) G.assets.ships[i] = g; tick(); }));
  await Promise.all(jobs);
  // normalise every gun: origin at the grip, barrel toward -Z, scaled to its real length
  for (const [id, w] of Object.entries(WEAPONS)) {
    const src = G.assets.guns[w.glb]; const grp = new THREE.Group(); let muzzle = V3(0, 0.03, -w.len * 0.6);
    if (src) {
      const m = src.scene.clone(true); m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
      const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(V3()); const s = w.len / sz.z;
      const gx = 0, gy = bb.min.y + (bb.max.y - bb.min.y) * w.grip[0], gz = bb.max.z - sz.z * w.grip[1];
      m.scale.setScalar(s); m.position.set(-gx * s, -gy * s, -gz * s); grp.add(m);
      muzzle = V3(0, (bb.min.y + sz.y * 0.74 - gy) * s, (bb.min.z - gz) * s);
    } else {
      const mt = new THREE.MeshStandardMaterial({ color: 0x23272d, metalness: 0.6, roughness: 0.4 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, w.len), mt); b.position.z = -w.len * 0.35; grp.add(b);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.06), mt); h.position.set(0, -0.1, 0.02); grp.add(h);
    }
    GUN_TMPL[id] = { group: grp, muzzle };
  }
}
function makeGun(id) {
  const t = GUN_TMPL[id]; const g = new THREE.Group(); g.add(t.group.clone(true));
  const mz = new THREE.Object3D(); mz.position.copy(t.muzzle); g.add(mz); g.userData.muzzle = mz; return g;
}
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
/* ===================== PROCEDURAL TEXTURES & MATERIALS ==================== */
let TEXQ = 512;
function cv(s, w = s, h = s) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function mkTex(c, srgb = true, rep = true) {
  const t = new THREE.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = G.renderer ? Math.min(8, G.renderer.capabilities.getMaxAnisotropy()) : 4; return t;
}
const trand = mulberry32(77);
const tr = (a = 0, b = 1) => a + trand() * (b - a);
function fillNoise(x, s, base, amp, grain = 1) {
  x.fillStyle = base; x.fillRect(0, 0, s, s); const id = x.getImageData(0, 0, s, s), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const n = (trand() - 0.5) * amp; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(id, 0, 0);
}
function blotches(x, s, n, rmin, rmax, cols, a0 = 0.05, a1 = 0.18) {
  for (let i = 0; i < n; i++) {
    const px = tr(0, s), py = tr(0, s), r = tr(rmin, rmax), c = pick(cols), a = tr(a0, a1);
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) {
      const X = px + ox, Y = py + oy; if (X + r < 0 || X - r > s || Y + r < 0 || Y - r > s) continue;
      const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, c.replace('A', a)); g.addColorStop(1, c.replace('A', 0)); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2);
    }
  }
}
function cracks(x, s, n, col = 'rgba(15,15,15,0.55)', w = 1.2) {
  x.strokeStyle = col; x.lineWidth = w;
  for (let i = 0; i < n; i++) { let px = tr(0, s), py = tr(0, s), a = tr(0, 6.28); x.beginPath(); x.moveTo(px, py); const L = tr(4, 14); for (let k = 0; k < L; k++) { a += tr(-0.7, 0.7); px += Math.cos(a) * tr(6, 22) * s / 512; py += Math.sin(a) * tr(6, 22) * s / 512; x.lineTo(px, py); } x.stroke(); }
}
function streaks(x, s, n, col, h0 = 0.2, h1 = 0.9) { for (let i = 0; i < n; i++) { const px = tr(0, s), L = tr(h0, h1) * s, g = x.createLinearGradient(0, 0, 0, L); g.addColorStop(0, col.replace('A', tr(0.06, 0.22))); g.addColorStop(1, col.replace('A', 0)); x.fillStyle = g; x.fillRect(px, 0, tr(1, 5), L); } }
function texConcrete() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#8b8983', 26); blotches(x, s, 40, 30, 120, ['rgba(60,58,54,A)', 'rgba(170,166,158,A)'], 0.05, 0.2); streaks(x, s, 26, 'rgba(30,28,24,A)'); cracks(x, s, 9); return c; }
function texPlaster() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#b4a892', 20); blotches(x, s, 30, 40, 140, ['rgba(110,90,66,A)', 'rgba(210,200,180,A)', 'rgba(70,64,58,A)'], 0.05, 0.22); for (let i = 0; i < 9; i++) { const px = tr(0, s), py = tr(0, s), r = tr(18, 60); x.fillStyle = 'rgba(122,92,74,0.9)'; x.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, rr_ = r * tr(0.6, 1.2); x.lineTo(px + Math.cos(a) * rr_, py + Math.sin(a) * rr_); } x.fill(); } streaks(x, s, 30, 'rgba(40,34,28,A)'); cracks(x, s, 7); return c; }
function texBrick() {
  const s = TEXQ, c = cv(s), x = c.getContext('2d'); x.fillStyle = '#8f8a80'; x.fillRect(0, 0, s, s); const rows = 16, cols = 8, bh = s / rows, bw = s / cols;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) { const off = (r % 2) * bw / 2, hue = tr(8, 22), l = tr(30, 44); x.fillStyle = `hsl(${hue},${tr(35, 55)}%,${l}%)`; x.fillRect(k * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3); if (off) x.fillRect(k * bw + off - bw + 1.5, r * bh + 1.5, bw - 3, bh - 3); }
  blotches(x, s, 28, 30, 120, ['rgba(20,16,14,A)', 'rgba(200,190,170,A)'], 0.05, 0.25); streaks(x, s, 30, 'rgba(15,12,10,A)'); cracks(x, s, 5); return c;
}
function texAsphalt() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#34353a', 34); blotches(x, s, 36, 30, 110, ['rgba(12,12,14,A)', 'rgba(90,90,92,A)', 'rgba(70,52,30,A)'], 0.06, 0.24); cracks(x, s, 16, 'rgba(8,8,8,0.7)', 1.4); return c; }
function texRoad(horizontal = true) {
  const w = TEXQ * 2, h = TEXQ * 2, c = cv(0, w, h), x = c.getContext('2d'); const base = texAsphalt(); x.drawImage(base, 0, 0, w / 2, h / 2); x.drawImage(base, w / 2, 0, w / 2, h / 2); x.drawImage(base, 0, h / 2, w / 2, h / 2); x.drawImage(base, w / 2, h / 2, w / 2, h / 2);
  // canvas = 10 m (u, along road) x 20 m (v, across)
  x.fillStyle = 'rgba(232,184,48,0.88)'; for (const dy of [-6, 6]) x.fillRect(0, h / 2 + dy - 3, w, 6);
  x.fillStyle = 'rgba(226,226,220,0.8)'; for (let k = 0; k < 4; k++) { x.fillRect(k * w / 4 + 10, h * 0.08, w / 8, 7); x.fillRect(k * w / 4 + 10, h * 0.92 - 7, w / 8, 7); }
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(30,30,32,${tr(0.1, 0.4)})`; x.fillRect(tr(0, w), tr(0, h), tr(2, 9), tr(1, 3)); }   // worn paint
  return c;
}
function texMetal() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#6c747a', 18); for (let i = 0; i < 32; i++) { const g = x.createLinearGradient(i * s / 32, 0, (i + 1) * s / 32, 0); g.addColorStop(0, 'rgba(0,0,0,0.30)'); g.addColorStop(0.5, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0.30)'); x.fillStyle = g; x.fillRect(i * s / 32, 0, s / 32, s); } blotches(x, s, 30, 20, 90, ['rgba(130,70,30,A)', 'rgba(90,50,24,A)', 'rgba(20,20,20,A)'], 0.12, 0.4); streaks(x, s, 40, 'rgba(110,52,20,A)'); return c; }
function texRust() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#7a4a2c', 40); blotches(x, s, 50, 20, 90, ['rgba(40,20,10,A)', 'rgba(170,100,50,A)', 'rgba(90,100,90,A)'], 0.1, 0.4); streaks(x, s, 36, 'rgba(30,14,8,A)'); return c; }
function texWood() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#5d4631', 18); for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(0,0,0,${tr(0.15, 0.35)})`; x.fillRect(0, i * s / 8, s, 2); x.fillStyle = `hsla(30,${tr(20, 35)}%,${tr(22, 34)}%,0.35)`; x.fillRect(0, i * s / 8 + 2, s, s / 8 - 2); } for (let i = 0; i < 120; i++) { x.strokeStyle = `rgba(30,18,8,${tr(0.08, 0.25)})`; x.beginPath(); const y = tr(0, s); x.moveTo(0, y); x.lineTo(s, y + tr(-4, 4)); x.stroke(); } return c; }
function texTile() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); const n = 8, t = s / n; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { x.fillStyle = (i + k) % 2 ? '#8a8578' : '#6c685f'; x.fillRect(k * t, i * t, t, t); } x.strokeStyle = 'rgba(20,18,14,0.6)'; x.lineWidth = 2; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * t, 0); x.lineTo(i * t, s); x.moveTo(0, i * t); x.lineTo(s, i * t); x.stroke(); } blotches(x, s, 40, 30, 110, ['rgba(30,26,20,A)', 'rgba(150,140,120,A)'], 0.06, 0.25); cracks(x, s, 8); return c; }
function texSidewalk() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#85837d', 22); x.strokeStyle = 'rgba(20,20,20,0.6)'; x.lineWidth = 2; x.strokeRect(1, 1, s - 2, s - 2); x.beginPath(); x.moveTo(s / 2, 0); x.lineTo(s / 2, s); x.moveTo(0, s / 2); x.lineTo(s, s / 2); x.stroke(); blotches(x, s, 30, 20, 90, ['rgba(40,38,32,A)', 'rgba(160,156,140,A)'], 0.05, 0.2); cracks(x, s, 6); return c; }
function texGravel() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#6a655d', 60); for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${tr(30, 140) | 0},${tr(30, 130) | 0},${tr(30, 120) | 0},0.5)`; x.fillRect(tr(0, s), tr(0, s), tr(1, 4), tr(1, 3.5)); } return c; }
function texGround() { const s = TEXQ, c = cv(s), x = c.getContext('2d'); fillNoise(x, s, '#5f5a4c', 36); blotches(x, s, 50, 30, 120, ['rgba(60,70,36,A)', 'rgba(120,104,80,A)', 'rgba(30,26,20,A)'], 0.08, 0.28); return c; }
function texHazard() { const s = 128, c = cv(s), x = c.getContext('2d'); x.fillStyle = '#e0a82a'; x.fillRect(0, 0, s, s); x.fillStyle = '#1a1a1a'; for (let i = -2; i < 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 16, 0); x.lineTo(i * 32 + 16 + s, s); x.lineTo(i * 32 + s, s); x.fill(); } blotches(x, s, 20, 10, 40, ['rgba(20,10,0,A)'], 0.1, 0.4); return c; }
function texContainer(col) { const s = 256, c = cv(s), x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, s, s); for (let i = 0; i < 22; i++) { x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(i * s / 22, 0, 3, s); x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(i * s / 22 + 3, 0, 2, s); } blotches(x, s, 24, 10, 60, ['rgba(110,56,20,A)', 'rgba(20,16,12,A)'], 0.15, 0.45); streaks(x, s, 22, 'rgba(90,40,12,A)'); x.fillStyle = 'rgba(240,240,230,0.7)'; x.font = 'bold 18px sans-serif'; x.fillText('MSKU 4471', 18, 36); return c; }

function signTexture(text, { bg = '#1c3a48', fg = '#eee9d8', w = 512, h = 128, size = 64, border = true, sub = '' } = {}) {
  const c = cv(0, w, h), x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); if (border) { x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16); }
  x.fillStyle = fg; x.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, sub ? h * 0.4 : h / 2); if (sub) { x.font = `${size * 0.4}px Arial`; x.fillText(sub, w / 2, h * 0.76); }
  blotches(x, w, 12, 20, 60, ['rgba(0,0,0,A)'], 0.1, 0.3); const t = mkTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
function glowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.35)') { const c = cv(64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, inner); g.addColorStop(0.35, mid); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = mkTex(c, true, false); return t; }
function smokeTexture() { const s = 128, c = cv(s), x = c.getContext('2d'); for (let i = 0; i < 26; i++) { const px = tr(30, 98), py = tr(30, 98), r = tr(14, 34), g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); } const gg = x.createRadialGradient(64, 64, 20, 64, 64, 64); gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = gg; x.fillRect(0, 0, s, s); return mkTex(c, true, false); }
function holeTexture() { const s = 64, c = cv(s), x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(5,5,5,0.95)'); g.addColorStop(0.25, 'rgba(8,8,8,0.9)'); g.addColorStop(0.5, 'rgba(30,26,22,0.45)'); g.addColorStop(1, 'rgba(30,26,22,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); return mkTex(c, true, false); }

let MAT = {};
function buildMaterials() {
  TEXQ = G.quality === 'low' ? 256 : 512;
  const mk = (cnv, tile, o = {}) => { const t = mkTex(cnv); const m = new THREE.MeshStandardMaterial({ map: t, bumpMap: o.bump === false ? null : t, bumpScale: o.bs ?? 1.6, roughness: o.r ?? 0.92, metalness: o.m ?? 0.02, vertexColors: true }); m.userData.tile = tile; return m; };
  MAT = {
    concrete: mk(texConcrete(), 4), plaster: mk(texPlaster(), 4), brick: mk(texBrick(), 3.2, { r: 0.95 }), asphalt: mk(texAsphalt(), 6, { r: 0.85 }),
    roadH: mk(texRoad(), 10, { r: 0.8, bs: 0.8 }), sidewalk: mk(texSidewalk(), 2.4, { r: 0.9 }), metal: mk(texMetal(), 3, { r: 0.55, m: 0.55 }), rust: mk(texRust(), 3, { r: 0.8, m: 0.35 }),
    wood: mk(texWood(), 2.5, { r: 0.9 }), tile: mk(texTile(), 2.4, { r: 0.45, m: 0.05 }), gravel: mk(texGravel(), 2.2, { r: 1, bs: 2.4 }), ground: mk(texGround(), 7, { r: 1 }), hazard: mk(texHazard(), 1.2, { r: 0.7 }),
    props: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.45 }),
    cont1: mk(texContainer('#8a3a2a'), 6, { r: 0.6, m: 0.4 }), cont2: mk(texContainer('#2f5a6a'), 6, { r: 0.6, m: 0.4 }), cont3: mk(texContainer('#b58a2a'), 6, { r: 0.6, m: 0.4 }), cont4: mk(texContainer('#4a5a3a'), 6, { r: 0.6, m: 0.4 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0d151b, roughness: 0.06, metalness: 0.9, vertexColors: false, transparent: true, opacity: 0.88 }),
  };
}
/* ===================== GEOMETRY ACCUMULATION + COLLISION =================== */
const ACC = {};            // "mat|cx|cz" -> {mat, pos[], nor[], uv[], col[], idx[]}
const COL = [];            // static colliders {x0,y0,z0,x1,y1,z1}
const CELL = 6, GN = 56, GOFF = 168;      // collision grid: 56 x 56 cells of 6 m, origin -168
const GRID = Array.from({ length: GN * GN }, () => []);
let STAMP = 1;
const CHUNK = 58;
const colHex = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
function chunkOf(mat, x, z) { const k = mat + '|' + Math.floor(x / CHUNK) + '|' + Math.floor(z / CHUNK); return ACC[k] || (ACC[k] = { mat, pos: [], nor: [], uv: [], col: [], idx: [] }); }
const FACES = [  // normal, 4 corner signs (x,y,z) in local box space, uv axes
  [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], 'zy'], [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], 'zy'],
  [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], 'xz'], [[0, -1, 0], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], 'xz'],
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], 'xy'], [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], 'xy'],
];
/* emit a (possibly Y-rotated) box. cy = bottom, w/d = footprint, h = height */
function emitBox(mat, cx, cy, cz, w, h, d, o = {}) {
  const ch = chunkOf(mat, cx, cz), tile = (MAT[mat] && MAT[mat].userData.tile) || 3, ry = o.ry || 0, c = o.c !== undefined ? (Array.isArray(o.c) ? o.c : colHex(o.c)) : [1, 1, 1];
  const cs = Math.cos(ry), sn = Math.sin(ry), ox = rr(0, 1), oy = rr(0, 1), hw = w / 2, hh = h / 2, hd = d / 2;
  const skip = o.skip || 0;   // bit i = skip face i
  for (let f = 0; f < 6; f++) {
    if (skip & (1 << f)) continue;
    const [n, corners, uvs] = FACES[f], base = ch.pos.length / 3, nx = n[0] * cs + n[2] * sn, nz = -n[0] * sn + n[2] * cs;
    for (const k of corners) {
      const lx = k[0] * hw, ly = k[1] * hh, lz = k[2] * hd, px = cx + lx * cs + lz * sn, pz = cz - lx * sn + lz * cs;
      ch.pos.push(px, cy + hh + ly, pz); ch.nor.push(nx, n[1], nz); ch.col.push(c[0], c[1], c[2]);
      const L = { x: lx, y: ly, z: lz }; ch.uv.push(L[uvs[0]] / tile + ox, L[uvs[1]] / tile + oy);
    }
    ch.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
/* vertical prism (cylinder / silo / barrel) */
function emitCyl(mat, cx, cy, cz, r, h, o = {}) {
  const ch = chunkOf(mat, cx, cz), seg = o.seg || 10, tile = (MAT[mat] && MAT[mat].userData.tile) || 3, c = o.c !== undefined ? (Array.isArray(o.c) ? o.c : colHex(o.c)) : [1, 1, 1], r2 = o.r2 ?? r;
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, base = ch.pos.length / 3;
    for (const [a, rad, y] of [[a0, r, 0], [a1, r, 0], [a1, r2, h], [a0, r2, h]]) { ch.pos.push(cx + Math.cos(a) * rad, cy + y, cz + Math.sin(a) * rad); ch.nor.push(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)); ch.col.push(c[0], c[1], c[2]); ch.uv.push(a / 6.2832 * r * 6.2832 / tile, y / tile); }
    ch.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  if (!o.noCap) { const base = ch.pos.length / 3; ch.pos.push(cx, cy + h, cz); ch.nor.push(0, 1, 0); ch.col.push(c[0] * 0.9, c[1] * 0.9, c[2] * 0.9); ch.uv.push(0.5, 0.5); for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832; ch.pos.push(cx + Math.cos(a) * r2, cy + h, cz + Math.sin(a) * r2); ch.nor.push(0, 1, 0); ch.col.push(c[0] * 0.9, c[1] * 0.9, c[2] * 0.9); ch.uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); } for (let i = 0; i < seg; i++) ch.idx.push(base, base + 1 + (i + 1) % seg, base + 1 + i); }
}
/* flat horizontal quad with explicit uv scale (roads, ground pads) */
function emitQuad(mat, x0, z0, x1, z1, y, uvFn, c = [1, 1, 1]) {
  const ch = chunkOf(mat, (x0 + x1) / 2, (z0 + z1) / 2), base = ch.pos.length / 3;
  for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) { ch.pos.push(x, y, z); ch.nor.push(0, 1, 0); ch.col.push(c[0], c[1], c[2]); const t = uvFn(x, z); ch.uv.push(t[0], t[1]); }
  ch.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
function addCollider(x0, y0, z0, x1, y1, z1, extra) {
  const b = { x0, y0, z0, x1, y1, z1, id: COL.length, ...extra }; COL.push(b);
  const ix0 = clamp(Math.floor((x0 + GOFF) / CELL), 0, GN - 1), ix1 = clamp(Math.floor((x1 + GOFF) / CELL), 0, GN - 1), iz0 = clamp(Math.floor((z0 + GOFF) / CELL), 0, GN - 1), iz1 = clamp(Math.floor((z1 + GOFF) / CELL), 0, GN - 1);
  for (let i = ix0; i <= ix1; i++) for (let k = iz0; k <= iz1; k++) GRID[k * GN + i].push(b); return b;
}
/* THE builder call: visual box + collider. x,z = centre, y = bottom */
function box(mat, x, y, z, w, h, d, o = {}) {
  if (o.vis !== false) emitBox(mat, x, y, z, w, h, d, o);
  if (o.col !== false) { const ry = o.ry || 0; let ew = w, ed = d; if (ry) { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); ew = w * c + d * s; ed = w * s + d * c; } addCollider(x - ew / 2, y, z - ed / 2, x + ew / 2, y + h, z + ed / 2); }
}
function forBoxes(x0, z0, x1, z1, cb) {
  const ix0 = clamp(Math.floor((x0 + GOFF) / CELL), 0, GN - 1), ix1 = clamp(Math.floor((x1 + GOFF) / CELL), 0, GN - 1), iz0 = clamp(Math.floor((z0 + GOFF) / CELL), 0, GN - 1), iz1 = clamp(Math.floor((z1 + GOFF) / CELL), 0, GN - 1), st = ++STAMP;
  for (let i = ix0; i <= ix1; i++) for (let k = iz0; k <= iz1; k++) { const l = GRID[k * GN + i]; for (let j = 0; j < l.length; j++) { const b = l[j]; if (b._s === st) continue; b._s = st; if (cb(b) === false) return; } }
}
/* highest standable surface under a circle (feet at y, may step up STEP) */
function groundAt(x, z, r, y) {
  let g = 0; const lim = y + CFG.STEP + 0.001;
  forBoxes(x - r, z - r, x + r, z + r, (b) => {
    if (b.y1 > lim || b.y1 <= g || b.dyn === false) return;
    const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); if (dx * dx + dz * dz < r * r * 0.7) g = b.y1;
  });
  return g;
}
/* lowest ceiling above feet inside the head clearance */
function ceilingAt(x, z, r, yHead) {
  let c = 1e9;
  forBoxes(x - r, z - r, x + r, z + r, (b) => {
    if (b.y0 < yHead - 0.05 || b.y0 >= c) return; const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); if (dx * dx + dz * dz < r * r * 0.7) c = b.y0;
  });
  return c;
}
/* push a circle out of every box that overlaps vertically; returns {x,z,hit} */
const _rs = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
function resolveXZ(x, z, r, feet, height) {
  let hit = false, nx = 0, nz = 0;
  for (let it = 0; it < 3; it++) {
    let moved = false;
    forBoxes(x - r - 0.05, z - r - 0.05, x + r + 0.05, z + r + 0.05, (b) => {
      if (b.y1 <= feet + CFG.STEP + 0.001 || b.y0 >= feet + height) return;
      const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1); let dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), p = r - d; x += dx / d * p; z += dz / d * p; nx = dx / d; nz = dz / d; }
      else { const l = x - b.x0, rr_ = b.x1 - x, t = z - b.z0, bt = b.z1 - z, m = Math.min(l, rr_, t, bt); if (m === l) { x = b.x0 - r; nx = -1; nz = 0; } else if (m === rr_) { x = b.x1 + r; nx = 1; nz = 0; } else if (m === t) { z = b.z0 - r; nz = -1; nx = 0; } else { z = b.z1 + r; nz = 1; nx = 0; } }
      moved = true; hit = true;
    });
    if (!moved) break;
  }
  _rs.x = x; _rs.z = z; _rs.hit = hit; _rs.nx = nx; _rs.nz = nz; return _rs;
}
/* ray vs world (boxes + ground plane). returns t (or -1) and normal in RAY */
const RAY = { t: -1, nx: 0, ny: 0, nz: 0, box: null };
function rayWorld(ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT, hb = null, hnx = 0, hny = 0, hnz = 0;
  if (dy < -1e-6 && oy > 0) { const t = -oy / dy; if (t < best) { best = t; hb = 'ground'; hnx = 0; hny = 1; hnz = 0; } }
  const ex = ox + dx * best, ez = oz + dz * best;
  forBoxes(Math.min(ox, ex) - 0.5, Math.min(oz, ez) - 0.5, Math.max(ox, ex) + 0.5, Math.max(oz, ez) + 0.5, (b) => {
    if (b.ray === false) return;
    let t0 = 0, t1 = best, nxx = 0, nyy = 0, nzz = 0, ok = true;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, lo = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0, hi = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
      let ta = (lo - o) / d, tb = (hi - o) / d, sg = -1; if (ta > tb) { const s = ta; ta = tb; tb = s; sg = 1; }
      if (ta > t0) { t0 = ta; nxx = nyy = nzz = 0; if (a === 0) nxx = sg; else if (a === 1) nyy = sg; else nzz = sg; }
      if (tb < t1) t1 = tb; if (t0 > t1) { ok = false; break; }
    }
    if (ok && t0 >= 0 && t0 < best) { best = t0; hb = b; hnx = nxx; hny = nyy; hnz = nzz; }
  });
  RAY.box = hb; RAY.t = hb ? best : -1; RAY.nx = hnx; RAY.ny = hny; RAY.nz = hnz; return RAY.t;
}
function losClear(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 0.01) return true;
  return rayWorld(ax, ay, az, dx / L, dy / L, dz / L, L - 0.05) < 0;
}
/* ============================ PROPS & BUILDERS ============================ */
const FIRES = [];          // burning things {x,y,z,s}
const SUPPLY = [];         // static ammo crates {x,z,y}
const SHIP_SPOTS = [];     // crashed ship set pieces
function emitCylZ(mat, ox, oz, ry, lx, ly, lz, r, len, c, seg = 10) {
  const ch = chunkOf(mat, ox, oz), cs = Math.cos(ry), sn = Math.sin(ry), col = Array.isArray(c) ? c : colHex(c);
  const W = (px, py, pz) => [ox + px * cs + pz * sn, py, oz - px * sn + pz * cs];
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832, base = ch.pos.length / 3, m = (a0 + a1) / 2;
    for (const [a, z] of [[a0, -len / 2], [a1, -len / 2], [a1, len / 2], [a0, len / 2]]) { const p = W(lx + Math.cos(a) * r, ly + Math.sin(a) * r, lz + z); ch.pos.push(p[0], p[1], p[2]); const n = W(Math.cos(m), 0, 0); ch.nor.push(n[0], Math.sin(m), n[2] - 0 + 0); ch.col.push(col[0], col[1], col[2]); ch.uv.push(0, 0); }
    ch.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  for (const side of [-1, 1]) { const base = ch.pos.length / 3, cp = W(lx, ly, lz + side * len / 2), n = W(0, 0, side); ch.pos.push(cp[0], cp[1], cp[2]); ch.nor.push(n[0], 0, n[2]); ch.col.push(col[0] * 0.8, col[1] * 0.8, col[2] * 0.8); ch.uv.push(0, 0); for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, p = W(lx + Math.cos(a) * r, ly + Math.sin(a) * r, lz + side * len / 2); ch.pos.push(p[0], p[1], p[2]); ch.nor.push(n[0], 0, n[2]); ch.col.push(col[0] * 0.8, col[1] * 0.8, col[2] * 0.8); ch.uv.push(0, 0); } for (let i = 0; i < seg; i++) { if (side > 0) ch.idx.push(base, base + 1 + i, base + 1 + (i + 1) % seg); else ch.idx.push(base, base + 1 + (i + 1) % seg, base + 1 + i); } }
}
/* local-space box helper (rotated by ry about ox,oz) - visual only */
function lbox(mat, ox, oz, ry, lx, y, lz, w, h, d, c, extra = {}) { const cs = Math.cos(ry), sn = Math.sin(ry); emitBox(mat, ox + lx * cs + lz * sn, y, oz - lx * sn + lz * cs, w, h, d, { ry, c, skip: 8, ...extra }); }

const CAR_SPOTS = [];
function car(x, z, ry, o = {}) {
  if (G.assets.car) { const c1 = Math.abs(Math.cos(ry)), s1 = Math.abs(Math.sin(ry)); CAR_SPOTS.push({ x, z, ry, burnt: !!o.burnt }); addCollider(x - (4.4 * c1 + 1.9 * s1) / 2, 0, z - (4.4 * s1 + 1.9 * c1) / 2, x + (4.4 * c1 + 1.9 * s1) / 2, 1.55, z + (4.4 * s1 + 1.9 * c1) / 2, { car: true }); if (o.burnt || o.fire) FIRES.push({ x, y: 1.4, z, s: o.fire ? 1.4 : 0.9, burn: !!o.fire }); return; }
  const body = o.c ?? rpick([0x7a2f2a, 0x31485f, 0x6b6e70, 0x8a8372, 0x3d4a35, 0xa3a39c, 0x57331f, 0x1f2a36]), burnt = !!o.burnt, B = burnt ? 0x1c1a18 : body, rust = burnt ? 0x2a1d14 : 0x6b4a32;
  const lift = o.flat ? 0.0 : 0.22;
  lbox('props', x, z, ry, 0, lift + 0.18, 0, 4.4, 0.62, 1.86, B);
  lbox('props', x, z, ry, 1.45, lift + 0.8, 0, 1.45, 0.08, 1.7, rust);            // hood
  lbox('props', x, z, ry, -1.7, lift + 0.8, 0, 0.9, 0.08, 1.7, rust);             // boot
  lbox('props', x, z, ry, -0.25, lift + 0.8, 0, 2.3, 0.6, 1.64, burnt ? 0x0c0c0c : 0x0f161c);  // glass band
  lbox('props', x, z, ry, -0.25, lift + 1.4, 0, 2.05, 0.07, 1.56, B);              // roof
  for (const px of [-1.2, 0.7]) for (const pz of [-0.82, 0.82]) lbox('props', x, z, ry, px, lift + 0.8, pz, 0.1, 0.6, 0.1, B, { skip: 0 });  // pillars
  lbox('props', x, z, ry, 2.18, lift + 0.2, 0, 0.12, 0.3, 1.8, 0x2a2a2a); lbox('props', x, z, ry, -2.18, lift + 0.2, 0, 0.12, 0.3, 1.8, 0x2a2a2a);
  lbox('props', x, z, ry, 2.22, lift + 0.46, 0.6, 0.06, 0.12, 0.3, burnt ? 0x222 : 0xcfc89a); lbox('props', x, z, ry, 2.22, lift + 0.46, -0.6, 0.06, 0.12, 0.3, burnt ? 0x222 : 0xcfc89a);
  lbox('props', x, z, ry, -2.22, lift + 0.46, 0.6, 0.06, 0.12, 0.3, 0x5a1612); lbox('props', x, z, ry, -2.22, lift + 0.46, -0.6, 0.06, 0.12, 0.3, 0x5a1612);
  for (const px of [-1.4, 1.4]) for (const pz of [-0.86, 0.86]) emitCylZ('props', x, z, ry, px, 0.34, pz, 0.34, 0.24, 0x141414, 9);
  let c1 = Math.abs(Math.cos(ry)), s1 = Math.abs(Math.sin(ry)); const ew = 4.4 * c1 + 1.9 * s1, ed = 4.4 * s1 + 1.9 * c1;
  addCollider(x - ew / 2, 0, z - ed / 2, x + ew / 2, 1.55, z + ed / 2, { car: true });
  if (burnt || o.fire) FIRES.push({ x, y: 1.4, z, s: o.fire ? 1.4 : 0.9, burn: !!o.fire });
}
function barrel(x, z, c, y = 0, tall = false) { const h = 0.95; emitCyl('props', x, y, z, 0.3, h, { c: c ?? rpick([0x2f5f8f, 0x8a2f26, 0x4f5a3a, 0x555a60, 0x8f6a24]), seg: 9 }); emitCyl('props', x, y + 0.25, z, 0.315, 0.06, { c: 0x222222, seg: 9, noCap: true }); emitCyl('props', x, y + 0.65, z, 0.315, 0.06, { c: 0x222222, seg: 9, noCap: true }); addCollider(x - 0.3, y, z - 0.3, x + 0.3, y + h, z + 0.3); }
function crate(x, z, s = 1, y = 0, ry = 0, c = 0xa98a5e) { box('wood', x, y, z, s, s, s, { ry, c }); }
function pallet(x, z, ry = 0) { box('wood', x, 0, z, 1.2, 0.15, 1.0, { ry, c: 0x9a7c52, col: false }); }
function sandbags(x, z, len, ry, h = 1.1) { const n = Math.ceil(h / 0.28); for (let i = 0; i < n; i++) { const w = len - i * 0.18; box('props', x, i * 0.28, z, w, 0.28, 0.7 - i * 0.04, { ry, c: i % 2 ? 0x8f8366 : 0x7f7458, col: false }); } const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); addCollider(x - (len * c + 0.7 * s) / 2, 0, z - (len * s + 0.7 * c) / 2, x + (len * c + 0.7 * s) / 2, h, z + (len * s + 0.7 * c) / 2); }
function jersey(x, z, ry = 0) { box('concrete', x, 0, z, 3, 0.85, 0.5, { ry, c: 0xc2beb4 }); box('hazard', x, 0.62, z, 3.02, 0.16, 0.52, { ry, col: false }); }
function dumpster(x, z, ry = 0) { box('props', x, 0, z, 2.0, 1.3, 1.0, { ry, c: 0x2c5a3a }); box('props', x, 1.3, z, 2.1, 0.08, 1.1, { ry, c: 0x1c3a26, col: false }); }
function lamp(x, z, ry = 0) { emitCyl('props', x, 0, z, 0.09, 6.6, { c: 0x3a3d40, seg: 6 }); lbox('props', x, z, ry, 0.9, 6.5, 0, 1.9, 0.1, 0.12, 0x3a3d40); lbox('props', x, z, ry, 1.7, 6.38, 0, 0.5, 0.14, 0.3, 0xd7caa0, { skip: 0 }); addCollider(x - 0.1, 0, z - 0.1, x + 0.1, 6.6, z + 0.1); }
function bench(x, z, ry = 0) { box('wood', x, 0.42, z, 1.8, 0.1, 0.5, { ry, c: 0x6c5238, col: false }); box('props', x, 0, z, 1.7, 0.42, 0.1, { ry, c: 0x2a2a2a, col: false }); box('wood', x, 0.7, z - 0.2, 1.8, 0.4, 0.07, { ry, c: 0x6c5238, col: false }); addCollider(x - 0.9, 0, z - 0.3, x + 0.9, 0.5, z + 0.3); }
function tree(x, z, h = 4.2) { emitCyl('props', x, 0, z, 0.22, h, { c: 0x3a2e24, seg: 7, r2: 0.12 }); addCollider(x - 0.22, 0, z - 0.22, x + 0.22, h, z + 0.22, { ray: true }); for (let i = 0; i < 6; i++) { const a = rr(0, 6.28), L = rr(1.2, 2.4), y = h * rr(0.55, 0.95); emitBox('props', x + Math.cos(a) * L * 0.5, y, z + Math.sin(a) * L * 0.5, L, 0.1, 0.1, { ry: -a, c: 0x3a2e24, skip: 8 }); } }
function rubble(x, z, r = 1.6, n = 7, y = 0) { for (let i = 0; i < n; i++) { const a = rr(0, 6.28), d = rr(0, r), s = rr(0.35, 1.0), hh = rr(0.25, 0.8); box(rpick(['concrete', 'brick', 'concrete']), x + Math.cos(a) * d, y, z + Math.sin(a) * d, s * 1.4, hh, s, { ry: rr(0, 3), c: rpick([0xa8a49a, 0x8a8478, 0x9a8f80]) }); } }
function tires(x, z) { for (let i = 0; i < 4; i++) emitCyl('props', x + (i % 2) * 0.1, i * 0.22, z + (i % 2) * 0.1, 0.42, 0.22, { c: 0x161616, seg: 9 }); addCollider(x - 0.45, 0, z - 0.45, x + 0.55, 0.9, z + 0.55); }
function container(x, y, z, ry, mi) { box('cont' + mi, x, y, z, 6, 2.6, 2.4, { ry, c: 0xe8e0d0 }); }
function shelf(x, z, ry, len = 3.2) { for (let i = 0; i < 4; i++) box('props', x, 0.3 + i * 0.7, z, len, 0.05, 0.6, { ry, c: 0x4a5a6a, col: false }); for (const s of [-1, 1]) { const c = Math.cos(ry), sn = Math.sin(ry); box('props', x + s * len / 2 * c, 0, z - s * len / 2 * sn, 0.06, 2.4, 0.6, { ry, c: 0x3a4a5a, col: false }); } box('props', x, 0, z, len, 2.0, 0.6, { ry, vis: false }); for (let i = 0; i < 6; i++) emitBox('wood', x + rr(-len / 2 + 0.4, len / 2 - 0.4) * Math.cos(ry), 0.35 + Math.floor(rr(0, 3)) * 0.7, z - rr(-len / 2 + 0.4, len / 2 - 0.4) * Math.sin(ry), 0.5, 0.4, 0.45, { ry, c: 0x9a7a52 }); }
function supplyCrate(x, z, y = 0) { box('props', x, y, z, 1.0, 0.55, 0.65, { c: 0x4a5a2c }); box('props', x, y + 0.55, z, 1.05, 0.06, 0.7, { c: 0x2c3a1a, col: false }); SUPPLY.push({ x, z, y: y + 0.6 }); }
function signBoard(x, y, z, w, h, ry, text, o = {}) {   // textured sign panel (separate mesh, no collider)
  SIGNS.push({ x, y, z, w, h, ry, text, o });
}
const SIGNS = [];

/* free-space test for clutter */
function freeSpot(x, z, r) { let ok = Math.abs(x) < CFG.HALF - 1 && Math.abs(z) < CFG.HALF - 1; if (!ok) return false; forBoxes(x - r, z - r, x + r, z + r, (b) => { if (b.y0 > 2.5 || b.y1 < 0.2) return; const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); if (dx * dx + dz * dz < r * r) { ok = false; return false; } }); return ok; }
function clutter(x0, x1, z0, z1, n, kinds) {
  let tries = 0; while (n > 0 && tries++ < n * 30) {
    const x = rr(x0, x1), z = rr(z0, z1), k = rpick(kinds);
    if (k === 'car' && freeSpot(x, z, 3.4)) { car(x, z, rpick([0, Math.PI / 2, rr(0, 3.14)]), { burnt: RNG() < 0.2, fire: RNG() < 0.06 }); n--; }
    else if (k === 'crate' && freeSpot(x, z, 1.2)) { crate(x, z, rr(0.9, 1.3), 0, rr(0, 3)); if (RNG() < 0.4 && freeSpot(x + 1.2, z, 0.9)) crate(x + 1.2, z + 0.1, 0.9); if (RNG() < 0.3) crate(x + 0.1, z, 0.8, 1.0, rr(0, 3)); n--; }
    else if (k === 'barrel' && freeSpot(x, z, 0.9)) { barrel(x, z); if (RNG() < 0.6) barrel(x + 0.7, z + 0.2); if (RNG() < 0.3) barrel(x - 0.6, z + 0.6); n--; }
    else if (k === 'rubble' && freeSpot(x, z, 2.2)) { rubble(x, z); n--; }
    else if (k === 'sandbag' && freeSpot(x, z, 2.4)) { sandbags(x, z, rr(3, 4.4), rpick([0, Math.PI / 2, rr(0, 3)])); n--; }
    else if (k === 'jersey' && freeSpot(x, z, 2.2)) { jersey(x, z, rpick([0, Math.PI / 2, rr(0, 3)])); n--; }
    else if (k === 'dumpster' && freeSpot(x, z, 2)) { dumpster(x, z, rpick([0, Math.PI / 2])); n--; }
    else if (k === 'tires' && freeSpot(x, z, 0.8)) { tires(x, z); n--; }
    else if (k === 'tree' && freeSpot(x, z, 1)) { tree(x, z, rr(3.4, 5.2)); n--; }
    else if (k === 'lamp' && freeSpot(x, z, 0.6)) { lamp(x, z, rr(0, 6.28)); n--; }
    else if (k === 'bench' && freeSpot(x, z, 1.2)) { bench(x, z, rpick([0, Math.PI / 2])); n--; }
  }
}

/* ------------------------------ WALLS / BUILDINGS ------------------------- */
function wallRun(mat, ax, az, bx, bz, y0, h, th, ops, o = {}) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  const seg = (s0, s1, yb, yt) => { if (s1 - s0 < 0.05 || yt - yb < 0.05) return; const m = (s0 + s1) / 2; box(mat, ax + ux * m, yb, az + uz * m, ux !== 0 ? s1 - s0 : th, yt - yb, uz !== 0 ? s1 - s0 : th, o); };
  ops = [...ops].sort((p, q) => p.a - q.a); let cur = 0;
  for (const p of ops) { seg(cur, p.a, y0, y0 + h); if (p.sill > 0) seg(p.a, p.b, y0, y0 + p.sill); if (p.top < h) seg(p.a, p.b, y0 + p.top, y0 + h); cur = p.b; }
  seg(cur, L, y0, y0 + h);
}
function slab(mat, x0, z0, x1, z1, yTop, thick, holes, o = {}) {
  // slab covering rect minus hole rects (holes are x-ordered, non overlapping). strips along z for each x-interval
  holes = holes.filter((h) => h.x1 > x0 && h.x0 < x1 && h.z1 > z0 && h.z0 < z1).sort((a, b) => a.x0 - b.x0);
  const put = (ax, az, bx, bz) => { if (bx - ax > 0.05 && bz - az > 0.05) box(mat, (ax + bx) / 2, yTop - thick, (az + bz) / 2, bx - ax, thick, bz - az, o); };
  let cx = x0; for (const h of holes) { put(cx, z0, h.x0, z1); put(h.x0, z0, h.x1, h.z0); put(h.x0, h.z1, h.x1, z1); cx = h.x1; } put(cx, z0, x1, z1);
}
function steps(x0, z0, axis, sign, width, y0, rise, n, run, mat = 'concrete', c = 0x8a8780) {
  // axis 'x' => climbs along +/-x starting at x0; z0 = centre line
  for (let k = 0; k < n; k++) {
    const top = (k + 1) * rise / n, len = run;
    if (axis === 'x') box(mat, x0 + sign * (k + 0.5) * len, y0, z0, len, top, width, { c });
    else box(mat, z0, y0, x0 + sign * (k + 0.5) * len, width, top, len, { c });
  }
}
function building(o) {
  const { x, z, w, d, floors = 1, h = 3.4, mat = 'brick', c = 0xffffff, th = 0.4 } = o, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, doors = o.doors || {};
  const nSteps = Math.ceil(h / 0.29), run = 0.52, sw = 1.7, stairLen = nSteps * run + 0.4;
  const holes = {};   // per floor level -> hole rects
  for (let f = 1; f <= floors; f++) { holes[f] = []; if (o.noStairs) continue; const south = f % 2 === 1; holes[f].push(south ? { x0: x0 + th / 2 + 0.2, x1: x0 + th / 2 + 0.2 + stairLen, z0: z1 - th / 2 - sw - 0.1, z1: z1 - th / 2 } : { x0: x1 - th / 2 - 0.2 - stairLen, x1: x1 - th / 2 - 0.2, z0: z0 + th / 2, z1: z0 + th / 2 + sw + 0.1 }); }
  const sides = [['s', x0, z1, x1, z1, w], ['n', x0, z0, x1, z0, w], ['w', x0, z0, x0, z1, d], ['e', x1, z0, x1, z1, d]];
  for (let f = 0; f < floors; f++) {
    for (const [sd, ax, az, bx, bz, L] of sides) {
      const ops = []; const dl = f === 0 ? (doors[sd] || []) : [];
      for (const t of dl) ops.push({ a: t - 1.15, b: t + 1.15, sill: 0, top: Math.min(2.7, h - 0.5) });
      const nw = Math.max(1, Math.floor(L / (o.winGap || 4.6)));
      for (let i = 0; i < nw; i++) {
        const t = (i + 0.5) * L / nw, ww = o.bigWin ? 2.4 : 1.5; if (dl.some((q) => Math.abs(q - t) < 2.4) || t < 1.2 || t > L - 1.2) continue;
        const r = RNG(); if (r < 0.1) continue;
        if (r < 0.17 && f === 0) ops.push({ a: t - 1.6, b: t + 1.6, sill: 0, top: 3.0 });            // blast hole
        else ops.push({ a: t - ww / 2, b: t + ww / 2, sill: o.sill ?? 1.0, top: Math.min(h - 0.5, (o.sill ?? 1.0) + 1.5) });
      }
      // guard: remove overlapping openings (keep the first)
      ops.sort((p, q) => p.a - q.a); const ok = []; for (const p of ops) if (!ok.length || p.a >= ok[ok.length - 1].b + 0.2) ok.push(p);
      const ext = th / 2; const ux = bx - ax, uz = bz - az, Ln = Math.hypot(ux, uz);
      wallRun(mat, ax - ux / Ln * ext, az - uz / Ln * ext, bx + ux / Ln * ext, bz + uz / Ln * ext, f * h, h, th, ok.map((p) => ({ ...p, a: p.a + ext, b: p.b + ext })), { c });
    }
    if (f > 0) {   // floor slab at level f
      slab(o.slabMat || 'concrete', x0 + th / 2, z0 + th / 2, x1 - th / 2, z1 - th / 2, f * h, 0.3, holes[f], { c: 0x8c8a84 });
      if (!o.noStairs) { const south = f % 2 === 1, hh = holes[f][0]; steps(south ? hh.x0 - 0.0 : hh.x1, south ? (hh.z0 + hh.z1) / 2 : (hh.z0 + hh.z1) / 2, 'x', south ? 1 : -1, sw, (f - 1) * h, h, nSteps, run, 'concrete', 0x8a8780); }
    }
  }
  if (!o.noStairs) { const hh = holes[floors][0], south = floors % 2 === 1; steps(south ? hh.x0 : hh.x1, (hh.z0 + hh.z1) / 2, 'x', south ? 1 : -1, sw, (floors - 1) * h, h, nSteps, run, 'concrete', 0x8a8780); }
  const top = floors * h;
  if (!o.noRoof) {
    const rh = o.roofHole === false ? [] : [{ x0: x + w * 0.2, x1: x + w * 0.2 + 3, z0: z - d * 0.2, z1: z - d * 0.2 + 3 }];
    const stairHole = !o.noStairs ? holes[floors] : []; const ovl = (a, b) => a.x0 < b.x1 + 1 && a.x1 > b.x0 - 1 && a.z0 < b.z1 + 1 && a.z1 > b.z0 - 1; const all = [...stairHole.map((q) => ({ ...q })), ...(RNG() < 0.55 ? rh.filter((q) => !stairHole.some((sh) => ovl(q, sh))) : [])];
    // roof slab (floors*h) with stair + optional collapse hole
    slab('concrete', x0 + th / 2, z0 + th / 2, x1 - th / 2, z1 - th / 2, top + 0.0, 0.35, all.filter((q) => q.x0 > x0), { c: 0x7c7a74 });
    if (!o.noStairs) { /* roof stair already built as level `floors` */ }
    if (o.parapet !== false) { const pH = 1.05; wallRun('concrete', x0, z1, x1, z1, top, pH, 0.35, [], { c: 0x9a968c }); wallRun('concrete', x0, z0, x1, z0, top, pH, 0.35, [{ a: w * 0.4, b: w * 0.4 + 2.5, sill: 0, top: 2 }], { c: 0x9a968c }); wallRun('concrete', x0, z0, x0, z1, top, pH, 0.35, [], { c: 0x9a968c }); wallRun('concrete', x1, z0, x1, z1, top, pH, 0.35, [{ a: d * 0.3, b: d * 0.3 + 2.5, sill: 0, top: 2 }], { c: 0x9a968c }); }
    if (o.roofProps !== false) { box('props', x1 - 3, top, z1 - 3, 2.2, 1.4, 2.2, { c: 0x606468 }); crate(x0 + 3, z0 + 3, 1, top); }
  }
  if (!o.noInterior) {
    const inX0 = x0 + 1.2, inX1 = x1 - 1.2, inZ0 = z0 + 1.2, inZ1 = z1 - 1.2;
    for (let f = 0; f < floors; f++) { const n = Math.floor((w * d) / 70); let k = 0, tries = 0; while (k < n + 1 && tries++ < 40) { const px = rr(inX0, inX1), pz = rr(inZ0 + (f % 2 ? 0 : 2.4), inZ1 - (f % 2 ? 2.4 : 0)); const onStair = holes[f + 1] && holes[f + 1][0] && px > holes[f + 1][0].x0 - 1.2 && px < holes[f + 1][0].x1 + 1.2 && pz > holes[f + 1][0].z0 - 1.2 && pz < holes[f + 1][0].z1 + 1.2; const onStair2 = holes[f] && holes[f][0] && px > holes[f][0].x0 - 1.2 && px < holes[f][0].x1 + 1.2 && pz > holes[f][0].z0 - 1.2 && pz < holes[f][0].z1 + 1.2; if (onStair || onStair2) continue; if (!freeSpotY(px, pz, 1.2, f * h)) continue; interiorProp(px, pz, f * h); k++; } }
  }
}
function freeSpotY(x, z, r, y) { let ok = true; forBoxes(x - r, z - r, x + r, z + r, (b) => { if (b.y1 <= y + 0.3 || b.y0 >= y + 2.2) return; const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); if (dx * dx + dz * dz < r * r) { ok = false; return false; } }); return ok; }
function interiorProp(x, z, y) {
  const r = RNG();
  if (r < 0.3) { box('wood', x, y, z, 1.6, 0.8, 0.8, { ry: rr(0, 3), c: 0x7a5c3c }); }           // desk
  else if (r < 0.5) { crate(x, z, rr(0.9, 1.2), y, rr(0, 3)); crate(x + 0.9, z + 0.2, 0.8, y); }
  else if (r < 0.68) { box('props', x, y, z, 1.9, 0.75, 0.85, { ry: rpick([0, 1.57]), c: rpick([0x5a4a3c, 0x3c4a5a, 0x4a5a3c]) }); }   // sofa
  else if (r < 0.85) { barrel(x, z, undefined, y); }
  else { rubble(x, z, 1.1, 4, y); }
}
/* ================================ THE CITY ================================ */
function warehouse(x, z, w, d, h = 9, o = {}) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, th = 0.5, mat = o.mat || 'metal', c = o.c ?? 0xb8b0a4;
  const big = (t) => ({ a: t - 3, b: t + 3, sill: 0, top: 5 });
  const clere = []; for (let t = 4; t < w - 4; t += 6) clere.push({ a: t - 1.4, b: t + 1.4, sill: 5.6, top: 7.4 });
  wallRun(mat, x0 - th / 2, z1, x1 + th / 2, z1, 0, h, th, [...(o.doorsS || [w * 0.3, w * 0.75]).map(big), ...clere.filter((q) => !(o.doorsS || [w * 0.3, w * 0.75]).some((t) => Math.abs(t - (q.a + q.b) / 2) < 4.4))].map((q) => ({ ...q, a: q.a + th / 2, b: q.b + th / 2 })), { c });
  wallRun(mat, x0 - th / 2, z0, x1 + th / 2, z0, 0, h, th, [{ ...big(w * 0.5) }, { a: 3, b: 5.2, sill: 0, top: 2.6 }, ...clere.filter((q) => Math.abs((q.a + q.b) / 2 - w * 0.5) > 4.4 && Math.abs((q.a + q.b) / 2 - 4) > 3)].map((q) => ({ ...q, a: q.a + th / 2, b: q.b + th / 2 })), { c });
  wallRun(mat, x0, z0, x0, z1, 0, h, th, [{ a: d * 0.5 - 1.15, b: d * 0.5 + 1.15, sill: 0, top: 2.7 }, { a: 4, b: 6, sill: 5.6, top: 7.4 }, { a: d - 6, b: d - 4, sill: 5.6, top: 7.4 }], { c });
  wallRun(mat, x1, z0, x1, z1, 0, h, th, [{ a: d * 0.3 - 1.15, b: d * 0.3 + 1.15, sill: 0, top: 2.7 }, { a: d * 0.7 - 3, b: d * 0.7 + 3, sill: 0, top: 4.6 }], { c });
  // roof with skylight gaps
  const n = Math.floor(w / 8); for (let i = 0; i < n; i++) { if (RNG() < 0.22) continue; box('metal', x0 + (i + 0.5) * w / n, h, z, w / n - 1.4, 0.3, d, { c: 0x8a8f94, col: true }); }
  // columns and interior
  for (let cx = x0 + 8; cx < x1 - 4; cx += 12) for (const cz of [z - d / 4, z + d / 4]) { box('metal', cx, 0, cz, 0.7, h, 0.7, { c: 0x6a737a }); }
  if (!o.noMezz) {
    const my = 4.2; slab('metal', x0 + 1, z0 + 0.3, x1 - 1, z0 + 4.8, my, 0.25, [], { c: 0x7a838a }); box('props', (x0 + x1) / 2, my, z0 + 4.8, w - 2, 1.05, 0.08, { c: 0xb88a2a });
    steps(z0 + 4.8 + 7.6, x0 + 2.6, 'z', -1, 1.8, 0, my, 15, 0.5, 'metal', 0x6a727a); box('props', x0 + 1.5, 0, z0 + 4.8 + 3.8, 0.1, 1.0, 7.6, { vis: true, col: true, c: 0xb88a2a, y: 0 }); box('props', x0 + 3.7, 0, z0 + 4.8 + 3.8, 0.1, 1.0, 7.6, { c: 0xb88a2a });
    for (let k = 0; k < 4; k++) crate(x0 + 8 + k * 9 + rr(-1, 1), z0 + 2.4 + rr(-0.6, 0.6), 1, my, rr(0, 3));
  }
  // racks, pallets, cover
  const zi0 = z0 + (o.noMezz ? 3 : 6.5), zi1 = z1 - 3;
  for (let i = 0; i < Math.floor(w / 7); i++) { const sx = x0 + 6 + i * 7 + rr(-0.5, 0.5); if (freeSpot(sx, (zi0 + zi1) / 2, 2)) { shelf(sx, zi0 + (zi1 - zi0) * 0.28, 1.5708, 6); if (RNG() < 0.6) shelf(sx, zi0 + (zi1 - zi0) * 0.78, 1.5708, 6); } }
  clutter(x0 + 2, x1 - 2, zi0, zi1, Math.floor(w / 5), ['crate', 'crate', 'barrel', 'rubble']);
  for (let i = 0; i < 3; i++) { const px = x0 + 8 + rr(0, w - 16), pz = rr(zi0, zi1); if (freeSpot(px, pz, 2.2)) { box('props', px, 0, pz, 2.4, 1.2, 1.2, { c: 0xcf9a1f }); box('props', px - 0.6, 1.2, pz, 0.15, 1.6, 0.15, { c: 0x222222 }); } }   // forklifts
  if (o.supply !== false) supplyCrate(x0 + 3, z1 - 3);
  SIGNS.push({ x, y: h - 1.6, z: z1 + th / 2 + 0.05, w: 10, h: 2.2, ry: 0, text: o.name || 'WAREHOUSE 7', o: { bg: '#3a4a3a', sub: o.sub || 'FREIGHT & STORAGE' } });
}
function trainCar(cx, cz, o = {}) {
  const L = 16, W = 3.0, fy = 1.0, hh = 2.9, c = o.c ?? 0x8a8f94, x0 = cx - L / 2, z0 = cz - W / 2, z1 = cz + W / 2;
  box('props', cx, 0, cz, L - 1, fy, W - 0.8, { c: 0x1c1d1f });               // undercarriage + bogies
  for (const bx of [-5.5, 5.5]) for (const bz of [-0.9, 0.9]) emitCylZ('props', cx, cz, 0, bx, 0.45, bz * 1.0, 0.45, 0.2, 0x2a2a2c, 10);
  box('props', cx, fy, cz, L, 0.15, W, { c: 0x4a4a4c, col: false });           // floor
  const sideOps = []; for (const t of [3.5, 12.5]) sideOps.push({ a: t - 1.0, b: t + 1.0, sill: 0, top: 2.3 }); for (const t of [6.5, 9.5]) sideOps.push({ a: t - 0.9, b: t + 0.9, sill: 0.9, top: 2.1 });
  if (o.broken) sideOps.push({ a: 5.5, b: 10.5, sill: 0, top: 2.6 });
  const ops = o.broken ? [{ a: 3.2, b: 5.4, sill: 0, top: 2.3 }, { a: 10.6, b: 12.8, sill: 0, top: 2.3 }] : sideOps;
  wallRun('metal', x0, z0, x0 + L, z0, fy, hh, 0.14, ops, { c }); wallRun('metal', x0, z1, x0 + L, z1, fy, hh, 0.14, ops, { c });
  wallRun('metal', x0, z0, x0, z1, fy, hh, 0.14, [{ a: W / 2 - 0.5, b: W / 2 + 0.5, sill: 0, top: 2.2 }], { c }); wallRun('metal', x0 + L, z0, x0 + L, z1, fy, hh, 0.14, [{ a: W / 2 - 0.5, b: W / 2 + 0.5, sill: 0, top: 2.2 }], { c });
  box('metal', cx, fy + hh, cz, L, 0.2, W, { c: 0x6e757a });
  box('hazard', cx, fy + 0.6, z0 - 0.01, L, 0.3, 0.02, { col: false }); box('hazard', cx, fy + 0.6, z1 + 0.01, L, 0.3, 0.02, { col: false });
  for (const sx of [-4, 0, 4]) { box('props', cx + sx, fy + 0.15, cz - 0.9, 1.6, 0.45, 0.5, { c: 0x2a3a5a }); box('props', cx + sx, fy + 0.15, cz + 0.9, 1.6, 0.45, 0.5, { c: 0x2a3a5a }); }
}
function station(cx, cz) {
  // ticket hall
  const hz = cz - 20;
  building({ x: cx, z: hz, w: 60, d: 20, floors: 1, h: 8, mat: 'plaster', c: 0xd8cdb8, th: 0.6, noStairs: true, noInterior: true, parapet: false, roofHole: false, winGap: 6, bigWin: true, sill: 3.8,
    doors: { n: [30, 22, 38], s: [14, 30, 46] } });
  // taller windows & arches are done through openings; floor tiles
  emitQuad('tile', cx - 29.5, hz - 9.5, cx + 29.5, hz + 9.5, 0.03, (x, z) => [x / 2.4, z / 2.4], [0.95, 0.95, 0.95]);
  emitQuad('tile', cx - 30, cz - 10, cx + 30, cz + 2, 0.03, (x, z) => [x / 2.4, z / 2.4], [0.9, 0.9, 0.9]);
  for (let i = 0; i < 5; i++) box('wood', cx - 24 + i * 12, 0, hz - 7, 5, 1.05, 1.0, { c: 0x6a4a32 });      // ticket counters
  for (let i = 0; i < 6; i++) { box('props', cx - 25 + i * 10, 0, hz + 8, 0.5, 1.9, 0.5, { c: 0x5a5a5e }); }
  for (let i = 0; i < 8; i++) { box('props', cx - 21 + i * 6, 0, cz - 5, 0.7, 1.0, 1.4, { c: 0x4a4e52 }); }   // turnstiles
  for (let i = 0; i < 3; i++) bench(cx - 14 + i * 14, hz + 2, 0);
  box('props', cx, 4.2, hz - 9.6, 7, 1.6, 0.25, { c: 0x111418, col: false }); SIGNS.push({ x: cx, y: 5.0, z: hz - 9.45, w: 8.6, h: 2.2, ry: 0, text: 'DEPARTURES', o: { bg: '#10161c', fg: '#ffb43a', sub: 'LINE 9  ·  PLATFORM 2   CANCELLED' } });
  SIGNS.push({ x: cx, y: 6.2, z: hz + 10.35, w: 12, h: 2.6, ry: Math.PI, text: 'CENTRAL STATION', o: { bg: '#1c3a48', size: 78 } });
  // roof collapse hole
  rubble(cx + 6, hz + 2, 3, 12); rubble(cx - 12, hz - 3, 2.5, 8);
  // platforms (z), tracks between
  const px0 = cx - 30, px1 = cx + 30, plat = [[2, 8], [13, 19], [24, 30]], top = 1.1;
  plat.forEach(([a, b], i) => {
    box('concrete', cx, 0, cz + (a + b) / 2, 60, top, b - a, { c: 0xb4afa4 });
    box('hazard', cx, top, cz + (i === 0 ? b - 0.2 : (i === 1 ? a + 0.2 : a + 0.2)), 60, 0.04, 0.4, { col: false });
    if (i === 1) box('hazard', cx, top, cz + b - 0.2, 60, 0.04, 0.4, { col: false });
    // end ramps
    steps(px0 - 0.0, cz + (a + b) / 2, 'x', -1, 4, 0, top, 4, 0.9, 'concrete', 0xa8a498); steps(px1, cz + (a + b) / 2, 'x', 1, 4, 0, top, 4, 0.9, 'concrete', 0xa8a498);
  });
  emitQuad('gravel', px0, cz + 8, px1, cz + 13, 0.06, (x, z) => [x / 2.2, z / 2.2]); emitQuad('gravel', px0, cz + 19, px1, cz + 24, 0.06, (x, z) => [x / 2.2, z / 2.2]);
  for (const tz of [10.5, 21.5]) { for (const rz of [-0.72, 0.72]) emitBox('props', cx, 0.06, cz + tz + rz, 62, 0.14, 0.1, { c: 0x6a4a3a, skip: 8 }); for (let x = px0 + 1; x < px1; x += 0.9) emitBox('wood', x, 0.04, cz + tz, 0.3, 0.1, 2.5, { c: 0x4a3828, skip: 8 }); }
  // trains
  [-17, 0, 17].forEach((tx, i) => trainCar(cx + tx, cz + 10.5, { broken: i === 1, c: [0x8a8f94, 0x7a4a38, 0x6a7a8a][i] }));
  trainCar(cx - 8, cz + 21.5, { c: 0x5a6a5a }); trainCar(cx + 9, cz + 21.5, { c: 0x5a6a5a, broken: true });
  // canopy: columns + roof
  for (let x = px0 + 4; x <= px1 - 2; x += 14) for (const z of [5, 16, 27]) box('metal', cx + x - cx, 0, cz + z, 0.5, 6.4, 0.5, { c: 0x3c4a44 });
  for (let i = 0; i < 8; i++) { if (i % 3 === 2) continue; for (const [a, b] of [[2, 19], [13, 30]]) box('metal', px0 + 4 + i * 7.4, 6.2, cz + (a + b) / 2, 6.6, 0.25, b - a, { c: 0x667068, col: false }); }
  rubble(cx - 20, cz + 12.5, 2, 8); rubble(cx + 22, cz + 21.5, 2, 6);
  for (let i = 0; i < 5; i++) { bench(cx - 24 + i * 12, cz + 3.6, 0); bench(cx - 20 + i * 12, cz + 17, 0); }
  SIGNS.push({ x: cx - 20, y: 4.9, z: cz + 2.2, w: 3.2, h: 0.9, ry: 0, text: 'PLATFORM 1', o: { bg: '#1c3a48', size: 52 } }); SIGNS.push({ x: cx + 14, y: 4.9, z: cz + 18.8, w: 3.2, h: 0.9, ry: Math.PI, text: 'PLATFORM 2', o: { bg: '#1c3a48', size: 52 } });
  supplyCrate(cx - 26, cz + 4, top); supplyCrate(cx + 24, hz + 7);
  clutter(cx - 28, cx + 28, cz - 9, cz + 1, 6, ['crate', 'barrel', 'rubble', 'bench']);
}
function garage(cx, cz, w = 40, d = 30) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, H = 3.4;
  const rampA = { x0: x0 + 2, x1: x0 + 2 + 7.4, z0: z1 - 6.5, z1: z1 - 2 }, rampB = { x0: x1 - 2 - 7.4, x1: x1 - 2, z0: z0 + 2, z1: z0 + 6.5 };
  slab('concrete', x0, z0, x1, z1, H, 0.4, [rampA], { c: 0x8a8880 }); slab('concrete', x0, z0, x1, z1, H * 2, 0.4, [rampB], { c: 0x8a8880 });
  steps(rampA.x0, (rampA.z0 + rampA.z1) / 2, 'x', 1, 4.2, 0, H, 12, 0.6, 'concrete', 0x7a7872); steps(rampB.x1, (rampB.z0 + rampB.z1) / 2, 'x', -1, 4.2, H, H, 12, 0.6, 'concrete', 0x7a7872);
  for (let i = 0; i <= Math.round(w / 8); i++) for (let k = 0; k <= Math.round(d / 7.5); k++) { const px = x0 + 0.5 + i * (w - 1) / Math.round(w / 8), pz = z0 + 0.5 + k * (d - 1) / Math.round(d / 7.5); box('concrete', px, 0, pz, 0.8, H * 2, 0.8, { c: 0x9a978f }); }
  for (const lv of [1, 2]) { const y = H * lv; const pw = 1.05; for (const [a, b, c2, dd] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) { const L = Math.hypot(c2 - a, dd - b); const ops = []; if (lv === 1 && a === x0 && c2 === x1) ops.push({ a: 0, b: 0.01, sill: 0, top: 0 }); wallRun('concrete', a, b, c2, dd, y, pw, 0.3, [], { c: 0xa09c92 }); void L; } }
  for (let i = 0; i < 9; i++) { const lv = i % 3, px = rr(x0 + 4, x1 - 4), pz = rr(z0 + 4, z1 - 4), y = lv * H; if (freeSpotY(px, pz, 2.6, y)) { if (lv === 0 ? freeSpot(px, pz, 2.8) : true) car(px, pz, rpick([0, Math.PI / 2]), { burnt: RNG() < 0.2 }); } }
  supplyCrate(x0 + 5, z0 + 3, H * 2 + 0.05); supplyCrate(cx, z0 + 3, 0);
  SIGNS.push({ x: cx, y: H * 2 - 1.6, z: z1 + 0.25, w: 8, h: 1.6, ry: 0, text: 'PARKING', o: { bg: '#1a3f78', size: 70, sub: 'LEVELS 1 – 2' } });
}
function gasStation(x, z) {
  box('concrete', x, 4.6, z, 16, 0.4, 10, { c: 0xc8c2b4 }); for (const [dx, dz] of [[-6.5, -3.5], [6.5, -3.5], [-6.5, 3.5], [6.5, 3.5]]) box('concrete', x + dx, 0, z + dz, 0.6, 4.6, 0.6, { c: 0xb0aca0 });
  for (const dx of [-3.5, 3.5]) { box('props', x + dx, 0, z, 0.7, 1.5, 1.2, { c: 0xa83a2a }); box('concrete', x + dx, 0, z, 2.2, 0.25, 4, { c: 0x9a978f, col: false }); }
  building({ x: x + 14, z, w: 9, d: 8, floors: 1, h: 3.4, mat: 'plaster', c: 0xcdbfa6, doors: { w: [4] }, noStairs: true, roofHole: false, parapet: true });
  car(x - 2, z + 8, 0.4, { burnt: true, fire: true }); supplyCrate(x + 16, z + 2);
}
function bus(x, z, ry) { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); lbox('props', x, z, ry, 0, 0.35, 0, 12, 2.7, 2.6, 0xb08a2a); lbox('props', x, z, ry, 0, 1.3, 0, 11.6, 0.9, 2.66, 0x0e151a); lbox('props', x, z, ry, 0, 2.99, 0, 12, 0.06, 2.6, 0x8a6a1a); for (const lx of [-3.8, 3.8]) for (const lz of [-1.1, 1.1]) emitCylZ('props', x, z, ry, lx, 0.5, lz, 0.5, 0.3, 0x141414, 9); addCollider(x - (12 * c + 2.6 * s) / 2, 0, z - (12 * s + 2.6 * c) / 2, x + (12 * c + 2.6 * s) / 2, 3, z + (12 * s + 2.6 * c) / 2); FIRES.push({ x, y: 3, z, s: 1.1, burn: false }); }
function crane(x, z) { for (const dx of [-9, 9]) for (const dz of [-6, 6]) box('metal', x + dx, 0, z + dz, 0.9, 20, 0.9, { c: 0xc07a1a }); box('metal', x, 20, z - 6, 20, 1.2, 1.2, { c: 0xc07a1a, col: false }); box('metal', x, 20, z + 6, 20, 1.2, 1.2, { c: 0xc07a1a, col: false }); box('metal', x, 20.2, z, 1.2, 1.2, 14, { c: 0xc07a1a, col: false }); box('metal', x - 9, 0.3, z, 0.9, 0.9, 12, { c: 0x8a5a1a, col: false }); }
function silo(x, z, r = 4, h = 14) { emitCyl('metal', x, 0, z, r, h, { c: 0xcfc6b2, seg: 14 }); emitCyl('metal', x, h, z, r, 1.2, { c: 0x8a8f94, r2: 0.6, seg: 14 }); addCollider(x - r * 0.9, 0, z - r * 0.9, x + r * 0.9, h, z + r * 0.9); }
const SHIP_DIM = { 1: { hx: 1.7, hz: 3.65, cz: 0.45, h: 1.1 }, 2: { hx: 3.2, hz: 2.05, cz: 0.75, h: 1.2 }, 3: { hx: 5.2, hz: 4.65, cz: 1.55, h: 1.7 }, 4: { hx: 2.7, hz: 1.85, cz: 0.55, h: 1.2 }, 5: { hx: 5.3, hz: 3.8, cz: 1.0, h: 2.2 } };
function shipProp(i, x, y, z, ry, sc, o = {}) {
  SHIP_SPOTS.push({ i, x, y, z, ry, sc, pitch: o.pitch || 0, roll: o.roll || 0, fire: o.fire !== false });
  const D = SHIP_DIM[i], cs = Math.cos(ry), sn = Math.sin(ry), ox = x + sn * D.cz * sc, oz = z + cs * D.cz * sc, ew = (2 * D.hx * Math.abs(cs) + 2 * D.hz * Math.abs(sn)) * sc * 0.8, ed = (2 * D.hx * Math.abs(sn) + 2 * D.hz * Math.abs(cs)) * sc * 0.8;
  addCollider(ox - ew / 2, 0, oz - ed / 2, ox + ew / 2, D.h * sc * 0.85, oz + ed / 2, { ship: true }); FIRES.push({ x: ox, y: D.h * sc * 0.7, z: oz, s: 1.8, burn: true });
}

function buildCity() {
  const H = CFG.HALF;
  // ground + roads
  emitQuad('ground', -320, -320, 320, 320, -0.03, (x, z) => [x / 7, z / 7], [0.84, 0.72, 0.52]);
  for (const bx of [-84, 0, 84]) for (const bz of [-84, 0, 84]) box('sidewalk', bx, 0, bz, 64, 0.14, 64, { col: false, c: 0xd0ccc4 });
  for (const r of [-42, 42]) {
    emitQuad('roadH', -H - 2, r - 10, H + 2, r + 10, 0.02, (x, z) => [x / 10, (z - (r - 10)) / 20]);
    emitQuad('roadH', r - 10, -H - 2, r + 10, H + 2, 0.02, (x, z) => [z / 10, (x - (r - 10)) / 20]);
  }
  for (const a of [-42, 42]) for (const b of [-42, 42]) emitQuad('asphalt', a - 10, b - 10, a + 10, b + 10, 0.03, (x, z) => [x / 6, z / 6], [0.9, 0.9, 0.9]);
  // perimeter wall
  const W = H + 2.2; box('concrete', 0, 0, -W, 2 * W + 3, 6, 1.6, { c: 0xa8a49a }); box('concrete', 0, 0, W, 2 * W + 3, 6, 1.6, { c: 0xa8a49a }); box('concrete', -W, 0, 0, 1.6, 6, 2 * W, { c: 0xa8a49a }); box('concrete', W, 0, 0, 1.6, 6, 2 * W, { c: 0xa8a49a });

  /* NW  apartments */
  building({ x: -97, z: -100, w: 24, d: 18, floors: 3, mat: 'brick', c: 0xd8b8a8, doors: { s: [15], n: [5], w: [9], e: [9] } });
  building({ x: -70, z: -100, w: 18, d: 20, floors: 4, mat: 'plaster', c: 0xd8cdb0, doors: { s: [13], e: [10], n: [4] } });
  building({ x: -72, z: -70, w: 22, d: 14, floors: 2, mat: 'concrete', c: 0xc9c4b8, doors: { s: [16], n: [4], e: [7] } });
  building({ x: -102, z: -70, w: 14, d: 12, floors: 1, mat: 'brick', c: 0xc8a8a0, doors: { s: [10], e: [6] }, noStairs: true, roofHole: false });
  /* N warehouse district */
  warehouse(-6, -100, 46, 26, 9, { name: 'WAREHOUSE 7', sub: 'FREIGHT & STORAGE' });
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { const px = 12 + i * 8, pz = -70 + k * 3.4; const ct = 1 + Math.floor(rr(0, 4)); container(px, 0, pz, 0, ct); if (RNG() < 0.6) container(px, 2.6, pz, 0, 1 + Math.floor(rr(0, 4))); }
  for (let i = 0; i < 2; i++) container(-26 + i * 7, 0, -66, 0, 1 + i); container(-22, 2.6, -66, 0, 3); box('props', 26, 0, -86, 4, 3, 3, { c: 0x6a6d66 });
  /* NE offices */
  building({ x: 96, z: -100, w: 24, d: 24, floors: 5, h: 3.6, mat: 'concrete', c: 0xbfc4c8, doors: { s: [17], w: [8] }, bigWin: true, winGap: 3.8 });
  building({ x: 70, z: -100, w: 18, d: 16, floors: 3, mat: 'plaster', c: 0xcfc3ad, doors: { s: [13], e: [6], n: [3] } });
  building({ x: 78, z: -68, w: 16, d: 12, floors: 2, mat: 'brick', c: 0xd0b0a0, doors: { s: [11], w: [6], n: [3] } });
  /* W market */
  for (const [px, pz, ww, dd, f] of [[-104, -12, 14, 12, 2], [-104, 14, 14, 12, 2], [-64, -18, 14, 10, 1], [-64, 18, 14, 10, 1]]) building({ x: px, z: pz, w: ww, d: dd, floors: f, mat: rpick(['brick', 'plaster']), c: 0xd6c8b4, doors: { e: [dd / 2], w: [dd / 2], s: [10], n: [3] }, noStairs: f === 1, roofHole: f !== 1 });
  const fx = -84; emitCyl('concrete', fx, 0, 0, 4.2, 0.7, { c: 0x9a968c, seg: 16 }); emitCyl('concrete', fx, 0.7, 0, 3.6, 0.04, { c: 0x2a3a3a, seg: 16 }); emitCyl('concrete', fx, 0.7, 0, 0.5, 2.0, { c: 0xaaa69c, seg: 8 }); addCollider(fx - 4, 0, -4, fx + 4, 0.7, 4);
  bus(-92, 34, 0.15);
  for (let i = 0; i < 4; i++) { const sx = -96 + i * 9, sz = -3; for (const dx of [-1.6, 1.6]) for (const dz of [-1, 1]) box('wood', sx + dx, 0, sz + dz * 1.6 + 8, 0.14, 2.4, 0.14, { c: 0x5a4632, col: false }); box('metal', sx, 2.4, 8 + sz, 3.8, 0.1, 4.2, { c: 0x7a3a2a, col: false }); box('wood', sx, 0, 8 + sz, 3.0, 0.9, 1.0, { c: 0x6a5238 }); }
  /* CENTER station */
  station(0, 0);
  /* E parking */
  garage(94, -8, 40, 30); gasStation(70, 24);
  /* SW factory */
  warehouse(-90, 92, 40, 28, 9, { name: 'ASHFORD STEEL', sub: 'FACTORY 3', doorsS: [10, 30], noMezz: false, mat: 'rust', c: 0xd8c8b8 });
  silo(-62, 100); silo(-62, 88); silo(-62, 76); emitCyl('brick', -60, 0, 66, 2.6, 28, { c: 0xb09080, seg: 10, r2: 1.8 }); addCollider(-62.5, 0, 63.5, -57.5, 28, 68.5);
  for (let i = 0; i < 6; i++) box('props', -70 + i * 2.2, 4 + (i % 2) * 0.4, 70, 0.4, 0.4, 10, { c: 0x6a5a4a, col: false });
  container(-64, 0, 112, 0, 2); container(-70, 0, 112, 0, 4); container(-60, 0, 108, Math.PI / 2, 1);
  /* S port */
  for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { if ((r === 2 && c !== 1) || (c === 2 && r % 2 === 1)) continue; const px = -24 + c * 14 + (r % 2 ? 3 : 0), pz = 62 + r * 7.2, st = 1 + Math.floor(rr(0, 2.4)); for (let s = 0; s < st; s++) container(px, s * 2.6, pz, 0, 1 + Math.floor(rr(0, 4))); if (RNG() < 0.5) container(px + 6.4, 0, pz, 0, 1 + Math.floor(rr(0, 4))); }
  crane(24, 104); supplyCrate(-6, 96); supplyCrate(20, 76);
  /* SE suburb */
  [[70, 70, 11, 9], [96, 66, 10, 9], [108, 92, 10, 10], [72, 100, 12, 9], [96, 106, 11, 8]].forEach(([px, pz, ww, dd], i) => building({ x: px, z: pz, w: ww, d: dd, floors: 1, mat: i % 2 ? 'plaster' : 'brick', c: rpick([0xd8c4a0, 0xc0c8b0, 0xd0b0a0]), doors: { s: [ww / 2], n: [3], w: [dd / 2] }, noStairs: true, roofHole: false, parapet: false }));
  for (let i = 0; i < 14; i++) { const fxp = 58 + i * 3.4; box('wood', fxp, 0, 56, 3.2, 1.1, 0.15, { c: 0x5c4a38 }); }
  /* ships (crashed set-pieces) */
  shipProp(3, -17, 0, 106, 0.5, 1.8, { pitch: 0.12 }); shipProp(2, 90, 0, 82, -0.7, 2.0, { pitch: -0.1 }); shipProp(4, 42, 0, -42, 2.1, 2.0, { roll: 0.1 }); shipProp(1, -42, 0, 12, 0, 2.2, { pitch: 0.18 });
  // ship colliders approximated (AABBs)
  /* street dressing */
  buildDesertSet();
  clutter(-H + 2, H - 2, -52, -32, 22, ['car', 'car', 'jersey', 'sandbag', 'rubble', 'barrel', 'lamp', 'crate']); clutter(-H + 2, H - 2, 32, 52, 22, ['car', 'car', 'jersey', 'sandbag', 'rubble', 'barrel', 'lamp', 'crate']);
  clutter(-52, -32, -H + 2, H - 2, 22, ['car', 'car', 'jersey', 'sandbag', 'rubble', 'barrel', 'lamp', 'crate']); clutter(32, 52, -H + 2, H - 2, 22, ['car', 'car', 'jersey', 'sandbag', 'rubble', 'barrel', 'lamp', 'crate']);
  for (const bx of [-84, 0, 84]) for (const bz of [-84, 0, 84]) clutter(bx - 30, bx + 30, bz - 30, bz + 30, 10, ['car', 'tree', 'barrel', 'rubble', 'crate', 'dumpster', 'tires', 'sandbag']);
  // skyline ring (no collision)
  for (let i = 0; i < 90; i++) { const a = i / 90 * 6.2832 + rr(-0.03, 0.03), R = rr(250, 340), bw = rr(14, 34), bd = rr(14, 34), bh = rr(18, 96), x = Math.cos(a) * R, z = Math.sin(a) * R; emitBox(rpick(['concrete', 'brick', 'plaster']), x, 0, z, bw, bh, bd, { ry: a + rr(-0.4, 0.4), c: rpick([0x8a929c, 0x7a828c, 0x9aa0a8]) }); }
  placeVehicles();
  // pickups of ammo crates scattered in lanes
  for (let i = 0; i < 6; i++) { const x = rr(-100, 100), z = rr(-100, 100); if (freeSpot(x, z, 1.4)) supplyCrate(x, z); }
}
/* ============ DESERT-INDUSTRIAL SET PIECES ============
   Refinery tower, geodesic dome, water tower, armoured-vehicle park, hazard bunker, container fort,
   smokestacks, guard towers, dunes and dry brush. Everything is placed on free ground found by search,
   so it never overlaps the existing city. Called from buildCity() before the street clutter. */
const DS = { used: [] };

/* arbitrary-angle beam (visual only): used for scaffold braces, dome struts, pipes and gun barrels */
function emitBeam(mat, ax, ay, az, bx, by, bz, t, c) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 1e-3) return;
  const d = [dx / L, dy / L, dz / L], up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let s = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const sl = Math.hypot(s[0], s[1], s[2]); s = s.map((v) => v / sl * t / 2);
  let u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]]; const ul = Math.hypot(u[0], u[1], u[2]); u = u.map((v) => v / ul * t / 2);
  const ch = chunkOf(mat, (ax + bx) / 2, (az + bz) / 2), col = Array.isArray(c) ? c : colHex(c), tile = (MAT[mat] && MAT[mat].userData.tile) || 3, cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const [p, q] = cs[i], [p2, q2] = cs[(i + 1) % 4], base = ch.pos.length / 3; let nx = (p + p2) / 2 * s[0] + (q + q2) / 2 * u[0], ny = (p + p2) / 2 * s[1] + (q + q2) / 2 * u[1], nz = (p + p2) / 2 * s[2] + (q + q2) / 2 * u[2]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    for (const [x, y, z, pp, qq, uu] of [[ax, ay, az, p, q, 0], [bx, by, bz, p, q, L], [bx, by, bz, p2, q2, L], [ax, ay, az, p2, q2, 0]]) { ch.pos.push(x + pp * s[0] + qq * u[0], y + pp * s[1] + qq * u[1], z + pp * s[2] + qq * u[2]); ch.nor.push(nx, ny, nz); ch.col.push(col[0], col[1], col[2]); ch.uv.push(uu / tile, (pp + 1) * 0.5); }
    ch.idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
  }
}

/* ---- site search ---- */
function dsFree(cx, cz, hx, hz) {
  const H = CFG.HALF; if (Math.abs(cx) + hx > H - 8 || Math.abs(cz) + hz > H - 8) return false;
  for (const r of [-42, 42]) { if (cx + hx > r - 11 && cx - hx < r + 11) return false; if (cz + hz > r - 11 && cz - hz < r + 11) return false; }   // keep the streets clear
  for (const u of DS.used) if (cx + hx + 6 > u.x - u.hx && cx - hx - 6 < u.x + u.hx && cz + hz + 6 > u.z - u.hz && cz - hz - 6 < u.z + u.hz) return false;
  let ok = true; forBoxes(cx - hx - 3, cz - hz - 3, cx + hx + 3, cz + hz + 3, (b) => { if (b.y1 < 0.2) return; if (b.x0 < cx + hx + 3 && b.x1 > cx - hx - 3 && b.z0 < cz + hz + 3 && b.z1 > cz - hz - 3) { ok = false; return false; } });
  return ok;
}
function dsSite(hx, hz, outer = true) {
  const H = CFG.HALF, c = []; for (let x = -H + 12; x <= H - 12; x += 5) for (let z = -H + 12; z <= H - 12; z += 5) c.push([x, z]);
  for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(RNG() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
  for (const [x, z] of c) if ((!outer || Math.abs(x) - hx >= 120 || Math.abs(z) - hz >= 120) && dsFree(x, z, hx, hz)) { DS.used.push({ x, z, hx, hz }); return { x, z }; } return null;
}
const dsRot = (ry, lx, lz) => [lx * Math.cos(ry) + lz * Math.sin(ry), -lx * Math.sin(ry) + lz * Math.cos(ry)];
const STEEL = 0x6f7479, RUST = 0x8a5a3c, DARKS = 0x3b3f44, SANDC = 0xd2b27a;

/* ---- refinery tower with scaffold, stair decks, tank and a long gantry ramp ---- */
function refineryTower() {
  const S = dsSite(20, 9.5); if (!S) return; const tx = S.x + 11, tz = S.z, R = 6.8;
  box('concrete', tx, 0, tz, 15.6, 1.0, 15.6, { c: 0xb9b2a2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('metal', tx + sx * R, 1.0, tz + sz * R, 0.9, 22.5, 0.9, { c: STEEL });
  const deck = (y, cutX0, cutX1, cutZ0, cutZ1) => {   // deck with a rectangular stair opening
    const x0 = tx - 7.2, x1 = tx + 7.2, z0 = tz - 7.2, z1 = tz + 7.2;
    if (cutX0 === undefined) { box('metal', tx, y, tz, 14.4, 0.4, 14.4, { c: DARKS }); return; }
    if (cutX0 - x0 > 0.05) box('metal', (x0 + cutX0) / 2, y, tz, cutX0 - x0, 0.4, 14.4, { c: DARKS }); if (x1 - cutX1 > 0.05) box('metal', (cutX1 + x1) / 2, y, tz, x1 - cutX1, 0.4, 14.4, { c: DARKS });
    if (cutZ0 - z0 > 0.05) box('metal', (cutX0 + cutX1) / 2, y, (z0 + cutZ0) / 2, cutX1 - cutX0, 0.4, cutZ0 - z0, { c: DARKS }); if (z1 - cutZ1 > 0.05) box('metal', (cutX0 + cutX1) / 2, y, (cutZ1 + z1) / 2, cutX1 - cutX0, 0.4, z1 - cutZ1, { c: DARKS });
  };
  // level 1 (y=7): opening over east stair; level 2 (y=14): opening over west stair; level 3 (y=21): solid roof deck
  deck(7, tx + 5.2, tx + 7.2, tz - 7.2, tz + 1.4); deck(14, tx - 7.2, tx - 5.2, tz - 1.4, tz + 7.2); deck(21, tx + 5.2, tx + 7.2, tz - 7.2, tz + 1.4);
  steps(tz - 7.1, tx + 6.1, 'z', 1, 1.8, 0, 7.0, 16, 0.55, 'metal', RUST);                 // east stair climbs +z
  steps(tz + 7.1, tx - 6.1, 'z', -1, 1.8, 7.4, 6.9, 16, 0.55, 'metal', RUST);              // west stair climbs -z
  steps(tz - 7.1, tx + 6.1, 'z', 1, 1.8, 14.4, 6.9, 16, 0.55, 'metal', RUST);              // top stair
  for (const y of [7.4, 14.4, 21.4]) { box('metal', tx + 7.1, y, tz, 0.15, 1.0, 14.4, { c: RUST }); box('metal', tx - 7.1, y, tz - 4.4, 0.15, 1.0, 5.6, { c: RUST }); box('metal', tx - 7.1, y, tz + 4.4, 0.15, 1.0, 5.6, { c: RUST }); }
  for (const y of [7.4, 14.4, 21.4]) { box('metal', tx, y, tz - 7.1, 14.4, 1.0, 0.15, { c: RUST }); }
  // scaffold diagonals (visual)
  for (const [y0, y1] of [[1, 7], [7.4, 14], [14.4, 21]]) for (const sg of [-1, 1]) {
    emitBeam('metal', tx - R, y0, tz + sg * R, tx + R, y1, tz + sg * R, 0.22, RUST); emitBeam('metal', tx + R, y0, tz + sg * R, tx - R, y1, tz + sg * R, 0.22, RUST);
    emitBeam('metal', tx + sg * R, y0, tz - R, tx + sg * R, y1, tz + R, 0.22, RUST); emitBeam('metal', tx + sg * R, y0, tz + R, tx + sg * R, y1, tz - R, 0.22, RUST);
  }
  // roof tank + stack
  emitCyl('metal', tx - 2, 21.4, tz + 1, 3.0, 4.4, { c: 0xcfd2d4, seg: 14, r2: 3.0 }); addCollider(tx - 5, 21.4, tz - 2, tx + 1, 25.8, tz + 4, {}); emitCyl('metal', tx - 2, 25.8, tz + 1, 3.0, 0.6, { c: 0xb8bcbf, seg: 14, r2: 0.9 });
  emitCyl('metal', tx + 4, 21.4, tz - 4, 0.6, 7, { c: DARKS, seg: 8 }); addCollider(tx + 3.4, 21.4, tz - 4.6, tx + 4.6, 28.4, tz - 3.4, {});
  for (let i = 0; i < 5; i++) emitBeam('metal', tx - 5.5, 22 + i * 0.9, tz - 5.8, tx + 5.5, 22 + i * 0.9, tz - 5.8, 0.12, 0xb8a98a);
  signBoard(tx - 2, 17.5, tz - 7.7, 11, 3, 0, 'SANDSTONE REFINERY', { bg: '#c9a24a', fg: '#2a2418' });
  // gantry ramp (walkable, stepped) running west from the base up to the first deck
  steps(tx - 25.4, tz, 'x', 1, 3.0, 0, 7.0, 16, 1.1, 'metal', 0x7a6f5a);
  for (const sg of [-1, 1]) { emitBeam('metal', tx - 25.4, 1.2, tz + sg * 1.6, tx - 7.8, 8.2, tz + sg * 1.6, 0.14, RUST); for (let i = 0; i <= 6; i++) { const f = i / 6; emitBeam('metal', tx - 25.4 + f * 17.6, 0, tz + sg * 1.6, tx - 25.4 + f * 17.6, 1.2 + f * 7.0, tz + sg * 1.6, 0.16, RUST); } }
  // base clutter
  for (let i = 0; i < 6; i++) barrel(tx + rr(-9, 9), tz + 9.5 + rr(0, 2), 0x6a6f74); crate(tx + 10, tz + 5, 1.4); crate(tx + 10, tz - 5, 1.1, 0, 0.5);
  YARD_HINTS.push([tx + 2, tz + 18, 0], [tx - 24, tz + 14, Math.PI / 2]);
}

/* ---- geodesic dome (strut lattice) with walled ring and an interior command post ---- */
function geoDome() {
  const S = dsSite(12.5, 12.5); if (!S) return; const cx = S.x, cz = S.z, Rr = 11, t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((k) => k / l); });
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const mid = (a, b) => { const m = [(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2], l = Math.hypot(...m); V.push(m.map((k) => k / l)); return V.length - 1; };
  const NF = []; for (const [a, b, c] of F) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); NF.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
  const E = new Set(), P = (i) => [cx + V[i][0] * Rr, V[i][1] * Rr, cz + V[i][2] * Rr];
  for (const f of NF) { if ((V[f[0]][1] + V[f[1]][1] + V[f[2]][1]) / 3 < 0.02) continue; for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3], key = a < b ? a + '_' + b : b + '_' + a; if (E.has(key)) continue; E.add(key); const A = P(a), B = P(b); if (A[1] < -0.05 && B[1] < -0.05) continue; emitBeam('metal', A[0], Math.max(0, A[1]), A[2], B[0], Math.max(0, B[1]), B[2], 0.26, 0xd5d8da); } }
  for (let i = 0; i < 24; i++) {   // base wall ring with two gates
    const a = i / 24 * 6.2832; if (Math.abs(Math.sin(a * 1)) < 0.26 && Math.cos(a) > 0 || (Math.abs(Math.sin(a)) < 0.26 && Math.cos(a) < 0)) continue;
    box('concrete', cx + Math.cos(a) * Rr, 0, cz + Math.sin(a) * Rr, 3.6, 1.3, 0.9, { ry: -a + Math.PI / 2, c: 0xc2beb4 });
  }
  box('concrete', cx, 0, cz, 8, 1.1, 8, { c: 0xb4aea0 }); steps(cx + 4, cz, 'x', 1, 3, 0, 1.1, 3, 0.8, 'concrete', 0xaaa498);
  box('metal', cx, 1.1, cz, 3.6, 1.0, 1.4, { c: DARKS }); box('props', cx, 2.1, cz, 3.3, 0.15, 1.1, { c: 0x2a5c8a, col: false });
  for (const [dx, dz, s] of [[-7, -6, 1.3], [7, 6, 1.3], [-8, 5, 1], [8, -6, 1.1], [0, -9, 1.2], [0, 9.5, 1.2]]) crate(cx + dx, cz + dz, s);
  sandbags(cx - 5, cz + 10.5, 4.5, 0.3, 1.0); sandbags(cx + 6, cz - 10.5, 4.5, -0.3, 1.0); barrel(cx - 9, cz - 3); barrel(cx - 9.6, cz - 2.3); barrel(cx + 9.4, cz + 2.4);
  YARD_HINTS.push([cx + 22, cz, 0], [cx - 22, cz + 4, Math.PI]);
}

/* ---- water tower with a long access stair ---- */
function waterTower() {
  const S = dsSite(11, 11); if (!S) return; const cx = S.x - 5, cz = S.z;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('metal', cx + sx * 2.9, 0, cz + sz * 2.9, 0.55, 12.6, 0.55, { c: 0x77706a });
  for (const y of [0.4, 4.5, 8.5]) for (const s of [-1, 1]) { emitBeam('metal', cx - 2.9, y, cz + s * 2.9, cx + 2.9, y + 4, cz + s * 2.9, 0.18, 0x66605a); emitBeam('metal', cx + 2.9, y, cz + s * 2.9, cx - 2.9, y + 4, cz + s * 2.9, 0.18, 0x66605a); }
  box('metal', cx, 12.6, cz, 8.4, 0.3, 8.4, { c: 0x4a4e52 }); emitCyl('metal', cx, 12.9, cz, 3.5, 4.4, { c: 0x9a6b4a, seg: 14 }); emitCyl('metal', cx, 17.3, cz, 3.5, 1.6, { c: 0x7a5538, seg: 14, r2: 0.25 });
  addCollider(cx - 3.2, 12.9, cz - 3.2, cx + 3.2, 17.3, cz + 3.2, {}); signBoard(cx, 15, cz - 3.6, 5, 2, 0, 'WATER', { bg: '#7a5538', fg: '#f0e6cf' });
  steps(cx + 19, cz, 'x', -1, 1.5, 0, 12.6, 26, 0.6, 'metal', 0x77706a);
  for (let i = 0; i < 4; i++) barrel(cx + rr(-5, 5), cz + 6 + rr(0, 2), 0x6a6f74); YARD_HINTS.push([cx + 2, cz - 12, 0]);
}

/* ---- armoured vehicle park ---- */
function tankProp(x, z, ry, kind) {
  const TAN = 0xb5a27a, DK = 0x4a4437, OL = 0x5d6247, c = kind === 'tank' ? TAN : OL;
  const W = (lx, lz) => { const r = dsRot(ry, lx, lz); return [x + r[0], z + r[1]]; };
  if (kind === 'tank') {
    for (const s of [-1, 1]) { const p = W(0, s * 1.55); box('metal', p[0], 0.1, p[1], 7.8, 1.15, 0.95, { ry, c: DK }); }
    let p = W(0, 0); box('metal', p[0], 0.65, p[1], 7.0, 0.85, 2.9, { ry, c }); p = W(-0.4, 0); box('metal', p[0], 1.5, p[1], 3.4, 0.95, 2.9, { ry, c });
    p = W(1.3, 0); const a = W(1.2, 0), b = W(-5.4, 0); emitBeam('metal', a[0], 2.0, a[1], b[0], 2.1, b[1], 0.34, DK); box('metal', p[0], 1.55, p[1], 0.9, 0.55, 0.9, { ry, c: DK, col: false });
    p = W(2.6, 1.0); box('metal', p[0], 0.9, p[1], 1.6, 0.5, 0.2, { ry, c: DK, col: false });
  } else {
    let p = W(0, 0); box('metal', p[0], 0.7, p[1], 6.4, 1.5, 2.7, { ry, c }); p = W(-0.8, 0); box('metal', p[0], 2.2, p[1], 3.6, 0.8, 2.4, { ry, c: shadeHex(c, 0.9) }); p = W(0.4, 0); box('metal', p[0], 3.0, p[1], 1.4, 0.7, 1.4, { ry, c: DK, col: false });
    const a = W(0.4, 0), b = W(-2.2, 0); emitBeam('metal', a[0], 3.3, a[1], b[0], 3.3, b[1], 0.16, DK);
    for (const lx of [-2.2, -0.7, 0.8, 2.3]) for (const s of [-1, 1]) { const q = W(lx, s * 1.4); emitCyl('metal', q[0], 0, q[1], 0.55, 0.3, { c: 0x1d1d1f, seg: 8, noCap: false }); }
  }
}
const shadeHex = (c, f) => { const r = ((c >> 16) & 255) * f, g = ((c >> 8) & 255) * f, b = (c & 255) * f; return (Math.min(255, r) << 16) | (Math.min(255, g) << 8) | Math.min(255, b); };
function armorPark() {
  const S = dsSite(15, 11); if (!S) return; const cx = S.x, cz = S.z;
  tankProp(cx - 6, cz - 4, 0.3, 'tank'); tankProp(cx + 7, cz + 4, -0.5, 'apc'); tankProp(cx - 5, cz + 7, 2.9, 'apc');
  jersey(cx + 12, cz - 8, 0.4); jersey(cx - 12, cz + 6, 1.2); sandbags(cx + 2, cz - 9, 5, 0.1, 1.1); for (let i = 0; i < 5; i++) barrel(cx + 10 + rr(0, 3), cz + rr(-3, 3), 0x5d6247);
  YARD_HINTS.push([cx, cz + 16, Math.PI / 2]);
}

/* ---- hazard-stripe bunker ---- */
function hazardBunker() {
  const S = dsSite(9, 8, false); if (!S) return; const cx = S.x, cz = S.z;
  box('concrete', cx - 4.2, 0, cz, 0.9, 3.6, 10, { c: 0xb8b2a4 }); box('concrete', cx + 4.2, 0, cz, 0.9, 3.6, 10, { c: 0xb8b2a4 }); box('concrete', cx, 0, cz + 4.6, 8.4, 3.6, 0.9, { c: 0xb8b2a4 });
  box('concrete', cx - 2.8, 0, cz - 4.6, 2.8, 3.6, 0.9, { c: 0xb8b2a4 }); box('concrete', cx + 2.8, 0, cz - 4.6, 2.8, 3.6, 0.9, { c: 0xb8b2a4 }); box('concrete', cx, 2.6, cz - 4.6, 2.8, 1.0, 0.9, { c: 0xb8b2a4 });
  box('concrete', cx, 3.6, cz, 10, 0.5, 11, { c: 0xa9a394 }); for (const s of [-1, 1]) box('concrete', cx, 4.1, cz + s * 5.3, 10, 0.7, 0.3, { c: 0xa9a394 });
  box('hazard', cx, 0.4, cz - 5.08, 8.4, 0.7, 0.05, { col: false }); box('hazard', cx - 4.68, 0.4, cz, 0.05, 0.7, 10, { col: false }); box('hazard', cx + 4.68, 0.4, cz, 0.05, 0.7, 10, { col: false });
  box('hazard', cx, 3.0, cz - 5.08, 8.4, 0.5, 0.05, { col: false }); steps(cx + 5.4, cz + 1, 'x', 1, 1.8, 0, 3.6, 8, 0.6, 'concrete', 0xa9a394);
  crate(cx - 2.5, cz + 2.8, 1.2); crate(cx - 3.2, cz + 1.5, 0.9, 0, 0.4); box('wood', cx + 1.5, 0, cz + 2.5, 2.4, 0.9, 0.9, { c: 0x7a6a50 }); barrel(cx + 3, cz - 1.5);
  jersey(cx - 3, cz - 8.5, 0); jersey(cx + 3, cz - 8.5, 0); signBoard(cx, 2.6, cz - 5.1, 4.4, 0.7, 0, 'RESTRICTED AREA', { bg: '#e9b923', fg: '#161616' });
  YARD_HINTS.push([cx, cz - 15, Math.PI / 2]);
}

/* ---- container fort with a stair and a catwalk bridge ---- */
function containerFort() {
  const S = dsSite(17, 8, false); if (!S) return; const cx = S.x, cz = S.z;
  for (const zz of [-4, 4]) { for (const xx of [-9, -3]) { container(cx + xx, 0, cz + zz, 0, 1 + ((xx + zz) & 3)); container(cx + xx, 2.6, cz + zz, 0, 2 + ((xx * zz) & 1)); } container(cx - 6, 5.2, cz + zz, 0, 4); }
  box('metal', cx - 9, 5.2, cz, 2.4, 0.25, 5.6, { c: 0x6b6f73 }); box('metal', cx - 3, 5.2, cz, 2.4, 0.25, 5.6, { c: 0x6b6f73 });
  steps(cx - 19, cz - 4, 'x', 1, 1.8, 0, 5.2, 11, 0.62, 'metal', 0x6b6f73); box('metal', cx - 12.6, 5.2, cz - 4, 1.6, 0.25, 2.4, { c: 0x6b6f73 });
  container(cx + 5, 0, cz - 4, 0.0, 3); container(cx + 5, 0, cz + 4, 0.0, 1); container(cx + 5.8, 2.6, cz + 4, 0.0, 2);
  for (let i = 0; i < 3; i++) crate(cx + 9 + rr(0, 3), cz + rr(-6, 6), rr(0.9, 1.4)); barrel(cx - 14, cz + 6);
  YARD_HINTS.push([cx + 4, cz + 12, 0]);
}

/* ---- smokestacks and boiler house ---- */
function smokestacks() {
  const S = dsSite(12, 9); if (!S) return; const cx = S.x, cz = S.z;
  box('metal', cx, 0, cz - 3, 16, 8.5, 8, { c: 0x8f6f55 }); box('metal', cx, 8.5, cz - 3, 16.6, 0.5, 8.6, { c: DARKS }); steps(cx + 8.8, cz - 5, 'x', 1, 2, 0, 3.0, 6, 0.7, 'concrete', 0x8a8780);
  [-5, 0, 5].forEach((dx, i) => {
    const h = 30 + i * 3; emitCyl('brick', cx + dx, 0, cz + 6, 1.7, h, { c: 0x9a5f45, seg: 12, r2: 1.45 }); addCollider(cx + dx - 1.5, 0, cz + 4.5, cx + dx + 1.5, h, cz + 7.5, {});
    for (let k = 0; k < 3; k++) emitCyl('hazard', cx + dx, h - 4 - k * 3.6, cz + 6, 1.5 - k * 0.02, 1.6, { seg: 12, r2: 1.48, noCap: true });
  });
  for (let i = 0; i < 3; i++) { emitBeam('metal', cx - 5 + i * 5, 7, cz + 6, cx - 5 + i * 5, 8.2, cz + 0.8, 0.6, 0x6a6d70); emitBeam('metal', cx - 5 + i * 5, 7, cz + 6, cx - 5 + i * 5, 1.0, cz + 6, 0.5, 0x6a6d70); }
  for (let i = 0; i < 4; i++) barrel(cx - 9 + i * 0.7, cz + 6 - (i % 2) * 0.6, 0x8f6a24); YARD_HINTS.push([cx, cz - 14, 0]);
}

/* ---- guard towers ---- */
function guardTower(S) {
  const cx = S.x, cz = S.z;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('metal', cx + sx * 1.8, 0, cz + sz * 1.8, 0.35, 8, 0.35, { c: 0x5d6247 });
  for (const s of [-1, 1]) { emitBeam('metal', cx - 1.8, 0.5, cz + s * 1.8, cx + 1.8, 7.5, cz + s * 1.8, 0.14, 0x4a4e52); emitBeam('metal', cx + 1.8, 0.5, cz + s * 1.8, cx - 1.8, 7.5, cz + s * 1.8, 0.14, 0x4a4e52); }
  box('wood', cx, 8, cz, 4.6, 0.25, 4.6, { c: 0x6b5a44 }); for (const s of [-1, 1]) { box('wood', cx + s * 2.2, 8.25, cz, 0.2, 1.0, 4.6, { c: 0x5d6247 }); box('wood', cx, 8.25, cz + s * 2.2, 4.6, 1.0, 0.2, { c: 0x5d6247 }); }
  box('metal', cx, 11.3, cz, 5.2, 0.25, 5.2, { c: 0x5d6247, col: false }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('metal', cx + sx * 2.3, 8.25, cz + sz * 2.3, 0.2, 3.05, 0.2, { c: 0x4a4e52, col: false });
  steps(cx - 1.8 - 0.0, cz + 2.0, 'z', 1, 1.2, 0, 8.0, 18, 0.6, 'metal', 0x5d6247); sandbags(cx, cz + 5, 4, 0, 0.9);
}
function guardTowers() { for (let i = 0; i < 3; i++) { const S = dsSite(5, 9, false); if (S) guardTower({ x: S.x, z: S.z - 3 }); } }

/* ---- dunes + dry brush + dust-coloured ground ---- */
function dunes() {
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * 6.2832 + rr(-0.1, 0.1), R = rr(236, 290), r = rr(30, 52), h = rr(10, 24);
    emitCyl('ground', Math.cos(a) * R, -0.5, Math.sin(a) * R, r, h, { c: [0.84 + rr(-0.05, 0.05), 0.72 + rr(-0.05, 0.05), 0.5], seg: 14, r2: r * 0.12 });
  }
  for (let i = 0; i < 7; i++) { const a = rr(0, 6.2832), R = rr(270, 340); box('ground', Math.cos(a) * R, -0.5, Math.sin(a) * R, rr(34, 60), rr(18, 30), rr(18, 34), { ry: rr(0, 3), c: [0.66, 0.5, 0.36], col: false }); }
  for (let i = 0; i < 130; i++) {
    const x = rr(-150, 150), z = rr(-150, 150); if (Math.abs(Math.abs(x) - 42) < 11 || Math.abs(Math.abs(z) - 42) < 11) continue; if (!freeSpot(x, z, 0.9)) continue;
    emitCyl('props', x, 0, z, 0.45, 0.7, { c: [0.52 + rr(-0.06, 0.06), 0.46, 0.26], seg: 6, r2: 0.05 }); emitCyl('props', x + 0.3, 0, z + 0.2, 0.3, 0.45, { c: 0x7a6f3e, seg: 5, r2: 0.04 });
  }
}
function yardClutter() {   // fill the desert yard so it is not empty: fuel drums, crates, barriers, lamps
  const H = CFG.HALF, k = ['crate', 'barrel', 'rubble', 'sandbag', 'jersey', 'lamp', 'barrel']; clutter(-H + 2, H - 2, 120, H - 2, 34, k); clutter(-H + 2, H - 2, -H + 2, -120, 34, k); clutter(120, H - 2, -118, 118, 26, k); clutter(-H + 2, -120, -118, 118, 26, k);
}
function buildDesertSet() {
  DS.used = []; refineryTower(); geoDome(); armorPark(); containerFort(); hazardBunker(); smokestacks(); waterTower(); guardTowers(); dunes(); yardClutter();
}
/* ============================== NAVIGATION ================================ */
const NAV = { cs: 1.5, n: 0, off: 0, blocked: null, reach: null, ready: false };
function buildNav() {
  const cs = NAV.cs, half = CFG.HALF + 3; NAV.n = Math.ceil(half * 2 / cs); NAV.off = half; NAV.blocked = new Uint8Array(NAV.n * NAV.n);
  const rad = 0.5;
  for (const b of COL) {
    if (b.y1 <= 0.5 || b.y0 >= 1.2) continue;
    const i0 = Math.max(0, Math.floor((b.x0 - rad + NAV.off) / cs)), i1 = Math.min(NAV.n - 1, Math.floor((b.x1 + rad + NAV.off) / cs)), j0 = Math.max(0, Math.floor((b.z0 - rad + NAV.off) / cs)), j1 = Math.min(NAV.n - 1, Math.floor((b.z1 + rad + NAV.off) / cs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * cs - NAV.off, cz = (j + 0.5) * cs - NAV.off, dx = Math.max(b.x0 - cx, 0, cx - b.x1), dz = Math.max(b.z0 - cz, 0, cz - b.z1);
      if (dx * dx + dz * dz < rad * rad) NAV.blocked[j * NAV.n + i] = 1;
    }
  }
  // flood fill from a known open street cell (centre crossroads edge)
  NAV.reach = new Uint8Array(NAV.n * NAV.n); let seed = -1;
  for (const [sx, sz] of (NAV.seeds || [[0, -42], [42, 0], [-42, 0], [0, 42], [30, 30]])) { const c = navCell(sx, sz); if (!NAV.blocked[c]) { seed = c; break; } }
  const st = [seed]; NAV.reach[seed] = 1; const n = NAV.n;
  while (st.length) { const c = st.pop(), i = c % n, j = (c / n) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue; const k = nj * n + ni; if (NAV.reach[k] || NAV.blocked[k]) continue; NAV.reach[k] = 1; st.push(k); } }
  NAV.ready = true;
}
const navCell = (x, z) => clamp(Math.floor((z + NAV.off) / NAV.cs), 0, NAV.n - 1) * NAV.n + clamp(Math.floor((x + NAV.off) / NAV.cs), 0, NAV.n - 1);
const navPos = (c, out = {}) => { out.x = ((c % NAV.n) + 0.5) * NAV.cs - NAV.off; out.z = (((c / NAV.n) | 0) + 0.5) * NAV.cs - NAV.off; return out; };
function navFree(x, z) { const c = navCell(x, z); return !NAV.blocked[c] && NAV.reach[c] === 1; }
function navNearest(x, z) {
  const c0 = navCell(x, z); if (NAV.reach[c0]) return c0; const n = NAV.n, i0 = c0 % n, j0 = (c0 / n) | 0;
  for (let r = 1; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= n || j >= n) continue; if (NAV.reach[j * n + i]) return j * n + i; }
  return c0;
}
class MinHeap { constructor() { this.a = []; } push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a, t = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { let m = i, L = 2 * i + 1, R = L + 1; if (L < a.length && a[L][0] < a[m][0]) m = L; if (R < a.length && a[R][0] < a[m][0]) m = R; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return t; } get size() { return this.a.length; } }
const _nbr = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
function navPath(ax, az, bx, bz) {
  if (!NAV.ready) return null; const n = NAV.n, s = navNearest(ax, az), g = navNearest(bx, bz); if (s === g) return [{ x: bx, z: bz }];
  const gi = g % n, gj = (g / n) | 0, came = new Map(), cost = new Map(), heap = new MinHeap(); cost.set(s, 0); heap.push(0, s); let found = false, iter = 0;
  while (heap.size && iter++ < (NAV.cap || 14000)) {
    const [, c] = heap.pop(); if (c === g) { found = true; break; } const i = c % n, j = (c / n) | 0, cc = cost.get(c);
    for (const [di, dj, w] of _nbr) {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue; const k = nj * n + ni; if (NAV.blocked[k]) continue;
      if (di && dj && (NAV.blocked[j * n + ni] || NAV.blocked[nj * n + i])) continue;
      const nc = cc + w; if (cost.has(k) && cost.get(k) <= nc) continue; cost.set(k, nc); came.set(k, c); const h = Math.hypot(ni - gi, nj - gj); heap.push(nc + h * (NAV.hw || 1.05), k);
    }
  }
  if (!found) return null; const cells = []; let c = g; while (c !== s) { cells.push(c); c = came.get(c); } cells.reverse();
  // string-pull: drop waypoints that have a clear straight line
  const pts = cells.map((k) => navPos(k, {})); const out = []; let a = { x: ax, z: az }, idx = 0;
  while (idx < pts.length) { let far = idx; for (let t = pts.length - 1; t > idx; t--) if (lineFree(a.x, a.z, pts[t].x, pts[t].z)) { far = t; break; } out.push(pts[far]); a = pts[far]; idx = far + 1; }
  out[out.length - 1] = { x: bx, z: bz, ...(NAV.blocked[navCell(bx, bz)] ? pts[pts.length - 1] : {}) };
  return out;
}
function lineFree(ax, az, bx, bz) { const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.75); for (let i = 1; i < n; i++) { const t = i / n; if (NAV.blocked[navCell(ax + (bx - ax) * t, az + (bz - az) * t)]) return false; } return true; }
function randomNavPoint(minX = -1e9, maxX = 1e9, minZ = -1e9, maxZ = 1e9) { for (let i = 0; i < 80; i++) { const x = rand(Math.max(minX, -CFG.HALF + 3), Math.min(maxX, CFG.HALF - 3)), z = rand(Math.max(minZ, -CFG.HALF + 3), Math.min(maxZ, CFG.HALF - 3)); if (navFree(x, z)) return { x, z }; } return { x: 0, z: -42 }; }
function makeSpawns() {
  const pts = []; for (let x = -108; x <= 108; x += 6) for (let z = -108; z <= 108; z += 6) if (navFree(x, z) && freeSpot(x, z, 1.4)) pts.push({ x, z });
  return pts;
}
/* ============================ RENDERER & SCENE ============================ */
const SUN_DIR = V3(-0.55, 0.42, -0.72).normalize();      // low golden-hour sun
const CHUNKS = [];
let sunLight, hemi, skyMesh, viewScene, viewCam, grade, flashLight;
const QUAL = {
  low:    { pr: 0.7, shadow: 0, bloom: false, aa: false, post: false, tex: 256, fogD: 0.0085, parts: 100, fireLights: false },
  medium: { pr: 1.0, shadow: 1024, bloom: false, aa: false, post: false, tex: 512, fogD: 0.0072, parts: 220, fireLights: false },
  high:   { pr: 1.6, shadow: 2048, bloom: true, aa: !TOUCH, post: true, tex: 512, fogD: 0.0066, parts: 420, fireLights: true },
};
const GRADE = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, hurt: { value: 0 }, vig: { value: 0.32 }, grain: { value: 0.035 }, sat: { value: 1.08 }, flash: { value: 0 }, low: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, hurt, vig, grain, sat, flash, low; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
  void main(){ vec2 d = vUv - 0.5; float r = dot(d,d); vec2 off = d * r * 0.012 * (1.0 + hurt*2.0);
    vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
    float l = dot(c, vec3(0.299,0.587,0.114)); c = mix(vec3(l), c, sat * (1.0 - low*0.6));
    c *= 1.0 - r * vig * 2.2; c += (h(vUv * 900.0) - 0.5) * grain;
    c = mix(c, vec3(0.75,0.03,0.03), hurt * smoothstep(0.1, 0.55, r) * 0.9); c += flash; gl_FragColor = vec4(c, 1.0); }`,
};
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN_DIR.clone() }, time: { value: 0 }, dim: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sun; uniform float time; uniform float dim;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*noise(p); p *= 2.03; a *= 0.5; } return s; }
    void main(){ vec3 d = normalize(vP); float y = max(d.y, 0.0);
      vec3 zen = vec3(0.26,0.42,0.68), hor = vec3(0.93,0.78,0.60), low = vec3(0.50,0.44,0.40);
      vec3 col = mix(hor, zen, pow(y, 0.55)); if (d.y < 0.0) col = mix(hor, low, clamp(-d.y*4.0, 0.0, 1.0));
      float sd = max(dot(d, normalize(sun)), 0.0); col += vec3(1.0,0.72,0.42) * (pow(sd, 6.0) * 0.45 + pow(sd, 220.0) * 3.0);
      if (d.y > 0.0) { vec2 uv = d.xz / (d.y + 0.25) * 1.3 + time * 0.004; float c = smoothstep(0.45, 0.8, fbm(uv * 2.2)); vec3 cc = mix(vec3(0.95,0.78,0.62), vec3(0.42,0.40,0.46), c*0.6); col = mix(col, cc, c * 0.7 * smoothstep(0.0, 0.25, d.y)); }
      col *= dim; if (dim < 0.9 && d.y > 0.04) { vec2 sp = floor(d.xz / (d.y + 0.3) * 140.0); col += vec3(step(0.9965, hash(sp))) * (1.0 - dim); } gl_FragColor = vec4(col, 1.0); }`,
  });
}
function initRenderer(canvas) {
  const q = QUAL[G.quality] || QUAL.medium;
  const r = new THREE.WebGLRenderer({ canvas, antialias: q.aa && !G.settings.noaa, powerPreference: 'high-performance', alpha: false, stencil: false });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = G.settings.brightness; r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = q.shadow > 1024 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; r.autoClear = false;
  G.renderer = r; G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(G.settings.fov, innerWidth / innerHeight, 0.05, 700);
  viewScene = new THREE.Scene(); viewCam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.02, 10);
  viewScene.add(new THREE.HemisphereLight(0xdfe8f5, 0x5a4a3a, 1.5)); const vd = new THREE.DirectionalLight(0xffe0b8, 2.4); vd.position.set(-0.5, 1, 0.8); viewScene.add(vd); viewScene.add(viewCam);
  applySize();
}
function applySize() {
  const r = G.renderer, q = QUAL[G.quality] || QUAL.medium, pr = Math.max(0.4, Math.min(devicePixelRatio || 1, q.pr) * (G.dyn || 1)); r.setPixelRatio(pr); r.setSize(innerWidth, innerHeight, false);
  G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); viewCam.aspect = G.camera.aspect; viewCam.updateProjectionMatrix();
  if (G.composer) { G.composer.setPixelRatio(pr); G.composer.setSize(innerWidth, innerHeight); }
  if (G.fx) G.fx.setScale();
}
function initPost() {
  const q = QUAL[G.quality] || QUAL.medium; G.composer = null; G.bloom = null; if (!q.post) return;
  try {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: q.aa ? 4 : 0 });
    const c = new EffectComposer(G.renderer, rt); c.addPass(new RenderPass(G.scene, G.camera));
    const vp = new RenderPass(viewScene, viewCam); vp.clear = false; vp.clearDepth = true; G.viewPass = vp; c.addPass(vp);
    if (q.bloom) { G.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.7, 0.88); c.addPass(G.bloom); }
    grade = new ShaderPass(GRADE); c.addPass(grade); c.addPass(new OutputPass()); G.composer = c; applySize();
  } catch (e) { console.warn('post-processing off', e); G.composer = null; }
}
let _rf = 0, _cullT = 0;
function renderFrame() {
  const r = G.renderer; r.toneMappingExposure = G.settings.brightness; _rf++; r.shadowMap.needsUpdate = (_rf & 1) === 0;
  if (grade) { grade.uniforms.time.value = G.t % 100; }
  if (G.composer) { G.composer.render(); return; }
  r.clear(); r.render(G.scene, G.camera); if (G.state === 'play' || G.state === 'paused') { r.clearDepth(); r.render(viewScene, viewCam); }
}
function setupLighting() {
  const q = QUAL[G.quality] || QUAL.medium, s = G.scene;
  s.fog = new THREE.FogExp2(0xcdb89a, q.fogD); s.background = null;
  skyMesh = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), skyMaterial()); skyMesh.renderOrder = -10; skyMesh.frustumCulled = false; s.add(skyMesh);
  try { const pm = new THREE.PMREMGenerator(G.renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(100, 16, 12), skyMaterial())); s.environment = pm.fromScene(es, 0.02).texture; pm.dispose(); for (const m of Object.values(MAT)) if (m.envMapIntensity !== undefined) m.envMapIntensity = m === MAT.props ? 0.55 : 0.35; } catch (e) { console.warn('env map', e); }
  hemi = new THREE.HemisphereLight(0xb4c8e4, 0x6e5e4a, 1.25); s.add(hemi);
  sunLight = new THREE.DirectionalLight(0xffcf98, 3.4); sunLight.castShadow = q.shadow > 0;
  if (q.shadow) { sunLight.shadow.mapSize.set(q.shadow, q.shadow); const c = sunLight.shadow.camera; c.left = -48; c.right = 48; c.top = 48; c.bottom = -48; c.near = 1; c.far = 220; sunLight.shadow.bias = -0.0003; sunLight.shadow.normalBias = 0.05; }
  s.add(sunLight, sunLight.target);
  flashLight = new THREE.PointLight(0xffc070, 0, 14, 2); s.add(flashLight);
}
function updateSun(px, pz) {
  if (!sunLight) return; if (G.t - _cullT > 0.4) { _cullT = G.t; for (const m of CHUNKS) { if (!m.userData.cast) continue; const s = m.geometry.boundingSphere; m.castShadow = hyp(s.center.x - px, s.center.z - pz) - s.radius < 70; } } const step = 96 / (sunLight.shadow.mapSize.x || 1024); const sx = Math.round(px / step) * step, sz = Math.round(pz / step) * step;
  sunLight.target.position.set(sx, 0, sz); sunLight.position.set(sx + SUN_DIR.x * 120, SUN_DIR.y * 120, sz + SUN_DIR.z * 120); sunLight.target.updateMatrixWorld();
  if (skyMesh) { skyMesh.position.set(px, 0, pz); skyMesh.material.uniforms.time.value = G.t; }
}
/* turn the accumulated arrays into meshes */
function finalizeWorld() {
  const root = new THREE.Group(); root.name = 'city'; const noCast = new Set(['ground', 'roadH', 'asphalt', 'sidewalk', 'gravel', 'tile']);
  for (const k of Object.keys(ACC)) {
    const a = ACC[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(a.col, 3));
    g.setIndex(a.pos.length / 3 > 65000 ? new THREE.Uint32BufferAttribute(a.idx, 1) : new THREE.Uint16BufferAttribute(a.idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, MAT[a.mat]); m.userData.cast = !noCast.has(a.mat) && (QUAL[G.quality] || QUAL.medium).shadow > 0; m.castShadow = m.userData.cast; m.receiveShadow = true; root.add(m); CHUNKS.push(m);
  }
  for (const k of Object.keys(ACC)) delete ACC[k];
  // signs
  for (const s of SIGNS) { const t = signTexture(s.text, { w: 512, h: Math.round(512 * s.h / s.w), size: Math.round(52 * s.h / 1.4) + 12, ...s.o }); const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: t, color: 0xd8d8d8 })); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; root.add(m); }
  // crashed ships
  for (const sp of SHIP_SPOTS) { const g = G.assets.ships[sp.i]; if (!g) continue; const o = g.scene.clone(true); o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); const p = new THREE.Group(); p.add(o); o.scale.setScalar(sp.sc); p.position.set(sp.x, sp.y + 0.15, sp.z); p.rotation.order = 'YXZ'; p.rotation.set(sp.pitch, sp.ry, sp.roll); root.add(p); }
  if (G.assets.car && CAR_SPOTS.length) {
    const src = G.assets.car.scene, bb = new THREE.Box3().setFromObject(src), sz = bb.getSize(V3()), long = Math.max(sz.x, sz.z), s = 4.4 / long, rot = sz.z > sz.x ? Math.PI / 2 : 0, ctr = bb.getCenter(V3());
    for (const c of CAR_SPOTS) { const o = src.clone(true), p = new THREE.Group(); o.scale.setScalar(s); o.rotation.y = rot; o.position.set(-ctr.x * s, -bb.min.y * s, -ctr.z * s); if (Math.abs(rot) > 0) { o.position.set(-ctr.z * s, -bb.min.y * s, ctr.x * s); } o.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; if (c.burnt) { q.material = q.material.clone(); q.material.color.multiplyScalar(0.18); } } }); p.add(o); p.position.set(c.x, 0.02, c.z); p.rotation.y = c.ry; root.add(p); }
  }
  G.scene.add(root); G.world = { root };
}
/* ================================== FX ==================================== */
class Particles {
  constructor(max, additive, tex) {
    this.max = max; this.i = 0; this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.a0 = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('pcol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('psize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false, uniforms: { map: { value: tex }, scale: { value: 600 } },
      vertexShader: 'attribute vec4 pcol; attribute float psize; uniform float scale; varying vec4 vC; void main(){ vC = pcol; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = clamp(psize * scale / max(0.1, -mv.z), 0.0, 220.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb, 1.0) * vec4(1.0,1.0,1.0,t.a * vC.a); if (gl_FragColor.a < 0.004) discard; }' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; this.g = g; this.col.fill(0); this.pos.fill(-9999);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0) {
    const i = this.i++ % this.max, p = i * 3; this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz; this.life[i] = life; this.ml[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a; this.grav[i] = grav; this.drag[i] = drag; this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.col[i * 4 + 3] !== 0) { this.col[i * 4 + 3] = 0; this.size[i] = 0; } continue; }
      this.life[i] -= dt; const p = i * 3, k = 1 - Math.max(0, this.life[i]) / this.ml[i], dr = Math.exp(-this.drag[i] * dt);
      this.vel[p] *= dr; this.vel[p + 1] = this.vel[p + 1] * dr - this.grav[i] * dt; this.vel[p + 2] *= dr; this.pos[p] += this.vel[p] * dt; this.pos[p + 1] += this.vel[p + 1] * dt; this.pos[p + 2] += this.vel[p + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k; this.col[i * 4 + 3] = this.a0[i] * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.pcol.needsUpdate = true; this.g.attributes.psize.needsUpdate = true;
  }
}
class FX {
  constructor(scene) {
    const q = QUAL[G.quality] || QUAL.medium; this.scene = scene; this.glow = glowTexture(); this.smokeT = smokeTexture();
    this.sparks = new Particles(q.parts, true, this.glow); this.smoke = new Particles(q.parts, false, this.smokeT); scene.add(this.sparks.pts, this.smoke.pts);
    this.tr = []; const tg = new THREE.BoxGeometry(1, 1, 1), tm = new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(tg, tm); m.visible = false; m.frustumCulled = false; scene.add(m); this.tr.push({ m, a: V3(), d: V3(), dist: 0, t: 0, on: false, own: false }); }
    this.dec = []; const dm = new THREE.MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true }), dg = new THREE.PlaneGeometry(0.2, 0.2);
    for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(dg, dm); m.visible = false; scene.add(m); this.dec.push(m); } this.di = 0;
    this.firePool = []; for (let i = 0; i < (q.fireLights ? 2 : 0); i++) { const l = new THREE.PointLight(0xff7a30, 0, 16, 2); scene.add(l); this.firePool.push(l); }
    this.shake = 0; this.flashT = 0; this.fireT = 0; this.setScale();
  }
  setScale() { if (!G.renderer) return; const h = G.renderer.domElement.height, s = h / (2 * Math.tan(THREE.MathUtils.degToRad(G.camera.fov / 2))); this.sparks.mat.uniforms.scale.value = s; this.smoke.mat.uniforms.scale.value = s; }
  tracer(a, b, own = false) {
    const t = this.tr.find((x) => !x.on) || this.tr[0]; t.a.copy(a); t.d.subVectors(b, a); t.dist = t.d.length(); if (t.dist < 0.5) return; t.d.divideScalar(t.dist); t.t = 0; t.on = true; t.own = own; t.m.visible = true;
  }
  decal(p, n, big = 1) { const m = this.dec[this.di++ % this.dec.length]; m.visible = true; m.position.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012); m.quaternion.setFromUnitVectors(V3(0, 0, 1), n); m.rotateZ(Math.random() * 6); m.scale.setScalar(big * rand(0.8, 1.3)); }
  impact(p, n, kind = 'wall') {
    const flesh = kind === 'flesh';
    for (let i = 0; i < (flesh ? 5 : 7); i++) this.sparks.emit(p.x, p.y, p.z, n.x * 2 + rand(-2, 2), n.y * 2 + rand(0, 2.5), n.z * 2 + rand(-2, 2), rand(0.15, 0.4), 0.07, 0.01, flesh ? 1 : 1, flesh ? 0.15 : 0.75, flesh ? 0.1 : 0.4, 1, 9, 0.5);
    this.smoke.emit(p.x, p.y, p.z, n.x * 0.5, 0.4, n.z * 0.5, rand(0.5, 0.9), 0.1, 0.55, flesh ? 0.5 : 0.62, flesh ? 0.1 : 0.58, flesh ? 0.08 : 0.52, flesh ? 0.5 : 0.4, -0.2, 2);
    if (!flesh && n) this.decal(p, n);
  }
  muzzle(p, d, big = 1) { for (let i = 0; i < 3; i++) this.sparks.emit(p.x, p.y, p.z, d.x * rand(6, 14) + rand(-1, 1), d.y * rand(6, 14) + rand(-1, 1), d.z * rand(6, 14) + rand(-1, 1), 0.07, 0.5 * big, 0.1, 1, 0.8, 0.45, 0.9, 0, 3); flashLight.position.copy(p); flashLight.intensity = 14 * big; this.flashT = 0.05; }
  shell(p, right) { this.sparks.emit(p.x, p.y, p.z, right.x * rand(1.5, 2.6) + rand(-0.3, 0.3), rand(1.5, 2.6), right.z * rand(1.5, 2.6), 0.6, 0.035, 0.03, 1, 0.8, 0.35, 0.9, 11, 0.3); }
  explosion(p, big = 1) {
    for (let i = 0; i < 46; i++) { const a = rand(0, 6.28), e = rand(0.2, 1), sp = rand(4, 16) * big; this.sparks.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * sp * e, rand(2, 12) * big, Math.sin(a) * sp * e, rand(0.35, 0.9), 0.6 * big, 0.1, 1, rand(0.45, 0.8), 0.25, 1, 12, 0.8); }
    for (let i = 0; i < 18; i++) { const a = rand(0, 6.28); this.smoke.emit(p.x, p.y + 0.5, p.z, Math.cos(a) * rand(0.5, 3), rand(1, 4), Math.sin(a) * rand(0.5, 3), rand(1.6, 3.4), 1.2 * big, 5.5 * big, 0.2, 0.19, 0.18, 0.65, -0.3, 0.9); }
    flashLight.position.set(p.x, p.y + 1, p.z); flashLight.intensity = 140; flashLight.distance = 40; this.flashT = 0.16; this.shakeAt(p, 1.0 * big);
  }
  shakeAt(p, s) { const d = G.player ? hyp(p.x - G.player.pos.x, p.z - G.player.pos.z) : 30; this.shake = Math.max(this.shake, s * clamp(1 - d / 40, 0, 1)); }
  update(dt, px, pz) {
    this.shake = Math.max(0, this.shake - dt * 2.2); this.flashT -= dt; if (this.flashT <= 0 && flashLight) { flashLight.intensity = 0; flashLight.distance = 14; }
    for (const t of this.tr) { if (!t.on) continue; t.t += dt; const head = t.t * 280, tail = Math.max(0, head - (t.own ? 5 : 8)); if (tail >= t.dist) { t.on = false; t.m.visible = false; continue; } const h = Math.min(head, t.dist), len = Math.max(0.05, h - tail); t.m.position.copy(t.a).addScaledVector(t.d, tail + len / 2); t.m.scale.set(t.own ? 0.012 : 0.02, t.own ? 0.012 : 0.02, len); t.m.lookAt(t.m.position.x + t.d.x, t.m.position.y + t.d.y, t.m.position.z + t.d.z); }
    // fires
    this.fireT -= dt; let near = [];
    for (const f of FIRES) { const d = hyp(f.x - px, f.z - pz); if (d > 90) continue; near.push([d, f]); if (d < 65 && Math.random() < dt * 9 * f.s) { if (f.burn) this.sparks.emit(f.x + rand(-0.4, 0.4) * f.s, f.y, f.z + rand(-0.4, 0.4) * f.s, rand(-0.3, 0.3), rand(1.4, 2.6), rand(-0.3, 0.3), rand(0.5, 0.9), 0.55 * f.s, 0.1, 1, rand(0.4, 0.65), 0.15, 0.9, -1.2, 0.5); this.smoke.emit(f.x + rand(-0.4, 0.4), f.y + 0.2, f.z + rand(-0.4, 0.4), 0.5 + rand(-0.2, 0.3), rand(1.0, 1.9), rand(-0.3, 0.3), rand(3, 5.5), 0.7 * f.s, 4.2 * f.s, 0.17, 0.16, 0.15, f.burn ? 0.55 : 0.28, -0.1, 0.25); } }
    near.sort((a, b) => a[0] - b[0]); this.firePool.forEach((l, i) => { const f = near[i] && near[i][0] < 30 && near[i][1].burn ? near[i][1] : null; if (f) { l.position.set(f.x, f.y + 0.5, f.z); l.intensity = (6 + Math.sin(G.t * 23 + i) * 2 + Math.random()) * f.s; } else l.intensity = 0; });
    this.sparks.update(dt); this.smoke.update(dt);
  }
  clear() { this.sparks.life.fill(0); this.smoke.life.fill(0); this.tr.forEach((t) => { t.on = false; t.m.visible = false; }); this.dec.forEach((m) => { m.visible = false; }); }
}
/* ================================= AUDIO ================================== */
class Snd {
  constructor() { this.ctx = null; this.vol = 0.9; this.n = {}; this.ambient = null; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); } catch { return; }
    const x = this.ctx; this.master = x.createGain(); this.master.gain.value = this.vol; this.comp = x.createDynamicsCompressor(); this.master.connect(this.comp); this.comp.connect(x.destination);
    this.sfx = x.createGain(); this.sfx.connect(this.master); this.rev = x.createConvolver(); this.rev.buffer = this._ir(1.4, 2.6); this.revG = x.createGain(); this.revG.gain.value = 0.35; this.rev.connect(this.revG); this.revG.connect(this.master);
    for (const k of ['white', 'brown']) { const b = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (k === 'white') d[i] = w; else { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } } this.n[k] = b; }
    this._buildAmbient();
  }
  setVolume(v) { this.vol = Number.isFinite(v) ? v : 0.9; if (this.master) this.master.gain.value = this.vol; }
  _ir(sec, decay) { const x = this.ctx, n = x.sampleRate * sec, b = x.createBuffer(2, n, x.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
  _buildAmbient() {
    const x = this.ctx, s = x.createBufferSource(); s.buffer = this.n.brown; s.loop = true; const f = x.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.4; const g = x.createGain(); g.gain.value = 0.14; s.connect(f); f.connect(g); g.connect(this.master); s.start();
    const lf = x.createOscillator(); lf.frequency.value = 0.07; const lg = x.createGain(); lg.gain.value = 180; lf.connect(lg); lg.connect(f.frequency); lf.start();
    const o = x.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 43; const og = x.createGain(); og.gain.value = 0.015; const of = x.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 160; o.connect(of); of.connect(og); og.connect(this.master); o.start(); this.hum = og;
  }
  /* distance + pan relative to the listener (camera) */
  _spatial(p) {
    if (!p || !G.camera || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return { g: 1, pan: 0, lp: 20000, d: 0 }; const c = G.camera.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, Number.isFinite(p.y) ? p.y - c.y : 0, dz); const yaw = G.player && Number.isFinite(G.player.yaw) ? G.player.yaw : 0;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), pan = d > 0.5 ? clamp((dx * rx + dz * rz) / d, -1, 1) : 0, fin = (v, f) => (Number.isFinite(v) ? v : f); return { g: fin(1 / (1 + d * d * 0.0016), 1), pan: fin(pan, 0), lp: fin(clamp(16000 - d * 120, 1800, 16000), 16000), d: fin(d, 0) };
  }
  _out(node, o) {
    const x = this.ctx, sp = this._spatial(o.pos); if (sp.g < 0.01) return; const g = x.createGain(); g.gain.value = Number.isFinite((o.gain ?? 1) * sp.g) ? (o.gain ?? 1) * sp.g : 0; let last = node;
    if (o.pos) { const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = sp.lp; last.connect(lp); last = lp; if (x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = sp.pan; last.connect(p); last = p; } }
    last.connect(g); g.connect(this.sfx); if (o.wet) { const w = x.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(this.rev); }
  }
  _burst({ type = 'white', freq = 1000, q = 1, filt = 'bandpass', dur = 0.1, peak = 0.3, a = 0.002, pos = null, wet = 0.15, freqEnd = null }) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime, s = x.createBufferSource(); s.buffer = this.n[type]; s.loop = true; const f = x.createBiquadFilter(); f.type = filt; freq = Number.isFinite(freq) && freq > 1 ? freq : 1000; f.frequency.setValueAtTime(freq, t); if (Number.isFinite(freqEnd) && freqEnd > 1) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur); f.Q.value = q;
    const g = x.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Number.isFinite(peak) ? peak : 0.1, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); this._out(g, { pos, wet }); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  _tone({ f0 = 440, f1 = null, type = 'sine', dur = 0.15, peak = 0.2, a = 0.004, pos = null, wet = 0.1 }) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime, o = x.createOscillator(); o.type = type; f0 = Number.isFinite(f0) && f0 > 1 ? f0 : 440; o.frequency.setValueAtTime(f0, t); if (Number.isFinite(f1) && f1 > 1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = x.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Number.isFinite(peak) ? peak : 0.1, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); this._out(g, { pos, wet }); o.start(t); o.stop(t + dur + 0.05);
  }
  shot(kind, pos, own = false) {
    const k = { pistol: [2200, 0.13, 0.35], magnum: [900, 0.3, 0.7], smg: [2600, 0.1, 0.3], ar: [1500, 0.17, 0.5], shotgun: [700, 0.3, 0.8], sniper: [600, 0.5, 0.9] }[kind] || [1500, 0.15, 0.4], v = own ? 1 : 0.8;
    this._burst({ type: 'white', freq: k[0], q: 0.6, dur: k[1], peak: k[2] * v, a: 0.001, pos, wet: 0.3, freqEnd: k[0] * 0.3 }); this._burst({ type: 'brown', freq: 220, filt: 'lowpass', dur: k[1] * 1.6, peak: k[2] * 0.9 * v, a: 0.001, pos, wet: 0.35 }); this._tone({ f0: 160, f1: 45, type: 'sine', dur: k[1] * 1.2, peak: k[2] * 0.7 * v, pos });
    if (kind === 'sniper' || kind === 'shotgun' || kind === 'magnum') this._burst({ type: 'white', freq: 3200, q: 0.4, dur: 0.9, peak: 0.12, a: 0.03, pos, wet: 0.7, freqEnd: 600 });
  }
  dry() { this._burst({ type: 'white', freq: 3400, q: 6, dur: 0.03, peak: 0.18, wet: 0.05 }); }
  mag(stage = 'out') { this._burst({ type: 'white', freq: stage === 'out' ? 1400 : 2400, q: 4, dur: 0.06, peak: 0.22, wet: 0.05 }); this._tone({ f0: stage === 'out' ? 300 : 520, f1: 200, type: 'square', dur: 0.05, peak: 0.05 }); }
  bolt() { this._burst({ type: 'white', freq: 1900, q: 3, dur: 0.08, peak: 0.2 }); this._tone({ f0: 240, f1: 380, type: 'square', dur: 0.06, peak: 0.04 }); }
  step(power = 1, pos = null) { this._burst({ type: 'brown', freq: 300 + Math.random() * 120, filt: 'lowpass', dur: 0.09, peak: 0.16 * power, pos, wet: 0.08 }); this._burst({ type: 'white', freq: 2200, q: 1, dur: 0.03, peak: 0.04 * power, pos }); }
  land() { this._burst({ type: 'brown', freq: 220, filt: 'lowpass', dur: 0.2, peak: 0.35 }); }
  jump() { this._burst({ type: 'white', freq: 700, q: 0.6, dur: 0.15, peak: 0.05 }); }
  slide() { this._burst({ type: 'white', freq: 900, q: 0.7, dur: 0.7, peak: 0.08, a: 0.1 }); }
  whiz(pos) { this._tone({ f0: 3400, f1: 1300, type: 'sine', dur: 0.14, peak: 0.07, pos, a: 0.002 }); }
  hitTick(kill = false, head = false) { this._tone({ f0: kill ? 480 : head ? 2000 : 1500, f1: kill ? 230 : 1100, type: 'triangle', dur: kill ? 0.22 : 0.06, peak: kill ? 0.2 : 0.14 }); if (kill) this._tone({ f0: 960, f1: 480, type: 'sine', dur: 0.2, peak: 0.08, a: 0.04 }); }
  flesh(pos) { this._burst({ type: 'brown', freq: 380, filt: 'lowpass', dur: 0.12, peak: 0.28, pos, wet: 0.2 }); }
  hurt() { this._burst({ type: 'brown', freq: 220, filt: 'lowpass', dur: 0.3, peak: 0.5 }); this._tone({ f0: 160, f1: 70, type: 'sawtooth', dur: 0.25, peak: 0.12 }); }
  pickup() { this._tone({ f0: 660, f1: 990, dur: 0.12, peak: 0.12 }); this._tone({ f0: 990, f1: 1480, dur: 0.14, peak: 0.1, a: 0.06 }); }
  heal() { this._tone({ f0: 440, f1: 880, dur: 0.5, peak: 0.1, wet: 0.5 }); }
  explosion(pos) { this._burst({ type: 'brown', freq: 260, filt: 'lowpass', dur: 1.6, peak: 0.95, a: 0.003, pos, wet: 0.7 }); this._burst({ type: 'white', freq: 2400, q: 0.5, dur: 0.5, peak: 0.4, pos, wet: 0.6, freqEnd: 300 }); this._tone({ f0: 90, f1: 28, dur: 1.2, peak: 0.7, pos }); }
  pin() { this._tone({ f0: 1800, f1: 1200, type: 'triangle', dur: 0.06, peak: 0.1 }); }
  ui(k = 'tap') { this._tone({ f0: k === 'back' ? 380 : k === 'go' ? 440 : 620, f1: k === 'back' ? 300 : k === 'go' ? 880 : 760, type: k === 'go' ? 'square' : 'sine', dur: k === 'go' ? 0.22 : 0.06, peak: k === 'go' ? 0.06 : 0.05, wet: 0.05 }); }
  streak() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone({ f0: f, type: 'triangle', dur: 0.22, peak: 0.1, wet: 0.3 }), i * 90)); }
  alert() { this._tone({ f0: 880, type: 'square', dur: 0.1, peak: 0.05 }); setTimeout(() => this._tone({ f0: 660, type: 'square', dur: 0.1, peak: 0.05 }), 120); }
  shipFlyby(pos) { this._burst({ type: 'brown', freq: 90, filt: 'lowpass', dur: 4, peak: 0.25, a: 1.2, pos, wet: 0.3 }); }
  heart(s = 0.5) { this._tone({ f0: 62, f1: 42, dur: 0.16, peak: 0.3 * s + 0.05 }); setTimeout(() => this._tone({ f0: 56, f1: 38, dur: 0.18, peak: 0.2 * s + 0.04 }), 170); }
  update() { if (this.hum && G.state) this.hum.gain.value = G.state === 'play' ? 0.012 : 0.02; }
}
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
/* ============================ HUD + INPUT ================================= */
const MM = { img: null, S: 2, R: 52 };
function buildMinimapImage() {
  const S = MM.S, size = CFG.HALF * 2 * S, c = cv(0, size, size), x = c.getContext('2d'); x.fillStyle = '#20262b'; x.fillRect(0, 0, size, size);
  const P = (v) => (v + CFG.HALF) * S; { x.fillStyle = '#343b42'; for (const r of [-42, 42]) { x.fillRect(0, P(r - 10), size, 20 * S); x.fillRect(P(r - 10), 0, 20 * S, size); }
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
    this.drawMinimap(); this.drawOverlay(dt);
  }
  drawMinimap() {
    const x = this.mmx, P = G.player, m = G.match, W = 200, s = W / 2 / MM.R; x.clearRect(0, 0, W, W); x.save(); x.beginPath(); x.arc(100, 100, 99, 0, 6.283); x.clip(); x.fillStyle = '#12171b'; x.fillRect(0, 0, W, W);
    x.translate(100, 100); x.rotate(P.yaw); x.translate(-P.pos.x * s, -P.pos.z * s); x.imageSmoothingEnabled = true; x.drawImage(MM.img, -CFG.HALF * s, -CFG.HALF * s, CFG.HALF * 2 * s, CFG.HALF * 2 * s);
    for (const a of m.boxes) { x.fillStyle = '#ffd36a'; x.fillRect(a.x * s - 2.5, a.z * s - 2.5, 5, 5); }
    for (const v of G.vehicles) { x.save(); x.translate(v.x * s, v.z * s); x.rotate(-v.yaw); x.fillStyle = v.driver ? '#7dffb0' : '#e7b04a'; x.fillRect(-2.2, -3.6, 4.4, 7.2); x.restore(); }
    for (const b of G.bots) { if (!b.alive) continue; const ally = m.mode.teams && b.team === 'blue' , show = ally || b.pingT > 0 || m.uavT > 0; if (!show) continue; x.fillStyle = ally ? '#5aa2ff' : '#ff4d4d'; x.beginPath(); x.arc(b.x * s, b.z * s, 3.4, 0, 6.283); x.fill(); }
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
  const rig = makePuppet(lookOf(G.profile.look), { height: 1.78, model: 'ely' }); const I = rig.inp; I.sp = 0; I.fw = 0; I.rt = 0; rig.update(0.016);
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
    if (b.dataset.mode) p.mode = b.dataset.mode; else if (b.dataset.diff) p.diff = +b.dataset.diff;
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
  document.getElementById('deploy').addEventListener('click', () => { G.snd.start(); G.snd.ui('go'); startMatch(); });
}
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
    const a = t.closest('[data-act]'); if (a) { e.preventDefault(); const act = a.dataset.act; if (act === 'resume') resumeGame(); else if (act === 'settings') { m.dataset.ctx = 'settings'; openModal(settingsHTML()); } else if (act === 'quit') exitToLobby(); else if (act === 'again') { closeModal(); startMatch(); } else if (act === 'lobby') exitToLobby(); }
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
  document.getElementById('lobby').classList.add('hide'); document.body.classList.add('playing'); G.match = new Match(G.profile.mode, G.profile.diff); G.state = 'play'; G.match.start(); G.hud.show(true);
  if (TOUCH) { try { const d = document.documentElement; if (d.requestFullscreen && !document.fullscreenElement) d.requestFullscreen().catch(() => {}); screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch {} } else { try { document.getElementById('gl').requestPointerLock(); } catch {} }
}
function exitToLobby() { closeModal(); try { document.exitPointerLock(); } catch {} if (G.match) { G.match.dispose(); G.match = null; } G.fx.clear(); G.hud.show(false); G.hud.resetInput(); document.body.classList.remove('playing'); document.getElementById('lobby').classList.remove('hide'); G.state = 'lobby'; if (G.needReload) { location.reload(); return; } renderLobbyPane(); }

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
    buildMaterials(); prog(0.1, 'Loading models…'); await Promise.all([loadAssets((p) => prog(0.1 + p * 0.5)), loadSkins()]); prog(0.62, 'Building city…'); await wait();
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
