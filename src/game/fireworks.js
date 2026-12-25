// ---- Fireworks ----
import { C, TAU, clock, pick, rnd, rng, times } from '../core/helpers.js';
import { IS_TOUCH } from '../core/quality.js';
import { TREE } from '../world/layout.js';
import { GAME } from './state.js';
import { fx } from './particles.js';
import { AUDIO } from '../audio/audio.js';

const ROCKETS = [];
let fireworksOn = false,
  fwT = 0;
export function setFireworksOn(v) {
  fireworksOn = v;
  return v;
}
export function setFireworksTimer(v) {
  fwT = v;
  return v;
}
const FW_COLS = ['#ff4a5a', '#ffd25a', '#5affa0', '#5aa8ff', '#ff8ae0', '#ffffff', '#ffa040'];
function launchRocket(x, z) {
  const h = rnd(26, 42);
  ROCKETS.push({
    x,
    y: 2,
    z,
    vy: Math.sqrt(2 * 9.8 * h) * 0.92,
    vx: rnd(-1.5, 1.5),
    vz: rnd(-1.5, 1.5),
    c: C(pick(FW_COLS)),
    c2: C(pick(FW_COLS)),
  });
  AUDIO.whistle(x, z);
}
export function fireworkStep() {
  if (fireworksOn) {
    fwT -= clock.dt;
    if (fwT <= 0) {
      fwT = GAME.mode === 'finale' ? rnd(0.25, 0.7) : rnd(1.2, 4.5);
      const a = rnd(0, TAU),
        r = rnd(18, 45);
      launchRocket(TREE.x + Math.cos(a) * r, TREE.z - 10 + Math.sin(a) * r * 0.6);
    }
  }
  for (let i = ROCKETS.length - 1; i >= 0; i--) {
    const r = ROCKETS[i];
    r.vy -= 9.8 * clock.dt;
    r.x += r.vx * clock.dt;
    r.y += r.vy * clock.dt;
    r.z += r.vz * clock.dt;
    if (times(60))
      fx(r.x, r.y, r.z, rnd(-0.3, 0.3), rnd(-1, 0), rnd(-0.3, 0.3), C('#ffcf8a').multiplyScalar(2), 0.18, 0.6, 0, 1);
    if (r.vy < 1.5) {
      const ring = rng() < 0.35;
      const n = IS_TOUCH ? 110 : 190;
      for (let k = 0; k < n; k++) {
        const u = ring ? rnd(-0.08, 0.08) : rnd(-1, 1),
          a = rnd(0, TAU),
          rr = Math.sqrt(1 - u * u),
          s = rnd(9, 13) * (ring ? 1 : rnd(0.6, 1));
        fx(
          r.x,
          r.y,
          r.z,
          Math.cos(a) * rr * s,
          u * s,
          Math.sin(a) * rr * s,
          (k % 3 ? r.c : r.c2).clone().multiplyScalar(4),
          rnd(0.32, 0.5),
          rnd(1.6, 2.4),
          3.2,
          1.25,
        );
      }
      AUDIO.boom(r.x, r.z);
      ROCKETS.splice(i, 1);
    }
  }
}
