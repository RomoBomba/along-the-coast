import * as T from 'three';
import {basis,bendLimb,point,rotation,setWorldRotation} from './rig-pose.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);
const up=v(0,1,0),side=v(1,0,0);

// Fit the pose once in seat-local metres. During a sip only the head and the
// drinking arm interpolate; the hips and the planted boots stay on their supports.
export function makeLoungerRest({model,rest},bottle,footY){
  const parent=model.parent;
  model.removeFromParent();
  model.position.set(0,0,0);model.rotation.set(0,Math.PI,0);
  for(const [bone,q] of rest)bone.quaternion.copy(q);
  const bone=name=>model.getObjectByName('Bip01_'+name);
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
  const leftTarget=hip.clone().lerp(knee,.58).add(v(-.05,.148,0));
  bendLimb(bone('L_UpperArm'),bone('L_Forearm'),left,leftTarget,v(-.60,-.32,.44));
  setWorldRotation(left,basis(knee.sub(hip).normalize(),v(1,.15,0)).multiply(leftPalm));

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
  const idle=reach(point(bone('R_Calf')).add(v(.21,.14,.08)),relaxed);
  function lift(tilt,nod,offset){
    setWorldRotation(head,new T.Quaternion().setFromAxisAngle(side,nod).multiply(neutralHead));
    const lips=point(bone('RMouthCorner')).lerp(point(bone('LMouthCorner')),.5);
    const q=new T.Quaternion().setFromAxisAngle(v(.97,0,.24).normalize(),tilt).multiply(relaxed);
    return reach(lips.add(offset).sub(bottleTop.clone().applyQuaternion(q)),q);
  }
  const raised=lift(.65,.012,v(.12,-.14,-.17)),sip=lift(1.71,.085,v(.003,.004,-.016));
  parent.add(model);
  return time=>{
    const t=time%10.8;
    const level=T.MathUtils.smoothstep(t,3.8,5.25)*(1-T.MathUtils.smoothstep(t,6.12,7.65));
    const a=level<.52?idle:raised,b=level<.52?raised:sip;
    const mix=level<.52?level/.52:(level-.52)/.48;
    moving.forEach((joint,i)=>joint.quaternion.slerpQuaternions(a[i],b[i],mix));
  };
}
