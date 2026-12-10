// Measures the music level on the menu and in a match, and renders a 25 s sample to review/music-sample.wav.
// usage: node scripts/music-check.mjs [url]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage(); const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.goto(process.argv[2] || 'http://localhost:3033'); await p.waitForFunction(() => window.__penFight?.school);
await p.mouse.click(5, 5); // a user gesture unlocks audio
await p.evaluate(() => { const g = window.__penFight; g.unlockAudio(); g.audio.resume(); const a = g.audio.createAnalyser(); a.fftSize = 2048; g.music.out.connect(a); window.__an = a; });
const rms = () => p.evaluate(async () => { const a = window.__an, d = new Float32Array(a.fftSize); let s = 0, n = 0; for (let k = 0; k < 20; k++) { a.getFloatTimeDomainData(d); for (const v of d) { s += v * v; n++; } await new Promise((r) => setTimeout(r, 100)); } return +Math.sqrt(s / n).toFixed(4); });
await p.waitForTimeout(4000);
const menu = await rms();
await p.evaluate(() => window.__penFight.start(['ballpoint', 'gel'])); await p.waitForTimeout(4000);
const match = await rms();
await p.evaluate(() => { window.__penFight.muted = true; }); await p.waitForTimeout(3500);
const muted = await rms();
// offline render of the same generator, for listening (needs the Vite dev server for /src imports)
const dev = await b.newPage();
await dev.goto('http://localhost:5173').catch(() => {});
const wav = await dev.evaluate(async () => {
  const { Music } = await import('/src/music.js');
  const sr = 44100, secs = 25, ctx = new OfflineAudioContext(2, sr * secs, sr);
  const m = new Music(ctx); clearInterval(m.timer); m.out.gain.value = 0.55;
  // run the scheduler over the whole clip at once
  while (m.chordAt < secs) { m.pad(m.chordAt, [[0, 4, 7, 14], [-3, 4, 9, 12], [-5, 2, 7, 11], [-3, 0, 4, 9]][m.chord % 4], 8); m.chordAt += 8; m.chord++; }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
  while (m.next < secs - 2) { if (Math.random() < 0.62) m.pluck(m.next, 62 + SCALE[Math.floor(Math.random() * 8)], 0.6 + Math.random() * 0.4); m.next += [0.6, 0.9, 1.2, 0.6][Math.floor(Math.random() * 4)]; }
  while (m.birdAt < secs - 1) { m.bird(m.birdAt); m.birdAt += 4 + Math.random() * 7; }
  const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
  const out = new DataView(new ArrayBuffer(44 + n * 4)); const w = (o, str) => [...str].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 4, true);
  let peak = 0; for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(L[i])); out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  const u = new Uint8Array(out.buffer); let bin = ''; for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return { b64: btoa(bin), peak };
}).catch((e) => ({ error: e.message }));
if (wav.b64) { fs.writeFileSync('review/music-sample.wav', Buffer.from(wav.b64, 'base64')); console.log('sample peak', wav.peak.toFixed(3)); } else console.log('sample skipped', wav.error);
console.log(JSON.stringify({ menu, match, muted, errors }));
await b.close();
