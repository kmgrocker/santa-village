// Crowd brain
import {
  TAU,
  clamp,
  clock,
  damp,
  dampAngle,
  lerp,
  pick,
  rnd,
  rng,
  smoothstep,
  times,
  wrapAngle,
} from '../core/helpers.js';
import { BENCHES, RINK, STALLS, TREE } from '../world/layout.js';
import { PEOPLE, PRIG, animatePerson, writePerson } from '../characters/townsfolk.js';
import { DOGS, DRIG, writeDog } from '../characters/dogs.js';
import { SANTA } from '../characters/santa.js';
import { ZONES, findPath, groundY, randomNodeIn, randomSpotIn, resolveAgent, walkable } from './navigation.js';
import { GAME } from '../game/state.js';
import { say } from '../ui/hud.js';
import { lineIds } from '../game/dialogue.js';

const PLANS = {
  stroll: [
    ['wander', 3],
    ['tree', 2.2],
    ['stall', 3],
    ['canal', 1.4],
    ['bench', 0.8],
    ['rinkside', 1.2],
  ],
  elder: [
    ['bench', 5],
    ['tree', 3],
    ['wander', 1.2],
    ['stall', 1],
  ],
  family: [
    ['wander', 2],
    ['tree', 3],
    ['stall', 3],
    ['canal', 1.4],
    ['rinkside', 2.2],
    ['snowmen', 1],
  ],
  kids: [
    ['wander', 2.5],
    ['tree', 1.5],
    ['rinkside', 3],
    ['snowmen', 2.5],
  ],
  commuter: [
    ['far', 5],
    ['stall', 1],
  ],
  couple: [
    ['wander', 2],
    ['tree', 3],
    ['canal', 3],
    ['rinkside', 2],
    ['stall', 2],
    ['bench', 1],
  ],
  owner: [
    ['wander', 3],
    ['stall', 1],
    ['tree', 1],
  ],
};
const SNOWMEN = [
  [-20, 15.5],
  [23, -16.5],
  [-6.5, 30.8],
  [30, 33.5],
];
const pathQueue = [];
function weightedPick(list) {
  let s = 0;
  for (const [, w] of list) s += w;
  let r = rng() * s;
  for (const [k, w] of list) {
    if ((r -= w) <= 0) return k;
  }
  return list[0][0];
}
export function releaseSeat(p) {
  if (p.seat) {
    p.seat.occ = null;
    p.seat = null;
  }
}
export function planNext(p) {
  releaseSeat(p);
  p.lookUp = false;
  p.pose = 'idle';
  if (p.route) {
    p.ri = ((p.ri ?? -1) + 1) % p.route.length;
    const r = p.route[p.ri];
    p.act = { kind: 'idle', dur: rnd(2, 6), face: r[2] || null };
    p.dest = [r[0], r[1]];
    p.mode = 'path';
    p.path = null;
    pathQueue.push(p);
    return;
  }
  const plan = p.zone ? 'zone' : weightedPick(PLANS[p.archetype] || PLANS.stroll);
  let dest = null,
    act = { kind: 'idle', dur: rnd(1, 4), face: null };
  if (plan === 'zone') {
    const z = ZONES[p.zone];
    dest = randomSpotIn(z);
    act = { kind: rng() < 0.3 ? 'watch' : 'idle', dur: rnd(3, 10), face: null };
  } else if (plan === 'wander') {
    const n = randomNodeIn(null);
    dest = [n.x + rnd(-1, 1), n.z + rnd(-1, 1)];
    act.dur = rnd(1, 5);
  } else if (plan === 'far') {
    let n;
    for (let k = 0; k < 10; k++) {
      n = randomNodeIn(null);
      if (Math.hypot(n.x - p.x, n.z - p.z) > 30) break;
    }
    dest = [n.x, n.z];
    act.dur = rnd(0.3, 2);
  } else if (plan === 'tree') {
    for (let k = 0; k < 12; k++) {
      const a = rnd(0, TAU),
        r = rnd(10.0, 15);
      const x = TREE.x + Math.cos(a) * r,
        z = TREE.z + Math.sin(a) * r;
      if (walkable(x, z, 0.5)) {
        dest = [x, z];
        break;
      }
    }
    act = { kind: 'watch', dur: rnd(10, 30), face: [TREE.x, TREE.z], up: rng() < 0.4 };
  } else if (plan === 'stall' && STALLS.length) {
    const s = pick(STALLS);
    const lat = rnd(-0.9, 0.9);
    const ox = Math.cos(s.rot) * lat,
      oz = -Math.sin(s.rot) * lat;
    dest = [s.customer.x + ox, s.customer.z + oz];
    act = { kind: 'browse', dur: rnd(5, 14), face: [s.x, s.z] };
  } else if (plan === 'canal') {
    let x;
    do {
      x = rnd(-42, 48);
    } while (Math.abs(x) < 4.5);
    dest = [x, 37.0];
    act = { kind: 'watch', dur: rnd(10, 24), face: [x, 45] };
  } else if (plan === 'bench') {
    const free = [];
    for (const b of BENCHES) for (const s of b.seats) if (!s.occ) free.push(s);
    if (free.length) {
      const s = pick(free);
      s.occ = p;
      p.seat = s;
      dest = clearOf(p, s);
      act = { kind: 'sit', dur: rnd(20, 60), seat: s };
    }
  } else if (plan === 'rinkside') {
    for (let k = 0; k < 12; k++) {
      const a = rnd(0, TAU),
        r = rnd(8.7, 9.6);
      const x = RINK.x + Math.cos(a) * r,
        z = RINK.z + Math.sin(a) * r;
      if (walkable(x, z, 0.45)) {
        dest = [x, z];
        break;
      }
    }
    act = { kind: 'watch', dur: rnd(10, 26), face: [RINK.x, RINK.z], clap: true };
  } else if (plan === 'snowmen') {
    const s = pick(SNOWMEN);
    const a = rnd(0, TAU);
    dest = [s[0] + Math.cos(a) * 1.5, s[1] + Math.sin(a) * 1.5];
    act = { kind: 'watch', dur: rnd(5, 12), face: s, cheer: true };
  }
  if (!dest) {
    const n = randomNodeIn(null);
    dest = [n.x, n.z];
  }
  p.act = act;
  p.dest = dest;
  p.mode = 'path';
  p.path = null;
  pathQueue.push(p);
}
function processPathQueue(max = 4) {
  for (let k = 0; k < max && pathQueue.length; k++) {
    const p = pathQueue.shift();
    if (p.mode !== 'path' || !p.dest) continue;
    p.path = findPath(p.x, p.z, p.dest[0], p.dest[1]) || [[p.dest[0], p.dest[1]]];
    p.pi = 0;
    p.stuckT = 0;
    p.lastX = p.x;
    p.lastZ = p.z;
  }
}
function beginAct(p) {
  p.mode = 'act';
  p.actT = p.act.dur;
  p.vx *= 0.3;
  p.vz *= 0.3;
  if (p.act.kind === 'sit' && p.act.seat) startMove(p, 'turn');
  if (p.act.up) p.lookUp = rng() < 0.6;
}

