import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {groundedLift} from '../src/bike-pickup.js';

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
