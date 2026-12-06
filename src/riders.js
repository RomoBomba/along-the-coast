import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LANDING_TIME } from './shore-walk.js';
import { point, rotation, setWorldRotation, aim, bendLimb, basis } from './rig-pose.js';
import { makeGetUp } from './get-up.js';
import alexModel from './assets/riders/alex.glb';
import maxModel from './assets/riders/max.glb';
import alexPortrait from './assets/riders/alex.jpg';
import maxPortrait from './assets/riders/max.jpg';

export const riders = [
  {id:'alex', name:'Алекс', portrait:alexPortrait, model:alexModel},
  {id:'max', name:'Макс', portrait:maxPortrait, model:maxModel},
];

const axisX = new T.Vector3(1,0,0);
const axisY = new T.Vector3(0,1,0);

// Pose in bike-local space before mounting the model. Precompute small steering
// intervals so the moving hands follow the grips without solving IK every frame.
function seatRider(model,bike) {
  model.rotation.y=Math.PI;
  const {spec,fork,grips}=bike;
  model.position.set(0,spec.seat[0]-.755,spec.seat[1]-.09);
  model.updateMatrixWorld(true);
  const bone=name=>model.getObjectByName('Bip01_'+name);
  const spine=bone('Spine1');
  setWorldRotation(spine,new T.Quaternion().setFromAxisAngle(axisX,-.37).multiply(rotation(spine)));
  const neck=bone('Neck');
  setWorldRotation(neck,new T.Quaternion().setFromAxisAngle(axisX,.075).multiply(rotation(neck)));
  const head=bone('Head');
  const headRest=head.quaternion.clone();
  const headYawAxis=axisY.clone().applyQuaternion(rotation(head.parent).invert());
  const arms=[];
  // Cover the full fork travel on all bikes, including tight city turns.
  const poseAngleStep=.025, poseStepsPerSide=22;
  for(const [side,sign] of [['R',1],['L',-1]]) {
    const limb=name=>bone(side+'_'+name);
    const foot=limb('Foot'), footQ=rotation(foot);
    bendLimb(limb('Thigh'),limb('Calf'),foot,new T.Vector3(sign*spec.peg[0],spec.peg[1]+.095,spec.peg[2]+.075),new T.Vector3(sign*.33,.10,-1));
    setWorldRotation(foot,footQ);

    const clavicle=limb('Clavicle'),upper=limb('UpperArm'), lower=limb('Forearm'), hand=limb('Hand');
    const armReach=point(upper).distanceTo(point(lower))+point(lower).distanceTo(point(hand))-.001;
    const digit=i=>limb('Finger'+i);
    const palm=point(digit(1)).lerp(point(digit(4)),.5).sub(point(hand));
    const across=point(digit(1)).sub(point(digit(4))).normalize();
    const palmLength=palm.length();
    const rest=basis(palm.normalize(),across).invert().multiply(rotation(hand));
    // Work around the actual rubber cylinder. The knuckles sit over its
    // forward edge and the wrist stays behind them, tangent to the grip.
    const [gx,gy,gz]=spec.gripAxis;
    const axis=new T.Vector3(-sign*gx,gy,gz).normalize();
    const up=axisY.clone().addScaledVector(axis,-axis.y).normalize();
    const forward=axis.clone().cross(up).multiplyScalar(sign);
    const wristOffset=up.clone().multiplyScalar(spec.gripRadius+.010).addScaledVector(forward,.015-palmLength);
    const handRotation=basis(forward,axis).multiply(rest);
    const joints=[clavicle,upper,lower,hand], initial=joints.map(j=>j.quaternion.clone()), poses=[];
    // Close the fingers towards the palm; their bend direction is set in
    // world space once the hand is resting on the straight handlebar.
    for(let step=-poseStepsPerSide;step<=poseStepsPerSide;step++) {
      const yaw=step*poseAngleStep;
      joints.forEach((j,i)=>j.quaternion.copy(initial[i]));
      clavicle.updateWorldMatrix(true,true);
      const grip=grips.get(sign);
      const wrist=grip.clone().add(wristOffset).applyAxisAngle(axisY,yaw).add(fork.position);
      // On full lock the far hand also needs the shoulder to reach forward.
      if(point(upper).distanceTo(wrist)>armReach){
        const pivot=point(clavicle),shoulder=point(upper).sub(pivot),target=wrist.clone().sub(pivot);
        const a=shoulder.length(),d=target.length(),angle=shoulder.angleTo(target);
        const allowed=Math.acos(T.MathUtils.clamp((a*a+d*d-armReach*armReach)/(2*a*d),-1,1));
        if(angle>allowed){
          const turn=new T.Quaternion().setFromUnitVectors(shoulder.normalize(),target.normalize());
          const reach=new T.Quaternion().slerp(turn,1-allowed/angle);
          setWorldRotation(clavicle,reach.multiply(rotation(clavicle)));
        }
      }
      bendLimb(upper,lower,hand,wrist,new T.Vector3(sign*.7,-1,.33));
      setWorldRotation(hand,new T.Quaternion().setFromAxisAngle(axisY,yaw).multiply(handRotation));
      if(step===0) {
        for(let i=1;i<=4;i++) {
          const base=digit(i), mid=digit(i+'1'), tip=digit(i+'2');
          aim(base,mid,point(base).addScaledVector(forward,.56).addScaledVector(up,-.83));
          aim(mid,tip,point(mid).addScaledVector(forward,-.62).addScaledVector(up,-.78));
        }
        const thumb=digit(0),mid=digit('01'),tip=digit('02');
        aim(thumb,mid,point(thumb).addScaledVector(axis,.50).addScaledVector(up,-.86));
        aim(mid,tip,point(mid).addScaledVector(forward,.80).addScaledVector(up,-.60));
      }
      poses.push(joints.map(j=>j.quaternion.clone()));
    }
    arms.push({joints,poses});
  }
  const yawQ=new T.Quaternion();
  return (yaw,look)=>{
    const last=2*poseStepsPerSide;
    const t=T.MathUtils.clamp(yaw/poseAngleStep+poseStepsPerSide,0,last);
    const i=Math.min(last-1,Math.floor(t));
    for(const {joints,poses} of arms)for(let j=0;j<joints.length;j++)
      joints[j].quaternion.slerpQuaternions(poses[i][j],poses[i+1][j],t-i);
    head.quaternion.copy(yawQ.setFromAxisAngle(headYawAxis,look)).multiply(headRest);
  };
}

