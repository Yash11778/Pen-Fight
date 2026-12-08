// Frame-rate check on an emulated phone (CPU throttled), or a laptop with DESKTOP=1.
// Usage: node scripts/phone-fps.mjs [baseURL] [cpuThrottle]
import {chromium} from '@playwright/test';
const base=process.argv[2]||'http://127.0.0.1:3100', rate=Number(process.argv[3]||4);
const browser=await chromium.launch({channel:'chrome'});
const desktop=!!process.env.DESKTOP;
const ctx=await browser.newContext(desktop?{viewport:{width:1440,height:900},deviceScaleFactor:2}:{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true});
const page=await ctx.newPage();
const cdp=await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate',{rate});
await page.goto(base);
await page.waitForFunction(()=>window.__penFight);
await page.evaluate(()=>window.__penFight.start(['ballpoint','fountain']));
await page.waitForFunction(()=>window.__penFight.phase==='aim',null,{timeout:30000});
const sample=(ms)=>page.evaluate(ms=>new Promise(res=>{const f=[];let last=performance.now();const end=last+ms;
  function step(t){f.push(t-last);last=t;if(t<end)requestAnimationFrame(step);else{f.sort((a,b)=>a-b);res({fps:+(1000/(f.reduce((a,b)=>a+b)/f.length)).toFixed(1),p95ms:+f[Math.floor(f.length*.95)].toFixed(1)});}}
  requestAnimationFrame(step);}),ms);
const aiming=await sample(3000);
await page.evaluate(()=>{const g=window.__penFight;const t=g.penViews[0].pen.body.translation();g.shoot({x:t.x+0.03,z:t.z},{x:0.2,z:-0.98},0.6);});
const moving=await sample(2500);
const dpr=await page.evaluate(()=>window.__penFight.renderer.getPixelRatio());
console.log(JSON.stringify({device:desktop?'laptop':'phone',cpuThrottle:rate,aiming,moving,finalPixelRatio:dpr}));
await browser.close();
