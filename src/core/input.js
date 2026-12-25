// Input
import { $, clamp, clock } from './helpers.js';
import { IS_TOUCH } from './quality.js';
import { canvas } from './renderer.js';
import { GAME } from '../game/state.js';
import { throwSnowball } from '../game/snowballs.js';
import { jump } from '../game/movement.js';
import { toggleAutoWalk } from '../game/autoWalk.js';
import { doInteract, findInteraction, hoHoHo } from '../game/interactions.js';
import { AUDIO } from '../audio/audio.js';
import { CAM } from '../ui/camera.js';
import { skipIntro } from '../ui/intro.js';

const KEYS = new Set();
export const INPUT = { x: 0, y: 0, run: false, joy: null, look: [0, 0] };
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
  if (GAME.mode === 'intro') {
    skipIntro();
    return;
  }
  KEYS.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (GAME.mode === 'title' && !e.repeat && (e.code === 'Slash' || e.code === 'Escape')) toggleHelp();
  if (GAME.mode !== 'play' && GAME.mode !== 'free') return;
  if (e.repeat) return;
  if (e.code === 'KeyE' || e.code === 'Enter') doInteract(findInteraction());
  if (e.code === 'Space') jump();
  if (e.code === 'KeyQ') hoHoHo();
  if (e.code === 'KeyF') throwSnowball();
  if (e.code === 'KeyG') toggleAutoWalk();
  if (e.code === 'KeyH') toggleHud();
  if (e.code === 'KeyM') toggleSound();
  if (e.code === 'Slash' || e.code === 'Escape') toggleHelp();
});
addEventListener('keyup', (e) => KEYS.delete(e.code));
addEventListener('blur', () => KEYS.clear());
// hides everything but the joystick and the button that brings it all back
export function toggleHud() {
  const bare = document.body.classList.toggle('bare');
  $('#bHide').setAttribute('aria-label', bare ? 'Show the HUD' : 'Hide the HUD');
}
export function toggleSound() {
  AUDIO.setMuted(!AUDIO.isMuted());
  $('#sndwave').style.opacity = AUDIO.isMuted() ? 0.15 : 1;
  $('#bSound').setAttribute('aria-label', AUDIO.isMuted() ? 'Unmute sound' : 'Mute sound');
  $('#bSound2').textContent = `Sound: ${AUDIO.isMuted() ? 'off' : 'on'}`;
}
export function toggleHelp() {
  const h = $('#help');
  h.hidden = !h.hidden;
}
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && e.target !== canvas) return;
  if (GAME.mode === 'intro') skipIntro();
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() };
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {
    /* synthetic pointer */
  }
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
  CAM.yaw -= dx * (e.pointerType === 'touch' ? 0.007 : 0.0052);
  CAM.pitch = clamp(CAM.pitch + dy * 0.0042, 0.06, 1.25);
  CAM.manualT = 2.5;
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
  if (
    moved < 6 &&
    performance.now() - drag.t < 300 &&
    e.pointerType === 'mouse' &&
    (GAME.mode === 'play' || GAME.mode === 'free')
  )
    throwSnowball();
  drag = null;
  canvas.classList.remove('dragging');
});
canvas.addEventListener('pointercancel', () => {
  drag = null;
  canvas.classList.remove('dragging');
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    CAM.dist = clamp(CAM.dist * (1 + Math.sign(e.deltaY) * 0.09), 3.6, 18);
  },
  { passive: false },
);
export function setupTouch() {
  if (!IS_TOUCH) return;
  document.body.classList.add('touch');
  const joy = $('#joy'),
    knob = joy.firstElementChild;
  let jid = null,
    cx = 0,
    cy = 0;
  joy.addEventListener('pointerdown', (e) => {
    jid = e.pointerId;
    try {
      joy.setPointerCapture(jid);
    } catch (err) {
      /* ignore */
    }
    const r = joy.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    mv(e);
  });
  const mv = (e) => {
    if (e.pointerId !== jid) return;
    let dx = e.clientX - cx,
      dy = e.clientY - cy;
    const d = Math.hypot(dx, dy),
      m = 52;
    if (d > m) {
      dx *= m / d;
      dy *= m / d;
    }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    INPUT.joy = [dx / m, -dy / m];
  };
  joy.addEventListener('pointermove', mv);
  const end = (e) => {
    if (e.pointerId !== jid) return;
    jid = null;
    knob.style.transform = '';
    INPUT.joy = null;
  };
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
  $('#tJump').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    jump();
  });
  $('#tHo').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    hoHoHo();
  });
  $('#tWalk').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    toggleAutoWalk();
  });
  $('#tThrow').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    throwSnowball();
  });
}
$('#sack').addEventListener('click', () => {
  clearTimeout(GAME.tagT);
  $('#tags').classList.remove('latest');
  document.body.classList.toggle('showtags');
});
$('#tags').addEventListener('click', () => toggleAutoWalk());
$('#prompt').addEventListener('click', () => {
  if (GAME.mode === 'play' || GAME.mode === 'free') doInteract(findInteraction());
});
let padPrev = [];
export function readInput() {
  let x = 0,
    y = 0;
  if (KEYS.has('KeyW') || KEYS.has('ArrowUp')) y += 1;
  if (KEYS.has('KeyS') || KEYS.has('ArrowDown')) y -= 1;
  if (KEYS.has('KeyA') || KEYS.has('ArrowLeft')) x -= 1;
  if (KEYS.has('KeyD') || KEYS.has('ArrowRight')) x += 1;
  let run = KEYS.has('ShiftLeft') || KEYS.has('ShiftRight');
  if (INPUT.joy) {
    x = INPUT.joy[0];
    y = INPUT.joy[1];
    run = Math.hypot(x, y) > 0.92;
  }
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    const ax = dz(gp.axes[0]),
      ay = dz(gp.axes[1]);
    if (ax || ay) {
      x = ax;
      y = -ay;
      run = Math.hypot(ax, ay) > 0.9 || (gp.buttons[10] && gp.buttons[10].pressed);
    }
    const rx = dz(gp.axes[2] || 0),
      ry = dz(gp.axes[3] || 0);
    if (rx || ry) {
      CAM.yaw -= rx * clock.dt * 2.4;
      CAM.pitch = clamp(CAM.pitch + ry * clock.dt * 1.6, 0.06, 1.25);
      CAM.manualT = 2;
    }
    const btn = (i) => gp.buttons[i] && gp.buttons[i].pressed;
    const was = (i) => padPrev[i];
    if (btn(0) && !was(0)) doInteract(findInteraction());
    if (btn(1) && !was(1)) jump();
    if (btn(3) && !was(3)) hoHoHo();
    if (btn(7) && !was(7)) throwSnowball();
    if (btn(2) && !was(2)) throwSnowball();
    padPrev = gp.buttons.map((b) => b.pressed);
    break;
  }
  const m = Math.hypot(x, y);
  if (m > 1) {
    x /= m;
    y /= m;
  }
  INPUT.x = x;
  INPUT.y = y;
  INPUT.run = run;
}
