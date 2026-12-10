// Home screen frame rate on a phone-sized viewport with a 4x CPU slowdown. usage: node scripts/home-perf.mjs [url]
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await p.goto(process.argv[2] || 'http://localhost:3033'); await p.waitForFunction(() => window.__penFight?.school); await p.waitForTimeout(3000);
console.log(JSON.stringify(await p.evaluate(async () => { const g = window.__penFight; let f = 0; const t0 = performance.now(); await new Promise((r) => { const tick = () => { f++; performance.now() - t0 < 3000 ? requestAnimationFrame(tick) : r(); }; requestAnimationFrame(tick); }); return { fps: +(f / ((performance.now() - t0) / 1000)).toFixed(1), calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles }; })));
await b.close();
