// Plays the game in a real browser through window.__starlight, with real key presses for every
// action, and fails on any console error. The parts do not depend on each other and run at once:
//
//   short    data check, G key, a short night played up to the finale
//   full     all 24 gifts and 8 reindeer, up to the finale
//   finale   a finished save is resumed, then the twelve chimes and the Star
//   flight   the sleigh flight, end card and free roam
//   handover hands really touch the gift, for every kind of person (handover2: the other half)
//
//   npm test                        everything
//   npm test -- short finale        only these parts
//   npm test -- --shots out/dir     also save screenshots
//   npm test -- --perf              only measure frame rate and draw calls (run it alone)
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const shots = opt('--shots');
const query = opt('--query') || '';
if (shots) mkdirSync(shots, { recursive: true });

const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];

async function part(name, run) {
  const t0 = Date.now();
  const log = (...a) => console.log(`[${name}]`, ...a);
  const browser = await chromium.launch({
    channel: process.env.CI ? undefined : 'chrome',
    headless: !args.includes('--headed'),
    args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.stack || e.message));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  const h = {
    page,
    log,
    shot: async (n) => shots && page.screenshot({ path: join(shots, n + '.png') }),
    until: (fn, arg, timeout = 30000) => page.waitForFunction(fn, arg, { timeout, polling: 100 }),
    title: () =>
      h.until(
        () => window.__starlight?.GAME.mode === 'title' && !document.querySelector('#title').classList.contains('gone'),
        null,
        60000,
      ),
    open: async () => {
      await page.goto(base + 'index.html' + query);
      await h.title();
    },
    begin: async (button) => {
      await page.click(button);
      await h.until(() => __starlight.GAME.mode === 'intro');
      await page.waitForTimeout(200);
      await page.keyboard.press('KeyX');
      await h.until(() => __starlight.GAME.mode === 'play');
    },
  };
  try {
    await run(h);
    if (errors.length) throw new Error(`${errors.length} console error(s)`);
    log(`PASS in ${Math.round((Date.now() - t0) / 1000)}s`);
    return true;
  } catch (e) {
    await page.screenshot({ path: `tests/failure-${name}.png` }).catch(() => {});
    for (const x of errors) console.error(`[${name}] console:`, x);
    console.error(`[${name}] FAIL`, e.message);
    return false;
  } finally {
    await browser.close();
  }
}

// put Santa beside something, let a frame settle, press E, repeat until it worked
const standBy = (h, kind, i) =>
  h.page.evaluate(
    ([kind, i]) => {
      const G = __starlight,
        S = G.SANTA;
      const o = { gift: G.GIFTS[i], owner: G.GIFTS[i]?.owner, deer: G.DEER[i], felix: G.NAMED.felix.person }[kind];
      S.x = o.x + 0.7;
      S.z = o.z + 0.7;
      S.vx = S.vz = 0;
    },
    [kind, i],
  );
async function press(h, kind, i, done, what) {
  for (let k = 0; k < 20; k++) {
    await standBy(h, kind, i);
    await h.page.waitForTimeout(80);
    await h.page.keyboard.press('KeyE');
    await h.page.waitForTimeout(120);
    if (await h.page.evaluate(done, i)) return;
  }
  const prompt = await h.page.evaluate(() => __starlight.findInteraction()?.label);
  throw new Error(`could not ${what} (prompt: ${prompt})`);
}

async function checkData(h) {
  const bad = await h.page.evaluate(() => {
    const { findPath, walkable, NIGHT, GIFTS } = __starlight,
      [sx, sz] = NIGHT.santaStart,
      out = [];
    const check = (what, x, z, r, who) => {
      if (!walkable(x, z, r, who)) out.push(`${what} is inside something`);
      else if (!findPath(sx, sz, x, z)) out.push(`${what} has no path`);
    };
    for (const g of GIFTS) if (g.state === 'ground') check('gift ' + g.item, g.x, g.z, 0.45, 'santa');
    for (const [n, [x, z]] of Object.entries(NIGHT.deerSpots)) check('reindeer ' + n, x, z, 0.5, 'deer');
    check('prancerHideout', ...NIGHT.prancerHideout, 0.5, 'deer');
    return out;
  });
  if (bad.length) throw new Error('night data: ' + bad.join('; '));
}

