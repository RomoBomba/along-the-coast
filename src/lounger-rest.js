import * as T from 'three';
import {basis,bendLimb,point,rotation,setWorldRotation} from './rig-pose.js';
import {makeFootsteps} from './footsteps.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const up=v(0,1,0),side=v(1,0,0);

// Fit the pose once in seat-local metres. During a sip only the head and the
// drinking arm interpolate; the hips and the planted boots stay on their supports.
export function makeLoungerRest({model,rest,walking},bottle,footY){
  const parent=model.parent;
  model.removeFromParent();
  model.position.set(0,0,0);model.rotation.set(0,Math.PI,0);
  for(const [bone,q] of rest)bone.quaternion.copy(q);
  const bone=name=>model.getObjectByName('Bip01_'+name);
  const capture=()=>({position:model.position.clone(),bones:rest.map(([b])=>b.quaternion.clone())});
  const stance={x:0,s:0,yaw:0,turnRate:0,velocity:0,mode:'foot',gait:makeFootsteps(),
    jump:{height:0,landing:0,lead:0,longStride:0}};
  stance.gait.reset(stance);walking.reset();
  walking.apply(stance,0,()=>0,{pitch:0,yaw:0},true);
  const standing=capture();
  const legs=['R_','L_'].map(prefix=>{
    const thigh=bone(prefix+'Thigh'),calf=bone(prefix+'Calf'),foot=bone(prefix+'Foot');
    return {thigh,calf,foot,from:point(foot),sole:rotation(foot)};
  });
  for(const [b,q] of rest)b.quaternion.copy(q);
  model.position.set(0,0,0);
  model.position.y=.445-point(bone('Pelvis')).y;
  const spine=bone('Spine1'),head=bone('Head');
  setWorldRotation(spine,new T.Quaternion().setFromAxisAngle(side,.085).multiply(rotation(spine)));
  for(const [i,prefix,x,z] of [[0,'R_',.17,-.44],[1,'L_',-.18,-.51]]){
    const foot=bone(prefix+'Foot'),sole=rotation(foot);
    bendLimb(bone(prefix+'Thigh'),bone(prefix+'Calf'),foot,
      v(x,footY[i]+.103,z),v(Math.sign(x)*.22,0,-1));
    setWorldRotation(foot,sole);
  }
  function palmFrame(prefix,hand){
    return basis(point(bone(prefix+'Finger2')).sub(point(hand)).normalize(),
      point(bone(prefix+'Finger1')).sub(point(bone(prefix+'Finger4')))).invert().multiply(rotation(hand));
  }
  // The knees follow the planted feet. Lay the free hand along the thigh,
  // and leave space outside the other knee for the base of the bottle.
  const left=bone('L_Hand'),leftPalm=palmFrame('L_',left);
  const hip=point(bone('L_Thigh')),knee=point(bone('L_Calf'));
  const leftTarget=hip.clone().lerp(knee,.46).add(v(-.055,.100+.075*Math.abs(footY[1]),0));
  bendLimb(bone('L_UpperArm'),bone('L_Forearm'),left,leftTarget,v(-.24,-.58,.85));
  setWorldRotation(left,basis(knee.sub(hip).add(v(.13,.08,0)).normalize(),v(1,.48,0)).multiply(leftPalm));
  // The long fingers drape over the curved trouser leg beside the thumb.
  for(const [index,curl] of [[1,-.47],[2,-.23],[3,-.12]]){
    const finger=bone('L_Finger'+index);
    setWorldRotation(finger,new T.Quaternion().setFromAxisAngle(side,curl).multiply(rotation(finger)));
  }

  const arm=bone('R_UpperArm'),elbow=bone('R_Forearm'),hand=bone('R_Hand');
  const wrist=rotation(hand),inv=wrist.clone().invert();
  const palm=palmFrame('R_',hand);
  const relaxed=basis(v(-.30,-.18,-1).normalize(),up).multiply(palm);
  const bottleTop=bottle.localToWorld(v(0,.29,0)).sub(point(hand)).applyQuaternion(inv);
  const bottleAxis=up.clone().applyQuaternion(rotation(bottle)).applyQuaternion(inv).applyQuaternion(relaxed);
  relaxed.premultiply(new T.Quaternion().setFromUnitVectors(bottleAxis,up));
  const neutralHead=rotation(head),moving=[head,arm,elbow,hand];
  const save=()=>moving.map(joint=>joint.quaternion.clone());
  function reach(target,q){
    bendLimb(arm,elbow,hand,target,v(.85,-.44,.32));setWorldRotation(hand,q);
    return save();
  }
  // Follow the forearm with the wrist. The hanging bottle can tilt with the
  // grip while the elbow stays close to the ribs.
  bendLimb(arm,elbow,hand,point(bone('R_Calf')).add(v(.18,.105,.15)),v(.34,-.6,.84));
  const forearm=point(hand).sub(point(elbow)).normalize();
  const hanging=new T.Quaternion().setFromAxisAngle(forearm,-.40).multiply(basis(forearm,up)).multiply(palm);
  setWorldRotation(hand,hanging);
  const idle=save(),seated=capture();
  const bootTargets=legs.map(leg=>point(leg.foot));
  function lift(tilt,nod,offset){
    setWorldRotation(head,new T.Quaternion().setFromAxisAngle(side,nod).multiply(neutralHead));
    const lips=point(bone('RMouthCorner')).lerp(point(bone('LMouthCorner')),.5);
    const q=new T.Quaternion().setFromAxisAngle(v(.97,0,.24).normalize(),tilt).multiply(relaxed);
    return reach(lips.add(offset).sub(bottleTop.clone().applyQuaternion(q)),q);
  }
  const raised=lift(.65,.012,v(.12,-.14,-.17)),sip=lift(1.71,.085,v(.003,.004,-.016));
  // Bake the short descent once. As the hips travel back, the knees bend
  // towards the toes and the soles remain on the beach. Reverse it to stand.
  const descent=[standing],samples=8;
  for(let i=1;i<samples;i++){
    const t=i/samples;
    model.position.lerpVectors(standing.position,seated.position,t);
    rest.forEach(([b],j)=>b.quaternion.slerpQuaternions(standing.bones[j],seated.bones[j],t));
    const lean=-.26*Math.sin(Math.PI*t);
    setWorldRotation(spine,new T.Quaternion().setFromAxisAngle(side,lean).multiply(rotation(spine)));
    legs.forEach((leg,j)=>{
      bendLimb(leg.thigh,leg.calf,leg.foot,leg.from.clone().lerp(bootTargets[j],t),v(j?-.15:.15,0,-1));
      setWorldRotation(leg.foot,leg.sole);
    });
    descent.push(capture());
  }
  descent.push(seated);
  parent.add(model);
  let wasLowering=true,lastSip=null;
  return (time,lowered=1)=>{
    if(lowered<1){
      if(!wasLowering)lastSip=save();
      const step=T.MathUtils.smoothstep(lowered,0,1)*samples,i=Math.min(samples-1,Math.floor(step));
      const a=descent[i],b=descent[i+1];
      model.position.lerpVectors(a.position,b.position,step-i);
      rest.forEach(([joint],j)=>joint.quaternion.slerpQuaternions(a.bones[j],b.bones[j],step-i));
      if(lastSip){
        const weight=T.MathUtils.smoothstep(lowered,.46,1);
        moving.forEach((joint,j)=>joint.quaternion.slerp(lastSip[j],weight));
      }
      wasLowering=true;return;
    }
    if(wasLowering){
      model.position.copy(seated.position);rest.forEach(([b],i)=>b.quaternion.copy(seated.bones[i]));
      wasLowering=false;
    }
    const t=time%10.8;
    const level=T.MathUtils.smoothstep(t,3.8,5.25)*(1-T.MathUtils.smoothstep(t,6.12,7.65));
    const a=level<.52?idle:raised,b=level<.52?raised:sip;
    const mix=level<.52?level/.52:(level-.52)/.48;
    moving.forEach((joint,i)=>joint.quaternion.slerpQuaternions(a[i],b[i],mix));
  };
}
