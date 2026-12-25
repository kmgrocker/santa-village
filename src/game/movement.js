// Santa movement, footprints
import * as THREE from 'three';
import { C, clock, damp, dampAngle, rnd, rng, times } from '../core/helpers.js';
import { scene } from '../core/renderer.js';
import { RINK, T, TREE, trs } from '../world/layout.js';
import { FXU } from '../world/weather.js';
import { ZERO_M } from '../characters/rig.js';
import { SANTA } from '../characters/santa.js';
import { floorY, groundY, inWalk, resolveAgent } from '../sim/navigation.js';
import { _nb, neighbours } from '../sim/crowd.js';
import { fx } from './particles.js';
import { autoWalkDir, stopAutoWalk } from './autoWalk.js';
import { AUDIO } from '../audio/audio.js';
import { INPUT, readInput } from '../core/input.js';
import { CAM } from '../ui/camera.js';
import { HANDOVER, handoverLocked, handoverWalk } from './handover.js';

const FOOT = { n: 220, i: 0 };
export function buildFootprints() {
  const g = new THREE.PlaneGeometry(0.2, 0.34).rotateX(-Math.PI / 2);
  const born = new Float32Array(FOOT.n).fill(-999);
  g.setAttribute('aBorn', new THREE.InstancedBufferAttribute(born, 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: FXU.uTime, uTex: { value: T.print } },
    vertexShader: `attribute float aBorn; uniform float uTime; varying vec2 vUv; varying float vA; void main(){ vUv = uv; vA = 0.42 * (1.0 - smoothstep(25.0, 60.0, uTime - aBorn)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uTex; varying vec2 vUv; varying float vA; void main(){ vec4 t = texture2D(uTex, vUv); gl_FragColor = vec4(t.rgb * 0.55, t.a * vA); }`,
  });
  FOOT.mesh = new THREE.InstancedMesh(g, m, FOOT.n);
  for (let i = 0; i < FOOT.n; i++) FOOT.mesh.setMatrixAt(i, ZERO_M);
  FOOT.mesh.frustumCulled = false;
  FOOT.mesh.renderOrder = 3;
  scene.add(FOOT.mesh);
  FOOT.born = born;
}
function footprint(x, z, heading, side) {
  const i = FOOT.i++ % FOOT.n;
  const ox = Math.cos(heading) * 0.13 * side,
    oz = -Math.sin(heading) * 0.13 * side;
  FOOT.mesh.setMatrixAt(i, trs(x + ox, groundY(x, z) + 0.05, z + oz, 0, heading, 0));
  FOOT.mesh.instanceMatrix.needsUpdate = true;
  FOOT.born[i] = clock.time;
  FOOT.mesh.geometry.attributes.aBorn.needsUpdate = true;
}
// ---- jumping ----
const GRAVITY = 15,
  JUMP = 6.1; // about 1.2 m high: over a bench, not over the canal wall
export function jump() {
  if (!SANTA.inSleigh && !HANDOVER.on) SANTA.jumpT = 0.15;
}
function puff(n, up) {
  for (let i = 0; i < n; i++)
    fx(SANTA.x, SANTA.y + 0.08, SANTA.z, rnd(-1.5, 1.5), rnd(0.3, up), rnd(-1.5, 1.5), C('#e8f0ff'), 0.1, 0.45, 4, 2);
}
export function santaHeight() {
  const S = SANTA,
    dt = clock.dt;
  S.jumpT -= dt;
  S.landT -= dt;
  const floor = floorY(S.x, S.z, S.y);
  if (!S.air) {
    if (S.jumpT > 0) {
      S.air = true;
      S.vy = JUMP;
      S.jumpT = 0;
      AUDIO.whoosh();
      puff(6, 0.9);
    } else if (S.y > floor + 0.1) {
      S.air = true; // walked off an edge
      S.vy = 0;
    } else S.y = floor;
  }
  if (!S.air) return;
  S.vy -= GRAVITY * dt;
  S.y += S.vy * dt;
  if (S.y > floor || S.vy > 0) return;
  if (S.vy < -3) {
    S.landT = 0.16;
    AUDIO.step(S.ice ? 'ice' : 'snow');
    puff(10, 1.4);
  }
  S.y = floor;
  S.vy = 0;
  S.air = false;
}
let stepPhasePrev = 0,
  footSide = 1;
