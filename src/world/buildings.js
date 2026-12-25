// Buildings
import * as THREE from 'three';
import { V3, lerp, pick, rnd, rndi, rng } from '../core/helpers.js';
import { scene } from '../core/renderer.js';
import {
  DRIFTS,
  GLOWS,
  HALOS,
  ICICLES,
  M,
  PINES,
  SMOKE,
  _v,
  addBoxObs,
  batchAdd,
  box,
  cyl,
  local2world,
  obsLocal,
  planarUV,
  signUV,
  solidBox,
  solidLocal,
  sph,
  trs,
  uvRect,
  winUV,
} from './layout.js';
import { addString } from './materials.js';

export function gableRoof(W, D, h, pitch, wallMat, tile, opts = {}) {
  const pieces = [];
  const R = (D / 2) * Math.tan(pitch);
  const ov = opts.ov ?? 0.55,
    ovx = opts.ovx ?? 0.45,
    t = opts.t ?? 0.34;
  const sh = new THREE.Shape();
  sh.moveTo(-D / 2, 0);
  sh.lineTo(D / 2, 0);
  sh.lineTo(0, R);
  sh.closePath();
  const gp = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: 1 });
  gp.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2));
  gp.translate(-W / 2, h, 0);
  gp.computeVertexNormals();
  planarUV(gp, tile, tile, W / 2, 0, 0);
  pieces.push([wallMat, gp]);
  const cosp = Math.cos(pitch),
    sinp = Math.sin(pitch),
    tanp = Math.tan(pitch);
  const slope = (D / 2 + ov) / cosp;
  for (const side of [1, -1]) {
    const ez = side * (D / 2 + ov),
      ey = h - ov * tanp;
    const mz = ez / 2,
      my = (ey + h + R) / 2;
    for (const [mat, thick, off, extra] of [
      [opts.roofMat || M.snow, t, t / 2 + 0.02, 0],
      [M.fascia, 0.14, -0.06, -0.06],
    ]) {
      const g = new THREE.BoxGeometry(W + 2 * ovx + extra, thick, slope + 0.12 + extra);
      g.applyMatrix4(new THREE.Matrix4().makeRotationX(side * pitch));
      g.translate(0, my + cosp * off, mz + side * sinp * off);
      planarUV(g, 5, 5);
      pieces.push([mat, g]);
    }
  }
  const cap = new THREE.CylinderGeometry(0.22, 0.22, W + 2 * ovx, 10)
    .rotateZ(Math.PI / 2)
    .translate(0, h + R + (t * 0.85) / cosp, 0);
  planarUV(cap, 5);
  pieces.push([opts.roofMat || M.snow, cap]);
  const ey = h - ov * tanp - 0.12;
  const eaves = [
    [-W / 2 - ovx, ey, D / 2 + ov - 0.05, W / 2 + ovx, ey, D / 2 + ov - 0.05],
    [-W / 2 - ovx, ey, -D / 2 - ov + 0.05, W / 2 + ovx, ey, -D / 2 - ov + 0.05],
  ];
  let chimney = null;
  if (opts.chimney) {
    const cx = rnd(-W / 3, W / 3),
      cz = (rng() < 0.5 ? 1 : -1) * D * 0.12;
    const ry = h + R * (1 - Math.abs(cz) / (D / 2));
    const top = h + R + rnd(0.7, 1.3);
    const ch = top - ry + 0.5;
    const cg = box(0.75, ch, 0.75, cx, ry - 0.5 + ch / 2, cz);
    planarUV(cg, 4);
    pieces.push([M.stone, cg]);
    pieces.push([M.stone, planarUV(box(0.95, 0.16, 0.95, cx, top + 0.02, cz), 4)]);
    pieces.push([M.snow, planarUV(box(0.9, 0.12, 0.9, cx, top + 0.15, cz), 5)]);
    chimney = [cx, top + 0.3, cz];
  }
  return { pieces, R, eaves, chimney };
}

