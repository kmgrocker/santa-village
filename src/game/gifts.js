// Gifts
import { C, TAU, mulberry32, pick, rnd, shuffle } from '../core/helpers.js';
import { PADDOCK } from '../world/layout.js';
import { KNITS, OWNER_COATS, PEOPLE, setPersonColors } from '../characters/townsfolk.js';
import { DEER } from '../characters/reindeer.js';
import { GIFTV } from '../characters/giftModels.js';
import { ZONES, groundY, randomSpotIn, walkable } from '../sim/navigation.js';
import { GAME, GIFTS, IMPLIST, NAMED, NIGHT } from './state.js';
import { releaseSeat } from '../sim/crowd.js';
import { spawnImp } from './imps.js';

export function setupGifts(variant) {
  GIFTS.length = 0;
  const V = NIGHT.variants[variant];
  const R = mulberry32(V.seed);
  const storyKeys = V.story;
  const crowdN = V.gifts - storyKeys.length;
  for (const k of storyKeys) {
    const n = NAMED[k];
    GIFTS.push({
      id: 'g-' + k,
      item: n.item,
      wrap: n.wrap,
      ribbon: '#f2d27a',
      ownerKey: k,
      owner: n.ref,
      label: n.short,
      tag: n.tag,
    });
  }
  // crowd owners: distinct bright coats, each keeps to one part of town
  const zoneKeys = ['market', 'lane', 'tree', 'rink', 'canal', 'north', 'south', 'market', 'tree', 'lane', 'canal'];
  const candidates = PEOPLE.filter(
    (p) =>
      (p.archetype === 'stroll' || p.archetype === 'couple' || p.archetype === 'commuter') &&
      p.kind === 'adult' &&
      !p.named,
  );
  shuffle(candidates, R);
  for (let i = 0; i < crowdN && i < candidates.length; i++) {
    const p = candidates[i];
    const [cname, chex] = OWNER_COATS[i];
    const [khex, kname] = KNITS[[0, 1, 2, 3, 4, 8, 6, 7, 5, 1, 0][i]];
    p.hat = 1;
    p.archetype = 'owner';
    p.zone = zoneKeys[i];
    p.commuterSpeed = null;
    p.maxSpeed = Math.min(p.maxSpeed, 1.2);
    setPersonColors(p, {
      coat: chex,
      knit: khex,
      bobble: khex,
      scarf: p.colors.scarf,
      legs: p.colors.legs,
      skin: p.colors.skin,
      hairC: p.colors.hair,
      mitten: p.colors.mitten,
      boot: p.colors.boot,
    });
    const z = ZONES[p.zone];
    const [x, zz] = randomSpotIn(z);
    p.x = x;
    p.z = zz;
    releaseSeat(p);
    p.pose = 'idle';
    p.mode = 'act';
    p.act = { kind: 'idle', dur: rnd(0, 3) };
    p.actT = 1;
    const desc = `someone in a ${cname} coat and ${kname} bobble hat`;
    GIFTS.push({
      id: 'c-' + i,
      item: NIGHT.crowdItems[i],
      wrap: pick(['#b3152c', '#1f6b43', '#2a4f9a', '#c9a24a', '#7a2f7a', '#e8e2d4']),
      ribbon: pick(['#f2d27a', '#ffffff', '#d02030']),
      ownerKey: null,
      owner: p,
      label: `the one in the ${cname} coat`,
      tag: `${desc[0].toUpperCase() + desc.slice(1)}, near ${z.name}`,
      crowd: true,
    });
  }
  shuffle(GIFTS, R);
  const nImp = V.imps;
  const spots = shuffle(NIGHT.giftSpots.slice(), R);
  GIFTS.forEach((g, i) => {
    g.i = i;
    g.state = i < nImp ? 'imp' : 'ground';
    g.bob = R() * TAU;
    g.revealed = false;
    g.scale = 0.36 + R() * 0.18;
    g.tall = 0.8 + R() * 0.5;
    if (g.state === 'ground') {
      const [sx, sz] = spots[(i - nImp) % spots.length];
      const p = nearestWalkable(sx, sz);
      g.x = p[0];
      g.z = p[1];
      g.y = groundY(g.x, g.z);
    }
    GIFTV.box.setColorAt(i, C(g.wrap));
    GIFTV.rib.setColorAt(i, C(g.ribbon));
  });
  GIFTV.box.instanceColor.needsUpdate = true;
  GIFTV.rib.instanceColor.needsUpdate = true;
  // imps
  IMPLIST.forEach((imp) => {
    imp.g.visible = false;
    imp.gift = null;
  });
  let k = 0;
  for (const g of GIFTS)
    if (g.state === 'imp') {
      const imp = IMPLIST[k++];
      spawnImp(imp);
      imp.gift = g;
      g.imp = imp;
    }
  if (IMPLIST[k]) spawnImp(IMPLIST[k]);
  GAME.totalGifts = GIFTS.length;
  GAME.totalDeer = V.deer.length;
  // reindeer for this night
  DEER.forEach((d) => {
    d.inPlay = V.deer.includes(d.name);
    const s = d.inPlay ? NIGHT.deerSpots[d.name] : PADDOCK[d.i];
    d.x = s[0];
    d.z = s[1];
    d.home = !d.inPlay;
    d.mode = d.inPlay ? 'lost' : 'home';
    d.heading = rnd(0, TAU);
    if (d.home) {
      d.spot = PADDOCK[d.i];
    }
  });
}
export function nearestWalkable(x, z) {
  if (walkable(x, z, 0.5)) return [x, z];
  for (let r = 0.5; r < 6; r += 0.5)
    for (let a = 0; a < TAU; a += 0.5) {
      const px = x + Math.cos(a) * r,
        pz = z + Math.sin(a) * r;
      if (walkable(px, pz, 0.5)) return [px, pz];
    }
  return [x, z];
}
