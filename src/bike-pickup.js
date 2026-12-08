import * as T from 'three';
import {aim,basis,point,rotation,setWorldRotation} from './rig-pose.js';
import {walkerHitsBike} from './collision.js';
import {pickupApproach} from './pickup-approach.js';
import {belowBridge} from './coastline.js';

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=vec(0,1,0),mix=T.MathUtils.lerp,smooth=T.MathUtils.smoothstep;
const turn=(from,to,t)=>from+t*Math.atan2(Math.sin(to-from),Math.cos(to-from));
const handleTime=3.78;

// Carry the elbow plane of the reference pose towards the grip. A fixed world
// pole can point through the shoulder-to-wrist line as the rider changes sides.
export function reachPickupGrip(limb,weight,contact,forward,grasp=0){
  const {arm,elbow,hand}=limb;
  for(const pose of limb.armPose)pose.joint.quaternion.slerpQuaternions(pose.start,pose.seated,weight);
  const shoulder=point(arm),upper=point(elbow).sub(shoulder);
  const wrist=point(hand),reference=wrist.clone().sub(shoulder).normalize();
  const ray=wrist.lerp(limb.handTarget,contact).sub(shoulder);
  // On high bars the straight reach can pass right through the shoulder.
  // Lead the hand around it on the tank side until the grip is clear.
  const clearance=.46*limb.armLength;
  ray.addScaledVector(forward,clearance*(1-grasp)*(1-smooth(ray.length(),0,clearance*1.35)));
  const distance=ray.length();
  if(distance<.001)return;
  ray.divideScalar(distance);
  const sweep=new T.Quaternion().setFromUnitVectors(reference,ray);
  const out=upper.clone().addScaledVector(reference,-upper.dot(reference));
  if(out.lengthSq()<1e-8)return;
  out.normalize().applyQuaternion(sweep);
  const a=upper.length(),b=point(elbow).distanceTo(point(hand));
  const reach=T.MathUtils.clamp(distance,Math.abs(a-b)+.0001,a+b-.0001);
  const along=(a*a+reach*reach-b*b)/(2*reach);
  const elbowTarget=shoulder.clone().addScaledVector(ray,along).addScaledVector(out,Math.sqrt(Math.max(0,a*a-along*along)));
  setWorldRotation(arm,sweep.multiply(rotation(arm)));
  aim(arm,elbow,elbowTarget);
  aim(elbow,hand,shoulder.addScaledVector(ray,reach));
}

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
  // Swivel the knee around the hip-to-ankle line. Twisting the femur in
  // isolation would send the bent shin and the boot back through the bike.
  function relaxHip(reference,weight){
    const delta=reference.clone().invert().multiply(upper.quaternion);
    const ray=point(tip).sub(point(upper)).normalize();
    const axis=ray.applyQuaternion(rotation(upper).invert());
    // Of the poses that reach this ankle with the same knee flexion, choose
    // the one closest to the hip's reference rotation (swing-twist projection).
    const projection=axis.x*delta.x+axis.y*delta.y+axis.z*delta.z;
    const swivel=turn(0,-2*Math.atan2(projection,delta.w),1);
    upper.quaternion.multiply(new T.Quaternion().setFromAxisAngle(axis,weight*swivel));
  }
  return {reach,pose,orientTip,relaxHip,length:a+b};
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

// The walk controller has already chosen a clear landing beside the bike.
// Sample its standing pose so the last step joins the walking rig exactly.
export function makeBikeDismount(bike,seat,walker,walk,gaze,ground){
  bike.root.position.z=0;
  seat.onFoot(walker);
  walker.position.set(walk.x,walk.jump.y,walk.park.s-walk.s);
  walker.rotation.set(0,walk.yaw,0,'YXZ');
  seat.step(walk,walk.jump.y,walk.footGround,gaze);
  return makeBikePickup(bike,seat,walker,walk,gaze,null,ground,null,true);
}

