// Synthesised soundtrack, locked to the picture: 16 bars at 96 bpm = 40 s, the exact length of the loop.
// Marimba, soft bass, shaker and a warm pad that grow as people get higher, plus small accents for every pull, step and clap.
const BEAT = 0.625, LOOP = 40;
const N = (m) => 440 * Math.pow(2, (m - 69) / 12);

function score(events) {
  const s = [], add = (t, k, f, v, x) => s.push({ t: ((t % LOOP) + LOOP) % LOOP, k, f, v, x });
  // [bass, chord tones] per bar
  const D = [38, [62, 66, 69, 74, 76]], Bm = [35, [62, 66, 71, 74, 78]], G = [31, [62, 67, 71, 74, 79]], A = [33, [61, 64, 69, 73, 76]], Dl = [30, [62, 66, 69, 74, 78]], Em = [28, [59, 64, 67, 71, 76]];
  const bars = [D, D, Bm, G, Dl, G, Bm, A, G, A, Bm, G, A, D, G, A];
  const pat = [0, 2, 3, 1, 4, 2, 3, 1];
  bars.forEach(([b, c], i) => {
    const t0 = i * 4 * BEAT, lvl = Math.min(1, 0.3 + i * 0.056) * (i === 15 ? 0.55 : 1), dense = i < 1 ? 2 : 1;
    for (let q = 0; q < 8; q += dense) { if (i === 15 && q > 5) continue; const sw = q % 2 ? 0.03 : 0; add(t0 + q * BEAT * 0.5 + sw, 'mar', N(c[pat[(q + i) % 8]]), lvl * (q % 4 === 0 ? 0.95 : 0.62)); }
    if (i > 4) for (const q of [1, 3, 5, 7]) add(t0 + q * BEAT * 0.5 + 0.03, 'mar', N(c[(q + 1) % 5] + 12), lvl * 0.3);
    add(t0, 'bass', N(b + 12), 0.7 * lvl + 0.15, 1.1); if (i > 1) add(t0 + 2.5 * BEAT, 'bass', N(b + 12), 0.5 * lvl, 0.55); if (i > 5) add(t0 + 3.5 * BEAT, 'bass', N(b + 19), 0.4 * lvl, 0.4);
    if (i > 2 && i < 15) for (let q = 0; q < 8; q++) add(t0 + q * BEAT * 0.5 + (q % 2 ? 0.03 : 0), 'shk', 0, (q % 2 ? 0.75 : 0.4) * lvl);
    if (i > 5 && i < 15) for (const q of [0, 2]) add(t0 + q * BEAT, 'kick', 0, 0.55 * lvl);
    for (const m of c.slice(0, 3)) add(t0, 'pad', N(m - (i % 2 ? 0 : 12)), 0.25 + 0.6 * lvl, 4 * BEAT);
  });
  // melody at the summit: hands go up at 33.5
  [[25.0, 74], [25.31, 76], [25.63, 78], [25.94, 81], [26.25, 86], [26.88, 83], [27.5, 79], [27.81, 81], [28.13, 83], [28.75, 86], [29.38, 88]].forEach(([t0, m], i) => { const t = t0 + 7.5; add(t, 'mar', N(m), 0.95); add(t, 'bell', N(m + 12), i === 4 ? 0.6 : 0.24); });
  for (const [t, n, p] of events) {
    if (n === 'effort') add(t, 'whoosh', 420, 0.34 * p, 0.55); else if (n === 'step') add(t, 'knock', 190, 0.5 * p); else if (n === 'land') { add(t, 'knock', 120, 0.8 * p); add(t, 'bell', N(74), 0.12); }
    else if (n === 'clap') add(t, 'clap', 0, 0.75 * p); else if (n === 'lift') { [62, 66, 69, 74, 78, 81].forEach((m, i) => add(t + i * 0.045, 'mar', N(m), 0.8)); add(t, 'whoosh', 800, 0.5, 0.9); }
    else if (n === 'note') add(t, 'bell', N([74, 78, 81, 86][p] || 74), 0.45); else if (n === 'rise') add(t, 'whoosh', 600, 0.75, 3.2); else if (n === 'home') add(t, 'bell', N(86), 0.4);
  }
  return s.sort((a, b) => a.t - b.t);
}

