// Weather: snowfall, ground sparkles, chimney smoke and stall steam
import * as THREE from 'three';
import { rnd, rng } from '../core/helpers.js';
import { IS_TOUCH, Q } from '../core/quality.js';
import { POINT_SCALE, PR, scene } from '../core/renderer.js';
import { SMOKE, T } from './layout.js';
import { SKY } from './sky.js';

export const FXU = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: 0.35 } };
export function buildWeather() {
  // falling snow
  {
    const n = Q.snow,
      pos = new Float32Array(n * 3),
      seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([rnd(0, 70), rnd(0, 36), rnd(0, 70)], i * 3);
      seed[i] = rng();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...FXU, uScale: POINT_SCALE, uTex: { value: T.flake } },
      vertexShader: `attribute float aSeed; uniform float uTime; uniform vec3 uCam; uniform float uWind; uniform float uScale; varying float vA;
    void main(){ vec3 B = vec3(70.0, 36.0, 70.0); vec3 p = position;
      p.y = mod(p.y - uTime * (0.7 + aSeed * 0.9), B.y);
      p.x += sin(uTime * 0.6 + aSeed * 40.0) * 0.7 + uTime * uWind;
      p.z += cos(uTime * 0.45 + aSeed * 23.0) * 0.5 + uTime * uWind * 0.3;
      vec3 o = uCam - B * 0.5; o.y = max(uCam.y - 16.0, -2.0);
      p.x = mod(p.x - o.x, B.x) + o.x; p.z = mod(p.z - o.z, B.z) + o.z; p.y += o.y;
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      float d = -mv.z; gl_PointSize = clamp((0.045 + aSeed * 0.05) * uScale / d, 0.0, 26.0);
      vA = smoothstep(0.4, 2.5, d) * smoothstep(36.0, 18.0, d) * 0.9; }`,
      fragmentShader: `uniform sampler2D uTex; varying float vA; void main(){ float a = texture2D(uTex, gl_PointCoord).a * vA; gl_FragColor = vec4(vec3(0.82,0.87,1.0), a); }`,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 6;
    scene.add(p);
  }
  // ground glints
  {
    const n = IS_TOUCH ? 1500 : 3600,
      pos = new Float32Array(n * 3),
      seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([rnd(0, 40), 0.06, rnd(0, 40)], i * 3);
      seed[i] = rng();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { ...FXU, uPR: { value: PR } },
      vertexShader: `attribute float aSeed; uniform float uTime; uniform vec3 uCam; uniform float uPR; varying float vA;
    void main(){ vec3 p = position; vec3 o = uCam - vec3(20.0, 0.0, 20.0); p.x = mod(p.x - o.x, 40.0) + o.x; p.z = mod(p.z - o.z, 40.0) + o.z;
      vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv;
      float f = sin(uTime * (2.0 + aSeed * 3.0) + aSeed * 60.0 + (p.x + p.z) * 0.6); vA = pow(max(f, 0.0), 12.0) * smoothstep(26.0, 6.0, -mv.z);
      gl_PointSize = 2.2 * uPR; }`,
      fragmentShader: `varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(c)); gl_FragColor = vec4(vec3(0.8,0.9,1.0) * a * vA * 2.5, 1.0); }`,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    scene.add(p);
    SKY.glints = m;
  }
  // smoke & steam
  {
    const per = 14,
      n = SMOKE.length * per,
      pos = new Float32Array(n * 3),
      seed = new Float32Array(n),
      kind = new Float32Array(n);
    SMOKE.forEach((s, i) => {
      for (let k = 0; k < per; k++) {
        const j = i * per + k;
        pos.set([s.p.x, s.p.y, s.p.z], j * 3);
        seed[j] = k / per + rnd(0, 0.03);
        kind[j] = s.kind;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...FXU, uScale: POINT_SCALE, uTex: { value: T.glow } },
      vertexShader: `attribute float aSeed; attribute float aKind; uniform float uTime; uniform float uScale; uniform float uWind; varying float vA; varying float vK;
    void main(){ float rate = mix(0.075, 0.32, aKind); float life = fract(uTime * rate + aSeed);
      float rise = mix(8.0, 1.8, aKind);
      vec3 p = position + vec3(life * life * mix(3.0, 0.5, aKind) * (0.6 + uWind) + sin(aSeed * 40.0 + uTime * 0.6) * 0.35 * life, life * rise, cos(aSeed * 23.0 + uTime * 0.5) * 0.45 * life);
      vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
      float sz = mix(1.4, 6.5, life) * mix(1.0, 0.35, aKind); gl_PointSize = min(sz * uScale / -mv.z, 400.0);
      vA = sin(life * 3.14159) * mix(0.085, 0.16, aKind); vK = aKind; }`,
      fragmentShader: `uniform sampler2D uTex; varying float vA; varying float vK; void main(){ float a = texture2D(uTex, gl_PointCoord).a * vA; vec3 c = mix(vec3(0.22,0.25,0.33), vec3(0.85,0.85,0.88), vK); gl_FragColor = vec4(c, a); }`,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 4;
    scene.add(p);
  }
}
