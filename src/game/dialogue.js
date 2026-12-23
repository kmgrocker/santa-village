// Spoken lines. Every line has an id in data/dialogue.json, and the voice file is named after that id.
import data from '../../data/dialogue.json';

export const LINES = data.lines;
export const lineIds = (prefix) => Object.keys(LINES).filter((id) => id.startsWith(prefix + '.'));
export const hasLine = (id) => id in LINES;
export function lineText(id, vars = {}) {
  return LINES[id].text.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
}
