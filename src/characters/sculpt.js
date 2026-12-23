// Sculpting helpers (Santa and the reindeer)
// smooth skin over elliptical cross sections: [x, y, z, halfWidth, halfDepth]
import * as THREE from 'three';
import { C, TAU, V3, lerp, rnd } from '../core/helpers.js';
import { tnoise } from '../world/textures.js';
import { fx } from '../game/particles.js';

export function loft(secs, rad = 18, sub = 5) {
  const path = new THREE.CatmullRomCurve3(secs.map((q) => V3(q[0], q[1], q[2]))),
    size = new THREE.CatmullRomCurve3(
      secs.map((q) => V3(q[3], q[4], 0)),
      false,
      'catmullrom',
    );
  const n = (secs.length - 1) * sub,
    pos = [],
    uv = [],
    idx = [],
    X = V3(1, 0, 0);
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      c = path.getPoint(u),
      r = size.getPoint(u),
      t = path.getTangent(u);
    const side = X.clone().addScaledVector(t, -t.x).normalize(),
      up = t.clone().cross(side);
    for (let j = 0; j <= rad; j++) {
      const a = (j / rad) * TAU,
        p = c
          .clone()
          .addScaledVector(side, Math.cos(a) * r.x)
          .addScaledVector(up, Math.sin(a) * r.y);
      pos.push(p.x, p.y, p.z);
      uv.push((j / rad) * 3, u * 4);
    }
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j,
        b = a + rad + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nm = g.attributes.normal; // close the lighting seam
  for (let i = 0; i <= n; i++) {
    const a = i * (rad + 1),
      b = a + rad,
      v = V3(nm.getX(a) + nm.getX(b), nm.getY(a) + nm.getY(b), nm.getZ(a) + nm.getZ(b)).normalize();
    nm.setXYZ(a, v.x, v.y, v.z);
    nm.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
}
// tube that thins from r0 to r1: antlers, hair locks, mane
export function taper(pts, r0, r1, seg = 8, rad = 5) {
  const curve = new THREE.CatmullRomCurve3(pts),
    g = new THREE.TubeGeometry(curve, seg, r0, rad, false),
    p = g.attributes.position;
  for (let i = 0; i <= seg; i++) {
    const c = curve.getPointAt(i / seg),
      k = lerp(1, r1 / r0, i / seg);
    for (let j = 0; j <= rad; j++) {
      const v = i * (rad + 1) + j;
      p.setXYZ(v, c.x + (p.getX(v) - c.x) * k, c.y + (p.getY(v) - c.y) * k, c.z + (p.getZ(v) - c.z) * k);
    }
  }
  return g;
}
// push vertices in and out along their normals so fur and cloth lose the plastic-smooth edge
export function fluff(g, amt, freq = 40) {
  const p = g.attributes.position,
    n = g.attributes.normal; // the geometry's own normals match across seams
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k = (tnoise(x * freq + 40 + z * freq * 0.6, y * freq + 40 + z * freq * 0.8, 512) - 0.5) * 2 * amt;
    p.setXYZ(i, x + n.getX(i) * k, y + n.getY(i) * k, z + n.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
export function paintBy(g, fn) {
  const p = g.attributes.position,
    a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = fn(p.getX(i), p.getY(i), p.getZ(i));
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function breathPuff(p, heading) {
  const c = C('#9fb0d8').multiplyScalar(0.11);
  for (let k = 0; k < 6; k++)
    fx(
      p.x,
      p.y,
      p.z,
      Math.sin(heading) * rnd(0.25, 0.6) + rnd(-0.08, 0.08),
      rnd(-0.08, 0.1),
      Math.cos(heading) * rnd(0.25, 0.6) + rnd(-0.08, 0.08),
      c,
      rnd(0.1, 0.24),
      rnd(0.8, 1.5),
      -0.1,
      1.4,
    );
}
