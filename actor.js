// Animation layer: spline tracks for the body, stepped tracks for hands and feet, shared grips, follow-through.
// Everything is a pure function of time, so any moment can be rendered on its own and the loop is exact.
import { Person, clamp, lerp, ss, rot, RAD, REST } from './rig.js';

const ease = (s) => s * s * s * (s * (s * 6 - 15) + 10);
const easeIO = (s) => s * s * (3 - 2 * s);

// everything written while clock.off is set happens that much later (lets a whole act be moved in one place)
export const clock = { off: 0 };
// auto-clamped cubic track: flows through in-between keys, rests on extremes, never overshoots by itself
export class Track {
  constructor(v) { this.k = [[-1e3, v], [0, v]]; }
  last() { return this.k[this.k.length - 1]; }
  add(t, v) { this.put(t + clock.off, v); }
  put(t, v) { const l = this.last(); if (t <= l[0] + 1e-4) { if (Math.abs(t - l[0]) < 1e-3) { l[1] = v; this.m = null; return; } throw new Error('key out of order ' + t.toFixed(2) + ' < ' + l[0].toFixed(2)); } this.k.push([t, v]); this.m = null; }
  move(t0, t1, v) { const l = this.last(); t0 += clock.off; if (t0 > l[0] + 0.02) this.put(t0, l[1]); this.put(t1 + clock.off, v); }
  bake() {
    const k = this.k, n = k.length, m = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const d0 = (k[i][1] - k[i - 1][1]) / (k[i][0] - k[i - 1][0]), d1 = (k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]);
      if (d0 * d1 <= 0) continue; const h0 = k[i][0] - k[i - 1][0], h1 = k[i + 1][0] - k[i][0]; m[i] = (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    }
    this.m = m;
  }
  at(t) {
    if (!this.m) this.bake(); const k = this.k, n = k.length; if (t >= k[n - 1][0]) return k[n - 1][1];
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const c = (lo + hi) >> 1; if (k[c][0] <= t) lo = c; else hi = c; }
    const h = k[hi][0] - k[lo][0], s = (t - k[lo][0]) / h, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * k[lo][1] + (s3 - 2 * s2 + s) * h * this.m[lo] + (-2 * s3 + 3 * s2) * k[hi][1] + (s3 - s2) * h * this.m[hi];
  }
}
// point that moves along smooth keys (shared grips between two people)
export class Path { constructor(x, y) { this.x = new Track(x); this.y = new Track(y); } to(t0, t1, x, y) { this.x.move(t0, t1, x); this.y.move(t0, t1, y); return this; } at(t) { return [this.x.at(t), this.y.at(t)]; } }

