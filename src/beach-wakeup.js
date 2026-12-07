import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {roadCenter,shoreOffset} from './coastline.js';
import {boxObstacle} from './collision.js';
import {canSitAt} from './shore-walk.js';
import {makeLoungerRest} from './lounger-rest.js';
import {bindLookDrag} from './look-controls.js';
import {point,rotation,bendLimb,setWorldRotation,basis,aim} from './rig-pose.js';
import bottleUrl from './assets/beach-wakeup/loose-bottle.glb';
import chairUrl from './assets/beach-wakeup/sun-lounger.glb';
import stackUrl from './assets/beach-wakeup/beer-crate-stack-full.glb';
import crateUrl from './assets/beach-wakeup/beer-crate-with-empties.glb';
import radioUrl from './assets/beach-wakeup/retro-radio.glb';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const smooth=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const lerp=T.MathUtils.lerp,clamp=T.MathUtils.clamp;
const Y=V(0,1,0), X=V(1,0,0), heading=1.48;
const c=Math.cos(heading),n=Math.sin(heading);
const secondBlink=2.48, blinkLength=1.04, wakeTime=secondBlink+blinkLength;

function eyeOpening(time){
  const blink=start=>1-smooth(start,start+.32,time)*(1-smooth(start+.46,start+blinkLength,time));
  return smooth(.06,.94,time)*blink(1.13)*blink(secondBlink);
}

export async function loadWakeupModels(){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [chair,stack,crate,bottle,radio]=await Promise.all([chairUrl,stackUrl,crateUrl,bottleUrl,radioUrl].map(async url=>(await loader.loadAsync(url)).scene));
  return {chair,stack,crate,bottle,radio};
}

// Pose the chosen rider in chair-local metres. The feet swing over the side,
// plant in the sand, then carry the hips up off the seat.
function loungePoses(rider,footY){
  const {model,rest}=rider;
  model.removeFromParent();
  const bone=name=>model.getObjectByName('Bip01_'+name);
  const flip=new T.Quaternion().setFromAxisAngle(Y,Math.PI);
  const turn=new T.Quaternion(),tilt=new T.Quaternion();
  function pose(hip,angle,lean,feet,hands,bootPitch){
    for(const [b,q] of rest)b.quaternion.copy(q);
    model.position.set(0,0,0);
    model.quaternion.copy(turn.setFromAxisAngle(Y,angle)).multiply(tilt.setFromAxisAngle(X,lean)).multiply(flip);
    model.updateMatrixWorld(true);
    const pelvis=point(bone('Pelvis'));
    model.position.copy(hip).sub(pelvis);model.updateMatrixWorld(true);
    const local=(x,y,z)=>V(x,y,z).applyAxisAngle(Y,angle).add(hip);
    for(const [i,side,sign] of [[0,'R_',1],[1,'L_',-1]]){
      const leg=k=>bone(side+k),foot=leg('Foot');
      const sole=rotation(foot).premultiply(new T.Quaternion().setFromAxisAngle(Y,angle).multiply(new T.Quaternion().setFromAxisAngle(X,bootPitch-lean)).multiply(turn.clone().invert()));
      const f=feet[i],h=hands[i];
      bendLimb(leg('Thigh'),leg('Calf'),foot,local(sign*f[0],f[1],f[2]),V(sign*.18,.68,-1).applyAxisAngle(Y,angle));
      setWorldRotation(foot,sole);
      const hand=leg('Hand'),fingers=point(leg('Finger2')).sub(point(hand)).normalize();
      const across=point(leg('Finger1')).sub(point(leg('Finger4'))).normalize();
      const palm=basis(fingers,across).invert().multiply(rotation(hand));
      bendLimb(leg('UpperArm'),leg('Forearm'),hand,local(sign*h[0],h[1],h[2]),V(sign*.7,-.65,.4).applyAxisAngle(Y,angle));
      const along=V(-sign*.19,-.18,-1).normalize().applyAxisAngle(Y,angle);
      const thumbAxis=side==='R_'?V(-.12,.93,-.35):V(-sign,0,0);
      setWorldRotation(hand,basis(along,thumbAxis.applyAxisAngle(Y,angle)).multiply(palm));
    }
    return {p:model.position.clone(),q:model.quaternion.clone(),bones:rest.map(([b])=>b.quaternion.clone())};
  }
  const upHip=pointAfterReset();
  function pointAfterReset(){
    for(const [b,q] of rest)b.quaternion.copy(q);
    model.position.set(0,0,0);model.quaternion.copy(flip);model.updateMatrixWorld(true);
    return point(bone('Pelvis')).y;
  }
  const last=.14;
  const frames=[
    pose(V(0,.45,.16),0,.87,[[.13,-.04,-.83],[.16,-.02,-.76]],[[.34,.20,-.27],[.14,.13,-.09]],.87),
    pose(V(.02,.46,.17),-.06,.16,[[.13,-.025,-.80],[.17,.01,-.68]],[[.36,.17,-.20],[.24,.12,-.29]],.68),
    pose(V(.17,.48,.16),-1.22,-.13,[[.13,footY-.37,-.43],[.16,footY-.36,-.51]],[[.34,.16,-.20],[.20,-.01,-.29]],.07),
    pose(V(.53,.59+footY,.16),-1.22,-.29,[[.13,-.48,-.10],[.16,-.48,-.19]],[[.30,.10,-.22],[.23,-.06,-.25]],.03),
    pose(V(.76,upHip+footY,last),-.50,-.02,[[.115,.12-upHip,.018],[.13,.12-upHip,-.11]],[[.28,.97-upHip,-.20],[.24,.84-upHip,-.02]],0)
  ];
  const times=[0,.62,1.30,1.78,2.48];
  return t=>{
    let i=0;while(i<frames.length-2 && t>times[i+1])i++;
    const a=frames[i],b=frames[i+1],f=smooth(times[i],times[i+1],t);
    model.position.lerpVectors(a.p,b.p,f);model.quaternion.slerpQuaternions(a.q,b.q,f);
    rest.forEach(([joint],j)=>joint.quaternion.slerpQuaternions(a.bones[j],b.bones[j],f));
  };
}

