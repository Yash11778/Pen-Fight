import { chromium } from '@playwright/test';
const browser = await chromium.launch({channel:'chrome'});
try {
 const page = await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
 await page.goto(process.argv[2] || 'http://127.0.0.1:5173');
 await page.getByRole('button',{name:'Play',exact:true}).click();await page.getByText('Local Two-Player').click();
 await page.getByText('Start match',{exact:true}).click();
 await page.waitForFunction(()=>window.__penFight?.phase==='aim');
 console.log(await page.evaluate(async()=>{
   const frames=[];
   let last=performance.now();
   while(frames.length<90){await new Promise(requestAnimationFrame);const now=performance.now();frames.push(now-last);last=now;}
   return {fps:Math.round(90000/frames.reduce((a,b)=>a+b)),p95ms:frames.sort((a,b)=>a-b)[85],drawCalls:window.__penFight.renderer.info.render.calls};
 }));
} finally {await browser.close();}