// ---- getting on and off a bench ----
// turn: step in front of the seat, back to it. down: lower onto it. up: rise again. off: step clear.
const LAP = 0.58; // from the middle of the seat to where the feet stand
const front = (s) => [s.x + Math.sin(s.rot) * LAP, s.z + Math.cos(s.rot) * LAP];
// The nearest spot in front of the seat where walking is allowed. The obstacle around a bench at an angle is
// much bigger than the bench, and anyone who walks inside it is pushed out at once.
export function clearOf(p, s) {
  const [x, z] = front(s),
    spot = { x, z };
  resolveAgent(spot, 0.28 * p.scale + 0.02, 'crowd');
  return [spot.x, spot.z];
}
function startMove(p, kind) {
  const s = p.act.seat,
    walk = kind === 'turn' || kind === 'off',
    to = kind === 'down' ? [s.x, s.z] : kind === 'off' ? clearOf(p, s) : front(s);
  const far = Math.hypot(to[0] - p.x, to[1] - p.z);
  p.act.move = { kind, t: 0, dur: walk ? clamp(far / 0.8, 0.3, 1.3) : 0.9, from: [p.x, p.z], to };
  p.pose = walk ? 'idle' : 'sit';
  p.sitK = kind === 'down' ? 0 : 1;
}
function moveStep(p) {
  const m = p.act.move,
    dt = clock.dt,
    [x, z] = [p.x, p.z];
  m.t += dt / m.dur;
  const k = smoothstep(0, 1, m.t);
  p.x = lerp(m.from[0], m.to[0], k);
  p.z = lerp(m.from[1], m.to[1], k);
  const walk = m.kind === 'turn' || m.kind === 'off';
  if (!walk) p.sitK = m.kind === 'down' ? k : 1 - k;
  // the real speed, so the legs step along
  p.vx = walk ? (p.x - x) / dt : 0;
  p.vz = walk ? (p.z - z) / dt : 0;
  p.heading = dampAngle(p.heading, p.act.seat.rot, 8, dt);
  if (m.t < 1 || (m.kind === 'turn' && Math.abs(wrapAngle(p.heading - p.act.seat.rot)) > 0.12)) return;
  p.act.move = null;
  p.sitK = 1;
  if (m.kind === 'turn') startMove(p, 'down');
  else if (m.kind === 'up') startMove(p, 'off');
  else if (m.kind === 'off') planNext(p);
}

