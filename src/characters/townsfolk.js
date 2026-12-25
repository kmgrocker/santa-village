// Townsfolk
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, TAU, clamp, clock, damp, lerp, pick, rnd, rng } from '../core/helpers.js';
import { std, withRim } from '../core/renderer.js';
import { modelParts } from '../core/models.js';
import { T } from '../world/layout.js';
import { MOON_DIR } from '../world/sky.js';
import { S0, _mB, _mL, _mT, _pp, _qq, _ss, composeTo, paint } from './rig.js';
import { CrowdRig } from './crowdRig.js';
import { coarse } from './simplify.js';
import { solveArm } from './reach.js';
import { voiceLevel } from '../audio/voice.js';

const HIP_Y = 0.86,
  HIP_X = 0.095,
  SH_Y = 1.34,
  SH_X = 0.215,
  NECK_Y = 1.44;
const KNEE = -0.4, // below the hip
  ELBOW = -0.27; // below the shoulder
const HC = [0, 0.135, 0.01];
const COAT_PROFILE = [
  [0.0, 0.555],
  [0.255, 0.56],
  [0.262, 0.62],
  [0.246, 0.8],
  [0.223, 0.98],
  [0.209, 1.12],
  [0.206, 1.24],
  [0.19, 1.33],
  [0.14, 1.4],
  [0.075, 1.445],
  [0.0, 1.455],
];
export const profR = (prof, y) => {
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1],
      [r1, y1] = prof[i];
    if (y <= y1) return lerp(r0, r1, (y - y0) / Math.max(1e-4, y1 - y0));
  }
  return 0;
};
function personGeos() {
  const G = {};
  const [hx, hy, hz] = HC;
  G.coat = new THREE.LatheGeometry(
    COAT_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)),
    22,
  ).scale(1, 1, 0.82);
  G.coat.computeVertexNormals();
  G.buttons = mergeGeometries(
    [1.2, 1.02, 0.84].map((y) => S0(0.018, 8, 6).translate(0, y, profR(COAT_PROFILE, y) * 0.82 + 0.004)),
  );
  G.thigh = new THREE.CapsuleGeometry(0.072, 0.34, 4, 10).translate(0, -0.21, 0);
  G.shin = new THREE.CapsuleGeometry(0.068, 0.27, 4, 10).translate(0, -0.14, 0);
  G.boot = mergeGeometries([
    new THREE.CylinderGeometry(0.082, 0.078, 0.16, 12).translate(0, -0.71, 0),
    S0(0.09, 12, 8).scale(0.95, 0.62, 1.55).translate(0, -0.808, 0.045),
  ]);
  G.upperArm = new THREE.CapsuleGeometry(0.066, 0.2, 4, 10).translate(0, -0.15, 0);
  G.foreArm = new THREE.CapsuleGeometry(0.063, 0.2, 4, 10).translate(0, -0.12, 0);
  G.mitten = mergeGeometries([
    S0(0.064, 12, 9).scale(0.9, 1.15, 0.82).translate(0, -0.575, 0),
    S0(0.028, 8, 6).translate(0, -0.55, 0.045),
  ]);
  G.head = mergeGeometries([
    S0(0.132, 22, 16).scale(1, 1.06, 1).translate(hx, hy, hz),
    S0(0.03, 8, 6).scale(0.5, 1, 0.8).translate(0.13, hy, hz),
    S0(0.03, 8, 6).scale(0.5, 1, 0.8).translate(-0.13, hy, hz),
    new THREE.CylinderGeometry(0.055, 0.06, 0.14, 10),
  ]);
  const dark = C('#1a120c'),
    white = C('#ffffff'),
    nose = C('#e09a8c'),
    cheek = C('#f0a6a0'),
    mouth = C('#7a2a2a'),
    brow = C('#3a2a1e');
  G.face = mergeGeometries([
    paint(S0(0.017, 10, 8).translate(hx - 0.046, hy + 0.018, hz + 0.118), dark),
    paint(S0(0.017, 10, 8).translate(hx + 0.046, hy + 0.018, hz + 0.118), dark),
    paint(S0(0.0055, 6, 4).translate(hx - 0.04, hy + 0.026, hz + 0.133), white),
    paint(S0(0.0055, 6, 4).translate(hx + 0.052, hy + 0.026, hz + 0.133), white),
    paint(S0(0.025, 10, 8).translate(hx, hy - 0.006, hz + 0.134), nose),
    paint(
      S0(0.032, 10, 8)
        .scale(1, 0.8, 0.42)
        .translate(hx - 0.074, hy - 0.032, hz + 0.104),
      cheek,
    ),
    paint(
      S0(0.032, 10, 8)
        .scale(1, 0.8, 0.42)
        .translate(hx + 0.074, hy - 0.032, hz + 0.104),
      cheek,
    ),
    paint(
      S0(0.02, 10, 6)
        .scale(1.6, 0.45, 0.6)
        .translate(hx, hy - 0.058, hz + 0.121),
      mouth,
    ),
    paint(new THREE.BoxGeometry(0.044, 0.01, 0.012).rotateZ(0.12).translate(hx - 0.047, hy + 0.053, hz + 0.124), brow),
    paint(new THREE.BoxGeometry(0.044, 0.01, 0.012).rotateZ(-0.12).translate(hx + 0.047, hy + 0.053, hz + 0.124), brow),
  ]);
  G.lids = mergeGeometries(
    [-1, 1].map((s) =>
      S0(0.021, 10, 8)
        .scale(1, 1, 0.8)
        .translate(hx + s * 0.046, hy + 0.018, hz + 0.119),
    ),
  );
  G.mouth = paint(
    S0(0.024, 12, 8)
      .scale(1.1, 0.8, 0.5)
      .translate(hx, hy - 0.058, hz + 0.124),
    '#3a0f12',
  );
  const top = new THREE.SphereGeometry(0.143, 18, 10, 0, TAU, 0, 1.15).translate(hx, hy + 0.008, hz - 0.006);
  G.hair = mergeGeometries([
    top,
    new THREE.SphereGeometry(0.143, 14, 10, Math.PI, Math.PI, 1.0, 1.1).translate(hx, hy + 0.004, hz - 0.01),
  ]);
  G.hairLong = mergeGeometries([
    top.clone(),
    new THREE.SphereGeometry(0.15, 14, 12, Math.PI, Math.PI, 1.0, 1.55)
      .scale(1, 1.3, 1)
      .translate(hx, hy - 0.02, hz - 0.014),
  ]);
  G.beanie = mergeGeometries([
    new THREE.SphereGeometry(0.154, 18, 10, 0, TAU, 0, 1.22).translate(hx, hy + 0.014, hz),
    new THREE.TorusGeometry(0.152, 0.032, 8, 24)
      .rotateX(Math.PI / 2)
      .translate(hx, hy + 0.014 + 0.154 * Math.cos(1.22), hz),
  ]);
  G.bobble = S0(0.053, 12, 9).translate(hx, hy + 0.178, hz - 0.01);
  G.felt = mergeGeometries([
    new THREE.CylinderGeometry(0.112, 0.127, 0.15, 18).translate(hx, hy + 0.155, hz),
    new THREE.CylinderGeometry(0.24, 0.24, 0.018, 26).translate(hx, hy + 0.085, hz),
    new THREE.CylinderGeometry(0.129, 0.129, 0.032, 18).translate(hx, hy + 0.1, hz),
  ]);
  G.scarf = mergeGeometries([
    new THREE.TorusGeometry(0.098, 0.045, 8, 20)
      .rotateX(Math.PI / 2)
      .scale(1, 1, 0.9)
      .translate(0, 1.418, 0.004),
    new THREE.BoxGeometry(0.088, 0.3, 0.03).rotateX(-0.12).rotateZ(0.06).translate(0.07, 1.27, 0.168),
  ]);
  G.cane = mergeGeometries([
    new THREE.CylinderGeometry(0.014, 0.014, 0.82, 6).translate(0, -0.99, 0.05),
    new THREE.TorusGeometry(0.045, 0.013, 6, 10, Math.PI).rotateY(Math.PI / 2).translate(0, -0.58, 0.095),
  ]);
  G.boot.translate(0, -KNEE, 0);
  G.mitten.translate(0, -ELBOW, 0);
  G.cane.translate(0, -ELBOW, 0);
  G.coatLong = G.coat.clone();
  G.buttonsLong = G.buttons.clone();
  return G;
}

