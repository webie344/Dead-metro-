/* ============================ STORY MAP KIT =============================== */
const MISSIONS = [];
const TIER_W = [
  null,
  { grunt: 6, rusher: 1, heavy: 1.2, marksman: 0.8, riot: 0.6, medic: 0.5, scout: 1, commando: 0.3 },
  { grunt: 4.5, rusher: 1.5, heavy: 1.6, marksman: 1, riot: 1, phantom: 0.6, medic: 0.6, scout: 1, commando: 0.8 },
  { grunt: 3.5, rusher: 1.5, heavy: 2, marksman: 1.2, riot: 1.4, phantom: 1, medic: 0.6, commando: 1.4, scout: 0.8 },
  { grunt: 2.5, rusher: 1.2, heavy: 2.4, marksman: 1.4, riot: 1.8, phantom: 1.6, medic: 0.8, commando: 2.2 },
  { grunt: 1.5, rusher: 1, heavy: 2.6, marksman: 1.5, riot: 2.2, phantom: 2, medic: 1, commando: 3, juggernaut: 0.35 },
];
function armyPick(R, tier) { const w = TIER_W[tier] || TIER_W[1]; let tot = 0; for (const k in w) tot += w[k]; let r = R() * tot; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'grunt'; }
function newM(tier) { return { tier, R: mulberry32(1000 + tier * 31), troops: [], objs: [], cps: [], veh: [], spawn: null, respawn: null, navSeeds: [], hostages: [], labels: [] }; }
const mGround = (c) => emitQuad('ground', -320, -320, 320, 320, -0.03, (x, z) => [x / 7, z / 7], c || [0.84, 0.72, 0.52]);
const mPad = (x0, z0, x1, z1, mat, c, y = 0.012) => emitQuad(mat || 'asphalt', x0, z0, x1, z1, y, (x, z) => [x / 5, z / 5], c || [1, 1, 1]);
function mWall(x0, z0, x1, z1, gaps, o = {}) { const h = o.h ?? 3, ops = (gaps || []).map((g) => ({ a: g.t - g.w / 2, b: g.t + g.w / 2, sill: 0, top: g.top ?? h })); wallRun(o.mat || 'concrete', x0, z0, x1, z1, 0, h, o.th ?? 0.4, ops, { c: o.c ?? 0xb5ae9e }); }
function mFence(x0, z0, x1, z1, g = {}, o = {}) { mWall(x0, z0, x1, z0, g.n, o); mWall(x0, z1, x1, z1, g.s, o); mWall(x0, z0, x0, z1, g.w, o); mWall(x1, z0, x1, z1, g.e, o); }
function mShuffle(a, R) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/* room-grid building. returns {rooms, x0,z0,x1,z1,h,roofTop} */
function mBuilding(x0, z0, x1, z1, o = {}) {
  const h = o.h ?? 4.2, th = o.th ?? 0.35, xs = o.xs || Array.from({ length: (o.cols ?? 3) + 1 }, (_, i) => x0 + (x1 - x0) * i / (o.cols ?? 3)), zs = o.zs || Array.from({ length: (o.rows ?? 2) + 1 }, (_, i) => z0 + (z1 - z0) * i / (o.rows ?? 2));
  const cols = xs.length - 1, rows = zs.length - 1, R = mulberry32(o.seed ?? 7), mat = o.mat || 'plaster', c = o.c ?? 0xc9c0ae, ic = o.ic ?? 0xd9d2c3, roofTop = h + 0.45, DW = 3.0;
  const sides = { n: [x0, z0, x1, z0, xs], s: [x0, z1, x1, z1, xs], w: [x0, z0, x0, z1, zs], e: [x1, z0, x1, z1, zs] };
  for (const d of (o.ext || [])) { const cuts = d.s === 'n' || d.s === 's' ? xs : zs, base = d.s === 'n' || d.s === 's' ? x0 : z0; for (const q of cuts) { const dd = base + d.t - q; if (Math.abs(dd) < 2.8) { d.t += (dd >= 0 ? 1 : -1) * (2.8 - Math.abs(dd)); } } }
  for (const k of 'nswe') {
    const [ax, az, bx, bz, cuts] = sides[k], L = Math.hypot(bx - ax, bz - az), base = k === 'n' || k === 's' ? ax : az, ops = [];
    for (const d of (o.ext || []).filter((d) => d.s === k)) ops.push({ a: d.t - (d.w || 3.2) / 2, b: d.t + (d.w || 3.2) / 2, sill: 0, top: Math.min(3.0, h - 0.4) });
    if (o.win !== false) for (let t = 4; t < L - 3; t += o.winGap ?? 6.5) { if (ops.some((p) => t + 1.4 > p.a && t - 1.4 < p.b)) continue; if (cuts.some((q) => Math.abs(q - base - t) < 1.6)) continue; if (R() < 0.12) continue; ops.push({ a: t - 1.0, b: t + 1.0, sill: 1.1, top: 2.5 }); }
    wallRun(mat, ax, az, bx, bz, 0, h, th, ops, { c });
  }
  const rooms = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) rooms.push({ i, j, x0: xs[i] + th / 2, x1: xs[i + 1] - th / 2, z0: zs[j] + th / 2, z1: zs[j + 1] - th / 2, cx: (xs[i] + xs[i + 1]) / 2, cz: (zs[j] + zs[j + 1]) / 2, name: (o.names || [])[j * cols + i] || '', doors: [], kind: (o.kinds || [])[j * cols + i] || '' });
  const edges = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * cols + i; if (i < cols - 1) edges.push({ a, b: a + 1, v: true, pos: xs[i + 1], from: zs[j], to: zs[j + 1] }); if (j < rows - 1) edges.push({ a, b: a + cols, v: false, pos: zs[j + 1], from: xs[i], to: xs[i + 1] }); }
  const par = rooms.map((_, i) => i), find = (a) => par[a] === a ? a : (par[a] = find(par[a])), must = (o.must || []).map(([a, b]) => a + '-' + b);
  mShuffle(edges, R); edges.sort((p, q) => (must.includes(q.a + '-' + q.b) ? 1 : 0) - (must.includes(p.a + '-' + p.b) ? 1 : 0));
  for (const e of edges) {
    const fa = find(e.a), fb = find(e.b), isMust = must.includes(e.a + '-' + e.b); let open = isMust || fa !== fb || R() < (o.extraDoors ?? 0.3); if (fa !== fb) par[fa] = fb;
    if (o.closed && o.closed.includes(e.a + '-' + e.b) && fa === fb) open = false;
    const ops = []; if (open) { const len = e.to - e.from, t = len / 2 + (R() - 0.5) * Math.max(0, len - 6.5) * 0.7; ops.push({ a: t - DW / 2, b: t + DW / 2, sill: 0, top: 2.8 }); const dx = e.v ? e.pos : e.from + t, dz = e.v ? e.from + t : e.pos; rooms[e.a].doors.push({ x: dx, z: dz }); rooms[e.b].doors.push({ x: dx, z: dz }); }
    if (e.v) wallRun(mat, e.pos, e.from, e.pos, e.to, 0, h, th, ops, { c: ic }); else wallRun(mat, e.from, e.pos, e.to, e.pos, 0, h, th, ops, { c: ic });
  }
  for (const d of (o.ext || [])) { const dx = d.s === 'w' ? x0 : d.s === 'e' ? x1 : x0 + d.t, dz = d.s === 'n' ? z0 : d.s === 's' ? z1 : z0 + d.t; for (const r of rooms) if (dx >= r.x0 - 0.6 && dx <= r.x1 + 0.6 && dz >= r.z0 - 0.6 && dz <= r.z1 + 0.6) r.doors.push({ x: dx, z: dz }); }
  box('tile', (x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.03, z1 - z0, { c: o.floor ?? 0x9a968c, col: false });
  if (o.roof !== false) {
    const holes = (o.holes || []).slice(); slab('concrete', x0 - th / 2, z0 - th / 2, x1 + th / 2, z1 + th / 2, roofTop, 0.45, holes, { c: 0x8c8a86 });
    if (o.parapet !== false) { for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) wallRun('concrete', ax, az, bx, bz, roofTop, 1.0, 0.3, [], { c: 0xa09c94 }); }
  }
  for (const r of rooms) if (r.name && o.signs !== false) signBoard(r.cx, 2.7, r.z0 + 0.04, Math.min(5, r.x1 - r.x0 - 1), 0.62, 0, r.name, { bg: '#1c242b', fg: '#e8c36a' });
  return { rooms, x0, z0, x1, z1, h, roofTop, th };
}
function mRoofStairs(B, x, zStart, dir, w = 1.8) { const n = 10, run = 0.5; steps(zStart, x, 'z', dir, w, 0, B.roofTop, n, run); const zEnd = zStart + dir * n * run; return { x0: x - w / 2 - 0.1, x1: x + w / 2 + 0.1, z0: Math.min(zStart, zEnd) - 0.1 + (dir < 0 ? 0 : 0), z1: Math.max(zStart, zEnd) + 0.1 }; }
function mRoofProps(B, R, holes, n = 8) {
  for (let k = 0; k < n; k++) { const x = B.x0 + 4 + R() * (B.x1 - B.x0 - 8), z = B.z0 + 4 + R() * (B.z1 - B.z0 - 8); if (holes.some((h) => x > h.x0 - 3 && x < h.x1 + 3 && z > h.z0 - 3 && z < h.z1 + 3)) continue; const y = B.roofTop, t = k % 3;
    if (t === 0) { box('metal', x, y, z, 2.6, 1.3, 1.7, { c: 0x9a9fa3 }); emitCyl('metal', x - 0.6, y + 1.3, z, 0.45, 0.2, { c: 0x6a6f73, seg: 10, col: false }); }
    else if (t === 1) { box('props', x, y, z, 1.4, 1.1, 1.4, { c: 0x4d5a3a }); box('props', x + 1.8, y, z + 0.4, 1.1, 0.8, 1.1, { c: 0x4d5a3a }); }
    else { emitCyl('metal', x, y, z, 0.12, 6.5, { c: 0x40454a, seg: 6 }); addCollider(x - 0.15, y, z - 0.15, x + 0.15, y + 6.5, z + 0.15); box('metal', x, y, z + 0.0, 1.6, 0.5, 1.6, { c: 0x555a5e }); } }
}
/* furnish a room along its walls, leaving the middle and the doors clear */
function mFurnish(r, kind, R) {
  const nearDoor = (x, z) => r.doors.some((d) => Math.hypot(d.x - x, d.z - z) < 2.8), W = r.x1 - r.x0, D = r.z1 - r.z0, ok = (x, z) => !nearDoor(x, z);
  const along = (fn, step) => { for (let x = r.x0 + 1.4; x < r.x1 - 1.4; x += step) { if (ok(x, r.z0 + 0.8)) fn(x, r.z0 + 0.8, 0, 'n'); if (ok(x, r.z1 - 0.8)) fn(x, r.z1 - 0.8, Math.PI, 's'); } };
  if (kind === 'bunks') along((x, z) => { box('wood', x, 0, z, 2.0, 0.5, 0.9, { c: 0x6b5a45 }); box('props', x, 0.5, z, 2.0, 0.12, 0.9, { c: 0x4d5a3a, col: false }); box('wood', x, 1.1, z, 2.0, 0.5, 0.9, { c: 0x6b5a45, col: false }); }, 3.4);
  else if (kind === 'racks') { along((x, z, ry) => shelf(x, z, ry, 3.0), 3.6); if (W > 8 && D > 8) { for (let k = 0; k < 3; k++) crate(r.cx + (k - 1) * 2.4, r.cz + (R() - 0.5) * 2, 1.1, 0, R() * 3); } }
  else if (kind === 'server') { for (let x = r.x0 + 2.5; x < r.x1 - 2; x += 3.2) for (const z of [r.z0 + 1.8, r.z1 - 1.8]) if (ok(x, z) && ok(x, z + (z < r.cz ? 1.5 : -1.5))) { box('metal', x, 0, z, 1.0, 2.2, 1.1, { c: 0x2a3036 }); box('props', x, 1.1, z + (z < r.cz ? 0.56 : -0.56), 0.7, 0.9, 0.04, { c: 0x2c9a5a, col: false }); } }
  else if (kind === 'tables') { for (let z = r.z0 + 3.5; z < r.z1 - 3; z += 4) for (let x = r.x0 + 3.5; x < r.x1 - 3; x += 6) { if (r.doors.some((d) => Math.hypot(d.x - x, d.z - z) < 3.6)) continue; box('wood', x, 0, z, 3.2, 0.85, 1.1, { c: 0x7a6548 }); } }
  else if (kind === 'consoles') { along((x, z, ry) => { box('metal', x, 0, z, 2.2, 1.0, 0.8, { c: 0x2b3640 }); box('props', x, 1.0, z + (ry ? -0.1 : 0.1), 1.8, 0.7, 0.08, { c: 0x2c7aa0, col: false }); }, 3.0); box('wood', r.cx, 0, r.cz, Math.min(6, W - 6), 0.9, 2.2, { c: 0x5a4a38 }); }
  else if (kind === 'engine') { for (const z of [r.z0 + 4.6, r.z1 - 4.6]) for (let x = r.x0 + 6; x < r.x1 - 5; x += 10) { box('metal', x, 0, z, 6.0, 2.4, 2.8, { c: 0x4d6a58 }); emitCyl('metal', x - 1.5, 2.4, z, 0.5, 1.4, { c: 0x2e3338, seg: 10 }); emitCyl('metal', x + 1.2, 2.4, z, 0.38, 2.4, { c: 0x2e3338, seg: 8 }); box('hazard', x, 0, z + (z < r.cz ? 1.6 : -1.6), 6.2, 0.06, 0.4, { col: false }); emitCyl('metal', x + 3.8, 0, z, 0.9, 1.7, { c: 0x6e5d3a, seg: 12 }); addCollider(x + 2.9, 0, z - 0.9, x + 4.7, 1.7, z + 0.9); } }
  else if (kind === 'med') along((x, z, ry) => { box('props', x, 0, z, 2.0, 0.6, 0.9, { c: 0xdadada }); box('props', x, 0.6, z, 1.9, 0.12, 0.8, { c: 0xe8e8e8, col: false }); }, 3.6);
  else if (kind === 'lab') { for (let x = r.x0 + 3; x < r.x1 - 2; x += 5) { if (ok(x, r.cz)) box('metal', x, 0, r.cz, 3.0, 0.95, 1.0, { c: 0xb0b4b8 }); } along((x, z) => box('props', x, 0, z, 1.0, 1.9, 0.8, { c: 0x6a7a86 }), 4.5); }
  else if (kind === 'gym') { for (let x = r.x0 + 3; x < r.x1 - 2; x += 4.2) { if (ok(x, r.z0 + 1.2)) { box('metal', x, 0, r.z0 + 1.2, 1.2, 0.5, 2.2, { c: 0x30363c }); } } }
  else if (kind === 'cell') { box('metal', r.cx, 0, r.z0 + 0.7, 2.0, 0.45, 0.9, { c: 0x58585c }); }
  else if (kind === 'crates') along((x, z) => { crate(x, z, 1.3, 0, R() * 3); if (R() < 0.5) crate(x, z, 0.9, 1.3, R() * 3); }, 3.6);
  else if (kind === 'office') { along((x, z) => box('wood', x, 0, z, 1.6, 0.8, 0.8, { c: 0x6a5642 }), 4.2); }
}
function mFurnishAll(B, R) { for (const r of B.rooms) if (r.kind) mFurnish(r, r.kind, R); }
/* troops */
function mTroop(M, x, z, arch, tag, r = 3, extra) { M.troops.push({ x, z, arch, tag: tag || 'troop', post: { x, z, r }, ...extra }); }
function mTroopsIn(M, room, n, o = {}) {
  const R = M.R; let placed = 0; for (let k = 0; k < n * 25 && placed < n; k++) {
    const x = room.x0 + 1.4 + R() * (room.x1 - room.x0 - 2.8), z = room.z0 + 1.4 + R() * (room.z1 - room.z0 - 2.8); if (!freeSpot(x, z, 0.9)) continue; if (room.doors.some((d) => Math.hypot(d.x - x, d.z - z) < 2.2)) continue;
    if (M.troops.some((t) => Math.hypot(t.x - x, t.z - z) < 2.0)) continue; const arch = o.archs ? o.archs[placed % o.archs.length] : armyPick(R, o.tier || M.tier); mTroop(M, x, z, arch, o.tag, Math.min(5, (room.x1 - room.x0) / 4, (room.z1 - room.z0) / 3), o.extra); placed++;
  } return placed;
}
function mTroopsArea(M, x0, z0, x1, z1, n, o = {}) {
  const R = M.R; let placed = 0; for (let k = 0; k < n * 40 && placed < n; k++) { const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0); if (!freeSpot(x, z, 1.0)) continue; if (M.troops.some((t) => Math.hypot(t.x - x, t.z - z) < 3.0)) continue; mTroop(M, x, z, o.archs ? o.archs[placed % o.archs.length] : armyPick(R, o.tier || M.tier), o.tag, o.r ?? 6, o.extra); placed++; } return placed;
}
/* props for the yards */
function mTank(x, z, r, h, c) { emitCyl('metal', x, 0, z, r, h, { c: c ?? 0xb8b4aa, seg: 22 }); emitCyl('metal', x, h, z, r * 0.98, 0.35, { c: 0x8a8780, seg: 22, r2: r * 0.7 }); addCollider(x - r * 0.92, 0, z - r * 0.92, x + r * 0.92, h + 0.3, z + r * 0.92); emitCyl('hazard', x, 0, z, r + 0.05, 0.5, { seg: 22, col: false }); }
function mTower(x, z, h = 8) { for (const [a, b] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) box('metal', x + a, 0, z + b, 0.3, h, 0.3, { c: 0x5a5e52 }); box('wood', x, h, z, 4.2, 0.3, 4.2, { c: 0x6a6048 }); box('plaster', x, h + 0.3, z, 4.0, 1.0, 0.25, { c: 0x7a7058, col: false }); box('metal', x, h + 2.3, z, 4.6, 0.25, 4.6, { c: 0x4a4e44 }); steps(z + 2.1, x + 2.6, 'z', -1, 1.4, 0, h + 0.3, Math.ceil((h + 0.3) / 0.45), 0.5, 'metal', 0x5a5e52); }
function mHut(x, z, w = 4, d = 3) { box('plaster', x, 0, z, w, 2.6, d, { c: 0xb8ae96 }); box('concrete', x, 2.6, z, w + 0.4, 0.2, d + 0.4, { c: 0x77736a }); }
function mBunker(x, z, ry = 0) { box('concrete', x, 0, z, 6, 1.5, 0.8, { ry, c: 0xaaa497 }); sandbags(x, z + 0.9, 6, ry, 1.1); }
function mLights(x0, z0, x1, z1, step) { for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) lamp(x, z, 0); }
function mDunes(R, half, n = 26) { for (let k = 0; k < n; k++) { const a = R() * 6.283, d = half + 14 + R() * 70, x = Math.cos(a) * d, z = Math.sin(a) * d, r = 14 + R() * 26; emitCyl('ground', x, -2, z, r, 4 + R() * 5, { c: colHex(0xd2b787), seg: 10, r2: r * 0.15, col: false }); } }
function mPlaceSpawn(M, x, y, z, yaw, chute) { M.spawn = { x, y, z, yaw, chute: !!chute }; }

/* after the nav grid exists: snap every point of interest onto walkable ground, drop what cannot be reached */
function mFinalize(M) {
  const snap = (p) => { if (navFree(p.x, p.z)) return true; const c = navNearest(p.x, p.z); if (!NAV.reach[c]) return false; const q = navPos(c, {}); if (Math.hypot(q.x - p.x, q.z - p.z) > 5.5) return false; p.x = q.x; p.z = q.z; return true; };
  M.dropped = 0; M.troops = M.troops.filter((t) => { if (!snap(t)) { M.dropped++; return false; } t.post = { x: t.x, z: t.z, r: t.post ? t.post.r : 3 }; return true; });
  M.cps = M.cps.filter((c) => snap(c)); M.veh = M.veh.filter((v) => snap(v)); snap(M.respawn); if (!M.spawn.chute) snap(M.spawn);
  for (const o of M.objs) { if (o.sites) for (const s of o.sites) if (!snap(s)) M.dropped += 1000; if (o.t === 'zone') snap(o.at); if (o.onStart) for (const w of o.onStart) w.at = w.at.filter((a) => snap(a)); if (o.onDone) for (const w of o.onDone) w.at = w.at.filter((a) => snap(a)); }
  for (const h of M.hostages) snap(h);
  return M;
}