export function createAudio(events = []) {
  const AC = window.AudioContext || window.webkitAudioContext, none = () => {};
  if (!AC) return { unlock: none, setActive: none, tick: none, reset: none, toggle: () => false, tap: none };
  let ac = null, master, dry, wet, noise, muted = false, active = false, head = null; const S = score(events);
  function boot() {
    ac = new AC(); master = ac.createGain(); master.gain.value = 0; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; master.connect(comp); comp.connect(ac.destination);
    dry = ac.createGain(); dry.connect(master); wet = ac.createGain(); wet.gain.value = 0.3;
    const len = ac.sampleRate * 1.6, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.35; d[i] = lp * Math.pow(1 - i / len, 2.6); } }
    const cv = ac.createConvolver(); cv.buffer = ir; wet.connect(cv); cv.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const out = (g, w = 1) => { g.connect(dry); if (w) { const s = ac.createGain(); s.gain.value = w; g.connect(s); s.connect(wet); } };
  const osc = (type, f, t, dur, g) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(g); o.start(t); o.stop(t + dur); return o; };
  const env = (t, v, a, d) => { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; };
  const nz = (t, dur, type, f, q, g) => { const n = ac.createBufferSource(); n.buffer = noise; n.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; n.connect(b); b.connect(g); n.start(t, Math.random() * 0.8); n.stop(t + dur); return b; };
  const play = {
    mar(t, f, v) { const a = env(t, 0.2 * v, 0.004, 0.85), b = env(t, 0.07 * v, 0.002, 0.16), c = env(t, 0.03 * v, 0.001, 0.045); osc('sine', f, t, 0.95, a); osc('sine', f * 3.93, t, 0.25, b); osc('sine', f * 9.2, t, 0.08, c); out(a); out(b, 0.5); out(c, 0); },
    bell(t, f, v) { const a = env(t, 0.1 * v, 0.006, 1.8), b = env(t, 0.04 * v, 0.004, 0.9); osc('sine', f, t, 2, a); osc('sine', f * 2.76, t, 1, b); out(a, 1.6); out(b, 1.6); },
    bass(t, f, v, d) { const g = env(t, 0.26 * v, 0.02, d), l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 420; osc('triangle', f, t, d + 0.1, l); l.connect(g); out(g, 0.2); },
    pad(t, f, v, d) { const g = ac.createGain(), l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 700 + 900 * v; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.022 * v, t + d * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + d * 1.2); osc('sawtooth', f * 1.002, t, d * 1.25, l); osc('sawtooth', f * 0.998, t, d * 1.25, l); l.connect(g); out(g, 1.2); },
    shk(t, f, v) { const g = env(t, 0.035 * v, 0.008, 0.06); nz(t, 0.1, 'highpass', 6500, 0.5, g); out(g, 0.3); },
    kick(t, f, v) { const g = env(t, 0.34 * v, 0.004, 0.2), o = osc('sine', 120, t, 0.26, g); o.frequency.exponentialRampToValueAtTime(52, t + 0.12); out(g, 0.1); },
    knock(t, f, v) { const g = env(t, 0.26 * v, 0.002, 0.11), o = osc('sine', f * 1.7, t, 0.16, g); o.frequency.exponentialRampToValueAtTime(f, t + 0.04); out(g, 0.6); const n = env(t, 0.05 * v, 0.001, 0.03); nz(t, 0.05, 'bandpass', 1400, 1, n); out(n, 0.4); },
    clap(t, f, v) { for (const d of [0, 0.011, 0.023]) { const g = env(t + d, 0.2 * v, 0.001, d > 0.02 ? 0.11 : 0.015); nz(t + d, 0.16, 'bandpass', 1700, 1.1, g); out(g, 0.9); } },
    whoosh(t, f, v, d) { const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * v, t + d * 0.55); g.gain.linearRampToValueAtTime(0.0001, t + d); const b = nz(t, d + 0.05, 'bandpass', f, 0.9, g); b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * 3.2, t + d * 0.7); b.frequency.exponentialRampToValueAtTime(f * 1.4, t + d); out(g, 0.8); },
  };
  const level = () => { if (!ac) return; const n = ac.currentTime; master.gain.cancelScheduledValues(n); master.gain.setTargetAtTime(active && !muted ? 0.95 : 0, n, active ? 0.12 : 0.18); };
  return {
    unlock() { if (!ac) boot(); if (ac.state !== 'running') ac.resume(); head = null; level(); },
    setActive(on) { if (active === on) return; active = on; head = null; level(); },
    reset() { head = null; },
    toggle() { if (!ac || ac.state !== 'running') { this.unlock(); muted = false; } else muted = !muted; level(); return !muted; },
    // call every frame with the show clock; notes are placed slightly ahead so timing never depends on the frame rate
    tick(t) {
      if (!ac || ac.state !== 'running' || !active) return; const A = 0.16;
      if (head === null) head = t; let span = ((t + A - head) % LOOP + LOOP) % LOOP; if (span > 1) { head = t; span = A; }
      for (const n of S) { const d = ((n.t - head) % LOOP + LOOP) % LOOP; if (d < span) { const at = ac.currentTime + Math.max(0.005, ((n.t - t) % LOOP + LOOP) % LOOP > LOOP / 2 ? 0.005 : ((n.t - t) % LOOP + LOOP) % LOOP); play[n.k](at, n.f, n.v, n.x); } }
      head = (head + span) % LOOP;
    },
    tap() { if (ac && ac.state === 'running' && !muted) { const t = ac.currentTime + 0.01; [74, 78, 81].forEach((m, i) => play.mar(t + i * 0.06, N(m + 12), 0.6)); } },
    // offline render for the preview film
    async render(sec) { const O = window.OfflineAudioContext, real = AC; void real; const off = new O(2, Math.ceil(44100 * sec), 44100); const keep = [ac, master, dry, wet, noise]; const Orig = boot; void Orig; ac = off; master = ac.createGain(); master.gain.value = 0.95; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; master.connect(comp); comp.connect(ac.destination); dry = ac.createGain(); dry.connect(master); wet = ac.createGain(); wet.gain.value = 0.3; const len = 44100 * 1.6, ir = ac.createBuffer(2, len, 44100); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.35; d[i] = lp * Math.pow(1 - i / len, 2.6); } } const cv = ac.createConvolver(); cv.buffer = ir; wet.connect(cv); cv.connect(master); noise = ac.createBuffer(1, 44100, 44100); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; for (const n of S) if (n.t < sec) play[n.k](n.t + 0.004, n.f, n.v, n.x); const buf = await off.startRendering(); [ac, master, dry, wet, noise] = keep; return buf; },
  };
}
