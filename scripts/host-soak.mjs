// Optional start command for a dedicated single-instance capacity deployment.
// Game and driver are separate Node processes. Keep serving when the driver exits.
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { performance } from 'node:perf_hooks';
await import('../server.mjs');
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
await sleep(1500);
let start, before;
let peakRSS = 0;
const sample = setInterval(() => {
  if (before) peakRSS = Math.max(peakRSS, process.memoryUsage.rss());
}, 1000);
const driver = spawn(process.execPath, ['scripts/load.mjs', base], {
  stdio: ['inherit','inherit','inherit','ipc'],
});
driver.on('message', (message) => {
  if (message.type === 'load-start') {
    start = performance.now();
    before = process.cpuUsage();
  }
});
driver.on('close', (code) => {
  clearInterval(sample);
  const usage = before && process.cpuUsage(before);
  console.log(
    'Regional capacity run',
    JSON.stringify({
      code,
      region: process.env.RENDER_REGION || 'local',
      commit: process.env.RENDER_GIT_COMMIT,
      serverMeanCPUPercent: usage && +(
        (usage.user + usage.system) /
        (10 * (performance.now() - start))
      ).toFixed(1),
      serverPeakRSSMiB: +(peakRSS / (1024 * 1024)).toFixed(1),
    }),
  );
});
