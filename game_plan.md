# Santa's Midnight Rush: plan to grow it into a big game

Starting point: `sanata-clause.html` (keep it next to this file). Tools available: **Blender**, **ElevenLabs**, **Jev**.
Prices and licence terms below were checked on 23 December 2026. Check them again before release.

---

## 1. The goal

A browser game with several hours of play: several nights in several places, a story that connects them, and things to do beyond carrying gifts.

Aim for that first. A commercial-scale game needs artists, sound and level design, and a much longer schedule.

### Rules for the whole project

1. **The game is always playable.** Every step ends with a build that runs from start to finale.
2. **The game works with no network AI.** Jev only adds flavour. If it is slow, down or unpaid, a plain rule takes over.
3. **No API key in the browser.** Not for Jev, not for ElevenLabs.
4. **Audio and models are made before release**, then shipped as files.
5. **One system at a time.** Change it, play it, commit it.

---

## 2. What exists today

One HTML file, about 4,500 lines and 340 KB. Three.js 0.170.0 from a CDN. Everything is generated in code: textures, models, music and sounds.

### The game

- Town: Hollyhock Hollow / Starlight Square. Great Fir in the middle, Clock Tower north, canal south, ice rink, market, chapel.
- Full night: 24 gifts and 8 reindeer. Short night: 10 gifts and 4 reindeer.
- Named people with their own gifts and lines: Ingrid, Mira, Tomas, Lena, Bram, Wren, Felix, Ana, Jun, Otto, Sam, Hilde, plus Pip the dog and Priya.
- Small stories: Dancer needs a carrot from Felix, Prancer plays hide and seek, Sam proposes to Priya, Tomas and Lena become helpers.
- Snow Imps steal gifts; snowballs stop them.
- Delivered gifts light the tree. Finale: the Star, fireworks, a sleigh flight, then free roam.
- Save/continue, minimap, keyboard, mouse, gamepad and touch.

### Controls

| Key | Action |
|---|---|
| WASD / arrows, Shift | Walk, run |
| E / Enter | Pick up, give, talk, call reindeer |
| F / click | Snowball |
| Space | Jump |
| Q | Ho-ho-ho |
| H, M, ? | Hide HUD, mute, help |
| Drag, wheel | Turn camera, zoom |

### Recent work

- Santa: sculpted face, spectacles, strand beard, elbows and knees, blinking, mouth movement.
- Reindeer: sculpted bodies, mane, antlers, saddle blanket, jointed legs.
- Pressing E with no owner nearby lists who each carried gift is for.
- On-screen pointers to the owner of every carried gift.

### Code map (section headings inside the file)

| Area | Sections |
|---|---|
| Core | Core helpers, Quality profile, Renderer and post-processing |
| Art | Procedural textures, Sculpting helpers |
| World | World layout, Sky, Ground, Buildings, Props, Great Fir, Instanced passes, Weather, Lights, Environment map, Assemble the town |
| Characters | Rig, Townsfolk, Dogs, Reindeer, Santa, Snow Imps |
| Simulation | Navigation (A*), Crowd brain, Santa movement |
| Gameplay | Game state, Population, Gifts, Imps, Interactions, Ho-ho-ho, Finale, Sleigh, Save |
| Presentation | Particles, Audio, HUD, Minimap, Camera, Intro |
| Loop | Input, Per-frame updates, Main loop, Boot |

### Useful to know

- Axes: +x is east, +z is south. The Great Fir is at (0, -2). Units are roughly metres.
- Save key in `localStorage`: `starlight-square-night`, version 1.
- `window.__starlight` exposes the camera, Santa, gifts, reindeer and people. Use it for automated tests.
- `window.claude?.hot` calls are only for live reload inside Claude. They do nothing elsewhere and can be removed.
- Quality settings live in one object, `Q` (crowd 236 desktop, 120 touch).
- The file name is spelled `sanata-clause.html`. Rename it in the new project.

### Known weak points

- Lights and bloom wash out the view.
- Townsfolk look like pegs next to Santa and the reindeer.
- Not tested on a phone.
- Gameplay is mostly walk, pick up, deliver.
- The sleigh flight is a fixed path, not playable.
- The whole game has not been played start to finish since the latest changes.

---

## 3. Where each tool fits

```mermaid
flowchart LR
  subgraph Build["Before release, on your computer"]
    B[Blender] -->|.glb models and animations| A[assets/]
    E[ElevenLabs] -->|voice, sound, music files| A
  end
  A --> G[Game in the browser]
  G <-->|game state / decisions| S[Your small server]
  S <-->|API key stays here| J[Jev]
```

