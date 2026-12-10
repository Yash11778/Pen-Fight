// Classmates standing around the bench. Each is a jointed procedural figure (hips, spine, neck,
// shoulders, elbows, wrists; legs planted) with a sculpted head, a face painted to the head's UVs,
// scalp-following hair and a deterministic outfit from a curated Indian-student wardrobe.
// Everything here is client-side decoration: nothing is sent over the network.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

// Rigged human models (Microsoft Rocketbox, MIT licence; see src/assets/students/LICENSE-Rocketbox.txt).
// They load in the background; until they arrive, or if they fail, the procedural students stay.
// one-time recolour of the textures: Indian skin tones, dark hair, and modern shirts, sleeves and trousers
const VARIANTS = [ // pants: null keeps the light denim; sleeve: the long sleeves under a tee
  { skin: '#b98560', hair: '#0e0a08', shirt: '#26262c', pants: null, sleeve: '#e8e4dc' },
  { skin: '#a87452', hair: '#0b0806', shirt: '#c9a23a', pants: '#2a3550', sleeve: '#2a2a2e' },
  { skin: '#a8744f', hair: '#100b08', shirt: '#2f7f86', pants: '#b59a6e', sleeve: '#e8e4dc' },
  { skin: '#b8845e', hair: '#0d0907', shirt: '#7a2a3a', pants: '#26262a', sleeve: '#9a9ca2' },
  { skin: '#9e6c4c', hair: '#0c0806', shirt: '#d98ba0', pants: null, sleeve: '#f0e2e6' },
  { skin: '#a26f4c', hair: '#0f0a07', shirt: '#d8d2c6', pants: '#5a6040', sleeve: '#3a3f4a' },
  { skin: '#b07c57', hair: '#0d0907', shirt: '#b3322f', pants: '#2a3550', sleeve: '#2a2a2e' },
  { skin: '#a67250', hair: '#0e0a08', shirt: '#5f9fd0', pants: '#6b6e74', sleeve: '#e8e4dc' },
  { skin: '#b3805b', hair: '#0c0806', shirt: '#5f6b3a', pants: '#26262a', sleeve: '#c9b48a' },
];
function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
}
function recolor(tex, v, size, body) {
  const img = tex.image, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, size, size);
  const data = g.getImageData(0, 0, size, size), px = data.data;
  // a blurred, smoothly upscaled copy decides regions (hair vs skin) so strands are not split pixel by pixel
  const sc = document.createElement('canvas'); sc.width = sc.height = 96;
  const sg = sc.getContext('2d'); sg.filter = 'blur(1.5px)'; sg.drawImage(img, 0, 0, 96, 96);
  const up = document.createElement('canvas'); up.width = up.height = size;
  const ug = up.getContext('2d', { willReadFrequently: true }); ug.imageSmoothingQuality = 'high'; ug.drawImage(sc, 0, 0, size, size);
  const reg = ug.getImageData(0, 0, size, size).data;
  const T = (hex) => { const k = new THREE.Color(hex); return [k.r * 255, k.g * 255, k.b * 255]; };
  const skin = T(v.skin), hair = T(v.hair), shirt = T(v.shirt), pants = v.pants && T(v.pants), sleeve = T(v.sleeve);
  const cls = new Uint8Array(px.length / 4); // 1 skin, 2 hair, 3 shirt, 4 denim, 5 white sleeves
  let skinSum = 0, skinN = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [h, s, val] = hsv(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255);
    if (val < 0.06) continue;
    const [rh, rs, rv] = hsv(reg[i] / 255, reg[i + 1] / 255, reg[i + 2] / 255);
    const warm = h < 60 || h > 340;
    if (warm && rh >= 27 && rh < 60 && rs > 0.2) cls[i / 4] = 2;
    else if (warm && s > 0.1 && s < 0.7) { cls[i / 4] = 1; skinSum += val; skinN++; }
    else if (s > 0.38 && h >= 60) cls[i / 4] = 3;
    else if (body && pants && rh > 185 && rh < 240 && rs > 0.06 && s < 0.45) cls[i / 4] = 4; // denim, decided by region so faded patches follow
    else if (body && rs < 0.1 && rv > 0.6 && s < 0.2) cls[i / 4] = 5;
  }
  // skin keeps its painted shading relative to this model's own average, so light and dark models land on the same tone
  const skinRef = skinN ? skinSum / skinN : 0.7;
  for (let i = 0; i < px.length; i += 4) {
    const c = cls[i / 4]; if (!c) continue;
    const val = Math.max(px[i], px[i + 1], px[i + 2]) / 255;
    const t = c === 1 ? skin : c === 2 ? hair : c === 3 ? shirt : c === 4 ? pants : sleeve;
    const k = c === 1 ? Math.min(1.5, val / skinRef) : c === 2 ? 0.6 + val * 0.7 : c === 4 ? val / 0.75 : c === 5 ? val / 0.9 : val / 0.8;
    const mix = c === 1 ? 0.9 : 1;
    px[i] += (Math.min(255, t[0] * k) - px[i]) * mix; px[i + 1] += (Math.min(255, t[1] * k) - px[i + 1]) * mix; px[i + 2] += (Math.min(255, t[2] * k) - px[i + 2]) * mix;
  }
  g.putImageData(data, 0, 0);
  const out = new THREE.CanvasTexture(c);
  out.flipY = tex.flipY; out.colorSpace = THREE.SRGBColorSpace; out.anisotropy = 4;
  return out;
}

import female1 from './assets/students/female_child_01.glb?url';
import male1 from './assets/students/male_child_01.glb?url';
const URLS = { female_child_01: female1, male_child_01: male1 };
const MODELS = { girl: ['female_child_01'], boy: ['male_child_01'] };

// crowding round each end of the bench, beside and behind the seats, so the far crowd is always in view
const SPOTS = [
  [-0.62, -0.8], [0.64, -0.74], [-0.38, -1.34], [0.05, -1.44], [0.45, -1.32], [-0.86, -1.12], [0.88, -1.06],
  [-0.62, 0.8], [0.64, 0.74], [-0.38, 1.34], [0.05, 1.44], [0.45, 1.32], [-0.86, 1.12], [0.88, 1.06],
];

const SKINS = ['#e3b48d', '#c99068', '#b17852', '#8e5b3c', '#d6a27a', '#a06a46', '#7c4e33'];
const HAIRS = ['#16100c', '#1f1510', '#2b1c13', '#110d0b', '#3a2618'];
const IRIS = ['#3b2516', '#2a1a10', '#4a3020', '#221510'];

/* ---------- deterministic randomness ---------- */
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

/* ---------- curated wardrobe ---------- */
// palettes are muted on purpose: classroom clothes, not costume colours
const SHIRT_CHECKS = [['#6f8fb3', '#2f4a6b'], ['#b5675c', '#5d2f2a'], ['#7a9a7a', '#33503b'], ['#c9b38a', '#6b5a3b']];
const STRIPES = [['#e9e6df', '#7d93b5'], ['#dfe8ee', '#4f6d8f'], ['#efe2d0', '#a35d4d']];
const TEES = ['#2f3d52', '#7a2f35', '#e7e2d6', '#3e5a48', '#5d5a74', '#c58a3c'];
const KURTI = [['#e6c9a8', '#b0473a'], ['#cfe0dc', '#3e7a70'], ['#f1d9d9', '#8a3f61'], ['#efe3b8', '#5a6e2f'], ['#d8d6ea', '#4a4f8c']];
const TROUSERS = ['#26303f', '#3b3a36', '#2c3a52', '#4a4038', '#1f2733'];
const HOODIES = ['#57616e', '#7b2e2e', '#2e4a3c', '#3c3f5c', '#a07a4a'];
const DENIM = ['#33496b', '#2a3a55', '#455a78'];
const SHOES = [['#f0eee8', '#c9c5bb'], ['#2a2a2a', '#ddd8cc'], ['#4a3526', '#2a1d15'], ['#d9dde3', '#5b6b85']];

