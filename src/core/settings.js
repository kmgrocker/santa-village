// Player settings, kept apart from the saved night so a new night does not reset them.
import { bloomPass } from './renderer.js';

const KEY = 'starlight-square-settings';
export const SETTINGS = { glow: 'normal' };
try {
  Object.assign(SETTINGS, JSON.parse(localStorage.getItem(KEY) || '{}'));
} catch {
  /* storage may be unavailable */
}

const BLOOM = { low: 0.16, normal: 0.42 };
// boost is used for the moment the Star ignites
export function applyGlow(boost = 1) {
  bloomPass.strength = (BLOOM[SETTINGS.glow] ?? BLOOM.normal) * boost;
}
export function toggleGlow() {
  SETTINGS.glow = SETTINGS.glow === 'low' ? 'normal' : 'low';
  applyGlow();
  try {
    localStorage.setItem(KEY, JSON.stringify(SETTINGS));
  } catch {
    /* ignore */
  }
}
