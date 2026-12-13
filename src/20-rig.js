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