const TOE = { T: 40, O: 55, W: 60, P: 58, L: 46, K: 46, G: 58 };
export class Actor {
  constructor(id, show) {
    this.id = id; this.show = show; this.p = new Person(id); const r = this.p.rest, R = REST[id], A = this.p.footA;
    this.tr = {}; for (const c of ['px', 'py', 'lean', 'bend', 'ha', 'f']) this.tr[c] = new Track(r[c] ?? 0);
    this.rw = new Track(1); this.toe = TOE[id]; this.ah = this.p.ah;
    const L = this.p.lens; this.SH = this.ah + (L.leg[0] + L.leg[1]) * 0.985 + 12; this.reach = L.arm[0] + L.arm[1]; this.legL = L.leg[0] + L.leg[1]; this.sp = L.spine;
    this.st = { fN: [], fF: [], hN: [], hF: [] };
    this.s0 = { fN: [...R.legN[2], A.N], fF: [...R.legF[2], A.F], hN: { w: R.armN[2] }, hF: { w: R.armF[2] } };
    this.c = { fN: this.s0.fN, fF: this.s0.fF, g: 0 }; this.layer = new StepVal(0); this.over = new StepVal(0); this.ffront = new StepVal(0); this.kind = { N: new StepVal('rest'), F: new StepVal('rest') }; this.zh = { N: new StepVal(''), F: new StepVal('') }; this.ph = id.charCodeAt(0) * 1.7;
  }
  // body: move the listed channels, starting at t0, arriving at t1
  b(t0, t1, o) { for (const c in o) this.tr[c].move(t0, t1, o[c]); return this; }
  // pass-through key (no hold before it)
  k(t, o) { for (const c in o) this.tr[c].add(t, o[c]); return this; }
  loose(t0, t1) { this.rw.move(t0, t1, 0); return this; }
  // foot: ankle x, ground y (or explicit ankle y with o.y), o.a foot angle (+ toe down), o.l lift
  foot(q, t0, t1, x, g, o = {}) { const y = o.y ?? g - this.ah - (o.dy || 0); t0 += clock.off; t1 += clock.off; this.st['f' + q].push({ t0, t1, x, y, a: o.a || 0, l: o.l ?? 26, tuck: o.tuck ?? 1 }); this.c['f' + q] = [x, y, o.a || 0]; this.c.g = g; return this; }
  hand(q, t0, t1, to, o = {}) {
    t0 += clock.off; t1 += clock.off;
    for (const s of q === 'B' ? ['N', 'F'] : [q]) { const tgt = { ...to }; if (to.g && !to.o) tgt.o = s === 'N' ? [0, -3] : [3, 7]; const K = 'h' + s; this.st[K] = this.st[K].filter((m) => m.t0 < t0 - 1e-6); this.st[K].push({ t0, t1, to: tgt, arc: o.arc || 0, ax: o.ax || 0, tk: lerp(t0, t1, o.kt ?? 0.45), kd: o.kind || (to.g ? 'grip' : 'open') }); } // a new instruction cancels whatever was planned after it
    return this;
  }
  // relaxed arms
  rest(t0, t1, o = {}) { this.hand('N', t0, t1, { r: o.N || [10, 146] }, o); this.hand('F', t0 + 0.06, t1 + 0.06, { r: o.F || [4, 148] }, o); return this; }
  turn(t, f, d = 0.3) { this.tr.f.move(t - d / 2, t + d / 2, f); return this; }
  x(t) { return this.tr.px.at(t); }

