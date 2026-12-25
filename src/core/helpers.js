// Core helpers
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const $ = (s) => document.querySelector(s);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapAngle = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
export const dampAngle = (a, b, k, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-k * dt));
export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export let rng = mulberry32(122426);
export const rnd = (a = 0, b = 1) => a + (b - a) * rng();
// How many times something that happens `perSecond` times a second on average happens in this frame.
// Mostly 0, so it works as a yes or no, and it does not depend on the speed of the screen.
export const times = (perSecond) => Math.floor(perSecond * clock.dt + rng());
export const rndi = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = (arr) => arr[Math.floor(rng() * arr.length)];
export function shuffle(arr, r = rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
export const C = (hex) => new THREE.Color(hex);
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
export const loadStep = async (msg) => {
  const el = $('#loadstep');
  if (el) el.textContent = msg;
  await nextFrame();
};

// frame clock: dt is the length of this frame in seconds, time is seconds since boot
export const clock = { dt: 1 / 60, time: 0 };
