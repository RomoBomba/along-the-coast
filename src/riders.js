import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import alexModel from './assets/riders/alex.glb';
import maxModel from './assets/riders/max.glb';
import alexPortrait from './assets/riders/alex.jpg';
import maxPortrait from './assets/riders/max.jpg';

export const riders = [
  {id:'alex', name:'Алекс', portrait:alexPortrait, model:alexModel},
  {id:'max', name:'Макс', portrait:maxPortrait, model:maxModel},
];

const point = bone => bone.getWorldPosition(new T.Vector3());
const rotation = bone => bone.getWorldQuaternion(new T.Quaternion());
const axisX = new T.Vector3(1,0,0);
const axisY = new T.Vector3(0,1,0);

function setWorldRotation(bone,q) {
  bone.quaternion.copy(rotation(bone.parent).invert().multiply(q));
  bone.updateWorldMatrix(false,true);
}

function aim(bone,child,target) {
  const pivot=point(bone);
  const current=point(child).sub(pivot).normalize();
  const wanted=target.clone().sub(pivot).normalize();
  const turn=new T.Quaternion().setFromUnitVectors(current,wanted);
  setWorldRotation(bone,turn.multiply(rotation(bone)));
}

// Two rigid bone lengths and a bend direction determine the elbow (or knee).
function bendLimb(upper,lower,end,target,bend) {
  const origin=point(upper), joint=point(lower);
  const a=origin.distanceTo(joint), b=joint.distanceTo(point(end));
  const forward=target.clone().sub(origin).normalize();
  const d=T.MathUtils.clamp(target.distanceTo(origin),Math.abs(a-b)+.0001,a+b-.0001);
  const along=(a*a-b*b+d*d)/(2*d);
  const out=bend.clone().addScaledVector(forward,-forward.dot(bend)).normalize();
  const middle=origin.addScaledVector(forward,along).addScaledVector(out,Math.sqrt(Math.max(0,a*a-along*along)));
  aim(upper,lower,middle);
  aim(lower,end,target);
}

function basis(forward,across) {
  const x=across.clone().addScaledVector(forward,-across.dot(forward)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,forward,x.clone().cross(forward)));
}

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
  for(const [side,sign] of [['R',1],['L',-1]]) {
    const limb=name=>bone(side+'_'+name);
    const foot=limb('Foot'), footQ=rotation(foot);
    bendLimb(limb('Thigh'),limb('Calf'),foot,new T.Vector3(sign*spec.peg[0],spec.peg[1]+.095,spec.peg[2]+.075),new T.Vector3(sign*.33,.10,-1));
    setWorldRotation(foot,footQ);

    const upper=limb('UpperArm'), lower=limb('Forearm'), hand=limb('Hand');
    const digit=i=>limb('Finger'+i);
    const palm=point(digit(2)).sub(point(hand)).normalize();
    const across=point(digit(1)).sub(point(digit(4))).normalize();
    const rest=basis(palm,across).invert().multiply(rotation(hand));
    const joints=[upper,lower,hand], initial=joints.map(j=>j.quaternion.clone()), poses=[];
    // Close the fingers towards the palm; their bend direction is set in
    // world space once the hand is resting on the straight handlebar.
    for(let step=-4;step<=4;step++) {
      const yaw=step*.08;
      joints.forEach((j,i)=>j.quaternion.copy(initial[i]));
      upper.updateWorldMatrix(true,true);
      const grip=grips.get(sign);
      const wrist=grip.clone().add(new T.Vector3(-sign*.013,.013,.089)).applyAxisAngle(axisY,yaw).add(fork.position);
      bendLimb(upper,lower,hand,wrist,new T.Vector3(sign*.7,-1,.33));
      const alongBar=new T.Vector3(-sign,.13,-.39).normalize().applyAxisAngle(axisY,yaw);
      const fingers=new T.Vector3(sign*.20,.17,-1).normalize().applyAxisAngle(axisY,yaw);
      setWorldRotation(hand,basis(fingers,alongBar).multiply(rest));
      if(step===0) {
        for(let i=1;i<=4;i++) {
          const base=digit(i), mid=digit(i+'1'), tip=digit(i+'2');
          aim(base,mid,point(base).add(new T.Vector3(sign*.08,-.50,-.86)));
          aim(mid,tip,point(mid).add(new T.Vector3(-sign*.1,-1,.30)));
        }
        const thumb=digit(0),mid=digit('01'),tip=digit('02');
        aim(thumb,mid,point(thumb).add(new T.Vector3(-sign*.62,-.76,-.20)));
        aim(mid,tip,point(mid).add(new T.Vector3(sign*.27,-.70,-.63)));
      }
      poses.push(joints.map(j=>j.quaternion.clone()));
    }
    arms.push({joints,poses});
  }
  const yawQ=new T.Quaternion();
  return (yaw,look)=>{
    const t=T.MathUtils.clamp(yaw/.08+4,0,8),i=Math.min(7,Math.floor(t));
    for(const {joints,poses} of arms)for(let j=0;j<3;j++)
      joints[j].quaternion.slerpQuaternions(poses[i][j],poses[i+1][j],t-i);
    head.quaternion.copy(yawQ.setFromAxisAngle(headYawAxis,look)).multiply(headRest);
  };
}

