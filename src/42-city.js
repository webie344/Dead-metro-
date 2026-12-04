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
