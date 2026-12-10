// Home screen backdrop (school exterior) on desktop and phone. usage: node scripts/home-shots.mjs <prefix> [url]
import { chromium } from '@playwright/test';
const pre = process.argv[2] || 'home', url = process.argv[3] || 'http://localhost:5173';
const b = await chromium.launch({ channel: 'chrome' });
const errors = [];
for (const [n, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp }); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url); await p.waitForFunction(() => window.__penFight?.school); await p.waitForTimeout(1500);
  await p.screenshot({ path: `review/home/${pre}-${n}.png` });
  if (n === 'desktop') {
    await p.addStyleTag({ content: '.home-menu{display:none!important}' }); await p.waitForTimeout(300);
    await p.screenshot({ path: `review/home/${pre}-${n}-clean.png` });
    const perf = await p.evaluate(async () => { const g = window.__penFight; let f = 0; const t0 = performance.now(); await new Promise((r) => { const tick = () => { f++; performance.now() - t0 < 2000 ? requestAnimationFrame(tick) : r(); }; requestAnimationFrame(tick); }); return { fps: +(f / ((performance.now() - t0) / 1000)).toFixed(1), calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }; });
    console.log(JSON.stringify(perf));
  }
  await p.close();
}
console.log(JSON.stringify({ errors }));
await b.close();
