import assert from 'node:assert/strict';
import test from 'node:test';
import { bikeHits, boxObstacle, moveBike, roadsidePost } from '../src/collision.js';
import { roadCenter } from '../src/coastline.js';

const facingForward = 0;
const blockAt = (...obstacles) => (x,distance,yaw) => bikeHits(x,distance,yaw,obstacles);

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

test('a shallow approach cannot cut across the corner of a raised entrance', () => {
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
