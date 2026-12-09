import assert from 'node:assert/strict';
import {PENS,initPhysics,createMatch,fire,stepMatch} from '../src/physics3d.js';
await initPhysics();const result=[];
for(const type of Object.keys(PENS))for(const fraction of [.15,1]){const m=createMatch([type,'gel']),t=m.pens[0].body.translation();fire(m,0,{x:t.x+.02,z:t.z},{x:1,z:0},fraction);let frames=0;for(;frames<1200;frames++){const {settled}=stepMatch(m);for(const p of m.pens){const v=p.body.translation();assert.ok([v.x,v.y,v.z].every(Number.isFinite));}if(settled||m.result)break;}assert.ok(frames<1200);result.push({type,fraction,frames,result:m.result});m.events.free();m.world.free();}console.log(JSON.stringify(result,null,2));