  base(t) { // body channels + small living motion
    const T = this.tr, rw = this.rw.at(t), live = ss(0.9, 2.2, t) * (1 - this.show.still(t)), b = Math.sin(t * 2.05 + this.ph);
    return { px: T.px.at(t), py: T.py.at(t) + b * 0.9 * live, lean: T.lean.at(t) + b * 0.55 * live, bend: T.bend.at(t) + Math.sin(t * 2.05 + this.ph + 0.5) * 0.8 * live, ha: T.ha.at(t) - Math.sin(t * 2.05 + this.ph - 0.7) * 0.8 * live, f: T.f.at(t), rw };
  }
  headAt(t) { const s = this.base(t), p = this.p, la = s.lean * RAD, sl = lerp(p.lens.spine, p.rest.spine, s.rw), v = rot(p.headOff[0] * s.f, p.headOff[1], s.ha * RAD); return [s.px + Math.sin(la) * sl + v[0], s.py - Math.cos(la) * sl + v[1]]; }
  footAt(q, t) { // steps fold into each other, so one may start before the last has finished
    const L = this.st['f' + q]; let p = this.s0['f' + q].slice(0, 3), sw = 0;
    for (const m of L) {
      if (t <= m.t0) break; if (t >= m.t1) { p = [m.x, m.y, m.a]; sw = 0; continue; }
      const u = (t - m.t0) / (m.t1 - m.t0), s = easeIO(u), h = Math.sin(Math.PI * Math.pow(u, 0.85));
      const roll = m.tuck * (26 * Math.sin(Math.PI * clamp(u * 1.7, 0, 1)) - 13 * Math.sin(Math.PI * clamp((u - 0.5) * 2, 0, 1)));
      p = [lerp(p[0], m.x, s), lerp(p[1], m.y, s) - m.l * h, lerp(p[2], m.a, s) + roll]; sw = 1;
    }
    return [p[0], p[1], p[2], sw];
  }
  resolve(to, q, s, t) {
    if (to.w) return to.w;
    if (to.g) { const p = this.show.grips[to.g].at(t), o = to.o; return [p[0] + o[0], p[1] + o[1]]; }
    if (to.r) { const S = this.p.shoulder(s, q), b = Math.sin(t * 2.05 + this.ph - 0.9) * 1.5, sway = clamp((this.tr.px.at(t - 0.12) - this.tr.px.at(t)) * 0.5, -22, 22) * (to.s ?? 1); return [S[0] + to.r[0] * s.f + sway, S[1] + to.r[1] + b]; }
    if (to.on) { const o = this.show.cast[to.on], z = o.base(t), p = o.p, la = z.lean * RAD, k = to.k ?? 0.8; return [z.px + Math.sin(la) * p.lens.spine * k + to.o[0], z.py - Math.cos(la) * p.lens.spine * k + to.o[1]]; }
    if (to.foot) { const z = this.show.cast[to.foot[0]].footAt(to.foot[1], t); return [z[0] + to.o[0], z[1] + to.o[1]]; }
    return [0, 0];
  }
  handAt(q, s, t) { // moves fold into each other; returns x, y and how firmly the hand holds something (0..1)
    const L = this.st['h' + q], G = (o) => ((o.g || o.w || o.foot) && !o.soft ? 1 : 0); let k = 0; while (k < L.length && t >= L[k].t1) k++;
    let b0 = k ? L[k - 1].to : this.s0['h' + q], i = k; for (let j = k; j < L.length && L[j].t0 < t; j++) if (t >= L[j].t1) { b0 = L[j].to; i = j + 1; }
    let p = this.resolve(b0, q, s, t), g = G(b0), moving = 0, far = 0;
    for (; i < L.length && L[i].t0 < t; i++) { const m = L[i], u = clamp((t - m.t0) / (m.t1 - m.t0), 0, 1), e = ease(u), b = this.resolve(m.to, q, s, t), h = Math.sin(Math.PI * u); far = Math.max(far, Math.hypot(b[0] - p[0], b[1] - p[1])); p = [lerp(p[0], b[0], e) + m.ax * h, lerp(p[1], b[1], e) - m.arc * h]; g = Math.max(g * (1 - ss(0, 0.5, u)), G(m.to) * ss(0.72, 1, u)); moving = Math.max(moving, h); }
    if (moving > 0) { const S = this.p.shoulder(s, q), d = Math.hypot(p[0] - S[0], p[1] - S[1]), o = 78 * Math.exp(-((d / 58) ** 2)) * Math.min(1, moving * 1.6) * Math.min(1, far / 90); p[0] += o * (s.f >= 0 ? 1 : -1) * Math.min(1, Math.abs(s.f) * 2); p[1] += o * 0.25; } // swing round in front instead
    return [p[0], p[1], moving > 0 ? Math.min(g, 0.98) : g];
  }
  kindAt(q, t) { let b = -1e3, v = 'rest'; for (const [k, n] of this.kind[q].k) if (k <= t && k >= b) { b = k; v = n; } for (const m of this.st['h' + q]) if (m.tk <= t && m.tk >= b) { b = m.tk; v = m.kd; } return v; }
  // how far the body must lean and shift at time t so that its holding hands can reach
  assist(t) {
    const s = this.base(t), x0 = s.px, y0 = s.py, l00 = s.lean;
    // reach assist: for each holding hand, the smallest lean that brings it within reach (or closest), then whatever shift is
    // still missing. Scaled by how firmly that hand holds, so nothing ever switches on or off abruptly. Arms never stretch.
    s._N = this.handAt('N', s, t); s._F = this.handAt('F', s, t); const on = 1 - ss(0.4, 1, s.rw), l0 = s.lean;
    if (on > 0) {
      const fix = (q) => {
        const h = s['_' + q]; if (h[2] < 0.002) return [0, 0, 0]; const R = lerp(this.reach, this.p.rl['arm' + q][0] + this.p.rl['arm' + q][1], s.rw) * 0.992;
        const miss = (d) => { s.lean = l0 + d; const S = this.p.shoulder(s, q); return Math.hypot(h[0] - S[0], h[1] - S[1]) - R; }, m0 = miss(0); if (m0 <= 0) { s.lean = l0; return [0, 0, 0]; }
        const sg = miss(0.5) < m0 ? 1 : -1; let bd = 0, bv = m0, pv = m0;
        // lean while leaning still helps; once it gains little, the rest comes from shifting the body. One continuous answer.
        for (let k = 1; k <= 24; k++) { const d = sg * k * 1.5, v = miss(d), gain = pv - v; if (v <= 0 || gain < 1.5) { let lo = sg * (k - 1) * 1.5, hi = d; for (let i = 0; i < 10; i++) { const c = (lo + hi) / 2, e = 0.05 * sg; if (miss(c) <= 0 || miss(c) - miss(c + e) < 0.05) hi = c; else lo = c; } bd = (lo + hi) / 2; break; } bd = d; pv = v; }
        bv = Math.max(0, miss(bd)); const S = this.p.shoulder(s, q), dx = h[0] - S[0], dy = h[1] - S[1], d = Math.hypot(dx, dy) || 1, k = Math.min(Math.max(0, bv), 46) * h[2]; s.lean = l0; return [bd * h[2], (dx / d) * k, (dy / d) * k];
      };
      const A = fix('N'), B = fix('F'), mix = (a, b) => (a * b > 0 ? (Math.abs(a) > Math.abs(b) ? a : b) : a + b);
      s.lean = l0 + mix(A[0], B[0]) * on; s.px += mix(A[1], B[1]) * on; s.py += mix(A[2], B[2]) * on;
    }
    return [s.lean - l00, s.px - x0, s.py - y0];
  }
  state(t) {
    const s = this.base(t);
    if (s.rw < 1) { const D = [0, 0, 0]; for (const [dt, w] of [[-0.05, 0.12], [-0.025, 0.23], [0, 0.3], [0.025, 0.23], [0.05, 0.12]]) { const q = this.assist(t + dt); for (let i = 0; i < 3; i++) D[i] += q[i] * w; } s.lean += D[0]; s.px += D[1]; s.py += D[2]; } // eased over a tenth of a second
    const hn = this.handAt('N', s, t), hf = this.handAt('F', s, t); s.hN = hn; s.hF = hf;
    // feet: heel lifts off when the body travels past the leg
    for (const q of ['N', 'F']) {
      const F = this.footAt(q, t), g = Math.sign(s.f || 1), full = lerp(this.legL, this.p.rl['leg' + q][0] + this.p.rl['leg' + q][1], s.rw) * 0.997, h = this.p.hip[q], hx = s.px + lerp((q === 'N' ? 5 : -5) * s.f, h[0] * this.p.r.face, s.rw), hy = s.py + lerp(12, h[1], s.rw);
      const over = Math.hypot(F[0] - hx, F[1] - hy) - full;
      if (s.rw < 1 && over > 0) { // the body has travelled past the leg: the heel comes up and the foot rolls over the toe
        const b = this.toe * 0.62, a0 = F[2] * RAD, c0 = rot(b, this.ah, a0), px = F[0] + c0[0] * g, py = F[1] + c0[1], at = (d) => { const v = rot(b, this.ah, a0 + d * RAD); return [px - v[0] * g, py - v[1]]; }, gap = (d) => { const v = at(d); return Math.hypot(v[0] - hx, v[1] - hy) - full; };
        let bd = 0, bv = over; for (let d = 2; d <= 58; d += 2) { const v = gap(d); if (v <= 0) { let lo = d - 2, hi = d; for (let i = 0; i < 9; i++) { const c = (lo + hi) / 2; if (gap(c) > 0) lo = c; else hi = c; } bd = hi; bv = 0; break; } if (v < bv) { bv = v; bd = d; } else break; }
        if (bv > 0 && bd > 0) { let lo = bd - 2, hi = bd + 2; for (let i = 0; i < 14; i++) { const c = (hi - lo) / 3; if (gap(lo + c) < gap(hi - c)) hi -= c; else lo += c; } bd = (lo + hi) / 2; }
        const k = 1 - ss(0.9, 1, s.rw), v = at(bd * k); F[0] = v[0]; F[1] = v[1]; F[2] += bd * k;
      }
      s['f' + q] = F; const first = this.st['f' + q][0]; s['r' + q] = !first || t < (first.t0 + first.t1) / 2; s['k' + q] = this.kindAt(q, t); s['z' + q] = this.zh[q].at(t);
    }
    // follow-through: a damped spring answer to the recent motion of the head / hips
    const h0 = this.headAt(t), w = [0.26, 0.24, 0.16, 0.07, -0.02, -0.06, -0.05]; let lx = 0, ly = 0, hx = 0;
    for (let i = 0; i < w.length; i++) { const a = this.headAt(t - (i + 1) * 0.05); lx += w[i] * (a[0] - h0[0]); ly += w[i] * (a[1] - h0[1]); hx += w[i] * (this.tr.px.at(t - (i + 1) * 0.05) - s.px); }
    const lim = (v, m) => m * Math.tanh(v / m), free = 1 - s.rw; s.lag = [lim(lx * 1.1, 20) * free, lim(ly * 0.8, 13) * free]; s.hemLag = lim(hx * 0.8, 16) * free;
    s.armNover = this.over.at(t); s.armFfront = this.ffront.at(t); return s;
  }
}
export class StepVal { constructor(v) { this.k = [[-1e3, v]]; } set(t, v) { this.k.push([t + clock.off, v]); this.k.sort((a, b) => a[0] - b[0]); } at(t) { let v = this.k[0][1]; for (const q of this.k) { if (q[0] > t) break; v = q[1]; } return v; } }

