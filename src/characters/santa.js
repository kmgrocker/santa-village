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
  breathT: 1,
};
export function buildSanta() {
  const R = mulberry32(25),
    rr = (a, b) => a + (b - a) * R();
  const red = withRim(
    new THREE.MeshPhysicalMaterial({
      color: '#a80c24',
      roughness: 0.75,
      sheen: 1,
      sheenColor: C('#ff5a68'),
      sheenRoughness: 0.4,
      map: T.fabric,
      bumpMap: T.fabric,
      bumpScale: 2,
    }),
    1.1,
  );
  const redD = red.clone();
  redD.side = THREE.DoubleSide;
  withRim(redD, 1.1);
  const fur = withRim(
    new THREE.MeshPhysicalMaterial({
      color: '#f3efe6',
      roughness: 1,
      sheen: 1,
      sheenColor: C('#ffffff'),
      sheenRoughness: 0.6,
      map: T.fur,
      bumpMap: T.fur,
      bumpScale: 4,
    }),
    0.8,
  );
  const hair = withRim(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.65,
      sheen: 1,
      sheenColor: C('#ffffff'),
      sheenRoughness: 0.35,
    }),
    0.5,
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
  const ring = (r, tube, y, sz = 1) =>
    fluff(
      new THREE.TorusGeometry(r, tube, 18, 120)
        .rotateX(Math.PI / 2)
        .scale(1, 1, sz)
        .translate(0, y, 0),
      tube * 0.3,
      55,
    );
  const lock = (pts, r, tint) => paint(taper(pts, r, r * 0.08, 7, 4), C('#f4f1ea').lerp(C('#bfc2cc'), tint));

  const root = new THREE.Group();
  scene.add(root);
  const body = group(root);
  const prof = [
    [0, 0.52],
    [0.36, 0.54],
    [0.39, 0.66],
    [0.43, 0.86],
    [0.455, 1.0],
    [0.43, 1.14],
    [0.37, 1.3],
    [0.27, 1.44],
    [0.12, 1.52],
    [0, 1.54],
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
      p.setXYZ(i, x * k, y, z * k * 0.9);
    }
    coatG.computeVertexNormals();
  }
  const coat = add(coatG, red, body);
  add(ring(0.382, 0.068, 0.565, 0.9), fur, body);
  const placket = (y0, y1) => {
    const s = [];
    for (let i = 0; i <= 6; i++) {
      const y = lerp(y0, y1, i / 6),
        e = i === 0 || i === 6 ? 0.5 : 1;
      s.push([0, y, profR(prof, y) * 0.9 + 0.012, 0.062 * e, 0.032 * e]);
    }
    return fluff(loft(s, 24, 8), 0.011, 55);
  };
  add(placket(0.57, 0.91), fur, body);
  add(placket(1.07, 1.46), fur, body);
  add(new THREE.CylinderGeometry(0.466, 0.462, 0.13, 56, 1, true).scale(1, 1, 0.9).translate(0, 0.985, 0), black, body);
  for (const y of [0.922, 1.048])
    add(
      new THREE.TorusGeometry(0.466, 0.009, 6, 64)
        .rotateX(Math.PI / 2)
        .scale(1, 1, 0.9)
        .translate(0, y, 0),
      black,
      body,
    );
  {
    // buckle
    const z = 0.466 * 0.9 + 0.016,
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
  add(ring(0.14, 0.05, 1.47), fur, body);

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
    const pv = group(body, s * 0.355, 1.29, 0);
    add(S0(0.105, 16, 12).scale(1, 0.95, 1), red, pv);
    add(new THREE.CapsuleGeometry(0.103, 0.18, 6, 16).translate(0, -0.13, 0), red, pv);
    const elbow = group(pv, 0, -0.26, 0);
    add(S0(0.098, 16, 12), red, elbow);
    add(
      fluff(new THREE.CylinderGeometry(0.096, 0.114, 0.2, 28, 8, true).translate(0, -0.1, 0), 0.006, 30),
      redD,
      elbow,
    );
    add(ring(0.104, 0.05, -0.21), fur, elbow);
    const hand = group(elbow, 0, -0.3, 0);
    add(new THREE.CylinderGeometry(0.074, 0.062, 0.09, 16).translate(0, 0.035, 0), black, hand);
    add(S0(0.085, 18, 14).scale(0.72, 1.15, 0.9).translate(0, -0.015, 0), black, hand);
    add(new THREE.CapsuleGeometry(0.028, 0.055, 4, 10).rotateX(-0.75).translate(-s * 0.025, -0.01, 0.072), black, hand);
    for (let k = 0; k < 3; k++)
      add(
        new THREE.TorusGeometry(0.047, 0.004, 4, 10, Math.PI)
          .rotateY(Math.PI / 2)
          .translate(s * 0.05, -0.03, -0.03 + k * 0.03),
        black,
        hand,
        false,
      );
    arms.push({ pv, elbow, hand });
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
      paint(S0(0.0115, 14, 10).scale(1, 1, 0.55).translate(ex, ey, 0.1705), '#3f79b0'),
      paint(S0(0.0058, 10, 8).scale(1, 1, 0.55).translate(ex, ey, 0.1757), '#08070a'),
      paint(S0(0.003, 6, 4).translate(ex + 0.005, ey + 0.005, 0.179), '#ffffff'),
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
        .translate(s * 0.056, 0.194, 0.215),
    );
    wire.push(
      taper(
        [V3(s * 0.092, 0.2, 0.21), V3(s * 0.155, 0.21, 0.13), V3(s * 0.178, 0.205, 0.02), V3(s * 0.172, 0.16, -0.01)],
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
        .translate(s * 0.056, 0.194, 0.215),
      glass,
      head,
      false,
    );
  }
  wire.push(taper([V3(-0.021, 0.202, 0.217), V3(0, 0.213, 0.232), V3(0.021, 0.202, 0.217)], 0.003, 0.003, 10, 5));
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
            [0, 0.085, 0.05, 0.15, 0.085],
            [0, 0.015, 0.1, 0.135, 0.08],
            [0, -0.07, 0.2, 0.095, 0.048],
            [0, -0.13, 0.26, 0.045, 0.025],
            [0, -0.16, 0.27, 0.004, 0.004],
          ],
          32,
          8,
        ),
        0.012,
        60,
      ),
      () => C('#dcd9d4'),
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
  for (let i = 0; i < 760; i++) {
    const a = rr(-1.75, 1.75),
      front = Math.max(0, Math.cos(a)),
      y0 = rr(0.02, 0.06) + (1 - front) * rr(0.02, 0.13) + (Math.abs(a) > 0.55 ? rr(0, 0.05) : 0);
    const rx = 0.158 * Math.sqrt(Math.max(0.2, 1 - ((y0 - 0.17) / 0.18) ** 2)),
      len = rr(0.07, 0.13) + front ** 3 * rr(0.05, 0.14);
    const p0 = V3(Math.sin(a) * rx, y0, Math.cos(a) * rx + 0.022),
      p1 = V3(p0.x * 1.22, y0 - len * 0.45, p0.z + 0.06 * front + 0.02),
      p2 = V3(p0.x * rr(0.55, 0.95), y0 - len, p0.z + rr(0.03, 0.1) * front);
    beard.push(
      lock(bez(p0, p1, p2, rr(0.006, 0.02), rr(7, 13), rr(0, TAU)).map(onChest), rr(0.009, 0.015), rr(0, 0.55)),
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
        p0 = V3(s * (0.022 + u * 0.075), 0.248 + Math.sin(u * 2.6) * 0.012, 0.188 - u * u * 0.03);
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
  add(hatG, redD, hat);
  add(ring(0.183, 0.055, 0.005), fur, hat);
  add(fluff(S0(0.078, 40, 30), 0.016, 60).translate(0.27, 0.36, -0.2), fur, hat);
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
    new THREE.TorusGeometry(0.42, 0.02, 6, 30, Math.PI * 0.9).rotateZ(1.2).translate(0.15, 0.25, 0.18),
    std({ color: '#5a3a24', roughness: 0.8 }),
    sack,
    false,
  );
  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.22, 8).rotateX(-Math.PI / 2), M.carrot);
  carrot.position.set(0, -0.02, 0.1);
  carrot.visible = false;
  arms[1].hand.add(carrot);
  const snowball = new THREE.Mesh(S0(0.085, 12, 9), M.snowSoft);
  snowball.position.set(0, -0.05, 0.05);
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
const _sb = new THREE.Vector3();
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
  if (S.act === 'give') {
    R.armL = R.armR = -0.85;
    R.armLz = 0.22;
    R.armRz = -0.22;
    R.elbL = R.elbR = -0.6;
    R.lean = 0.12;
    R.open = 0.2;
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
  if (S.lookAt) {
    const ang = wrapAngle(Math.atan2(S.lookAt.x - S.x, S.lookAt.z - S.z) - S.heading);
    R.headYaw = clamp(ang, -0.9, 0.9);
  }
  for (const key in R)
    a[key] = damp(a[key], R[key], key === 'lean' || key === 'yOff' ? 8 : key === 'open' ? 22 : 12, clock.dt);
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
  const blink = t % 4.1 < 0.13 || (t % 11.7 > 0.3 && t % 11.7 < 0.42) ? 1 : 0;
  for (const lid of S.lids) lid.rotation.x = lerp(0.12 + a.open * 0.4, 1.55, blink); // eyes crinkle when he laughs
  S.mouth.scale.set(1 + a.open * 0.15, 0.45 + a.open * 1.3, 1);
  S.jaw.position.y = -a.open * 0.022;
  S.hat.rotation.z = Math.sin(S.phase) * 0.06 * clamp(sp / 3, 0, 1);
  S.breathT -= clock.dt;
  if (S.breathT <= 0) {
    S.breathT = sp > 3 ? 0.55 : 2.8;
    S.root.updateMatrixWorld();
    breathPuff(S.head.localToWorld(_sb.set(0, 0.11, 0.26)), S.heading + a.headYaw);
  }
}
