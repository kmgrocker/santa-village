// Interactions
import { $, C, clamp, clock, damp, dampAngle, pick, rnd, rng, times, wrapAngle } from '../core/helpers.js';
import { IS_TOUCH } from '../core/quality.js';
import { PADDOCK, RINK } from '../world/layout.js';
import { BULB_MAT } from '../world/instanced.js';
import { PEOPLE } from '../characters/townsfolk.js';
import { DEER, RRIG, writeDeer } from '../characters/reindeer.js';
import { SANTA } from '../characters/santa.js';
import { findPath, groundY, resolveAgent, zoneName } from '../sim/navigation.js';
import { moveAgent } from '../sim/crowd.js';
import { GAME, GIFTS, IMPLIST, NAMED, NIGHT } from './state.js';
import { fx, fxBurst } from './particles.js';
import { SPARKS, launchSpark } from './sparks.js';
import { startFinale } from './finale.js';
import { saveProgress } from './save.js';
import { HANDOVER, giveToKeep, letGo, startHandover } from './handover.js';
import { stopAutoWalk } from './autoWalk.js';
import { CAM, clearView } from '../ui/camera.js';
import { AUDIO } from '../audio/audio.js';
import { hasVoice, speak, warmVoice } from '../audio/voice.js';
import { hasLine, lineIds, lineText } from './dialogue.js';
import { say, toast, updateProgressHUD, updateSackHUD } from '../ui/hud.js';