| Tool | Use it for | Do not use it for |
|---|---|---|
| **Blender** | Santa, reindeer, townsfolk, sleigh, buildings, props, animations, baked lighting | Things that already look good in code (snow, particles, light strings) |
| **ElevenLabs** | Character voices, Santa's laugh, barks, sound effects, possibly music | Live generation during play |
| **Jev** | Choosing what happens next from a fixed list: reactions, imp tactics, hints, playtesting | Writing text, per-frame movement, physics, anything with no fallback |

---

## 4. The work, in order

Do the phases in order. Each has a "done when" test.

### Phase 0: move to the new computer

- [ ] Before leaving this computer: commit the latest `sanata-clause.html` (some edits are staged, some are not), or copy the working file itself.
- [ ] New repository with `git`. Add this plan and the HTML.
- [ ] Install Node, Blender, a code editor.
- [ ] Run the game through a local server (`npx vite` or `python3 -m http.server`).
- [ ] Play one short night from start to finale. Write down every bug.
- [ ] Record a baseline: frame rate and screenshots of title, square, Santa, reindeer, finale.

**Done when:** the short night finishes on the new computer.

### Phase 1: fix what hurts now

**Glare**
- [ ] Tune bloom: `new UnrealBloomPass(size, 0.8, 0.55, 0.92)` is strength, radius, threshold. Try strength 0.45 and threshold 1.0.
- [ ] Lower light brightness: bulb `power = 4.2` in `addBulb`, and the `3.2` multiplier in `lanternAt`.
- [ ] Fade halos and light sprites that sit close to the camera.
- [ ] Add a "Glow: low / normal" setting.

**Finding people**
- [ ] Keep the pointers. Add a soft ring on the ground under each owner.
- [ ] Optional key that walks Santa to the nearest owner using the existing A* (`findPath`).

**Phones**
- [ ] Test on a real mid-range phone. Target 30 fps or better.
- [ ] Check that pointers and HUD do not overlap the touch controls.

**Done when:** a new player finds an owner without help, and the phone holds 30 fps.

### Phase 2: split the single file

Do this before adding content. Move code without changing behaviour.

```
santa-game/
  index.html
  src/
    main.js            boot and main loop
    core/              helpers, renderer, quality, input, save
    world/             town, buildings, props, sky, weather, lights
    characters/        santa, reindeer, townsfolk, dogs, imps
    sim/               navigation, crowd
    game/              gifts, interactions, finale, sleigh
    ui/                hud, pointers, minimap, camera
    audio/             player and manifest
    ai/                director (rules first, Jev optional)
  data/
    nights/night1.json gifts, spots, cast, story beats
    dialogue.json      every spoken line with an id
  assets/              models, audio, textures
  tools/               Blender and ElevenLabs scripts
  tests/               browser smoke test
```

- [ ] Use Vite. Install `three@0.170.0` from npm, same version, so nothing changes.
- [ ] Move one section at a time, in this order: helpers, audio, HUD, save, world, characters, gameplay. Run the game after each.
- [ ] Sections share many globals. Pass them in a small `ctx` object or export them from the module that owns them.
- [ ] Move gift spots, reindeer spots, cast and lines into `data/`. New nights depend on this.
- [ ] Smoke test with Playwright: load, start a short night, deliver every gift through `window.__starlight`, check the finale starts, check no console errors.

**Done when:** the game behaves the same as before and the smoke test passes.

### Phase 3: Blender art

Blender's job is to replace shapes made in code with real models. Export as **glTF binary (.glb)** and load with `GLTFLoader`.

**Order**
1. Santa (seen all the time)
2. Townsfolk (biggest visual gap)
3. Reindeer
4. Sleigh
5. Buildings and hero props (Great Fir, Clock Tower, stalls)

**Animations to make**

| Character | Clips |
|---|---|
| Santa | idle, walk, run, pick up, give, throw, wave, ho-ho-ho, sit in sleigh |
| Townsfolk | idle, walk, cheer, clap, wave, sit, skate, kneel |
| Reindeer | idle, graze, walk, gallop, fly |
| Imp | idle, run, steal, hit |

**Budgets (starting points, then measure)**

| Model | Triangles | Texture |
|---|---|---|
| Santa | 30k | 2048 |
| Reindeer | 12k | 1024 |
| Person, near | 5k | shared 2048 atlas |
| Person, far | 800 | same atlas |
| Building | 3k | shared trim sheet |

