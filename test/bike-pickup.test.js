import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {groundedLift,makeBikeDismount,makePickupLimb,reachPickupGrip} from '../src/bike-pickup.js';
import {makeShoreWalk} from '../src/shore-walk.js';
import {fallenBikeFootprint} from '../src/bike-footprint.js';
import {walkerHitsBike} from '../src/collision.js';
import {pickupApproach} from '../src/pickup-approach.js';
import {bendLimb,point,rotation} from '../src/rig-pose.js';

test('a tipped bike blocks the side it lies on and can be set back on the ground off a rail',()=>{
  const root=new T.Group(),fork=new T.Group(),points=[];
  root.rotation.z=Math.PI/2;
  for(const x of [-.14,.14])for(const y of [0,1.1])for(const z of [-1,1])points.push(new T.Vector3(x,y,z));
  const footprint=fallenBikeFootprint({root,fork,crashHulls:[{points,steered:false}]});
  const park={x:3,s:200,yaw:0,footprint};
  assert.ok(walkerHitsBike(2.2,200,park));
  assert.ok(!walkerHitsBike(3.28,200,park));
  assert.ok(Math.abs(footprint.restHeight(3,200,()=>3.5)-3.64)<1e-6);
});

test('pickup finds a free approach beside a fallen bike when the direct path and the other side are blocked',()=>{
  const start={x:-.48,s:-1.6},goals=[{x:1.04,s:.2,side:1},{x:-.75,s:.2,side:-1}];
  const free=(x,s)=>x<.95 && !(s>-.87 && s<-.54 && x>-.96 && x<.85);
  const plan=pickupApproach(start,goals,free);
  assert.equal(plan.side,-1);
  assert.ok(plan.points.length>1);
  let from=start;
  for(const p of plan.points){
    for(let i=1;i<=30;i++)assert.ok(free(from.x+(p.x-from.x)*i/30,from.s+(p.s-from.s)*i/30));
    from=p;
  }
  assert.equal(pickupApproach(start,goals,(x,s)=>s<-.9),null);
});

