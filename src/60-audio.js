/* ================================= AUDIO ================================== */
class Snd {
  constructor() { this.ctx = null; this.vol = 0.9; this.n = {}; this.ambient = null; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); } catch { return; }
    const x = this.ctx; this.master = x.createGain(); this.master.gain.value = this.vol; this.comp = x.createDynamicsCompressor(); this.master.connect(this.comp); this.comp.connect(x.destination);
    this.sfx = x.createGain(); this.sfx.connect(this.master); this.rev = x.createConvolver(); this.rev.buffer = this._ir(1.4, 2.6); this.revG = x.createGain(); this.revG.gain.value = 0.35; this.rev.connect(this.revG); this.revG.connect(this.master);
    for (const k of ['white', 'brown']) { const b = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (k === 'white') d[i] = w; else { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } } this.n[k] = b; }
    this._buildAmbient();
  }
  setVolume(v) { this.vol = Number.isFinite(v) ? v : 0.9; if (this.master) this.master.gain.value = this.vol; }
  _ir(sec, decay) { const x = this.ctx, n = x.sampleRate * sec, b = x.createBuffer(2, n, x.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
  _buildAmbient() {
    const x = this.ctx, s = x.createBufferSource(); s.buffer = this.n.brown; s.loop = true; const f = x.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 340; f.Q.value = 0.4; const g = x.createGain(); g.gain.value = 0.14; s.connect(f); f.connect(g); g.connect(this.master); s.start();
    const lf = x.createOscillator(); lf.frequency.value = 0.07; const lg = x.createGain(); lg.gain.value = 180; lf.connect(lg); lg.connect(f.frequency); lf.start();
    const o = x.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 43; const og = x.createGain(); og.gain.value = 0.015; const of = x.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 160; o.connect(of); of.connect(og); og.connect(this.master); o.start(); this.hum = og;
  }
  /* distance + pan relative to the listener (camera) */
  _spatial(p) {
    if (!p || !G.camera || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return { g: 1, pan: 0, lp: 20000, d: 0 }; const c = G.camera.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, Number.isFinite(p.y) ? p.y - c.y : 0, dz); const yaw = G.player && Number.isFinite(G.player.yaw) ? G.player.yaw : 0;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), pan = d > 0.5 ? clamp((dx * rx + dz * rz) / d, -1, 1) : 0, fin = (v, f) => (Number.isFinite(v) ? v : f); return { g: fin(1 / (1 + d * d * 0.0016), 1), pan: fin(pan, 0), lp: fin(clamp(16000 - d * 120, 1800, 16000), 16000), d: fin(d, 0) };
  }
  _out(node, o) {
    const x = this.ctx, sp = this._spatial(o.pos); if (sp.g < 0.01) return; const g = x.createGain(); g.gain.value = Number.isFinite((o.gain ?? 1) * sp.g) ? (o.gain ?? 1) * sp.g : 0; let last = node;
    if (o.pos) { const lp = x.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = sp.lp; last.connect(lp); last = lp; if (x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = sp.pan; last.connect(p); last = p; } }
    last.connect(g); g.connect(this.sfx); if (o.wet) { const w = x.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(this.rev); }
  }
  _burst({ type = 'white', freq = 1000, q = 1, filt = 'bandpass', dur = 0.1, peak = 0.3, a = 0.002, pos = null, wet = 0.15, freqEnd = null }) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime, s = x.createBufferSource(); s.buffer = this.n[type]; s.loop = true; const f = x.createBiquadFilter(); f.type = filt; freq = Number.isFinite(freq) && freq > 1 ? freq : 1000; f.frequency.setValueAtTime(freq, t); if (Number.isFinite(freqEnd) && freqEnd > 1) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur); f.Q.value = q;
    const g = x.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Number.isFinite(peak) ? peak : 0.1, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); this._out(g, { pos, wet }); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  _tone({ f0 = 440, f1 = null, type = 'sine', dur = 0.15, peak = 0.2, a = 0.004, pos = null, wet = 0.1 }) {
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime, o = x.createOscillator(); o.type = type; f0 = Number.isFinite(f0) && f0 > 1 ? f0 : 440; o.frequency.setValueAtTime(f0, t); if (Number.isFinite(f1) && f1 > 1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); const g = x.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Number.isFinite(peak) ? peak : 0.1, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); this._out(g, { pos, wet }); o.start(t); o.stop(t + dur + 0.05);
  }
  shot(kind, pos, own = false) {
    const k = { pistol: [2200, 0.13, 0.35], magnum: [900, 0.3, 0.7], smg: [2600, 0.1, 0.3], ar: [1500, 0.17, 0.5], shotgun: [700, 0.3, 0.8], sniper: [600, 0.5, 0.9] }[kind] || [1500, 0.15, 0.4], v = own ? 1 : 0.8;
    this._burst({ type: 'white', freq: k[0], q: 0.6, dur: k[1], peak: k[2] * v, a: 0.001, pos, wet: 0.3, freqEnd: k[0] * 0.3 }); this._burst({ type: 'brown', freq: 220, filt: 'lowpass', dur: k[1] * 1.6, peak: k[2] * 0.9 * v, a: 0.001, pos, wet: 0.35 }); this._tone({ f0: 160, f1: 45, type: 'sine', dur: k[1] * 1.2, peak: k[2] * 0.7 * v, pos });
    if (kind === 'sniper' || kind === 'shotgun' || kind === 'magnum') this._burst({ type: 'white', freq: 3200, q: 0.4, dur: 0.9, peak: 0.12, a: 0.03, pos, wet: 0.7, freqEnd: 600 });
  }
  dry() { this._burst({ type: 'white', freq: 3400, q: 6, dur: 0.03, peak: 0.18, wet: 0.05 }); }
  mag(stage = 'out') { this._burst({ type: 'white', freq: stage === 'out' ? 1400 : 2400, q: 4, dur: 0.06, peak: 0.22, wet: 0.05 }); this._tone({ f0: stage === 'out' ? 300 : 520, f1: 200, type: 'square', dur: 0.05, peak: 0.05 }); }
  bolt() { this._burst({ type: 'white', freq: 1900, q: 3, dur: 0.08, peak: 0.2 }); this._tone({ f0: 240, f1: 380, type: 'square', dur: 0.06, peak: 0.04 }); }
  step(power = 1, pos = null) { this._burst({ type: 'brown', freq: 300 + Math.random() * 120, filt: 'lowpass', dur: 0.09, peak: 0.16 * power, pos, wet: 0.08 }); this._burst({ type: 'white', freq: 2200, q: 1, dur: 0.03, peak: 0.04 * power, pos }); }
  land() { this._burst({ type: 'brown', freq: 220, filt: 'lowpass', dur: 0.2, peak: 0.35 }); }
  jump() { this._burst({ type: 'white', freq: 700, q: 0.6, dur: 0.15, peak: 0.05 }); }
  slide() { this._burst({ type: 'white', freq: 900, q: 0.7, dur: 0.7, peak: 0.08, a: 0.1 }); }
  whiz(pos) { this._tone({ f0: 3400, f1: 1300, type: 'sine', dur: 0.14, peak: 0.07, pos, a: 0.002 }); }
  hitTick(kill = false, head = false) { this._tone({ f0: kill ? 480 : head ? 2000 : 1500, f1: kill ? 230 : 1100, type: 'triangle', dur: kill ? 0.22 : 0.06, peak: kill ? 0.2 : 0.14 }); if (kill) this._tone({ f0: 960, f1: 480, type: 'sine', dur: 0.2, peak: 0.08, a: 0.04 }); }
  flesh(pos) { this._burst({ type: 'brown', freq: 380, filt: 'lowpass', dur: 0.12, peak: 0.28, pos, wet: 0.2 }); }
  hurt() { this._burst({ type: 'brown', freq: 220, filt: 'lowpass', dur: 0.3, peak: 0.5 }); this._tone({ f0: 160, f1: 70, type: 'sawtooth', dur: 0.25, peak: 0.12 }); }
  pickup() { this._tone({ f0: 660, f1: 990, dur: 0.12, peak: 0.12 }); this._tone({ f0: 990, f1: 1480, dur: 0.14, peak: 0.1, a: 0.06 }); }
  heal() { this._tone({ f0: 440, f1: 880, dur: 0.5, peak: 0.1, wet: 0.5 }); }
  explosion(pos) { this._burst({ type: 'brown', freq: 260, filt: 'lowpass', dur: 1.6, peak: 0.95, a: 0.003, pos, wet: 0.7 }); this._burst({ type: 'white', freq: 2400, q: 0.5, dur: 0.5, peak: 0.4, pos, wet: 0.6, freqEnd: 300 }); this._tone({ f0: 90, f1: 28, dur: 1.2, peak: 0.7, pos }); }
  pin() { this._tone({ f0: 1800, f1: 1200, type: 'triangle', dur: 0.06, peak: 0.1 }); }
  ui(k = 'tap') { this._tone({ f0: k === 'back' ? 380 : k === 'go' ? 440 : 620, f1: k === 'back' ? 300 : k === 'go' ? 880 : 760, type: k === 'go' ? 'square' : 'sine', dur: k === 'go' ? 0.22 : 0.06, peak: k === 'go' ? 0.06 : 0.05, wet: 0.05 }); }
  streak() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone({ f0: f, type: 'triangle', dur: 0.22, peak: 0.1, wet: 0.3 }), i * 90)); }
  alert() { this._tone({ f0: 880, type: 'square', dur: 0.1, peak: 0.05 }); setTimeout(() => this._tone({ f0: 660, type: 'square', dur: 0.1, peak: 0.05 }), 120); }
  shipFlyby(pos) { this._burst({ type: 'brown', freq: 90, filt: 'lowpass', dur: 4, peak: 0.25, a: 1.2, pos, wet: 0.3 }); }
  heart(s = 0.5) { this._tone({ f0: 62, f1: 42, dur: 0.16, peak: 0.3 * s + 0.05 }); setTimeout(() => this._tone({ f0: 56, f1: 38, dur: 0.18, peak: 0.2 * s + 0.04 }), 170); }
  update() { if (this.hum && G.state) this.hum.gain.value = G.state === 'play' ? 0.012 : 0.02; }
}
