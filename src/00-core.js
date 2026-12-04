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
  VERSION: '1.5.0',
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
  camo: 0, mode: 'tdm', diff: 1, story: { done: [], best: {} }, storySel: 1,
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
