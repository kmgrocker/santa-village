// Intro
import { $, V3, clamp, clock, smoothstep } from '../core/helpers.js';
import { IS_TOUCH } from '../core/quality.js';
import { camera, canvas } from '../core/renderer.js';
import { SANTA } from '../characters/santa.js';
import { GAME } from '../game/state.js';
import { lineIds, lineText } from '../game/dialogue.js';
import { hush, speak } from '../audio/voice.js';
import { toast, updateClockHUD, updateProgressHUD, updateSackHUD } from './hud.js';
import { CAM } from './camera.js';

const INTRO = {
  t: 0,
  lines: lineIds('intro'),
  shown: -1,
};
export function startIntro() {
  GAME.mode = 'intro';
  INTRO.t = 0;
  INTRO.shown = -1;
  $('#story').hidden = false;
  camera.userData.look = null;
}
export function introCamera() {
  const t = (INTRO.t += clock.dt);
  const D = 12;
  const u = smoothstep(0, 1, clamp(t / D, 0, 1));
  const p0 = V3(-26, 34, -64),
    p1 = V3(14, 14, -46),
    p2 = V3(SANTA.x + Math.sin(CAM.yaw) * 7.6 * 0.95, SANTA.y + 4.0, SANTA.z + Math.cos(CAM.yaw) * 7.6 * 0.95);
  const a = p0.clone().lerp(p1, u),
    b = p1.clone().lerp(p2, u),
    p = a.lerp(b, u);
  const l0 = V3(0, 22, -39),
    l1 = V3(SANTA.x, SANTA.y + 1.9, SANTA.z);
  const l = l0.lerp(l1, smoothstep(0.35, 1, u));
  camera.position.copy(p);
  camera.lookAt(l);
  const line = Math.min(2, Math.floor(t / (D / 3)));
  if (line !== INTRO.shown) {
    INTRO.shown = line;
    const el = $('#storyline');
    el.classList.remove('on');
    setTimeout(() => {
      if (GAME.mode !== 'intro') return;
      el.textContent = lineText(INTRO.lines[line]);
      speak(INTRO.lines[line]);
      el.classList.add('on');
    }, 350);
  }
  if (t > D + 0.6) enterPlay();
}
export function skipIntro() {
  if (GAME.mode === 'intro') enterPlay();
}
export function enterPlay() {
  GAME.mode = 'play';
  hush();
  $('#story').hidden = true;
  if (IS_TOUCH) $('#touch').hidden = false;
  $('#storyline').classList.remove('on');
  $('#hud').hidden = false;
  CAM.yaw = Math.PI;
  CAM.tx = SANTA.x;
  CAM.tz = SANTA.z;
  CAM.curDist = CAM.dist;
  if (!GAME.started) {
    GAME.started = true;
    setTimeout(
      () => toast('Find the golden glows', 'Each lost gift glows gold. Read its tag, then find its owner.'),
      600,
    );
  }
  updateProgressHUD();
  updateSackHUD();
  updateClockHUD();
  canvas.focus();
}
