import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const clamp=T.MathUtils.clamp;
const fade=.7;

// Ease the first and last steps. The integral of the walking weight is the distance travelled.
export function sampleAnimal(animal,time,out){
  const {rest,steps,pace,radius,direction}=animal;
  const period=rest+steps, elapsed=time+animal.offset;
  const cycles=Math.floor(elapsed/period), t=elapsed-cycles*period;
  const step=clamp(t-rest,0,steps);
  const left=steps-step;
  let travel=step-fade/2;
  if(step<fade)travel=step*step/(2*fade);
  else if(left<fade)travel=steps-fade-left*left/(2*fade);
  const angle=animal.angle+direction*pace*(cycles*(steps-fade)+travel)/radius;
  out.x=animal.homeX+radius*Math.cos(angle);
  out.z=animal.homeZ+radius*Math.sin(angle);
  out.yaw=-angle+(direction<0?Math.PI:0);
  out.walk=clamp(Math.min(step,left)/fade,0,1);
  out.graze=clamp(Math.min(t-1.5,rest-2-t)/1.4,0,1);
  out.idle=1-out.walk-out.graze;
  return out;
}

export function makeFarmHerd(animals,models,shadePart,start){
  const group=new T.Group(), pose={};
  const members=animals.map(animal=>{
    const model=models[animal.key],root=clone(model.scene),anchor=new T.Group();
    const mixer=new T.AnimationMixer(root);
    const actions={};
    for(const clip of model.animations)actions[clip.name]=mixer.clipAction(clip).play();
    const shadow=new T.Mesh(shadePart[0],shadePart[1]);
    const cow=animal.key==='farmCow';
    shadow.scale.set(cow?.54:.35,1,cow?1.18:.64);
    shadow.position.y=.012;
    anchor.add(root,shadow);
    group.add(anchor);
    return {animal,anchor,root,mixer,actions};
  });
  let previous=-Infinity;
  function update(time,distance){
    group.visible=distance<160;
    if(!group.visible || time===previous || (distance>55 && time>=previous && time-previous<.15))return;
    previous=time;
    for(const {animal,anchor,mixer,actions} of members){
      sampleAnimal(animal,time,pose);
      anchor.position.set(pose.x,.055,pose.z);
      anchor.rotation.y=pose.yaw;
      const body=animal.obstacle;
      body.x=pose.x;body.distance=start-pose.z;
      body.cos=Math.cos(pose.yaw);body.sin=Math.sin(pose.yaw);
      const localTime=time+animal.offset;
      for(const name of ['idle','graze','walk']){
        const action=actions[name];
        action.setEffectiveWeight(pose[name]);
        action.time=localTime*(name==='walk'?animal.pace/.68:1)%action.getClip().duration;
      }
      mixer.update(0);
    }
  }
  function dispose(){
    group.removeFromParent();
    for(const {root,mixer} of members){
      mixer.stopAllAction();mixer.uncacheRoot(root);
      root.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.skeleton.dispose();});
    }
  }
  return {group,update,dispose};
}