// ------------------------------------------------------------------ reusable moves
// walk along a ledge to x1; feet plant, hips bob, arms counter-swing
export function walk(a, t0, t1, x1, g, o = {}) {
  const x0 = a.tr.px.last()[1], s = Math.sign(x1 - x0) || 1, n = o.n || Math.max(2, Math.round(Math.abs(x1 - x0) / 92)), d = (t1 - t0) / (n + 0.6), H = g - a.SH + (o.low || 5);
  if (Math.sign(a.tr.f.last()[1]) !== s) a.turn(t0 + 0.02, s, 0.26);
  let q = o.first || ((a.c.fN[0] - a.c.fF[0]) * s > 0 ? 'F' : 'N');
  a.b(t0, t0 + d * 0.8, { lean: s * 7 }); const ha = o.ha ?? s * 2; a.b(t0, t0 + d, { ha });
  for (let i = 0; i < n; i++) {
    const ts = t0 + i * d, te = ts + d * 1.02, u = (i + 1) / n, last = i === n - 1, xx = last ? x1 + s * 12 : x0 + (x1 - x0) * u + s * 24;
    a.foot(q, ts, te, xx, g, { l: 22 });
    const pxm = x0 + (x1 - x0) * ((i + 0.62) / (n + 0.35)), w = q === 'N' ? 1 : -1;
    a.tr.px.add(ts + d * 0.62, pxm); a.tr.py.move(i ? ts : t0, ts + d * 0.5, H - 4); a.tr.py.add(ts + d, H + 5);
    if (!o.noArms) { a.hand('N', ts, te, { r: [-w * 40 + 6, 138], s: 0 }); a.hand('F', ts, te, { r: [w * 40 + 6, 138], s: 0 }); }
    q = q === 'N' ? 'F' : 'N';
  }
  a.foot(q, t0 + n * d, t1, x1 - s * 14, g, { l: 12 }); a.tr.px.add(t1, x1); a.tr.py.add(t1, H); a.b(t1 - d * 0.7, t1 + 0.12, { lean: o.lean ?? s * 1 });
  if (!o.noArms) a.rest(t1 - d * 0.5, t1 + 0.2); a.c.g = g; return a;
}
// stand upright
export function stand(a, t0, t1, x, g, o = {}) { const f = a.tr.f.last()[1]; a.b(t0, t1, { px: x, py: g - a.SH + (o.low || 4), lean: o.lean ?? f * 1.5, bend: 0, ha: o.ha ?? 0 }); return a; }
// THE CHAIN. s = direction INTO the ledge, so puller and anchor look towards -s. Hips stay at least 180 apart.
// puller: one knee on the ground at the edge, torso up and leaning out, near arm free to reach down, far arm back to the anchor
export function reachDown(a, t0, t1, E, T, s, o = {}) {
  if (Math.sign(a.tr.f.last()[1]) !== -s) a.turn(t0 + 0.12, -s, 0.28); const d = t1 - t0;
  a.foot('F', t0, t0 + d * 0.6, E + s * 172, T, { a: 72, dy: -8, l: 14 }); a.foot('N', t0 + d * 0.15, t0 + d * 0.75, E + s * 30, T, { l: 18 });
  a.b(t0, t1, { px: E + s * 84, py: T - 134, lean: -s * (o.lean ?? 16), bend: 0, ha: -s * (o.ha ?? 26) }); return a;
}
// anchor: standing in a wide stance, leaning back against the pull
export function brace(a, t0, t1, x, T, s, o = {}) {
  if (Math.sign(a.tr.f.last()[1]) !== -s) a.turn(t0 + 0.12, -s, 0.28); const d = t1 - t0, w = o.w ?? 1;
  a.foot('F', t0, t0 + d * 0.55, x + s * 44 * w, T, { l: 16 }); a.foot('N', t0 + d * 0.3, t0 + d * 0.85, x - s * 84 * w, T, { l: 16 });
  a.b(t0, t1, { px: x, py: T - (o.h ?? a.SH - 46), lean: s * (o.lean ?? 20), bend: 0, ha: -s * 10 }); return a;
}
// pull: the puller leans right out, then drives back and up onto both feet, giving the climber the whole edge
export function haul(a, t, d, E, T, s, o = {}) {
  const B = (u0, u1, v) => a.b(t + d * u0, t + d * u1, v), K = (u, v) => a.k(t + d * u, v), sh = a.SH, R = o.ret ?? 290;
const L0 = o.out ?? 50; B(0, 0.12, { px: E + s * 84, py: T - 126, lean: -s * L0, ha: -s * 30 }); K(0.27, { px: E + s * 100, py: T - 138, lean: -s * (L0 * 0.88), ha: -s * 28 }); const deep = L0 > 40; K(0.42, { px: E + s * (deep ? 118 : 138), py: T - (deep ? 146 : 160), lean: -s * (deep ? 41 : Math.min(30, L0 * 0.75)), ha: -s * 26 });
  if (o.sitAt) return sitBack(a, t + d * 0.46, t + d * 0.8, o.sitAt, T, -s, { keep: 1 }); // drops to sitting and draws the climber in by the hand
  a.foot('F', t + d * 0.36, t + d * 0.5, E + s * (R - 4), T, { l: 22 }); K(0.54, { px: E + s * (R * 0.8), py: T - 208, lean: -s * 24, ha: -s * 22 });
  a.foot('N', t + d * 0.5, t + d * 0.65, E + s * (R - 60), T, { l: 18 }); K(0.68, { px: E + s * (R * 0.96), py: T - (sh - 28), lean: -s * 12, ha: -s * 18 });
  a.foot('F', t + d * 0.74, t + d * 0.9, E + s * (R + 22), T, { l: 12 }); K(0.88, { px: E + s * (R + 2), py: T - (sh - 12), lean: s * 4, ha: -s * 5 }); K(1.04, { px: E + s * R, py: T - (sh - 5), lean: 0, ha: 0 }); return a;
}
// the one who climbs: crouch, two steps up the wall, knee over the edge, up
export function climb(a, t, d, E, T, G, s, grip, o = {}) {
  const h = G - T, sh = a.SH, wx = E - s * (a.toe * 0.7 + a.ah * 0.45), g = a.show.grips[grip], y0 = h > 450 ? -58 : -100, B = (u0, u1, v) => a.b(t + d * u0, t + d * u1, v), K = (u, v) => a.k(t + d * u, v);
  const w1 = o.w1 ?? 0.34, w2 = o.w2 ?? 0.6, e = o.end ?? 74;
  const tall = h > 450; B(-0.1, 0.1, { px: E - s * (tall ? 46 : 70), py: G - sh + (tall ? -32 : 26), lean: s * 5, bend: 0, ha: -s * 14 });
  a.foot('N', t + d * (tall ? 0.05 : 0.14), t + d * (tall ? 0.2 : 0.28), wx, 0, { y: G - w1 * h, a: -44, l: 16, tuck: 0.3 }); K(0.27, { px: E - s * (tall ? 74 : 86), py: G - sh - (tall ? 62 : 14), lean: s * 2, ha: -s * 12 });
  a.foot('F', t + d * (tall ? 0.1 : 0.285), t + d * (tall ? 0.3 : 0.43), wx, 0, { y: G - w2 * h, a: -44, l: 16, tuck: 0.3 }); K(0.44, { px: E - s * 92, py: G - w1 * h - 168, lean: s * 8, ha: -s * 8 });
  a.foot('N', t + d * 0.5, t + d * 0.68, E + s * 40, T, { l: 74 }); K(0.6, { px: E - s * 74, py: Math.min(G - w2 * h - 138, T + 40), lean: s * 22, ha: s * 4 });
  K(0.72, { px: E - s * 34, py: T - 92, lean: s * 34, bend: -s * 6, ha: s * 12 }); a.foot('F', t + d * 0.73, t + d * 0.88, E + s * (e + 6), T, { l: 44 }); K(0.85, { px: E + s * 22, py: T - 158, lean: s * 26, bend: -s * 6, ha: s * 10 });
  if (o.low) K(1.02, { px: E + s * (e - 14), py: T - 168, lean: s * 12, bend: 0, ha: s * 4 });
  else { K(1.0, { px: E + s * (e - 14), py: T - sh + 10, lean: s * 3, bend: 0, ha: 0 }); K(1.1, { px: E + s * (e - 12), py: T - sh + 4, lean: 0, ha: 0 }); }
  // the shared grip
  const P = (u0, u1, x, y) => g.to(t + d * u0, t + d * u1, E + s * x, T + y);
  P(0, 0.1, -4, y0 + 8); P(0.1, 0.28, 2, y0 - 10); P(0.28, 0.46, 10, y0 - 34); const R = Math.max(118, (o.ret ?? 290) - 118); P(0.46, 0.6, 84, -205); P(0.6, 0.74, R + 4, -264); P(0.74, 0.9, R, -318); P(0.9, 1.02, R, -345);
  a.c.g = T; return a;
}
export const gripStart = (a, T, G) => clamp(G - T - (a.SH + a.sp - 25) - 136, -60, 4);
// big step up onto a block from its front or side
export function stepUp(a, t, d, x1, T, G, s, o = {}) {
  const x0 = a.tr.px.last()[1], sh = a.SH, K = (u, v) => a.k(t + d * u, v); if (Math.sign(a.tr.f.last()[1]) !== s) a.turn(t + 0.02, s, 0.26);
  a.b(t, t + d * 0.16, { px: x0 - s * 6, py: G - sh + 26, lean: s * 10, ha: s * 2 });
  a.foot('N', t + d * 0.12, t + d * 0.42, x1 + s * 12, T, { l: 40 }); K(0.4, { px: Math.abs(x1 - x0) < 90 ? x0 + s * 6 : lerp(x0, x1, 0.36), py: G - sh - 6, lean: s * 26, ha: s * 10 });
  K(0.62, { px: lerp(x0, x1, 0.74), py: lerp(G, T, 0.62) - sh + 18, lean: s * 32, ha: s * 12 }); a.foot('F', t + d * 0.385, t + d * 0.84, x1 + s * 26, T, { l: 30 });
  K(0.86, { px: x1 + s * 4, py: T - sh + 22, lean: s * 12, ha: s * 3 }); K(1.06, { px: x1 + s * 8, py: T - sh + 4, lean: s * 1, ha: 0 }); a.c.g = T; return a;
}

