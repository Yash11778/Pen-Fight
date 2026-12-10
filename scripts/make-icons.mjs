// Renders public/logo.svg into the PNG favicons and app icons. usage: node scripts/make-icons.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const svg = fs.readFileSync('public/logo.svg', 'utf8');
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
for (const [name, size, pad] of [['favicon-48.png', 48, 0], ['apple-touch-icon.png', 180, 0], ['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 0.1], ['logo-preview.png', 256, 0]]) {
  await p.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - pad * 2));
  const src = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  await p.setContent(`<html><body style="margin:0;width:${size}px;height:${size}px;overflow:hidden;background:${pad ? '#1b2b21' : 'transparent'}"><img src="${src}" style="display:block;position:absolute;left:${(size - inner) / 2}px;top:${(size - inner) / 2}px;width:${inner}px;height:${inner}px"></body></html>`);
  await p.waitForFunction(() => document.querySelector('img').complete);
  await p.locator('body').screenshot({ path: name === 'logo-preview.png' ? 'review/logo-preview.png' : `public/${name}`, omitBackground: !pad });
}
await b.close();
