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
