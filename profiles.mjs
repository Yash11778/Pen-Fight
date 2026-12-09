// Player profiles: username + 4-digit PIN, stats, leaderboard.
// Stored in MongoDB when MONGODB_URI is set; otherwise kept in memory (local development only).
import {randomBytes,scrypt as scryptCb,createHash,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCb);

const AVATARS=8, PENS=['ballpoint','gel','fountain','roller','fineliner'];
const NAME=/^[A-Za-z0-9_]{3,16}$/, PIN=/^\d{4}$/;
const MAX_SESSIONS=10, LOCK_AFTER=5, LOCK_MS=10*60*1000;
const sha=v=>createHash('sha256').update(v).digest('hex');
const blankStats=()=>({played:0,wins:0,losses:0,streak:0,best:0,local:{played:0,wins:0}});

/* ---------- storage ---------- */
class MemoryStore{
  constructor(){this.m=new Map();}
  async get(key){return this.m.get(key)||null;}
  async bySession(h){for(const p of this.m.values())if(p.sessions.some(s=>s.h===h))return p;return null;}
  async insert(p){if(this.m.has(p._id))throw Object.assign(Error('dup'),{code:11000});this.m.set(p._id,structuredClone(p));}
  async update(key,fn){const p=this.m.get(key);if(p)fn(p);}
  async top(n){return [...this.m.values()].filter(p=>p.stats.played>0).sort((a,b)=>b.stats.wins-a.stats.wins||a.stats.losses-b.stats.losses).slice(0,n);}
}
class MongoStore{
  constructor(uri){this.ready=this.connect(uri);}
  async connect(uri){
    const {MongoClient}=await import('mongodb');
    this.client=new MongoClient(uri,{maxPoolSize:10,serverSelectionTimeoutMS:8000});
    await this.client.connect();
    this.c=this.client.db(process.env.MONGODB_DB||'penfight').collection('profiles');
    await this.c.createIndex({'sessions.h':1});
    await this.c.createIndex({'stats.wins':-1,'stats.losses':1});
  }
  async get(key){await this.ready;return this.c.findOne({_id:key});}
  async bySession(h){await this.ready;return this.c.findOne({'sessions.h':h});}
  async insert(p){await this.ready;await this.c.insertOne(p);}
  // read-modify-write is fine here: a profile is only changed by its owner or by one finished match at a time
  async update(key,fn){await this.ready;const p=await this.c.findOne({_id:key});if(!p)return;fn(p);await this.c.replaceOne({_id:key},p);}
  async top(n){await this.ready;return this.c.find({'stats.played':{$gt:0}},{projection:{username:1,avatar:1,pen:1,stats:1}}).sort({'stats.wins':-1,'stats.losses':1}).limit(n).toArray();}
}
const uri=process.env.MONGODB_URI;
export const store=uri && !uri.includes('<db_password>')?new MongoStore(uri):new MemoryStore();
if(store instanceof MongoStore)store.ready.then(()=>console.log('profiles: MongoDB connected'),e=>console.error('profiles: MongoDB connection failed:',e.message));
else console.warn('profiles: MONGODB_URI not set — profiles are kept in memory and lost on restart');

/* ---------- helpers ---------- */
async function pinHash(pin,salt){return (await scrypt(pin,salt,32,{N:16384,r:8,p:1})).toString('hex');}
const pub=p=>p&&{username:p.username,avatar:p.avatar,pen:p.pen,stats:p.stats,createdAt:p.createdAt};
async function newSession(key){
  const token=randomBytes(32).toString('base64url');
  await store.update(key,p=>{p.sessions=[{h:sha(token),at:Date.now()},...p.sessions].slice(0,MAX_SESSIONS);});
  return token;
}
export async function profileFromToken(token){
  if(typeof token!=='string'||token.length<20||token.length>100)return null;
  return store.bySession(sha(token));
}

// per-IP limit on login/register attempts
const attempts=new Map();
function limited(ip){
  const now=Date.now(),a=attempts.get(ip)||{n:0,at:now};
  if(now-a.at>10*60*1000){a.n=0;a.at=now;}
  a.n++;attempts.set(ip,a);
  return a.n>30;
}
setInterval(()=>{const now=Date.now();for(const [k,a] of attempts)if(now-a.at>10*60*1000)attempts.delete(k);},60000).unref();

