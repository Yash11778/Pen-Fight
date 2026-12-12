import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,randomInt,createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {WebSocketServer} from 'ws';
import {initPhysics,createMatch,stepMatch,fire,PENS} from './src/physics3d.js';
import {handleApi,profileFromToken,recordOnline} from './profiles.mjs';
await initPhysics();
const PUBLIC=new Set(['/favicon.svg','/logo.svg','/og-image.jpg','/site.webmanifest','/favicon-48.png','/apple-touch-icon.png','/icon-192.png','/icon-512.png','/icon-maskable-512.png']);
const TYPES={js:'text/javascript',css:'text/css',html:'text/html; charset=utf-8',webp:'image/webp',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',glb:'model/gltf-binary',webmanifest:'application/manifest+json',json:'application/json'};
const PAGES=['how-to-play','pen-fight-game','faq']; // static guide pages built by scripts/build-pages.mjs
const BUILT=new Date().toISOString().slice(0,10); // the sitemap's last-modified date: when this version started
const server=http.createServer(async(req,res)=>{
  let path=req.url.split('?')[0];
  if(path==='/favicon.ico')path='/favicon-48.png'; // browsers ask for this by default
  if(path==='/health') return res.end('ok');
  if(path.startsWith('/api/')) return handleApi(req,res,path);
  if(path==='/' && !ownerOf(req))res.setHeader('Set-Cookie','penPlayer='+randomBytes(24).toString('hex')+'; Path=/; HttpOnly; SameSite=Lax'+(req.headers['x-forwarded-proto']==='https'?'; Secure':''));
  // search engines: robots.txt and a sitemap, built from the address the site is served on
  const origin=process.env.SITE_URL||((req.headers['x-forwarded-proto']||'http')+'://'+(req.headers.host||'localhost'));
  if(path==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=3600'});return res.end(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /play\n\nSitemap: ${origin}/sitemap.xml\n`);}
  if(path==='/sitemap.xml'){res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=3600'});return res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n  <url>\n    <loc>${origin}/</loc>\n    <lastmod>${BUILT}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n    <image:image><image:loc>${origin}/og-image.jpg</image:loc></image:image>\n  </url>\n${PAGES.map(p=>`  <url>\n    <loc>${origin}/${p}</loc>\n    <lastmod>${BUILT}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>\n`).join('')}</urlset>\n`);}
  if(PAGES.includes(path.slice(1,-5))&&path.endsWith('.html')){res.writeHead(301,{Location:path.slice(0,-5)});return res.end();} // one address per page
  if(PAGES.includes(path.slice(1)))path+='.html';
  const file=path==='/'?'index.html':/^\/assets\/[\w.-]+$/.test(path)?path.slice(1):PUBLIC.has(path)||PAGES.includes(path.slice(1,-5))?path.slice(1):null;
  try {
    if(!file) throw Error();
    const data=await readFile(new URL('./dist/'+file,import.meta.url));
    const ext=file.split('.').pop();
    res.setHeader('Content-Type',TYPES[ext]||'application/octet-stream');
    // hashed build files never change; the page and public files are re-checked
    res.setHeader('Cache-Control',file.startsWith('assets/')?'public, max-age=31536000, immutable':file==='index.html'?'no-cache':'public, max-age=86400');
    res.end(data);
  } catch {res.writeHead(404).end();}
});
function ownerOf(req){return /(?:^|; )penPlayer=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie||'')?.[1];}
const rooms=new Map(),queue=new Map(),moving=new Set();
const retentionMs=5*60*1000;
// Restart recovery: clients keep a signed copy of their room's last resting state and hand it back
// if the server restarts. Set RESUME_SECRET (stable across deploys) or recovery only works within one process.
const resumeSecret=process.env.RESUME_SECRET||randomBytes(32).toString('hex');
const resumeMaxAge=30*60*1000;
const hash=v=>createHash('sha256').update(String(v)).digest('hex');
const sign=data=>createHmac('sha256',resumeSecret).update(data).digest('base64url');
function seal(r){
  if(r.phase==='moving')return undefined;
  if(r.sealedRevision===r.revision)return r.sealed; // only re-sign when the room actually changed
  const body={code:r.code,quick:r.quick,phase:r.phase,turn:r.turn,round:r.round,revision:r.revision,at:Date.now(),
    seats:r.seats.map(s=>({o:s.ownerHash??hash(s.owner),t:s.tokenHash??hash(s.token),pick:s.pick,ready:s.ready,p:s.profile,n:s.displayName,c:s.character})),
    result:r.final?.result,board:r.final?.board ?? r.match?.pens.map(p=>({t:p.body.translation(),q:p.body.rotation(),fallen:p.fallen}))};
  const data=Buffer.from(JSON.stringify(body)).toString('base64url');
  r.sealedRevision=r.revision;
  return r.sealed=data+'.'+sign(data);
}
function unseal(blob,code,owner,token){
  if(typeof blob!=='string'||blob.length>3000)return null;
  const [data,sig]=blob.split('.');
  if(!data||!sig)return null;
  const want=Buffer.from(sign(data)),got=Buffer.from(sig);
  if(want.length!==got.length||!timingSafeEqual(want,got))return null;
  let b;try{b=JSON.parse(Buffer.from(data,'base64url'));}catch{return null;}
  if(b.code!==code||Date.now()-b.at>resumeMaxAge||rooms.has(code))return null;
  if(!b.seats.some(s=>s.o===hash(owner)&&s.t===hash(token)))return null;
  return b;
}
function restore(b){
  const r={code:b.code,quick:b.quick,phase:b.phase,turn:b.turn,round:b.round,revision:b.revision,lastLeft:Date.now(),
    seats:b.seats.map(s=>({owner:null,token:null,ownerHash:s.o,tokenHash:s.t,pick:s.pick,ready:s.ready,profile:s.p||null,displayName:s.n,character:s.c}))};
  if(b.phase==='over'){r.final={board:b.board,result:b.result};r.endedAt=Date.now();}
  else if(b.board){
    r.match=createMatch(r.seats.map(s=>s.pick));
    r.match.pens.forEach((p,i)=>{const {t,q,fallen}=b.board[i];p.fallen=fallen;
      p.body.setTranslation(t,true);p.body.setRotation(q,true);p.body.setLinvel({x:0,y:0,z:0},true);p.body.setAngvel({x:0,y:0,z:0},true);});
  }
  rooms.set(r.code,r);return r;
}
// a seat restored from a resume blob only knows hashes until its player reconnects
const owns=(s,owner,token)=>s.token?s.token===token&&s.owner===owner:s.tokenHash===hash(token)&&s.ownerHash===hash(owner);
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

const ws=new WebSocketServer({server,path:'/play',maxPayload:4096});
function snapshot(r){
  return {stream:r.code,quick:r.quick,code:r.quick?undefined:r.code,phase:r.phase,turn:r.turn,revision:r.revision,round:r.round,shot:r.phase==='moving'?r.shot:undefined,
    picks:r.seats.map(s=>s.pick),names:r.seats.map(s=>s.displayName||s.profile?.username||null),avatars:r.seats.map(s=>s.character??s.profile?.avatar??null),ready:r.seats.map(s=>s.ready),connected:r.seats.map(s=>!!s.socket),
    records:r.seats.length===2&&r.seats.every(s=>s.profile)?r.seats.map(s=>({wins:s.profile.wins|0,losses:s.profile.losses|0})):null,
    resume:seal(r),result:r.final?.result ?? r.match?.result,board:r.final?.board ?? r.match?.pens.map(p=>({t:p.body.translation(),q:p.body.rotation(),fallen:p.fallen}))};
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
    if(!s.token){s.owner=owner;s.token=s.pendingToken;delete s.ownerHash;delete s.tokenHash;}
    s.socket=socket;
    if(socket.profile!==undefined)s.profile=socket.profile;
    socket.send(JSON.stringify({seat:r.seats.indexOf(s),token:s.token,code:r.code,quick:r.quick}));
  }
  function sit(r){
    const s={owner,token:randomBytes(24).toString('hex'),pick:r.seats.length?'gel':'ballpoint',ready:false,profile:null};
    r.seats.push(s);attach(r,s);
  }
  function abandon(){
    if(rooms.get(room.code)!==room)return;
    rooms.delete(room.code);dispose(room);
    for(const s of room.seats)if(s.socket && s.socket!==socket)s.socket.send(JSON.stringify({error:'Opponent left the room.'}));
  }
  socket.on('error',()=>socket.terminate());
  // messages are handled one at a time so a profile lookup finishes before the player sits down
  let chain=Promise.resolve();
  socket.on('message',raw=>{chain=chain.then(()=>onMessage(raw)).catch(e=>console.error('message error',e.message));});
  async function onMessage(raw){
    let m;try{m=JSON.parse(raw);}catch{return;}
    if(!m || typeof m!=='object')return;
    if(m.type==='hello'){ // optional sign-in: attaches the player's profile to this connection
      let p=null;try{p=await profileFromToken(m.auth);}catch{}
      socket.profile=p?{id:p._id,username:p.username,avatar:p.avatar,wins:p.stats.wins,losses:p.stats.losses}:null;
      if(seat?.socket===socket){seat.profile=socket.profile;publish(room);}
      return;
    }
    if(!room){
      if(!owner)return fail('Enable cookies and refresh to play online.');
      if(m.type==='cancel'){if(queue.get(owner)?.socket===socket)queue.delete(owner);return;}
      let r0=m.type==='join'?rooms.get(m.code):null;
      if(!r0 && m.type==='join' && typeof m.token==='string'){const b=unseal(m.resume,m.code,owner,m.token);if(b)r0=restore(b);}
      const reclaim=r0?.seats.find(s=>owns(s,owner,m.token));
      if(reclaim && !reclaim.token)reclaim.pendingToken=m.token;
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
      seat.pick=m.pick;seat.ready=true;seat.displayName=typeof m.name==='string'?m.name.trim().slice(0,16):seat.displayName;seat.character=Number.isInteger(m.character)&&m.character>=0&&m.character<4?m.character:seat.character;
      if(r.seats.length===2 && r.seats.every(s=>s.ready&&s.socket)){
        begin(r);
      }
    }else if(r.phase==='over' && m.type==='rematch'){
      for(const other of rooms.values())if(other!==r && other.phase!=='over' && other.seats.some(s=>s.owner && r.seats.some(player=>player.owner===s.owner)))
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
  }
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
},15000).unref();
// heartbeat: a silent connection is dropped within ~8 s so the opponent is told quickly
setInterval(()=>{
  for(const socket of ws.clients){
    if(!socket.alive){socket.terminate();continue;}
    socket.alive=false;socket.ping();
  }
},4000).unref();
let tick=0;
setInterval(()=>{
  tick++;
  for(const r of moving){
    const {settled}=stepMatch(r.match);r.match.collisions.length=0;
    if(r.match.result){
      r.phase='over';r.revision++;r.endedAt=Date.now();
      const {board,result}=snapshot(r);
      r.final={board,result};dispose(r);
      if(!result.draw && result.winner!==undefined){
        const w=r.seats[result.winner]?.profile,l=r.seats[1-result.winner]?.profile;
        if(w&&l&&w.id!==l.id){w.wins=(w.wins|0)+1;l.losses=(l.losses|0)+1;}
        if(w||l)recordOnline(w?.id,l?.id).catch(e=>console.error('stats error',e.message));
      }
    }
    else if(settled){moving.delete(r);r.turn=1-r.turn;r.phase='aim';r.revision++;
      for(const {body} of r.match.pens){body.setLinvel({x:0,y:0,z:0},true);body.setAngvel({x:0,y:0,z:0},true);}
    }
    if(tick%2===0 || r.phase!=='moving')publish(r);
  }
},1000/60);
server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0');
