// Midnight finale
import * as THREE from 'three';
import { $, C, TAU, V3, clamp, clock, damp, dampAngle, lerp, pick, rnd, rng, times } from '../core/helpers.js';
import { IS_TOUCH } from '../core/quality.js';
import { gradePass } from '../core/renderer.js';
import { PADDOCK, SLEIGH_SPOT, TREE } from '../world/layout.js';
import { MOON_DIR } from '../world/sky.js';
import { BULB_MAT } from '../world/instanced.js';
import { PEOPLE } from '../characters/townsfolk.js';
import { DEER, RRIG, writeDeer } from '../characters/reindeer.js';
import { SANTA } from '../characters/santa.js';
import { resolveAgent, walkable } from '../sim/navigation.js';
import { planNext, releaseSeat } from '../sim/crowd.js';
import { GAME } from './state.js';
import { fx, fxBurst } from './particles.js';
import { setFireworksOn, setFireworksTimer } from './fireworks.js';
import { SLEIGH } from './sleigh.js';
import { saveProgress } from './save.js';
import { AUDIO } from '../audio/audio.js';
import { finishHandover } from './handover.js';
import { santaHeight } from './movement.js';
import { applyGlow } from '../core/settings.js';
import { clearToasts, toast } from '../ui/hud.js';

