// HUD, bubbles, labels
import * as THREE from 'three';
import { $, clamp, clock } from '../core/helpers.js';
import { IS_TOUCH } from '../core/quality.js';
import { camera } from '../core/renderer.js';
import { DEER } from '../characters/reindeer.js';
import { SANTA } from '../characters/santa.js';
import { HANDOVER } from '../game/handover.js';
import { GAME, NAMED } from '../game/state.js';
import { findInteraction } from '../game/interactions.js';
import { lineText } from '../game/dialogue.js';
import { AUDIO } from '../audio/audio.js';
import { speak } from '../audio/voice.js';
import { drawMinimap } from './minimap.js';

export const UI = {
  toastQ: [],
  toastT: 0,
  bubbles: [],
  tags: new Map(),
  markers: [],
  promptIt: null,
  hintT: 26,
};
const TAG_RANGE = IS_TOUCH ? 8 : 15; // metres at which names appear; fewer at once on a small screen
const _proj = new THREE.Vector3();
function toScreen(x, y, z) {
  _proj.set(x, y, z).project(camera);
  if (_proj.z > 1 || _proj.z < -1) return null;
  const sx = (_proj.x * 0.5 + 0.5) * innerWidth,
    sy = (-_proj.y * 0.5 + 0.5) * innerHeight;
  if (sx < -60 || sx > innerWidth + 60 || sy < -60 || sy > innerHeight + 60) return null;
  return [sx, sy];
}
export function clearToasts() {
  UI.toastQ.length = 0;
  UI.toastT = 0;
}
export function toast(a, b = '') {
  if (UI.toastQ.length > 1) UI.toastQ.shift(); // old news is not worth waiting for
  UI.toastQ.push([a, b]);
  if (UI.toastT <= 0) nextToast();
}
function nextToast() {
  const n = UI.toastQ.shift();
  const el = $('#toast');
  if (!n) {
    el.classList.remove('on');
    return;
  }
  $('#toastA').textContent = n[0];
  $('#toastB').textContent = n[1];
  el.classList.add('on');
  UI.toastT = 4.2;
}
function headY(sp) {
  if (sp === SANTA) return SANTA.y + 2.55;
  if (sp.collar !== undefined) return sp.y + 0.95 * (sp.scale || 1);
  return sp.y + (sp.pose === 'sit' ? 1.55 : 2.05) * (sp.scale || 1) + (sp.kind === 'kid' ? 0.15 : 0);
}
export function bubble(speaker, name, text, dur = 4) {
  const old = UI.bubbles.find((b) => b.sp === speaker);
  if (old) {
    old.el.remove();
    UI.bubbles.splice(UI.bubbles.indexOf(old), 1);
  }
  const el = document.createElement('div');
  el.className = 'bubble';
  if (name) {
    const b = document.createElement('b');
    b.textContent = name;
    el.appendChild(b);
  }
  el.appendChild(document.createTextNode(text));
  $('#labels').appendChild(el);
  const made = { sp: speaker, el, t: dur };
  UI.bubbles.push(made);
  if (UI.bubbles.length > 4) {
    const b = UI.bubbles.shift();
    b.el.remove();
  }
  return made;
}
// a line from data/dialogue.json: text bubble, plus the recording when there is one
export function say(speaker, name, id, dur = 4, vars) {
  const b = bubble(speaker, name, lineText(id, vars), dur);
  // the text stays up for as long as the voice needs
  speak(id, speaker).then((s) => (b.t = Math.max(b.t, s && s + 0.5)));
}
function giftIcon(hex) {
  return `<svg viewBox="0 0 30 30" aria-hidden="true"><rect x="5" y="10" width="20" height="16" rx="2" fill="${hex}"/><rect x="3.5" y="7" width="23" height="5" rx="1.5" fill="${hex}" stroke="rgba(0,0,0,.18)"/><rect x="13" y="7" width="4" height="19" fill="#f2d27a"/><path d="M15 7c-3-5-8-4-6-1 1 1.5 4 1 6 1zM15 7c3-5 8-4 6-1-1 1.5-4 1-6 1z" fill="#f2d27a"/><\/svg>`;
}
export function updateSackHUD() {
  for (let k = 0; k < 3; k++) {
    const s = $('#s' + k);
    const g = GAME.sack[k];
    s.classList.toggle('full', !!g);
    s.innerHTML = g ? giftIcon(g.wrap) : '';
    s.title = g ? g.item : 'Empty';
  }
  $('#sackN').textContent = `${GAME.sack.length} / 3`;
  $('#tWalk').hidden = !GAME.sack.length; // nobody to be guided to
  const tags = $('#tags');
  tags.innerHTML = '';
  for (const g of GAME.sack) {
    const d = document.createElement('div');
    d.className = 'tag';
    d.innerHTML = `<div class="it"><i style="background:${g.wrap}"></i></div><div class="for"></div>`;
    d.querySelector('.it').appendChild(document.createTextNode(g.item[0].toUpperCase() + g.item.slice(1)));
    d.querySelector('.for').textContent = 'For: ' + g.tag;
    tags.appendChild(d);
  }
  SANTA.peeks.forEach((m, k) => {
    const g = GAME.sack[k];
    m.visible = !!g;
    if (g) m.material.color.set(g.wrap);
  });
  SANTA.sack.scale.setScalar(0.88 + GAME.sack.length * 0.07);
}
function clockText(min) {
  const m = Math.round(min);
  if (m >= 60) return ['12:00', 'AM'];
  return [`11:${String(m).padStart(2, '0')}`, 'PM'];
}
export function updateProgressHUD() {
  GAME.minutes = Math.min(60, GAME.delivered * (48 / GAME.totalGifts) + GAME.deerHome * (12 / GAME.totalDeer));
  $('#giftN').textContent = GAME.delivered;
  $('#giftT').textContent = `of ${GAME.totalGifts}`;
  const h = 40 * (GAME.delivered / GAME.totalGifts);
  const f = $('#firfill');
  f.setAttribute('y', 41 - h);
  f.setAttribute('height', h);
  $('#deerN').textContent = `${GAME.deerHome} / ${GAME.totalDeer}`;
  const bells = $('#bells');
  bells.innerHTML = '';
  bells.style.gridTemplateColumns = `repeat(${GAME.totalDeer > 4 ? 4 : GAME.totalDeer}, auto)`;
  for (let i = 0; i < GAME.totalDeer; i++) {
    const b = document.createElement('i');
    if (i < GAME.deerHome) b.className = 'on';
    bells.appendChild(b);
  }
  AUDIO.setStage(Math.floor((5 * GAME.delivered) / GAME.totalGifts + 1e-6));
}
export function updateClockHUD() {
  const [tt, ap] = clockText(GAME.clockShown);
  $('#clockT').textContent = tt;
  $('#clockT').nextElementSibling.textContent = ap;
  const left = Math.max(0, 60 - Math.round(GAME.clockShown));
  $('#clockS').textContent = left > 0 ? `${left} minute${left === 1 ? '' : 's'} to midnight` : 'Christmas Day';
  const hour = 11 + GAME.clockShown / 60;
  $('#hrh').setAttribute('transform', `rotate(${((hour % 12) / 12) * 360})`);
  $('#mnh').setAttribute('transform', `rotate(${((GAME.clockShown % 60) / 60) * 360})`);
}
function nameTag(key, n) {
  let el = UI.tags.get(key);
  if (!el) {
    el = document.createElement('div');
    el.className = 'nametag';
    el.innerHTML = '<span></span><i></i>';
    el.firstChild.textContent = n.name;
    el.lastChild.textContent = n.role;
    $('#labels').appendChild(el);
    UI.tags.set(key, el);
  }
  if (el.lastChild.textContent !== n.role) el.lastChild.textContent = n.role;
  return el;
}
const markerPool = [];
// one pointer per carried gift, drawn over lights and crowd; clamps to the screen edge when the owner is out of view
const guides = [],
  _gv = new THREE.Vector3();
