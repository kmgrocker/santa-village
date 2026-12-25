// Per-frame world updates
import * as THREE from 'three';
import { C, clock, damp, rnd, times } from '../core/helpers.js';
import { Q } from '../core/quality.js';
import { PR, applySize, camera, setPixelRatio } from '../core/renderer.js';
import { drawClockFace } from '../world/textures.js';
import { T, TREE } from '../world/layout.js';
import { SKY } from '../world/sky.js';
import { BULB_MAT } from '../world/instanced.js';
import { ZERO_M, _ee, _pp, _qq, _ss } from '../characters/rig.js';
import { GIFTV } from '../characters/giftModels.js';
import { GAME, GIFTS } from './state.js';
import { fx } from './particles.js';
import { FINALE } from './finale.js';
import { updateClockHUD } from '../ui/hud.js';

const _gm = new THREE.Matrix4();
export function giftStep(t) {
  for (const g of GIFTS) {
    const i = g.i;
    const show = g.state === 'ground' || g.state === 'imp';
    if (!show) {
      // given: it is in somebody's hands
      const H = g.hold;
      if (H && H.k > 0.01 && !g.keeper?.hidden && !g.keeper?.unseen) {
        _gm.compose(H.p, _qq.setFromEuler(_ee.set(0, H.yaw, H.tilt)), _ss.set(H.w * H.k, H.h * H.k, H.w * H.k));
        GIFTV.box.setMatrixAt(i, _gm);
        GIFTV.rib.setMatrixAt(i, _gm);
        GIFTV.beam.setMatrixAt(i, ZERO_M);
        continue;
      }
      GIFTV.box.setMatrixAt(i, ZERO_M);
      GIFTV.rib.setMatrixAt(i, ZERO_M);
      GIFTV.beam.setMatrixAt(i, ZERO_M);
      continue;
    }
    const s = g.scale;
    const bob = g.state === 'ground' ? 0.12 + Math.sin(t * 2 + g.bob) * 0.06 : 0;
    _gm.compose(
      _pp.set(g.x, g.y + s * g.tall * 0.5 + bob, g.z),
      _qq.setFromEuler(_ee.set(0.12 * Math.sin(t + g.bob), t * 0.6 + g.bob, 0)),
      _ss.set(s, s * g.tall, s),
    );
    GIFTV.box.setMatrixAt(i, _gm);
    GIFTV.rib.setMatrixAt(i, _gm);
    const bh = g.state === 'ground' ? (g.revealed ? 9 : 6.5) : 3.5;
    const bw = (g.revealed ? 1.15 : 0.85) * (0.9 + Math.sin(t * 3 + g.bob) * 0.1);
    _gm.compose(_pp.set(g.x, g.y, g.z), _qq.setFromEuler(_ee.set(0, t * 0.3 + g.bob, 0)), _ss.set(bw, bh, bw));
    GIFTV.beam.setMatrixAt(i, _gm);
    if (g.state === 'ground' && times(4.8) && Math.hypot(g.x - camera.position.x, g.z - camera.position.z) < 40)
      fx(
        g.x + rnd(-0.5, 0.5),
        g.y + rnd(0.2, 1.2),
        g.z + rnd(-0.5, 0.5),
        0,
        rnd(0.3, 0.8),
        0,
        C('#ffe2a0').multiplyScalar(2),
        0.07,
        1.2,
        0,
        0.5,
      );
  }
  for (const m of [GIFTV.box, GIFTV.rib, GIFTV.beam]) m.instanceMatrix.needsUpdate = true;
}
export function treeStep() {
  GAME.lit = damp(GAME.lit, GAME.litTarget, 0.9, clock.dt);
  BULB_MAT.uniforms.uLit.value = GAME.lit;
  BULB_MAT.uniforms.uFlash.value = damp(BULB_MAT.uniforms.uFlash.value, 0, 2.5, clock.dt);
  TREE.light.intensity = 3 + GAME.lit * 13;
  TREE.pool.material.opacity = 0.08 + GAME.lit * 0.085;
  SKY.mesh.material.uniforms.uGlow.value = GAME.lit * 0.12;
  const target = GAME.mode === 'finale' && FINALE.chimes > 0 ? 60 : GAME.minutes;
  if (Math.abs(GAME.clockShown - target) > 0.05) {
    GAME.clockShown = GAME.clockShown < 0 ? target : damp(GAME.clockShown, target, 2.2, clock.dt);
    if (Math.abs(GAME.clockShown - target) < 0.08) GAME.clockShown = target;
    drawClockFace(T, GAME.clockShown);
    updateClockHUD();
  }
  TREE.star.rotation.y += clock.dt * 0.4;
}
// Dynamic resolution keeps the frame rate steady.
// A step up that costs too much is undone, and that level is left alone for a while. Without that the
// picture keeps switching between two sizes, and every switch is a hitch.
const PERF = {
  acc: 0,
  n: 0,
  start: 0,
  good: 0, // smooth checks in a row
  before: 0, // the ratio before the last step up, while it is on trial
  ceiling: Infinity,
  retryAt: 0,
  wait: 30000,
};
const LOWEST = 0.72,
  CHECK = 2500;
export function perfStep(now) {
  if (!PERF.start) PERF.start = now; // loading time does not count
  PERF.acc += clock.dt;
  PERF.n++;
  if (now - PERF.start < CHECK) return;
  const fps = PERF.n / PERF.acc,
    enough = PERF.n > 20; // fewer: the tab was hidden
  PERF.acc = 0;
  PERF.n = 0;
  PERF.start = now;
  if (!enough) return;
  const next = nextRatio(PERF, fps, PR, Math.min(window.devicePixelRatio || 1, Q.maxPR), now);
  if (next === PR) return;
  setPixelRatio(next);
  applySize();
}
export function nextRatio(P, fps, ratio, most, now) {
  const before = P.before;
  P.before = 0;
  P.good = fps > 57 ? P.good + 1 : 0;
  if (before && fps < 54) {
    P.ceiling = ratio;
    P.retryAt = now + P.wait;
    P.wait = Math.min(P.wait * 2, 600000);
    return before;
  }
  if (fps < 40) return Math.max(LOWEST, ratio - 0.15);
  if (P.good < 3 || ratio > most - 0.05) return ratio;
  const up = Math.min(most, ratio + 0.1);
  if (up > P.ceiling - 0.01 && now < P.retryAt) return ratio;
  P.good = 0;
  P.before = ratio;
  return up;
}
