import * as T from 'three';
import {bendLimb,point,rotation,setWorldRotation} from './rig-pose.js';
import {walkerHitsBike} from './collision.js';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=vec(0,1,0),mix=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep;
const turn=(from,to,t)=>from+t*Math.atan2(Math.sin(to-from),Math.cos(to-from));
const handleTime=3.45;

// Support the frame on the tyre edges as it rolls upright. Preserve the true
// resting pose at the start, including when a bar is resting on a kerb.
export function groundedLift(bike,finalPos,finalQ,floor){
  const begin=bike.root.position.clone(),initialQ=bike.root.quaternion.clone(),initialLean=bike.lean.rotation.z;
  function wheelFloor(p,orientation){
    const axleY=vec(1,0,0).applyQuaternion(orientation).y;
    const radial=Math.sqrt(Math.max(0,1-axleY*axleY));
    let height=-Infinity;
    for(const wheel of bike.wheels){
      const center=vec(0,wheel.radius,-wheel.axle).applyQuaternion(orientation);
      const bottom=center.y-wheel.radius*radial-.085*Math.abs(axleY);
      height=Math.max(height,floor(vec(p.x+center.x,0,p.z+center.z))-bottom);
    }
    return height;
  }
  const startGap=begin.y-wheelFloor(begin,initialQ),endGap=finalPos.y-wheelFloor(finalPos,finalQ);
  return t=>{
    const p=bike.root.position.lerpVectors(begin,finalPos,t);
    bike.root.quaternion.slerpQuaternions(initialQ,finalQ,t);
    bike.lean.rotation.z=initialLean*(1-t);
    p.y=wheelFloor(p,bike.root.quaternion)+mix(startGap,endGap,t);
  };
}

