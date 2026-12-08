import {chromium,expect} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome'});
const base=process.argv[2]||'http://127.0.0.1:3000';
const errors=[];
async function player(width,height){
 const page=await browser.newPage({viewport:{width,height},hasTouch:width<500});
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url());});
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
 return page;
}
async function shoot(page,dx,dz,offset=0,cancel=false){
 const [start,end]=await page.evaluate(([dx,dz,off])=>{
   const g=window.__penFight,p=g.penViews[g.turn].group.position.clone();
   p.x+=off;
   function screen(v){v.project(g.camera);return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];}
   const from=screen(p.clone());p.x-=dx;p.z-=dz;return [from,screen(p)];
 },[dx,dz,offset]);
 await page.mouse.move(...start);await page.mouse.down();await page.mouse.move(...end);
 await expect(page.locator('.force-label')).toBeVisible({timeout:15000});
 if(cancel)await page.evaluate(()=>{const g=window.__penFight;g.renderer.domElement.dispatchEvent(new PointerEvent('pointercancel',{pointerId:g.aim.id}));});
 await page.mouse.up();
 await page.locator('.stage').dispatchEvent('pointerup',{pointerId:1});
}
try{
 const a=await player(1000,660),b=await player(360,780);
 await a.routeWebSocket('**/play', route=>{
   const upstream=route.connectToServer();
   route.onMessage(message=>{
     upstream.send(message);
     if(JSON.parse(message).type==='shot')setTimeout(()=>upstream.send(message),350);
   });
   upstream.onMessage(message=>setTimeout(()=>route.send(message),150));
 });
 await a.goto(base);await b.goto(base);
 await b.getByRole('button',{name:'Settings'}).tap();
 await b.getByRole('button',{name:/Camera drift/}).tap();
 const preference=await b.getByRole('button',{name:/Camera drift/}).innerText();
 await b.reload();await b.getByRole('button',{name:'Settings'}).tap();
 await expect(b.getByRole('button',{name:/Camera drift/})).toHaveText(preference);
 await b.getByRole('button',{name:'Home'}).tap();
 expect(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 let code,link;
 for(let i=0;i<100;i++){
   await a.getByText('Friends',{exact:true}).click();await a.getByText('Create room').click();
   await a.getByText('Copy code').waitFor();
   code=(await a.locator('h1').innerText()).split(' ').pop();expect(code).toMatch(/^\d{4}$/);
   if(code[0]==='0')break;
   await a.getByText('Home',{exact:true}).click();
 }
 expect(code).toMatch(/^0\d{3}$/);
 await a.context().grantPermissions(['clipboard-read','clipboard-write']);
 await a.getByText('Copy code').click();expect(await a.evaluate(()=>navigator.clipboard.readText())).toBe(code);
 link=a.url();await b.getByText('Friends',{exact:true}).tap();await b.getByText('Join room').tap();
 await b.getByLabel('Room code').fill(code);await b.getByText('Join match').tap();await b.getByLabel('Your pen').selectOption('gel');
 const extra=await player(360,740);await extra.goto(link);await expect(extra.getByRole('status')).toContainText('full');
 await extra.goto(base+'/?room=invalid');await expect(extra.getByRole('status')).toContainText('Invalid');await extra.close();
 await a.getByText('Ready',{exact:true}).click();await b.getByText('Ready',{exact:true}).click();
 await expect(a.getByText('Your turn',{exact:true})).toBeVisible({timeout:15000});
 await shoot(a,.032,0,.025,true);await shoot(a,.032,0,.025);
 await expect(b.getByText('Your turn',{exact:true})).toBeVisible({timeout:15000});
 const board=p=>p.evaluate(()=>window.__penFight.board);
 await expect.poll(async()=>JSON.stringify(await board(a))).toBe(JSON.stringify(await board(b)));
 const inviteURL=b.url();await b.goto('about:blank');
 await expect(a.getByText(/Opponent disconnected/)).toBeVisible();
 await b.goto(inviteURL);
 await b.reload();await expect(b.getByText('Your turn',{exact:true})).toBeVisible({timeout:15000});
 await b.setViewportSize({width:780,height:360});await b.waitForTimeout(700);
 await shoot(b,0,-.19);
 await expect(a.getByText('You win!')).toBeVisible({timeout:15000});await expect(b.getByText('Opponent wins!')).toBeVisible({timeout:15000});
 await a.getByText('Rematch').click();await a.getByLabel('Your pen').selectOption('fountain');await b.getByLabel('Your pen').selectOption('ballpoint');await a.getByText('Ready',{exact:true}).click();await b.getByText('Ready',{exact:true}).click();
 await expect(a.getByText('Your turn',{exact:true})).toBeVisible({timeout:15000});
 expect(await board(a)).toEqual(await board(b));
 await shoot(a,.083,-.183,.015);
 await expect(a.getByText('You win!')).toBeVisible();await expect(b.getByText('Opponent wins!')).toBeVisible();
 await a.getByText('Home',{exact:true}).click();await a.getByRole('button',{name:'Play',exact:true}).click();await a.getByText('Local Two-Player').click();await a.getByText('Start match').click();await a.waitForFunction(()=>window.__penFight.phase==='aim');
 const centre=await a.evaluate(()=>{const g=window.__penFight,v=g.penViews[0].group.position.clone().project(g.camera);return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];});
 await a.mouse.move(...centre);await a.mouse.down();await a.mouse.move(-10,-10);await a.mouse.up();
 await a.waitForFunction(()=>!window.__penFight.aim);
 await a.goto(base);await a.getByRole('button',{name:'Play',exact:true}).click();await a.getByText('Local Two-Player').click();await a.getByText('Start match').click();await a.waitForFunction(()=>window.__penFight.phase==='aim');
 await shoot(a,.032,0);await a.waitForFunction(()=>window.__penFight.turn===1&&window.__penFight.phase==='aim');
 expect(errors).toEqual([]);console.log('Match, rematch, refresh, rotation, room errors, cancellation and local handoff passed.');
}finally{await browser.close();}
