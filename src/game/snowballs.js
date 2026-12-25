// ---- Snowballs ----
import * as THREE from 'three';
import { C, clamp, clock, pick } from '../core/helpers.js';
import { scene } from '../core/renderer.js';
import { M } from '../world/layout.js';
import { PEOPLE } from '../characters/townsfolk.js';
import { SANTA } from '../characters/santa.js';
import { DEER } from '../characters/reindeer.js';
import { DOGS } from '../characters/dogs.js';
import { groundY } from '../sim/navigation.js';
import { solidAt, sweep } from '../sim/solids.js';
import { bubbleCD, setBubbleCooldown } from '../sim/crowd.js';
import { IMPLIST } from './state.js';
import { impHit } from './imps.js';
import { fxBurst } from './particles.js';
import { AUDIO } from '../audio/audio.js';
import { lineIds } from './dialogue.js';
import { say } from '../ui/hud.js';

const BALLS = [],
  R = 0.09,
  G = 9.8;
// the canal lies below the street
const floorAt = (x, z) => (z > 38.6 && z < 47.4 && Math.abs(x) > 3.15 ? -1.25 : groundY(x, z));
// the throw that lands on a point after T seconds
const aim = (x, y, z, tx, ty, tz, T) => [(tx - x) / T, (ty - y) / T + (G / 2) * T, (tz - z) / T];
// would this throw get there without hitting a wall first?
function clearThrow(x, y, z, [vx, vy, vz], T) {
  for (let t = 0; t < T - 0.05; t += 0.02)
    if (solidAt(x + vx * t, y + vy * t - (G / 2) * t * t, z + vz * t, R)) return false;
  return true;
}
function splat(b, x, y, z) {
  b.on = false;
  b.m.visible = false;
  fxBurst(x, Math.max(y, floorAt(x, z) + 0.1), z, 22, C('#e8f0ff').multiplyScalar(1.4), 2.4, 0.13, 0.6, 5, 2);
}
export function buildBalls() {
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(R, 10, 8), M.snowSoft);
    m.visible = false;
    m.castShadow = true;
    scene.add(m);
    BALLS.push({ m, on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  }
}
export function throwSnowball() {
  if (SANTA.act) return;
  SANTA.act = 'throw';
  SANTA.actT = 0.5;
  SANTA.snowball.visible = true;
  setTimeout(() => {
    SANTA.snowball.visible = false;
    const b = BALLS.find((q) => !q.on);
    if (!b) return;
    const hx = SANTA.x + Math.sin(SANTA.heading) * 0.5 + Math.cos(SANTA.heading) * -0.3,
      hz = SANTA.z + Math.cos(SANTA.heading) * 0.5 - Math.sin(SANTA.heading) * -0.3,
      hy = SANTA.y + 1.9;
    const fwd = [Math.sin(SANTA.heading), Math.cos(SANTA.heading)];
    let v = null,
      bestS = Infinity;
    for (const imp of IMPLIST) {
      if (!imp.alive) continue;
      const dx = imp.x - SANTA.x,
        dz = imp.z - SANTA.z,
        d = Math.hypot(dx, dz);
      if (d > 22) continue;
      const dot = (dx * fwd[0] + dz * fwd[1]) / (d || 1);
      if (dot < 0.55) continue;
      const s = d * (2 - dot);
      if (s >= bestS) continue;
      const T = clamp(Math.hypot(imp.x - hx, imp.z - hz) / 15, 0.3, 1.2),
        to = aim(hx, hy, hz, imp.x + imp.vx * T, 0.6, imp.z + imp.vz * T, T);
      if (!clearThrow(hx, hy, hz, to, T)) continue; // it is behind something
      bestS = s;
      v = to;
    }
    [b.vx, b.vy, b.vz] = v || aim(hx, hy, hz, hx + fwd[0] * 14, 0.2, hz + fwd[1] * 14, 0.95);
    b.x = hx;
    b.y = hy;
    b.z = hz;
    AUDIO.whoosh();
    // with his nose to a wall, the hand is already in it
    const wall = sweep(SANTA.x, hy, SANTA.z, hx, hy, hz, R);
    if (wall) return splat(b, ...wall);
    b.on = true;
    b.m.position.set(hx, hy, hz);
    b.m.visible = true;
  }, 220);
}
export function ballStep() {
  for (const b of BALLS) {
    if (!b.on) continue;
    const ox = b.x,
      oy = b.y,
      oz = b.z;
    b.vy -= G * clock.dt;
    b.x += b.vx * clock.dt;
    b.y += b.vy * clock.dt;
    b.z += b.vz * clock.dt;
    // whatever stands behind a wall is safe
    const wall = sweep(ox, oy, oz, b.x, b.y, b.z, R);
    if (wall) [b.x, b.y, b.z] = wall;
    b.m.position.set(b.x, b.y, b.z);
    if (hitSomeone(b, ox, oy, oz) || wall || b.y < floorAt(b.x, b.z) + 0.05) splat(b, b.x, b.y, b.z);
  }
}
function hitSomeone(b, ox, oy, oz) {
  const segD = (px, py, pz) => {
    const dx = b.x - ox,
      dy = b.y - oy,
      dz = b.z - oz,
      L2 = dx * dx + dy * dy + dz * dz || 1e-6;
    const t = clamp(((px - ox) * dx + (py - oy) * dy + (pz - oz) * dz) / L2, 0, 1);
    return Math.hypot(ox + dx * t - px, oy + dy * t - py, oz + dz * t - pz);
  };
  for (const imp of IMPLIST)
    if (imp.alive && segD(imp.x, imp.g.position.y + 0.5, imp.z) < 0.7) {
      impHit(imp);
      return true;
    }
  for (const p of PEOPLE) {
    if (p.hidden) continue;
    if (Math.abs(p.x - b.x) > 6 || Math.abs(p.z - b.z) > 6) continue;
    if (segD(p.x, p.y + 1.15 * p.scale, p.z) >= 0.42) continue;
    p.react = 'oi';
    p.reactT = 1.2;
    p.faceTo = null;
    if (p.pose !== 'sit') p.heading = Math.atan2(SANTA.x - p.x, SANTA.z - p.z);
    if (bubbleCD < 1) {
      say(p, null, pick(lineIds('crowd.snowball')), 2.6);
      setBubbleCooldown(3);
    }
    return true;
  }
  return (
    DEER.some((d) => d.mode !== 'fly' && segD(d.x, 1, d.z) < 0.6) || DOGS.some((d) => segD(d.x, d.y + 0.3, d.z) < 0.3)
  );
}
