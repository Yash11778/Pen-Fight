// Two signed-in players finish an online match; checks names are shared and stats recorded.
import WebSocket from 'ws';
const base = process.argv[2] || 'http://127.0.0.1:3000';
const api = async (path, body, token) => (await fetch(base + '/api/' + path, { method: body ? 'POST' : 'GET',
  headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) })).json();
const id = Date.now().toString(36).slice(-5);
const a = await api('register', { username: 'ta_' + id, pin: '4321' }), b = await api('register', { username: 'tb_' + id, pin: '4321' });
async function player(token) {
  const res = await fetch(base + '/'); const cookie = res.headers.get('set-cookie').split(';')[0];
  const ws = new WebSocket(base.replace('http', 'ws') + '/play', { headers: { cookie } });
  const msgs = []; ws.on('message', (d) => msgs.push(JSON.parse(d)));
  await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ type: 'hello', auth: token }));
  return { ws, msgs, last: () => msgs.filter((m) => m.board || m.phase).at(-1), send: (m) => ws.send(JSON.stringify(m)) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const A = await player(a.token); A.send({ type: 'create' }); await sleep(300);
const code = A.msgs.find((m) => m.code).code;
const B = await player(b.token); B.send({ type: 'join', code }); await sleep(300);
A.send({ type: 'ready', pick: 'gel', revision: A.last().revision }); await sleep(100);
B.send({ type: 'ready', pick: 'gel', revision: B.last().revision }); await sleep(400);
const s = A.last(); console.log('names in room:', s.names);
// seat 0 flicks its own pen off the side: seat 1 wins
const t = s.board[0].t; A.send({ type: 'shot', contact: { x: t.x, z: t.z }, dir: { x: 1, z: 0 }, fraction: 1, revision: s.revision });
for (let i = 0; i < 40 && A.last().phase !== 'over'; i++) await sleep(250);
console.log('phase:', A.last().phase, 'result:', JSON.stringify(A.last().result));
await sleep(500);
const ma = await api('me', null, a.token), mb = await api('me', null, b.token);
console.log('A', ma.profile.stats.wins, 'W', ma.profile.stats.losses, 'L | B', mb.profile.stats.wins, 'W', mb.profile.stats.losses, 'L');
console.log('leaderboard:', (await api('leaderboard')).players.map((p) => p.username + ':' + p.wins).join(', '));
A.ws.close(); B.ws.close();
