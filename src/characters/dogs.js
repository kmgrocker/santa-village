// Dogs
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, TAU, clamp, clock, damp, lerp, pick, rnd, smoothstep, wrapAngle } from '../core/helpers.js';
import { std, withRim } from '../core/renderer.js';
import { T } from '../world/layout.js';
import { Rig, S0, _mB, _mL, _mT, composeTo, paint } from './rig.js';
import { fluff, loft, paintBy } from './sculpt.js';

export const DOGS = [];
export let DRIG;
// joints, in metres for a dog of scale 1
const HEAD = 1.2; // a slightly big head reads as friendly
const NECK = [0, 0.475, 0.215],
  SHOULDER = [0.062, 0.335, 0.145],
  HIP = [0.062, 0.335, -0.175],
  ELBOW = -0.15,
  STIFLE = [-0.13, 0.04], // y, z below the hip
  TAIL = [0, 0.405, -0.255];
export const DOG_COLLAR = [0, 0.45, 0.19];

export function buildDogRig(n) {
  DRIG = new Rig(n);
  const fur = withRim(std({ map: T.fur, bumpMap: T.fur, bumpScale: 1.5, roughness: 0.95, vertexColors: true }), 0.55);
  const shade = (k) => new THREE.Color(k, k, k);
  // the instance colour is the pale undercoat; the back, ears and tail are painted darker over it
  const saddle = (x, y, z) => shade(lerp(1, 0.66, smoothstep(0.35, 0.43, y + Math.sin(z * 30) * 0.012)));
  const body = mergeGeometries([
    fluff(
      loft(
        [
          [0, 0.355, -0.285, 0.008, 0.008],
          [0, 0.36, -0.262, 0.062, 0.066],
          [0, 0.362, -0.18, 0.088, 0.096],
          [0, 0.362, -0.06, 0.08, 0.084],
          [0, 0.348, 0.06, 0.098, 0.114],
          [0, 0.355, 0.15, 0.096, 0.118],
          [0, 0.385, 0.215, 0.066, 0.084],
          [0, 0.4, 0.245, 0.008, 0.01],
        ],
        20,
        5,
      ),
      0.005,
      60,
    ),
    fluff(
      loft(
        [
          [0, 0.375, 0.12, 0.074, 0.08],
          [0, 0.44, 0.18, 0.07, 0.074],
          [0, 0.485, 0.212, 0.062, 0.062],
          [0, 0.52, 0.235, 0.05, 0.05],
        ],
        18,
        5,
      ),
      0.005,
      60,
    ),
  ]);
  DRIG.part('body', paintBy(body, saddle), fur);

  // head around the top of the neck: domed skull, stop, tapering muzzle, cheeks
  const mask = (x, y, z) =>
    shade(lerp(1, 0.68, smoothstep(0.045, 0.085, y) * smoothstep(0.1, 0.06, z) * smoothstep(0.004, 0.02, Math.abs(x))));
  DRIG.part(
    'head',
    paintBy(
      fluff(
        mergeGeometries([
          S0(0.078, 22, 16).scale(1, 0.94, 1.04).translate(0, 0.045, 0.02),
          loft(
            [
              [0, 0.026, 0.03, 0.058, 0.05],
              [0, 0.02, 0.08, 0.049, 0.038],
              [0, 0.018, 0.116, 0.039, 0.029],
              [0, 0.018, 0.143, 0.032, 0.024],
              [0, 0.02, 0.16, 0.006, 0.006],
            ],
            16,
            5,
          ),
          S0(0.034, 12, 9).translate(0.034, 0.018, 0.045),
          S0(0.034, 12, 9).translate(-0.034, 0.018, 0.045),
        ]),
        0.0025,
        70,
      ),
      mask,
    ),
    fur,
  );
  const ear = (flop) => {
    const g = flop
      ? loft(
          [
            [0, 0.012, 0, 0.012, 0.01],
            [0.018, 0.012, 0.002, 0.012, 0.028],
            [0.036, -0.02, 0.006, 0.01, 0.034],
            [0.04, -0.06, 0.01, 0.009, 0.026],
            [0.036, -0.085, 0.012, 0.003, 0.006],
          ],
          12,
          4,
        )
      : loft(
          [
            [0, -0.012, 0, 0.026, 0.014],
            [0.004, 0.025, 0, 0.025, 0.012],
            [0.01, 0.046, 0.002, 0.018, 0.009],
            [0.018, 0.066, 0.008, 0.003, 0.003],
          ],
          12,
          4,
        );
    return paint(g, shade(0.55));
  };
  DRIG.part('earFlop', ear(true), fur, 2, false);
  DRIG.part('earUp', ear(false), fur, 2, false);

  const ink = '#0d0a09',
    face = [
      paint(S0(0.0175, 14, 10).scale(1.15, 0.85, 0.8).translate(0, 0.033, 0.158), ink),
      paint(S0(0.004, 6, 4).scale(1.6, 0.7, 0.7).translate(0, 0.0455, 0.163), '#6a6a72'),
    ];
  for (const s of [1, -1]) {
    face.push(
      paint(
        S0(0.0155, 14, 10)
          .scale(1, 1, 0.55)
          .translate(s * 0.034, 0.06, 0.083),
        '#120c09',
      ),
      paint(
        S0(0.0128, 14, 10)
          .scale(1, 1, 0.55)
          .translate(s * 0.034, 0.06, 0.0862),
        '#5b3418',
      ),
      paint(
        S0(0.0082, 10, 8)
          .scale(1, 1, 0.55)
          .translate(s * 0.034, 0.06, 0.0898),
        '#050303',
      ),
      paint(S0(0.0034, 6, 5).translate(s * 0.034 + 0.004, 0.0655, 0.0935), '#ffffff'),
    );
  }
  DRIG.part('face', mergeGeometries(face), std({ vertexColors: true, roughness: 0.18 }), 1, false);
  // the jaw hinges below the ears and carries the tongue
  DRIG.part(
    'jaw',
    paint(
      loft(
        [
          [0, 0, 0, 0.034, 0.012],
          [0, -0.004, 0.05, 0.027, 0.011],
          [0, -0.004, 0.08, 0.02, 0.009],
          [0, -0.002, 0.098, 0.004, 0.004],
        ],
        12,
        4,
      ),
      shade(0.9),
    ),
    fur,
    1,
    false,
  );
  DRIG.part(
    'tongue',
    loft(
      [
        [0, 0.008, 0.04, 0.014, 0.004],
        [0, 0.01, 0.08, 0.016, 0.004],
        [0, -0.004, 0.104, 0.0165, 0.004],
        [0, -0.034, 0.111, 0.013, 0.0035],
        [0, -0.045, 0.11, 0.003, 0.002],
      ],
      10,
      4,
    ),
    std({ color: '#d8707a', roughness: 0.35 }),
    1,
    false,
  );

  // legs in two pieces each, so knees fold and the dog can really sit
  const sock = (x, y) => shade(lerp(1, 0.7, smoothstep(-0.12, 0.02, y)));
  const paw = (y, z) => [
    S0(0.03, 12, 9).scale(0.95, 0.62, 1.3).translate(0, y, z),
    ...[-0.017, 0, 0.017].map((x) => S0(0.0125, 8, 6).translate(x, y - 0.004, z + 0.032 - Math.abs(x) * 0.35)),
  ];
  DRIG.part(
    'foreU',
    paintBy(
      loft(
        [
          [-0.012, 0.055, -0.005, 0.02, 0.026],
          [-0.006, 0.02, 0, 0.04, 0.052],
          [0, -0.06, -0.004, 0.034, 0.04],
          [0, -0.13, -0.008, 0.027, 0.03],
          [0, -0.165, -0.006, 0.016, 0.018],
        ],
        14,
        4,
      ),
      sock,
    ),
    fur,
    2,
  );
  DRIG.part(
    'foreL',
    paint(
      mergeGeometries([
        loft(
          [
            [0, 0.015, -0.006, 0.02, 0.023],
            [0, -0.05, -0.002, 0.0235, 0.025],
            [0, -0.13, 0, 0.021, 0.022],
            [0, -0.165, 0.004, 0.022, 0.024],
          ],
          12,
          4,
        ),
        ...paw(-0.167, 0.016),
      ]),
      shade(1),
    ),
    fur,
    2,
  );
  DRIG.part(
    'hindU',
    paintBy(
      loft(
        [
          [-0.012, 0.06, -0.01, 0.018, 0.03],
          [-0.004, 0.02, 0, 0.046, 0.075],
          [0, -0.05, 0.014, 0.043, 0.062],
          [0, -0.115, 0.034, 0.03, 0.036],
          [0, -0.15, 0.044, 0.014, 0.016],
        ],
        14,
        4,
      ),
      sock,
    ),
    fur,
    2,
  );
  DRIG.part(
    'hindL',
    paint(
      mergeGeometries([
        loft(
          [
            [0, 0.018, 0.004, 0.022, 0.026],
            [0, -0.04, -0.03, 0.024, 0.027],
            [0, -0.085, -0.062, 0.018, 0.022],
            [0, -0.14, -0.054, 0.019, 0.02],
            [0, -0.185, -0.046, 0.021, 0.022],
          ],
          12,
          4,
        ),
        ...paw(-0.187, -0.032),
      ]),
      shade(1),
    ),
    fur,
    2,
  );
  DRIG.part(
    'tail',
    paintBy(
      fluff(
        loft(
          [
            [0, -0.02, 0.01, 0.018, 0.018],
            [0, 0.04, -0.015, 0.027, 0.028],
            [0, 0.11, -0.02, 0.033, 0.034],
            [0, 0.18, 0.002, 0.024, 0.026],
            [0, 0.225, 0.03, 0.003, 0.003],
          ],
          14,
          5,
        ),
        0.006,
        60,
      ),
      (x, y) => shade(lerp(0.5, 1, smoothstep(0.13, 0.2, y))),
    ),
    fur,
    1,
    false,
  );
  // collar round the slope of the neck, with a brass tag on the chest side
  const lean = -0.9;
  DRIG.part(
    'collar',
    new THREE.TorusGeometry(0.068, 0.0135, 8, 28)
      .scale(1, 1, 1.5)
      .rotateX(lean)
      .translate(...DOG_COLLAR),
    std({ color: '#ffffff', roughness: 0.5 }),
    1,
    false,
  );
  DRIG.part(
    'tag',
    new THREE.CylinderGeometry(0.02, 0.02, 0.005, 16)
      .rotateX(Math.PI / 2 - 0.35)
      .translate(0, DOG_COLLAR[1] - 0.075, DOG_COLLAR[2] + 0.075),
    std({ color: '#f2c262', metalness: 1, roughness: 0.25 }),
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
    scale: o.scale ?? rnd(0.85, 1.25),
    phase: rnd(0, TAU),
    tail: 0,
    tailT: rnd(0, TAU),
    owner: o.owner || null,
    name: o.name || null,
    collar: o.collar ?? true,
    flop: o.flop ?? rnd() < 0.55,
    sit: 0,
    open: 0,
    look: 0,
    lift: 0,
    mode: 'follow',
    target: null,
    wander: 0,
    offset: { x: rnd(-1, 1), z: rnd(-1.4, -0.6) },
  };
  const col = C(o.color || pick(['#c98a55', '#5a4c44', '#f0e8da', '#dda562', '#9a9aa2', '#cc8450']));
  for (const n of ['body', 'head', 'jaw', 'tail']) DRIG.color(n, i, 0, col);
  for (const n of ['foreU', 'foreL', 'hindU', 'hindL', 'earFlop', 'earUp'])
    for (const k of [0, 1]) DRIG.color(n, i, k, col);
  DRIG.color('collar', i, 0, C(pick(['#b3152c', '#2a4f9a', '#1f6b43'])));
  DOGS.push(d);
  return d;
}
const _mH = new THREE.Matrix4();
// a point on the dog (its own axes, scale 1) in the world, as of the last frame it was drawn
export const dogPoint = (d, p, out) => out.set(...p).applyMatrix4(d.mat || (d.mat = new THREE.Matrix4()));
export function writeDog(d, t) {
  const s = d.scale,
    k = clock.dt;
  const sp = Math.hypot(d.vx, d.vz);
  d.phase += k * sp * (sp > 2 ? 7 : 9);
  const trot = clamp(sp / 2, 0, 1),
    amp = trot * 0.62 + (sp > 0.1 ? 0.12 : 0);
  d.sit = damp(d.sit, sp < 0.1 && !d.stand ? 1 : 0, 4, k);
  d.open = damp(d.open, d.happy || sp > 1.6 ? 0.75 + Math.sin(t * 9 + d.i) * 0.25 : 0, 10, k);
  d.lift = damp(d.lift, d.paw ? 1 : 0, 6, k);
  const sit = d.sit,
    pitch = -0.62 * sit;
  // sitting tips the body back over the haunches and slides it forward, so the front paws stay put
  const along = 0.17 * sit * s;
  composeTo(
    _mB,
    d.x + Math.sin(d.heading) * along,
    d.y + (Math.abs(Math.cos(d.phase)) * 0.022 * amp - sit * 0.058) * s,
    d.z + Math.cos(d.heading) * along,
    pitch,
    d.heading,
    Math.sin(d.phase) * 0.03 * amp,
    'YXZ',
    s,
  );
  (d.mat || (d.mat = new THREE.Matrix4())).copy(_mB);
  DRIG.set('body', d.i, 0, _mB);

  let yaw = Math.sin(t * 0.7 + d.i) * 0.28 * (1 - trot),
    nod = Math.sin(t * 1.3 + d.i * 2) * 0.04;
  if (d.lookAt) {
    const L = d.lookAt,
      dx = L.x - d.x,
      dz = L.z - d.z;
    yaw = clamp(wrapAngle(Math.atan2(dx, dz) - d.heading), -1.1, 1.1);
    nod = clamp(-Math.atan2((L.y ?? 1) - (d.y + 0.52 * s), Math.hypot(dx, dz)), -0.75, 0.5);
  }
  d.look = damp(d.look, yaw, 6, k);
  d.nod = damp(d.nod ?? 0, nod, 6, k);
  composeTo(
    _mL,
    ...NECK,
    d.nod - pitch * 0.92 + Math.sin(d.phase * 2) * 0.05 * amp,
    d.look,
    d.happy ? Math.sin(t * 1.1 + d.i) * 0.16 : 0,
    'YXZ',
    HEAD,
  );
  _mH.multiplyMatrices(_mB, _mL);
  DRIG.set('head', d.i, 0, _mH);
  DRIG.set('face', d.i, 0, _mH);
  const jaw = composeTo(_mL, 0, -0.006, 0.05, 0.02 + d.open * 0.38, 0, 0, 'XYZ');
  _mT.multiplyMatrices(_mH, jaw);
  DRIG.set('jaw', d.i, 0, _mT);
  if (d.open > 0.25) DRIG.set('tongue', d.i, 0, _mT);
  else DRIG.hide('tongue', d.i);
  const ears = d.flop ? 'earFlop' : 'earUp',
    flap = Math.sin(d.phase * 2) * 0.22 * amp + (d.happy ? 0.12 : 0);
  for (let e = 0; e < 2; e++) {
    const sd = e ? -1 : 1;
    // mirrored by turning half way round, so one ear shape serves both sides
    composeTo(_mL, sd * (d.flop ? 0.05 : 0.044), 0.1, 0, 0, e ? Math.PI : 0, (d.flop ? 0 : -0.18) + flap, 'YXZ');
    _mT.multiplyMatrices(_mH, _mL);
    DRIG.set(ears, d.i, e, _mT);
    DRIG.hide(d.flop ? 'earUp' : 'earFlop', d.i, e);
  }
  if (d.collar) {
    DRIG.set('collar', d.i, 0, _mB);
    DRIG.set('tag', d.i, 0, _mB);
  } else {
    DRIG.hide('collar', d.i);
    DRIG.hide('tag', d.i);
  }

  for (let e = 0; e < 2; e++) {
    const sd = e ? -1 : 1,
      fp = d.phase + (e ? Math.PI : 0),
      hp = fp + Math.PI * 0.95,
      lift = e ? d.lift : 0;
    // front legs hang straight down when sitting; one can be offered as a paw
    composeTo(
      _mL,
      sd * SHOULDER[0],
      SHOULDER[1],
      SHOULDER[2],
      Math.sin(fp) * amp - pitch * (1 - lift) - lift * 0.55,
      0,
      0,
      'XYZ',
    );
    _mT.multiplyMatrices(_mB, _mL);
    DRIG.set('foreU', d.i, e, _mT);
    _mT.multiply(composeTo(_mL, 0, ELBOW, 0, Math.max(0, Math.cos(fp)) * amp * 1.3 + lift * 1.1, 0, 0, 'XYZ'));
    DRIG.set('foreL', d.i, e, _mT);
    composeTo(
      _mL,
      sd * (HIP[0] + sit * 0.022),
      HIP[1],
      HIP[2],
      Math.sin(hp) * amp * 0.9 - sit * 0.72,
      sd * sit * 0.22,
      0,
      'YXZ',
    );
    _mT.multiplyMatrices(_mB, _mL);
    DRIG.set('hindU', d.i, e, _mT);
    _mT.multiply(
      composeTo(_mL, 0, STIFLE[0], STIFLE[1], Math.max(0, Math.cos(hp)) * amp * 0.9 + sit * 1.34, 0, 0, 'XYZ'),
    );
    DRIG.set('hindL', d.i, e, _mT);
  }
  d.tailT += k * (d.happy ? 19 : 5);
  d.tail = Math.sin(d.tailT) * (d.happy ? 0.75 : 0.22);
  composeTo(_mL, ...TAIL, -0.75 - sit * 0.35 - trot * 0.2, 0, d.tail, 'XZY');
  _mT.multiplyMatrices(_mB, _mL);
  DRIG.set('tail', d.i, 0, _mT);
}