// modern casual wear: tees, hoodies, overshirts and jeans
const BOY_OUTFITS = ['teeOvershirt', 'hoodie', 'stripe', 'check', 'hoodie'];
const GIRL_OUTFITS = ['teeJeans', 'hoodie', 'teeJeans', 'hoodie', 'teeJeans'];
const BOY_HAIR = ['crop', 'sidePart', 'fringe', 'crop'];
const GIRL_HAIR = ['ponytail', 'braid', 'long', 'bun'];

/* ---------- canvas helpers ---------- */
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = 4;
  return t;
}
function shade(hex, f) {
  const c = new THREE.Color(hex); c.multiplyScalar(f);
  return '#' + c.getHexString();
}
// subtle weave so plain fabric is not flat
function weave(g, w, h, r, a = 0.05) {
  for (let i = 0; i < w * h / 6; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`;
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + (r() * 2 | 0), 1);
  }
}

const fabricCache = new Map();
/** kind: plain | check | stripe | print | denim | knit; returns a repeating texture */
function fabric(kind, a, b, seed) {
  const key = [kind, a, b].join('|');
  if (fabricCache.has(key)) return fabricCache.get(key);
  const S = 128, c = canvas(S, S), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = a; g.fillRect(0, 0, S, S);
  let rep = [3, 3];
  if (kind === 'check') {
    g.globalAlpha = 0.55; g.fillStyle = b;
    for (let i = 0; i < S; i += 32) { g.fillRect(i, 0, 12, S); g.fillRect(0, i, S, 12); }
    g.globalAlpha = 0.35; g.fillStyle = '#f2eee6';
    for (let i = 20; i < S; i += 32) { g.fillRect(i, 0, 2, S); g.fillRect(0, i, S, 2); }
    g.globalAlpha = 1; rep = [4, 5];
  } else if (kind === 'stripe') {
    g.fillStyle = b; for (let i = 0; i < S; i += 16) g.fillRect(i, 0, 3, S); rep = [5, 1];
  } else if (kind === 'print') { // small block-print motifs, like a cotton kurti
    g.fillStyle = b;
    for (let y = 0; y < S; y += 21) for (let x = (y / 21 % 2) * 10; x < S; x += 21) {
      g.globalAlpha = 0.85; g.beginPath();
      for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2; g.ellipse(x + Math.cos(an) * 3, y + Math.sin(an) * 3, 2.6, 1.4, an, 0, 7); }
      g.fill(); g.globalAlpha = 1; g.fillStyle = '#f4ead8'; g.fillRect(x - 0.6, y - 0.6, 1.4, 1.4); g.fillStyle = b;
    }
    rep = [4, 4];
  } else if (kind === 'denim') {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x += 2) {
      if ((x + y) % 4 < 2) { g.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.05})`; g.fillRect(x, y, 1, 1); }
    }
    rep = [3, 4];
  } else if (kind === 'knit') {
    g.fillStyle = 'rgba(0,0,0,0.08)'; for (let x = 0; x < S; x += 4) g.fillRect(x, 0, 1, S); rep = [4, 4];
  }
  weave(g, S, S, r, kind === 'denim' ? 0.06 : 0.04);
  const t = tex(c, rep);
  fabricCache.set(key, t);
  return t;
}