/** Online result: winnerId/loserId are profile keys (either may be null for guests). */
export async function recordOnline(winnerId,loserId){
  if(winnerId&&winnerId===loserId)return; // same profile on both seats: no stats
  if(winnerId)await store.update(winnerId,p=>{const s=p.stats;s.played++;s.wins++;s.streak++;s.best=Math.max(s.best,s.streak);});
  if(loserId)await store.update(loserId,p=>{const s=p.stats;s.played++;s.losses++;s.streak=0;});
}

/* ---------- HTTP API ---------- */
function body(req){
  return new Promise((resolve,reject)=>{
    let data='';
    req.on('data',c=>{data+=c;if(data.length>2048){reject(Error('too large'));req.destroy();}});
    req.on('end',()=>{try{resolve(data?JSON.parse(data):{});}catch{reject(Error('bad json'));}});
    req.on('error',reject);
  });
}
const bearer=req=>/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];

export async function handleApi(req,res,path){
  const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj));};
  const ip=(req.headers['x-forwarded-for']||'').split(',')[0].trim()||req.socket.remoteAddress;
  try{
    if(req.method==='GET'&&path==='/api/leaderboard'){
      const top=await store.top(20);
      return send(200,{players:top.map(p=>({username:p.username,avatar:p.avatar,pen:p.pen,wins:p.stats.wins,losses:p.stats.losses,best:p.stats.best}))});
    }
    if(req.method==='POST'&&(path==='/api/register'||path==='/api/login')){
      if(limited(ip))return send(429,{error:'Too many attempts. Try again in a few minutes.'});
      const {username,pin,avatar,pen}=await body(req);
      if(typeof username!=='string'||!NAME.test(username))return send(400,{error:'Username: 3–16 letters, numbers or _.'});
      if(typeof pin!=='string'||!PIN.test(pin))return send(400,{error:'PIN must be 4 digits.'});
      const key=username.toLowerCase();
      if(path==='/api/register'){
        const salt=randomBytes(16).toString('hex');
        const p={_id:key,username,salt,pin:await pinHash(pin,salt),avatar:Number.isInteger(avatar)&&avatar>=0&&avatar<AVATARS?avatar:0,
          pen:PENS.includes(pen)?pen:'ballpoint',createdAt:Date.now(),stats:blankStats(),sessions:[],fails:0,lockUntil:0};
        try{await store.insert(p);}catch(e){if(e.code===11000)return send(409,{error:'That username is taken.'});throw e;}
        const token=await newSession(key);
        return send(200,{token,profile:pub(await store.get(key))});
      }
      const p=await store.get(key);
      if(!p)return send(401,{error:'Wrong username or PIN.'});
      if(p.lockUntil>Date.now())return send(429,{error:'Too many wrong PINs. Try again in 10 minutes.'});
      const ok=timingSafeEqual(Buffer.from(await pinHash(pin,p.salt),'hex'),Buffer.from(p.pin,'hex'));
      if(!ok){
        await store.update(key,q=>{q.fails++;if(q.fails>=LOCK_AFTER){q.fails=0;q.lockUntil=Date.now()+LOCK_MS;}});
        return send(401,{error:'Wrong username or PIN.'});
      }
      await store.update(key,q=>{q.fails=0;});
      const token=await newSession(key);
      return send(200,{token,profile:pub(await store.get(key))});
    }
    // everything below needs a signed-in player
    const token=bearer(req),p=await profileFromToken(token);
    if(!p)return send(401,{error:'Please log in again.'});
    if(req.method==='GET'&&path==='/api/me')return send(200,{profile:pub(p)});
    if(req.method==='PATCH'&&path==='/api/me'){
      const {avatar,pen}=await body(req);
      await store.update(p._id,q=>{
        if(Number.isInteger(avatar)&&avatar>=0&&avatar<AVATARS)q.avatar=avatar;
        if(PENS.includes(pen))q.pen=pen;
      });
      return send(200,{profile:pub(await store.get(p._id))});
    }
    if(req.method==='POST'&&path==='/api/local-result'){ // same-device games: kept apart from online stats
      const {won}=await body(req);
      await store.update(p._id,q=>{q.stats.local.played++;if(won===true)q.stats.local.wins++;});
      return send(200,{profile:pub(await store.get(p._id))});
    }
    if(req.method==='POST'&&path==='/api/logout'){
      const h=sha(token);
      await store.update(p._id,q=>{q.sessions=q.sessions.filter(s=>s.h!==h);});
      return send(200,{ok:true});
    }
    return send(404,{error:'Not found'});
  }catch(e){
    if(e.message==='too large'||e.message==='bad json')return send(400,{error:'Bad request'});
    console.error('api error',e.message);
    return send(503,{error:'Profiles are unavailable right now. Try again shortly.'});
  }
}