function guideStep(on) {
  const placed = [];
  for (let k = 0; k < 3; k++) {
    const g = on ? GAME.sack[k] : null;
    let el = guides[k];
    if (!g) {
      if (el) el.style.display = 'none';
      continue;
    }
    if (!el) {
      el = guides[k] = document.createElement('div');
      el.className = 'guide';
      el.innerHTML = '<span></span><i></i>';
      $('#labels').appendChild(el);
    }
    const o = g.owner;
    _gv.set(o.x, headY(o) + 0.45, o.z).applyMatrix4(camera.matrixWorldInverse);
    const behind = _gv.z > -0.1;
    if (!behind) _gv.applyMatrix4(camera.projectionMatrix);
    let x = behind ? _gv.x : (_gv.x * innerWidth) / 2,
      y = behind ? -_gv.y : (-_gv.y * innerHeight) / 2; // pixels from screen centre
    const tall = IS_TOUCH && innerHeight > 500; // a phone held upright: stay below the map, above the sack
    const mx = innerWidth / 2 - 90,
      up = innerHeight / 2 - (tall ? 190 : 120),
      down = innerHeight / 2 - (tall ? 205 : 170);
    const off = behind || Math.abs(x) > mx || y < -up || y > down;
    let angle = 0;
    if (off) {
      if (behind && Math.hypot(x, y) < 0.01) y = 1;
      const fit = Math.min(mx / Math.abs(x || 1e-6), (y < 0 ? up : down) / Math.abs(y || 1e-6));
      angle = Math.atan2(y, x) - Math.PI / 2;
      x *= fit;
      y *= fit;
    }
    x += innerWidth / 2;
    y += innerHeight / 2;
    for (const q of placed) if (Math.abs(q[0] - x) < 170 && Math.abs(q[1] - y) < 34) y = q[1] - 34;
    placed.push([x, y]);
    el.style.display = 'block';
    el.style.transform = `translate(${x}px,${y}px)`;
    el.style.setProperty('--wrap', g.wrap);
    const name = g.ownerKey ? g.label : g.label.replace('the one in the ', '');
    el.firstChild.textContent = `${name} · ${Math.round(Math.hypot(o.x - SANTA.x, o.z - SANTA.z))} m`;
    el.lastChild.style.transform = `rotate(${angle}rad)`;
  }
}
export function uiStep() {
  UI.toastT -= clock.dt;
  if (UI.toastT <= 0 && ($('#toast').classList.contains('on') || UI.toastQ.length)) nextToast();
  // bubbles follow speakers
  for (let i = UI.bubbles.length - 1; i >= 0; i--) {
    const b = UI.bubbles[i];
    b.t -= clock.dt;
    const sp = b.sp;
    const p = toScreen(sp.x, headY(sp) + 0.3, sp.z);
    if (b.t <= 0) {
      b.el.remove();
      UI.bubbles.splice(i, 1);
      continue;
    }
    if (!p) {
      b.el.style.opacity = 0;
      continue;
    }
    b.el.style.opacity = b.t < 0.4 ? b.t / 0.4 : 1;
    b.el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
  }
  const play = GAME.mode === 'play' || GAME.mode === 'free';
  // name tags for the cast
  for (const [key, n] of Object.entries(NAMED)) {
    const r = n.ref;
    if (!r) continue;
    const el = nameTag(key, n);
    const d = Math.hypot(r.x - SANTA.x, r.z - SANTA.z);
    const hasBubble = UI.bubbles.some((b) => b.sp === r);
    const p = play && d < TAG_RANGE && !hasBubble ? toScreen(r.x, headY(r) + 0.18, r.z) : null;
    if (!p) {
      el.style.opacity = 0;
      continue;
    }
    el.style.opacity = clamp((TAG_RANGE - d) / 4, 0, 1);
    el.style.transform = `translate(${p[0]}px,${p[1]}px) translate(-50%,-100%)`;
  }
  // bell markers over nearby lost reindeer
  let mi = 0;
  const mark = (x, y, z, cls) => {
    const p = toScreen(x, y, z);
    if (!p) return;
    let el = markerPool[mi];
    if (!el) {
      el = document.createElement('div');
      $('#labels').appendChild(el);
      markerPool.push(el);
    }
    el.className = 'marker ' + cls;
    el.style.display = 'grid';
    el.style.transform = `translate(${p[0]}px,${p[1] + Math.sin(clock.time * 4 + mi) * 3}px)`;
    mi++;
  };
  if (play) {
    for (const d of DEER)
      if (d.inPlay && !d.home && d.mode === 'lost' && Math.hypot(d.x - SANTA.x, d.z - SANTA.z) < 22)
        mark(d.x, d.y + 2.3, d.z, 'deer');
  }
  for (let k = mi; k < markerPool.length; k++) markerPool[k].style.display = 'none';
  guideStep(play);
  // interaction prompt
  const it = play && !SANTA.inSleigh ? findInteraction() : null;
  UI.promptIt = it;
  const pr = $('#prompt');
  if (it) {
    $('#promptT').textContent = it.label;
    $('#promptKey').textContent = IS_TOUCH ? 'Tap' : 'E';
    pr.classList.add('on');
  } else pr.classList.remove('on');
  $('#hint').style.opacity = it || HANDOVER.on ? 0 : '';
  if (UI.hintT > 0 && play) {
    UI.hintT -= clock.dt;
    if (UI.hintT <= 0) $('#hint').classList.add('gone');
  }
  if (play) drawMinimap();
}
