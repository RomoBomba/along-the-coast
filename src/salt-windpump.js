import * as T from 'three';
import {boxObstacle} from './collision.js';

// A slow multiblade pump beside the crystallising pond. The tail faces downwind.
export function windpump(art,group,obstacles,base,site){
  const {m,brace,box,pipe}=art,x=82.9,q=53.6,head=base+6.6;
  for(const a of [-1,1])for(const b of [-1,1]){
    const bx=x+a*1.04,bq=q+b*1.04,tx=x+a*.33,tq=q+b*.33;
    box(bx,base+.09,bq,.40,.22,.40,m.stone);
    brace(bx,base+.13,bq,tx,head-.22,tq,.15,.17,m.darkWood);
    obstacles.push({...boxObstacle(site.x+bx,site.start+bq,.34,.34,0),bottom:base,top:base+2.8});
  }
  for(const [a,b] of [[.98,.70],[.70,.47],[.47,.34]]){
    const Y=t=>base+.2+(1.04-t)*8.55;
    for(const k of [-1,1]){
      brace(x-a,Y(a),q+k*a,x+b,Y(b),q+k*b,.074,.081,m.wood);
      brace(x+k*a,Y(a),q+a,x+k*b,Y(b),q-b,.074,.081,m.wood);
      box(x,Y(a),q+k*a,a*2.15,.095,.105,m.wood);box(x+k*a,Y(a),q,.105,.095,a*2.15,m.wood);
    }
  }
  box(x,head-.24,q,.92,.16,.91,m.wood);
  pipe(x,head-.23,q,x,head+.13,q,.16,m.iron,.15);
  pipe(x,base+.22,q,x,head-.18,q,.071,m.iron);
  const yaw=-.95,normal=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),hub=new T.Vector3(site.x+x,head,-q);
  function mastPoint(z,dy=0){return hub.clone().addScaledVector(normal,z).add(new T.Vector3(0,dy,0)).toArray();}
  art.rod(mastPoint(-2.87,.42),mastPoint(-.06,.02),.043,m.edge,.074);
  art.rod(mastPoint(-2.73,.79),mastPoint(-.34,.04),.026,m.iron,.040);
  art.rod(mastPoint(-.29),mastPoint(.60),.125,m.blue,.105,16);
  const verts=[],uv=[];
  for(const [z,y] of [[-1.98,.34],[-2.45,.96],[-3.14,1.08],[-3.14,.20],[-2.49,.18]]){
    verts.push(...mastPoint(z,y));uv.push((-z-1.9)/1.3,y);
  }
  const tail=new T.BufferGeometry();tail.setAttribute('position',new T.Float32BufferAttribute(verts,3));tail.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  tail.setIndex([0,1,2,0,2,3,0,3,4]);tail.computeVertexNormals();m.blue.side=T.DoubleSide;art.append(tail,m.blue,[0,0,0]);
  const headGroup=new T.Group();headGroup.position.fromArray(mastPoint(.58));headGroup.rotation.y=yaw;group.add(headGroup);
  const rotor=new T.Group();headGroup.add(rotor);
  const sheet=art.mat('#acb2a7',m.roof.map,.29,.69);sheet.side=T.DoubleSide;
  for(const radius of [1.01,1.46])art.append(new T.TorusGeometry(radius,.014,5,50),m.iron,[0,0,-.074],null,null,rotor);
  for(let i=0;i<14;i++){
    const a=2*Math.PI*i/14,v=[],tex=[],faces=[];
    for(const [ring,r,width] of [[0,.49,.21],[1,.99,.31],[2,1.55,.37]]){
      for(let j=0;j<=3;j++){
        const f=j/3,theta=a+(f-.5)*width+.10*(r-.49);
        v.push(Math.cos(theta)*r,Math.sin(theta)*r,.015+.14*f+.041*Math.sin(f*Math.PI));tex.push(f,ring/2);
        if(j && ring){const k=4*ring+j;faces.push(k-5,k-1,k,k-5,k,k-4);}
      }
    }
    const blade=new T.BufferGeometry();blade.setAttribute('position',new T.Float32BufferAttribute(v,3));blade.setAttribute('uv',new T.Float32BufferAttribute(tex,2));blade.setIndex(faces);blade.computeVertexNormals();art.append(blade,sheet,[0,0,0],null,null,rotor);
    if(!(i%2))art.rod([0,0,-.07],[1.49*Math.cos(a),1.49*Math.sin(a),-.064],.020,m.edge,.013,6,rotor);
  }
  art.rod([0,0,-.1],[0,0,.19],.145,m.red,.097,12,rotor);
  art.batchMoving(rotor);
  return {update(time){rotor.rotation.z=time*.55+.08*Math.sin(time*.67);},
    dispose(){rotor.traverse(m=>m.geometry?.dispose());headGroup.removeFromParent();}};
}