// sit on the ground, knees up, one hand behind
export function sit(a, t0, t1, x, g, f, o = {}) {
  if (Math.sign(a.tr.f.last()[1]) !== f) a.turn(t0, f, 0.26); const m = (t0 + t1) / 2;
  a.foot('F', t0, m, x + f * 62, g, { l: 12 }).foot('N', t0 + 0.12, m + 0.14, x + f * 44, g, { l: 12 });
  a.b(t0, m, { px: x - f * 4, py: g - 122, lean: f * 13, ha: f * 6 }).k(t1, { px: x, py: g - 38, lean: -f * 5, bend: 0, ha: 0 });
  a.hand('F', m - 0.1, t1 - 0.05, { w: [x - f * 46, g - 27], soft: 1 }, { kind: 'fist' }); a.hand('N', t0 + 0.1, t1, { r: [66, 44] }); a.c.g = g; return a;
}

// step up the front of a block towards someone's hand: knee high, push, the other foot follows (faces left)
export function stepFace(a, t, d, x0, x1, T, G) {
  const sh = a.SH, K = (u, v) => a.k(t + d * u, v); a.b(t - 0.12, t + d * 0.14, { px: x0 + 12, py: G - sh + 22, lean: -3, ha: -2 });
  a.foot('N', t + d * 0.1, t + d * 0.4, x0 - 42, T, { l: 46 }); K(0.4, { px: x0 + 16, py: G - sh + 2, lean: -9, ha: -6 }); a.foot('F', t + d * 0.42, t + d * 0.86, x1 + 18, T, { l: 30 });
  K(0.62, { px: x0 + 10, py: lerp(G, T, 0.6) - sh + 18, lean: -13, ha: -6 }); K(0.86, { px: x1 + 2, py: T - sh + 20, lean: -5, ha: -2 }); a.foot('N', t + d * 0.86, t + d * 1.06, x1 - 14, T, { l: 9 }); K(1.06, { px: x1, py: T - sh + 4, lean: 0, ha: 0 }); a.c.g = T; return a;
}

// the rope-pull ending: whoever was anchoring lets go, stumbles back and lands sitting, out of everyone's way
export function sitBack(a, t0, t1, x, g, f, o = {}) {
  const d = t1 - t0; a.b(t0, t0 + d * 0.5, { px: x + f * 26, py: g - 118, lean: -f * 16, ha: f * 6 }).k(t1, { px: x, py: g - 38, lean: -f * 12, ha: f * 4 }).k(t1 + 0.35, { lean: -f * 5, ha: 0 });
  a.foot('F', t0 + d * 0.05, t0 + d * 0.75, x + f * 66, g, { l: 18 }).foot('N', t0 + d * 0.35, t1 + 0.05, x + f * 48, g, { l: 24 });
  a.hand('F', t0 + d * 0.2, t1 + 0.1, { w: [x - f * 46, g - 27], soft: 1 }, { kind: 'fist' }); if (!o.keep) a.hand('N', t0 + d * 0.2, t1 + 0.3, { r: [66, 44] }, { arc: 40 }); a.c.g = g; return a;
}
