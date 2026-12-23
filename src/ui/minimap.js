// Minimap
import { $, TAU } from '../core/helpers.js';
import { makeCanvas } from '../world/textures.js';
import { OBS, RINK, SLEIGH_SPOT, TREE, WALK } from '../world/layout.js';
import { DEER } from '../characters/reindeer.js';
import { SANTA } from '../characters/santa.js';
import { GAME, GIFTS } from '../game/state.js';
import { CAM } from './camera.js';

const MAP = { x0: -72, z0: -62, s: 3, base: null };
export function buildMinimapBase() {
  const W = 156 * MAP.s,
    H = 140 * MAP.s;
  const [c, g] = makeCanvas(W, H);
  MAP.base = c;
  const X = (x) => (x - MAP.x0) * MAP.s,
    Z = (z) => (z - MAP.z0) * MAP.s;
  g.fillStyle = '#0c1430';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#25365f';
  for (const w of WALK) g.fillRect(X(w.x0), Z(w.z0), (w.x1 - w.x0) * MAP.s, (w.z1 - w.z0) * MAP.s);
  g.fillStyle = '#1d4a78';
  g.fillRect(X(-80), Z(38.6), 164 * MAP.s, 8.8 * MAP.s);
  g.fillStyle = '#3a4c78';
  g.fillRect(X(-2.8), Z(37.6), 5.6 * MAP.s, 11 * MAP.s);
  for (const o of OBS) {
    if (o.t !== 0) continue;
    if (o.bld) {
      g.fillStyle = '#121a38';
      g.strokeStyle = 'rgba(255,200,120,.35)';
      g.lineWidth = 1;
      g.fillRect(X(o.x0), Z(o.z0), (o.x1 - o.x0) * MAP.s, (o.z1 - o.z0) * MAP.s);
      g.strokeRect(X(o.x0) + 0.5, Z(o.z0) + 0.5, (o.x1 - o.x0) * MAP.s - 1, (o.z1 - o.z0) * MAP.s - 1);
    } else if (o.stall) {
      g.fillStyle = '#6a4a32';
      g.fillRect(X(o.x0), Z(o.z0), (o.x1 - o.x0) * MAP.s, (o.z1 - o.z0) * MAP.s);
    }
  }
  g.fillStyle = '#9fc4e6';
  g.beginPath();
  g.arc(X(RINK.x), Z(RINK.z), RINK.r * MAP.s, 0, TAU);
  g.fill();
  g.fillStyle = '#163a26';
  g.beginPath();
  g.arc(X(TREE.x), Z(TREE.z), 8.6 * MAP.s, 0, TAU);
  g.fill();
}
export function drawMinimap() {
  const cv = $('#map'),
    g = cv.getContext('2d');
  const W = cv.width,
    H = cv.height,
    R = W / 2;
  const zoom = W / (2 * 44 * MAP.s);
  const mfx = -Math.sin(CAM.yaw),
    mfz = -Math.cos(CAM.yaw);
  const rot = -Math.PI / 2 - Math.atan2(mfz, mfx);
  g.save();
  g.clearRect(0, 0, W, H);
  g.translate(R, R);
  g.rotate(rot);
  g.scale(zoom, zoom);
  g.translate(-(SANTA.x - MAP.x0) * MAP.s, -(SANTA.z - MAP.z0) * MAP.s);
  g.drawImage(MAP.base, 0, 0);
  const X = (x) => (x - MAP.x0) * MAP.s,
    Z = (z) => (z - MAP.z0) * MAP.s;
  const k = 1 / zoom;
  // tree glows by progress
  g.fillStyle = `rgba(255,200,110,${0.25 + GAME.lit * 0.13})`;
  g.beginPath();
  g.arc(X(TREE.x), Z(TREE.z), (4 + GAME.lit * 1.4) * MAP.s, 0, TAU);
  g.fill();
  g.fillStyle = '#c8102e';
  g.beginPath();
  g.arc(X(SLEIGH_SPOT.x), Z(SLEIGH_SPOT.z), 6 * k, 0, TAU);
  g.fill();
  const dot = (x, z, r, fill, stroke) => {
    g.beginPath();
    g.arc(X(x), Z(z), r * k, 0, TAU);
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 2.5 * k;
      g.stroke();
    }
  };
  for (const gi of GIFTS) {
    const d = Math.hypot(gi.x - SANTA.x, gi.z - SANTA.z);
    if (gi.state === 'ground' && (gi.revealed || d < 46)) dot(gi.x, gi.z, 6.5, '#ffd98c', '#fff4d0');
    if (gi.state === 'imp' && (gi.revealed || d < 30)) dot(gi.x, gi.z, 6, '#8fe0ff', '#ffffff');
  }
  for (const gi of GAME.sack) dot(gi.owner.x, gi.owner.z, 8, null, '#ffd98c');
  for (const d of DEER)
    if (d.inPlay && !d.home && Math.hypot(d.x - SANTA.x, d.z - SANTA.z) < 40) dot(d.x, d.z, 6, '#c8935a', '#ffe0b0');
  g.restore();
  // Santa arrow + north tick
  g.save();
  g.translate(R, R);
  g.rotate(SANTA.heading - CAM.yaw + Math.PI);
  g.fillStyle = '#ff5a5a';
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -11);
  g.lineTo(8, 9);
  g.lineTo(0, 4);
  g.lineTo(-8, 9);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  const na = rot - Math.PI / 2;
  g.fillStyle = '#ffd98c';
  g.font = `700 ${Math.round(W * 0.07)}px Alegreya Sans, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('N', R + Math.cos(na) * (R - 16), R + Math.sin(na) * (R - 16));
}
