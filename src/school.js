import * as T from 'three';

// Connected exterior and corridor share the game's renderer and classroom coordinates.
// The building faces +z at z≈9; its entrance corridor leads into the classroom doorway at z=4.
// Everything here is only drawn on the home screen and during the walk in.

const GROUND = -0.76;

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const rand = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** freshly mown lawn: fine blade noise over broad light/dark mowing stripes */
function grassTex() {
  const r = rand(7);
  const t = canvas(512, 512, (g, w, h) => {
    for (let x = 0; x < w; x += 64) { g.fillStyle = (x / 64) % 2 ? '#6f8a3a' : '#7d9843'; g.fillRect(x, 0, 64, h); }
    for (let i = 0; i < 9000; i++) {
      const l = 22 + r() * 22; g.fillStyle = `hsla(${78 + r() * 18},${40 + r() * 20}%,${l}%,0.35)`;
      g.fillRect(r() * w, r() * h, 1.2, 2 + r() * 4);
    }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(12, 10);
  return t;
}
/** red brick pavers laid in a herringbone-ish running bond */
function brickTex() {
  const r = rand(11);
  const t = canvas(256, 256, (g, w, h) => {
    g.fillStyle = '#8c6a55'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = -32; x < w; x += 64) {
      const o = (y / 32) % 2 ? 32 : 0, k = r();
      g.fillStyle = `rgb(${160 + k * 40},${92 + k * 30},${70 + k * 20})`;
      g.fillRect(x + o + 2, y + 2, 60, 28);
    }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1.4, 10);
  return t;
}
/** lime plaster: soft mottling and a little rain staining under the cornice */
function plasterTex(base) {
  const r = rand(3);
  const t = canvas(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,90,60'},${0.03 + r() * 0.04})`; const s = 2 + r() * 10; g.fillRect(r() * w, r() * h, s, s); }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 1.5);
  return t;
}
/** window glass reflecting a warm sky, darker inside */
function glassTex() {
  return canvas(64, 128, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, w * 0.6, h);
    l.addColorStop(0, '#cfe3ea'); l.addColorStop(0.45, '#7c9fa8'); l.addColorStop(0.5, '#4a646b'); l.addColorStop(1, '#2f4248');
    g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(0, h * 0.2); g.lineTo(w * 0.5, 0); g.lineTo(w * 0.7, 0); g.lineTo(0, h * 0.35); g.fill();
  });
}
/** a banyan-tree crest: a gold roundel with a spreading canopy and hanging roots */
function crest(g, cx, cy, r) {
  g.save(); g.translate(cx, cy);
  g.fillStyle = '#d9b45a'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5c1a24'; g.beginPath(); g.arc(0, 0, r * 0.84, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d9b45a';
  for (const [x, y, k] of [[0, -0.28, 0.34], [-0.3, -0.12, 0.26], [0.3, -0.12, 0.26], [-0.16, -0.36, 0.22], [0.16, -0.36, 0.22]]) { g.beginPath(); g.arc(x * r, y * r, k * r, 0, Math.PI * 2); g.fill(); }
  g.fillRect(-0.06 * r, -0.1 * r, 0.12 * r, 0.55 * r);
  g.lineWidth = r * 0.03; g.strokeStyle = '#d9b45a';
  for (const x of [-0.42, -0.26, 0.26, 0.42]) { g.beginPath(); g.moveTo(x * r, 0.02 * r); g.lineTo(x * r, 0.42 * r); g.stroke(); }
  g.fillRect(-0.5 * r, 0.44 * r, r, 0.06 * r);
  g.restore();
}
/** the school's name board: maroon and gold, crests either side, the Sanskrit motto beneath */
function boardTex(short = false) {
  return canvas(1024, 192, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#6e2230'); l.addColorStop(1, '#4a1520');
    g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b45a'; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18); g.lineWidth = 2; g.strokeRect(20, 20, w - 40, h - 40);
    crest(g, 100, h / 2, 64); crest(g, w - 100, h / 2, 64);
    g.fillStyle = '#f3dfa2'; g.textAlign = 'center';
    let size = short ? 64 : 58; const font = () => `600 ${size}px "Didot", "Bodoni 72", Georgia, serif`;
    g.font = font(); while (g.measureText('THE BANYAN CREST ACADEMY').width > 640 && size > 20) { size -= 2; g.font = font(); }
    g.fillText('THE BANYAN CREST ACADEMY', w / 2, short ? 116 : 96);
    if (!short) {
      g.fillStyle = '#d9b45a'; g.font = '30px "Kohinoor Devanagari", "Devanagari Sangam MN", "Noto Sans Devanagari", sans-serif';
      g.fillText('विद्या ददाति विनयम्   ·   Est. 1962', w / 2, 150);
    }
  });
}
/** the national flag, drawn once; the cloth waves in update() */
function flagTex() {
  return canvas(300, 200, (g, w, h) => {
    g.fillStyle = '#ff9933'; g.fillRect(0, 0, w, h / 3);
    g.fillStyle = '#ffffff'; g.fillRect(0, h / 3, w, h / 3);
    g.fillStyle = '#138808'; g.fillRect(0, (2 * h) / 3, w, h / 3);
    g.strokeStyle = '#000080'; g.lineWidth = 3; const cx = w / 2, cy = h / 2, R = h / 6 - 4;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineWidth = 1.2; g.stroke(); }
  });
}

