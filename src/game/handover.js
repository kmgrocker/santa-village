// Handing over a gift, start to finish: Santa steps up, takes the parcel out of the sack, holds it
// out; the other person reaches for it, both have hold of it for a moment, then it is theirs.
// The parcel leads and the hands follow it (src/characters/reach.js), so they always touch it.
import * as THREE from 'three';
import { C, V3, clamp, clock, damp, lerp, rng, smoothstep, wrapAngle } from '../core/helpers.js';
import { PEOPLE } from '../characters/townsfolk.js';
import { DOG_COLLAR, DRIG, dogPoint } from '../characters/dogs.js';
import { SANTA } from '../characters/santa.js';
import { groundY, nearObs, segClear, walkable } from '../sim/navigation.js';
import { fxBurst } from './particles.js';
import { GAME } from './state.js';

// seconds after Santa has stepped up
const GRAB = 0.5, // the parcel comes out of the sack
  FRONT = 1.2, // it is in both his hands
  OFFER = 1.75, // held out, the other person has hands on it too
  RELEASE = 2.25, // Santa lets go
  HUG = 2.8, // drawn in to the chest
  END = 4.9;
const WALK_MAX = 1.6;

export const HANDOVER = { on: null, view: { k: 0, x: 0, y: 0, z: 0, yaw: 0, d: 3.5 } };
export const handoverLocked = () => !!HANDOVER.on && (HANDOVER.on.walking || HANDOVER.on.t < HUG + 0.15);

const ramp = (a, b, t) => smoothstep(a, b, t);
const _a = V3(),
  _b = V3(),
  _c = V3(),
  _mine = V3();

// how big each parcel is in the hand; small treasures come in small boxes
const SMALL = { ingrid: 0.19, bram: 0.17, sam: 0.13, jun: 0.2, otto: 0.22, wren: 0.2, hilde: 0.2, pip: 0.2 };
function parcel(g, person) {
  const w = SMALL[g.ownerKey] ?? (person?.kind === 'kid' ? 0.24 : 0.27);
  return { w, h: w * clamp(g.tall, 0.8, 1.15), p: V3(), yaw: 0, tilt: 0, k: 1 };
}
const isDog = (o) => o.collar !== undefined;
const oneHanded = (p) => !!p.prop || p.cane;

// ---- where to stand ----
function pickSpot(o, dog) {
  const S = SANTA,
    s = o.scale;
  const seated = o.pose === 'sit',
    served = o.pose === 'vendor';
  const near = dog ? 1.2 : seated ? 1.33 : 0.85 + 0.47 * s;
  let from = Math.atan2(S.x - o.x, S.z - o.z);
  if (seated) from = o.heading;
  else if (served && o.faceTo) from = Math.atan2(o.faceTo[0] - o.x, o.faceTo[1] - o.z);
  // first choice: this side, straight ahead; then any side he can walk to; then anywhere there is room
  const front = seated || served;
  for (const [turns, direct] of front
    ? [[0.4, false]]
    : [
        [1.1, true],
        [Math.PI, true],
        [Math.PI, false],
      ])
    for (let d = near; d < 2.2; d += 0.1)
      for (let off = 0; off <= turns; off += 0.35)
        for (const a of off ? [from + off, from - off] : [from]) {
          const x = o.x + Math.sin(a) * d,
            z = o.z + Math.cos(a) * d;
          if (Math.abs(groundY(x, z) - groundY(o.x, o.z)) > 0.1) continue; // not from up on the stairs
          if (walkable(x, z, 0.43, 'santa') && (!direct || segClear(S.x, S.z, x, z, 0.4, 'santa')))
            return { x, z, near };
        }
  return { x: S.x, z: S.z, near };
}
// lamp posts, trees and the like that stand on the line from the camera, or where it would be
function postsInTheWay(x, z, yaw) {
  const sx = Math.sin(yaw),
    sz = Math.cos(yaw),
    seen = new Set();
  for (let d = 0; d <= 4; d += 1)
    for (const o of nearObs(x + sx * d, z + sz * d)) {
      if (o.t !== 1 || o.h < 1.5) continue;
      const dx = o.x - x,
        dz = o.z - z,
        along = dx * sx + dz * sz;
      if (along > -0.2 && along < 4.1 && Math.abs(dx * sz - dz * sx) < o.r + 0.3) seen.add(o);
    }
  return seen.size;
}
// look at the two of them from the side that is clear and closest to where the camera already is
function pickView(h, camYaw, clear) {
  const o = h.o,
    axis = Math.atan2(o.x - h.spot.x, o.z - h.spot.z),
    // a stall has walls on both sides, so there the camera looks past Santa's shoulder instead
    served = o.pose === 'vendor',
    x = served ? h.spot.x : (o.x + h.spot.x) / 2,
    z = served ? h.spot.z : (o.z + h.spot.z) / 2;
  let best = null;
  for (const off of served
    ? [2.2, -2.2, 1.9, -1.9]
    : h.kneel
      ? [1.35, -1.35, 1.1, -1.1, 1.55, -1.55]
      : [1.35, -1.35, 1.75, -1.75, 1.0, -1.0]) {
    const yaw = axis + off;
    let cost = Math.abs(wrapAngle(yaw - camYaw)) * 0.35 + Math.abs(Math.abs(off) - 1.45) * 0.6;
    cost += (1 - clear(x, z, yaw)) * 4 + postsInTheWay(x, z, yaw) * 1.6;
    for (const p of PEOPLE) {
      if (p === o || p.hidden) continue;
      const dx = p.x - x,
        dz = p.z - z,
        along = dx * Math.sin(yaw) + dz * Math.cos(yaw),
        across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
      if (along > 0.3 && along < 4.4 && across < 0.9) cost += 1.2;
    }
    if (!best || cost < best.cost) best = { yaw, cost };
  }
  Object.assign(HANDOVER.view, { yaw: best.yaw, x, z, y: o.y + (h.kneel ? 0.8 : 1.15), d: h.kneel ? 2.9 : 3.5 });
}

