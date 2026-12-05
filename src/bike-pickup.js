import * as T from 'three';
import {basis,point,rotation,setWorldRotation} from './rig-pose.js';
import {walkerHitsBike} from './collision.js';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=vec(0,1,0),mix=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep;
const turn=(from,to,t)=>from+t*Math.atan2(Math.sin(to-from),Math.cos(to-from));
const handleTime=3.78;

// Keep the elbow or knee on the hinge measured from this skeleton's bind pose.
// Aiming the two bones independently can rotate the calf or forearm about its length.
export function makePickupLimb(upper,lower,tip,rest){
  const bind=rest.get(lower),neutral=rest.get(tip);
  const along=lower.position.clone().normalize(),axis=tip.position.clone().normalize();
  const next=axis.clone().applyQuaternion(bind),hinge=along.clone().cross(next).normalize();
  const bindAngle=along.angleTo(next),localFrame=basis(along,hinge).invert();
  const a=point(upper).distanceTo(point(lower)),b=point(lower).distanceTo(point(tip));
  const previousPlane=vec(),tipPose=neutral.clone();
  let forearmRoll=0;
  function pose(direction,normal,bend){
    setWorldRotation(upper,basis(direction,normal).multiply(localFrame));
    lower.quaternion.setFromAxisAngle(hinge,bend-bindAngle).multiply(bind);
  }
  function reach(target,pole,dt){
    const ray=target.clone().sub(point(upper)),distance=ray.length();
    ray.normalize();
    const span=T.MathUtils.clamp(distance,Math.abs(a-b)+.0001,a+b-.0001);
    const normal=pole.clone().cross(ray);
    // At full reach the projected elbow direction becomes ambiguous. Carry
    // its bend plane through that frame instead of flipping it across the arm.
    const carried=previousPlane.clone().addScaledVector(ray,-previousPlane.dot(ray));
    if(carried.lengthSq()>1e-6){
      carried.normalize();
      const angle=Math.atan2(ray.dot(carried.clone().cross(normal)),carried.dot(normal));
      normal.copy(carried).applyAxisAngle(ray,T.MathUtils.clamp(angle,-6*dt,6*dt));
    }else if(normal.lengthSq()<1e-8){
      normal.copy(hinge).applyQuaternion(rotation(upper));
      normal.addScaledVector(ray,-normal.dot(ray));
    }
    previousPlane.copy(normal.normalize());
    const out=ray.clone().cross(normal);
    const projected=(a*a+span*span-b*b)/(2*span);
    const direction=ray.clone().multiplyScalar(projected).addScaledVector(out,Math.sqrt(Math.max(0,a*a-projected*projected))).normalize();
    pose(direction,normal,Math.acos(T.MathUtils.clamp((span*span-a*a-b*b)/(2*a*b),-1,1)));
  }
  function orientTip(desired,limit,rollLimit=0,dt){
    const relative=rotation(lower).invert().multiply(desired);
    if(rollLimit){
      // Pronation is shared by the forearm. Keep the remaining wrist bend small.
      const delta=relative.clone().multiply(neutral.clone().invert());
      const roll=2*Math.atan2(axis.x*delta.x+axis.y*delta.y+axis.z*delta.z,delta.w);
      const wanted=T.MathUtils.clamp(turn(forearmRoll,roll,1),-rollLimit,rollLimit);
      forearmRoll+=T.MathUtils.clamp(wanted-forearmRoll,-4*dt,4*dt);
      const twist=new T.Quaternion().setFromAxisAngle(axis,forearmRoll);
      lower.quaternion.multiply(twist);
      relative.premultiply(twist.invert());
    }
    tip.quaternion.copy(neutral).rotateTowards(relative,limit);
    if(dt)tip.quaternion.copy(tipPose.rotateTowards(tip.quaternion,4.5*dt));
  }
  return {reach,pose,orientTip,length:a+b};
}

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
  const rest=new Map(actor.rest);
  const limbs=[-1,1].map((sign,i)=>{
    const part=n=>joint((sign<0?'L_':'R_')+n);
    const arm=part('UpperArm'),elbow=part('Forearm'),hand=part('Hand');
    const thigh=part('Thigh'),knee=part('Calf'),foot=part('Foot');
    return {sign,mount:ride.limbs[i],arm,elbow,hand,thigh,knee,foot,
      armChain:makePickupLimb(arm,elbow,hand,rest),legChain:makePickupLimb(thigh,knee,foot,rest)};
  });
  const hip=joint('Pelvis'),chest=joint('Spine1');
  let age=0,handling=0,index=0,standing,hipStart,hipOffset,startYaw;
  const target=vec(),q=new T.Quaternion();
  function prepare(){
    standing=actor.rest.map(([b])=>b.quaternion.clone());
    hipStart=point(hip);hipOffset=walker.worldToLocal(hipStart.clone());startYaw=walk.yaw;
    for(const l of limbs){
      l.handStart=point(l.hand);l.footStart=point(l.foot);
      l.footQ=rotation(l.foot);
      l.palmQ=rotation(l.hand);
      const finger=joint((l.sign<0?'L_':'R_')+'Finger2');
      l.knuckles=point(finger).sub(l.handStart).applyQuaternion(l.palmQ.clone().invert());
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
    const mount=smooth(handling,1.90,3.63),saddle=smooth(handling,2.52,3.48);
    const weight=smooth(handling,2.12,2.60)*(1-smooth(handling,2.90,3.56));
    const swing=smooth(handling,2.16,2.57)*(1-smooth(handling,2.98,3.52));
    const across=smooth(handling,2.48,3.14),settle=smooth(handling,3.43,handleTime);
    if(handling>.60 && handling-dt<1.90)lift(push);
    const bikeQ=rotation(bike.lean);
    const front=limbs[side>0?1:0],bar=rigPoint(front.mount.hand),rail=rigPoint(seatRail(side));
    const middle=bar.clone().lerp(rail,.52);
    const pelvis=middle.clone().add(vec(side*mix(.36,.34,push),0,.04).applyQuaternion(heading));
    pelvis.y=T.MathUtils.clamp(middle.y+.10,floor(pelvis)+.42,floor(pelvis)+.89);
    pelvis.lerp(hipStart,1-load);
    const inSeat=rigPoint(ride.hip);
    const beside=inSeat.clone().add(vec(side*.33,.045,.045).applyQuaternion(heading));
    pelvis.lerp(beside,smooth(handling,1.83,2.36)).lerp(inSeat,saddle);
    pelvis.add(vec(0,.17,.10).applyQuaternion(heading).multiplyScalar(weight));

    const poseYaw=turn(turn(startYaw,face,load),yaw+side*.30*(1-across),smooth(handling,1.69,2.52));
    const pitch=-load*mix(.97,.54,push)*(1-mount);
    walker.quaternion.setFromEuler(new T.Euler(pitch,poseYaw,side*.08*Math.sin(Math.PI*mount),'YXZ')).slerp(bikeQ,mount);
    // Counterbalance the swinging leg by shifting the chest over the tank.
    walker.quaternion.premultiply(q.setFromAxisAngle(vec(1,0,0).applyQuaternion(heading),-.23*weight));
    walker.position.copy(pelvis).sub(target.copy(hipOffset).applyQuaternion(walker.quaternion));
    walk.x=pelvis.x;walk.s=originS-pelvis.z;walk.yaw=poseYaw;walk.jump.y=floor(pelvis);
    actor.rest.forEach(([b],i)=>b.quaternion.slerpQuaternions(standing[i],ride.bones[i],
      b.name.includes('_Finger')?smooth(handling,.32,.72):mount));
    walker.updateWorldMatrix(true,true);
    if(weight>0){
      const shoulders=rotation(chest);
      const open=q.setFromEuler(new T.Euler(-.27*weight,side*(.62-.30*across)*weight,0,'YXZ'));
      const pivot=heading.clone().multiply(open).multiply(inverse);
      setWorldRotation(hip,pivot.multiply(rotation(hip)));
      setWorldRotation(chest,rotation(chest).slerp(shoulders,.78));
    }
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
      const transfer=near?1:smooth(handling,1.86,2.65);
      const hand=rail.clone().lerp(onBar,transfer);
      if(!near)hand.y+=.18*Math.sin(Math.PI*transfer);
      // Anchor the palm on the rail or grip while the wrist changes angle.
      hand.addScaledVector(l.knuckles.clone().applyQuaternion(bikeQ.clone().multiply(l.mount.wrist)),transfer);
      hand.sub(l.knuckles.clone().applyQuaternion(l.palmQ));
      hand.lerp(l.handStart,1-load);
      const planted=onGround(side*(near?.50:.66),bike.spec.seat[1]+(near?-.20:.12));
      const advance=near?smooth(handling,1.15,1.60):smooth(handling,1.60,2.01);
      let foot=stepBetween(l.footStart,planted,advance,.085);
      const peg=rigPoint(l.mount.foot);
      foot=stepBetween(foot,peg,near?smooth(handling,1.89,2.26):across,near?.075:0);
      l.handTarget=hand;l.footTarget=foot;
      constraints.push([hand.clone().sub(point(l.arm)),l.armChain.length-.012,1],
        [foot.clone().sub(point(l.thigh)),l.legChain.length-.008,near?1:1-swing]);
    }
    // Shift the hips within reach of both grips and both boots. This lets
    // different skeletons lift the actual bike without stretching their arms.
    const shift=vec();
    for(let i=0;i<8;i++)for(const [center,reach,contact] of constraints){
      target.subVectors(center,shift);
      const d=target.length();
      if(d>reach)shift.addScaledVector(target,contact*(d-reach)/d);
    }
    walker.position.addScaledVector(shift,load*(1-settle));
    walker.updateWorldMatrix(true,true);
    for(const l of limbs){
      const near=l===front,sidePole=vec(l.sign*.58,-1,.40).applyAxisAngle(up,poseYaw);
      const palm=bikeQ.clone().multiply(l.mount.wrist),sole=bikeQ.clone().multiply(l.mount.sole);
      const joints=[l.arm,l.elbow,l.hand,l.thigh,l.knee,l.foot],base=joints.map(b=>b.quaternion.clone());
      l.armChain.reach(l.handTarget,sidePole,dt);
      const grip=near?1:mix(.16,1,smooth(handling,1.86,2.67));
      l.armChain.orientTip(palm,.52*grip,1.22*grip,dt);
      const kneeOut=near?0:smooth(handling,2.68,3.04)*(1-smooth(handling,3.28,3.59));
      const legPole=vec(l.sign*(.27+.85*kneeOut),.06,-1).applyAxisAngle(up,poseYaw);
      l.legChain.reach(l.footTarget,legPole,dt);
      l.legChain.orientTip(q.slerpQuaternions(l.footQ,sole,near?smooth(handling,1.24,2.26):mount),.80);
      if(!near && swing>0){
        // Push off, flex the knee and carry the trailing boot around the back
        // of the saddle with the hip. The shin stays on its anatomical hinge.
        const leg=[l.thigh,l.knee,l.foot],supported=leg.map(b=>b.quaternion.clone());
        const sweep=heading.clone().multiply(q.setFromEuler(new T.Euler(-.20-1.03*weight,
          side*mix(.64,-1.30,across),-side*.22*across,'YXZ')));
        l.legChain.pose(vec(0,-1,0).applyQuaternion(sweep),vec(-1,0,0).applyQuaternion(sweep),.52+.64*weight);
        l.legChain.orientTip(sole,.50);
        leg.forEach((b,i)=>b.quaternion.slerp(supported[i],1-swing));
      }
      const release=1-load+settle;
      joints.forEach((b,i)=>b.quaternion.slerp(base[i],release));
      l.palmQ.copy(rotation(l.hand));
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