// runs in the page: give one gift with the E key's own code path and measure hands against their
// targets on every frame in which Santa and the owner both hold it
async function handOver(who) {
  const G = __starlight,
    S = G.SANTA;
  const { PRIG } = await import('/src/characters/townsfolk.js');
  const g = G.GIFTS.find((g) => g.state !== 'done' && (who === 'crowd' ? g.crowd : g.ownerKey === who)),
    o = g.owner;
  if (g.imp) g.imp = g.imp.gift = null;
  g.state = 'sack';
  G.GAME.sack.push(g);
  const front = o.pose === 'sit' || o.pose === 'vendor',
    a = front ? o.heading : o.heading + 0.4,
    d = o.pose === 'vendor' ? 2.1 : 1.6;
  Object.assign(S, { x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d, vx: 0, vz: 0 });
  await new Promise(requestAnimationFrame);
  G.doInteract({ kind: 'give', gift: g });
  const v = S.x !== undefined && S.root.position.clone(),
    m = S.root.matrix.clone();
  let gap = 0,
    frames = 0,
    apart = 9;
  const t0 = performance.now();
  while (G.HANDOVER.on && performance.now() - t0 < 12000) {
    await new Promise(requestAnimationFrame);
    const h = G.HANDOVER.on;
    // one goes all the way to the end by itself, the others are cut short the way walking off does it
    if (h && who !== 'crowd' && h.t > 3.4) G.finishHandover();
    if (!h || h.walking || h.t < 1.8 || h.t > 2.15) continue;
    frames++;
    apart = Math.min(apart, Math.hypot(S.x - o.x, S.z - o.z));
    for (const arm of S.arms) {
      v.set(0, -0.045, 0);
      arm.hand.updateWorldMatrix(true, false);
      gap = Math.max(gap, v.applyMatrix4(arm.hand.matrixWorld).distanceTo(arm.target));
    }
    if (o.reach)
      for (const k of [0, 1]) {
        if (!(k ? o.reach.wR : o.reach.wL)) continue;
        m.fromArray(PRIG.parts.mitten.arr, (o.i * 2 + k) * 16);
        gap = Math.max(
          gap,
          v
            .set(0, -0.3, 0)
            .applyMatrix4(m)
            .distanceTo(k ? o.reach.R : o.reach.L),
        );
      }
  }
  const pip = who === 'pip';
  return {
    gap: +gap.toFixed(3),
    apart: +apart.toFixed(2),
    frames,
    kept: pip ? o.collar : !!g.hold && !!o.carry,
    free: !G.HANDOVER.on && !S.act,
  };
}

async function handovers(h, kinds) {
  await h.open();
  await h.begin('#bFull');
  const bad = [];
  for (const who of kinds) {
    const r = await h.page.evaluate(handOver, who);
    h.log(who, JSON.stringify(r));
    if (!r.frames || r.gap > 0.06) bad.push(`${who}: a hand is ${r.gap} m away from the gift while both hold it`);
    if (r.apart < 0.9) bad.push(`${who}: Santa stands only ${r.apart} m away`);
    if (!r.kept) bad.push(`${who}: does not have the gift afterwards`);
    if (!r.free) bad.push(`${who}: Santa is still held after the handover`);
  }
  if (kinds.includes('sam')) {
    // his gift is a ring: he has to reach Priya with it, on the ice
    await h.until(() => __starlight.NAMED.priya.person.carry, null, 25000);
    const d = await h.page.evaluate(() => {
      const { sam, priya } = __starlight.NAMED;
      return Math.hypot(sam.person.x - priya.person.x, sam.person.z - priya.person.z);
    });
    h.log(`Sam proposed from ${d.toFixed(2)} m away`);
    if (d < 0.6 || d > 1.7) bad.push(`Sam proposed from ${d.toFixed(2)} m away`);
  }
  if (bad.length) throw new Error(bad.join('; '));
}

async function walkingAndGuide(h, i) {
  const at = () => h.page.evaluate(() => [__starlight.SANTA.x, __starlight.SANTA.z]);
  await h.page.evaluate(() => ([__starlight.SANTA.x, __starlight.SANTA.z] = __starlight.NIGHT.santaStart));
  const a = await at();
  await h.page.keyboard.down('KeyW');
  await h.page.waitForTimeout(1200);
  await h.page.keyboard.up('KeyW');
  const b = await at();
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) throw new Error('W does not move Santa');
  await h.page.keyboard.press('KeyG');
  await h.until(
    (i) =>
      Math.hypot(
        __starlight.GIFTS[i].owner.x - __starlight.SANTA.x,
        __starlight.GIFTS[i].owner.z - __starlight.SANTA.z,
      ) < 2.4,
    i,
    40000,
  );
  h.log('G walked Santa to the owner');
  await h.shot('3-owner-ring');
}

