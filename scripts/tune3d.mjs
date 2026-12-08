import { initPhysics, createMatch, fire, stepMatch, SETTINGS } from '../src/physics3d.js';
await initPhysics();
for (const type of ['ballpoint','gel','fountain']) {
  const row=[type.padEnd(9)];
  for (const f of [0.15,0.45,0.6,1]) {
    const m = createMatch([type,type]);
    m.world.removeRigidBody(m.pens[1].body); m.pens[1].fallen=true;
    const b=m.pens[0].body; for(let i=0;i<30;i++) stepMatch(m);
    const p0=b.translation(); m.movingFrames=0;
    // flick along -x through the middle (sideways to the pen? pen axis ~x) -> use +... flick perpendicular: -z (away from P1)
    fire(m,0,{x:p0.x,z:p0.z},{x:0,z:-1},f);
    let n=0; while(!stepMatch(m).settled && n<1000) n++;
    const p=b.translation(); row.push(`f${f}: ${(Math.hypot(p.x-p0.x,p.z-p0.z)*100).toFixed(0)}cm ${(n/60).toFixed(1)}s${m.pens[0].fallen?' FELL':''}`);
  }
  console.log(row.join('  '));
}
// spin test: same flick at cap vs middle
for (const off of [0, -0.065]) {
  const m=createMatch(['gel','gel']); m.world.removeRigidBody(m.pens[1].body); m.pens[1].fallen=true;
  const b=m.pens[0].body; for(let i=0;i<30;i++) stepMatch(m); const r0=b.rotation(); const p0=b.translation();
  const ax={x:Math.cos(0.08),z:-Math.sin(0.08)};
  fire(m,0,{x:p0.x+ax.x*off,z:p0.z+ax.z*off},{x:0,z:-1},0.45); let n=0; while(!stepMatch(m).settled&&n<1000)n++;
  const r=b.rotation(); const yaw=q=>2*Math.atan2(q.y,q.w);
  console.log('offset',off,'yaw change',(yaw(r)-yaw(r0)).toFixed(2),'moved',(Math.hypot(b.translation().x-p0.x,b.translation().z-p0.z)*100).toFixed(0)+'cm');
}
// head-on hit test P1 -> P2 at 50%
{ const m=createMatch(['gel','gel']); for(let i=0;i<30;i++) stepMatch(m); const a=m.pens[0].body, b=m.pens[1].body; const pa=a.translation(), pb0=b.translation();
  const d={x:pb0.x-pa.x,z:pb0.z-pa.z}; const L=Math.hypot(d.x,d.z); fire(m,0,{x:pa.x,z:pa.z},{x:d.x/L,z:d.z/L},0.5);
  let n=0; while(!stepMatch(m).settled&&n<1000)n++; const pb=b.translation();
  console.log('hit: hits',m.collisions.filter(c=>c.kind==='pen').length,'target moved',(Math.hypot(pb.x-pb0.x,pb.z-pb0.z)*100).toFixed(0)+'cm', 'y',pb.y.toFixed(4)); }
