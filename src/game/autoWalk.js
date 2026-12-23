// "Walk me there": one key press sends Santa along the A* path to the nearest waiting owner.
// Any movement input hands control back to the player.
import { clock } from '../core/helpers.js';
import { SANTA } from '../characters/santa.js';
import { findPath, walkable, zoneName } from '../sim/navigation.js';
import { GAME } from './state.js';
import { toast } from '../ui/hud.js';

const AUTO = { gift: null, path: null, i: 0, replan: 0, stuck: 0, lx: 0, lz: 0 };
const STOP = 1.9; // close enough to press E
const dist = (o) => Math.hypot(o.x - SANTA.x, o.z - SANTA.z);

// people who stand still are met face to face, so a stall keeper is reached across the counter
function approach(o) {
  if (o.fixed && o.faceTo)
    for (const d of [1.3, 1.7, 2.1]) {
      const x = o.x + Math.sin(o.heading) * d,
        z = o.z + Math.cos(o.heading) * d;
      if (walkable(x, z, 0.45)) return [x, z];
    }
  return [o.x, o.z];
}

export const autoWalking = () => !!AUTO.gift;
export function stopAutoWalk() {
  AUTO.gift = AUTO.path = null;
}
export function toggleAutoWalk() {
  if (AUTO.gift) return stopAutoWalk();
  const next = GAME.sack.filter((g) => !g.owner.hidden).sort((a, b) => dist(a.owner) - dist(b.owner))[0];
  if (!next) return toast('Nobody to walk to yet', 'Pick up a gift first. Follow the golden glows.');
  Object.assign(AUTO, { gift: next, path: null, replan: 0, stuck: 0, lx: SANTA.x, lz: SANTA.z });
  toast(`Walking to ${next.label}`, `${zoneName(next.owner.x, next.owner.z)}. Move to take over.`);
}
// returns a unit direction in world space, or null when not auto-walking
export function autoWalkDir() {
  const g = AUTO.gift;
  if (!g) return null;
  const spot = approach(g.owner);
  if (g.state !== 'sack' || dist(g.owner) < STOP || Math.hypot(spot[0] - SANTA.x, spot[1] - SANTA.z) < 0.5) {
    stopAutoWalk();
    return null;
  }
  AUTO.replan -= clock.dt;
  if (AUTO.replan <= 0) {
    // owners move, so plan again now and then; also notice when no ground is being gained
    AUTO.stuck = Math.hypot(SANTA.x - AUTO.lx, SANTA.z - AUTO.lz) < 0.4 && AUTO.path ? AUTO.stuck + 1 : 0;
    AUTO.lx = SANTA.x;
    AUTO.lz = SANTA.z;
    AUTO.replan = 1.2;
    const [tx, tz] = approach(g.owner);
    AUTO.path = findPath(SANTA.x, SANTA.z, tx, tz);
    AUTO.i = 0;
    if (!AUTO.path || AUTO.stuck > 4) {
      stopAutoWalk();
      toast('No clear way from here', 'Follow the pointer on foot.');
      return null;
    }
  }
  let pt = AUTO.path[AUTO.i];
  while (Math.hypot(pt[0] - SANTA.x, pt[1] - SANTA.z) < 0.8 && AUTO.i < AUTO.path.length - 1) pt = AUTO.path[++AUTO.i];
  const dx = pt[0] - SANTA.x,
    dz = pt[1] - SANTA.z,
    d = Math.hypot(dx, dz) || 1;
  return [dx / d, dz / d];
}
