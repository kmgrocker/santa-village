// Save / restore
import { $, C } from '../core/helpers.js';
import { PADDOCK } from '../world/layout.js';
import { BULB_MAT } from '../world/instanced.js';
import { DRIG } from '../characters/dogs.js';
import { DEER } from '../characters/reindeer.js';
import { SANTA } from '../characters/santa.js';
import { GAME, GIFTS, NAMED, NIGHT } from './state.js';
import { AUDIO } from '../audio/audio.js';
import { giveToKeep } from './handover.js';

const SAVE_KEY = 'starlight-square-night';
export function progressObj(done = false) {
  return {
    v: 1,
    variant: GAME.variant,
    gifts: GIFTS.filter((g) => g.state === 'done').map((g) => g.id),
    deer: DEER.filter((d) => d.inPlay && d.home).map((d) => d.name),
    carrot: GAME.carrot,
    dancerKnown: !!GAME.dancerKnown,
    prancer: GAME.prancerMoved,
    elapsed: GAME.elapsed,
    imps: GAME.impsTagged,
    done: done || GAME.mode === 'free' || GAME.mode === 'ending',
  };
}
export function saveProgress(done) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progressObj(done)));
  } catch (e) {
    /* storage may be unavailable */
  }
}
export function loadProgress() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    return s && s.v === 1 ? s : null;
  } catch (e) {
    return null;
  }
}
export function clearProgress() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (e) {
    /* ignore */
  }
}
export function applyProgress(s) {
  GAME.elapsed = s.elapsed || 0;
  GAME.impsTagged = s.imps || 0;
  GAME.carrot = !!s.carrot;
  GAME.prancerMoved = !!s.prancer;
  GAME.dancerKnown = !!s.dancerKnown;
  for (const id of s.gifts || []) {
    const g = GIFTS.find((x) => x.id === id);
    if (!g) continue;
    if (g.imp) {
      g.imp.gift = null;
      g.imp = null;
    }
    g.state = 'done';
    GAME.delivered++;
    afterDeliveryQuiet(g);
  }
  for (const name of s.deer || []) {
    const d = DEER.find((x) => x.name === name);
    if (!d) continue;
    d.home = true;
    d.mode = 'home';
    const p = PADDOCK[d.i];
    d.x = p[0];
    d.z = p[1];
    GAME.deerHome++;
  }
  if (GAME.prancerMoved) {
    const d = DEER.find((x) => x.name === 'Prancer');
    if (d && !d.home) {
      d.x = NIGHT.prancerHideout[0];
      d.z = NIGHT.prancerHideout[1];
    }
  }
  GAME.litTarget = GAME.lit = (5 * GAME.delivered) / GAME.totalGifts;
  BULB_MAT.uniforms.uLit.value = GAME.lit;
  if (GAME.carrot) {
    SANTA.carrot.visible = true;
    $('#carrot').hidden = false;
  }
}
function afterDeliveryQuiet(g) {
  const k = g.ownerKey;
  if (k === 'pip') {
    const pip = NAMED.pip.dog;
    pip.collar = true;
    NAMED.pip.role = 'Terrier, very good boy';
    DRIG.color('collar', pip.i, 0, C('#b3152c'));
    pip.owner = NAMED.otto.person;
    pip.offset = { x: 0.9, z: 0.45 };
  } else giveToKeep(g.owner, g, { wait: 0 });
  if (k === 'wren') AUDIO.setCarolFull(true);
  if (k === 'jun') AUDIO.setViolinFixed(true);
  const both = GIFTS.filter((x) => x.ownerKey === 'tomas' || x.ownerKey === 'lena');
  if (both.length === 2 && both.every((x) => x.state === 'done') && !GAME.helpers) {
    GAME.helpers = true;
    for (const kk of ['tomas', 'lena']) {
      const p = NAMED[kk].person;
      p.fixed = false;
      p.mode = 'santa';
      p.santaT = Infinity;
      p.maxSpeed = 2.2;
    }
  }
}
