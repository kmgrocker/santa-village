// ---------- light bulbs (one instanced draw for every bulb in town) ----------
import * as THREE from 'three';
import { C, pick, rng } from '../core/helpers.js';
import { std } from '../core/renderer.js';
import { BULB, LANTERNS, M, STRINGS, T } from './layout.js';

const BULB_COLORS = {
  warm: ['#ffcf7a'],
  gold: ['#ffbf45'],
  multi: ['#ff3b3b', '#ffcf7a', '#3bff7a', '#ffbf45', '#5a8bff', '#ffcf7a'],
  tree: [
    '#ffd38a',
    '#ffd38a',
    '#ffd38a',
    '#ffd38a',
    '#ff3040',
    '#ff3040',
    '#ffb43a',
    '#ffb43a',
    '#40ff80',
    '#5a8cff',
    '#fff2dc',
  ],
};
export function addBulb(x, y, z, kind = 'warm', tier = -1, scale = 1, power = 2.6) {
  const c = C(pick(BULB_COLORS[kind])).multiplyScalar(power);
  BULB.p.push(x, y, z);
  BULB.c.push(c.r, c.g, c.b);
  BULB.t.push(tier);
  BULB.ph.push(rng());
  BULB.s.push(scale);
}
export function addString(a, b, sag, spacing, kind = 'warm', o = {}) {
  STRINGS.push({ a, b, sag, spacing, kind, ...o });
}
export function lanternAt(x, y, z, col = '#ff9a3c') {
  const c = C(col).multiplyScalar(2.1);
  LANTERNS.p.push(x, y, z);
  LANTERNS.c.push(c.r, c.g, c.b);
  LANTERNS.ph.push(rng());
}

// =====================================================================
export function makeMaterials() {
  const nc = (m) => {
    m.userData.noCast = true;
    return m;
  };
  M.plaster = ['#f0e6d2', '#ecd29c', '#d4dfe9', '#edcbbd', '#d3dfc7', '#f5ecdc', '#e3c8a8'].map((c) =>
    std({ map: T.timber, color: c, roughness: 0.93 }),
  );
  M.stone = std({ map: T.stone, bumpMap: T.stoneBump, bumpScale: 1.4, color: '#cfd4de', roughness: 0.95 });
  M.stoneWarm = std({ map: T.stone, bumpMap: T.stoneBump, bumpScale: 1.4, color: '#e8d8c0', roughness: 0.95 });
  M.brick = std({ map: T.brick, bumpMap: T.brickBump, bumpScale: 1.2, roughness: 0.9 });
  M.snow = std({ map: T.snow, bumpMap: T.snowBump, bumpScale: 1.6, roughness: 0.84, envMapIntensity: 0.6 });
  M.snowSoft = std({ color: '#eef4ff', roughness: 0.9 });
  M.cobble = nc(std({ map: T.cobble, bumpMap: T.cobbleBump, bumpScale: 2.6, roughness: 0.86 }));
  M.fascia = std({ color: '#2a1c13', roughness: 0.85 });
  M.wood = std({ map: T.wood, color: '#b08860', roughness: 0.8 });
  M.darkWood = std({ map: T.wood, color: '#5c4232', roughness: 0.82 });
  M.rinkWall = std({ map: T.wood, color: '#8a5a3a', roughness: 0.8, side: THREE.DoubleSide });
  M.doors = ['#2f5a46', '#7d2a2a', '#2c4566', '#5a3b28'].map((c) => std({ map: T.wood, color: c, roughness: 0.6 }));
  M.shutters = ['#2f5a46', '#8a3030', '#365477', '#6a6f78'].map((c) => std({ map: T.wood, color: c, roughness: 0.7 }));
  M.iron = std({ color: '#1b1d24', roughness: 0.45, metalness: 0.7 });
  M.gold = std({ color: '#e2b35c', roughness: 0.28, metalness: 1 });
  M.window = nc(std({ map: T.win, emissiveMap: T.winE, emissive: '#ffffff', emissiveIntensity: 1.35, roughness: 0.2 }));
  M.lampGlass = nc(std({ color: '#ffe2ac', emissive: '#ffb860', emissiveIntensity: 3.6, roughness: 0.3 }));
  M.green = std({ color: '#1d4a2d', roughness: 0.9 });
  M.red = std({ color: '#b3152c', roughness: 0.5 });
  M.coal = std({ color: '#141418', roughness: 0.55 });
  M.carrot = std({ color: '#e2711d', roughness: 0.6 });
  M.ice = nc(
    new THREE.MeshPhysicalMaterial({
      map: T.ice,
      color: '#c6dcf2',
      roughness: 0.08,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
    }),
  );
  M.iceDark = nc(
    new THREE.MeshPhysicalMaterial({
      map: T.ice,
      color: '#7f9cbf',
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.3,
    }),
  );
  M.stained = nc(
    std({ map: T.stained, emissiveMap: T.stained, emissive: '#ffffff', emissiveIntensity: 1.7, roughness: 0.3 }),
  );
  M.rose = nc(std({ map: T.rose, emissiveMap: T.rose, emissive: '#ffffff', emissiveIntensity: 1.7, roughness: 0.3 }));
  M.awningR = std({ map: T.awningR, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
  M.awningG = std({ map: T.awningG, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
  M.dark = nc(std({ color: '#06080e', roughness: 1 }));
  M.clock = nc(
    std({ map: T.clock, emissiveMap: T.clock, emissive: '#ffe2b0', emissiveIntensity: 1.05, roughness: 0.45 }),
  );
  M.wraps = ['#b3152c', '#1f6b43', '#2a4f9a', '#c9a24a', '#7a2f7a', '#e8e2d4'].map((c) =>
    std({ color: c, roughness: 0.55, map: T.fabric }),
  );
  M.ribbon = std({ color: '#f2d27a', roughness: 0.35, metalness: 0.4 });
  M.burlap = std({ map: T.burlap, roughness: 0.95 });
  M.icicle = new THREE.MeshStandardMaterial({
    color: '#d8ecff',
    roughness: 0.12,
    emissive: '#3b5f99',
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.88,
  });
}
