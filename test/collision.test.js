import assert from 'node:assert/strict';
import test from 'node:test';
import { bikeHits, boxObstacle, edgeSpeedLimit, moveBike, roadsidePost, parkedCarObstacle, steeringAfterTravel } from '../src/collision.js';

import { roadCenter, shallowWaterLimit } from '../src/coastline.js';

test('the turning radius grows with speed and scales with steering input',()=>{
  const curvature=speed=>-steeringAfterTravel(0,1,speed/60,speed)/(speed/60);
  assert.ok(curvature(2)>curvature(12) && curvature(12)>curvature(30));
  for(const speed of [2,12,30]){
    const yaw=steeringAfterTravel(0,1,speed/60,speed);
    assert.ok(yaw<0);
    assert.equal(steeringAfterTravel(0,.5,speed/60,speed),yaw/2);
  }
});

const facingForward = 0;
const blockAt = (...obstacles) => (x,distance,yaw) => bikeHits(x,distance,yaw,obstacles);

test('a diagonal approach to either map edge stops along its heading and can reverse out', () => {
  const open=()=>false;
  for(const [start,side] of [[-14,-1],[137,1]]){
    for(const along of [-1,1]){
      const s=12, ds=along*16, dx=side*19;
      const stop=moveBike(s,start,ds,dx,0,open);
      assert.ok(stop.hitEdge && !stop.hitFront && !stop.hitSide);
      assert.ok(Math.abs((stop.distance-s)/ds-(stop.lateral-start)/dx)<.00001);
      const hold=moveBike(stop.distance,stop.lateral,ds,dx,0,open);
      assert.ok(Math.hypot(hold.distance-stop.distance,hold.lateral-stop.lateral)<.0001);
      const leave=moveBike(hold.distance,hold.lateral,-ds*.1,-dx*.1,0,open);
      assert.ok(!leave.hitEdge && Math.abs(leave.lateral-hold.lateral+dx*.1)<.0001);
    }
  }
});

test('sand and water slow an outward approach while leaving a return or a straight road ride free',()=>{
  const s=400, shore=shallowWaterLimit(s);
  assert.ok(edgeSpeedLimit(s,100,-Math.PI/2,1)<edgeSpeedLimit(s,80,-Math.PI/2,1));
  assert.equal(edgeSpeedLimit(s,113,-Math.PI/2,1),0);
  assert.equal(edgeSpeedLimit(s,113,-Math.PI/2,-1),Infinity);
  assert.ok(edgeSpeedLimit(s,shore+4,Math.PI/2,1)<edgeSpeedLimit(s,shore+8,Math.PI/2,1));
  assert.equal(edgeSpeedLimit(s,shore+2,Math.PI/2,-1),Infinity);
  assert.equal(edgeSpeedLimit(s,1,-Math.PI/4,1),Infinity);
});

test('a forward turn can use the stopping reserve at walking pace on either edge',()=>{
  const s=502, shore=shallowWaterLimit(s), turnSpeed=2.5;
  for(const [lateral,yaw] of [[112,-Math.PI/2],[shore+.8,Math.PI/2]]){
    assert.equal(edgeSpeedLimit(s,lateral,yaw,1),0);
    assert.equal(edgeSpeedLimit(s,lateral,yaw,1,turnSpeed),turnSpeed);
    assert.equal(edgeSpeedLimit(s,lateral,yaw+Math.PI,1,turnSpeed),Infinity);
  }
  for(const [lateral,yaw] of [[145,-Math.PI/2],[shore,Math.PI/2]]){
    assert.equal(edgeSpeedLimit(s,lateral,yaw,1,turnSpeed),0);
  }
});

test('a pier still stops the bike before the water limit', () => {
  const s=35;
  const pier=boxObstacle(roadCenter(s)+shallowWaterLimit(s)+1,s,5,1.85);
  const blocked=blockAt(pier);
  const stop=moveBike(s-6,shallowWaterLimit(s-6)+3,12,-3,0,blocked);
  assert.ok(stop.hitFront && stop.distance<s && !stop.hitEdge);
  assert.ok(!blocked(roadCenter(stop.distance)+stop.lateral,stop.distance,0));
  const retreat=moveBike(stop.distance,stop.lateral,-2,1,0,blocked);
  assert.ok(!retreat.hitFront && retreat.distance<stop.distance-1.9);
});

