// Tracker for flat artwork. find.js spots the print by its big shapes; this file locks on to it: every camera frame, a few
// hundred known edges are searched for along their normals and the plane is solved from the distances (robust Gauss-Newton).
import { Matrix4 } from 'three';
import { createFinder } from './find.js';
import { PTS, PROF, K, STEP } from './edges.js';

const N = PTS.length, prof = Uint8Array.from(atob(PROF), (c) => c.charCodeAt(0)), MID = (K - 1) / 2, HALF = 5, TL = 2 * HALF + 1, KF = 0.5, GL = 0.45, GH = 2.1; // robust width vs search radius, accepted edge strength vs the frame's typical one
export function createTracker({ video, container, camera, aspect }) {
  const finder = createFinder(aspect);
  let cv = null, cx = null;
  let rgb = null, count = 0, gw = 0, gh = 0, gray = null, shown = null, cur = null, q = 0, tries = 0, qual0 = 0, wired = false, fresh = true, idle = 0, state; // state: what was last returned, reused until the camera delivers a new frame
  const tpl = new Float32Array(TL), line = new Float32Array(64);
  function grab() {
    const v = video; if (!v || !v.videoWidth || v.readyState < 2) return false;
    if (!cv) { cv = document.createElement('canvas'); cx = cv.getContext('2d', { willReadFrequently: true }); }
    const s = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * s), h = Math.round(v.videoHeight * s);
    if (w !== gw || h !== gh) { gw = cv.width = w; gh = cv.height = h; gray = new Uint8Array(w * h); }
    cx.drawImage(v, 0, 0, w, h); const d = (rgb = cx.getImageData(0, 0, w, h).data); count++; for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; return true;
  }
  const px = (x, y) => { x -= 0.5; y -= 0.5; const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, k = iy * gw + ix; return (gray[k] * (1 - fx) + gray[k + 1] * fx) * (1 - fy) + (gray[k + gw] * (1 - fx) + gray[k + gw + 1] * fx) * fy; };
  // camera model in grab pixels: the page shows the video "cover"-cropped and centred, the 3D camera covers the container
  function model() { const el = container, W = el.clientWidth, H = el.clientHeight, k = Math.max(W / gw, H / gh), e = camera.projectionMatrix.elements; return { fx: (e[0] * W) / 2 / k, fy: (e[5] * H) / 2 / k, cx: gw / 2, cy: gh / 2 }; }
  let dark = false; const gains = new Float32Array(N), rows = new Float64Array(N * 12); // up to 9 jacobian columns, residual, weight
  // one search + solve. m: column-major 4x4. returns { m, inl, seen, rms }
  // wide searches solve a rigid pose (6 unknowns); the last ones solve the whole plane mapping (9, damped), so any lens fits
  function step(m, C, R) {
    const free = R < 7, Q = free ? 9 : 6;
    let seen = 0, n = 0;
    for (let i = 0; i < N; i += R > 10 ? 2 : 1) {
      const [x, y, nx, ny] = PTS[i], X = m[0] * x + m[4] * y + m[12], Y = m[1] * x + m[5] * y + m[13], Z = m[2] * x + m[6] * y + m[14]; if (Z > -1e-6) continue;
      const u = C.cx - (C.fx * X) / Z, v = C.cy + (C.fy * Y) / Z, e = 0.01, X2 = m[0] * (x + nx * e) + m[4] * (y + ny * e) + m[12], Y2 = m[1] * (x + nx * e) + m[5] * (y + ny * e) + m[13], Z2 = m[2] * (x + nx * e) + m[6] * (y + ny * e) + m[14];
      // search along the projected edge normal: take the edge tangent, project it, and turn it 90 degrees
      const X3 = m[0] * (x - ny * e) + m[4] * (y + nx * e) + m[12], Y3 = m[1] * (x - ny * e) + m[5] * (y + nx * e) + m[13], Z3 = m[2] * (x - ny * e) + m[6] * (y + nx * e) + m[14];
      let tu = C.cx - (C.fx * X3) / Z3 - u, tv = C.cy + (C.fy * Y3) / Z3 - v; const tl = Math.hypot(tu, tv); if (tl < 1e-6) continue; tu /= tl; tv /= tl;
      const nu0 = C.cx - (C.fx * X2) / Z2 - u, nv0 = C.cy + (C.fy * Y2) / Z2 - v; let a = -tv, b = tu, along = a * nu0 + b * nv0; if (along < 0) { a = -a; b = -b; along = -along; }
      const ppu = along / e; if (ppu < 60) continue;                                   // pixels per painting width, across the edge
      const M = R + HALF + 1; if (u - M < 1 || v - M < 1 || u + M > gw - 3 || v + M > gh - 3) continue; seen++;
      const st = 1 / ppu / STEP;
      // keep the compared strip inside the print: what lies beyond its border is wall, not paint
      const room = (sx, sy) => Math.min(sx > 1e-3 ? (0.496 - x) / sx : sx < -1e-3 ? (-0.496 - x) / sx : 9, sy > 1e-3 ? (aspect / 2 - 0.004 - y) / sy : sy < -1e-3 ? (0.004 - aspect / 2 - y) / sy : 9) * ppu;
      const ka = HALF - Math.min(HALF, Math.floor(room(-nx, -ny) - 1)), kb = HALF + Math.min(HALF, Math.floor(room(nx, ny) - 1)), kn = kb - ka + 1; if (kn < 7 || ka > HALF - 1 || kb < HALF + 1) continue;
      let tm = 0; for (let k = ka; k <= kb; k++) { let s = MID + (k - HALF) * st; s = s < 0 ? 0 : s > K - 1.001 ? K - 1.001 : s; const i0 = s | 0, f = s - i0, o = i * K + i0; tm += tpl[k] = prof[o] * (1 - f) + prof[o + 1] * f; }
      tm /= kn; let tt = 0; for (let k = ka; k <= kb; k++) { tpl[k] -= tm; tt += tpl[k] * tpl[k]; } if (tt < 25) continue; const L = 2 * (R + HALF) + 1; for (let k = 0; k < L; k++) line[k] = px(u + a * (k - R - HALF), v + b * (k - R - HALF));
      if (dark && u - M > 4 && v - M > 4 && u + M < gw - 6 && v + M < gh - 6) for (const q of [-2.6, -1.3, 1.3, 2.6]) for (let k = 0; k < L; k++) line[k] += px(u + a * (k - R - HALF) + tu * q, v + b * (k - R - HALF) + tv * q);
      let best = -1, bi = 0, bg = 0, pl = 0, pr = 0, prev = -1, wantNext = false;
      for (let o = 0; o <= 2 * R; o++) { let lm = 0; for (let k = ka; k <= kb; k++) lm += line[o + k]; lm /= kn; let ll = 0, lt = 0; for (let k = ka; k <= kb; k++) { const d = line[o + k] - lm; ll += d * d; lt += d * tpl[k]; } const c = ll > 3 ? lt / Math.sqrt(ll * tt) : 0, sc = c - 0.006 * Math.abs(o - R); if (wantNext) { pr = c; wantNext = false; } if (sc > best) { best = sc; bi = o; bg = lt / tt; pl = prev; wantNext = true; pr = c; } prev = c; }
      const peak = best + 0.006 * Math.abs(bi - R); if (peak < 0.8 || bg <= 0 || bi === 0 || bi === 2 * R) continue; const den = pl - 2 * peak + pr, sub = den < -1e-4 ? Math.max(-0.5, Math.min(0.5, (0.5 * (pl - pr)) / den)) : 0, d = bi - R + sub;
      // d(u,v)/d(pose): small rotation w about the camera and translation t (scaled by depth)
      const iz = 1 / Z, ux = -C.fx * iz, uz = C.fx * X * iz * iz, vy = C.fy * iz, vz = -C.fy * Y * iz * iz, gX = a * ux, gY = b * vy, gZ = a * uz + b * vz, D = -m[14], r = n * 12;
      if (free) { rows[r] = gX * D * x; rows[r + 1] = gY * D * x; rows[r + 2] = gZ * D * x; rows[r + 3] = gX * D * y; rows[r + 4] = gY * D * y; rows[r + 5] = gZ * D * y; rows[r + 6] = gX * D; rows[r + 7] = gY * D; rows[r + 8] = gZ * D; }
      else { rows[r] = gZ * Y - gY * Z; rows[r + 1] = gX * Z - gZ * X; rows[r + 2] = gY * X - gX * Y; rows[r + 3] = gX * D; rows[r + 4] = gY * D; rows[r + 5] = gZ * D; }
      rows[r + 9] = d; rows[r + 10] = peak * peak; gains[n] = bg; n++;
    }
    if (n < 20) return { m, inl: 0, seen, rms: 99 };
    const gm = gains.slice(0, n).sort()[n >> 1]; for (let i = 0; i < n; i++) if (gains[i] < gm * GL || gains[i] > gm * GH) rows[i * 12 + 10] = 0; // not this edge
    let dx = new Array(Q).fill(0), scale = Math.max(2.5, R), floor = Math.max(1.5, R * KF), inl = 0, rms = 0; const w1 = Q + 1, lam = free ? 3e-4 : 1e-5;
    for (let it = 0; it < 4; it++) {
      const A = new Float64Array(Q * w1); inl = 0; rms = 0;
      for (let i = 0; i < n; i++) { const r = i * 12; let e = rows[r + 9]; for (let k = 0; k < Q; k++) e -= rows[r + k] * dx[k]; const z = e / scale; if (Math.abs(z) >= 1 || !rows[r + 10]) continue; const w = rows[r + 10] * (1 - z * z) * (1 - z * z); if (Math.abs(e) < 1.6) inl++; rms += w * e * e; for (let p = 0; p < Q; p++) { const wr = w * rows[r + p]; for (let s = p; s < Q; s++) A[p * w1 + s] += wr * rows[r + s]; A[p * w1 + Q] += wr * rows[r + 9]; } }
      let tr = 0; for (let p = 0; p < Q; p++) tr += A[p * w1 + p]; tr = (tr / Q) * lam + 1e-6;
      for (let p = 0; p < Q; p++) { for (let s = 0; s < p; s++) A[p * w1 + s] = A[s * w1 + p]; A[p * w1 + p] += tr; }
      for (let p = 0; p < Q; p++) { let b = p; for (let s = p + 1; s < Q; s++) if (Math.abs(A[s * w1 + p]) > Math.abs(A[b * w1 + p])) b = s; if (b !== p) for (let k = 0; k < w1; k++) { const t = A[p * w1 + k]; A[p * w1 + k] = A[b * w1 + k]; A[b * w1 + k] = t; } const v = A[p * w1 + p] || 1e-9; for (let s = 0; s < Q; s++) if (s !== p) { const f = A[s * w1 + p] / v; if (f) for (let k = p; k < w1; k++) A[s * w1 + k] -= f * A[p * w1 + k]; } }
      dx = dx.map((_, p) => A[p * w1 + Q] / (A[p * w1 + p] || 1e-9)); scale = Math.max(floor, scale * 0.65);
    }
    if (free) { const D = -m[14], o = m.slice(); if (!(Math.hypot(...dx) < 0.6)) return { m, inl: 0, seen, rms: 99 }; for (let k = 0; k < 3; k++) { o[k] += dx[k] * D; o[4 + k] += dx[3 + k] * D; o[12 + k] += dx[6 + k] * D; } const cx = o[1] * o[6] - o[2] * o[5], cy = o[2] * o[4] - o[0] * o[6], cz = o[0] * o[5] - o[1] * o[4], cl = Math.hypot(cx, cy, cz) || 1, sc = Math.hypot(o[0], o[1], o[2]); o[8] = (cx / cl) * sc; o[9] = (cy / cl) * sc; o[10] = (cz / cl) * sc; return { m: o, inl, seen, rms: Math.sqrt(rms / Math.max(1, inl)) }; }
    const ang = Math.hypot(dx[0], dx[1], dx[2]); if (!(ang < 0.5)) return { m, inl: 0, seen, rms: 99 };
    const s = ang > 1e-9 ? Math.sin(ang) / ang : 1, c = ang > 1e-9 ? (1 - Math.cos(ang)) / (ang * ang) : 0.5, [wx, wy, wz] = dx, D = -m[14];
    const R3 = [1 - c * (wy * wy + wz * wz), c * wx * wy - s * wz, c * wx * wz + s * wy, c * wx * wy + s * wz, 1 - c * (wx * wx + wz * wz), c * wy * wz - s * wx, c * wx * wz - s * wy, c * wy * wz + s * wx, 1 - c * (wx * wx + wy * wy)];
    const o = m.slice(); for (let k = 0; k < 4; k++) { const i = k * 4, X = m[i], Y = m[i + 1], Z = m[i + 2]; o[i] = R3[0] * X + R3[1] * Y + R3[2] * Z; o[i + 1] = R3[3] * X + R3[4] * Y + R3[5] * Z; o[i + 2] = R3[6] * X + R3[7] * Y + R3[8] * Z; }
    o[12] += dx[3] * D; o[13] += dx[4] * D; o[14] += dx[5] * D; return { m: o, inl, seen, rms: Math.sqrt(rms / Math.max(1, inl)) };
  }
  function light() { let a = 0, b = 0, n = 0; for (let i = 0; i < gray.length; i += 97) { a += gray[i]; b += gray[i] * gray[i]; n++; } a /= n; dark = a < 75 || Math.sqrt(b / n - a * a) < 24; }
  const solve = (m, C, Rs) => { let r = { m, inl: 0, seen: 1 }, i = 0; for (const R of Rs) { r = step(r.m, C, R); if (!r.inl || (++i === 4 && r.inl / r.seen < 0.12)) break; } return r; };
  const corners = (m, C) => [[-0.5, aspect / 2], [0.5, aspect / 2], [0.5, -aspect / 2], [-0.5, -aspect / 2]].map(([x, y]) => { const Z = m[2] * x + m[6] * y + m[14]; return [C.cx - (C.fx * (m[0] * x + m[4] * y + m[12])) / Z, C.cy + (C.fy * (m[1] * x + m[5] * y + m[13])) / Z]; });
  const gap = (a, b, C) => { const p = corners(a, C), r = corners(b, C); let e = 0; for (let i = 0; i < 4; i++) e = Math.max(e, Math.hypot(p[i][0] - r[i][0], p[i][1] - r[i][1])); return e; };
  const good = (r) => r.inl >= 26 && r.inl / r.seen > 0.5;
  const qual = (x) => (x && x.inl ? x.inl / x.seen : 0);
  const TILT = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2]]; let hyp = 0;
  function hypo(m, i) { // tilt the picture about its own centre, plus a small shift every other round
    const [ax, ay] = TILT[i % TILT.length], o = m.slice(), c1 = Math.cos(ax), s1 = Math.sin(ax), c2 = Math.cos(ay), s2 = Math.sin(ay);
    for (const k of [0, 4, 8]) { const X = m[k], Y = m[k + 1], Z = m[k + 2], y = c1 * Y - s1 * Z, z = s1 * Y + c1 * Z; o[k] = c2 * X + s2 * z; o[k + 1] = y; o[k + 2] = -s2 * X + c2 * z; }
    const r = (i / TILT.length) | 0; if (r % 3) { const w = Math.hypot(m[0], m[1], m[2]) * 0.04, a = r * 2.4; o[12] += Math.cos(a) * w; o[13] += Math.sin(a) * w; } return o;
  }
  // a first lock must be unmistakable: many edges seen, most of them where they should be
  const accept = (r) => r.inl >= 45 && r.inl / r.seen > 0.55;
  const out = new Matrix4();
  const FIND = [26, 18, 12, 9, 7, 6, 5, 4, 3]; let misses = 0, queue = [], lastT = 0;
  const follow = () => { if (!shown) shown = cur.slice(); else { const C = model(), g = gap(shown, cur, C), k = Math.min(1, 0.3 + g * 0.4); shown = shown.map((v, i) => v + (cur[i] - v) * k); } }; // calm when still, immediate when moving
  return {
    get quality() { return q; },
    // the camera frame behind the current pose (for match.js)
    get frame() { return cur && !misses ? { rgb, gray, gw, gh, m: cur, C: model(), n: count } : null; }, get raw() { return { gray, gw, gh }; },
    coarse: null, // set by the MindAR backup: a rough pose (16 numbers) or null
    useFinder: true,
    _test(g, w, h) { gray = g; gw = w; gh = h; light(); return { solve, qual, hypo, corners, TILT, accept, FIND }; },
    // call once per rendered frame: returns the matrix to show, or null while the print is out of view
    update() {
      const v = video; if (v && v.requestVideoFrameCallback) { if (!wired) { wired = true; const cb = () => { fresh = true; v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb); } if (!fresh && state && idle++ < 6) return state; fresh = false; idle = 0; }
      return (state = this.run());
    },
    run() {
      if (!grab()) return null; light(); const C = model(); tries++;
      if (cur) {
        let r = solve(cur, C, misses ? [24, 14, 9, 6, 4, 3] : qual0 > 0.85 ? [12, 6, 3] : [12, 8, 5, 4, 3]); const Q = qual(r); qual0 = Q;
        if (Q < 0.8 || (Q < 0.92 && tries % 4 === 0)) { const x = solve(hypo(cur, hyp++), C, [22, 14, 10, 8, 6, 5, 4, 3]); if (qual(x) > Q + 0.015) r = x; } // weak lock: try a shifted or tilted start, keep the better one
        if (good(r)) { cur = r.m; q = qual(r); misses = 0; follow(); return out.fromArray(shown); }
        if (++misses < 9) return out.fromArray(shown);             // a blurred moment: hold still and keep looking
        cur = shown = null; q = qual0 = 0; misses = 0; finder.reset(); queue = []; return null;
      }
      if (this.coarse) { const r = solve(Array.from(this.coarse), C, FIND); if (accept(r)) return this.lock(r); }
      if (this.useFinder) {
        if (!queue.length) queue = finder.scan(gray, gw, gh, C, 9) || [];
        for (let i = 0; i < 2 && queue.length; i++) { const r = solve(queue.shift().m, C, FIND); if (accept(r)) return this.lock(r); }
      }
      return null;
    },
    lock(r) { cur = r.m; shown = null; q = qual0 = qual(r); misses = 0; queue = []; finder.reset(); follow(); return out.fromArray(shown); },
  };
}
