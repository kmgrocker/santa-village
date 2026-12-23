// Instanced finishing passes: bulbs, strings, glows, halos, icicles,
// drifts, pines, goods
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { C, TAU, V3, lerp, rnd } from '../core/helpers.js';
import { POINT_SCALE, scene, std } from '../core/renderer.js';
import {
  BULB,
  DRIFTS,
  GLOWS,
  GOODS,
  HALOS,
  ICICLES,
  LANTERNS,
  M,
  PINES,
  STRINGS,
  T,
  TREE,
  _e,
  _q,
  _s,
  _v,
  cyl,
} from './layout.js';
import { addBulb } from './materials.js';

export const BULB_MAT = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    { uTime: { value: 0 }, uLit: { value: 0 }, uFlash: { value: 0 } },
  ]),
  vertexShader: `
attribute vec3 aColor; attribute float aTier; attribute float aPhase;
uniform float uTime; uniform float uLit; uniform float uFlash; varying vec3 vCol;
#include <fog_pars_vertex>
void main(){
  vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  float on = aTier < 0.0 ? 1.0 : smoothstep(aTier - 0.04, aTier + 0.22, uLit);
  float tw = 0.74 + 0.26 * sin(uTime * (1.2 + fract(aPhase * 7.31) * 2.4) + aPhase * 6.2831);
  vCol = aColor * mix(0.025, tw, on) * (1.0 + uFlash * on);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
  fragmentShader: `varying vec3 vCol;
