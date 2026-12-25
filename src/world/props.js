// Props: lamps, benches, stalls, snowmen, fences, canal, bridge, rink
import * as THREE from 'three';
import { TAU, V3, lerp, pick, rnd } from '../core/helpers.js';
import {
  BENCHES,
  DRIFTS,
  GLOWS,
  GOODS,
  HALOS,
  ICICLES,
  LAMPS,
  M,
  RINK,
  SMOKE,
  STALLS,
  TREE,
  addBoxObs,
  addCircObs,
  batchAdd,
  box,
  cyl,
  local2world,
  obsLocal,
  planarUV,
  signUV,
  solidBox,
  solidLocal,
  solidPost,
  sph,
  trs,
} from './layout.js';
import { addBulb, addString, lanternAt } from './materials.js';
import { addIciclesAlong, gableRoof } from './buildings.js';

export function lampPost(x, z, h = 3.6, base = 0) {
  const P = [];
  P.push([M.iron, cyl(0.17, 0.2, 0.5, 10, x, base + 0.25, z)]);
  P.push([M.iron, cyl(0.065, 0.075, h, 8, x, base + h / 2, z)]);
  P.push([M.iron, box(0.44, 0.06, 0.44, x, base + h + 0.02, z)]);
  for (const [dx, dz] of [
    [-0.19, -0.19],
    [0.19, -0.19],
    [-0.19, 0.19],
    [0.19, 0.19],
  ])
    P.push([M.iron, box(0.035, 0.56, 0.035, x + dx, base + h + 0.3, z + dz)]);
  P.push([M.lampGlass, box(0.33, 0.48, 0.33, x, base + h + 0.3, z)]);
  P.push([M.iron, new THREE.ConeGeometry(0.36, 0.32, 4).rotateY(Math.PI / 4).translate(x, base + h + 0.74, z)]);
  P.push([M.snowSoft, new THREE.ConeGeometry(0.3, 0.16, 4).rotateY(Math.PI / 4).translate(x, base + h + 0.86, z)]);
  P.push([M.gold, sph(0.05, x, base + h + 0.97, z, 8, 6)]);
  for (const [m, g] of P) batchAdd(m, g);
  HALOS.push({ p: V3(x, base + h + 0.3, z), s: 2.4, a: 0.62 });
  GLOWS.push({ p: V3(x, 0, z), r: 4.6, a: 0.42 });
  LAMPS.push({ x, z, y: base + h + 0.3 });
  addCircObs(x, z, 0.28, { thin: true });
  solidPost(x, z, 0.09, 0, base + h);
  solidPost(x, z, 0.24, base + h, base + h + 0.95, 0.05);
}
export function stringPole(x, z, h = 5.4) {
  batchAdd(M.iron, cyl(0.06, 0.08, h, 8, x, h / 2, z));
  batchAdd(M.gold, sph(0.08, x, h + 0.05, z, 8, 6));
  batchAdd(M.iron, cyl(0.14, 0.17, 0.4, 8, x, 0.2, z));
  addCircObs(x, z, 0.22, { thin: true });
  solidPost(x, z, 0.08, 0, h);
  return V3(x, h - 0.15, z);
}