/* ---------- head ---------- */
// unit-sphere direction -> sculpted head. Radii in metres; features are placed in the same unit space
// so the painted face lines up with the nose, brow and jaw in the mesh.
const HEAD_R = { x: 0.074, y: 0.098, z: 0.09 };
function sculpt(v, shape) {
  let { x, y, z } = v;
  const jaw = y < 0 ? 1 - shape.jaw * Math.pow(-y, 1.6) : 1;
  x *= jaw;
  if (z > 0 && y < -0.2) z *= 1 - 0.12 * (-y - 0.2); // chin sits back a little
  if (z < 0 && y > -0.3) z *= 1.06; // fuller back of the skull
  if (y > 0.55) x *= 1 - (y - 0.55) * 0.18;
  const front = Math.max(0, z);
  const nose = Math.exp(-((x / 0.11) ** 2) - (((y + 0.1) / 0.2) ** 2)) * front ** 6 * shape.nose;
  const brow = Math.exp(-(((y - 0.2) / 0.08) ** 2)) * Math.exp(-((x / 0.55) ** 2)) * front ** 4 * 0.05;
  const sock = (Math.exp(-(((x - 0.36) / 0.14) ** 2) - (((y - 0.06) / 0.09) ** 2)) + Math.exp(-(((x + 0.36) / 0.14) ** 2) - (((y - 0.06) / 0.09) ** 2))) * front * 0.04;
  const cheek = (Math.exp(-(((Math.abs(x) - 0.48) / 0.2) ** 2) - (((y + 0.2) / 0.2) ** 2))) * front * shape.cheek;
  const lips = Math.exp(-((x / 0.18) ** 2) - (((y + 0.45) / 0.09) ** 2)) * front ** 4 * 0.05;
  const chin = Math.exp(-((x / 0.2) ** 2) - (((y + 0.8) / 0.12) ** 2)) * front * 0.05;
  z += nose + brow - sock + cheek + lips + chin;
  return new THREE.Vector3(x * HEAD_R.x * shape.w, y * HEAD_R.y * shape.h, z * HEAD_R.z);
}
const FACE_SHAPES = [
  { jaw: 0.42, nose: 0.2, cheek: 0.03, w: 0.97, h: 1 },
  { jaw: 0.34, nose: 0.17, cheek: 0.05, w: 1.0, h: 0.98 },
  { jaw: 0.48, nose: 0.22, cheek: 0.02, w: 0.94, h: 1.03 },
  { jaw: 0.3, nose: 0.19, cheek: 0.04, w: 1.01, h: 0.99 },
];
function headGeometry(shape, seg) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); p.setXYZ(i, ...sculpt(v, shape).toArray()); }
  g.computeVertexNormals();
  return g;
}
// hair shell: the same skull pushed out a few millimetres; outside the hairline it is tucked
// under the skin so the edge follows the scalp instead of being a separate cap.
function hairGeometry(shape, seg, style) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const p = g.attributes.position, v = new THREE.Vector3();
  const line = {
    crop: { front: 0.66, side: 0.3, back: -0.35, lift: 0.04 },
    sidePart: { front: 0.55, side: 0.22, back: -0.45, lift: 0.1 },
    fringe: { front: 0.3, side: 0.0, back: -0.45, lift: 0.09 },
    long: { front: 0.52, side: -0.35, back: -1.1, lift: 0.07 },
    ponytail: { front: 0.55, side: -0.1, back: -0.4, lift: 0.05 },
    braid: { front: 0.55, side: -0.15, back: -0.4, lift: 0.05 },
    bun: { front: 0.58, side: -0.05, back: -0.38, lift: 0.05 },
  }[style];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const fz = v.z;
    let hl = fz > 0 ? line.side + (line.front - line.side) * fz ** 3 : line.side * (1 + fz) + line.back * -fz;
    if (style === 'sidePart' && fz > 0.3) hl += v.x * 0.15; // swept to one side
    if (['ponytail', 'braid', 'bun', 'long'].includes(style) && fz > 0.2) hl += Math.max(0, 0.12 - Math.abs(v.x)) * 0.8 * fz; // centre parting
    if (style === 'long' && fz > 0.35 && Math.abs(v.x) > 0.25) hl = Math.min(hl, -0.6); // frames the face
    const s = sculpt(v, shape);
    const top = Math.max(0, v.y), e = Math.min(1, Math.max(0, (v.y - hl + 0.03) / 0.3));
    const k = e <= 0 ? 0.88 : 0.99 + Math.min(1, e * 1.4) * (0.018 + 0.035 * top + line.lift * top * top);
    s.multiplyScalar(k);
    if (style === 'fringe' && fz > 0.55 && v.y > 0.25 && v.y < 0.55) s.z += 0.004;
    p.setXYZ(i, s.x, s.y, s.z);
  }
  g.computeVertexNormals();
  return g;
}
// project a point given in head unit space to the face texture (sphere UVs)
function uvPx(ux, uy, W, H) {
  const z = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
  let phi = Math.atan2(z, -ux); if (phi < 0) phi += Math.PI * 2;
  return [phi / (Math.PI * 2) * W, Math.acos(Math.max(-1, Math.min(1, uy))) / Math.PI * H];
}
function paintFace(look, W, H) {
  const c = canvas(W, H), g = c.getContext('2d'), r = rng(look.seed * 31 + 7);
  const P = (x, y) => uvPx(x, y, W, H);
  const path = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => { const [px, py] = P(x, y); i ? g.lineTo(px, py) : g.moveTo(px, py); }); };
  const curve = (x0, x1, f, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, x = x0 + (x1 - x0) * t; return [x, f(t, x)]; });
  const skin = look.skin;
  g.fillStyle = skin; g.fillRect(0, 0, W, H);
  // soft tonal variation: warmer cheeks and nose, a little shade under the jaw and around the eyes
  const spot = (x, y, rad, col, a) => {
    const [px, py] = P(x, y), gr = g.createRadialGradient(px, py, 0, px, py, rad * W / 6.28);
    gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  };
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,50,30' : '255,230,210'},${0.025 * r()})`; g.fillRect(r() * W, r() * H, 2, 2); }
  spot(0.45, -0.2, 0.35, 'rgba(200,90,80,A)', 0.16); spot(-0.45, -0.2, 0.35, 'rgba(200,90,80,A)', 0.16);
  spot(0, -0.12, 0.18, 'rgba(190,100,80,A)', 0.12);
  spot(0.36, 0.08, 0.22, 'rgba(70,40,30,A)', 0.14); spot(-0.36, 0.08, 0.22, 'rgba(70,40,30,A)', 0.14);
  const [, jawY] = P(0, -0.85); const jg = g.createLinearGradient(0, jawY - 10, 0, H);
  jg.addColorStop(0, 'rgba(60,30,20,0)'); jg.addColorStop(1, 'rgba(60,30,20,0.35)'); g.fillStyle = jg; g.fillRect(0, jawY - 10, W, H);
  // eyes
  const ew = look.eyeW, eh = look.eyeH, ey = 0.06;
  for (const sx of [-1, 1]) {
    const cx = sx * 0.36;
    const upper = curve(cx - ew, cx + ew, (t) => ey + Math.sin(t * Math.PI) * eh * (1 + 0.25 * (sx * (t - 0.5))));
    const lower = curve(cx + ew, cx - ew, (t) => ey - Math.sin(t * Math.PI) * eh * 0.55);
    g.save(); path([...upper, ...lower]); g.closePath(); g.fillStyle = '#ece3da'; g.fill(); g.clip();
    const [ix, iy] = P(cx, ey + eh * 0.15), ir = 0.058 * W / 6.28 * look.iris;
    g.fillStyle = look.irisCol; g.beginPath(); g.arc(ix, iy, ir, 0, 7); g.fill();
    g.fillStyle = '#0b0705'; g.beginPath(); g.arc(ix, iy, ir * 0.45, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(ix - ir * 0.35, iy - ir * 0.35, ir * 0.22, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,20,10,0.35)'; path(upper); g.lineTo(...P(cx + ew, ey + eh * 2)); g.lineTo(...P(cx - ew, ey + eh * 2)); g.fill(); // lid shadow on the eyeball
    g.restore();
    g.lineCap = 'round';
    g.strokeStyle = '#1a0f0a'; g.lineWidth = 2.2; path(upper); g.stroke(); // lashes / upper lid line
    g.strokeStyle = 'rgba(60,30,20,0.35)'; g.lineWidth = 1; path(lower); g.stroke();
    g.strokeStyle = 'rgba(70,35,25,0.3)'; g.lineWidth = 1.2; path(curve(cx - ew * 0.9, cx + ew * 0.9, (t) => ey + eh * 1.9 + Math.sin(t * Math.PI) * eh * 0.4)); g.stroke(); // crease
    // brows: individual short strokes along an arch, thicker toward the nose
    g.strokeStyle = look.hair; g.globalAlpha = 0.9;
    for (let k = 0; k < 26; k++) {
      const t = k / 25, x = cx - sx * (ew + 0.02) + sx * t * (ew * 2 + 0.06);
      const yb = ey + 0.13 + look.browArch * Math.sin(Math.min(1, t * 1.25) * Math.PI) - t * 0.01;
      const [a1, b1] = P(x, yb - look.brow * (1 - t * 0.6)), [a2, b2] = P(x + sx * 0.02, yb + look.brow * 0.4);
      g.lineWidth = 1.2; g.beginPath(); g.moveTo(a1, b1); g.lineTo(a2, b2); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // nose: side shading, nostrils
  for (const sx of [-1, 1]) spot(sx * 0.11, -0.12, 0.08, 'rgba(90,45,30,A)', 0.25);
  for (const sx of [-1, 1]) { const [nx, ny] = P(sx * 0.05, -0.3); g.fillStyle = 'rgba(40,18,12,0.35)'; g.beginPath(); g.ellipse(nx, ny, 1.8, 0.9, sx * 0.4, 0, 7); g.fill(); }
  // lips
  const lw = look.lipW, ly = -0.45;
  const upperLip = [...curve(-lw, lw, (t) => ly + 0.035 + Math.sin(t * Math.PI) * 0.025 - (Math.abs(t - 0.5) < 0.1 ? 0.012 : 0)), ...curve(lw, -lw, () => ly)];
  const lowerLip = [...curve(-lw, lw, () => ly), ...curve(lw, -lw, (t) => ly - 0.02 - Math.sin(t * Math.PI) * 0.05)];
  path(upperLip); g.closePath(); g.fillStyle = look.lip; g.fill();
  path(lowerLip); g.closePath(); g.fillStyle = shade(look.lip, 1.12); g.fill();
  g.strokeStyle = 'rgba(40,15,10,0.7)'; g.lineWidth = 1.3; path(curve(-lw, lw, (t) => ly + Math.sin(t * Math.PI) * 0.004)); g.stroke();
  spot(0, ly - 0.12, 0.08, 'rgba(70,35,25,A)', 0.15);
  return tex(c);
}
function paintHair(col, seed) {
  const W = 256, H = 128, c = canvas(W, H), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = col; g.fillRect(0, 0, W, H);
  // strands run along the meridians, so they follow the scalp from crown to nape
  for (let i = 0; i < 1400; i++) {
    const x = r() * W, y = r() * H * 0.2, len = 20 + r() * 90;
    g.strokeStyle = r() < 0.5 ? `rgba(255,220,190,${0.04 + r() * 0.06})` : `rgba(0,0,0,${0.1 + r() * 0.15})`;
    g.lineWidth = 0.6 + r(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 6, y + len / 2, x + (r() - 0.5) * 10, y + len); g.stroke();
  }
  return tex(c);
}

/* ---------- body geometry (shared) ---------- */
function lathe(profile, seg, depth = 0.62, phiStart = 0, phiLen = Math.PI * 2) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg, phiStart, phiLen);
  g.scale(1, 1, depth);
  g.computeVertexNormals();
  return g;
}
// small radial ripples near the waist read as cloth folds in raking light
function folds(g, y0, y1, amp, n = 9) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y < y0 || y > y1) continue;
    const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + amp * Math.sin(a * n + y * 40) * Math.sin(((y - y0) / (y1 - y0)) * Math.PI);
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
function tube(r0, r1, len, seg, open = false) {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
  g.translate(0, -len / 2, 0); // hangs from its pivot
  return g;
}
function buildShared(seg) {
  const torso = [[0, 0.75], [0.128, 0.76], [0.138, 0.84], [0.124, 0.96], [0.137, 1.08], [0.152, 1.18], [0.156, 1.25], [0.135, 1.3], [0.07, 1.345], [0.046, 1.35]];
  const loose = torso.map(([r, y]) => [r ? r + 0.012 : 0, y]);
  const kurti = [[0, 0.56], [0.19, 0.56], [0.17, 0.7], [0.145, 0.86], [0.124, 0.96], [0.136, 1.08], [0.152, 1.18], [0.156, 1.25], [0.135, 1.3], [0.07, 1.345], [0.046, 1.35]];
  const pelvis = [[0, 0.73], [0.118, 0.735], [0.126, 0.79], [0.112, 0.86], [0, 0.86]];
  return {
    torso: folds(lathe(torso, seg), 0.8, 1.0, 0.025),
    loose: folds(lathe(loose, seg), 0.78, 1.05, 0.035),
    kurti: folds(lathe(kurti, seg), 0.58, 0.95, 0.04, 11),
    // overshirt: open at the front so the tee shows through
    shell: folds(lathe(torso.map(([r, y]) => [r ? r + 0.016 : 0, y]).slice(1), seg, 0.62, 0.42, Math.PI * 2 - 0.84), 0.8, 1.05, 0.03),
    pelvis: lathe(pelvis, seg),
    neck: tube(0.043, 0.038, 0.11, seg / 2),
    shoulder: new THREE.SphereGeometry(0.047, seg / 2, seg / 3).scale(0.95, 0.9, 1.05).translate(0, -0.012, 0),
    roll: new THREE.TorusGeometry(0.037, 0.011, 5, seg / 2).rotateX(Math.PI / 2).scale(1, 1.5, 1),
    upperSkin: tube(0.036, 0.031, 0.27, seg / 2),
    sleeveLong: tube(0.051, 0.043, 0.275, seg / 2, true),
    sleeveShort: tube(0.052, 0.049, 0.14, seg / 2, true),
    foreSkin: tube(0.031, 0.024, 0.235, seg / 2),
    foreSleeve: tube(0.043, 0.035, 0.2, seg / 2, true),
    foreThreeQ: tube(0.043, 0.039, 0.11, seg / 2, true),
    cuff: new THREE.TorusGeometry(0.035, 0.005, 5, seg / 2).rotateX(Math.PI / 2).translate(0, -0.2, 0),
    collar: new THREE.TorusGeometry(0.05, 0.011, 6, seg).rotateX(Math.PI / 2).scale(1, 1, 0.85),
    palm: new THREE.CapsuleGeometry(0.021, 0.05, 4, 8).scale(0.52, 1, 1).translate(0, -0.05, 0),
    thumb: new THREE.CapsuleGeometry(0.009, 0.025, 3, 6).rotateZ(0.5).translate(0, -0.035, 0.018),
    thigh: tube(0.072, 0.056, 0.37, seg / 2),
    shin: tube(0.056, 0.044, 0.37, seg / 2),
    thighSlim: tube(0.064, 0.048, 0.37, seg / 2),
    shinSlim: tube(0.048, 0.036, 0.37, seg / 2),
    shoe: new THREE.CapsuleGeometry(0.04, 0.13, 4, 10).rotateX(Math.PI / 2).scale(0.95, 0.72, 1),
    sole: new THREE.BoxGeometry(0.082, 0.02, 0.215),
    ear: new THREE.SphereGeometry(0.018, 8, 6).scale(0.45, 1.25, 0.9),
    lid: new THREE.SphereGeometry(1, 8, 6),
    mouth: new THREE.SphereGeometry(1, 8, 6),
    hood: new THREE.TorusGeometry(0.085, 0.03, 8, seg, Math.PI * 1.2).rotateX(Math.PI / 2).rotateY(Math.PI * 0.4).scale(1, 0.8, 0.8),
    strap: new THREE.TorusGeometry(0.08, 0.008, 4, 12, Math.PI).rotateY(Math.PI / 2),
    bag: new THREE.CapsuleGeometry(0.1, 0.14, 4, 10).scale(1.25, 1, 0.5),
    tie: new THREE.CylinderGeometry(0.004, 0.022, 0.3, 4).scale(1, 1, 0.25),
    lens: new THREE.TorusGeometry(0.016, 0.0022, 4, 14),
    bridge: new THREE.BoxGeometry(0.02, 0.003, 0.003),
    temple: new THREE.BoxGeometry(0.003, 0.003, 0.09),
    watch: new THREE.TorusGeometry(0.027, 0.006, 4, 10).rotateX(Math.PI / 2),
    phone: new THREE.BoxGeometry(0.07, 0.14, 0.008),
    flash: new THREE.CircleGeometry(0.02, 10),
    headphones: new THREE.TorusGeometry(0.07, 0.009, 5, 16, Math.PI * 1.3).rotateZ(-Math.PI * 0.15).rotateX(Math.PI / 2 + 0.25),
    blob: new THREE.PlaneGeometry(0.6, 0.6),
    sock: new THREE.CylinderGeometry(0.041, 0.04, 0.05, 10).translate(0, 0.07, 0),
    braidBead: new THREE.SphereGeometry(0.022, 8, 6).scale(1, 1.3, 1),
    tail: new THREE.CapsuleGeometry(0.026, 0.13, 4, 8),
    bun: new THREE.SphereGeometry(0.038, 10, 8),
    curtain: lathe([[0.075, 0], [0.085, -0.08], [0.09, -0.2], [0.075, -0.26]], seg, 0.85, Math.PI * 0.55, Math.PI * 0.9),
  };
}

