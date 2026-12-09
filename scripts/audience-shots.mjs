// Captures fixed camera views of the audience, desks and room, plus perf counters.
// usage: node scripts/audience-shots.mjs <prefix> [url]
import { chromium } from '@playwright/test';
const prefix = process.argv[2] || 'shot', url = process.argv[3] || 'http://localhost:5173';
const out = 'review/audience/';
const views = {
  faces: [[0.15, 0.45, -0.25], [-0.4, 0.35, -1.25]],
  crowd: [[0, 0.6, 0.2], [0, 0.1, -1.2]],
  desks: [[0.4, 0.5, 0.6], [-1.8, -0.4, -1.4]],
  room: [[2.6, 1.2, 3.2], [-1, 0, -1.5]],
  window: [[0.5, 0.6, 0.5], [-4, 0.4, -1]],
};
const b = await chromium.launch({ channel: 'chrome' });
const errors = [];
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
p.on('pageerror', (e) => errors.push(String(e)));
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.goto(url); await p.waitForFunction(() => window.__penFight?.audience);
await p.waitForTimeout(1500);
const perf = {};
for (const [name, [pos, tgt]] of Object.entries(views)) {
  perf[name] = await p.evaluate(async ([pos, tgt]) => {
    const g = window.__penFight; g.updateCamera = () => {};
    g.camera.position.set(...pos); g.camera.lookAt(...tgt); g.camera.fov = 50; g.camera.updateProjectionMatrix();
    g.renderer.shadowMap.needsUpdate = true;
    const a = []; let old = performance.now(); const end = old + 1200;
    await new Promise((r) => { function f(t) { a.push(t - old); old = t; t < end ? requestAnimationFrame(f) : r(); } requestAnimationFrame(f); });
    a.sort((x, y) => x - y);
    const i = g.renderer.info.render;
    return { fps: +(1000 / (a.reduce((s, x) => s + x, 0) / a.length)).toFixed(1), p95: +a[Math.floor(a.length * 0.95)].toFixed(1), calls: i.calls, tris: i.triangles };
  }, [pos, tgt]);
  await p.screenshot({ path: `${out}${prefix}-${name}.png` });
}
perf.memory = await p.evaluate(() => ({ heapMiB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), ...window.__penFight.renderer.info.memory }));
perf.errors = errors;
console.log(JSON.stringify(perf, null, 1));
await b.close();
