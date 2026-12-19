// Confetti burst when a bracket champion is decided. Listens for the 'bracket-result'
// event that js/bracket.js fires after each match and only plays when champion is true.
(function () {
  'use strict';
  const COLORS = ['#e63946', '#f4b400', '#2a9d8f', '#3a86ff', '#8338ec', '#ff7aa2', '#ffffff', '#ffd166'];
  const COUNT = 220;
  const DURATION = 4200;
  let canvas = null;
  let raf = 0;

  function reduceMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function makeCanvas() {
    const c = document.createElement('canvas');
    c.className = 'confetti-canvas';
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999';
    document.body.appendChild(c);
    return c;
  }

  function burst() {
    if (reduceMotion()) return;
    if (raf) cancelAnimationFrame(raf);
    if (!canvas) canvas = makeCanvas();
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.display = 'block';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // two cannons from the bottom corners plus a shower from the top
    const parts = [];
    for (let i = 0; i < COUNT; i++) {
      const kind = i % 3;
      let x, y, angle, speed;
      if (kind === 2) {
        x = Math.random() * W; y = -20 - Math.random() * H * 0.3;
        angle = Math.PI / 2; speed = 1 + Math.random() * 2;
      } else {
        const left = kind === 0;
        x = left ? 0 : W; y = H;
        angle = (left ? -Math.PI / 3 : -2 * Math.PI / 3) + (Math.random() - 0.5) * 0.7;
        speed = (0.9 + Math.random() * 0.6) * Math.sqrt(H) * 0.75;
      }
      parts.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.3,
        tilt: Math.random() * Math.PI * 2,
        vt: 0.08 + Math.random() * 0.12,
        color: COLORS[(Math.random() * COLORS.length) | 0],
        round: Math.random() < 0.25,
      });
    }

    const start = performance.now();
    let last = start;
    function frame(now) {
      const dt = Math.min(3, (now - last) / 16.67);
      last = now;
      const t = now - start;
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = t > DURATION - 800 ? Math.max(0, (DURATION - t) / 800) : 1;
      for (const p of parts) {
        p.vy += 0.25 * dt;
        p.vx *= Math.pow(0.985, dt);
        p.vy *= Math.pow(0.985, dt);
        p.x += (p.vx + Math.sin(p.tilt) * 0.6) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.tilt += p.vt * dt;
        if (p.y > H + 30) continue;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.tilt));
        ctx.fillStyle = p.color;
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill(); }
        else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (t < DURATION) raf = requestAnimationFrame(frame);
      else { raf = 0; ctx.clearRect(0, 0, W, H); canvas.style.display = 'none'; }
    }
    raf = requestAnimationFrame(frame);
  }

  window.addEventListener('bracket-result', (e) => {
    if (e.detail && e.detail.champion) burst();
  });
  window.confettiBurst = burst;
})();
