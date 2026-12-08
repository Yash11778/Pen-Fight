// Checks that an online match survives a server restart and that a frozen player is detected quickly.
// Starts its own server on port 3200. Usage: node scripts/restart-check.mjs
import {chromium} from '@playwright/test';
import {spawn} from 'node:child_process';
import WebSocket from 'ws';
import {setTimeout as sleep} from 'node:timers/promises';
const port=3200, base='http://127.0.0.1:'+port, env={...process.env,PORT:String(port),RESUME_SECRET:'test-secret'};
let server;
const up=async()=>{server=spawn(process.execPath,['server.mjs'],{env,stdio:'ignore'});for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok)return;}catch{}await sleep(100);}throw Error('server did not start');};
const down=()=>new Promise(r=>{server.once('exit',r);server.kill('SIGKILL');});
const result={};
try{
  await up();
  const browser=await chromium.launch({channel:'chrome'});
  const pa=await (await browser.newContext()).newPage(), pb=await (await browser.newContext()).newPage();
  await pa.goto(base);await pa.getByRole('button',{name:'Friends'}).click();await pa.getByRole('button',{name:'Create room'}).click();
  await pa.waitForURL(/room=\d{4}/);const code=new URL(pa.url()).searchParams.get('room');
  await pb.goto(base+'/?room='+code);
  for(const p of [pa,pb])await p.getByRole('button',{name:'Ready'}).click();
  const ready=p=>p.waitForFunction(()=>window.__penFight.phase==='aim',null,{timeout:20000});
  await ready(pa);
  await pa.evaluate(()=>{const g=window.__penFight,t=g.penViews[0].pen.body.translation();g.shoot({x:t.x,z:t.z},{x:0,z:-1},0.35);});
  await pb.waitForFunction(()=>window.__penFight.phase==='aim'&&window.__penFight.turn===1,null,{timeout:20000});
  const board=p=>p.evaluate(()=>window.__penFight.penViews.map(v=>{const t=v.pen.body.translation();return [+t.x.toFixed(4),+t.z.toFixed(4)];}));
  const before=await board(pb);
  await down(); await sleep(1500); await up();
  await pb.waitForFunction(()=>window.__penFight.phase==='aim'&&window.__penFight.canShoot,null,{timeout:20000});
  await pa.waitForFunction(()=>window.__penFight.phase==='aim'&&window.__penFight.turn===1,null,{timeout:20000});
  const after=await board(pb);
  result.boardKeptAfterRestart=JSON.stringify(before)===JSON.stringify(after);
  await pb.evaluate(()=>{const g=window.__penFight,t=g.penViews[1].pen.body.translation();g.shoot({x:t.x,z:t.z},{x:0,z:1},0.2);});
  await pa.waitForFunction(()=>window.__penFight.turn===0&&window.__penFight.phase==='aim',null,{timeout:20000});
  result.playContinuesAfterRestart=true;
  result.tamperRejected=await (async()=>{ // a forged blob must not create a room
    const res=await fetch(base);const cookie=res.headers.getSetCookie()[0].split(';')[0];
    const ws=new WebSocket(base.replace('http','ws')+'/play',{headers:{Cookie:cookie}});await new Promise(r=>ws.on('open',r));
    const fake=Buffer.from(JSON.stringify({code:'1234',seats:[]})).toString('base64url')+'.forged';
    ws.send(JSON.stringify({type:'join',code:'1234',token:'x',resume:fake}));
    const msg=await new Promise(r=>ws.once('message',d=>r(JSON.parse(d))));ws.close();return !!msg.error;})();
  // frozen opponent: raw client that stops answering pings
  await browser.close();
  const res=await fetch(base);const cookie=res.headers.getSetCookie()[0].split(';')[0];
  const res2=await fetch(base);const cookie2=res2.headers.getSetCookie()[0].split(';')[0];
  const a=new WebSocket(base.replace('http','ws')+'/play',{headers:{Cookie:cookie}});
  const b=new WebSocket(base.replace('http','ws')+'/play',{headers:{Cookie:cookie2},autoPong:false});
  await Promise.all([a,b].map(w=>new Promise(r=>w.on('open',r))));
  let roomCode;a.on('message',d=>{const m=JSON.parse(d);if(m.token)roomCode=m.code;});
  a.send(JSON.stringify({type:'create'}));while(!roomCode)await sleep(20);
  b.send(JSON.stringify({type:'join',code:roomCode}));await sleep(300);
  const t0=Date.now();
  await new Promise(r=>a.on('message',d=>{const m=JSON.parse(d);if(m.connected&&m.connected.includes(false))r();}));
  result.frozenPlayerDetectedSeconds=+((Date.now()-t0)/1000).toFixed(1);
  a.close();b.terminate();
}finally{server?.kill('SIGKILL');}
console.log(JSON.stringify(result));
