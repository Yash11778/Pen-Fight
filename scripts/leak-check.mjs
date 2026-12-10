// Starts and leaves several matches and reports GPU textures/geometries. usage: node scripts/leak-check.mjs [url]
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
await p.goto(process.argv[2] || 'http://localhost:5173'); await p.waitForFunction(() => window.__penFight?.audience);
const mem = () => p.evaluate(() => ({ ...window.__penFight.renderer.info.memory }));
const out = [];
for (let i = 0; i < 6; i++) {
  await p.evaluate(() => { const g = window.__penFight; g.start(['ballpoint', 'gel']); });
  await p.waitForTimeout(400);
  await p.evaluate(() => window.__penFight.toMenu());
  await p.waitForTimeout(300);
  out.push(await mem());
}
console.log(JSON.stringify(out));
await b.close();
