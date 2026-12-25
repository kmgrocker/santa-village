// Assemble the town
import { TAU, V3, loadStep, rnd, rng } from '../core/helpers.js';
import { M, PINES, addBoxObs, addCircObs, batchAdd, batchFlush, box, cyl, solidPost, sph } from './layout.js';
import { addBulb, addString, makeMaterials } from './materials.js';
import { buildSky } from './sky.js';
import { buildGround } from './ground.js';
import { buildRow, chapel, clockTower, house } from './buildings.js';
import { buildCanal, buildRink, buildTreeSurrounds, lampPost, snowman, stall, stringPole } from './props.js';
import { buildTree } from './tree.js';
import { finishInstanced } from './instanced.js';
import { buildWeather } from './weather.js';
import { buildEnvironment, buildLights } from './lights.js';
import { buildSleigh } from '../game/sleigh.js';

export async function buildWorld() {
  makeMaterials();
  buildSky();
  buildEnvironment();
  buildLights();
  buildGround();
  await loadStep('Raising the houses');
  // facades around the square
  buildRow({
    axis: 'x',
    front: -34.2,
    from: -68,
    to: 70,
    rot: 0,
    skip: [
      [-28.5, -15.5],
      [-6.5, 6.5],
      [15.5, 28.5],
    ],
  });
  buildRow({ axis: 'x', front: 54.3, from: -68, to: 72, rot: Math.PI });
  buildRow({ axis: 'z', front: -46.3, from: -33.9, to: 37.8, rot: Math.PI / 2, skip: [[-8.2, 4.2]] });
  buildRow({ axis: 'z', front: 52.3, from: -33.9, to: 37.8, rot: -Math.PI / 2 });
  // skyline behind
  buildRow({ axis: 'x', front: -50, from: -86, to: 86, rot: 0, backdrop: true });
  buildRow({ axis: 'x', front: 70, from: -86, to: 90, rot: Math.PI, backdrop: true });
  buildRow({ axis: 'z', front: -62, from: -48, to: 68, rot: Math.PI / 2, backdrop: true });
  buildRow({ axis: 'z', front: 68, from: -48, to: 68, rot: -Math.PI / 2, backdrop: true });
  await loadStep('Winding the Clock Tower');
  clockTower();
  chapel();
  house({
    x: 22,
    z: -34.2,
    rot: 0,
    w: 12,
    d: 11,
    h: 9,
    style: 'brick',
    tint: 0,
    roof: 'side',
    pitch: 0.8,
    door: true,
    shop: { sign: 1, cell: 6 },
  });
  house({
    x: -46.3,
    z: -2,
    rot: Math.PI / 2,
    w: 12,
    d: 11,
    h: 9,
    style: 'timber',
    tint: 5,
    roof: 'front',
    pitch: 0.82,
    door: true,
    shop: { sign: 0, cell: 2, awning: 'R' },
  });
  batchAdd(M.red, cyl(0.26, 0.26, 1.1, 18, 18.2, 0.55, -32.2));
  batchAdd(M.red, sph(0.27, 18.2, 1.1, -32.2).scale(1, 1, 1));
  batchAdd(M.coal, box(0.3, 0.04, 0.06, 18.2, 0.85, -31.95));
  batchAdd(M.snowSoft, sph(0.24, 18.2, 1.28, -32.2).scale(1, 0.35, 1).translate(0, 0.84, 0));
  addCircObs(18.2, -32.2, 0.4);
  solidPost(18.2, -32.2, 0.27, 0, 1.35);
  await loadStep('Setting out the market');
  // Market Row: two facing rows of stalls
  let k = 0;
  for (let zz = -21; zz <= 25; zz += 4.3) {
    if (Math.abs(zz - 1.8) < 2.4) continue;
    stall(37.2, zz, Math.PI / 2, k++);
    stall(47.0, zz + 0.5, -Math.PI / 2, k++);
  }
  stall(-40.2, -13.2, Math.PI / 2, 0, {
    kind: { sign: 'Roast Chestnuts', goods: 'jars', steam: true },
    awning: M.awningR,
  });
  stall(-42.4, 6.2, Math.PI / 2, 0, { kind: { sign: 'Gingerbread', goods: 'ginger' }, awning: M.awningG });
  // lamps around the square and lanes
  for (const z of [-22, -10, 2, 14, 26]) {
    lampPost(-31.5, z);
    lampPost(31.5, z);
  }
  for (const x of [-20, -10, 10, 20]) {
    lampPost(x, 30.5);
  }
  for (const x of [-12, 12]) lampPost(x, -24.5);
  for (const z of [-26, -6, 14, 32]) lampPost(-44.2, z);
  for (const x of [-40, -27, -14, 14, 27, 40]) lampPost(x, 36.6);
  for (const x of [-36, -20, 20, 36]) lampPost(x, 49.2);
  for (const x of [-40, -9, 30, 44]) lampPost(x, -32.8);
  for (const z of [-28, 34]) lampPost(50.2, z);
  // light strings across the lanes
  for (const x of [-40, -28, -16, 16, 28, 40]) {
    const p = stringPole(x, -26.5);
    addString(V3(x - 6, 6.4, -34.3), p, 0.9, 0.38, 'multi');
    addString(p, V3(x + 6, 6.4, -34.3), 0.9, 0.38, 'warm');
  }
  for (const z of [-20, -4, 12, 26]) {
    const p = stringPole(-35.4, z);
    addString(V3(-46.4, 6.2, z - 6), p, 0.9, 0.38, 'warm');
    addString(p, V3(-46.4, 6.2, z + 6), 0.9, 0.38, 'multi');
  }
  for (let zz = -21; zz <= 25; zz += 4.3) {
    if (Math.abs(zz - 1.8) < 2.4) continue;
    addString(V3(38.7, 2.9, zz), V3(45.5, 2.9, zz + 2.4), 0.45, 0.34, 'multi');
    addString(V3(45.5, 2.9, zz + 2.4), V3(38.7, 2.9, zz + 4.3), 0.45, 0.34, 'warm');
  }
  for (const x of [-36, -24, -12, 12, 24, 36]) {
    const p = stringPole(x + 3, 49.0, 4.6);
    addString(V3(x - 3, 6.2, 54.4), p, 0.8, 0.38, 'warm');
    addString(p, V3(x + 9, 6.2, 54.4), 0.8, 0.38, 'multi');
  }
  await loadStep('Dressing the Great Fir');
  buildTree();
  buildTreeSurrounds();
  buildRink();
  buildCanal();
  snowman(-20, 15.5, 0.6);
  snowman(23, -16.5, -0.4, false);
  snowman(-6.5, 30.8, 0.2);
  snowman(30, 33.5, -0.9, false);
  for (const [x, z, s] of [
    [-43.2, -9.5, 2.6],
    [-43.0, 5.5, 2.4],
    [26.5, -31.6, 2.8],
    [-38, 30.5, 3.0],
    [-30, 52.9, 3.3],
    [8, 52.9, 3.0],
    [44, 52.9, 3.2],
    [-44, 52.6, 2.6],
  ]) {
    PINES.push({ x, z, s, lit: true });
    addCircObs(x, z, s * 0.3);
  }
  for (const p of PINES)
    if (p.lit) {
      for (let i = 0; i < 46; i++) {
        const t = rng(),
          a = rnd(0, TAU);
        const y = 0.3 + t * 0.95;
        const r = (0.44 - t * 0.38) * 1.02;
        addBulb(p.x + Math.cos(a) * r * p.s, y * p.s, p.z + Math.sin(a) * r * p.s, 'multi', -1, 0.9);
      }
    }
  await loadStep('Hanging the lights');
  buildSleigh();
  addBoxObs(10, -33.4, 20, -28.6, 1.2, { paddock: true });
  finishInstanced();
  buildWeather();
  batchFlush();
}