**Technical points**
- The crowd is drawn with instancing today. Skinned animated models do not instance simply. Use animated models for the nearest 20 or so people and keep the current instanced figures (or baked vertex animation) for the rest.
- Compress with `gltf-transform` (Meshopt) and KTX2 textures.
- Keep each character behind the same small interface: create, set position and heading, play animation. Then old and new versions can be swapped by a setting.
- Santa needs attachment points for the sack, carrot and snowball.
- Blender can be scripted with Python (`blender --background --python tools/build.py`), so an AI assistant can generate props and buildings and export them. Lifelike characters still need hand sculpting or a good base model.
- If you download or buy models, record each licence in `assets/CREDITS.md`.

**Done when:** all characters are Blender models and frame rate is still within target.

### Phase 4: ElevenLabs sound

**Voices**
- Today there are about 56 lines and 2,800 characters of dialogue. At $0.08 per 1,000 characters (v4) that is well under $1, even with many retakes.
- [ ] Give every line an id in `data/dialogue.json`.
- [ ] `tools/voice.js` reads that file, generates only new or changed lines, and saves `assets/voice/<id>.mp3`. The key comes from an environment variable on your computer.
- [ ] One voice per character: Santa warm and deep, children, elders, vendors. Do not copy a real person's voice.
- [ ] Play through the existing positional audio. Lower the music while someone speaks. Keep the text bubbles as subtitles.

**Sound effects**
- [ ] Footsteps (snow, stone, ice), sleigh bells, reindeer grunts, imp giggles, snowball hit, crowd murmur, clock strikes, fireworks, wind.
- [ ] Three or four variations of anything that repeats.
- [ ] Keep the code-made sounds as fallback.

**Music**
- The current music is synthesized from public-domain tunes and adds a layer as the tree lights up. Keep it unless you want something richer.
- If you use Eleven Music, export stems or separate layers so the build-up still works.

**Licence checks**
- Use a **paid plan**. Treat free-plan output as non-commercial.
- **Sound effects:** allowed inside a game. Do not ship or sell them as a standalone sound pack.
- **Eleven Music:** the terms allow games only as an "Indie Game" (under $500,000 lifetime revenue for the game and under $1,000,000 yearly game revenue for you) unless you have Enterprise. The plans from Free to Pro are listed for individuals only. Their product FAQ also says games need an extra licence, which conflicts with the terms. **Ask ElevenLabs in writing before shipping their music.**
- **Voices:** I found no game-specific clause. Read the current terms before release.

