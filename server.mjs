import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,randomInt} from 'node:crypto';
import {WebSocketServer} from 'ws';
import {initPhysics,createMatch,stepMatch,fire,PENS} from './src/physics3d.js';
await initPhysics();
const server=http.createServer(async(req,res)=>{
  const path=req.url.split('?')[0];
  if(path==='/health') return res.end('ok');
  if(path==='/' && !ownerOf(req))res.setHeader('Set-Cookie','penPlayer='+randomBytes(24).toString('hex')+'; Path=/; HttpOnly; SameSite=Lax'+(req.headers['x-forwarded-proto']==='https'?'; Secure':''));
  const file=path==='/'?'index.html':/^\/assets\/[\w.-]+$/.test(path)?path.slice(1):null;
  try {
    if(!file) throw Error();
    const data=await readFile(new URL('./dist/'+file,import.meta.url));
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
    res.end(data);
  } catch {res.writeHead(404).end();}
});
function ownerOf(req){return /(?:^|; )penPlayer=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie||'')?.[1];}
const rooms=new Map(),queue=new Map(),moving=new Set();
const retentionMs=5*60*1000;
function newRoom(quick=false){
  let code;
  if(quick)code=randomBytes(16).toString('hex');
  else{
    const start=randomInt(10000);
    for(let i=0;i<10000;i++){
      const candidate=String((start+i)%10000).padStart(4,'0');
      if(!rooms.has(candidate)){code=candidate;break;}
    }
    if(!code)return null;
  }
  const r={code,quick,seats:[],phase:'lobby',turn:0,round:0,revision:0};
  rooms.set(code,r);return r;
}
function begin(r){
  r.round++;r.revision++;r.turn=0;r.phase='aim';r.match=createMatch(r.seats.map(s=>s.pick));
  for(let i=0;i<30;i++)stepMatch(r.match);
}

