// Makes the overlay look as if this camera had filmed it. The camera always sees the still print, so at the tracked pose every
// patch of the print can be compared with the artwork: that gives the room light (per colour, varying smoothly across the
// print), the softness of the picture and its grain. Patches that do not fit (lamp reflections, a hand in the way) are ignored.
import { PTS, PROF, K, STEP } from './edges.js';
const GX = 28, GY = 34, SUB = 4, NB = 6, NO = 3, NP = NB + NO, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const basis = (x, y) => [1, x, y, x * x, x * y, y * y];
const identity = () => [0, 1, 2].map(() => [1, 0, 0, 0, 0, 0, 0, 0, 0]);

export function createMatcher(image, aspect) {
  const c = document.createElement('canvas'), W = (c.width = GX * SUB), H = (c.height = GY * SUB), x2 = c.getContext('2d', { willReadFrequently: true }); x2.imageSmoothingQuality = 'high';
  const half = document.createElement('canvas'); half.width = W * 3; half.height = H * 3; const hx = half.getContext('2d'); hx.imageSmoothingQuality = 'high'; hx.drawImage(image, 0, 0, W * 3, H * 3); x2.drawImage(half, 0, 0, W, H);
  const d = x2.getImageData(0, 0, W, H).data, cells = [];
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
    const m = [0, 0, 0], s = [0, 0, 0]; for (let b = 0; b < SUB; b++) for (let a = 0; a < SUB; a++) { const k = ((j * SUB + b) * W + i * SUB + a) * 4; for (let q = 0; q < 3; q++) { m[q] += d[k + q]; s[q] += d[k + q] ** 2; } }
    const n = SUB * SUB, v = Math.max(...m.map((t, q) => s[q] / n - (t / n) ** 2)); if (v > 500) continue; // patches with a strong edge depend on perfect alignment
    const u = (i + 0.5) / GX, w = (j + 0.5) / GY, rim = i === 0 || j === 0 || i === GX - 1 || j === GY - 1; cells.push({ x: u - 0.5, y: (0.5 - w) * aspect, art: m.map((t) => t / n / 255), b: basis(2 * u - 1, 1 - 2 * w), w: (1 / (1 + v / 60)) * (rim ? 1.6 : 1), flat: v < 6 });
  }
  // how soft the artwork's own edges are, in painting widths (used to tell lens blur from soft paint)
  const prof = Uint8Array.from(atob(PROF), (t) => t.charCodeAt(0)), strong = PTS.map((p, i) => [p, i]).sort((a, b) => b[0][4] - a[0][4]).slice(0, 110), soft = (g, n, st) => { let e = 0; const D = g(n - 1) - g(0); for (let i = 1; i < n; i++) e += (g(i) - g(i - 1)) ** 2; return (D * D * st) / (3.545 * Math.max(e, 1e-6)); };
  const own = strong.map(([, i]) => soft((k) => prof[i * K + 10 + k], K - 20, STEP));
  let P = identity(), have = false, sigma = 0.7, grain = 0.01;
  const med = (a) => (a.length ? a.sort((p, q) => p - q)[a.length >> 1] : 0);
  function solve(rows, ch, w) { // ridge regression: camera = art x gain(x, y) + veil(x, y)
    const A = Array.from({ length: NP }, () => new Float64Array(NP + 1)), r = new Float64Array(NP); let sw = 0;
    for (let i = 0; i < rows.length; i++) { const R = rows[i], a = R.c.art[ch], b = R.c.b, q = w[i]; if (!q) continue; sw += q; for (let k = 0; k < NB; k++) r[k] = a * b[k]; for (let k = 0; k < NO; k++) r[NB + k] = b[k]; for (let p = 0; p < NP; p++) { for (let s = 0; s < NP; s++) A[p][s] += q * r[p] * r[s]; A[p][NP] += q * r[p] * R.cam[ch]; } }
    const lam = [2e-4, 4e-4, 4e-4, 1.2e-3, 1.2e-3, 1.2e-3, 1e-3, 3e-3, 3e-3]; for (let p = 0; p < NP; p++) A[p][p] += lam[p] * sw; A[0][NP] += lam[0] * sw * P[ch][0];
    for (let p = 0; p < NP; p++) { let b = p; for (let s = p + 1; s < NP; s++) if (Math.abs(A[s][p]) > Math.abs(A[b][p])) b = s; [A[p], A[b]] = [A[b], A[p]]; const v = A[p][p] || 1e-9; for (let s = 0; s < NP; s++) if (s !== p) { const f = A[s][p] / v; for (let k = p; k <= NP; k++) A[s][k] -= f * A[p][k]; } }
    return A.map((R, p) => R[NP] / (R[p] || 1e-9));
  }
  const value = (p, c, ch) => { let g = 0, o = 0; for (let k = 0; k < NB; k++) g += p[k] * c.b[k]; for (let k = 0; k < NO; k++) o += p[NB + k] * c.b[k]; return c.art[ch] * g + o; };
  return {
    reset() { have = false; }, get params() { return P; }, get sigma() { return sigma; }, get grain() { return grain; },
    // rgb: camera pixels (RGBA), m: pose, C: camera model
    update(rgb, gray, gw, gh, m, C) {
      const at = (x, y) => { const Z = m[2] * x + m[6] * y + m[14]; return [C.cx - (C.fx * (m[0] * x + m[4] * y + m[12])) / Z, C.cy + (C.fy * (m[1] * x + m[5] * y + m[13])) / Z]; };
      const rows = [], noise = [], dx = 0.27 / GX, dy = (0.27 / GY) * aspect;
      for (const c of cells) {
        const cam = [0, 0, 0]; let n = 0, hot = false; for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) { const [u, v] = at(c.x + a * dx, c.y + b * dy), X = Math.floor(u), Y = Math.floor(v); if (X < 1 || Y < 1 || X >= gw - 1 || Y >= gh - 1) continue; const k = (Y * gw + X) * 4; cam[0] += rgb[k]; cam[1] += rgb[k + 1]; cam[2] += rgb[k + 2]; n++; if (rgb[k] > 251 && rgb[k + 1] > 251 && rgb[k + 2] > 251) hot = true; if (c.flat && a === 0 && b === 0) { const j = Y * gw + X; noise.push(Math.abs(gray[j] * 4 - gray[j - 1] - gray[j + 1] - gray[j - gw] - gray[j + gw])); } }
        if (n === 9 && !hot) rows.push({ c, cam: cam.map((t) => t / n / 255) });
      }
      if (rows.length < 90) return false;
      const w = rows.map((r) => r.c.w); let Q = null;
      for (let it = 0; it < 4; it++) { Q = [0, 1, 2].map((ch) => solve(rows, ch, w)); if (it === 3) break; const e = rows.map((r) => Math.max(...[0, 1, 2].map((ch) => Math.abs(r.cam[ch] - value(Q[ch], r.c, ch))))), s = Math.max(0.012, med(e.slice()) * 1.8) * (it ? 2.2 : 3); for (let i = 0; i < w.length; i++) { const z = e[i] / s; w[i] = z < 1 ? rows[i].c.w * (1 - z * z) ** 2 : 0; } }
      for (const p of Q) { p[0] = clamp(p[0], 0.08, 2.2); for (let k = 1; k < NB; k++) p[k] = clamp(p[k], -0.7, 0.7); p[NB] = clamp(p[NB], -0.3, 0.4); for (let k = NB + 1; k < NP; k++) p[k] = clamp(p[k], -0.2, 0.2); if (p.some((v) => !Number.isFinite(v))) return false; }
      let far = 0; for (const c of cells) if (c.flat) far = Math.max(far, Math.abs(value(Q[1], c, 1) - value(P[1], c, 1))); const k = have ? clamp(0.12 + far * 3, 0.12, 0.55) : 1; P = P.map((p, ch) => p.map((v, i) => v + (Q[ch][i] - v) * k)); // calm in steady light, quick when a lamp goes on or the exposure jumps
      // softness: energy of the step across strong edges, minus what the paint itself has
      const S = []; strong.forEach(([p], n) => { const [x, y, nx, ny] = p, [u, v] = at(x, y), [u2, v2] = at(x + nx * 0.004, y + ny * 0.004), l = Math.hypot(u2 - u, v2 - v), a = (u2 - u) / l, b = (v2 - v) / l, ppu = l / 0.004, R = Math.min(9, Math.round(ppu * STEP * 10)); if (R < 3 || u < R + 2 || v < R + 2 || u > gw - R - 3 || v > gh - R - 3) return;
        const g = (i) => { const X = u + a * (i / 2 - R) - 0.5, Y = v + b * (i / 2 - R) - 0.5, ix = X | 0, iy = Y | 0, fx = X - ix, fy = Y - iy, j = iy * gw + ix; return (gray[j] * (1 - fx) + gray[j + 1] * fx) * (1 - fy) + (gray[j + gw] * (1 - fx) + gray[j + gw + 1] * fx) * fy; }; if (Math.abs(g(4 * R) - g(0)) < 14) return; const s = soft(g, 4 * R + 1, 0.5); S.push(s * s - (own[n] * ppu) ** 2); });
      const s1 = Math.sqrt(clamp(med(S) - 0.12, 0.04, 6)), g1 = clamp(med(noise) / 4.47 / 0.6745 / 255, 0, 0.035), kk = have ? 0.06 : 1; sigma += (s1 - sigma) * kk; grain += (g1 - grain) * kk; have = true; return true;
    },
  };
}
