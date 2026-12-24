// Renderer, scene, camera, post-processing
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { $, C } from './helpers.js';
import { Q } from './quality.js';

export const canvas = $('#scene');
export const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
});
export let PR = Math.min(window.devicePixelRatio || 1, Q.maxPR);
export function setPixelRatio(v) {
  PR = v;
  return v;
}
renderer.setPixelRatio(PR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
export const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

export const scene = new THREE.Scene();
const FOG_COLOR = C('#16224a');
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0082);
export const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 1400);
camera.position.set(0, 30, 80);

const composerRT = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: Q.msaa });
export const composer = new EffectComposer(renderer, composerRT);
composer.setPixelRatio(PR);
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
export const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.5, 1.0);
// one broken (NaN) pixel would be blurred over the whole screen as a flash of flat colour, so drop it here
{
  const m = bloomPass.materialHighPassFilter,
    read = 'vec4 texel = texture2D( tDiffuse, vUv );';
  if (!m.fragmentShader.includes(read)) console.warn('Bloom guard not applied, the three.js shader has changed');
  m.fragmentShader = m.fragmentShader.replace(
    read,
    `${read}\n if ( any( isnan( texel ) ) || any( isinf( texel ) ) ) texel = vec4( 0.0 );`,
  );
}
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
export const gradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(innerWidth, innerHeight) },
    uFade: { value: 1 },
    uVig: { value: 0.45 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uFade; uniform float uVig; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float l = dot(c, vec3(0.299,0.587,0.114));
  c += vec3(0.012,0.022,0.05) * (1.0 - l) * 0.9;
  c = mix(c, c * vec3(1.05,1.0,0.93), smoothstep(0.45, 1.0, l));
  vec2 d = vUv - 0.5; d.x *= uRes.x / uRes.y;
  c *= mix(1.0, smoothstep(1.05, 0.2, length(d)), uVig);
  float n = fract(sin(dot(vUv * uRes + fract(uTime) * 91.7, vec2(12.9898,78.233))) * 43758.5453);
  c += (n - 0.5) * 0.022;
  gl_FragColor = vec4(c * uFade, 1.0);
}`,
});
composer.addPass(gradePass);

function pointScale() {
  return renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
}
export const POINT_SCALE = { value: 600 };

export function applySize() {
  const w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(PR);
  composer.setPixelRatio(PR);
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  gradePass.uniforms.uRes.value.set(w, h);
  POINT_SCALE.value = pointScale();
}
addEventListener('resize', applySize);

// shared rim-light injection for characters (moonlit edges read well at night)
const RIM = { color: { value: C('#86a8ff') }, strength: { value: 0.32 } };
export function withRim(mat, k = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRimColor = RIM.color;
    sh.uniforms.uRimStrength = RIM.strength;
    sh.uniforms.uRimK = { value: k };
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uRimColor; uniform float uRimStrength; uniform float uRimK;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n{ float rimF = 1.0 - saturate(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance += uRimColor * pow(rimF, 3.0) * uRimStrength * uRimK; }',
      );
  };
  mat.customProgramCacheKey = () => 'rim';
  return mat;
}
export const std = (o) => new THREE.MeshStandardMaterial(o);