async function playNight(h, guide) {
  const total = await h.page.evaluate(() => __starlight.GIFTS.length);
  for (let i = 0; i < total; i++) {
    // gifts carried by imps: two snowballs free the gift
    for (let k = 0; k < 25 && (await h.page.evaluate((i) => __starlight.GIFTS[i].state === 'imp', i)); k++) {
      await h.page.evaluate((i) => {
        const G = __starlight,
          S = G.SANTA,
          m = G.GIFTS[i].imp;
        m.stun = Math.max(m.stun, 1.5);
        S.x = m.x;
        S.z = m.z - 3;
        S.vx = S.vz = 0;
        S.heading = Math.atan2(m.x - S.x, m.z - S.z);
      }, i);
      await h.page.waitForTimeout(60);
      await h.page.keyboard.press('KeyF');
      await h.page.waitForTimeout(900);
    }
    await press(h, 'gift', i, (i) => ['sack', 'done'].includes(__starlight.GIFTS[i].state), `pick up gift ${i}`);
    if (i === 0 && guide) await walkingAndGuide(h, i);
    await press(h, 'owner', i, (i) => __starlight.GIFTS[i].state === 'done', `deliver gift ${i}`);
    if (i === 0) {
      await h.page.waitForTimeout(500);
      await h.shot('4-delivered');
    }
  }
  h.log(`delivered ${total} gifts`);
  const deer = await h.page.evaluate(() => __starlight.DEER.filter((d) => d.inPlay).map((d) => [d.i, d.name]));
  for (const [i, name] of deer) {
    if (name === 'Dancer') {
      await press(h, 'deer', i, () => __starlight.GAME.dancerKnown, 'meet Dancer');
      await press(h, 'felix', 0, () => __starlight.GAME.carrot, 'get the carrot');
    }
    if (name === 'Prancer') {
      await press(h, 'deer', i, () => __starlight.GAME.prancerMoved, 'startle Prancer');
      await h.until((i) => __starlight.DEER[i].mode === 'lost', i, 40000);
    }
    await press(h, 'deer', i, (i) => __starlight.DEER[i].home, `call ${name}`);
  }
  h.log(`called ${deer.length} reindeer home`);
  await h.until(() => __starlight.GAME.mode === 'finale', null, 20000);
}

const PARTS = {
  short: async (h) => {
    await h.open();
    await h.page.waitForTimeout(800);
    await h.shot('1-title');
    await h.begin('#bShort');
    await checkData(h);
    await h.page.waitForTimeout(1500);
    await h.shot('2-start');
    await playNight(h, true);
  },
  full: async (h) => {
    await h.open();
    await h.begin('#bFull');
    await checkData(h);
    await playNight(h, false);
  },
  handover: (h) => handovers(h, ['crowd', 'tomas', 'otto', 'pip']),
  handover2: (h) => handovers(h, ['sam', 'felix', 'jun', 'bram']),
  finale: async (h) => {
    await resumeFinished(h);
    await h.until(() => __starlight.GAME.finaleT > 22.5, null, 60000);
    await h.shot('5-star');
  },
  flight: async (h) => {
    await resumeFinished(h);
    await h.page.evaluate(() => (__starlight.GAME.finaleT = 24)); // skip the chimes, 'finale' covers them
    await h.until(() => __starlight.SANTA.inSleigh, null, 30000);
    await h.page.waitForTimeout(3500);
    await h.shot('6-flight');
    await h.until(() => __starlight.GAME.mode === 'ending', null, 60000);
    await h.page.click('#bWander');
    await h.until(() => __starlight.GAME.mode === 'free');
    await h.page.waitForTimeout(800);
    await h.shot('7-free-roam');
  },
};

// the tab was closed between the last delivery and the finale
async function resumeFinished(h) {
  await h.page.addInitScript(() => {
    if (sessionStorage.seeded) return;
    sessionStorage.seeded = 1;
    const story = ['ingrid', 'mira', 'tomas', 'lena', 'jun', 'otto', 'sam', 'pip'];
    const gifts = [...story.map((k) => 'g-' + k), 'c-0', 'c-1'];
    const deer = ['Dasher', 'Dancer', 'Vixen', 'Comet'];
    localStorage.setItem(
      'starlight-square-night',
      JSON.stringify({ v: 1, variant: 'short', gifts, deer, elapsed: 60 }),
    );
  });
  await h.open();
  await h.page.click('#bCont');
  await h.until(() => __starlight.GAME.mode === 'finale', null, 20000);
  h.log('resumed, finale started');
}

async function perf(h) {
  await h.open();
  await h.begin('#bFull');
  await h.page.waitForTimeout(3000);
  const info = await h.page.evaluate(async () => {
    const r = __starlight.renderer;
    r.info.autoReset = false;
    r.info.reset();
    let n = 0;
    const t = performance.now();
    while (performance.now() - t < 4000) {
      await new Promise(requestAnimationFrame);
      n++;
    }
    const k = n / ((performance.now() - t) / 1000);
    return {
      fps: Math.round(k),
      calls: Math.round(r.info.render.calls / n),
      triangles: Math.round(r.info.render.triangles / n),
      pixelRatio: r.getPixelRatio(),
    };
  });
  h.log(JSON.stringify(info));
}

let ok;
if (args.includes('--perf')) ok = [await part('perf', perf)];
else {
  const named = args.filter((a) => a in PARTS);
  ok = await Promise.all((named.length ? named : Object.keys(PARTS)).map((n) => part(n, PARTS[n])));
}
await server.close();
process.exit(ok.every(Boolean) ? 0 : 1);
