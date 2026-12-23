// Quality profile

export const IS_TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const Q = {
  crowd: IS_TOUCH ? 120 : 236,
  snow: IS_TOUCH ? 6000 : REDUCED ? 7000 : 15000,
  shadow: IS_TOUCH ? 1024 : 2048,
  maxPR: Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.6 : 1.75),
  msaa: IS_TOUCH ? 0 : 4,
  treeStep: IS_TOUCH ? 0.44 : 0.32,
};