test('dismount carries a bent leg over the saddle with the other boot on its peg',async()=>{
  const loader=new GLTFLoader();
  loader.register(()=>({name:'geometry-only',loadMaterial:async()=>new T.MeshBasicMaterial()}));
  const data=await readFile(new URL('../src/assets/riders/alex.glb',import.meta.url));
  const {scene:model}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  const root=new T.Group(),lean=new T.Group(),fork=new T.Group(),walker=new T.Group();
  const bike={root,lean,fork,spec:{seat:[.71,.33]}};
  root.add(lean);lean.add(fork,model);model.rotation.y=Math.PI;
  const joint=n=>model.getObjectByName('Bip01_'+n),rest=[];
  model.traverse(b=>{if(b.isBone)rest.push([b,b.quaternion.clone()]);});
  const supportHeight=point(joint('L_Foot')).y;
  model.position.set(0,-.12,.25);
  const hip=joint('Pelvis');
  const limbs=[-1,1].map(sign=>{
    const part=n=>joint((sign<0?'L_':'R_')+n),hand=part('Hand'),foot=part('Foot');
    bendLimb(part('UpperArm'),part('Forearm'),hand,new T.Vector3(sign*.32,1.08,-.24),new T.Vector3(sign,-1,.3));
    bendLimb(part('Thigh'),part('Calf'),foot,new T.Vector3(sign*.22,.31,-.18),new T.Vector3(sign*.3,0,-1));
    return {hand:point(hand),wrist:rotation(hand),foot:point(foot),sole:rotation(foot)};
  });
  const seated={bones:rest.map(([b])=>b.quaternion.clone()),hip:point(hip),limbs};
  const seat={active:{model,rest,seated},onFoot(group){
    group.add(model);model.position.set(0,0,0);
    for(const [b,q] of rest)b.quaternion.copy(q);
  },step(){}};
  const floor=()=>0,park={x:4,s:87,y:0,yaw:.52};
  root.position.x=park.x;root.rotation.y=park.yaw;fork.rotation.y=.23;
  const start=lean.localToWorld(seated.hip.clone());
  const walk=makeShoreWalk(()=>false,bike,floor);
  assert.ok(walk.dismount(park,null,0));
  const landing={x:walk.x,s:walk.s};
  const motion=makeBikeDismount(bike,seat,walker,walk,{},floor);
  walk.mode='dismounting';
  // The bone line can clear the seat while the jeans or the boot still cut
  // through the tank. Sample the deformed outfit on the trailing leg.
  const trouserVertices=[];
  model.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const {skinIndex,skinWeight}=mesh.geometry.attributes;
    for(let i=0;i<skinIndex.count;i++){
      let legWeight=0;
      for(let j=0;j<4;j++){
        const bone=mesh.skeleton.bones[skinIndex.getComponent(i,j)];
        if(/^Bip01_R_(Thigh|Calf|Foot|Toe0)$/.test(bone.name))legWeight+=skinWeight.getComponent(i,j);
      }
      if(legWeight>.8)trouserVertices.push([mesh,i]);
    }
  });
  assert.ok(trouserVertices.length>0);
  const pt=new T.Vector3(),tank=new T.Box3(new T.Vector3(-.12,.42,-.22),new T.Vector3(.12,.77,.04));
  const cushion=new T.Box3(new T.Vector3(-.12,.56,.25),new T.Vector3(.12,.71,.55));
  const supportPeg=lean.localToWorld(limbs[0].foot.clone());
  let prev=point(hip),frames=0,result,landed,crossed=false;
  assert.ok(prev.distanceTo(start)<1e-5);
  while(!result && frames++<200){
    result=motion.step(1/60);
    const p=point(hip);
    assert.ok(p.distanceTo(prev)<.14,'hips move continuously away from the saddle');
    prev=p;
    if(motion.age>.42 && motion.age<1.78){
      walker.updateMatrixWorld(true);
      for(const [mesh,i] of trouserVertices){
        root.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i,pt)));
        assert.ok(!tank.containsPoint(pt) && !cushion.containsPoint(pt),'the trailing leg clears the bike');
      }
    }
    if(motion.age>.70 && motion.age<1.60){
      const support=point(joint('L_Foot'));
      assert.ok(supportPeg.distanceTo(support)<.015,'weight stays on the near peg during the swing');
      const boot=root.worldToLocal(point(joint('R_Foot')));
      if(Math.abs(boot.x)<.07 && boot.y>bike.spec.seat[0]+.06)crossed=true;
    }
    if(motion.age>.76 && motion.age<1.24){
      const thigh=root.worldToLocal(point(joint('R_Thigh')));
      const knee=root.worldToLocal(point(joint('R_Calf')));
      const ankle=root.worldToLocal(point(joint('R_Foot')));
      assert.ok(ankle.z>knee.z+.09,'the heel follows behind the knee');
      assert.ok(Math.abs(ankle.x-thigh.x)<.49,'the leg stays close to the bike');
      const flex=Math.PI-thigh.sub(knee).angleTo(ankle.sub(knee));
      assert.ok(flex>.82 && flex<2.1,'the knee stays bent as the heel crosses the seat');
    }
    if(motion.age>1.82 && motion.age<2.07){
      const support=point(joint('R_Foot'));
      landed??=support;
      assert.ok(Math.abs(support.y-supportHeight)<.015 && landed.distanceTo(support)<.015,
        'the trailing boot takes the weight while the other leaves the peg');
    }
    if(motion.handling<2.70)continue;
    for(const [i,prefix] of ['L_','R_'].entries()){
      const desired=rotation(fork).multiply(limbs[i].wrist);
      const error=rotation(joint(prefix+'Hand')).normalize().angleTo(desired.normalize());
      assert.ok(error<.001,`palm rotated ${error} radians off the grip`);
    }
  }
  assert.equal(result,'dismounted');
  assert.ok(crossed,'the trailing boot clears the saddle');
  assert.ok(frames>100 && prev.distanceTo(start)>.8);
  assert.equal(walk.mode,'foot');
  assert.deepEqual({x:walk.x,s:walk.s},landing);
  assert.equal(walk.action(),'mount');
});

test('relieving thigh twist keeps the swinging boot on its clearance path and preserves knee flexion',()=>{
  const pelvis=new T.Group(),thigh=new T.Bone(),knee=new T.Bone(),ankle=new T.Bone();
  pelvis.add(thigh);thigh.add(knee);knee.add(ankle);
  knee.position.y=-.40;ankle.position.y=-.39;knee.rotation.x=.18;
  const chain=makePickupLimb(thigh,knee,ankle,new Map([[knee,knee.quaternion.clone()],[ankle,ankle.quaternion.clone()]]));
  const reference=new T.Quaternion(),axis=knee.position.clone().normalize();
  for(const sign of [-1,1]){
    const swing=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),sign*.92);
    thigh.quaternion.copy(swing).multiply(new T.Quaternion().setFromAxisAngle(axis,sign*1.6));
    const before=point(ankle),flexion=knee.quaternion.clone();
    chain.relaxHip(reference,1);
    assert.ok(point(ankle).distanceTo(before)<1e-6);
    assert.ok(knee.quaternion.angleTo(flexion)<1e-6);
    assert.ok(thigh.quaternion.angleTo(swing)<1.1,'the thigh unwinds while the boot stays put');
  }
});

