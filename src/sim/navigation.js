// Navigation: obstacle hash, walk test, nav grid + A*
import { clamp, lerp, rnd, rng, smoothstep } from '../core/helpers.js';
import { BRIDGE, OBS, RINK, STAIRS, TREE, WALK } from '../world/layout.js';

const OGRID = new Map();
const OCELL = 6;
export function buildObstacleGrid() {
  OBS.forEach((o, idx) => {
    const x0 = o.t === 0 ? o.x0 : o.x - o.r,
      x1 = o.t === 0 ? o.x1 : o.x + o.r,
      z0 = o.t === 0 ? o.z0 : o.z - o.r,
      z1 = o.t === 0 ? o.z1 : o.z + o.r;
    for (let gx = Math.floor((x0 - 1) / OCELL); gx <= Math.floor((x1 + 1) / OCELL); gx++)
      for (let gz = Math.floor((z0 - 1) / OCELL); gz <= Math.floor((z1 + 1) / OCELL); gz++) {
        const k = gx * 1000 + gz;
        let a = OGRID.get(k);
        if (!a) OGRID.set(k, (a = []));
        a.push(o);
      }
  });
}
const EMPTY = [];
export const nearObs = (x, z) => OGRID.get(Math.floor(x / OCELL) * 1000 + Math.floor(z / OCELL)) || EMPTY;
export function inWalk(x, z, r = 0) {
  for (const w of WALK) if (x > w.x0 + r && x < w.x1 - r && z > w.z0 + r && z < w.z1 - r) return true;
  return false;
}
function skipObs(o, who) {
  if (o.paddock) return who === 'deer';
  if (o.rink) return who === 'santa' || who === 'skater' || who === 'deer' || who === 'imp' || who === 'ball';
  if (o.fountain) return who !== 'santa' && who !== 'skater' && who !== 'ball';
  if (o.stairs || o.bench) return who === 'santa';
  if (o.santa) return who !== 'santa';
  if (o.thin && who === 'nav') return true;
  return false;
}
// Santa in mid-jump, or already standing on something low
const CLEAR = 0.12;
// a seat is reserved before its walker arrives, which should not block it yet
const taken = (s) => s.occ && (s.occ.pose ?? 'sit') === 'sit';
const cleared = (o, y) => y >= (o.top ?? o.over ?? Infinity) - CLEAR && !o.seats?.some(taken);
function blockedAt(x, z, r, who) {
  for (const o of nearObs(x, z)) {
    if (skipObs(o, who)) continue;
    if (o.t === 0) {
      if (x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return true;
    } else {
      const dx = x - o.x,
        dz = z - o.z,
        R = o.r + r;
      if (dx * dx + dz * dz < R * R) return true;
    }
  }
  return false;
}
export const walkable = (x, z, r = 0.4, who = 'crowd') => inWalk(x, z, r) && !blockedAt(x, z, r, who);
export function resolveAgent(e, r, who) {
  for (let pass = 0; pass < 2; pass++)
    for (const o of nearObs(e.x, e.z)) {
      if (skipObs(o, who) || (who === 'santa' && cleared(o, e.y))) continue;
      if (o.t === 0) {
        const cx = clamp(e.x, o.x0, o.x1),
          cz = clamp(e.z, o.z0, o.z1);
        const dx = e.x - cx,
          dz = e.z - cz,
          d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            e.x = cx + (dx / d) * r;
            e.z = cz + (dz / d) * r;
          } else {
            const l = e.x - o.x0,
              rr = o.x1 - e.x,
              t = e.z - o.z0,
              b = o.z1 - e.z,
              m = Math.min(l, rr, t, b);
            if (m === l) e.x = o.x0 - r;
            else if (m === rr) e.x = o.x1 + r;
            else if (m === t) e.z = o.z0 - r;
            else e.z = o.z1 + r;
          }
        }
      } else {
        const dx = e.x - o.x,
          dz = e.z - o.z,
          d = Math.hypot(dx, dz),
          // standing on the seat he may lean against the back of the bench
          R = o.r + (o.over && e.y > 0.3 ? r * 0.55 : r);
        if (d < R) {
          if (d > 1e-6) {
            e.x = o.x + (dx / d) * R;
            e.z = o.z + (dz / d) * R;
          } else e.x = o.x + R;
        }
      }
    }
  if (!inWalk(e.x, e.z, r)) {
    let best = null,
      bd = Infinity;
    for (const w of WALK) {
      const px = clamp(e.x, w.x0 + r + 0.01, w.x1 - r - 0.01),
        pz = clamp(e.z, w.z0 + r + 0.01, w.z1 - r - 0.01);
      const d = (px - e.x) ** 2 + (pz - e.z) ** 2;
      if (d < bd) {
        bd = d;
        best = [px, pz];
      }
    }
    e.x = best[0];
    e.z = best[1];
  }
}
function stairsY(x, z) {
  for (const s of STAIRS) {
    if (z > s.treads[0][1] + 0.2 || z < s.zb || Math.abs(x - s.x) > s.treads[0][0] / 2 + 0.2) continue;
    let y = 0;
    for (const [w, zf] of s.treads) y += s.rise * smoothstep(-0.2, 0, Math.min(zf - z, w / 2 - Math.abs(x - s.x)));
    return y;
  }
  return 0;
}
// d: distance from the middle of the bridge. Feet rise just before each step, so they never sink into it
function bridgeY(d) {
  const B = BRIDGE;
  return (
    B.deck * smoothstep(-0.3, 0, B.half - d) +
    (B.wallTop - B.deck) * smoothstep(-0.3, 0, B.wallHalf - Math.abs(d - B.wallAt))
  );
}
// what holds Santa up at height y: the ground, or a bench or basin he has jumped onto
export function floorY(x, z, y) {
  let f = groundY(x, z);
  for (const o of nearObs(x, z)) {
    if (o.top === undefined || o.top <= f || !cleared(o, y)) continue;
    const on = o.t === 0 ? x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 : Math.hypot(x - o.x, z - o.z) < o.r;
    if (on) f = o.top;
  }
  return f;
}
export function groundY(x, z) {
  if (Math.abs(x) < 3.25 && Math.abs(z - BRIDGE.z) < BRIDGE.half + 0.3) return bridgeY(Math.abs(z - BRIDGE.z));
  if (Math.hypot(x - RINK.x, z - RINK.z) < RINK.r) return 0.06;
  return stairsY(x, z);
}
export function segClear(ax, az, bx, bz, r = 0.4, who = 'nav') {
  const L = Math.hypot(bx - ax, bz - az);
  const n = Math.max(1, Math.ceil(L / 0.5));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const x = lerp(ax, bx, t),
      z = lerp(az, bz, t);
    if (!inWalk(x, z, r * 0.6) || blockedAt(x, z, r, who)) return false;
  }
  return true;
}

