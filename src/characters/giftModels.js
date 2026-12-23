// Gift models (instanced) and beacons
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C } from '../core/helpers.js';
import { scene, std, withRim } from '../core/renderer.js';
import { M, T, box } from '../world/layout.js';
import { S0, WHITE, ZERO_M } from './rig.js';

export const GIFTV = {};
export function buildGiftMeshes(n) {
  const wrapM = withRim(std({ map: T.fabric, roughness: 0.5 }), 0.6);
  GIFTV.box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wrapM, n);
  const rib = mergeGeometries(
    [
      new THREE.BoxGeometry(1.02, 1.02, 0.16),
      new THREE.BoxGeometry(0.16, 1.02, 1.02),
      new THREE.TorusGeometry(0.16, 0.05, 6, 14).rotateY(0.7).translate(0.12, 0.6, 0),
      new THREE.TorusGeometry(0.16, 0.05, 6, 14).rotateY(-0.7).translate(-0.12, 0.6, 0),
    ].map((g) => g.toNonIndexed()),
  );
  GIFTV.rib = new THREE.InstancedMesh(rib, std({ roughness: 0.3, metalness: 0.35 }), n);
  const bg = mergeGeometries([
    new THREE.PlaneGeometry(1.4, 1).translate(0, 0.5, 0),
    new THREE.PlaneGeometry(1.4, 1).rotateY(Math.PI / 2).translate(0, 0.5, 0),
  ]);
  GIFTV.beam = new THREE.InstancedMesh(
    bg,
    new THREE.MeshBasicMaterial({
      map: T.beam,
      color: C('#ffcf6a').multiplyScalar(1.6),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
    n,
  );
  for (const m of [GIFTV.box, GIFTV.rib, GIFTV.beam]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      m.setMatrixAt(i, ZERO_M);
      m.setColorAt(i, WHITE);
    }
    scene.add(m);
  }
  GIFTV.box.castShadow = true;
  GIFTV.beam.renderOrder = 7;
}
export function makeProp(kind) {
  let m;
  if (kind === 'violin') {
    m = new THREE.Group();
    const body = new THREE.Mesh(S0(0.1, 12, 10).scale(0.75, 1.25, 0.32), std({ color: '#8a3a16', roughness: 0.35 }));
    body.position.set(0, 0, 0);
    m.add(body);
    const neck = new THREE.Mesh(box(0.03, 0.26, 0.025), std({ color: '#1a120c' }));
    neck.position.set(0, 0.22, 0);
    m.add(neck);
  }
  if (kind === 'lantern') {
    m = new THREE.Group();
    const glass = new THREE.Mesh(box(0.13, 0.18, 0.13), M.lampGlass);
    m.add(glass);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.08, 4).rotateY(Math.PI / 4).translate(0, 0.13, 0),
      M.iron,
    );
    m.add(cap);
    const gl = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: T.glow,
        color: C('#ffb060').multiplyScalar(1.4),
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    gl.scale.setScalar(1.6);
    m.add(gl);
  }
  m.matrixAutoUpdate = false;
  scene.add(m);
  return m;
}
