// Procedural textures (all painted at load, no image downloads)
import * as THREE from 'three';
import { TAU, clamp, lerp, pick, rnd, rng, smoothstep } from '../core/helpers.js';
import { ANISO } from '../core/renderer.js';

export function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function toTex(c, { srgb = true, repeat = true, mips = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ANISO;
  if (!mips) {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
  }
  return t;
}
function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function tnoise(x, y, p) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    xf = x - xi,
    yf = y - yi;
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % p) + p) % p,
    y0 = ((yi % p) + p) % p,
    x1 = (x0 + 1) % p,
    y1 = (y0 + 1) % p;
  const a = hash2(x0, y0),
    b = hash2(x1, y0),
    c = hash2(x0, y1),
    d = hash2(x1, y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function tfbm(x, y, p, oct = 4) {
  let s = 0,
    a = 0.5,
    f = 1,
    n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * tnoise(x * f, y * f, p * f);
    n += a;
    f *= 2;
    a *= 0.5;
  }
  return s / n;
}
function pixels(c, fn) {
  const g = c.getContext('2d'),
    W = c.width,
    H = c.height;
  const img = g.getImageData(0, 0, W, H),
    d = img.data,
    o = [0, 0, 0, 255];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      o[0] = d[i];
      o[1] = d[i + 1];
      o[2] = d[i + 2];
      o[3] = d[i + 3];
      fn(x / W, y / H, o);
      d[i] = o[0];
      d[i + 1] = o[1];
      d[i + 2] = o[2];
      d[i + 3] = o[3];
    }
  g.putImageData(img, 0, 0);
  return c;
}
function rrect(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  else g.rect(x, y, w, h);
}
function tiledRows(S, rows, minW, maxW, stagger, draw) {
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const ws = [];
    let sum = 0;
    while (sum < S) {
      const w = rnd(minW, maxW);
      ws.push(w);
      sum += w;
    }
    const k = S / sum;
    let x = (r % 2 ? stagger * S * 0.1 : 0) + rnd(0, 10);
    for (const w0 of ws) {
      const w = w0 * k;
      draw(x, r * rh, w, rh, r);
      draw(x - S, r * rh, w, rh, r);
      x += w;
    }
  }
}

