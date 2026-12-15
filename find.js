// Finds the print in a camera frame: compares its big shapes, at low resolution, over size, position and tilt.
// Works in small time slices so the picture never stutters; returns starting poses for the edge lock in refine.js.
import { THUMB, TW, TH } from './edges.js';
const T = Uint8Array.from(atob(THUMB), (c) => c.charCodeAt(0));

export function createFinder(aspect) {
  const GX = 11, GY = 14, P = []; // sample points on the print
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const u = (i + 0.5 + (j % 2 ? 0.18 : -0.18)) / GX, v = (j + 0.5) / GY; P.push([u - 0.5, (0.5 - v) * aspect, T[Math.min(TH - 1, (v * TH) | 0) * TW + Math.min(TW - 1, (u * TW) | 0)]]); }
  const n = P.length, SC = []; for (let s = 0.2; s < 1.6; s *= 1.16) SC.push(s);
  const TI = []; for (const y of [0, 0.3, -0.3, 0.58, -0.58]) for (const x of [0, 0.36, -0.36]) TI.push([x, y]);
  const order = []; for (const [x, y] of TI) for (const s of SC) order.push([s, x, y]); order.sort((a, b) => Math.abs(Math.log(a[0] / 0.8)) + Math.abs(a[1]) + Math.abs(a[2]) - Math.abs(Math.log(b[0] / 0.8)) - Math.abs(b[1]) - Math.abs(b[2]));
  let lw = 0, lh = 0, low = null, at = 0, top = [], sweep = 0; // sweeps rotate: plain, side light, reflections
  const ou = new Float32Array(n), ov = new Float32Array(n), tv = Float32Array.from(P, (p) => p[2]);
  // the same samples with any smooth left-right / up-down slope taken out: a lamp on one side only adds such a slope
  const unit = (a) => { const m = a.reduce((p, q) => p + q, 0) / n, z = a.map((v) => v - m), l = Math.hypot(...z); return z.map((v) => v / l); }, dot = (a, b) => a.reduce((p, v, i) => p + v * b[i], 0);
  const SX = unit(P.map((p) => p[0])), SY = (() => { const y = unit(P.map((p) => p[1])), k = dot(y, SX); return unit(y.map((v, i) => v - k * SX[i])); })(), TD = (() => { const t = unit(P.map((p) => Math.log(p[2] + 1))), a = dot(t, SX), b = dot(t, SY); return unit(t.map((v, i) => v - a * SX[i] - b * SY[i])); })();
  function shrink(g, w, h) { // box-average to about 84 px on the short side
    const k = Math.max(1, Math.round(Math.min(w, h) / 84)), W = (w / k) | 0, H = (h / k) | 0; if (W !== lw || H !== lh) { lw = W; lh = H; low = new Float32Array(W * H); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; const y0 = y * k, x0 = x * k; for (let b = 0; b < k; b++) { const r = (y0 + b) * w + x0; for (let a = 0; a < k; a++) s += g[r + a]; } low[y * W + x] = s / (k * k); }
    let a = 0, b = 0; const N = W * H; for (let i = 0; i < N; i++) { a += low[i]; b += low[i] * low[i]; } a /= N; const cap = a + 1.6 * Math.sqrt(Math.max(1, b / N - a * a)); for (let i = 0; i < N; i++) if (low[i] > cap) low[i] = cap; return k;
  }
  return {
    reset() { at = 0; top = []; sweep = 0; },
    // g: grey frame, C: camera model in its pixels. Spends about `ms`. Returns candidate poses, best first, once a sweep has produced some.
    scan(g, w, h, C, ms) {
      const k = shrink(g, w, h), fx = C.fx / k, fy = C.fy / k, cx = lw / 2, cy = lh / 2, end = performance.now() + ms; let out = null;
      while (performance.now() < end) {
        const [s, ax, ay] = order[at], d = fx / (s * Math.min(lw, lh * 0.8)), c1 = Math.cos(ax), s1 = Math.sin(ax), c2 = Math.cos(ay), s2 = Math.sin(ay); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let i = 0; i < n; i++) { const [x, y] = P[i], Y = c1 * y, Z0 = s1 * y, X = c2 * x + s2 * Z0, Z = -s2 * x + c2 * Z0 - d; const u = (-fx * X) / Z, v = (fy * Y) / Z; ou[i] = u; ov[i] = v; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
        const sk = x1 - x0 < 34 ? 2 : 1, st = Math.max(x1 - x0 < 26 ? 1.5 : 2, (x1 - x0) * 0.055), mx = Math.max(0, (x1 - x0) * 0.22), my = Math.max(0, (y1 - y0) * 0.22); let bs = -1, bx = 0, by = 0;
        for (let ty = Math.ceil(-y0 - my); ty <= lh - 1 - y1 + my; ty += st) for (let tx = Math.ceil(-x0 - mx); tx <= lw - 1 - x1 + mx; tx += st) {
          let m = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0; const in_ = x0 + tx > 0 && y0 + ty > 0 && x1 + tx < lw - 1 && y1 + ty < lh - 1, ax_ = tx + 0.5, ay_ = ty + 0.5;
          if (in_) { for (let i = 0; i < n; i += sk) { const q = low[((ov[i] + ay_) | 0) * lw + ((ou[i] + ax_) | 0)], t = tv[i]; a += q; b += t; aa += q * q; bb += t * t; ab += q * t; } m = Math.ceil(n / sk); }
          else for (let i = 0; i < n; i += sk) { const uu = ou[i] + ax_, vv = ov[i] + ay_; if (uu < 0 || vv < 0 || uu >= lw || vv >= lh) continue; const q = low[(vv | 0) * lw + (uu | 0)], t = tv[i]; m++; a += q; b += t; aa += q * q; bb += t * t; ab += q * t; }
          if (sweep % 3 === 1) { // side-light sweep (whole print in view)
            if (m * sk < n * 0.8) continue; let q0 = 0, mm = 0, qq = 0, sx = 0, sy = 0, st_ = 0, zx = 0, zy = 0, zt = 0; for (let i = 0; i < n; i++) { const uu = ou[i] + ax_, vv = ov[i] + ay_; if (!in_ && (uu < 0 || vv < 0 || uu >= lw || vv >= lh)) continue; const q = low[(vv | 0) * lw + (uu | 0)], v = Math.log(q + 1); mm++; q0 += v; qq += v * v; sx += v * SX[i]; sy += v * SY[i]; st_ += v * TD[i]; zx += SX[i]; zy += SY[i]; zt += TD[i]; }
            const mv = q0 / mm; sx -= mv * zx; sy -= mv * zy; st_ -= mv * zt;
            const left = qq - (q0 * q0) / mm - sx * sx - sy * sy; if (left < n * 2e-4) continue; const c = (st_ / Math.sqrt(left)) * (mm / n); if (c > bs) { bs = c; bx = tx; by = ty; } continue;
          }
          if (m * sk < n * 0.5) continue; let va = aa - (a * a) / m, vb = bb - (b * b) / m, cv = ab - (a * b) / m; if (va < m * 2) continue; let c = cv / Math.sqrt(va * vb), kept = m;
          if (sweep % 3 === 2 && c > 0.12 && c < 0.93) for (let pass = 0; pass < 2; pass++) { // second look without reflections: drop samples far brighter (or darker) than the print predicts
            const g = cv / vb, o = (a - g * b) / kept, sd = Math.sqrt(Math.max(1, (va - g * cv) / kept)), hi = sd * 1.15, lo = -sd * 2.2; let m2 = 0; a = b = aa = bb = ab = 0;
            for (let i = 0; i < n; i += sk) { const uu = ou[i] + ax_, vv = ov[i] + ay_; if (uu < 0 || vv < 0 || uu >= lw || vv >= lh) continue; const q = low[(vv | 0) * lw + (uu | 0)], t = tv[i], r = q - g * t - o; if (r > hi || r < lo) continue; m2++; a += q; b += t; aa += q * q; bb += t * t; ab += q * t; }
            if (m2 < m * 0.62) break; const va2 = aa - (a * a) / m2, vb2 = bb - (b * b) / m2, cv2 = ab - (a * b) / m2; if (va2 < m2 * 2 || cv2 <= 0) break; va = va2; vb = vb2; cv = cv2; kept = m2; c = cv / Math.sqrt(va * vb);
          }
          c *= (0.86 + 0.14 * ((m * sk) / n)) * (0.7 + 0.3 * (kept / m)); if (c > bs) { bs = c; bx = tx; by = ty; }
        }
        if (bs > 0.5) top.push({ c: bs, s, ax, ay, m: [c2, 0, -s2, 0, s2 * s1, c1, c2 * s1, 0, 0, 0, 1, 0, ((bx - cx) * d) / fx, (-(by - cy) * d) / fy, -d, 1] });
        at = (at + 1) % order.length;
        if (at === 0 || (top.length && top[top.length - 1].c > 0.8) || (at % 40 === 0 && top.length)) { top.sort((a, b) => b.c - a.c); out = top.slice(0, at === 0 ? 6 : 3); if (at === 0) { top = []; sweep++; } else top = top.slice(0, 6); break; }
      }
      return out;
    },
    get sweeps() { return sweep; }, get hyps() { return order.length; },
  };
}
