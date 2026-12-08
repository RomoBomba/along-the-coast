import * as T from 'three';
import {Dynamics,ejection,releaseRider} from './crash-dynamics.js';
import {roadHeight} from './coastline.js';

export const CRASH_SPEED=55/3.6;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=V(0,1,0),identity=new T.Quaternion(),radius=42;

// Resolve the side of the actual contact in the obstacle's local frame.
// Gameplay distance increases towards world -Z.
export function crashImpact(contact,x,s,vx,vs,speed){
  if(!contact || speed<=CRASH_SPEED)return null;
  const o=contact.body??contact,c=o.cos??1,n=o.sin??0;
  const dx=x-o.x,ds=s-(o.distance??o.s);
  const u=dx*c+ds*n,v=ds*c-dx*n;
  let a=u,b=v;
  if(o.halfWidth!==undefined){
    a=u-T.MathUtils.clamp(u,-o.halfWidth,o.halfWidth);
    b=v-T.MathUtils.clamp(v,-o.halfDepth,o.halfDepth);
    if(!a && !b){
      if(o.halfWidth-Math.abs(u)<o.halfDepth-Math.abs(v))a=Math.sign(u);
      else b=Math.sign(v);
    }
  }
  const incoming=V(vx,0,-vs),normal=V(a*c-b*n,0,-a*n-b*c);
  if(normal.lengthSq()<1e-8)normal.copy(incoming).negate();
  normal.normalize();
  const relative=incoming.clone();
  if(contact.body)relative.addScaledVector(V(n,0,c),contact.speed??0);
  const closing=-relative.dot(normal);
  if(o.kind==='resident' && closing<4.5)return null;
  return closing>.2?{normal,incoming,closing}:null;
}

function terrain(physics,world,x,s,y){
  const A=physics.A,mesh=physics.own(new A.btTriangleMesh()),stride=2,count=2*radius/stride+1;
  const heights=new Float32Array(count*count);
  for(let j=0;j<count;j++)for(let i=0;i<count;i++)
    heights[j*count+i]=world.crashGroundAt(x-radius+i*stride,s+radius-j*stride);
  const p=[0,1,2,3].map(()=>new A.btVector3(0,0,0));
  for(let j=0;j<count-1;j++)for(let i=0;i<count-1;i++){
    const u=i*stride-radius,z=j*stride-radius,k=j*count+i;
    p[0].setValue(u,heights[k],z);p[1].setValue(u+stride,heights[k+1],z);
    p[2].setValue(u,heights[k+count],z+stride);p[3].setValue(u+stride,heights[k+count+1],z+stride);
    mesh.addTriangle(p[0],p[2],p[1],false);mesh.addTriangle(p[1],p[2],p[3],false);
  }
  const region=new T.Box3(V(-radius,y-10,-radius),V(radius,y+8,radius));
  const bounds=new T.Box3(),matrix=new T.Matrix4(),vertices=[V(),V(),V()];
  function addMesh(geometry,pose,ox,os){
    matrix.copy(pose);matrix.elements[12]+=ox-x;matrix.elements[14]+=s-os;
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    if(!bounds.copy(geometry.boundingBox).applyMatrix4(matrix).intersectsBox(region))return;
    const {index,attributes:{position}}=geometry;
    for(let i=0;i<(index?.count??position.count);i+=3){
      for(let j=0;j<3;j++)
        vertices[j].fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(matrix);
      if(!bounds.setFromPoints(vertices).intersectsBox(region))continue;
      for(let j=0;j<3;j++)p[j].setValue(vertices[j].x,vertices[j].y,vertices[j].z);
      mesh.addTriangle(p[0],p[1],p[2],false);
    }
  }

  const solids=physics.own(new A.btCompoundShape()),position=V(),rotation=new T.Quaternion();
  let added=0;
  function include(o,ox,os){
    const dx=o.x+ox-x,dz=s-o.distance-os;
    const reach=o.reach??o.radius??Math.hypot(o.halfWidth,o.halfDepth);
    if(Math.abs(dx)>radius+reach || Math.abs(dz)>radius+reach)return;
    const parts=o.crashParts??o.pieces??o.walkParts;
    if(parts){for(const piece of parts)include(piece,ox,os);return;}
    const ground=o.bottom===undefined || (o.top??o.walkTop)===undefined ? world.crashGroundAt(o.x+ox,o.distance+os) : 0;
    const bottom=o.bottom??ground-.42,top=o.top??o.walkTop??Math.max(ground+4,y+3);
    if(top<=bottom || top<y-8 || bottom>y+8)return;
    const shape=o.radius!==undefined ? physics.own(new A.btCylinderShape(physics.vector(V(o.radius,(top-bottom)/2,o.radius)))) :
      physics.box(Math.max(.02,2*o.halfWidth),top-bottom,Math.max(.02,2*o.halfDepth));
    rotation.setFromAxisAngle(up,Math.atan2(o.sin??0,o.cos??1));
    if(o.pitch)rotation.multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),o.pitch));
    solids.addChildShape(physics.transform(position.set(dx,(bottom+top)/2,dz),rotation),shape);
    added++;
  }
  world.visitCrashSolids(s,radius,include,addMesh);
  for(const point of p)A.destroy(point);
  const shape=physics.own(new A.btBvhTriangleMeshShape(mesh,true,true));shape.setMargin(.008);
  physics.body(shape,0,V(x,0,0),identity,1,-1);
  if(added)physics.body(solids,0,V(x,0,0),identity,1,-1);
}

