// Pen Fight 3D controller: scene, seated cameras, turn sequence, aiming, sound.
import * as THREE from 'three';
import { School } from './school.js';
import { Music } from './music.js';
import courtyard from './assets/courtyard.webp';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  SETTINGS, PENS, PLAYER_COLORS, initPhysics, createMatch, fire, stepMatch, shotFromPull, penAxis, launchSpeed,
} from './physics3d.js';
import { buildPen } from './pens3d.js';
import { Audience } from './audience.js';
import { buildFurniture } from './furniture.js';
import { Classroom, Sparks, Trail, AimPath, Spotlight } from './fx.js';
import { makeBenchTexture, makeFloorTile } from './textures.js';

/* Camera / turn-flow tuning */
export const CAMERA = {
  fov: 46,
  seat: { radius: 0.92, height: 0.5, lookZ: -0.12, fitHalfWidth: 0.34, portraitElevation: 1.2, back: 0.5 },
  portraitFov: 64, // seat pose for Player 1 (+z); Player 2 is mirrored
  introHold: 1.6, introGlide: 1.4, // seconds
  orbitTime: 1.0, orbitBulge: 0.38, orbitLift: 0.1,
  fallWatch: 1.9, // seconds to watch a falling pen before showing the winner
  pullbackRate: 1.4, pullbackMax: 1, // ease-back when pens leave the frame during a shot
};

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Game3D {
  constructor(container, { onState } = {}) {
    this.container = container;
    this.onState = onState || (() => {});
    this.phase = 'idle'; // idle | intro | aim | moving | handoff | falling | over
    this.turn = 0;
    this.muted = false;
    this.match = null;
    this.acc = 0;
    this.time = 0;
    this.aim = null;
    this.pull = 0;

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true }));
    this.phone = matchMedia('(pointer: coarse)').matches;
    this.maxDpr = Math.min(window.devicePixelRatio || 1, this.phone ? 1.5 : 2);
    r.setPixelRatio(this.maxDpr);
    r.shadowMap.enabled = true;
    r.shadowMap.type = this.phone ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false; // re-render the shadow map only when a pen moves
    r.shadowMap.needsUpdate = true;
    this.frameTimes = [];
    initPhysics(); // warm up Rapier for online shot prediction
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.domElement.className = 'stage';
    container.appendChild(r.domElement);

    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.01, 30);
    this.rig = { pos: new THREE.Vector3(0, 1.6, 0.4), target: new THREE.Vector3() };
    this.buildScene();
    this.school=new School(this.scene);
    this.displayPens=new THREE.Group();
    this.scene.add(this.displayPens);
    for(const [index,type] of ['ballpoint','gel','roller','fountain','fineliner'].entries()){
      const pen=buildPen(type,PLAYER_COLORS[index]);
      pen.userData.type=type;pen.userData.z=(index-2)*.038;pen.rotation.y=0;
      pen.position.set(0,PENS[type].radius,(index-2)*.038);
      const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.18,.033),new THREE.MeshBasicMaterial({map:this.blobTex,transparent:true,opacity:.55,depthWrite:false}));
      shadow.rotation.order='YXZ';shadow.rotation.set(-Math.PI/2,pen.rotation.y,0,'YXZ');
      shadow.position.set(pen.position.x,.0006,pen.position.z);
      this.displayPens.add(pen,shadow);
    }
    this.buildAimUI();
    this.resize();
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    // music and room sounds go quiet while the tab is in the background
    this._onVisibility = () => { if (this.audio) document.hidden ? this.audio.suspend() : this.audio.resume(); };
    document.addEventListener('visibilitychange', this._onVisibility);
    this.bindInput();
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.loop(t));
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.clearMatch();
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.music?.dispose(); this.audio?.close();
    this.scene.traverse(o=>{o.geometry?.dispose();for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.forceLabel.remove();
  }

  emit(extra = {}) {
    this.onState({ phase: this.phase, turn: this.turn, result: this.match?.result || null, ...extra });
  }

  /* ================= scene ================= */
  buildScene() {
    const B = SETTINGS.bench;
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0xc9b597);
    scene.fog = new THREE.Fog(0xc9b597, 2.2, 7.5);
    const pm = new THREE.PMREMGenerator(this.renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.45;

    // warm afternoon sun through the window on the -x side
    const sun = (this.sun = new THREE.DirectionalLight(0xffd29a, 3.2));
    sun.position.set(-1.5, 1.25, 0.55);
    sun.castShadow = true;
    const shadowSize = this.phone ? 1024 : 4096;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    const sh = this.phone ? 0.85 : 1.7; // desktop also shadows the crowd and props
    Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh, near: 0.3, far: 5 });
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.0015;
    sun.shadow.radius = 3;
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xfff1dc, 0x6a5440, 0.75));

    // bench top: textured plane + rounded thick slab
    const tex = makeBenchTexture(2, B.w * 1000, B.d * 1000);
    this.drawDoodles(tex);
    const map = new THREE.CanvasTexture(tex);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const topMat = new THREE.MeshPhysicalMaterial({ map, roughness: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.45 });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(B.w - B.edgeRadius * 1.2, B.d - B.edgeRadius * 1.2), topMat);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.0002;
    top.receiveShadow = true;
    scene.add(top);
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.7 });
    const slab = new THREE.Mesh(new RoundedBoxGeometry(B.w, B.thick, B.d, 4, B.edgeRadius), slabMat);
    slab.position.y = -B.thick / 2;
    slab.castShadow = slab.receiveShadow = true;
    scene.add(slab);

    // iron bench frame + seat planks for both players
    const iron = new THREE.MeshStandardMaterial({ color: 0x2f4a3a, roughness: 0.6, metalness: 0.3 });
    const legH = -B.floorY - B.thick;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.03, legH, 0.03), iron);
      leg.position.set(sx * (B.w / 2 - 0.06), -B.thick - legH / 2, sz * (B.d / 2 - 0.05));
      leg.castShadow = true;
      scene.add(leg);
    }
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x7a4c27, roughness: 0.75 });
    for (const sz of [-1, 1]) {
      const seat = new THREE.Mesh(new RoundedBoxGeometry(B.w, 0.03, 0.26, 3, 0.008), plankMat);
      seat.position.set(0, B.floorY + 0.42, sz * (B.d / 2 + 0.3));
      seat.castShadow = seat.receiveShadow = true;
      scene.add(seat);
    }

    // floor
    const ftex = new THREE.CanvasTexture(makeFloorTile());
    ftex.colorSpace = THREE.SRGBColorSpace;
    ftex.wrapS = ftex.wrapT = THREE.RepeatWrapping;
    ftex.repeat.set(12 / 1.2, 12 / 1.2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ map: ftex, roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = B.floorY;
    floor.receiveShadow = true;
    scene.add(floor);

    this.buildClassroom();

    // blob contact-shadow texture
    const sc = document.createElement('canvas');
    sc.width = 128; sc.height = 32;
    const g = sc.getContext('2d');
    const gr = g.createRadialGradient(64, 16, 0, 64, 16, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.setTransform(1, 0, 0, 0.25, 0, 12); g.fillStyle = gr; g.fillRect(0, -64, 128, 256);
    this.blobTex = new THREE.CanvasTexture(sc);
    this.penViews = [];
  }

  drawDoodles(tex) {
    // a blue ink doodle by Player 1's seat (+z → canvas bottom), red by Player 2's (canvas top)
    const g = tex.getContext('2d');
    const s = tex.width / (SETTINGS.bench.w * 1000);
    const H = tex.height / s;
    g.save();
    g.setTransform(s, 0, 0, s, 0, 0);
    g.lineCap = g.lineJoin = 'round';
    const doodle = (x, y, color, rot) => {
      g.save();
      g.translate(x, y); g.rotate(rot);
      g.scale(1.25, 1.25); g.strokeStyle = color; g.lineWidth = 2.6; g.globalAlpha = 0.9;
      // smiley sun with rays + a little star
      g.beginPath(); g.arc(0, 0, 18, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(-6, -4, 2, 0, Math.PI * 2); g.arc(6, -4, 2, 0, Math.PI * 2); g.fillStyle = color; g.fill();
      g.beginPath(); g.arc(0, 2, 9, 0.2, Math.PI - 0.2); g.stroke();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        g.beginPath(); g.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); g.lineTo(Math.cos(a) * 33, Math.sin(a) * 33); g.stroke();
      }
      g.beginPath();
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? 5 : 12;
        g.lineTo(62 + Math.cos(a) * rr, 8 + Math.sin(a) * rr);
      }
      g.stroke();
      g.restore();
    };
    doodle(300, H - 70, '#1d3fd1', 0.1);
    doodle(900, 70, '#d42020', Math.PI + 0.15);
    g.restore();
  }

  buildClassroom() {
    // simple, fog-softened room: walls with painted dado, blackboard, window glow, other benches
    const scene = this.scene, fy = SETTINGS.bench.floorY;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xeadfc6, roughness: 0.95 });
    const dadoMat = new THREE.MeshStandardMaterial({ color: 0x5f8f86, roughness: 0.8 });
    const walls = [
      { p: [0, 0, -4], r: 0 }, { p: [-4, 0, 0], r: Math.PI / 2 }, { p: [4, 0, 0], r: -Math.PI / 2 },
    ];
    for (const w of walls) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3.4), wallMat);
      wall.position.set(w.p[0], fy + 1.7, w.p[2]); wall.rotation.y = w.r;
      const dado = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.1), dadoMat);
      dado.position.set(w.p[0] * 0.999, fy + 0.55, w.p[2] * 0.999); dado.rotation.y = w.r;
      scene.add(wall, dado);
    }
    for(const x of [-2.5,2.5]) {const m=new THREE.Mesh(new THREE.BoxGeometry(3,3.4,.12),wallMat);m.position.set(x,fy+1.7,4);scene.add(m);}
    // blackboard is drawn by Classroom (names + tally)
    const windowMap=new THREE.TextureLoader().load(courtyard);windowMap.colorSpace=THREE.SRGBColorSpace;
    const glow = new THREE.MeshBasicMaterial({ map:windowMap,color:0xffefd8, fog: false });
    for (let i = 0; i < 3; i++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.3), glow);
      win.position.set(-3.98, fy + 1.6, -2 + i * 2); win.rotation.y = Math.PI / 2; scene.add(win);
      for (let k = 1; k < 4; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.3, 0.025), new THREE.MeshStandardMaterial({ color: 0x3d5148 }));
        bar.position.set(-3.97, fy + 1.6, -2 + i * 2 - 0.5 + k * 0.25); scene.add(bar);
      }
    }
    this.furniture = buildFurniture(scene, fy, this.phone);
    // window frames, sills and the door frame, so openings read as built into the wall
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3d5148, roughness: 0.6, metalness: 0.2 });
    const sillMat = new THREE.MeshStandardMaterial({ color: 0xd9cdb4, roughness: 0.8 });
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); scene.add(m); return m; };
    for (let i = 0; i < 3; i++) {
      const wz = -2 + i * 2;
      for (const dz of [-0.53, 0.53]) box(0.06, 1.42, 0.06, frameMat, -3.96, fy + 1.6, wz + dz);
      for (const dy of [-0.68, 0.68]) box(0.06, 0.06, 1.12, frameMat, -3.96, fy + 1.6 + dy, wz);
      box(0.06, 0.03, 1.0, frameMat, -3.97, fy + 1.6, wz); // transom bar
      box(0.16, 0.035, 1.2, sillMat, -3.92, fy + 0.9, wz);
    }
    for (const dx of [-1.0, 1.0]) box(0.1, 2.2, 0.16, sillMat, dx, fy + 1.1, 3.96);
    box(2.1, 0.1, 0.16, sillMat, 0, fy + 2.22, 3.96);
    box(2.5, 1.2, 0.1, wallMat, 0, fy + 2.88, 4); // wall above the door
    box(2.7, 0.04, 0.07, new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.8 }), 0, fy + 0.98, -3.94); // chalk tray
    for (const w of walls) { // skirting where the wall meets the floor
      const sk = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 0.02), frameMat);
      sk.position.set(w.p[0] * 0.995, fy + 0.04, w.p[2] * 0.995); sk.rotation.y = w.r; scene.add(sk);
    }
    this.audience = new Audience(scene, fy, this.phone);
    this.room = new Classroom(scene, fy, this.phone);
    this.sparks = new Sparks(scene, this.phone);
    this.wins = [0, 0]; this.names = ['Player 1', 'Player 2'];
  }

  /* ================= match flow ================= */
  async start(picks) {
    await initPhysics();
    this.clearMatch();
    this.match = createMatch(picks);
    this.penViews = this.match.pens.map((p) => this.makePenView(p));
    this.turn = 0;
    this.aim = null;
    this.pull = 0;
    this.acc = 0;
    this.camAnim = { kind: 'intro', t: 0 };
    this.phase = 'intro';
    this.syncPens();
    this.emit();
  }

  receiveBoard(state, seat, sendShot) {
    if (this.round !== state.round) {
      this.toMenu();
      this.round = state.round;
      this.seat = seat;
      this.penViews = state.picks.map((type, player) => {
        const position = new THREE.Vector3(), rotation = new THREE.Quaternion();
        return this.makePenView({type, player, spec: PENS[type],
          body: {translation: () => position, rotation: () => rotation}});
      });
      this.match = {};
      const pose = this.seatPose(seat);
      this.rig.pos.copy(this.poseToPos(pose)); this.rig.target.copy(pose.target);
    }
    this.sendShot = sendShot;
    // a stale snapshot from before my own predicted shot: keep the prediction running
    if (this.prediction && state.revision < this.predictedRevision) return;
    this.revision = state.revision;
    if (state.phase === 'aim') this.restBoard = state.board;
    // opponent's shot: replay it locally from the resting board so it moves at once, at full frame rate
    if (state.phase === 'moving' && state.shot && state.shot.revision !== this.predictedRevision && this.restBoard)
      this.predict(state.picks, this.restBoard, state.turn, state.shot, state.shot.revision);
    this.board = state.board;
    this.canShoot = state.connected.length === 2 && state.connected.every(Boolean) && state.turn === seat;
    const changed = this.phase !== state.phase || this.turn !== state.turn;
    this.phase = state.phase; this.turn = state.turn; this.match.result = state.result;
    if (!this.canShoot || this.phase !== 'aim') this.cancelAim();
    if (this.phase !== 'moving') { this.prediction = null; this.blendBoard(1); }
    if (changed) this.emit();
  }

  /** Local copy of the server physics, started from the resting board, so shots animate without waiting. */
  predict(picks, board, turn, shot, revision) {
    if (!this.predictWorld || this.predictWorld.picks !== picks.join()) {
      if (this.predictWorld) { this.predictWorld.match.events.free(); this.predictWorld.match.world.free(); }
      try { this.predictWorld = { picks: picks.join(), match: createMatch(picks) }; } catch { return; } // Rapier not ready yet
    }
    const m = this.predictWorld.match;
    m.result = null; m.stillFrames = 0; m.movingFrames = 0; m.collisions.length = 0;
    m.pens.forEach((p, i) => {
      const { t, q, fallen } = board[i];
      p.fallen = fallen;
      p.body.setTranslation(t, true); p.body.setRotation(q, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    });
    fire(m, turn, shot.contact, shot.dir, shot.fraction);
    this.predictedRevision = revision;
    this.prediction = { acc: 0 };
    this.phase = 'moving';
  }

  stepPrediction(dt) {
    const m = this.predictWorld.match, pr = this.prediction;
    pr.acc += dt;
    while (pr.acc >= SETTINGS.step) {
      pr.acc -= SETTINGS.step;
      if (!m.result) stepMatch(m);
      for (const c of m.collisions) {
        if (c.kind === 'pen' && c.speed > 0.03) { this.sound('click', Math.min(1, c.speed / 1.2)); this.impact(c); }
        else if (c.kind === 'floor' && c.speed > 0.3) { this.sound('drop', Math.min(1, c.speed / 4)); this.react(1.2); this.sparks.emit(c.x, c.y, c.z, 14, 0.4, 0xb89a74, 0.9, 0.4); }
      }
      m.collisions.length = 0;
    }
    m.pens.forEach((p, i) => {
      const view = this.penViews[i].pen.body;
      view.translation().copy(p.body.translation());
      view.rotation().copy(p.body.rotation());
    });
  }

  blendBoard(alpha) {
    this.board.forEach(({t,q,fallen}, i) => {
      const pen = this.penViews[i].pen;
      pen.body.translation().lerp(t, alpha);
      pen.body.rotation().slerp(new THREE.Quaternion(q.x,q.y,q.z,q.w), alpha);
      pen.fallen = fallen;
    });
  }

  cancelAim() {
    this.aim = null;
    this.updateAimUI();
  }

  clearMatch() {
    for(const v of this.penViews||[]){this.scene.remove(v.group,v.blob,v.glow);v.trail?.dispose(this.scene);v.group.traverse(o=>o.geometry?.dispose());v.hit.material.dispose();for(const m of [v.blob,v.glow]){m.geometry.dispose();m.material.dispose();}}
    this.penViews=[];
    this.match?.events?.free();this.match?.world?.free();this.match=null;
    this.predictWorld?.match.events.free();this.predictWorld?.match.world.free();this.predictWorld=null;this.prediction=null;
  }

  toMenu() {
    this.board = null; this.seat = undefined; this.round = undefined; this.camAnim = null;
    this.cancelAim();
    this.clearMatch();
    this.penViews = [];
    this.match = null;
    this.phase = 'idle';
    this.emit();
  }

  makePenView(pen) {
    const color = PLAYER_COLORS[pen.player];
    const group = buildPen(pen.type, color);
    const visual = group.children.slice();
    // forgiving invisible touch target around the thin pen
    const hit = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.02, pen.spec.length - 0.01, 4, 8).rotateZ(Math.PI / 2),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    group.add(hit);
    this.scene.add(group);
    const blobMat = new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, opacity: 0.55, depthWrite: false, color: 0x1a0d00 });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(pen.spec.length * 1.12, pen.spec.radius * 4.2), blobMat);
    blob.rotation.order = 'YXZ';
    this.scene.add(blob);
    const glowMat = new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, opacity: 0, depthWrite: false, color });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(pen.spec.length * 1.45, 0.05), glowMat);
    glow.rotation.order = 'YXZ';
    this.scene.add(glow);
    const trail = new Trail(this.scene, color);
    return { pen, group, visual, hit, blob, glow, trail };
  }

  syncPens() {
    for (const v of this.penViews) {
      const b = v.pen.body;
      const t = b.translation(), q = b.rotation();
      const g = v.group;
      if (g.position.x !== t.x || g.position.y !== t.y || g.position.z !== t.z || g.quaternion.w !== q.w || g.quaternion.y !== q.y)
        this.renderer.shadowMap.needsUpdate = true;
      v.group.position.set(t.x, t.y, t.z);
      v.group.quaternion.set(q.x, q.y, q.z, q.w);
      const ax = penAxis(b);
      const yaw = Math.atan2(-ax.z, ax.x);
      const B = SETTINGS.bench;
      const onTop = t.y > -0.004 && Math.abs(t.x) < B.w / 2 && Math.abs(t.z) < B.d / 2;
      const lift = clamp((t.y - v.pen.spec.radius) / 0.03, 0, 1);
      v.blob.visible = onTop;
      v.blob.position.set(t.x + 0.002, 0.0006, t.z + 0.001);
      v.blob.rotation.set(-Math.PI / 2, yaw, 0);
      v.blob.rotation.set(-Math.PI / 2, 0, yaw);
      v.blob.material.opacity = 0.6 * (1 - lift);
      v.glow.visible = onTop;
      v.glow.position.set(t.x, 0.0005, t.z);
      v.glow.rotation.set(-Math.PI / 2, 0, yaw);
    }
  }

  /* ================= camera ================= */
  seatPose(player, pull = 0) {
    const C = CAMERA.seat;
    // distance: at least the landscape seat, more if needed so both side edges stay in frame
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * this.camera.aspect);
    const D = Math.max(Math.hypot(C.radius, C.height), C.fitHalfWidth / Math.tan(hfov / 2));
    const elev = this.camera.aspect < 1 ? C.portraitElevation : Math.atan2(C.height, C.radius);
    const s = player === 0 ? 1 : -1;
    const R = D * Math.cos(elev) * (1 + 0.55 * pull), H = D * Math.sin(elev) * (1 + 0.6 * pull);
    return {
      theta: player === 0 ? 0 : Math.PI,
      R, H,
      // camera slides back behind the player so their pen sits above the bottom edge, with room to pull
      back: s * C.back * (this.camera.aspect < 1 ? 1 : 0.5),
      target: new THREE.Vector3(0, -0.02, s * C.lookZ * (1 - 0.5 * pull)),
    };
  }

  poseToPos(p) {
    return new THREE.Vector3(p.R * Math.sin(p.theta), p.H, p.R * Math.cos(p.theta) + (p.back || 0));
  }

  updateCamera(dt) {
    const rig = this.rig, a = this.camAnim;
    this.displayPens.visible=this.phase==='idle'&&this.school.mode==='pens';
    if(this.displayPens.visible)for(const pen of this.displayPens.children){if(!pen.userData.type)continue;const selected=pen.userData.type===this.inspectedPen;pen.position.y=THREE.MathUtils.lerp(pen.position.y,PENS[pen.userData.type].radius+(selected?.025:0),Math.min(1,dt*5));pen.rotation.y=THREE.MathUtils.lerp(pen.rotation.y,selected?(this.inspectionAngle||0):0,Math.min(1,dt*5));}

    this.school.group.visible=this.phase==='idle';
    this.scene.fog.near=this.phase==='idle'?40:2.2;this.scene.fog.far=this.phase==='idle'?110:7.5;
    { const far=this.phase==='idle'?95:30; if(this.camera.far!==far){this.camera.far=far;this.camera.updateProjectionMatrix();} } // the campus needs a longer view
    if (this.phase === 'idle') {
      this.school.update(dt,rig,this.time,this.homeMotion);
      this.camera.position.copy(rig.pos);this.camera.lookAt(rig.target);return;
      // slow overview orbit behind the menu
      const tall=this.camera.aspect<1;
      const drift=this.homeMotion?Math.sin(this.time*.18)*.012:0;
      const focusX=tall ? .027 : -.055;
      rig.pos.set(focusX+.045+drift,tall ? .215 : .107,tall ? .265 : .145);
      rig.target.set(focusX,0,tall ? .09 : .012);
    } else if (a && a.kind === 'intro') {
      a.t += dt;
      const over = new THREE.Vector3(0, 1.15 * (this.camera.aspect < 1 ? 1.6 : 1), 0.32);
      const seat = this.seatPose(0);
      if (a.t < CAMERA.introHold) {
        rig.pos.copy(over); rig.target.set(0, 0, 0);
      } else {
        const e = ease(clamp((a.t - CAMERA.introHold) / CAMERA.introGlide, 0, 1));
        rig.pos.lerpVectors(over, this.poseToPos(seat), e);
        rig.target.lerpVectors(new THREE.Vector3(), seat.target, e);
        if (e >= 1) { this.camAnim = null; this.enterAim(); }
      }
    } else if (a && a.kind === 'orbit') {
      a.t += dt;
      const e = ease(clamp(a.t / CAMERA.orbitTime, 0, 1));
      const th = a.th0 + (a.th1 - a.th0) * e;
      const R = a.R0 + (a.to.R - a.R0) * e + Math.sin(Math.PI * e) * CAMERA.orbitBulge;
      const H = a.H0 + (a.to.H - a.H0) * e + Math.sin(Math.PI * e) * CAMERA.orbitLift;
      rig.pos.set(R * Math.sin(th), Math.max(0.12, H), R * Math.cos(th));
      rig.target.lerpVectors(a.target0, a.to.target, e);
      if (a.t >= CAMERA.orbitTime + 0.12) { this.camAnim = null; this.enterAim(); }
    } else if (this.phase === 'aim' || this.phase === 'moving') {
      if (this.phase === 'moving') this.updatePullback(dt);
      const p = this.seatPose(this.seat ?? this.turn, ease(this.pull));
      const k = 1 - Math.exp(-dt * 5);
      rig.pos.lerp(this.poseToPos(p), k);
      rig.target.lerp(p.target, k);
    } else if (this.phase === 'falling' || this.phase === 'over') {
      const fallen = this.penViews.find((v) => v.pen.fallen);
      if (fallen) {
        const t = fallen.pen.body.translation();
        // frame the bench edge and the falling pen together
        const B = SETTINGS.bench;
        const edge = new THREE.Vector3(clamp(t.x, -B.w / 2, B.w / 2), 0, clamp(t.z, -B.d / 2, B.d / 2));
        const pen = new THREE.Vector3(t.x, Math.max(t.y, B.floorY + 0.05), t.z);
        const off = pen.clone().sub(edge);
        off.setLength(Math.min(off.length(), 0.35)); // never chase the pen far from the bench
        const want = edge.add(off.multiplyScalar(0.6));
        rig.target.lerp(want, 1 - Math.exp(-dt * 2.2));
        // rise and back off a little so the drop to the floor stays in view
        const p = this.seatPose(this.seat ?? this.turn, 1);
        rig.pos.lerp(this.poseToPos(p), 1 - Math.exp(-dt * 1.5));
      }
    }
    this.camera.position.copy(rig.pos);
    if (this.shake > 0.0002) {
      const k = this.shake;
      this.camera.position.x += (Math.random() - 0.5) * k;
      this.camera.position.y += (Math.random() - 0.5) * k;
      this.shake *= Math.exp(-dt * 14);
    } else this.shake = 0;
    this.camera.lookAt(rig.target);
  }

  updatePullback(dt) {
    // if a moving pen leaves the frame, ease back just enough to keep it visible
    let outside = false;
    const v = new THREE.Vector3();
    for (const pv of this.penViews) {
      if (pv.pen.fallen) continue;
      const t = pv.pen.body.translation();
      const ax = penAxis(pv.pen.body), hl = pv.pen.spec.length / 2;
      for (const s of [-hl, hl]) {
        v.set(t.x + ax.x * s, t.y, t.z + ax.z * s).project(this.camera);
        if (Math.abs(v.x) > 0.94 || v.y > 0.9 || v.y < -0.96) outside = true;
      }
    }
    if (outside) this.pull = Math.min(CAMERA.pullbackMax, this.pull + dt * CAMERA.pullbackRate);
  }

  startOrbit(toPlayer) {
    const pos = this.rig.pos;
    const th0 = Math.atan2(pos.x, pos.z);
    const to = this.seatPose(toPlayer);
    let th1 = to.theta;
    while (th1 <= th0 + 0.01) th1 += Math.PI * 2; // always travel the same way round
    if (th1 - th0 > Math.PI * 1.5) th1 -= Math.PI * 2;
    this.camAnim = {
      kind: 'orbit', t: 0, th0, th1, to,
      R0: Math.hypot(pos.x, pos.z), H0: pos.y, target0: this.rig.target.clone(),
    };
  }

  enterAim() {
    this.pull = 0;
    this.phase = 'aim';
    this.emit();
  }

  /* ================= input ================= */
  buildAimUI() {
    const mat = (this.arrowMat = new THREE.MeshBasicMaterial({ color: 0x55ff77, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }));
    const arrow = (this.arrow = new THREE.Group());
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    const tri = new THREE.Shape();
    tri.moveTo(0, -0.5); tri.lineTo(1, 0); tri.lineTo(0, 0.5); tri.closePath();
    const head = new THREE.Mesh(new THREE.ShapeGeometry(tri), mat);
    this.arrowParts = { shaft, head };
    arrow.add(shaft, head);
    arrow.rotation.order = 'YXZ';
    arrow.visible = false;
    arrow.renderOrder = 5;
    this.scene.add(arrow);
    const dot = (this.contactDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.0035, 20),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false })
    ));
    dot.rotation.x = -Math.PI / 2;
    dot.visible = false;
    dot.renderOrder = 6;
    this.scene.add(dot);
    this.aimPath = new AimPath(this.scene);
    this.spot = new Spotlight(this.scene);

    const lbl = (this.forceLabel = document.createElement('div'));
    lbl.className = 'force-label';
    lbl.innerHTML = '<span></span><em></em><i><b></b></i>';
    lbl.style.display = 'none';
    document.body.appendChild(lbl);
  }

  rayFromEvent(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, this.camera);
    return rc;
  }

  planePoint(rc, y) {
    const p = new THREE.Vector3();
    return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null;
  }

  bindInput() {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      this.unlockAudio();
      if(this.phase==='idle'&&this.school.mode==='pens'){
        const hits=this.rayFromEvent(e).intersectObjects(this.displayPens.children,true);
        for(const h of hits){let obj=h.object;while(obj.parent&&obj.parent!==this.displayPens)obj=obj.parent;if(obj.userData.type){this.inspectedPen=obj.userData.type;this.onInspect?.(obj.userData.type);this.sound('tap',.3);break;}}return;
      }
      if ((this.board && !this.canShoot) || this.phase !== 'aim' || this.aim) return;
      const view = this.penViews[this.turn];
      const rc = this.rayFromEvent(e);
      if (!rc.intersectObject(view.hit, false).length) return;
      const body = view.pen.body, t = body.translation(), ax = penAxis(body);
      // flick point: actual pen surface under the finger, else nearest point along the barrel
      const surf = rc.intersectObjects(view.visual, false)[0];
      let cx, cz;
      if (surf) { cx = surf.point.x; cz = surf.point.z; } else {
        const hp = rc.intersectObject(view.hit, false)[0].point;
        const s = clamp((hp.x - t.x) * ax.x + (hp.z - t.z) * ax.z, -view.pen.spec.length / 2, view.pen.spec.length / 2);
        cx = t.x + ax.x * s; cz = t.z + ax.z * s;
      }
      const start = this.planePoint(rc, t.y);
      if (!start) return;
      this.aim = { id: e.pointerId, contact: { x: cx, z: cz, y: t.y }, start, now: start.clone(), cx: e.clientX, cy: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch {}
      this.updateAimUI();
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.aim || e.pointerId !== this.aim.id) return;
      const p = this.planePoint(this.rayFromEvent(e), this.aim.start.y);
      if (p) this.aim.now = p;
      this.aim.cx = e.clientX; this.aim.cy = e.clientY;
      this.updateAimUI();
    });
    const end = (e, cancel) => {
      if (!this.aim || e.pointerId !== this.aim.id) return;
      const a = this.aim;
      this.aim = null;
      this.updateAimUI();
      if (cancel) return;
      const shot = shotFromPull({ x: a.start.x - a.now.x, z: a.start.z - a.now.z });
      if (!shot.cancelled) this.shoot(a.contact, shot.dir, shot.fraction);
    };
    el.addEventListener('pointerup', (e) => end(e, false));
    el.addEventListener('lostpointercapture', (e) => end(e, true));
    el.addEventListener('pointercancel', (e) => end(e, true));
  }

  updateAimUI() {
    const a = this.aim;
    if (!a) {
      this.arrow.visible = false; this.contactDot.visible = false; this.forceLabel.style.display = 'none';
      this.aimPath.hide(); this.aimFraction = 0;
      this.lastBucket = undefined;
      return;
    }
    const shot = shotFromPull({ x: a.start.x - a.now.x, z: a.start.z - a.now.z });
    const f = shot.fraction;
    this.contactDot.visible = true;
    this.contactDot.position.set(a.contact.x, a.contact.y + 0.0065, a.contact.z);
    const color = new THREE.Color().setHSL((1 - f) * 0.33, 0.9, 0.55);
    if (!shot.cancelled) {
      const len = 0.03 + f * 0.17, w = 0.004 + f * 0.003, hs = 0.014 + f * 0.006;
      this.arrowMat.color.copy(color);
      this.arrowParts.shaft.scale.set(len - hs, w, 1);
      this.arrowParts.shaft.position.set((len - hs) / 2, 0, 0);
      this.arrowParts.head.scale.set(hs, hs * 1.1, 1);
      this.arrowParts.head.position.set(len - hs, 0, 0);
      // painted on the wood: lies in the tabletop plane, starting at the contact point
      this.arrow.position.set(a.contact.x, 0.0009, a.contact.z);
      this.arrow.rotation.set(0, Math.atan2(-shot.dir.z, shot.dir.x), -0, 'YXZ');
      this.arrow.rotation.x = -Math.PI / 2;
      this.arrow.visible = true;
      const tv = this.penViews[this.turn];
      const dist = Math.min(1.2, 0.26 * launchSpeed(tv.pen.spec, f) ** 2); // ~slide distance for a centred flick
      const c = tv.group.position;
      this.aimPath.show({ x: c.x + shot.dir.x * 0.03, z: c.z + shot.dir.z * 0.03 }, shot.dir, dist, color, this.time);
    } else { this.arrow.visible = false; this.aimPath.hide(); }
    this.aimFraction = shot.cancelled ? 0 : f;
    const L = this.forceLabel;
    L.style.display = 'block';
    L.style.left = clamp(a.cx, 62, innerWidth-62) + 'px';
    L.style.top = Math.max(40, a.cy - 48) + 'px';
    L.firstChild.textContent = shot.cancelled ? 'Release to cancel' : `Force ${Math.round(f * 100)}%`;
    L.children[1].textContent = shot.cancelled ? '' : f < 0.3 ? 'Nudge' : f < 0.65 ? 'Controlled' : f < 0.9 ? 'Strong' : 'Risky!';
    L.classList.toggle('max', !shot.cancelled && f >= 0.9);
    if (this.lastBucket !== Math.floor(f * 10)) { // light tick as force steps up
      if (this.lastBucket !== undefined && navigator.vibrate && this.haptics !== false && !shot.cancelled) navigator.vibrate(4);
      this.lastBucket = Math.floor(f * 10);
    }
    const bar = L.querySelector('b');
    bar.style.width = (shot.cancelled ? 0 : f * 100) + '%';
    bar.style.background = color.getStyle();
  }

  /** Fire the current player's pen (also used by tests). contact = world {x,z}. */
  shoot(contact, dir, fraction) {
    if (this.phase !== 'aim') return;
    if (this.board) {
      if (!this.canShoot) return;
      this.sendShot({ contact, dir, fraction });
      this.sound('flick', 0.3 + fraction * 0.5);
      // show my shot instantly instead of waiting a network round trip
      if (this.restBoard) this.predict(this.penViews.map((v) => v.pen.type), this.restBoard, this.turn, { contact, dir, fraction }, this.revision + 1);
      return;
    }
    fire(this.match, this.turn, contact, dir, fraction);
    this.sound('flick', 0.3 + fraction * 0.5);
    this.phase = 'moving';
    this.emit();
  }

  /* ================= loop ================= */
  loop(t) {
    this.raf = requestAnimationFrame((tt) => this.loop(tt));
    const dt = Math.min(0.1, (t - this.last) / 1000);
    this.last = t;
    this.time += dt;
    // slow motion: brief on big hits, longer while the losing pen falls
    this.slowT = Math.max(0, (this.slowT || 0) - dt);
    const wantScale = this.phase === 'falling' ? 0.35 : this.slowT > 0 ? 0.3 : 1;
    this.timeScale += (wantScale - (this.timeScale ?? 1)) * Math.min(1, dt * 10) || 0;
    if (!(this.timeScale > 0)) this.timeScale = 1;
    const sdt = dt * this.timeScale;
    if (this.match && this.phase !== 'idle') {
      if (this.prediction) this.stepPrediction(sdt);
      else if (this.board) this.blendBoard(1 - Math.exp(-dt * 12));
      else this.acc += sdt;
      while (this.acc >= SETTINGS.step) {
        this.acc -= SETTINGS.step;
        this.tick();
      }
      this.syncPens();
      this.penFx(dt);
      const turnView = this.penViews[this.turn];
      for (const v of this.penViews) {
        const on = v === turnView && this.phase === 'aim';
        v.glow.material.opacity = on ? 0.3 + 0.2 * Math.sin(this.time * 4) : Math.max(0, v.glow.material.opacity - dt * 2);
      }
    }
    if (this.phase === 'over' && !this.celebrated) {
      this.celebrated = true; this.sound('popper', 1); this.sound('cheer', 1);
      const w = this.match?.result?.winner;
      if (w === 0 || w === 1) { this.audience.celebrate(w === 0 ? 1 : -1); this.wins[w]++; this.room.setChalk(this.names, this.wins, this.records); }
      else this.react(1.4, null);
    } else if (this.phase !== 'over' && this.phase !== 'falling' && this.celebrated) { this.celebrated = false; this.audience.reset(); }
    if (this.audience.update(dt, this.time, this.camera.position, this.camera, this.homeMotion !== false)) this.sound('clap', 0.6);
    this.room.update(dt, this.time);
    this.sparks.update(sdt);
    if (!this.phone && (this.audience.excite > 0.02 || this.audience.mood !== 'watch')) this.renderer.shadowMap.needsUpdate = true;
    if(this.audio && this.phase==='idle' && this.school.mode==='journey' && Math.floor(this.time*1.7)!==this.lastFootstep){this.lastFootstep=Math.floor(this.time*1.7);this.sound('tap',.08);}
    // background music: fuller on the menus, quiet under a match, with birds while outdoors
    if(this.music){const home=this.phase==='idle',out=home&&['home','journey'].includes(this.school.mode);this.music.set(this.muted||this.musicOn===false?0:(this.volume??.7)*(home?.55:.22),out);}
    if(this.ambientGain)this.ambientGain.gain.setTargetAtTime(this.muted?0:(this.volume??.7)*(this.phase==='idle'&&['home','journey'].includes(this.school.mode)?.012:.003),this.audio.currentTime,.2);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this.adaptQuality(dt);
  }

  /** Drop render resolution on slow devices so frames stay smooth. */
  adaptQuality(dt) {
    if(this.qualityAuto===false)return;
    const f = this.frameTimes;
    f.push(dt);
    if (f.length < 90) return;
    const avg = f.reduce((a, b) => a + b, 0) / f.length;
    f.length = 0;
    const dpr = this.renderer.getPixelRatio();
    if (avg > 1 / 45 && dpr > 1) this.renderer.setPixelRatio(Math.max(1, dpr - 0.25));
    else if (avg < 1 / 58 && dpr < this.maxDpr) this.renderer.setPixelRatio(Math.min(this.maxDpr, dpr + 0.25));
  }

  tick() {
    const m = this.match;
    const hadResult = !!m.result;
    const { settled } = stepMatch(m);
    for (const c of m.collisions) {
      if (c.kind === 'pen' && c.speed > 0.03) { this.sound('click', Math.min(1, c.speed / 1.2)); this.impact(c); }
      else if (c.kind === 'floor' && c.speed > 0.3) { this.sound('drop', Math.min(1, c.speed / 4)); this.react(1.2); this.sparks.emit(c.x, c.y, c.z, 14, 0.4, 0xb89a74, 0.9, 0.4); }
      else if (c.kind === 'bench' && c.speed > 0.25) this.sound('tap', Math.min(0.5, c.speed / 3));
    }
    m.collisions.length = 0;
    if (!hadResult && m.result) {
      this.phase = 'falling';
      this.fallTimer = 0;
      this.emit();
    }
    if (this.phase === 'falling') {
      this.fallTimer += SETTINGS.step;
      if (this.fallTimer > CAMERA.fallWatch) { this.phase = 'over'; this.emit(); }
      return;
    }
    if (this.phase === 'moving' && settled) {
      for (const p of m.pens) if (!p.fallen) { p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
      this.turn = 1 - this.turn;
      this.phase = 'handoff';
      this.startOrbit(this.turn);
      this.emit();
    }
  }

  resize() {
    if (this.aim) this.cancelAim();
    const W = this.container.clientWidth || window.innerWidth, H = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(W, H);
    this.camera.aspect = W / H;
    this.camera.fov = this.camera.aspect < 1 ? CAMERA.portraitFov : CAMERA.fov;
    this.camera.updateProjectionMatrix();
  }

  /* ================= sound ================= */
  unlockAudio() {
    if (this.audio) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.audio = new AC();
      const sr = this.audio.sampleRate, len = Math.floor(sr * 0.25);
      this.noise = this.audio.createBuffer(1, len, sr);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const air=this.audio.createBufferSource(),filter=this.audio.createBiquadFilter();air.buffer=this.noise;air.loop=true;filter.type='lowpass';filter.frequency.value=240;this.ambientGain=this.audio.createGain();this.ambientGain.gain.value=0;air.connect(filter);filter.connect(this.ambientGain);this.ambientGain.connect(this.audio.destination);air.start();
      this.music = new Music(this.audio);
    } catch { this.audio = null; }
  }

  /** Vibration + a small camera kick so hits are felt, not just heard. */
  feel(kind, vol) {
    const ms = { flick: 12, click: 8 + 30 * vol, drop: 45, tap: 0, popper: 60 }[kind] || 0;
    if (ms && this.haptics !== false && navigator.vibrate) navigator.vibrate(Math.round(ms));
    if (kind === 'click') this.shake = Math.max(this.shake || 0, 0.004 * vol);
    if (kind === 'drop') this.shake = Math.max(this.shake || 0, 0.006);
  }

  /** Names shown on the blackboard; the tally resets when the players change. */
  setPlayers(names, records = null) {
    if (names.join('|') !== this.names.join('|')) this.wins = [0, 0];
    this.names = names.slice();
    this.records = records; // both players' saved win/loss history, when both have profiles
    this.room.setChalk(this.names, this.wins, this.records);
  }

  /** Sparks, crowd and slow motion for a pen-on-pen hit. */
  impact(c) {
    const k = Math.min(1, c.speed / 1.5);
    if (c.speed > 0.15) this.sparks.hit(c.x, c.y, c.z, k);
    if (c.speed > 0.25) this.react(Math.min(0.7, k));
    if (c.speed > 0.9 && !(this.slowT > 0)) { this.slowT = 0.45; this.sound('whoosh', k); }
  }

  /** Per-frame pen effects: trails, aim tremble, crowd focus, near-edge gasps, winner's victory spin. */
  penFx(dt) {
    const moving = this.phase === 'moving' || this.phase === 'falling';
    const tv = this.penViews[this.turn];
    for (const v of this.penViews) v.trail.update(v.group.position, dt);
    if (tv) this.audience.watch(tv.group.position);
    if (this.aim && tv) { // pen trembles harder the further you pull
      const f = this.aimFraction || 0;
      tv.group.position.x += (Math.random() - 0.5) * 0.0016 * f;
      tv.group.position.z += (Math.random() - 0.5) * 0.0016 * f;
    }
    // a pen that stops right at the edge makes everyone gasp
    if (this.wasMoving && this.phase === 'handoff' || this.wasMoving && this.phase === 'aim') {
      const B = SETTINGS.bench;
      for (const v of this.penViews) {
        if (v.pen.fallen) continue;
        const t = v.group.position, ax = penAxis(v.pen.body), hl = v.pen.spec.length / 2;
        const ex = Math.abs(t.x) + Math.abs(ax.x) * hl, ez = Math.abs(t.z) + Math.abs(ax.z) * hl;
        if (B.w / 2 - ex < 0.02 || B.d / 2 - ez < 0.02) { this.audience.gasp(); this.sound('ooh', 0.9); break; }
      }
    }
    this.wasMoving = moving;
    if (this.aim) this.updateAimUI(); // keep the path dots marching
    const w = this.match?.result?.winner;
    const win = this.phase === 'over' && (w === 0 || w === 1) ? this.penViews[w] : null;
    if (win) { // winner rises and spins under a spotlight
      this.winT = (this.winT || 0) + dt;
      const e = Math.min(1, this.winT / 0.8);
      win.group.position.y += 0.05 * e + Math.sin(this.winT * 3) * 0.004 * e;
      win.group.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.winT * 3 * e));
      win.blob.material.opacity = 0.3;
      this.renderer.shadowMap.needsUpdate = true;
    } else this.winT = 0;
    this.spot.update(dt, win ? win.group.position : null, !!win);
  }

  /** Crowd reaction: classmates jump and wave, with a cheer for big moments. */
  react(level, side = this.turn === 0 ? 1 : -1) {
    if (!this.audience) return;
    const was = this.audience.excite;
    this.audience.cheer(level, side);
    if (level >= 0.9 && was < 0.6) this.sound('cheer', Math.min(1, level));
    else if (level >= 0.3 && was < 0.2) this.sound('ooh', level);
  }

  sound(kind, vol) {
    vol *= this.volume ?? .7;
    this.feel(kind, vol);
    const a = this.audio;
    if (!a || this.muted) return;
    const now = a.currentTime;
    const out = a.createGain();
    out.connect(a.destination);
    const burst = (dur, type, freq, q, gain) => {
      const src = a.createBufferSource();
      src.buffer = this.noise;
      const f = a.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = a.createGain();
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(f).connect(g).connect(out);
      src.start(now, Math.random() * 0.1, dur + 0.02);
    };
    const ping = (freq, dur, gain) => {
      const o = a.createOscillator(); o.frequency.value = freq; o.type = 'triangle';
      const g = a.createGain();
      g.gain.setValueAtTime(gain, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(out); o.start(now); o.stop(now + dur + 0.01);
    };
    if (kind === 'click') { // crisp plastic-on-plastic
      burst(0.03, 'highpass', 2800, 0.8, 0.9 * vol);
      ping(3600 + Math.random() * 600, 0.035, 0.25 * vol);
    } else if (kind === 'flick') { // fingernail snap
      burst(0.025, 'bandpass', 1800, 1.5, 0.8 * vol);
    } else if (kind === 'tap') {
      burst(0.03, 'bandpass', 900, 2, 0.4 * vol);
    } else if (kind === 'cheer' || kind === 'ooh') { // a room of voices: many detuned formant bursts
      const n = kind === 'cheer' ? 9 : 4, len = kind === 'cheer' ? 1.6 : 0.7;
      for (let i = 0; i < n; i++) {
        const st = now + Math.random() * 0.25, dur = len * (0.6 + Math.random() * 0.4);
        const src = a.createBufferSource(); src.buffer = this.noise; src.loop = true;
        const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6;
        const f0 = 500 + Math.random() * 700;
        f.frequency.setValueAtTime(f0, st); f.frequency.linearRampToValueAtTime(f0 * (kind === 'cheer' ? 1.4 : 0.8), st + dur);
        const g = a.createGain(), peak = (kind === 'cheer' ? 0.22 : 0.12) * vol;
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(peak, st + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
        src.connect(f).connect(g).connect(out); src.start(st); src.stop(st + dur + 0.05);
      }
    } else if (kind === 'clap') { // a room clapping on the beat
      for (let i = 0; i < 6; i++) {
        const st = now + Math.random() * 0.03, src = a.createBufferSource(); src.buffer = this.noise;
        const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200 + Math.random() * 900; f.Q.value = 1.2;
        const g = a.createGain(); g.gain.setValueAtTime(0.35 * vol, st); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.05);
        src.connect(f).connect(g).connect(out); src.start(st, Math.random() * 0.1, 0.07);
      }
    } else if (kind === 'whoosh') { // slow-motion swell
      const src = a.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(300, now); f.frequency.exponentialRampToValueAtTime(1600, now + 0.5);
      const g = a.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.3 * vol, now + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      src.connect(f).connect(g).connect(out); src.start(now); src.stop(now + 0.65);
    } else if (kind === 'popper') { // party popper bang + paper crackle
      burst(0.08, 'lowpass', 900, 0.7, 1.0 * vol);
      burst(0.05, 'highpass', 3000, 0.7, 0.6 * vol);
      for (let i = 1; i < 6; i++) setTimeout(() => this.sound('tap', 0.25), 60 + i * 45);
    } else if (kind === 'drop') { // quiet floor drop
      burst(0.14, 'lowpass', 500, 0.7, 0.5 * vol);
      burst(0.04, 'bandpass', 2200, 2, 0.15 * vol);
    }
  }
}