const MOUTH = new THREE.Vector3(); // where the open mouth sits on the head
export const PEOPLE = [];
export let PRIG;
let PMAT;
const COATS = [
  '#2b3a5c',
  '#5b6332',
  '#d8cdb5',
  '#9a4a2a',
  '#3a3d44',
  '#2f5a45',
  '#a3825a',
  '#4f6b8a',
  '#6e2633',
  '#2f6b6b',
  '#7a6a58',
  '#3b4a6b',
  '#8a7a5a',
  '#5a2f3a',
  '#40485a',
  '#6a5040',
];
const TROUSERS = ['#22252d', '#2b3346', '#3b2e26', '#2a3a2e', '#1a1a1e', '#3a3448', '#4a2a2a', '#4a4a50'];
const SKINS = ['#f3cfb0', '#e8b896', '#d29a74', '#b47a52', '#8d5a3a', '#64402a', '#f7dcc4'];
const HAIRS = ['#d9b56f', '#6b4426', '#2c1e15', '#141110', '#8a4423', '#9c9a95', '#e2e0da'];
export const KNITS = [
  ['#b3152c', 'red'],
  ['#e8e2d4', 'cream'],
  ['#2a6b4a', 'green'],
  ['#d9a21b', 'mustard'],
  ['#3a5a9a', 'blue'],
  ['#7a2f6a', 'plum'],
  ['#e07a3a', 'orange'],
  ['#5aa0c8', 'pale blue'],
  ['#f4f4f4', 'white'],
];
export const OWNER_COATS = [
  ['emerald', '#1f8a5a'],
  ['saffron', '#e0a21b'],
  ['violet', '#6a3fa0'],
  ['sky-blue', '#5aa7d8'],
  ['tangerine', '#e46a1c'],
  ['rose-pink', '#e07aa0'],
  ['turquoise', '#23a3a0'],
  ['lime-green', '#8cc63f'],
  ['royal-blue', '#2a4fc0'],
  ['lilac', '#b79ad8'],
  ['chocolate-brown', '#5a3520'],
];

