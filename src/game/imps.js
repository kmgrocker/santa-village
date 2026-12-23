// Snow Imps
import { C, clock, damp, dampAngle, rnd, rng } from '../core/helpers.js';
import { SANTA } from '../characters/santa.js';
import { ZONES, findPath, groundY, randomNodeIn, resolveAgent } from '../sim/navigation.js';
import { moveAgent } from '../sim/crowd.js';
import { GAME, IMPLIST } from './state.js';
import { nearestWalkable } from './gifts.js';
import { fxBurst } from './particles.js';
import { AUDIO } from '../audio/audio.js';
import { toast } from '../ui/hud.js';

export function spawnImp(imp) {
  const n = randomNodeIn(ZONES.square);
  imp.x = n.x;
  imp.z = n.z;
  imp.g.visible = true;
  imp.hits = 0;
  imp.stun = 0;
  imp.gone = 0;
  imp.path = null;
  imp.vx = imp.vz = 0;
  imp.alive = true;
}
export function impStep(t) {
  for (const imp of IMPLIST) {
    if (!imp.alive) {
      if (imp.gone > 0) {
        imp.gone -= clock.dt;
        if (imp.gone <= 0) spawnImp(imp);
      }
      continue;
    }
    const sd = Math.hypot(SANTA.x - imp.x, SANTA.z - imp.z);
    let dvx = 0,
      dvz = 0;
    if (imp.stun > 0) {
      imp.stun -= clock.dt;
    } else if (sd < 7.5 && GAME.mode === 'play') {
      const ax = (imp.x - SANTA.x) / (sd || 1),
        az = (imp.z - SANTA.z) / (sd || 1);
      const zig = Math.sin(t * 5 + imp.phase) * 0.8;
      dvx = (ax - az * zig) * 3.3;
      dvz = (az + ax * zig) * 3.3;
      imp.path = null;
    } else {
      if (!imp.path || imp.pi >= imp.path.length) {
        const n = randomNodeIn(rng() < 0.5 ? ZONES.square : ZONES.market);
        imp.path = findPath(imp.x, imp.z, n.x, n.z) || [[n.x, n.z]];
        imp.pi = 0;
      }
      const pt = imp.path[imp.pi];
      [dvx, dvz] = moveAgent(imp, pt[0], pt[1], 2.0, 0.4);
      if (Math.hypot(pt[0] - imp.x, pt[1] - imp.z) < 0.6) imp.pi++;
    }
    imp.vx = damp(imp.vx, dvx, 5, clock.dt);
    imp.vz = damp(imp.vz, dvz, 5, clock.dt);
    imp.x += imp.vx * clock.dt;
    imp.z += imp.vz * clock.dt;
    resolveAgent(imp, 0.35, 'imp');
    imp.phase += clock.dt * (4 + Math.hypot(imp.vx, imp.vz) * 2);
    const hop = Math.abs(Math.sin(imp.phase)) * (imp.stun > 0 ? 0.02 : 0.22);
    const y = groundY(imp.x, imp.z) + hop + 0.05;
    imp.g.position.set(imp.x + (imp.stun > 0 ? Math.sin(t * 50) * 0.04 : 0), y, imp.z);
    if (Math.hypot(imp.vx, imp.vz) > 0.2) imp.heading = dampAngle(imp.heading, Math.atan2(imp.vx, imp.vz), 8, clock.dt);
    else imp.heading = dampAngle(imp.heading, Math.atan2(SANTA.x - imp.x, SANTA.z - imp.z), 4, clock.dt);
    imp.g.rotation.y = imp.heading;
    imp.head.rotation.z = Math.sin(imp.phase * 0.5) * 0.15;
    imp.giggleT -= clock.dt;
    if (imp.giggleT <= 0) {
      imp.giggleT = rnd(3, 7);
      if (sd < 26) AUDIO.giggle(imp.x, 1, imp.z);
    }
    if (imp.gift) {
      const g = imp.gift;
      g.x = imp.x;
      g.z = imp.z;
      g.y = y + 0.95;
    }
  }
}
export function impHit(imp) {
  imp.hits++;
  imp.stun = 1.1;
  AUDIO.poof(imp.x, imp.z);
  fxBurst(imp.x, 0.7, imp.z, 30, C('#dfeaff').multiplyScalar(1.6), 3.2, 0.16, 0.7, 4, 2);
  if (imp.hits >= 2) {
    imp.alive = false;
    imp.g.visible = false;
    imp.gone = 30;
    GAME.impsTagged++;
    fxBurst(imp.x, 0.6, imp.z, 80, C('#bfe0ff').multiplyScalar(2.2), 5, 0.2, 1.0, 5, 1.5);
    if (imp.gift) {
      const g = imp.gift;
      g.state = 'ground';
      const p = nearestWalkable(imp.x, imp.z);
      g.x = p[0];
      g.z = p[1];
      g.y = groundY(g.x, g.z);
      g.revealed = true;
      g.imp = null;
      imp.gift = null;
      toast('The imp bursts into glitter', `It dropped ${g.item}.`);
    } else toast('Poof!', 'One less imp in the square.');
  }
}
