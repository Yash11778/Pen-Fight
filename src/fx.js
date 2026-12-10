// Classroom dressing and visual effects: light shafts, dust, clock, fan, chalkboard, props,
// hit sparks, motion trails, aim path and the winner's spotlight.
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft round sprite used for sparks, dust and trail points. */
function dotTex() {
  return canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
}

export class Classroom {
  constructor(scene, fy, low) {
    this.scene = scene; this.fy = fy; this.low = low;
    this.dot = dotTex();
    this.buildShafts();
    this.buildDust();
    this.buildClock();
    this.buildFan();
    this.buildPosters();
    this.buildChalk();
    this.buildBenchProps();
  }

  /** Warm light beams slanting in from the windows on the -x wall. */
  buildShafts() {
    const tex = canvasTex(64, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,230,180,0.0)'); gr.addColorStop(0.15, 'rgba(255,230,180,0.55)');
      gr.addColorStop(1, 'rgba(255,230,180,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const side = g.createLinearGradient(0, 0, w, 0);
      side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.25, 'rgba(0,0,0,0)'); side.addColorStop(0.75, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, w, h);
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.shafts = [];
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 3.4), mat);
      m.position.set(-2.55, this.fy + 1.0, -2 + i * 2 + (k - 0.5) * 0.3);
      m.rotation.set(0, Math.PI / 2 + (k - 0.5) * 0.5, -0.72); // slanting down towards the room
      this.scene.add(m); this.shafts.push(m);
    }
  }

  /** Dust motes drifting through the sunlight. */
  buildDust() {
    const n = this.low ? 120 : 320, pos = new Float32Array(n * 3);
    this.dustSeed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([rnd(-3.6, 0.4), this.fy + rnd(0.2, 2.4), rnd(-2.8, 2.8)], i * 3);
      this.dustSeed[i] = Math.random() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({
      map: this.dot, size: 0.012, color: 0xffe7b8, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.scene.add(this.dust);
  }

  buildClock() {
    const fy = this.fy, g = new THREE.Group();
    const face = canvasTex(256, 256, (c) => {
      c.fillStyle = '#fbf7ee'; c.beginPath(); c.arc(128, 128, 120, 0, 7); c.fill();
      c.lineWidth = 12; c.strokeStyle = '#2b2b2b'; c.stroke();
      c.fillStyle = '#2b2b2b'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; c.fillText(i, 128 + Math.sin(a) * 88, 128 - Math.cos(a) * 88); }
    });
    g.add(new THREE.Mesh(new THREE.CircleGeometry(0.22, 40), new THREE.MeshStandardMaterial({ map: face, roughness: 0.6 })));
    const hand = (len, w, color) => {
      const geo = new THREE.PlaneGeometry(w, len); geo.translate(0, len / 2 - 0.02, 0.004);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color })); g.add(m); return m;
    };
    this.hands = { h: hand(0.1, 0.018, 0x222222), m: hand(0.16, 0.012, 0x222222), s: hand(0.18, 0.004, 0xc0392b) };
    g.position.set(1.7, fy + 2.35, -3.97);
    this.scene.add(g);
  }

  buildFan() {
    const fy = this.fy, metal = new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.5, metalness: 0.3 });
    const fan = (this.fan = new THREE.Group());
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5), metal); rod.position.y = 0.3; fan.add(rod);
    fan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.08, 16), metal));
    this.blades = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.008, 0.11), metal);
      b.position.x = 0.36; const p = new THREE.Group(); p.rotation.y = (i / 3) * Math.PI * 2; p.add(b); this.blades.add(p);
    }
    fan.add(this.blades);
    fan.position.set(0, fy + 2.85, 0);
    this.scene.add(fan);
  }

  buildPosters() {
    const fy = this.fy;
    const posters = [
      ['#3f6fb5', 'MATHS', 'a² + b² = c²'], ['#4caf7a', 'SCIENCE', 'H₂O  •  CO₂'], ['#d9534f', 'READ!', 'Books = ✈'],
      ['#f0c24b', 'SILENCE', 'please :)'],
    ];
    posters.forEach(([bg, t, sub], i) => {
      const tex = canvasTex(256, 340, (c) => {
        c.fillStyle = bg; c.fillRect(0, 0, 256, 340);
        c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(14, 14, 228, 312);
        c.fillStyle = bg; c.font = 'bold 44px sans-serif'; c.textAlign = 'center'; c.fillText(t, 128, 120);
        c.fillStyle = '#333'; c.font = '28px sans-serif'; c.fillText(sub, 128, 210);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.66), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
      const wall = i < 2 ? 3.97 : -3.97;
      m.position.set(i < 2 ? -1.6 + i * 1.2 : 1.2 - (i - 2) * 2.4, fy + 1.75, wall);
      if (i < 2) m.rotation.y = Math.PI; // facing into the room from the +z wall
      m.rotation.z = rnd(-0.04, 0.04);
      this.scene.add(m);
    });
  }

  /** Blackboard text: the players' names and a running tally, redrawn when it changes. */
  buildChalk() {
    const c = (this.chalkCanvas = document.createElement('canvas'));
    c.width = 1024; c.height = 432;
    this.chalkTex = new THREE.CanvasTexture(c);
    this.chalkTex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.1), new THREE.MeshStandardMaterial({ map: this.chalkTex, roughness: 0.95 }));
    m.position.set(0, this.fy + 1.55, -3.975);
    this.scene.add(m);
    this.setChalk(['Player 1', 'Player 2'], [0, 0]);
  }

  setChalk(names, wins, records = null) {
    const key = names.join('|') + wins.join('|') + JSON.stringify(records);
    if (key === this.chalkKey) return;
    this.chalkKey = key;
    const g = this.chalkCanvas.getContext('2d'), W = 1024, H = 432;
    g.fillStyle = '#23382c'; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.08; g.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) g.fillRect(rnd(0, W), rnd(0, H), rnd(40, 200), rnd(2, 10)); // old smudges
    g.globalAlpha = 0.9; g.fillStyle = '#f4f1e8'; g.textAlign = 'center';
    g.font = 'bold 74px "Comic Sans MS", "Chalkboard SE", cursive';
    g.fillText('PEN FIGHT', W / 2, 92);
    g.font = '54px "Comic Sans MS", "Chalkboard SE", cursive';
    const tally = (n) => (n ? '|'.repeat(Math.min(n, 10)) + (n > 10 ? '+' : '') : '-');
    g.fillStyle = '#ff9e9e'; g.fillText(names[0].slice(0, 12), W * 0.27, 210);
    g.fillStyle = '#9ec8ff'; g.fillText(names[1].slice(0, 12), W * 0.73, 210);
    g.fillStyle = '#f4f1e8'; g.fillText('vs', W / 2, 210);
    if (records) { // saved history from both profiles
      g.font = '34px "Comic Sans MS", "Chalkboard SE", cursive'; g.fillStyle = '#e8e2a8';
      records.forEach((r, i) => g.fillText(`${r.wins} W · ${r.losses} L`, W * (i ? 0.73 : 0.27), 262));
      g.fillStyle = '#f4f1e8';
    }
    g.font = '64px "Comic Sans MS", "Chalkboard SE", cursive';
    const ty = records ? 335 : 310;
    g.fillText(tally(wins[0]), W * 0.27, ty); g.fillText(tally(wins[1]), W * 0.73, ty);
    g.font = '30px "Comic Sans MS", cursive'; g.globalAlpha = 0.6;
    g.fillText('no flicking pens in class!!  — Mr. K', W / 2, 395);
    g.globalAlpha = 1;
    this.chalkTex.needsUpdate = true;
  }

  buildBags() {
    const colors = [0x3f6fb5, 0xd9534f, 0x4caf7a, 0x8a5fbf, 0xf28c38, 0x2f3b4c];
    const spots = [[-1.8, -1.25], [1.8, -1.25], [-1.8, 0.35], [1.8, 0.4], [-1.8, 1.95], [1.8, 2.0]];
    spots.forEach(([x, z], i) => {
      const mat = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.85 });
      const bag = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.14), mat); body.position.y = 0.18; bag.add(body);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.05), mat); pocket.position.set(0, 0.12, 0.09); bag.add(pocket);
      bag.position.set(x + rnd(-0.2, 0.2), this.fy, z); bag.rotation.set(0, rnd(-0.6, 0.6), rnd(-0.12, 0.12));
      bag.traverse((o) => { o.castShadow = !this.low; });
      this.scene.add(bag);
    });
  }

  /** Little things left on the bench, out of the line of play near the long edges. */
  buildBenchProps() {
    const s = this.scene;
    const eraser = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.022), new THREE.MeshStandardMaterial({ color: 0xff8fa8, roughness: 0.9 }));
    eraser.position.set(0.22, 0.006, 0.05); eraser.rotation.y = 0.5; eraser.castShadow = true; s.add(eraser);
    const ruler = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.002, 0.028), new THREE.MeshPhysicalMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.55, roughness: 0.2 }));
    ruler.position.set(-0.235, 0.001, -0.05); ruler.rotation.y = Math.PI / 2 + 0.05; ruler.castShadow = true; s.add(ruler);
    const shavMat = new THREE.MeshStandardMaterial({ color: 0xd9a066, roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) {
      const sh = new THREE.Mesh(new THREE.RingGeometry(0.002, 0.007, 10, 1, 0, rnd(2, 4)), shavMat);
      sh.rotation.set(-Math.PI / 2 + rnd(-0.3, 0.3), 0, rnd(0, 6)); sh.position.set(0.2 + rnd(-0.03, 0.03), 0.0015, -0.2 + rnd(-0.03, 0.03));
      s.add(sh);
    }
    const sharpener = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.014, 0.014), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.7, roughness: 0.35 }));
    sharpener.position.set(0.215, 0.007, -0.17); sharpener.castShadow = true; s.add(sharpener);
  }

  update(dt, t) {
    const d = new Date();
    const sec = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
    this.hands.s.rotation.z = -(sec / 60) * Math.PI * 2;
    this.hands.m.rotation.z = -(min / 60) * Math.PI * 2;
    this.hands.h.rotation.z = -(hr / 12) * Math.PI * 2;
    this.blades.rotation.y += dt * 7;
    const p = this.dust.geometry.attributes.position, a = p.array;
    for (let i = 0; i < this.dustSeed.length; i++) {
      const s = this.dustSeed[i];
      a[i * 3] += Math.sin(t * 0.3 + s) * dt * 0.02;
      a[i * 3 + 1] += (Math.sin(t * 0.21 + s * 2) * 0.012 - 0.004) * dt;
      a[i * 3 + 2] += Math.cos(t * 0.25 + s) * dt * 0.02;
      if (a[i * 3 + 1] < this.fy + 0.1) a[i * 3 + 1] = this.fy + 2.4;
    }
    p.needsUpdate = true;
    for (const [i, m] of this.shafts.entries()) m.material.opacity = 0.26 + Math.sin(t * 0.4 + i) * 0.04;
  }
}