// How coarse each part is on far people, in metres. Buttons, eyelids and the open mouth are left out.
const FAR_CELL = {
  coat: 0.07,
  coatLong: 0.07,
  scarf: 0.05,
  thigh: 0.06,
  shin: 0.06,
  boot: 0.05,
  upperArm: 0.06,
  foreArm: 0.06,
  mitten: 0.045,
  head: 0.05,
  face: 0.018,
  hair: 0.05,
  hairLong: 0.05,
  beanie: 0.05,
  bobble: 0.045,
  felt: 0.05,
  cane: 0.03,
};

export function buildPeopleRig(n) {
  const model = modelParts('townsfolk');
  const G = model || personGeos();
  const vertexColors = !!model; // the Blender parts carry baked shading in their vertex colours
  PMAT = {
    cloth: withRim(std({ map: T.fabric, roughness: 0.92, vertexColors })),
    skin: withRim(std({ roughness: 0.55, vertexColors }), 0.7),
    face: std({ vertexColors: true, roughness: 0.5 }),
    hair: withRim(std({ roughness: 0.75, side: THREE.DoubleSide, vertexColors }), 0.8),
    boot: withRim(std({ roughness: 0.38, vertexColors }), 0.5),
    metal: std({ metalness: 0.75, roughness: 0.3 }),
    wood: std({ map: T.wood, color: '#6a4a32', roughness: 0.7 }),
  };
  PRIG = new CrowdRig(n, MOON_DIR);
  const part = (name, mat, per = 1, shadow = true) =>
    PRIG.part(name, G[name], mat, per, shadow, FAR_CELL[name] ? coarse(G[name], FAR_CELL[name]) : null);
  part('coat', PMAT.cloth);
  part('coatLong', PMAT.cloth);
  part('buttons', PMAT.metal, 1, false);
  part('buttonsLong', PMAT.metal, 1, false);
  part('scarf', PMAT.cloth, 1, false);
  part('thigh', PMAT.cloth, 2);
  part('shin', PMAT.cloth, 2);
  part('boot', PMAT.boot, 2, false);
  part('upperArm', PMAT.cloth, 2);
  part('foreArm', PMAT.cloth, 2);
  part('mitten', PMAT.cloth, 2, false);
  part('head', PMAT.skin);
  part('face', PMAT.face, 1, false);
  part('lids', PMAT.skin, 1, false);
  part('mouth', PMAT.face, 1, false);
  G.mouth.computeBoundingBox();
  G.mouth.boundingBox.getCenter(MOUTH);
  part('hair', PMAT.hair, 1, false);
  part('hairLong', PMAT.hair, 1, false);
  part('beanie', PMAT.cloth, 1, false);
  part('bobble', PMAT.cloth, 1, false);
  part('felt', PMAT.cloth, 1, false);
  part('cane', PMAT.wood, 1, false);
}

