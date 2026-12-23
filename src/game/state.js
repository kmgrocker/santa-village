// Game state
import night1 from '../../data/nights/night1.json';

export const GAME = {
  mode: 'title',
  variant: 'full',
  totalGifts: 24,
  totalDeer: 8,
  delivered: 0,
  deerHome: 0,
  sack: [],
  carrot: false,
  elapsed: 0,
  impsTagged: 0,
  lit: 0,
  litTarget: 0,
  minutes: 0,
  clockShown: -1,
  prancerMoved: false,
  lastProgress: 0,
  hoCD: 0,
  helpers: false,
  finaleT: 0,
  started: false,
  hintT: 0,
};
export const GIFTS = [];
export const NAMED = {};
export let IMPLIST = [];
export function setImpList(v) {
  IMPLIST = v;
  return v;
}

// everything that makes this night different from the next one lives in data/
export const NIGHT = night1;