export const FINALE = { chimes: 0, star: false, flight: null, endShown: false };
export function startFinale() {
  if (GAME.mode !== 'play') return;
  finishHandover();
  GAME.mode = 'finale';
  GAME.finaleT = 0;
  FINALE.chimes = 0;
  FINALE.star = false;
  FINALE.flight = null;
  FINALE.endShown = false;
  $('#prompt').classList.remove('on');
  $('#hud').classList.add('cine');
  clearToasts();
  toast('Every gift is home', 'The whole town gathers at the Great Fir…');
  // the crowd gathers in rings around the tree
  const slots = [];
  for (let r = 11; r < 26; r += 1.15) {
    const n = Math.floor((TAU * r) / 1.05);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + r;
      const x = TREE.x + Math.cos(a) * r,
        z = TREE.z + Math.sin(a) * r;
      if (walkable(x, z, 0.45) && Math.hypot(x - 0, z - 10.5) > 2.2) slots.push([x, z, r]);
    }
  }
  slots.sort((a, b) => a[2] - b[2]);
  const movers = PEOPLE.filter((p) => !p.hidden && !p.fixed && p.mode !== 'skate' && p.pose !== 'sit').sort(
    (a, b) => Math.hypot(a.x, a.z + 2) - Math.hypot(b.x, b.z + 2),
  );
  movers.forEach((p, i) => {
    const s = slots[i % slots.length];
    releaseSeat(p);
    p.gx = s[0] + rnd(-0.2, 0.2);
    p.gz = s[1] + rnd(-0.2, 0.2);
    p.mode = 'gather';
    p.pose = 'idle';
    p.leader = null;
  });
  for (const p of PEOPLE) {
    if (p.mode === 'skate') p.skSpeed = 0.9;
    if (p.pose === 'sit' || p.fixed) p.lookUp = true;
  }
  AUDIO.finaleMusic();
}
export function finaleStep(t) {
  const ft = (GAME.finaleT += clock.dt);
  if (ft < 6) {
    const tx = 0,
      tz = 10.4;
    const dx = tx - SANTA.x,
      dz = tz - SANTA.z,
      d = Math.hypot(dx, dz);
    if (d > 0.3) {
      SANTA.vx = damp(SANTA.vx, (dx / d) * Math.min(4, d * 2), 4, clock.dt);
      SANTA.vz = damp(SANTA.vz, (dz / d) * Math.min(4, d * 2), 4, clock.dt);
      SANTA.x += SANTA.vx * clock.dt;
      SANTA.z += SANTA.vz * clock.dt;
      resolveAgent(SANTA, 0.45, 'santa');
      SANTA.heading = dampAngle(SANTA.heading, Math.atan2(SANTA.vx, SANTA.vz), 6, clock.dt);
    } else {
      SANTA.vx = SANTA.vz = 0;
      SANTA.heading = dampAngle(SANTA.heading, Math.PI, 3, clock.dt);
    }
    santaHeight();
  }
  if (ft > 5)
    for (const p of PEOPLE) if (p.mode === 'gather' && Math.hypot(p.gx - p.x, p.gz - p.z) < 1) p.lookUp = true;
  const chimeStart = 6.5,
    gap = 1.25;
  while (FINALE.chimes < 12 && ft > chimeStart + FINALE.chimes * gap) {
    FINALE.chimes++;
    AUDIO.chime(FINALE.chimes);
    BULB_MAT.uniforms.uFlash.value = 0.9;
    GAME.minutes = 60;
  }
  if (!FINALE.star && ft > chimeStart + 11 * gap + 1.1) {
    FINALE.star = true;
    igniteStar();
  }
  if (FINALE.star) {
    const k = clamp((ft - (chimeStart + 11 * gap + 1.1)) / 2.5, 0, 1);
    TREE.starMat.emissiveIntensity = lerp(0.0, 3.2, k);
    TREE.starMat.color.lerpColors(C('#4a4030'), C('#f0c060'), k);
    TREE.halo.material.opacity = k * 0.8;
    TREE.rays.material.opacity = k * 0.32;
    TREE.rays.material.rotation += clock.dt * 0.08;
    TREE.starLight.intensity = k * 140;
  }
  if (ft > 27 && !FINALE.flight) startFlight();
  if (FINALE.flight) flightStep(t);
  if (ft > 44 && !FINALE.endShown) {
    FINALE.endShown = true;
    showEndCard();
  }
}
function igniteStar() {
  const sp = TREE.star.getWorldPosition(V3());
  fxBurst(sp.x, sp.y, sp.z, 420, C('#ffe2a0').multiplyScalar(2.6), 12, 0.3, 2.4, 2.2, 1.0);
  fxBurst(sp.x, sp.y, sp.z, 200, C('#ffffff').multiplyScalar(3), 7, 0.2, 1.6, 1, 1.2);
  BULB_MAT.uniforms.uFlash.value = 1.4;
  GAME.litTarget = 5.6;
  AUDIO.starBurst();
  for (const p of PEOPLE)
    if (!p.hidden) {
      p.react = rng() < 0.75 ? 'cheer' : 'clap';
      p.reactT = 6 + rnd(0, 3);
    }
  setFireworksOn(true);
  setFireworksTimer(0.6);
  applyGlow(1.4);
  setTimeout(applyGlow, 3500);
  clearToasts();
  toast('Midnight', 'The Star of Hollyhock Hollow is lit. Merry Christmas!');
  $('#firstar').setAttribute('fill', '#ffd98c');
}
function startFlight() {
  const pts = [
    V3(6.5, 0.4, -29.2),
    V3(9, 3, -22),
    V3(18, 9, -8),
    V3(16, 15, 10),
    V3(-2, 19, 22),
    V3(-20, 22, 10),
    V3(-18, 25, -12),
    V3(-2, 29, -26),
    V3(24, 40, -60),
    MOON_DIR.clone().multiplyScalar(420),
  ];
  FINALE.flight = { curve: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), t: 0, dur: 16.5 };
  gradePass.uniforms.uFade.value = 0;
  setTimeout(() => (gradePass.uniforms.uFade.value = 1), 60);
  SLEIGH.g.rotation.set(0, 0, 0);
  SLEIGH.g.position.copy(pts[0]);
  SLEIGH.crashed = false;
  SANTA.inSleigh = true;
  SANTA.root.visible = true;
  for (const d of DEER) {
    d.mode = 'fly';
    d.fly = 1;
  }
}
function flightStep(t) {
  const F = FINALE.flight;
  F.t += clock.dt / F.dur;
  const u = clamp(Math.pow(F.t, 1.15), 0, 0.999);
  const p = F.curve.getPointAt(u),
    tan = F.curve.getTangentAt(u);
  SLEIGH.g.position.copy(p);
  SLEIGH.g.rotation.set(
    -Math.asin(clamp(tan.y, -1, 1)) * 0.6,
    Math.atan2(tan.x, tan.z),
    Math.sin(t * 1.4) * 0.05,
    'YXZ',
  );
  // on the seat, which is behind the middle of the sleigh
  SANTA.x = p.x - tan.x * 0.42;
  SANTA.z = p.z - tan.z * 0.42;
  SANTA.y = p.y + 0.55 - tan.y * 0.42;
  SANTA.heading = Math.atan2(tan.x, tan.z);
  DEER.forEach((d, i) => {
    const row = Math.floor(i / 2),
      side = i % 2 ? 1 : -1;
    const uu = clamp(u + 0.006 + row * 0.0042, 0, 0.999);
    const q = F.curve.getPointAt(uu),
      tq = F.curve.getTangentAt(uu);
    const rx = Math.cos(Math.atan2(tq.x, tq.z)) * side * 0.55,
      rz = -Math.sin(Math.atan2(tq.x, tq.z)) * side * 0.55;
    d.x = q.x + rx;
    d.z = q.z + rz;
    d.y = q.y - 0.4 + Math.sin(t * 6 + i) * 0.08;
    d.heading = Math.atan2(tq.x, tq.z);
    d.vx = tq.x * 8;
    d.vz = tq.z * 8;
    writeDeer(d, t);
  });
  RRIG.flush();
  for (let k = times(240); k > 0; k--)
    fx(
      p.x + rnd(-0.6, 0.6),
      p.y + rnd(-0.2, 0.3),
      p.z + rnd(-0.6, 0.6),
      rnd(-0.3, 0.3),
      rnd(-0.6, -0.1),
      rnd(-0.3, 0.3),
      C(pick(['#ffd27a', '#ffffff', '#ffb0b0'])).multiplyScalar(2.5),
      rnd(0.15, 0.3),
      rnd(1.2, 2.2),
      0.3,
      0.4,
    );
}
function showEndCard() {
  GAME.mode = 'ending';
  if (IS_TOUCH) $('#touch').hidden = true;
  const m = Math.floor(GAME.elapsed / 60),
    s = Math.floor(GAME.elapsed % 60);
  $('#stTime').textContent = `${m}:${String(s).padStart(2, '0')}`;
  $('#stGifts').textContent = `${GAME.delivered}`;
  $('#stDeer').textContent = `${GAME.deerHome}`;
  $('#stImps').textContent = `${GAME.impsTagged}`;
  $('#end').hidden = false;
  $('#hud').classList.add('off');
  saveProgress(true);
}
export function freeRoam() {
  GAME.mode = 'free';
  if (IS_TOUCH) $('#touch').hidden = false;
  $('#end').hidden = true;
  $('#hud').classList.remove('off', 'cine');
  $('#hint').classList.add('gone');
  SANTA.inSleigh = false;
  SANTA.x = 0;
  SANTA.z = 10.6;
  SANTA.y = 0;
  SANTA.air = false;
  SANTA.heading = Math.PI;
  SANTA.vx = SANTA.vz = 0;
  SLEIGH.g.position.set(SLEIGH_SPOT.x, 0, SLEIGH_SPOT.z);
  SLEIGH.g.rotation.set(0, 0.6, 0);
  DEER.forEach((d) => {
    d.mode = 'home';
    d.fly = 0;
    d.home = true;
    const s = PADDOCK[d.i];
    d.x = s[0];
    d.z = s[1];
    d.y = 0;
    d.vx = d.vz = 0;
  });
  TREE.starMat.emissiveIntensity = 3.2;
  TREE.starMat.color.set('#f0c060');
  TREE.halo.material.opacity = 0.8;
  TREE.rays.material.opacity = 0.32;
  TREE.starLight.intensity = 140;
  GAME.litTarget = 5.6;
  setFireworksOn(true);
  for (const p of PEOPLE) {
    if (p.mode === 'gather') planNext(p);
    p.lookUp = false;
  }
  toast('Christmas Day, 12:01 am', 'Wander as long as you like. The fireworks are on the town.');
}
