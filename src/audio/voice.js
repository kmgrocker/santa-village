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

const RATE = 40; // loudness samples per second, enough for lips
function envelope(buf) {
  const d = buf.getChannelData(0),
    step = Math.floor(buf.sampleRate / RATE),
    out = new Float32Array(Math.ceil(d.length / step));
  let top = 1e-4;
  for (let i = 0; i < out.length; i++) {
    let sum = 0,
      n = 0;
    for (let j = i * step; j < Math.min(d.length, (i + 1) * step); j += 4) {
      sum += d[j] * d[j];
      n++;
    }
    out[i] = Math.sqrt(sum / Math.max(1, n));
    top = Math.max(top, out[i]);
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, (out[i] / top) * 1.3);
  return out;
}

const speaking = new Map(); // speaker -> { stop, env, at }
// speaker: anything with x and z, or null for a narrator heard everywhere.
// Resolves to the length in seconds, or 0 when nothing plays.
export async function speak(id, speaker = null) {
  if (!hasVoice(id) || !AUDIO.canSpeak()) return 0;
  const buf = await buffer(id);
  if (!buf) return 0;
  speaking.get(speaker)?.stop();
  buf.env ??= envelope(buf);
  speaking.set(speaker, { stop: AUDIO.playVoice(buf, speaker), env: buf.env, at: performance.now() });
  return buf.duration;
}
// how loud this speaker is right now, 0 to 1, so mouths can move with the recording
export function voiceLevel(speaker) {
  const s = speaking.get(speaker);
  if (!s) return 0;
  const i = Math.floor(((performance.now() - s.at) / 1000) * RATE);
  if (i < s.env.length) return s.env[i];
  speaking.delete(speaker);
  return 0;
}
export function hush(speaker = null) {
  speaking.get(speaker)?.stop();
  speaking.delete(speaker);
}
// fetch and decode ahead of time, so a line starts on cue
export function warmVoice(id) {
  if (hasVoice(id) && AUDIO.canSpeak()) buffer(id);
}
