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
