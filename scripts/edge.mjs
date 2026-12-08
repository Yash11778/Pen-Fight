import { initPhysics, createMatch, fire, stepMatch } from '../src/physics3d.js';
await initPhysics();
for (const f of [0.66,0.68,0.7,0.72,0.74,0.76,0.78,0.8]) {
  const m=createMatch(['gel','gel']); m.world.removeRigidBody(m.pens[1].body); m.pens[1].fallen=true;
  const b=m.pens[0].body; for(let i=0;i<30;i++) stepMatch(m); const p0=b.translation();
  fire(m,0,{x:p0.x,z:p0.z},{x:1,z:0},f); let n=0; while(!stepMatch(m).settled&&n<1000)n++;
  const t=b.translation(); console.log(f,'x',t.x.toFixed(3),'y',t.y.toFixed(4),'(edge 0.25) fallen',m.pens[0].fallen, (n/60).toFixed(1)+'s');
}
