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
  story: { name: 'Story Mode', desc: '', limit: 1e9, time: 99999, teams: true, hidden: true, story: true },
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
