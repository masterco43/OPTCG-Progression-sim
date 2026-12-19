/* Prize wheel sounds: a tick each time a wedge edge passes the pointer (so the ticks slow down
   with the wheel), and a short fanfare when it stops. Made with the Web Audio API, so there are
   no sound files and it works offline. Mute is remembered on this computer (localStorage). */
(function () {
  'use strict';

  const KEY = 'pps.wheelMuted';
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { /* storage off: not remembered */ }

  let ctx = null;
  let master = null;
  let noise = null;
  let raf = 0;

  // Called from the Spin click, so the browser lets the sound start.
  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
      // A short burst of noise, reused for every tick.
      noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // A plastic "tick" like a flapper hitting a peg: filtered noise plus a tiny high blip.
  function tick() {
    if (muted || !ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400 + Math.random() * 300;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    src.connect(bp).connect(g).connect(master);
    src.start(t);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(900, t + 0.02);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
    o.connect(og).connect(master);
    o.start(t);
    o.stop(t + 0.03);
  }

  // A bright rising arpeggio and a held chord when the wheel stops.
  function win() {
    if (muted || !audio()) return;
    const t0 = ctx.currentTime + 0.02;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((f, i) => note(f, t0 + i * 0.09, 0.18, 0.22, 'triangle'));
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f) => note(f, t0 + 0.38, 0.9, 0.1, 'triangle'));
    [261.63].forEach((f) => note(f, t0 + 0.38, 0.9, 0.12, 'sine'));
  }
  function note(freq, at, len, vol, type) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + len + 0.05);
  }

  // The rotor's angle right now, read from its live (mid-transition) transform.
  function angleOf(el) {
    const m = getComputedStyle(el).transform;
    if (!m || m === 'none') return 0;
    const v = m.match(/matrix\(([^)]+)\)/);
    if (!v) return 0;
    const [a, b] = v[1].split(',').map(Number);
    return (Math.atan2(b, a) * 180) / Math.PI;
  }

  // Follow a spin: `edges` are the wedge edge angles (degrees, clockwise from the top), `fromDeg` is
  // the angle the wheel starts at, `ms` how long it turns. Ticks once per edge that passes the pointer.
  function track(rotorId, edges, fromDeg, ms) {
    stop();
    audio();
    if (!ms) return;
    const el0 = document.getElementById(rotorId);
    if (!el0) return;
    const ptr = document.querySelector('.pw-pointer');
    let prev = ((fromDeg % 360) + 360) % 360;
    let unwrapped = prev;
    const count = (r) => edges.reduce((n, b) => n + Math.floor((r + b) / 360), 0);
    let crossed = count(unwrapped);
    let lastTick = 0;
    const end = performance.now() + ms + 200;
    const step = (now) => {
      const el = document.getElementById(rotorId);
      if (el !== el0 || now > end) { raf = 0; return; } // redrawn or finished
      const a = ((angleOf(el) % 360) + 360) % 360;
      let d = a - prev;
      if (d < -180) d += 360;
      if (d > 180) d -= 360;
      if (d > 0) unwrapped += d;
      prev = a;
      const c = count(unwrapped);
      if (c > crossed) {
        crossed = c;
        if (now - lastTick > 28) { // very fast: one tick per frame is plenty
          lastTick = now;
          tick();
          if (ptr) { ptr.classList.remove('pw-flick'); void ptr.getBBox(); ptr.classList.add('pw-flick'); }
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* not remembered */ }
    if (muted && ctx && master) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); }
    else if (ctx && master) master.gain.setValueAtTime(0.7, ctx.currentTime);
  }

  window.WheelSound = { track, stop, win, isMuted: () => muted, setMuted, toggle: () => setMuted(!muted) };
})();
