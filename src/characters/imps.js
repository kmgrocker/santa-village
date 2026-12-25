// Snow Imps
import * as THREE from 'three';
import { C, TAU, rnd } from '../core/helpers.js';
import { scene, std, withRim } from '../core/renderer.js';
import { T } from '../world/layout.js';
import { modelParts } from '../core/models.js';
import { S0 } from './rig.js';

export function buildImp() {
  const g = new THREE.Group();
  scene.add(g);
  const snow = withRim(std({ color: '#f4f8ff', roughness: 0.55, emissive: '#6f98ff', emissiveIntensity: 0.18 }), 1.6);
  const ice = std({
    color: '#bfe2ff',
    roughness: 0.1,
    emissive: '#4a8cff',
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.9,
  });
  const eye = std({ color: '#bff6ff', emissive: '#6ff0ff', emissiveIntensity: 5 });
  const add = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const head = new THREE.Group();
  head.position.y = 0.7;
  g.add(head);
  const model = modelParts('imp');
  if (model) {
    // node names are material_place
    snow.vertexColors = true;
    const mats = {
      snow,
      ice,
      eye: std({ color: '#9ff0ff', emissive: '#5fe4ff', emissiveIntensity: 1.6 }),
      dark: std({ color: '#16203a', roughness: 0.5 }),
      teeth: std({ color: '#ffffff', roughness: 0.4, side: THREE.DoubleSide }),
      scarf: withRim(std({ color: '#7a2f6a', map: T.fabric, roughness: 0.9, vertexColors: true })),
    };
    for (const [name, geo] of Object.entries(model)) {
      const [mat, place] = name.split('_');
      const m = add(geo, mats[mat]);
      if (place === 'head') head.add(m);
    }
  } else codeImp(add, head, { snow, ice, eye });
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: T.glow,
      color: C('#7fb0ff').multiplyScalar(1.5),
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.setScalar(2.2);
  glow.position.y = 0.55;
  g.add(glow);
  return {
    g,
    head,
    glow,
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    vz: 0,
    heading: 0,
    hits: 0,
    stun: 0,
    gone: 0,
    gift: null,
    path: null,
    pi: 0,
    phase: rnd(0, TAU),
    giggleT: rnd(2, 6),
    goal: null, // the gift it is after
    stealT: 0,
    rush: 0,
  };
}

// the code-made imp, used when the model is missing
function codeImp(add, head, { snow, ice, eye }) {
  add(S0(0.3, 18, 14).scale(1, 0.9, 1).translate(0, 0.32, 0), snow);
  const hm = new THREE.Mesh(S0(0.22, 18, 14), snow);
  hm.castShadow = true;
  head.add(hm);
  for (const s of [1, -1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36, 7).translate(0, 0.18, 0), ice);
    ear.position.set(s * 0.13, 0.12, 0);
    ear.rotation.z = -s * 0.75;
    head.add(ear);
    const e = new THREE.Mesh(S0(0.038, 10, 8).scale(1, 1.3, 0.6), eye);
    e.position.set(s * 0.075, 0.03, 0.19);
    head.add(e);
    add(S0(0.075, 10, 8).translate(s * 0.31, 0.38, 0.05), snow);
  }
  const grin = new THREE.Mesh(
    new THREE.TorusGeometry(0.07, 0.012, 6, 14, Math.PI).rotateZ(Math.PI),
    std({ color: '#1a2a44' }),
  );
  grin.position.set(0, -0.05, 0.2);
  head.add(grin);
}
