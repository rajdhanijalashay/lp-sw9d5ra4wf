// Backup only: if the built-in tracker has not found the print after a while, MindAR is loaded and its rough pose is offered as a starting point.
import { Matrix4 } from 'three';
export async function startBackup(video, tracker, camera, isDone) {
  const { Controller } = await import('./vendor/mindar-image.prod.js');
  const w = (video.width = video.videoWidth), h = (video.height = video.videoHeight), c = new Controller({ inputWidth: w, inputHeight: h, maxTrack: 1, filterMinCF: 0.001, filterBeta: 1000, warmupTolerance: 2, missTolerance: 6,
    onUpdate: (d) => { if (d.type !== 'updateMatrix') return; const m = d.worldMatrix; if (!m) { tracker.coarse = null; return; }
      const M = new Matrix4().fromArray(m).multiply(post), e = M.elements, p = c.getProjectionMatrix(), f = (p[5] * h) / 2, k = Math.max(camera.userData.w / w, camera.userData.h / h), mine = (camera.projectionMatrix.elements[5] * camera.userData.h) / 2 / k;
      const z = mine / f; e[2] *= z; e[6] *= z; e[10] *= z; e[14] *= z; tracker.coarse = e; } }); // same view, our lens
  const r = await fetch('targets.mind'); if (!r.ok) return; const { dimensions } = c.addImageTargetsFromBuffer(await r.arrayBuffer()); const [tw, th] = dimensions[0];
  const post = new Matrix4().makeTranslation(tw / 2, th / 2, 0).scale({ x: tw, y: tw, z: tw });
  await c.dummyRun(video); c.processVideo(video); const k = setInterval(() => { if (isDone()) { clearInterval(k); tracker.coarse = null; c.stopProcessVideo(); } }, 500);
}
