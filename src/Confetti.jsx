import React, { useEffect, useRef } from 'react';

/** Party poppers fire from both bottom corners, plus a centre burst, in the winner's colour. */
export default function Confetti({ color }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current, g = c.getContext('2d');
    const dpr = Math.min(2, devicePixelRatio || 1);
    c.width = innerWidth * dpr; c.height = innerHeight * dpr; g.scale(dpr, dpr);
    const colors = [color, '#ffd54a', '#ffffff', '#2a1a0c'];
    const W = innerWidth, H = innerHeight, sp = Math.min(1.4, Math.max(0.8, Math.hypot(W, H) / 1100));
    const piece = (x, y, ang, speed, delay) => ({
      x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, delay,
      r: Math.random() * 6, w: 4 + Math.random() * 5, h: 7 + Math.random() * 8, c: colors[(Math.random() * 4) | 0],
      streamer: Math.random() < 0.12,
    });
    const parts = [];
    // two poppers aimed up and inwards from the bottom corners, the second a beat later
    for (const [x, base, delay] of [[16, -Math.PI / 3, 0], [W - 16, -Math.PI * 2 / 3, 0.18]])
      for (let i = 0; i < 90; i++) parts.push(piece(x, H - 16, base + (Math.random() - 0.5) * 0.55, (12 + Math.random() * 12) * sp, delay));
    for (let i = 0; i < 60; i++) parts.push(piece(W / 2, H * 0.42, -Math.random() * Math.PI, (4 + Math.random() * 9) * sp, 0.35));
    const poppers = [[16, -Math.PI / 3, 0], [W - 16, -Math.PI * 2 / 3, 0.18]];
    let raf, t0 = performance.now();
    const step = (t) => {
      const k = (t - t0) / 1000;
      g.clearRect(0, 0, innerWidth, innerHeight);
      for (const [x, ang, d] of poppers) { // the popper cones themselves, recoiling then fading
        if (k < d) continue;
        const kick = Math.max(0, 1 - (k - d) * 6) * 10;
        g.save(); g.translate(x - Math.cos(ang) * kick, H - 16 - Math.sin(ang) * kick); g.rotate(ang + Math.PI / 2);
        g.globalAlpha = Math.max(0, 1 - k / 2.2);
        g.fillStyle = '#ffd54a'; g.beginPath(); g.moveTo(0, 30); g.lineTo(-13, -8); g.lineTo(13, -8); g.closePath(); g.fill();
        g.fillStyle = color; g.fillRect(-13, -8, 26, 5); g.fillRect(-7, 8, 14, 4);
        g.restore();
      }
      for (const p of parts) {
        if (k < p.delay) continue;
        p.vy += 0.35; p.vx *= 0.985; p.vy *= 0.995; p.x += p.vx; p.y += p.vy; p.r += 0.15;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = Math.max(0, 1 - k / 3.2);
        g.fillStyle = p.c; if (p.streamer) g.fillRect(-1.5, -p.h * 1.6, 3, p.h * 3.2); else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r)) + 1); g.restore();
      }
      if (k < 3.2) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [color]);
  return <canvas ref={ref} className="confetti" />;
}