export function makePerson(o = {}) {
  const i = PEOPLE.length;
  if (i >= PRIG.n) return null;
  const kind = o.kind || 'adult';
  const p = {
    i,
    kind,
    x: o.x ?? 0,
    z: o.z ?? 0,
    y: 0,
    vx: 0,
    vz: 0,
    heading: o.heading ?? rnd(0, TAU),
    scale: o.scale ?? (kind === 'kid' ? rnd(0.6, 0.7) : kind === 'elder' ? rnd(0.92, 0.98) : rnd(0.94, 1.08)),
    headScale: kind === 'kid' ? 1.24 : 1,
    width: o.width ?? rnd(0.92, 1.12),
    maxSpeed: o.maxSpeed ?? (kind === 'kid' ? rnd(1.45, 1.85) : kind === 'elder' ? rnd(0.6, 0.78) : rnd(1.1, 1.42)),
    hat: o.hat ?? (rng() < 0.55 ? 1 : rng() < 0.4 ? 2 : 0),
    longHair: o.longHair ?? rng() < 0.35,
    cane: o.cane ?? (kind === 'elder' && rng() < 0.55),
    anim: {
      phase: rnd(0, TAU),
      legL: 0,
      legR: 0,
      legLz: 0,
      legRz: 0,
      armL: 0,
      armR: 0,
      armLz: 0.1,
      armRz: -0.1,
      lean: 0,
      roll: 0,
      bob: 0,
      yOff: 0,
      headYaw: 0,
      headPitch: 0,
      headRoll: 0,
      kneeL: 0,
      kneeR: 0,
      elbL: -0.15,
      elbR: -0.15,
    },
    pose: 'idle',
    sitK: 1, // how far down someone in the sitting pose is
    react: null,
    reactT: 0,
    mode: 'idle',
    path: null,
    pi: 0,
    dest: null,
    act: null,
    actT: rnd(0, 3),
    leader: null,
    offset: null,
    archetype: o.archetype || 'stroll',
    named: o.named || null,
    owner: null,
    zone: o.zone || null,
    greetCD: rnd(0, 6),
    faceTo: null,
    prop: o.prop || null,
    lookT: 0,
    lookYaw: 0,
    hidden: false,
    // hands on something: w is how firmly, L and R are the points in the world
    reach: { wL: 0, wR: 0, L: new THREE.Vector3(), R: new THREE.Vector3() },
    grip: null, // called with the body matrix each frame, places the thing and the hands
    receiving: null, // body language while Santa hands over a gift
  };
  p.longCoat = o.longCoat ?? (p.longHair && kind !== 'kid');
  PEOPLE.push(p);
  setPersonColors(p, o);
  return p;
}
export function setPersonColors(p, o = {}) {
  const knit = o.knit || pick(KNITS)[0];
  const c = {
    coat: o.coat || pick(COATS),
    legs: o.legs || pick(TROUSERS),
    skin: o.skin || pick(SKINS),
    hair: o.hairC || pick(HAIRS),
    knit,
    bobble: o.bobble || pick(KNITS)[0],
    scarf: o.scarf || pick(KNITS)[0],
    mitten: o.mitten || pick(KNITS)[0],
    boot: o.boot || pick(['#2a1d14', '#3a2a1e', '#1a1a1e', '#5a3a24']),
    felt: o.felt || pick(['#2a2a30', '#4a3a2a', '#3a2a3a', '#5a4a3a']),
  };
  if (p.kind === 'elder' && !o.hairC) c.hair = pick(['#9c9a95', '#e2e0da', '#c8c6c0']);
  p.colors = c;
  const s = (n, k, hex) => PRIG.color(n, p.i, k, C(hex));
  for (const n of ['coat', 'coatLong']) s(n, 0, c.coat);
  for (const n of ['buttons', 'buttonsLong']) s(n, 0, '#c9a24a');
  s('scarf', 0, c.scarf);
  for (const k of [0, 1]) {
    s('thigh', k, c.legs);
    s('shin', k, c.legs);
    s('boot', k, c.boot);
    s('upperArm', k, c.coat);
    s('foreArm', k, c.coat);
    s('mitten', k, c.mitten);
  }
  s('head', 0, c.skin);
  s('lids', 0, c.skin);
  s('hair', 0, c.hair);
  s('hairLong', 0, c.hair);
  s('beanie', 0, c.knit);
  s('bobble', 0, c.bobble);
  s('felt', 0, c.felt);
  s('cane', 0, '#ffffff');
  PRIG.color('face', p.i, 0, C('#ffffff').lerp(C(c.skin).multiplyScalar(1.25), 0.3));
}

