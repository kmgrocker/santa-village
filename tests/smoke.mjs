// Plays the game in a real browser through window.__starlight, with real key presses for every
// action, and fails on any console error. The parts do not depend on each other and run at once:
//
//   short    data check, G key, a short night played up to the finale
//   full     all 24 gifts and 8 reindeer, up to the finale
//   finale   a finished save is resumed, then the twelve chimes and the Star
//   flight   the sleigh flight, end card and free roam
//   jump     stairs, and Space over and onto low things, but not over the canal wall
//   snow     snowballs stop at walls and fly where nothing is in the way; imps steal, hide and give back
//   crowd    random events do not depend on the frame rate; nobody jumps on or off a bench
//   touch    on a phone, the eye button leaves only the joystick, which still walks, and brings the rest back
//   quality  the crowd culling leaves nobody out, and the resolution settles instead of flapping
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
  const page = await browser.newPage(
    name === 'touch'
      ? { viewport: { width: 375, height: 640 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1280, height: 800 } },
  );
  // a controller somebody is using on this computer would steer Santa in here too
  await page.addInitScript(() => (navigator.getGamepads = () => []));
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

// walk one way from a spot, pressing Space after `jumpAt` ms, and note where Santa went. With `far` he walks
// until he is that many metres away, however slow the computer is, and gives up after 40 s
async function dash(h, from, yaw, { jumpAt = null, ms = 1200, far = null } = {}) {
  await h.page.evaluate(
    ([[x, z], yaw]) => {
      const { SANTA: S, CAM } = __starlight;
      Object.assign(S, { x, z, y: 0, vx: 0, vz: 0, vy: 0, air: false });
      CAM.yaw = yaw;
      CAM.manualT = 9;
      const log = (window.__path = []);
      const step = () => {
        log.push([S.x, S.y, S.z, S.air]);
        if (log === window.__path) requestAnimationFrame(step);
      };
      step();
    },
    [from, yaw],
  );
  await h.page.keyboard.down('KeyW');
  if (jumpAt !== null) {
    await h.page.waitForTimeout(jumpAt);
    await h.page.keyboard.press('Space');
    await h.page.waitForTimeout(ms - jumpAt);
  } else if (far !== null) {
    const away = ([[x, z], far]) => Math.hypot(__starlight.SANTA.x - x, __starlight.SANTA.z - z) > far;
    await h.until(away, [from, far], 40000).catch(() => {});
  } else await h.page.waitForTimeout(ms);
  await h.page.keyboard.up('KeyW');
  await h.until(() => !__starlight.SANTA.air);
  return h.page.evaluate(() => {
    const p = window.__path;
    window.__path = null;
    const last = p[p.length - 1];
    // the biggest rise in one frame beyond what the slope of the stairs explains
    let jerk = 0;
    for (let i = 2; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]];
      if (!a[3] && !b[3]) jerk = Math.max(jerk, Math.abs(b[1] - a[1]) - 1.5 * Math.hypot(b[0] - a[0], b[2] - a[2]));
    }
    return { x: last[0], y: last[1], z: last[2], top: Math.max(...p.map((q) => q[1])), jerk };
  });
}
async function jumping(h) {
  await h.open();
  await h.begin('#bFull');
  const bad = [];
  const check = (name, r, ok) => {
    h.log(
      name,
      JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)),
    );
    if (!ok) bad.push(name);
  };
  let r = await dash(h, [0, -30.4], 0, { ms: 1600 });
  check('walks up the clock tower stairs', r, r.y > 0.45 && r.jerk < 0.03);
  r = await dash(h, [-22, -29.5], 0, { ms: 1600 });
  check('walks up the chapel step', r, r.y > 0.18);
  // a bench square to the street and one at an angle; walk at each from the front
  const benches = await h.page.evaluate(async () => {
    const { BENCHES } = await import('/src/world/layout.js');
    __starlight.PEOPLE.forEach((p) => p.pose !== 'sit' && !p.fixed && (p.x += 200)); // nobody in the way
    const skew = (b) => Math.abs(Math.sin(2 * b.rot));
    const free = BENCHES.filter((b) => b.seats.every((s) => s.occ !== 'otto')).sort((a, b) => skew(a) - skew(b));
    for (const b of free) for (const s of b.seats) s.occ = { pose: 'away' }; // and nobody sits down meanwhile
    return [free[0], free[free.length - 1]].map((b) => ({ x: b.x, z: b.z, rot: b.rot }));
  });
  for (const b of benches) {
    const front = (d) => [b.x + Math.sin(b.rot) * d, b.z + Math.cos(b.rot) * d];
    const past = (r) => -((r.x - b.x) * Math.sin(b.rot) + (r.z - b.z) * Math.cos(b.rot));
    const at = ` (bench turned ${((b.rot * 180) / Math.PI).toFixed(0)}°)`;
    r = await dash(h, front(2), b.rot);
    check('a bench stops him when he walks' + at, { ...r, past: past(r) }, past(r) < 0);
    r = await dash(h, front(2.1), b.rot, { jumpAt: 250 });
    check('Space takes him over a bench' + at, { ...r, past: past(r) }, past(r) > 0.6 && r.top > 1);
    r = await dash(h, front(1.6), b.rot, { jumpAt: 60, ms: 480 });
    check('he can stand on a bench' + at, { ...r, past: past(r) }, Math.abs(r.y - 0.49) < 0.02);
  }
  r = await dash(h, [0, 22.6], 0, { jumpAt: 450, ms: 1300 });
  check('he can hop up on the fountain', r, r.top > 0.9 && Math.abs(r.y - 0.62) < 0.02);
  // over the bridge from both banks. Short frames make short steps, which is how a fast screen could trap him
  for (const [bank, from, yaw] of [
    ['south', [0, 50.6], 0],
    ['north', [0, 35.4], Math.PI],
  ])
    for (const hz of [60, 144]) {
      await h.page.evaluate((hz) => (window.__dtCap = 1 / hz), hz);
      r = await dash(h, from, yaw, { far: 14.5 });
      const went = Math.abs(r.z - from[1]);
      check(`crosses the bridge from the ${bank} bank at ${hz} Hz`, { ...r, went }, went > 14.5 && r.jerk < 0.03);
    }
  await h.page.evaluate(() => delete window.__dtCap);
  // straight at the wall, somewhere with nothing else in the way and well clear of the bridge
  const wallX = await h.page.evaluate(() => {
    for (let x = 8; x < 45; x++)
      if ([35.4, 36, 36.5, 37].every((z) => __starlight.walkable(x, z, 0.6, 'santa'))) return x;
  });
  r = await dash(h, [wallX, 35.6], Math.PI, { jumpAt: 300 });
  check('the canal wall still stops him', r, r.z > 37.2 && r.z < 37.9);
  await h.page.keyboard.press('KeyQ');
  await h.until(() => __starlight.SANTA.act === 'ho', null, 2000);
  if (bad.length) throw new Error('failed: ' + bad.join('; '));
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
  jump: jumping,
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

  async snow(h) {
    await h.open();
    await h.begin('#bFull');
    const put = (x, z, heading) =>
      h.page.evaluate(
        ([x, z, heading]) => {
          const S = __starlight.SANTA;
          Object.assign(S, { x, z, vx: 0, vz: 0, heading });
        },
        [x, z, heading],
      );
    // throw with the F key and report where the ball ends up
    const toss = async (x, z, heading) => {
      await h.until(() => !__starlight.SANTA.act);
      await put(x, z, heading);
      await h.page.evaluate(() => {
        const balls = [];
        __starlight.scene.traverse(
          (o) => o.geometry?.parameters?.radius === 0.09 && !o.isInstancedMesh && balls.push(o),
        );
        let ball = null;
        window.__ball = null;
        const step = () => {
          ball ??= balls.find((b) => b.visible);
          if (ball && !ball.visible) window.__ball = ball.position.toArray();
          else requestAnimationFrame(step);
        };
        step();
      });
      await h.page.keyboard.press('KeyF');
      await h.until(() => window.__ball, null, 10000);
      return h.page.evaluate(() => window.__ball.map((v) => +v.toFixed(2)));
    };
    await h.page.evaluate(() => {
      const G = __starlight;
      G.IMPLIST.forEach((i) => ((i.alive = false), (i.gone = 0), (i.g.visible = false)));
      G.PEOPLE.forEach((p) => !p.fixed && (p.x += 200)); // nobody in the way
    });
    const near = (a, b, d) => Math.abs(a - b) < d;
    const bad = [];
    for (const [name, at, ok] of [
      ['a house', [-42, 12.5, -Math.PI / 2], (b) => near(b[0], -46.2, 0.5)],
      ['the clock tower', [2, -29, Math.PI], (b) => near(b[2], -34, 0.7)],
      ['the back of a stall', [33.5, -12.4, Math.PI / 2], (b) => near(b[0], 36.2, 0.6)],
      ['the open street', [-26, -10, 0], (b) => near(b[2], 4.4, 1) && b[1] < 0.8],
      ['over the canal wall', [20, 33, 0], (b) => b[2] > 39],
    ]) {
      const b = await toss(...at);
      h.log(`snowball at ${name}`, JSON.stringify(b));
      if (!b || !ok(b)) bad.push('snowball at ' + name);
    }
    const imps = await h.page.evaluate(async () => {
      const { spawnImp, impHit } = await import('/src/game/imps.js');
      const { camera, SANTA, GAME, GIFTS, IMPLIST, NIGHT, walkable } = __starlight;
      const frame = () => new Promise(requestAnimationFrame);
      const imp = IMPLIST[4],
        most = NIGHT.variants.full.imps;
      // new imps start where the camera is not looking
      let seen = 0;
      for (let k = 0; k < 60; k++) {
        spawnImp(imp);
        const v = camera.position.clone().set(imp.x, 0.6, imp.z).project(camera);
        if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) seen++;
      }
      // it goes and takes a gift, but never while enough imps have one already
      IMPLIST.forEach((i) => (i.alive = !!i.gift || i === imp));
      const held = () => GIFTS.filter((g) => g.state === 'imp').length;
      imp.stealT = 0;
      for (let k = 0; k < 30; k++) await frame();
      const waited = !imp.goal && held() === most;
      const other = IMPLIST.find((i) => i.gift);
      impHit(other);
      impHit(other);
      const g = GIFTS.find(
        (g) => g.state === 'ground' && !g.safeUntil && Math.hypot(g.x - SANTA.x, g.z - SANTA.z) > 25,
      );
      imp.x = g.x + (walkable(g.x + 2, g.z) ? 2 : -2);
      imp.z = g.z;
      imp.stealT = 0;
      const t0 = performance.now();
      while (!imp.gift && performance.now() - t0 < 8000) await frame();
      const took = imp.gift;
      for (let k = 0; k < 40; k++) await frame();
      const carried = !!took && took.state === 'imp' && Math.hypot(took.x - imp.x, took.z - imp.z) < 0.1;
      impHit(imp);
      impHit(imp);
      return {
        seen,
        waited,
        took: !!took,
        carried,
        gaveBack: took?.state === 'ground' && !took.imp && walkable(took.x, took.z, 0.4),
        most: held() <= most,
        tagged: GAME.impsTagged,
      };
    });
    h.log('imps', JSON.stringify(imps));
    for (const k of ['waited', 'took', 'carried', 'gaveBack', 'most']) if (!imps[k]) bad.push('imps: ' + k);
    if (imps.seen > 3) bad.push('imps appear in plain sight');
    if (bad.length) throw new Error('failed: ' + bad.join('; '));
  },
  async crowd(h) {
    await h.open();
    await h.begin('#bFull');
    const rates = await h.page.evaluate(async () => {
      const { clock, times } = await import('/src/core/helpers.js');
      const was = clock.dt;
      const out = [30, 60, 144].map((fps) => {
        clock.dt = 1 / fps;
        let n = 0;
        for (let k = 0; k < fps * 1200; k++) n += times(2);
        return +(n / 1200).toFixed(2);
      });
      clock.dt = was;
      return out;
    });
    h.log('something that happens twice a second, at 30, 60 and 144 fps:', JSON.stringify(rates));
    const sat = await h.page.evaluate(async () => {
      const { BENCHES } = await import('/src/world/layout.js');
      const { clock } = await import('/src/core/helpers.js');
      const { clearOf } = await import('/src/sim/crowd.js');
      const seats = BENCHES.flatMap((b) => b.seats).filter((s) => !s.occ);
      const who = __starlight.PEOPLE.filter((p) => !p.named && !p.leader && !p.zone && !p.fixed && p.mode === 'path');
      const watch = seats.slice(0, 6).map((s, i) => {
        const p = who[i];
        p.seat = s;
        s.occ = p;
        p.x = s.x + Math.sin(s.rot) * 1.8;
        p.z = s.z + Math.cos(s.rot) * 1.8;
        p.pose = 'idle';
        p.act = { kind: 'sit', dur: 1, seat: s };
        p.dest = clearOf(p, s);
        p.mode = 'path';
        p.path = [p.dest];
        p.pi = p.stuckT = 0;
        return { p, s, x: p.x, z: p.z, y: p.anim.yOff, sat: false, up: false, fast: 0, drop: 0 };
      });
      const t0 = performance.now();
      while (performance.now() - t0 < 14000 && watch.some((w) => !w.up)) {
        await new Promise(requestAnimationFrame);
        for (const w of watch) {
          const { p, s } = w;
          if (w.up) continue;
          w.fast = Math.max(w.fast, Math.hypot(p.x - w.x, p.z - w.z) / clock.dt);
          w.drop = Math.max(w.drop, Math.abs(p.anim.yOff - w.y) / clock.dt);
          [w.x, w.z, w.y] = [p.x, p.z, p.anim.yOff];
          if (p.pose === 'sit' && !p.act.move && Math.hypot(p.x - s.x, p.z - s.z) < 0.02) w.sat = true;
          if (w.sat && p.mode === 'path') w.up = true;
        }
      }
      return {
        sat: watch.filter((w) => w.sat).length,
        up: watch.filter((w) => w.up).length,
        fastest: +Math.max(...watch.map((w) => w.fast)).toFixed(2),
        drop: +Math.max(...watch.map((w) => w.drop)).toFixed(2),
      };
    });
    h.log('six people sit down and get up, speeds in m/s', JSON.stringify(sat));
    if (rates.some((r) => Math.abs(r - 2) > 0.15)) throw new Error('chances depend on the frame rate');
    if (sat.sat < 6 || sat.up < 6) throw new Error('somebody did not sit down or get up');
    if (sat.fastest > 3 || sat.drop > 2) throw new Error('somebody jumped on or off a bench');
  },
  async touch(h) {
    await h.open();
    await h.begin('#bFull');
    // what can be seen: not hidden, and not faded out by itself or by anything around it
    const seen = () =>
      h.page.evaluate(() =>
        [
          '#joy',
          '#bHide',
          '#bHelp',
          '#fir',
          '#clockhud',
          '#deer .panel',
          '#mapwrap',
          '#sack',
          '#tJump',
          '#tHo',
          '#tThrow',
          '#labels',
        ]
          .filter((q) => {
            const el = document.querySelector(q);
            if (getComputedStyle(el).visibility === 'hidden') return false;
            for (let e = el; e; e = e.parentElement) if (+getComputedStyle(e).opacity < 0.05) return false;
            return true;
          })
          .join(' '),
      );
    const before = await seen();
    if (before.split(' ').length < 12) throw new Error('missing at the start, only: ' + before);
    if (await h.page.isVisible('#tWalk')) throw new Error('Guide is shown with an empty sack');
    await h.page.tap('#bHide');
    await h.page.waitForTimeout(500);
    const bare = await seen();
    if (bare !== '#joy #bHide') throw new Error('still shown after hiding: ' + bare);
    const at = () => h.page.evaluate(() => [__starlight.SANTA.x, __starlight.SANTA.z]);
    const a = await at();
    const box = await h.page.locator('#joy').boundingBox();
    await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await h.page.mouse.down();
    await h.page.mouse.move(box.x + box.width / 2, box.y + 20);
    await h.page.waitForTimeout(1500);
    await h.page.mouse.up();
    const b = await at(),
      walked = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (walked < 1) throw new Error(`the joystick does not walk with the HUD hidden (${walked.toFixed(2)} m)`);
    await h.shot('touch-bare');
    await h.page.tap('#bHide');
    await h.page.waitForTimeout(500);
    if ((await seen()) !== before) throw new Error('not everything came back: ' + (await seen()));
    h.log(`walked ${walked.toFixed(1)} m with the HUD hidden`);
  },
  async quality(h) {
    await h.open();
    await h.begin('#bFull');
    const crowd = await h.page.evaluate(async () => {
      const { PRIG } = await import('/src/characters/townsfolk.js');
      const { camera, CAM, PEOPLE } = __starlight;
      let missing = 0,
        near = 0,
        far = 0,
        skipped = 0;
      // look all the way round; everyone on the screen has to be in one of the two lists
      for (let k = 0; k < 24; k++) {
        CAM.yaw += Math.PI / 12;
        CAM.manualT = 5;
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const drawn = new Set([...PRIG.near, ...PRIG.far]);
        near = Math.max(near, PRIG.near.length);
        far = Math.max(far, PRIG.far.length);
        skipped = Math.max(skipped, PEOPLE.length - drawn.size);
        for (const p of PEOPLE) {
          const v = camera.position
            .clone()
            .set(p.x, p.y + 1, p.z)
            .project(camera);
          if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && Math.abs(v.z) < 1 && !drawn.has(p.i)) missing++;
        }
      }
      return { missing, near, far, skipped };
    });
    h.log('crowd', JSON.stringify(crowd));
    if (crowd.missing || !crowd.near || !crowd.far || !crowd.skipped) throw new Error('crowd culling is wrong');

    // ten minutes on pretend computers, one check every 2.5 seconds
    const ratio = await h.page.evaluate(async () => {
      const { nextRatio } = await import('/src/game/worldUpdates.js');
      const play = (fpsAt, start) => {
        const P = { good: 0, before: 0, ceiling: Infinity, retryAt: 0, wait: 30000 };
        let r = start,
          changes = 0;
        for (let now = 0; now < 600000; now += 2500) {
          const n = nextRatio(P, fpsAt(r), r, 1.75, now);
          if (n !== r) changes++;
          r = n;
        }
        return { r: +r.toFixed(2), changes };
      };
      return {
        fast: play(() => 60, 1),
        slow: play(() => 25, 1.75),
        border: play((r) => (r > 1.12 ? 38 : 60), 1), // the case that used to flap for ever
        dip: play((r) => (r > 1.12 ? 48 : 60), 1),
      };
    });
    h.log('resolution', JSON.stringify(ratio));
    if (ratio.fast.r < 1.7 || ratio.slow.r !== 0.72) throw new Error('resolution does not adapt');
    for (const k of ['border', 'dip'])
      if (ratio[k].r > 1.12 || ratio[k].r < 0.9 || ratio[k].changes > 14) throw new Error(`resolution flaps (${k})`);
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
