// 3D pen models built from lathe/cylinder parts. Local frame: length along +x (tip at +x),
// origin at the physics body origin, clip on the +y side (matches the collider in physics3d.js).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PENS, clipOffset } from './physics3d.js';

const LOW_POWER = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const mats = {};
function mat(key, make) {
  return mats[key] || (mats[key] = make());
}
const M = {
  // glass-like transmission renders the scene twice; phones get a cheap see-through plastic instead
  clearBlue: () => mat('clearBlue', () => LOW_POWER ? new THREE.MeshPhysicalMaterial({
    color: 0x9fd0ff, transparent: true, opacity: 0.42, roughness: 0.08, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide,
  }) : new THREE.MeshPhysicalMaterial({
    color: 0x9fd0ff, transmission: 0.92, thickness: 0.004, roughness: 0.06, ior: 1.49,
    clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 1, side: THREE.DoubleSide,
  })),
  refill: () => mat('refill', () => new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.4, transparent: true, opacity: 0.9 })),
  ink: () => mat('ink', () => new THREE.MeshStandardMaterial({ color: 0x1636c8, roughness: 0.3 })),
  whitePlastic: () => mat('whitePlastic', () => new THREE.MeshPhysicalMaterial({ color: 0xeef1f4, roughness: 0.35, clearcoat: 0.5 })),
  bluePlastic: () => mat('bluePlastic', () => new THREE.MeshPhysicalMaterial({ color: 0x1e47d6, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
  blackGloss: () => mat('blackGloss', () => new THREE.MeshPhysicalMaterial({ color: 0x0d0e10, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })),
  rubber: () => mat('rubber', () => new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.92 })),
  chrome: () => mat('chrome', () => new THREE.MeshStandardMaterial({ color: 0xe8ebee, metalness: 1, roughness: 0.08 })),
  steel: () => mat('steel', () => new THREE.MeshPhysicalMaterial({ color: 0xc9ced3, metalness: 1, roughness: 0.3, anisotropy: 0.9, anisotropyRotation: Math.PI / 2 })),
  gold: () => mat('gold', () => new THREE.MeshStandardMaterial({ color: 0xe3bb55, metalness: 1, roughness: 0.14 })),
  goldClip: () => mat('goldClip', () => new THREE.MeshStandardMaterial({ color: 0xf0cf72, metalness: 1, roughness: 0.04 })),
  black: () => mat('black', () => new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.45 })),
};

const band = (color) => mat('band' + color, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6 }));

function along(geo) {
  geo.rotateZ(-Math.PI / 2); // cylinder/lathe +y → pen +x
  return geo;
}

/** Tapered segment from x0 (radius r0) to x1 (radius r1). */
function seg(g, x0, x1, r0, r1, material, sides = 28) {
  const geo = along(new THREE.CylinderGeometry(r1, r0, x1 - x0, sides, 1));
  geo.translate((x0 + x1) / 2, 0, 0);
  const m = new THREE.Mesh(geo, material);
  g.add(m);
  return m;
}

/** Revolved profile: pts = [[x, r], ...] along the pen. */
function lathe(g, pts, material, sides = 32) {
  const geo = along(new THREE.LatheGeometry(pts.map(([x, r]) => new THREE.Vector2(r, x)), sides));
  const m = new THREE.Mesh(geo, material);
  g.add(m);
  return m;
}

function capEnd(g, x, r, material, dir = -1) {
  const geo = new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  geo.rotateZ(dir < 0 ? Math.PI / 2 : -Math.PI / 2);
  geo.scale(0.55, 1, 1);
  geo.translate(x, 0, 0);
  const m = new THREE.Mesh(geo, material);
  g.add(m);
  return m;
}

function clip(g, spec, material) {
  const c = clipOffset(spec);
  const len = 0.040;
  const shape = new THREE.Mesh(new THREE.BoxGeometry(len, 0.0016, 0.0028), material);
  shape.position.set(c.x, c.y, 0);
  g.add(shape);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.0022, 0.0028), material);
  foot.position.set(c.x - len / 2 + 0.002, c.y - 0.0008, 0);
  g.add(foot);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0017, 16, 10), material);
  ball.scale.set(1.3, 0.8, 1);
  ball.position.set(c.x + len / 2 - 0.0008, c.y - 0.0003, 0);
  g.add(ball);
}

