// Background classroom furniture: complete desk + bench units built the same way as the
// match bench (wooden top on a painted iron frame), instanced so eight units cost a handful
// of draw calls. Also hooks with hanging school bags, and a few books on desktops.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makeBenchTexture } from './textures.js';

export const DESKS = [[-1.8, -1.6], [1.8, -1.6], [-1.8, 1.6], [1.8, 1.6], [0, -2.7], [0, 2.7], [-1.8, 0], [1.8, 0]];
const W = 1.2, D = 0.5, T = 0.035; // desktop size, matching the match bench's board thickness

function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

export function buildFurniture(scene, fy, low) {
  const disposables = [];
  const r = rng(11);
  const wood = new THREE.CanvasTexture(makeBenchTexture(low ? 0.5 : 1, 1200, 500));
  wood.colorSpace = THREE.SRGBColorSpace; wood.anisotropy = 4;
  const plankTex = wood.clone(); plankTex.repeat.set(1, 0.45); plankTex.wrapT = THREE.RepeatWrapping;
  const topMat = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.7 });
  const plankMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.75, color: 0xd8c8b8 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2f4a3a, roughness: 0.55, metalness: 0.35 });
  disposables.push(wood, plankTex, topMat, plankMat, iron);

  const legH = -fy - T; // floor to underside of the desktop
  const seatY = fy + 0.42, seatOff = 0.44;
  const geo = {
    top: new RoundedBoxGeometry(W, T, D, 3, 0.006),
    seat: new RoundedBoxGeometry(W, 0.03, 0.26, 3, 0.006),
    leg: new THREE.BoxGeometry(0.032, 1, 0.032),
    rail: new THREE.BoxGeometry(1, 0.03, 0.022),
    bar: new THREE.CylinderGeometry(0.011, 0.011, 1, 8),
    hook: new THREE.TorusGeometry(0.018, 0.004, 5, 10, Math.PI * 1.3),
  };
  for (const g of Object.values(geo)) disposables.push(g);

  // collect transforms per part, then emit one InstancedMesh per part
  const parts = { top: [], seat: [], leg: [], rail: [], bar: [], hook: [] };
  const m4 = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  for (const [x, z] of DESKS) {
    const zs = z + seatOff; // seat behind the desk, facing the blackboard
    parts.top.push(m4(x, -T / 2, z));
    parts.seat.push(m4(x, seatY, zs));
    for (const sx of [-1, 1]) {
      const lx = x + sx * (W / 2 - 0.07);
      for (const sz of [-1, 1]) parts.leg.push(m4(lx, fy + legH / 2, z + sz * (D / 2 - 0.05), 1, legH, 1));
      // side frame: top rail under the desk, low foot rail, and a seat frame joined to the desk legs
      parts.rail.push(m4(lx, -T - 0.03, z, D - 0.06, 1, 1, 0, Math.PI / 2));
      parts.rail.push(m4(lx, fy + 0.1, (z + zs) / 2 + 0.02, seatOff + 0.24, 1, 1, 0, Math.PI / 2));
      parts.rail.push(m4(lx, seatY - 0.03, zs, 0.22, 1, 1, 0, Math.PI / 2));
      for (const sz of [-1, 1]) parts.leg.push(m4(lx, fy + 0.21, zs + sz * 0.1, 1, 0.42, 1));
      parts.hook.push(m4(x + sx * (W / 2 + 0.004), -0.07, z - 0.12, 1, 1, 1, 0, sx * Math.PI / 2, -Math.PI * 0.65));
    }
    // long rails: under the front of the desk and a footrest bar between the legs
    parts.rail.push(m4(x, -T - 0.03, z - D / 2 + 0.05, W - 0.16));
    parts.bar.push(m4(x, fy + 0.16, z - D / 2 + 0.05, 1, W - 0.16, 1, 0, 0, Math.PI / 2));
    parts.bar.push(m4(x, fy + 0.18, zs, 1, W - 0.16, 1, 0, 0, Math.PI / 2));
  }
  const meshes = [];
  const emit = (key, mat, shadow) => {
    const list = parts[key], im = new THREE.InstancedMesh(geo[key], mat, list.length);
    list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = shadow; im.receiveShadow = true;
    scene.add(im); meshes.push(im);
  };
  emit('top', topMat, !low); emit('seat', plankMat, !low); emit('leg', iron, false); emit('rail', iron, false); emit('bar', iron, false); emit('hook', iron, false);

  // school bags hang from hooks on the outer desk ends (deterministic choice of desks)
  const bagCols = [0x3f5f8f, 0x8f3b37, 0x3f7a5c, 0x5f4a7f, 0xb7773a, 0x2f3b4c];
  const bagBody = new RoundedBoxGeometry(0.28, 0.34, 0.12, 3, 0.04), pocket = new RoundedBoxGeometry(0.2, 0.13, 0.05, 2, 0.02);
  const strap = new THREE.TorusGeometry(0.05, 0.008, 4, 12, Math.PI);
  disposables.push(bagBody, pocket, strap);
  DESKS.forEach(([x, z], i) => {
    if (x === 0 || i % 4 === 3) return;
    const sx = Math.sign(x), mat = new THREE.MeshStandardMaterial({ color: bagCols[i % bagCols.length], roughness: 0.85 });
    disposables.push(mat);
    const bag = new THREE.Group();
    const b = new THREE.Mesh(bagBody, mat); b.position.y = -0.22; bag.add(b);
    const p = new THREE.Mesh(pocket, mat); p.position.set(0, -0.28, 0.07); bag.add(p);
    const s = new THREE.Mesh(strap, mat); s.position.y = -0.05; bag.add(s); // loop over the hook
    bag.position.set(x + sx * (W / 2 + 0.07), -0.04, z - 0.12);
    bag.rotation.set(0, sx * Math.PI / 2, sx * 0.04);
    bag.traverse((o) => { o.castShadow = !low; });
    scene.add(bag);
  });

  // a few books and notebooks resting on desktops, away from the play area
  const bookGeo = new THREE.BoxGeometry(0.17, 0.018, 0.24);
  disposables.push(bookGeo);
  const bookCols = [0x8a3b3b, 0x2f5f8a, 0xe8e2d0, 0x3f6b4a, 0xc9a24a];
  const books = new THREE.InstancedMesh(bookGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), 9);
  disposables.push(books.material);
  let n = 0;
  for (const [x, z] of [DESKS[0], DESKS[3], DESKS[4]]) {
    const stack = 2 + (n % 2);
    for (let k = 0; k < stack && n < 9; k++, n++) {
      books.setMatrixAt(n, m4(x + 0.3 * Math.sign(x || 1), 0.009 + k * 0.019, z + 0.05, 1, 1, 1, 0, (r() - 0.5) * 0.5));
      books.setColorAt(n, new THREE.Color(bookCols[n % bookCols.length]));
    }
  }
  books.count = n; books.castShadow = !low; scene.add(books); meshes.push(books);

  return { meshes, dispose: () => disposables.forEach((d) => d.dispose()) };
}
