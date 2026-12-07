import * as T from 'three';
import {aim,bendLimb,point,rotation,setWorldRotation} from '../rig-pose.js';
import {capturedStrikes,capturedFall} from './recorded-motion.js';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const up=v(0,1,0);
const spin=(axis,angle)=>new T.Quaternion().setFromAxisAngle(axis,angle);
const turn=(bone,axis,angle)=>setWorldRotation(bone,spin(axis,angle).multiply(rotation(bone)));
const smooth=t=>t*t*(3-2*t);
function sample(keys,t){
  let j=0;while(j<keys.length-2 && t>keys[j+1].t)j++;
  const a=keys[j],b=keys[j+1];return [a,b,smooth(T.MathUtils.clamp((t-a.t)/(b.t-a.t),0,1))];
}
function fingers(bone,prefix){
  const hand=bone(prefix+'Hand'),finger=i=>bone(prefix+'Finger'+i);
  const forward=point(finger(2)).sub(point(hand)).normalize();
  const across=point(finger(1)).sub(point(finger(4))).normalize();
  const inward=across.clone().cross(forward).normalize().multiplyScalar(prefix==='R_'?1:-1);
  function tipDirection(joint,desired){
    const direction=v(1,0,0).applyQuaternion(rotation(joint));
    setWorldRotation(joint,new T.Quaternion().setFromUnitVectors(direction,desired.normalize()).multiply(rotation(joint)));
  }
  for(let i=1;i<=4;i++){
    const a=finger(i),b=bone(prefix+'Finger'+i+'1'),c=bone(prefix+'Finger'+i+'2');
    aim(a,b,point(a).addScaledVector(forward,-.12).addScaledVector(inward,.99));
    aim(b,c,point(b).addScaledVector(forward,-.96).addScaledVector(inward,-.28));
    tipDirection(c,inward.clone().multiplyScalar(-.90).addScaledVector(forward,-.44));
  }
  const thumb=finger(0),mid=bone(prefix+'Finger01'),end=bone(prefix+'Finger02');
  const wrap=point(finger(1)).addScaledVector(forward,-.025).addScaledVector(inward,.028);
  aim(thumb,mid,wrap);
  aim(mid,end,wrap.clone().addScaledVector(across,-.025));
  tipDirection(end,across.clone().negate().addScaledVector(forward,.20));
}
export function strikeMotion(model,residentId){return capturedStrikes(model,fingers,residentId);}

// Reactions start from the current animated stride. The displacement is shared by
// the feet, pelvis and collision centre, then committed to the actor's position.
export function reactionClip(actor,kind,away,handSide){
  const {root,body}=actor,base=root.position.clone();
  const bone=n=>body.getObjectByName('Bip01_'+n),hip=bone('Pelvis'),head=bone('Head'),chest=bone('Spine2');
  const side=v(away.z,0,-away.x),forward=v(0,0,1).applyAxisAngle(up,actor.facingOffset).applyQuaternion(rotation(root));
  const axis=up.clone().cross(away).normalize(),leanSide=handSide;
  const bones=[];body.traverse(b=>{if(b.isBone)bones.push(b)});
  const initial=bones.map(b=>b.quaternion.clone()),hipLocal=hip.position.clone(),hipWorld=point(hip),hipHeight=hipWorld.y-base.y;
  const limbs=['R_','L_'].map(p=>{
    const j=n=>bone(p+n),foot=j('Foot'),hand=j('Hand');
    return {arm:j('UpperArm'),elbow:j('Forearm'),hand,thigh:j('Thigh'),calf:j('Calf'),foot,sole:rotation(foot),heel:point(foot),home:point(hand)};
  });
  const reset=()=>{root.position.copy(base);hip.position.copy(hipLocal);bones.forEach((b,i)=>b.quaternion.copy(initial[i]));body.updateWorldMatrix(true,true);};
  function keep(t,d){return {t,d,p:hip.position.clone(),q:bones.map(b=>b.quaternion.clone())};}
  const keys=[keep(0,0)];
  // Each key specifies the support foot, catching foot and the arm spread.
  function key(t,d,height,pitch,roll,feet,lift,spread,armY,handReach){
    reset();root.position.addScaledVector(away,d);root.updateMatrixWorld(true);
    const pos=hipWorld.clone().addScaledVector(away,d);pos.y=base.y+height;
    hip.position.copy(hip.parent.worldToLocal(pos));turn(hip,axis,pitch);turn(hip,forward,roll*leanSide);
    turn(chest,axis,pitch*.54);turn(chest,up,roll*leanSide*1.35);
    turn(head,axis,-pitch*.55);turn(head,up,roll*leanSide);
    limbs.forEach((l,i)=>{
      const sign=i===0?1:-1,foot=l.heel.clone().addScaledVector(away,feet[i]);foot.y+=lift[i];
      const knee=forward.clone().addScaledVector(up,pitch>.5?.85:.05).addScaledVector(side,sign*.15);
      bendLimb(l.thigh,l.calf,l.foot,foot,knee);setWorldRotation(l.foot,spin(axis,pitch*.45).multiply(l.sole));
      const shoulder=point(l.arm),outer=shoulder.clone().sub(point(chest));outer.y=0;outer.normalize();
      const palm=shoulder.clone().addScaledVector(outer,spread).addScaledVector(away,handReach);
      const guard=sign===handSide;
      if(guard){
        palm.lerp(point(chest),.37);
        palm.addScaledVector(forward,.20);
      }else palm.addScaledVector(outer,.065);
      palm.y=base.y+armY+(guard?.14:-.17);
      bendLimb(l.arm,l.elbow,l.hand,palm,outer.clone().addScaledVector(up,-.62));
    });
    keys.push(keep(t,d));
  }
  reset();
  turn(chest,axis,.105);turn(chest,up,.085*leanSide);
  turn(head,axis,.065);turn(head,up,.05*leanSide);
  keys.push(keep(.050,0));
  if(kind==='step'||kind==='fall'){
    key(.13,.08,hipHeight-.05,.22,.07,[0,.03],[0,.07],.29,1.12,-.17);
    key(.34,.30,hipHeight-.14,.30,.15,[.025,.42],[.015,.10],.42,1.03,-.05);
    key(.53,.43,hipHeight-.085,.13,-.07,[.26,.46],[.13,0],.34,1.01,.035);
    key(.77,.43,hipHeight-.025,.045,.02,[.43,.46],[0,0],.26,.91,.01);
  }else{
    key(.12,.035,hipHeight-.035,.13,.10,[0,0],[0,0],.25,1.14,-.10);
    key(.31,.065,hipHeight-.065,.17,.13,[0,.055],[0,.035],.31,1.02,-.04);
    key(.53,.035,hipHeight-.022,-.045,-.045,[0,.055],[0,0],.23,.90,.01);
  }
  reset();const end=kind==='sway'?.83:1.06;
  keys.push(keep(end,kind==='sway'?.035:.43));
  const flinch={end,apply(t){
    const [a,b,f]=sample(keys,t);root.position.copy(base).addScaledVector(away,T.MathUtils.lerp(a.d,b.d,f));
    hip.position.lerpVectors(a.p,b.p,f);bones.forEach((joint,i)=>joint.quaternion.slerpQuaternions(a.q[i],b.q[i],f));
  }};
  return kind==='fall'?capturedFall(actor,away,flinch):flinch;
}