export function findInteraction() {
  if (HANDOVER.on) return null;
  const S = SANTA;
  const d2 = (o) => Math.hypot(o.x - S.x, o.z - S.z);
  for (const g of GAME.sack) {
    const o = g.owner;
    if (!o || o.hidden) continue;
    if (d2(o) < 2.5) return { kind: 'give', gift: g, target: o, label: `Give ${g.item} to ${g.label}` };
  }
  for (const g of GIFTS)
    if (g.state === 'ground' && d2(g) < 1.9)
      return GAME.sack.length < 3
        ? { kind: 'pick', gift: g, label: `Pick up ${g.item}` }
        : { kind: 'full', label: 'The sack is full. Deliver a gift first' };
  for (const d of DEER)
    if (d.inPlay && !d.home && d.mode === 'lost' && d2(d) < 3.4)
      return {
        kind: 'deer',
        deer: d,
        label: d.name === 'Dancer' && !GAME.carrot ? `Coax ${d.name} home` : `Call ${d.name} home`,
      };
  const felix = NAMED.felix.person;
  if (!GAME.carrot && GAME.dancerKnown && d2(felix) < 2.6 && !DEER[1].home)
    return { kind: 'carrot', label: 'Ask Felix for a carrot' };
  for (const n of Object.values(NAMED)) {
    const r = n.ref;
    if (!r || r.hidden || !hasLine(n.key + '.talk')) continue;
    if (d2(r) < 2.4) return { kind: 'talk', named: n, label: `Talk to ${n.short}` };
  }
  return null;
}
// E with no owner in reach: say who the gifts are for and where they are
let hintAt = -9;
function sackHint(title) {
  if (!GAME.sack.length || clock.time - hintAt < 4) return;
  hintAt = clock.time;
  toast(
    title,
    GAME.sack
      .map(
        (g) =>
          `${g.label}: ${zoneName(g.owner.x, g.owner.z)}, ${Math.round(Math.hypot(g.owner.x - SANTA.x, g.owner.z - SANTA.z))} m`,
      )
      .join(' · '),
  );
}
export function doInteract(it) {
  if (HANDOVER.on) return;
  if (!it) {
    sackHint('Nobody here is waiting for these');
    return;
  }
  if (it.kind === 'pick') {
    const g = it.gift;
    if (g.state !== 'ground' || GAME.sack.length >= 3) return;
    g.state = 'sack';
    GAME.sack.push(g);
    SANTA.act = 'pick';
    SANTA.actT = 0.45;
    AUDIO.pickup();
    fxBurst(g.x, g.y + 0.4, g.z, 40, C('#ffd27a').multiplyScalar(2.5), 2.6, 0.14, 0.9, 1, 1.5);
    GAME.lastProgress = GAME.elapsed;
    updateSackHUD();
    // a phone has room for one tag: the gift just picked up
    $('#tags').classList.add('latest');
    document.body.classList.add('showtags');
    clearTimeout(GAME.tagT);
    GAME.tagT = setTimeout(() => document.body.classList.remove('showtags'), 7000);
    if (!GAME.firstPick) {
      GAME.firstPick = true;
      toast('A lost gift', `Read its tag below. Find the owner and ${IS_TOUCH ? 'tap' : 'press E'} to give it.`);
    }
  } else if (it.kind === 'give') {
    if (GAME.sack.includes(it.gift)) deliver(it.gift);
  } else if (it.kind === 'full') sackHint('Your sack is full. Take a gift to its owner');
  else if (it.kind === 'deer') callDeer(it.deer);
  else if (it.kind === 'carrot') {
    GAME.carrot = true;
    say(NAMED.felix.person, 'Felix', 'felix.carrot', 4);
    SANTA.carrot.visible = true;
    $('#carrot').hidden = false;
    AUDIO.pickup();
    saveProgress();
  } else if (it.kind === 'talk') {
    const n = it.named;
    const done = GIFTS.find((g) => g.ownerKey === n.key && g.state === 'done');
    say(n.ref, n.short, `${n.key}.${done ? 'after' : 'talk'}`, 4.5);
    if (n.key === 'tomas' || n.key === 'lena') ((n.ref.react = 'wave'), (n.ref.reactT = 1.5));
  }
}
export function deliver(g) {
  const o = g.owner,
    n = g.ownerKey ? NAMED[g.ownerKey] : null,
    line = !n ? pick(lineIds('crowd.thanks')) : n.dog ? null : `${n.key}.give`;
  GAME.sack.splice(GAME.sack.indexOf(g), 1);
  g.state = 'done';
  updateSackHUD();
  stopAutoWalk();
  if (line) warmVoice(line);
  GAME.lastProgress = GAME.elapsed;
  startHandover(
    g,
    {
      taken: () => lightTheTree(g),
      thanks: () => {
        if (line) return say(o, n ? n.short : null, line, n ? 5 : 4);
        n.role = 'Terrier, very good boy';
        toast('Pip has a name now', lineText('pip.give'));
        setTimeout(adoptPip, 2500);
      },
      done: () => {
        afterHandover(g);
        checkMidnight();
      },
    },
    CAM.yaw,
    clearView,
  );
}
// the thank-you turns into a spark that flies to the Great Fir
function lightTheTree(g) {
  const o = g.owner;
  AUDIO.deliver();
  launchSpark(o.x, 2.0, o.z, () => {
    GAME.delivered++;
    const before = Math.floor(GAME.litTarget + 1e-6);
    GAME.litTarget = (5 * GAME.delivered) / GAME.totalGifts;
    const after = Math.floor(GAME.litTarget + 1e-6);
    BULB_MAT.uniforms.uFlash.value = 1.4;
    updateProgressHUD();
    if (after > before && GAME.delivered < GAME.totalGifts) {
      const names = [
        '',
        'The first tier glows',
        'The second tier glows',
        'Halfway up the Great Fir',
        'Only the crown left dark',
      ];
      toast(
        names[after] || 'The tree grows brighter',
        `${GAME.totalGifts - GAME.delivered} gifts still lost in the snow.`,
      );
      AUDIO.tier();
    }
    saveProgress();
    checkMidnight();
  });
}
// what the gift sets in motion, once Santa has stepped back
function afterHandover(g) {
  const k = g.ownerKey;
  if (k === 'tomas' || k === 'lena') {
    const both = GIFTS.filter((x) => x.ownerKey === 'tomas' || x.ownerKey === 'lena').every((x) => x.state === 'done');
    if (both && !GAME.helpers) startHelpers();
  }
  if (k === 'wren') AUDIO.setCarolFull(true);
  if (k === 'jun') AUDIO.setViolinFixed(true);
  if (k === 'sam') proposal(g);
}
function startHelpers() {
  GAME.helpers = true;
  for (const k of ['tomas', 'lena']) {
    const p = NAMED[k].person;
    p.fixed = false;
    p.mode = 'santa';
    p.santaT = Infinity;
    p.leader = null;
    p.maxSpeed = 2.2;
  }
  toast('You have helpers', 'Tomas and Lena will point the way if you get stuck.');
}
function proposal(g) {
  const sam = NAMED.sam.person,
    priya = NAMED.priya.person;
  priya.mode = 'fixed';
  priya.fixed = true;
  priya.pose = 'idle';
  priya.faceTo = [sam.x, sam.z];
  // Sam skates round the ice to her, the short way, ring box in hand
  const angle = (p) => Math.atan2(p.z - RINK.z, p.x - RINK.x),
    gap = () => wrapAngle(angle(priya) - angle(sam));
  sam.pose = sam.mode = 'skate';
  sam.skA = angle(sam);
  sam.skR = clamp(Math.hypot(priya.x - RINK.x, priya.z - RINK.z), 3.2, 6.2);
  sam.skDir = Math.sign(gap()) || 1;
  sam.skSpeed = 2.8;
  const t0 = clock.time;
  const arrive = setInterval(() => {
    const near = Math.hypot(sam.x - priya.x, sam.z - priya.z) < 1.35 && sam.pose === 'skate';
    if (!near && clock.time - t0 < 15) return;
    clearInterval(arrive);
    sam.mode = 'fixed';
    sam.pose = 'idle';
    sam.fixed = true;
    sam.faceTo = [priya.x, priya.z];
    priya.faceTo = [sam.x, sam.z];
    setTimeout(() => {
      sam.pose = 'kneel';
      giveToKeep(sam, g, { box: g.hold, offer: true });
    }, 700);
    setTimeout(() => {
      letGo(sam);
      giveToKeep(priya, g, { box: g.hold, wait: 4 });
      say(priya, 'Priya', 'priya.yes', 4);
      for (const p of PEOPLE)
        if (!p.hidden && Math.hypot(p.x - priya.x, p.z - priya.z) < 14 && p !== sam && p !== priya) {
          p.react = 'clap';
          p.reactT = 3;
        }
      AUDIO.tier();
    }, 3100);
    setTimeout(() => {
      sam.pose = 'skate';
      priya.pose = 'skate';
      sam.mode = priya.mode = 'skate';
      sam.fixed = priya.fixed = false;
      sam.faceTo = priya.faceTo = null;
      sam.skA = priya.skA - 0.2;
    }, 8500);
  }, 100);
}
function adoptPip() {
  const pip = NAMED.pip.dog,
    otto = NAMED.otto.person;
  pip.owner = otto;
  pip.offset = { x: 0.9, z: 0.45 };
  say(otto, 'Otto', 'otto.pip', 4.5);
}
function callDeer(d) {
  if (d.name === 'Dancer' && !GAME.carrot) {
    GAME.dancerKnown = true;
    toast('Dancer sniffs your empty mitten', 'She won’t budge. Felix’s chestnut stall smells of carrots…');
    return;
  }
  if (d.name === 'Prancer' && !GAME.prancerMoved) {
    GAME.prancerMoved = true;
    d.mode = 'running';
    const hide = NIGHT.prancerHideout;
    d.path = findPath(d.x, d.z, hide[0], hide[1], 0.5) || [hide];
    d.pi = 0;
    d.after = 'lost';
    toast('Prancer bounds away', 'Hide and seek, at a time like this. Try the east end of the south bank.');
    AUDIO.jingle(d.x, d.z, 1);
    return;
  }
  if (d.name === 'Dancer') {
    GAME.carrot = false;
    SANTA.carrot.visible = false;
    $('#carrot').hidden = true;
  }
  d.home = true;
  GAME.deerHome++;
  d.spot = PADDOCK[d.i];
  d.mode = 'running';
  d.after = 'home';
  d.path = findPath(d.x, d.z, d.spot[0], d.spot[1], 0.5) || [d.spot];
  d.pi = 0;
  AUDIO.jingle(d.x, d.z, 1.4);
  AUDIO.tier();
  toast(`${d.name} is heading home`, `${GAME.deerHome} of ${GAME.totalDeer} reindeer back at the sleigh.`);
  fxBurst(d.x, 1.2, d.z, 60, C('#ffd27a').multiplyScalar(2.2), 3, 0.16, 1.1, 1, 1.4);
  GAME.lastProgress = GAME.elapsed;
  updateProgressHUD();
  saveProgress();
  checkMidnight();
}
export function deerStep(t) {
  for (const d of DEER) {
    if (d.mode === 'fly') {
      writeDeer(d, t);
      continue;
    }
    let dvx = 0,
      dvz = 0;
    if (d.mode === 'running' && d.path) {
      const pt = d.path[Math.min(d.pi, d.path.length - 1)];
      [dvx, dvz] = moveAgent(d, pt[0], pt[1], 6.2, 1.5);
      // a reindeer that something is blocking skips ahead, so it can never be stuck for good
      d.stall = Math.hypot(d.vx, d.vz) < 0.4 ? (d.stall || 0) + clock.dt : 0;
      if (Math.hypot(pt[0] - d.x, pt[1] - d.z) < 0.9 || d.stall > 1.5) {
        d.stall = 0;
        d.pi++;
        if (d.pi >= d.path.length) {
          d.mode = d.after || 'home';
          d.path = null;
          if (d.mode === 'home') d.heading = Math.PI * 0.5;
        }
      }
      if (times(24))
        fx(
          d.x,
          0.4,
          d.z,
          rnd(-0.5, 0.5),
          rnd(0.5, 1.5),
          rnd(-0.5, 0.5),
          C('#ffe7b0').multiplyScalar(1.6),
          0.12,
          0.8,
          0.5,
          1,
        );
    } else if (d.name === 'Vixen' && d.mode === 'lost') {
      const a = t * 0.35;
      const tx = RINK.x + Math.cos(a) * 4.2,
        tz = RINK.z + Math.sin(a) * 4.2;
      [dvx, dvz] = moveAgent(d, tx, tz, 1.4, 1);
    }
    d.vx = damp(d.vx, dvx, d.name === 'Vixen' && d.mode === 'lost' ? 1.5 : 5, clock.dt);
    d.vz = damp(d.vz, dvz, d.name === 'Vixen' && d.mode === 'lost' ? 1.5 : 5, clock.dt);
    d.x += d.vx * clock.dt;
    d.z += d.vz * clock.dt;
    resolveAgent(d, 0.5, 'deer');
    d.y = groundY(d.x, d.z);
    const sp = Math.hypot(d.vx, d.vz);
    if (sp > 0.3) d.heading = dampAngle(d.heading, Math.atan2(d.vx, d.vz), 7, clock.dt);
    else {
      const sd = Math.hypot(SANTA.x - d.x, SANTA.z - d.z);
      if (sd < 6 && !d.home) d.heading = dampAngle(d.heading, Math.atan2(SANTA.x - d.x, SANTA.z - d.z), 2, clock.dt);
    }
    d.graze = damp(d.graze, sp < 0.2 && Math.sin(t * 0.4 + d.i * 1.7) > 0.2 ? 1 : 0, 2, clock.dt);
    d.jingleT -= clock.dt;
    if (d.jingleT <= 0) {
      d.jingleT = rnd(2.5, 5.5);
      if (d.mode === 'lost') AUDIO.jingle(d.x, d.z, 0.8);
    }
    writeDeer(d, t);
  }
  RRIG.flush();
}
export function checkMidnight() {
  if (
    GAME.delivered >= GAME.totalGifts &&
    GAME.deerHome >= GAME.totalDeer &&
    GAME.mode === 'play' &&
    !SPARKS.length &&
    !HANDOVER.on
  )
    setTimeout(startFinale, 2600);
}

