// Camera
import * as THREE from 'three';
import { clamp, clock, damp, dampAngle, lerp, smoothstep, wrapAngle } from '../core/helpers.js';
import { camera } from '../core/renderer.js';
import { TREE } from '../world/layout.js';
import { SANTA } from '../characters/santa.js';
import { nearObs } from '../sim/navigation.js';
import { GAME } from '../game/state.js';
import { FINALE } from '../game/finale.js';
import { INPUT } from '../core/input.js';
import { introCamera } from './intro.js';
import { HANDOVER } from '../game/handover.js';

export const CAM = { yaw: Math.PI, pitch: 0.3, dist: 7.6, tx: 0, ty: 1.7, tz: 0, manualT: 0, curDist: 7.6 };
const _cp = new THREE.Vector3(),
  _ct = new THREE.Vector3();
// 1 when the camera has a clear line at this angle, less when a wall is in the way
export const clearView = (x, z, yaw, d = 3.9) =>
  camCollide(x, 1.3, z, x + Math.sin(yaw) * d, 1.9, z + Math.cos(yaw) * d);
function camCollide(tx, ty, tz, px, py, pz) {
  const L = Math.hypot(px - tx, py - ty, pz - tz);
  const n = Math.ceil(L / 0.35);
  let ok = 1;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const x = lerp(tx, px, t),
      y = lerp(ty, py, t),
      z = lerp(tz, pz, t);
    for (const o of nearObs(x, z)) {
      if (!o.cam) continue;
      if (o.t === 0 && x > o.x0 - 0.3 && x < o.x1 + 0.3 && z > o.z0 - 0.3 && z < o.z1 + 0.3 && y < o.h + 0.5)
        return Math.max(0.15, (i - 1) / n) * ok;
    }
  }
  return 1;
}
let titleA = 0;
export function cameraStep(t) {
  if (GAME.mode === 'title' || GAME.mode === 'loading') {
    titleA += clock.dt * 0.035;
    const r = 46,
      a = Math.PI * 0.5 + Math.sin(titleA) * 0.85;
    camera.position.set(TREE.x + Math.cos(a) * r, 13 + Math.sin(titleA * 1.3) * 2, TREE.z + Math.sin(a) * r);
    camera.lookAt(TREE.x - 4, 9, TREE.z - 6);
    return;
  }
  if (GAME.mode === 'intro') {
    introCamera();
    return;
  }
  if (GAME.mode === 'finale' || GAME.mode === 'ending') {
    finaleCamera(t);
    return;
  }
  CAM.manualT -= clock.dt;
  const sp = Math.hypot(SANTA.vx, SANTA.vz);
  if (CAM.manualT < 0 && sp > 1.0 && INPUT.y > -0.2)
    CAM.yaw = dampAngle(CAM.yaw, SANTA.heading + Math.PI, 0.9 * clamp(sp / 4, 0.3, 1), clock.dt);
  // swing round to the side and closer while a gift is handed over, then back to where the player had it
  const V = HANDOVER.view,
    side = smoothstep(0, 1, V.k),
    yaw = CAM.yaw + wrapAngle(V.yaw - CAM.yaw) * side,
    pitch = lerp(CAM.pitch, 0.13, side);
  CAM.tx = damp(CAM.tx, lerp(SANTA.x, V.x, side), 10, clock.dt);
  CAM.tz = damp(CAM.tz, lerp(SANTA.z, V.z, side), 10, clock.dt);
  CAM.ty = damp(CAM.ty, lerp(SANTA.y + 1.75, V.y, side), 8, clock.dt);
  const d = lerp(CAM.dist, V.d, side);
  const cp = Math.cos(pitch);
  let px = CAM.tx + Math.sin(yaw) * cp * d,
    py = CAM.ty + Math.sin(pitch) * d,
    pz = CAM.tz + Math.cos(yaw) * cp * d;
  const k = camCollide(CAM.tx, CAM.ty, CAM.tz, px, py, pz);
  CAM.curDist = damp(CAM.curDist, d * k, k < CAM.curDist / d ? 20 : 3, clock.dt);
  const dd = CAM.curDist;
  const lift = clamp((d - dd) / d, 0, 1) * 1.6;
  px = CAM.tx + Math.sin(yaw) * cp * dd;
  py = Math.max(0.5, CAM.ty + Math.sin(pitch) * dd + lift);
  pz = CAM.tz + Math.cos(yaw) * cp * dd;
  camera.position.set(px, py, pz);
  camera.lookAt(CAM.tx, CAM.ty + 0.25, CAM.tz);
}
function lookFrom(px, py, pz, lx, ly, lz, k = 2.5) {
  _cp.set(px, py, pz);
  _ct.set(lx, ly, lz);
  camera.position.lerp(_cp, 1 - Math.exp(-k * clock.dt));
  if (!camera.userData.look) camera.userData.look = _ct.clone();
  camera.userData.look.lerp(_ct, 1 - Math.exp(-k * clock.dt));
  camera.lookAt(camera.userData.look);
}
function finaleCamera(t) {
  const ft = GAME.finaleT;
  if (FINALE.flight) {
    const F = FINALE.flight;
    const u = clamp(Math.pow(F.t, 1.15), 0, 0.999);
    const p = F.curve.getPointAt(u),
      tn = F.curve.getTangentAt(u);
    if (F.t < 0.58) {
      const sx = -tn.z,
        sz = tn.x;
      lookFrom(
        p.x - tn.x * 9 + sx * 3.5,
        p.y + 2.6,
        p.z - tn.z * 9 + sz * 3.5,
        p.x + tn.x * 4,
        p.y + 0.4,
        p.z + tn.z * 4,
        4,
      );
    } else {
      if (!F.cut) {
        F.cut = true;
        camera.position.set(-25, 2.2, 9);
        camera.userData.look = p.clone();
      }
      camera.userData.look.lerp(p, 1 - Math.exp(-6 * clock.dt));
      camera.lookAt(camera.userData.look);
    }
    return;
  }
  if (ft < 6.5) lookFrom(0, 3.4, 31, 0, 10, -6, 1.2);
  else if (ft < 21) lookFrom(0, 5, 32 - (ft - 6.5) * 0.2, 0, 14.5, -4, 0.8);
  else {
    const a = Math.PI * 0.5 - (ft - 21) * 0.06;
    lookFrom(TREE.x + Math.cos(a) * 34, 8 + (ft - 21) * 0.35, TREE.z + Math.sin(a) * 34, 0, 15, -3, 1.2);
  }
}