function bench(x, z, rot) {
  const W = trs(x, 0, z, 0, rot, 0);
  const P = [];
  for (const sz of [0.13, -0.02, -0.17]) P.push([M.wood, box(1.9, 0.05, 0.13, 0, 0.46, sz)]);
  for (const sy of [0.66, 0.84])
    P.push([M.wood, box(1.9, 0.12, 0.04, 0, sy, -0.27).applyMatrix4(new THREE.Matrix4().makeRotationX(-0.12))]);
  for (const s of [-0.82, 0.82]) {
    P.push([M.iron, box(0.06, 0.46, 0.06, s, 0.23, 0.18)]);
    P.push([M.iron, box(0.06, 0.95, 0.06, s, 0.47, -0.25)]);
    P.push([M.iron, box(0.06, 0.06, 0.5, s, 0.44, -0.03)]);
  }
  P.push([M.snowSoft, box(1.92, 0.06, 0.08, 0, 0.94, -0.33)]);
  for (const [m, g] of P) batchAdd(m, g, W);
  const seats = [-0.45, 0.45].map((sx) => {
    const p = local2world(W, sx, 0, 0.0);
    return { x: p.x, z: p.z, rot, occ: null };
  });
  BENCHES.push({ x, z, rot, seats });
  obsLocal(W, -1.0, -0.36, 1.0, 0.26, 1, { bench: true });
  // The box above grows when the bench stands at an angle, so Santa gets its true shape instead: he can hop
  // onto the seat (top) or right over the back (over: a little less than its height, since he tucks his legs
  // up), unless somebody is sitting there
  const post = (lx, lz, r, o) => {
    const p = local2world(W, lx, 0, lz);
    addCircObs(p.x, p.z, r, { h: 1, santa: true, seats, ...o });
  };
  for (let i = 0; i < 4; i++) post(-0.675 + i * 0.45, 0, 0.36, { top: 0.49 });
  for (let i = 0; i < 8; i++) post(-0.91 + i * 0.26, -0.28, 0.08, { over: 0.75 });
  for (let i = 0; i < 8; i++) {
    const seat = local2world(W, -0.84 + i * 0.24, 0, -0.02),
      back = local2world(W, -0.84 + i * 0.24, 0, -0.32);
    solidPost(seat.x, seat.z, 0.2, 0.41, 0.49);
    solidPost(back.x, back.z, 0.12, 0.6, 0.97);
  }
}

