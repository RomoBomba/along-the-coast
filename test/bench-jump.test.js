import assert from 'node:assert/strict';
import test from 'node:test';
import { boxObstacle,walkerHits,walkerSupport } from '../src/collision.js';
import { makeShoreWalk } from '../src/shore-walk.js';

const dt=1/60;
function practice(top=.51){
  const obstacle={...boxObstacle(0,6.5,1.60,.46),walkTop:top};
  const walk=makeShoreWalk((x,s,y)=>walkerHits(x,s,[obstacle],.24,y),undefined,()=>0,
    (x,s,y,r)=>walkerSupport(x,s,[obstacle],y,r));
  assert.ok(walk.dismount({x:1.05,s:0,yaw:0},null,0));
  const move=(frames,input=1,run=false)=>{for(let i=0;i<frames;i++)walk.move(input,0,dt,run);};
  return {walk,move};
}

test('walking stops at the bench, a running jump clears it, a taller back still blocks',()=>{
  const ground=practice();
  ground.move(200,1,true);
  assert.ok(ground.walk.s>5.9 && ground.walk.s<6.04);
  for(const height of [.51,.89]){
    const {walk,move}=practice(height);
    move(104,1,true);assert.ok(walk.leap());
    move(45,0);
    assert.equal(walk.jump.y,0);
    if(height===.51)assert.ok(walk.s>8);
    else assert.ok(walk.s<6.04);
  }
});

test('a walking jump can land on the seat, stop, jump off it or walk off its edge',()=>{
  for(const leapOff of [false,true]){
    const {walk,move}=practice();
    while(walk.s<5.02)move(1);
    assert.ok(walk.leap());
    move(60,0);
    assert.equal(walk.jump.y,.51);assert.equal(walk.jump.airborne,false);
    if(leapOff){
      assert.ok(walk.leap(1));move(10);
      assert.ok(walk.jump.y>.9);
    }
    let fell=false;
    for(let i=0;i<140;i++){move(1);fell ||= walk.jump.airborne;}
    assert.ok(fell && walk.s>7);
    assert.equal(walk.jump.y,0);
  }
});

test('rotated surfaces use the same clearance for walls and support at their edges',()=>{
  const seat={...boxObstacle(2,8,2,.4,Math.PI/2),walkTop:1.05};
  const unknown=boxObstacle(2,8,1,1);
  assert.ok(walkerHits(2,8.8,[seat],.24,1));
  assert.equal(walkerSupport(2,8.8,[seat],1.05),1.05);
  assert.equal(walkerHits(2,8.8,[seat],.24,1.05),false);
  assert.equal(walkerSupport(2.6,8,[seat],2),-Infinity);
  assert.ok(walkerHits(2,8,[unknown],.24,2));
  const measured={...unknown,top:.4};
  assert.equal(walkerSupport(2,8,[measured],.5),.4);
  assert.equal(walkerSupport(2,8,[{...measured,overhead:true}],.5),-Infinity);
});