#include <fog_pars_fragment>
void main(){ gl_FragColor = vec4(vCol, 1.0);
  #include <fog_fragment>
}`,
  fog: true,
});
function makeBulbMesh(geo, src) {
  const n = src.p.length / 3;
  const g = geo.clone();
  g.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(src.c), 3));
  g.setAttribute('aTier', new THREE.InstancedBufferAttribute(new Float32Array(src.t || new Array(n).fill(-1)), 1));
  g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(src.ph), 1));
  const m = new THREE.InstancedMesh(g, BULB_MAT, n);
  const tmp = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const s = src.s ? src.s[i] : 1;
    tmp.makeScale(s, s, s).setPosition(src.p[i * 3], src.p[i * 3 + 1], src.p[i * 3 + 2]);
    m.setMatrixAt(i, tmp);
  }
  m.frustumCulled = false;
  scene.add(m);
  return m;
}
export function finishInstanced() {
  // strings -> wires + bulbs
  const wire = [];
  for (const s of STRINGS) {
    const L = s.a.distanceTo(s.b);
    const steps = Math.max(2, Math.ceil(L / 0.4));
    let prev = null;
    const at = (t) => V3(lerp(s.a.x, s.b.x, t), lerp(s.a.y, s.b.y, t) - s.sag * 4 * t * (1 - t), lerp(s.a.z, s.b.z, t));
    for (let i = 0; i <= steps; i++) {
      const p = at(i / steps);
      if (prev) wire.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
      prev = p;
    }
    if (!s.wireOnly) {
      const nb = Math.max(1, Math.floor(L / s.spacing));
      for (let i = 0; i <= nb; i++) {
        const p = at(i / nb);
        addBulb(p.x, p.y - 0.05, p.z, s.kind, -1, 1);
      }
    }
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
  scene.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#0d0f14' })));
  TREE.bulbs = makeBulbMesh(new THREE.IcosahedronGeometry(0.055, 0), BULB);
  if (LANTERNS.p.length)
    makeBulbMesh(new THREE.SphereGeometry(0.2, 12, 10).scale(1, 1.25, 1), {
      p: LANTERNS.p,
      c: LANTERNS.c,
      ph: LANTERNS.ph,
    });
  // warm ground pools
  {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({
      map: T.pool,
      color: '#ff9e48',
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.55,
    });
    const im = new THREE.InstancedMesh(g, m, GLOWS.length);
    const tmp = new THREE.Matrix4();
    GLOWS.forEach((gl, i) => {
      tmp.makeScale(gl.r * 2, 1, gl.r * 2).setPosition(gl.p.x, 0.045 + (i % 7) * 0.002, gl.p.z);
      im.setMatrixAt(i, tmp);
      im.setColorAt(i, C('#ffffff').multiplyScalar(gl.a));
    });
    im.renderOrder = 2;
    scene.add(im);
  }
  // lamp halos (points)
  {
    const n = HALOS.length,
      pos = new Float32Array(n * 3),
      sz = new Float32Array(n),
      al = new Float32Array(n);
    HALOS.forEach((h, i) => {
      pos.set([h.p.x, h.p.y, h.p.z], i * 3);
      sz[i] = h.s;
      al[i] = h.a;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    g.setAttribute('aA', new THREE.BufferAttribute(al, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uScale: POINT_SCALE, uTex: { value: T.glow } },
      vertexShader: `attribute float aSize; attribute float aA; uniform float uScale; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(aSize * uScale / -mv.z, 360.0); vA = aA * 0.7 * smoothstep(140.0, 30.0, -mv.z) * smoothstep(3.0, 16.0, -mv.z); }`,
      fragmentShader: `uniform sampler2D uTex; varying float vA; void main(){ float a = texture2D(uTex, gl_PointCoord).a; gl_FragColor = vec4(vec3(1.0,0.66,0.32) * a * vA * 1.4, 1.0); }`,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 5;
    scene.add(p);
  }
  // icicles
  {
    const g = new THREE.ConeGeometry(1, 1, 5).rotateX(Math.PI).translate(0, -0.5, 0);
    const im = new THREE.InstancedMesh(g, M.icicle, ICICLES.length);
    ICICLES.forEach((m, i) => im.setMatrixAt(i, m));
    scene.add(im);
  }
  // drifts
  {
    const g = new THREE.SphereGeometry(1, 14, 8, 0, TAU, 0, Math.PI / 2);
    const im = new THREE.InstancedMesh(g, M.snowSoft, DRIFTS.length);
    DRIFTS.forEach((m, i) => im.setMatrixAt(i, m));
    im.receiveShadow = true;
    scene.add(im);
  }
  // pines: three snowy tiers + trunk, vertex-coloured
  {
    const parts = [];
    const green = C('#0f2b1c'),
      snow = C('#dfe8f6'),
      bark = C('#3a2a1e');
    const paint = (geo, c) => {
      const n = geo.attributes.position.count,
        a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return geo;
    };
    parts.push(paint(cyl(0.06, 0.09, 0.3, 6, 0, 0.15, 0), bark));
    for (let k = 0; k < 3; k++) {
      const y = 0.25 + k * 0.24,
        r = 0.42 - k * 0.11,
        h = 0.42 - k * 0.06;
      parts.push(paint(new THREE.ConeGeometry(r, h, 9).translate(0, y + h / 2, 0), green));
      parts.push(paint(new THREE.ConeGeometry(r * 0.62, h * 0.42, 9).translate(0, y + h * 0.79, 0), snow));
    }
    const pg = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    const im = new THREE.InstancedMesh(pg, std({ vertexColors: true, roughness: 0.9 }), PINES.length);
    const tmp = new THREE.Matrix4();
    PINES.forEach((p, i) => {
      tmp.compose(
        _v.set(p.x, 0, p.z),
        _q.setFromEuler(_e.set(0, rnd(0, TAU), 0)),
        _s.set(p.s * rnd(0.85, 1.1), p.s, p.s * rnd(0.85, 1.1)),
      );
      im.setMatrixAt(i, tmp);
    });
    im.castShadow = false;
    im.receiveShadow = true;
    scene.add(im);
  }
  // goods on stall counters
  {
    const byKind = {};
    for (const gd of GOODS) (byKind[gd.kind] ||= []).push(gd);
    const geos = {
      ginger: new THREE.CylinderGeometry(0.08, 0.08, 0.02, 10),
      cups: new THREE.CylinderGeometry(0.05, 0.04, 0.1, 10).translate(0, 0.05, 0),
      balls: new THREE.SphereGeometry(0.06, 10, 8).translate(0, 0.06, 0),
      candles: new THREE.CylinderGeometry(0.035, 0.035, 0.18, 8).translate(0, 0.09, 0),
      boxes: new THREE.BoxGeometry(0.13, 0.11, 0.13).translate(0, 0.055, 0),
      wreaths: new THREE.TorusGeometry(0.09, 0.03, 6, 12).rotateX(Math.PI / 2.4).translate(0, 0.06, 0),
      jars: new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10).translate(0, 0.06, 0),
    };
    const mats = {
      balls: std({ metalness: 0.9, roughness: 0.2 }),
      candles: std({ roughness: 0.6, emissive: '#ffcf7a', emissiveIntensity: 0.25 }),
    };
    for (const [k, arr] of Object.entries(byKind)) {
      const im = new THREE.InstancedMesh(geos[k], mats[k] || std({ roughness: 0.6 }), arr.length);
      const tmp = new THREE.Matrix4();
      arr.forEach((gd, i) => {
        tmp.compose(gd.p, _q.setFromEuler(_e.set(0, gd.rot + rnd(-0.5, 0.5), 0)), _s.setScalar(gd.s));
        im.setMatrixAt(i, tmp);
        im.setColorAt(i, C(gd.c));
      });
      scene.add(im);
    }
  }
}
