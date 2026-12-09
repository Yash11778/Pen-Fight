// Gameplay screenshots from both local seats on desktop and a 360px phone, plus frame timing
// while aiming and during a hit. usage: node scripts/seat-shots.mjs <prefix>
import { chromium } from '@playwright/test';
const prefix = process.argv[2] || 'seat', out = 'review/audience/';
const b = await chromium.launch({ channel: 'chrome' });
const result = {};
for (const [name, opts] of [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone', { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }]]) {
  const p = await b.newPage(opts), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  if (name === 'phone') { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  await p.goto('http://localhost:3033'); await p.waitForFunction(() => window.__penFight);
  await p.waitForFunction(() => window.__penFight.audience.kids.some((k) => k.model), {}, { timeout: 30000 }).catch(() => errors.push('models did not load'));
  await p.evaluate(() => window.__penFight.start(['roller', 'fineliner'])); await p.waitForFunction(() => window.__penFight.phase === 'aim');
  await p.waitForTimeout(2500);
  const sample = (ms) => p.evaluate((ms) => new Promise((res) => { const a = []; let o = performance.now(); const end = o + ms; function f(t) { a.push(t - o); o = t; t < end ? requestAnimationFrame(f) : (a.sort((x, y) => x - y), res({ fps: +(1000 / (a.reduce((s, x) => s + x, 0) / a.length)).toFixed(1), p95: +a[Math.floor(a.length * 0.95)].toFixed(1), calls: window.__penFight.renderer.info.render.calls, tris: window.__penFight.renderer.info.render.triangles })); } requestAnimationFrame(f); }), ms);
  result[name] = { aim: await sample(2500) };
  await p.screenshot({ path: `${out}${prefix}-${name}-seat1.png` });
  const point = () => p.evaluate(() => { const g = window.__penFight, r = g.renderer.domElement.getBoundingClientRect(), v = g.penViews[g.turn].group.position.clone().project(g.camera); return { x: r.left + (v.x + 1) * r.width / 2, y: r.top + (1 - v.y) * r.height / 2 }; });
  let v = await point(); await p.mouse.move(v.x, v.y); await p.mouse.down(); await p.mouse.move(v.x, v.y + 70, { steps: 8 }); await p.mouse.up();
  result[name].motion = await sample(2000);
  await p.waitForFunction(() => window.__penFight.phase === 'aim' || window.__penFight.phase === 'over', {}, { timeout: 25000 });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}${prefix}-${name}-seat2.png` });
  result[name].reaction = await p.evaluate(() => { const g = window.__penFight; g.audience.celebrate(1); return 1; }) && await sample(2500);
  await p.screenshot({ path: `${out}${prefix}-${name}-celebrate.png` });
  result[name].heapMiB = await p.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));
  result[name].errors = errors;
  await p.close();
}
console.log(JSON.stringify(result, null, 1));
await b.close();
