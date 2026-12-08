import * as T from 'three';
import records from './motion-data.json' with {type:'json'};
// Both selectable riders share this bind skeleton and the same baked samples.
const sourceFor=id=>records.residents[id]??records.player;
const decoded=new WeakMap();
const smooth=T.MathUtils.smoothstep;
const legs=/_(Thigh|Calf|Foot)$/;
function unpack(record){
  if(decoded.has(record))return decoded.get(record);
  const words=new Int16Array(Uint8Array.from(atob(record.packed),c=>c.charCodeAt(0)).buffer);
  const frames=[];let k=0;
  for(let f=0;f<record.samples;f++){
    const p=new T.Vector3(words[k++],words[k++],words[k++]).multiplyScalar(.001);
    const q=records.names.map(()=>new T.Quaternion(words[k++]/32767,words[k++]/32767,words[k++]/32767,words[k++]/32767).normalize());
    frames.push({p,q});
  }
  const clip={frames,rate:record.rate,end:(frames.length-1)/record.rate};
  decoded.set(record,clip);return clip;
}
function sample(clip,time){
  const index=T.MathUtils.clamp(time*clip.rate,0,clip.frames.length-1),lo=Math.floor(index);
  return [clip.frames[lo],clip.frames[Math.min(lo+1,clip.frames.length-1)],index-lo];
}
export function capturedStrikes(model,closeFingers,residentId){
  const source=sourceFor(residentId);
  const rig=records.names.map(n=>model.getObjectByName('Bip01_'+n));
  const armData=['R_','L_'].map(prefix=>({knuckle:model.getObjectByName('Bip01_'+prefix+'Finger2')}));
  const clips=[unpack(source.right),unpack(source.left)];
  const ready=unpack(source.ready).frames[0];
  const fingerNames=rig[0].parent.getObjectsByProperty('isBone',true).filter(b=>/_Finger\d+$/.test(b.name));
  const fingerRest=fingerNames.map(b=>b.quaternion.clone());
  const original=rig.map(j=>j.quaternion.clone());
  closeFingers(n=>model.getObjectByName('Bip01_'+n),'R_');closeFingers(n=>model.getObjectByName('Bip01_'+n),'L_');
  const fist=fingerNames.map(b=>b.quaternion.clone());
  fingerNames.forEach((j,i)=>j.quaternion.copy(fingerRest[i]));
  const q=new T.Quaternion(),shift=new T.Vector3();
  function relaxHands(weight){
    fingerNames.forEach((j,i)=>j.quaternion.slerp(fingerRest[i],weight));
  }
  function blendBase(weight){
    rig.forEach((j,i)=>j.quaternion.slerp(original[i],weight));
    relaxHands(weight);
  }
  return {armData,clips,rememberBase(){
    rig.forEach((j,i)=>original[i].copy(j.quaternion));
    fingerNames.forEach((j,i)=>fingerRest[i].copy(j.quaternion));
  },restore(){
    rig.forEach((j,i)=>j.quaternion.copy(original[i]));
    fingerNames.forEach((j,i)=>j.quaternion.copy(fingerRest[i]));
  },blendBase,relaxHands,pose(hand,time,planted,clock,contactTime,guardWeight){
    const clip=clips[hand];
    const held=contactTime!=null && time>=contactTime;
    const playTime=held?Math.min(time,contactTime+.036):time;
    const [a,b,f]=sample(clip,playTime);
    const blend=smooth(time,0,.085)*(1-smooth(time,held?contactTime+.063:clip.end-.14,held?contactTime+.28:clip.end));
    rig.forEach((joint,i)=>{
      q.slerpQuaternions(a.q[i],b.q[i],f).slerp(ready.q[i],1-blend);
      const walkingWeight=legs.test(records.names[i])?planted:records.names[i]==='Pelvis'||records.names[i]==='Spine'?.36+.64*planted:1;
      joint.quaternion.slerp(q,walkingWeight*guardWeight);
    });
    fingerNames.forEach((j,i)=>j.quaternion.slerp(fist[i],guardWeight));
    shift.lerpVectors(a.p,b.p,f).lerp(ready.p,1-blend);
    // The rider model faces -Z in the game and +Z in the capture's bind frame.
    if(!records.residents[residentId]){shift.x*=-1;shift.z*=-1;}
    shift.y+=Math.sin(clock*2.35)*.004*(1-blend);
    model.position.lerp(shift,planted*guardWeight);
  }};
}
export function fallCapture(body,id){
  const bones=records.names.map(n=>body.getObjectByName('Bip01_'+n));
  const source=sourceFor(id);
  const clips=Object.fromEntries(['fall','rise','prone'].map(k=>[k,unpack(source[k])]));
  const scratch=new T.Quaternion(),offset=new T.Vector3();
  return {bones,clips,apply(clip,time,weight=1){
    const [a,b,f]=sample(clip,time);
    for(let i=0;i<bones.length;i++)bones[i].quaternion.slerp(scratch.slerpQuaternions(a.q[i],b.q[i],f),weight);
    offset.lerpVectors(a.p,b.p,f);
    // Locomotion and obstacle clearance own the horizontal position.
    body.position.y=T.MathUtils.lerp(body.position.y,offset.y,weight);
  }};
}
export function capturedFall(actor,away,initialFlinch){
  const {root,body,capture}=actor,{clips,bones}=capture;
  const start=root.position.clone(),yaw=root.rotation.y;
  const delta=Math.atan2(away.x,away.z)-yaw-actor.facingOffset,forward=Math.cos(delta)>0;
  const targetYaw=delta-(forward?0:Math.PI),turn=Math.atan2(Math.sin(targetYaw),Math.cos(targetYaw));
  const idle=bones.map(b=>b.quaternion.clone()),originalY=body.position.y;
  const hip=body.getObjectByName('Bip01_Pelvis'),hipPos=hip.position.clone();
  const intro=.12,land=forward?.83:1.04,riseAt=land+.42,finish=riseAt+(forward?2.36:2.68),end=finish+.28;
  function reset(){
    bones.forEach((b,i)=>b.quaternion.copy(idle[i]));
    body.position.y=originalY;hip.position.copy(hipPos);root.rotation.y=yaw;root.position.copy(start);
  }
  function proneAt(t){
    // Reverse the bracing portion only. Recovery then plays forwards from the floor.
    return clips.prone.end*(1-smooth(t,intro,land));
  }
  return {end,apply(t){
    reset();
    if(t<intro){initialFlinch.apply(t);return;}
    const eased=smooth(t,intro,land);
    const slide=.055+.52*eased;
    root.position.addScaledVector(away,slide);
    root.rotation.y=yaw+turn*smooth(t,.075,.49);
    if(t<riseAt){
      // Crossfade the contact pose into the actor's loss of balance.
      if(t<intro+.1){
        initialFlinch.apply(intro);hip.position.lerp(hipPos,smooth(t,intro,intro+.1));
        root.position.copy(start).addScaledVector(away,slide);
      }
      capture.apply(forward?clips.prone:clips.fall,forward?proneAt(t):Math.min((t-intro)*1.24,clips.fall.end),smooth(t,intro,intro+.10));
    }else{
      const motion=forward?clips.prone:clips.rise;
      const weight=1-smooth(t,finish,end);
      if(!forward){capture.apply(clips.fall,clips.fall.end,weight);}
      capture.apply(motion,Math.min(1,(t-riseAt)/(finish-riseAt))*motion.end,weight*(forward?1:smooth(t,riseAt,riseAt+.32)));
    }
  }};
}
