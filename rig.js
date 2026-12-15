// Vector puppet rig. Every body part is a smooth tube around a two-bone chain, or a rigid outline on a bone.
// At rest each part uses the outline traced from the mural; as a person starts to move ("loosen") the outline
// melts into a clean canonical profile that holds up in any pose. All coordinates are art units (1280 x 1574).
import { REST, PARTS, COL } from './data.js';
import { ShapeUtils, Vector2 } from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RAD = Math.PI / 180;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ------------------------------------------------------------------ triangle sink
export class Sink {
  constructor(maxTris = 30000) { this.pos = new Float32Array(maxTris * 6); this.col = new Uint8Array(maxTris * 12); this.n = 0; this.max = maxTris * 3; this.a = 255; }
  reset() { this.n = 0; this.a = 255; }
  v(x, y, c) { const i = this.n++; this.pos[i * 2] = x; this.pos[i * 2 + 1] = y; const k = i * 4; this.col[k] = c[0]; this.col[k + 1] = c[1]; this.col[k + 2] = c[2]; this.col[k + 3] = this.a; }
  tri(ax, ay, bx, by, cx, cy, c) { if (this.n + 3 > this.max) return; this.v(ax, ay, c); this.v(bx, by, c); this.v(cx, cy, c); }
  disc(x, y, r, c, n = 18) { if (r < 0.3) return; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28319, b = ((i + 1) / n) * 6.28319; this.tri(x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(b) * r, y + Math.sin(b) * r, c); } }
  poly(q, idx, c) { for (const [i, j, k] of idx) this.tri(q[i][0], q[i][1], q[j][0], q[j][1], q[k][0], q[k][1], c); }
}
const earcut = (q) => ShapeUtils.triangulateShape(q.map((p) => new Vector2(p[0], p[1])), []);

// ------------------------------------------------------------------ chains
const SM = 0.3;
// point and left normal at parameter v (0..1 first bone, 1..2 second bone, extends past both ends)
export function chain(J, v, o) {
  const [a, b, c] = J, w = ss(1 - SM, 1 + SM, v);
  const x1 = a[0] + (b[0] - a[0]) * v, y1 = a[1] + (b[1] - a[1]) * v, x2 = b[0] + (c[0] - b[0]) * (v - 1), y2 = b[1] + (c[1] - b[1]) * (v - 1);
  const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
  let dx = ((1 - w) * (b[0] - a[0])) / l1 + (w * (c[0] - b[0])) / l2, dy = ((1 - w) * (b[1] - a[1])) / l1 + (w * (c[1] - b[1])) / l2;
  const l = Math.hypot(dx, dy) || 1e-6; dx /= l; dy /= l;
  o[0] = x1 + (x2 - x1) * w; o[1] = y1 + (y2 - y1) * w; o[2] = -dy; o[3] = dx; return o;
}
const T4 = [0, 0, 0, 0];
// sample positions, denser where the joint bends
const SC = new Map();
function samples(v0, v1, n) { const k = v0 + '|' + v1 + '|' + n; let V = SC.get(k); if (!V) { V = []; for (let i = 0; i <= n; i++) V.push(v0 + ((v1 - v0) * i) / n); if (v0 < 0.9 && v1 > 1.1 && n > 12) for (let i = 0; i <= 16; i++) V.push(0.69 + (i / 16) * 0.62); V = [...new Set(V)].filter((v) => v >= v0 && v <= v1).sort((a, b) => a - b); SC.set(k, V); } return V; }
// express a rest outline in chain coordinates (v along, d across)
function bind(q, J) {
  return q.map(([x, y]) => {
    let best = null, pv = null, pr = 0;
    for (let i = 0; i <= 400; i++) {
      const v = -1.2 + (i / 400) * 4.4; chain(J, v, T4);
      const tx = T4[3], ty = -T4[2], r = (x - T4[0]) * tx + (y - T4[1]) * ty;
      if (pv !== null && pr * r <= 0) {
        let lo = pv, hi = v, rl = pr;
        for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; chain(J, m, T4); const rm = (x - T4[0]) * T4[3] + (y - T4[1]) * -T4[2]; if (rl * rm <= 0) hi = m; else { lo = m; rl = rm; } }
        const m = (lo + hi) / 2; chain(J, m, T4); const d = (x - T4[0]) * T4[2] + (y - T4[1]) * T4[3];
        if (best === null || Math.abs(d) < Math.abs(best[1])) best = [m, d];
      }
      pv = v; pr = r;
    }
    return best || [0, 0];
  });
}
// piecewise-cubic profile: rows [v, front, back]
function prof(rows, v, k) {
  const n = rows.length; if (v <= rows[0][0]) return rows[0][k]; if (v >= rows[n - 1][0]) return rows[n - 1][k];
  let i = 0; while (rows[i + 1][0] < v) i++;
  const p1 = rows[i], p2 = rows[i + 1], p0 = rows[Math.max(0, i - 1)], p3 = rows[Math.min(n - 1, i + 2)], h = p2[0] - p1[0], t = (v - p1[0]) / h;
  const m1 = i ? ((p2[k] - p0[k]) / (p2[0] - p0[0])) * h : p2[k] - p1[k], m2 = i + 2 < n ? ((p3[k] - p1[k]) / (p3[0] - p1[0])) * h : p2[k] - p1[k];
  const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2;
}

