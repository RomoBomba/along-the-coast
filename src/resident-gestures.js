import * as T from 'three';

// Angles in the character's standing frame, in degrees. The lower body keeps
// the original idle pose, so neither shoe moves relative to its contact point.
const gestures={
  watch:[['Head',1,30,-1],['Spine2',0,4,.5]],
  look:[
    ['Head',2,23,-2],['Spine2',1,5,3],['L_Forearm',-12,0,0],
  ],
  counter:[
    ['Head',15,12,0],['Spine2',5,4,0],['R_UpperArm',-23,0,2],['R_Forearm',-48,0,0],
  ],
  inspect:[
    ['Head',17,-13,1],['Spine2',9,-4,1],['L_UpperArm',-10,0,-2],['L_Forearm',-19,0,0],
  ],
  chat:[
    ['Head',2,9,-2],['Spine2',2,7,-1],['R_UpperArm',-18,0,6],['R_Forearm',-50,0,0],
  ],
  listen:[['Head',10,3,-3],['Spine2',3,0,-1]],
};

const glance=[[0,0],[.85,1],[1.7,.93],[2.65,0],[4.05,0],[5.1,-.48],[6,-.46],[7.05,0]];
const reach=[[0,0],[.35,0],[1.35,1],[1.9,.94],[2.95,0],[4.45,0],[5.6,.33],[6.75,0]];
const nod=[[0,0],[.65,0],[.94,.8],[1.25,0],[1.52,.46],[1.92,0],[4.6,0],[5.02,.68],[5.54,0]];
const radians=Math.PI/180;

export function residentGesture(body,name){
  body.updateWorldMatrix(true,true);
  const tracks=gestures[name].map(([joint,x,y,z])=>{
    const bone=body.getObjectByName('Bip01_'+joint);
    const axis=new T.Vector3(x,y,z),angle=axis.length()*radians;
    axis.normalize().applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert());
    const keys=name==='listen'?nod:joint==='Head' || name==='watch'?glance:reach;
    const times=[0],values=[0,0,0,1],turn=new T.Quaternion();
    for(let i=1;i<keys.length;i++){
      const [from,a]=keys[i-1],[to,b]=keys[i];
      for(let j=1;j<=4;j++){
        const t=j/4,w=a+(b-a)*t*t*(3-2*t);
        times.push(from+(to-from)*t);
        turn.setFromAxisAngle(axis,angle*w).toArray(values,values.length);
      }
    }
    return new T.QuaternionKeyframeTrack(bone.name+'.quaternion',times,values);
  });
  return new T.AnimationClip(name,name==='watch'?17.5:8.75,tracks,T.AdditiveAnimationBlendMode);
}
