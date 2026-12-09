// Crowd reactions to hits from each side and at the end of a match. usage: node scripts/react-shots.mjs <prefix>
import { chromium } from '@playwright/test';
const pre = process.argv[2] || 'react';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto('http://localhost:5173'); await p.waitForFunction(() => window.__penFight?.audience);
await p.waitForFunction(() => window.__penFight.audience.kids.some((k) => k.model), {}, { timeout: 30000 });
await p.addStyleTag({ content: '.home-menu,.overlay,.hud,.banner{display:none!important}' });
await p.evaluate(() => { const g = window.__penFight; g.updateCamera = () => {}; g.audience.noHide = true; g.camera.position.set(2.6, 1.7, 0); g.camera.lookAt(0, 0.9, 0); g.camera.fov = 60; g.camera.updateProjectionMatrix(); });
const shots = [['hit-side1', 'a.cheer(0.7, 1)', 450], ['hit-side2', 'a.reset(); a.cheer(0.7, -1)', 450], ['end-early', 'a.reset(); a.celebrate(1)', 2200], ['end-late', '0', 2500]];
for (const [n, fn, wait] of shots) {
  await p.evaluate((fn) => { const a = window.__penFight.audience; eval(fn); }, fn);
  await p.waitForTimeout(wait); await p.screenshot({ path: `review/audience/${pre}-${n}.png` });
}
console.log(JSON.stringify({ errors }));
await b.close();
