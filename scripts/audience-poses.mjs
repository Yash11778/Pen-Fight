// Close-ups of faces and the audience reaction poses. usage: node scripts/audience-poses.mjs <prefix>
import { chromium } from '@playwright/test';
const prefix = process.argv[2] || 'pose';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('http://localhost:3033'); await p.waitForFunction(() => window.__penFight?.audience);
await p.waitForFunction(() => window.__penFight.audience.kids.some((k) => k.model), {}, { timeout: 20000 }).catch(() => console.log("no models"));
await p.addStyleTag({ content: '.home-menu,.overlay,.hud,.banner{display:none!important}' });
const cam = (pos, tgt) => p.evaluate(([pos, tgt]) => { const g = window.__penFight; g.updateCamera = () => {}; g.audience.noHide = true; g.camera.position.set(...pos); g.camera.lookAt(...tgt); g.camera.fov = 40; g.camera.updateProjectionMatrix(); g.renderer.shadowMap.needsUpdate = true; }, [pos, tgt]);
const kid = (i) => p.evaluate((i) => { const k = window.__penFight.audience.kids[i].root; const v = k.position.clone(); return [v.x, v.y, v.z, k.rotation.y]; }, i);
for (const i of [0, 1, 3, 8]) {
  const [x, y, z] = await kid(i); const s = await p.evaluate((i) => window.__penFight.audience.kids[i].root.scale.x, i);
  const hy = y + 1.465 * s, d = Math.hypot(x, z * 0.7), fx = -x / d, fz = -z * 0.7 / d;
  await cam([x + fx * 0.5, hy + 0.03, z + fz * 0.5], [x, hy, z]);
  await p.waitForTimeout(400); await p.screenshot({ path: `review/audience/${prefix}-face${i}.png` });
}
await cam([0.05, 0.75, 0.45], [0, 0.45, -1.2]);
for (const [name, fn, wait] of [['cheer', 'a.cheer(1)', 600], ['gasp', 'a.gasp()', 700], ['groan', 'a.celebrate(1)', 700], ['clap', '0', 3000]]) {
  await p.evaluate((fn) => { const a = window.__penFight.audience; eval(fn); }, fn);
  await p.waitForTimeout(wait); await p.screenshot({ path: `review/audience/${prefix}-${name}.png` });
}
const gap = await p.evaluate(() => window.__penFight.audience.kids.map((k) => { const a = k.arms.map((x) => x.wr.getWorldPosition(new (x.wr.position.constructor)())); return +a[0].distanceTo(a[1]).toFixed(3); }));
console.log('hand gap during clap (m):', gap.join(' '));
await b.close();
