// Close-up of anything in the running game, for checking art.
//   node tools/shot.mjs out.png "js expression run in the page" [x y z  lookX lookY lookZ] [--query '?art=code'] [--wait ms]
import { createServer } from 'vite';
import { chromium } from 'playwright';
const [out, code, ...rest] = process.argv.slice(2);
const flag = (n, d) => (rest.includes(n) ? rest[rest.indexOf(n) + 1] : d);
const cam = rest.slice(0, 6).map(Number);
const server = await createServer({ server: { port: 0 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  channel: process.env.CI ? undefined : 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.error(e.stack));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.error(m.text()));
await page.goto(server.resolvedUrls.local[0] + flag('--query', ''));
await page.waitForFunction(() => window.__starlight?.GAME.mode === 'title', null, { timeout: 60000 });
await page.waitForTimeout(500);
await page.click('#bFull');
await page.waitForTimeout(300);
await page.keyboard.press('KeyX');
await page.waitForTimeout(500);
if (code) console.log(await page.evaluate(code));
await page.waitForTimeout(+flag('--wait', 1200));
if (cam.length === 6 && !cam.some(Number.isNaN))
  await page.evaluate((c) => {
    const { camera } = __starlight;
    document.querySelector('#hud').style.visibility = document.querySelector('#labels').style.visibility = 'hidden';
    const set = () => {
      camera.position.set(c[0], c[1], c[2]);
      camera.lookAt(c[3], c[4], c[5]);
      camera.updateMatrixWorld();
    };
    const r = __starlight.composer.render.bind(__starlight.composer);
    __starlight.composer.render = (dt) => {
      set();
      r(dt);
    };
  }, cam);
await page.waitForTimeout(300);
await page.screenshot({ path: out });
await browser.close();
await server.close();