// Ho-Ho-Ho
export function hoHoHo() {
  if (GAME.hoCD > 0 || GAME.mode !== 'play' || HANDOVER.on) return;
  GAME.hoCD = 6;
  SANTA.act = 'ho';
  SANTA.actT = 1.4;
  if (hasVoice('santa.hoho')) speak('santa.hoho', SANTA);
  else AUDIO.hoho();
  for (const p of PEOPLE) {
    if (p.hidden) continue;
    const d = Math.hypot(p.x - SANTA.x, p.z - SANTA.z);
    if (d < 16) {
      p.react = p.kind === 'kid' ? 'cheer' : rng() < 0.7 ? 'wave' : 'clap';
      p.reactT = 2.2;
      if (p.kind === 'kid' && p.mode !== 'skate' && !p.named && rng() < 0.5) {
        p.mode = 'santa';
        p.santaT = rnd(8, 14);
      }
    }
  }
  for (const g of GIFTS)
    if ((g.state === 'ground' || g.state === 'imp') && Math.hypot(g.x - SANTA.x, g.z - SANTA.z) < 32) g.revealed = true;
  for (const imp of IMPLIST) if (imp.alive && Math.hypot(imp.x - SANTA.x, imp.z - SANTA.z) < 15) imp.stun = 1.6;
  fxBurst(SANTA.x, 1.6, SANTA.z, 70, C('#ffe8b8').multiplyScalar(1.8), 6, 0.14, 0.9, 0, 3);
}
