import assert from 'node:assert/strict';
import test from 'node:test';
import { bikeHits, moveBike } from '../src/collision.js';
import { roadCenter } from '../src/coastline.js';

const facingForward = 0;
const blockAt = (...obstacles) => (x,distance,yaw) => bikeHits(x,distance,yaw,obstacles);

test('a fast bike stops before the trunk even when its destination is clear', () => {
  const tree = { x: roadCenter(4), distance:4, radius:.24 };
  const blocked = blockAt(tree);
  const motion = moveBike(0,0,10,0,facingForward,blocked);

  assert.equal(motion.hitFront,true);
  assert(motion.distance>1 && motion.distance<4);
  assert.equal(blocked(roadCenter(motion.distance),motion.distance,facingForward),false);
});

test('a wall blocks forward travel and leaves room to steer around it', () => {
  const hotel = {left:-1.4,right:1.4,front:6,back:16};
  const blocked = blockAt(hotel);
  const stop = moveBike(0,0,15,0,facingForward,blocked);
  assert(stop.hitFront);
  assert(stop.distance<4.5);

  const turn = moveBike(stop.distance,stop.lateral,0,2.6,facingForward,blocked);
  assert(turn.lateral>2);
  const ride = moveBike(turn.distance,turn.lateral,16,0,facingForward,blocked);
  assert.equal(ride.hitFront,false);
  assert(ride.distance>hotel.back);
});

test('the bike follows a wall when held against it from the side', () => {
  const curb = {left:1.4,right:2.4,front:0,back:20};
  const motion = moveBike(3,0,8,2.2,facingForward,blockAt(curb));
  assert.equal(motion.hitSide,true);
  assert.equal(motion.hitFront,false);
  assert(motion.distance>10.9 && motion.lateral<1);
});

test('the bike can back up while turning away from an obstacle', () => {
  const wall = {left:-1,right:1,front:6,back:14};
  const blocked = blockAt(wall);
  const stop = moveBike(0,0,12,0,facingForward,blocked);
  const retreat = moveBike(stop.distance,stop.lateral,-1.7,1.9,facingForward,blocked);

  assert(retreat.distance<stop.distance-1.5);
  assert(retreat.lateral>1.6);
  const cleared = moveBike(retreat.distance,retreat.lateral,9,0,facingForward,blocked);
  assert.equal(cleared.hitFront,false);
});
