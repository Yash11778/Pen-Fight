// Classmates standing around the bench: idle sway, jump and wave when something exciting happens.
import * as THREE from 'three';

const SHIRTS = [0xe8eef7, 0x3f6fb5, 0xd9534f, 0xf0c24b, 0x4caf7a, 0x8a5fbf, 0xf28c38, 0x2f3b4c];
const SKINS = [0xf1c9a5, 0xd9a47c, 0xb57a4e, 0x8d5a36, 0xe8b894];
const HAIR = [0x2a1a0c, 0x3b2414, 0x111111, 0x6b4423];

// [x, z] spots around the long sides and far corners, away from the two seated cameras
const SPOTS = [
  // crowding round each end of the bench, beside and behind the seats, so the far crowd is always in view
  [-0.62, -0.78], [0.64, -0.72], [-0.38, -1.32], [0.05, -1.42], [0.45, -1.3], [-0.85, -1.1], [0.88, -1.05],
  [-0.62, 0.78], [0.64, 0.72], [-0.38, 1.32], [0.05, 1.42], [0.45, 1.3], [-0.85, 1.1], [0.88, 1.05],
];

export class Audience {
  constructor(scene, floorY, lowPower = false) {
    this.kids = [];
    this.excite = 0;
    const g = {
      legs: new THREE.BoxGeometry(0.16, 0.62, 0.1),
      body: new THREE.CylinderGeometry(0.1, 0.12, 0.46, 8),
      head: new THREE.SphereGeometry(0.085, 12, 10),
      hair: new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      arm: new THREE.CylinderGeometry(0.028, 0.028, 0.4, 6),
    };
    g.arm.translate(0, -0.2, 0); // pivot at the shoulder
    const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    const pants = mat(0x2c3446);
    const spots = lowPower ? SPOTS.filter((_, i) => i % 2 === 0) : SPOTS;
    spots.forEach(([x, z], i) => {
      const kid = new THREE.Group();
      const s = 0.9 + ((i * 37) % 10) / 50; // slightly different heights
      kid.scale.setScalar(s);
      const shirt = mat(SHIRTS[i % SHIRTS.length]), skin = mat(SKINS[(i * 3) % SKINS.length]);
      const legs = new THREE.Mesh(g.legs, pants); legs.position.y = 0.31;
      const body = new THREE.Mesh(g.body, shirt); body.position.y = 0.85;
      const head = new THREE.Mesh(g.head, skin); head.position.y = 1.17;
      const hair = new THREE.Mesh(g.hair, mat(HAIR[i % HAIR.length])); hair.position.y = 1.19;
      const arms = [-1, 1].map((side) => {
        const a = new THREE.Mesh(g.arm, shirt);
        a.position.set(side * 0.13, 1.04, 0);
        kid.add(a);
        return a;
      });
      kid.add(legs, body, head, hair);
      kid.position.set(x, floorY, z);
      kid.lookAt(0, floorY, z * 0.3); // face the bench
      scene.add(kid);
      this.kids.push({ kid, arms, head, base: floorY, phase: i * 1.7, fan: 0.6 + ((i * 13) % 7) / 10 });
    });
  }

  /** level 0..1: a near miss gets a murmur, a pen hitting the floor gets the whole room. */
  cheer(level) { this.excite = Math.min(1.4, Math.max(this.excite, level)); }

  update(dt, t) {
    this.excite = Math.max(0, this.excite - dt * 0.35);
    for (const k of this.kids) {
      const e = Math.min(1, this.excite * k.fan);
      const jump = e > 0.25 ? Math.abs(Math.sin(t * 9 + k.phase)) * 0.09 * e : 0;
      k.kid.position.y = k.base + jump;
      const sway = Math.sin(t * 1.3 + k.phase) * 0.04;
      k.head.rotation.z = sway;
      const raise = e * 2.7; // arms swing up overhead when excited
      const wave = e > 0.1 ? Math.sin(t * 12 + k.phase) * 0.35 * e : 0;
      k.arms[0].rotation.z = -(0.12 + raise) - wave;
      k.arms[1].rotation.z = 0.12 + raise + wave;
    }
  }
}
