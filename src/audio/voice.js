// Recorded voices. tools/voice.js writes public/assets/voice/<id>.mp3 and manifest.json.
// A line with no recording is silent and the text bubble carries it alone.
import { AUDIO } from './audio.js';

const DIR = 'assets/voice/';
let manifest = {};
const buffers = new Map();

export async function loadVoices() {
  try {
    const res = await fetch(DIR + 'manifest.json');
    if (res.ok) manifest = await res.json();
  } catch {
    /* voices are optional */
  }
}
export const hasVoice = (id) => !!manifest[id];

function buffer(id) {
  if (!buffers.has(id)) {
    // the hash in the query makes browsers fetch a re-recorded line again
    const job = fetch(`${DIR}${id}.mp3?${manifest[id].hash}`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => AUDIO.decode(data))
      .catch(() => null);
    buffers.set(id, job);
  }
  return buffers.get(id);
}

const speaking = new Map(); // speaker -> stop()
// speaker: anything with x and z, or null for a narrator heard everywhere
export async function speak(id, speaker = null) {
  if (!hasVoice(id) || !AUDIO.canSpeak()) return false;
  const buf = await buffer(id);
  if (!buf) return false;
  speaking.get(speaker)?.();
  speaking.set(speaker, AUDIO.playVoice(buf, speaker));
  return true;
}
export function hush(speaker = null) {
  speaking.get(speaker)?.();
  speaking.delete(speaker);
}
