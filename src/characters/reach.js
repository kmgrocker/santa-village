// Two-bone arms: put a hand exactly on a point (a gift, a dog's collar)
// Both rigs hang the arm down -Y and bend the elbow about X, negative angles fold it forward.
import * as THREE from 'three';
import { clamp } from '../core/helpers.js';

const _u0 = new THREE.Vector3(),
  _p0 = new THREE.Vector3(),
  _x0 = new THREE.Vector3(),
  _u1 = new THREE.Vector3(),
  _p1 = new THREE.Vector3(),
  _x1 = new THREE.Vector3(),
  _m0 = new THREE.Matrix4(),
  _m1 = new THREE.Matrix4();
// target and pole are relative to the shoulder; pole is the way the elbow points.
// Writes the shoulder rotation into outQ and returns the elbow angle.
export function solveArm(outQ, target, upper, fore, pole) {
  const d = clamp(target.length(), 0.12, upper + fore - 0.004);
  const inner = Math.acos(clamp((upper * upper + fore * fore - d * d) / (2 * upper * fore), -1, 1));
  const elbow = inner - Math.PI;
  _u0.set(0, -upper - fore * Math.cos(elbow), -fore * Math.sin(elbow)).normalize();
  _p0.set(0, -1, 0).addScaledVector(_u0, _u0.y).normalize();
  _u1.copy(target).normalize();
  _p1.copy(pole).addScaledVector(_u1, -pole.dot(_u1)).normalize();
  _m0.makeBasis(_x0.crossVectors(_u0, _p0), _u0, _p0);
  _m1.makeBasis(_x1.crossVectors(_u1, _p1), _u1, _p1);
  outQ.setFromRotationMatrix(_m1.multiply(_m0.transpose()));
  return elbow;
}