export function buildTextures() {
  const T = {};
  // ---- snow ----
  {
    const [c] = makeCanvas(512);
    pixels(c, (u, v, o) => {
      const n = tfbm(u * 6, v * 6, 6, 5),
        m = tfbm(u * 48, v * 48, 48, 2);
      const b = 0.9 + (n - 0.5) * 0.16 + (m - 0.5) * 0.07;
      o[0] = clamp(b * 224, 0, 255);
      o[1] = clamp(b * 234, 0, 255);
      o[2] = clamp(b * 252, 0, 255);
      o[3] = 255;
    });
    T.snow = toTex(c);
    const [cb] = makeCanvas(256);
    pixels(cb, (u, v, o) => {
      const n = tfbm(u * 5, v * 5, 5, 4) * 0.75 + tfbm(u * 32, v * 32, 32, 2) * 0.25;
      o[0] = o[1] = o[2] = n * 255;
      o[3] = 255;
    });
    T.snowBump = toTex(cb, { srgb: false });
  }
  // ---- cobbles (4 m tile) ----
  {
    const S = 512;
    const [c, g] = makeCanvas(S);
    const [cb, gb] = makeCanvas(S);
    g.fillStyle = '#d7e0ee';
    g.fillRect(0, 0, S, S);
    gb.fillStyle = '#1c1c1c';
    gb.fillRect(0, 0, S, S);
    tiledRows(S, 22, 18, 34, 5, (x, y, w, h) => {
      const s = rng();
      let r = 70 + s * 52,
        gg = 76 + s * 50,
        b = 92 + s * 44;
      if (rng() < 0.3) {
        r += 24;
        gg += 10;
        b -= 10;
      }
      rrect(g, x + 1.6, y + 1.6, w - 3.2, h - 3.2, h * 0.4);
      g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
      g.fill();
      const gr = gb.createRadialGradient(x + w / 2, y + h / 2, 1, x + w / 2, y + h / 2, w * 0.62);
      gr.addColorStop(0, '#ffffff');
      gr.addColorStop(1, '#4a4a4a');
      rrect(gb, x + 1.6, y + 1.6, w - 3.2, h - 3.2, h * 0.4);
      gb.fillStyle = gr;
      gb.fill();
    });
    const snowAmt = (u, v) => smoothstep(0.5, 0.7, tfbm(u * 5, v * 5, 5, 4)) * 0.9;
    pixels(c, (u, v, o) => {
      const s = snowAmt(u, v),
        gr = (tfbm(u * 64, v * 64, 64, 2) - 0.5) * 28;
      const W = [224, 233, 248];
      for (let k = 0; k < 3; k++) o[k] = clamp(lerp(o[k] + gr, W[k], s), 0, 255);
    });
    pixels(cb, (u, v, o) => {
      const s = snowAmt(u, v);
      for (let k = 0; k < 3; k++) o[k] = lerp(o[k], 170, s);
    });
    T.cobble = toTex(c);
    T.cobbleBump = toTex(cb, { srgb: false });
  }
  // ---- timber-framed plaster (one 3 m x 3 m panel) ----
  {
    const S = 512;
    const [c, g] = makeCanvas(S);
    pixels(c, (u, v, o) => {
      const n = tfbm(u * 8, v * 8, 8, 4),
        m = tfbm(u * 40, v * 40, 40, 2);
      const b = 226 + (n - 0.5) * 36 + (m - 0.5) * 14;
      o[0] = b;
      o[1] = b * 0.985;
      o[2] = b * 0.955;
      o[3] = 255;
    });
    const t = 17,
      wood = '#3a281b';
    g.fillStyle = wood;
    g.fillRect(0, S - t * 1.5, S, t * 1.5);
    g.fillRect(0, 0, S, t);
    g.fillRect(0, 0, t, S);
    g.fillRect(S - t, 0, t, S);
    g.fillRect(t, 366, 150, t * 0.85);
    g.fillRect(S - t - 150, 366, 150, t * 0.85);
    g.strokeStyle = wood;
    g.lineWidth = t * 0.85;
    g.lineCap = 'square';
    for (const [a, b, cc, d] of [
      [t, S - t, 150, 376],
      [S - t, S - t, S - 150, 376],
      [t, t, 150, 92],
      [S - t, t, S - 150, 92],
    ]) {
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(cc, d);
      g.stroke();
    }
    g.globalAlpha = 0.25;
    g.strokeStyle = '#120a05';
    g.lineWidth = 1;
    for (let i = 0; i < 70; i++) {
      const y = rnd(0, S);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(t, y + rnd(-2, 2));
      g.stroke();
      g.beginPath();
      g.moveTo(S - t, y);
      g.lineTo(S, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    T.timber = toTex(c);
  }
  // ---- ashlar stone (4 m tile) ----
  {
    const S = 512;
    const [c, g] = makeCanvas(S);
    const [cb, gb] = makeCanvas(S);
    g.fillStyle = '#8e95a2';
    g.fillRect(0, 0, S, S);
    gb.fillStyle = '#222';
    gb.fillRect(0, 0, S, S);
    tiledRows(S, 8, 70, 150, 4, (x, y, w, h) => {
      const s = rng();
      const r = 150 + s * 50,
        gg = 155 + s * 48,
        b = 166 + s * 42;
      rrect(g, x + 2.5, y + 2.5, w - 5, h - 5, 4);
      g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
      g.fill();
      rrect(gb, x + 2.5, y + 2.5, w - 5, h - 5, 6);
      gb.fillStyle = '#cfcfcf';
      gb.fill();
    });
    pixels(c, (u, v, o) => {
      const n = (tfbm(u * 24, v * 24, 24, 3) - 0.5) * 46;
      for (let k = 0; k < 3; k++) o[k] = clamp(o[k] + n, 0, 255);
    });
    T.stone = toTex(c);
    T.stoneBump = toTex(cb, { srgb: false });
  }
  // ---- brick (3 m tile) ----
  {
    const S = 512;
    const [c, g] = makeCanvas(S);
    const [cb, gb] = makeCanvas(S);
    g.fillStyle = '#b9b2a8';
    g.fillRect(0, 0, S, S);
    gb.fillStyle = '#333';
    gb.fillRect(0, 0, S, S);
    const rows = 40,
      rh = S / rows,
      bw = S / 12;
    for (let r = 0; r < rows; r++)
      for (let i = -1; i < 13; i++) {
        const x = i * bw + (r % 2 ? bw / 2 : 0),
          y = r * rh;
        const s = rng();
        g.fillStyle = `rgb(${(128 + s * 50) | 0},${(56 + s * 24) | 0},${(44 + s * 16) | 0})`;
        g.fillRect(x + 1.5, y + 1.5, bw - 3, rh - 3);
        gb.fillStyle = '#bbb';
        gb.fillRect(x + 1.5, y + 1.5, bw - 3, rh - 3);
      }
    pixels(c, (u, v, o) => {
      const n = (tfbm(u * 32, v * 32, 32, 3) - 0.5) * 34;
      for (let k = 0; k < 3; k++) o[k] = clamp(o[k] + n, 0, 255);
    });
    T.brick = toTex(c);
    T.brickBump = toTex(cb, { srgb: false });
  }
  // ---- wood planks ----
  {
    const [c] = makeCanvas(256);
    pixels(c, (u, v, o) => {
      const pl = Math.floor(u * 6),
        f = (u * 6) % 1;
      const tone = 0.75 + hash2(pl, 7) * 0.35;
      const grain = tfbm(u * 6 + pl * 3.1, v * 40, 40, 3);
      const gap = f < 0.04 || f > 0.96 ? 0.45 : 1;
      const b = (150 + (grain - 0.5) * 70) * tone * gap;
      o[0] = b;
      o[1] = b * 0.8;
      o[2] = b * 0.62;
      o[3] = 255;
    });
    T.wood = toTex(c);
  }
  // ---- striped awnings with scalloped hem ----
  const awning = (colA) => {
    const [c, g] = makeCanvas(256);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#f1e6cf' : colA;
      g.fillRect(i * 32, 0, 32, 256);
    }
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.moveTo(0, 256);
    for (let i = 0; i < 8; i++) {
      g.lineTo(i * 32, 200);
      g.arc(i * 32 + 16, 200, 16, Math.PI, 0, true);
    }
    g.lineTo(256, 256);
    g.closePath();
    g.fill();
    g.globalCompositeOperation = 'source-over';
    pixels(c, (u, v, o) => {
      const n = (tfbm(u * 16, v * 16, 16, 2) - 0.5) * 24;
      for (let k = 0; k < 3; k++) o[k] = clamp(o[k] + n, 0, 255);
    });
    return toTex(c, { repeat: false });
  };
  T.awningR = awning('#a8182c');
  T.awningG = awning('#1f5a3c');
  // ---- window atlas: 6 x 2 cells (160x240) ----
  {
    const [c, g] = makeCanvas(1024, 512);
    const [ce, ge] = makeCanvas(1024, 512);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 512);
    ge.fillStyle = '#000';
    ge.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 12; i++) drawWindowCell(g, ge, (i % 6) * 160, Math.floor(i / 6) * 240, i);
    T.win = toTex(c, { repeat: false });
    T.winE = toTex(ce, { repeat: false });
  }
  // ---- stained glass ----
  {
    const [c, g] = makeCanvas(128, 256);
    const jew = ['#c0182c', '#1d4fb8', '#d9a21b', '#2a8a4a', '#7a2aa0', '#1d8ab8', '#e0602a'];
    for (let y = 0; y < 256; y += 32)
      for (let x = 0; x < 128; x += 32) {
        g.fillStyle = pick(jew);
        g.beginPath();
        if (rng() < 0.5) {
          g.moveTo(x, y);
          g.lineTo(x + 32, y);
          g.lineTo(x, y + 32);
        } else {
          g.moveTo(x + 32, y);
          g.lineTo(x + 32, y + 32);
          g.lineTo(x, y);
        }
        g.fill();
        g.fillStyle = pick(jew);
        g.beginPath();
        if (rng() < 0.5) {
          g.moveTo(x + 32, y + 32);
          g.lineTo(x, y + 32);
          g.lineTo(x + 32, y);
        } else {
          g.moveTo(x, y + 32);
          g.lineTo(x, y);
          g.lineTo(x + 32, y + 32);
        }
        g.fill();
      }
    g.strokeStyle = '#120c08';
    g.lineWidth = 4;
    for (let y = 0; y <= 256; y += 32) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(128, y);
      g.stroke();
    }
    for (let x = 0; x <= 128; x += 32) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 256);
      g.stroke();
    }
    g.lineWidth = 12;
    g.strokeRect(0, 0, 128, 256);
    T.stained = toTex(c, { repeat: false });
    const [r, gr] = makeCanvas(256);
    gr.fillStyle = '#120c08';
    gr.beginPath();
    gr.arc(128, 128, 128, 0, TAU);
    gr.fill();
    for (let ring = 4; ring >= 1; ring--) {
      const n = ring * 6;
      for (let i = 0; i < n; i++) {
        gr.fillStyle = jew[(i + ring) % jew.length];
        gr.beginPath();
        gr.moveTo(128, 128);
        gr.arc(128, 128, ring * 28, (i / n) * TAU, ((i + 1) / n) * TAU);
        gr.closePath();
        gr.fill();
      }
      gr.strokeStyle = '#120c08';
      gr.lineWidth = 5;
      gr.beginPath();
      gr.arc(128, 128, ring * 28, 0, TAU);
      gr.stroke();
    }
    gr.fillStyle = '#ffd34d';
    gr.beginPath();
    gr.arc(128, 128, 14, 0, TAU);
    gr.fill();
    T.rose = toTex(r, { repeat: false });
  }
  // ---- soft sprites ----
  {
    const [c, g] = makeCanvas(128);
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,255,255,.55)');
    gr.addColorStop(0.5, 'rgba(255,255,255,.14)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    T.glow = toTex(c, { repeat: false });
    const [p, gp] = makeCanvas(128);
    const g2 = gp.createRadialGradient(64, 64, 0, 64, 64, 64);
    g2.addColorStop(0, 'rgba(255,255,255,1)');
    g2.addColorStop(0.55, 'rgba(255,255,255,.55)');
    g2.addColorStop(1, 'rgba(255,255,255,0)');
    gp.fillStyle = g2;
    gp.fillRect(0, 0, 128, 128);
    T.pool = toTex(p, { repeat: false });
    const [f, gf] = makeCanvas(64);
    const g3 = gf.createRadialGradient(32, 32, 0, 32, 32, 32);
    g3.addColorStop(0, 'rgba(255,255,255,1)');
    g3.addColorStop(0.35, 'rgba(255,255,255,.8)');
    g3.addColorStop(1, 'rgba(255,255,255,0)');
    gf.fillStyle = g3;
    gf.fillRect(0, 0, 64, 64);
    T.flake = toTex(f, { repeat: false });
    const [ry, gry] = makeCanvas(256);
    gry.translate(128, 128);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + rnd(-0.05, 0.05),
        L = i % 2 ? 80 : 126,
        w = i % 2 ? 0.035 : 0.05;
      const gg = gry.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
      gg.addColorStop(0, 'rgba(255,255,255,.9)');
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      gry.fillStyle = gg;
      gry.beginPath();
      gry.moveTo(0, 0);
      gry.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L);
      gry.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L);
      gry.fill();
    }
    T.rays = toTex(ry, { repeat: false });
    const [b, gbm] = makeCanvas(64, 256);
    const g4 = gbm.createLinearGradient(0, 256, 0, 0);
    g4.addColorStop(0, 'rgba(255,255,255,.95)');
    g4.addColorStop(0.25, 'rgba(255,255,255,.35)');
    g4.addColorStop(1, 'rgba(255,255,255,0)');
    gbm.fillStyle = g4;
    gbm.fillRect(0, 0, 64, 256);
    pixels(b, (u, v, o) => {
      const e = Math.exp(-Math.pow((u - 0.5) * 4.2, 2));
      o[3] *= e;
    });
    T.beam = toTex(b, { repeat: false });
  }
  // ---- fabric / fur / needles / burlap ----
  {
    const [c] = makeCanvas(128);
    pixels(c, (u, v, o) => {
      const w = ((Math.floor(u * 64) + Math.floor(v * 64)) % 2) * 10;
      const n = tfbm(u * 16, v * 16, 16, 3);
      const b = 222 + w + (n - 0.5) * 40;
      o[0] = o[1] = o[2] = clamp(b, 0, 255);
      o[3] = 255;
    });
    T.fabric = toTex(c);
    const [f] = makeCanvas(256);
    pixels(f, (u, v, o) => {
      const n = tfbm(u * 20, v * 20, 20, 4),
        m = tfbm(u * 80, v * 80, 80, 2);
      const b = 205 + n * 40 + m * 22;
      o[0] = clamp(b, 0, 255);
      o[1] = clamp(b * 0.985, 0, 255);
      o[2] = clamp(b * 0.96, 0, 255);
      o[3] = 255;
    });
    T.fur = toTex(f);
    const [nd] = makeCanvas(256);
    pixels(nd, (u, v, o) => {
      const s = tfbm(u * 4, v * 64, 64, 3);
      const st = Math.pow(Math.abs(Math.sin(v * 120 + s * 6)), 0.6);
      const b = 140 + st * 100 + (s - 0.5) * 40;
      o[0] = o[1] = o[2] = clamp(b, 0, 255);
      o[3] = 255;
    });
    T.needle = toTex(nd);
    const [bu] = makeCanvas(128);
    pixels(bu, (u, v, o) => {
      const w = Math.abs(Math.sin(u * 160)) * 0.5 + Math.abs(Math.sin(v * 160)) * 0.5;
      const n = tfbm(u * 8, v * 8, 8, 3);
      const b = 120 + w * 60 + (n - 0.5) * 50;
      o[0] = b;
      o[1] = b * 0.78;
      o[2] = b * 0.5;
      o[3] = 255;
    });
    T.burlap = toTex(bu);
  }
  // ---- ice ----
  {
    const [c, g] = makeCanvas(512);
    pixels(c, (u, v, o) => {
      const n = tfbm(u * 4, v * 4, 4, 5);
      const b = 0.75 + (n - 0.5) * 0.4;
      o[0] = 120 * b;
      o[1] = 158 * b;
      o[2] = 196 * b;
      o[3] = 255;
    });
    g.strokeStyle = 'rgba(235,245,255,.22)';
    for (let i = 0; i < 160; i++) {
      g.lineWidth = rnd(0.6, 1.6);
      g.beginPath();
      const x = rnd(0, 512),
        y = rnd(0, 512),
        r = rnd(40, 240),
        a = rnd(0, TAU);
      g.arc(x, y, r, a, a + rnd(0.2, 1.0));
      g.stroke();
    }
    T.ice = toTex(c);
  }
  // ---- moon ----
  {
    const [c, g] = makeCanvas(256);
    pixels(c, (u, v, o) => {
      const dx = u - 0.5,
        dy = v - 0.5,
        r = Math.sqrt(dx * dx + dy * dy) * 2;
      const mare = tfbm(u * 3 + 0.3, v * 3, 3, 4);
      const b = 236 - smoothstep(0.5, 0.68, mare) * 42;
      o[0] = b;
      o[1] = b;
      o[2] = b * 0.96 + 8;
      o[3] = 255 * (1 - smoothstep(0.93, 1.0, r));
    });
    T.moon = toTex(c, { repeat: false });
  }
  // ---- snow patch decal ----
  {
    const [c] = makeCanvas(256);
    pixels(c, (u, v, o) => {
      const dx = u - 0.5,
        dy = v - 0.5,
        r = Math.sqrt(dx * dx + dy * dy) * 2;
      const n = tfbm(u * 5, v * 5, 5, 4);
      const a = smoothstep(0.15, 0.4, n * (1 - r * r) + 0.15) * (1 - smoothstep(0.75, 1, r));
      o[0] = 236;
      o[1] = 242;
      o[2] = 252;
      o[3] = a * 255;
    });
    T.snowPatch = toTex(c, { repeat: false });
  }
  // ---- boot print ----
  {
    const [c, g] = makeCanvas(64, 128);
    g.fillStyle = 'rgba(40,60,110,.9)';
    g.beginPath();
    g.ellipse(32, 40, 20, 30, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(32, 100, 16, 20, 0, 0, TAU);
    g.fill();
    T.print = toTex(c, { repeat: false });
  }
  // ---- clock face (redrawn as time moves) ----
  {
    const [c, g] = makeCanvas(512);
    T.clockCanvas = c;
    T.clockCtx = g;
    T.clock = toTex(c, { repeat: false });
  }
  return T;
}

