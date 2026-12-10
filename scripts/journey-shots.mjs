// Frames along the walk from the school gate into the classroom. usage: node scripts/journey-shots.mjs <prefix>
import { chromium } from '@playwright/test';
const pre = process.argv[2] || 'walk';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('http://localhost:5173'); await p.waitForFunction(() => window.__penFight?.school);
await p.addStyleTag({ content: '.home-menu,.overlay,.journey,.hud{display:none!important}' });
for (const u of [0.25, 0.5, 0.7, 0.85]) {
  await p.evaluate((u) => { const s = window.__penFight.school; s.mode = 'journey'; s.elapsed = 10 * u; s.done = null; }, u);
  await p.waitForTimeout(250); await p.screenshot({ path: `review/home/${pre}-${u}.png` });
  await p.evaluate(() => { window.__penFight.school.mode = 'home'; });
}
await b.close();
