// Girls from behind and the side, to check the plait. usage: node scripts/plait-shot.mjs <prefix>
import { chromium } from '@playwright/test';
const pre = process.argv[2] || 'plait';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('http://localhost:5173'); await p.waitForFunction(() => window.__penFight?.audience);
await p.waitForFunction(() => window.__penFight.audience.kids.some((k) => k.model), {}, { timeout: 30000 });
await p.addStyleTag({ content: '.home-menu,.overlay,.hud,.banner{display:none!important}' });
const girls = await p.evaluate(() => window.__penFight.audience.kids.map((k, i) => k.look.girl ? i : -1).filter((i) => i >= 0));
for (const [n, ang] of [['back', Math.PI], ['side', Math.PI / 2]]) {
  await p.evaluate(([i, ang]) => { const g = window.__penFight, k = g.audience.kids[i].root; g.updateCamera = () => {}; g.audience.noHide = true;
    const f = k.rotation.y + ang, r = 1.3; g.camera.position.set(k.position.x + Math.sin(f) * r, k.position.y + 1.3, k.position.z + Math.cos(f) * r); g.camera.lookAt(k.position.x, k.position.y + 1.1, k.position.z); g.camera.fov = 45; g.camera.updateProjectionMatrix(); }, [girls[0], ang]);
  await p.waitForTimeout(400); await p.screenshot({ path: `review/audience/${pre}-${n}.png` });
}
await b.close();
