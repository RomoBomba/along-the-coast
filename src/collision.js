import { roadCenter } from './coastline.js';

// Axle positions and the wider rider/handlebar region, in meters.
const bikeDisks = [
  [-1.02, .43],
  [.06, .59],
  [1.13, .43],
];

function diskHitsBox(x, distance, radiusSquared, obstacle) {
  const dx = Math.max(obstacle.left-x, 0, x-obstacle.right);
  const ds = Math.max(obstacle.front-distance, 0, distance-obstacle.back);
  return dx*dx + ds*ds < radiusSquared;
}

export function bikeHits(x, distance, yaw, obstacles) {
  const side = -Math.sin(yaw);
  const forward = Math.cos(yaw);
  for (const [along,radius] of bikeDisks) {
    const px = x + side*along;
    const ps = distance + forward*along;
    for (const obstacle of obstacles) {
      if (obstacle.radius === undefined) {
        if (diskHitsBox(px,ps,radius*radius,obstacle)) return true;
      } else {
        const dx = px-obstacle.x;
        const ds = ps-obstacle.distance;
        const clearance = radius+obstacle.radius;
        if (dx*dx + ds*ds < clearance*clearance) return true;
      }
    }
  }
  return false;
}

export function moveBike(distance, lateral, advance, shift, yaw, isBlocked) {
  // The smallest colliding props are narrower than a frame of travel at top speed.
  const steps = Math.max(1, Math.ceil(Math.hypot(advance,shift)/.20));
  const forwardStep = advance/steps;
  const sideStep = shift/steps;
  const blocked = (s,x) => isBlocked(roadCenter(s)+x,s,yaw);
  let hitFront = false, hitSide = false;

  for (let i=0; i<steps; i++) {
    const nextDistance = distance+forwardStep;
    const nextLateral = lateral+sideStep;
    if (!blocked(nextDistance,nextLateral)) {
      distance = nextDistance;
      lateral = nextLateral;
      continue;
    }

    const sameWorldX = lateral+roadCenter(distance)-roadCenter(nextDistance);
    if (forwardStep && !blocked(nextDistance,lateral)) {
      distance = nextDistance;
      hitSide = true;
    } else if (forwardStep && !blocked(nextDistance,sameWorldX)) {
      distance = nextDistance;
      lateral = sameWorldX;
      hitSide = true;
    } else if (sideStep && !blocked(distance,nextLateral)) {
      lateral = nextLateral;
      hitFront ||= forwardStep !== 0;
    } else {
      hitFront ||= forwardStep !== 0;
      hitSide ||= sideStep !== 0;
      break;
    }
  }
  return {distance,lateral,hitFront,hitSide};
}
