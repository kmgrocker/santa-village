// Population
import { TAU, rnd, rndi, rng } from '../core/helpers.js';
import { Q } from '../core/quality.js';
import { BENCHES, RINK, STALLS, trs } from '../world/layout.js';
import { PEOPLE, PRIG, makePerson, writePerson } from '../characters/townsfolk.js';
import { DOGS, makeDog } from '../characters/dogs.js';
import { SANTA } from '../characters/santa.js';
import { makeProp } from '../characters/giftModels.js';
import { randomNodeIn, walkable } from '../sim/navigation.js';
import { NAMED, NIGHT } from './state.js';

export function spawnPopulation() {
  const N = Q.crowd;
  const total = () => PEOPLE.length;
  // vendors
  for (const s of STALLS) {
    if (s.kind.sign === 'Roast Chestnuts' || (s.kind.sign === 'Gingerbread' && s.x < 0)) continue;
    const v = makePerson({ x: s.vendor.x, z: s.vendor.z, heading: s.rot, archetype: 'vendor' });
    v.mode = 'fixed';
    v.fixed = true;
    v.pose = 'vendor';
    v.faceTo = [s.customer.x, s.customer.z];
  }
  // the named cast
  for (const d of NIGHT.cast) {
    if (d.dog) {
      const dog = makeDog({ x: d.at[0], z: d.at[1], color: '#c8a070', scale: 0.9, collar: false, flop: true });
      dog.home = d.at.slice();
      dog.name = 'Pip';
      NAMED[d.key] = { ...d, dog, ref: dog };
      continue;
    }
    let x,
      z,
      heading = 0;
    if (d.bench !== undefined) {
      const seat = BENCHES[d.bench].seats[0];
      x = seat.x;
      z = seat.z;
      heading = seat.rot;
      seat.occ = 'otto';
    } else if (d.skate) {
      x = RINK.x + 5;
      z = RINK.z;
    } else {
      x = d.at[0];
      z = d.at[1];
    }
    const p = makePerson({
      ...d,
      x,
      z,
      heading,
      kind: d.kind || 'adult',
      named: d.key,
      archetype: 'named',
      hat: d.hat,
      longHair: d.longHair ?? false,
      cane: d.cane ?? false,
      prop: d.prop,
    });
    NAMED[d.key] = { ...d, person: p, ref: p };
    if (d.route) {
      p.route = d.route;
      p.mode = 'idle';
      if (d.maxSpeed) p.maxSpeed = d.maxSpeed;
    } else if (d.skate) {
      p.mode = 'skate';
      p.pose = 'skate';
      p.skA = d.key === 'sam' ? -0.3 : 0;
      p.skR = 5;
      p.skDir = 1;
      p.skSpeed = 2.2;
    } else if (d.bench !== undefined) {
      p.mode = 'fixed';
      p.fixed = true;
      p.pose = 'sit';
    } else {
      p.mode = 'fixed';
      p.fixed = true;
      p.pose = d.pose || 'idle';
      p.faceTo = d.face || null;
      if (d.face) p.heading = Math.atan2(d.face[0] - x, d.face[1] - z);
      p.lookUp = !!d.up;
    }
    if (d.prop) {
      p.propMesh = makeProp(d.prop);
      p.propOffset = d.prop === 'violin' ? trs(0.1, 1.36, 0.16, 0.5, 0.25, 0.9, 1) : trs(0, -0.45, 0.05, 0.9, 0, 0, 1);
    }
  }
  // the rest of the Holly Four
  const carolC = ['#2a4a3a', '#5a2a4a', '#3a3a5a'];
  [
    [-16.4, 7.6],
    [-16.1, 8.9],
    [-15.5, 5.0],
  ].forEach(([x, z], k) => {
    const p = makePerson({ x, z, coat: carolC[k], hat: 1, knit: '#e8e2d4', bobble: '#b3152c' });
    p.mode = 'fixed';
    p.fixed = true;
    p.pose = 'sing';
    p.faceTo = [-6, 6.8];
    p.heading = Math.PI / 2;
    p.caroller = true;
  });
  NAMED.wren.person.caroller = true;
  // skaters
  for (let k = 0; k < 8; k++) {
    const p = makePerson({ x: RINK.x, z: RINK.z + 4, kind: rng() < 0.35 ? 'kid' : 'adult' });
    p.mode = 'skate';
    p.pose = 'skate';
    p.skA = rnd(0, TAU);
    p.skR = rnd(3.2, 6.4);
    p.skDir = rng() < 0.85 ? 1 : -1;
    p.skSpeed = rnd(1.6, 2.8);
    p.x = RINK.x + Math.cos(p.skA) * p.skR;
    p.z = RINK.z + Math.sin(p.skA) * p.skR;
  }
  // families, couples, elders, kid gangs, commuters, strollers
  const spot = () => {
    for (let k = 0; k < 40; k++) {
      const n = randomNodeIn(null);
      const x = n.x + rnd(-1, 1),
        z = n.z + rnd(-1, 1);
      if (walkable(x, z, 0.4) && Math.hypot(x - SANTA.x, z - SANTA.z) > 6) return [x, z];
    }
    return [0, 12];
  };
  const leaderOf = (arch, kind = 'adult') => {
    const [x, z] = spot();
    const p = makePerson({ x, z, archetype: arch, kind });
    if (!p) return null;
    p.mode = 'idle';
    p.actT = rnd(0, 3);
    return p;
  };
  const follower = (L, ox, oz, kind = 'adult') => {
    const p = makePerson({ x: L.x + ox, z: L.z + oz, kind, archetype: 'follower' });
    if (!p) return null;
    p.mode = 'follow';
    p.leader = L;
    p.offset = [ox, oz];
    return p;
  };
  let fam = 0;
  while (total() < N) {
    const r = rng();
    if (r < 0.3) {
      const L = leaderOf('family');
      if (!L) break;
      fam++;
      if (rng() < 0.6) follower(L, 0.7, 0);
      const nk = rndi(1, 2);
      for (let k = 0; k < nk; k++) follower(L, k ? -0.65 : 0.35, -0.8 + (k ? 0.1 : 0), 'kid');
      if (DOGS.length < 6 && rng() < 0.35) {
        const d = makeDog({ x: L.x, z: L.z - 1, owner: L });
      }
    } else if (r < 0.48) {
      const L = leaderOf('couple');
      if (!L) break;
      follower(L, 0.62, 0.05);
    } else if (r < 0.6) leaderOf('elder', 'elder');
    else if (r < 0.68) {
      const L = leaderOf('kids', 'kid');
      if (!L) break;
      follower(L, 0.7, -0.3, 'kid');
      if (rng() < 0.5) follower(L, -0.6, -0.5, 'kid');
    } else if (r < 0.76) leaderOf('commuter');
    else leaderOf('stroll');
  }
  for (const p of PEOPLE) {
    if (p.mode === 'idle' && !p.route) {
      p.act = { kind: 'idle', dur: rnd(0, 4) };
      p.mode = 'act';
      p.actT = rnd(0, 4);
    }
    writePerson(p);
  }
  PRIG.flush();
}