// ------------------------------------------------------------------ looks
const bareLeg = [[-0.1, 22, 24], [0.4, 18.5, 19.5], [0.8, 16, 17], [1.0, 16, 16.5], [1.25, 13.5, 18], [1.5, 11, 15], [1.8, 8, 9], [2.05, 7.5, 8.5]];
const slim = [[-0.1, 33, 36], [0.25, 31, 33], [0.6, 26, 27], [1.0, 22, 22], [1.4, 19.5, 21], [1.9, 18, 18.5]];
const flare = [[-0.1, 33, 36], [0.3, 31, 32], [0.7, 26, 27], [1.0, 24, 24], [1.4, 24.5, 25], [1.9, 27, 27]];
const bareArm = [[-0.1, 13, 13], [0.4, 12.5, 12.5], [0.85, 10.5, 11], [1.1, 10.5, 11], [1.4, 9.5, 10], [2.05, 6.8, 6.8]];
const L_ = {
  T: { skin: COL['T.legN'], hair: COL['T.hair'], top: COL['T.torso'], low: COL['T.skirt'], shoe: COL['T.shoeN'], lining: COL['T.lining'],
    torso: [[-0.14, 35, 33], [0.3, 32, 31], [0.8, 34, 31], [1.3, 36, 31], [1.65, 30, 29], [1.88, 19, 21], [2.0, 12, 14]], leg: bareLeg, arm: bareArm, sleeve: 0.52, skirt: { v: 0.52, w0: 31, r: 23, flare: 5 }, ah: 21 },
  O: { skin: COL['O.armN'], hair: COL['O.hair'], top: '#c0612f', low: COL['O.legF'], shoe: COL['O.footF'],
    torso: [[-0.2, 37, 36], [0.3, 35, 34], [0.8, 36, 33], [1.3, 38, 33], [1.65, 32, 30], [1.88, 20, 22], [2.0, 13, 15]], leg: slim, hem: 1.88, arm: bareArm, sleeve: 0.5, ah: 28, bare: true },
  W: { skin: COL['W.ankleN'], hair: COL['W.hair'], top: COL['W.torso'], low: COL['W.legN'], shoe: COL['W.shoeN'], lining: COL['W.lining'],
    torso: [[0.0, 30, 31], [0.3, 30, 30], [0.8, 32, 29], [1.3, 34, 30], [1.65, 29, 28], [1.88, 18, 20], [2.0, 12, 14]], leg: flare, hem: 1.88, arm: bareArm, sleeve: 1.0, ah: 38, tuck: true },
  P: { skin: COL['P.face'], hair: COL['P.hair'], top: COL['P.torso'], low: COL['P.legN'], shoe: COL['P.footF'],
    torso: [[-0.18, 35, 35], [0.3, 33, 33], [0.8, 35, 32], [1.3, 38, 32], [1.65, 32, 30], [1.88, 20, 21], [2.0, 13, 15]], leg: slim, hem: 1.9, arm: bareArm, sleeve: 1.96, ah: 27, bare: true },
  L: { skin: COL['L.legN'], face: COL['L.face'], hair: COL['L.hair'], top: COL['L.torso'], low: COL['L.skirt'], shoe: COL['L.shoeN'],
    torso: [[0.08, 31, 31], [0.4, 30, 29], [0.9, 34, 31], [1.4, 36, 32], [1.7, 30, 29], [1.88, 17, 18], [2.06, 14, 14]], leg: bareLeg, arm: bareArm, sleeve: 0.45, skirt: { v: 0.92, w0: 32, r: 19, flare: 7 }, ah: 23, tuck: true },
  K: { skin: COL['K.hands'], hair: COL['K.hair'], top: COL['K.torso'], low: COL['K.legN'], shoe: COL['K.shoeN'],
    torso: [[-0.14, 35, 34], [0.3, 34, 33], [0.8, 36, 33], [1.3, 38, 33], [1.65, 32, 31], [1.88, 20, 22], [2.0, 13, 15]], leg: slim, hem: 1.95, arm: bareArm, sleeve: 1.97, ah: 31 },
  G: { skin: COL['G.face'], hair: COL['G.hair'], top: COL['G.torso'], low: COL['G.legN'], shoe: COL['G.shoeN'],
    torso: [[-0.14, 32, 31], [0.3, 30, 29], [0.8, 32, 28], [1.3, 34, 29], [1.65, 28, 27], [1.88, 17, 19], [2.0, 11, 13]], leg: [[-0.1, 31, 34], [0.3, 29, 31], [0.6, 25, 26], [1.0, 23, 22], [1.4, 22, 22], [1.9, 23, 22.5]], hem: 1.88, arm: bareArm, sleeve: 0.46, ah: 21 },
};
const shortSleeve = [[-0.12, 20, 20], [0.2, 18.5, 18.5], [0.6, 16.5, 16.5]];
const longSleeve = [[-0.12, 20, 20], [0.4, 18, 18], [0.9, 15.5, 16], [1.1, 15.5, 16], [1.5, 13, 13.5], [2, 9.5, 10]];
const elbowSleeve = [[-0.12, 19, 19], [0.4, 18, 18], [0.8, 16, 16.5], [1.02, 15, 15.5]];

