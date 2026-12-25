// The sleigh (crashed at the Clock Tower; flies at midnight)
import * as THREE from 'three';
import { C, TAU, V3, rnd } from '../core/helpers.js';
import { scene, std, withRim } from '../core/renderer.js';
import { modelParts } from '../core/models.js';
import { DRIFTS, M, SLEIGH_SPOT, T, addCircObs, box, solidPost, trs } from '../world/layout.js';

export const SLEIGH = {};
export function buildSleigh() {
  const g = new THREE.Group();
  scene.add(g);
  const lac = withRim(
    new THREE.MeshPhysicalMaterial({ color: '#9a0f24', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }),
    0.6,
  );
  const gold = std({ color: '#f0c062', metalness: 1, roughness: 0.22, envMapIntensity: 1.4 });
  const velvet = new THREE.MeshPhysicalMaterial({
    color: '#1d4a32',
    roughness: 0.7,
    sheen: 1,
    sheenColor: C('#4aa070'),
  });
  const add = (geo, mat) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const model = modelParts('sleigh');
  if (model) {
    // node names start with the material they want
    lac.vertexColors = velvet.vertexColors = true;
    const wood = std({ map: T.wood, color: '#6a4a34', roughness: 0.7, vertexColors: true });
    const mats = { lacquer: lac, gold, velvet, wood, lamp: M.lampGlass };
    for (const [name, geo] of Object.entries(model)) add(geo, mats[name.split('_')[0]]);
  } else codeSleigh(add, { lac, gold, velvet });
  SLEIGH.g = g;
  g.position.set(SLEIGH_SPOT.x, -0.18, SLEIGH_SPOT.z);
  g.rotation.set(0.08, 0.6, 0.24);
  SLEIGH.crashed = true;
  // crash site: snow heaped against the runners, a torn sack
  for (let i = 0; i < 9; i++)
    DRIFTS.push(
      trs(
        SLEIGH_SPOT.x + rnd(-2, 2),
        0.02,
        SLEIGH_SPOT.z + rnd(-1.6, 1.6),
        0,
        rnd(0, TAU),
        0,
        rnd(0.7, 1.4),
        rnd(0.25, 0.5),
        rnd(0.6, 1.1),
      ),
    );
  addCircObs(SLEIGH_SPOT.x, SLEIGH_SPOT.z, 2.0);
  for (const d of [-1.1, 0, 1.1])
    solidPost(SLEIGH_SPOT.x + Math.sin(0.6) * d, SLEIGH_SPOT.z + Math.cos(0.6) * d, 0.75, 0, 1.3);
}

// the code-made sleigh, used when the model is missing
function codeSleigh(add, { lac, gold, velvet }) {
  const s = new THREE.Shape();
  s.moveTo(-1.5, 0.35);
  s.lineTo(-1.6, 1.25);
  s.quadraticCurveTo(-1.64, 1.6, -1.32, 1.52);
  s.lineTo(-0.6, 1.06);
  s.quadraticCurveTo(0.2, 0.95, 0.9, 1.0);
  s.quadraticCurveTo(1.55, 1.05, 1.7, 1.45);
  s.quadraticCurveTo(1.86, 1.78, 1.55, 1.78);
  s.quadraticCurveTo(1.33, 1.72, 1.45, 1.5);
  s.quadraticCurveTo(1.35, 0.55, 0.9, 0.35);
  s.lineTo(-1.5, 0.35);
  const body = new THREE.ExtrudeGeometry(s, {
    depth: 1.5,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
    curveSegments: 18,
  });
  body.translate(0, 0, -0.75);
  body.rotateY(-Math.PI / 2);
  add(body, lac);
  for (const sx of [-0.8, 0.8]) {
    const trim = [
      [-1.55, 1.3],
      [-1.35, 1.5],
      [-0.6, 1.08],
      [0.2, 0.98],
      [0.9, 1.02],
      [1.5, 1.3],
      [1.72, 1.6],
      [1.52, 1.75],
    ].map(([z, y]) => V3(sx, y, z));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trim), 40, 0.035, 6), gold);
    const run = [
      [-1.75, 0.22],
      [-1.2, 0.0],
      [1.2, 0.0],
      [1.75, 0.1],
      [2.05, 0.45],
      [1.95, 0.76],
      [1.74, 0.64],
    ].map(([z, y]) => V3(sx * 0.75, y, z));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), 40, 0.05, 8), gold);
    for (const z of [-1.0, 0.0, 1.0])
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 6).translate(sx * 0.75, 0.2, z), gold);
  }
  add(box(1.3, 0.24, 0.95, 0, 1.12, -0.55), velvet);
  add(box(1.3, 0.62, 0.16, 0, 1.4, -1.1), velvet);
  add(box(0.16, 0.24, 0.16, 0.65, 1.95, 1.55), M.lampGlass);
}
