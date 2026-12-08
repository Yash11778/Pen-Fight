// Classmates standing around the bench. They watch the pens, cheer, gasp, film big moments,
// and at the end the winner's side celebrates while the loser's side groans and then claps along.
import * as THREE from 'three';

const SHIRTS = [0xe8eef7, 0x3f6fb5, 0xd9534f, 0xf0c24b, 0x4caf7a, 0x8a5fbf, 0xf28c38, 0x2f3b4c];
const SKINS = [0xf1c9a5, 0xd9a47c, 0xb57a4e, 0x8d5a36, 0xe8b894];
const HAIR = [0x2a1a0c, 0x3b2414, 0x111111, 0x6b4423];

// crowding round each end of the bench, beside and behind the seats, so the far crowd is always in view
const SPOTS = [
  [-0.62, -0.78], [0.64, -0.72], [-0.38, -1.32], [0.05, -1.42], [0.45, -1.3], [-0.85, -1.1], [0.88, -1.05],
  [-0.62, 0.78], [0.64, 0.72], [-0.38, 1.32], [0.05, 1.42], [0.45, 1.3], [-0.85, 1.1], [0.88, 1.05],
];

function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,0.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Audience {
  constructor(scene, floorY, lowPower = false) {
    this.kids = [];
    this.excite = 0;
    this.mood = 'watch'; // watch | gasp | end
    this.winnerSide = 0; // +1 = player 1's end (+z), -1 = player 2's end
    this.focus = new THREE.Vector3();
    const g = {
      legs: new THREE.BoxGeometry(0.16, 0.62, 0.1),
      body: new THREE.CylinderGeometry(0.1, 0.12, 0.46, 8),
      head: new THREE.SphereGeometry(0.085, 12, 10),
      hair: new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      arm: new THREE.CylinderGeometry(0.028, 0.028, 0.4, 6),
      phone: new THREE.BoxGeometry(0.05, 0.09, 0.008),
      flash: new THREE.CircleGeometry(0.05, 12),
      blob: new THREE.PlaneGeometry(0.5, 0.5),
    };
    g.arm.translate(0, -0.2, 0); // pivot at the shoulder
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    const pants = mat(0x2c3446), phoneMat = mat(0x1a1a1a);
    const shadowMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false });
    const spots = lowPower ? SPOTS.filter((_, i) => i % 2 === 0) : SPOTS;
    spots.forEach(([x, z], i) => {
      const kid = new THREE.Group();
      kid.scale.setScalar(0.9 + ((i * 37) % 10) / 50); // slightly different heights
      const shirt = mat(SHIRTS[i % SHIRTS.length]), skin = mat(SKINS[(i * 3) % SKINS.length]);
      const legs = new THREE.Mesh(g.legs, pants); legs.position.y = 0.31;
      const body = new THREE.Mesh(g.body, shirt); body.position.y = 0.85;
      const neck = new THREE.Group(); neck.position.y = 1.1;
      const head = new THREE.Mesh(g.head, skin); head.position.y = 0.07;
      const hair = new THREE.Mesh(g.hair, mat(HAIR[i % HAIR.length])); hair.position.y = 0.09;
      neck.add(head, hair);
      const arms = [-1, 1].map((side) => {
        const a = new THREE.Mesh(g.arm, shirt);
        a.position.set(side * 0.13, 1.04, 0);
        kid.add(a);
        return a;
      });
      // every third kid films the match on a phone held in the right hand
      let phone = null, flash = null;
      if (i % 3 === 1) {
        phone = new THREE.Mesh(g.phone, phoneMat); phone.position.set(0, -0.42, 0.03); arms[1].add(phone);
        flash = new THREE.Mesh(g.flash, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        flash.position.set(0, 0.02, 0.006); phone.add(flash);
      }
      for (const m of [legs, body, head, hair, ...arms]) m.castShadow = !lowPower;
      kid.add(legs, body, neck);
      kid.position.set(x, floorY, z);
      kid.lookAt(0, floorY, z * 0.3); // face the bench
      scene.add(kid);
      const shadow = new THREE.Mesh(g.blob, shadowMat);
      shadow.rotation.x = -Math.PI / 2; shadow.position.set(x + 0.06, floorY + 0.002, z + 0.03);
      scene.add(shadow);
      this.kids.push({ kid, arms, neck, phone, flash, base: floorY, side: Math.sign(z), phase: i * 1.7, fan: 0.6 + ((i * 13) % 7) / 10, flashT: 0 });
    });
  }

  /** level 0..1: a near miss gets a murmur, a pen hitting the floor gets the whole room. */
  cheer(level) { this.excite = Math.min(1.4, Math.max(this.excite, level)); if (level > 0.8) this.flashes(); }
  gasp() { if (this.mood !== 'end') { this.mood = 'gasp'; this.gaspT = 1.6; } }
  /** winnerSide: +1 when player 1 (at +z) won, -1 for player 2. */
  celebrate(winnerSide) { this.mood = 'end'; this.winnerSide = winnerSide; this.endT = 0; this.excite = 1.4; this.flashes(); }
  reset() { this.mood = 'watch'; this.excite = 0; }
  flashes() { for (const k of this.kids) if (k.flash && Math.random() < 0.8) k.flashT = 0.15 + Math.random() * 0.5; }
  watch(p) { this.focus.copy(p); }

  /** returns true on the beat of a rhythmic clap, so the game can play the sound */
  update(dt, t, cam) {
    this.excite = Math.max(0, this.excite - dt * (this.mood === 'end' ? 0.08 : 0.35));
    if (this.mood === 'gasp' && (this.gaspT -= dt) <= 0) this.mood = 'watch';
    let beat = false;
    if (this.mood === 'end') {
      const prev = this.endT; this.endT += dt;
      const b0 = Math.floor((prev - 1.2) / 0.5), b1 = Math.floor((this.endT - 1.2) / 0.5);
      beat = this.endT > 1.2 && this.endT < 7 && b1 !== b0;
    }
    const tmp = this._tmp || (this._tmp = new THREE.Vector3());
    for (const k of this.kids) {
      // never let a classmate stand in front of the lens
      if (cam) k.kid.visible = Math.hypot(cam.x - k.kid.position.x, cam.z - k.kid.position.z) > 0.5 || cam.y > k.base + 1.5;
      const e = Math.min(1, this.excite * k.fan);
      const losing = this.mood === 'end' && k.side !== this.winnerSide;
      this.updateFlash(k, dt);
      if (this.mood === 'end' && losing && this.endT < 1.2) { // groan: arms flop, head drops
        k.arms[0].rotation.set(0, 0, -0.05); k.arms[1].rotation.set(0, 0, 0.05);
        k.kid.position.y = k.base; k.neck.rotation.set(0.5, 0, 0);
        continue;
      }
      if (this.mood === 'end' && (losing || this.endT > 3)) { // clap along in rhythm
        const c = Math.abs(Math.sin((this.endT - 1.2) * Math.PI * 2));
        k.arms[0].rotation.set(-1.25, 0, -0.55 + c * 0.45); k.arms[1].rotation.set(-1.25, 0, 0.55 - c * 0.45);
        k.kid.position.y = k.base; k.neck.rotation.set(0.1, 0, 0);
        continue;
      }
      if (this.mood === 'gasp') { // hands on head
        k.arms[0].rotation.set(0, 0, -2.6); k.arms[1].rotation.set(0, 0, 2.6);
        k.kid.position.y = k.base;
        this.lookAtFocus(k, tmp, t);
        continue;
      }
      const raise = e * 2.7;
      const wave = e > 0.1 ? Math.sin(t * 12 + k.phase) * 0.35 * e : 0;
      k.kid.position.y = k.base + (e > 0.25 ? Math.abs(Math.sin(t * 9 + k.phase)) * 0.09 * e : 0);
      k.arms[0].rotation.set(0, 0, -(0.12 + raise) - wave);
      if (k.phone && e < 0.5) k.arms[1].rotation.set(-1.35, 0, 0.15); // filmers hold the phone up towards the bench
      else k.arms[1].rotation.set(0, 0, 0.12 + raise + wave);
      this.lookAtFocus(k, tmp, t);
    }
    return beat;
  }

  lookAtFocus(k, tmp, t) {
    // turn the head (not the body) towards the action, within a natural range
    tmp.copy(this.focus); k.kid.worldToLocal(tmp);
    const yaw = Math.max(-0.9, Math.min(0.9, Math.atan2(tmp.x, tmp.z)));
    k.neck.rotation.set(0.35, k.neck.rotation.y + (yaw - k.neck.rotation.y) * 0.12, Math.sin(t * 1.3 + k.phase) * 0.04);
  }

  updateFlash(k, dt) {
    if (!k.flash) return;
    k.flashT = Math.max(0, k.flashT - dt);
    k.flash.material.opacity = k.flashT > 0 && k.flashT < 0.08 ? 1 : 0;
  }
}
