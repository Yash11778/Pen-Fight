// Run only against a dedicated test service: Quick Match uses its real queue.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import WebSocket from 'ws';
import { setTimeout as sleep } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';

const base = new URL(process.argv[2] || 'http://127.0.0.1:3000');
const duration = Number(process.env.LOAD_SECONDS || 600);
const count = Number(process.env.LOAD_MATCHES || 25);
const endpoint = new URL('/play', base);
endpoint.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
assert.ok(
  Number.isInteger(count) && count > 0,
  'LOAD_MATCHES must be a positive integer',
);
assert.ok(
  Number.isFinite(duration) && duration > 0,
  'LOAD_SECONDS must be positive',
);
const clients = [],
  acks = [],
  baseline = [],
  usage = [];
let reconnects = 0,
  rounds = 0,
  errors = 0;
function problem(message) {
  errors++;
  console.error(message);
}
class Player {
  constructor() {
    this.snapshots = 0;
    clients.push(this);
  }
  async open() {
    if (!this.cookie) {
      const res = await fetch(base);
      this.cookie = res.headers
        .getSetCookie()
        .find((c) => c.startsWith('penPlayer='))
        .split(';')[0];
      await res.arrayBuffer();
    }
    const ws = (this.ws = new WebSocket(endpoint, {
      headers: { Cookie: this.cookie },
    }));
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw);
      if (msg.error) {
        problem(msg.error);
        return;
      }
      if (msg.token) {
        if (
          this.id &&
          (msg.code !== this.id.code ||
            msg.seat !== this.id.seat ||
            msg.token !== this.id.token)
        )
          problem('seat changed');
        this.id = msg;
      } else if (msg.phase) {
        this.snapshots++;
        if (
          (msg.code && msg.code !== this.id.code) ||
          (msg.stream && msg.stream !== this.id.code)
        )
          problem('cross-room snapshot');
        if (this.state && msg.revision < this.state.revision)
          problem('revision regressed');
        if (
          this.pending &&
          msg.phase === 'moving' &&
          msg.revision === this.pending.rev + 1
        ) {
          this.pending.samples.push(performance.now() - this.pending.time);
          this.pending = null;
        }
        this.state = msg;
      }
      this.wake?.();
    });
    ws.on('close', () => {
      if (!ws.expected) problem('unexpected disconnect');
    });
    await new Promise((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    });
  }
  send(type, data = {}) {
    this.ws.send(
      JSON.stringify({ type, revision: this.state?.revision, ...data }),
    );
  }
  async until(check) {
    if (check()) return;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error('state timeout ' + JSON.stringify(this.state))),
        20000,
      );
      this.wake = () => {
        if (check()) {
          clearTimeout(timer);
          this.wake = null;
          resolve();
        }
      };
    });
  }
  async close() {
    this.ws.expected = true;
    const closed = new Promise((r) => this.ws.once('close', r));
    this.ws.close();
    await closed;
  }
}
async function pair(quick) {
  const a = new Player(),
    b = new Player();
  await Promise.all([a.open(), b.open()]);
  a.send(quick ? 'queue' : 'create');
  if (!quick) await a.until(() => a.id);
  b.send(quick ? 'queue' : 'join', { code: a.id?.code });
  await Promise.all(
    [a, b].map((p) => p.until(() => p.id && p.state?.connected.length === 2)),
  );
  assert.equal(a.id.code, b.id.code);
  const seats = [a, b].sort((left, right) => left.id.seat - right.id.seat);
  assert.deepEqual(
    seats.map((p) => p.id.seat),
    [0, 1],
  );
  return seats;
}
async function phase(pair, name, rev) {
  await Promise.all(
    pair.map((p) =>
      p.until(() => p.state?.phase === name && p.state.revision === rev),
    ),
  );
  assert.deepEqual(pair[0].state, pair[1].state);
}
async function ready(pair) {
  const rev = pair[0].state.revision;
  for (const p of pair) p.send('ready', { pick: 'gel' });
  await phase(pair, 'aim', rev + 1);
}
async function shot(pair, seat, fraction, samples, angle) {
  const p = pair[seat],
    rev = p.state.revision;
  assert.equal(p.state.turn, seat);
  const data = {
    contact: p.state.board[seat].t,
    dir: { x: Math.sin(angle), z: (seat ? -1 : 1) * Math.cos(angle) },
    fraction,
  };
  p.pending = { rev, time: performance.now(), samples };
  p.send('shot', data);
  p.send('shot', data);
  await phase(pair, seat ? 'over' : 'aim', rev + 2);
  assert.equal(p.pending, null);
  if (seat) assert.equal(p.state.result.winner, 0);
  else assert.equal(p.state.turn, 1);
}
async function round(pair, samples, index) {
  const angle = (index - 12) * 0.012;
  await shot(pair, 0, 0.07, samples, angle);
  await shot(pair, 1, 1, samples, angle);
}
async function rematch(pair) {
  const rev = pair[0].state.revision;
  pair[0].send('rematch');
  await phase(pair, 'lobby', rev + 1);
  await ready(pair);
}
async function reclaim(pair) {
  const p = pair[1],
    rev = p.state.revision;
  await p.close();
  await pair[0].until(() => !pair[0].state.connected[1]);
  p.state = null;
  await p.open();
  p.send('join', { code: p.id.code, token: p.id.token });
  await pair[0].until(() => pair[0].state.connected[1]);
  await phase(pair, 'aim', rev);
  reconnects++;
}
function percentile(nums, q) {
  return +[...nums]
    .sort((a, b) => a - b)
    [Math.ceil(nums.length * q) - 1].toFixed(2);
}
let timer;
try {
  const first = await pair(false);
  await ready(first);
  const resting = first.map((p) => p.snapshots);
  await sleep(400);
  assert.deepEqual(
    first.map((p) => p.snapshots),
    resting,
    'resting room emitted unsolicited state',
  );

  for (let i = 0; i < 10; i++) {
    await round(first, baseline, 0);
    await rematch(first);
  }
  console.log('Idle server p95 ms', percentile(baseline, 0.95));
  const pairs = [first];
  while (pairs.length < count) {
    const p = await pair(pairs.length % 2 === 1);
    await ready(p);
    pairs.push(p);
  }
  assert.equal(new Set(pairs.map((p) => p[0].id.code)).size, count);
  const start = performance.now(),
    deadline = start + duration * 1000,
    burst = [],
    gamesByRoom = [];
  process.send?.({ type: 'load-start' });
  console.log('Starting synchronized burst', new Date().toISOString());
  if (process.env.SERVER_PID)
    timer = setInterval(() => {
      const [cpu, rss] = execFileSync(
        'ps',
        ['-p', process.env.SERVER_PID, '-o', '%cpu=,rss='],
        { encoding: 'utf8' },
      )
        .trim()
        .split(/\s+/)
        .map(Number);
      usage.push([cpu, rss / 1024]);
    }, 2000);
  await Promise.all(
    pairs.map(async (p, i) => {
      let games = 0;
      do {
        if (!games) burst.push(performance.now());
        await round(p, acks, i);
        games++;
        rounds++;
        await rematch(p);
        if (games === 2) await reclaim(p);
      } while (performance.now() < deadline);
      gamesByRoom.push(games);
    }),
  );
  const p95 = percentile(acks, 0.95);
  assert.equal(acks.length, rounds * 2);
  console.log(
    JSON.stringify(
      {
        matches: count,
        seconds: (performance.now() - start) / 1000,
        burstSpreadMs: burst.at(-1) - burst[0],
        rounds,
        minGamesPerRoom: Math.min(...gamesByRoom),
        shots: acks.length,
        reconnects,
        errors,
        idleP95ms: percentile(baseline, 0.95),
        p95ms: p95,
        peakRSSMiB: usage.length ? Math.max(...usage.map((x) => x[1])) : null,
        meanCPUPercent: usage.length
          ? usage.reduce((s, x) => s + x[0], 0) / usage.length
          : null,
      },
      null,
      2,
    ),
  );
  assert.equal(errors, 0);
  assert.ok(p95 <= 150, 'shot latency exceeded target');
} finally {
  clearInterval(timer);
  for (const p of clients) {
    p.ws.expected = true;
    if (p.ws.readyState === 1 && p.id?.seat === 0) p.send('leave');
  }
  for (const p of clients) {
    p.ws.removeAllListeners('message');
    p.ws.close();
  }
}