// ---- start ----
// on.taken: the gift has changed hands. on.thanks: time to say something. on.done: Santa is free again.
export function startHandover(g, on, camYaw, clear) {
  finishHandover();
  const o = g.owner,
    dog = isDog(o),
    kneel = dog || o.kind === 'kid' || o.pose === 'sit';
  const h = { g, o, dog, kneel, on, t: 0, walking: true, walkT: 0, spot: pickSpot(o, dog), box: parcel(g, o) };
  h.box.k = 0;
  g.hold = h.box;
  if (dog) ((o.held = _mine), (o.vx = o.vz = 0));
  else {
    o.receiving = { lean: 0, nod: 0, joy: 0, hop: 0 };
    h.was = { faceTo: o.faceTo, heading: o.heading, pose: o.pose };
    if (o.pose === 'skate' || o.pose === 'fall') ((o.pose = 'idle'), (o.vx = o.vz = 0));
    o.react = null;
    o.carry = null;
    o.grip = (m) => ownerGrip(h, m);
    if (o.prop === 'violin')
      o.propDown = new THREE.Matrix4().makeRotationZ(0.06).setPosition(-0.31, 0.5 * o.scale, 0.04);
  }
  HANDOVER.on = h;
  SANTA.lookAt = o;
  pickView(h, camYaw, clear);
}
// Santa's own walk to the spot, asked for by movement.js: [vx, vz, heading] or null
export function handoverWalk() {
  const h = HANDOVER.on;
  if (!h) return null;
  const S = SANTA,
    face = Math.atan2(h.o.x - S.x, h.o.z - S.z);
  if (!h.walking) return [0, 0, face];
  const dx = h.spot.x - S.x,
    dz = h.spot.z - S.z,
    d = Math.hypot(dx, dz) || 1e-6,
    v = Math.min(2.6, d * 6);
  return [(dx / d) * v, (dz / d) * v, d > 0.7 ? Math.atan2(dx, dz) : face];
}

// ---- the parcel's path ----
const onSanta = (x, y, z, out) => out.set(x, y, z).applyMatrix4(SANTA.body.matrixWorld);
function meeting(h, out) {
  const { o, box } = h,
    s = o.scale,
    dx = SANTA.x - o.x,
    dz = SANTA.z - o.z,
    d = Math.hypot(dx, dz) || 1;
  if (h.dog) return out.set(o.x + (dx / d) * 0.6, o.y + 0.42, o.z + (dz / d) * 0.6);
  const extra = Math.max(0, d - h.spot.near);
  const reach = (o.pose === 'sit' ? 0.48 : 0.47 * s) + extra * 0.5;
  let y = o.pose === 'sit' ? o.y + 0.62 + box.h / 2 : o.y + 1.07 * s;
  if (extra > 0.3) y = Math.max(y, 1.16 + box.h / 2); // over a shop counter
  return out.set(o.x + (dx / d) * reach, y, o.z + (dz / d) * reach);
}
function placeParcel(h, mine) {
  const { t, box } = h;
  const front = onSanta(0, 1.07, 0.5 + box.w / 2, _b),
    meet = meeting(h, _c);
  if (t < FRONT) {
    const u = ramp(GRAB, FRONT, t),
      v = 1 - u;
    onSanta(-0.06, 1.62, -0.4, box.p).multiplyScalar(v * v);
    box.p.addScaledVector(onSanta(-1.05, 1.84, 0.3, _a), 2 * u * v).addScaledVector(front, u * u);
  } else if (t < OFFER) box.p.lerpVectors(front, meet, ramp(FRONT, OFFER, t));
  else {
    box.p.copy(meet);
    // the weight passes over: a small dip as the second pair of hands takes it
    box.p.y -= Math.sin(ramp(OFFER, RELEASE, t) * Math.PI) * 0.025;
    if (mine) box.p.lerp(mine, ramp(RELEASE, HUG, t));
  }
  box.k = ramp(GRAB - 0.14, GRAB + 0.2, t);
  const theirs = h.dog ? SANTA.heading : h.o.heading + Math.PI;
  box.yaw = SANTA.heading + wrapAngle(theirs - SANTA.heading) * ramp(RELEASE, HUG, t);
  box.tilt = Math.sin(ramp(GRAB, FRONT, t) * Math.PI) * 0.5;
}