// fine painted lines: [chain, colour, width, points]; they fade as the pose changes, except 'keep'
const LINES = {
  O: [['armN', '#a5683f', 1.7, [[767, 309], [777, 323], [790, 342], [801, 356]]], ['spine', '#a04a22', 2.2, [[819, 383], [838, 390], [860, 399], [885, 408]]], ['spine', '#a04a22', 1.8, [[857, 398], [866, 406], [874, 417]]], ['armN', '#a04a22', 1.8, [[836, 339], [828, 349], [818, 366]]]],
  P: [['armN', '#6d4480', 2.6, [[300, 942], [302, 924], [309, 908], [321, 898], [334, 896], [346, 902], [354, 915], [355, 928], [351, 936]]], ['legN', '#5d433b', 1.6, [[246, 1015], [268, 1010], [294, 1003]]]],
  K: [['armN', '#c49c85', 1.3, [[690, 1327], [704, 1331], [716, 1335]]], ['armN', '#c49c85', 1.3, [[706, 1346], [718, 1349], [728, 1354]]]],
  W: [['armN', '#e79a72', 1.6, [[489, 781], [494, 788], [498, 795]]]],
  L: [['armN', '#7e3a2b', 1.2, [[112, 1291], [126, 1295], [140, 1297]]]], T: [], G: [],
};

// generic hands, along +x from the wrist, thumb towards -y
const smoothPoly = (q, n = 4) => { const o = [], N = q.length; for (let i = 0; i < N; i++) { const p0 = q[(i + N - 1) % N], p1 = q[i], p2 = q[(i + 1) % N], p3 = q[(i + 2) % N]; for (let k = 0; k < n; k++) { const t = k / n; o.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t * t * t))); } } return o; };
const HANDS = {
  open: smoothPoly([[-5, -6.5], [4, -8], [9, -13], [15, -17], [19, -15], [17, -9], [24, -8], [32, -6], [38, -2], [36, 2], [27, 5], [15, 8], [4, 8], [-5, 6.5]]),
  flat: smoothPoly([[-5, -6.5], [6, -8], [18, -8], [30, -6], [38, -2], [37, 2], [27, 5], [14, 7], [4, 7.5], [-5, 6.5]]),
  grip: smoothPoly([[-5, -6.8], [6, -9.5], [15, -11], [22, -8], [24, -1], [21, 7], [13, 10], [4, 9], [-5, 6.8]]),
  fist: smoothPoly([[-5, -6.8], [5, -10], [14, -11.5], [22, -8], [23.5, 0], [21, 8], [13, 11], [4, 9.5], [-5, 6.8]]),
};
const HIDX = Object.fromEntries(Object.entries(HANDS).map(([k, q]) => [k, earcut(q)]));

// ------------------------------------------------------------------ person
const rot = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const FOOT = { // which traced outlines make each foot, and the foot angle they were painted at (deg, + = toe down)
  T: { N: [['T.shoeN', 'shoe'], ['T.footN', 'skin']], F: [['T.shoeF', 'shoe'], ['T.footF', 'skin']], a: { N: 0, F: 0 }, use: 'N' },
  O: { N: [['O.footN', 'shoe']], F: [['O.footF', 'shoe']], a: { N: -38, F: 0 }, use: 'F' },
  W: { N: [['W.ankleN', 'skin'], ['W.shoeN', 'shoe']], F: [['W.ankleF', 'skin'], ['W.shoeF', 'shoe']], a: { N: 0, F: 22 }, use: 'N' },
  P: { N: [['P.footN', 'shoe']], F: [['P.footF', 'shoe']], a: { N: 122, F: 57 }, use: 'F' },
  L: { N: [['L.shoeN', 'shoe'], ['L.footN', 'skin']], F: [['L.shoeF', 'shoe'], ['L.footF', 'skin']], a: { N: 0, F: 0 }, use: 'F' },
  K: { N: [['K.shoeN', 'shoe']], F: [['K.shoeF', 'shoe']], a: { N: 0, F: 0 }, use: 'F' },
  G: { N: [['G.ankle', 'skin'], ['G.shoeN', 'shoe']], F: [['G.shoeN', 'shoe']], a: { N: 0, F: 60 }, use: 'N' },
};
const RHAND = { T: { F: 'T.handF' }, O: { N: 'O.handN' }, W: { N: 'W.handN' }, P: { N: 'P.handN', F: 'P.handF' }, L: { N: 'L.hands' }, K: { N: 'K.hands' }, G: { N: 'G.handN' } };

