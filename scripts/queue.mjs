import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome'});
const base=process.argv[2]||'http://127.0.0.1:3000';
async function home(context){
 const page=await context.newPage();await page.goto(base);return page;
}
async function queue(page){
 await page.getByRole('button',{name:'Play',exact:true}).click();
 await page.getByRole('button',{name:'Quick Match'}).click();
}
try{
 const left=await browser.newContext(),right=await browser.newContext(),third=await browser.newContext();
 const a=await home(left),b=await home(right),c=await home(third);
 const endpoints=[];a.on('websocket',s=>endpoints.push(s.url()));
 await c.getByText('Friends',{exact:true}).click();await c.getByText('Create room').click();
 await queue(a);await expect(a.getByRole('status')).toHaveText('Finding an opponent…');
 const duplicate=await home(left);await queue(duplicate);
 await expect(duplicate.getByRole('status')).toContainText('another tab');await duplicate.close();
 await a.getByText('Cancel',{exact:true}).click();
 await queue(b);await expect(b.getByRole('status')).toHaveText('Finding an opponent…');
 await b.close();await queue(a);await expect(a.getByRole('status')).toHaveText('Finding an opponent…');
 const opponent=await home(right);await queue(opponent);
 await expect(a.getByText('Your turn',{exact:true})).toBeVisible();
 await expect(opponent.getByText('Opponent’s turn',{exact:true})).toBeVisible();
 expect(await a.evaluate(()=>window.__penFight.board)).toEqual(await opponent.evaluate(()=>window.__penFight.board));
 await expect(c.getByText('Copy code')).toBeVisible();
 expect(endpoints.every(url=>url===base.replace(/^http/,'ws')+'/play')).toBe(true);
 console.log('Solo wait, cancellation, disconnected queue, multiple tabs, opposite seats, private lobby isolation and same-origin endpoint passed.');
}finally{await browser.close();}
