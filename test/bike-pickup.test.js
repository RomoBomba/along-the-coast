import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {groundedLift,makePickupLimb} from '../src/bike-pickup.js';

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