export function addIciclesAlong(a, b, W) {
  const A = local2world(W, a[0], a[1], a[2]),
    B = local2world(W, b[0], b[1], b[2]);
  const L = A.distanceTo(B);
  for (let d = rnd(0.05, 0.3); d < L; d += rnd(0.12, 0.42)) {
    const t = d / L;
    const len = rnd(0.12, 0.55) * (0.6 + Math.sin(t * Math.PI) * 0.7) * (rng() < 0.15 ? 1.6 : 1);
    ICICLES.push(
      trs(lerp(A.x, B.x, t), lerp(A.y, B.y, t), lerp(A.z, B.z, t), 0, 0, 0, rnd(0.028, 0.05), len, rnd(0.028, 0.05)),
    );
  }
}

export function house(o) {
  const P = [];
  const wallMat =
    o.style === 'timber'
      ? M.plaster[o.tint % M.plaster.length]
      : o.style === 'stone'
        ? o.tint % 2
          ? M.stoneWarm
          : M.stone
        : M.brick;
  const tile = o.style === 'stone' ? 4 : 3;
  P.push([wallMat, planarUV(box(o.w, o.h, o.d, 0, o.h / 2, -o.d / 2), tile, tile, o.w / 2, 0, 0)]);
  if (o.style === 'timber') P.push([M.stone, planarUV(box(o.w + 0.1, 0.55, o.d + 0.1, 0, 0.275, -o.d / 2), 4)]);
  else
    P.push([
      o.style === 'stone' ? M.stoneWarm : M.stone,
      planarUV(box(o.w + 0.16, 0.24, o.d + 0.16, 0, o.h - 0.12, -o.d / 2), 4),
    ]);
  const front = o.roof === 'front';
  const pitch = front && o.w >= 9 ? Math.min(o.pitch, 0.82) : o.pitch;
  const roof = gableRoof(front ? o.d : o.w, front ? o.w : o.d, o.h, pitch, wallMat, tile, {
    chimney: rng() < (o.backdrop ? 0.5 : 0.8),
  });
  const RM = new THREE.Matrix4();
  if (front) RM.makeRotationY(Math.PI / 2);
  RM.premultiply(new THREE.Matrix4().makeTranslation(0, 0, -o.d / 2));
  for (const [m, g] of roof.pieces) {
    g.applyMatrix4(RM);
    P.push([m, g]);
  }
  const W = trs(o.x, 0, o.z, 0, o.rot, 0);
  // windows
  const cols = [];
  if (o.style === 'timber') {
    const n = Math.max(1, Math.round(o.w / 3));
    for (let k = 0; k < n; k++) cols.push(-o.w / 2 + (o.w / n) * (k + 0.5));
  } else {
    const n = Math.max(2, Math.floor((o.w - 0.6) / 2.3));
    for (let k = 0; k < n; k++) cols.push(-o.w / 2 + (o.w / n) * (k + 0.5));
  }
  const floors = Math.max(1, Math.round(o.h / 3));
  const shutters = o.style === 'timber' && rng() < 0.45 ? pick(M.shutters) : null;
  const doorCol = o.door ? cols[Math.floor(cols.length / 2)] : null;
  const ww = o.style === 'timber' ? 1.0 : 0.95,
    wh = o.style === 'timber' ? 1.5 : 1.55;
  const addWindow = (cx, cy, w = ww, h = wh, cell = null, z = 0.035) => {
    const lit = rng() < (o.backdrop ? 0.62 : 0.78);
    const c = cell ?? (lit ? (rng() < 0.08 ? 7 : rndi(0, 6)) : rndi(8, 11));
    P.push([M.window, winUV(new THREE.PlaneGeometry(w, h), c).translate(cx, cy, z)]);
    if (o.backdrop) return;
    P.push([
      o.style === 'timber' ? M.darkWood : M.stoneWarm,
      planarUV(box(w + 0.22, 0.08, 0.2, cx, cy - h / 2 - 0.04, 0.09), 3),
    ]);
    P.push([M.snow, planarUV(box(w + 0.16, 0.08, 0.18, cx, cy - h / 2 + 0.03, 0.1), 3)]);
    if (o.style !== 'timber') P.push([M.stoneWarm, planarUV(box(w + 0.3, 0.2, 0.1, cx, cy + h / 2 + 0.1, 0.05), 3)]);
    if (shutters)
      for (const s of [-1, 1])
        P.push([shutters, planarUV(box(w * 0.48, h, 0.05, cx + s * (w * 0.5 + w * 0.27), cy, 0.05), 1.2)]);
  };
  for (let f = 0; f < floors; f++) {
    for (const cx of cols) {
      if (f === 0) {
        if (o.shop) continue;
        if (cx === doorCol) continue;
        if (o.backdrop) continue;
        addWindow(cx, 1.6);
      } else {
        const cy = f * 3 + 1.55;
        if (cy + wh / 2 > o.h - 0.25) continue;
        addWindow(cx, cy);
      }
    }
  }
  if (front) {
    addWindow(0, o.h + roof.R * 0.32, 0.8, 1.15, null, 0.04);
  }
  // shop front
  if (o.shop) {
    const sw = Math.min(o.w - 2.4, 4.2);
    P.push([M.window, winUV(new THREE.PlaneGeometry(sw, 1.9), o.shop.cell ?? 1).translate(-0.6, 1.45, 0.04)]);
    P.push([M.darkWood, planarUV(box(sw + 0.3, 0.12, 0.3, -0.6, 0.45, 0.12), 3)]);
    P.push([M.sign, signUV(new THREE.PlaneGeometry(3.1, 0.78), o.shop.sign).translate(-0.6, 2.95, 0.07)]);
    if (o.shop.awning) {
      const ag = new THREE.PlaneGeometry(sw + 0.8, 1.2);
      ag.rotateX(-1.0);
      ag.translate(-0.6, 2.4, 0.5);
      P.push([o.shop.awning === 'G' ? M.awningG : M.awningR, ag]);
    }
    const dx = o.w / 2 - 1.0;
    P.push([pick(M.doors), new THREE.PlaneGeometry(1.1, 2.2).translate(dx, 1.1, 0.04)]);
    GLOWS.push({ p: local2world(W, -0.6, 0, 2.0), r: 6.5, a: 0.5 });
  }
  // door + wreath + lantern
  if (o.door && !o.shop) {
    const dx = doorCol;
    P.push([pick(M.doors), new THREE.PlaneGeometry(1.15, 2.25).translate(dx, 1.125, 0.04)]);
    P.push([M.stoneWarm, planarUV(box(1.55, 0.18, 0.12, dx, 2.34, 0.06), 3)]);
    P.push([M.stone, planarUV(box(1.8, 0.18, 0.7, dx, 0.09, 0.35), 3)]);
    P.push([M.green, new THREE.TorusGeometry(0.24, 0.075, 8, 18).translate(dx, 1.72, 0.1)]);
    P.push([M.red, sph(0.05, dx - 0.06, 1.5, 0.15)]);
    P.push([M.red, sph(0.05, dx + 0.06, 1.5, 0.15)]);
    if (rng() < 0.55) {
      const lx = dx + 0.95;
      P.push([M.iron, box(0.05, 0.05, 0.32, lx, 2.5, 0.16)]);
      P.push([M.lampGlass, box(0.18, 0.28, 0.18, lx, 2.32, 0.3)]);
      P.push([M.iron, new THREE.ConeGeometry(0.17, 0.14, 4).rotateY(Math.PI / 4).translate(lx, 2.53, 0.3)]);
      const wp = local2world(W, lx, 2.32, 0.3);
      HALOS.push({ p: wp, s: 1.6, a: 0.5 });
      GLOWS.push({ p: local2world(W, lx - 0.2, 0, 1.4), r: 3.6, a: 0.42 });
    }
  }
  // icicles + eave lights
  for (const e of roof.eaves) {
    const a = _v.set(e[0], e[1], e[2]).applyMatrix4(RM).toArray(),
      b = _v.set(e[3], e[4], e[5]).applyMatrix4(RM).toArray();
    if (rng() < 0.85) addIciclesAlong(a, b, W);
  }
  if (!o.backdrop && rng() < 0.42) {
    if (front) {
      const eaveY = o.h - 0.55 * Math.tan(pitch);
      const apex = local2world(W, 0, o.h + roof.R + 0.25, 0.65);
      const l = local2world(W, -o.w / 2 - 0.55, eaveY + 0.1, 0.65),
        r = local2world(W, o.w / 2 + 0.55, eaveY + 0.1, 0.65);
      addString(l, apex, 0.04, 0.32, rng() < 0.5 ? 'warm' : 'multi');
      addString(apex, r, 0.04, 0.32, 'warm');
    } else {
      const e = roof.eaves[0];
      const a = local2world(W, -o.w / 2 - 0.3, o.h - 0.65 * Math.tan(pitch), 0.75),
        b = local2world(W, o.w / 2 + 0.3, o.h - 0.65 * Math.tan(pitch), 0.75);
      addString(a, b, 0.22, 0.34, rng() < 0.5 ? 'warm' : 'multi');
    }
  }
  if (roof.chimney) {
    const c = roof.chimney;
    const p = _v.set(c[0], c[1], c[2]).applyMatrix4(RM).applyMatrix4(W).clone();
    SMOKE.push({ p, kind: 0 });
  }
  // drifts along the front
  if (!o.backdrop)
    for (let x = -o.w / 2 + 0.6; x < o.w / 2; x += rnd(1.1, 2.0)) {
      if (doorCol !== null && Math.abs(x - doorCol) < 1.1) continue;
      if (o.shop && x < o.w / 2 - 1.8) continue;
      const p = local2world(W, x, 0, rnd(0.15, 0.4));
      DRIFTS.push(trs(p.x, 0.02, p.z, 0, o.rot + rnd(-0.2, 0.2), 0, rnd(0.9, 1.7), rnd(0.22, 0.42), rnd(0.45, 0.7)));
    }
  for (const [m, g] of P) batchAdd(m, g, W);
  obsLocal(W, -o.w / 2, -o.d, o.w / 2, 0, o.h + roof.R, { cam: true, bld: true });
  solidLocal(W, -o.w / 2, -o.d, o.w / 2, 0, 0, o.h);
  return { W, roof };
}