// ---- the person's side ----
// a spot on the body, in the body's own metres
function chest(p, box, out) {
  const s = p.scale;
  return p.pose === 'sit'
    ? out.set(0, 0.86 + (0.1 + box.h / 2) / s, 0.3 / p.width)
    : out.set(0, 1.09, (0.17 + (box.w / 2 + 0.015) / s) / p.width);
}
const underArm = (p, box, out) => out.set((0.235 + box.w / 2 / p.scale) / p.width, 1.0, 0.07);
// under: palms below the front edge; otherwise one hand on each side
function hands(p, box, under, wL, wR) {
  const cx = Math.cos(p.heading),
    cz = -Math.sin(p.heading),
    fx = Math.sin(p.heading),
    fz = Math.cos(p.heading),
    r = p.reach;
  const solo = oneHanded(p) ? 1 : 0;
  const side = lerp(box.w / 2 + 0.028, box.w * 0.3, under),
    y = box.p.y - lerp(box.h * 0.2, box.h / 2 + 0.03, Math.max(under, solo)),
    back = -box.w * 0.12 * under;
  r.L.set(box.p.x + cx * side * (1 - solo) + fx * back, y, box.p.z + cz * side * (1 - solo) + fz * back);
  r.R.set(box.p.x - cx * side + fx * back, y, box.p.z - cz * side + fz * back);
  r.wL = wL;
  r.wR = solo ? 0 : wR;
}
function ownerGrip(h, m) {
  const { o, box, t } = h;
  if (h.walking) return;
  placeParcel(h, chest(o, box, _mine).applyMatrix4(m));
  const w = ramp(FRONT - 0.05, OFFER - 0.08, t);
  hands(o, box, 1 - ramp(RELEASE, HUG, t), w, w);
}
// afterwards they keep it: hugged at first, then under one arm, on the lap, or set down
function carryGrip(p, m) {
  const c = p.carry,
    box = c.box;
  c.t += clock.dt;
  const away = p.pose === 'sit' || c.offer ? 0 : ramp(c.wait, c.wait + 0.8, c.t);
  chest(p, box, _mine);
  if (c.offer) _mine.z += 0.16 / p.width;
  _mine.applyMatrix4(m);
  p.stoop = 0;
  if (p.prop === 'violin') {
    // a violinist needs both hands back, so the parcel goes down beside the case
    const a = p.heading + 0.95;
    _a.set(p.x + Math.sin(a) * 0.62, groundY(p.x, p.z) + box.h / 2, p.z + Math.cos(a) * 0.62);
    p.stoop = Math.sin(away * Math.PI) * 0.75;
    if (away > 0.6) p.propDown = null;
    box.p.lerpVectors(_mine, _a, away);
    box.yaw = p.heading + away * 0.5;
    hands(p, box, 0, 1 - ramp(0.8, 1, away), 0);
    return;
  }
  box.p.lerpVectors(_mine, underArm(p, box, _a).applyMatrix4(m), away);
  box.yaw = p.heading;
  hands(p, box, 0, 1, 1 - away);
}
export function giveToKeep(p, g, { box = parcel(g, p), wait = 5, offer = false } = {}) {
  box.k = 1;
  box.tilt = 0;
  g.hold = box;
  g.keeper = p;
  p.carry = { g, box, t: 0, wait, offer };
  p.grip = (m) => carryGrip(p, m);
}
export function letGo(p) {
  p.carry = p.grip = null;
  p.reach.wL = p.reach.wR = 0;
}

