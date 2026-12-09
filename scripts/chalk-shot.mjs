// Blackboard with both players' saved records. usage: node scripts/chalk-shot.mjs
import { chromium } from '@playwright/test';
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('http://localhost:5173'); await p.waitForFunction(() => window.__penFight?.audience);
await p.addStyleTag({ content: '.home-menu,.overlay,.hud,.banner{display:none!important}' });
await p.evaluate(() => { const g = window.__penFight; g.updateCamera = () => {}; g.audience.noHide = true; g.setPlayers(['Aarav', 'Meera'], [{ wins: 12, losses: 5 }, { wins: 8, losses: 9 }]); g.camera.position.set(0, 1.4, -2.2); g.camera.lookAt(0, 1.3, -4); g.camera.fov = 45; g.camera.updateProjectionMatrix(); });
await p.waitForTimeout(500); await p.screenshot({ path: 'review/audience/chalk-records.png' });
await b.close();