export function buildRow({ axis, front, from, to, rot, skip = [], backdrop = false }) {
  let p = from;
  while (p < to - 3) {
    const sk = skip.find(([a, b]) => p >= a - 0.01 && p < b);
    if (sk) {
      p = sk[1];
      continue;
    }
    const nxt = skip.filter(([a]) => a >= p).sort((u, v) => u[0] - v[0])[0];
    const limit = Math.min(to, nxt ? nxt[0] : to);
    const style = rng() < 0.6 ? 'timber' : rng() < 0.55 ? 'stone' : 'brick';
    let w = style === 'timber' ? pick([6, 9, 9, 12]) : rnd(7, 11);
    if (p + w > limit) {
      w = limit - p;
      if (w < 4.5) {
        p = limit + 0.01;
        continue;
      }
    }
    const floors = backdrop ? rndi(3, 5) : rndi(2, 4);
    const h = style === 'timber' ? floors * 3 : floors * 3 + rnd(-0.2, 0.6);
    const center = p + w / 2;
    const [x, z] = axis === 'x' ? [center, front] : [front, center];
    house({
      x,
      z,
      rot,
      w,
      d: rnd(9, 12),
      h,
      style,
      tint: rndi(0, 6),
      roof: rng() < 0.5 ? 'side' : 'front',
      pitch: rnd(0.8, 1.0),
      door: !backdrop,
      backdrop,
    });
    p += w + (rng() < 0.12 ? rnd(0.3, 1.0) : 0.02);
  }
}

