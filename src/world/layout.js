// World: Hollyhock Hollow
// +x east, +z south. Great Fir at (0,-2). Clock Tower north, canal south.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../core/helpers.js';
import { scene } from '../core/renderer.js';

export let T; // textures
export function setTextures(v) {
  T = v;
  return v;
}
export const M = {}; // materials
export const OBS = []; // obstacles {t:0 box | t:1 circle}
export const SOLIDS = []; // true shapes for snowballs: a box {x0 z0 x1 z1}, or a round post {x z r, r1 at the top}
export const GLOWS = []; // warm ground light pools
export const HALOS = []; // soft halos around lamps
export const STRINGS = []; // catenary light strings
export const SMOKE = []; // chimney + steam emitters
export const DRIFTS = []; // snow drift matrices
export const ICICLES = []; // icicle matrices
export const PINES = []; // decorative firs
export const GOODS = []; // stall goods
export const BULB = { p: [], c: [], t: [], ph: [], s: [] };
export const LANTERNS = { p: [], c: [], ph: [] };
const STALLS = [],
  BENCHES = [],
  LAMPS = [],
  FOOTHOLDS = [];
export { STALLS, BENCHES, LAMPS };
const BATCH = new Map();
const _m4 = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _v = new THREE.Vector3(),
  _s = new THREE.Vector3();
export { _q, _e, _v, _s };

// Every walker keeps its own radius inside one of these, so where two meet they must overlap by more than
// twice the widest radius. With less there is a strip between them that nobody can step across.
export const WALK = [
  { x0: -45.4, z0: -33.6, x1: 51.4, z1: 37.7 },
  { x0: -2.65, z0: 35.7, x1: 2.65, z1: 50.3 }, // Lantern Bridge, reaching 2 m onto both banks
  { x0: -45.4, z0: 48.3, x1: 51.4, z1: 53.7 },
];
export const TREE = { x: 0, z: -2, H: 22, R: 6.9, baseY: 1.25 };
export const RINK = { x: 0, z: 19.5, r: 7.6 };
// low stairs anyone can walk up: treads from the ground up, front edge at zf, back at the wall
export const STAIRS = [
  {
    x: 0,
    zb: -34.2,
    rise: 0.18,
    treads: [
      [7, -31.95],
      [5.8, -32.55],
      [4.6, -33.15],
    ],
  }, // clock tower
  { x: -22, zb: -32.4, rise: 0.2, treads: [[4.4, -31.2]] }, // chapel
];
// Lantern Bridge: the deck, and the canal wall that crosses it near each end as a low step
export const BRIDGE = { z: 43, half: 6, deck: 0.235, wallAt: 4.7, wallHalf: 0.3, wallTop: 0.395 };
export const SLEIGH_SPOT = { x: 6.5, z: -29.2 };
export const PADDOCK = [
  [11, -30.5],
  [13, -29.4],
  [15, -30.6],
  [17, -29.5],
  [12, -32],
  [14.2, -31.8],
  [16.4, -32.2],
  [18.5, -31.4],
];

export function planarUV(g, tu, tv = tu, ox = 0, oy = 0, oz = 0) {
  const p = g.attributes.position,
    n = g.attributes.normal;
  let uv = g.attributes.uv;
  if (!uv) {
    uv = new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2);
    g.setAttribute('uv', uv);
  }
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    const x = p.getX(i) + ox,
      y = p.getY(i) + oy,
      z = p.getZ(i) + oz;
    if (ax >= ay && ax >= az) uv.setXY(i, z / tu, y / tv);
    else if (az >= ay) uv.setXY(i, x / tu, y / tv);
    else uv.setXY(i, x / tu, z / tu);
  }
  uv.needsUpdate = true;
  return g;
}
export function uvRect(g, u0, v0, u1, v1) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, uv.getX(i)), lerp(v0, v1, uv.getY(i)));
  uv.needsUpdate = true;
  return g;
}
export function winUV(g, cell) {
  const u0 = ((cell % 6) * 160) / 1024,
    u1 = u0 + 160 / 1024,
    row = Math.floor(cell / 6);
  const v1 = 1 - (row * 240) / 512,
    v0 = 1 - (row * 240 + 240) / 512;
  return uvRect(g, u0, v0, u1, v1);
}
export function signUV(g, i) {
  const u0 = (i % 4) * 0.25,
    row = Math.floor(i / 4);
  return uvRect(g, u0 + 0.004, 1 - (row + 1) / 8 + 0.004, u0 + 0.246, 1 - row / 8 - 0.004);
}
export function batchAdd(mat, geo, m) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (m) g.applyMatrix4(m);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  if (!g.attributes.uv)
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  g.morphAttributes = {};
  let arr = BATCH.get(mat);
  if (!arr) BATCH.set(mat, (arr = []));
  arr.push(g);
}
export function batchFlush() {
  for (const [mat, geos] of BATCH) {
    const merged = mergeGeometries(geos, false);
    if (!merged) {
      console.warn('merge failed', mat.name);
      continue;
    }
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = !mat.userData.noCast;
    mesh.receiveShadow = !mat.userData.noReceive;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    geos.forEach((g) => g.dispose());
  }
  BATCH.clear();
}
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const cyl = (rt, rb, h, seg = 12, x = 0, y = 0, z = 0) =>
  new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y, z);
export const sph = (r, x = 0, y = 0, z = 0, ws = 12, hs = 9) => new THREE.SphereGeometry(r, ws, hs).translate(x, y, z);
export const trs = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, order = 'XYZ') =>
  new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, order)), _s.set(sx, sy, sz));

export function addBoxObs(x0, z0, x1, z1, h = 3, o = {}) {
  OBS.push({ t: 0, x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), h, ...o });
}
export function addCircObs(x, z, r, o = {}) {
  OBS.push({ t: 1, x, z, r, h: 2, ...o });
}
export function solidBox(x0, z0, x1, z1, y0, y1) {
  SOLIDS.push({ x0, z0, x1, z1, y0, y1 });
}
export function solidPost(x, z, r, y0, y1, r1 = r) {
  SOLIDS.push({ x, z, r, r1, y0, y1 });
}
// the box around a rectangle that is turned by W
function around(W, lx0, lz0, lx1, lz1) {
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const [lx, lz] of [
    [lx0, lz0],
    [lx1, lz0],
    [lx0, lz1],
    [lx1, lz1],
  ]) {
    _v.set(lx, 0, lz).applyMatrix4(W);
    x0 = Math.min(x0, _v.x);
    x1 = Math.max(x1, _v.x);
    z0 = Math.min(z0, _v.z);
    z1 = Math.max(z1, _v.z);
  }
  return [x0, z0, x1, z1];
}
export function obsLocal(W, lx0, lz0, lx1, lz1, h, o = {}) {
  addBoxObs(...around(W, lx0, lz0, lx1, lz1), h, o);
}
export function solidLocal(W, lx0, lz0, lx1, lz1, y0, y1) {
  solidBox(...around(W, lx0, lz0, lx1, lz1), y0, y1);
}
export const local2world = (W, x, y, z) => _v.set(x, y, z).applyMatrix4(W).clone();
