// The true shapes of things, for snowballs. The obstacles in navigation.js are made for walking: they are
// wider than what you see and mostly ignore height.
import { lerp } from '../core/helpers.js';
import { PINES, RINK, SOLIDS } from '../world/layout.js';

const CELL = 6,
  GRID = new Map();
const key = (gx, gz) => gx * 1000 + gz;

export function buildSolidGrid() {
  for (const p of PINES)
    if (p.lit) SOLIDS.push({ x: p.x, z: p.z, r: p.s * 0.42, r1: 0.03, y0: p.s * 0.2, y1: p.s * 1.15 });
  for (const s of SOLIDS) {
    const box = s.x0 !== undefined;
    const x0 = box ? s.x0 : s.x - s.r,
      x1 = box ? s.x1 : s.x + s.r,
      z0 = box ? s.z0 : s.z - s.r,
      z1 = box ? s.z1 : s.z + s.r;
    for (let gx = Math.floor((x0 - 0.5) / CELL); gx <= Math.floor((x1 + 0.5) / CELL); gx++)
      for (let gz = Math.floor((z0 - 0.5) / CELL); gz <= Math.floor((z1 + 0.5) / CELL); gz++) {
        const k = key(gx, gz);
        if (!GRID.has(k)) GRID.set(k, []);
        GRID.get(k).push(s);
      }
  }
}
// is a ball of radius r at this point touching something solid?
export function solidAt(x, y, z, r) {
  const near = GRID.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (near)
    for (const s of near) {
      if (y < s.y0 - r || y > s.y1 + r) continue;
      if (s.x0 !== undefined) {
        if (x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r) return true;
      } else {
        const k = Math.min(1, Math.max(0, (y - s.y0) / (s.y1 - s.y0)));
        if (Math.hypot(x - s.x, z - s.z) < lerp(s.r, s.r1, k) + r) return true;
      }
    }
  // the low wall round the ice
  return y < 0.62 + r && Math.abs(Math.hypot(x - RINK.x, z - RINK.z) - RINK.r - 0.25) < 0.06 + r;
}
// Follows a straight line and returns the last free point before it hits something, or null if it is clear.
// The steps are shorter than the ball, so it cannot skip through a thin wall.
export function sweep(ax, ay, az, bx, by, bz, r) {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / (r * 0.9)) || 1;
  for (let i = 1; i <= n; i++)
    if (solidAt(lerp(ax, bx, i / n), lerp(ay, by, i / n), lerp(az, bz, i / n), r)) {
      const t = (i - 1) / n;
      return [lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t)];
    }
  return null;
}