// convex hull of a few circles: how cloth hangs over hips and knees
function drape(cs) {
  const P = []; for (const [x, y, r] of cs) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28319; P.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (Q) => { const H = []; for (const p of Q) { while (H.length > 1 && cr(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); return H; }; return [...half(P), ...half(P.reverse())];
}
export class Person {
  constructor(id) {
    const r = REST[id], k = L_[id]; this.id = id; this.r = r; this.k = k;
    this.c = { skin: hex(k.skin), face: hex(k.face || COL[id + '.face']), hair: hex(k.hair), top: hex(k.top), low: hex(k.low), shoe: hex(k.shoe), lining: k.lining && hex(k.lining) };
    this.handCol = hex(id === 'K' ? COL['K.hands'] : id === 'L' ? COL['L.hands'] : id === 'O' ? COL['O.handN'] : id === 'T' ? COL['T.armN'] : COL[id + '.handN'] && id !== 'P' ? COL[id + '.handN'] : COL['P.face']);
    const f = r.face, dx = r.neck[0] - r.pelvis[0], dy = r.neck[1] - r.pelvis[1];
    this.rest = { px: r.pelvis[0], py: r.pelvis[1], lean: Math.atan2(dx, -dy) / RAD, bend: 0, ha: r.head.ang, f, spine: Math.hypot(dx, dy) };
    this.lens = r.lens; this.ah = k.ah;
    // local offsets of limb roots, at rest
    const la = this.rest.lean * RAD;
    this.hip = {}; this.sho = {}; this.rl = {}; this.rb = {};
    for (const s of ['N', 'F']) {
      const l = r['leg' + s], a = r['arm' + s];
      this.hip[s] = [(l[0][0] - r.pelvis[0]) * f, l[0][1] - r.pelvis[1]];
      const q = rot(a[0][0] - r.neck[0], a[0][1] - r.neck[1], -la); this.sho[s] = [q[0] * f, q[1]];
      for (const [n, J] of [['leg' + s, l], ['arm' + s, a]]) {
        this.rl[n] = [Math.hypot(J[1][0] - J[0][0], J[1][1] - J[0][1]), Math.hypot(J[2][0] - J[1][0], J[2][1] - J[1][1])];
        const ux = J[2][0] - J[0][0], uy = J[2][1] - J[0][1], ul = Math.hypot(ux, uy); this.rb[n] = ((J[1][0] - J[0][0]) * -uy + (J[1][1] - J[0][1]) * ux) / ul; // signed knee/elbow offset
      }
    }
    const hc = rot(r.head.c[0] - r.neck[0], r.head.c[1] - r.neck[1], -r.head.ang * RAD); this.headOff = [hc[0] * f, hc[1]];
    const headLocal = (n) => PARTS[n].map(([x, y]) => { const q = rot(x - r.head.c[0], y - r.head.c[1], -r.head.ang * RAD); return [q[0] * f, q[1]]; });
    this.face = headLocal(id + '.face'); this.hairP = headLocal(id + '.hair'); this.faceI = earcut(this.face); this.hairI = earcut(this.hairP);
    const spineJ = [r.pelvis, [(r.pelvis[0] + r.neck[0]) / 2, (r.pelvis[1] + r.neck[1]) / 2], r.neck];
    const J = { spine: spineJ, armN: r.armN, armF: r.armF, legN: r.legN, legF: r.legF };
    const pose0 = { J }; if (k.skirt) J.skirt = this.skirtChain(J, pose0);
    this.b = {};
    const b = (n, ch) => { const p = PARTS[n]; if (p) { const q = bind(p, J[ch]); this.b[n] = { q, ch, idx: earcut(p) }; } };
    b(id + '.torso', 'spine'); for (const s of ['N', 'F']) { b(id + '.sleeve' + s, 'arm' + s); b(id + '.arm' + s, 'arm' + s); b(id + '.leg' + s, 'leg' + s); }
    if (k.skirt) b(id + '.skirt', 'skirt'); if (PARTS[id + '.lining']) b(id + '.lining', id === 'W' ? 'legN' : 'skirt');
    // rigid hands / feet
    this.rh = {}; for (const s of ['N', 'F']) { const n = RHAND[id][s]; if (!n) continue; const a = r['arm' + s], w = a[2], an = Math.atan2(w[1] - a[1][1], w[0] - a[1][0]); this.rh[s] = { q: PARTS[n].map(([x, y]) => rot(x - w[0], y - w[1], -an)), idx: earcut(PARTS[n]), c: hex(COL[n]) }; }
    const F = FOOT[id]; this.rf = {}; this.footA = F.a;
    for (const s of ['N', 'F']) { const w = r['leg' + s][2]; this.rf[s] = F[s].map(([n, c]) => ({ q: PARTS[n].map(([x, y]) => rot((x - w[0]) * f, y - w[1], -F.a[s] * RAD)), idx: earcut(PARTS[n]), c: hex(COL[n]), k: c })); }
    this.cf = this.rf[F.use]; this.ah = Math.max(...this.cf.flatMap((q) => q.q.map((v) => v[1]))) - 1.2; // ankle height above the sole
    this.lines = LINES[id].map(([ch, c, w, q]) => ({ ch, c: hex(c), w, q: bind(q, J[ch]) }));
  }
  skirtChain(J, P) {
    const k = this.k.skirt, a = [0, 0, 0, 0], b = [0, 0, 0, 0]; chain(J.legN, k.v, a); chain(J.legF, k.v, b);
    const pv = J.spine[0], nk = J.spine[2], l = Math.hypot(nk[0] - pv[0], nk[1] - pv[1]), top = [pv[0] + ((nk[0] - pv[0]) / l) * 14, pv[1] + ((nk[1] - pv[1]) / l) * 14];
    const hx = (a[0] + b[0]) / 2 + (P.hemLag || 0), hy = (a[1] + b[1]) / 2; P.hemHalf = Math.min(62, Math.hypot(a[0] - b[0], a[1] - b[1]) / 2 + k.r + k.flare);
    return [top, [(top[0] + hx) / 2 + ((J.legN[0][0] + J.legF[0][0]) / 2 - (top[0] + hx) / 2) * 0.5, (top[1] + hy) / 2], [hx, hy]];
  }
  // s: {px,py,lean,bend,ha,f,rw, hN,hF:[x,y], fN,fF:[x,y,a], lag:[..]} -> joints
  solve(s) {
    const r = this.r, rw = s.rw, f = s.f, J = {}, la = s.lean * RAD, sl = lerp(this.lens.spine, this.rest.spine, rw);
    const pv = [s.px, s.py], nk = [s.px + Math.sin(la) * sl, s.py - Math.cos(la) * sl], mid = [(pv[0] + nk[0]) / 2 + Math.cos(la) * s.bend, (pv[1] + nk[1]) / 2 + Math.sin(la) * s.bend];
    J.spine = [pv, mid, nk];
    const g = Math.sign(f || 1) * Math.max(0.45, Math.abs(f)), P = { J, s, g, err: 0 };
    const ta = la + (s.bend / sl) * -1.2; // chest tilt
    for (const q of ['N', 'F']) {
      const hc = [q === 'N' ? 5 : -5, 12], h = this.hip[q], hx = lerp(hc[0] * f, h[0] * r.face, rw), hy = lerp(hc[1], h[1], rw), R = [pv[0] + hx, pv[1] + hy];
      J['leg' + q] = this.ik('leg' + q, R, s['f' + q], -f, rw, P);
      const sc = [q === 'N' ? -1 : 5, 25], o = this.sho[q], ox = lerp(sc[0] * f, o[0] * r.face, rw), oy = lerp(sc[1], o[1], rw), v = rot(ox, oy, ta); const S = [nk[0] + v[0], nk[1] + v[1]];
      J['arm' + q] = this.ik('arm' + q, S, s['h' + q], f, rw, P);
    }
    const hv = rot(this.headOff[0] * f, this.headOff[1], s.ha * RAD); P.head = [nk[0] + hv[0], nk[1] + hv[1]];
    P.hemLag = s.hemLag || 0; if (this.k.skirt) J.skirt = this.skirtChain(J, P);
    return P;
  }
  shoulder(s, q) { // shoulder position without solving limbs (for shoulder-relative hand targets)
    const la = s.lean * RAD, sl = lerp(this.lens.spine, this.rest.spine, s.rw), ta = la + (s.bend / sl) * -1.2;
    const sc = [q === 'N' ? -1 : 5, 25], o = this.sho[q], v = rot(lerp(sc[0] * s.f, o[0] * this.r.face, s.rw), lerp(sc[1], o[1], s.rw), ta);
    return [s.px + Math.sin(la) * sl + v[0], s.py - Math.cos(la) * sl + v[1]];
  }
  ik(n, A, T, sgn, rw, P) {
    const L = this.lens[n.slice(0, 3)], R = this.rl[n]; let a = lerp(L[0], R[0], rw), b = lerp(L[1], R[1], rw);
    let dx = T[0] - A[0], dy = T[1] - A[1], d = Math.hypot(dx, dy) || 1e-3; const full = a + b; let C = [T[0], T[1]];
    if (d > full * 0.999) { // a little give (shoulder / hip travel), then it stops short
      const over = d / (full * 0.999); P.err = Math.max(P.err, d - full); const k = Math.min(over, 1.07); a *= k; b *= k; const m = (full * 0.999 * k) / d; if (m < 1) { C = [A[0] + dx * m, A[1] + dy * m]; dx *= m; dy *= m; d *= m; }
    }
    const x = (d * d + a * a - b * b) / (2 * d), soft = n[0] === 'l' ? 19 : 12, h = Math.sqrt(Math.max(0, a * a - x * x) + soft * soft), side = lerp(sgn * h, this.rb[n], rw), ux = dx / d, uy = dy / d;
    return [A, [A[0] + ux * x - uy * side, A[1] + uy * x + ux * side], C];
  }

  // ---------------------------------------------------------------- drawing
  tube(S, J, rows, v0, v1, c, sgn, n = 22, cap = false, hem = 0) { // sgn: which normal side is the front
    const o = T4, k0 = (1 + sgn) / 2; let px1, py1, px2, py2;
    const V = samples(v0, v1, n);
    if (hem) { // softly curved hem instead of a straight cut
      chain(J, v0, o); const fr = prof(rows, v0, 1), bk = prof(rows, v0, 2), p = lerp(bk, fr, k0), m = lerp(fr, bk, k0), tx = -o[3], ty = o[2]; let qx, qy;
      for (let i = 0; i <= 10; i++) { const u = i / 10, d = p - (p + m) * u, h = hem * Math.sin(Math.PI * u), x = o[0] + o[2] * d + tx * h, y = o[1] + o[3] * d + ty * h; if (i) S.tri(o[0] + o[2] * (p - m) / 2, o[1] + o[3] * (p - m) / 2, qx, qy, x, y, c); qx = x; qy = y; }
    }
    for (let i = 0; i < V.length; i++) {
      const v = V[i]; chain(J, v, o); const fr = prof(rows, v, 1), bk = prof(rows, v, 2), p = lerp(bk, fr, k0), m = lerp(fr, bk, k0);
      const ax = o[0] + o[2] * p, ay = o[1] + o[3] * p, bx = o[0] - o[2] * m, by = o[1] - o[3] * m;
      if (i) { S.tri(px1, py1, ax, ay, bx, by, c); S.tri(px1, py1, bx, by, px2, py2, c); } else if (cap) S.disc(o[0], o[1], (fr + bk) / 2, c);
      px1 = ax; py1 = ay; px2 = bx; py2 = by;
    }
  }
  traced(S, n, J, rows, v0, v1, c, sgn, rw, live) {
    const b = this.b[n]; const k0 = (1 + sgn) / 2, o = T4;
    const q = b.q.map(([v, d]) => { const vc = clamp(v, v0, v1), vv = lerp(vc, v, rw); chain(J, vv, o); const fr = prof(rows, vc, 1), bk = prof(rows, vc, 2), w = d > 0 ? lerp(bk, fr, k0) : -lerp(fr, bk, k0), dd = lerp(w, d, rw); return [o[0] + o[2] * dd, o[1] + o[3] * dd]; });
    S.poly(q, rw > 0.995 ? b.idx : earcut(q), c);
  }
  part(S, n, ch, rows, v0, v1, c, P, sgn, cap, hem) {
    const rw = P.s.rw, J = P.J[ch];
    if (rw > 0.004 && this.b[n]) { this.traced(S, n, J, rows, v0, v1, c, sgn, rw); if (cap && rw < 0.6) { chain(J, v0, T4); S.disc(T4[0], T4[1], ((prof(rows, v0, 1) + prof(rows, v0, 2)) / 2) * (1 - rw / 0.6), c); } }
    else if (rw < 0.9) this.tube(S, J, rows, v0, v1, c, sgn, 16, cap, hem);
  }
  hand(S, P, q) {
    const a = P.J['arm' + q], w = a[2], an = Math.atan2(w[1] - a[1][1], w[0] - a[1][0]), s = P.s, kind = s['k' + q];
    if (kind === 'rest') { if (this.id === 'T' && q === 'N') { S.disc(w[0] + 24.5, w[1] + 12, 6.5, hex('#93431b')); } const R = this.rh[q]; if (R) S.poly(R.q.map(([x, y]) => { const v = rot(x, y, an); return [v[0] + w[0], v[1] + w[1]]; }), R.idx, R.c); return; }
    if (kind === 'none') return;
    const H = HANDS[kind] || HANDS.open, e = an + (s['ka' + q] || 0) * RAD, m = (s['km' + q] || 1) * Math.sign(s.f || 1), z = this.id === 'G' || this.id === 'L' || this.id === 'T' ? 0.92 : 1;
    S.poly(H.map(([x, y]) => { const v = rot(x * z, y * m * z, e); return [v[0] + w[0], v[1] + w[1]]; }), HIDX[H === HANDS.open ? 'open' : kind], q === 'F' ? shade(this.handCol, lerp(0.93, 1, s.rw)) : this.handCol);
  }
  foot(S, P, q) {
    const s = P.s, w = P.J['leg' + q][2], a = s['f' + q][2] * RAD, g = P.g, set = s['r' + q] ? this.rf[q] : this.cf;
    for (const F of set) S.poly(F.q.map(([x, y]) => { const v = rot(x, y, a); return [w[0] + v[0] * g, w[1] + v[1]]; }), F.idx, F.c);
  }
  drawFarArm(S, P) { this.arm(S, P, 'F'); }
  drawNearArm(S, P) { this.arm(S, P, 'N'); }
  arm(S, P, q) {
    const c = this.c, k = this.k, f = P.s.f, rw = P.s.rw, J = P.J['arm' + q], dim = q === 'F' ? lerp(0.9, 1, rw) : 1, id = this.id, n = id + '.arm' + q, sn = id + '.sleeve' + q, skin = this.b[n] ? hex(COL[n]) : c.skin;
    const handFirst = P.s['z' + q] === 'under'; if (handFirst) this.hand(S, P, q);
    const full = k.sleeve > 1.5;
    if (!full) { if (rw > 0.004 && this.b[n]) this.traced(S, n, J, k.arm, k.sleeve - 0.1, 2.02, shade(skin, dim), -f, rw); else if (rw < 0.9) this.tube(S, J, k.arm, 0.2, 2.02, shade(c.skin, dim), -f, 20); }
    const rows = full ? longSleeve : k.sleeve > 0.8 ? elbowSleeve : shortSleeve;
    if (rw > 0.004 && this.b[sn]) this.traced(S, sn, J, rows, -0.12, k.sleeve, shade(c.top, dim), -f, rw); else if (rw < 0.9) this.tube(S, J, rows, -0.1, k.sleeve, shade(c.top, dim), -f, 18, rw < 0.2);
    if (!handFirst) this.hand(S, P, q);
    this.detail(S, P, 'arm' + q);
  }
  leg(S, P, q) {
    const c = this.c, k = this.k, f = P.s.f, rw = P.s.rw, J = P.J['leg' + q], dim = q === 'F' ? lerp(0.9, 1, rw) : 1, n = this.id + '.leg' + q;
    if (k.skirt) { this.part(S, n, 'leg' + q, k.leg, 0, 2.03, shade(hex(COL[n]), dim), P, -f); this.foot(S, P, q); return; }
    if (rw < 0.6) this.tube(S, J, bareLeg, 1.7, 2.04, shade(k.bare ? c.shoe : c.skin, dim), -f, 5);
    this.foot(S, P, q); this.part(S, n, 'leg' + q, k.leg, 0, k.hem, shade(c.low, dim), P, -f, true);
  }
  torso(S, P) {
    const c = this.c, k = this.k, f = P.s.f, rw = P.s.rw, id = this.id, J = P.J;
    if (k.skirt) {
      // in motion the skirt hangs from the hips over both knees, always down to knee level; at rest it is the painted outline
      const pv = J.spine[0], nk = J.spine[2], l = Math.hypot(nk[0] - pv[0], nk[1] - pv[1]), ux = (nk[0] - pv[0]) / l, uy = (nk[1] - pv[1]) / l, kn = ['legN', 'legF'].map((n) => { const q = [0, 0, 0, 0]; chain(J[n], 0.93, q); return [q[0] + (P.hemLag || 0) * 0.5, q[1], 20]; });
      const H = drape([[pv[0] + ux * 16, pv[1] + uy * 16, 30], [pv[0], pv[1] + 14, 35], ...kn, [kn[0][0] * 0.5 + pv[0] * 0.5, kn[0][1] * 0.5 + (pv[1] + 12) * 0.5, 27], [kn[1][0] * 0.5 + pv[0] * 0.5, kn[1][1] * 0.5 + (pv[1] + 12) * 0.5, 27]]);
      if (rw > 0.004) { // the painted outline melts into the drape, point by point, along rays from its middle
        const b = this.b[id + '.skirt'], o = T4; let mx = 0, my = 0; for (const p of H) { mx += p[0] / H.length; my += p[1] / H.length; }
        const ray = (x, y) => { const dx = x - mx, dy = y - my; for (let i = 0; i < H.length; i++) { const A = H[i], B = H[(i + 1) % H.length], ex = B[0] - A[0], ey = B[1] - A[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const t = ((A[0] - mx) * ey - (A[1] - my) * ex) / den, u = ((A[0] - mx) * dy - (A[1] - my) * dx) / den; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) return [mx + dx * t, my + dy * t]; } return [x, y]; };
        const q = b.q.map(([v, d]) => { chain(J.skirt, v, o); const x = o[0] + o[2] * d, y = o[1] + o[3] * d, h = ray(x, y); return [lerp(h[0], x, rw), lerp(h[1], y, rw)]; }); S.poly(q, rw > 0.995 ? b.idx : earcut(q), c.low);
      } else for (let i = 1; i < H.length - 1; i++) S.tri(H[0][0], H[0][1], H[i][0], H[i][1], H[i + 1][0], H[i + 1][1], c.low);
      if (id === 'T' && rw > 0.3) S.disc(pv[0] - 1, pv[1] - 1, 9, c.low);
    }
    else if (rw < 0.7) S.disc(J.spine[0][0], J.spine[0][1] + 4, 33 * (1 - rw / 0.7), c.low);
    this.part(S, id + '.torso', 'spine', k.torso, k.torso[0][0], 1.99, c.top, P, f, false, k.tuck ? 2.5 : 7);
  }
  neck(S, P) {
    const n = P.J.spine[2], p = P.J.spine[1], h = P.head, l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1, b = [n[0] - ((n[0] - p[0]) / l) * 16, n[1] - ((n[1] - p[1]) / l) * 16], w = this.id === 'O' || this.id === 'K' || this.id === 'P' ? 14 : 11.5;
    this.tube(S, [b, [n[0] * 0.85 + h[0] * 0.15, n[1] * 0.85 + h[1] * 0.15], h], [[0, w + 3, w + 3], [1, w, w], [2, w, w]], 0, 1.95, shade(this.c.face, lerp(0.94, 1, P.s.rw)), 1, 10);
  }
  head(S, P) {
    const s = P.s, a = s.ha * RAD, g = P.g, [hx, hy] = P.head, lag = s.lag || [0, 0], id = this.id;
    const place = (x, y, k) => { const v = rot(x * g, y, a); return [hx + v[0] + lag[0] * k, hy + v[1] + lag[1] * k]; };
    const long = id === 'T' || id === 'G' ? 1 : id === 'W' ? 0.55 : id === 'L' ? 0.22 : 0.1, hair = this.c.hair;
    const hp = this.hairP.map(([x, y]) => place(x, y, long * clamp((y + 12 - x * 0.4) / 42, 0, 1.15)));
    const back = { T: [-6, -2, 25], W: [-2, -6, 21], G: [-3, -10, 22], O: [-4, -6, 20], P: [-8, -6, 20], K: [-4, -12, 18], L: [-6, -8, 22] }[id], bk = place(back[0], back[1], 0);
    S.disc(bk[0], bk[1], back[2] * lerp(0.96, 0.8, s.rw), hair, 24);
    const fc = this.face.map(([x, y]) => place(x, y, 0));
    if (id === 'L') { S.poly(hp, this.hairI, hair); S.poly(fc, this.faceI, this.c.face); } else { S.poly(fc, this.faceI, this.c.face); S.poly(hp, this.hairI, hair); }
  }
  detail(S, P, ch) {
    const rw = P.s.rw; if (rw < 0.05) return; S.a = 255 * rw;
    for (const L of this.lines) { if (L.ch !== ch) continue; const p = L.q.map(([v, d]) => { chain(P.J[ch], v, T4); return [T4[0] + T4[2] * d, T4[1] + T4[3] * d]; }), n = p.length;
      for (let i = 0; i < n - 1; i++) { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w0 = (L.w / 2) * (0.35 + 0.65 * Math.sin((Math.PI * (i + 0.25)) / (n - 0.5))), w1 = (L.w / 2) * (0.35 + 0.65 * Math.sin((Math.PI * (i + 1.25)) / (n - 0.5) > Math.PI ? Math.PI : (Math.PI * (i + 1.25)) / (n - 0.5))), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
        S.tri(a[0] + nx * w0, a[1] + ny * w0, b[0] + nx * w1, b[1] + ny * w1, b[0] - nx * w1, b[1] - ny * w1, L.c); S.tri(a[0] + nx * w0, a[1] + ny * w0, b[0] - nx * w1, b[1] - ny * w1, a[0] - nx * w0, a[1] - ny * w0, L.c); S.disc(b[0], b[1], w1, L.c, 8); } }
    S.a = 255;
  }
  draw(S, P, only) {
    const L = this.k.lining && P.s.rw > 0.01 ? this.id + '.lining' : null, sk = this.k.skirt;
    if (this.k.lining && sk) { const h = P.hemHalf * 0.8; if (P.s.rw > 0.02) this.traced(S, L, P.J.skirt, [[0, h, h], [2.2, h, h]], 1.9, 2.18, this.c.lining, -P.s.f, P.s.rw); }
    if (!P.s.armFfront) this.arm(S, P, 'F');
    this.leg(S, P, 'F');
    this.leg(S, P, 'N'); this.detail(S, P, 'legN'); if (this.id === 'W' && P.s.rw > 0.3) { const b = this.b['W.lining']; S.a = 255 * ss(0.3, 0.9, P.s.rw); S.poly(b.q.map(([v, d]) => { chain(P.J.legN, v, T4); return [T4[0] + T4[2] * d, T4[1] + T4[3] * d]; }), b.idx, this.c.lining); S.a = 255; }
    this.neck(S, P); this.torso(S, P); this.detail(S, P, 'spine');
    if (P.s.armFfront) this.arm(S, P, 'F');
    if (!P.s.armNover) { this.head(S, P); this.arm(S, P, 'N'); } else { this.arm(S, P, 'N'); this.head(S, P); }
  }
}
export { REST, COL, PARTS, RAD, hex, rot };