// ---- Santa's side ----
function santaSide(h) {
  const S = SANTA,
    { t, box, o } = h,
    [left, right] = S.arms,
    P = S.pose;
  const cx = Math.cos(box.yaw),
    cz = -Math.sin(box.yaw);
  const open = ramp(RELEASE - 0.05, RELEASE + 0.3, t), // fingers part, then the arms come back
    side = box.w / 2 + 0.03 + open * 0.1;
  right.target.set(box.p.x - cx * side, box.p.y - box.h * 0.08, box.p.z - cz * side);
  left.target.set(box.p.x + cx * side, box.p.y - box.h * 0.08, box.p.z + cz * side);
  if (t < GRAB) right.target.copy(onSanta(-0.2, 1.62, -0.33, _a));
  right.w = ramp(0, 0.34, t) * (1 - open);
  left.w = ramp(FRONT - 0.38, FRONT - 0.02, t) * (1 - open);

  const far = Math.max(0, Math.hypot(S.x - o.x, S.z - o.z) - h.spot.near);
  const out = ramp(FRONT, OFFER, t) * (1 - ramp(RELEASE + 0.1, HUG + 0.3, t));
  P.kneel = h.kneel;
  P.lean = 0.02 + out * ((h.dog ? 0.3 : 0.21) + far * 0.55) - 0.06 * ramp(HUG, HUG + 0.4, t);
  P.roll = -0.07 * Math.sin(ramp(0, FRONT, t) * Math.PI);
  P.nod = 0.22 * ramp(GRAB, FRONT, t) * (1 - ramp(OFFER, RELEASE, t)) + (h.kneel ? 0.1 : 0);
  P.smile = 0.12 * ramp(FRONT, OFFER, t) + 0.5 * ramp(HUG, HUG + 0.3, t) * (1 - ramp(END - 0.7, END - 0.1, t));

  if (h.dog) return dogSide(h, left, right);
  // hand on heart while they thank him
  const heart = ramp(HUG + 0.25, HUG + 0.65, t) * (1 - ramp(END - 0.5, END, t));
  if (heart > 0) {
    right.target.copy(onSanta(0.02, 1.2 + Math.sin(t * 7) * 0.008, 0.44, _a));
    right.w = heart * 0.95;
  }
}
// Pip: the parcel opens, the collar goes round his neck, then he gets his head patted
function dogSide(h, left, right) {
  const { o: d, t, box, g } = h,
    P = SANTA.pose;
  const buckle = ramp(RELEASE + 0.05, RELEASE + 0.35, t) * (1 - ramp(HUG + 0.55, HUG + 0.8, t)),
    pat = ramp(HUG + 0.6, HUG + 0.9, t) * (1 - ramp(END - 0.35, END, t));
  box.k = Math.min(box.k, 1 - ramp(RELEASE - 0.1, RELEASE + 0.15, t));
  if (!h.opened && t > RELEASE) {
    h.opened = true;
    fxBurst(box.p.x, box.p.y, box.p.z, 26, C(g.ribbon).multiplyScalar(1.6), 1.6, 0.09, 0.8, 1.5, 1.5);
  }
  if (!d.collar && t > RELEASE + 0.4) {
    d.collar = true;
    DRIG.color('collar', d.i, 0, C('#b3152c'));
  }
  d.paw = t > FRONT && t < RELEASE;
  d.stand = false;
  d.held = t < RELEASE ? box.p : _facing;
  _facing.set(SANTA.x, SANTA.y + 1.25, SANTA.z);
  if (buckle > 0) {
    const [x, y, z] = DOG_COLLAR,
      fuss = Math.sin(t * 15) * 0.008;
    // he faces Santa, so Santa's left hand is on the dog's right
    dogPoint(d, [-0.095, y + fuss, z], left.target);
    dogPoint(d, [0.095 + x, y - fuss, z], right.target);
    left.w = right.w = buckle;
  }
  if (pat > 0) {
    dogPoint(d, [0.0, 0.64 + Math.abs(Math.sin(t * 7)) * 0.05, 0.2], right.target);
    right.w = pat;
  }
  P.lean = Math.max(P.lean, 0.36 * Math.max(buckle, pat));
}
const _facing = V3();

