import assert from 'node:assert/strict';
import test from 'node:test';
import { boxObstacle,walkerHits,walkerSupport } from '../src/collision.js';
import { makeShoreWalk } from '../src/shore-walk.js';
import { propWalkParts } from '../src/prop-surfaces.js';
import { addFarm } from '../src/farm.js';
import { addWheelFootprints } from '../src/town/layout.js';

const dt=1/60;
const seat={...boxObstacle(0,0,1.6,.46,.39),walkTop:.51};
function player(x,s,yaw,boxes=[seat],groundY=0){
  const walk=makeShoreWalk((x,s,y)=>walkerHits(x,s,boxes,.24,y),undefined,()=>groundY,
    (x,s,y,r)=>walkerSupport(x,s,boxes,y,r),()=>boxes);
  walk.dismount({x:20,s:20,yaw:0},null,0);
  Object.assign(walk,{x,s,yaw});
  walk.gait.reset(walk);
  return walk;
}

for(const vault of [false,true]){
  test(vault?'vault a rotated bench from both sides, ends and corners':'land on a rotated seat from any side, including with the back turned',()=>{
    for(let i=0;i<8;i++)for(const gap of [.245,.65,1.3,2.1]){
      const a=i*Math.PI/4;
      const nx=Math.abs(Math.cos(a))<1e-8?0:Math.cos(a);
      const ns=Math.abs(Math.sin(a))<1e-8?0:Math.sin(a);
      const x=Math.sign(nx)*seat.halfWidth+nx*gap,s=Math.sign(ns)*seat.halfDepth+ns*gap;
      const dirX=nx*seat.cos-ns*seat.sin,dirS=nx*seat.sin+ns*seat.cos;
      const toward=Math.atan2(dirX,-dirS);
      const walk=player(x*seat.cos-s*seat.sin,x*seat.sin+s*seat.cos,toward+(vault ? .30 : Math.PI));
      walk.velocity=vault?3.25:0;
      assert.ok(walk.leap(vault?1:0,vault));
      let aboveSeat=false;
      for(let f=0;f<90 && walk.jump.airborne;f++){
        walk.move(0,0,dt);
        assert.ok(!walkerHits(walk.x,walk.s,[seat],.24,walk.jump.y));
        aboveSeat ||= walkerSupport(walk.x,walk.s,[seat],walk.jump.y,.02)===seat.walkTop;
      }
      assert.ok(aboveSeat,`miss at angle ${i} gap ${gap}`);
      assert.equal(walk.jump.airborne,false);
      if(vault){
        assert.ok(walk.x*dirX+walk.s*dirS<0);
        assert.equal(walk.jump.y,0);
      }else{
        for(let f=0;f<24;f++)walk.move(0,0,dt);
        assert.equal(walk.jump.y,seat.walkTop);
        assert.equal(walkerSupport(walk.x,walk.s,[seat],walk.jump.y,.01),seat.walkTop);
      }
    }
  });
}

test('a wall between the player and a seat prevents assistance; a distant jump stays vertical',()=>{
  const seat={...boxObstacle(0,0,1.6,.46),walkTop:.51};
  for(const [s,boxes] of [[-1.6,[seat,boxObstacle(0,-.8,2,.15)]],[-4,[seat]]]){
    const walk=player(0,s,0,boxes);
    assert.ok(walk.leap());
    for(let i=0;i<48;i++)walk.move(0,0,dt);
    assert.equal(walk.s,s);assert.equal(walk.jump.y,0);
  }
});

function landOn(boxes,target,side=1,gap=.9){
  const along=side*(target.halfDepth+gap);
  const walk=player(target.x-along*target.sin,target.distance+along*target.cos,0,boxes);
  assert.ok(walk.leap());
  for(let i=0;i<80;i++)walk.move(0,0,dt);
  assert.equal(walk.jump.airborne,false);
  assert.equal(walk.jump.y,target.walkTop??target.top);
}

test('compound furniture accepts a landing next to its higher back or tabletop',()=>{
  for(const [key,i,side] of [['picnicTable',0,1],['marketBench',0,-1],['marketChair',0,-1],
    ['lounger',0,-1],['towerChair',0,-1],['glass-bus-shelter',0,-1]]){
    const parts=propWalkParts(key,10,40,.06,.47);
    // At the bus stop the armrest divides the seat into two places.
    const seat=parts[i];
    if(key==='glass-bus-shelter'){
      const walk=player(seat.x+.64*seat.cos+.9*seat.sin,seat.distance+.64*seat.sin-.9*seat.cos,0,parts);
      walk.leap();
      for(let f=0;f<80;f++)walk.move(0,0,dt);
      assert.equal(walk.jump.y,seat.walkTop);
    }else landOn(parts,seat,side);
  }
});

test('the farm bales and wheel steps supply landing heights from their scene layout',()=>{
  const farm=[];
  addFarm(8,()=>{},[],farm,187);
  const bale=farm.findLast(o=>Math.abs(o.halfWidth-.595)<.001 && o.top<.6);
  landOn(farm,bale);
  const wheel=[];
  addWheelFootprints((x,z,w,d,a,walkTop,parts)=>wheel.push(...(parts??[boxObstacle(x,-z,w,d,a,walkTop)])));
  const deck=wheel.find(o=>Math.abs(o.walkTop-.85)<1e-6 && o.halfWidth>2);
  const walk=player(deck.x,deck.distance,0,wheel,.15);
  const front=wheel.find(o=>Math.abs(o.walkTop-.275)<1e-6);
  walk.x=front.x+.55*front.sin;walk.s=front.distance-.55*front.cos;
  walk.yaw=Math.atan2(walk.x-deck.x,deck.distance-walk.s);
  for(let f=0;f<90;f++)walk.move(1,0,dt);
  assert.equal(walk.jump.y,deck.walkTop);
});
