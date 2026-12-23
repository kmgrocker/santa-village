// Characters: an instanced rig drives hundreds of animated people
import * as THREE from 'three';
import { C } from '../core/helpers.js';
import { scene } from '../core/renderer.js';

export const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
export const WHITE = new THREE.Color(1, 1, 1);
export class Rig {
  constructor(n) {
    this.n = n;
    this.parts = {};
    this.group = new THREE.Group();
    scene.add(this.group);
  }
  part(name, geo, mat, per = 1, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, this.n * per);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.castShadow = shadow;
    m.receiveShadow = true;
    for (let i = 0; i < this.n * per; i++) {
      m.setMatrixAt(i, ZERO_M);
      m.setColorAt(i, WHITE);
    }
    this.parts[name] = { mesh: m, per, arr: m.instanceMatrix.array };
    this.group.add(m);
    return m;
  }
  set(name, i, k, mat) {
    const p = this.parts[name];
    p.arr.set(mat.elements, (i * p.per + k) * 16);
  }
  hide(name, i, k = 0) {
    this.set(name, i, k, ZERO_M);
  }
  color(name, i, k, c) {
    const p = this.parts[name];
    p.mesh.setColorAt(i * p.per + k, c);
    if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  }
  flush() {
    for (const k in this.parts) this.parts[k].mesh.instanceMatrix.needsUpdate = true;
  }
}
export const _mB = new THREE.Matrix4(),
  _mL = new THREE.Matrix4(),
  _mT = new THREE.Matrix4(),
  _qq = new THREE.Quaternion(),
  _ee = new THREE.Euler(),
  _pp = new THREE.Vector3(),
  _ss = new THREE.Vector3();
export function composeTo(out, x, y, z, rx, ry, rz, order, sx = 1, sy = sx, sz = sx) {
  _ee.set(rx, ry, rz, order);
  _qq.setFromEuler(_ee);
  return out.compose(_pp.set(x, y, z), _qq, _ss.set(sx, sy, sz));
}
export function paint(g, c) {
  c = c.isColor ? c : C(c);
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export const S0 = (r, ws = 12, hs = 9) => new THREE.SphereGeometry(r, ws, hs);
