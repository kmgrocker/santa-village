// A rig for a big crowd: it draws only the people the camera can see, and far ones with a coarse model.
import * as THREE from 'three';
import { clamp } from '../core/helpers.js';
import { POINT_SCALE, scene } from '../core/renderer.js';
import { Rig, WHITE, ZERO_M } from './rig.js';

const BODY_Y = 1,
  BODY_R = 1.35, // a sphere around anyone, arms up
  TALL = 2.1,
  FAR_ERROR = 0.017, // metres a coarse model may be off by
  SWAP = 1; // metres of slack, so someone on the border does not flicker between models

export class CrowdRig extends Rig {
  // sun: direction towards the light that casts the shadows
  constructor(n, sun) {
    super(n);
    this.pos = new Float32Array(n * 3);
    this.isFar = new Uint8Array(n);
    this.near = [];
    this.far = [];
    this.casters = [];
    // from someone's feet to the end of their shadow
    this.sx = (-sun.x / sun.y) * TALL;
    this.sz = (-sun.z / sun.y) * TALL;
    // the camera is final only here, so a fast turn never shows a gap at the edge of the screen
    const before = scene.onBeforeRender;
    scene.onBeforeRender = (...args) => {
      before.apply(scene, args);
      this.cull(args[2]);
    };
  }
  // farGeo: the coarse model, or null for a detail that is left out far away
  part(name, geo, mat, per = 1, shadow = true, farGeo = geo) {
    const layer = (g) => {
      const mesh = new THREE.InstancedMesh(g, mat, this.n * per);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, WHITE); // makes the colour buffer
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      const L = { mesh, seen: 0, all: 0, ids: new Int32Array(this.n * per).fill(-1) };
      // people out of view come last in the buffer and are drawn into the shadow map only
      mesh.onBeforeShadow = () => (mesh.count = L.all);
      mesh.onAfterShadow = () => (mesh.count = L.seen);
      this.group.add(mesh);
      return L;
    };
    const arr = new Float32Array(this.n * per * 16);
    for (let i = 0; i < this.n * per; i++) arr.set(ZERO_M.elements, i * 16);
    this.parts[name] = {
      per,
      arr,
      col: new Float32Array(this.n * per * 3).fill(1),
      shadow,
      near: layer(geo),
      far: farGeo && layer(farGeo),
    };
  }
  color(name, i, k, c) {
    const p = this.parts[name];
    c.toArray(p.col, (i * p.per + k) * 3);
    p.near.ids.fill(-1);
    p.far?.ids.fill(-1);
  }
  place(i, x, y, z) {
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
  }
  flush() {} // cull() copies everything just before it is drawn
  cull(camera) {
    const { near, far, casters, pos, isFar } = this;
    near.length = far.length = casters.length = 0;
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pm);
    const eye = camera.matrixWorld.elements;
    // the distance at which the error of a coarse model is about one pixel
    const swap = clamp(POINT_SCALE.value * FAR_ERROR, 12, 22);
    for (let i = 0; i < this.n; i++) {
      const x = pos[i * 3],
        y = pos[i * 3 + 1] + BODY_Y,
        z = pos[i * 3 + 2];
      _ball.center.set(x, y, z);
      _ball.radius = BODY_R;
      if (_frustum.intersectsSphere(_ball)) {
        const d = Math.hypot(x - eye[12], y - eye[13], z - eye[14]);
        isFar[i] = d > swap + (isFar[i] ? -SWAP : SWAP) ? 1 : 0;
        (isFar[i] ? far : near).push(i);
        continue;
      }
      _ball.center.set(x + this.sx / 2, y, z + this.sz / 2);
      _ball.radius = BODY_R + Math.hypot(this.sx, this.sz) / 2;
      if (_frustum.intersectsSphere(_ball)) casters.push(i);
    }
    for (const name in this.parts) {
      const p = this.parts[name];
      fill(p, p.near, near, null);
      if (p.far) fill(p, p.far, far, p.shadow ? casters : null);
    }
  }
}
const _pm = new THREE.Matrix4(),
  _frustum = new THREE.Frustum(),
  _ball = new THREE.Sphere();

// copies the chosen people into the buffers of one mesh, without gaps
function fill(p, L, list, casters) {
  const { mesh, ids } = L,
    mats = mesh.instanceMatrix,
    cols = mesh.instanceColor;
  let n = 0,
    recolored = 0;
  const add = (who) => {
    for (const i of who)
      for (let k = 0; k < p.per; k++) {
        const s = i * p.per + k,
          o = s * 16;
        if (!p.arr[o] && !p.arr[o + 1] && !p.arr[o + 2]) continue; // hidden: a zero matrix
        for (let j = 0; j < 16; j++) mats.array[n * 16 + j] = p.arr[o + j];
        if (ids[n] !== s) {
          ids[n] = s;
          for (let j = 0; j < 3; j++) cols.array[n * 3 + j] = p.col[s * 3 + j];
          recolored = n + 1;
        }
        n++;
      }
  };
  add(list);
  L.seen = n;
  if (casters) add(casters);
  L.all = n;
  mesh.count = L.seen;
  mesh.visible = n > 0;
  if (n) {
    mats.clearUpdateRanges();
    mats.addUpdateRange(0, n * 16);
    mats.needsUpdate = true;
  }
  if (recolored) {
    cols.clearUpdateRanges();
    cols.addUpdateRange(0, recolored * 3);
    cols.needsUpdate = true;
  }
}