// Calibrate in the character's forward-facing frame. Both Rocketbox skeletons
// share bone names, but the measured lengths and bind rotations belong to each rig.
function walkingRig({model,rest}) {
  model.position.set(0,0,0);
  model.rotation.set(0,Math.PI,0);
  model.updateMatrixWorld(true);
  const bone=name=>model.getObjectByName('Bip01_'+name);
  const legs=[],arms=[];
  let carry;
  const spine=bone('Spine1');
  function jointFrame(joint){
    const inv=rotation(joint).invert();
    return {joint,base:joint.quaternion.clone(),x:axisX.clone().applyQuaternion(inv),y:axisY.clone().applyQuaternion(inv)};
  }
  // Both clavicles descend from Neck on these rigs. Only Head isolates the gaze.
  const chest=jointFrame(spine),head=jointFrame(bone('Head'));
  for(const [side,sign] of [['R',1],['L',-1]]){
    const limb=name=>bone(side+'_'+name);
    const thigh=limb('Thigh'),calf=limb('Calf'),foot=limb('Foot');
    const hip=point(thigh),knee=point(calf),ankle=point(foot);
    const upperDir=knee.clone().sub(hip),lowerDir=ankle.clone().sub(knee);
    legs.push({thigh,calf,foot,hip,ankle,upper:upperDir.length(),lower:lowerDir.length(),
      upperDir:upperDir.normalize(),lowerDir:lowerDir.normalize(),hipParent:rotation(thigh.parent).invert(),
      thighQ:rotation(thigh),calfQ:rotation(calf),footQ:rotation(foot),sign,target:new T.Vector3()});
    const arm=limb('UpperArm'),elbow=limb('Forearm'),hand=limb('Hand');
    bendLimb(arm,elbow,hand,new T.Vector3(sign*.26,.89,-.04),new T.Vector3(sign*.50,0,1));
    arms.push({arm:jointFrame(arm),elbow:jointFrame(elbow)});
    if(sign===1){
      const joints=[arm,elbow,hand],saved=joints.map(j=>j.quaternion.clone());
      const along=point(limb('Finger1')).lerp(point(limb('Finger4')),.5).sub(point(hand)).normalize();
      const across=point(limb('Finger1')).sub(point(limb('Finger4')));
      const palm=basis(along,across).invert().multiply(rotation(hand));
      bendLimb(arm,elbow,hand,new T.Vector3(.28,.97,-.20),new T.Vector3(.48,-.4,.85));
      setWorldRotation(hand,basis(new T.Vector3(-.12,-.22,-1).normalize(),axisY).multiply(palm));
      carry={arm:jointFrame(arm),elbow:jointFrame(elbow),wrist:hand.quaternion.clone(),hand};
      joints.forEach((j,i)=>j.quaternion.copy(saved[i]));
    }
  }
  const joints=rest.map(([joint])=>joint);
  const stand=joints.map(j=>j.quaternion.clone());
  model.position.y=-.33;
  model.updateMatrixWorld(true);
  for(const {thigh,calf,foot,footQ,sign} of legs){
    bendLimb(thigh,calf,foot,new T.Vector3(sign*.145,.12,-.39),new T.Vector3(sign*.08,0,-1));
    setWorldRotation(foot,footQ);
    const {arm,elbow}=arms[sign===1?0:1],hand=bone((sign===1?'R':'L')+'_Hand');
    bendLimb(arm.joint,elbow.joint,hand,new T.Vector3(sign*.19,.62,-.30),new T.Vector3(sign*.50,0,1));
  }
  const seated=joints.map(j=>j.quaternion.clone());
  // The fitted cushion is 46 cm high with a 38 cm reach from centre to lip.
  const chairHipY=-.293,chairHipZ=-.21;
  model.position.set(0,chairHipY,chairHipZ);
  model.updateMatrixWorld(true);
  for(const {thigh,calf,foot,footQ,sign} of legs){
    // The rug under the left boot is a centimetre higher than under the right.
    const ankle=new T.Vector3(sign*.16,sign>0?.111:.121,-.61+sign*.013);
    bendLimb(thigh,calf,foot,ankle,new T.Vector3(sign*.06,0,-1));
    setWorldRotation(foot,footQ);
  }
  setWorldRotation(spine,new T.Quaternion().setFromAxisAngle(axisX,.11).multiply(rotation(spine)));
  for(const [side,sign] of [['R',1],['L',-1]]){
    const limb=name=>bone(side+'_'+name),hand=limb('Hand');
    const fingers=point(limb('Finger2')).sub(point(hand)).normalize();
    const across=point(limb('Finger1')).sub(point(limb('Finger4'))).normalize();
    const restPalm=basis(fingers,across).invert().multiply(rotation(hand));
    bendLimb(limb('UpperArm'),limb('Forearm'),hand,new T.Vector3(sign*.325,.650,-.13),new T.Vector3(sign*.32,-.7,.6));
    const alongRest=new T.Vector3(-sign*.09,-.11,-1).normalize();
    setWorldRotation(hand,basis(alongRest,new T.Vector3(-sign,0,0)).multiply(restPalm));
  }
  const reclined=joints.map(j=>j.quaternion.clone());
  // Only the two moving legs need IK each frame. Work in metres, without
  // updating whole bone subtrees during the solve or allocating per frame.
  const forward=new T.Vector3(),pole=new T.Vector3(),kneeDir=new T.Vector3(),shinDir=new T.Vector3();
  const upperTurn=new T.Quaternion(),lowerTurn=new T.Quaternion(),qHip=new T.Quaternion(),qKnee=new T.Quaternion(),q=new T.Quaternion();
  function solve(leg,heading,pitch) {
    forward.copy(leg.target).sub(leg.hip);
    const d=T.MathUtils.clamp(forward.length(),.02,leg.upper+leg.lower-.0001);
    forward.normalize();
    pole.set(leg.sign*.08,.03,-1).addScaledVector(forward,-pole.dot(forward)).normalize();
    const along=(leg.upper**2-leg.lower**2+d*d)/(2*d);
    kneeDir.copy(forward).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,leg.upper**2-along**2)));
    shinDir.copy(forward).multiplyScalar(d).sub(kneeDir).normalize();
    upperTurn.setFromUnitVectors(leg.upperDir,kneeDir.normalize());
    lowerTurn.setFromUnitVectors(pole.copy(leg.lowerDir).applyQuaternion(upperTurn),shinDir).multiply(upperTurn);
    qHip.copy(upperTurn).multiply(leg.thighQ);
    qKnee.copy(lowerTurn).multiply(leg.calfQ);
    leg.thigh.quaternion.copy(leg.hipParent).multiply(qHip);
    leg.calf.quaternion.copy(qHip.invert()).multiply(qKnee);
    leg.foot.quaternion.copy(qKnee.invert())
      .multiply(q.setFromAxisAngle(axisY,heading)).multiply(q.setFromAxisAngle(axisX,pitch)).multiply(leg.footQ);
  }
  function rotate(frame,pitch,yaw=0){
    frame.joint.quaternion.copy(frame.base).multiply(q.setFromAxisAngle(frame.y,yaw)).multiply(q.setFromAxisAngle(frame.x,pitch));
  }
  let lastPose=null;
  return {
    reset(){lastPose=null;},
    apply(walk,floor,ground,gaze,carrying){
      const sitting=walk.mode==='seated';
      const inChair=sitting && walk.site.seat.room;
      if(lastPose!==walk.mode){
        const pose=inChair?reclined:sitting?seated:stand;
        joints.forEach((j,i)=>j.quaternion.copy(pose[i]));
        lastPose=walk.mode;
      }
      if(sitting){model.position.set(0,inChair?chairHipY:-.33,inChair?chairHipZ:0);return;}
      const c=Math.cos(walk.yaw),n=Math.sin(walk.yaw);
      const {weight,jog,bob}=walk.gait, sideShift=weight*(.030-.012*jog);
      const {height,landing,lead,longStride}=walk.jump;
      const tuck=T.MathUtils.smoothstep(height,0,.65);
      const crouch=Math.sin(Math.PI*landing/LANDING_TIME);
      // A little knee flex at cruising pace leaves reach for the planted boot
      // through toe-off, so the pelvis can travel level through the step.
      const forwardSpeed=Math.max(0,walk.velocity);
      let hipsY=-.015-.023*Math.min(1,Math.abs(walk.velocity))-.011*forwardSpeed-.022*jog+bob;
      for(let i=0;i<2;i++){
        const leg=legs[i],foot=walk.gait.feet[i];
        const dx=foot.x-walk.x,ds=foot.s-walk.s;
        if(foot.x!==leg.groundX || foot.s!==leg.groundS || leg.groundProbe!==ground || leg.baseY!==floor){
          leg.groundY=ground(foot.x,foot.s);
          leg.groundX=foot.x;leg.groundS=foot.s;
          leg.groundProbe=ground;leg.baseY=floor;
        }
        const footHeight=leg.groundY-floor+leg.ankle.y+foot.lift+.12*Math.max(0,-Math.sin(foot.pitch));
        leg.target.set(dx*c+ds*n-sideShift,footHeight,dx*n-ds*c);
        const span=(leg.target.x-leg.hip.x)**2+(leg.target.z-leg.hip.z)**2;
        const maxDrop=Math.sqrt(Math.max(0,(leg.upper+leg.lower-.003)**2-span));
        hipsY=Math.min(hipsY,footHeight+maxDrop-leg.hip.y);
      }
      model.position.set(sideShift,Math.max(-.20,hipsY)-.12*crouch,0);
      const swing=T.MathUtils.clamp((legs[0].target.z-legs[1].target.z)*.56,-.46,.46);
      const shoulderSwing=T.MathUtils.lerp(swing,.44*walk.gait.armSwing,jog);
      for(let i=0;i<2;i++){
        const leg=legs[i],foot=walk.gait.feet[i];
        leg.target.y-=model.position.y;
        const leading=i===lead;
        leg.target.y=T.MathUtils.lerp(leg.target.y,leg.ankle.y+(leading?.29:.20),tuck);
        const reach=leading ? -.28-.18*longStride : .22+.17*longStride;
        leg.target.z=T.MathUtils.lerp(leg.target.z,reach,tuck);
        solve(leg,(foot.yaw-walk.yaw)*(1-tuck),T.MathUtils.lerp(foot.pitch,leading?-.14:.45,tuck));
        if(carrying && leg.sign===1){
          rotate(carry.arm,.18*shoulderSwing-.08*tuck);
          rotate(carry.elbow,.08*jog+.12*tuck);
          carry.hand.quaternion.copy(carry.wrist);
          continue;
        }
        rotate(arms[i].arm,T.MathUtils.lerp(shoulderSwing*leg.sign,leading?-.54:.68,tuck));
        const elbow=.88*jog+.10*jog*shoulderSwing*leg.sign+.07*Math.max(0,swing*leg.sign);
        rotate(arms[i].elbow,T.MathUtils.lerp(elbow,leading?.65:1.04,tuck));
      }
      rotate(chest,-.036*Math.abs(walk.velocity)-.025*jog-(.13+.14*longStride)*tuck-.16*crouch,-.21*shoulderSwing+.047*walk.turnRate);
      rotate(head,gaze.pitch+.012*Math.abs(walk.velocity),gaze.yaw+.08*walk.turnRate+.09*shoulderSwing);
    },
  };
}