const STALL_KINDS = [
  { sign: 'Gingerbread', goods: 'ginger' },
  { sign: 'Mulled Cider', goods: 'cups', steam: true },
  { sign: 'Glass Ornaments', goods: 'balls' },
  { sign: 'Beeswax Candles', goods: 'candles' },
  { sign: 'Wooden Toys', goods: 'boxes' },
  { sign: 'Wreaths', goods: 'wreaths' },
  { sign: 'Hot Chocolate', goods: 'cups', steam: true },
  { sign: 'Woollens', goods: 'boxes' },
  { sign: 'Honey & Jam', goods: 'jars' },
  { sign: 'Nutcrackers', goods: 'boxes' },
  { sign: 'Pretzels', goods: 'ginger', steam: true },
  { sign: 'Paper Lanterns', goods: 'balls' },
  { sign: 'Music Boxes', goods: 'boxes' },
  { sign: 'Cheese', goods: 'jars' },
  { sign: 'Sweets', goods: 'balls' },
  { sign: 'Woodcarving', goods: 'boxes' },
  { sign: 'Bells', goods: 'balls' },
  { sign: 'Spiced Nuts', goods: 'jars', steam: true },
];
export const SIGN_NAMES = ['Bakehouse', 'Post Office', 'Roast Chestnuts', ...STALL_KINDS.map((k) => k.sign)];
export function stall(x, z, rot, kindIdx, opts = {}) {
  const kind = opts.kind || STALL_KINDS[kindIdx % STALL_KINDS.length];
  const signIdx = SIGN_NAMES.indexOf(kind.sign);
  const W = trs(x, 0, z, 0, rot, 0);
  const P = [];
  P.push([M.wood, planarUV(box(3.0, 1.0, 0.7, 0, 0.5, 0.55), 1.2)]);
  P.push([M.darkWood, planarUV(box(3.2, 0.08, 0.9, 0, 1.04, 0.58), 1.2)]);
  P.push([M.wood, planarUV(box(3.2, 2.5, 0.1, 0, 1.25, -0.9), 1.2)]);
  for (const s of [-1, 1]) P.push([M.wood, planarUV(box(0.1, 2.5, 1.9, s * 1.55, 1.25, 0), 1.2)]);
  for (const s of [-1, 1]) P.push([M.darkWood, box(0.12, 2.6, 0.12, s * 1.55, 1.3, 0.92)]);
  const roof = gableRoof(3.6, 2.3, 2.55, 0.5, M.wood, 1.2, { ov: 0.35, ovx: 0.2, t: 0.22 });
  for (const [m, g] of roof.pieces) P.push([m, g]);
  const aw = new THREE.PlaneGeometry(3.5, 0.62);
  aw.rotateX(-0.2);
  aw.translate(0, 2.16, 1.32);
  P.push([opts.awning || (kindIdx % 2 ? M.awningG : M.awningR), aw]);
  if (signIdx >= 0) P.push([M.sign, signUV(new THREE.PlaneGeometry(2.0, 0.5), signIdx).translate(0, 2.0, -0.84)]);
  P.push([M.iron, box(0.03, 0.3, 0.03, 1.3, 2.25, 1.05)]);
  P.push([M.lampGlass, box(0.16, 0.22, 0.16, 1.3, 2.0, 1.05)]);
  for (const [m, g] of P) batchAdd(m, g, W);
  HALOS.push({ p: local2world(W, 1.3, 2.0, 1.05), s: 1.6, a: 0.55 });
  GLOWS.push({ p: local2world(W, 0, 0, 2.0), r: 4.4, a: 0.38 });
  addString(
    local2world(W, -1.75, 2.38, 1.42),
    local2world(W, 1.75, 2.38, 1.42),
    0.12,
    0.34,
    kindIdx % 3 ? 'warm' : 'multi',
  );
  for (const e of roof.eaves) {
    addIciclesAlong([e[0], e[1], e[2]], [e[3], e[4], e[5]], W);
  }
  // goods on the counter
  const gpal = {
    ginger: ['#8a5228', '#a0622e'],
    cups: ['#e8dcc8', '#b3152c'],
    balls: ['#c0182c', '#d9a21b', '#1d4fb8', '#2a8a4a', '#c9ced8'],
    candles: ['#f2e6c8', '#e8d2a0'],
    boxes: ['#b3152c', '#1f6b43', '#2a4f9a', '#c9a24a'],
    wreaths: ['#1d4a2d'],
    jars: ['#d9a21b', '#8a2a2a', '#f0e0b0'],
  }[kind.goods];
  for (let i = 0; i < 9; i++) {
    const lx = -1.25 + i * 0.31 + rnd(-0.05, 0.05),
      lz = 0.5 + rnd(-0.18, 0.18);
    const p = local2world(W, lx, 1.12, lz);
    GOODS.push({ p, kind: kind.goods, c: pick(gpal), s: rnd(0.85, 1.15), rot });
  }
  if (kind.steam) SMOKE.push({ p: local2world(W, 0.4, 1.3, 0.5), kind: 1 });
  obsLocal(W, -1.65, -1.0, 1.65, 0.98, 3.2, { cam: true, stall: true });
  // open at the front, above the counter
  solidLocal(W, -1.6, 0.13, 1.6, 1.03, 0, 1.08);
  solidLocal(W, -1.6, -0.95, 1.6, -0.85, 0, 2.5);
  for (const s of [-1.55, 1.55]) solidLocal(W, s - 0.05, -0.95, s + 0.05, 0.98, 0, 2.5);
  solidLocal(W, -1.9, -1.3, 1.9, 1.3, 2.5, 3.1);
  solidLocal(W, -1.75, 1.0, 1.75, 1.42, 2.05, 2.5); // awning
  const st = { x, z, rot, kind, W, customer: local2world(W, 0, 0, 1.85), vendor: local2world(W, 0, 0, -0.35) };
  STALLS.push(st);
  return st;
}