export class School {
  constructor(scene) {
    this.group = new T.Group(); scene.add(this.group);
    this.disposables = [];
    const G = this.group;
    const std = (o) => { const m = new T.MeshStandardMaterial({ roughness: 0.95, ...o }); this.disposables.push(m); return m; };
    const cream = std({ color: 0xffffff, map: plasterTex('#ead7b0') });
    const red = std({ color: 0xa4523a, roughness: 0.85 });
    const stone = std({ color: 0x9d9384 });
    const white = std({ color: 0xf3eee2, roughness: 0.7 });
    const glass = std({ map: glassTex(), roughness: 0.25, metalness: 0.1 });
    const frameMat = std({ color: 0x2f5d50, roughness: 0.6 });
    const box = (x, y, z, w, h, d, mat, parent = G) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.receiveShadow = true; parent.add(m); return m; };
    /** one instanced mesh for many copies of the same part */
    const many = (geo, mat, list, color) => {
      const im = new T.InstancedMesh(geo, mat, list.length), d = new T.Object3D();
      list.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.rotation.set(p[6] || 0, p[3] || 0, 0); d.scale.setScalar(p[4] || 1); if (p[5]) d.scale.set(p[4] || 1, p[5], p[4] || 1); d.updateMatrix(); im.setMatrixAt(i, d.matrix); if (color) im.setColorAt(i, color(i)); });
      G.add(im); return im;
    };

    // --- sky: a warm late-afternoon gradient with a soft sun glow, unaffected by fog
    const skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: new T.Vector3(-0.5, 0.35, -0.8).normalize() } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 v; uniform vec3 sun;
        void main(){ float h = clamp(v.y, -0.1, 1.0);
          vec3 c = mix(vec3(1.0,0.86,0.66), vec3(0.42,0.66,0.92), smoothstep(0.0, 0.55, h));
          c = mix(c, vec3(0.98,0.93,0.82), smoothstep(0.02, -0.1, v.y));
          float s = max(dot(normalize(v), sun), 0.0); c += vec3(1.0,0.75,0.45) * (pow(s, 24.0) * 0.6 + pow(s, 4.0) * 0.12);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.disposables.push(skyMat);
    const sky = (this.sky = new T.Mesh(new T.SphereGeometry(70, 24, 16), skyMat)); sky.renderOrder = -1; G.add(sky);
    // soft clouds drifting slowly
    const cloudMat = new T.MeshBasicMaterial({ color: 0xfff6ea, transparent: true, opacity: 0.85, fog: false, depthWrite: false });
    this.disposables.push(cloudMat);
    this.clouds = many(new T.SphereGeometry(1, 10, 8), cloudMat, [
      [-9, 13, 4, 0, 1.6, 0.6], [-7.3, 13.3, 4, 0, 1.2, 0.55], [-5.9, 12.9, 4, 0, 1, 0.5],
      [5, 14.5, 3, 0, 1.9, 0.7], [7, 14.8, 3, 0, 1.4, 0.6], [8.6, 14.4, 3, 0, 1.1, 0.5],
      [16, 11, 10, 0, 1.4, 0.55], [17.4, 11.2, 10, 0, 1, 0.5]]);

    // outdoor light: a low warm sun from the left and an open-sky fill
    const sunL = new T.DirectionalLight(0xffdcb0, 1.6); sunL.position.set(-12, 14, 26); G.add(sunL);
    G.add(new T.HemisphereLight(0xcfe2ff, 0x7a6a40, 0.55));

    // --- ground: mown lawn, brick path with a kerb, and the old photo backdrop far behind the roof
    const lawn = new T.Mesh(new T.PlaneGeometry(56, 46), std({ map: grassTex() })); lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, GROUND - 0.05, 13); lawn.receiveShadow = true; G.add(lawn);
    const path = new T.Mesh(new T.PlaneGeometry(2.6, 20), std({ map: brickTex(), roughness: 0.9 })); path.rotation.x = -Math.PI / 2; path.position.set(0, GROUND - 0.005, 19); G.add(path);
    box(-1.36, GROUND - 0.01, 19, 0.12, 0.1, 20, stone); box(1.36, GROUND - 0.01, 19, 0.12, 0.1, 20, stone);
    box(0, GROUND - 0.02, 10.1, 4.6, 0.12, 1.4, stone); // front landing

    // --- the building: plastered walls, a stone plinth, red bands and a parapet
    box(-5, 0.9, 9, 8, 3.4, 0.35, cream); box(5, 0.9, 9, 8, 3.4, 0.35, cream);
    box(0, 4.1, 8.9, 18, 2.9, 0.4, cream);
    box(-5, -0.5, 9.2, 8.1, 0.55, 0.12, stone); box(5, -0.5, 9.2, 8.1, 0.55, 0.12, stone); // plinth
    box(0, 2.5, 9, 18.2, 0.32, 0.55, red); // floor band
    box(0, 5.6, 8.9, 18.6, 0.2, 0.75, red); // cornice
    box(0, 6.05, 8.9, 18.4, 0.12, 0.5, red); // parapet rail
    const bal = []; for (let x = -9; x <= 9.01; x += 0.36) bal.push([x, 5.85, 9.05]);
    many(new T.CylinderGeometry(0.05, 0.07, 0.42, 6), white, bal);
    // the entrance corridor into the classroom
    box(-1.25, 0.75, 6.5, 0.18, 3, 5, cream); box(1.25, 0.75, 6.5, 0.18, 3, 5, cream); box(0, 2.3, 6.5, 2.7, 0.15, 5, cream); box(0, -0.74, 6.5, 2.7, 0.06, 5, stone);
    box(0, 2.62, 8.9, 2.9, 0.3, 0.7, white); // porch slab over the door
    box(-1.32, 0.8, 9.3, 0.3, 3.1, 0.3, white); box(1.32, 0.8, 9.3, 0.3, 3.1, 0.3, white); // door pillars
    const board = new T.Mesh(new T.PlaneGeometry(4.3, 0.81), std({ map: boardTex(), roughness: 0.6 })); board.position.set(0, 3.2, 9.13); G.add(board);
    box(0, 3.2, 9.1, 4.46, 0.95, 0.05, std({ color: 0xd9b45a, metalness: 0.4, roughness: 0.5 }));

    // arcade of red pillars and arches on the ground floor
    const arches = [], piers = [];
    for (const x of [-8, -6, -4, -2, 2, 4, 6, 8]) { piers.push([x, 0.65, 9.25]); arches.push([x + 0.9 * Math.sign(x), 1.8, 9.26]); }
    many(new T.BoxGeometry(0.2, 2.8, 0.36), red, piers);
    many(new T.TorusGeometry(0.82, 0.09, 6, 20, Math.PI), red, arches);
    // windows: green frames with a cross mullion, reflective glass and a concrete sunshade above the upper ones
    const panes = [], frames = [], mullV = [], mullH = [], shades = [], sills = [];
    for (const x of [-8, -6, -4, -2, 2, 4, 6, 8]) {
      const cx = x + 0.9 * Math.sign(x);
      for (const [y, z] of [[0.6, 9.19], [4.05, 9.12]]) {
        panes.push([cx, y, z]); frames.push([cx, y, z - 0.01]); mullV.push([cx, y, z + 0.02]); mullH.push([cx, y + 0.1, z + 0.02]); sills.push([cx, y - 0.7, z + 0.06]);
      }
      shades.push([cx, 4.85, 9.35, 0, 1, 1, -0.25]);
    }
    many(new T.BoxGeometry(1.1, 1.25, 0.03), glass, panes);
    many(new T.BoxGeometry(1.26, 1.4, 0.04), frameMat, frames);
    many(new T.BoxGeometry(0.06, 1.25, 0.03), frameMat, mullV);
    many(new T.BoxGeometry(1.1, 0.06, 0.03), frameMat, mullH);
    many(new T.BoxGeometry(1.36, 0.08, 0.22), white, sills);
    many(new T.BoxGeometry(1.5, 0.06, 0.55), white, shades);
    box(0, 2.7, 0, 8.2, 0.12, 8.2, cream);

    // --- garden: hedges and marigold beds along the path, potted plants by the door
    const hedgeMat = std({ color: 0x3f6a2c }), leafMat = std({ color: 0xffffff }), potMat = std({ color: 0xb4573a, roughness: 0.8 });
    const hedges = [], flowers = [], beds = [];
    for (const s of [-1, 1]) {
      for (let z = 11.6; z < 21; z += 0.55) hedges.push([s * 1.75, GROUND + 0.18, z, z * 3, 0.3, 0.55]);
      beds.push([s * 2.55, GROUND + 0.03, 15.6]);
      const fr = rand(s > 0 ? 5 : 9); for (let i = 0; i < 140; i++) { const z = 11.4 + fr() * 8.5, x = s * (2.15 + fr() * 0.8); flowers.push([x, GROUND + 0.12 + (i % 3) * 0.025, z, i, 0.045 + (i % 4) * 0.008]); }
    }
    many(new T.SphereGeometry(1, 10, 8), hedgeMat, hedges);
    many(new T.BoxGeometry(1.0, 0.1, 8.8), std({ color: 0x5a3f2a }), beds);
    const marigold = [new T.Color(0xff8c1a), new T.Color(0xffc21a), new T.Color(0xe8442e), new T.Color(0xff6fa0)];
    many(new T.IcosahedronGeometry(1, 1), leafMat, flowers, (i) => marigold[(i * 7) % 4]);
    const pots = [[-2.1, GROUND + 0.2, 10.4], [2.1, GROUND + 0.2, 10.4], [-3.4, GROUND + 0.2, 10.2], [3.4, GROUND + 0.2, 10.2]];
    many(new T.CylinderGeometry(0.22, 0.16, 0.4, 10), potMat, pots);
    many(new T.SphereGeometry(0.32, 10, 8), hedgeMat, pots.map((p) => [p[0], p[1] + 0.4, p[2], 0, 1, 1.2]));

    // lamp posts and garden benches along the path
    const lampMat = std({ color: 0x2b2f33, roughness: 0.5 });
    const lampGlow = new T.MeshBasicMaterial({ color: 0xffe2a8 }); this.disposables.push(lampGlow);
    const lamps = [[-1.55, 0, 11.8], [1.55, 0, 11.8], [-1.55, 0, 16.5]];
    many(new T.CylinderGeometry(0.04, 0.06, 2.4, 8), lampMat, lamps.map((l) => [l[0], GROUND + 1.2, l[2]]));
    many(new T.SphereGeometry(0.14, 12, 10), lampGlow, lamps.map((l) => [l[0], GROUND + 2.5, l[2]]));
    for (const [x, z, ry] of [[-4.2, 13.5, 0.5], [4.6, 17.5, -0.5]]) {
      const b = new T.Group(); b.position.set(x, GROUND, z); b.rotation.y = ry; G.add(b);
      box(0, 0.42, 0, 1.4, 0.06, 0.42, std({ color: 0x8a5a36 }), b); box(0, 0.7, -0.2, 1.4, 0.3, 0.05, std({ color: 0x8a5a36 }), b);
      box(-0.6, 0.2, 0, 0.06, 0.42, 0.4, lampMat, b); box(0.6, 0.2, 0, 0.06, 0.42, 0.4, lampMat, b);
    }

    // flagpole with the tricolour on the lawn
    const pole = new T.Mesh(new T.CylinderGeometry(0.035, 0.05, 6.2, 8), std({ color: 0xdedede, metalness: 0.6, roughness: 0.3 })); pole.position.set(3.7, GROUND + 3.1, 12.6); G.add(pole);
    box(3.7, GROUND + 0.12, 12.6, 0.9, 0.24, 0.9, white);
    this.flagGeo = new T.PlaneGeometry(1.35, 0.9, 12, 6); this.flagGeo.translate(0.675, 0, 0);
    this.flagBase = this.flagGeo.attributes.position.array.slice();
    const flag = new T.Mesh(this.flagGeo, std({ map: flagTex(), side: T.DoubleSide, roughness: 0.8 })); flag.position.set(3.73, GROUND + 5.7, 12.6); flag.rotation.y = 0.35; G.add(flag);

    // --- trees: leafy neem-like canopies and two coconut palms
    this.trees = [];
    const bark = std({ color: 0x69513a, roughness: 1 }), leaf = std({ color: 0x8fb070, roughness: 1 });
    this.treeSpots = [[-6.5, 26, 1], [6.5, 27, 1.05], [-5, 22, 0.9], [6, 24, 1], [-8, 4, 1.5], [8.5, 3.5, 1.6], [-14, 6, 1.4], [14, 7, 1.3], [0, -6, 1.8]];
    const plantTree = ([x, z, s]) => {
      const trunk = new T.Mesh(new T.CylinderGeometry(0.12 * s, 0.2 * s, 3.5 * s, 8), bark); trunk.position.set(x, GROUND + 1.75 * s, z); G.add(trunk);
      const canopy = new T.Group(); canopy.position.set(x, GROUND + 3.8 * s, z); canopy.scale.setScalar(s); G.add(canopy); this.trees.push(canopy);
      const leaves = new T.InstancedMesh(new T.IcosahedronGeometry(0.28, 1), leaf, 220), dummy = new T.Object3D();
      for (let i = 0; i < 220; i++) { const a = i * 2.39996, r = 1.9 * Math.sqrt((i + 0.5) / 220); dummy.position.set(Math.cos(a) * r, Math.sin(i * 7.13) * 0.8 + Math.sqrt(Math.max(0, 4 - r * r)) * 0.5, Math.sin(a) * r); dummy.scale.set(1.5, 1, 1.3); dummy.rotation.set(i, i * 0.3, i * 0.7); dummy.updateMatrix(); leaves.setMatrixAt(i, dummy.matrix); leaves.setColorAt(i, new T.Color().setHSL(0.24 + (i % 5) * 0.012, 0.42, 0.24 + (i % 7) * 0.03)); }
      canopy.add(leaves);
    };
    this.treeSpots.forEach(plantTree);
    const frond = new T.BufferGeometry(); // a long drooping leaf: a curved, tapering strip
    { const pts = [], idx = []; for (let i = 0; i <= 8; i++) { const u = i / 8, w = 0.22 * Math.sin(Math.PI * Math.min(1, u * 1.2)) + 0.02, y = -u * u * 1.1; pts.push(-w, y, u * 2.2, w, y, u * 2.2); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      frond.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); frond.setIndex(idx); frond.computeVertexNormals(); }
    const palmLeaf = std({ color: 0x4f7a2a, side: T.DoubleSide });
    for (const [x, z] of [[-7.8, 19.8], [8, 20.5]]) {
      const palm = new T.Group(); palm.position.set(x, GROUND, z); G.add(palm);
      for (let i = 0; i < 7; i++) { const seg = new T.Mesh(new T.CylinderGeometry(0.13 - i * 0.008, 0.15 - i * 0.008, 0.85, 8), bark); seg.position.set(Math.sin(i * 0.35) * 0.25 * Math.sign(x), 0.42 + i * 0.8, 0); seg.rotation.z = -Math.sign(x) * 0.05; palm.add(seg); }
      const crown = new T.Group(); crown.position.set(Math.sin(2.4) * 0.25 * Math.sign(x), 5.7, 0); palm.add(crown); this.trees.push(crown);
      const fronds = new T.InstancedMesh(frond, palmLeaf, 11), d = new T.Object3D();
      for (let i = 0; i < 11; i++) { d.rotation.set(-0.2 + (i % 3) * 0.12, (i / 11) * Math.PI * 2, 0); d.updateMatrix(); fronds.setMatrixAt(i, d.matrix); }
      crown.add(fronds);
    }


    // ===== the wider campus =====
    // two classroom wings reach forward on either side, making a U around the courtyard
    const wingFace = [], wingFrames = [], wingShades = [];
    for (const sx of [-1, 1]) {
      const x0 = sx * 13.75; // wing centre; inner face at x = ±10.5
      box(x0, 1.7, 15, 6.5, 5, 12, cream); // two storeys
      box(x0, 4.3, 15, 6.9, 0.2, 12.4, red); // cornice
      box(x0, 4.7, 15, 6.7, 0.12, 12.2, red);
      box(x0, -0.5, 15, 6.6, 0.55, 12.1, stone);
      box(x0, 1.55, 15, 6.6, 0.26, 12.1, red); // floor band
      for (let z = 10.6; z < 20.5; z += 1.6) for (const y of [0.35, 2.7]) {
        wingFace.push([sx * 10.47, y, z, sx * Math.PI / 2]); wingFrames.push([sx * 10.48, y, z, sx * Math.PI / 2]);
        if (y > 2) wingShades.push([sx * 10.3, 3.45, z, sx * Math.PI / 2, 1, 1, -0.25]);
      }
      // front gable end with the wing's name
      box(x0, 1.7, 21.05, 6.5, 5, 0.12, cream);
      const sign = new T.Mesh(new T.PlaneGeometry(3.2, 0.5), std({ map: canvas(512, 80, (g, w, h) => { g.fillStyle = '#5c1a24'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9b45a'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#f3dfa2'; g.font = 'italic 600 40px "Didot", Georgia, serif'; g.textAlign = 'center'; g.fillText(sx < 0 ? 'Raman Science Wing' : 'Tagore Library & Arts', w / 2, 56); }), roughness: 0.6 }));
      sign.position.set(x0, 3.6, 21.12); G.add(sign);
      for (const dx of [-1.8, 1.8]) for (const y of [0.35, 2.55]) { wingFace.push([x0 + dx, y, 21.13, 0]); wingFrames.push([x0 + dx, y, 21.12, 0]); }
    }
    many(new T.BoxGeometry(1.1, 1.2, 0.03), glass, wingFace);
    many(new T.BoxGeometry(1.26, 1.36, 0.03), frameMat, wingFrames);
    many(new T.BoxGeometry(1.5, 0.06, 0.55), white, wingShades);
    // a water tank on the main roof, as on most Indian schools
    const tank = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 1.1, 16), std({ color: 0x2f2f33, roughness: 0.6 })); tank.position.set(6.5, 6.75, 7.8); G.add(tank);
    box(6.5, 6.15, 7.8, 1.7, 0.12, 1.7, stone);

    // the boundary wall, with a grand gate on the front road
    const wallMat = std({ color: 0xffffff, map: plasterTex('#e2c9a0') });
    const W = 26, FRONT = 34;
    box(-(W + 3.2) / 2 - 0.2, 0.2, FRONT, W - 3.2, 1.9, 0.35, wallMat).position.x = -(3.2 + (W - 3.2) / 2);
    box(0, 0.2, FRONT, W - 3.2, 1.9, 0.35, wallMat).position.x = 3.2 + (W - 3.2) / 2;
    box(-W, 0.2, 13, 0.35, 1.9, 42, wallMat); box(W, 0.2, 13, 0.35, 1.9, 42, wallMat);
    box(0, 0.2, -8, 2 * W, 1.9, 0.35, wallMat);
    const coping = []; for (let x = -W; x <= W; x += 2.6) if (Math.abs(x) > 3.4) coping.push([x, 1.3, FRONT]);
    for (let z = -8; z <= FRONT; z += 2.6) coping.push([-W, 1.3, z], [W, 1.3, z]);
    many(new T.BoxGeometry(0.5, 0.35, 0.5), red, coping);
    for (const sx of [-1, 1]) { box(sx * 2.9, 1.4, FRONT, 0.9, 4.3, 0.9, red); box(sx * 2.9, 3.65, FRONT, 1.15, 0.25, 1.15, white); }
    const gateArch = new T.Mesh(new T.TorusGeometry(2.9, 0.16, 8, 32, Math.PI), red); gateArch.position.set(0, 3.5, FRONT); G.add(gateArch);
    const gateSign = new T.Mesh(new T.PlaneGeometry(4.2, 0.75), std({ map: boardTex(true), roughness: 0.6 })); gateSign.position.set(0, 4.4, FRONT + 0.2); G.add(gateSign);
    // open iron gates swung inward
    for (const sx of [-1, 1]) {
      const gate = new T.Group(); gate.position.set(sx * 2.45, GROUND, FRONT - 0.1); gate.rotation.y = sx * 1.25; G.add(gate);
      for (let i = 0; i < 11; i++) box(-sx * (0.12 + i * 0.2), 1.05, 0, 0.04, 2.1, 0.04, lampMat, gate);
      box(-sx * 1.12, 2.05, 0, 2.2, 0.08, 0.06, lampMat, gate); box(-sx * 1.12, 0.15, 0, 2.2, 0.08, 0.06, lampMat, gate);
    }
    // the drive from the gate to the courtyard
    const drive = new T.Mesh(new T.PlaneGeometry(3.4, 14), std({ map: brickTex(), roughness: 0.9 })); drive.rotation.x = -Math.PI / 2; drive.position.set(0, GROUND - 0.004, 27.5); G.add(drive);
    // the road and footpath outside the gate
    const road = new T.Mesh(new T.PlaneGeometry(80, 7), std({ color: 0x4a4a4e, roughness: 1 })); road.rotation.x = -Math.PI / 2; road.position.set(0, GROUND - 0.03, FRONT + 5); G.add(road);
    box(0, GROUND, FRONT + 1.2, 80, 0.12, 1.6, stone);
    const dashes = []; for (let x = -38; x < 40; x += 3) dashes.push([x, GROUND - 0.02, FRONT + 5]);
    many(new T.BoxGeometry(1.4, 0.01, 0.12), white, dashes);

    // basketball court on the right lawn
    const court = new T.Mesh(new T.PlaneGeometry(7, 11), std({ map: canvas(256, 400, (g, w, h) => {
      g.fillStyle = '#b5553f'; g.fillRect(0, 0, w, h); g.fillStyle = '#3d7d5c'; g.fillRect(14, 14, w - 28, h - 28);
      g.strokeStyle = '#f4efe4'; g.lineWidth = 4; g.strokeRect(14, 14, w - 28, h - 28); g.beginPath(); g.moveTo(14, h / 2); g.lineTo(w - 14, h / 2); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 34, 0, Math.PI * 2); g.stroke();
      for (const y of [14, h - 14]) { g.strokeRect(w / 2 - 38, y === 14 ? 14 : h - 14 - 90, 76, 90); g.beginPath(); g.arc(w / 2, y, 100, y === 14 ? 0 : Math.PI, y === 14 ? Math.PI : Math.PI * 2); g.stroke(); }
    }), roughness: 0.9 }));
    court.rotation.x = -Math.PI / 2; court.position.set(16, GROUND - 0.01, 27); G.add(court);
    for (const z of [21.8, 32.2]) {
      const sz = z < 27 ? 1 : -1;
      box(16, GROUND + 1.5, z - sz * 0.3, 0.1, 3, 0.1, lampMat);
      box(16, GROUND + 2.9, z, 1.2, 0.75, 0.05, white);
      const hoop = new T.Mesh(new T.TorusGeometry(0.22, 0.02, 6, 16), std({ color: 0xe0562b })); hoop.rotation.x = Math.PI / 2; hoop.position.set(16, GROUND + 2.65, z + sz * 0.3); G.add(hoop);
    }
    // playground on the left lawn: sandpit, swings and a slide
    const sand = new T.Mesh(new T.CircleGeometry(4, 24), std({ color: 0xd8c08a })); sand.rotation.x = -Math.PI / 2; sand.position.set(-16, GROUND - 0.01, 27); G.add(sand);
    const metal = std({ color: 0x2c6fb5, metalness: 0.3, roughness: 0.5 }), yellow = std({ color: 0xf2c230, roughness: 0.6 });
    for (const sx of [-1, 1]) { const leg = box(-16 + sx * 1.6, GROUND + 1.1, 25.5, 0.08, 2.4, 0.08, metal); leg.rotation.z = sx * 0.15; }
    box(-16, GROUND + 2.25, 25.5, 3.6, 0.1, 0.1, metal);
    this.swings = [];
    for (const x of [-16.7, -15.3]) {
      const sw = new T.Group(); sw.position.set(x, GROUND + 2.2, 25.5); G.add(sw); this.swings.push(sw);
      box(-0.22, -0.8, 0, 0.02, 1.6, 0.02, lampMat, sw); box(0.22, -0.8, 0, 0.02, 1.6, 0.02, lampMat, sw); box(0, -1.6, 0, 0.55, 0.05, 0.22, yellow, sw);
    }
    box(-14.6, GROUND + 0.9, 28.8, 0.9, 1.8, 0.9, metal); // slide tower
    const slide = box(-14.6, GROUND + 0.8, 30.4, 0.6, 0.06, 2.6, yellow); slide.rotation.x = 0.6;
    // a bicycle stand under a shade by the left wing
    box(-8.2, GROUND + 1.25, 22, 4, 0.08, 1.6, std({ color: 0x4a7a8c, roughness: 0.5 }));
    for (const x of [-10, -6.4]) box(x, GROUND + 0.6, 22, 0.08, 1.25, 0.08, lampMat);
    const wheels = [], frames2 = [];
    for (let i = 0; i < 5; i++) { const x = -9.6 + i * 0.75; wheels.push([x, GROUND + 0.32, 21.6, Math.PI / 2], [x, GROUND + 0.32, 22.5, Math.PI / 2]); frames2.push([x, GROUND + 0.5, 22.05]); }
    many(new T.TorusGeometry(0.3, 0.025, 6, 18), lampMat, wheels);
    many(new T.BoxGeometry(0.04, 0.05, 0.9), std({ color: 0xc0392b, roughness: 0.5 }), frames2, (i) => new T.Color([0xc0392b, 0x2e86de, 0x27ae60, 0x8e44ad, 0xf39c12][i]));
    // rows of trees along the boundary wall
    const rowTrees = [];
    for (let z = -4; z <= 30; z += 5) rowTrees.push([-W + 1.8, z, 1 + ((z * 7) % 3) * 0.1], [W - 1.8, z + 2, 1.05 + ((z * 5) % 3) * 0.1]);
    for (let x = -22; x <= 22; x += 6) if (Math.abs(x) > 6) rowTrees.push([x, FRONT - 2, 0.9 + ((x * 3) % 3) * 0.1]);
    rowTrees.forEach(plantTree);

    // a few birds wheeling slowly over the roof
    const birdGeo = new T.BufferGeometry(); birdGeo.setAttribute('position', new T.Float32BufferAttribute([-0.25, 0.06, 0, 0, 0, 0.05, 0, 0, -0.05, 0.25, 0.06, 0, 0, 0, -0.05, 0, 0, 0.05], 3)); birdGeo.computeVertexNormals();
    const birdMat = new T.MeshBasicMaterial({ color: 0x2c2a2a, side: T.DoubleSide, fog: false }); this.disposables.push(birdMat);
    this.birds = new T.InstancedMesh(birdGeo, birdMat, 6); G.add(this.birds);

    const points = [[3.2, 6.2, 48], [1.6, 3.6, 39], [0.6, 2.4, 33], [0.4, 2.1, 27], [0, 1.6, 18], [0, 1.3, 11], [0, 1.05, 8], [0, 1.05, 5], [0.7, 1.05, 3.6], [0.8, 1, 2.5], [0.85, 0.95, 1.6]];
    this.path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))); this.mode = 'home';
    this._d = new T.Object3D();
  }

  enter(done, motion = true) { this.mode = 'journey'; this.elapsed = motion ? 0 : 10; this.done = done; }
  skip() { this.elapsed = 10; }

  update(dt, rig, time, motion) {
    this.group.visible = true;
    if (motion) {
      for (const [i, t] of this.trees.entries()) t.rotation.z = Math.sin(time * 0.5 + i) * 0.012;
      // the flag ripples from the pole outward
      const p = this.flagGeo.attributes.position, b = this.flagBase;
      for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.array[i * 3 + 2] = Math.sin(x * 5 - time * 4.5) * 0.08 * x + Math.sin(b[i * 3 + 1] * 3 + time * 2) * 0.02 * x; }
      p.needsUpdate = true;
      const d = this._d;
      for (let i = 0; i < 6; i++) {
        const a = time * 0.18 + i * 0.6, r = 9 + (i % 3) * 1.5;
        d.position.set(Math.cos(a) * r, 9.5 + Math.sin(time * 0.7 + i) * 0.6 + (i % 2) * 0.8, 4 + Math.sin(a) * r * 0.6);
        d.rotation.set(0, -a, 0); const flap = 1 + Math.sin(time * 9 + i * 1.3) * 0.35; d.scale.set(1.6, flap * 1.6, 1.6);
        d.updateMatrix(); this.birds.setMatrixAt(i, d.matrix);
      }
      this.birds.instanceMatrix.needsUpdate = true;
      this.clouds.position.x = Math.sin(time * 0.02) * 3;
    }
    if (this.mode === 'home') { rig.pos.set(3.2 + (motion ? Math.sin(time * 0.12) * 0.3 : 0), 6.2, 48); rig.target.set(0, 1.6, 15); }
    else if (this.mode === 'journey') {
      this.elapsed += dt; const t = Math.min(1, this.elapsed / 10), u = t * t * (3 - 2 * t);
      rig.pos.copy(this.path.getPoint(u)); rig.target.copy(this.path.getPoint(Math.min(1, u + 0.045))); if (t > 0.97) rig.target.lerp(new T.Vector3(0, 0.6, 0), (t - 0.97) / 0.03);
      if (t === 1) { this.mode = 'characters'; const done = this.done; this.done = null; done?.(); }
    } else if (this.mode === 'characters') { rig.pos.lerp(new T.Vector3(0.85 + ((this.character ?? 1) - 1) * 0.055, 0.95, 1.6), 1 - Math.exp(-dt * 4)); rig.target.lerp(new T.Vector3(0, 0.5, 0), 1 - Math.exp(-dt * 4)); }
    else { rig.pos.lerp(new T.Vector3(0.1, 0.32, 0.36), 1 - Math.exp(-dt * 2)); rig.target.lerp(new T.Vector3(0, 0, 0.12), 1 - Math.exp(-dt * 2)); }
    this.sky.position.copy(rig.pos); // the sky stays centred on the camera, inside its far plane
  }
}