function drawWindowCell(g, e, x0, y0, variant) {
  const W = 160,
    H = 240,
    f = 12;
  const lit = variant < 8;
  const both = (fn) => {
    fn(g, false);
    fn(e, true);
  };
  g.save();
  e.save();
  g.beginPath();
  g.rect(x0, y0, W, H);
  g.clip();
  e.beginPath();
  e.rect(x0, y0, W, H);
  e.clip();
  if (lit) {
    const cool = variant === 7;
    both((ctx) => {
      const gr = ctx.createLinearGradient(0, y0, 0, y0 + H);
      if (cool) {
        gr.addColorStop(0, '#d8e6ff');
        gr.addColorStop(1, '#7d97d0');
      } else {
        gr.addColorStop(0, '#ffe6ab');
        gr.addColorStop(0.5, '#ffb862');
        gr.addColorStop(1, '#de742a');
      }
      ctx.fillStyle = gr;
      ctx.fillRect(x0, y0, W, H);
      const rg = ctx.createRadialGradient(x0 + W / 2, y0 + H * 0.38, 4, x0 + W / 2, y0 + H * 0.38, H * 0.62);
      rg.addColorStop(0, 'rgba(255,250,232,.55)');
      rg.addColorStop(1, 'rgba(255,250,232,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x0, y0, W, H);
    });
    const sil = (ctx, em) => (em ? 'rgba(40,14,4,.9)' : 'rgba(58,26,12,.9)');
    if (variant === 0 || variant === 3)
      both((ctx, em) => {
        for (const s of [0, 1]) {
          const x = s ? x0 + W - f - 30 : x0 + f;
          const gr = ctx.createLinearGradient(x, 0, x + 30, 0);
          gr.addColorStop(0, em ? '#2a0606' : '#6e1420');
          gr.addColorStop(0.5, em ? '#3a0a0a' : '#9a2030');
          gr.addColorStop(1, em ? '#2a0606' : '#6e1420');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.moveTo(x, y0);
          ctx.lineTo(x + 30, y0);
          ctx.quadraticCurveTo(x + (s ? 6 : 24), y0 + H * 0.55, x + 30 - (s ? 26 : 4), y0 + H);
          ctx.lineTo(s ? x + 30 : x, y0 + H);
          ctx.lineTo(x, y0);
          ctx.fill();
        }
      });
    if (variant === 1)
      both((ctx, em) => {
        ctx.fillStyle = sil(ctx, em);
        const cx = x0 + W * 0.62,
          by = y0 + H - f - 10;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.moveTo(cx, by - 120 + k * 32);
          ctx.lineTo(cx - 26 - k * 10, by - 50 + k * 30);
          ctx.lineTo(cx + 26 + k * 10, by - 50 + k * 30);
          ctx.fill();
        }
        const cols = ['#ff4a4a', '#ffd24a', '#4aff8a', '#5aa0ff'];
        for (let k = 0; k < 18; k++) {
          ctx.fillStyle = cols[k % 4];
          ctx.beginPath();
          ctx.arc(cx + rnd(-30, 30) * (k / 18 + 0.2), by - 110 + k * 5.5, 2.6, 0, TAU);
          ctx.fill();
        }
      });
    if (variant === 2)
      both((ctx) => {
        const cx = x0 + W * 0.5,
          by = y0 + H - f - 10;
        const rg = ctx.createRadialGradient(cx, by - 46, 2, cx, by - 46, 50);
        rg.addColorStop(0, 'rgba(255,255,220,1)');
        rg.addColorStop(1, 'rgba(255,220,140,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(cx - 50, by - 96, 100, 100);
        ctx.fillStyle = '#f4ead6';
        ctx.fillRect(cx - 6, by - 34, 12, 34);
        ctx.fillStyle = '#fffbe8';
        ctx.beginPath();
        ctx.ellipse(cx, by - 42, 4, 9, 0, 0, TAU);
        ctx.fill();
      });
    if (variant === 3)
      both((ctx, em) => {
        ctx.fillStyle = sil(ctx, em);
        const cx = x0 + W * 0.5,
          by = y0 + H;
        ctx.beginPath();
        ctx.arc(cx, by - 120, 22, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx, by - 40, 50, 64, 0, Math.PI, 0);
        ctx.fill();
      });
    if (variant === 4)
      both((ctx, em) => {
        ctx.fillStyle = sil(ctx, em);
        for (let k = 0; k < 4; k++) ctx.fillRect(x0 + f, y0 + 40 + k * 44, W - 2 * f, 5);
        for (let k = 0; k < 14; k++) ctx.fillRect(x0 + f + 4 + k * 9, y0 + 18 + (k % 4) * 44, 6, 22);
        ctx.fillStyle = '#fff2c8';
        ctx.beginPath();
        ctx.moveTo(x0 + 96, y0 + 150);
        ctx.lineTo(x0 + 136, y0 + 150);
        ctx.lineTo(x0 + 128, y0 + 128);
        ctx.lineTo(x0 + 104, y0 + 128);
        ctx.fill();
      });
    if (variant === 5)
      both((ctx, em) => {
        ctx.fillStyle = sil(ctx, em);
        const cx = x0 + W * 0.35,
          by = y0 + H - f - 9;
        ctx.beginPath();
        ctx.ellipse(cx, by - 22, 22, 24, 0, Math.PI, 0);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + 4, by - 52, 13, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx - 6, by - 60);
        ctx.lineTo(cx - 2, by - 76);
        ctx.lineTo(cx + 4, by - 62);
        ctx.moveTo(cx + 6, by - 62);
        ctx.lineTo(cx + 12, by - 76);
        ctx.lineTo(cx + 15, by - 58);
        ctx.fill();
        ctx.fillRect(cx + 18, by - 12, 30, 5);
      });
    if (variant === 6)
      both((ctx, em) => {
        const cx = x0 + W / 2,
          cy = y0 + H * 0.28;
        ctx.strokeStyle = em ? '#0a1a0a' : '#1f4a2a';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.arc(cx, cy, 30, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = '#d02030';
        ctx.beginPath();
        ctx.arc(cx - 7, cy + 30, 7, 0, TAU);
        ctx.arc(cx + 7, cy + 30, 7, 0, TAU);
        ctx.fill();
      });
    if (variant === 7)
      both((ctx) => {
        ctx.fillStyle = 'rgba(40,50,80,.35)';
        for (let k = 0; k < 20; k++) ctx.fillRect(x0, y0 + k * 12, W, 4);
      });
  } else {
    g.fillStyle = (() => {
      const gr = g.createLinearGradient(0, y0, 0, y0 + H);
      gr.addColorStop(0, '#22345c');
      gr.addColorStop(1, '#0b1430');
      return gr;
    })();
    g.fillRect(x0, y0, W, H);
    g.fillStyle = 'rgba(190,210,255,.16)';
    g.beginPath();
    g.moveTo(x0, y0 + 60);
    g.lineTo(x0 + W, y0 - 20);
    g.lineTo(x0 + W, y0 + 30);
    g.lineTo(x0, y0 + 110);
    g.fill();
    if (variant === 9) {
      g.fillStyle = '#3a1a22';
      g.fillRect(x0 + f, y0 + f, W - 2 * f, H - 2 * f);
      e.fillStyle = 'rgba(70,24,10,1)';
      e.fillRect(x0 + f, y0 + f, W - 2 * f, H - 2 * f);
    }
    if (variant === 10) {
      g.fillStyle = '#081020';
      g.beginPath();
      g.arc(x0 + 50, y0 + H - 60, 26, 0, TAU);
      g.fill();
      g.fillRect(x0 + 38, y0 + H - 44, 24, 32);
    }
  }
  // frost in corners
  both((ctx, em) => {
    if (em) return;
    for (const [cx, cy] of [
      [x0 + f, y0 + H - f],
      [x0 + W - f, y0 + H - f],
    ]) {
      const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 46);
      rg.addColorStop(0, 'rgba(235,242,255,.7)');
      rg.addColorStop(1, 'rgba(235,242,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(cx - 46, cy - 46, 92, 92);
    }
  });
  // frame, mullions, snowy sill
  both((ctx, em) => {
    ctx.fillStyle = em ? '#000' : '#2b1d12';
    ctx.fillRect(x0, y0, W, f);
    ctx.fillRect(x0, y0 + H - f, W, f);
    ctx.fillRect(x0, y0, f, H);
    ctx.fillRect(x0 + W - f, y0, f, H);
    ctx.fillRect(x0 + W / 2 - 3.5, y0, 7, H);
    ctx.fillRect(x0, y0 + H * 0.42 - 3.5, W, 7);
    ctx.fillStyle = em ? '#000' : '#edf2fb';
    rrect(ctx, x0 + f - 2, y0 + H - f - 8, W - 2 * f + 4, 10, 5);
    ctx.fill();
  });
  g.restore();
  e.restore();
}

export function drawSignAtlas(names) {
  const [c, g] = makeCanvas(1024, 512);
  names.forEach((n, i) => {
    const x = (i % 4) * 256,
      y = Math.floor(i / 4) * 64;
    const gr = g.createLinearGradient(0, y, 0, y + 64);
    gr.addColorStop(0, '#4a2f1d');
    gr.addColorStop(1, '#2c1b10');
    g.fillStyle = gr;
    rrect(g, x + 3, y + 3, 250, 58, 10);
    g.fill();
    g.strokeStyle = '#d6aa58';
    g.lineWidth = 2.5;
    rrect(g, x + 9, y + 9, 238, 46, 7);
    g.stroke();
    g.fillStyle = '#ffe2a0';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 30;
    g.font = `${size}px 'IM Fell English SC', Georgia, serif`;
    while (g.measureText(n).width > 220 && size > 14) {
      size -= 1;
      g.font = `${size}px 'IM Fell English SC', Georgia, serif`;
    }
    g.fillText(n, x + 128, y + 34);
  });
  return toTex(c, { repeat: false });
}

export function drawClockFace(T, minutesPast) {
  const g = T.clockCtx,
    S = 512,
    cx = 256,
    cy = 256;
  g.clearRect(0, 0, S, S);
  const gr = g.createRadialGradient(cx, cy, 20, cx, cy, 250);
  gr.addColorStop(0, '#fff8e6');
  gr.addColorStop(0.75, '#f3dfb4');
  gr.addColorStop(1, '#d8b878');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(cx, cy, 250, 0, TAU);
  g.fill();
  g.strokeStyle = '#2a1d10';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(cx, cy, 236, 0, TAU);
  g.stroke();
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, 160, 0, TAU);
  g.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const r0 = i % 5 ? 214 : 200;
    g.lineWidth = i % 5 ? 3 : 7;
    g.beginPath();
    g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0);
    g.lineTo(cx + Math.sin(a) * 226, cy - Math.cos(a) * 226);
    g.stroke();
  }
  const rom = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  g.fillStyle = '#2a1d10';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `44px 'IM Fell English SC', Georgia, serif`;
  rom.forEach((r, i) => {
    const a = (i / 12) * TAU;
    g.save();
    g.translate(cx + Math.sin(a) * 180, cy - Math.cos(a) * 180);
    g.rotate(a);
    g.fillText(r, 0, 0);
    g.restore();
  });
  const hour = 11 + minutesPast / 60,
    mins = minutesPast % 60;
  const hand = (ang, len, w) => {
    g.save();
    g.translate(cx, cy);
    g.rotate(ang);
    g.fillStyle = '#1d140b';
    g.beginPath();
    g.moveTo(-w, 18);
    g.lineTo(-w * 0.6, -len * 0.8);
    g.lineTo(0, -len);
    g.lineTo(w * 0.6, -len * 0.8);
    g.lineTo(w, 18);
    g.fill();
    g.beginPath();
    g.arc(0, -len * 0.62, w * 1.8, 0, TAU);
    g.fill();
    g.restore();
  };
  hand(((hour % 12) / 12) * TAU, 120, 9);
  hand(minutesPast >= 60 ? 0 : (mins / 60) * TAU, 196, 6);
  g.fillStyle = '#c99a46';
  g.beginPath();
  g.arc(cx, cy, 14, 0, TAU);
  g.fill();
  T.clock.needsUpdate = true;
}