export function snowman(x, z, rot, hat = true) {
  const W = trs(x, 0, z, 0, rot, 0);
  const P = [];
  P.push([M.snowSoft, sph(0.55, 0, 0.5, 0, 18, 12)]);
  P.push([M.snowSoft, sph(0.42, 0, 1.25, 0, 18, 12)]);
  P.push([M.snowSoft, sph(0.3, 0, 1.85, 0, 16, 12)]);
  for (const y of [1.15, 1.32, 1.5]) P.push([M.coal, sph(0.04, 0, y, 0.4 - Math.abs(y - 1.3) * 0.25, 8, 6)]);
  for (const s of [-1, 1]) P.push([M.coal, sph(0.035, s * 0.1, 1.92, 0.26, 8, 6)]);
  P.push([M.carrot, new THREE.ConeGeometry(0.045, 0.32, 8).rotateX(Math.PI / 2).translate(0, 1.85, 0.42)]);
  P.push([M.red, new THREE.TorusGeometry(0.27, 0.07, 8, 18).rotateX(Math.PI / 2).translate(0, 1.6, 0)]);
  P.push([M.red, box(0.12, 0.38, 0.05, 0.14, 1.42, 0.28).applyMatrix4(trs(0, 0, 0, 0, 0, 0.1))]);
  for (const s of [-1, 1])
    P.push([
      M.darkWood,
      cyl(0.02, 0.025, 0.8, 5)
        .rotateZ(s * 1.0)
        .translate(s * 0.62, 1.45, 0),
    ]);
  if (hat) {
    P.push([M.coal, cyl(0.2, 0.2, 0.32, 16, 0, 2.27, 0)]);
    P.push([M.coal, cyl(0.32, 0.32, 0.03, 18, 0, 2.11, 0)]);
    P.push([M.red, cyl(0.205, 0.205, 0.06, 16, 0, 2.15, 0)]);
  }
  for (const [m, g] of P) batchAdd(m, g, W);
  addCircObs(x, z, 0.65);
  solidPost(x, z, 0.52, 0, 0.95);
  solidPost(x, z, 0.4, 0.95, 1.6);
  solidPost(x, z, 0.28, 1.6, hat ? 2.4 : 2.12);
}

export function buildTreeSurrounds() {
  const { x, z } = TREE;
  const R = 8.6;
  batchAdd(M.snow, planarUV(new THREE.CircleGeometry(R - 0.1, 64).rotateX(-Math.PI / 2).translate(x, 0.035, z), 5));
  const n = 32;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const px = x + Math.cos(a) * R,
      pz = z + Math.sin(a) * R;
    batchAdd(M.iron, cyl(0.05, 0.06, 0.95, 6, px, 0.475, pz));
    batchAdd(M.gold, sph(0.065, px, 1.0, pz, 8, 6));
  }
  for (const y of [0.45, 0.85])
    batchAdd(M.iron, new THREE.TorusGeometry(R, 0.03, 5, 120).rotateX(Math.PI / 2).translate(x, y, z));
  batchAdd(
    M.snowSoft,
    new THREE.TorusGeometry(R, 0.05, 5, 120)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 0.5)
      .translate(x, 0.9, z),
  );
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU,
      a1 = ((i + 1) / n) * TAU;
    addString(
      V3(x + Math.cos(a0) * R, 0.98, z + Math.sin(a0) * R),
      V3(x + Math.cos(a1) * R, 0.98, z + Math.sin(a1) * R),
      0.14,
      0.4,
      'warm',
    );
  }
  for (let i = 0; i < 18; i++) {
    const a = rnd(0, TAU),
      r = rnd(1.4, 4.6),
      s = rnd(0.35, 0.85);
    const px = x + Math.cos(a) * r,
      pz = z + Math.sin(a) * r;
    const ry = rnd(0, TAU);
    const h = s * rnd(0.6, 1.1);
    const W = trs(px, 0, pz, 0, ry, 0);
    batchAdd(pick(M.wraps), box(s, h, s * rnd(0.8, 1.2), 0, h / 2 + 0.03, 0), W);
    batchAdd(M.ribbon, box(s + 0.02, h + 0.02, 0.07, 0, h / 2 + 0.03, 0), W);
    batchAdd(M.ribbon, box(0.07, h + 0.02, s * 1.2 + 0.02, 0, h / 2 + 0.03, 0), W);
    batchAdd(M.ribbon, new THREE.TorusGeometry(0.07, 0.025, 6, 12).rotateY(0.6).translate(0.05, h + 0.08, 0), W);
    batchAdd(M.ribbon, new THREE.TorusGeometry(0.07, 0.025, 6, 12).rotateY(-0.6).translate(-0.05, h + 0.08, 0), W);
  }
  addCircObs(x, z, R + 0.3, { tree: true, h: 22 });
  solidPost(x, z, 0.6, 0, TREE.baseY);
  solidPost(x, z, TREE.R * 0.9, TREE.baseY - 0.2, TREE.H, 0.05);
  for (let i = 0; i < 8; i++) {
    const a = ([20, 55, 125, 160, 200, 235, 305, 340][i] * Math.PI) / 180;
    const r = 12.8;
    const bx = x + Math.cos(a) * r,
      bz = z + Math.sin(a) * r;
    bench(bx, bz, Math.atan2(-Math.cos(a), -Math.sin(a)));
  }
}

