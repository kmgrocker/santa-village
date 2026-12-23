// A soft ring on the ground under each person who is waiting for a gift in the sack.
import * as THREE from 'three';
import { clock } from '../core/helpers.js';
import { scene } from '../core/renderer.js';
import { groundY } from '../sim/navigation.js';
import { GAME } from './state.js';

const rings = [];
export function buildOwnerRings() {
  const geo = new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 } },
      vertexShader: `varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vP;
        void main(){
          float r = length(vP), w = 0.045;
          float line = smoothstep(w, 0.0, abs(r - 0.56));
          float wave = fract(uTime * 0.55);
          float ripple = smoothstep(0.09, 0.0, abs(r - mix(0.56, 0.98, wave))) * (1.0 - wave);
          float fill = 0.22 * smoothstep(0.56, 0.1, r);
          gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.86, 0.5), 0.55) * 1.15, clamp(line + ripple * 0.7 + fill, 0.0, 1.0) * 0.9);
        }`,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 4;
    mesh.visible = false;
    scene.add(mesh);
    rings.push(mesh);
  }
}
export function ownerRingStep() {
  const on = GAME.mode === 'play' || GAME.mode === 'free';
  rings.forEach((m, k) => {
    const g = on ? GAME.sack[k] : null;
    m.visible = !!g && !g.owner.hidden;
    if (!m.visible) return;
    m.position.set(g.owner.x, groundY(g.owner.x, g.owner.z) + 0.07, g.owner.z);
    m.material.uniforms.uColor.value.set(g.wrap);
    m.material.uniforms.uTime.value = clock.time;
  });
}
