// Reindeer
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, TAU, V3, clamp, clock, damp, lerp, mulberry32, rnd, smoothstep } from '../core/helpers.js';
import { camera, std, withRim } from '../core/renderer.js';
import { tnoise } from '../world/textures.js';
import { T } from '../world/layout.js';
import { Rig, S0, _mB, _mL, _mT, composeTo, paint } from './rig.js';
import { breathPuff, fluff, loft, paintBy, taper } from './sculpt.js';

export const DEER = [];
export let RRIG;
const _mS = new THREE.Matrix4(),
  _bv = new THREE.Vector3();
export function buildDeerRig(n) {
  RRIG = new Rig(n);
  const R = mulberry32(8),
    rr = (a, b) => a + (b - a) * R();
  const coat = C('#6b4830'),
    back = C('#4a3020'),
    cream = C('#d9cbb0'),
    dark = C('#35241a'),
    muzzle = C('#bfae94');
  const mix = (a, b, k) => a.clone().lerp(b, clamp(k, 0, 1));
  const grain = (c, x, y, z) => c.multiplyScalar(0.86 + 0.28 * tnoise(x * 38 + 60, y * 38 + z * 27 + 60, 512));
  const fur = withRim(std({ map: T.fur, bumpMap: T.fur, bumpScale: 2.5, roughness: 0.95, vertexColors: true }), 0.3);
  const gloss = std({ vertexColors: true, roughness: 0.18 });
  const solid = (g, c) => paintBy(g, (x, y, z) => grain(c.clone(), x, y, z));

  const bodyG = fluff(
    loft(
      [
        [0, 1.06, -0.7, 0.01, 0.01],
        [0, 1.04, -0.63, 0.15, 0.17],
        [0, 1.02, -0.44, 0.245, 0.265],
        [0, 0.97, -0.14, 0.225, 0.245],
        [0, 0.96, 0.18, 0.262, 0.295],
        [0, 1.02, 0.4, 0.245, 0.31],
        [0, 1.0, 0.57, 0.16, 0.22],
        [0, 0.99, 0.66, 0.01, 0.01],
      ],
      28,
      7,
    ),
    0.012,
    30,
  );
  RRIG.part(
    'body',
    paintBy(bodyG, (x, y, z) => {
      let c = mix(coat, back, smoothstep(1.08, 1.26, y));
      c = mix(c, cream, smoothstep(0.82, 0.7, y) * 0.8); // belly
      c = mix(c, cream, smoothstep(-0.45, -0.62, z) * smoothstep(0.86, 0.98, y)); // rump patch
      c = mix(c, cream, smoothstep(0.34, 0.6, z) * 0.75); // chest
      c = mix(c, dark, smoothstep(0.07, 0.0, Math.abs(y - 0.88)) * smoothstep(0.45, 0.2, Math.abs(z)) * 0.6); // flank stripe
      return grain(c, x, y, z);
    }),
    fur,
  );
  RRIG.part(
    'tail',
    paintBy(
      fluff(
        loft(
          [
            [0, 1.14, -0.62, 0.01, 0.01],
            [0, 1.12, -0.68, 0.075, 0.05],
            [0, 1.02, -0.73, 0.06, 0.04],
            [0, 0.95, -0.73, 0.005, 0.005],
          ],
          12,
        ),
        0.014,
        45,
      ),
      (x, y, z) => grain(mix(cream, coat, smoothstep(1.08, 1.14, y)), x, y, z),
    ),
    fur,
    1,
    false,
  );

  // neck, head and throat mane move together
  const neck = loft(
    [
      [0, -0.1, -0.06, 0.01, 0.01],
      [0, -0.04, -0.02, 0.15, 0.19],
      [0, 0.14, 0.1, 0.108, 0.15],
      [0, 0.31, 0.19, 0.082, 0.108],
      [0, 0.4, 0.22, 0.01, 0.01],
    ],
    20,
    6,
  );
  const skull = loft(
    [
      [0, 0.39, 0.12, 0.005, 0.005],
      [0, 0.4, 0.17, 0.092, 0.098],
      [0, 0.42, 0.26, 0.112, 0.112],
      [0, 0.39, 0.37, 0.086, 0.092],
      [0, 0.35, 0.48, 0.066, 0.07],
      [0, 0.335, 0.56, 0.072, 0.064],
      [0, 0.33, 0.61, 0.05, 0.046],
      [0, 0.33, 0.632, 0.003, 0.003],
    ],
    20,
    6,
  );
  const headParts = [
    paintBy(fluff(neck, 0.012, 40), (x, y, z) =>
      grain(mix(coat, cream, smoothstep(0.02, 0.14, z - y * 0.55) * 0.9 + 0.25), x, y, z),
    ),
    paintBy(skull, (x, y, z) => {
      let c = mix(coat, back, smoothstep(0.42, 0.5, y));
      c = mix(c, dark, smoothstep(0.34, 0.45, z) * smoothstep(0.54, 0.46, z) * 0.7);
      c = mix(c, muzzle, smoothstep(0.5, 0.57, z));
      c = mix(c, cream, smoothstep(0.05, 0.025, Math.hypot(y - 0.43, z - 0.315)) * 0.55);
      return grain(c, x, y, z);
    }),
  ];
  for (let i = 0; i < 520; i++) {
    // shaggy white mane under the neck
    const u = rr(0, 0.95),
      a = rr(-1.5, 1.5),
      rx = lerp(0.142, 0.075, u),
      rz = lerp(0.182, 0.1, u);
    const p = V3(
      Math.sin(a) * rx,
      lerp(-0.04, 0.3, u) - Math.cos(a) * 0.055,
      lerp(-0.02, 0.19, u) + Math.cos(a) * rz * 0.85,
    );
    const len = rr(0.05, 0.12) * (1 - u * 0.45),
      ox = Math.sin(a) * 0.022;
    headParts.push(
      solid(
        taper(
          [
            p,
            V3(p.x + ox, p.y - len * 0.5, p.z + 0.02),
            V3(p.x + ox * 1.2 + rr(-0.012, 0.012), p.y - len, p.z + 0.008),
          ],
          0.007,
          0.001,
          4,
          4,
        ),
        mix(cream, coat, rr(0.15, 0.55)),
      ),
    );
  }
  for (const s of [1, -1])
    headParts.push(
      solid(
        new THREE.TorusGeometry(0.025, 0.009, 6, 12, Math.PI).rotateY(Math.PI / 2).translate(s * 0.104, 0.432, 0.313),
        dark,
      ),
    ); // eyelids
  RRIG.part('head', mergeGeometries(headParts), fur);

  const face = [];
  for (const s of [1, -1]) {
    face.push(
      paint(
        S0(0.022, 14, 10)
          .scale(0.7, 1, 1)
          .translate(s * 0.102, 0.428, 0.314),
        '#140b06',
      ),
    );
    face.push(paint(S0(0.0045, 8, 6).translate(s * 0.119, 0.436, 0.322), '#ffffff'));
    face.push(
      paint(
        S0(0.016, 10, 8)
          .scale(1, 0.65, 1)
          .rotateY(s * 0.5)
          .translate(s * 0.032, 0.347, 0.615),
        '#0d0806',
      ),
    );
  }
  face.push(paint(S0(0.028, 12, 9).scale(1.35, 0.8, 0.55).translate(0, 0.325, 0.622), '#2b1d17'));
  face.push(
    paint(taper([V3(-0.05, 0.305, 0.58), V3(0, 0.292, 0.618), V3(0.05, 0.305, 0.58)], 0.005, 0.005, 10, 4), '#1d100c'),
  );
  RRIG.part('face', mergeGeometries(face), gloss, 1, false);

  const ear = (r, h, z) =>
    new THREE.ConeGeometry(r, h, 12)
      .translate(0, h / 2, 0)
      .scale(1, 1, 0.45)
      .translate(0, 0, z);
  RRIG.part(
    'ear',
    mergeGeometries([solid(ear(0.042, 0.15, 0), coat), solid(ear(0.024, 0.11, 0.014), C('#8a6254'))]),
    fur,
    2,
    false,
  );

  const antlers = [];
  for (const s of [1, -1]) {
    const t = (pts, r0, r1) =>
      antlers.push(
        taper(
          pts.map(([x, y, z]) => V3(s * x, y, z)),
          r0,
          r1,
          14,
          7,
        ),
      );
    t(
      [
        [0.05, 0.49, 0.22],
        [0.15, 0.66, 0.09],
        [0.27, 0.87, -0.02],
        [0.3, 1.08, 0.02],
        [0.24, 1.24, 0.15],
      ],
      0.031,
      0.009,
    ); // main beam
    t(
      [
        [0.06, 0.51, 0.25],
        [0.07, 0.6, 0.36],
        [0.05, 0.64, 0.47],
        [0.04, 0.72, 0.52],
      ],
      0.018,
      0.005,
    ); // brow tine
    t(
      [
        [0.052, 0.635, 0.45],
        [0.055, 0.66, 0.54],
        [0.05, 0.71, 0.58],
      ],
      0.012,
      0.004,
    );
    t(
      [
        [0.12, 0.61, 0.13],
        [0.2, 0.74, 0.26],
        [0.2, 0.87, 0.36],
      ],
      0.018,
      0.005,
    ); // bez tine
    t(
      [
        [0.19, 0.73, 0.25],
        [0.24, 0.77, 0.36],
        [0.25, 0.83, 0.41],
      ],
      0.011,
      0.004,
    );
    t(
      [
        [0.27, 0.87, -0.02],
        [0.3, 0.95, -0.15],
        [0.28, 1.05, -0.2],
      ],
      0.017,
      0.005,
    ); // back tine
    t(
      [
        [0.3, 1.06, 0.01],
        [0.38, 1.17, -0.01],
        [0.4, 1.28, 0.03],
      ],
      0.014,
      0.004,
    );
    t(
      [
        [0.27, 1.17, 0.08],
        [0.31, 1.29, 0.11],
        [0.3, 1.37, 0.17],
      ],
      0.012,
      0.004,
    );
  }
  RRIG.part(
    'antler',
    mergeGeometries(antlers),
    std({ color: '#cdb996', roughness: 0.55, map: T.fur, bumpMap: T.fur, bumpScale: 2 }),
    1,
    true,
  );

  // harness rides on the neck so it stays put when they graze
  const collar = (r, tube) =>
    new THREE.TorusGeometry(r, tube, 8, 36)
      .rotateX(Math.PI / 2 + 0.55)
      .scale(0.9, 1, 1.08)
      .translate(0, 0.07, 0.045);
  RRIG.part(
    'collar',
    mergeGeometries([
      paint(collar(0.152, 0.028), '#8e1020'),
      paint(collar(0.158, 0.008).translate(0, 0.026, 0.016), '#d8a84a'),
      paint(collar(0.158, 0.008).translate(0, -0.026, -0.016), '#d8a84a'),
    ]),
    std({ vertexColors: true, roughness: 0.4 }),
    1,
    false,
  );
  const bells = [];
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
    const x = Math.sin(a) * 0.156,
      y = 0.07 - Math.cos(a) * 0.105 - 0.025,
      z = 0.045 + Math.cos(a) * 0.168;
    bells.push(
      S0(0.026, 12, 9).translate(x, y, z),
      new THREE.TorusGeometry(0.0265, 0.004, 4, 12).rotateX(Math.PI / 2).translate(x, y, z),
    );
  }
  RRIG.part(
    'bells',
    mergeGeometries(bells),
    std({ color: '#f2c460', metalness: 1, roughness: 0.2, envMapIntensity: 1.5 }),
    1,
    false,
  );
  // saddle blanket
  const drape = new THREE.CylinderGeometry(1, 1, 0.34, 32, 1, true, Math.PI - 1.35, 2.7)
    .rotateX(Math.PI / 2)
    .scale(0.274, 0.305, 1)
    .translate(0, 0.975, 0.12);
  const hems = [-0.17, 0.17].map((dz) =>
    paint(
      new THREE.TorusGeometry(1, 0.045, 6, 40, 2.7)
        .rotateZ(Math.PI / 2 - 1.35)
        .scale(0.278, 0.309, 0.278)
        .translate(0, 0.975, 0.12 + dz),
      '#d8a84a',
    ),
  );
  RRIG.part(
    'blanket',
    mergeGeometries([paint(drape, '#8e1020'), ...hems]),
    std({ vertexColors: true, roughness: 0.75, map: T.fabric, side: THREE.DoubleSide }),
    1,
    false,
  );

  // two-segment legs: thigh/forearm, then cannon bone and cloven hoof from the knee
  const thigh = loft(
    [
      [0, 0.12, 0, 0.01, 0.01],
      [0, 0.05, 0, 0.082, 0.135],
      [0, -0.1, 0, 0.07, 0.102],
      [0, -0.27, 0, 0.042, 0.056],
      [0, -0.42, 0, 0.038, 0.046],
      [0, -0.45, 0, 0.005, 0.005],
    ],
    14,
    4,
  );
  RRIG.part(
    'leg',
    paintBy(thigh, (x, y, z) => grain(mix(coat, dark, smoothstep(-0.14, -0.4, y)), x, y, z)),
    fur,
    4,
  );
  const cannon = loft(
    [
      [0, 0.035, 0, 0.005, 0.005],
      [0, 0, 0, 0.042, 0.052],
      [0, -0.09, 0, 0.029, 0.035],
      [0, -0.27, 0, 0.027, 0.031],
      [0, -0.34, 0.005, 0.037, 0.044],
      [0, -0.385, 0.018, 0.04, 0.046],
    ],
    12,
    4,
  );
  RRIG.part(
    'shin',
    paintBy(cannon, (x, y, z) => grain(mix(dark, cream, smoothstep(-0.27, -0.32, y)), x, y, z)),
    fur,
    4,
  );
  RRIG.part(
    'hoof',
    mergeGeometries(
      [1, -1].map((s) =>
        new THREE.CylinderGeometry(0.03, 0.05, 0.075, 12).scale(0.72, 1, 1.25).translate(s * 0.028, -0.402, 0.028),
      ),
    ),
    std({ color: '#17100c', roughness: 0.35 }),
    4,
    false,
  );
}
export const DEER_NAMES = ['Dasher', 'Dancer', 'Prancer', 'Vixen', 'Comet', 'Cupid', 'Donder', 'Blitzen'];
export function makeDeer(name, x, z) {
  const i = DEER.length;
  const d = {
    i,
    name,
    x,
    z,
    y: 0,
    vx: 0,
    vz: 0,
    heading: rnd(0, TAU),
    phase: rnd(0, TAU),
    mode: 'idle',
    graze: 0,
    home: false,
    fly: 0,
    gallop: 0,
    path: null,
    pi: 0,
    spot: null,
    jingleT: rnd(1, 4),
    panner: null,
    breathT: i * 0.35,
  };
  const tones = ['#ffffff', '#ffeeda', '#d9d2cf', '#fff3e6', '#e8d4c4', '#ffffff', '#cfc6c2', '#ffe8cc'];
  const c = C(tones[i % tones.length]);
  for (const part of ['body', 'head', 'tail']) RRIG.color(part, i, 0, c);
  for (let k = 0; k < 4; k++) {
    RRIG.color('leg', i, k, c);
    RRIG.color('shin', i, k, c);
  }
  for (let k = 0; k < 2; k++) RRIG.color('ear', i, k, c);
  DEER.push(d);
  return d;
}
// [x, z, rest thigh angle, rest knee angle, walk offset, gallop offset]; four-beat walk, paired gallop
const DEER_LEGS = [
  [0.14, 0.4, -0.02, 0.02, 4.71, 2.5],
  [-0.14, 0.4, -0.02, 0.02, 1.57, 3.0],
  [0.14, -0.38, 0.28, -0.44, 3.14, 0],
  [-0.14, -0.38, 0.28, -0.44, 0, 0.45],
];
export function writeDeer(d, t) {
  const sp = Math.hypot(d.vx, d.vz);
  const gal = (d.gallop = damp(d.gallop, sp > 2.5 || d.fly > 0.5 ? 1 : 0, 4, clock.dt));
  d.phase += clock.dt * (sp * (gal > 0.5 ? 2.2 : 4.2) + d.fly * 9);
  const sn = Math.sin(d.phase),
    cs = Math.cos(d.phase);
  const walkAmp = clamp(sp / 1.6, 0, 1) * 0.4 * (1 - gal);
  const pitch = gal * sn * 0.12 + d.fly * -0.08;
  const lift = gal * Math.max(0, cs) * 0.22 + Math.abs(sn) * walkAmp * 0.035;
  composeTo(_mB, d.x, d.y + lift, d.z, pitch, d.heading, 0, 'YXZ', 1);
  const br = 1 + Math.sin(t * (1.9 + gal * 5) + d.i) * 0.018;
  composeTo(_mL, 0, 0.98 * (1 - br), 0, 0, 0, 0, 'XYZ', br, br, 1);
  _mT.multiplyMatrices(_mB, _mL);
  RRIG.set('body', d.i, 0, _mT);
  RRIG.set('blanket', d.i, 0, _mT);
  composeTo(
    _mL,
    0,
    1.1,
    -0.64,
    0,
    Math.sin(t * 7 + d.i) * 0.06,
    Math.pow(Math.max(0, Math.sin(t * 0.9 + d.i * 2)), 8) * Math.sin(t * 18) * 0.3,
    'XYZ',
  );
  _mL.multiply(_mS.makeTranslation(0, -1.1, 0.64));
  _mT.multiplyMatrices(_mB, _mL);
  RRIG.set('tail', d.i, 0, _mT);
  const idle = 1 - gal;
  composeTo(
    _mL,
    0,
    1.12,
    0.42,
    d.graze * 1.7 - gal * 0.15 + Math.sin(t * 1.3 + d.i) * 0.04 * idle,
    Math.sin(t * 0.5 + d.i * 2) * 0.3 * idle * (1 - d.graze),
    Math.sin(t * 0.37 + d.i) * 0.05 * idle,
    'YXZ',
  );
  _mT.multiplyMatrices(_mB, _mL);
  for (const n of ['head', 'face', 'antler', 'collar', 'bells']) RRIG.set(n, d.i, 0, _mT);
  [1, -1].forEach((s, k) => {
    const flick = Math.pow(Math.max(0, Math.sin(t * 1.7 + d.i * 3 + k * 2.3)), 24);
    composeTo(_mL, s * 0.085, 0.47, 0.2, -0.25 - flick * 0.5 - gal * 0.6, 0, -s * (1.05 + flick * 0.35), 'XYZ');
    _mS.multiplyMatrices(_mT, _mL);
    RRIG.set('ear', d.i, k, _mS);
  });
  d.breathT -= clock.dt;
  if (d.breathT <= 0) {
    d.breathT = gal > 0.5 ? 0.45 : 2.6 + (d.i % 3) * 0.4;
    if (Math.hypot(d.x - camera.position.x, d.z - camera.position.z) < 22)
      breathPuff(_bv.set(0, 0.33, 0.68).applyMatrix4(_mT), d.heading);
  }
  DEER_LEGS.forEach(([lx, lz, rest, restK, wo, go], k) => {
    const front = lz > 0,
      ph = d.phase;
    const swing = (Math.sin(ph + wo) * walkAmp + Math.sin(ph + go) * 0.7 * gal) * (1 - d.fly);
    const flex =
      (Math.max(0, -Math.cos(ph + wo)) * walkAmp * 1.9 + Math.max(0, -Math.cos(ph + go)) * gal * 1.3) * (1 - d.fly);
    composeTo(
      _mL,
      lx,
      front ? 0.86 : 0.84,
      lz,
      rest * (1 - d.fly) + swing + d.fly * (front ? -0.9 : 0.85),
      0,
      0,
      'XYZ',
    );
    _mT.multiplyMatrices(_mB, _mL);
    RRIG.set('leg', d.i, k, _mT);
    composeTo(
      _mL,
      0,
      -0.42,
      0,
      restK * (1 - d.fly) + (front ? flex : -flex * 0.8) + d.fly * (front ? 1.7 : -0.5),
      0,
      0,
      'XYZ',
    );
    _mS.multiplyMatrices(_mT, _mL);
    RRIG.set('shin', d.i, k, _mS);
    RRIG.set('hoof', d.i, k, _mS);
  });
}
