import * as T from 'three';
import courtyard from './assets/courtyard.webp';
// Connected exterior and corridor share the game's renderer and classroom coordinates.
export class School {
  constructor(scene) {
    this.group=new T.Group();scene.add(this.group);
    const cream=new T.MeshStandardMaterial({color:0xe8d4ad,roughness:.95}),red=new T.MeshStandardMaterial({color:0x944d38,roughness:.9}),stone=new T.MeshStandardMaterial({color:0xb7a78c,roughness:1}),grass=new T.MeshStandardMaterial({color:0x687a37,roughness:1});
    const box=(x,y,z,w,h,d,mat)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.receiveShadow=true;this.group.add(m);return m;};
    box(0,-.81,19,44,.1,22,grass);box(0,-.75,13,2.5,.04,20,stone);
    // A clear 1.8m entrance continues into the classroom doorway at z=4.
    box(-5,.9,9,8,3.4,.35,cream);box(5,.9,9,8,3.4,.35,cream);box(0,2.5,9,18,.35,.5,red);box(0,4.1,8.9,18,2.9,.4,cream);box(0,5.6,8.9,18.4,.22,.65,red);
    box(-1.25,.75,6.5,.18,3,5,cream);box(1.25,.75,6.5,.18,3,5,cream);box(0,2.3,6.5,2.7,.15,5,cream);box(0,-.74,6.5,2.7,.06,5,stone);
    for(const x of [-8,-6,-4,-2,2,4,6,8]){
      box(x,.65,9.25,.18,2.8,.35,red);
      const arch=new T.Mesh(new T.TorusGeometry(.82,.09,6,20,Math.PI),red);arch.position.set(x+.9,1.8,9.26);this.group.add(arch);
      const glass=new T.MeshStandardMaterial({color:0x526d66,roughness:.4});box(x+.8,.6,9.19,1.1,1.25,.04,glass);box(x+.8,4.1,9.15,1.1,1.3,.06,glass);box(x+.8,3.4,9.25,1.35,.12,.3,red);
    }
    box(0,2.7,0,8.2,.12,8.2,cream);
    this.trees=[];
    const bark=new T.MeshStandardMaterial({color:0x69513a,roughness:1}),leaf=new T.MeshStandardMaterial({color:0x47632e,roughness:1});
    for(const [x,z] of [[-7,15],[7,14],[-5,22],[6,24]]){
      box(x,1,z,.3,3.5,.3,bark);const canopy=new T.Group();canopy.position.set(x,3,z);this.group.add(canopy);this.trees.push(canopy);
      const leaves=new T.InstancedMesh(new T.IcosahedronGeometry(.28,1),leaf,220),dummy=new T.Object3D();
      for(let i=0;i<220;i++){const a=i*2.39996,r=1.9*Math.sqrt((i+.5)/220);dummy.position.set(Math.cos(a)*r,Math.sin(i*7.13)*.8+Math.sqrt(Math.max(0,4-r*r))*.5,Math.sin(a)*r);dummy.scale.set(1.5,1,1.3);dummy.rotation.set(i,i*.3,i*.7);dummy.updateMatrix();leaves.setMatrixAt(i,dummy.matrix);leaves.setColorAt(i,new T.Color().setHSL(.21+(i%5)*.009,.35,.21+(i%7)*.025));}canopy.add(leaves);
    }
    const tex=new T.TextureLoader().load(courtyard);tex.colorSpace=T.SRGBColorSpace;
    const backdrop=new T.Mesh(new T.PlaneGeometry(55,18),new T.MeshBasicMaterial({map:tex}));backdrop.position.set(0,6,-6);this.group.add(backdrop);
    const points=[[3,3.2,23],[1.5,2.3,17],[0,1.3,11],[0,1.05,8],[0,1.05,5],[.7,1.05,3.6],[.8,1,2.5],[.85,.95,1.6]];
    this.path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));this.mode='home';
  }
  enter(done,motion=true){this.mode='journey';this.elapsed=motion?0:10;this.done=done;}
  skip(){this.elapsed=10;}
  update(dt,rig,time,motion){
    this.group.visible=true;
    if(motion)for(const [i,t]of this.trees.entries())t.rotation.z=Math.sin(time*.5+i)*.012;
    if(this.mode==='home'){rig.pos.set(3+(motion?Math.sin(time*.12)*.25:0),2.8,22);rig.target.set(0,1,8);}
    else if(this.mode==='journey'){
      this.elapsed+=dt;const t=Math.min(1,this.elapsed/10),u=t*t*(3-2*t);
      rig.pos.copy(this.path.getPoint(u));rig.target.copy(this.path.getPoint(Math.min(1,u+.045)));if(t>.97)rig.target.lerp(new T.Vector3(0,.6,0),(t-.97)/.03);
      if(t===1){this.mode='characters';const done=this.done;this.done=null;done?.();}
    }else if(this.mode==='characters'){rig.pos.lerp(new T.Vector3(.85+((this.character??1)-1)*.055,.95,1.6),1-Math.exp(-dt*4));rig.target.lerp(new T.Vector3(0,.5,0),1-Math.exp(-dt*4));}
    else {rig.pos.lerp(new T.Vector3(.10,.32,.36),1-Math.exp(-dt*2));rig.target.lerp(new T.Vector3(0,0,.12),1-Math.exp(-dt*2));}
  }
}
