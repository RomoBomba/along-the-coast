import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {stroll,strideLengths} from './town/resident-routes.js';
import {roadCenter,CHUNK} from './coastline.js';
import {walkerHits} from './collision.js';
import {surfaceAt,surfaceHeightAt} from './road-surface.js';
import {residentGesture} from './resident-gestures.js';
import {seatedIdle} from './studio-operator.js';
import {fallCapture} from './melee/recorded-motion.js';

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

function braceClip(body){
  body.updateWorldMatrix(true,true);
  const tracks=[];
  for(const [side,sign] of [['L',1],['R',-1]]){
    for(const [name,x,z] of [['UpperArm',-.50,.48*sign],['Forearm',-.92,0]]){
      const bone=body.getObjectByName('Bip01_'+side+'_'+name);
      const axis=new T.Vector3(x,0,z);
      const angle=axis.length();
      axis.normalize().applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert());
      const turn=new T.Quaternion().setFromAxisAngle(axis,angle);
      tracks.push(new T.QuaternionKeyframeTrack(bone.name+'.quaternion',[0],turn.toArray()));
    }
  }
  return new T.AnimationClip('Regain balance',1,tracks,T.AdditiveAnimationBlendMode);
}

const onPavement=(x,s)=>surfaceAt(x-roadCenter(s),s)==='Тротуар';

export function makeResidents(parent,routes,models,contacts,start=0,canStep=onPavement) {
  let originX=0,originS=start;
  const locals=routes.map(route=>{
    const ground=route.floorY===undefined?surfaceHeightAt:()=>route.floorY;
    return {route,person:contacts.add(route,ground,canStep,originX,originS),last:-Infinity};
  });
  for(const member of locals){
    if(member.route.table!==undefined)
      member.partner=locals.find(other=>other!==member && other.route.table===member.route.table)?.person;
  }
  const bounds=new T.Sphere(new T.Vector3(),1.15);
  function create(member){
    const {route}=member,model=models[route.face],body=clone(model.scene.getObjectByName('Pedestrian'));
    const chairPose=route.seatHeight===undefined?null:seatedIdle(body,route.seatHeight);
    const root=new T.Group();root.name='City pedestrian';root.rotation.order='YXZ';root.add(body);parent.add(root);
    body.traverse(m=>{if(m.isMesh){m.frustumCulled=false;m.castShadow=true;}});
    const mixer=new T.AnimationMixer(body);
    const action=name=>mixer.clipAction(model.animations.find(c=>c.name===name)).play();
    member.root=root;member.mixer=mixer;
    member.walk=action('Walk');member.idle=action('Idle');
    if(chairPose)member.chair=mixer.clipAction(chairPose).setEffectiveWeight(0).play();
    member.brace=mixer.clipAction(braceClip(body)).setEffectiveWeight(0).play();
    member.target={root,body,person:member.person,id:['f003','m002','f001','m022'][route.face],
      mixer,idle:member.idle,stride:member.walk,occupant:route.chair,
      get seated(){return !!chairPose && !member.person.fall && !member.person.reaction;}};
    contacts.targets.add(member.target);
    if(route.gesture){
      member.walk.setEffectiveWeight(0);
      mixer.update(0); // Calibrate joint axes in the idle pose of this rig.
      member.gesture=mixer.clipAction(residentGesture(body,route.gesture)).play();
      member.gesturePhase=Math.abs(route.z*.43+route.x*.71+route.face*1.83);
    }
  }
  return {
    place(x,s){
      originX=x;originS=s;
      for(const {person} of locals)contacts.place(person,x,s);
    },
    draw(time,camera,frustum){
      for(const member of locals){
        const {route,person}=member;
        const x=person.x-originX,z=originS-person.s;
        bounds.center.set(parent.position.x+x,(route.floorY??0)+1.06,parent.position.z+z);
        const dist=bounds.center.distanceToSquared(camera.position);
        if(dist>100**2 || (dist>5**2 && !frustum.intersectsSphere(bounds))){
          if(member.root)member.root.visible=false;
          continue;
        }
        if(!member.root)create(member);
        const {root,mixer,walk,idle,brace}=member;
        if(person.melee){root.visible=true;continue;}
        root.position.set(x,person.ground(person.x,person.s)+(person.fall?.lift??0),z);
        root.rotation.set(.13*person.brace,person.yaw,0,'YXZ');
        if(!root.visible || time<member.last || time-member.last>=(dist>32**2?1/12:1/60-.0001)){
          const chairWeight=member.chair?1-T.MathUtils.smoothstep(
            Math.hypot(x-route.x,z-route.z),.025,.40):0;
          const seated=chairWeight*(1-person.walkWeight)*(person.fall?1-T.MathUtils.smoothstep(person.fall.age,0,.24):1);
          member.chair?.setEffectiveWeight(seated);
          walk.setEffectiveWeight(person.walkWeight);idle.setEffectiveWeight(1-person.walkWeight-seated);
          brace.setEffectiveWeight(person.brace);
          walk.time=(person.stride/strideLengths[route.face]*walk.getClip().duration+(route.phase??0))%walk.getClip().duration;
          idle.time=(time+Math.abs(route.x)*.31)%idle.getClip().duration;
          if(member.gesture){
            const gesture=member.gesture;
            gesture.time=(time*(.91+.045*route.face)+member.gesturePhase)%gesture.getClip().duration;
            let weight=(1-person.walkWeight)*(1-person.brace);
            if(member.partner){
              const p=member.partner,dx=p.x-person.x,ds=p.s-person.s;
              weight*=p.melee || p.fall?0:(1-p.walkWeight)*(1-p.brace)*(1-T.MathUtils.smoothstep(dx*dx+ds*ds,1.6**2,2.2**2));
            }
            gesture.setEffectiveWeight(weight);
          }
          // Three only rewrites mixer tracks whose sampled values changed.
          // Undo the previous fall overlay before sampling idle, walk or seat.
          if(member.fallPosed){
            member.capture.bones.forEach((bone,i)=>bone.quaternion.copy(member.basePose[i]));
            member.target.body.position.y=member.baseY;
            member.fallPosed=false;
          }
          mixer.update(0);
          if(person.fall){
            const f=person.fall;
            const capture=member.capture??=fallCapture(member.target.body,member.target.id);
            member.basePose??=capture.bones.map(()=>new T.Quaternion());
            capture.bones.forEach((bone,i)=>member.basePose[i].copy(bone.quaternion));
            member.baseY=member.target.body.position.y;member.fallPosed=true;
            const landing=capture.clips.fall, rise=capture.clips.rise;
            if(f.age<f.riseAt)capture.apply(landing,Math.min(landing.end,landing.end*f.age/f.flight),T.MathUtils.smoothstep(f.age,0,.21));
            else{
              const t=f.age-f.riseAt,weight=1-T.MathUtils.smoothstep(t,f.riseDuration-.28,f.riseDuration);
              capture.apply(landing,landing.end,weight);
              capture.apply(rise,rise.end*t/f.riseDuration,weight*T.MathUtils.smoothstep(t,0,.25));
            }
          }
          member.last=time;
        }
        root.visible=true;
      }
    },
    dispose(){
      for(const {person} of locals)contacts.people.delete(person);
      for(const {root,mixer,target} of locals)if(root){
        contacts.targets.delete(target);
        mixer.stopAllAction();mixer.uncacheRoot(mixer.getRoot());
        root.traverse(m=>{if(m.isSkinnedMesh)m.skeleton.dispose();});root.removeFromParent();
      }
    }
  };
}
