// Records the spoken lines with ElevenLabs. Only new or changed lines are sent.
//
//   npm run voice -- --dry-run      show what would be recorded; sends nothing
//   npm run voice -- --voices       list the voices in your account
//   npm run voice                   record every new or changed line
//   npm run voice -- mira santa.hoho      only these characters or line ids
//   npm run voice -- mira --redo          record them again even if unchanged
//
// Lines come from data/dialogue.json, voices from data/voices.json. A character
// without a voiceId gets one from your account on the first run, and the choice
// is saved in voices.json so it stays the same. Change it there if you dislike it.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const API = 'https://api.elevenlabs.io';
const USD_PER_1000_CHARS = 0.08; // eleven_v4, checked 23 December 2026
const PARALLEL = 2;

const path = (p) => fileURLToPath(new URL('../' + p, import.meta.url));
const OUT = path('public/assets/voice/');
const MANIFEST = OUT + 'manifest.json';
const VOICES = path('data/voices.json');

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
function writeJson(file, data) {
  writeFileSync(file + '.tmp', JSON.stringify(data, null, 2) + '\n');
  renameSync(file + '.tmp', file);
}
const digest = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stop(message) {
  console.error(message);
  process.exit(1);
}

const { values: opt, positionals: only } = parseArgs({
  allowPositionals: true,
  options: { 'dry-run': { type: 'boolean' }, voices: { type: 'boolean' }, redo: { type: 'boolean' } },
});

if (existsSync(path('.env'))) process.loadEnvFile(path('.env'));
const key = process.env.ELEVENLABS_API_KEY?.trim();
function needKey() {
  if (!key)
    stop('ELEVENLABS_API_KEY is not set. Add this line to .env, with your key after the =\n\n  ELEVENLABS_API_KEY=\n');
}

process.on('uncaughtException', (err) => stop(err.message));

async function api(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(API + url, {
      ...init,
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(60_000),
    });
    if (res.ok) return res;
    const body = (await res.text()).slice(0, 400);
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    throw new Error(`ElevenLabs answered ${res.status}: ${body}`);
  }
}

async function accountVoices() {
  const voices = [];
  let next = '';
  do {
    const page = await (await api('/v2/voices?page_size=100' + next)).json();
    voices.push(...page.voices);
    next = page.has_more && page.next_page_token ? '&next_page_token=' + encodeURIComponent(page.next_page_token) : '';
  } while (next);
  return voices;
}

const label = (voice, name) => (voice.labels?.[name] ?? '').toLowerCase().replace(/[\s-]+/g, '_');

// ---- casting ----
const config = readJson(VOICES);
const parts = Object.entries(config.cast).flatMap(([who, c]) => [c].flat().map((part) => ({ who, part })));

function autoCast(voices) {
  // cloned voices belong to real people, so they are never picked automatically
  const pool = voices.filter((v) => v.category !== 'cloned');
  if (!pool.length) stop('Your ElevenLabs account has no voices to cast. Add some from the Voice Library first.');
  const uses = new Map();
  for (const { part } of parts) if (part.voiceId) uses.set(part.voiceId, (uses.get(part.voiceId) ?? 0) + 1);
  for (const { who, part } of parts) {
    if (part.voiceId) continue;
    const score = (v) =>
      (label(v, 'gender') === part.gender ? 100 : 0) +
      (label(v, 'age') === part.age ? 10 : 0) -
      (uses.get(v.voice_id) ?? 0) * 25 +
      (v.category === 'premade' ? 1 : 0);
    const pick = pool.reduce((a, b) => (score(b) > score(a) ? b : a));
    part.voiceId = pick.voice_id;
    part.voiceName = pick.name;
    uses.set(pick.voice_id, (uses.get(pick.voice_id) ?? 0) + 1);
    console.log(`cast ${who} as ${pick.name}`);
  }
  writeJson(VOICES, config);
}

// ---- which lines ----
const { lines } = readJson(path('data/dialogue.json'));
const manifest = existsSync(MANIFEST) ? readJson(MANIFEST) : {};

