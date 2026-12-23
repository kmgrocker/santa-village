// Ground, plaza, decals
import * as THREE from 'three';
import { TAU, rnd, rng } from '../core/helpers.js';
import { scene, std } from '../core/renderer.js';
import { M, RINK, T, TREE, batchAdd, planarUV, trs } from './layout.js';

export function buildGround() {
  const g = new THREE.PlaneGeometry(900, 900, 1, 1).rotateX(-Math.PI / 2);
  planarUV(g, 5, 5);
  const ground = new THREE.Mesh(g, M.snow);
  ground.receiveShadow = true;
  scene.add(ground);
  for (const r of [
    { x0: -46.5, z0: -34.6, x1: 52.5, z1: 37.95 },
    { x0: -46.5, z0: 48.05, x1: 52.5, z1: 54.3 },
  ]) {
    const p = new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0)
      .rotateX(-Math.PI / 2)
      .translate((r.x0 + r.x1) / 2, 0.012, (r.z0 + r.z1) / 2);
    planarUV(p, 4, 4);
    batchAdd(M.cobble, p);
  }
  // soft snow patches on the cobbles
  const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const pm = std({
    map: T.snowPatch,
    transparent: true,
    depthWrite: false,
    roughness: 0.86,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const pts = [];
  for (let i = 0; i < 110; i++) {
    const x = rnd(-45, 51),
      z = rng() < 0.85 ? rnd(-33.5, 37.5) : rnd(48.4, 53.6);
    if (Math.hypot(x - TREE.x, z - TREE.z) < 9 || Math.hypot(x - RINK.x, z - RINK.z) < 8.3) continue;
    pts.push([x, z, rnd(2.5, 7)]);
  }
  // heavier drifts along edges
  for (let x = -45; x < 52; x += rnd(3, 6)) {
    pts.push([x, -33.4 + rnd(0, 0.8), rnd(3, 6)]);
    pts.push([x, 37.2 - rnd(0, 0.6), rnd(2.5, 5)]);
  }
  for (let z = -33; z < 37; z += rnd(3, 6)) {
    pts.push([-45 + rnd(0, 0.8), z, rnd(3, 6)]);
    pts.push([51 - rnd(0, 0.8), z, rnd(3, 6)]);
  }
  const im = new THREE.InstancedMesh(pg, pm, pts.length);
  pts.forEach(([x, z, s], i) => {
    im.setMatrixAt(i, trs(x, 0.02 + i * 0.00004, z, 0, rnd(0, TAU), 0, s, 1, s * rnd(0.6, 1)));
  });
  im.receiveShadow = true;
  scene.add(im);
}
