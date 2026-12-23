// Dogs
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, TAU, clamp, clock, damp, pick, rnd } from '../core/helpers.js';
import { std, withRim } from '../core/renderer.js';
import { T } from '../world/layout.js';
import { Rig, S0, _mB, _mL, _mT, composeTo, paint } from './rig.js';

export const DOGS = [];
export let DRIG;
export function buildDogRig(n) {
  DRIG = new Rig(n);
  const fur = withRim(std({ map: T.fur, roughness: 0.9 }), 0.8);
  DRIG.part('body', new THREE.CapsuleGeometry(0.11, 0.3, 4, 10).rotateX(Math.PI / 2).translate(0, 0.36, 0), fur);
  DRIG.part(
    'head',
    mergeGeometries([
      S0(0.1, 14, 10).translate(0, 0.05, 0.04),
      S0(0.055, 10, 8).scale(1, 0.9, 1.45).translate(0, 0.02, 0.13),
      S0(0.045, 8, 6).scale(0.5, 1.25, 0.8).rotateZ(0.35).translate(0.07, 0.12, 0.0),
      S0(0.045, 8, 6).scale(0.5, 1.25, 0.8).rotateZ(-0.35).translate(-0.07, 0.12, 0.0),
    ]),
    fur,
  );
  DRIG.part(
    'face',
    mergeGeometries([
      paint(S0(0.023, 8, 6).translate(0, 0.035, 0.212), '#0c0a08'),
      paint(S0(0.014, 8, 6).translate(0.042, 0.08, 0.125), '#0c0a08'),
      paint(S0(0.014, 8, 6).translate(-0.042, 0.08, 0.125), '#0c0a08'),
    ]),
    std({ vertexColors: true, roughness: 0.3 }),
    1,
    false,
  );
  DRIG.part('leg', new THREE.CapsuleGeometry(0.032, 0.24, 3, 8).translate(0, -0.15, 0), fur, 4);
  DRIG.part('tail', new THREE.CapsuleGeometry(0.022, 0.16, 3, 6).translate(0, 0.1, 0), fur, 1, false);
  DRIG.part(
    'collar',
    new THREE.TorusGeometry(0.075, 0.018, 6, 14).rotateX(Math.PI / 2 - 0.5).translate(0, 0.44, 0.17),
    std({ color: '#ffffff', roughness: 0.5 }),
    1,
    false,
  );
}
export function makeDog(o) {
  const i = DOGS.length;
  if (i >= DRIG.n) return null;
  const d = {
    i,
    x: o.x,
    z: o.z,
    y: 0,
    vx: 0,
    vz: 0,
    heading: rnd(0, TAU),
    scale: o.scale ?? rnd(0.8, 1.25),
    phase: rnd(0, TAU),
    tail: 0,
    owner: o.owner || null,
    name: o.name || null,
    collar: o.collar ?? true,
    sit: 0,
    mode: 'follow',
    target: null,
    wander: 0,
    offset: { x: rnd(-1, 1), z: rnd(-1.4, -0.6) },
  };
  const col = C(o.color || pick(['#8a5a32', '#2a2420', '#e8e0d0', '#c08a48', '#6a6a70', '#b06a30']));
  DRIG.color('body', i, 0, col);
  DRIG.color('head', i, 0, col);
  for (let k = 0; k < 4; k++) DRIG.color('leg', i, k, col);
  DRIG.color('tail', i, 0, col);
  DRIG.color('collar', i, 0, C(pick(['#b3152c', '#2a4f9a', '#1f6b43'])));
  DOGS.push(d);
  return d;
}
export function writeDog(d, t) {
  const s = d.scale;
  const sp = Math.hypot(d.vx, d.vz);
  d.phase += clock.dt * (sp * 9 + 0.0);
  const sn = Math.sin(d.phase),
    amp = clamp(sp / 2, 0, 1) * 0.7;
  d.sit = damp(d.sit, sp < 0.1 ? 1 : 0, 3, clock.dt);
  composeTo(
    _mB,
    d.x,
    d.y + Math.abs(Math.cos(d.phase)) * 0.02 * amp - d.sit * 0.06 * s,
    d.z,
    -d.sit * 0.35,
    d.heading,
    0,
    'YXZ',
    s,
  );
  DRIG.set('body', d.i, 0, _mB);
  composeTo(
    _mL,
    0,
    0.42,
    0.22,
    -0.1 + d.sit * 0.35 + Math.sin(t * 2 + d.i) * 0.05,
    Math.sin(t * 0.7 + d.i) * 0.3 * (1 - amp),
    0,
    'YXZ',
  );
  _mT.multiplyMatrices(_mB, _mL);
  DRIG.set('head', d.i, 0, _mT);
  DRIG.set('face', d.i, 0, _mT);
  if (d.collar) DRIG.set('collar', d.i, 0, _mB);
  else DRIG.hide('collar', d.i);
  const legs = [
    [0.075, 0.15, sn],
    [-0.075, 0.15, -sn],
    [0.075, -0.15, -sn],
    [-0.075, -0.15, sn],
  ];
  legs.forEach(([lx, lz, ph], k) => {
    const back = lz < 0;
    composeTo(_mL, lx, 0.33, lz, ph * amp + (back ? -d.sit * 1.2 : d.sit * 0.35), 0, 0, 'XYZ');
    _mT.multiplyMatrices(_mB, _mL);
    DRIG.set('leg', d.i, k, _mT);
  });
  d.tail = Math.sin(t * (d.happy ? 22 : 6) + d.i) * (d.happy ? 0.7 : 0.25);
  composeTo(_mL, 0, 0.42, -0.24, -0.7, 0, d.tail, 'XZY');
  _mT.multiplyMatrices(_mB, _mL);
  DRIG.set('tail', d.i, 0, _mT);
}
