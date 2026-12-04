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
