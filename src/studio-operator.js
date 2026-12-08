import * as T from 'three';
import {point,rotation,setWorldRotation,bendLimb,basis} from './rig-pose.js';

// Bake in chair-local metres before the pedestrian is attached to a world chunk.
// A mixer can then blend from this pose to the same person's walk and idle clips.
export function seatedIdle(body,height){
  const bones=[];
  body.traverse(b=>{if(b.isBone)bones.push(b);});
  const rotations=bones.map(b=>b.quaternion.clone());
  const joint=name=>body.getObjectByName('Bip01_'+name);
  const hip=body.getObjectByName('Bip01');
  const original=hip.position.clone(),orientation=body.quaternion.clone();
  body.rotation.y=Math.PI;
  hip.position.y+=(height+.124-point(joint('Pelvis')).y)/body.scale.y;
  body.updateMatrixWorld(true);
  for(const [side,sign] of [['R',1],['L',-1]]){
    const limb=name=>joint(side+'_'+name);
    const foot=limb('Foot'),sole=rotation(foot);
    bendLimb(limb('Thigh'),limb('Calf'),foot,new T.Vector3(sign*.136,.103,-.405),new T.Vector3(sign*.07,0,-1));
    setWorldRotation(foot,sole);
    const hand=limb('Hand'),along=point(limb('Finger2')).sub(point(hand));
    const across=point(limb('Finger1')).sub(point(limb('Finger4')));
    const palm=basis(along.normalize(),across).invert().multiply(rotation(hand));
    bendLimb(limb('UpperArm'),limb('Forearm'),hand,new T.Vector3(sign*.145,height+.171,-.128),new T.Vector3(sign*.20,-.68,.64));
    setWorldRotation(hand,basis(new T.Vector3(-sign*.11,-.33,-1).normalize(),new T.Vector3(-sign,0,0)).multiply(palm));
  }
  const tracks=bones.map(b=>new T.QuaternionKeyframeTrack(b.name+'.quaternion',[0],b.quaternion.toArray()));
  tracks.push(new T.VectorKeyframeTrack(hip.name+'.position',[0],hip.position.toArray()));
  bones.forEach((b,i)=>b.quaternion.copy(rotations[i]));
  hip.position.copy(original);body.quaternion.copy(orientation);body.updateMatrixWorld(true);
  return new T.AnimationClip('Seated',1,tracks);
}
