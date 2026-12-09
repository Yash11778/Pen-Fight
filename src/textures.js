// Procedural textures: classroom floor tiles and the worn wooden bench top.

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/* ---------------- floor: grey Kota-stone slabs ---------------- */
export function makeFloorTile() {
  const S = 600, c = canvas(S, S), g = c.getContext('2d'), r = rng(7);
  const slab = 300;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * slab, y = j * slab;
    const tone = 150 + r() * 18;
    g.fillStyle = `rgb(${tone - 22},${tone - 6},${tone - 8})`;
    g.fillRect(x, y, slab, slab);
    for (let k = 0; k < 90; k++) {
      const rx = x + r() * slab, ry = y + r() * slab, rr = 10 + r() * 60;
      const gr = g.createRadialGradient(rx, ry, 0, rx, ry, rr);
      const d = r() > 0.5 ? 255 : 0;
      gr.addColorStop(0, `rgba(${d},${d},${d},${0.03 + r() * 0.04})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
    }
    for (let k = 0; k < 400; k++) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '40,50,50'},${0.08 + r() * 0.1})`;
      g.fillRect(x + r() * slab, y + r() * slab, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    g.strokeStyle = 'rgba(60,65,60,0.55)'; g.lineWidth = 2;
    g.strokeRect(x + 1, y + 1, slab - 2, slab - 2);
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
    g.strokeRect(x + 3, y + 3, slab - 6, slab - 6);
  }
  return c;
}

/* ---------------- bench top ---------------- */
export function makeBenchTexture(scale, w = 1000, h = 600) {
  const c = canvas(w * scale, h * scale), g = c.getContext('2d'), r = rng(42);
  g.scale(scale, scale);

  const base = g.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#b47a43');
  base.addColorStop(0.5, '#a56b37');
  base.addColorStop(1, '#94602f');
  g.fillStyle = base; g.fillRect(0, 0, w, h);

  // three planks with slightly different tones
  const seams = [0, h * 0.34, h * 0.67, h];
  for (let p = 0; p < 3; p++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '255,210,160' : '70,35,10'},${0.04 + r() * 0.06})`;
    g.fillRect(0, seams[p], w, seams[p + 1] - seams[p]);
  }

  // grain
  for (let i = 0; i < 220; i++) {
    const y0 = r() * h, amp = 2 + r() * 8, freq = 0.002 + r() * 0.006, ph = r() * 6;
    g.beginPath();
    for (let x = -10; x <= w + 10; x += 12) {
      const y = y0 + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 3.1 + ph) * amp * 0.25;
      x < 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.strokeStyle = `rgba(${r() > 0.25 ? '70,35,12' : '255,215,170'},${0.05 + r() * 0.12})`;
    g.lineWidth = 0.4 + r() * 1.8;
    g.stroke();
  }
  // Subtle edge wear keeps the playable boundary readable in warm light.
  const wear=g.createLinearGradient(0,0,0,h);
  wear.addColorStop(0,'rgba(45,24,12,.24)');
  wear.addColorStop(.035,'rgba(255,228,180,.12)');
  wear.addColorStop(.12,'rgba(0,0,0,0)');
  wear.addColorStop(.88,'rgba(0,0,0,0)');
  wear.addColorStop(.965,'rgba(255,228,180,.12)');
  wear.addColorStop(1,'rgba(45,24,12,.24)');
  g.fillStyle=wear;g.fillRect(0,0,w,h);
  // knots
  for (let k = 0; k < 3; k++) {
    const kx = 80 + r() * (w - 160), ky = 40 + r() * (h - 80);
    for (let ring = 8; ring > 0; ring--) {
      g.beginPath();
      g.ellipse(kx, ky, ring * 5.5, ring * 2.2, 0, 0, Math.PI * 2);
      g.strokeStyle = `rgba(60,28,8,${0.08 + (8 - ring) * 0.02})`;
      g.lineWidth = 1; g.stroke();
    }
    g.fillStyle = 'rgba(50,22,6,0.5)';
    g.beginPath(); g.ellipse(kx, ky, 5, 2.5, 0, 0, Math.PI * 2); g.fill();
  }
  // plank seams
  for (let p = 1; p < 3; p++) {
    g.fillStyle = 'rgba(40,18,5,0.55)'; g.fillRect(0, seams[p] - 1.5, w, 3);
    g.fillStyle = 'rgba(255,220,180,0.15)'; g.fillRect(0, seams[p] + 1.5, w, 1);
  }
  // elbow-worn patches (lighter, polished) along the student side
  for (const [px, py] of [[230, 520], [760, 520], [250, 80], [740, 80], [500, 300]]) {
    const gr = g.createRadialGradient(px, py, 0, px, py, 170);
    gr.addColorStop(0, 'rgba(240,190,130,0.20)');
    gr.addColorStop(1, 'rgba(240,190,130,0)');
    g.fillStyle = gr; g.fillRect(px - 170, py - 170, 340, 340);
  }
  // ink stains
  for (let i = 0; i < 6; i++) {
    const sx = r() * w, sy = r() * h;
    g.fillStyle = `rgba(30,40,110,${0.06 + r() * 0.08})`;
    g.beginPath();
    for (let a = 0; a < Math.PI * 2; a += 0.5) {
      const rr = 4 + r() * 9;
      g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr * 0.8);
    }
    g.fill();
  }
  // compass scratches: arcs around pin holes + loose straight scratches
  const scratch = (draw, wdt = 0.9) => {
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(60,25,5,0.35)'; g.lineWidth = wdt + 0.4;
    g.save(); g.translate(0.6, 0.8); draw(); g.stroke(); g.restore();
    g.strokeStyle = 'rgba(255,225,185,0.38)'; g.lineWidth = wdt;
    draw(); g.stroke();
  };
  for (let i = 0; i < 5; i++) {
    const cx = 60 + r() * (w - 120), cy = 50 + r() * (h - 100);
    g.fillStyle = 'rgba(30,12,2,0.7)';
    g.beginPath(); g.arc(cx, cy, 1.4, 0, Math.PI * 2); g.fill();
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const rad = 18 + r() * 55, a0 = r() * 6, span = 1 + r() * 5;
      scratch(() => { g.beginPath(); g.arc(cx, cy, rad, a0, a0 + span); }, 0.5 + r() * 0.5);
    }
  }
  for (let i = 0; i < 26; i++) {
    const x = r() * w, y = r() * h, a = r() * 6, l = 10 + r() * 50;
    scratch(() => { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }, 0.4 + r() * 0.4);
  }
  // carved initials
  g.save();
  g.translate(w * 0.8, h * 0.78); g.rotate(-0.12);
  g.font = 'bold 44px Georgia, "Times New Roman", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const carve = (txt, x, y) => {
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,220,175,0.45)'; g.lineWidth = 4.5; g.strokeText(txt, x + 1, y + 1.5);
    g.strokeStyle = 'rgba(45,18,4,0.85)'; g.lineWidth = 3.2; g.strokeText(txt, x, y);
    g.strokeStyle = 'rgba(20,8,0,0.6)'; g.lineWidth = 1.2; g.strokeText(txt, x - 0.4, y - 0.4);
  };
  carve('R + S', 0, 0);
  g.font = 'bold 18px Georgia, serif';
  carve('10-B', 6, 34);
  g.restore();

  // worn rounded edge: dark rim + highlight
  g.strokeStyle = 'rgba(50,22,5,0.7)'; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,215,165,0.35)'; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10);
  return c;
}

