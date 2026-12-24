// Santa
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, TAU, V3, clamp, clock, damp, lerp, mulberry32, smoothstep, wrapAngle } from '../core/helpers.js';
import { scene, std, withRim } from '../core/renderer.js';
import { tnoise } from '../world/textures.js';
import { M, T, box } from '../world/layout.js';
import { S0, paint } from './rig.js';
import { profR } from './townsfolk.js';
import { breathPuff, fluff, loft, paintBy, taper } from './sculpt.js';
import { solveArm } from './reach.js';
import { voiceLevel } from '../audio/voice.js';

export const SANTA = {
  x: 4.4,
  z: -26.2,
  y: 0,
  heading: 0.1,
  vx: 0,
  vz: 0,
  phase: 0,
  act: null,
  actT: 0,
  ice: false,
  air: false,
  vy: 0,
  jumpT: 0, // a jump asked for, kept for a moment
  landT: 0, // knees bend after landing
  breathT: 1,
};
// arm joints, shared with the IK below
const SHOULDER = { x: 0.385, y: 1.315 },
  UPPER = 0.31,
  FORE = 0.33;
export function buildSanta() {
  const R = mulberry32(25),
    rr = (a, b) => a + (b - a) * R();
  const red = withRim(
    new THREE.MeshPhysicalMaterial({
      color: '#b40f22',
      roughness: 0.88,
      sheen: 0.6,
      sheenColor: C('#ff6a5c'),
      sheenRoughness: 0.55,
      map: T.fabric,
      bumpMap: T.fabric,
      bumpScale: 0.7,
    }),
    0.7,
  );
  const redD = red.clone();
  redD.side = THREE.DoubleSide;
  withRim(redD, 0.7);
  const fur = withRim(
    new THREE.MeshPhysicalMaterial({
      color: '#fff6e8',
      roughness: 1,
      sheen: 0.35,
      sheenColor: C('#fff0dc'),
      sheenRoughness: 0.9,
      map: T.fur,
    }),
    0.3,
  );
  const hair = withRim(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.92,
      sheen: 0.3,
      sheenColor: C('#fff4e4'),
      sheenRoughness: 0.8,
    }),
    0.28,
  );
  const black = withRim(
    new THREE.MeshPhysicalMaterial({
      color: '#151518',
      roughness: 0.32,
      clearcoat: 0.8,
      clearcoatRoughness: 0.25,
      bumpMap: T.fur,
      bumpScale: 0.8,
    }),
    0.6,
  );
  const skin = withRim(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.55,
      sheen: 0.4,
      sheenColor: C('#ff9a80'),
      sheenRoughness: 0.5,
    }),
    0.45,
  );
  const gold = std({ color: '#f2c262', metalness: 1, roughness: 0.2, envMapIntensity: 1.4 });
  const gloss = std({ vertexColors: true, roughness: 0.12 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#cfe0ff',
    roughness: 0.02,
    metalness: 0,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const add = (geo, mat, parent, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  // short tufts standing out of a trim, combed slightly downwards, so its edge reads as fur
  const tufts = (g, count, len) => {
    const p = g.attributes.position,
      n = g.attributes.normal,
      out = [g];
    for (let k = 0; k < count; k++) {
      const i = Math.floor(R() * p.count),
        a = V3(p.getX(i), p.getY(i), p.getZ(i)),
        d = V3(n.getX(i) + rr(-0.45, 0.45), n.getY(i) + rr(-0.6, 0.25), n.getZ(i) + rr(-0.45, 0.45)).normalize(),
        l = len * rr(0.6, 1.25);
      const tuft = taper(
        [
          a.clone().addScaledVector(d, -l * 0.3),
          a.clone().addScaledVector(d, l * 0.5),
          a
            .clone()
            .addScaledVector(d, l)
            .add(V3(0, -l * 0.35, 0)),
        ],
        l * 0.42,
        l * 0.06,
        3,
        4,
      );
      // shaded like the trim underneath, so light falls on the fur as one soft surface
      const tn = tuft.attributes.normal;
      for (let j = 0; j < tn.count; j++) {
        d.set(tn.getX(j) * 0.3 + n.getX(i), tn.getY(j) * 0.3 + n.getY(i), tn.getZ(j) * 0.3 + n.getZ(i)).normalize();
        tn.setXYZ(j, d.x, d.y, d.z);
      }
      out.push(tuft);
    }
    return mergeGeometries(out);
  };
  const ring = (r, tube, y, sz = 1) =>
    tufts(
      fluff(
        new THREE.TorusGeometry(r, tube * 0.9, 14, 90)
          .rotateX(Math.PI / 2)
          .scale(1, 1, sz)
          .translate(0, y, 0),
        tube * 0.16,
        38,
      ),
      Math.round(r * tube * 60000),
      0.017 + tube * 0.1,
    );
  // repeat the weave often enough that it looks like cloth and not like scales
  const weave = (g, u, v) => {
    const q = g.attributes.uv;
    for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) * u, q.getY(i) * v);
    return g;
  };
  const lock = (pts, r, tint) => {
    const g = paint(taper(pts, r, r * 0.08, 7, 4), C('#fbf5ea').lerp(C('#c9c2b8'), tint)),
      p = g.attributes.position,
      n = g.attributes.normal,
      v = V3();
    // the whole head of hair is lit as one round mass, with only a little sparkle per strand
    for (let i = 0; i < n.count; i++) {
      v.set(p.getX(i), (p.getY(i) - 0.08) * 0.35, p.getZ(i)).normalize();
      v.set(v.x + n.getX(i) * 0.5, v.y + n.getY(i) * 0.5, v.z + n.getZ(i) * 0.5).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  };

  const root = new THREE.Group();
  scene.add(root);
  const body = group(root);
  const prof = [
    [0, 0.5],
    [0.385, 0.52],
    [0.392, 0.62],
    [0.388, 0.76],
    [0.408, 0.9],
    [0.424, 1.0],
    [0.415, 1.1],
    [0.375, 1.22],
    [0.322, 1.33],
    [0.245, 1.42],
    [0.13, 1.485],
    [0, 1.505],
  ];
  const coatG = new THREE.LatheGeometry(
    new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(48),
    72,
  );
  {
    // cloth folds bunching toward the belt and hem
    const p = coatG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        a = Math.atan2(x, z),
        w = Math.exp(-((y - 0.92) ** 2) / 0.008) + Math.exp(-((y - 0.64) ** 2) / 0.02) * 0.8 + 0.15,
        k = 1 + w * (Math.sin(a * 13 + y * 30) * 0.014 + Math.sin(a * 7 - y * 45) * 0.01);
      // broad shoulders over a round belly that sits forward
      const wide = 1 + 0.16 * smoothstep(1.08, 1.36, y),
        belly = z > 0 ? 1 + 0.09 * Math.exp(-((y - 0.99) ** 2) / 0.035) : 0.94;
      p.setXYZ(i, x * k * wide, y, z * k * 0.9 * belly);
    }
    coatG.computeVertexNormals();
    // the two poles have no area, so no normal of their own
    const n = coatG.attributes.normal;
    for (let i = 0; i < n.count; i++)
      if (Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) < 1e-3) n.setXYZ(i, 0, p.getY(i) > 1 ? 1 : -1, 0);
  }
  const coat = add(weave(coatG, 9, 5), red, body);
  add(ring(0.39, 0.06, 0.555, 0.92), fur, body);
  const front = (y) => profR(prof, y) * 0.9 * (1 + 0.09 * Math.exp(-((y - 0.99) ** 2) / 0.035)); // coat surface at the buttons
  const placket = (y0, y1) => {
    const s = [];
    for (let i = 0; i <= 6; i++) {
      const y = lerp(y0, y1, i / 6),
        e = i === 0 || i === 6 ? 0.5 : 1;
      s.push([0, y, front(y) + 0.008, 0.05 * e, 0.026 * e]);
    }
    return tufts(fluff(loft(s, 20, 7), 0.006, 40), Math.round((y1 - y0) * 1300), 0.02);
  };
  add(placket(0.57, 0.91), fur, body);
  add(placket(1.07, 1.46), fur, body);
  const belted = (g) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setZ(i, p.getZ(i) * 1.085);
    return g;
  };
  add(
    belted(new THREE.CylinderGeometry(0.438, 0.434, 0.12, 64, 1, true).scale(1, 1, 0.905).translate(0, 0.985, 0)),
    black,
    body,
  );
  for (const y of [0.927, 1.043])
    add(
      belted(
        new THREE.TorusGeometry(0.438, 0.008, 6, 64)
          .rotateX(Math.PI / 2)
          .scale(1, 1, 0.905)
          .translate(0, y, 0),
      ),
      black,
      body,
    );
  {
    // buckle
    const z = 0.438 * 0.905 * 1.085 + 0.014,
      frame = [
        [-0.095, 0.915],
        [0.095, 0.915],
        [0.095, 1.055],
        [-0.095, 1.055],
      ].map(([x, y]) => V3(x, y, z));
    for (let i = 0; i < 4; i++)
      add(new THREE.TubeGeometry(new THREE.LineCurve3(frame[i], frame[(i + 1) % 4]), 1, 0.017, 8), gold, body);
    for (const q of frame) add(S0(0.017, 8, 6).translate(q.x, q.y, q.z), gold, body);
    add(box(0.12, 0.012, 0.012, 0.03, 0.985, z + 0.01), gold, body);
  }
  add(ring(0.17, 0.052, 1.455), fur, body);

  const legs = [],
    knees = [];
  for (const s of [1, -1]) {
    const pv = group(body, s * 0.15, 0.78, 0);
    add(new THREE.CapsuleGeometry(0.112, 0.26, 6, 18).translate(0, -0.18, 0), red, pv);
    const kn = group(pv, 0, -0.36, 0);
    add(S0(0.108, 16, 12), red, kn);
    add(new THREE.CapsuleGeometry(0.102, 0.08, 6, 16).translate(0, -0.07, 0), red, kn);
    add(ring(0.118, 0.046, -0.12), fur, kn);
    add(
      loft(
        [
          [0, -0.1, 0, 0.11, 0.11],
          [0, -0.22, -0.005, 0.104, 0.108],
          [0, -0.33, 0, 0.1, 0.112],
          [0, -0.39, 0.01, 0.098, 0.11],
        ],
        20,
      ),
      black,
      kn,
    );
    add(
      loft(
        [
          [0, -0.36, -0.11, 0.01, 0.01],
          [0, -0.36, -0.08, 0.095, 0.062],
          [0, -0.355, 0.04, 0.11, 0.072],
          [0, -0.375, 0.16, 0.098, 0.056],
          [0, -0.39, 0.225, 0.062, 0.038],
          [0, -0.395, 0.245, 0.005, 0.005],
        ],
        20,
      ),
      black,
      kn,
    );
    add(
      loft(
        [
          [0, -0.432, -0.115, 0.01, 0.008],
          [0, -0.432, -0.085, 0.108, 0.018],
          [0, -0.432, 0.16, 0.112, 0.018],
          [0, -0.432, 0.235, 0.07, 0.018],
          [0, -0.432, 0.255, 0.01, 0.008],
        ],
        20,
      ),
      std({ color: '#2a1a10', roughness: 0.8 }),
      kn,
    );
    add(new THREE.TorusGeometry(0.106, 0.012, 6, 30).rotateX(Math.PI / 2).translate(0, -0.27, 0), black, kn);
    add(box(0.05, 0.045, 0.016, 0, -0.27, 0.117), gold, kn);
    legs.push(pv);
    knees.push(kn);
  }
  const arms = [];
  for (const s of [1, -1]) {
    const pv = group(body, s * SHOULDER.x, SHOULDER.y, 0);
    add(
      weave(
        loft(
          [
            [-s * 0.055, 0.075, 0, 0.02, 0.03],
            [-s * 0.03, 0.06, 0, 0.08, 0.09],
            [-s * 0.008, 0.01, 0, 0.108, 0.116],
            [0, -0.09, 0, 0.107, 0.112],
            [0, -0.2, 0, 0.101, 0.104],
            [0, -UPPER, 0, 0.096, 0.098],
            [0, -UPPER - 0.05, 0, 0.05, 0.05],
          ],
          24,
          5,
        ),
        1,
        1,
      ),
      red,
      pv,
    );
    const elbow = group(pv, 0, -UPPER, 0);
    add(S0(0.097, 18, 14), red, elbow);
    add(
      loft(
        [
          [0, 0.03, 0, 0.09, 0.092],
          [0, -0.06, 0, 0.1, 0.1],
          [0, -0.16, 0, 0.106, 0.106],
          [0, -0.215, 0, 0.1, 0.1],
        ],
        24,
        4,
      ),
      redD,
      elbow,
    );
    add(ring(0.088, 0.044, -0.215), fur, elbow);
    // the glove: IK puts the point between palm and fingertips on whatever he holds
    const hand = group(elbow, 0, -FORE, 0);
    const glove = [
      new THREE.CylinderGeometry(0.06, 0.056, 0.09, 16).translate(0, 0.055, 0),
      S0(0.06, 18, 14).scale(0.68, 1.05, 1).translate(0, 0.005, 0),
      new THREE.CapsuleGeometry(0.0195, 0.05, 4, 10).rotateX(-0.6).translate(-s * 0.016, 0.0, 0.064),
    ];
    for (let k = 0; k < 4; k++) {
      const z = 0.041 - k * 0.0275,
        l = 0.052 - Math.abs(k - 1.4) * 0.006;
      glove.push(
        new THREE.CapsuleGeometry(0.0168, l, 4, 10).rotateZ(-s * 0.22).translate(-s * 0.006, -0.06, z),
        new THREE.CapsuleGeometry(0.0155, l * 0.6, 4, 10).rotateZ(-s * 0.75).translate(-s * 0.03, -0.103, z),
      );
    }
    add(mergeGeometries(glove), black, hand);
    arms.push({ pv, elbow, hand, w: 0, target: V3(), q: new THREE.Quaternion() });
  }

  // head: one sculpted surface with eye sockets, brow and cheeks, flushed where the cold bites
  const head = group(body, 0, 1.49, 0.03);
  const tone = C('#e8b08e'),
    flush = C('#d9685c');
  const blush = (x, y, z) => {
    const c = tone.clone().lerp(flush, 0.75 * Math.exp(-((Math.abs(x) - 0.092) ** 2 + (y - 0.15) ** 2) / 0.0012));
    return c.multiplyScalar(0.93 + 0.12 * tnoise(x * 70 + 40, y * 70 + z * 50 + 40, 512));
  };
  const hg = S0(0.17, 64, 48);
  {
    const p = hg.attributes.position;
    const bump = (x, y, cx, cy, s) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / s);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i) * 1.04 + 0.17,
        z = p.getZ(i);
      if (z > 0) {
        const ax = Math.abs(x);
        z +=
          -0.02 * bump(ax, y, 0.055, 0.21, 0.0007) +
          0.012 * bump(ax, y, 0.052, 0.255, 0.0009) +
          0.018 * bump(ax, y, 0.09, 0.145, 0.0011) +
          0.004 * Math.sin(y * 260) * smoothstep(0.27, 0.29, y) * smoothstep(0.33, 0.31, y);
      }
      p.setXYZ(i, x, y, z + 0.02);
    }
    hg.computeVertexNormals();
  }
  add(paintBy(hg, blush), skin, head);
  const nose = [
    loft(
      [
        [0, 0.245, 0.168, 0.004, 0.004],
        [0, 0.225, 0.18, 0.018, 0.016],
        [0, 0.19, 0.194, 0.022, 0.022],
        [0, 0.165, 0.198, 0.028, 0.024],
        [0, 0.15, 0.19, 0.004, 0.004],
      ],
      16,
    ),
    S0(0.033, 20, 14).scale(1.05, 0.92, 0.95).translate(0, 0.17, 0.2),
    S0(0.019, 12, 10).translate(0.029, 0.162, 0.188),
    S0(0.019, 12, 10).translate(-0.029, 0.162, 0.188),
  ];
  add(
    mergeGeometries(
      nose.map((g) => paintBy(g, (x, y, z) => tone.clone().lerp(flush, 0.35 + 0.55 * smoothstep(0.21, 0.165, y)))),
    ),
    skin,
    head,
  );
  const eyes = [],
    lids = [];
  for (const s of [1, -1]) {
    const ex = s * 0.056,
      ey = 0.214;
    eyes.push(
      paint(S0(0.021, 18, 14).translate(ex, ey, 0.151), '#e9e4de'),
      paint(
        S0(0.0142, 16, 12)
          .scale(1, 1, 0.5)
          .translate(ex, ey - 0.002, 0.1672),
        '#1d3a55',
      ),
      paint(
        S0(0.0126, 16, 12)
          .scale(1, 1, 0.5)
          .translate(ex, ey - 0.002, 0.1688),
        '#4b8fc4',
      ),
      paint(
        S0(0.0074, 12, 9)
          .scale(1, 1, 0.5)
          .translate(ex, ey - 0.002, 0.1725),
        '#08070a',
      ),
      paint(S0(0.0032, 8, 6).translate(ex + 0.005, ey + 0.004, 0.1762), '#ffffff'),
    );
    const lid = group(head, ex, ey, 0.151);
    add(
      paintBy(new THREE.SphereGeometry(0.0232, 18, 10, 0, TAU, 0, 1.2), () => tone.clone().multiplyScalar(0.9)),
      skin,
      lid,
      false,
    );
    lids.push(lid);
    add(
      paint(
        new THREE.TorusGeometry(0.0215, 0.0045, 6, 16, Math.PI).rotateZ(Math.PI).translate(ex, ey - 0.002, 0.164),
        tone.clone().multiplyScalar(0.85),
      ),
      skin,
      head,
      false,
    );
    add(
      paintBy(
        mergeGeometries([
          S0(0.036, 14, 10).scale(0.5, 1, 0.75),
          S0(0.017, 10, 8)
            .scale(0.5, 1, 0.75)
            .translate(s * 0.008, -0.022, 0.004),
        ]).translate(s * 0.17, 0.18, 0.005),
        () => tone.clone().lerp(flush, 0.3),
      ),
      skin,
      head,
      false,
    );
  }
  add(mergeGeometries(eyes), gloss, head, false);
  // half-moon spectacles
  const wire = [];
  for (const s of [1, -1]) {
    wire.push(
      new THREE.TorusGeometry(0.036, 0.0032, 6, 36)
        .scale(1, 0.82, 1)
        .rotateY(s * 0.12)
        .translate(s * 0.056, 0.208, 0.214),
    );
    wire.push(
      taper(
        [
          V3(s * 0.092, 0.212, 0.206),
          V3(s * 0.155, 0.21, 0.13),
          V3(s * 0.178, 0.205, 0.02),
          V3(s * 0.172, 0.16, -0.01),
        ],
        0.0028,
        0.0028,
        20,
        5,
      ),
    );
    add(
      new THREE.CircleGeometry(0.035, 28)
        .scale(1, 0.82, 1)
        .rotateY(s * 0.12)
        .translate(s * 0.056, 0.208, 0.214),
      glass,
      head,
      false,
    );
  }
  wire.push(taper([V3(-0.021, 0.212, 0.216), V3(0, 0.22, 0.226), V3(0.021, 0.212, 0.216)], 0.003, 0.003, 10, 5));
  add(mergeGeometries(wire), gold, head, false);
  const mouth = group(head, 0, 0.108, 0.176);
  add(paint(S0(0.028, 16, 12).scale(1.35, 0.5, 0.45), '#3a0d10'), gloss, mouth, false);
  add(paint(S0(0.02, 14, 10).scale(1.55, 0.42, 0.7).translate(0, -0.015, 0.004), '#b4584e'), gloss, mouth, false);

  // beard, moustache, brows and hair: individual curling locks
  const jaw = group(head);
  add(
    paintBy(
      fluff(
        loft(
          [
            [0, 0.14, -0.01, 0.01, 0.01],
            [0, 0.085, 0.04, 0.15, 0.08],
            [0, 0.015, 0.085, 0.148, 0.076],
            [0, -0.06, 0.15, 0.12, 0.05],
            [0, -0.125, 0.2, 0.075, 0.03],
            [0, -0.165, 0.225, 0.03, 0.014],
            [0, -0.18, 0.23, 0.004, 0.004],
          ],
          32,
          8,
        ),
        0.012,
        60,
      ),
      () => C('#e6dfd2'),
    ),
    hair,
    jaw,
  );
  const bez = (a, b, c, amp, f, ph) => {
    const out = [];
    for (let i = 0; i <= 6; i++) {
      const u = i / 6,
        v = 1 - u,
        w = amp * u;
      out.push(
        V3(
          v * v * a.x + 2 * u * v * b.x + u * u * c.x + Math.sin(u * f + ph) * w,
          v * v * a.y + 2 * u * v * b.y + u * u * c.y,
          v * v * a.z + 2 * u * v * b.z + u * u * c.z + Math.cos(u * f + ph) * w,
        ),
      );
    }
    return out;
  };
  const onChest = (p) => {
    const r = profR(prof, p.y + 1.49) + 0.055;
    if (Math.abs(p.x) < r && p.y < 0.05)
      p.z = Math.max(p.z, Math.sqrt(r * r - p.x * p.x) * 0.9 - 0.03 + (p.z - 0.2) * 0.12);
    return p;
  };
  const beard = [];
  for (let i = 0; i < 1000; i++) {
    const a = rr(-1.75, 1.75),
      front = Math.max(0, Math.cos(a)),
      y0 = rr(-0.035, 0.07) + (1 - front) * rr(0.02, 0.13) + (Math.abs(a) > 0.55 ? rr(0, 0.05) : 0);
    const rx = 0.158 * Math.sqrt(Math.max(0.2, 1 - ((y0 - 0.17) / 0.18) ** 2)),
      len = rr(0.09, 0.15) + front ** 2 * rr(0.05, 0.15);
    const p0 = V3(Math.sin(a) * rx, y0, Math.cos(a) * rx + 0.022),
      p1 = V3(p0.x * 1.22, y0 - len * 0.45, p0.z + 0.06 * front + 0.02),
      p2 = V3(p0.x * rr(0.72, 1.08), y0 - len, p0.z + rr(0.03, 0.11) * front);
    beard.push(
      lock(bez(p0, p1, p2, rr(0.006, 0.02), rr(7, 13), rr(0, TAU)).map(onChest), rr(0.011, 0.018), rr(0, 0.45)),
    );
  }
  add(mergeGeometries(beard), hair, jaw);
  const top = [];
  for (const s of [1, -1]) {
    for (let i = 0; i < 70; i++) {
      const p0 = V3(s * rr(0.004, 0.03), 0.138 + rr(-0.012, 0.008), 0.2 + rr(-0.008, 0.008)),
        p2 = V3(s * rr(0.11, 0.19), rr(0.055, 0.13), rr(0.13, 0.19));
      top.push(
        lock(
          bez(p0, V3(s * rr(0.07, 0.1), rr(0.09, 0.125), 0.23), p2, rr(0.003, 0.009), rr(6, 10), rr(0, TAU)),
          rr(0.007, 0.011),
          rr(0, 0.3),
        ),
      );
    }
    for (let i = 0; i < 26; i++) {
      const u = rr(0, 1),
        p0 = V3(s * (0.022 + u * 0.075), 0.25 + Math.sin(u * 2.6) * 0.008 + (1 - u) * 0.013, 0.188 - u * u * 0.03);
      top.push(
        lock(
          [
            p0,
            V3(p0.x + s * 0.018, p0.y + 0.012, p0.z + 0.006),
            V3(p0.x + s * rr(0.028, 0.045), p0.y + rr(-0.006, 0.012), p0.z - 0.008),
          ],
          0.0055,
          rr(0, 0.3),
        ),
      );
    }
  }
  for (let i = 0; i < 260; i++) {
    const a = rr(1.62, TAU - 1.62),
      y0 = rr(0.16, 0.28),
      rx = 0.17 * Math.sqrt(Math.max(0.15, 1 - ((y0 - 0.17) / 0.18) ** 2)),
      p0 = V3(Math.sin(a) * rx, y0, Math.cos(a) * rx + 0.02),
      p2 = V3(p0.x * rr(1, 1.3), y0 - rr(0.13, 0.22), p0.z * 1.12);
    top.push(
      lock(
        bez(p0, V3(p0.x * 1.3, y0 - 0.06, p0.z * 1.3), p2, rr(0.008, 0.02), rr(7, 12), rr(0, TAU)),
        rr(0.01, 0.016),
        rr(0.1, 0.6),
      ),
    );
  }
  add(mergeGeometries(top), hair, head);

  const hatG = new THREE.ConeGeometry(0.188, 0.56, 40, 30, true).translate(0, 0.28, 0);
  {
    const p = hatG.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getY(i) / 0.56,
        k = 1 + Math.sin(t * 46 + Math.atan2(p.getX(i), p.getZ(i)) * 2) * 0.05 * smoothstep(0.15, 0.6, t);
      p.setX(i, p.getX(i) * k + t * t * 0.27);
      p.setZ(i, p.getZ(i) * k - t * t * 0.2);
      p.setY(i, p.getY(i) - t * t * t * 0.2);
    }
    hatG.computeVertexNormals();
  }
  const hat = group(head, 0, 0.305, 0);
  hat.rotation.x = -0.14;
  add(weave(hatG, 5, 3), redD, hat);
  add(ring(0.18, 0.05, 0.005), fur, hat);
  add(tufts(fluff(S0(0.066, 28, 20), 0.008, 40), 700, 0.026).translate(0.27, 0.36, -0.2), fur, hat);
  // the sack (shows the gifts you carry)
  const sack = group(body, 0.06, 1.18, -0.43);
  const sg = S0(0.36, 40, 30).scale(0.95, 1.08, 0.72);
  fluff(sg, 0.028, 9);
  const burlap = withRim(std({ map: T.burlap, bumpMap: T.burlap, bumpScale: 3, roughness: 0.95 }), 0.6);
  add(sg, burlap, sack);
  add(new THREE.CylinderGeometry(0.09, 0.14, 0.16, 20).translate(0, 0.42, 0), burlap, sack);
  add(new THREE.TorusGeometry(0.1, 0.022, 6, 16).rotateX(Math.PI / 2).translate(0, 0.43, 0), gold, sack);
  const peeks = [];
  for (let k = 0; k < 3; k++) {
    const m = new THREE.Mesh(box(0.17, 0.17, 0.17), std({ color: '#b3152c', roughness: 0.5, map: T.fabric }));
    m.position.set((k - 1) * 0.11, 0.52 + (k === 1 ? 0.05 : 0), (k - 1) * -0.03);
    m.rotation.set(rr(-0.3, 0.3), rr(0, 1), rr(-0.3, 0.3));
    const rb = new THREE.Mesh(box(0.18, 0.18, 0.04), M.ribbon);
    m.add(rb);
    m.visible = false;
    sack.add(m);
    peeks.push(m);
  }
  add(
    taper(
      [
        V3(-0.06, 1.6, -0.4),
        V3(-0.2, 1.53, -0.2),
        V3(-0.255, 1.455, 0.02),
        V3(-0.24, 1.34, 0.23),
        V3(-0.15, 1.2, 0.365),
        V3(-0.02, 1.06, 0.425),
      ],
      0.021,
      0.021,
      40,
      8,
    ),
    std({ color: '#5a3a24', roughness: 0.8 }),
    body,
    false,
  );
  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 8).rotateX(-Math.PI / 2), M.carrot);
  carrot.position.set(0, -0.05, 0.08);
  carrot.visible = false;
  arms[1].hand.add(carrot);
  const snowball = new THREE.Mesh(S0(0.085, 12, 9), M.snowSoft);
  snowball.position.set(0.03, -0.075, 0.02);
  snowball.visible = false;
  arms[1].hand.add(snowball);
  Object.assign(SANTA, {
    root,
    body,
    coat,
    legs,
    knees,
    arms,
    head,
    lids,
    mouth,
    jaw,
    hat,
    sack,
    peeks,
    carrot,
    snowball,
    anim: { ...santaRest(), open: 0 },
    pose: { lean: 0, roll: 0, nod: 0, smile: 0, kneel: false },
  });
}
const santaRest = () => ({
  legL: 0,
  legR: 0,
  kneeL: 0.03,
  kneeR: 0.03,
  armL: 0,
  armR: 0,
  armLz: 0.24,
  armRz: -0.24,
  elbL: -0.22,
  elbR: -0.22,
  lean: 0,
  bob: 0,
  yOff: 0,
  headYaw: 0,
  headPitch: 0,
  roll: 0,
  belly: 0,
  open: 0,
});
const _sb = new THREE.Vector3(),
  _pole = new THREE.Vector3();
