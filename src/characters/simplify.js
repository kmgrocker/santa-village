// Makes a coarse copy of a model for things seen from far away.
import * as THREE from 'three';

// Every vertex inside the same small cube of `cell` metres becomes one vertex, and the triangles that
// collapse are dropped. From far enough away the difference is about a pixel.
export function coarse(geo, cell) {
  const { position, normal, uv, color } = geo.attributes;
  const cells = new Map(),
    to = new Uint32Array(position.count),
    sums = []; // x y z, nx ny nz, r g b, number of vertices, first vertex
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const key = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
    let c = cells.get(key);
    if (c === undefined) {
      cells.set(key, (c = sums.length));
      sums.push([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, i]);
    }
    to[i] = c;
    const s = sums[c];
    s[0] += x;
    s[1] += y;
    s[2] += z;
    s[3] += normal.getX(i);
    s[4] += normal.getY(i);
    s[5] += normal.getZ(i);
    if (color) {
      s[6] += color.getX(i);
      s[7] += color.getY(i);
      s[8] += color.getZ(i);
    }
    s[9]++;
  }
  const n = sums.length,
    pos = new Float32Array(n * 3),
    nor = new Float32Array(n * 3),
    tex = new Float32Array(n * 2),
    col = color && new Float32Array(n * 3);
  sums.forEach((s, i) => {
    const first = s[10],
      L = Math.hypot(s[3], s[4], s[5]);
    pos.set([s[0] / s[9], s[1] / s[9], s[2] / s[9]], i * 3);
    // the two sides of something thin can cancel out
    if (L > 1e-3) nor.set([s[3] / L, s[4] / L, s[5] / L], i * 3);
    else nor.set([normal.getX(first), normal.getY(first), normal.getZ(first)], i * 3);
    if (uv) tex.set([uv.getX(first), uv.getY(first)], i * 2);
    if (col) col.set([s[6] / s[9], s[7] / s[9], s[8] / s[9]], i * 3);
  });
  const index = [],
    seen = new Set(),
    count = geo.index ? geo.index.count : position.count,
    at = (k) => to[geo.index ? geo.index.getX(k) : k];
  for (let k = 0; k < count; k += 3) {
    const a = at(k),
      b = at(k + 1),
      c = at(k + 2);
    if (a === b || b === c || a === c) continue;
    // the same triangle again, whichever corner it starts from
    const key = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    index.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(index);
  return g;
}
