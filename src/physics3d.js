// Pen Fight 3D physics (Rapier). Units: metres, kilograms, seconds.
// Tabletop surface is the plane y = 0. Player 1 sits at +z, Player 2 at -z.
let RAPIER;

export const SETTINGS = {
  bench: { w: 0.55, d: 1.2, thick: 0.035, edgeRadius: 0.005, floorY: -0.76 },
  step: 1 / 60, // one game frame
  substeps: 4, // physics steps per frame (1/240 s each) — keeps thin pens from tunnelling
  gravity: -9.81,

  force: {
    maxPull: 0.115, // metres of drag on the tabletop for 100% force
    cancelPull: 0.012, // release closer than this to the start = cancel
    curve: 1.0, // speed ∝ force^curve: low end gentle, top end strong
    maxSpeed: 1.55, // launch speed (m/s) at 100% for a pen of refMass
    refMass: 0.010, // the gel pen
    massExponent: 0.5, // heavier pens launch slower: × (refMass/mass)^this
  },

  material: {
    wood: { friction: 0.2, restitution: 0.15 },
    pen: { friction: 0.2, restitution: 0.7 },
    linearDamping: 0.15,
    angularDamping: 0.9, // tames endless rolling / spinning
  },

  rollDamping: 0.12, // per-substep loss of roll about the pen's own axis while on the wood (hex-ish barrel feel)
  settle: { speed: 0.008, spin: 0.15, frames: 14, maxSeconds: 8 },
  fallY: -0.03, // pen centre this far below the tabletop = eliminated
};

export const PENS = {
  ballpoint: { id: 'ballpoint', name: 'Clear Ballpoint', blurb: 'Light & quick', weight: 'Light', length: 0.148, radius: 0.0052, mass: 0.006 },
  gel: { id: 'gel', name: 'Black Gel', blurb: 'Balanced, rubber grip', weight: 'Medium', length: 0.152, radius: 0.0062, mass: 0.010 },
  roller: { id:'roller', name:'Copper Roller', blurb:'Compact counter-attacker', weight:'Medium', length:.132, radius:.006, mass:.014 },
  fineliner: { id:'fineliner', name:'Mint Fineliner', blurb:'Long reach, light touch', weight:'Light', length:.168, radius:.0048, mass:.008 },
  fountain: { id: 'fountain', name: 'Metal Fountain', blurb: 'Heavy hitter', weight: 'Heavy', length: 0.140, radius: 0.0068, mass: 0.022 },
};

const tradeoffs = {
  ballpoint: ['Fast repositioning with a gentle flick', 'Light body is easier to push off'],
  gel: ['Middle-weight all-rounder', 'Less reach than the fineliner, less impact than metal'],
  fountain: ['High momentum and resistance to light hits', 'Slow repositioning and a short body'],
  roller: ['Compact body offers a smaller target', 'Short reach makes glancing hits harder'],
  fineliner: ['Long barrel gives more reach for contact', 'Long exposed ends are vulnerable to spin'],
};
for (const [id, pen] of Object.entries(PENS)) [pen.strength, pen.weakness] = tradeoffs[id];

export const PLAYER_COLORS = ['#ff4d4d', '#2f7dff'];
export const PLAYER_NAMES = ['Player 1', 'Player 2'];

let ready = null;
export const initPhysics = () => (ready ||= import('@dimforge/rapier3d-compat').then(async module=>{RAPIER=module.default;await RAPIER.init();}));

// capsule axis is local Y in Rapier; rotate it onto local X (pen length axis)
const Y_TO_X = { x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 };

function yawQuat(a) {
  return { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) };
}

export function clipOffset(spec) {
  // the clip sits on the cap end, raised on the barrel's +y side
  return { x: -spec.length / 2 + 0.028, y: spec.radius + 0.0009, z: 0 };
}

export function createMatch(picks) {
  const S = SETTINGS, B = S.bench, M = S.material;
  const world = new RAPIER.World({ x: 0, y: S.gravity, z: 0 });
  world.timestep = S.step / S.substeps;
  world.lengthUnit = 0.01; // pens are centimetre-scale: tighten solver tolerances
  const events = new RAPIER.EventQueue(true);

  // bench top with real thickness and rounded edges, open on all sides
  const r = B.edgeRadius;
  const bench = world.createCollider(
    RAPIER.ColliderDesc.roundCuboid(B.w / 2 - r, B.thick / 2 - r, B.d / 2 - r, r)
      .setTranslation(0, -B.thick / 2, 0)
      .setFriction(M.wood.friction).setRestitution(M.wood.restitution)
  );
  const floor = world.createCollider(
    RAPIER.ColliderDesc.cuboid(5, 0.05, 5).setTranslation(0, B.floorY - 0.05, 0).setFriction(0.6).setRestitution(0.2)
  );

  // the students' seat planks beside the bench (a falling pen may land on one)
  const seats = [-1, 1].map((sz) => world.createCollider(
    RAPIER.ColliderDesc.cuboid(B.w / 2, 0.015, 0.13).setTranslation(0, B.floorY + 0.42, sz * (B.d / 2 + 0.3))
      .setFriction(0.5).setRestitution(0.2)
  ));
  const dropHandles = new Set([floor.handle, ...seats.map((c) => c.handle)]);

  const starts = [
    { x: -0.03, z: 0.4, a: 0.08 },
    { x: 0.03, z: -0.4, a: Math.PI - 0.1 },
  ];
  const pens = picks.map((type, i) => {
    const spec = PENS[type];
    const st = starts[i];
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(st.x, spec.radius + 0.0005, st.z)
        .setRotation(yawQuat(st.a))
        .setSoftCcdPrediction(0.02)
        .setCanSleep(false)
        .setLinearDamping(M.linearDamping)
        .setAngularDamping(M.angularDamping)
    );
    const barrel = world.createCollider(
      RAPIER.ColliderDesc.capsule(spec.length / 2 - spec.radius, spec.radius)
        .setRotation(Y_TO_X)
        .setMass(spec.mass * 0.96)
        .setFriction(M.pen.friction).setRestitution(M.pen.restitution)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS),
      body
    );
    const c = clipOffset(spec);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.019, 0.0009, 0.0014)
        .setTranslation(c.x, c.y, c.z)
        .setMass(spec.mass * 0.04)
        .setFriction(M.pen.friction).setRestitution(0.2),
      body
    );
    return { player: i, type, spec, body, barrel, fallen: false };
  });

  return {
    world, events, pens, bench, floor, dropHandles,
    result: null, stillFrames: 0, movingFrames: 0, collisions: [],
  };
}