export const NAV = { nodes: [], step: 2.4, map: new Map(), x0: -45, z0: -33.4 };
export function buildNav() {
  const S = NAV.step;
  for (let ix = 0; NAV.x0 + ix * S < 51.5; ix++)
    for (let iz = 0; NAV.z0 + iz * S < 53.8; iz++) {
      const x = NAV.x0 + ix * S,
        z = NAV.z0 + iz * S;
      if (walkable(x, z, 0.7, 'nav')) {
        const id = NAV.nodes.length;
        NAV.nodes.push({ id, x, z, ix, iz, nb: [] });
        NAV.map.set(ix * 1000 + iz, id);
      }
    }
  for (const n of NAV.nodes)
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const j = NAV.map.get((n.ix + dx) * 1000 + n.iz + dz);
        if (j === undefined || j < n.id) continue;
        const m = NAV.nodes[j];
        if (segClear(n.x, n.z, m.x, m.z, 0.45, 'nav')) {
          const c = Math.hypot(n.x - m.x, n.z - m.z);
          n.nb.push([j, c]);
          m.nb.push([n.id, c]);
        }
      }
  // bridge link: make sure the two banks connect through the bridge
}
export function nearestNode(x, z) {
  const S = NAV.step;
  const ix = Math.round((x - NAV.x0) / S),
    iz = Math.round((z - NAV.z0) / S);
  let best = -1,
    bd = Infinity;
  for (let r = 0; r <= 4 && best < 0; r++)
    for (let dx = -r; dx <= r; dx++)
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const id = NAV.map.get((ix + dx) * 1000 + iz + dz);
        if (id === undefined) continue;
        const n = NAV.nodes[id];
        if (!n.nb.length) continue;
        const d = (n.x - x) ** 2 + (n.z - z) ** 2;
        if (d < bd && (r > 2 || segClear(x, z, n.x, n.z, 0.3, 'nav'))) {
          bd = d;
          best = id;
        }
      }
  return best;
}
function astar(a, b) {
  if (a < 0 || b < 0) return null;
  if (a === b) return [a];
  const N = NAV.nodes,
    g = new Map([[a, 0]]),
    came = new Map(),
    open = [[0, a]],
    closed = new Set();
  const goal = N[b];
  const push = (f, id) => {
    open.push([f, id]);
    let i = open.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (open[p][0] <= open[i][0]) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = open[0],
      last = open.pop();
    if (open.length) {
      open[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1,
          r = l + 1;
        let m = i;
        if (l < open.length && open[l][0] < open[m][0]) m = l;
        if (r < open.length && open[r][0] < open[m][0]) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };
  let guard = 0;
  while (open.length && guard++ < 4000) {
    const [, cur] = pop();
    if (cur === b) {
      const out = [b];
      let c = b;
      while (came.has(c)) {
        c = came.get(c);
        out.push(c);
      }
      return out.reverse();
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const gc = g.get(cur);
    for (const [nb, c] of N[cur].nb) {
      const ng = gc + c;
      if (ng < (g.get(nb) ?? Infinity)) {
        g.set(nb, ng);
        came.set(nb, cur);
        push(ng + Math.hypot(N[nb].x - goal.x, N[nb].z - goal.z), nb);
      }
    }
  }
  return null;
}
export function findPath(x, z, tx, tz, r = 0.42) {
  if (segClear(x, z, tx, tz, r, 'nav') && Math.hypot(tx - x, tz - z) < 26) return [[tx, tz]];
  const ids = astar(nearestNode(x, z), nearestNode(tx, tz));
  if (!ids) return null;
  const pts = ids.map((id) => [NAV.nodes[id].x, NAV.nodes[id].z]);
  pts.push([tx, tz]);
  const out = [];
  let cx = x,
    cz = z,
    i = 0;
  while (i < pts.length) {
    let j = Math.min(pts.length - 1, i + 8);
    while (j > i && !segClear(cx, cz, pts[j][0], pts[j][1], r, 'nav')) j--;
    out.push(pts[j]);
    cx = pts[j][0];
    cz = pts[j][1];
    i = j + 1;
  }
  return out;
}
export function randomNodeIn(rect, tries = 30) {
  for (let k = 0; k < tries; k++) {
    const n = NAV.nodes[Math.floor(rng() * NAV.nodes.length)];
    if (!rect || (n.x > rect.x0 && n.x < rect.x1 && n.z > rect.z0 && n.z < rect.z1)) if (n.nb.length) return n;
  }
  return NAV.nodes[Math.floor(rng() * NAV.nodes.length)];
}
export function randomSpotIn(rect, r = 0.5) {
  for (let k = 0; k < 40; k++) {
    const x = rnd(rect.x0, rect.x1),
      z = rnd(rect.z0, rect.z1);
    if (walkable(x, z, r)) return [x, z];
  }
  const n = randomNodeIn(rect);
  return [n.x, n.z];
}

export const ZONES = {
  market: { name: 'Market Row', x0: 34.5, z0: -24, x1: 50.5, z1: 30 },
  lane: { name: 'Bakehouse Lane', x0: -45, z0: -28, x1: -33, z1: 34 },
  tree: { name: 'the Great Fir', x0: -19, z0: -19, x1: 19, z1: 11 },
  rink: { name: 'the rink', x0: -12, z0: 9, x1: 12, z1: 31 },
  canal: { name: 'the canal walk', x0: -44, z0: 31.5, x1: 50, z1: 37.4 },
  north: { name: 'the Clock Tower Steps', x0: -16, z0: -33.5, x1: 16, z1: -25 },
  south: { name: 'the south bank', x0: -44, z0: 48.4, x1: 50, z1: 53.6 },
  square: { name: 'the square', x0: -30, z0: -24, x1: 30, z1: 30 },
};
export function zoneName(x, z) {
  if (z > 48) return 'the south bank';
  if (z > 37.5 && Math.abs(x) < 4) return 'Lantern Bridge';
  if (z > 31) return 'the canal walk';
  if (x > 33) return 'Market Row';
  if (x < -32) return 'Bakehouse Lane';
  if (z < -24) return x < -12 ? 'Chapel Hill' : x > 12 ? 'Post Office Corner' : 'the Clock Tower Steps';
  if (Math.hypot(x - RINK.x, z - RINK.z) < 11) return 'the rink';
  if (Math.hypot(x - TREE.x, z - TREE.z) < 16) return 'the Great Fir';
  return 'the square';
}