export function clockTower() {
  const x = 0,
    zf = -34.2,
    w = 10.5,
    d = 10.5,
    H = 27;
  const zc = zf - d / 2;
  const P = [];
  P.push([M.stone, planarUV(box(w, H, d, x, H / 2, zc), 4, 4, w / 2)]);
  for (const y of [7.5, 17.5, 27]) P.push([M.stoneWarm, planarUV(box(w + 0.5, 0.45, d + 0.5, x, y, zc), 4)]);
  P.push([M.stone, planarUV(box(w - 1.2, 5.2, d - 1.2, x, H + 2.6, zc), 4)]);
  for (const [nx, nz] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ]) {
    for (const o of [-1.6, 1.6]) {
      const ox = nz ? o : nx * (w / 2 - 0.58),
        oz = nz ? nz * (d / 2 - 0.58) : o;
      P.push([M.dark, box(nz ? 1.1 : 0.06, 3.0, nz ? 0.06 : 1.1, x + ox, H + 2.4, zc + oz + (nz ? nz * 0.02 : 0))]);
    }
    const cx = x + nx * (w / 2 + 0.05),
      cz = zc + nz * (d / 2 + 0.05);
    const face = new THREE.Mesh(new THREE.CircleGeometry(3.0, 48), M.clock);
    face.position.set(cx, 21.5, cz);
    face.lookAt(cx + nx, 21.5, cz + nz);
    scene.add(face);
    const ring = new THREE.TorusGeometry(3.05, 0.17, 8, 48);
    ring.lookAt(V3(nx, 0, nz));
    ring.translate(cx, 21.5, cz);
    P.push([M.gold, ring]);
    GLOWS.push({ p: V3(cx + nx * 4, 0, cz + nz * 4), r: 7, a: 0.15 });
  }
  const spire = new THREE.ConeGeometry(6.6, 11, 4, 1).rotateY(Math.PI / 4).translate(x, H + 5.2 + 5.5, zc);
  planarUV(spire, 5);
  P.push([M.snow, spire]);
  const spireU = new THREE.ConeGeometry(6.75, 11, 4, 1).rotateY(Math.PI / 4).translate(x, H + 5.2 + 5.38, zc);
  P.push([M.fascia, spireU]);
  P.push([M.gold, sph(0.35, x, H + 16.6, zc)]);
  P.push([M.gold, cyl(0.06, 0.06, 2.2, 6, x, H + 17.4, zc)]);
  P.push([
    M.gold,
    box(1.8, 0.08, 0.08, x + 0.5, H + 18.1, zc)
      .applyMatrix4(trs(0, 0, 0, 0, 0, 0))
      .rotateZ(0.0),
  ]);
  const vane = box(1.6, 0.4, 0.05, 0, 0, 0);
  vane.applyMatrix4(trs(x + 0.6, H + 18.0, zc, 0.2, 0.7, -0.45));
  P.push([M.gold, vane]);
  // door, steps
  P.push([M.doors[3], new THREE.PlaneGeometry(2.0, 3.2).translate(x, 1.6 + 0.5, zf + 0.04)]);
  P.push([M.stoneWarm, new THREE.TorusGeometry(1.15, 0.22, 8, 20, Math.PI).translate(x, 3.2 + 0.5, zf + 0.12)]);
  for (let i = 0; i < 3; i++)
    P.push([M.stone, planarUV(box(7 - i * 1.2, 0.18, 0.7, x, 0.09 + i * 0.18, zf + 1.9 - i * 0.6), 4)]);
  P.push([M.lampGlass, box(0.3, 0.45, 0.3, x - 1.7, 3.2, zf + 0.3)]);
  P.push([M.lampGlass, box(0.3, 0.45, 0.3, x + 1.7, 3.2, zf + 0.3)]);
  HALOS.push({ p: V3(x - 1.7, 3.2, zf + 0.3), s: 2, a: 0.55 }, { p: V3(x + 1.7, 3.2, zf + 0.3), s: 2, a: 0.55 });
  GLOWS.push({ p: V3(x, 0, zf + 2.6), r: 6, a: 0.45 });
  for (const [m, g] of P) batchAdd(m, g);
  addIciclesAlong([x - w / 2 - 0.25, 26.7, zf + 0.25], [x + w / 2 + 0.25, 26.7, zf + 0.25], new THREE.Matrix4());
  addBoxObs(x - w / 2, zc - d / 2, x + w / 2, zf + 0.3, H + 16, { cam: true, bld: true });
  addBoxObs(x - 3.5, zf, x + 3.5, zf + 0.9, 0.6, { stairs: true });
  solidBox(x - w / 2, zc - d / 2, x + w / 2, zf, 0, H);
}