export function buildPen(type, playerColor) {
  const spec = PENS[type];
  const L = spec.length, r = spec.radius, hl = L / 2;
  const g = new THREE.Group();

  if (type === 'ballpoint') {
    // transparent hex-ish barrel with the refill visible inside
    lathe(g, [[-hl + 0.030, 0], [-hl + 0.030, r], [hl - 0.022, r], [hl - 0.022, 0]], M.clearBlue(), 6).rotation.x = Math.PI / 6;
    seg(g, -hl + 0.032, hl - 0.024, 0.0013, 0.0013, M.refill(), 12);
    seg(g, hl - 0.024 - (L - 0.056) * 0.6, hl - 0.024, 0.00118, 0.00118, M.ink(), 12);
    seg(g, hl - 0.028, hl - 0.022, 0.0016, 0.0016, M.gold(), 12);
    lathe(g, [[hl - 0.022, 0], [hl - 0.022, r * 0.95], [hl - 0.016, r * 0.8], [hl - 0.003, 0.0013], [hl - 0.0025, 0]], M.whitePlastic());
    const ballTip = new THREE.Mesh(new THREE.SphereGeometry(0.0008, 10, 8), M.chrome());
    ballTip.position.x = hl - 0.0018; g.add(ballTip);
    // posted cap on the back end
    seg(g, -hl + 0.004, -hl + 0.038, r + 0.0007, r + 0.0007, M.bluePlastic());
    capEnd(g, -hl + 0.004, r + 0.0007, M.bluePlastic(), -1);
    clip(g, spec, M.bluePlastic());
    seg(g, -hl + 0.039, -hl + 0.044, r + 0.0003, r + 0.0003, band(playerColor));
  } else if (type === 'gel') {
    lathe(g, [[hl - 0.014, 0], [hl - 0.014, r * 0.62], [hl - 0.003, 0.0011], [hl, 0.0005], [hl, 0]], M.chrome());
    // ribbed rubber grip
    const pts = [[hl - 0.054, 0], [hl - 0.054, r]];
    for (let x = hl - 0.052; x < hl - 0.016; x += 0.0006) {
      pts.push([x, r + 0.00045 + 0.00045 * Math.cos(((x - (hl - 0.052)) / 0.0026) * Math.PI * 2)]);
    }
    pts.push([hl - 0.015, r * 0.75], [hl - 0.014, 0]);
    lathe(g, pts, M.rubber(), 32);
    seg(g, -hl + 0.042, hl - 0.054, r, r, M.blackGloss());
    // cap
    seg(g, -hl + 0.005, -hl + 0.044, r + 0.0008, r + 0.0008, M.blackGloss());
    capEnd(g, -hl + 0.005, r + 0.0008, M.blackGloss(), -1);
    seg(g, -hl + 0.042, -hl + 0.045, r + 0.0009, r + 0.0009, M.chrome());
    clip(g, spec, M.chrome());
    seg(g, -hl + 0.046, -hl + 0.052, r + 0.0002, r + 0.0002, band(playerColor));
  } else if (type === 'roller' || type === 'fineliner') {
    const shell=band(type==='roller'?0xb76c45:0x6bbbaa);
    seg(g,-hl+.008,hl-.026,r,r,shell,type==='fineliner'?8:24);
    capEnd(g,-hl+.008,r,shell);
    seg(g,-hl+.005,-hl+.031,r*1.08,r*1.08,shell);
    seg(g,hl-.026,hl-.012,r*.95,r*.65,M.rubber());
    seg(g,hl-.012,hl,r*.65,.0006,type==='roller'?M.chrome():M.black());
    seg(g,-hl+.033,-hl+.038,r*1.02,r*1.02,band(playerColor));
    clip(g,spec,M.chrome());
    for(let i=0;i<5;i++)seg(g,hl-.028-i*.002,hl-.027-i*.002,r*1.02,r*1.02,M.rubber(),16);
  } else {
    // gold nib (flattened cone with a slit), black section, brushed steel barrel and cap
    const nib = lathe(g, [[hl - 0.022, 0], [hl - 0.022, r * 0.62], [hl - 0.008, r * 0.42], [hl, 0.0003], [hl, 0]], M.gold());
    nib.scale.set(1, 0.38, 1);
    nib.position.y = -0.0004;
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.0012, 0.00035), M.black());
    slit.position.set(hl - 0.006, 0.0002, 0); g.add(slit);
    seg(g, hl - 0.038, hl - 0.021, r * 0.92, r * 0.68, M.blackGloss());
    seg(g, hl - 0.040, hl - 0.037, r + 0.0002, r + 0.0002, M.gold());
    seg(g, -hl + 0.046, hl - 0.040, r, r, M.steel());
    seg(g, -hl + 0.004, -hl + 0.046, r + 0.0009, r + 0.0009, M.steel());
    capEnd(g, -hl + 0.004, r + 0.0009, M.steel(), -1);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 16, 10), M.gold());
    fin.position.x = -hl + 0.0008; g.add(fin);
    seg(g, -hl + 0.042, -hl + 0.046, r + 0.001, r + 0.001, M.gold());
    clip(g, spec, M.goldClip());
    seg(g, -hl + 0.047, -hl + 0.052, r + 0.0002, r + 0.0002, band(playerColor));
  }

  g.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
  return g;
}

/* ---------- close-up previews for the pen picker (one shared renderer) ---------- */
let preview = null;
const cache = new Map();

export function renderPenPreview(type, color) {
  const key = type + color;
  if (cache.has(key)) return cache.get(key);
  if (!preview) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(2);
    renderer.setSize(300, 64);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(-0.3, 1, 0.6);
    scene.add(sun, new THREE.AmbientLight(0xffffff, 0.3));
    const cam = new THREE.PerspectiveCamera(20, 300 / 64, 0.01, 5);
    cam.position.set(0, 0.04, 0.072);
    cam.lookAt(0, 0, 0);
    preview = { renderer, scene, cam };
  }
  const pen = buildPen(type, color);
  pen.rotation.set(0.35, 0, 0);
  preview.scene.add(pen);
  preview.renderer.render(preview.scene, preview.cam);
  const url = preview.renderer.domElement.toDataURL();
  preview.scene.remove(pen);
  cache.set(key, url);
  return url;
}