/** Short-lived particles: sparks and dust puffs where pens collide, confetti-like bits on a knock-off. */
export class Sparks {
  constructor(scene, low) {
    this.max = low ? 160 : 400;
    this.n = 0;
    this.pos = new Float32Array(this.max * 3);
    this.col = new Float32Array(this.max * 4);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.ttl = new Float32Array(this.max);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      map: dotTex(), size: 0.012, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.cursor = 0;
  }

  emit(x, y, z, count, speed, color, ttl = 0.5, up = 0.6) {
    const c = new THREE.Color(color);
    for (let k = 0; k < count; k++) {
      const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
      this.pos.set([x, y + 0.004, z], i * 3);
      const a = Math.random() * Math.PI * 2, s = speed * rnd(0.3, 1);
      this.vel.set([Math.cos(a) * s, rnd(0.2, 1) * s * up, Math.sin(a) * s], i * 3);
      this.col.set([c.r, c.g, c.b, 1], i * 4);
      this.life[i] = this.ttl[i] = ttl * rnd(0.6, 1.2);
    }
  }

  hit(x, y, z, strength) {
    this.emit(x, y, z, Math.round(8 + strength * 22), 0.25 + strength * 0.6, 0xfff2b0, 0.35);
    this.emit(x, y, z, Math.round(4 + strength * 8), 0.08 + strength * 0.12, 0xb89a74, 0.8, 0.3); // wood dust
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 2.2 * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      if (this.pos[i * 3 + 1] < 0.001 && Math.abs(this.pos[i * 3]) < 0.3) { this.pos[i * 3 + 1] = 0.001; this.vel[i * 3 + 1] *= -0.3; }
      this.col[i * 4 + 3] = Math.max(0, this.life[i] / this.ttl[i]);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

/** Fading streak of points behind a fast pen. */
export class Trail {
  constructor(scene, color) {
    this.N = 28;
    this.pos = new Float32Array(this.N * 3);
    this.col = new Float32Array(this.N * 4);
    this.c = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ map: (Trail.dot ||= dotTex()), size: 0.016, vertexColors: true, transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.last = null;
  }

  update(p, dt) {
    const speed = this.last ? p.distanceTo(this.last) / Math.max(dt, 1e-3) : 0;
    this.last = (this.last || new THREE.Vector3()).copy(p);
    this.pos.copyWithin(3, 0, (this.N - 1) * 3);
    this.col.copyWithin(4, 0, (this.N - 1) * 4);
    this.pos.set([p.x, p.y, p.z], 0);
    const a = Math.min(1, Math.max(0, (speed - 0.15) / 0.8)) * 0.55;
    this.col.set([this.c.r, this.c.g, this.c.b, a], 0);
    for (let i = 1; i < this.N; i++) this.col[i * 4 + 3] *= 0.93;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }

  dispose(scene) { scene.remove(this.points); this.points.geometry.dispose(); this.points.material.dispose(); } // the dot texture is shared
}

/** Dotted guess of where the flick will slide to, painted on the bench. */
export class AimPath {
  constructor(scene) {
    this.N = 14;
    this.dots = [];
    const geo = new THREE.CircleGeometry(0.0028, 12);
    for (let i = 0; i < this.N; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 4;
      scene.add(m); this.dots.push(m);
    }
  }

  show(from, dir, dist, color, t) {
    const n = Math.max(2, Math.min(this.N, Math.round(dist / 0.025)));
    for (let i = 0; i < this.N; i++) {
      const d = this.dots[i];
      if (i >= n) { d.visible = false; continue; }
      const f = (i + 1 + ((t * 2) % 1)) / n; // dots march outward
      d.visible = f <= 1;
      d.position.set(from.x + dir.x * dist * f, 0.0011, from.z + dir.z * dist * f);
      d.material.color.copy(color);
      d.material.opacity = 0.85 * (1 - f * 0.75);
      d.scale.setScalar(1 - f * 0.4);
    }
  }

  hide() { for (const d of this.dots) d.visible = false; }
}

/** Spotlight cone + light for the winner's victory spin. */
export class Spotlight {
  constructor(scene) {
    const tex = canvasTex(64, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,248,220,0)'); gr.addColorStop(1, 'rgba(255,248,220,0.7)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    this.cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.4, 32, 1, true), new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    this.cone.geometry.translate(0, -0.7, 0);
    this.cone.geometry.rotateX(Math.PI); // wide end down
    this.cone.geometry.translate(0, 1.4, 0);
    this.light = new THREE.SpotLight(0xfff3d0, 0, 3, 0.22, 0.6, 1.5);
    this.light.position.set(0, 1.4, 0);
    scene.add(this.cone, this.light, this.light.target);
    this.on = 0;
  }

  update(dt, target, active) {
    this.on += ((active ? 1 : 0) - this.on) * Math.min(1, dt * 3);
    this.cone.material.opacity = this.on * 0.5;
    this.light.intensity = this.on * 6;
    this.cone.visible = this.on > 0.01;
    if (target) {
      this.cone.position.set(target.x, 0, target.z);
      this.light.position.set(target.x, 1.4, target.z);
      this.light.target.position.copy(target);
    }
  }
}