// Draw both arms up to the shoulders so a banked cockpit view can see the elbows.
// The shadow pass still gets the complete silhouette.
function prepareCockpitMesh(mesh) {
  const geometry=mesh.geometry;
  let armCount=0;
  if (mesh.material.name==='Outfit') {
    const armBones=mesh.skeleton.bones.map(bone=>/^Bip01_[LR]_(UpperArm|Forearm|Hand|Finger)/.test(bone.name));
    const {skinIndex,skinWeight}=geometry.attributes;
    const armVertex=new Uint8Array(skinIndex.count);
    for(let i=0;i<armVertex.length;i++) {
      let weight=0;
      for(let j=0;j<4;j++) if(armBones[skinIndex.getComponent(i,j)]) weight+=skinWeight.getComponent(i,j);
      armVertex[i]=Number(weight>.5);
    }
    const indices=geometry.index.array, arms=[], body=[];
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      (armVertex[a] && armVertex[b] && armVertex[c] ? arms : body).push(a,b,c);
    }
    indices.set(arms);
    indices.set(body,arms.length);
    armCount=arms.length;
  }
  mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    if(camera.userData.cockpit || camera.userData.closeToRider) geometry.setDrawRange(0,armCount);
  };
  mesh.onAfterRender=(_renderer,_scene,camera)=>{
    if(camera.userData.cockpit || camera.userData.closeToRider) geometry.setDrawRange(0,Infinity);
  };
}

