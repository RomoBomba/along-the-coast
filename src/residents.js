import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {residentPose,stroll} from './town/resident-routes.js';
import {roadCenter,CHUNK} from './coastline.js';
import {walkerHits} from './collision.js';
import {surfaceHeightAt} from './road-surface.js';

// Find a clear piece of real pavement after furnishings and parked cars have been placed.
export function promenadeResidents(index,obstacles) {
  const start=index*CHUNK,routes=[];
  for(const [i,station] of [18,59].entries()){
    const x=roadCenter(start+station)+11.65;
    let run=0,best=0,end;
    for(let k=station-11;k<=station+11;k++){
      const s=start+k,across=x-roadCenter(s);
      const clear=across>10.9&&across<12.5&&![x,x+.34,x+.68].some(px=>walkerHits(px,s,obstacles,.64));
      run=clear?run+1:0;
      if(run>best){best=run;end=k;}
    }
    if(best>=7)routes.push(stroll(((index*2+i)%4+4)%4,x,-end+.8,-end+best-1.8,best*.41));
  }
  return routes;
}

export function makeResidents(parent,routes,models,start) {
  const locals=routes.map(route=>({route,last:-Infinity}));
  const pose={},bounds=new T.Sphere(new T.Vector3(),1.15);
  function create(member){
    const {route}=member,model=models[route.face],body=clone(model.scene.getObjectByName('Pedestrian'));
    const root=new T.Group();root.name='City pedestrian';root.add(body);parent.add(root);
    body.traverse(m=>{if(m.isMesh){m.frustumCulled=false;m.castShadow=true;}});
    const mixer=new T.AnimationMixer(body);
    const clip=model.animations.find(c=>c.name===(route.end===undefined?'Idle':'Walk'));
    member.root=root;member.mixer=mixer;member.action=mixer.clipAction(clip).play();
  }
  return {
    draw(time,camera,frustum){
      for(const member of locals){
        const {route}=member;
        residentPose(route,time,pose);
        bounds.center.set(parent.position.x+pose.x,1.06,parent.position.z+pose.z);
        const dist=bounds.center.distanceToSquared(camera.position);
        if(dist>100**2 || !frustum.intersectsSphere(bounds)){
          if(member.root)member.root.visible=false;
          continue;
        }
        if(!member.root)create(member);
        const {root,action,mixer}=member;
        const y=start === undefined ? .15 : surfaceHeightAt(pose.x,start-pose.z);
        root.position.set(pose.x,y,pose.z);root.rotation.y=pose.yaw;
        if(!root.visible || time<member.last || time-member.last>=(dist>32**2?1/12:1/60-.0001)){
          action.time=(time+(route.phase??route.x*.31))%action.getClip().duration;
          mixer.update(0);member.last=time;
        }
        root.visible=true;
      }
    },
    dispose(){
      for(const {root,mixer} of locals)if(root){
        mixer.stopAllAction();mixer.uncacheRoot(mixer.getRoot());
        root.traverse(m=>{if(m.isSkinnedMesh)m.skeleton.dispose();});root.removeFromParent();
      }
    }
  };
}