function bodyLanguage(h) {
  const { o, t } = h,
    V = o.receiving,
    far = Math.max(0, Math.hypot(SANTA.x - o.x, SANTA.z - o.z) - h.spot.near);
  const out = ramp(FRONT, OFFER, t) * (1 - ramp(RELEASE, HUG, t)),
    admire = ramp(OFFER, RELEASE, t) * (1 - ramp(HUG + 0.55, HUG + 0.9, t));
  V.lean = out * ((o.pose === 'sit' ? 0.22 : 0.09) + far * 0.42);
  V.nod = 0.42 * admire - 0.1 * ramp(HUG + 0.6, HUG + 1, t);
  V.joy = ramp(HUG, HUG + 0.4, t);
  V.hop = o.kind === 'kid' ? ramp(HUG + 0.6, HUG + 0.8, t) * (1 - ramp(END - 0.6, END - 0.2, t)) : 0;
}
function neighboursClap(o) {
  for (const p of PEOPLE) {
    if (p === o || p.hidden || p.receiving || p.pose === 'violin') continue;
    if (Math.hypot(p.x - o.x, p.z - o.z) < 6 && rng() < 0.5) {
      p.react = p.kind === 'kid' ? 'cheer' : 'clap';
      p.reactT = 1.8;
    }
  }
}
function once(h, name) {
  if (h[name]) return;
  h[name] = true;
  h.on[name]?.();
}

// passers-by between the camera and the two of them are not drawn for the moment
function clearTheShot(view) {
  const sx = Math.sin(view.yaw),
    sz = Math.cos(view.yaw),
    o = HANDOVER.on?.o;
  for (const p of PEOPLE) {
    const dx = p.x - view.x,
      dz = p.z - view.z,
      along = dx * sx + dz * sz;
    p.unseen =
      view.k > 0.15 &&
      p !== o &&
      along > 0.45 &&
      along < view.d + 1 &&
      Math.abs(dx * sz - dz * sx) < 0.55 + along * 0.22;
  }
}

// ---- every frame, after the people and dogs have moved ----
export function handoverStep(moving) {
  const S = SANTA,
    h = HANDOVER.on,
    view = HANDOVER.view;
  view.k = damp(view.k, h && h.t < END - 0.4 ? 1 : 0, h ? 5 : 3.5, clock.dt);
  if (view.k > 0) clearTheShot(view);
  if (view.k < 0.002) view.k = 0;
  if (!h) {
    for (const a of S.arms) a.w = a.w < 0.01 ? 0 : damp(a.w, 0, 12, clock.dt);
    return;
  }
  const apart = Math.hypot(S.x - h.o.x, S.z - h.o.z);
  if (apart > 3.6 || (GAME.mode !== 'play' && GAME.mode !== 'free')) return finishHandover();
  if (h.walking) {
    h.walkT += clock.dt;
    const d = Math.hypot(S.x - h.spot.x, S.z - h.spot.z);
    if (d > 0.07 && h.walkT < WALK_MAX) return;
    if (d < 2.6 && d > 0.3) ((S.x = h.spot.x), (S.z = h.spot.z)); // boxed in by the crowd
    h.walking = false;
    S.act = 'hand';
    S.actT = Infinity;
  }
  h.t += clock.dt;
  if (moving && h.t > HUG + 0.15) return finishHandover();
  if (h.dog) placeParcel(h, null);
  else bodyLanguage(h);
  santaSide(h);
  if (h.t > (h.dog ? HUG + 0.4 : RELEASE)) {
    if (!h.taken) {
      fxBurst(h.box.p.x, h.box.p.y, h.box.p.z, 26, C('#ffd27a').multiplyScalar(2), 1.5, 0.08, 0.8, 0.6, 1.5);
      neighboursClap(h.o);
    }
    once(h, 'taken');
  }
  if (h.t > (h.dog ? HUG + 0.5 : HUG - 0.1)) once(h, 'thanks');
  if (h.t > END) finishHandover();
}
// the normal end, and also the way out when the player walks off or the night moves on
export function finishHandover() {
  const h = HANDOVER.on;
  if (!h) return;
  HANDOVER.on = null;
  const S = SANTA,
    { o, g } = h;
  if (S.act === 'hand') ((S.act = null), (S.actT = 0));
  S.lookAt = null;
  if (h.dog) {
    g.hold = null;
    o.held = null;
    o.paw = false;
    if (!o.collar) {
      o.collar = true;
      DRIG.color('collar', o.i, 0, C('#b3152c'));
    }
  } else {
    o.receiving = null;
    if (h.was.pose === 'skate' || h.was.pose === 'fall') o.pose = 'skate';
    if (o.fixed) {
      o.faceTo = h.was.faceTo;
      if (!o.faceTo && o.pose !== 'sit') o.faceTo = [o.x + Math.sin(h.was.heading), o.z + Math.cos(h.was.heading)];
    } else o.faceTo = null;
    giveToKeep(o, g, { box: h.box });
  }
  once(h, 'taken');
  once(h, 'thanks');
  once(h, 'done');
}