// spatial hash for separation
const PGRID = new Map();
function rebuildPeopleGrid() {
  PGRID.clear();
  for (const p of PEOPLE) {
    if (p.hidden) continue;
    const k = Math.floor(p.x / 2) * 1000 + Math.floor(p.z / 2);
    let a = PGRID.get(k);
    if (!a) PGRID.set(k, (a = []));
    a.push(p);
  }
}
export function neighbours(x, z, out) {
  out.length = 0;
  const cx = Math.floor(x / 2),
    cz = Math.floor(z / 2);
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      const a = PGRID.get((cx + dx) * 1000 + cz + dz);
      if (a) for (const p of a) out.push(p);
    }
  return out;
}
export const _nb = [];
export let bubbleCD = 0;
export function setBubbleCooldown(v) {
  bubbleCD = v;
  return v;
}
const GREETS = lineIds('crowd.greet');

export function moveAgent(p, tx, tz, speed, arriveR = 1.2) {
  const dx = tx - p.x,
    dz = tz - p.z,
    d = Math.hypot(dx, dz) || 1e-6;
  const sp = speed * clamp(d / arriveR, 0.25, 1);
  return [(dx / d) * sp, (dz / d) * sp];
}
export function crowdStep(t) {
  rebuildPeopleGrid();
  processPathQueue(GAME.mode === 'finale' ? 12 : 4);
  const S = SANTA;
  const santaV = Math.hypot(S.vx, S.vz);
  bubbleCD -= clock.dt;
  for (const p of PEOPLE) {
    if (p.hidden) continue;
    p.reactT -= clock.dt;
    if (p.reactT <= 0) p.react = null;
    p.greetCD -= clock.dt;
    let dvx = 0,
      dvz = 0;
    if (p.script) p.script(p, t);
    // --- brains ---
    if (p.receiving) {
      if (p.pose !== 'sit') p.faceTo = [S.x, S.z];
    } else if (p.mode === 'path') {
      if (p.path) {
        const pt = p.path[Math.min(p.pi, p.path.length - 1)];
        const last = p.pi >= p.path.length - 1;
        [dvx, dvz] = moveAgent(p, pt[0], pt[1], p.maxSpeed * (p.hurry || 1), last ? 1.0 : 0.3);
        if (Math.hypot(pt[0] - p.x, pt[1] - p.z) < (last ? 0.45 : 0.9)) {
          if (last) beginAct(p);
          else p.pi++;
        }
        p.stuckT = (p.stuckT || 0) + clock.dt;
        if (p.stuckT > 3) {
          if (Math.hypot(p.x - p.lastX, p.z - p.lastZ) < 0.6) {
            p.path = null;
            p.mode = 'act';
            p.act = { kind: 'idle', dur: rnd(0.5, 2) };
            p.actT = p.act.dur;
          }
          p.stuckT = 0;
          p.lastX = p.x;
          p.lastZ = p.z;
        }
      }
    } else if (p.mode === 'act' && p.act.move) {
      moveStep(p);
    } else if (p.mode === 'act') {
      p.actT -= clock.dt;
      if (p.act.face) p.faceTo = p.act.face;
      if (p.act.clap && times(0.12)) {
        p.react = 'clap';
        p.reactT = 1.6;
      }
      if (p.act.cheer && p.kind === 'kid' && times(0.24)) {
        p.react = 'cheer';
        p.reactT = 1.4;
      }
      if (p.actT <= 0) {
        p.faceTo = null;
        if (p.pose === 'sit' && p.act.seat) startMove(p, 'up');
        else planNext(p);
      }
    } else if (p.mode === 'follow' && p.leader) {
      const L = p.leader;
      const ox = p.offset[0],
        oz = p.offset[1];
      const ch = Math.cos(L.heading),
        sh = Math.sin(L.heading);
      const tx = L.x + ox * ch + oz * sh,
        tz = L.z - ox * sh + oz * ch;
      const d = Math.hypot(tx - p.x, tz - p.z);
      if (d > 0.35)
        [dvx, dvz] = moveAgent(
          p,
          tx,
          tz,
          Math.min(p.maxSpeed * 1.5, Math.max(L.maxSpeed, Math.hypot(L.vx, L.vz)) * 1.15 + d * 0.4),
          0.8,
        );
      if (L.pose === 'sit' || L.mode === 'act') {
        if (d < 0.6) p.faceTo = L.act && L.act.face ? L.act.face : null;
      } else p.faceTo = null;
      if (d > 14) {
        p.x = tx;
        p.z = tz;
      }
      p.lookUp = L.lookUp;
    } else if (p.mode === 'santa') {
      p.santaT -= clock.dt;
      const ang = S.heading + Math.PI + ((p.i % 5) - 2) * 0.35;
      const tx = S.x + Math.sin(ang) * 2.3,
        tz = S.z + Math.cos(ang) * 2.3;
      if (Math.hypot(tx - p.x, tz - p.z) > 0.6)
        [dvx, dvz] = moveAgent(p, tx, tz, Math.max(p.maxSpeed * 1.4, santaV * 1.1), 1);
      p.faceTo = [S.x, S.z];
      if (p.santaT <= 0) {
        p.faceTo = null;
        if (p.leader) p.mode = 'follow';
        else planNext(p);
      }
    } else if (p.mode === 'skate') {
      if (p.pose === 'fall') {
        p.fallT -= clock.dt;
        if (p.fallT <= 0) p.pose = 'skate';
      } else {
        p.skA += (p.skSpeed / p.skR) * clock.dt * p.skDir;
        p.skR = clamp(p.skR + Math.sin(t * 0.3 + p.i) * clock.dt * 0.4, 3.0, 6.4);
        if (times(0.024)) {
          p.pose = 'fall';
          p.fallT = 1.8;
          p.vx = p.vz = 0;
        }
      }
      if (p.pose !== 'fall') {
        const tx = RINK.x + Math.cos(p.skA) * p.skR,
          tz = RINK.z + Math.sin(p.skA) * p.skR;
        dvx = (tx - p.x) * 4;
        dvz = (tz - p.z) * 4;
        const v = Math.hypot(dvx, dvz);
        if (v > 4) {
          dvx *= 4 / v;
          dvz *= 4 / v;
        }
      }
    } else if (p.mode === 'gather') {
      const d = Math.hypot(p.gx - p.x, p.gz - p.z);
      if (d > 0.4) [dvx, dvz] = moveAgent(p, p.gx, p.gz, p.maxSpeed * 1.2, 1);
      p.faceTo = [TREE.x, TREE.z];
    } else if (p.mode === 'idle') {
      if (!p.fixed) planNext(p);
    }
    if (p.mode === 'fixed') {
      dvx = 0;
      dvz = 0;
    }
    const moving = p.mode === 'act' && !!p.act.move; // moveStep() places them
    // --- Santa awareness ---
    const sdx = S.x - p.x,
      sdz = S.z - p.z,
      sd = Math.hypot(sdx, sdz);
    if (sd < 2.0 && !moving && p.mode !== 'skate' && p.pose !== 'sit' && !p.fixed && !p.receiving) {
      const k = ((2.0 - sd) / 2.0) * 2.6;
      dvx -= (sdx / (sd || 1)) * k;
      dvz -= (sdz / (sd || 1)) * k;
    }
    if (sd < 9) {
      const ang = wrapAngle(Math.atan2(sdx, sdz) - p.heading);
      p.lookYaw = Math.abs(ang) < 2.0 ? clamp(ang, -1.15, 1.15) : null;
      if (sd < 6 && p.greetCD < 0 && !p.receiving && GAME.mode === 'play') {
        p.greetCD = rnd(14, 30);
        if (rng() < 0.45) {
          p.react = p.kind === 'kid' ? 'cheer' : 'wave';
          p.reactT = 1.8;
          if (bubbleCD < 0 && rng() < 0.4 && !p.named) {
            say(p, null, pick(GREETS), 2.6);
            bubbleCD = 5;
          }
        }
      }
    } else p.lookYaw = null;
    // --- separation ---
    if (p.mode !== 'skate' && p.pose !== 'sit' && p.mode !== 'fixed' && !p.receiving && !moving) {
      const nb = neighbours(p.x, p.z, _nb);
      for (const q of nb) {
        if (q === p || q.pose === 'sit') continue;
        const dx = p.x - q.x,
          dz = p.z - q.z,
          d2 = dx * dx + dz * dz;
        const R = 0.36 * (p.scale + q.scale);
        if (d2 < R * R && d2 > 1e-6) {
          const d = Math.sqrt(d2),
            k = ((R - d) / R) * 1.8;
          dvx += (dx / d) * k;
          dvz += (dz / d) * k;
        }
      }
    }
    // --- integrate ---
    const acc = p.mode === 'skate' ? 3 : 7;
    if (p.pose === 'sit' || p.pose === 'fall' || p.pose === 'kneel') {
      dvx = 0;
      dvz = 0;
    }
    if (!moving) {
      p.vx = damp(p.vx, dvx, acc, clock.dt);
      p.vz = damp(p.vz, dvz, acc, clock.dt);
    }
    if (p.pose !== 'sit' && !moving) {
      p.x += p.vx * clock.dt;
      p.z += p.vz * clock.dt;
      if (p.mode === 'skate') {
        const dx = p.x - RINK.x,
          dz = p.z - RINK.z,
          d = Math.hypot(dx, dz);
        if (d > 7.0) {
          p.x = RINK.x + (dx / d) * 7.0;
          p.z = RINK.z + (dz / d) * 7.0;
        }
        if (d < 1.8) {
          p.x = RINK.x + (dx / d) * 1.8;
          p.z = RINK.z + (dz / d) * 1.8;
        }
      } else if (p.mode !== 'fixed') resolveAgent(p, 0.28 * p.scale, 'crowd');
      p.y = groundY(p.x, p.z);
    }
    const sp = Math.hypot(p.vx, p.vz);
    if (!moving && sp > 0.25 && p.pose !== 'fall')
      p.heading = dampAngle(p.heading, Math.atan2(p.vx, p.vz), p.mode === 'skate' ? 6 : 8, clock.dt);
    else if (!moving && p.faceTo)
      p.heading = dampAngle(p.heading, Math.atan2(p.faceTo[0] - p.x, p.faceTo[1] - p.z), 4, clock.dt);
    animatePerson(p, t);
    writePerson(p);
  }
  PRIG.flush();
}

