import { chromium } from '@playwright/test';
const pre = process.argv[2];
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('http://localhost:5173'); await p.waitForFunction(() => window.__penFight?.audience);
await p.waitForFunction(() => window.__penFight.audience.kids.some((k) => k.model), {}, { timeout: 30000 });
await p.addStyleTag({ content: '.home-menu,.overlay,.hud,.banner{display:none!important}' });
await p.evaluate(() => { const g = window.__penFight; g.updateCamera = () => {}; g.audience.noHide = true; g.camera.position.set(0.05, 0.75, 0.45); g.camera.lookAt(0, 0.45, -1.2); g.camera.fov = 40; g.camera.updateProjectionMatrix(); });
for (const lv of [0.35, 0.7, 1.2]) {
  await p.evaluate((lv) => { const a = window.__penFight.audience; a.reset(); a.excite = 0; a.cheer(lv); }, lv);
  await p.waitForTimeout(350); await p.screenshot({ path: `review/audience/${pre}-hit${lv}.png` });
}
await b.close();