/** Pull vector on the tabletop (start − now) → force fraction and direction. */
export function shotFromPull(pull) {
  const F = SETTINGS.force;
  const d = Math.hypot(pull.x, pull.z);
  return {
    fraction: Math.min(1, d / F.maxPull),
    dir: d > 0 ? { x: pull.x / d, z: pull.z / d } : { x: 0, z: 0 },
    cancelled: d < F.cancelPull,
  };
}

export function launchSpeed(spec, fraction) {
  const F = SETTINGS.force;
  return F.maxSpeed * Math.pow(fraction, F.curve) * Math.pow(F.refMass / spec.mass, F.massExponent);
}

/** Flick: horizontal impulse applied at contact point (x,z) at the barrel's axis height. */
export function fire(match, player, contact, dir, fraction) {
  const pen = match.pens[player];
  const b = pen.body;
  const t = b.worldCom ? b.worldCom() : b.translation();
  // contact offset measured along the pen axis from the centre of mass, so a mid flick slides
  const ax = penAxis(b);
  const s = (contact.x - t.x) * ax.x + (contact.z - t.z) * ax.z;
  const J = launchSpeed(pen.spec, fraction) * pen.spec.mass;
  b.wakeUp();
  b.applyImpulseAtPoint({ x: dir.x * J, y: 0, z: dir.z * J }, { x: t.x + ax.x * s, y: t.y, z: t.z + ax.z * s }, true);
  match.stillFrames = 0;
  match.movingFrames = 0;
}

export function penAxis(body) {
  const q = body.rotation();
  // rotate (1,0,0) by q
  return { x: 1 - 2 * (q.y * q.y + q.z * q.z), y: 2 * (q.x * q.y + q.w * q.z), z: 2 * (q.x * q.z - q.w * q.y) };
}

function dampRoll(pen) {
  const b = pen.body;
  const y = b.translation().y;
  if (y < 0 || y > pen.spec.radius + 0.003) return; // only while lying on the wood
  const a = penAxis(b), w = b.angvel();
  const k = (w.x * a.x + w.y * a.y + w.z * a.z) * SETTINGS.rollDamping;
  b.setAngvel({ x: w.x - a.x * k, y: w.y - a.y * k, z: w.z - a.z * k }, true);
}

/** Advance one frame. Returns { falls, settled }. */
export function stepMatch(match) {
  const S = SETTINGS;
  const falls = [];
  for (let i = 0; i < S.substeps; i++) {
    for (const p of match.pens) if (!p.fallen) dampRoll(p);
    match.world.step(match.events);
    match.events.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const c1 = match.world.getCollider(h1), c2 = match.world.getCollider(h2);
      const b1 = c1?.parent(), b2 = c2?.parent();
      const v1 = b1 ? b1.linvel() : { x: 0, y: 0, z: 0 };
      const v2 = b2 ? b2.linvel() : { x: 0, y: 0, z: 0 };
      const speed = Math.hypot(v1.x - v2.x, v1.y - v2.y, v1.z - v2.z);
      const floorHit = match.dropHandles.has(h1) || match.dropHandles.has(h2);
      const benchHit = h1 === match.bench.handle || h2 === match.bench.handle;
      const p = (b1 && b1.isDynamic() ? b1 : b2).translation();
      match.collisions.push({ kind: floorHit ? 'floor' : benchHit ? 'bench' : 'pen', speed, x: p.x, y: p.y, z: p.z });
    });
    const crossed = match.pens.filter((p) => !p.fallen && p.body.translation().y < S.fallY);
    for (const p of crossed) p.fallen = true;
    falls.push(...crossed);
    if (crossed.length && !match.result) {
      match.result = crossed.length >= 2 ? { draw: true } : { winner: 1 - crossed[0].player };
    }
  }
  match.movingFrames++;
  const st = S.settle;
  const still = match.pens.filter((p) => !p.fallen).every((p) => {
    const v = p.body.linvel(), w = p.body.angvel();
    return p.body.isSleeping() || (Math.hypot(v.x, v.y, v.z) < st.speed && Math.hypot(w.x, w.y, w.z) < st.spin);
  });
  match.stillFrames = still ? match.stillFrames + 1 : 0;
  const settled = match.stillFrames >= st.frames || match.movingFrames > st.maxSeconds / S.step;
  return { falls, settled };
}
