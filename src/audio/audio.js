// Audio: everything is synthesized with the Web Audio API
// Score: "Deck the Halls" (traditional) builds a layer per tree tier;
// midnight switches to "Jingle Bells" (1857). Both are public domain.
import * as THREE from 'three';
import { clamp } from '../core/helpers.js';

export const AUDIO = (() => {
  let ctx = null,
    master,
    musicBus,
    sfxBus,
    ambBus,
    verbIn,
    duck,
    noiseBuf,
    muted = false;
  const L = {};
  let stage = 0,
    finale = false,
    carolFull = false,
    violinFixed = false;
  let choirPan = null,
    violinPan = null,
    murmur = null,
    windG = null;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const g = (v = 1) => {
    const x = ctx.createGain();
    x.gain.value = v;
    return x;
  };
  const osc = (type, f) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    return o;
  };
  function env(t, a, d, peak, dest) {
    const x = ctx.createGain();
    x.gain.setValueAtTime(0.0001, t);
    x.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    x.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    x.connect(dest);
    return x;
  }
  function sustain(t, a, hold, r, peak, dest) {
    const x = ctx.createGain();
    x.gain.setValueAtTime(0.0001, t);
    x.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    x.gain.setValueAtTime(Math.max(peak, 0.0002), t + a + hold);
    x.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
    x.connect(dest);
    return x;
  }
  function noise(t, dur) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
    return s;
  }
  function filt(type, f, q = 1) {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }
  function setPos(p, x, y, z) {
    if (p.positionX) {
      p.positionX.value = x;
      p.positionY.value = y;
      p.positionZ.value = z;
    } else p.setPosition(x, y, z);
  }
  function panner(x, y, z, ref = 3, roll = 1.3) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = roll;
    p.maxDistance = 150;
    setPos(p, x, y, z);
    return p;
  }
  function at(x, z, y = 1.5, ref = 3) {
    const p = panner(x, y, z, ref);
    p.connect(sfxBus);
    return p;
  }
  function impulse(sec, decay) {
    const n = Math.floor(ctx.sampleRate * sec),
      b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }

  // ---------------- instruments ----------------
  function musicBox(m, t, v, dest) {
    const f = mtof(m);
    const e = env(t, 0.003, 1.9, v, dest);
    const a = osc('sine', f),
      b = osc('sine', f * 2.0);
    const bg = g(0.16);
    b.connect(bg).connect(e);
    a.connect(e);
    a.start(t);
    b.start(t);
    a.stop(t + 2.1);
    b.stop(t + 2.1);
    const c = osc('sine', f * 5.4);
    c.connect(env(t, 0.002, 0.12, v * 0.14, dest));
    c.start(t);
    c.stop(t + 0.2);
  }
  function celesta(m, t, v, dest) {
    const f = mtof(m);
    const e = env(t, 0.004, 1.3, v, dest);
    const a = osc('triangle', f),
      b = osc('sine', f * 4);
    const bg = g(0.08);
    b.connect(bg).connect(e);
    a.connect(e);
    a.start(t);
    b.start(t);
    a.stop(t + 1.4);
    b.stop(t + 1.4);
  }
  function bell(m, t, v, dest, dur = 3) {
    const f = mtof(m);
    const car = osc('sine', f),
      mod = osc('sine', f * 3.5);
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(f * 2.2, t);
    mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur);
    mod.connect(mg).connect(car.frequency);
    car.connect(env(t, 0.004, dur, v, dest));
    const h = osc('sine', f * 2.76);
    h.connect(env(t, 0.003, dur * 0.4, v * 0.25, dest));
    car.start(t);
    mod.start(t);
    h.start(t);
    car.stop(t + dur + 0.1);
    mod.stop(t + dur + 0.1);
    h.stop(t + dur);
  }
  function pad(ms, t, dur, v, dest) {
    const lp = filt('lowpass', 1100, 0.6);
    const e = sustain(t, 0.5, Math.max(0.1, dur - 0.5), 1.0, v, dest);
    lp.connect(e);
    for (const m of ms)
      for (const dt of [-7, 6]) {
        const o = osc('sawtooth', mtof(m));
        o.detune.value = dt;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 1.2);
      }
  }
  function bass(m, t, dur, v, dest) {
    const lp = filt('lowpass', 420, 0.7);
    const e = sustain(t, 0.01, dur * 0.5, dur * 0.6, v, dest);
    lp.connect(e);
    const a = osc('triangle', mtof(m)),
      b = osc('sine', mtof(m));
    a.connect(lp);
    b.connect(lp);
    a.start(t);
    b.start(t);
    a.stop(t + dur * 1.2);
    b.stop(t + dur * 1.2);
  }
  function voice(m, t, dur, v, dest, hum) {
    const f = mtof(m);
    const f1 = filt('bandpass', hum ? 330 : 720, hum ? 4 : 5),
      f2 = filt('bandpass', hum ? 900 : 1150, 6);
    const e = sustain(t, 0.16, Math.max(0.05, dur - 0.16), 0.35, v, dest);
    f1.connect(e);
    f2.connect(e);
    const lfo = osc('sine', 5.1);
    const lg = g(4);
    lfo.connect(lg);
    lfo.start(t);
    lfo.stop(t + dur + 0.6);
    for (const dt of [-9, 0, 8]) {
      const o = osc('sawtooth', f);
      o.detune.value = dt;
      lg.connect(o.detune);
      o.connect(f1);
      o.connect(f2);
      o.start(t);
      o.stop(t + dur + 0.6);
    }
  }
  function violin(m, t, dur, v, dest, sour) {
    const f = mtof(m) * (sour && Math.random() < 0.35 ? Math.pow(2, ((Math.random() - 0.5) * 0.6) / 12) : 1);
    const hp = filt('highpass', 220, 0.7),
      pk = filt('peaking', 1100, 1.2),
      lp = filt('lowpass', 4200, 0.7);
    pk.gain.value = 6;
    hp.connect(pk).connect(lp);
    const e = sustain(t, 0.07, Math.max(0.05, dur - 0.12), 0.25, v, dest);
    lp.connect(e);
    const o = osc('sawtooth', f);
    const lfo = osc('sine', 5.6);
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(7, t + 0.35);
    lfo.connect(lg).connect(o.detune);
    o.connect(hp);
    o.start(t);
    lfo.start(t);
    o.stop(t + dur + 0.4);
    lfo.stop(t + dur + 0.4);
  }
  function sleighBells(t, v, dest) {
    for (let k = 0; k < 5; k++) {
      const tt = t + k * 0.022 + Math.random() * 0.01;
      const bp = filt('bandpass', 6500 + Math.random() * 2500, 6);
      const e = env(tt, 0.002, 0.11, v * 0.7, dest);
      bp.connect(e);
      noise(tt, 0.14).connect(bp);
      for (const fr of [2630, 3940, 5210]) {
        const o = osc('sine', fr * (0.98 + Math.random() * 0.04));
        o.connect(env(tt, 0.002, 0.16, v * 0.05, dest));
        o.start(tt);
        o.stop(tt + 0.2);
      }
    }
  }

  // ---------------- score ----------------
  const DECK = (() => {
    const A = [
      [67, 1.5],
      [65, 0.5],
      [64, 1],
      [62, 1],
      [60, 1],
      [62, 1],
      [64, 1],
      [60, 1],
      [62, 0.5],
      [64, 0.5],
      [65, 0.5],
      [62, 0.5],
      [64, 1.5],
      [62, 0.5],
      [60, 1],
      [59, 1],
      [60, 2],
    ];
    const B = [
      [62, 1.5],
      [64, 0.5],
      [65, 1],
      [62, 1],
      [64, 1.5],
      [65, 0.5],
      [67, 1],
      [62, 1],
      [64, 0.5],
      [66, 0.5],
      [67, 1],
      [69, 0.5],
      [71, 0.5],
      [72, 1],
      [71, 1],
      [69, 1],
      [67, 2],
    ];
    const Cc = [
      [67, 1.5],
      [65, 0.5],
      [64, 1],
      [62, 1],
      [60, 1],
      [62, 1],
      [64, 1],
      [60, 1],
      [69, 0.5],
      [69, 0.5],
      [69, 0.5],
      [69, 0.5],
      [67, 1.5],
      [65, 0.5],
      [64, 1],
      [62, 1],
      [60, 2],
    ];
    const chords = [
      [0, 'C'],
      [8, 'G'],
      [12, 'G'],
      [14, 'C'],
      [16, 'C'],
      [24, 'G'],
      [28, 'G'],
      [30, 'C'],
      [32, 'G'],
      [36, 'C'],
      [38, 'G'],
      [40, 'G'],
      [42, 'D'],
      [44, 'G'],
      [48, 'C'],
      [56, 'F'],
      [58, 'C'],
      [60, 'G'],
      [62, 'C'],
    ];
    return { mel: [...A, ...A, ...B, ...Cc], chords, len: 64, bpm: 84 };
  })();
  const JINGLE = (() => {
    const v = [
      [64, 1],
      [64, 1],
      [64, 2],
      [64, 1],
      [64, 1],
      [64, 2],
      [64, 1],
      [67, 1],
      [60, 1.5],
      [62, 0.5],
      [64, 4],
      [65, 1],
      [65, 1],
      [65, 1.5],
      [65, 0.5],
      [65, 1],
      [64, 1],
      [64, 1],
      [64, 0.5],
      [64, 0.5],
      [64, 1],
      [62, 1],
      [62, 1],
      [64, 1],
      [62, 2],
      [67, 2],
    ];
    const w = [
      [64, 1],
      [64, 1],
      [64, 2],
      [64, 1],
      [64, 1],
      [64, 2],
      [64, 1],
      [67, 1],
      [60, 1.5],
      [62, 0.5],
      [64, 4],
      [65, 1],
      [65, 1],
      [65, 1.5],
      [65, 0.5],
      [65, 1],
      [64, 1],
      [64, 1],
      [64, 0.5],
      [64, 0.5],
      [67, 1],
      [67, 1],
      [65, 1],
      [62, 1],
      [60, 4],
    ];
    const chords = [
      [0, 'C'],
      [16, 'F'],
      [20, 'C'],
      [24, 'D'],
      [28, 'G'],
      [32, 'C'],
      [48, 'F'],
      [52, 'C'],
      [56, 'G'],
      [60, 'C'],
    ];
    return { mel: [...v, ...w].map(([m, d]) => [m + 12, d]), chords, len: 64, bpm: 118 };
  })();
  const CH = { C: [48, 52, 55], G: [43, 47, 50], F: [41, 45, 48], D: [50, 54, 57] };
  let song = DECK,
    nextTime = 0,
    beatPos = 0,
    melIdx = 0,
    melBeat = 0,
    chordIdx = 0,
    timer = null;
  function chordAt(b) {
    let c = song.chords[0][1];
    for (const [bb, cc] of song.chords) if (bb <= b) c = cc;
    return c;
  }
  function schedule() {
    if (!ctx) return;
    const spb = 60 / song.bpm;
    while (nextTime < ctx.currentTime + 0.18) {
      const b = beatPos;
      const t = nextTime;
      // melody notes that start on this half-beat
      while (melIdx < song.mel.length && melBeat <= b + 1e-6) {
        const [m, d] = song.mel[melIdx];
        const dur = d * spb;
        if (L.box.on) musicBox(m + 12, t, finale ? 0.12 : 0.16, L.box);
        if (choirPan)
          voice(
            m + (carolFull || finale ? 0 : -12),
            t,
            dur * 0.95,
            carolFull || finale ? 0.09 : 0.05,
            choirPan,
            !(carolFull || finale),
          );
        if (carolFull || finale) {
          const ch = CH[chordAt(b)];
          const harm =
            ch
              .map((x) => x + 12)
              .filter((x) => x < m)
              .pop() || m - 4;
          if (choirPan) voice(harm, t, dur * 0.95, 0.06, choirPan, false);
        }
        if (violinPan) violin(m + 12, t, dur * 0.9, 0.05, violinPan, !violinFixed && !finale);
        if (finale) celesta(m + 12, t, 0.06, L.cel);
        melBeat += d;
        melIdx++;
      }
      const isBeat = Math.abs(b - Math.round(b)) < 1e-6;
      const bi = Math.round(b);
      if (isBeat) {
        const ch = CH[chordAt(b)];
        if (stage >= 1 || finale)
          if (bi % 2 === 0) bass(ch[0] - 12 + (bi % 4 === 2 ? 7 : 0), t, spb * 1.8, 0.2, L.bass);
        if ((stage >= 2 || finale) && song.chords.some(([bb]) => bb === bi)) {
          const next = song.chords.find(([bb]) => bb > bi);
          const len = ((next ? next[0] : song.len) - bi) * spb;
          pad(
            ch.map((x) => x + 12),
            t,
            len,
            0.035,
            L.pad,
          );
        }
        if (stage >= 4 || finale) {
          if (bi % 2 === 1) sleighBells(t, 0.14, L.bells);
          if (bi % 8 === 0) bell(ch[0] + 24, t, 0.06, L.bells, 2.5);
        }
      }
      if (stage >= 3 || finale) {
        const ch = CH[chordAt(b)];
        const k = Math.round(b * 2) % 4;
        celesta(ch[[0, 1, 2, 1][k]] + 36, t, 0.035, L.cel);
      }
      nextTime += spb * 0.5;
      beatPos += 0.5;
      if (beatPos >= song.len) {
        beatPos = 0;
        melIdx = 0;
        melBeat = 0;
      }
    }
  }
  function layer(name, v) {
    const x = g(v);
    x.connect(musicBus);
    x.on = true;
    L[name] = x;
    return x;
  }

  // ---------------- ambience ----------------
  function startAmbience() {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const lp = filt('lowpass', 420, 0.5);
    windG = g(0.05);
    s.connect(lp).connect(windG).connect(ambBus);
    s.start();
    const lfo = osc('sine', 0.06);
    const lg = g(220);
    lfo.connect(lg).connect(lp.frequency);
    lfo.start();
    const lfo2 = osc('sine', 0.11);
    const lg2 = g(0.03);
    lfo2.connect(lg2).connect(windG.gain);
    lfo2.start();
    const m = ctx.createBufferSource();
    m.buffer = noiseBuf;
    m.loop = true;
    const b1 = filt('bandpass', 480, 1.1),
      b2 = filt('bandpass', 1050, 1.6);
    murmur = g(0);
    m.connect(b1);
    m.connect(b2);
    b1.connect(murmur);
    b2.connect(murmur);
    murmur.connect(ambBus);
    m.start(0, 0.7);
  }

  const A = {};
  A.start = () => {
    if (ctx) {
      ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    noiseBuf = (() => {
      const n = ctx.sampleRate * 2,
        b = ctx.createBuffer(1, n, ctx.sampleRate),
        d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return b;
    })();
    master = g(muted ? 0 : 0.9);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3.5;
    master.connect(comp).connect(ctx.destination);
    verbIn = ctx.createConvolver();
    verbIn.buffer = impulse(3.2, 2.4);
    const vr = g(0.34);
    verbIn.connect(vr).connect(master);
    musicBus = g(0.55);
    duck = g(1);
    musicBus.connect(duck).connect(master);
    const ms = g(0.55);
    duck.connect(ms).connect(verbIn);
    sfxBus = g(0.85);
    sfxBus.connect(master);
    const ss = g(0.28);
    sfxBus.connect(ss).connect(verbIn);
    ambBus = g(0.6);
    ambBus.connect(master);
    layer('box', 0.9);
    layer('bass', 0.8);
    layer('pad', 0.9);
    layer('cel', 0.8);
    layer('bells', 0.7);
    choirPan = panner(-15.5, 1.6, 7, 4, 1.1);
    const cg = g(1);
    choirPan.connect(cg).connect(musicBus);
    violinPan = panner(10.7, 1.5, 10.0, 3, 1.2);
    const vg = g(1);
    violinPan.connect(vg).connect(musicBus);
    startAmbience();
    nextTime = ctx.currentTime + 0.2;
    timer = setInterval(schedule, 30);
  };
  A.setMuted = (m) => {
    muted = m;
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.1);
  };
  A.isMuted = () => muted;
  A.setStage = (s) => {
    stage = s;
  };
  A.setCarolFull = (v) => {
    carolFull = v;
  };
  A.setViolinFixed = (v) => {
    violinFixed = v;
  };
  A.finaleMusic = () => {
    if (!ctx) {
      finale = true;
      return;
    }
    finale = true;
    song = JINGLE;
    beatPos = 0;
    melIdx = 0;
    melBeat = 0;
    nextTime = ctx.currentTime + 0.4;
    L.box.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
    setTimeout(() => L.box.gain.setTargetAtTime(0.7, ctx.currentTime, 1), 18000);
    musicBus.gain.setTargetAtTime(0.3, ctx.currentTime, 0.5);
    setTimeout(() => musicBus.gain.setTargetAtTime(0.62, ctx.currentTime, 0.8), 17000);
  };
  A.update = (cam, santa, crowdNear) => {
    if (!ctx) return;
    const l = ctx.listener;
    const f = cam.getWorldDirection(new THREE.Vector3());
    if (l.positionX) {
      l.positionX.value = cam.position.x;
      l.positionY.value = cam.position.y;
      l.positionZ.value = cam.position.z;
      l.forwardX.value = f.x;
      l.forwardY.value = f.y;
      l.forwardZ.value = f.z;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(cam.position.x, cam.position.y, cam.position.z);
      l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
    if (murmur)
      murmur.gain.setTargetAtTime(clamp(crowdNear / 30, 0, 1) * (0.05 + Math.random() * 0.05), ctx.currentTime, 0.25);
    if (windG) windG.gain.setTargetAtTime(0.04 + clamp(cam.position.y / 40, 0, 1) * 0.06, ctx.currentTime, 1);
  };
  const ready = () => ctx && !muted;
  // ---------------- recorded voices ----------------
  A.canSpeak = () => ready();
  A.decode = (data) => ctx.decodeAudioData(data);
  let talking = 0;
  A.playVoice = (buf, speaker) => {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const out = g(1.25);
    const pan = speaker ? panner(speaker.x, 1.6, speaker.z, 5, 0.9) : null;
    if (pan) src.connect(out).connect(pan).connect(master);
    else src.connect(out).connect(master);
    // the music steps back while someone talks, and follows a walking speaker
    talking++;
    duck.gain.setTargetAtTime(0.38, ctx.currentTime, 0.12);
    const follow = pan && setInterval(() => setPos(pan, speaker.x, 1.6, speaker.z), 100);
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      clearInterval(follow);
      if (--talking === 0) duck.gain.setTargetAtTime(1, ctx.currentTime, 0.4);
    };
    src.onended = end;
    src.start();
    return () => {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      src.stop(ctx.currentTime + 0.15);
      end();
    };
  };
  A.step = (surface, x, z) => {
    if (!ready()) return;
    const t = ctx.currentTime;
    for (const [o, v] of [
      [0, 0.16],
      [0.018, 0.1],
    ]) {
      const tt = t + o;
      const bp = filt(
        'bandpass',
        surface === 'ice' ? 2600 : surface === 'stone' ? 1700 : 950,
        surface === 'snow' ? 0.9 : 2,
      );
      const lp = filt('lowpass', surface === 'snow' ? 3000 : 6000);
      const e = env(tt, 0.003, surface === 'snow' ? 0.09 : 0.05, v, sfxBus);
      noise(tt, 0.12).connect(bp).connect(lp).connect(e);
    }
  };
  A.hoho = () => {
    if (!ready()) return;
    const t0 = ctx.currentTime + 0.05;
    const out = g(1);
    out.connect(sfxBus);
    for (let k = 0; k < 3; k++) {
      const t = t0 + k * 0.36;
      const o = osc('sawtooth', 118 - k * 6);
      o.frequency.setValueAtTime(122 - k * 5, t);
      o.frequency.exponentialRampToValueAtTime(96 - k * 4, t + 0.28);
      const f1 = filt('bandpass', 520, 5),
        f2 = filt('bandpass', 860, 7),
        f3 = filt('bandpass', 2600, 9);
      const e = sustain(t, 0.03, 0.17, 0.09, 0.55, out);
      const f3g = g(0.25);
      o.connect(f1).connect(e);
      o.connect(f2).connect(e);
      o.connect(f3).connect(f3g).connect(e);
      const br = noise(t, 0.08);
      const bp = filt('bandpass', 1500, 1);
      br.connect(bp).connect(env(t, 0.005, 0.07, 0.08, out));
      o.start(t);
      o.stop(t + 0.35);
    }
  };
  A.pickup = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    [84, 88, 91, 96].forEach((m, i) => celesta(m, t + i * 0.07, 0.12, sfxBus));
  };
  A.deliver = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    [79, 84, 88, 91].forEach((m, i) => bell(m, t + i * 0.09, 0.07, sfxBus, 1.6));
  };
  A.spark = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    const o = osc('sine', 500);
    o.frequency.exponentialRampToValueAtTime(1600, t + 2.2);
    o.connect(sustain(t, 0.2, 1.6, 0.5, 0.05, sfxBus));
    o.start(t);
    o.stop(t + 2.5);
    for (let i = 0; i < 9; i++) celesta(88 + Math.floor(Math.random() * 14), t + 0.2 + i * 0.22, 0.04, sfxBus);
  };
  A.tier = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((m) => bell(m, t, 0.06, sfxBus, 3));
    sleighBells(t, 0.2, sfxBus);
  };
  A.whoosh = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    const bp = filt('bandpass', 500, 1.5);
    bp.frequency.exponentialRampToValueAtTime(2200, t + 0.22);
    noise(t, 0.3)
      .connect(bp)
      .connect(env(t, 0.03, 0.22, 0.12, sfxBus));
  };
  A.poof = (x, z) => {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = at(x, z);
    const lp = filt('lowpass', 900);
    noise(t, 0.35)
      .connect(lp)
      .connect(env(t, 0.005, 0.3, 0.4, p));
    const o = osc('sine', 140);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.2);
    o.connect(env(t, 0.005, 0.2, 0.25, p));
    o.start(t);
    o.stop(t + 0.3);
  };
  A.giggle = (x, y, z) => {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = at(x, z, 0.8, 2);
    const base = 1100 + Math.random() * 500;
    for (let i = 0; i < 5; i++) {
      const tt = t + i * 0.085;
      const o = osc('square', base * (1 + i * 0.12) * (i % 2 ? 1.06 : 1));
      const lp = filt('lowpass', 3000);
      o.connect(lp).connect(env(tt, 0.005, 0.06, 0.05, p));
      o.start(tt);
      o.stop(tt + 0.09);
    }
  };
  A.jingle = (x, z, v = 1) => {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = at(x, z, 1.2, 4);
    for (let k = 0; k < 3; k++) sleighBells(t + k * 0.16, 0.5 * v, p);
  };
  A.chime = (k) => {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = panner(0, 22, -39.5, 30, 0.5);
    p.connect(sfxBus);
    bell(55, t, 0.5, p, 6);
    bell(67, t, 0.15, p, 4);
  };
  A.starBurst = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => bell(m, t + i * 0.03, 0.08, sfxBus, 5));
    const bp = filt('highpass', 4000);
    noise(t, 3)
      .connect(bp)
      .connect(sustain(t, 1.2, 0.3, 1.6, 0.06, sfxBus));
    for (let k = 0; k < 6; k++) sleighBells(t + k * 0.12, 0.35, sfxBus);
  };
  A.whistle = (x, z) => {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = at(x, z, 10, 12);
    const o = osc('sine', 700);
    o.frequency.exponentialRampToValueAtTime(1900, t + 1.2);
    o.connect(sustain(t, 0.05, 0.9, 0.3, 0.035, p));
    o.start(t);
    o.stop(t + 1.4);
  };
  A.boom = (x, z) => {
    if (!ready()) return;
    const t = ctx.currentTime + 0.05;
    const p = at(x, z, 30, 30);
    const lp = filt('lowpass', 280);
    noise(t, 1.6)
      .connect(lp)
      .connect(env(t, 0.01, 1.5, 0.9, p));
    const o = osc('sine', 70);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.6);
    o.connect(env(t, 0.005, 0.6, 0.6, p));
    o.start(t);
    o.stop(t + 0.7);
    for (let i = 0; i < 14; i++) {
      const tt = t + 0.35 + Math.random() * 1.1;
      noise(tt, 0.02)
        .connect(filt('highpass', 3000))
        .connect(env(tt, 0.001, 0.02, 0.12, p));
    }
  };
  A.click = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    celesta(96, t, 0.05, sfxBus);
  };
  return A;
})();