function personPoseTargets(p, t, sp) {
  const a = p.anim,
    s = p.scale;
  const R = p.tgt || (p.tgt = {});
  R.legL = 0;
  R.legR = 0;
  R.legLz = 0;
  R.legRz = 0;
  R.armL = 0;
  R.armR = 0;
  R.armLz = 0.1;
  R.armRz = -0.1;
  R.lean = p.kind === 'elder' ? 0.1 : 0;
  R.roll = 0;
  R.bob = 0;
  R.yOff = 0;
  R.headYaw = 0;
  R.headPitch = 0;
  R.headRoll = 0;
  R.kneeL = R.kneeR = 0.03;
  R.elbL = R.elbR = -0.18;
  let pose = p.propDown ? 'idle' : p.pose; // the violin is lowered
  if (sp > 0.12 && (pose === 'idle' || pose === 'walk' || pose === 'lantern')) {
    const stride = p.kind === 'kid' ? 3.3 : 2.55;
    a.phase += ((sp * stride) / Math.max(0.6, s)) * clock.dt;
    const amp = clamp(sp / 1.3, 0, 1.35) * (p.kind === 'elder' ? 0.45 : 0.6);
    const sn = Math.sin(a.phase);
    R.legL = sn * amp;
    R.legR = -sn * amp;
    R.armL = -sn * amp * 0.75;
    R.armR = sn * amp * 0.75;
    R.bob = Math.abs(Math.cos(a.phase)) * 0.032 * clamp(sp, 0, 1.6) * s;
    R.lean += 0.045 * sp;
    R.roll = Math.cos(a.phase) * 0.028;
    // the knee folds while its leg swings forward; elbows bend more on the forward swing
    const cs = Math.cos(a.phase);
    R.kneeL = 0.06 + Math.max(0, -cs) * amp * 1.35;
    R.kneeR = 0.06 + Math.max(0, cs) * amp * 1.35;
    R.elbL = -0.3 - Math.max(0, sn) * amp * 0.7;
    R.elbR = -0.3 - Math.max(0, -sn) * amp * 0.7;
  } else
    switch (pose) {
      case 'sit':
        R.legL = R.legR = -1.42 * p.sitK;
        R.kneeL = R.kneeR = 1.36 * p.sitK;
        R.elbL = R.elbR = lerp(-0.18, -0.75, p.sitK);
        R.yOff = (0.47 - HIP_Y * s) * p.sitK;
        R.armL = R.armR = -0.55 * p.sitK;
        R.armLz = 0.18;
        R.armRz = -0.18;
        R.lean = -0.06 + 0.3 * Math.sin(p.sitK * Math.PI); // forward over the feet on the way
        break;
      case 'sing':
        R.armL = R.armR = -0.5;
        R.armLz = 0.16;
        R.armRz = -0.16;
        R.elbL = R.elbR = -1.15;
        R.headRoll = Math.sin(t * 2.2 + p.i) * 0.09;
        R.bob = Math.sin(t * 4.4 + p.i) * 0.008;
        R.headPitch = -0.1;
        break;
      case 'skate': {
        a.phase += clock.dt * 2.3;
        const sn = Math.sin(a.phase);
        R.legLz = 0.1 + Math.max(0, sn) * 0.32;
        R.legRz = -0.1 - Math.max(0, -sn) * 0.32;
        R.legL = R.legR = -0.2;
        R.kneeL = 0.35 + Math.max(0, -sn) * 0.3;
        R.kneeR = 0.35 + Math.max(0, sn) * 0.3;
        R.elbL = R.elbR = -0.45;
        R.armLz = 0.55 + sn * 0.25;
        R.armRz = -0.55 + sn * 0.25;
        R.lean = 0.24;
        R.roll = sn * 0.12;
        break;
      }
      case 'fall':
        R.lean = -0.5;
        R.yOff = -(HIP_Y * s - 0.16);
        R.legL = R.legR = -1.45;
        R.kneeL = R.kneeR = 0.25;
        R.armLz = 1.3;
        R.armRz = -1.3;
        break;
      case 'violin':
        R.armL = -1.15;
        R.armLz = 0.45;
        R.elbL = -0.75;
        R.armR = -0.75;
        R.elbR = -1.0 + Math.sin(t * 3.1) * 0.35;
        R.armRz = -0.4 + Math.sin(t * 3.1) * 0.16;
        R.headRoll = 0.28;
        R.headYaw = -0.25;
        R.bob = Math.sin(t * 2) * 0.006;
        break;
      case 'vendor':
        R.armL = -0.3 + Math.sin(t * 0.8 + p.i) * 0.1;
        R.armR = -0.35;
        R.elbL = R.elbR = -0.85;
        R.armLz = 0.15;
        R.armRz = -0.15;
        break;
      case 'give':
        R.armL = R.armR = -0.85;
        R.elbL = R.elbR = -0.5;
        R.armLz = 0.22;
        R.armRz = -0.22;
        break;
      case 'kneel':
        R.yOff = -0.36 * s;
        R.legL = -1.5;
        R.kneeL = 1.5;
        R.legR = 0.12;
        R.kneeR = 1.45;
        R.lean = 0.04;
        R.armL = R.armR = -0.8;
        R.elbL = R.elbR = -0.6;
        break;
      case 'point':
        R.armR = -1.55;
        R.armRz = -0.25;
        R.elbR = -0.04;
        break;
      case 'lantern':
        break;
      default:
        R.bob = Math.sin(t * 1.6 + p.i) * 0.005 * s;
        R.armL = Math.sin(t * 0.7 + p.i) * 0.04;
        R.armR = Math.sin(t * 0.8 + p.i * 2) * 0.04;
    }
  if (p.prop === 'lantern') {
    R.armR = -0.45;
    R.armRz = -0.12;
    R.elbR = -0.85;
  }
  if (p.react && p.reactT > 0) {
    if (p.react === 'wave') {
      R.armRz = -2.55 + Math.sin(t * 9 + p.i) * 0.3;
      R.armR = -0.2;
      R.elbR = -0.35 - Math.sin(t * 9 + p.i) * 0.3;
    } else if (p.react === 'cheer') {
      R.armLz = 2.65 + Math.sin(t * 7) * 0.12;
      R.armRz = -2.65 - Math.sin(t * 7) * 0.12;
      R.armL = R.armR = -0.2;
      if (sp < 0.2 && pose !== 'sit') R.yOff = Math.abs(Math.sin(t * 7.5 + p.i)) * 0.14 * s;
    } else if (p.react === 'oi') {
      R.armL = R.armR = -0.6;
      R.armLz = 0.9;
      R.armRz = -0.9;
      R.headRoll = 0.2;
    } else if (p.react === 'clap') {
      const c = Math.sin(t * 16) * 0.18;
      R.armL = R.armR = -0.75;
      R.elbL = R.elbR = -0.85;
      R.armLz = 0.2 - c;
      R.armRz = -0.2 + c;
    }
  }
  // a long skirt allows shorter steps
  if (p.longCoat && pose !== 'sit') {
    R.legL *= 0.72;
    R.legR *= 0.72;
  }
  const V = p.receiving;
  if (V) {
    R.lean += V.lean;
    R.roll += Math.sin(t * 2.6) * 0.03 * V.joy;
    if (pose !== 'sit') R.yOff += Math.abs(Math.sin(t * 8.5)) * 0.1 * V.hop * s;
  }
  if (p.stoop) R.lean += p.stoop;
  if (p.lookUp) R.headPitch = -0.5;
  // head looks at Santa when near
  if (p.lookYaw !== null) {
    R.headYaw = p.lookYaw;
  }
  if (V) {
    R.headPitch = V.nod;
    R.headRoll = V.joy * 0.1;
  }
  return R;
}