export function chapel() {
  const cx = -22,
    zf = -34.2,
    w = 11,
    d = 18,
    h = 8.5;
  const r = house({
    x: cx,
    z: zf,
    rot: 0,
    w,
    d,
    h,
    style: 'stone',
    tint: 1,
    roof: 'front',
    pitch: 0.95,
    door: false,
    backdrop: true,
  });
  const P = [];
  const tw = 4.6,
    tz = zf + 1.8,
    TH = 18;
  P.push([M.stoneWarm, planarUV(box(tw, TH, tw, cx, TH / 2, tz - tw / 2), 4)]);
  P.push([M.stone, planarUV(box(tw + 0.4, 0.4, tw + 0.4, cx, TH, tz - tw / 2), 4)]);
  P.push([M.snow, new THREE.ConeGeometry(3.45, 9.5, 4).rotateY(Math.PI / 4).translate(cx, TH + 4.75, tz - tw / 2)]);
  P.push([M.gold, cyl(0.05, 0.05, 1.6, 6, cx, TH + 10.2, tz - tw / 2)]);
  P.push([M.gold, box(0.7, 0.07, 0.07, cx, TH + 10.4, tz - tw / 2)]);
  P.push([M.rose, new THREE.CircleGeometry(1.15, 32).translate(cx, 9.5, tz + 0.04)]);
  P.push([M.stoneWarm, new THREE.TorusGeometry(1.2, 0.14, 8, 32).translate(cx, 9.5, tz + 0.06)]);
  for (const s of [-1, 1]) P.push([M.dark, box(0.8, 2.2, 0.06, cx + s * 1.0, TH - 2.5, tz + 0.03)]);
  P.push([M.doors[1], new THREE.PlaneGeometry(1.8, 3.0).translate(cx, 1.5, tz + 0.04)]);
  P.push([M.stone, new THREE.TorusGeometry(0.95, 0.2, 8, 20, Math.PI).translate(cx, 3.0, tz + 0.1)]);
  P.push([M.stone, planarUV(box(4.4, 0.2, 1.2, cx, 0.1, tz + 0.6), 4)]);
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.9, 3.0);
      uvRect(g, 0, 0, 1, 1);
      g.rotateY((s * Math.PI) / 2);
      g.translate(cx + s * (w / 2 + 0.03), 4.2, zf - 3 - i * 3.8);
      P.push([M.stained, g]);
    }
  }
  P.push([M.lampGlass, box(0.3, 0.45, 0.3, cx - 1.6, 2.9, tz + 0.25)]);
  P.push([M.lampGlass, box(0.3, 0.45, 0.3, cx + 1.6, 2.9, tz + 0.25)]);
  HALOS.push({ p: V3(cx - 1.6, 2.9, tz + 0.25), s: 2, a: 0.55 }, { p: V3(cx + 1.6, 2.9, tz + 0.25), s: 2, a: 0.55 });
  GLOWS.push({ p: V3(cx, 0, tz + 2.2), r: 6, a: 0.5 });
  for (const [m, g] of P) batchAdd(m, g);
  addBoxObs(cx - tw / 2, tz - tw, cx + tw / 2, tz + 0.2, TH + 10, { cam: true, bld: true });
  addBoxObs(cx - 2.2, tz, cx + 2.2, tz + 1.2, 0.3, { stairs: true });
  solidBox(cx - tw / 2, tz - tw, cx + tw / 2, tz, 0, TH);
  PINES.push({ x: cx - 4.2, z: zf + 1.6, s: 3.2, lit: true }, { x: cx + 4.2, z: zf + 1.6, s: 3.4, lit: true });
}
