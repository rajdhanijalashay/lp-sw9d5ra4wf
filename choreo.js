// The story. Seven people, three blocks, 40 seconds. Times in seconds, places in art units (1280 x 1574).
import { Actor, Track, Path, walk, reachDown, brace, haul, climb, stepUp, stepFace, sit, sitBack, clock } from './actor.js';
import { ss, clamp, lerp } from './rig.js';

export const DUR = 40, PERIOD = 2814, EXT = 1240;
const A = 398.2, B = 806.8, C = 1045.6, F = 1564;      // ledge heights: tall block, middle block, front block, floor
const EA = 724, EB = 535, CL = 267, CR = 1051;         // ledge edges
const up = (a, g) => g - a.SH;

export function createShow() {
  clock.off = 0;
  const show = { cast: {}, grips: {}, events: [], taps: [] };
  show.still = (t) => ss(38.7, 39.4, t);
  for (const id of ['T', 'O', 'W', 'P', 'L', 'K', 'G']) show.cast[id] = new Actor(id, show);
  const { T, O, W, P, L, K, G } = show.cast, g = show.grips, ev = (t, n, p = 1) => show.events.push([t + clock.off, n, p]);
  const R = { kind: 'rest' };
  const lay = (a, ...q) => { for (let i = 0; i < q.length; i += 2) a.layer.set(q[i], q[i + 1]); };
  lay(T, -9, 10); lay(O, -9, 12); lay(W, -9, 20); lay(L, -9, 22); lay(P, -9, 24); lay(K, -9, 30); lay(G, -9, 32);

  // ================================================= 1. three pairs, one effort each (staggered)
  // ---- bottom: K pulls G to her feet
  g.KG = new Path(714, 1332).to(1.1, 1.62, 723, 1339).to(1.62, 2.4, 690, 1297).to(2.4, 2.75, 694, 1303).to(2.75, 3.6, 652, 1236);
  K.loose(1.2, 2.5); G.loose(1.3, 2.7);
  K.hand('N', 1.0, 1.05, { g: 'KG', o: [-32, -16] }, R).hand('F', 1.0, 1.05, { g: 'KG', o: [-24, -2] }, R);
  G.hand('N', 1.0, 1.05, { g: 'KG', o: [24, -2] }, R).hand('F', 1.0, 1.05, { g: 'KG', o: [44, 34] }, R);
  K.kind.N.set(2.2, 'grip'); K.kind.F.set(2.2, 'grip'); G.kind.N.set(2.2, 'grip'); G.kind.F.set(1.6, 'grip');
  G.hand('F', 2.0, 2.7, { g: 'KG', o: [20, 10] }, { kind: 'grip' });
  K.b(1.1, 1.62, { px: 511, py: 1305, lean: 41 }).k(2.4, { px: 482, py: 1300, lean: 20 }).k(2.75, { px: 486, py: 1302, lean: 24 }).k(3.5, { px: 470, py: 1301, lean: 3 }).k(3.9, { px: 474, py: 1300, lean: 2 });
  K.b(1.2, 2.4, { ha: 12 }).b(2.75, 3.6, { ha: 2 }); K.foot('N', 1.72, 2.1, 566, F, { l: 16 }).foot('F', 2.2, 2.56, 446, F).foot('N', 2.9, 3.3, 516, F);
  G.b(1.1, 1.62, { px: 867, py: 1482, lean: 7, ha: 6 }).k(2.4, { px: 806, py: 1418, lean: -22, ha: -14 }).k(2.75, { px: 809, py: 1421, lean: -20, ha: -10 }).k(3.5, { px: 728, py: up(G, F) + 2, lean: -9, ha: -4 }).k(3.95, { px: 736, py: up(G, F) + 6, lean: 1, ha: 0 });
  G.foot('F', 2.05, 2.75, 822, F, { l: 34 }).foot('F', 3.15, 3.6, 748, F, { l: 18 });
  ev(1.62, 'effort', 0.8); ev(2.75, 'effort', 1); ev(3.55, 'step', 0.7);
  // high five
  K.hand('N', 3.62, 4.12, { r: [22, 112] }, { kind: 'flat' }).hand('F', 3.62, 4.1, { r: [-20, 128] });
  G.hand('N', 3.62, 4.12, { r: [22, 108] }, { kind: 'flat' }).hand('F', 3.62, 4.1, { r: [-16, 130] });
  K.b(3.95, 4.2, { px: 490, py: 1312, lean: -5 }).k(4.46, { px: 528, py: 1286, lean: 11, ha: -8 }).k(4.8, { px: 520, py: 1301, lean: 1, ha: 0 });
  G.b(3.95, 4.2, { px: 742, py: up(G, F) + 18, lean: 6 }).k(4.46, { px: 714, py: up(G, F) - 14, lean: -12, ha: 10 }).k(4.8, { px: 722, py: up(G, F) + 5, lean: 0, ha: 0 });
  K.foot('N', 4.12, 4.44, 566, F, { l: 14 }); G.foot('N', 4.14, 4.46, 692, F, { l: 22 });
  K.hand('N', 4.14, 4.46, { w: [613, 1094] }, { kind: 'flat', ax: 34 }).hand('N', 4.52, 4.9, { r: [44, 46] }, { kind: 'flat' }); G.hand('N', 4.14, 4.46, { w: [627, 1092] }, { kind: 'flat', ax: -34 }).hand('N', 4.52, 4.9, { r: [40, 50] }, { kind: 'flat' });
  ev(4.46, 'clap', 1);

  // ---- left: L boosts P, W hauls him onto the ledge
  g.WP = new Path(505, 783).to(1.5, 2.1, 499, 791).to(2.1, 3.0, 522, 762).to(3.0, 3.4, 518, 766).to(3.4, 4.5, 578, 742).to(4.5, 5.15, 566, 822);
  for (const [t0, t1, y] of [[5.18, 5.34, 806], [5.34, 5.5, 832], [5.5, 5.66, 808], [5.66, 5.84, 824]]) g.WP.to(t0, t1, 566, y);
  P.loose(1.7, 3.3); W.loose(1.6, 3.0); L.loose(1.7, 3.1);
  W.hand('N', 1.0, 1.05, { g: 'WP', o: [21, -15] }, R).hand('F', 1.0, 1.05, { g: 'WP', o: [15, -17] }, R); P.hand('F', 1.0, 1.05, { g: 'WP', o: [-19, 15] }, R).hand('N', 1.0, 1.05, { w: [368, 1030] }, R);
  W.kind.N.set(2.7, 'grip'); W.kind.F.set(2.7, 'grip'); P.kind.F.set(2.7, 'grip'); P.ffront.set(-9, 0);
  W.hand('N', 2.2, 2.9, { g: 'WP', o: [10, -7] }, { kind: 'grip' }).hand('F', 2.2, 2.9, { g: 'WP', o: [6, -9] }, { kind: 'grip' }); P.hand('F', 2.2, 2.9, { g: 'WP', o: [-9, 6] }, { kind: 'grip' });
  L.hand('N', 1.0, 1.05, { foot: ['P', 'F'], o: [-15, 76] }, R).hand('F', 1.0, 1.05, { foot: ['P', 'F'], o: [19, 76] }, R);
  P.foot('F', 1.5, 2.0, 128, 0, { y: 1216, a: 57, l: 0, tuck: 0 }).foot('F', 2.0, 3.0, 150, 0, { y: 1136, a: 50, l: 0, tuck: 0 });
  P.s0.fF = P.s0.fF; P.keepFoot = 3.5;
  L.b(1.5, 2.1, { px: 108, py: 1306, lean: 1, ha: 8 }).k(3.05, { px: 118, py: 1278, lean: 5, ha: -12 }).k(3.5, { px: 122, py: 1276, lean: 7, ha: -20 }).k(4.3, { px: 116, py: up(L, F) + 5, lean: 0, ha: -16 });
  P.b(1.5, 2.1, { px: 234, py: 979, lean: 46, ha: -2 }).k(3.05, { px: 276, py: 924, lean: 47, ha: 4 }).k(3.4, { px: 286, py: 918, lean: 48, ha: 4 }).k(4.05, { px: 342, py: 884, lean: 45, ha: 10 }).k(4.65, { px: 388, py: 806, lean: 20, ha: 6 }).k(5.1, { px: 404, py: up(P, C) + 3, lean: -3, ha: 0 }).k(5.5, { px: 400, py: up(P, C) + 5, lean: 1, ha: 2 });
  P.hand('N', 3.1, 3.8, { r: [26, 122] }, { arc: 20 }); P.foot('F', 3.2, 4.1, 338, C, { l: 52, tuck: 0.6 }).foot('N', 4.0, 4.6, 424, C, { l: 34 }).foot('F', 4.7, 5.05, 384, C, { l: 12 });
  L.hand('N', 3.12, 3.6, { r: [52, -96] }, { kind: 'open' }).hand('F', 3.12, 3.6, { r: [62, -84] }, { kind: 'open' }); L.hand('N', 4.1, 4.8, { r: [26, 120] }).hand('F', 4.0, 4.7, { r: [14, 138] });
  W.b(1.5, 2.1, { px: 662, py: 820, lean: -13, ha: -26 }).k(3.0, { px: 692, py: 815, lean: 9, ha: -16 }).k(3.4, { px: 690, py: 817, lean: 5, ha: -18 }).k(4.45, { px: 728, py: 806, lean: 10, ha: -8 }).k(5.1, { px: 716, py: up(W, C) + 5, lean: -2, ha: -4 });
  W.foot('F', 2.4, 2.78, 706, C).foot('N', 2.82, 3.22, 650, C).foot('F', 3.85, 4.25, 758, C).foot('N', 4.5, 4.9, 700, C, { l: 14 }).foot('F', 4.95, 5.25, 732, C, { l: 12 });
  ev(2.1, 'effort', 0.9); ev(3.4, 'effort', 1); ev(4.6, 'step', 0.8); ev(5.2, 'clap', 0.5);

  // ---- top: T pulls O over the edge
  g.TO = new Path(740, 257).to(1.3, 1.85, 744, 264).to(1.85, 2.65, 720, 232).to(2.65, 3.05, 725, 241).to(3.05, 3.9, 694, 184).to(3.9, 4.6, 652, 160).to(4.6, 5.3, 590, 180).to(5.3, 5.75, 540, 180);
  T.loose(1.4, 2.8); O.loose(1.4, 3.1);
  T.hand('N', 1.0, 1.05, { g: 'TO', o: [-7, -7] }, R); O.hand('N', 1.0, 1.05, { g: 'TO', o: [7, 7] }, R).hand('F', 1.0, 1.05, { g: 'TO', o: [10, 25] }, R);
  T.kind.N.set(3.3, 'grip'); O.kind.N.set(3.3, 'grip'); O.kind.F.set(2.4, 'grip'); O.hand('F', 2.2, 2.9, { g: 'TO', o: [9, 16] }, { kind: 'grip' });
  T.hand('F', 1.4, 2.3, { r: [-104, 34] }).hand('F', 2.5, 3.2, { g: 'TO', o: [-13, 4] }, { kind: 'grip', arc: -30 });
  T.b(1.3, 1.85, { px: 515, py: 158, lean: 63, ha: 60 }).k(2.65, { px: 488, py: 152, lean: 49, ha: 50 }).k(3.05, { px: 493, py: 155, lean: 52, ha: 52 }).k(3.9, { px: 450, py: 164, lean: 31, ha: 34 }).k(4.6, { px: 428, py: 186, lean: 17, ha: 22 }).k(5.3, { px: 402, py: 240, lean: 8, ha: 12 }).k(5.9, { px: 394, py: A - 138, lean: 4, ha: 2 });
  T.foot('N', 2.35, 2.7, 548, A, { l: 14 }).foot('F', 2.95, 3.3, 392, A).foot('N', 3.4, 3.8, 490, A).foot('F', 4.9, 5.5, 308, A, { a: 74, dy: -8, l: 16 }).foot('N', 5.5, 5.8, 452, A, { l: 8 });
  O.b(1.3, 1.85, { px: 905, py: 520, lean: -5, ha: -2 }).k(2.65, { px: 880, py: 503, lean: -15, ha: -10 }).k(3.05, { px: 878, py: 500, lean: -13, ha: -8 }).k(3.85, { px: 832, py: 396, lean: -4, ha: -8 }).k(4.45, { px: 776, py: 318, lean: -28, ha: -4 }).k(4.95, { px: 712, py: 280, lean: -44, ha: -24 }).k(5.45, { px: 674, py: 262, lean: -22, ha: -12 }).k(5.95, { px: 668, py: A - 146, lean: -3, ha: 0 });
  O.foot('F', 2.98, 3.55, 775, 0, { y: 446, a: -44, l: 20, tuck: 0.4 }).foot('N', 3.72, 4.45, 690, A, { l: 78 }).foot('F', 4.62, 5.25, 622, A, { l: 34 }).foot('N', 5.3, 5.85, 752, A, { a: 74, dy: -10, l: 12 });
  lay(O, 5.4, 9); ev(1.85, 'effort', 0.9); ev(3.05, 'effort', 1); ev(4.45, 'step', 0.8); ev(5.3, 'step', 0.7);
  // kneeling high five at the top, a clear gap between them
  T.hand('F', 5.8, 6.3, { r: [4, 120] }).hand('N', 5.78, 6.16, { r: [24, 96] }, { kind: 'flat' }).hand('N', 6.2, 6.5, { w: [524, 108] }, { kind: 'flat', ax: 26 }).hand('N', 6.58, 7.0, { r: [40, 92] });
  O.hand('F', 5.8, 6.3, { r: [0, 124] }).hand('N', 5.78, 6.16, { r: [24, 100] }, { kind: 'flat' }).hand('N', 6.2, 6.5, { w: [538, 106] }, { kind: 'flat', ax: -26 }).hand('N', 6.58, 7.0, { r: [34, 96] });
  T.b(5.95, 6.2, { lean: -2 }).k(6.5, { lean: 12, ha: -8 }).k(6.95, { lean: 1, ha: 4 }); O.b(5.98, 6.2, { lean: 3 }).k(6.5, { lean: -13, ha: 8 }).k(6.95, { lean: -1, ha: 0 }); ev(6.5, 'clap', 0.9);

  // ================================================= 2. whoever is up turns round and makes a chain for the next one
  // a chain: p = puller on one knee at the edge, a = anchor a good body-width behind, holding the puller's free hand at arm's length
  const chainPose = (p, a, t0, t1, E, Y, s, name, o = {}) => {
    const c = (g[name] = new Path(E + s * 214, Y - (o.cy ?? 252))); if (p) { reachDown(p, t0, t1, E, Y, s, o); p.hand('N', t0 + 0.1, t1, { r: [66, 122] }, { kind: 'open', arc: -60 }); }
    if (a) { if (!o.kept) brace(a, t0, t1, E + s * 326, Y, s, { h: o.ah, w: o.w, lean: o.al }); a.hand('N', t0 + 0.15, t1, { g: name, o: [2, 2] }).hand('F', t0 + 0.15, t1, { r: [-52, 112] }, { kind: 'open' }); p.hand('F', t0 + 0.15, t1, { g: name, o: [0, -2] }); } else p.hand('F', t0 + 0.1, t1, { r: [-34, 124] }, { kind: 'open' });
    return c;
  };
  // the pull: the chain leans out, then everybody drives back together
  const chainPull = (c, p, a, t, d, E, Y, G0, s, grip, name, o = {}) => {
    const tall = G0 - Y > 450; o = { out: tall ? 50 : 37, ...o }; g[grip] = new Path(E + s * -4, Y - (tall ? 50 : 92)); p.hand('N', t - 0.34, t + d * 0.08, { g: grip, o: [0, -4] }); c.hand('N', t - 0.28, t + d * 0.07, { g: grip, o: [0, 5] }, { arc: 10 }).hand('F', t - 0.24, t + d * 0.08, { g: grip, o: [3, 12] }, { arc: 8 });
    climb(c, t, d, E, Y, G0, s, grip, { ret: o.ret, sitAt: o.sitAt }); haul(p, t, d, E, Y, s, o);
    if (a) { const n = g[name]; n.to(t - 0.2, t + d * 0.12, E + s * (tall ? 122 : 142), Y - (tall ? 220 : 236)).to(t + d * 0.12, t + d * 0.28, E + s * (tall ? 138 : 158), Y - (tall ? 230 : 244)).to(t + d * 0.28, t + d * 0.46, E + s * 208, Y - 266); a.b(t - 0.2, t + d * 0.12, { px: E + s * (tall ? 278 : 296), lean: s * 2 }).k(t + d * 0.28, { px: E + s * (tall ? 282 : 308), lean: s * (tall ? 4 : 10) }).k(t + d * (o.seat ? (tall ? 0.3 : 0.39) : 0.45), { px: E + s * (tall ? 286 : 344), lean: s * (tall ? 6 : 20) }); p.hand('F', t + d * (o.seat && tall ? 0.31 : 0.44), t + d * 0.7, { g: grip, o: [4, 6] }, { arc: -85 }); a.hand('N', t + d * 0.44, t + d * 0.72, { r: [46, 84] }); if (o.seat) sitBack(a, t + d * (tall ? 0.31 : 0.4), t + d * (tall ? 0.6 : 0.72), o.seat, Y, -s); else { a.foot('F', t + d * 0.46, t + d * 0.6, E + s * (o.back ?? 452) , Y, { l: 16 }).foot('N', t + d * 0.6, t + d * 0.74, E + s * ((o.back ?? 452) - 44), Y, { l: 14 }).b(t + d * 0.46, t + d * 0.8, { px: E + s * ((o.back ?? 452) - 22), py: up(a, Y) + 5, lean: 0, ha: 0 }).rest(t + d * 0.8, t + d); } } else if (!o.sitAt) p.hand('F', t + d * 0.46, t + d * 0.72, { g: grip, o: [4, 6] }, { arc: -60 });
    // forearm clasp at chest height, at arm's length
    const G1 = g[grip], gx = E + s * Math.max(118, (o.ret ?? 290) - 118), gy = Y - 345; if (!o.sitAt) for (let i = 0; i < 2; i++) G1.to(t + d * 1.03 + i * 0.2, t + d * 1.03 + i * 0.2 + 0.1, gx, gy + 16).to(t + d * 1.03 + i * 0.2 + 0.1, t + d * 1.03 + i * 0.2 + 0.2, gx, gy);
    ev(t + d * 0.12, 'effort', 1); ev(t + d * 0.45, 'effort', 0.9); ev(t + d * 0.7, 'step', 0.9); ev(t + d, 'land', 0.9);
  };

  // ---- top: T has the stance, O leans out and calls the others
  chainPose(O, T, 7.2, 8.15, EA, A, -1, 'CA', { ah: 198, lean: 13, cy: 256, al: 24 }); lay(T, 7, 6); lay(O, 7.2, 8);
  for (const t of [9.0, 9.72, 12.6, 13.3]) { O.hand('N', t, t + 0.34, { r: [112, 22] }, { kind: 'open' }).hand('N', t + 0.36, t + 0.7, { r: [84, 84] }, { kind: 'open' }); O.tr.lean.move(t, t + 0.34, 9); O.tr.lean.move(t + 0.36, t + 0.7, 14); }
  O.hand('N', 10.6, 11.1, { r: [62, 124] }, { kind: 'open' }); T.b(10.4, 11.2, { lean: -27 }).b(12.4, 13.2, { lean: -23 });

  // ---- P kneels on one knee and brings L up
  P.hand('F', 5.86, 6.3, { r: [30, 110] }); chainPose(P, null, 6.15, 7.1, CL, C, 1, 'xP', { lean: 16 }); lay(P, 6.6, 21); lay(L, 7.0, 25);
  L.b(4.9, 5.3, { ha: -20 }); walk(L, 5.75, 6.6, 206, F, { ha: -14 }); L.b(6.75, 7.2, { ha: -16 });
  chainPull(L, P, null, 7.7, 2.5, CL, C, F, 1, 'PL', null, { ret: 264 }); L.rest(10.75, 11.1); P.rest(10.75, 11.1); ev(10.4, 'clap', 0.5);

  // ---- W on one knee above; K squats a full arm's length to the right, back straight, and makes a step of his hands for G
  const EF = 962; // G goes up the front of the block, here
  W.hand('N', 5.86, 6.2, { r: [10, 140] }).hand('F', 5.9, 6.25, { r: [4, 140] }); walk(W, 6.15, 7.5, 872, C); chainPose(W, null, 7.6, 8.35, EF, C, -1, 'xW', { lean: 24 });
  K.hand('N', 4.95, 5.25, { r: [92, -82] }, { kind: 'open' }); K.b(4.95, 5.25, { ha: -10 }); walk(K, 5.3, 6.7, 1220, F, { n: 5 }); K.turn(6.9, -1, 0.28); G.b(5.3, 5.72, { px: 698 }).foot('F', 5.25, 5.5, 712, F, { l: 14 }).foot('N', 5.45, 5.7, 676, F, { l: 14 });
  walk(G, 5.9, 7.0, 1000, F, { n: 3 }); lay(G, 5, 28, 6.6, 35);
  K.b(7.0, 7.6, { px: 1224, py: F - 152, lean: -12, ha: 18 }).foot('N', 6.95, 7.25, 1182, F, { l: 12 }).foot('F', 7.1, 7.5, 1230, F, { l: 12 });
  K.hand('N', 7.05, 7.65, { w: [1122, 1424] }, { kind: 'flat' }).hand('F', 7.05, 7.65, { w: [1130, 1427] }, { kind: 'flat' });
  G.b(7.25, 7.75, { px: 1018, py: up(G, F) + 10, lean: 17, ha: 8 }).hand('N', 7.45, 7.95, { on: 'K', k: 0.9, o: [-16, 2] }, { kind: 'flat' }).hand('F', 7.45, 7.95, { r: [-14, 136] });
  G.foot('N', 7.75, 8.18, 1102, 0, { y: 1405, a: -4, l: 22 });
  K.hand('N', 8.18, 8.22, { foot: ['G', 'N'], o: [18, 20] }, { kind: 'flat' }).hand('F', 8.18, 8.22, { foot: ['G', 'N'], o: [26, 22] }, { kind: 'flat' });
  G.k(8.2, { px: 1020, py: up(G, F) + 10, lean: 17 }).k(8.44, { px: 1020, py: up(G, F) + 26, lean: 15, ha: 4 }).foot('N', 8.2, 8.44, 1102, 0, { y: 1418, l: 0, tuck: 0 }).foot('N', 8.5, 9.35, 1072, 0, { y: 1262, l: 0, tuck: 0 });
  K.k(8.44, { py: F - 146, lean: -12, ha: 18 }).k(9.35, { px: 1206, py: up(K, F) + 4, lean: -9, ha: 12 }); K.foot('N', 8.9, 9.2, 1184, F, { l: 10 });
  G.foot('F', 8.6, 9.25, 1012, 0, { y: 1226, a: 24, l: 0, tuck: 0 }); G.k(9.35, { px: 1030, py: 1032, lean: -6, ha: -10 }); G.turn(8.62, -1, 0.3);
  g.WG = new Path(EF - 4, C - 60).to(8.9, 9.35, EF - 4, C - 96).to(9.35, 9.85, EF - 96, C - 176).to(9.85, 10.4, EF - 152, C - 345);
  W.hand('N', 8.2, 8.75, { g: 'WG', o: [0, -4] }); G.hand('N', 8.6, 9.12, { g: 'WG', o: [2, 6] }, { arc: 95 }).hand('F', 8.78, 9.18, { g: 'WG', o: [5, 12] }, { arc: 20 });
  G.foot('F', 9.2, 9.75, 922, C, { l: 44 }).k(9.8, { px: 972, py: 892, lean: -24, ha: -8 }).foot('N', 9.42, 10.15, 886, C, { l: 34 }).k(10.3, { px: 902, py: up(G, C) + 8, lean: -2, ha: 0 });
  haul(W, 8.75, 1.55, EF, C, -1, { ret: 254 }); W.hand('F', 9.4, 9.8, { g: 'WG', o: [-4, 6] }); lay(G, 10.1, 27);
  K.hand('N', 9.5, 10.05, { r: [44, -112] }, { kind: 'open' }).hand('F', 9.46, 10.0, { r: [56, -100] }, { kind: 'open' }).rest(10.6, 11.0);
  ev(8.5, 'effort', 1); ev(9.35, 'effort', 0.7); ev(9.8, 'step', 0.8); ev(10.2, 'step', 0.7);

  // ---- K is the last one down there: G on one knee, W braced behind her holding her free hand
  K.b(10.75, 11.25, { px: 1112 }).foot('N', 10.75, 11.0, 1096, F, { l: 14 }).foot('F', 10.95, 11.2, 1126, F, { l: 14 }); K.b(11.2, 11.6, { ha: 18 });
  chainPose(G, W, 10.8, 11.6, CR, C, -1, 'CG', { lean: 18 }); lay(W, 10.8, 24); lay(G, 10.8, 26);
  chainPull(K, G, W, 11.85, 2.35, CR, C, F, -1, 'GK', 'CG', { seat: 662, out: 46 }); lay(K, 13.7, 28); K.rest(14.65, 15.0); G.rest(14.65, 14.8); sit(G, 14.75, 15.4, 800, C, 1); sit(K, 15.3, 15.95, 984, C, -1); ev(14.3, 'clap', 0.5);

  // ---- P steps up on the far left and cheers from there; once everyone below is sitting down he gives L a hand
  P.turn(10.86, 1, 0.26); P.b(10.9, 11.3, { px: 500 }).foot('F', 10.9, 11.15, 486, C, { l: 12 }).foot('N', 11.1, 11.35, 516, C, { l: 12 });
  for (const [a, t] of [[L, 11.5], [P, 11.75]]) a.hand('N', t, t + 0.35, { r: [40, -122] }, { kind: 'fist' }).hand('N', t + 0.5, t + 0.75, { r: [56, -70] }, { kind: 'fist' }).hand('N', t + 0.78, t + 1.02, { r: [40, -126] }, { kind: 'fist' }).hand('N', t + 1.5, t + 1.9, { r: [10, 140] });
  stepUp(P, 14.15, 1.12, 572, B, C, 1); lay(P, 14.6, 16); P.rest(15.0, 15.3);
  walk(P, 15.36, 15.74, 800, B, { n: 2 }); P.turn(15.88, -1, 0.22); P.b(15.88, 16.2, { px: 794, py: up(P, B) + 30, lean: -38, ha: -26 }); walk(L, 15.1, 15.75, 450, C, { n: 2 });
  g.PM = new Path(596, 590).to(16.25, 16.6, 640, 566).to(16.6, 17.0, 734, 506).to(17.0, 17.4, 716, 474); P.hand('N', 15.8, 16.2, { g: 'PM', o: [2, -4] }); L.hand('F', 15.8, 16.2, { g: 'PM', o: [-3, 5] });
  stepUp(L, 16.22, 1.15, 606, B, C, 1); lay(L, 16.55, 17); P.b(16.45, 17.2, { px: 820, py: up(P, B) + 5, lean: 0, ha: -4 }).foot('F', 16.35, 16.65, 836, B, { l: 14 }).foot('N', 16.65, 16.95, 806, B, { l: 14 });
  L.rest(17.3, 17.6); P.rest(17.2, 17.42); ev(14.6, 'step', 0.7); ev(15.2, 'step', 0.7); ev(16.5, 'effort', 0.7); ev(17.15, 'step', 0.7);

  clock.off = 2.5; // ---- everything from here on is written 2.5 s early
  // ================================================= 3. the human ladder: everyone who is pulled up turns round and pulls the next
  const END = { T: 56, O: 152, L: 248, P: 346, K: 444, G: 542, W: 640 };
  // on the middle block there are never more than three people: one climbing, one waiting, one just stepping up
  const stepB = (c, h, t, name) => { // c steps up from the front block, h holds a hand out from a step away
    g[name] = new Path(948, 540).to(t, t + 0.55, 944, 486).to(t + 0.6, t + 1.2, 952, 480); h.hand('N', t - 0.45, t - 0.05, { g: name, o: [-3, -3] }); c.hand('N', t - 0.12, t + 0.2, { g: name, o: [3, 4] }); h.b(t - 0.45, t - 0.05, { lean: 14, ha: 12 }).b(t + 0.3, t + 1.0, { lean: 0, ha: 4 });
    stepFace(c, t, 1.2, 1046, 1056, B, C); lay(c, t + 0.5, 17.8); c.rest(t + 1.0, t + 1.4); h.rest(t + 0.86, t + 1.16); ev(t + 0.5, 'step', 0.6);
  };
  walk(P, 15.0, 15.55, 946, B, { n: 2 }); walk(L, 14.95, 15.4, 808, B, { n: 2 }); L.turn(15.55, -1, 0.24);
  const rise = (a, t, x) => { const f = Math.sign(a.tr.f.last()[1]); a.b(t, t + 0.34, { px: x - f * 2, py: C - 130, lean: f * 21 }).k(t + 0.62, { px: x, py: up(a, C) + 5, lean: f * 2 }).foot('F', t + 0.04, t + 0.32, x - 14, C, { l: 10 }).foot('N', t + 0.26, t + 0.54, x + 14, C, { l: 10 }).rest(t + 0.12, t + 0.6); };
  rise(K, 16.3, 988); walk(K, 16.95, 17.2, 1044, C, { n: 1, noArms: true }); K.turn(17.32, -1, 0.22); P.b(16.95, 17.2, { px: 848 }).foot('N', 16.9, 17.1, 860, B, { l: 12 }).foot('F', 17.02, 17.22, 834, B, { l: 12 }); stepB(K, P, 17.5, 'PK');
  // 1: L up. O pulls, T anchors
  chainPull(L, O, T, 16.0, 1.95, EA, A, B, -1, 'OL', 'CA', { back: 530 }); lay(L, 15.8, 13, 17.9, 11);
  // 2: P up. L pulls, O anchors
  walk(T, 17.55, 18.3, END.T, A, { n: 3 }); T.turn(18.45, 1, 0.3); 
  chainPose(L, O, 18.3, 18.85, EA, A, -1, 'CL2', { lean: 16 }); lay(L, 18.3, 10.4); lay(O, 18.3, 8);
  P.turn(18.42, -1, 0.2); P.b(18.36, 18.62, { px: 808 }).foot('N', 18.34, 18.5, 796, B, { l: 12 }).foot('F', 18.46, 18.62, 822, B, { l: 12 }); chainPull(P, L, O, 18.9, 1.85, EA, A, B, -1, 'LP', 'CL2', { back: 500 }); lay(P, 18.7, 13, 20.75, 11);
  // K comes along the block and gives G a hand
  walk(K, 19.0, 19.35, 946, B, { n: 1 }); K.turn(19.5, 1, 0.26); rise(G, 19.1, 804); walk(G, 19.75, 20.25, 1044, C, { n: 2 }); G.turn(20.38, -1, 0.22); K.b(19.85, 20.15, { px: 848 }).foot('F', 19.8, 20.0, 834, B, { l: 12 }).foot('N', 19.95, 20.15, 860, B, { l: 12 }); stepB(G, K, 20.5, 'KG2');
  // 3: K up. P pulls, L anchors
  walk(O, 20.4, 20.85, END.O + 4, A, { n: 2 }); O.turn(20.95, 1, 0.26); 
  chainPose(P, L, 21.12, 21.7, EA, A, -1, 'CP', { lean: 16 }); lay(P, 21.1, 10.4); lay(L, 21.1, 8); sit(O, 21.1, 21.85, END.O, A, 1); lay(O, 21.1, 8.6);
  K.turn(21.46, -1, 0.2); K.b(21.4, 21.66, { px: 808 }).foot('N', 21.38, 21.54, 796, B, { l: 12 }).foot('F', 21.5, 21.66, 822, B, { l: 12 }); chainPull(K, P, L, 21.95, 1.65, EA, A, B, -1, 'PK2', 'CP', { back: 492 }); lay(K, 21.75, 13, 23.6, 11);
  // G gives W a hand
  walk(G, 21.95, 22.3, 946, B, { n: 1 }); G.turn(22.45, 1, 0.26); rise(W, 21.4, 668); walk(W, 22.05, 23.0, 1044, C, { n: 4 }); W.turn(23.12, -1, 0.22); G.b(22.6, 22.9, { px: 848 }).foot('F', 22.55, 22.75, 834, B, { l: 12 }).foot('N', 22.7, 22.9, 860, B, { l: 12 }); stepB(W, G, 23.25, 'GW');
  // 4: G up. K pulls, P anchors
  L.b(23.65, 23.95, { px: END.L }).foot('F', 23.62, 23.8, END.L - 18, A, { l: 10 }).foot('N', 23.75, 23.95, END.L + 16, A, { l: 10 });
  chainPose(K, P, 23.95, 24.45, EA, A, -1, 'CK', { lean: 16 }); lay(K, 23.95, 10.4); lay(P, 23.95, 8);
  G.turn(24.2, -1, 0.2); G.b(24.14, 24.4, { px: 808 }).foot('N', 24.12, 24.28, 796, B, { l: 12 }).foot('F', 24.24, 24.4, 822, B, { l: 12 }); chainPull(G, K, P, 24.65, 1.6, EA, A, B, -1, 'KG3', 'CK', { seat: END.P }); lay(G, 24.45, 13, 26.25, 11); lay(P, 25.5, 8.6);
  // 5: W is the last one. G pulls, K anchors
  walk(W, 25.0, 25.35, 946, B, { n: 1 });
  chainPose(G, null, 26.35, 26.82, EA, A, -1, 'xG', { lean: 16 }); K.b(26.25, 26.6, { px: END.K - 8, py: up(K, A) + 5, lean: 0 }).foot('F', 26.25, 26.45, END.K - 18, A, { l: 10 }).foot('N', 26.4, 26.6, END.K + 16, A, { l: 10 }); lay(G, 26.2, 10.4); lay(K, 26.2, 8);
  g.CG5 = new Path(556, A - 250); K.hand('N', 26.42, 26.82, { g: 'CG5' }); G.hand('F', 26.42, 26.82, { g: 'CG5' });
  walk(W, 26.1, 26.5, 808, B, { n: 2 }); chainPull(W, G, null, 26.95, 1.65, EA, A, B, -1, 'GW2', null, { ret: 186, out: 28, sitAt: END.G }); G.hand('N', 28.46, 28.85, { r: [66, 44] }); W.rest(28.38, 28.8); K.rest(27.6, 28.0); lay(W, 26.6, 13, 28.55, 11);
  K.b(28.7, 29.0, { px: END.K }); lay(G, 28.3, 8.6); W.b(28.85, 29.15, { px: END.W + 4 }).foot('N', 28.8, 29.0, END.W - 10, A, { l: 10 }).foot('F', 28.95, 29.15, END.W + 20, A, { l: 10 });

  // ================================================= 4. together at the top: four stand and link arms, three sit between them, everyone with space around them
  const line = [T, L, K, W], xs = line.map((a) => END[a.id]), shY = (a) => A - a.SH - a.sp + 25; K.turn(29.0, -1, 0.3);
  line.forEach((a, i) => {
    const f = Math.sign(a.tr.f.last()[1]), l = i ? line[i - 1] : null, r = i < 3 ? line[i + 1] : null, yl = l ? (shY(a) + shY(l)) / 2 : shY(a), yr = r ? (shY(a) + shY(r)) / 2 : shY(a);
    const xl = l ? (xs[i] + xs[i - 1]) / 2 : xs[i] - 60, xr = r ? (xs[i] + xs[i + 1]) / 2 : xs[i] + 74;
    const hr = f > 0 ? 'N' : 'F', hl = f > 0 ? 'F' : 'N', d = i * 0.06; // the hand on the right / left of the screen
    const J = (t0, t1, dy) => { a.hand(hr, t0 + d, t1 + d, { w: [xr - 2, yr + dy], soft: !r }, { kind: r ? 'grip' : 'open' }); a.hand(hl, t0 + d, t1 + d, { w: [xl + 2, yl + dy], soft: !l }, { kind: l ? 'grip' : 'open' }); };
    J(30.1, 30.6, 70); J(30.72, 31.0, 80); J(31.02, 31.44, -90);                        // join hands, swing down, up!
    const H = up(a, A), hop = (t, h) => { a.tr.py.move(t - 0.28 + d, t - 0.06 + d, H + 30); a.tr.py.add(t + 0.2 + d, H - h); a.tr.py.add(t + 0.44 + d, H + 22); a.tr.py.add(t + 0.66 + d, H + 5); for (const [q, k] of [['N', 0], ['F', 0.03]]) a.foot(q, t - 0.04 + d + k, t + 0.42 + d + k, a.c['f' + q][0], A, { l: h + 6, tuck: 0.5 }); };
    hop(31.14, 34); a.b(30.75 + d, 31.0 + d, { lean: f * 4, ha: f * 10 }).k(31.4 + d, { lean: -f * 2, ha: -f * 12 }).k(31.9 + d, { lean: 0, ha: -f * 4 });
    const d2 = i * 0.17; a.tr.py.move(32.1 + d2, 32.26 + d2, H + 24); a.tr.py.add(32.46 + d2, H - 26); a.tr.py.add(32.66 + d2, H + 16); a.tr.py.add(32.86 + d2, H + 5); // a wave runs down the line
    for (const q of ['N', 'F']) a.foot(q, 32.26 + d2, 32.65 + d2, a.c['f' + q][0], A, { l: 30, tuck: 0.5 });
    a.b(33.5 + d, 34.0 + d, { ha: -f * 22, lean: -f * 2 });                                 // and they look up: there is more
    a.over.set(30.95, 1);
    if (i === 3) a.hand(hr, 33.4, 33.85, { w: [xr + 30, yr - 132], soft: 1 }, { kind: 'open' });
  });
  [O, P, G].forEach((a, i) => {
    const d = i * 0.09; a.hand('N', 30.5 + d, 30.95 + d, { r: [44, 58] }, { kind: 'fist' }).hand('N', 31.02 + d, 31.36 + d, { r: [14, -146] }, { kind: 'fist' }); a.b(30.7 + d, 31.0 + d, { lean: 3, ha: 8 }).k(31.4 + d, { lean: -4, ha: -16 }).k(31.9 + d, { lean: -3, ha: -10 });
    for (let k = 0; k < 4; k++) a.hand('N', 31.95 + d + k * 0.3, 32.22 + d + k * 0.3, { r: [k % 2 ? 2 : 32, -142] }, { kind: 'open' }); a.b(33.45 + d, 33.95 + d, { ha: -22, lean: -4 });
  });
  ev(30.6, 'clap', 0.6); ev(31.0, 'lift', 1); ev(31.55, 'land', 1); for (let i = 0; i < 4; i++) ev(32.3 + i * 0.17, 'note', i); ev(33.5, 'rise', 1); ev(36.9, 'home', 1);
  show.events.sort((a, b) => a[0] - b[0]);

  // ================================================= camera and light
  const cam = new Track(0), zoom = new Track(1), cx = new Track(640), warm = new Track(0), sun = new Track(760), glow = new Track(0);
  cam.move(15.9, 19.4, -215); cam.add(24.2, -470); cam.add(28.4, -640); cam.move(33.6, 36.85, -PERIOD);
  zoom.move(26.9, 30.4, 1.13); zoom.move(33.5, 35.4, 1); cx.move(26.9, 30.4, 438); cx.move(33.5, 35.4, 640);
  glow.move(17.5, 28.6, 1); glow.move(35.0, 35.9, 0); sun.move(18.5, 31.4, 128); warm.move(18.0, 29.5, 1); warm.move(35.0, 36.0, 0);
  const sweep = (t) => { for (const [a, b] of [[3.4, 8.4], [9.2, 14.6]]) if (t > a && t < b) return -0.35 + 1.75 * ((t - a) / (b - a)); return -1; };
  const eio = (a, b, t) => { const u = clamp((t - a) / (b - a), 0, 1); return u < 0.5 ? 8 * u * u * u * u : 1 - Math.pow(-2 * u + 2, 4) / 2; };
  show.frame = (t) => ({ cam: t < 36.1 ? cam.at(t) : lerp(-640, -PERIOD, lerp(eio(36.1, 39.35, t), ss(36.1, 39.35, t), 0.55)), zoom: zoom.at(t), cx: cx.at(t), warm: warm.at(t), sun: sun.at(t), glow: glow.at(t), sweep: sweep(t), print: t < 2 ? 1 - ss(0.45, 1.05, t) : 0 });

  clock.off = 0;
  // ================================================= drawing
  const cast = [T, O, W, P, L, K, G], order = [];
  const kneeG = { draw(S) { // the next painting's kneeling girl: her knee continues below the picture edge while the camera travels
    const s = G.state(0), n = S.n; G.p.leg(S, G.p.solve(s), 'F'); for (let i = n; i < S.n; i++) { const y = S.pos[i * 2 + 1]; S.pos[i * 2 + 1] = Math.max(y, 1573.5) - PERIOD; } } };
  show.draw = (S, t, f) => {
    if (f.cam > -1500) {
      order.length = 0; for (const a of cast) { const s = a.state(t); show.react(a, s); order.push([a.layer.at(t), a, a.p.solve(s)]); }
      order.sort((a, b) => a[0] - b[0]); for (const [, a, pose] of order) a.p.draw(S, pose);
      show.poses = order;
    }
    if (f.cam < -900) kneeG.draw(S);
    show.burst(S);
  };
  // ================================================= taps: a nod, a bounce and a puff of paper
  const now = () => performance.now() / 1000; const PAPER = [[217, 99, 46], [220, 188, 166], [89, 51, 75], [101, 157, 186], [160, 75, 49]];
  show.react = (a, s) => { for (const k of show.taps) { if (k.a !== a) continue; const u = now() - k.t0; if (u < 0 || u > 1.1) continue; const e = Math.exp(-3.4 * u) * Math.sin(u * 15); s.ha += e * 20; s.lean += e * 4; s.py += e * 9; } };
  show.burst = (S) => { for (const k of show.taps) { const u = now() - k.t0; if (u < 0 || u > 1.1) continue; S.a = 255 * (1 - ss(0.55, 1.1, u)); for (let i = 0; i < 12; i++) { const an = i * 0.5236 + k.s, sp = 150 + 70 * ((i * 7) % 5) / 4, x = k.x + Math.cos(an) * sp * (1 - Math.exp(-3 * u)), y = k.y + Math.sin(an) * sp * (1 - Math.exp(-3 * u)) + 150 * u * u, r = 7 + (i % 3) * 2, q = an * 2 + u * 9, c = PAPER[i % 5], w = Math.abs(Math.cos(u * 8 + i)) * 0.8 + 0.2; const p = (dx, dy) => [x + (dx * Math.cos(q) - dy * w * Math.sin(q)) * r, y + (dx * Math.sin(q) + dy * w * Math.cos(q)) * r]; const a = p(-1, -0.7), b = p(1, -0.7), d = p(1, 0.7), e = p(-1, 0.7); S.tri(a[0], a[1], b[0], b[1], d[0], d[1], c); S.tri(a[0], a[1], d[0], d[1], e[0], e[1], c); } } S.a = 255; show.taps = show.taps.filter((k) => now() - k.t0 < 1.2); };
  show.tap = (x, y, t) => { let best = null, bd = 95; for (const a of cast) { const s = a.state(t), h = a.headAt(t); for (const [px, py] of [h, [s.px, s.py], [(h[0] + s.px) / 2, (h[1] + s.py) / 2], [s.fN[0], s.fN[1] - 40]]) { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = a; } } } if (!best) return null; const h = best.headAt(t); show.taps.push({ a: best, t0: now(), x: h[0], y: h[1] - 20, s: Math.random() * 6 }); return best.id; };
  // dev check: personal space. Any of these lasting longer than 0.3 s is reported (walking past someone is quicker than that):
  // hips closer than 92, a head or a hand at somebody else's hips, anyone close behind a person who is bent over or kneeling
  show.spacing = (dt = 0.05) => { const open = new Map(), out = []; const hit = (k, t, v) => { const o = open.get(k); if (o && t - o[1] < dt * 1.6) { o[1] = t; o[2] = Math.min(o[2], v); } else { if (o && o[1] - o[0] > 0.3) out.push([k, ...o]); open.set(k, [t, t, v]); } };
    for (let t = 1.2; t < 36; t += dt) { const P = cast.map((a) => { const s = a.state(t), Z = a.p.solve(s); return { id: a.id, hip: Z.J.spine[0], head: Z.head, h: [Z.J.armN[2], Z.J.armF[2]], s, low: s.py > (a.c0 || 0) }; });
      for (const a of P) for (const b of P) if (a !== b) { const D = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), hh = D(a.hip, b.hip);
        if (a.id < b.id && hh < 92) hit('hips ' + a.id + b.id, t, Math.round(hh)); const x = D(a.head, b.hip); if (x < 66) hit('head ' + a.id + ' at hips ' + b.id, t, Math.round(x)); for (const h of a.h) { const y = D(h, b.hip); if (y < 50) hit('hand ' + a.id + ' at hips ' + b.id, t, Math.round(y)); }
        const bk = (b.hip[0] - a.hip[0]) * Math.sign(b.s.f || 1); if (b.s.lean * Math.sign(b.s.f || 1) > 34 && bk > 0 && bk < 140 && Math.abs(a.hip[1] - b.hip[1]) < 130) hit(a.id + ' close behind bent ' + b.id, t, Math.round(bk)); } }
    for (const [k, o] of open) if (o[1] - o[0] > 0.3) out.push([k, ...o]); return out.sort((a, b) => a[1] - b[1]); };
  // dev check: how far any held hand or planted foot misses its target
  show.audit = (dt = 1 / 30) => { const bad = []; for (let t = 0; t < DUR; t += dt) for (const a of cast) { const s = a.state(t), Z = a.p.solve(s); for (const q of ['N', 'F']) { const h = Z.J['arm' + q][2], k = Math.hypot(h[0] - s['h' + q][0], h[1] - s['h' + q][1]); if (s['h' + q][2] > 0.99 && k > 2.5) bad.push([+t.toFixed(2), a.id, 'hand' + q, Math.round(k)]); const f = Z.J['leg' + q][2], m = Math.hypot(f[0] - s['f' + q][0], f[1] - s['f' + q][1]); if (m > (s['f' + q][3] ? 14 : 2.5)) bad.push([+t.toFixed(2), a.id, (s['f' + q][3] ? 'swinging foot' : 'planted foot') + q, Math.round(m)]); } } return bad; };
  show.jumps = (dt = 1 / 60) => { const out = []; let prev = null; for (let t = 0.5; t < 38.5; t += dt) { const cur = cast.map((a) => { const Z = a.p.solve(a.state(t)), J = Z.J; return [J.spine[0], J.spine[2], Z.head, J.armN[1], J.armN[2], J.armF[1], J.armF[2], J.legN[1], J.legN[2], J.legF[1], J.legF[2]]; }); if (prev) cur.forEach((c, i) => c.forEach((p, j) => { const d = Math.hypot(p[0] - prev[i][j][0], p[1] - prev[i][j][1]); out.push([t, cast[i].id, j, d]); })); prev = cur; } return out; };
  return show;
}