test('a mounting hand clears the shoulder and takes the grip without spinning',()=>{
  const point=bone=>bone.getWorldPosition(new T.Vector3());
  const orientation=bone=>bone.getWorldQuaternion(new T.Quaternion());
  for(const side of [-1,1]){
    const root=new T.Group(),arm=new T.Bone(),elbow=new T.Bone(),hand=new T.Bone();
    root.rotation.y=side*.9;
    root.add(arm);arm.add(elbow);elbow.add(hand);
    arm.position.set(side*.20,1.30,0);
    elbow.position.y=-.32;hand.position.y=-.29;
    elbow.rotation.x=.22;
    const start=point(hand),shoulder=point(arm);
    const armPose=[arm,elbow,hand].map(joint=>({joint,start:joint.quaternion.clone()}));
    arm.rotation.x=1.48;elbow.rotation.x=.64;hand.rotation.y=side*.72;
    const grip=point(hand);
    for(const pose of armPose)pose.seated=pose.joint.quaternion.clone();
    const forward=new T.Vector3(0,0,-1).applyQuaternion(root.quaternion);
    const limb={arm,elbow,hand,armPose,armLength:.61,handTarget:new T.Vector3()};
    let previous,angularTravel=0;
    for(let i=0;i<=120;i++){
      const t=i/120;
      if(t<.5)limb.handTarget.lerpVectors(start,shoulder,2*t);
      else limb.handTarget.lerpVectors(shoulder,grip,2*t-1);
      reachPickupGrip(limb,t,1,forward);
      assert.ok(point(hand).distanceTo(shoulder)>.14,'the wrist clears the shoulder');
      const current=orientation(hand);
      if(previous){
        const angle=current.angleTo(previous);
        assert.ok(angle<.15,'the wrist stays continuous beside the shoulder');
        angularTravel+=angle;
      }
      previous=current;
    }
    assert.ok(angularTravel<Math.PI*2,'the wrist never takes a full turn');
    assert.ok(point(hand).distanceTo(grip)<1e-6);
    for(const pose of armPose)assert.ok(pose.joint.quaternion.angleTo(pose.seated)<1e-6);
  }
});

test('pickup keeps the knee on its hinge and shares grip rotation with the forearm',()=>{
  const right=new T.Vector3(1,0,0),down=new T.Vector3(0,-1,0),dt=1/60;
  for(const side of [-1,1]){
    const root=new T.Group(),upper=new T.Bone(),lower=new T.Bone(),tip=new T.Bone();
    root.rotation.y=side*.8;root.add(upper);upper.add(lower);lower.add(tip);
    lower.position.set(0,-.4,0);tip.position.set(0,-.35,0);
    lower.quaternion.setFromAxisAngle(right,-.25);
    tip.rotation.y=side*.85;
    const rest=new Map([lower,tip].map(b=>[b,b.quaternion.clone()]));
    const limb=makePickupLimb(upper,lower,tip,rest);
    let previous=tip.quaternion.clone();
    for(let i=0;i<100;i++){
      const t=i/99;
      const target=new T.Vector3(side*(.3-.6*t),-.35,.30*Math.sin(t*Math.PI));
      limb.reach(target,new T.Vector3(side*.3,.04,-1),dt);
      assert.ok(tip.getWorldPosition(new T.Vector3()).distanceTo(target)<1e-6);
      const flex=lower.quaternion.clone().multiply(rest.get(lower).clone().invert());
      assert.ok(Math.hypot(flex.y,flex.z)<1e-6,'the shin bends about one axis');
      const grip=lower.getWorldQuaternion(new T.Quaternion())
        .multiply(new T.Quaternion().setFromAxisAngle(down,side*2.7)).multiply(rest.get(tip));
      limb.orientTip(grip,.52,1.22,dt);
      assert.ok(tip.quaternion.angleTo(rest.get(tip))<.521);
      assert.ok(tip.quaternion.angleTo(previous)<=4.5*dt+.00001);
      assert.ok(tip.getWorldPosition(new T.Vector3()).distanceTo(target)<1e-6);
      previous.copy(tip.quaternion);
    }
  }
});

test('a tipped bike rolls back onto both tyres continuously from either side',()=>{
  const floor=p=>.04*p.x;
  for(const side of [-1,1]){
    const root=new T.Group(),lean=new T.Group(),radius=.37;
    const bike={root,lean,wheels:[{radius,axle:1.04},{radius,axle:-.91}]};
    const roll=side*1.35;
    root.rotation.z=roll;lean.rotation.z=side*.09;
    const tyreCenterX=-radius*Math.sin(roll);
    root.position.set(0,.085*Math.abs(Math.sin(roll))+floor({x:tyreCenterX}),4);
    const start=root.position.clone(),startQ=root.quaternion.clone();
    const end=new T.Vector3(.26,.26*.04,4),endQ=new T.Quaternion();
    const lift=groundedLift(bike,end,endQ,floor);
    lift(0);
    assert.ok(root.position.distanceTo(start)<1e-8 && root.quaternion.angleTo(startQ)<1e-7);
    for(let i=1;i<=100;i++){
      const before=root.position.clone();
      lift(i/100);
      assert.ok(root.position.distanceTo(before)<.015);
      for(const wheel of bike.wheels){
        const center=root.localToWorld(new T.Vector3(0,radius,-wheel.axle));
        const bank=roll*(1-i/100);
        const bottom=center.y-radius*Math.cos(bank)-.085*Math.abs(Math.sin(bank));
        assert.ok(Math.abs(bottom-floor(center))<1e-7);
      }
    }
    assert.ok(root.position.distanceTo(end)<1e-8 && root.quaternion.angleTo(endQ)<1e-7);
    assert.equal(Math.abs(lean.rotation.z),0);
  }
});