for (const name of only)
  if (!lines[name] && !config.cast[name]) stop(`"${name}" is neither a line id nor a character with a voice.`);

function partFor(id, who) {
  const c = config.cast[who];
  return Array.isArray(c) ? c[parseInt(digest(id), 16) % c.length] : c;
}
const spoken = Object.entries(lines)
  .filter(([, l]) => l.who !== 'none')
  .map(([id, l]) => {
    const part = partFor(id, l.who);
    if (!part) stop(`Line ${id} is spoken by "${l.who}", who has no entry in data/voices.json.`);
    return { id, who: l.who, text: l.voice ?? l.text, part };
  });
const hashOf = ({ text, part }) =>
  digest(JSON.stringify([config.model, config.format, part.voiceId, part.stability ?? 0.5, text]));

const pending = () =>
  spoken.filter((l) => {
    if (only.length && !only.includes(l.id) && !only.includes(l.who)) return false;
    return opt.redo || manifest[l.id]?.hash !== hashOf(l) || !existsSync(OUT + l.id + '.mp3');
  });

function summary(todo) {
  const chars = todo.reduce((n, l) => n + l.text.length, 0);
  const usd = ((chars / 1000) * USD_PER_1000_CHARS).toFixed(2);
  return `${todo.length} of ${spoken.length} lines to record, ${chars} characters, about $${usd} at $${USD_PER_1000_CHARS} per 1,000`;
}

// ---- recording ----
async function record(line) {
  const res = await api(`/v1/text-to-speech/${line.part.voiceId}?output_format=${config.format}`, {
    method: 'POST',
    body: JSON.stringify({
      text: line.text,
      model_id: config.model,
      voice_settings: { stability: line.part.stability ?? 0.5 },
    }),
  });
  const audio = Buffer.from(await res.arrayBuffer());
  if (audio.length < 500) throw new Error('ElevenLabs sent back an empty recording');
  writeFileSync(OUT + line.id + '.mp3', audio);
  // saved after every line, so stopping halfway never pays twice
  manifest[line.id] = { hash: hashOf(line) };
  writeJson(MANIFEST, manifest);
  console.log(`${line.id}  ${line.part.voiceName ?? line.part.voiceId}  ${Math.round(audio.length / 1024)} KB`);
}

function dropRemovedLines() {
  const known = new Set(spoken.map((l) => l.id));
  for (const id of Object.keys(manifest)) {
    if (known.has(id)) continue;
    delete manifest[id];
    rmSync(OUT + id + '.mp3', { force: true });
    console.log(`removed ${id}: no longer in dialogue.json`);
  }
  writeJson(MANIFEST, manifest);
}

if (opt.voices) {
  needKey();
  for (const v of await accountVoices())
    console.log([v.voice_id, v.name, label(v, 'gender'), label(v, 'age'), v.labels?.accent, v.category].join('  '));
} else if (opt['dry-run']) {
  const todo = pending();
  for (const l of todo) console.log(`${l.id}  [${l.who}]  ${l.text}`);
  console.log(summary(todo));
  if (!key) console.log('ELEVENLABS_API_KEY is not set yet.');
} else {
  needKey();
  mkdirSync(OUT, { recursive: true });
  if (parts.some(({ part }) => !part.voiceId)) autoCast(await accountVoices());
  const queue = pending();
  const failed = [];
  console.log(summary(queue));
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let line; (line = queue.shift());) {
        try {
          await record(line);
        } catch (err) {
          failed.push(line.id);
          console.error(`${line.id}  FAILED  ${err.message}`);
          // a bad key or an empty balance will fail every other line too
          if (/answered 40[123]/.test(err.message)) queue.length = 0;
        }
      }
    }),
  );
  if (!only.length) dropRemovedLines();
  if (failed.length) stop(`Failed: ${failed.join(', ')}. Run the same command again to retry only what is missing.`);
  console.log('Done.');
}
