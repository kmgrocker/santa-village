// ---- Snowballs ----
import * as THREE from 'three';
import { C, clamp, clock, pick } from '../core/helpers.js';
import { scene } from '../core/renderer.js';
import { M } from '../world/layout.js';
import { PEOPLE } from '../characters/townsfolk.js';
import { SANTA } from '../characters/santa.js';
import { groundY } from '../sim/navigation.js';
import { bubbleCD, setBubbleCooldown } from '../sim/crowd.js';
import { IMPLIST } from './state.js';
import { impHit } from './imps.js';
import { fxBurst } from './particles.js';
import { AUDIO } from '../audio/audio.js';
import { lineIds } from './dialogue.js';
import { say } from '../ui/hud.js';

const BALLS = [];
export function buildBalls() {
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.snowSoft);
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
    let target = null,
      bestS = Infinity;
    const fwd = [Math.sin(SANTA.heading), Math.cos(SANTA.heading)];
    for (const imp of IMPLIST) {
      if (!imp.alive) continue;
      const dx = imp.x - SANTA.x,
        dz = imp.z - SANTA.z,
        d = Math.hypot(dx, dz);
      if (d > 22) continue;
      const dot = (dx * fwd[0] + dz * fwd[1]) / (d || 1);
      if (dot < 0.55) continue;
      const s = d * (2 - dot);
      if (s < bestS) {
        bestS = s;
        target = imp;
      }
    }
    let tx, ty, tz;
    if (target) {
      const d = Math.hypot(target.x - hx, target.z - hz);
      const Tt = clamp(d / 15, 0.3, 1.2);
      tx = target.x + target.vx * Tt;
      tz = target.z + target.vz * Tt;
      ty = 0.6;
      b.T = Tt;
    } else {
      tx = hx + fwd[0] * 14;
      tz = hz + fwd[1] * 14;
      ty = 0.2;
      b.T = 0.95;
    }
    b.vx = (tx - hx) / b.T;
    b.vz = (tz - hz) / b.T;
    b.vy = (ty - hy) / b.T + 4.9 * b.T;
    b.x = hx;
    b.y = hy;
    b.z = hz;
    b.on = true;
    b.m.visible = true;
    AUDIO.whoosh();
  }, 220);
}
export function ballStep() {
  for (const b of BALLS) {
    if (!b.on) continue;
    const ox = b.x,
      oy = b.y,
      oz = b.z;
    b.vy -= 9.8 * clock.dt;
    b.x += b.vx * clock.dt;
    b.y += b.vy * clock.dt;
    b.z += b.vz * clock.dt;
    b.m.position.set(b.x, b.y, b.z);
    let hit = false;
    const segD = (px, py, pz) => {
      const dx = b.x - ox,
        dy = b.y - oy,
        dz = b.z - oz,
        L2 = dx * dx + dy * dy + dz * dz || 1e-6;
      const t = clamp(((px - ox) * dx + (py - oy) * dy + (pz - oz) * dz) / L2, 0, 1);
      return Math.hypot(ox + dx * t - px, oy + dy * t - py, oz + dz * t - pz);
    };
    for (const imp of IMPLIST) {
      if (imp.alive && segD(imp.x, imp.g.position.y + 0.5, imp.z) < 0.7) {
        impHit(imp);
        hit = true;
        break;
      }
    }
    if (!hit)
      for (const p of PEOPLE) {
        if (p.hidden) continue;
        if (Math.abs(p.x - b.x) > 6 || Math.abs(p.z - b.z) > 6) continue;
        if (segD(p.x, p.y + 1.15 * p.scale, p.z) < 0.42) {
          p.react = 'oi';
          p.reactT = 1.2;
          p.faceTo = null;
          p.heading = Math.atan2(SANTA.x - p.x, SANTA.z - p.z);
          if (bubbleCD < 1) {
            say(p, null, pick(lineIds('crowd.snowball')), 2.6);
            setBubbleCooldown(3);
          }
          hit = true;
          break;
        }
      }
    if (!hit && b.y < groundY(b.x, b.z) + 0.05) hit = true;
    if (hit) {
      b.on = false;
      b.m.visible = false;
      fxBurst(b.x, Math.max(b.y, 0.1), b.z, 22, C('#e8f0ff').multiplyScalar(1.4), 2.4, 0.13, 0.6, 5, 2);
    }
  }
}