test('ride past either side of a roadside post with a visible gap, also in reverse', () => {
  for (const [s,verge] of [[97,-4.60],[433,4.64]]) {
    const post = roadsidePost(roadCenter(s)+verge,s);
    const blocked = blockAt(post);
    for (const side of [-1,1]) {
      const lateral = verge + side*.50;
      for (const direction of [-1,1]) {
        const start = s-2*direction;
        const result = moveBike(start,lateral,4*direction,0,0,blocked);
        assert.equal(result.hitFront,false);
        assert(Math.abs(result.distance-(s+2*direction))<1e-8);
      }
    }
  }
});

test('an angled bike clears a post beside the rear tyre but makes contact on the exhaust side', () => {
  for (const yaw of [-.34,0,.34]) {
    const position = (across,along) => roadsidePost(across*Math.cos(yaw)-along*Math.sin(yaw),
      across*Math.sin(yaw)+along*Math.cos(yaw));
    assert.equal(bikeHits(0,0,yaw,[position(-.34,-1.17)]),false);
    assert.equal(bikeHits(0,0,yaw,[position(.34,-1.17)]),true);
    assert.equal(bikeHits(0,0,yaw,[position(.36,.10)]),true);
  }
});

test('a direct hit on a post stops the front tyre and the rider can back out and pass it', () => {
  const s = 433, verge = 4.64;
  const blocked = blockAt(roadsidePost(roadCenter(s)+verge,s));
  const impact = moveBike(s-4,verge,7,0,0,blocked);
  assert(impact.hitFront && impact.distance<s-1.5);
  const retreat = moveBike(impact.distance,impact.lateral,-1.8,-.36,-.15,blocked);
  assert(!retreat.hitFront && !retreat.hitSide);
  const bypass = moveBike(retreat.distance,retreat.lateral,5,-1.35,.26,blocked);
  assert(!bypass.hitFront && !bypass.hitSide && bypass.distance>s+1);
});

test('a fast bike stops before the trunk even when its destination is clear', () => {
  const tree = { x: roadCenter(4), distance:4, radius:.24 };
  const blocked = blockAt(tree);
  const motion = moveBike(0,0,10,0,facingForward,blocked);

  assert.equal(motion.hitFront,true);
  assert(motion.distance>1 && motion.distance<4);
  assert.equal(blocked(roadCenter(motion.distance),motion.distance,facingForward),false);
});

test('a wall blocks forward travel and leaves room to steer around it', () => {
  const hotel = boxObstacle(0,11,2.8,10);
  const blocked = blockAt(hotel);
  const stop = moveBike(0,0,15,0,facingForward,blocked);
  assert(stop.hitFront);
  assert(stop.distance<4.5);

  const turn = moveBike(stop.distance,stop.lateral,0,2.6,facingForward,blocked);
  assert(turn.lateral>2);
  const ride = moveBike(turn.distance,turn.lateral,16,0,facingForward,blocked);
  assert.equal(ride.hitFront,false);
  assert(ride.distance>16);
});

test('the bike follows a wall when held against it from the side', () => {
  const curb = boxObstacle(1.9,10,1,20);
  const motion = moveBike(3,0,8,2.2,facingForward,blockAt(curb));
  assert.equal(motion.hitSide,true);
  assert.equal(motion.hitFront,false);
  assert(motion.distance>10.9 && motion.lateral<1);
});

test('the bike can back up while turning away from an obstacle', () => {
  const wall = boxObstacle(0,10,2,8);
  const blocked = blockAt(wall);
  const stop = moveBike(0,0,12,0,facingForward,blocked);
  const retreat = moveBike(stop.distance,stop.lateral,-1.7,1.9,facingForward,blocked);

  assert(retreat.distance<stop.distance-1.5);
  assert(retreat.lateral>1.6);
  const cleared = moveBike(retreat.distance,retreat.lateral,9,0,facingForward,blocked);
  assert.equal(cleared.hitFront,false);
});

test('a shallow approach cannot cut across the corner of a solid wall', () => {
  const porch = boxObstacle(10,22,2.95,4.0);
  const blocked = blockAt(porch);
  const start = 17.9;
  const lateral = 8.75-roadCenter(start);
  const impact = moveBike(start,lateral,5,.38,-.11,blocked);

  assert(impact.hitFront);
  assert(impact.distance<19);
  assert(!blocked(roadCenter(impact.distance)+impact.lateral,impact.distance,-.11));
  const retreat = moveBike(impact.distance,impact.lateral,-1.42,-.22,-.11,blocked);
  assert(retreat.distance<impact.distance-1.35);
});

