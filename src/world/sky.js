// Sky, moon, stars, distant mountains, forest
import * as THREE from 'three';
import { C, TAU, V3, rnd, rng } from '../core/helpers.js';
import { PR, scene } from '../core/renderer.js';
import { tfbm } from './textures.js';
import { PINES, T } from './layout.js';

export const MOON_DIR = V3(-0.32, 0.5, -0.8).normalize();
export const SKY = {};
export function buildSky() {
  const geo = new THREE.SphereGeometry(900, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uMoon: { value: MOON_DIR }, uGlow: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uMoon; uniform float uGlow; varying vec3 vDir;
  void main(){ vec3 d = normalize(vDir); float h = d.y;
    vec3 zen = vec3(0.004,0.008,0.026), hor = vec3(0.028,0.042,0.105);
    vec3 col = mix(hor, zen, pow(clamp(h,0.0,1.0), 0.42));
    col = mix(col, vec3(0.012,0.016,0.03), smoothstep(0.0,-0.25,h));
    float m = max(dot(d, uMoon), 0.0);
    col += vec3(0.30,0.36,0.52) * pow(m, 60.0) * 0.5 + vec3(0.06,0.08,0.14) * pow(m, 6.0) * 0.35;
    col += vec3(0.07,0.04,0.018) * exp(-abs(h) * 11.0) * (0.55 + uGlow);
    gl_FragColor = vec4(col, 1.0); }`,
  });
  SKY.mesh = new THREE.Mesh(geo, mat);
  SKY.mesh.renderOrder = -10;
  SKY.mesh.frustumCulled = false;
  scene.add(SKY.mesh);
  // stars
  const n = 2600,
    pos = new Float32Array(n * 3),
    sz = new Float32Array(n),
    ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = rnd(0.04, 1),
      a = rnd(0, TAU);
    const r = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * r * 800, u * 800, Math.sin(a) * r * 800], i * 3);
    sz[i] = Math.pow(rng(), 6) * 3.2 + 0.7;
    ph[i] = rng() * 50;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  sg.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  SKY.starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPR: { value: PR } },
    vertexShader: `attribute float aSize; attribute float aPh; uniform float uTime; uniform float uPR; varying float vB;
  void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_Position.z = gl_Position.w * 0.9999;
    vB = (0.55 + 0.45 * sin(uTime * (0.8 + fract(aPh) * 2.5) + aPh)) * smoothstep(0.0, 120.0, position.y);
    gl_PointSize = aSize * uPR; }`,
    fragmentShader: `varying float vB; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(0.85,0.9,1.0) * a * vB * 1.6, 1.0); }`,
  });
  SKY.stars = new THREE.Points(sg, SKY.starMat);
  SKY.stars.frustumCulled = false;
  SKY.stars.renderOrder = -9;
  scene.add(SKY.stars);
  // moon
  const moon = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: T.moon, color: C('#fdfbf2').multiplyScalar(1.6), fog: false, depthWrite: false }),
  );
  moon.scale.setScalar(52);
  SKY.moon = moon;
  scene.add(moon);
  const mg = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: T.glow,
      color: '#9fb6ff',
      fog: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
    }),
  );
  mg.scale.setScalar(260);
  SKY.moonGlow = mg;
  scene.add(mg);
  // mountains: two silhouettes, already "hazed" so fog is off
  const ridge = (radius, base, amp, seed, cLow, cHigh, segs = 240) => {
    const pos = [],
      col = [],
      idx = [];
    const lo = C(cLow),
      hi = C(cHigh);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU;
      const n = tfbm((i / segs) * 9 + seed, seed, 9, 5);
      const h = base + Math.pow(n, 1.6) * amp;
      const x = Math.cos(a) * radius,
        z = Math.sin(a) * radius;
      pos.push(x, -20, z, x, h, z);
      col.push(lo.r, lo.g, lo.b, hi.r, hi.g, hi.b);
      if (i < segs) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }),
    );
    m.renderOrder = -8;
    scene.add(m);
    return m;
  };
  ridge(560, 20, 190, 3.1, '#0c1630', '#3d5480');
  ridge(330, 6, 70, 7.7, '#070d1f', '#1b2a4c');
  // hillside village lights
  const hl = [],
    hc = [];
  for (let i = 0; i < 520; i++) {
    const a = rnd(0, TAU),
      r = rnd(240, 320);
    const n = tfbm((((a / TAU) * 240) / 240) * 9 + 7.7, 7.7, 9, 5);
    const top = 6 + Math.pow(n, 1.6) * 70;
    const y = rnd(2, Math.max(4, top * 0.5));
    hl.push(Math.cos(a) * r * (330 / 330), y, Math.sin(a) * r);
    const c = C(rng() < 0.85 ? '#ffb45a' : '#ffe0a8').multiplyScalar(rnd(0.5, 1.4));
    hc.push(c.r, c.g, c.b);
  }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute(hl, 3));
  hg.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3));
  const hp = new THREE.Points(
    hg,
    new THREE.PointsMaterial({
      size: 2.2,
      sizeAttenuation: false,
      vertexColors: true,
      fog: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  hp.renderOrder = -7;
  scene.add(hp);
  // forest ring of snowy firs
  for (let i = 0; i < 560; i++) {
    const a = rnd(0, TAU),
      r = rnd(95, 200);
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    PINES.push({ x, z, s: rnd(5, 13), lit: false });
  }
}
