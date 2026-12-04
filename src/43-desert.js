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