const ws=new WebSocketServer({server,path:'/play',maxPayload:2048});
function snapshot(r){
  return {stream:r.code,quick:r.quick,code:r.quick?undefined:r.code,phase:r.phase,turn:r.turn,revision:r.revision,round:r.round,shot:r.phase==='moving'?r.shot:undefined,
    picks:r.seats.map(s=>s.pick),ready:r.seats.map(s=>s.ready),connected:r.seats.map(s=>!!s.socket),
    result:r.final?.result ?? r.match?.result,board:r.final?.board ?? r.match?.pens.map(p=>({t:p.body.translation(),q:p.body.rotation(),fallen:p.fallen}))};
}
function publish(r){
  const data=JSON.stringify(snapshot(r));
  for(const s of r.seats) if(s.socket?.readyState===1 && (r.phase!=='moving' || s.socket.bufferedAmount<65536))s.socket.send(data);
}
function dispose(r){moving.delete(r);r.match?.events.free();r.match?.world.free();r.match=null;}
ws.on('connection',(socket,req)=>{
  const owner=ownerOf(req);
  let room,seat;
  socket.alive=true;
  socket.on('pong',()=>{socket.alive=true;});
  const fail=error=>socket.send(JSON.stringify({error}));
  function attach(r,s){
    room=r;seat=s;
    if(s.socket && s.socket!==socket){
      s.socket.send(JSON.stringify({error:'This seat is now open in another tab.'}));
      s.socket.close();
    }
    s.socket=socket;
    socket.send(JSON.stringify({seat:r.seats.indexOf(s),token:s.token,code:r.code,quick:r.quick}));
  }
  function sit(r){
    const s={owner,token:randomBytes(24).toString('hex'),pick:r.seats.length?'gel':'ballpoint',ready:false};
    r.seats.push(s);attach(r,s);
  }
  function abandon(){
    if(rooms.get(room.code)!==room)return;
    rooms.delete(room.code);dispose(room);
    for(const s of room.seats)if(s.socket && s.socket!==socket)s.socket.send(JSON.stringify({error:'Opponent left the room.'}));
  }
  socket.on('error',()=>socket.terminate());
  socket.on('message',raw=>{
    let m;try{m=JSON.parse(raw);}catch{return;}
    if(!m || typeof m!=='object')return;
    if(!room){
      if(!owner)return fail('Enable cookies and refresh to play online.');
      if(m.type==='cancel'){if(queue.get(owner)?.socket===socket)queue.delete(owner);return;}
      const r0=m.type==='join'?rooms.get(m.code):null;
      const reclaim=r0?.seats.find(s=>s.token===m.token && s.owner===owner);
      if(reclaim){attach(r0,reclaim);return publish(r0);}
      if(m.type==='join' && (!r0 || r0.quick))return fail(/^\d{4}$/.test(m.code)?'Room not found or expired.':'Invalid room code. Enter four digits.');
      if(queue.has(owner)){
        if(queue.get(owner).socket===socket && m.type==='queue')return;
        return fail('Already finding an opponent in another tab.');
      }
      for(const existing of rooms.values())if(existing.phase!=='over' && existing.seats.some(s=>s.owner===owner))
        return fail('You already have an active room. Return to that tab.');
      if(m.type==='queue'){
        const other=[...queue.values()].find(entry=>entry.socket.readyState===1);
        if(!other){queue.set(owner,{owner,socket,sit});socket.send(JSON.stringify({waiting:true}));return;}
        queue.delete(other.owner);
        const paired=newRoom(true);other.sit(paired);sit(paired);return publish(paired);
      }
      const r=m.type==='create'?newRoom():r0;
      if(!r)return fail('No room available. Try again.');
      if(r.seats.length===2)return fail('Room is full.');
      sit(r);
      return publish(r);
    }
    const r=room;
    if(seat.socket!==socket || rooms.get(r.code)!==r)return;
    if(m.type==='leave' || m.type==='cancel'){abandon();return socket.close();}
    if( m.revision!==r.revision)return;
    if(r.phase==='lobby' && m.type==='ready' && Object.hasOwn(PENS,m.pick)){
      seat.pick=m.pick;seat.ready=true;
      if(r.seats.length===2 && r.seats.every(s=>s.ready&&s.socket)){
        begin(r);
      }
    }else if(r.phase==='over' && m.type==='rematch'){
      for(const other of rooms.values())if(other!==r && other.phase!=='over' && other.seats.some(s=>r.seats.some(player=>player.owner===s.owner)))
        return fail('A player has already entered another match.');
      dispose(r);r.final=null;r.phase='lobby';r.revision++;r.seats.forEach(s=>s.ready=false);
    }else if(m.type==='shot' && r.phase==='aim' && r.seats[r.turn]===seat && r.seats.every(s=>s.socket)){
      const {contact,dir,fraction}=m,t=r.match.pens[r.turn].body.translation();
      if(![contact?.x,contact?.z,dir?.x,dir?.z,fraction].every(Number.isFinite) ||
        Math.hypot(contact.x-t.x,contact.z-t.z)>r.match.pens[r.turn].spec.length/2+.012 ||
        Math.abs(Math.hypot(dir.x,dir.z)-1)>.001 || fraction<=0 || fraction>1)return;
      fire(r.match,r.turn,contact,dir,fraction);r.phase='moving';moving.add(r);r.revision++;r.shot={contact:{x:contact.x,z:contact.z},dir:{x:dir.x,z:dir.z},fraction,revision:r.revision};
    }else return;
    publish(r);
  });
  socket.on('close',()=>{if(queue.get(owner)?.socket===socket)queue.delete(owner);if(room?.quick && room.round===0 && seat?.socket===socket){abandon();return;}if(seat?.socket===socket){seat.socket=null;if(room.phase==='lobby')seat.ready=false;room.lastLeft=Date.now();publish(room);}});
});
setInterval(()=>{
  const now=Date.now();
  for(const r of rooms.values()){
    const disconnected=r.seats.some(s=>!s.socket);
    if((disconnected && now-r.lastLeft>retentionMs) || (r.phase==='over' && now-r.endedAt>retentionMs)){
      rooms.delete(r.code);dispose(r);
      for(const s of r.seats)if(s.socket?.readyState===1)s.socket.send(JSON.stringify({error:'Room expired.'}));
    }
  }
  for(const socket of ws.clients){
    if(!socket.alive){socket.terminate();continue;}
    socket.alive=false;socket.ping();
  }
},15000).unref();
let tick=0;
setInterval(()=>{
  tick++;
  for(const r of moving){
    const {settled}=stepMatch(r.match);r.match.collisions.length=0;
    if(r.match.result){
      r.phase='over';r.revision++;r.endedAt=Date.now();
      const {board,result}=snapshot(r);
      r.final={board,result};dispose(r);
    }
    else if(settled){moving.delete(r);r.turn=1-r.turn;r.phase='aim';r.revision++;
      for(const {body} of r.match.pens){body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);}
    }
    if(tick%2===0 || r.phase!=='moving')publish(r);
  }
},1000/60);
server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0');