const _mC = new THREE.Matrix4(),
  _mI = new THREE.Matrix4(),
  _hand = new THREE.Vector3(),
  _pole = new THREE.Vector3(),
  _qr = new THREE.Quaternion(),
  WRIST = 0.3; // elbow to the middle of the mitten
export function writePerson(p) {
  const a = p.anim,
    i = p.i,
    s = p.scale;
  if (p.propMesh) p.propMesh.visible = !p.hidden && !p.unseen;
  PRIG.place(i, p.x, p.y, p.z);
  if (p.hidden || p.unseen) {
    for (const n in PRIG.parts) {
      const per = PRIG.parts[n].per;
      for (let k = 0; k < per; k++) PRIG.hide(n, i, k);
    }
    return;
  }
  composeTo(_mB, p.x, p.y + a.yOff + a.bob, p.z, a.lean, p.heading, a.roll, 'YXZ', s * p.width, s, s * p.width);
  // sitting or kneeling in the long coat would push the knees through it
  const long = p.longCoat && p.pose !== 'sit' && p.pose !== 'kneel' && p.pose !== 'fall';
  PRIG.set(long ? 'coatLong' : 'coat', i, 0, _mB);
  PRIG.set(long ? 'buttonsLong' : 'buttons', i, 0, _mB);
  PRIG.hide(long ? 'coat' : 'coatLong', i);
  PRIG.hide(long ? 'buttons' : 'buttonsLong', i);
  PRIG.set('scarf', i, 0, _mB);
  if (p.grip) p.grip(_mB, p);
  const reaching = p.reach.wL > 0 || p.reach.wR > 0;
  if (reaching) _mI.copy(_mB).invert();
  for (let k = 0; k < 2; k++) {
    const sd = k ? -1 : 1;
    composeTo(_mL, sd * HIP_X, HIP_Y, 0, k ? a.legR : a.legL, 0, k ? a.legRz : a.legLz, 'ZXY');
    _mT.multiplyMatrices(_mB, _mL);
    PRIG.set('thigh', i, k, _mT);
    _mT.multiply(composeTo(_mL, 0, KNEE, 0, k ? a.kneeR : a.kneeL, 0, 0, 'XYZ'));
    PRIG.set('shin', i, k, _mT);
    PRIG.set('boot', i, k, _mT);
    composeTo(_mL, sd * SH_X, SH_Y, 0, k ? a.armR : a.armL, 0, k ? a.armRz : a.armLz, 'ZXY');
    let bend = k ? a.elbR : a.elbL;
    const w = reaching ? (k ? p.reach.wR : p.reach.wL) : 0;
    if (w > 0) {
      _hand.copy(k ? p.reach.R : p.reach.L).applyMatrix4(_mI);
      _hand.x -= sd * SH_X;
      _hand.y -= SH_Y;
      const e = solveArm(_qr, _hand, -ELBOW, WRIST, _pole.set(sd * 0.7, -0.8, -0.3));
      _mL.compose(_pp.set(sd * SH_X, SH_Y, 0), _qq.slerp(_qr, w), _ss.set(1, 1, 1));
      bend = lerp(bend, e, w);
    }
    _mT.multiplyMatrices(_mB, _mL);
    PRIG.set('upperArm', i, k, _mT);
    _mT.multiply(composeTo(_mL, 0, ELBOW, 0, bend, 0, 0, 'XYZ'));
    PRIG.set('foreArm', i, k, _mT);
    PRIG.set('mitten', i, k, _mT);
    if (k === 1) {
      if (p.cane) {
        // the stick stays upright whatever the arm does: undo the arm's pitch around the grip
        const up = -(a.armR + a.elbR + a.lean);
        composeTo(_mL, 0, -0.29, 0.04, up, 0, 0, 'XYZ');
        _mC.multiplyMatrices(_mT, _mL).multiply(composeTo(_mL, 0, 0.29, -0.04, 0, 0, 0, 'XYZ'));
        PRIG.set('cane', i, 0, _mC);
      } else PRIG.hide('cane', i);
      if (p.propMesh && p.prop === 'lantern') p.propMesh.matrix.multiplyMatrices(_mT, p.propOffset);
    }
  }
  composeTo(_mL, 0, NECK_Y, 0, a.headPitch, a.headYaw, a.headRoll, 'YXZ', p.headScale);
  _mT.multiplyMatrices(_mB, _mL);
  PRIG.set('head', i, 0, _mT);
  PRIG.set('face', i, 0, _mT);
  // everyone blinks in their own rhythm
  if ((clock.time + i * 1.37) % (3.1 + (i % 5) * 0.6) < 0.12) PRIG.set('lids', i, 0, _mT);
  else PRIG.hide('lids', i);
  const loud = voiceLevel(p);
  if (loud > 0.08) {
    composeTo(_mL, MOUTH.x, MOUTH.y, MOUTH.z, 0, 0, 0, 'XYZ', 0.75 + loud * 0.2, 0.25 + loud * 0.9, 1);
    _mC.multiplyMatrices(_mT, _mL).multiply(_mL.makeTranslation(-MOUTH.x, -MOUTH.y, -MOUTH.z));
    PRIG.set('mouth', i, 0, _mC);
  } else PRIG.hide('mouth', i);
  if (p.hat === 1) {
    PRIG.set('beanie', i, 0, _mT);
    PRIG.set('bobble', i, 0, _mT);
    PRIG.hide('felt', i);
  } else if (p.hat === 2) {
    PRIG.set('felt', i, 0, _mT);
    PRIG.hide('beanie', i);
    PRIG.hide('bobble', i);
  } else {
    PRIG.hide('beanie', i);
    PRIG.hide('bobble', i);
    PRIG.hide('felt', i);
  }
  if (p.longHair) {
    PRIG.set('hairLong', i, 0, _mT);
    PRIG.hide('hair', i);
  } else {
    PRIG.set('hair', i, 0, _mT);
    PRIG.hide('hairLong', i);
  }
  if (p.propMesh && p.prop === 'violin') {
    composeTo(_mL, 0, 0, 0, a.lean, p.heading, a.roll, 'YXZ', s);
    _mL.setPosition(p.x, p.y + a.yOff + a.bob, p.z);
    p.propMesh.matrix.multiplyMatrices(_mL, p.propDown || p.propOffset);
  }
}