const _santaFace = { x: 0, y: 0, z: 0 };
export function dogStep(t) {
  Object.assign(_santaFace, { x: SANTA.x, y: SANTA.y + 1.6, z: SANTA.z });
  for (const d of DOGS) {
    let tx = d.x,
      tz = d.z,
      spd = 0;
    if (d.owner && !d.owner.hidden) {
      const L = d.owner;
      const ch = Math.cos(L.heading),
        sh = Math.sin(L.heading);
      const ox = d.offset.x,
        oz = d.offset.z;
      tx = L.x + ox * ch + oz * sh;
      tz = L.z - ox * sh + oz * ch;
      const dd = Math.hypot(tx - d.x, tz - d.z);
      spd = dd > 0.5 ? Math.min(3.5, 0.6 + dd * 1.2) : 0;
      if (dd > 16) {
        d.x = tx;
        d.z = tz;
      }
    } else if (!d.held) {
      d.wander -= clock.dt;
      if (d.wander <= 0 || !d.target) {
        d.wander = rnd(3, 8);
        d.target = [d.home[0] + rnd(-2.5, 2.5), d.home[1] + rnd(-1.5, 1.5)];
      }
      tx = d.target[0];
      tz = d.target[1];
      spd = Math.hypot(tx - d.x, tz - d.z) > 0.4 ? 1.1 : 0;
    }
    const sd = Math.hypot(SANTA.x - d.x, SANTA.z - d.z);
    d.happy = sd < 4;
    if (d.held) {
      // he comes to Santa if there is still a gap
      [tx, tz] = [SANTA.x, SANTA.z];
      spd = sd > 1.3 ? 1.2 : 0;
    }
    d.lookAt = d.held || (sd < 3.5 ? _santaFace : null);
    const dx = tx - d.x,
      dz = tz - d.z,
      dd = Math.hypot(dx, dz) || 1;
    d.vx = damp(d.vx, (dx / dd) * spd, 6, clock.dt);
    d.vz = damp(d.vz, (dz / dd) * spd, 6, clock.dt);
    d.x += d.vx * clock.dt;
    d.z += d.vz * clock.dt;
    resolveAgent(d, 0.25, 'crowd');
    d.y = groundY(d.x, d.z);
    if (Math.hypot(d.vx, d.vz) > 0.15) d.heading = dampAngle(d.heading, Math.atan2(d.vx, d.vz), 8, clock.dt);
    else if (d.happy) d.heading = dampAngle(d.heading, Math.atan2(SANTA.x - d.x, SANTA.z - d.z), 3, clock.dt);
    writeDog(d, t);
  }
  DRIG.flush();
}
