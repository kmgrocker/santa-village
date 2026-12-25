// Snow Imps
import * as THREE from 'three';
import { C, clock, damp, dampAngle, lerp, rnd, rng } from '../core/helpers.js';
import { camera } from '../core/renderer.js';
import { SANTA } from '../characters/santa.js';
import { ZONES, findPath, groundY, randomNodeIn, resolveAgent } from '../sim/navigation.js';
import { moveAgent } from '../sim/crowd.js';
import { GAME, GIFTS, IMPLIST, NIGHT } from './state.js';
import { nearestWalkable } from './gifts.js';
import { fxBurst } from './particles.js';
import { AUDIO } from '../audio/audio.js';
import { toast } from '../ui/hud.js';

const SHY = 7.5, // metres from Santa at which an imp runs for it
  BOLD = 13, // it leaves gifts alone that are closer to Santa than this
  TIRED = 40; // seconds before it gives up on a gift it cannot reach
const _v = new THREE.Vector3();
const santaTo = (o) => Math.hypot(o.x - SANTA.x, o.z - SANTA.z);

// a place the player is not looking at, so nobody appears out of thin air
function hiddenNode() {
  let best = null,
    bd = -1;
  for (let k = 0; k < 40; k++) {
    const n = randomNodeIn(ZONES.square),
      d = santaTo(n);
    _v.set(n.x, 0.6, n.z).project(camera);
    const seen = Math.abs(_v.x) < 1.15 && Math.abs(_v.y) < 1.3 && _v.z < 1;
    if (!seen && d > 16) return n;
    if (d - (seen ? 100 : 0) > bd || !best) {
      best = n;
      bd = d - (seen ? 100 : 0);
    }
  }
  return best;
}
export function spawnImp(imp) {
  const n = hiddenNode();
  imp.x = n.x;
  imp.z = n.z;
  imp.g.visible = true;
  imp.hits = 0;
  imp.stun = 0;
  imp.gone = 0;
  imp.path = null;
  imp.vx = imp.vz = 0;
  imp.goal = null;
  imp.stealT = rnd(25, 50); // it looks around for a while first
  imp.rush = 0;
  imp.alive = true;
}

// ---- stealing ----
// Imps never hold more gifts at once than they did at the start of the night, and fewer as gifts get home, so
// the last few do not turn into an endless chase.
function chooseGift(imp) {
  let busy = 0;
  for (const o of IMPLIST) if (o.alive && (o.gift || o.goal)) busy++;
  const most = Math.ceil(NIGHT.variants[GAME.variant].imps * (1 - GAME.delivered / GAME.totalGifts));
  if (GAME.mode !== 'play' || busy >= most) return;
  let best = null,
    bd = Infinity;
  for (const g of GIFTS) {
    if (g.state !== 'ground' || g.safeUntil > clock.time || santaTo(g) < BOLD) continue;
    if (IMPLIST.some((o) => o.goal === g)) continue;
    const d = Math.hypot(g.x - imp.x, g.z - imp.z);
    if (d < bd) {
      bd = d;
      best = g;
    }
  }
  const path = best && findPath(imp.x, imp.z, best.x, best.z);
  if (!path) return;
  imp.goal = best;
  imp.goalT = 0;
  imp.path = path;
  imp.pi = 0;
}
function giveUp(imp) {
  imp.goal = null;
  imp.path = null;
  imp.stealT = rnd(8, 16);
}
function grab(imp, g) {
  imp.goal = null;
  imp.path = null;
  imp.gift = g;
  imp.lift = 0;
  imp.rush = 5;
  g.imp = imp;
  g.state = 'imp';
  imp.giggleT = 0;
  if (g.revealed || santaTo(g) < 30) toast('A Snow Imp took a gift!', `Two snowballs and it drops ${g.item}.`);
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
    } else if (sd < SHY && GAME.mode === 'play') {
      if (imp.goal) giveUp(imp);
      const ax = (imp.x - SANTA.x) / (sd || 1),
        az = (imp.z - SANTA.z) / (sd || 1);
      const zig = Math.sin(t * 5 + imp.phase) * 0.8;
      dvx = (ax - az * zig) * 3.3;
      dvz = (az + ax * zig) * 3.3;
      imp.path = null;
    } else {
      const g = imp.goal;
      if (g) {
        imp.goalT += clock.dt;
        if (g.state !== 'ground' || santaTo(g) < SHY || imp.goalT > TIRED) giveUp(imp);
        else if (Math.hypot(g.x - imp.x, g.z - imp.z) < 0.7) grab(imp, g);
      } else if (!imp.gift && (imp.stealT -= clock.dt) <= 0) {
        imp.stealT = 5; // when there is nothing to take, look again soon
        chooseGift(imp);
      }
      imp.rush -= clock.dt;
      if (!imp.path || (imp.pi >= imp.path.length && !imp.goal)) {
        const n = randomNodeIn(rng() < 0.5 ? ZONES.square : ZONES.market);
        imp.path = findPath(imp.x, imp.z, n.x, n.z) || [[n.x, n.z]];
        imp.pi = 0;
      }
      const pt = imp.path[Math.min(imp.pi, imp.path.length - 1)];
      [dvx, dvz] = moveAgent(imp, pt[0], pt[1], imp.rush > 0 ? 3.3 : imp.goal ? 2.5 : 2.0, 0.4);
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
      imp.lift = Math.min(1, (imp.lift ?? 1) + clock.dt * 3); // from the snow up over its head
      g.x = lerp(g.x, imp.x, imp.lift);
      g.z = lerp(g.z, imp.z, imp.lift);
      g.y = lerp(groundY(imp.x, imp.z), y + 0.95, imp.lift);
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
    imp.goal = null;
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
      g.safeUntil = clock.time + 25; // time for Santa to reach it
      g.imp = null;
      imp.gift = null;
      toast('The imp bursts into glitter', `It dropped ${g.item}.`);
    } else toast('Poof!', 'One less imp in the square.');
  }
}
