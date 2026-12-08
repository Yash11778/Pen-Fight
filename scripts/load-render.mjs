// Run alongside "npm run load" on the same dedicated test service.
import { chromium, expect } from '@playwright/test';
const base = process.argv[2] || 'http://127.0.0.1:3000';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const mobile = await browser.newPage({
    viewport: { width: 393, height: 852 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  });
  const peer = await browser.newPage();
  await mobile.goto(base);
  await peer.goto(base);
  await mobile.getByRole('button', { name: 'Friends' }).tap();
  await mobile.getByText('Create room').tap();
  await mobile.getByText('Copy code').waitFor();
  const code = (await mobile.locator('h1').innerText()).split(' ').pop();
  await peer.getByText('Friends', { exact: true }).click();
  await peer.getByText('Join room').click();
  await peer.getByLabel('Room code').fill(code);
  await peer.getByText('Join match').click();
  await mobile.getByLabel('Your pen').selectOption('fountain');
  await peer.getByLabel('Your pen').selectOption('ballpoint');
  await mobile.getByText('Ready', { exact: true }).tap();
  await peer.getByText('Ready', { exact: true }).click();
  await mobile.getByText('Your turn', { exact: true }).waitFor();
  await mobile.evaluate(() => {
    window.frameSamples = { aim: [], camera: [], collision: [] };
    window.samplePhase = '';
    let previous = performance.now();
    function record(now) {
      if (window.samplePhase)
        window.frameSamples[window.samplePhase].push(now - previous);
      previous = now;
      requestAnimationFrame(record);
    }
    requestAnimationFrame(record);
  });
  await mobile.evaluate(() => (window.samplePhase = 'camera'));
  await mobile.setViewportSize({ width: 852, height: 393 });
  await mobile.waitForTimeout(700);
  await mobile.setViewportSize({ width: 393, height: 852 });
  await mobile.waitForTimeout(700);
  await mobile.evaluate(() => (window.samplePhase = ''));
  const [start, end] = await mobile.evaluate(() => {
    const g = window.__penFight,
      p = g.penViews[0].group.position.clone();
    p.x += 0.015;
    const screen = (v) => {
      v.project(g.camera);
      return {
        x: ((1 + v.x) * innerWidth) / 2,
        y: ((1 - v.y) * innerHeight) / 2,
      };
    };
    const start = screen(p.clone());
    p.x -= 0.083;
    p.z += 0.183;
    return [start, screen(p)];
  });
  const cdp = await mobile.context().newCDPSession(mobile);
  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await touch('touchStart', [start]);
  await mobile.evaluate(() => (window.samplePhase = 'aim'));
  for (let i = 1; i <= 30; i++) {
    await touch('touchMove', [
      {
        x: start.x + ((end.x - start.x) * i) / 30,
        y: start.y + ((end.y - start.y) * i) / 30,
      },
    ]);
    await mobile.waitForTimeout(16);
  }
  await expect(mobile.locator('.force-label')).toBeVisible();
  await mobile.evaluate(() => (window.samplePhase = 'collision'));
  await touch('touchEnd', []);
  await mobile.waitForFunction(() => window.__penFight.phase === 'over');
  await mobile.evaluate(() => (window.samplePhase = ''));
  await expect(mobile.getByText('You win!')).toBeVisible();
  const frames = await mobile.evaluate(() => window.frameSamples);
  for (const [phase, samples] of Object.entries(frames)) {
    const sorted = samples.filter((n) => n > 0).sort((a, b) => a - b);
    console.log(phase, {
      frames: sorted.length,
      avgFPS: Math.round(
        (1000 * sorted.length) / sorted.reduce((a, b) => a + b),
      ),
      p95ms: sorted[Math.ceil(0.95 * sorted.length) - 1],
    });
  }
} finally {
  await browser.close();
}