export function animatePerson(p, t) {
  const sp = Math.hypot(p.vx, p.vz);
  const R = personPoseTargets(p, t, sp);
  const a = p.anim;
  const k = 11;
  a.legL = damp(a.legL, R.legL, k, clock.dt);
  a.legR = damp(a.legR, R.legR, k, clock.dt);
  for (const j of ['kneeL', 'kneeR', 'elbL', 'elbR']) a[j] = damp(a[j], R[j], 14, clock.dt);
  a.legLz = damp(a.legLz, R.legLz, k, clock.dt);
  a.legRz = damp(a.legRz, R.legRz, k, clock.dt);
  a.armL = damp(a.armL, R.armL, k, clock.dt);
  a.armR = damp(a.armR, R.armR, k, clock.dt);
  a.armLz = damp(a.armLz, R.armLz, k, clock.dt);
  a.armRz = damp(a.armRz, R.armRz, k, clock.dt);
  a.lean = damp(a.lean, R.lean, 7, clock.dt);
  a.roll = damp(a.roll, R.roll, 9, clock.dt);
  a.bob = damp(a.bob, R.bob, 14, clock.dt);
  a.yOff = damp(a.yOff, R.yOff, 8, clock.dt);
  a.headYaw = damp(a.headYaw, R.headYaw, 6, clock.dt);
  a.headPitch = damp(a.headPitch, R.headPitch, 6, clock.dt);
  a.headRoll = damp(a.headRoll, R.headRoll, 6, clock.dt);
}