// Work in one fixed scene origin throughout the transfer.
// The motorcycle, pedestrian gait and terrain all see the same contact points.
export function makeBikePickup(bike,seat,walker,walk,gaze,finish,ground,blocked,dismounting=false){
  const originS=dismounting?walk.park.s:walk.s,yaw=walk.park.yaw,begin=bike.root.position.clone();
  const heading=new T.Quaternion().setFromAxisAngle(up,yaw),inverse=heading.clone().invert();
  const forward=vec(0,0,-1).applyQuaternion(heading);
  const local=p=>p.clone().sub(begin).applyQuaternion(inverse);
  const world=p=>p.clone().applyQuaternion(heading).add(begin);
  const floor=p=>ground(p.x,originS-p.z);
  const stanceOrigin=finish?vec(finish.x,finish.y,originS-finish.s):begin;
  const lift=finish && groundedLift(bike,stanceOrigin,
    new T.Quaternion().setFromEuler(new T.Euler(finish.pitch,yaw,0,'YXZ')),floor);
  const actor=seat.active,ride=actor.seated,joint=n=>actor.model.getObjectByName('Bip01_'+n);
  const rigPoint=p=>bike.lean.localToWorld(p.clone());
  const barPoint=l=>bike.fork.localToWorld(l.hand.clone().sub(bike.fork.position));
  const seatRail=sign=>vec(sign*.16,bike.spec.seat[0]+.025,bike.spec.seat[1]+.07);
  const riderStart=local(walker.position);
  const down=up.clone().applyQuaternion(rotation(bike.lean)).applyQuaternion(inverse).x;
  const preferred=Math.sign(lift && Math.abs(down)>.22?down:riderStart.x)||-1;

  function gripStances(sign){
    const hand=local(barPoint(ride.limbs[sign>0?1:0])),rail=local(rigPoint(seatRail(sign)));
    const stance=hand.lerp(rail,.52);
    stance.x=sign*Math.max(.52,sign*stance.x+.42);stance.y=0;
    const stances=[];
    for(const out of [0,.16,.32])for(const along of [0,-.24,.24]){
      const w=world(vec(stance.x+sign*out,0,stance.z+along));
      stances.push({x:w.x,s:originS-w.z,side:sign});
    }
    return stances;
  }
  function canApproach(x,s){
    const h=ground(x,s),park=walk.park;
    return Number.isFinite(h) && belowBridge(park.s,park.y)===belowBridge(s,h) &&
      !walkerHitsBike(x,s,park,bike.profile) && !blocked(x,s,h);
  }
  const stances=dismounting?[]:[...gripStances(preferred),...gripStances(-preferred)];
  const plan=dismounting?{side:preferred}:pickupApproach(walk,stances,canApproach);
  if(!plan)return null;
  const {side}=plan,face=yaw+side*Math.PI/2;
  const rest=new Map(actor.rest);
  const limbs=[-1,1].map((sign,i)=>{
    const part=n=>joint((sign<0?'L_':'R_')+n);
    const arm=part('UpperArm'),elbow=part('Forearm'),hand=part('Hand');
    const thigh=part('Thigh'),knee=part('Calf'),foot=part('Foot');
    return {sign,mount:ride.limbs[i],arm,elbow,hand,thigh,knee,foot,
      armLength:point(arm).distanceTo(point(elbow))+point(elbow).distanceTo(point(hand)),
      armPose:[arm,elbow,hand].map(joint=>({joint,seated:ride.bones[actor.rest.findIndex(([bone])=>bone===joint)]})),
      legChain:makePickupLimb(thigh,knee,foot,rest)};
  });
  const hip=joint('Pelvis'),chest=joint('Spine1');
  // A parked bike starts at the grip-and-mount part of the same motion.
  // Blend in from the actual standing pose on either side of the saddle.
  const reachStart=lift?0:1.40;
  let age=0,handling=dismounting?handleTime:reachStart,index=0,standing,hipStart,hipOffset,startYaw;
  let lastDetour=-Infinity;
  const target=vec(),q=new T.Quaternion();
  function prepare(){
    standing=actor.rest.map(([b])=>b.quaternion.clone());
    hipStart=point(hip);hipOffset=walker.worldToLocal(hipStart.clone());startYaw=walk.yaw;
    for(const l of limbs){
      l.handStart=point(l.hand);l.footStart=point(l.foot);
      l.handStartQ=rotation(bike.lean).invert().multiply(rotation(l.hand));
      l.footQ=rotation(l.foot);
      if(!lift && l.sign!==side){
        const stance=local(l.footStart);
        const x=side*T.MathUtils.clamp(mix(.58,side*stance.x,.45),.58,.78);
        const z=mix(bike.spec.seat[1]+.09,stance.z,.57);
        l.plant=onGround(x,z);
        l.plant.y=floor(l.plant)+l.footStart.y-floor(l.footStart);
      }
      for(const pose of l.armPose)pose.start=pose.joint.quaternion.clone();
    }
  }

  function approach(dt){
    const dest=plan.points[index],oldX=walk.x,oldS=walk.s;
    if(dest){
      const dx=dest.x-oldX,ds=dest.s-oldS,d=Math.hypot(dx,ds);
      const f=d>.001?Math.min(1,1.65*dt/d):1;
      const nextX=oldX+dx*f,nextS=oldS+ds*f;
      if(blocked(nextX,nextS,walk.footGround(nextX,nextS))){
        // A pedestrian or car may have moved into the approach since E was pressed.
        if(age-lastDetour<.5)return 'blocked';
        const detour=pickupApproach(walk,stances.filter(p=>p.side===side),canApproach);
        if(!detour)return 'blocked';
        plan.points=detour.points;index=0;lastDetour=age;return;
      }
      walk.x=nextX;walk.s=nextS;
      const towards=Math.atan2(-dx,ds);
      const aligning=index===plan.points.length-1?1-smooth(d,0,.60):0;
      const desired=turn(walk.yaw,turn(towards,face,aligning),1-Math.exp(-11*dt));
      walk.yaw=lift?desired:walk.yaw+T.MathUtils.clamp(desired-walk.yaw,-4.5*dt,4.5*dt);
      if(f===1)index++;
    }else walk.yaw=turn(walk.yaw,face,1-Math.exp(-13*dt));
    walk.jump.y=walk.footGround(walk.x,walk.s);
    walk.velocity=Math.hypot(walk.x-oldX,walk.s-oldS)/dt;
    walk.turnRate=0;walk.gait.update(walk,(walk.x-oldX)/dt,(walk.s-oldS)/dt,dt);
    walker.position.set(walk.x,walk.jump.y,originS-walk.s);walker.rotation.set(0,walk.yaw,0,'YXZ');
    seat.step(walk,walk.jump.y,walk.footGround,gaze);
    if(!dest && Math.cos(face-walk.yaw)>.999 && walk.gait.feet.every(f=>f.lift<.015))prepare();
  }

  function onGround(x,z){
    const p=vec(x,0,z).applyQuaternion(heading).add(stanceOrigin);
    p.y=floor(p)+.095;return p;
  }
  function stepBetween(from,to,t,height){
    const p=from.clone().lerp(to,t);p.y+=height*Math.sin(Math.PI*t);return p;
  }
  // Both ordinary transfers use the same path. t runs from the riding pose
  // to the standing pose on dismount, and backwards when mounting.
  function saddleFoot(l,peg,t){
    if(l.sign===side){
      return stepBetween(peg,l.footStart,smooth(t,.71,.89),.15);
    }
    // Contact targets on either end of the swing: first clear the peg,
    // then land outside the saddle before the supporting foot steps down.
    const withdraw=smooth(t,.035,.34),cross=smooth(t,.23,.60),lower=smooth(t,.49,.70);
    const p=local(peg),plant=local(l.plant);
    p.x=mix(mix(p.x,l.sign*.30,smooth(t,0,.23)),plant.x,cross);
    const crest=rigPoint(vec(0,bike.spec.seat[0]+.19,bike.spec.seat[1]+.22));
    p.z=mix(mix(p.z,local(crest).z,withdraw),plant.z,lower)+.11*Math.sin(Math.PI*cross);
    const boot=world(p);
    boot.y=mix(mix(peg.y,crest.y,withdraw),l.plant.y,lower)+.09*Math.sin(Math.PI*cross);
    return stepBetween(boot,l.footStart,smooth(t,.89,1),.060);
  }
  function handle(dt){
    handling=T.MathUtils.clamp(handling+(dismounting?-dt:dt),reachStart,handleTime);
    const load=smooth(handling,reachStart,reachStart+.60),push=lift?smooth(handling,.60,1.90):1;
    const mount=smooth(handling,1.90,3.63),saddle=smooth(handling,2.52,3.48);
    const weight=smooth(handling,2.12,2.60)*(1-smooth(handling,2.90,3.56));
    const swing=smooth(handling,2.16,2.57)*(1-smooth(handling,2.98,3.52));
    const across=smooth(handling,2.48,3.14),settle=smooth(handling,3.43,handleTime);
    const off=(handleTime-handling)/(handleTime-reachStart);
    if(lift && handling>.60 && handling-dt<1.90)lift(push);
    const bikeQ=rotation(bike.lean);
    const front=limbs[side>0?1:0],bar=barPoint(front.mount),rail=rigPoint(seatRail(side));
    const inSeat=rigPoint(ride.hip);
    let pelvis;
    if(!lift){
      // Rise over the supporting peg. The chopper's forward controls place
      // it farther from the saddle than on the two shorter bikes.
      const peg=rigPoint(front.mount.foot);
      const support=rigPoint(vec(side*.19,0,mix(bike.spec.seat[1],front.mount.foot.z,.47)));
      const reach=front.legChain.length*.98;
      const span=Math.hypot(support.x-peg.x,support.z-peg.z);
      support.y=peg.y+Math.sqrt(Math.max(0,reach*reach-span*span));
      pelvis=inSeat.clone().lerp(support,smooth(off,.035,.28));
      pelvis.y=mix(inSeat.y,support.y,smooth(off,0,.23));
      pelvis.addScaledVector(vec(side,0,0).applyQuaternion(heading),.28*smooth(off,.25,.64));
      pelvis.lerp(hipStart,smooth(off,.55,.98));
    }else{
      const middle=bar.clone().lerp(rail,.52);
      pelvis=middle.clone().add(vec(side*mix(.36,.34,push),0,.04).applyQuaternion(heading));
      pelvis.y=T.MathUtils.clamp(middle.y+.10,floor(pelvis)+.42,floor(pelvis)+.89);
      pelvis.lerp(hipStart,1-load);
      const beside=inSeat.clone().add(vec(side*.33,.045,.045).applyQuaternion(heading));
      pelvis.lerp(beside,smooth(handling,1.83,2.36)).lerp(inSeat,saddle);
      pelvis.add(vec(0,.17,.10).applyQuaternion(heading).multiplyScalar(weight));
    }
    const pivot=(.32*smooth(off,.08,.30)+.54*smooth(off,.37,.63))*(1-smooth(off,.63,.94));
    const poseYaw=!lift?turn(yaw,startYaw,smooth(off,.66,1))+side*pivot:
      turn(turn(startYaw,face,load),yaw+side*.30*(1-across),smooth(handling,1.69,2.52));
    const pitch=-load*(lift?mix(.97,.54,push):.26)*(1-mount);
    walker.quaternion.setFromEuler(new T.Euler(pitch,poseYaw,side*.08*Math.sin(Math.PI*mount),'YXZ')).slerp(bikeQ,lift?mount:1-smooth(off,0,.22));
    // Counterbalance the swinging leg by shifting the chest over the tank.
    const leanForward=lift?.23*weight:.43*smooth(off,.04,.30)*(1-smooth(off,.54,.83));
    walker.quaternion.premultiply(q.setFromAxisAngle(vec(1,0,0).applyQuaternion(heading),-leanForward));
    walker.position.copy(pelvis).sub(target.copy(hipOffset).applyQuaternion(walker.quaternion));
    walk.x=pelvis.x;walk.s=originS-pelvis.z;walk.yaw=poseYaw;walk.jump.y=floor(pelvis);
    for(const l of limbs){
      const near=l===front;
      l.contact=lift?load:near?smooth(handling,1.70,2.25):smooth(handling,1.94,2.68);
      l.transfer=near || !lift?1:smooth(handling,1.86,2.65);
      l.close=smooth(l.contact,.74,1)*(1-.88*Math.sin(Math.PI*l.transfer));
    }
    actor.rest.forEach(([b],i)=>b.quaternion.slerpQuaternions(standing[i],ride.bones[i],
      b.name.includes('_Finger')?limbs[b.name.includes('_L_')?0:1].close:mount));
    walker.updateWorldMatrix(true,true);
    if(weight>0){
      const shoulders=rotation(chest);
      const open=q.setFromEuler(new T.Euler(-.27*weight,lift?side*(.62-.30*across)*weight:0,0,'YXZ'));
      const pivot=heading.clone().multiply(open).multiply(inverse);
      setWorldRotation(hip,pivot.multiply(rotation(hip)));
      setWorldRotation(chest,rotation(chest).slerp(shoulders,.78));
    }
    // Turn the shoulders along the two grips. Their height difference grows
    // as the motorcycle rolls up, particularly on the high-bar chopper.
    const rear=limbs[side>0?0:1];
    const line=point(front.arm).sub(point(rear.arm)).normalize();
    const tilt=new T.Quaternion().setFromUnitVectors(line,bar.clone().sub(rail).normalize());
    const brace=lift?load*(1-smooth(handling,1.82,2.50)):0;
    setWorldRotation(chest,new T.Quaternion().slerp(tilt,.80*brace).multiply(rotation(chest)));
    const constraints=[];
    for(const l of limbs){
      const near=l===front;
      const onBar=barPoint(l.mount);
      const transfer=l.transfer;
      const hand=rail.clone().lerp(onBar,transfer);
      if(!near)hand.y+=.18*Math.sin(Math.PI*transfer);
      // Approach from above and behind the rubber, with the palm already
      // facing the grip before the fingers wrap around it.
      const hover=transfer*(1-smooth(l.contact,.68,1));
      hand.y+=.13*hover;
      hand.addScaledVector(forward,-.15*hover);
      hand.lerp(l.handStart,1-load);
      const peg=rigPoint(l.mount.foot);
      let foot;
      if(!lift)foot=saddleFoot(l,peg,off);
      else{
        const planted=onGround(side*(near?.50:.66),bike.spec.seat[1]+(near?-.20:.12));
        const advance=near?smooth(handling,1.15,1.60):smooth(handling,1.60,2.01);
        const step=stepBetween(l.footStart,planted,advance,.085);
        foot=stepBetween(step,peg,near?smooth(handling,1.89,2.26):across,near?.075:0);
      }
      l.handTarget=hand;l.footTarget=foot;
      constraints.push([hand.clone().sub(point(l.arm)),l.armLength-.012,lift?1:l.contact],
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
    const balance=!lift?smooth(off,0,.10)*(1-smooth(off,.94,1)):load*(1-settle);
    walker.position.addScaledVector(shift,balance);
    walker.updateWorldMatrix(true,true);
    for(const l of limbs){
      const near=l===front,sole=bikeQ.clone().multiply(l.mount.sole);
      const joints=[l.thigh,l.knee,l.foot],base=joints.map(b=>b.quaternion.clone());
      const farGrip=lift?load*mix(.30,1,smooth(handling,1.86,2.65)):smooth(handling,1.62,2.48);
      // Take the near grip first. The far hand meets the bar as the chest
      // turns over the saddle instead of reaching across the rider's body.
      reachPickupGrip(l,near?load:farGrip,l.contact,forward,l.close);
      const align=smooth(l.contact,0,.80)*(lift && !near?mix(.38,1,l.transfer):1);
      const steering=new T.Quaternion().slerp(bike.fork.quaternion,align);
      setWorldRotation(l.hand,steering.multiply(q.slerpQuaternions(l.handStartQ,l.mount.wrist,align)).premultiply(bikeQ));
      if(!lift){
        const unweighted=near?0:smooth(off,.07,.29);
        const loft=unweighted*(1-smooth(off,.50,.72));
        const pole=vec(l.sign*(.75+loft),.07+.85*loft,-1).applyAxisAngle(up,near?yaw:poseYaw);
        let guide=base[0];
        const carry=near?0:smooth(off,.15,.35)*(1-smooth(off,.51,.70));
        if(carry>0){
          // Carry a bent leg behind the pelvis. Blend its ankle back onto
          // the contact path in world space so the heel cannot swing past it.
          const sweep=smooth(off,.22,.59);
          const frame=new T.Quaternion().setFromEuler(new T.Euler(
            mix(-1.20,-1.07,sweep),poseYaw+l.sign*mix(.25,.08,sweep),l.sign*mix(.64,.18,sweep),'YXZ'));
          const bend=mix(1.18,.92,sweep)+.11*Math.sin(Math.PI*sweep);
          l.legChain.pose(vec(0,-1,0).applyQuaternion(frame),vec(-1,0,0).applyQuaternion(frame),bend);
          l.footTarget.lerp(point(l.foot),carry);
          guide=guide.clone().slerp(l.thigh.quaternion,carry);
        }
        l.legChain.reach(l.footTarget,pole,dt);
        if(unweighted>0)l.legChain.relaxHip(guide,unweighted);
        const tilt=q.setFromEuler(new T.Euler(-.12*loft,side*.36*loft,0,'YXZ'));
        const boot=sole.clone().slerp(l.footQ,smooth(off,.2,.85));
        boot.premultiply(heading.clone().multiply(tilt).multiply(inverse));
        l.legChain.orientTip(boot,.65+.16*loft);
        const releasePeg=near?smooth(off,.70,.85):smooth(off,.045,.19);
        if(releasePeg<1)setWorldRotation(l.foot,sole.slerp(rotation(l.foot),releasePeg));
      }else{
        const kneeOut=near?0:smooth(handling,2.68,3.04)*(1-smooth(handling,3.28,3.59));
        const legPole=vec(l.sign*(.27+.85*kneeOut),.06,-1).applyAxisAngle(up,poseYaw);
        l.legChain.reach(l.footTarget,legPole,dt);
        l.legChain.orientTip(q.slerpQuaternions(l.footQ,sole,near?smooth(handling,1.24,2.26):mount),.80);
      }
      if(lift && !near && swing>0){
        // Push off, flex the knee and carry the trailing boot around the back
        // of the saddle with the hip. The shin stays on its anatomical hinge.
        const leg=[l.thigh,l.knee,l.foot],supported=leg.map(b=>b.quaternion.clone());
        const sweep=heading.clone().multiply(q.setFromEuler(new T.Euler(-.20-1.03*weight,
          side*mix(.64,-1.30,across),-side*.22*across,'YXZ')));
        l.legChain.pose(vec(0,-1,0).applyQuaternion(sweep),vec(-1,0,0).applyQuaternion(sweep),.52+.64*weight);
        l.legChain.orientTip(sole,.50);
        leg.forEach((b,i)=>b.quaternion.slerp(supported[i],1-swing));
      }
      const release=!lift?1-smooth(off,0,.10)+smooth(off,.95,1):1-load+settle;
      joints.forEach((b,i)=>b.quaternion.slerp(base[i],release));
    }
  }
  const landing=dismounting && {x:walk.x,s:walk.s,y:walk.jump.y,yaw:walk.yaw};
  if(dismounting){prepare();handle(0);}
  return {originS,side,yaw,dismounting,
    step(dt){
      age+=dt;
      if(!standing)return approach(dt);
      handle(dt);
      if(dismounting){
        if(handling<=reachStart){
          walk.startWalking({x:landing.x,s:landing.s},walk.park,walk.site,landing.yaw,landing.y);
          return 'dismounted';
        }
        return;
      }
      if(handling>=handleTime)return 'mounted';
    },
    get cameraReturn(){return smooth(handling,handleTime-.64,handleTime);},
    get age(){return age;},get handling(){return handling;}
  };
}
