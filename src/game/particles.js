// Particles (sparks, fireworks, snow puffs)
import * as THREE from 'three';
import { TAU, clamp, clock, rnd } from '../core/helpers.js';
import { IS_TOUCH } from '../core/quality.js';
import { POINT_SCALE, scene } from '../core/renderer.js';
import { T } from '../world/layout.js';
import { FXU } from '../world/weather.js';

const FX = { n: IS_TOUCH ? 3000 : 6000, i: 0 };
export function buildFX() {
  const n = FX.n;
  FX.pos = new Float32Array(n * 3);
  FX.col = new Float32Array(n * 3);
  FX.size = new Float32Array(n);
  FX.vel = new Float32Array(n * 3);
  FX.life = new Float32Array(n);
  FX.max = new Float32Array(n).fill(1);
  FX.grav = new Float32Array(n);
  FX.drag = new Float32Array(n);
  FX.alpha = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(FX.pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aCol', new THREE.BufferAttribute(FX.col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(FX.size, 1).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aA', new THREE.BufferAttribute(FX.alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uScale: POINT_SCALE, uTex: { value: T.flake }, uTime: FXU.uTime },
    vertexShader: `attribute vec3 aCol; attribute float aSize; attribute float aA; uniform float uScale; uniform float uTime; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(aSize * uScale / -mv.z, 220.0); float tw = 0.75 + 0.25 * sin(uTime * 30.0 + position.x * 13.0 + position.y * 7.0); vC = aCol * aA * tw; }`,
    fragmentShader: `uniform sampler2D uTex; varying vec3 vC; void main(){ float a = texture2D(uTex, gl_PointCoord).a; gl_FragColor = vec4(vC * a, 1.0); }`,
  });
  FX.points = new THREE.Points(g, m);
  FX.points.frustumCulled = false;
  FX.points.renderOrder = 8;
  scene.add(FX.points);
  FX.geo = g;
}
export function fx(x, y, z, vx, vy, vz, c, size, life, grav = 0, drag = 0) {
  const i = FX.i++ % FX.n;
  FX.pos[i * 3] = x;
  FX.pos[i * 3 + 1] = y;
  FX.pos[i * 3 + 2] = z;
  FX.vel[i * 3] = vx;
  FX.vel[i * 3 + 1] = vy;
  FX.vel[i * 3 + 2] = vz;
  FX.col[i * 3] = c.r;
  FX.col[i * 3 + 1] = c.g;
  FX.col[i * 3 + 2] = c.b;
  FX.size[i] = size;
  FX.life[i] = life;
  FX.max[i] = life;
  FX.grav[i] = grav;
  FX.drag[i] = drag;
  FX.dirtyCol = true;
}
export function fxBurst(x, y, z, n, c, speed, size, life, grav = 0, drag = 0) {
  for (let k = 0; k < n; k++) {
    const u = rnd(-1, 1),
      a = rnd(0, TAU),
      r = Math.sqrt(1 - u * u),
      s = speed * rnd(0.55, 1);
    fx(
      x,
      y,
      z,
      Math.cos(a) * r * s,
      u * s,
      Math.sin(a) * r * s,
      c,
      size * rnd(0.7, 1.2),
      life * rnd(0.7, 1.15),
      grav,
      drag,
    );
  }
}
export function fxStep() {
  const n = FX.n;
  for (let i = 0; i < n; i++) {
    if (FX.life[i] <= 0) {
      if (FX.alpha[i] !== 0) FX.alpha[i] = 0;
      continue;
    }
    FX.life[i] -= clock.dt;
    const k = Math.exp(-FX.drag[i] * clock.dt);
    FX.vel[i * 3] *= k;
    FX.vel[i * 3 + 1] = FX.vel[i * 3 + 1] * k - FX.grav[i] * clock.dt;
    FX.vel[i * 3 + 2] *= k;
    FX.pos[i * 3] += FX.vel[i * 3] * clock.dt;
    FX.pos[i * 3 + 1] += FX.vel[i * 3 + 1] * clock.dt;
    FX.pos[i * 3 + 2] += FX.vel[i * 3 + 2] * clock.dt;
    const f = clamp(FX.life[i] / FX.max[i], 0, 1);
    FX.alpha[i] = f * f * (3 - 2 * f);
  }
  FX.geo.attributes.position.needsUpdate = true;
  FX.geo.attributes.aA.needsUpdate = true;
  if (FX.dirtyCol) {
    FX.geo.attributes.aCol.needsUpdate = true;
    FX.geo.attributes.aSize.needsUpdate = true;
    FX.dirtyCol = false;
  }
}
