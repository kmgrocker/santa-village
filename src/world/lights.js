// Lights
import * as THREE from 'three';
import { C, TAU, rnd } from '../core/helpers.js';
import { Q } from '../core/quality.js';
import { renderer, scene } from '../core/renderer.js';
import { MOON_DIR } from './sky.js';

const LIGHTS = {};
export function buildLights() {
  LIGHTS.hemi = new THREE.HemisphereLight('#4a68a8', '#2a3044', 2.1);
  scene.add(LIGHTS.hemi);
  const moon = new THREE.DirectionalLight('#c2d2ff', 1.45);
  moon.castShadow = true;
  moon.shadow.mapSize.set(Q.shadow, Q.shadow);
  const sc = moon.shadow.camera;
  sc.left = -42;
  sc.right = 42;
  sc.top = 42;
  sc.bottom = -42;
  sc.near = 1;
  sc.far = 260;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.035;
  scene.add(moon);
  scene.add(moon.target);
  LIGHTS.moon = moon;
  const warm = (x, y, z, i = 10, d = 18) => {
    const l = new THREE.PointLight('#ffa64d', i, d, 1.8);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };
  LIGHTS.bakery = warm(-43.5, 3.2, -2, 18, 16);
  LIGHTS.chestnut = warm(-40.2, 1.8, -12.3, 14, 12);
  LIGHTS.market1 = warm(42, 3.2, -8, 16, 18);
  LIGHTS.market2 = warm(42, 3.2, 14, 16, 18);
  LIGHTS.bridge = warm(0, 3.8, 43, 18, 18);
  LIGHTS.chapel = warm(-22, 3.0, -30, 12, 14);
  LIGHTS.post = warm(22, 3.0, -31, 12, 14);
}
export function updateShadowFocus(cx, cz) {
  const m = LIGHTS.moon;
  const texel = 84 / Q.shadow;
  const x = Math.round(cx / texel) * texel,
    z = Math.round(cz / texel) * texel;
  m.target.position.set(x, 0, z);
  m.position.set(x + MOON_DIR.x * 120, MOON_DIR.y * 120, z + MOON_DIR.z * 120);
  m.target.updateMatrixWorld();
}

// Environment map for glossy things (ornaments, ice, Santa's buckle)
export function buildEnvironment() {
  const es = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.05,0.07,0.14), vec3(0.01,0.015,0.04), clamp(h,0.0,1.0)); c = mix(c, vec3(0.16,0.18,0.24), smoothstep(0.0,-0.3,h)); gl_FragColor = vec4(c,1.0); }`,
    }),
  );
  es.add(sky);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(rnd(3, 7), rnd(1.5, 4)),
      new THREE.MeshBasicMaterial({ color: C('#ffb060').multiplyScalar(rnd(1, 3)), side: THREE.DoubleSide }),
    );
    m.position.set(Math.cos(a) * 40, rnd(-2, 8), Math.sin(a) * 40);
    m.lookAt(0, 0, 0);
    es.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(es, 0.04).texture;
  pm.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.7;
}
