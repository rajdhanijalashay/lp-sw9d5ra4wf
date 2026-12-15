import * as THREE from 'three';
import { createMural, DUR, ASPECT } from './mural.js';
import { createAudio } from './audio.js';
import { createTracker } from './tracker.js';
import { createMatcher } from './match.js';
import { createPost } from './post.js';

const q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), LENS = 0.81; // focal length / long side of a typical phone main camera; the tracker corrects the rest
let mural = null, audio = null, ar = null;
const icon = (on) => { $('waves').setAttribute('d', on ? 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11' : 'M16 9l5 6M21 9l-5 6'); $('mute').setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); };

async function openCamera(video) {
  const ask = (v) => navigator.mediaDevices.getUserMedia({ audio: false, video: v });
  let stream; try { stream = await ask({ facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }); }
  catch (e) { if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw e; await new Promise((r) => setTimeout(r, 500)); stream = await ask({ facingMode: 'environment' }).catch(() => ask(true)); } // busy camera or odd limits: ask for less
  video.srcObject = stream; await new Promise((res, rej) => { const k = setTimeout(() => rej(new Error('no picture')), 12000); const ok = () => { if (video.videoWidth) { clearTimeout(k); res(); } }; video.onloadeddata = ok; video.onresize = ok; video.play().then(ok, () => {}); });
  return stream;
}

function build() { // video behind, 3D canvas in front, both covering the screen
  const box = $('ar'), video = document.createElement('video'); box.innerHTML = ''; for (const a of ['playsinline', 'webkit-playsinline', 'muted', 'autoplay']) video.setAttribute(a, ''); video.muted = true; box.append(video);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' }); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0, 0); box.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.02, 50), holder = new THREE.Group(); holder.matrixAutoUpdate = false; holder.visible = false; holder.add(mural.group); scene.add(holder);
  const fit = () => { const w = box.clientWidth, h = box.clientHeight, vw = video.videoWidth || w, vh = video.videoHeight || h, k = Math.max(w / vw, h / vh); renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h); camera.aspect = w / h; camera.fov = (2 * Math.atan(h / 2 / (LENS * Math.max(vw, vh) * k)) * 180) / Math.PI; camera.updateProjectionMatrix(); camera.userData = { w, h }; };
  for (const e of ['resize', 'orientationchange']) addEventListener(e, () => setTimeout(fit, 80)); video.addEventListener('resize', fit);
  return { box, video, renderer, scene, camera, holder, fit };
}

async function start() {
  for (const i of ['err', 'retry', 'nocam']) $(i).style.display = 'none'; $('status').style.display = '';
  try { if (!mural) { mural = await createMural({}); audio = createAudio(mural.show.events); } } catch { return fail('The mural did not finish loading. Check your connection, then tap Try again.'); }
  if (q.has('fakecam')) await (await import('./dev-fakecam.js')).installFakeCam();
  if (!navigator.mediaDevices?.getUserMedia) return fail('This browser cannot open the camera here. Open this page in Safari or Chrome.');
  if (!ar) ar = build(); const { box, video, renderer, scene, camera, holder, fit } = ar;
  let stream; try { stream = await openCamera(video); } catch (e) {
    return fail(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'The camera is blocked for this page. Allow it in your browser settings, then tap Try again.' : 'The camera did not start. Close other apps that use it, then tap Try again.');
  }
  fit(); const tracker = createTracker({ video, container: box, camera, aspect: ASPECT });
  const matcher = createMatcher(mural.print, ASPECT), post = createPost(renderer), plain = q.has('plain'); if (!plain) mural.uniforms.uOver.value = 0.02; let seen = -1, matchMs = 0; // ?plain: no blending, for comparison
  let tracking = false, lostAt = -1e9, fade = 0, t = 0, ever = false, ms = 0, frames = 0; const clock = new THREE.Clock(), t0 = performance.now();
  $('intro').style.display = 'none'; $('hint').style.display = 'block'; $('hud').style.display = 'flex'; $('sound').style.display = 'block';
  addEventListener('pointerdown', () => { audio.unlock(); $('sound').style.display = 'none'; icon(true); }, { once: true, capture: true }); // browsers only allow sound after a tap
  const ray = new THREE.Raycaster(), plane = mural.group.children[0];
  addEventListener('pointerdown', (ev) => {
    if (!tracking || fade < 1 || ev.target.closest('#hud')) return; const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera); const h = ray.intersectObject(plane, false)[0];
    if (h && mural.tap(h.uv.x, 1 - h.uv.y)) audio.tap();
  });
  // back from another app: some phones stop the camera, so open it again
  document.addEventListener('visibilitychange', async () => { if (document.hidden) { audio.setActive(false); return; } clock.getDelta(); const tr = stream.getVideoTracks()[0]; if (!tr || tr.readyState === 'ended' || tr.muted) { try { stream = await openCamera(video); fit(); } catch { fail('The camera stopped. Tap Try again.'); } } else video.play().catch(() => {}); });
  if (window.__fakecam) window.__tracker = tracker;
  if (q.has('nofinder')) tracker.useFinder = false; // dev: exercise the backup
  setTimeout(() => { if (!ever && !document.hidden) import('./backup.js').then((b) => b.startBackup(video, tracker, camera, () => ever)).catch((e) => console.warn("backup tracker:", e && e.message)); }, q.has('nofinder') ? 500 : 12000);
  // dev: distance between overlay corners and the simulated print's corners, % of the print width
  const check = () => { const f = window.__fakecam, w = innerWidth, h = innerHeight, k = Math.max(w / f.vw, h / f.vh); const R = tracker.raw, rd = (i) => R.gray[(((i * 20 + 10) * R.gh) / f.vh | 0) * R.gw + ((8 * R.gw) / f.vw | 0)] > 128; let id = 0; for (let i = 0; i < 12; i++) if (rd(i)) id |= 1 << i; const cs = f.log.get(id); if (!cs || !holder.visible) return null; const F = cs.map(([x, y]) => [(x - f.vw / 2) * k + w / 2, (y - f.vh / 2) * k + h / 2]), pw = Math.hypot(F[1][0] - F[0][0], F[1][1] - F[0][1]); return [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y], i) => { const v = new THREE.Vector3(x, y * ASPECT, 0).applyMatrix4(holder.matrixWorld).project(camera); return +((100 * Math.hypot((v.x * 0.5 + 0.5) * w - F[i][0], (0.5 - v.y * 0.5) * h - F[i][1])) / pw).toFixed(2); }); };
  // dev: show the still print as overlay and compare it with the camera's own view of it, just inside the border and all over
  if (window.__fakecam) window.__probe = () => {
    const w = box.clientWidth, h = box.clientHeight, kk = Math.max(w / video.videoWidth, h / video.videoHeight), gl = renderer.getContext(), D = renderer.getPixelRatio(), F = tracker.frame; if (!F) return null;
    const snap = (on) => { const o = new Uint8Array(w * D * h * D * 4), keep = mural.uniforms.uLight.value.map((v) => v.clone()), f0 = mural.uniforms.uFeather.value; mural.setOpacity(1); mural.setTime(0); if (!on) { mural.setLight([0, 1, 2].map(() => [1, 0, 0, 0, 0, 0, 0, 0, 0])); mural.uniforms.uFeather.value = 0; mural.uniforms.uOver.value = 0; renderer.render(scene, camera); mural.uniforms.uOver.value = plain ? 0 : 0.02; } else { const k = Math.max(w / F.gw, h / F.gh); post.render(scene, camera, Math.min(2.2, matcher.sigma * k * 0.85), matcher.grain, k); } gl.readPixels(0, 0, w * D, h * D, gl.RGBA, gl.UNSIGNED_BYTE, o); keep.forEach((v, i) => mural.uniforms.uLight.value[i].copy(v)); mural.uniforms.uFeather.value = f0; return o; };
    const A = snap(false), B = snap(true), P = (x, y) => { const v = new THREE.Vector3(x, y, 0).applyMatrix4(holder.matrixWorld).project(camera); return [(v.x * 0.5 + 0.5) * w, (0.5 - v.y * 0.5) * h]; };
    const ov = (o, x, y, r) => { const m = [0, 0, 0]; let n = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const X = Math.round(x * D + a * D), Y = h * D - 1 - Math.round(y * D + b * D), k = (Y * w * D + X) * 4; for (let q = 0; q < 3; q++) m[q] += o[k + q]; n++; } return m.map((v) => v / n); };
    const cam = (x, y, r) => { const s = F.gw / video.videoWidth / kk, m = [0, 0, 0]; let n = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const X = Math.round((x + a - w / 2) * s + F.gw / 2), Y = Math.round((y + b - h / 2) * s + F.gh / 2), k = (Y * F.gw + X) * 4; for (let q = 0; q < 3; q++) m[q] += F.rgb[k + q]; n++; } return m.map((v) => v / n); };
    const test = (pts) => { const a = [], b = []; for (const [x, y] of pts) { const [u, v] = P(x, y); if (u < 8 || v < 8 || u > w - 8 || v > h - 8) continue; const c = cam(u, v, 4), e = (o) => { const t = ov(o, u, v, 4); return (Math.abs(t[0] - c[0]) + Math.abs(t[1] - c[1]) + Math.abs(t[2] - c[2])) / 3; }; a.push(e(A)); b.push(e(B)); } const st = (z) => [z.reduce((p, q) => p + q, 0) / z.length, z.sort((p, q) => p - q)[Math.floor(z.length * 0.95)]].map((v) => +v.toFixed(1)); return { n: a.length, before: st(a), after: st(b) }; };
    const rim = [], all = [], i = 0.47, j = ASPECT / 2 - 0.03; for (let k = -24; k <= 24; k++) { const f = k / 24; rim.push([f * i, j], [f * i, -j], [i, f * j], [-i, f * j]); } for (let a = -9; a <= 9; a++) for (let b = -11; b <= 11; b++) all.push([a / 20, (b / 24) * ASPECT]);
    return { rim: test(rim), all: test(all) };
  };
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1), a = performance.now(), m = tracker.update(); ms += (performance.now() - a - ms) * 0.05;
    if (m) { holder.matrix.copy(m); holder.matrixWorldNeedsUpdate = true; }
    if (!!m !== tracking) { tracking = !!m; holder.visible = tracking; audio.setActive(tracking); $('hint').style.display = tracking ? 'none' : 'block'; if (tracking) { ever = true; if (a - lostAt > 2500) { fade = 0; t = parseFloat(q.get('t0') || 0); audio.reset(); } } else { lostAt = a; matcher.reset(); seen = -1; } }
    if (tracking) { fade = Math.min(1, fade + dt / 0.45); mural.setOpacity(fade * fade * (3 - 2 * fade)); if (fade >= 1) { t = (t + dt) % DUR; audio.tick(t); } mural.setTime(t); }
    const F = tracking && !plain ? tracker.frame : null; if (F && (seen < 0 || F.n >= seen + 8)) { const b = performance.now(); if (matcher.update(F.rgb, F.gray, F.gw, F.gh, F.m, F.C)) { mural.setLight(matcher.params); seen = F.n; } matchMs += (performance.now() - b - matchMs) * 0.2; }
    if (!plain && tracker.raw.gw) { const c = Math.max(box.clientWidth / tracker.raw.gw, box.clientHeight / tracker.raw.gh) * renderer.getPixelRatio(); mural.uniforms.uOut.value = 0.7 * c; mural.uniforms.uFeather.value = Math.max(1.5, 1.5 * c); } // in screen pixels, from the size of one camera pixel
    if (plain || !tracking) renderer.render(scene, camera); else { const k = Math.max(box.clientWidth / tracker.raw.gw, box.clientHeight / tracker.raw.gh); post.render(scene, camera, Math.min(2.2, matcher.sigma * k * 0.85), matcher.grain, k); } frames++; if (window.__fakecam) { window.__arc = check(); window.__arp = holder.visible ? [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].flatMap(([x, y]) => { const v = new THREE.Vector3(x, y * ASPECT, 0).applyMatrix4(holder.matrixWorld).project(camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; }) : null; } window.__ar = { matchMs, sigma: matcher.sigma, grain: matcher.grain, light: matcher.params, tracking, t, fade, ms, q: tracker.quality, fps: (frames * 1000) / (performance.now() - t0), video: [video.videoWidth, video.videoHeight] };
  });
  $('mute').onclick = (e) => { e.stopPropagation(); if (!$('mute').dataset.on) { $('mute').dataset.on = 1; icon(true); return; } icon(audio.toggle()); };
  $('replay').onclick = () => { t = 0; audio.reset(); };
}
function fail(msg) { $('intro').style.display = 'flex'; $('status').style.display = 'none'; $('err').style.display = 'block'; $('err').textContent = msg; $('retry').style.display = 'inline-block'; $('nocam').style.display = 'inline'; }
$('retry').addEventListener('click', () => { if (window.__booted) start(); });
window.__booted = true;
start(); // scanning the QR code opens this page and the camera comes up by itself
