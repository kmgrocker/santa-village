// ---- Wish Sparks: a delivered gift becomes light that flies to the tree ----
import * as THREE from 'three';
import { C, V3, clamp, clock, rnd, smoothstep, times } from '../core/helpers.js';
import { camera, scene } from '../core/renderer.js';
import { T, TREE } from '../world/layout.js';
import { GAME } from './state.js';
import { fx, fxBurst } from './particles.js';
import { AUDIO } from '../audio/audio.js';

export const SPARKS = [];
export function launchSpark(fromX, fromY, fromZ, onArrive) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: T.glow,
      color: C('#ffe3a0'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  sp.scale.setScalar(1.6);
  scene.add(sp);
  const lvl = clamp(GAME.litTarget / 5, 0.05, 1);
  const y = TREE.baseY + lvl * (TREE.H - TREE.baseY);
  const ang = Math.atan2(fromZ - TREE.z, fromX - TREE.x);
  const r = TREE.rAt(y) * 0.9;
  const to = V3(TREE.x + Math.cos(ang) * r, y, TREE.z + Math.sin(ang) * r);
  const from = V3(fromX, fromY, fromZ);
  const mid = from.clone().lerp(to, 0.5);
  mid.y = Math.max(from.y, to.y) + 7;
  SPARKS.push({ sp, from, mid, to, t: 0, dur: 2.4, onArrive });
  AUDIO.spark();
}
export function sparkStep() {
  for (let i = SPARKS.length - 1; i >= 0; i--) {
    const s = SPARKS[i];
    s.t += clock.dt / s.dur;
    const u = smoothstep(0, 1, s.t);
    const a = s.from.clone().lerp(s.mid, u),
      b = s.mid.clone().lerp(s.to, u),
      p = a.lerp(b, u);
    s.sp.position.copy(p);
    // dimmer close to the camera, or bloom whites out the screen as it flies past
    const far = smoothstep(4, 18, camera.position.distanceTo(p));
    s.sp.material.color.set('#ffe3a0').multiplyScalar(0.5 + 3.5 * far);
    s.sp.scale.setScalar((1.4 + Math.sin(s.t * 40) * 0.25) * (0.45 + 0.55 * far));
    for (let k = times(180); k > 0; k--)
      fx(
        p.x,
        p.y,
        p.z,
        rnd(-0.6, 0.6),
        rnd(-0.6, 0.3),
        rnd(-0.6, 0.6),
        C('#ffd27a').multiplyScalar(rnd(1.5, 3)),
        rnd(0.08, 0.18),
        rnd(0.5, 1.1),
        0.6,
        1,
      );
    if (s.t >= 1) {
      fxBurst(p.x, p.y, p.z, 90, C('#ffe2a0').multiplyScalar(3), 4.5, 0.2, 1.3, 1.5, 1.4);
      scene.remove(s.sp);
      s.sp.material.dispose();
      SPARKS.splice(i, 1);
      s.onArrive && s.onArrive();
    }
  }
}
