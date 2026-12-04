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