function blobTex() {
  const c = canvas(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,0.5)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* ---------- one student ---------- */
function makeLook(i) {
  const r = rng(1009 + i * 7919);
  const girl = i % 2 === 1;
  const look = {
    seed: i, girl, r,
    skin: SKINS[(i * 3 + (r() * 2 | 0)) % SKINS.length],
    hair: pick(r, HAIRS), irisCol: pick(r, IRIS),
    shape: FACE_SHAPES[(i + (girl ? 1 : 0)) % FACE_SHAPES.length],
    eyeW: 0.135 + r() * 0.03, eyeH: (girl ? 0.05 : 0.044) + r() * 0.01, iris: 0.95 + r() * 0.15,
    brow: girl ? 0.018 : 0.026 + r() * 0.01, browArch: 0.02 + r() * 0.025,
    lipW: 0.15 + r() * 0.04,
    hairStyle: girl ? GIRL_HAIR[(i >> 1) % GIRL_HAIR.length] : BOY_HAIR[(i >> 1) % BOY_HAIR.length],
    outfit: girl ? GIRL_OUTFITS[(i >> 1) % GIRL_OUTFITS.length] : BOY_OUTFITS[(i >> 1) % BOY_OUTFITS.length],
    height: (girl ? 1.5 : 1.56) + r() * 0.1,
    glasses: r() < 0.22, watch: r() < 0.4, backpack: r() < 0.3, headphones: !girl && r() < 0.18,
    shoe: pick(r, SHOES),
  };
  look.lip = shade(new THREE.Color(look.skin).lerp(new THREE.Color('#9a3b3b'), girl ? 0.45 : 0.35).getStyle(), 0.85);
  return look;
}

export class Audience {
  constructor(scene, floorY, lowPower = false) {
    this.kids = [];
    this.excite = 0;
    this.mood = 'watch'; // watch | gasp | end
    this.winnerSide = 0; // +1 = player 1's end (+z), -1 = player 2's end
    this.focus = new THREE.Vector3();
    this.low = lowPower;
    this.detail = 'auto';
    this.frame = 0;
    this.frustum = new THREE.Frustum(); this.mat4 = new THREE.Matrix4(); this.sphere = new THREE.Sphere();
    this.disposables = [];
    const seg = lowPower ? 14 : 22;
    const G = (this.geo = buildShared(seg));
    this.headGeos = FACE_SHAPES.map((s) => headGeometry(s, lowPower ? 28 : 48));
    this.hairGeos = new Map();
    this.mats = new Map();
    const shadowMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false });
    const spots = lowPower ? SPOTS.filter((_, i) => i % 2 === 0) : SPOTS;
    spots.forEach(([x, z], n) => {
      const i = lowPower ? n * 2 : n;
      const look = makeLook(i);
      const k = this.buildKid(look, G, seg);
      k.root.position.set(x, floorY, z);
      k.root.lookAt(0, floorY, z * 0.3); // face the bench
      scene.add(k.root);
      const shadow = new THREE.Mesh(G.blob, shadowMat);
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(x + 0.05, floorY + 0.002, z + 0.03);
      scene.add(shadow);
      Object.assign(k, { base: floorY, side: Math.sign(z), phase: i * 1.7, fan: 0.6 + ((i * 13) % 7) / 10, flashT: 0, blinkT: 1 + (i % 5) * 0.7, look });
      this.kids.push(k);
    });
    this.setShadows(!lowPower);
    this.loadModels();
  }

  mat(key, make) {
    if (!this.mats.has(key)) { const m = make(); this.mats.set(key, m); this.disposables.push(m); }
    return this.mats.get(key);
  }
  cloth(kind, a, b = a, seed = 1) {
    return this.mat(`c|${kind}|${a}|${b}`, () => new THREE.MeshStandardMaterial({ map: fabric(kind, a, b, seed), roughness: kind === 'knit' ? 0.95 : 0.88 }));
  }
  plain(col, rough = 0.85, metal = 0) { return this.mat(`p|${col}|${rough}|${metal}`, () => new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal })); }

  buildKid(look, G, seg) {
    const r = look.r, H = look.height / 1.56;
    const root = new THREE.Group(); root.scale.setScalar(H);
    const skinMat = this.mat(`skin|${look.skin}`, () => new THREE.MeshStandardMaterial({ color: look.skin, roughness: 0.62 }));
    const faceMap = paintFace(look, this.low ? 256 : 512, this.low ? 128 : 256);
    const faceMat = new THREE.MeshStandardMaterial({ map: faceMap, roughness: 0.6 });
    this.disposables.push(faceMat, faceMap);

    // ----- outfit
    const o = look.outfit; let top, topLoose = false, sleeve = 'long', fore = 'long', lower, slim = false, extra = null, tie = false, kurti = false, hood = false;
    const trouser = pick(r, TROUSERS);
    if (o === 'check') { const [a, b] = pick(r, SHIRT_CHECKS); top = this.cloth('check', a, b, look.seed); sleeve = 'long'; fore = r() < 0.5 ? 'rolled' : 'long'; lower = this.cloth('plain', trouser); }
    else if (o === 'stripe') { const [a, b] = pick(r, STRIPES); top = this.cloth('stripe', a, b, look.seed); fore = 'rolled'; lower = this.cloth('plain', trouser); }
    else if (o === 'uniform' || o === 'uniformGirl') { top = this.cloth('plain', '#eef0ee'); sleeve = 'short'; fore = 'none'; lower = this.cloth('plain', '#26324a'); tie = o === 'uniform'; slim = o === 'uniformGirl'; }
    else if (o === 'teeOvershirt') { top = this.cloth('knit', pick(r, TEES)); const [a, b] = pick(r, SHIRT_CHECKS); extra = this.cloth('check', shade(a, 0.9), b, look.seed + 3); sleeve = 'long'; fore = 'rolled'; lower = this.cloth('denim', pick(r, DENIM)); }
    else if (o === 'teeJeans') { top = this.cloth('knit', pick(r, TEES)); sleeve = 'short'; fore = 'none'; lower = this.cloth('denim', pick(r, DENIM)); slim = true; }
    else if (o === 'hoodie') { top = this.cloth('knit', pick(r, HOODIES)); topLoose = true; hood = true; lower = look.girl ? this.cloth('denim', pick(r, DENIM)) : this.cloth('plain', trouser); slim = look.girl; }
    else if (o === 'kurti') { const [a, b] = pick(r, KURTI); top = this.cloth('print', a, b, look.seed); kurti = true; sleeve = 'long'; fore = 'threeQ'; lower = this.cloth('plain', r() < 0.5 ? '#efe9dc' : shade(b, 0.7)); slim = true; }
    const sleeveMat = extra || top;
    const shoeMat = this.plain(look.shoe[0], 0.7), soleMat = this.plain(look.shoe[1], 0.9);

    const add = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    const casters = [];

    // ----- legs: planted, merged per material so a whole student stays cheap to draw
    const legParts = { lower: [], shoe: [], sole: [] };
    const M = (x, y, z, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1));
    const stance = 0.075 + r() * 0.025;
    for (const s of [-1, 1]) {
      const fx = s * stance;
      legParts.lower.push((slim ? G.thighSlim : G.thigh).clone().applyMatrix4(M(s * 0.072, 0.8, 0)));
      legParts.lower.push((slim ? G.shinSlim : G.shin).clone().applyMatrix4(new THREE.Matrix4().makeRotationZ(s * (fx - s * 0.072) / -0.36).setPosition(s * 0.072, 0.44, 0)));
      legParts.shoe.push(G.shoe.clone().applyMatrix4(M(fx, 0.042, 0.035)));
      legParts.sole.push(G.sole.clone().applyMatrix4(M(fx, 0.01, 0.035)));
    }
    legParts.lower.push(G.pelvis.clone());
    for (const [k, mat] of [['lower', lower], ['shoe', shoeMat], ['sole', soleMat]]) {
      const geo = mergeGeometries(legParts[k]); this.disposables.push(geo); legParts[k].forEach((g) => g.dispose());
      casters.push(add(root, geo, mat));
    }

    // ----- upper body pivots at the hips so weight shifts and breathing move it naturally
    const hips = new THREE.Group(); hips.position.y = 0.8; root.add(hips);
    const spine = new THREE.Group(); hips.add(spine); spine.position.y = 0;
    const off = -0.8; // geometry is authored in standing height; offset into the hip pivot
    casters.push(add(spine, kurti ? G.kurti : topLoose ? G.loose : G.torso, top, 0, off, 0));
    if (extra) casters.push(add(spine, G.shell, extra, 0, off, 0));
    add(spine, G.collar, o.startsWith('uniform') || o === 'check' || o === 'stripe' || kurti ? sleeveMat : top, 0, 1.33 + off, 0);
    if (tie) { const t = add(spine, G.tie, this.plain('#7a1f2b', 0.7), 0, 1.16 + off, 0.096); t.rotation.x = -0.12; }
    if (hood) add(spine, G.hood, top, 0, 1.31 + off, -0.035);
    if (look.backpack) {
      const bagMat = this.plain(pick(r, ['#2e3a4f', '#5a2a2a', '#2f4a3a', '#3a3a3a']), 0.8);
      casters.push(add(spine, G.bag, bagMat, 0, 1.08 + off, -0.135));
      for (const s of [-1, 1]) add(spine, G.strap, bagMat, s * 0.095, 1.2 + off, -0.04);
    }
    add(spine, G.neck, skinMat, 0, 1.43 + off, 0);
    if (look.headphones) add(spine, G.headphones, this.plain('#1e1e22', 0.5), 0, 1.33 + off, 0.01);

    // ----- head
    const neck = new THREE.Group(); neck.position.y = 1.38 + off; spine.add(neck);
    const headY = 0.085;
    const head = add(neck, this.headGeos[FACE_SHAPES.indexOf(look.shape)], faceMat, 0, headY, 0.005);
    casters.push(head);
    const hk = `${FACE_SHAPES.indexOf(look.shape)}|${look.hairStyle}`;
    if (!this.hairGeos.has(hk)) this.hairGeos.set(hk, hairGeometry(look.shape, this.low ? 28 : 48, look.hairStyle));
    const hairMap = paintHair(look.hair, look.seed); this.disposables.push(hairMap);
    const hairMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: hairMap, roughness: 0.85 });
    this.disposables.push(hairMat);
    casters.push(add(neck, this.hairGeos.get(hk), hairMat, 0, headY, 0.005));
    const hs = look.hairStyle;
    if (hs === 'ponytail') { const t = add(neck, G.tail, hairMat, 0, headY - 0.06, -0.1); t.rotation.x = 0.25; casters.push(t); add(neck, G.bun, hairMat, 0, headY + 0.005, -0.088).scale.setScalar(0.55); }
    if (hs === 'bun') add(neck, G.bun, hairMat, 0, headY + 0.06, -0.085);
    if (hs === 'braid') for (let b = 0; b < 6; b++) add(neck, G.braidBead, hairMat, 0, headY - 0.02 - b * 0.042, -0.095 - b * 0.004).scale.setScalar(1 - b * 0.07);
    if (hs === 'long') casters.push(add(neck, G.curtain, hairMat, 0, headY - 0.02, -0.004));
    for (const s of [-1, 1]) add(neck, G.ear, skinMat, s * HEAD_R.x * look.shape.w * 0.98, headY + 0.0, 0.0).rotation.y = s * 0.3;
    // blink lids and an open-mouth shape sit on the real face points
    const pt = (x, y) => sculpt(new THREE.Vector3(x, y, Math.sqrt(1 - x * x - y * y)), look.shape).add(new THREE.Vector3(0, headY, 0.005));
    const lids = this.low ? [] : [-1, 1].map((s) => {
      const l = add(neck, G.lid, skinMat); l.position.copy(pt(s * 0.36, 0.07)); l.scale.set(0.0105, 0.0065, 0.004); l.visible = false; return l;
    });
    const mouth = add(neck, G.mouth, this.plain('#3a1612', 0.9)); mouth.position.copy(pt(0, -0.46)).add(new THREE.Vector3(0, 0, 0.0005)); mouth.scale.set(0.0001, 0.0001, 0.0001);
    if (look.glasses) {
      const frame = this.plain('#1c1c1c', 0.4, 0.3);
      for (const s of [-1, 1]) { const p = pt(s * 0.36, 0.06); add(neck, G.lens, frame, p.x, p.y, p.z + 0.01); const tmp = add(neck, G.temple, frame, s * HEAD_R.x * look.shape.w * 1.02, p.y + 0.004, p.z - 0.035); tmp.rotation.y = s * 0.12; }
      const b = pt(0, 0.07); add(neck, G.bridge, frame, b.x, b.y, b.z + 0.012);
    }

    // ----- arms: shoulder -> elbow -> wrist
    const arms = [-1, 1].map((s) => {
      const sh = new THREE.Group(); sh.position.set(s * 0.17, 1.275 + off, -0.004); spine.add(sh);
      casters.push(add(sh, G.shoulder, sleeveMat));
      add(sh, G.upperSkin, skinMat);
      casters.push(add(sh, sleeve === 'long' ? G.sleeveLong : G.sleeveShort, sleeveMat));
      const el = new THREE.Group(); el.position.y = -0.27; sh.add(el);
      add(el, G.foreSkin, skinMat);
      if (fore === 'long') { add(el, G.foreSleeve, sleeveMat); add(el, G.cuff, sleeveMat); }
      else if (fore === 'threeQ') { add(el, G.foreThreeQ, sleeveMat); add(el, G.cuff, sleeveMat).position.y = 0.09; }
      else if (fore === 'rolled') { add(el, G.roll, sleeveMat, 0, -0.06, 0); }
      const wr = new THREE.Group(); wr.position.y = -0.235; el.add(wr);
      add(wr, G.palm, skinMat);
      add(wr, G.thumb, skinMat).rotation.y = s > 0 ? Math.PI : 0;
      if (look.watch && s < 0) add(wr, G.watch, this.plain('#2a2a2a', 0.4, 0.4), 0, 0.03, 0);
      return { sh, el, wr, s };
    });

    // every third kid films the match on a phone held in the right hand
    let phone = null, flash = null;
    if (look.seed % 3 === 1) {
      phone = add(arms[1].wr, G.phone, this.plain('#151515', 0.35, 0.2), 0, -0.07, 0.03);
      phone.rotation.set(0, 0, 0);
      flash = new THREE.Mesh(G.flash, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      flash.position.set(0.02, 0.05, -0.0045); flash.rotation.y = Math.PI; phone.add(flash);
      this.disposables.push(flash.material);
    }
    // idle stance variety: hands relaxed, hands clasped behind, one hand on the hip
    const idle = ['relaxed', 'relaxed', 'behind', 'hip'][(look.seed * 5) % 4];
    // merge rigid parts that share a joint and a material, so each student is ~15 draw calls
    const keep = new Set([...lids, mouth, phone].filter(Boolean));
    const merge = (group) => {
      const byMat = new Map();
      for (const c of [...group.children]) {
        if (c.isMesh && !keep.has(c) && !c.children.length) { if (!byMat.has(c.material)) byMat.set(c.material, []); byMat.get(c.material).push(c); }
        else if (!c.isMesh) merge(c);
      }
      for (const [mat, list] of byMat) {
        if (list.length < 2) continue;
        const geo = mergeGeometries(list.map((m) => { m.updateMatrix(); const g = m.geometry.index ? m.geometry.clone() : m.geometry.clone(); return g.applyMatrix4(m.matrix); }));
        if (!geo) continue;
        this.disposables.push(geo);
        const shadow = list.some((m) => casters.includes(m));
        for (const m of list) { group.remove(m); const ci = casters.indexOf(m); if (ci >= 0) casters.splice(ci, 1); }
        const mm = new THREE.Mesh(geo, mat); group.add(mm); if (shadow) casters.push(mm);
      }
    };
    merge(root);
    const pose = { l: [0.05, 0.1, -0.15], r: [0.05, 0.1, -0.15], head: 0.3, spine: 0, bounce: 0, mouth: 0, tilt: 0 };
    return { root, hips, spine, neck, arms, lids, mouth, phone, flash, casters, idle, pose, cur: JSON.parse(JSON.stringify(pose)) };
  }

  async loadModels() {
    const loader = new GLTFLoader(), got = {};
    await Promise.all([...MODELS.girl, ...MODELS.boy].map(async (n) => {
      try { got[n] = (await loader.loadAsync(URLS[n])).scene; } catch { /* keep the procedural student */ }
    }));
    if (this.disposed) return;
    this.sources = got;
    // outfits: the least-used colour that no nearby classmate is already wearing
    const used = new Array(VARIANTS.length).fill(0), pick = [];
    this.kids.forEach((k, i) => {
      const near = new Set(); for (let j = 0; j < i; j++) if (this.kids[j].root.position.distanceTo(k.root.position) < 1.0) near.add(pick[j]);
      let best = 0, score = Infinity;
      for (let v = 0; v < VARIANTS.length; v++) { const sc = used[v] + (near.has(v) ? 100 : 0) + ((v + i) % 3) * 0.1; if (sc < score) { score = sc; best = v; } }
      pick[i] = best; used[best]++;
      const pool = MODELS[k.look.girl ? 'girl' : 'boy'].filter((n) => got[n]);
      if (pool.length) { const n = pool[(i >> 1) % pool.length]; this.attachModel(k, got[n], this.variant(n, got[n], best)); }
    });
    this.setShadows(this.detail === 'high' || (!this.low && this.detail !== 'low'));
  }

  /** recoloured materials for one model + variant, built once and shared by every student using it */
  variant(name, src, vi) {
    const key = name + '|' + vi;
    this.variants ||= new Map();
    if (this.variants.has(key)) return this.variants.get(key);
    const mats = new Map(), size = this.low ? 512 : 1024;
    src.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (mats.has(m) || !m.map) continue;
        const c = m.clone(); c.map = recolor(m.map, VARIANTS[vi], size, /body/.test(m.name)); c.roughness = 0.75;
        this.disposables.push(c, c.map); mats.set(m, c);
      }
    });
    this.variants.set(key, mats);
    return mats;
  }

  attachModel(k, src, mats) {
    const m = cloneSkinned(src);
    m.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((x) => mats.get(x) || x) : mats.get(o.material) || o.material; });
    // Rocketbox units are centimetres; size from the skeleton (head joint sits at ~87% of standing height)
    m.updateMatrixWorld(true);
    const headY = (m.getObjectByName('Bip02_Head') || m.getObjectByName('Bip01_Head')).getWorldPosition(new THREE.Vector3()).y;
    const s = (1.56 * 0.87) / headY;
    m.scale.setScalar(s);
    k.root.traverse((o) => { if (o.isMesh && o !== k.phone && o !== k.flash) o.visible = false; });
    k.root.add(m);
    k.casters = [];
    m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; k.casters.push(o); } });
    const bone = (n) => m.getObjectByName('Bip02_' + n) || m.getObjectByName('Bip01_' + n);
    // the procedural joints are posed at rest to record how each bone relates to its driver
    const saved = [k.spine.rotation.clone(), k.neck.rotation.clone(), ...k.arms.flatMap((a) => [a.sh.rotation.clone(), a.el.rotation.clone()])];
    k.spine.rotation.set(0, 0, 0); k.neck.rotation.set(0, 0, 0);
    k.root.updateMatrixWorld(true);
    const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
    const deltas = [['Spine1', k.spine], ['Head', k.neck]].map(([n, driver]) => {
      const b = bone(n); return b && { b, driver, dRestInv: wq(driver).invert(), bRest: wq(b) };
    }).filter(Boolean);
    const local = new THREE.Vector3();
    const arms = k.arms.map((a) => {
      // the model's left arm is on the side of +x in the student's own frame
      const side = ['L', 'R'].find((x) => { const u = bone(x + '_UpperArm'); return u && Math.sign(k.root.worldToLocal(u.getWorldPosition(local)).x) === a.s; });
      return side && { a, up: bone(side + '_UpperArm'), fore: bone(side + '_Forearm'), hand: bone(side + '_Hand') };
    }).filter((x) => x && x.up && x.fore && x.hand);
    [k.spine.rotation, k.neck.rotation].forEach((r, i) => r.copy(saved[i]));
    const all = [...deltas.map((d) => d.b), ...arms.flatMap((x) => [x.up, x.fore])];
    k.model = { m, deltas, arms, rest: all.map((b) => [b, b.quaternion.clone()]) };
    if (k.look.girl) this.addPlait(k, bone('Head'));
    if (k.phone) arms.find((x) => x.a.s > 0)?.hand.add(k.phone) && k.phone.scale.setScalar(1 / (s * k.root.scale.x));
  }

  /** a long black plait down the back, tied to the head bone so it follows every nod */
  addPlait(k, head) {
    if (!head) return;
    if (!this.plaitGeo) {
      const parts = [];
      for (let j = 0; j < 9; j++) { // a chain of slightly squashed beads reads as a braid
        const r = 0.03 - j * 0.0018, g = new THREE.SphereGeometry(r, 10, 8);
        g.scale(1, 1.35, 0.85); g.rotateZ(j % 2 ? 0.35 : -0.35);
        g.translate(0, -0.02 - j * 0.036, -0.004 * j);
        parts.push(g);
      }
      const tie = new THREE.TorusGeometry(0.016, 0.006, 6, 12); tie.rotateX(Math.PI / 2); tie.translate(0, -0.33, -0.034); parts.push(tie);
      const crown = new THREE.SphereGeometry(0.05, 12, 10); crown.scale(1, 0.8, 0.7); crown.translate(0, 0.03, 0.01); parts.push(crown);
      this.plaitGeo = mergeGeometries(parts.map((g) => g.toNonIndexed ? g.toNonIndexed() : g));
      parts.forEach((g) => g.dispose());
      this.plaitMat = new THREE.MeshStandardMaterial({ color: 0x0d0907, roughness: 0.85 });
      this.disposables.push(this.plaitGeo, this.plaitMat);
    }
    k.root.updateMatrixWorld(true);
    const p = head.getWorldPosition(new THREE.Vector3()); k.root.worldToLocal(p);
    const g = new THREE.Mesh(this.plaitGeo, this.plaitMat);
    g.position.set(p.x, p.y + 0.05, p.z - 0.07);
    k.root.add(g); g.updateMatrixWorld(true);
    // remember where it is tied on the head; it then hangs straight down from there whatever the head does
    k.plait = { g, head, tie: head.worldToLocal(g.getWorldPosition(new THREE.Vector3())) };
    g.castShadow = true; k.casters.push(g);
  }

  driveModel(k) {
    const M = k.model, q = this._q || (this._q = new THREE.Quaternion()), q2 = this._q2 || (this._q2 = new THREE.Quaternion());
    const a = this._a || (this._a = new THREE.Vector3()), b = this._b || (this._b = new THREE.Vector3()), d = this._d || (this._d = new THREE.Vector3());
    for (const [bone, rest] of M.rest) bone.quaternion.copy(rest);
    k.root.updateMatrixWorld(true);
    for (const x of M.deltas) { // follow the driver's rotation away from its rest pose
      x.driver.getWorldQuaternion(q).multiply(x.dRestInv).multiply(x.bRest);
      x.b.parent.getWorldQuaternion(q2).invert();
      x.b.quaternion.copy(q2.multiply(q));
      x.b.updateMatrixWorld(true);
    }
    const aim = (bone, child, from, to) => { // swing a bone so it points along a driver segment
      bone.getWorldPosition(a); child.getWorldPosition(b); b.sub(a).normalize();
      to.getWorldPosition(d); from.getWorldPosition(a); d.sub(a).normalize();
      q.setFromUnitVectors(b, d); bone.getWorldQuaternion(q2).premultiply(q);
      bone.parent.getWorldQuaternion(this._q3 || (this._q3 = new THREE.Quaternion())).invert();
      bone.quaternion.copy(this._q3.multiply(q2)); bone.updateMatrixWorld(true);
    };
    for (const x of M.arms) { aim(x.up, x.fore, x.a.sh, x.a.el); aim(x.fore, x.hand, x.a.el, x.a.wr); }
  }

  setShadows(on) { for (const k of this.kids) for (const m of k.casters) m.castShadow = on; }
  /** low | medium | high | auto — low keeps every student but animates less often without real shadows */
  setDetail(level) {
    this.detail = level;
    this.setShadows(level === 'high' || (!this.low && level !== 'low'));
  }

  /** level 0..1: a near miss gets a murmur, a pen hitting the floor gets the whole room. */
  cheer(level, side = null) { this.hitSide = side; this.excite = Math.min(1.4, Math.max(this.excite, level)); if (level > 0.8) this.flashes(); }
  gasp() { if (this.mood !== 'end') { this.mood = 'gasp'; this.gaspT = 1.6; } }
  /** winnerSide: +1 when player 1 (at +z) won, -1 for player 2. */
  celebrate(winnerSide) { this.mood = 'end'; this.winnerSide = winnerSide; this.endT = 0; this.excite = 1.4; this.flashes(); }
  reset() { this.mood = 'watch'; this.excite = 0; this.hitSide = null; }
  flashes() { for (const k of this.kids) if (k.flash && Math.random() < 0.8) k.flashT = 0.15 + Math.random() * 0.5; }
  watch(p) { this.focus.copy(p); }

  /** returns true on the beat of a rhythmic clap, so the game can play the sound */
  update(dt, t, cam, camera, motion = true) {
    this.excite = Math.max(0, this.excite - dt * (this.mood === 'end' ? 0.08 : 0.35));
    if (this.mood === 'gasp' && (this.gaspT -= dt) <= 0) this.mood = 'watch';
    let beat = false;
    if (this.mood === 'end') {
      const prev = this.endT; this.endT += dt;
      const b0 = Math.floor((prev - 1.2) / 0.5), b1 = Math.floor((this.endT - 1.2) / 0.5);
      beat = this.endT > 3 && this.endT < 7 && b1 !== b0;
    }
    this.frame++;
    const step = this.detail === 'low' ? 3 : this.low ? 2 : 1;
    if (camera) { this.mat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.mat4); }
    const amp = motion ? 1 : 0.35;
    this.kids.forEach((k, n) => {
      // never let a classmate stand in front of the lens
      if (cam && !this.noHide) k.root.visible = Math.hypot(cam.x - k.root.position.x, cam.z - k.root.position.z) > 1.0;
      this.updateFlash(k, dt);
      if (!k.root.visible) return;
      if (camera) { this.sphere.center.set(k.root.position.x, k.base + 0.8, k.root.position.z); this.sphere.radius = 0.9; if (!this.frustum.intersectsSphere(this.sphere)) return; }
      // distant / low-detail students refresh on alternate frames, using the accumulated time step
      if ((this.frame + n) % step) return;
      this.pose(k, t, amp);
      this.apply(k, dt * step, t, amp);
    });
    return beat;
  }

  pose(k, t, amp) {
    const P = k.pose, e = Math.min(1, this.excite * k.fan);
    const losing = this.mood === 'end' && k.side !== this.winnerSide;
    P.bounce = 0; P.mouth = 0; P.clap = false; P.spine = 0; P.tilt = 0; P.yaw = 0;
    const rest = { relaxed: [[0.05, 0.1, -0.18], [0.05, 0.1, -0.18]], behind: [[0.35, 0.18, -0.55], [0.35, 0.18, -0.55]], hip: [[0.05, 0.1, -0.18], [-0.1, 0.7, -1.7]] }[k.idle];
    if (this.mood === 'end' && losing && this.endT < 1.4) { // groan: shoulders slump, head drops, a hand to the forehead
      P.l = [0.05, 0.08, -0.1]; P.r = [-0.9, 0.55, -2.25]; P.head = 0.75; P.spine = 0.12; P.yaw = 0;
      return;
    }
    const gi = Math.round(k.phase / 1.7); // each student has their own favourite gesture
    const mix = (a, b, u) => a.map((x, j) => x + (b[j] - x) * u);
    if (losing) { // the losing side stays sad: heads down, a slow shake, hands to head or face; no clapping
      const g = gi % 3;
      P.spine = 0.16; P.head = 0.62; P.tilt = Math.sin(t * 0.3 + k.phase) * 0.02 * amp;
      P.l = g === 2 ? [-0.75, 0.55, -2.25] : [-0.12, 0.06, -0.3];
      P.r = g === 0 ? [-0.12, 0.06, -0.3] : [-0.9, 0.55, -2.25];
      P.yaw = g === 0 ? Math.sin(t * 2.2 + k.phase) * 0.35 * amp : 0;
      return;
    }
    if (this.mood === 'end' && this.endT > 3) { // winners settle into clapping along in rhythm
      const c = Math.abs(Math.sin((this.endT - 1.2) * Math.PI * 2));
      P.l = [-0.85, -0.445 + c * 0.1, -1.05]; P.r = [-0.85, -0.445 + c * 0.1, -1.05]; P.clap = true;
      P.head = 0.15; P.mouth = 0.6; P.yaw = 0;
      return;
    }
    if (this.mood === 'end') { // winners' side jumps and punches the air
      P.l = [-0.2, 2.5 + Math.sin(t * 9 + k.phase) * 0.25, -0.4]; P.r = [-0.2, 2.5 - Math.sin(t * 9 + k.phase) * 0.25, -0.4];
      P.bounce = Math.abs(Math.sin(t * 6 + k.phase)) * 0.05 * amp; P.head = -0.1; P.mouth = 1; P.yaw = 0;
      return;
    }
    if (this.mood === 'gasp') { // hands to the head
      P.l = [-0.75, 0.55, -2.25]; P.r = [-0.75, 0.55, -2.25]; P.head = 0.2; P.mouth = 0.8; P.spine = -0.05;
      return;
    }
    P.tilt = Math.sin(t * 0.35 + k.phase) * 0.035 * amp; // natural weight shift, out of phase between students
    P.head = 0.35; P.yaw = null;
    P.l = rest[0]; P.r = k.phone && e < 0.5 ? [-1.15, 0.12, -1.0] : rest[1];
    if (e <= 0.12) return;
    const s = Math.min(1, (e - 0.12) / 0.6), u = s * s * (3 - 2 * s);
    if (this.hitSide && k.side !== this.hitSide) { // their player was hit: dismay
      const g = gi % 3;
      if (g === 0) { P.l = mix(P.l, [-0.75, 0.55, -2.25], u); P.r = mix(P.r, [-0.75, 0.55, -2.25], u); } // hands on head
      else if (g === 1) P.r = mix(P.r, [-0.9, 0.55, -2.25], u); // facepalm
      else { P.l = mix(P.l, [-0.3, 0.12, -0.5], u); P.r = mix(P.r, [-0.3, 0.12, -0.5], u); P.yaw = Math.sin(t * 6 + k.phase) * 0.3 * u; } // shake of the head
      P.head = 0.35 + 0.3 * u; P.spine = 0.08 * u; P.mouth = 0.5 * u;
      return;
    }
    // their player landed the hit: celebrate, each in their own way
    const w = Math.sin(t * 9 + k.phase), g = gi % 4;
    if (g === 0) { P.l = mix(P.l, [-2.75 + w * 0.15, 0.3, -0.25], u); P.r = mix(P.r, [-2.75 - w * 0.15, 0.3, -0.25], u); } // both arms up
    else if (g === 1) P.r = mix(P.r, [-2.2 + w * 0.3, 0.25, -1.5 + w * 0.3], u); // fist pump
    else if (g === 2) { const c = Math.abs(Math.sin(t * Math.PI * 3 + k.phase)); const cl = [-0.85, -0.445 + c * 0.1, -1.05]; P.l = mix(P.l, cl, u); P.r = mix(P.r, cl, u); P.clap = u > 0.8; } // quick claps
    else P.r = mix(P.r, [-2.6, 0.5 + w * 0.35, -0.3], u); // wave overhead
    P.bounce = Math.abs(Math.sin(t * 6 + k.phase)) * 0.04 * u * amp;
    P.mouth = 0.8 * u; P.head = 0.35 - 0.2 * u;
  }

  apply(k, dt, t, amp) {
    const P = k.pose, C = k.cur, f = 1 - Math.exp(-dt * 9), fa = 1 - Math.exp(-dt * (P.clap ? 40 : 9));
    for (const side of ['l', 'r']) for (let j = 0; j < 3; j++) C[side][j] += (P[side][j] - C[side][j]) * fa;
    for (const key of ['head', 'spine', 'bounce', 'mouth', 'tilt']) C[key] += (P[key] - C[key]) * f;
    k.arms.forEach((a, j) => {
      const [sx, sz, ex] = C[j ? 'r' : 'l'];
      a.sh.rotation.set(sx, 0, a.s * sz);
      a.el.rotation.set(ex, 0, 0);
      a.wr.rotation.set(0, 0, 0);
    });
    // breathing: a slow rise of the chest
    const br = Math.sin(t * 1.6 + k.phase) * 0.006 * amp;
    k.spine.scale.set(1 + br * 0.5, 1 + br, 1 + br);
    k.spine.rotation.set(C.spine, 0, C.tilt * 0.6);
    k.hips.position.x = C.tilt * 0.4;
    k.root.position.y = k.base + C.bounce;
    // head: follow the active pen within a comfortable range
    const tmp = this._tmp || (this._tmp = new THREE.Vector3());
    let yaw = P.yaw || 0;
    if (P.yaw == null) { tmp.copy(this.focus); k.root.worldToLocal(tmp); yaw = Math.max(-0.8, Math.min(0.8, Math.atan2(tmp.x, tmp.z))); }
    k.neck.rotation.set(C.head, k.neck.rotation.y + (yaw - k.neck.rotation.y) * Math.min(1, dt * 5), -C.tilt * 0.8 + Math.sin(t * 1.1 + k.phase) * 0.03 * amp);
    // blink every few seconds
    k.blinkT -= dt;
    if (k.lids.length) {
      const closing = k.blinkT < 0.12;
      for (const l of k.lids) l.visible = closing;
      if (k.blinkT < 0) k.blinkT = 2.5 + ((k.phase * 977) % 1) * 3;
    }
    const m = C.mouth;
    k.mouth.scale.set(0.011 * (0.6 + m * 0.4), 0.002 + m * 0.009, 0.004);
    k.mouth.visible = m > 0.05 && !k.model;
    if (k.model) { for (const l of k.lids) l.visible = false; this.driveModel(k); }
    if (k.plait) {
      const { g, head, tie } = k.plait;
      g.position.copy(tie); head.localToWorld(g.position); k.root.worldToLocal(g.position);
      g.rotation.set(0.06, k.neck.rotation.y * 0.8, 0);
    }
  }

  updateFlash(k, dt) {
    if (!k.flash) return;
    k.flashT = Math.max(0, k.flashT - dt);
    k.flash.material.opacity = k.flashT > 0 && k.flashT < 0.08 ? 1 : 0;
  }

  dispose() {
    this.disposed = true;
    for (const src of Object.values(this.sources || {})) src.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } } });
    for (const g of Object.values(this.geo)) g.dispose();
    for (const g of this.headGeos) g.dispose();
    for (const g of this.hairGeos.values()) g?.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