export function buildRink() {
  const { x, z, r } = RINK;
  batchAdd(M.ice, new THREE.CircleGeometry(r, 72).rotateX(-Math.PI / 2).translate(x, 0.06, z));
  batchAdd(
    M.rinkWall,
    planarUV(new THREE.CylinderGeometry(r + 0.25, r + 0.25, 0.55, 80, 1, true).translate(x, 0.275, z), 1.2),
  );
  batchAdd(M.darkWood, new THREE.TorusGeometry(r + 0.25, 0.07, 6, 120).rotateX(Math.PI / 2).translate(x, 0.56, z));
  batchAdd(
    M.snowSoft,
    new THREE.TorusGeometry(r + 0.25, 0.08, 6, 120)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 0.45)
      .translate(x, 0.62, z),
  );
  for (let i = 0; i < 112; i++) {
    const a = (i / 112) * TAU;
    addBulb(x + Math.cos(a) * (r + 0.25), 0.72, z + Math.sin(a) * (r + 0.25), 'multi', -1, 1.1);
  }
  // frozen fountain
  batchAdd(M.stone, planarUV(cyl(1.35, 1.45, 0.6, 28, x, 0.3, z), 3));
  batchAdd(M.iceDark, new THREE.CircleGeometry(1.2, 28).rotateX(-Math.PI / 2).translate(x, 0.58, z));
  batchAdd(M.stone, planarUV(cyl(0.22, 0.3, 1.6, 14, x, 1.2, z), 3));
  batchAdd(M.stone, planarUV(cyl(0.78, 0.45, 0.28, 24, x, 2.0, z), 3));
  batchAdd(M.snowSoft, cyl(0.74, 0.78, 0.1, 24, x, 2.17, z));
  batchAdd(M.stone, sph(0.22, x, 2.4, z));
  batchAdd(M.snowSoft, sph(0.2, x, 2.47, z).scale(1, 0.6, 1).translate(0, 1.0, 0));
  batchAdd(M.snowSoft, new THREE.TorusGeometry(1.38, 0.1, 6, 40).rotateX(Math.PI / 2).translate(x, 0.6, z));
  addIciclesAlong([x - 0.78, 1.86, z], [x + 0.78, 1.86, z], new THREE.Matrix4());
  addIciclesAlong([x, 1.86, z - 0.78], [x, 1.86, z + 0.78], new THREE.Matrix4());
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    ICICLES.push(trs(x + Math.cos(a) * 1.42, 0.55, z + Math.sin(a) * 1.42, 0, 0, 0, 0.04, rnd(0.15, 0.4), 0.04));
  }
  addCircObs(x, z, r + 0.45, { rink: true });
  addCircObs(x, z, 1.55, { fountain: true, top: 0.62 });
  addCircObs(x, z, 0.72, { fountain: true });
  solidPost(x, z, 1.45, 0, 0.62);
  solidPost(x, z, 0.28, 0.62, 1.86);
  solidPost(x, z, 0.6, 1.86, 2.2, 0.76);
  solidPost(x, z, 0.2, 2.2, 2.6);
  for (const a of [0.8, 2.35, 3.9, 5.5]) lampPost(x + Math.cos(a) * (r + 1.6), z + Math.sin(a) * (r + 1.6), 3.4);
}