export function makeCrashSystem(A,world,traffic,bike,scene,seat,recoverySpot){
  let physics,active=null;
  const com=V(),quat=new T.Quaternion(),offset=V(0,.51,0),tmp=V();
  function start(originS,impact){
    physics??=new Dynamics(A);
    // The rigid body takes over the whole bike, including its lean on entry.
    bike.root.quaternion.multiply(bike.lean.quaternion);
    bike.lean.quaternion.identity();
    bike.root.updateWorldMatrix(true,true);
    const x=bike.root.position.x,y=bike.root.position.y;
    terrain(physics,world,x,originS,y);
    const movers=[];
    function addVehicle(read,coach=false){
      const car=read(),o=car?.body;
      if(!o || Math.hypot(o.x-x,o.distance-originS)>radius+12)return;
      const h=coach?2.85:1.40;
      const shape=physics.box(2*o.halfWidth*(coach?.98:.89),h-.16,2*o.halfDepth*.98);
      const sync=pose=>{
        const body=pose.body;
        const cy=coach?.015:roadHeight(pose.lane,pose.s)+.018;
        tmp.set(body.x,cy+.16+(h-.16)/2,originS-body.distance);
        quat.setFromAxisAngle(up,pose.yaw);
      };
      sync(car);const body=physics.body(shape,0,tmp,quat,2,-1,true);
      movers.push(()=>{
        const pose=read();
        if(pose)sync(pose);
        else tmp.set(x,-1000,0);
        physics.move(body,tmp,quat);
      });
    }
    for(const car of traffic.cars)addVehicle(()=>car);
    if(world.coach)addVehicle(()=>world.coach,true);
    bike.fork.updateMatrix();
    const shape=physics.compound(bike.crashHulls.map(({points,steered})=>{
      const hull=physics.own(new A.btConvexHullShape());
      for(let i=0;i<points.length;i++){
        tmp.copy(points[i]);
        if(steered)tmp.applyMatrix4(bike.fork.matrix);
        hull.addPoint(physics.vector(tmp),i===points.length-1);
      }
      hull.setMargin(.009);
      return [hull,0,-offset.y,0];
    }));
    const {normal,incoming,closing}=impact;
    const rider=seat.active,rag=releaseRider(physics,scene,rider.model,ejection(normal,incoming,closing),normal);
    com.copy(offset).applyQuaternion(bike.root.quaternion).add(bike.root.position);
    const body=physics.body(shape,190,com,bike.root.quaternion,4,1|2|8);
    const slide=incoming.clone().addScaledVector(normal,-incoming.dot(normal)).multiplyScalar(.42).addScaledVector(normal,1.2);
    slide.y=.45;
    const side=V(1,0,0).applyQuaternion(bike.root.quaternion).dot(normal);
    const roll=V(-.7,.26,(side<0?-1:1)*3.1).applyQuaternion(bike.root.quaternion);
    physics.velocity(body,slide,roll);
    const direction=V(0,0,-1).applyQuaternion(bike.root.quaternion);
    const yaw=Math.atan2(-direction.x,-direction.z);
    active={originX:x,originS,originY:y,age:0,settled:false,sleeping:false,still:0,bikeStill:0,anchor:rag.hip.clone(),
      releases:0,normal,rag,body,movers,rest:new Map(rider.rest),yaw,viewYaw:yaw};
  }
  function step(dt){
    const a=active;
    if(!a || a.sleeping)return;
    for(const move of a.movers)move();
    for(let i=0;i<2;i++)physics.world.stepSimulation(dt/2,0);
    a.age+=dt;a.rag.update(a.age,a.rest);
    physics.read(a.body,com,quat);a.rag.allowBikeContact(com);
    bike.root.quaternion.copy(quat);
    bike.root.position.copy(com).sub(tmp.copy(offset).applyQuaternion(quat));
    tmp.set(0,0,-1).applyQuaternion(quat);
    if(Math.hypot(tmp.x,tmp.z)>.1)a.yaw=Math.atan2(-tmp.x,-tmp.z);
    const hip=a.rag.hip;
    if(a.anchor.distanceToSquared(hip)>.14**2){a.anchor.copy(hip);a.still=0;}
    else a.still+=dt;
    const wasSettled=a.settled;
    const restTime=a.rag.speed()<1.1 ? .35 : .85;
    // At the top of a bounce linear speed can be low while the bike is still tipping.
    const atRest=a.body.getLinearVelocity().length()<.13 && a.body.getAngularVelocity().length()<.25;
    a.bikeStill=atRest?a.bikeStill+dt:0;
    a.settled=a.age>1 && a.still>restTime && (a.bikeStill>.22 || a.still>4.5);
    if(!a.settled)return;
    const s=a.originS-hip.z;
    if(!wasSettled && a.releases<2){
      const spot=recoverySpot(hip.x,s,hip.y);
      if(spot && hip.y-spot.y>.72){
        // A railing or the corner of a prop can catch a limb. Roll the whole
        // constrained body toward open ground and let gravity finish the fall.
        tmp.set(spot.x-hip.x,0,s-spot.s);
        if(tmp.lengthSq()<.01)tmp.copy(a.normal);
        tmp.normalize().multiplyScalar(2.2);tmp.y=.85;
        a.rag.pushOff(tmp);a.releases++;a.still=0;a.settled=false;
        return;
      }
    }
    a.sleeping=a.bikeStill>.22;
  }
  function finish(){
    if(!active)return;
    active.rag.restore();physics.reset();active=null;
  }
  return {start,step,finish,get active(){return active;}};
}