export function makeRiderSeat(bike) {
  const cache=new Map();
  const cockpitEye=new T.Vector3();
  let active=null;
  async function load(rider) {
    const buffer=Uint8Array.from(atob(rider.model.slice(rider.model.indexOf(',')+1)),c=>c.charCodeAt(0));
    const {scene:model}=await new GLTFLoader().parseAsync(buffer.buffer,'');
    model.traverse(o=>{
      if(!o.isMesh)return;
      prepareCockpitMesh(o);
      o.castShadow=true;
      if(o.isSkinnedMesh)o.frustumCulled=false;
      if(o.material.name==='Hair roots')o.renderOrder=1;
      if(o.material.name==='Swept locks'){o.renderOrder=2;o.material.forceSinglePass=true;}
    });
    const rest=[];
    model.traverse(o=>{if(o.isBone)rest.push([o,o.quaternion.clone()]);});
    return {model,rest};
  }
  return {
    cockpitEye,
    get active(){return active;},
    prepare(rider) {
      if(!cache.has(rider.id))cache.set(rider.id,load(rider).catch(e=>{cache.delete(rider.id);throw e;}));
      return cache.get(rider.id);
    },
    mount(next,yaw,look) {
      active?.model.removeFromParent();
      active=next;
      active.model.rotation.set(0,Math.PI,0);
      for (const [bone,q] of active.rest) bone.quaternion.copy(q);
      active.pose=seatRider(active.model,bike);
      // Frame the grips once in bike space, before either the fork or the bike leans.
      active.pose(0,0);
      const joint=name=>active.model.getObjectByName('Bip01_'+name);
      active.seated={
        position:active.model.position.clone(),bones:active.rest.map(([b])=>b.quaternion.clone()),
        hip:point(joint('Pelvis')),
        limbs:[-1,1].map(sign=>{
          const prefix=sign<0?'L_':'R_';
          const hand=joint(prefix+'Hand'),foot=joint(prefix+'Foot');
          return {hand:point(hand),wrist:rotation(hand),foot:point(foot),sole:rotation(foot)};
        })
      };
      cockpitEye.copy(point(active.model.getObjectByName('Bip01_L_Hand')))
        .lerp(point(active.model.getObjectByName('Bip01_R_Hand')),.5);
      const [height,setback]=bike.spec.cockpitOffset;
      cockpitEye.y+=height;
      cockpitEye.z+=setback;
      active.pose(yaw,look);
      bike.lean.add(active.model);
    },
    onFoot(group) {
      active.model.removeFromParent();
      active.model.rotation.set(0,Math.PI,0);
      for(const [bone,q] of active.rest)bone.quaternion.copy(q);
      active.walking??=walkingRig(active);
      active.walking.reset();
      group.add(active.model);
    },
    rise(group,walk,gaze,finishFall){
      return makeGetUp(active,group,walk,()=>{
        finishFall();
        this.onFoot(group);
        this.step(walk,walk.jump.y,walk.footGround,gaze);
      });
    },
    step(walk,floor,ground,gaze,carrying=false){active.walking.apply(walk,floor,ground,gaze,carrying);},
    crank(x,y,z,angle,weight){
      const model=active.model;
      const bones=active.sluiceArm??=(['UpperArm','Forearm','Hand'].map(k=>model.getObjectByName('Bip01_R_'+k)));
      const [arm,fore,hand]=bones;
      const c=Math.cos(angle),s=Math.sin(angle);
      const grip=new T.Vector3(x+.25*c-.10*s,y+.25*s+.10*c,z+.17);
      model.updateWorldMatrix(true,true);
      // The wrist stays on the operator's side of the small revolving handle.
      const a=arm.quaternion.clone(),b=fore.quaternion.clone();
      bendLimb(arm,fore,hand,grip.add(new T.Vector3(.012,.036,.105)),new T.Vector3(.56,-.39,.69));
      arm.quaternion.slerp(a,1-weight);fore.quaternion.slerp(b,1-weight);
    },
    finishPickup(yaw,look){
      bike.lean.add(active.model);
      active.model.rotation.set(0,Math.PI,0);
      active.model.position.copy(active.seated.position);
      active.rest.forEach(([b],i)=>b.quaternion.copy(active.seated.bones[i]));
      active.pose(yaw,look);
    },
    remount(yaw,look){if(active)this.mount(active,yaw,look);},
    pose(yaw,look) {active?.pose(yaw,look);},
  };
}