// Work in one fixed scene origin until the rider is back in the saddle.
// The motorcycle, pedestrian gait and terrain all see the same contact points.
export function makeBikePickup(bike,seat,walker,walk,gaze,finish,ground,blocked){
  const originS=walk.s,yaw=walk.park.yaw,begin=bike.root.position.clone();
  const heading=new T.Quaternion().setFromAxisAngle(up,yaw),inverse=heading.clone().invert();
  const local=p=>p.clone().sub(begin).applyQuaternion(inverse);
  const world=p=>p.clone().applyQuaternion(heading).add(begin);
  const floor=p=>ground(p.x,originS-p.z);
  const finalQ=new T.Quaternion().setFromEuler(new T.Euler(finish.pitch,yaw,0,'YXZ'));
  const finalPos=vec(finish.x,finish.y,originS-finish.s);
  const actor=seat.active,ride=actor.seated,joint=n=>actor.model.getObjectByName('Bip01_'+n);
  const rigPoint=p=>bike.lean.localToWorld(p.clone());
  const seatRail=sign=>vec(sign*.16,bike.spec.seat[0]+.025,bike.spec.seat[1]+.07);
  const riderStart=local(walker.position);
  const down=up.clone().applyQuaternion(rotation(bike.lean)).applyQuaternion(inverse).x;
  const preferred=Math.sign(Math.abs(down)>.22?down:riderStart.x)||-1;

  function route(sign){
    const hand=local(rigPoint(ride.limbs[sign>0?1:0].hand)),rail=local(rigPoint(seatRail(sign)));
    const stance=hand.lerp(rail,.52);
    stance.x=sign*Math.max(.52,sign*stance.x+.42);stance.y=0;
    const start=riderStart.clone();start.y=0;
    const nose=-bike.front-.62,tail=-bike.rear+.62;
    const outside=sign*Math.max(Math.abs(stance.x),.80);
    const paths=[[stance]];
    for(const z of [tail,nose]){
      paths.push([vec(start.x,0,z),vec(outside,0,z),stance]);
    }
    let best=null;
    for(const path of paths){
      let a=start,length=0,clear=true;
      for(const b of path){
        const d=a.distanceTo(b),steps=Math.ceil(d/.13);
        for(let i=1;i<=steps;i++){
          const p=a.clone().lerp(b,i/steps),w=world(p);
          // Walk round the wheels when approaching from the other side.
          if(walkerHitsBike(w.x,originS-w.z,walk.park,bike.profile) || blocked(w.x,originS-w.z,floor(w))){
            clear=false;break;
          }
        }
        if(!clear)break;
        a=b;length+=d;
      }
      if(clear && (!best || length<best.length))best={side:sign,stance,points:path.map(world),length};
    }
    return best;
  }
  const plan=route(preferred)??route(-preferred);
  if(!plan)return null;
  const {side}=plan,face=yaw+side*Math.PI/2;
  const limbs=[-1,1].map((sign,i)=>{
    const part=n=>joint((sign<0?'L_':'R_')+n);
    return {sign,mount:ride.limbs[i],arm:part('UpperArm'),elbow:part('Forearm'),hand:part('Hand'),
      thigh:part('Thigh'),knee:part('Calf'),foot:part('Foot')};
  });
  const hip=joint('Pelvis'),chest=joint('Spine1');
  let age=0,handling=0,index=0,standing,hipStart,hipOffset,startYaw;
  const target=vec(),q=new T.Quaternion();
  function prepare(){
    standing=actor.rest.map(([b])=>b.quaternion.clone());
    hipStart=point(hip);hipOffset=walker.worldToLocal(hipStart.clone());startYaw=walk.yaw;
    for(const l of limbs){
      l.handStart=point(l.hand);l.footStart=point(l.foot);
      l.handQ=rotation(l.hand);l.footQ=rotation(l.foot);
      l.armLength=point(l.arm).distanceTo(point(l.elbow))+point(l.elbow).distanceTo(l.handStart);
      l.legLength=point(l.thigh).distanceTo(point(l.knee))+point(l.knee).distanceTo(l.footStart);
    }
  }

  function approach(dt){
    const dest=plan.points[index],oldX=walk.x,oldS=walk.s;
    if(dest){
      const dx=dest.x-oldX,ds=originS-dest.z-oldS,d=Math.hypot(dx,ds);
      const f=d>.001?Math.min(1,1.65*dt/d):1;
      const nextX=oldX+dx*f,nextS=oldS+ds*f;
      if(blocked(nextX,nextS,walk.footGround(nextX,nextS)))return 'blocked';
      walk.x=nextX;walk.s=nextS;
      const towards=Math.atan2(-dx,ds);
      const aligning=index===plan.points.length-1?1-smooth(d,0,.60):0;
      walk.yaw=turn(walk.yaw,turn(towards,face,aligning),1-Math.exp(-11*dt));
      if(f===1)index++;
    }else walk.yaw=turn(walk.yaw,face,1-Math.exp(-13*dt));
    walk.jump.y=walk.footGround(walk.x,walk.s);
    walk.velocity=Math.hypot(walk.x-oldX,walk.s-oldS)/dt;
    walk.turnRate=0;walk.gait.update(walk,(walk.x-oldX)/dt,(walk.s-oldS)/dt,dt);
    walker.position.set(walk.x,walk.jump.y,originS-walk.s);walker.rotation.set(0,walk.yaw,0,'YXZ');
    seat.step(walk,walk.jump.y,walk.footGround,gaze);
    if(!dest && Math.cos(face-walk.yaw)>.999 && walk.gait.feet.every(f=>f.lift<.015))prepare();
  }

  const lift=groundedLift(bike,finalPos,finalQ,floor);
  function onGround(x,z){
    const p=vec(x,0,z).applyQuaternion(heading).add(finalPos);
    p.y=floor(p)+.095;return p;
  }
  function stepBetween(from,to,t,height){
    const p=from.clone().lerp(to,t);p.y+=height*Math.sin(Math.PI*t);return p;
  }
  function handle(dt){
    handling=Math.min(handleTime,handling+dt);
    const load=smooth(handling,0,.60),push=smooth(handling,.60,1.90);
    const mount=smooth(handling,1.90,3.35),saddle=smooth(handling,2.51,3.25);
    const settle=smooth(handling,3.13,handleTime);
    if(handling>.60 && handling-dt<1.90)lift(push);
    const bikeQ=rotation(bike.lean);
    const front=limbs[side>0?1:0],bar=rigPoint(front.mount.hand),rail=rigPoint(seatRail(side));
    const middle=bar.clone().lerp(rail,.52);
    const pelvis=middle.clone().add(vec(side*mix(.36,.34,push),0,.04).applyQuaternion(heading));
    pelvis.y=T.MathUtils.clamp(middle.y+.10,floor(pelvis)+.42,floor(pelvis)+.89);
    pelvis.lerp(hipStart,1-load);
    const inSeat=rigPoint(ride.hip);
    const beside=inSeat.clone().add(vec(side*.38,.045,-.09).applyQuaternion(heading));
    pelvis.lerp(beside,smooth(handling,1.83,2.36)).lerp(inSeat,saddle);
    pelvis.y+=.085*Math.sin(Math.PI*saddle);

    const poseYaw=turn(turn(startYaw,face,load),yaw,smooth(handling,1.79,2.56));
    const pitch=-load*mix(.97,.54,push)*(1-mount);
    walker.quaternion.setFromEuler(new T.Euler(pitch,poseYaw,side*.08*Math.sin(Math.PI*mount),'YXZ')).slerp(bikeQ,mount);
    // Counterbalance the swinging leg by shifting the chest over the tank.
    walker.quaternion.premultiply(q.setFromAxisAngle(vec(1,0,0).applyQuaternion(heading),-.36*Math.sin(Math.PI*mount)));
    walker.position.copy(pelvis).sub(target.copy(hipOffset).applyQuaternion(walker.quaternion));
    walk.x=pelvis.x;walk.s=originS-pelvis.z;walk.yaw=poseYaw;walk.jump.y=floor(pelvis);
    actor.rest.forEach(([b],i)=>b.quaternion.slerpQuaternions(standing[i],ride.bones[i],mount));
    walker.updateWorldMatrix(true,true);
    // Turn the shoulders along the two grips. Their height difference grows
    // as the motorcycle rolls up, particularly on the high-bar chopper.
    const rear=limbs[side>0?0:1];
    const line=point(front.arm).sub(point(rear.arm)).normalize();
    const tilt=new T.Quaternion().setFromUnitVectors(line,bar.clone().sub(rail).normalize());
    const brace=load*(1-smooth(handling,1.82,2.50));
    setWorldRotation(chest,new T.Quaternion().slerp(tilt,.80*brace).multiply(rotation(chest)));
    const constraints=[];
    for(const l of limbs){
      const near=l===front;
      const onBar=rigPoint(l.mount.hand);
      const hand=near?onBar:rail.clone().lerp(onBar,smooth(handling,1.86,2.65));
      if(!near)hand.y+=.18*Math.sin(Math.PI*smooth(handling,1.86,2.65));
      hand.lerp(l.handStart,1-load);
      const planted=onGround(side*(near?.50:.66),bike.spec.seat[1]+(near?-.20:.12));
      const advance=near?smooth(handling,1.15,1.60):smooth(handling,1.60,2.01);
      let foot=stepBetween(l.footStart,planted,advance,.085);
      const peg=rigPoint(l.mount.foot);
      if(near){
        foot=stepBetween(foot,peg,smooth(handling,1.91,2.27),.075);
      }else{
        // Lift the boot on the approach side before crossing the saddle.
        const over=vec(side*.64,bike.spec.seat[0]+.37,bike.spec.seat[1]+.55).applyQuaternion(heading).add(finalPos);
        foot=stepBetween(foot,over,smooth(handling,2.24,2.60),.04);
        const across=smooth(handling,2.60,3.06);
        over.add(vec(-side*1.14,0,-.25).applyQuaternion(heading));
        foot=stepBetween(foot,over,across,.07);
        foot=stepBetween(foot,peg,smooth(handling,3.03,3.38),.025);
      }
      l.handTarget=hand;l.footTarget=foot;
      constraints.push([hand.clone().sub(point(l.arm)),l.armLength-.005],
        [foot.clone().sub(point(l.thigh)),l.legLength-.003]);
    }
    // Shift the hips within reach of both grips and both boots. This lets
    // different skeletons lift the actual bike without stretching their arms.
    const shift=vec();
    for(let i=0;i<8;i++)for(const [center,reach] of constraints){
      target.subVectors(center,shift);
      const d=target.length();
      if(d>reach)shift.addScaledVector(target,(d-reach)/d);
    }
    walker.position.addScaledVector(shift,load*(1-settle));
    walker.updateWorldMatrix(true,true);
    for(const l of limbs){
      const near=l===front,sidePole=vec(l.sign*.65,-.10,.48).applyQuaternion(walker.quaternion);
      const palm=bikeQ.clone().multiply(l.mount.wrist),sole=bikeQ.clone().multiply(l.mount.sole);
      const armQ=l.arm.quaternion.clone(),elbowQ=l.elbow.quaternion.clone();
      const thighQ=l.thigh.quaternion.clone(),kneeQ=l.knee.quaternion.clone();
      bendLimb(l.arm,l.elbow,l.hand,l.handTarget,sidePole);
      const legPole=vec(l.sign*.27,.09,-1).applyAxisAngle(up,poseYaw);
      if(!near){
        const across=smooth(handling,2.52,3.02);
        const open=smooth(handling,2.16,2.51)*(1-smooth(handling,3.02,3.35));
        legPole.lerp(vec(side*mix(.80,-.78,across),.18,1).applyQuaternion(heading),open);
      }
      bendLimb(l.thigh,l.knee,l.foot,l.footTarget,legPole);
      const release=1-load+settle;
      l.arm.quaternion.slerp(armQ,release);l.elbow.quaternion.slerp(elbowQ,release);
      l.thigh.quaternion.slerp(thighQ,release);l.knee.quaternion.slerp(kneeQ,release);
      setWorldRotation(l.hand,q.slerpQuaternions(l.handQ,palm,load));
      setWorldRotation(l.foot,q.slerpQuaternions(l.footQ,sole,near?smooth(handling,1.91,2.27):mount));
    }
  }
  return {originS,side,yaw,
    step(dt){
      age+=dt;
      if(!standing)return approach(dt);
      handle(dt);
      if(handling>=handleTime)return 'mounted';
    },
    get cameraReturn(){return smooth(handling,handleTime-.64,handleTime);},
    get age(){return age;},get handling(){return handling;}
  };
}