test('a wheel clears a post or pillar alongside its tread, even at a driveway angle', () => {
  const profile={reach:1.55,fullParts:[[-.08,.08,.7,1.52],[-.46,.46,-.5,.48]],
    lowParts:[[-.08,.08,.7,1.52],[-.24,.24,-.5,.48]]};
  for (const yaw of [-1.20,0,1.20]) {
    for (const side of [-1,1]) {
      function shapes(across,along) {
        const x=across*Math.cos(yaw)-along*Math.sin(yaw);
        const s=across*Math.sin(yaw)+along*Math.cos(yaw);
        return [{x,distance:s,radius:.10},boxObstacle(x,s,.20,.20,yaw+.32)];
      }
      for (const clear of shapes(side*.24,1.1)) assert.equal(bikeHits(0,0,yaw,[clear],profile),false);
      for (const contact of shapes(side*.15,1.1)) assert.equal(bikeHits(0,0,yaw,[contact],profile),true);
      const [,rail]=shapes(side*.43,0);
      assert.equal(bikeHits(0,0,yaw,[rail],profile),true);
      assert.equal(bikeHits(0,0,yaw,[{...rail,kind:'low-wall'}],profile),false);
    }
  }
});

test('a wheel can pass the bumper corner while a direct bumper or mirror hit remains solid', () => {
  // Two height bands distinguish the narrow tyre from the wide bars.
  const profile={bodyParts:[[-.07,.07,.48,1.08],[-.20,.20,-.85,.34]],
    upperParts:[[-.42,.42,-.04,.18]],mirrorParts:[[-.42,.42,-.04,.18]]};
  for (const [model,length] of [['parkedSedan',5.14],['parkedWagon',5.10]]) {
    for (const yaw of [0,.27,Math.PI-.11]) {
      const car=parkedCarObstacle(7,15,2.1,length,yaw,model);
      const hits=(x,s)=>bikeHits(7+x*Math.cos(yaw)-s*Math.sin(yaw),
        15+x*Math.sin(yaw)+s*Math.cos(yaw),yaw,[car],profile);
      for (const side of [-1,1]) {
        assert.equal(hits(side*1.11,-length/2-.47),false);
        assert.equal(hits(side*.36,-length/2-.47),true);
        assert.equal(hits(side*1.39,-1.05),false);
        assert.equal(hits(side*1.39,.60),true);
        assert.equal(hits(side*1.49,.60),false);
      }
    }
  }
});

test('holding opposite steering at a stop cannot snap the chassis on the first reverse frame', () => {
  for (const dt of [1/144,1/60,1/30,.045]) {
    let yaw=-.40;
    for(let frame=0;frame<120;frame++) yaw=steeringAfterTravel(yaw,1,0,0);
    assert.equal(yaw,-.40);
    const firstTravel=.04*dt;
    const next=steeringAfterTravel(yaw,1,-firstTravel,.04);
    assert.ok(next>yaw && next-yaw<=.64*firstTravel+1e-12);
  }
});

test('a rider already angled toward a post can tighten the turn to either side after backing straight', () => {
  const roadYaw=.024,dt=1/60;
  for (const steer of [-1,1]) {
    const approach=-roadYaw-steer*.45;
    let yaw=approach;
    for(let i=0;i<120;i++) yaw=steeringAfterTravel(yaw,0,-1.6*dt,1.6);
    assert.equal(yaw,approach);
    for(let i=0;i<60;i++) yaw=steeringAfterTravel(yaw,steer,1.6*dt,1.6);
    assert.ok((approach-yaw)*steer>.55);
    for(let i=0;i<60;i++) yaw=steeringAfterTravel(yaw,steer,-1.6*dt,1.6);
    assert.ok(Math.abs(yaw-approach)<1e-9);
  }
});

test('neutral bars keep the chosen heading in either gear at any speed', () => {
  for(const yaw of [-2.8,-.42,.11,1.4,3.05]){
    for(const speed of [2,15,34]){
      for(const direction of [-1,1]){
        assert.equal(steeringAfterTravel(yaw,0,direction*speed/60,speed),yaw);
      }
    }
  }
});

test('a reflector post blocks the tyre but clears the handlebars and an airborne bike',()=>{
  const post=roadsidePost(4,100,1.2,.139,.15);
  const tyre=[[-.09,.09,-.4,.4]], bars=[[-.52,.52,-.1,.1]];
  const profile={fullParts:[...tyre,...bars],lowParts:tyre,postBands:[{bottom:0,parts:tyre}]};
  assert.ok(bikeHits(4,100,0,[post],profile,1.2));
  assert.equal(bikeHits(4.18,100,0,[post],profile,1.2),false);
  assert.equal(bikeHits(4,100,0,[post],profile,post.top+.01),false);
});