// bend each arm so the glove sits on its target (world space), blended in by w
function reachArms() {
  const S = SANTA;
  if (!S.arms[0].w && !S.arms[1].w) return;
  S.root.updateMatrixWorld(true);
  S.arms.forEach((arm, k) => {
    if (!arm.w) return;
    const sd = k ? -1 : 1;
    S.body.worldToLocal(_sb.copy(arm.target));
    _sb.sub(arm.pv.position);
    const e = solveArm(arm.q, _sb, UPPER, FORE + 0.045, _pole.set(sd * 0.75, -0.8, -0.35));
    arm.pv.quaternion.slerp(arm.q, arm.w);
    arm.elbow.rotation.x = lerp(arm.elbow.rotation.x, e, arm.w);
  });
}

export function animateSanta(t) {
  const S = SANTA,
    a = S.anim;
  const sp = Math.hypot(S.vx, S.vz);
  const R = santaRest();
  if (sp > 0.15 && !S.act) {
    const run = clamp((sp - 3) / 2.5, 0, 1);
    S.phase += clock.dt * sp * (2.4 - run * 0.5);
    const sn = Math.sin(S.phase),
      cs = Math.cos(S.phase),
      amp = clamp(sp / 3, 0, 1) * (0.55 + run * 0.25);
    R.legL = sn * amp;
    R.legR = -sn * amp;
    R.kneeL = 0.08 + Math.max(0, -cs) * amp * (1.5 + run * 0.6);
    R.kneeR = 0.08 + Math.max(0, cs) * amp * (1.5 + run * 0.6);
    R.armL = -sn * amp * 0.8;
    R.armR = sn * amp * 0.8;
    R.armLz = 0.27 + run * 0.15;
    R.armRz = -0.27 - run * 0.15;
    R.elbL = -0.3 - run * 0.9 + sn * amp * 0.3;
    R.elbR = -0.3 - run * 0.9 - sn * amp * 0.3;
    R.bob = Math.abs(cs) * (0.04 + run * 0.05);
    R.lean = 0.06 + run * 0.12;
    R.roll = cs * 0.045;
    R.belly = Math.cos(S.phase * 2) * 0.03 * (1 + run);
  } else {
    R.bob = Math.sin(t * 1.7) * 0.006;
    R.armL = Math.sin(t * 0.8) * 0.05;
    R.armR = Math.sin(t * 0.9 + 1) * 0.05;
    R.belly = Math.sin(t * 1.7) * 0.012;
    R.roll = Math.sin(t * 0.55) * 0.016;
    R.headPitch = Math.sin(t * 0.43) * 0.04;
    R.headYaw = Math.sin(t * 0.29) * 0.12;
  }
  if (S.air) {
    // knees tucked and arms out on the way up, legs reaching for the ground on the way down
    const up = clamp(S.vy / 5 + 0.5, 0, 1);
    R.legL = lerp(-0.35, -1.05, up);
    R.kneeL = lerp(0.35, 1.35, up);
    R.legR = lerp(-0.1, -0.3, up);
    R.kneeR = lerp(0.3, 1.1, up);
    R.armL = R.armR = lerp(-0.3, -0.9, up);
    R.armLz = lerp(1.15, 0.75, up);
    R.armRz = -R.armLz;
    R.elbL = R.elbR = -0.6;
    R.lean = lerp(0.02, 0.16, up);
    R.bob = R.roll = 0;
    R.belly = -0.05;
  } else if (S.landT > 0) {
    R.yOff = -0.13;
    R.legL -= 0.55;
    R.legR -= 0.55;
    R.kneeL += 1.0;
    R.kneeR += 1.0;
    R.lean += 0.14;
    R.belly = 0.1;
  }
  if (S.act === 'ho') {
    const k = Math.sin(t * 13);
    R.armL = R.armR = -0.45;
    R.armLz = 0.55;
    R.armRz = -0.55;
    R.elbL = R.elbR = -1.25;
    R.lean = -0.18;
    R.headPitch = -0.3;
    R.bob = Math.abs(k) * 0.05;
    R.belly = k * 0.06;
    R.open = 0.4 + Math.max(0, k) * 0.6;
  }
  if (S.act === 'throw') {
    const p = 1 - S.actT / 0.5;
    R.armR = p < 0.45 ? 0.9 + p : -2.0;
    R.armRz = -0.3;
    R.elbR = p < 0.45 ? -1.5 : -0.1;
    R.lean = p < 0.45 ? -0.05 : 0.12;
  }
  if (S.act === 'hand') {
    // hands go where src/game/handover.js puts them; here the body follows
    const P = S.pose;
    R.lean = P.lean;
    R.roll = P.roll;
    R.headPitch = P.nod;
    R.open = P.smile;
    R.belly += P.smile * Math.sin(t * 11) * 0.025;
    if (P.kneel) {
      R.yOff = -0.3;
      R.legL = -1.42;
      R.kneeL = 1.42;
      R.legR = 0.2;
      R.kneeR = 1.5;
    }
  }
  if (S.act === 'wave') {
    R.armRz = -2.2 + Math.sin(t * 9) * 0.2;
    R.elbR = -0.6 + Math.sin(t * 9) * 0.35;
  }
  if (S.act === 'pick') {
    R.lean = 0.55;
    R.armL = R.armR = -0.9;
    R.elbL = R.elbR = -0.15;
    R.legL = R.legR = -0.35;
    R.kneeL = R.kneeR = 0.7;
    R.yOff = -0.08;
  }
  const loud = voiceLevel(S);
  if (loud > 0) R.open = 0.12 + loud * 0.9;
  if (S.lookAt) {
    const ang = wrapAngle(Math.atan2(S.lookAt.x - S.x, S.lookAt.z - S.z) - S.heading);
    R.headYaw = clamp(ang, -0.9, 0.9);
  }
  for (const key in R)
    a[key] = damp(
      a[key],
      R[key],
      key === 'yOff' && S.landT > 0 ? 22 : key === 'lean' || key === 'yOff' ? 8 : key === 'open' ? 22 : 12,
      clock.dt,
    );
  S.root.position.set(S.x, S.y, S.z);
  S.root.rotation.y = S.heading;
  S.body.position.y = a.bob + a.yOff;
  S.body.rotation.set(a.lean, 0, a.roll);
  S.coat.scale.set(1 + a.belly * 0.6, 1 - a.belly * 0.25, 1 + a.belly * 0.6);
  S.legs[0].rotation.x = a.legL;
  S.legs[1].rotation.x = a.legR;
  S.knees[0].rotation.x = a.kneeL;
  S.knees[1].rotation.x = a.kneeR;
  S.arms[0].pv.rotation.set(a.armL, 0, a.armLz, 'ZXY');
  S.arms[1].pv.rotation.set(a.armR, 0, a.armRz, 'ZXY');
  S.arms[0].elbow.rotation.x = a.elbL;
  S.arms[1].elbow.rotation.x = a.elbR;
  S.head.rotation.set(a.headPitch, a.headYaw, 0, 'YXZ');
  reachArms();
  const blink = t % 4.1 < 0.13 || (t % 11.7 > 0.3 && t % 11.7 < 0.42) ? 1 : 0;
  for (const lid of S.lids) lid.rotation.x = lerp(0.12 + a.open * 0.4, 1.55, blink); // eyes crinkle when he laughs
  S.mouth.scale.set(1 + a.open * 0.15, 0.2 + a.open * 1.5, 1);
  S.jaw.position.y = -a.open * 0.022;
  S.hat.rotation.z = Math.sin(S.phase) * 0.06 * clamp(sp / 3, 0, 1);
  S.breathT -= clock.dt;
  if (S.breathT <= 0) {
    S.breathT = sp > 3 ? 0.55 : 2.8;
    S.root.updateMatrixWorld();
    breathPuff(S.head.localToWorld(_sb.set(0, 0.11, 0.26)), S.heading + a.headYaw);
  }
}