export function makeBeachWakeup(scene,world,canvas,models,canLook){
  const group=new T.Group(), actor=new T.Group(),solids=[];
  group.name='WakeupBeach';group.rotation.y=heading;scene.add(group);group.add(actor);group.visible=false;
  const layout=[
    ['chair',0,0,Math.PI,.72,1.90],['stack',-1.47,-1.62,-.33,.47,.37],
    ['crate',2.08,-.28,.91,.48,.40],['crate',-.92,-2.18,-.52,.48,.40],
    ['bottle',-.60,-1.21,.38],['bottle',-.93,-1.03,-.94],['bottle',-1.11,-1.53,.81],
    ['bottle',.64,-1.49,-1.67],['bottle',1.02,-1.62,-.76],['bottle',1.82,-.23,1.35],
    ['bottle',-.62,.68,-1.23],['bottle',-1.05,.42,.12],['bottle',1.15,.88,2.1]];
  const [,radioX,radioZ]=layout.find(([type])=>type==='stack');
  const props=layout.map(([type,x,z,angle])=>{
    const mesh=models[type].clone();mesh.position.set(x,0,z);mesh.rotation.y=angle;
    if(type==='stack'){
      const board=new T.Mesh(new T.BoxGeometry(.49,.024,.20),new T.MeshStandardMaterial({color:0x9b7856,roughness:.92}));
      board.position.y=.912;mesh.add(board);
      const radio=models.radio;
      radio.rotation.y=.94;radio.position.y=.924;mesh.add(radio);
    }
    if(type==='bottle')mesh.rotation.set(Math.PI/2,angle,0,'YXZ');
    mesh.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    group.add(mesh);return mesh;
  });
  // One soft contact patch for all the small props, draped over the actual sand.
  const shadowMat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const shadows=new T.Mesh(new T.BufferGeometry(),shadowMat);shadows.renderOrder=1;group.add(shadows);
  function groundShadows(){
    const pos=[],rgba=[],idx=[];
    for(const [kind,x,z,angle] of layout){
      const size=kind==='chair'?[.54,1.08]:kind==='bottle'?[.065,.19]:[.34,.31];
      const origin=pos.length/3,ca=Math.cos(angle),sa=Math.sin(angle);
      for(const [r,a] of [[.02,.37],[.64,.27],[1,0]])for(let i=0;i<16;i++){
        const theta=2*Math.PI*i/16,dx=Math.cos(theta)*r*size[0],dz=Math.sin(theta)*r*size[1]+(kind==='bottle'?.14:0);
        const px=x+ca*dx+sa*dz,pz=z-sa*dx+ca*dz;
        pos.push(px,ground(px,pz)-baseY+.009,pz);rgba.push(.035,.025,.02,a);
      }
      for(let ring=0;ring<2;ring++)for(let i=0;i<16;i++){
        const a=origin+ring*16+i,b=origin+ring*16+(i+1)%16;idx.push(a,b,a+16,b,b+16,a+16);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));g.setIndex(idx);shadows.geometry.dispose();shadows.geometry=g;
  }
  const lids=document.getElementById('wake-lids'),opening=document.getElementById('wake-opening');
  let phase='off',age=0,riseTime=0,baseX=0,baseS=0,baseY=0,gaze=0,pitch=0,goalYaw=0,goalPitch=0;
  let pose,head,model,hiddenMeshes=[],returnTime=0;
  let site=null,radioAt=null,restPose=null;
  const lastEye=V(),lastAim=V(),headP=V(),dir=V();
  const drag=bindLookDrag(canvas,()=>phase==='rest' && canLook(),(dx,dy)=>look(dx,-dy));
  function look(dx,dy){goalYaw=clamp(goalYaw+dx,-1.57,1.57);goalPitch=clamp(goalPitch+dy,-1.02,.68);}
  function location(x,z){return {x:baseX+c*x+n*z,s:baseS+n*x-c*z};}
  function ground(x,z){const at=location(x,z);return world.rideHeightAt(at.x,at.s);}
  function place(start,seed,time,bike){
    // Find a dry, level pocket on this ride's beach with room for the chair and bike.
    let best=-Infinity,chosen;
    for(let i=0;i<30 || (!chosen && i<160);i++){
      baseS=start+i*2.7;baseX=roadCenter(baseS)+shoreOffset(baseS)+7;
      world.prepareSimulation(baseS,seed,time);
      const park=location(2.40,-2.90),bikeY=ground(2.40,-2.90);
      if(world.blocksBike(park.x,park.s,heading-1.12,bike.profile,bikeY))continue;
      let min=Infinity,max=-Infinity,clear=true;
      for(const [x,z] of [[0,0],[0,-1],[0,1],[.76,.14],[-1.47,-1.62],[2.08,-.28],[1.6,-1.7]]){
        const at=location(x,z),y=ground(x,z);
        if(world.blocksWalk(at.x,at.s,y)){clear=false;break;}min=Math.min(min,y);max=Math.max(max,y);
      }
      if(!clear || bikeY<-.20)continue;
      const score=min-.9*(max-min)-i*.001;
      if(score<=best)continue;
      // Reserve the walking space too. Testing only the furniture centres can
      // leave a picnic bench between the dismount point and the end of the bed.
      for(let x=-1.85;x<=2.4 && clear;x+=.4)for(let z=-2.6;z<=1.8;z+=.4){
        const at=location(x,z);
        if(world.blocksWalk(at.x,at.s,ground(x,z))){clear=false;break;}
      }
      if(!clear)continue;
      best=score;chosen=[baseX,baseS];
    }
    if(!chosen)chosen=[roadCenter(start)+shoreOffset(start)+7,start];
    [baseX,baseS]=chosen;world.prepareSimulation(baseS,seed,time);
    baseY=Math.max(ground(-.27,-.82),ground(.27,-.82),ground(-.27,.82),ground(.27,.82));
    group.position.set(baseX,baseY,0);solids.length=0;
    layout.forEach(([type,x,z,angle,w,d],i)=>{
      const h=type==='chair'?baseY:ground(x,z);
      props[i].position.y=h-baseY+(type==='bottle'?.038:0);
      if(type==='chair'){
        // The GLB has a low slatted bed, an inclined back and wheels behind it.
        for(const [rear,front,top] of [[-.954,.23,.35],[.23,.41,.49],[.41,.57,.65],[.57,.72,.84],[.72,.95,.32]]){
          const at=location(0,(rear+front)/2);
          solids.push({...boxObstacle(at.x,at.s,w,front-rear,heading),bottom:h-.03,top:h+top});
        }
      }else if(w){const at=location(x,z);solids.push({...boxObstacle(at.x,at.s,w,d,heading+angle),bottom:h-.03,top:h+(type==='stack'?.9:.30)});}
    });
    groundShadows();group.visible=true;
    radioAt=location(radioX,radioZ);
    const entry=location(0,-1.34);
    site={seat:{...location(0,-.79),y:baseY,yaw:heading,viewYaw:heading-.48,viewPitch:.54,
      radius:2.55,entry:{...entry,y:ground(0,-1.34)},waypoints:[
        location(-.79,-1.36),location(.79,-1.36),location(-.79,1.35),location(.79,1.35)],
      footY:[ground(.17,-1.23)-baseY,ground(-.18,-1.30)-baseY]}};
    const foot=location(.76,.14),park=location(2.4,-2.90);
    return {foot:{...foot,y:ground(.76,.14),yaw:heading-.50},park:{...park,y:ground(2.4,-2.90),yaw:heading-1.12}};
  }
  let held=null,grip=[],drop=null,spent=null;
  function takeBottle(rider){
    const bone=name=>rider.model.getObjectByName('Bip01_R_'+name),hand=bone('Hand');
    const base=point(bone('Finger1')).lerp(point(bone('Finger4')),.50);
    const forward=base.clone().sub(point(hand)).normalize();
    const across=point(bone('Finger1')).sub(point(bone('Finger4')));
    const palm=across.clone().cross(forward).normalize();
    // The tapered shoulder rests against the pads. Its narrow neck leans
    // towards the index finger, while the little finger meets the wider glass.
    const neck=forward.clone().cross(palm).addScaledVector(palm,-.22).normalize();
    const center=base.clone().addScaledVector(forward,-.002).addScaledVector(palm,.036);
    const gripHeight=.221;
    held=models.bottle.clone();
    held.name='Bottle in right hand';
    held.quaternion.setFromUnitVectors(Y,neck);
    held.position.copy(center).addScaledVector(neck,-gripHeight);
    held.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    held.updateMatrixWorld(true);hand.attach(held);
    grip=[];
    // Aim each phalanx tangent to the glass at its own height. The thumb
    // wraps in the opposite direction and meets the index finger at the neck.
    for(let i=0;i<5;i++){
      const joints=['','1','2'].map(suffix=>bone('Finger'+i+suffix));
      const distal=point(joints[2]).sub(point(joints[1])).normalize().applyQuaternion(rotation(joints[2]).invert());
      joints.forEach((joint,j)=>{
        const pivot=point(joint),offset=pivot.clone().sub(center),axial=offset.dot(neck);
        const radial=offset.addScaledVector(neck,-axial),distance=radial.length();
        radial.normalize();
        const height=gripHeight+axial;
        const radius=height<.205?lerp(.039,.035,smooth(.18,.205,height)):
          height<.229?lerp(.035,.025,smooth(.205,.229,height)):lerp(.025,.015,smooth(.229,.249,height));
        const tangent=neck.clone().cross(radial).multiplyScalar(i===0?-1:1);
        const turn=Math.acos(clamp((radius+.006)/Math.max(.001,distance),0,1));
        const direction=tangent.multiplyScalar(Math.cos(turn)).addScaledVector(radial,-Math.sin(turn));
        if(i===0)direction.addScaledVector(neck,j===0?.34:-.18).normalize();
        if(j<2)aim(joint,joints[j+1],pivot.add(direction));
        else{
          const q=rotation(joint);
          setWorldRotation(joint,new T.Quaternion().setFromUnitVectors(distal.clone().applyQuaternion(q),direction).multiply(q));
        }
        grip.push([joint,joint.quaternion.clone()]);
      });
    }
  }
  function applyGrip(){for(const [bone,q] of grip)bone.quaternion.copy(q);}
  function transferGrip(rider){
    restPose=null;
    if(!held)return;held.removeFromParent();grip=[];takeBottle(rider);
  }
  function sit(rider){
    if(!held){
      spent?.removeFromParent();spent=drop=null;
      takeBottle(rider);
    }
    restPose=makeLoungerRest(rider,held,site.seat.footY);
    rider.walking.reset();
  }
  function dropBottle(){
    if(!held)return;
    spent?.removeFromParent();group.attach(held);spent=held;
    const start=held.position.clone(),q=held.quaternion.clone();
    const at=location(start.x,start.z);
    const endY=world.rideHeightAt(at.x,at.s)+.038-baseY;
    drop={age:0,start,q,endY,rest:new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2,1.08,0,'YXZ'))};
    held=null;grip=[];
  }
  function settleBottle(dt){
    if(!drop)return;
    const t=drop.age+=dt,fall=Math.sqrt(2*Math.max(.015,drop.start.y-drop.endY)/9.81);
    const bounce=Math.max(0,t-fall);
    spent.position.y=t<fall?drop.start.y-4.905*t*t:drop.endY+Math.max(0,.64*bounce-4.905*bounce*bounce);
    spent.quaternion.slerpQuaternions(drop.q,drop.rest,smooth(0,fall+.12,t));
    if(t>fall+.16)drop=null;
  }
  function lie(rider){
    model=rider.model;pose=loungePoses(rider,ground(.76,.14)-baseY);actor.add(model);pose(0);takeBottle(rider);
    head=model.getObjectByName('Bip01_Head');hiddenMeshes=[];
    model.traverse(o=>{if(o.isSkinnedMesh && o.material.name!=='Outfit'){hiddenMeshes.push([o,o.visible]);o.visible=false;}});
    phase='rest';age=riseTime=returnTime=gaze=pitch=goalYaw=goalPitch=0;
    document.body.dataset.wake='rest';lids.hidden=false;opening.setAttribute('ry','0');
  }
  function stand(){
    if(phase!=='rest' || age<wakeTime)return;
    phase='rise';document.body.dataset.wake='rise';drag.release();
  }
  function restore(){
    for(const [m,v] of hiddenMeshes)m.visible=v;hiddenMeshes=[];drag.release();
    lids.hidden=true;delete document.body.dataset.wake;phase='off';
  }
  function advance(dt,dx,dy){
    if(phase==='off')return false;
    age+=dt;
    if(age<wakeTime)opening.setAttribute('ry',String(76*eyeOpening(age)));else lids.hidden=true;
    if(phase==='rest')look(dx*dt*1.6,dy*dt*1.15);
    else {riseTime+=dt;goalYaw*=Math.exp(-dt*3.1);goalPitch*=Math.exp(-dt*3.1);pose(riseTime);}
    gaze=lerp(gaze,goalYaw,1-Math.exp(-14*dt));pitch=lerp(pitch,goalPitch,1-Math.exp(-14*dt));
    if(phase==='rise' && riseTime>=2.54){restore();returnTime=.65;return true;}return false;
  }
  function view(eye,aim){
    head.getWorldPosition(headP);
    const turn=smooth(.52,1.68,riseTime),align=smooth(1.70,2.48,riseTime);
    const facing=heading-1.22*turn+.72*align;
    const yaw=facing+gaze,angle=-.115+pitch-.26*turn+.29*align;
    dir.set(-Math.sin(facing),0,-Math.cos(facing));
    eye.copy(headP).addScaledVector(dir,.12);eye.y+=.10+.005*Math.sin(age*1.4);
    aim.copy(eye).add(V(-Math.sin(yaw),Math.tan(angle),-Math.cos(yaw)));
    lastEye.copy(eye);lastAim.copy(aim);
  }
  function blend(eye,aim,dt){if(returnTime<=0)return;returnTime=Math.max(0,returnTime-dt);const k=smooth(0,.65,returnTime);eye.lerp(lastEye,k);aim.lerp(lastAim,k);}
  return {solids,place,lie,stand,advance,view,blend,applyGrip,dropBottle,settleBottle,transferGrip,sit,
    seatAt(x,s){return site && canSitAt(x,s,site.seat)?site:null;},
    get site(){return site;},
    radioDistance(x,s){return radioAt?Math.hypot(x-radioAt.x,s-radioAt.s):Infinity;},
    rest(rider,time,lowered=1){if(!restPose)sit(rider);restPose(time,lowered);},
    get active(){return phase!=='off';},get ready(){return phase==='rest' && age>=wakeTime;},
    get carrying(){return !!held;},
    get blending(){return returnTime>0;},get blendWeight(){return smooth(0,.65,returnTime);},
    position(s){group.position.z=s-baseS;if(group.visible || solids.length)group.visible=Math.abs(s-baseS)<200;},
    clear(){restore();held?.removeFromParent();spent?.removeFromParent();held=spent=drop=null;site=radioAt=restPose=null;grip=[];group.visible=false;solids.length=0;returnTime=0;}
  };
}