export function buildCanal() {
  const x0 = -80,
    x1 = 84,
    L = x1 - x0,
    xc = (x0 + x1) / 2;
  batchAdd(M.iceDark, new THREE.PlaneGeometry(L, 9.6).rotateX(-Math.PI / 2).translate(xc, -1.25, 43));
  for (const [zc, s] of [
    [38.3, 1],
    [47.7, -1],
  ]) {
    batchAdd(M.stone, planarUV(box(L, 1.65, 0.6, xc, -0.43, zc), 4));
    for (const [a, b] of [
      [x0, -3.25],
      [3.25, x1],
    ]) {
      const len = b - a,
        mid = (a + b) / 2;
      batchAdd(M.stoneWarm, planarUV(box(len, 0.16, 0.8, mid, 0.44, zc), 4));
      batchAdd(M.stoneWarm, planarUV(box(len, 0.14, 0.26, mid, 1.32, zc), 4));
      batchAdd(M.snowSoft, box(len, 0.07, 0.24, mid, 1.42, zc));
      solidBox(a, zc - 0.4, b, zc + 0.4, -1.3, 0.52);
      solidBox(a, zc - 0.13, b, zc + 0.13, 1.25, 1.45);
      for (let px = a + 0.4; px < b; px += 2.2) {
        batchAdd(M.stoneWarm, planarUV(box(0.22, 0.86, 0.22, px, 0.88, zc), 4));
        solidPost(px, zc, 0.12, 0.45, 1.3);
      }
    }
  }
  for (let i = 0; i < 40; i++)
    DRIFTS.push(trs(rnd(-70, 74), -1.24, rnd(39, 47), 0, rnd(0, TAU), 0, rnd(1.5, 4), 0.12, rnd(0.8, 2)));
  for (let x = -44; x < 50; x += 4.4) {
    if (Math.abs(x) < 4.4) continue;
    addString(V3(x, 1.38, 38.3), V3(x + 4.4, 1.38, 38.3), 0.18, 0.36, 'warm');
    addString(V3(x, 1.38, 47.7), V3(x + 4.4, 1.38, 47.7), 0.18, 0.36, 'warm');
  }
  // Lantern Bridge
  const s = new THREE.Shape();
  s.moveTo(37.0, 0.22);
  s.lineTo(49.0, 0.22);
  s.lineTo(49.0, -1.5);
  s.lineTo(47.4, -1.5);
  s.quadraticCurveTo(43.0, 0.9, 38.6, -1.5);
  s.lineTo(37.0, -1.5);
  s.closePath();
  const bg = new THREE.ExtrudeGeometry(s, { depth: 6.2, bevelEnabled: false, curveSegments: 16 });
  bg.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
  bg.translate(3.1, 0, 0);
  bg.computeVertexNormals();
  planarUV(bg, 4);
  batchAdd(M.stone, bg);
  batchAdd(M.cobble, planarUV(new THREE.PlaneGeometry(5.6, 12).rotateX(-Math.PI / 2).translate(0, 0.235, 43), 4));
  for (const sx of [-1, 1]) {
    batchAdd(M.stoneWarm, planarUV(box(0.32, 0.95, 12.2, sx * 3.0, 0.7, 43), 4));
    batchAdd(M.snowSoft, box(0.34, 0.08, 12.2, sx * 3.0, 1.2, 43));
    solidBox(sx * 3.0 - 0.16, 36.9, sx * 3.0 + 0.16, 49.1, -1.3, 1.24);
  }
  addBoxObs(-80, 37.9, -2.7, 48.1, 1.4, { canal: true });
  addBoxObs(2.7, 37.9, 80, 48.1, 1.4, { canal: true });
  const lamps = [
    [-3.0, 37.5],
    [3.0, 37.5],
    [-3.0, 48.5],
    [3.0, 48.5],
  ];
  for (const [lx, lz] of lamps) lampPost(lx, lz, 3.4, 0.2);
  for (const sx of [-3.0, 3.0]) {
    const a = V3(sx, 3.6, 37.6),
      b = V3(sx, 3.6, 48.4);
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      lanternAt(sx, lerp(a.y, b.y, t) - 0.9 * 4 * t * (1 - t), lerp(a.z, b.z, t), i % 3 === 0 ? '#ff5a3c' : '#ffa040');
    }
    addString(a, b, 0.9, 99, 'warm', { wireOnly: true });
  }
  for (let i = 0; i < 8; i++) {
    const a = V3(-3.0, 3.6, 37.6 + i * 1.55),
      b = V3(3.0, 3.6, 37.6 + i * 1.55 + 0.6);
    if (i % 2) addString(a, b, 0.5, 0.36, 'gold');
  }
}