// Solve four poses once per character. Walking only interpolates the moving joints.
function walkingPoses({model,rest}) {
  const joints=[];
  for(const side of ['R','L'])for(const name of ['Thigh','Calf','Foot','UpperArm','Forearm','Hand'])
    joints.push(model.getObjectByName('Bip01_'+side+'_'+name));
  const poses=[];
  model.rotation.set(0,Math.PI,0);
  for(const phase of [0,-1,1,'seated']){
    const sitting=phase==='seated';
    for(const [bone,q] of rest)bone.quaternion.copy(q);
    model.position.set(0,sitting?-.33:0,0);
    model.updateMatrixWorld(true);
    for(const [i,sign] of [[0,1],[6,-1]]){
      const [hip,knee,heel,arm,elbow,hand]=joints.slice(i,i+6);
      const footOrientation=rotation(heel), swing=sitting?0:sign*phase;
      const ankle=new T.Vector3(sign*(sitting?.145:.115),sitting?.12:.106+Math.max(0,swing)*.075,
        sitting?-.39:-swing*.265);
      bendLimb(hip,knee,heel,ankle,new T.Vector3(sign*.08,0,-1));
      setWorldRotation(heel,footOrientation);
      const wrist=new T.Vector3(sign*(sitting?.19:.26),sitting?.62:.89,sitting?-.30:swing*.17-.04);
      bendLimb(arm,elbow,hand,wrist,new T.Vector3(sign*.50,0,1));
    }
    poses.push(joints.map(j=>j.quaternion.clone()));
  }
  return {joints,poses};
}

export function makeRiderSeat(bike) {
  const cache=new Map();
  let active=null;
  async function load(rider) {
    const buffer=Uint8Array.from(atob(rider.model.slice(rider.model.indexOf(',')+1)),c=>c.charCodeAt(0));
    const {scene:model}=await new GLTFLoader().parseAsync(buffer.buffer,'');
    model.traverse(o=>{
      if(!o.isMesh)return;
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
    prepare(rider) {
      if(!cache.has(rider.id))cache.set(rider.id,load(rider).catch(e=>{cache.delete(rider.id);throw e;}));
      return cache.get(rider.id);
    },
    mount(next,yaw,look) {
      active?.model.removeFromParent();
      active=next;
      for (const [bone,q] of active.rest) bone.quaternion.copy(q);
      active.pose=seatRider(active.model,bike);
      active.pose(yaw,look);
      bike.lean.add(active.model);
    },
    onFoot(group) {
      active.model.removeFromParent();
      for(const [bone,q] of active.rest)bone.quaternion.copy(q);
      active.walking??=walkingPoses(active);
      group.add(active.model);
      this.step(0,0,false);
    },
    step(phase,amount,sitting) {
      const {joints,poses}=active.walking;
      const swing=Math.sin(phase)*amount;
      active.model.position.set(0,sitting?-.33:-.022*Math.abs(swing),0);
      for(let i=0;i<joints.length;i++){
        if(sitting)joints[i].quaternion.copy(poses[3][i]);
        else joints[i].quaternion.slerpQuaternions(poses[0][i],poses[swing<0?1:2][i],Math.abs(swing));
      }
    },
    remount(yaw,look){if(active)this.mount(active,yaw,look);},
    pose(yaw,look) {active?.pose(yaw,look);},
  };
}