export function santaStep() {
  const S = SANTA;
  if (S.inSleigh) return;
  if (S.act) {
    S.actT -= clock.dt;
    if (S.actT <= 0) S.act = null;
  }
  readInput();
  const cfx = -Math.sin(CAM.yaw),
    cfz = -Math.cos(CAM.yaw),
    rx = -cfz,
    rz = cfx;
  const busy = S.act === 'pick' || S.act === 'ho';
  const maxSp = busy ? 0.6 : INPUT.run ? 5.6 : 3.2;
  let dvx = (cfx * INPUT.y + rx * INPUT.x) * maxSp,
    dvz = (cfz * INPUT.y + rz * INPUT.x) * maxSp;
  if (Math.hypot(INPUT.x, INPUT.y) > 0.2) stopAutoWalk();
  const auto = autoWalkDir();
  if (auto) {
    const v = busy ? 0.6 : 4.4;
    dvx = auto[0] * v;
    dvz = auto[1] * v;
  }
  // while a gift changes hands Santa stands still; afterwards the player may walk off at any time
  const led = handoverWalk();
  S.wantsToGo = !handoverLocked() && Math.hypot(INPUT.x, INPUT.y) > 0.2;
  if (led) [dvx, dvz] = led;
  const onIce = S.y < 0.3 && Math.hypot(S.x - RINK.x, S.z - RINK.z) < RINK.r - 0.2;
  S.ice = onIce;
  const k = S.air && !led ? 3 : onIce && !led ? (Math.hypot(dvx, dvz) > 0.1 ? 1.6 : 0.5) : 11;
  S.vx = damp(S.vx, dvx, k, clock.dt);
  S.vz = damp(S.vz, dvz, k, clock.dt);
  S.x += S.vx * clock.dt;
  S.z += S.vz * clock.dt;
  // nudge through the crowd
  for (const q of neighbours(S.x, S.z, _nb)) {
    if (q.pose === 'sit' || q.hidden) continue;
    const dx = S.x - q.x,
      dz = S.z - q.z,
      d = Math.hypot(dx, dz);
    const R = 0.42 + 0.3 * q.scale;
    if (d < R && d > 1e-4) {
      S.x += (dx / d) * (R - d) * 0.5;
      S.z += (dz / d) * (R - d) * 0.5;
    }
  }
  resolveAgent(S, 0.42, 'santa');
  santaHeight();
  const sp = Math.hypot(S.vx, S.vz);
  if (led) S.heading = dampAngle(S.heading, led[2], 9, clock.dt);
  else if (Math.hypot(dvx, dvz) > 0.2) S.heading = dampAngle(S.heading, Math.atan2(dvx, dvz), onIce ? 3 : 10, clock.dt);
  // footsteps
  if (sp > 0.6 && !onIce && !S.air && S.y < groundY(S.x, S.z) + 0.05) {
    const ph = Math.floor(S.phase / Math.PI);
    if (ph !== stepPhasePrev) {
      stepPhasePrev = ph;
      footSide *= -1;
      footprint(S.x, S.z, S.heading, footSide);
      const nearCobble = inWalk(S.x, S.z, 0) ? 'stone' : 'snow';
      AUDIO.step(Math.hypot(S.x - TREE.x, S.z - TREE.z) < 8.6 ? 'snow' : nearCobble);
      if (INPUT.run && rng() < 0.5)
        fx(S.x, 0.1, S.z, rnd(-0.6, 0.6), rnd(0.6, 1.4), rnd(-0.6, 0.6), C('#e8f0ff'), 0.1, 0.5, 4, 2);
    }
  } else if (onIce && !S.air && sp > 1 && times(6)) AUDIO.step('ice');
}