Sources: [music terms](https://elevenlabs.io/music-terms), [creative terms](https://elevenlabs.io/creative-terms), [terms of use](https://elevenlabs.io/terms-of-use), [API pricing](https://elevenlabs.io/pricing/api).

**Done when:** every named person speaks, and the game still works with sound muted.

### Phase 5: make it fun

**Pressure**
- [ ] A midnight deadline as an optional mode. The relaxed mode stays.
- [ ] Delivery streaks for quick, well-planned routes.
- [ ] Imps that steal from the sack if you let them get close.
- [ ] Weather: a short blizzard that hides the minimap.

**Rewards**
- [ ] Bigger sack, faster walk, sleigh-bell call that draws reindeer, a reindeer that sniffs out gifts.
- [ ] A scrapbook of people helped, with their thank-you lines.

**Playable sleigh flight** (the biggest single upgrade)
- [ ] Steer with the same controls; hold run to climb.
- [ ] Drop gifts down chimneys with E, with a simple landing arc.
- [ ] Rings of light or wind gusts to fly through.
- [ ] Reindeer you rescued affect speed and handling, so rescuing them matters.
- [ ] Build it as a separate test scene first, then join it to the night.

**Done when:** someone who has finished once wants to play again.

### Phase 6: make it big

| Night | Place | New idea |
|---|---|---|
| 1 | Starlight Square | Current game, learning the basics |
| 2 | Mountain village | Slopes, sled rides, avalanches |
| 3 | Harbour city | Boats, fog, rooftop chimney run |
| 4 | Frozen forest | Track lost reindeer by footprints |
| 5 | North Pole workshop | The culprit is faced |

**Story idea:** the squall was not an accident. Someone who never got a present has been sending the storms and the imps. Each night gives one clue. The ending is about giving them their gift, not beating them.

- [ ] A night is data plus its own buildings: layout, spots, cast, lines, goal.
- [ ] Load only the current night's assets.
- [ ] Save version 2: completed nights, unlocks, settings. Convert version 1 saves.
- [ ] Before building night 3, check that night 2 took noticeably less work than night 1. If not, improve the tools first.

**Done when:** night 2 is playable using mostly the same code.

---

## 5. Jev in detail

Jev is TypeSafe AI's model that **returns typed decisions, not text**. You send the current state and named questions; it answers with probabilities.

| Question type | Returns | Game example |
|---|---|---|
| `noul` (yes/no) | probability | "Does the player seem lost?" |
| `choice` | one of your options | How should this person react to Santa? |
| `score` | rating on your scale | How tense is this moment? |

Facts: early access (you have access); `POST https://api.typesafe.ai/v1/systemone` with a bearer key; SDK `@typesafe-ai/sdk`; TypeSafe states 70 to 500 ms, one outside test measured 319 to 375 ms; $0.042 per million input tokens, output free, half price on `jev-1.16.0` until 31 December 2026. Pin `jev-1.16.0`. Details: [docs](https://docs.typesafe.ai/introduction), [models](https://docs.typesafe.ai/models), [API](https://docs.typesafe.ai/api).

### Where to use it

1. **Playtest bot (do this first).** A script reads `window.__starlight`, asks Jev what to do next (go to gift, deliver, chase imp), and plays many nights overnight. It finds unreachable spots, dead ends and dull stretches. It runs on your computer, so there is no server and players are not affected.
2. **Night director.** Every 5 to 10 seconds: is the player lost, bored or overwhelmed? Then choose: helper gives a hint, more imps, fewer imps, a small event.
3. **Living crowd.** When Santa arrives, choose each named person's reaction and pick which pre-recorded line they say.
4. **Imp leader.** Choose a tactic: ambush, split, retreat, go for the sack. Movement stays in normal code.

### How to wire it in

```js
// ai/director.js
export async function decide(state, fallback) {
  try {
    const res = await fetch('/api/decide', { method: 'POST', body: JSON.stringify(state), signal: AbortSignal.timeout(800) });
    return res.ok ? await res.json() : fallback(state);
  } catch { return fallback(state); }
}
```

- `/api/decide` is your own small server (a serverless function is enough). It holds the key and defines the questions, so players cannot send their own.
- Never wait for it inside the frame loop. Apply the answer when it arrives.
- Write the rule-based `fallback` first. Compare Jev with it and keep Jev only where it is clearly better.
- Rate-limit per player and set a spending cap.

**Rough cost:** 1,000 tokens per decision every 5 seconds is about 720,000 tokens, or about $0.03, per player-hour at full price. This is an estimate; measure real token use.

### Cautions

- Send only game state. No names, no typed text, nothing personal. Children may well play this.
- TypeSafe's acceptable use policy forbids designs that encourage compulsive use by minors, so keep streaks and rewards gentle. It also forbids misleading people about AI-generated output.
- It is early access: terms, limits and price can change. Read their customer agreement and data terms before public release.

---

## 6. Testing and performance

- [ ] Smoke test on every commit (section 4, Phase 2).
- [ ] Screenshot the same views after art changes and compare.
- [ ] Targets: 60 fps on a laptop, 30 fps on a phone, first load under 5 seconds on home Wi-Fi.
- [ ] Watch draw calls and triangles with `renderer.info`.
- [ ] Ask two or three people who have never seen it to play while you watch silently.

---

## 7. Risks

| Risk | What to do |
|---|---|
| Scope grows without end | Finish one night well before starting night 2 |
| Splitting the file breaks things | Move in small steps, test after each |
| Blender art slows the game | Budgets, level of detail, measure after each model |
| Art styles clash | Pick one style: warm storybook, not photo-real |
| Jev is unavailable or changes | Rule fallback everywhere |
| Audio licence problem | Paid plan, written answer on music, keep synthesized fallback |

---

## 8. First session on the new computer

Paste this to your AI assistant:

> Read `GAME_PLAN.md` and `sanata-clause.html`. Do Phase 0 only. Start a local server, run the game, write a Playwright smoke test that plays a short night through `window.__starlight`, and list the bugs you find. Do not change game code yet. Ask before moving to Phase 1.

## 9. Decide before Phase 3

- Art style: storybook (recommended) or realistic?
- Free game, paid, or with ads? This affects audio licences.
- Desktop first or phone first?
- Who makes the Blender characters: you, an AI-assisted script, bought models, or an artist?
