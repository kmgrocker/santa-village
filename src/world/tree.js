// The Great Fir
import * as THREE from 'three';
import { C, TAU, V3, clamp, pick, rnd, rng } from '../core/helpers.js';
import { Q } from '../core/quality.js';
import { scene, std, withRim } from '../core/renderer.js';
import { M, T, TREE, _e, _q, _s, _v, cyl } from './layout.js';
import { addBulb } from './materials.js';

export function buildTree() {
  const { x, z, H, R, baseY } = TREE;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  TREE.group = g;
  const rAt = (y) => R * clamp(1 - (y - baseY) / (H - baseY), 0, 1) + 0.12;
  const trunk = new THREE.Mesh(
    cyl(0.42, 0.72, 3.0, 16, 0, 1.5, 0),
    std({ color: '#4a3424', map: T.wood, roughness: 0.95 }),
  );
  trunk.castShadow = true;
  g.add(trunk);
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(R * 0.8, H - baseY - 0.6, 32, 8).translate(0, baseY + (H - baseY - 0.6) / 2, 0),
    std({ color: '#0a2416', roughness: 1 }),
  );
  core.castShadow = true;
  g.add(core);
  const fg = new THREE.ConeGeometry(0.5, 1, 7, 4);
  fg.rotateZ(-Math.PI / 2);
  fg.translate(0.5, 0, 0);
  {
    const p = fg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const xx = p.getX(i);
      p.setY(i, p.getY(i) - 0.24 * xx * xx);
    }
    fg.computeVertexNormals();
  }
  const fronds = [];
  for (let y = baseY; y < H - 0.9; y += Q.treeStep) {
    const r = rAt(y);
    const n = clamp(Math.round(r * 6.4), 6, 44);
    const off = y * 2.39996;
    for (let i = 0; i < n; i++) {
      const len = r * rnd(0.9, 1.1) + 0.3;
      fronds.push({
        a: off + (i / n) * TAU + rnd(-0.12, 0.12),
        len,
        y: y + rnd(-0.08, 0.08),
        tilt: rnd(-0.06, 0.16),
        w: Math.min(len * 0.42, 1.7) + 0.28,
        sy: 0.55 + Math.min(len, 6) * 0.06,
      });
    }
  }
  for (let y = H - 0.9; y < H + 0.3; y += 0.25) {
    const n = 5;
    for (let i = 0; i < n; i++)
      fronds.push({ a: (i / n) * TAU + y * 3, len: 0.7 - (y - H + 0.9) * 0.4, y, tilt: 0.7, w: 0.35, sy: 0.4 });
  }
  const fm = withRim(std({ map: T.needle, color: '#ffffff', roughness: 0.92 }), 0.5);
  const fronds3 = new THREE.InstancedMesh(fg, fm, fronds.length);
  fronds3.castShadow = true;
  fronds3.receiveShadow = true;
  const snowG = new THREE.SphereGeometry(1, 10, 6);
  const snowCaps = [];
  const ornaments = [];
  const tipPts = [];
  const tmp = new THREE.Matrix4();
  const gc = new THREE.Color();
  fronds.forEach((f, i) => {
    _e.set(0, -f.a, f.tilt, 'YZX');
    _q.setFromEuler(_e);
    tmp.compose(_v.set(0, f.y, 0), _q, _s.set(f.len, f.sy, f.w));
    fronds3.setMatrixAt(i, tmp);
    const sh = rnd(0.55, 1.0);
    gc.setRGB(0.05 * sh, 0.17 * sh + 0.03, 0.09 * sh + 0.02);
    fronds3.setColorAt(i, gc);
    const ca = Math.cos(f.a),
      sa = Math.sin(f.a),
      ct = Math.cos(f.tilt),
      st = Math.sin(f.tilt);
    const at = (t, up = 0) =>
      V3(ca * ct * f.len * t, f.y + st * f.len * t - 0.24 * t * t * f.sy + up, sa * ct * f.len * t);
    if (rng() < 0.42 && f.len > 0.8)
      snowCaps.push({ p: at(0.55, 0.11 * f.sy), a: f.a, tilt: f.tilt, s: [f.len * 0.36, 0.07, f.w * 0.3] });
    if (f.len > 0.6) {
      tipPts.push({ p: at(0.97, 0.05), y: f.y });
      if (rng() < 0.55) tipPts.push({ p: at(0.62, 0.14 * f.sy), y: f.y });
    }
    if (rng() < 0.12 && f.len > 0.9) ornaments.push({ p: at(0.8, -0.28), r: rnd(0.16, 0.3) });
  });
  fronds3.instanceMatrix.needsUpdate = true;
  g.add(fronds3);
  const sm = new THREE.InstancedMesh(snowG, M.snowSoft, snowCaps.length);
  snowCaps.forEach((s, i) => {
    _e.set(0, -s.a, s.tilt, 'YZX');
    _q.setFromEuler(_e);
    tmp.compose(s.p, _q, _s.set(...s.s));
    sm.setMatrixAt(i, tmp);
  });
  sm.receiveShadow = true;
  g.add(sm);
  const om = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 16, 12),
    std({ metalness: 1, roughness: 0.16, envMapIntensity: 1.4 }),
    ornaments.length,
  );
  const ocol = ['#d9a43c', '#b0122a', '#c9ced8', '#1f3c8a', '#1d6a40', '#d9a43c', '#b0122a'];
  ornaments.forEach((o, i) => {
    tmp.compose(o.p, _q.identity(), _s.setScalar(o.r));
    om.setMatrixAt(i, tmp);
    om.setColorAt(i, C(pick(ocol)));
  });
  g.add(om);
  for (const t of tipPts) addBulb(x + t.p.x, t.p.y, z + t.p.z, 'tree', ((t.y - baseY) / (H - baseY)) * 5, 1.25, 4.6);
  // garlands of beads
  const beadPts = [];
  for (const [phase, turns] of [
    [0, 5.5],
    [Math.PI, 5.5],
  ]) {
    let t = 0;
    while (t < 1) {
      const y = baseY + 0.9 + t * (H - baseY - 2.6);
      const r = rAt(y) * 0.98 + 0.12;
      const ang = phase + t * turns * TAU;
      const seg = (t * turns * 8) % 1;
      const sag = Math.sin(seg * Math.PI) * 0.32;
      beadPts.push(V3(Math.cos(ang) * r, y - sag, Math.sin(ang) * r));
      const dl = 0.14;
      t += dl / Math.sqrt(Math.pow(r * turns * TAU, 2) + Math.pow(H - baseY - 2.6, 2));
    }
  }
  const bm = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    std({ color: '#ffd27a', metalness: 1, roughness: 0.2, envMapIntensity: 1.5 }),
    beadPts.length,
  );
  beadPts.forEach((p, i) => {
    tmp.compose(p, _q.identity(), _s.setScalar(0.055));
    bm.setMatrixAt(i, tmp);
  });
  g.add(bm);
  // the Star
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + Math.PI / 2,
      r = i % 2 ? 0.52 : 1.3;
    i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sh.closePath();
  const sg = new THREE.ExtrudeGeometry(sh, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.09,
    bevelSegments: 2,
  });
  sg.center();
  TREE.starMat = std({
    color: '#4a4030',
    metalness: 0.7,
    roughness: 0.55,
    emissive: '#ffc85a',
    emissiveIntensity: 0.0,
    envMapIntensity: 0.5,
  });
  TREE.star = new THREE.Mesh(sg, TREE.starMat);
  TREE.star.position.set(0, H + 1.0, 0);
  g.add(TREE.star);
  TREE.halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: T.glow,
      color: C('#ffd27a').multiplyScalar(1.5),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  TREE.halo.scale.setScalar(8);
  TREE.halo.position.copy(TREE.star.position);
  g.add(TREE.halo);
  TREE.rays = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: T.rays,
      color: C('#ffe2a0').multiplyScalar(1.2),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  TREE.rays.scale.setScalar(19);
  TREE.rays.position.copy(TREE.star.position);
  g.add(TREE.rays);
  TREE.light = new THREE.PointLight('#ffb35c', 0, 60, 1.5);
  TREE.light.position.set(0, 7, 0);
  g.add(TREE.light);
  TREE.starLight = new THREE.PointLight('#ffd890', 0, 80, 1.4);
  TREE.starLight.position.set(0, H + 1, 0);
  g.add(TREE.starLight);
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: T.pool,
      color: '#ffb060',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  pool.scale.setScalar(34);
  pool.position.set(0, 0.05, 0);
  g.add(pool);
  TREE.pool = pool;
  TREE.rAt = rAt;
}
