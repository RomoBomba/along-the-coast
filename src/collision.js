import { roadCenter } from './coastline.js';

export const FRONT_AXLE = 1.13;
export const REAR_AXLE = -1.018;

const bikeDisks = [
  [REAR_AXLE, .454],
  [.06, .66],
  [FRONT_AXLE, .454],
];

export function boxObstacle(x,distance,width,depth,yaw = 0) {
  return {x,distance,halfWidth:width*.5,halfDepth:depth*.5,cos:Math.cos(yaw),sin:Math.sin(yaw)};
}

function diskHitsBox(x,distance,radiusSquared,obstacle) {
  const dx = x-obstacle.x;
  const ds = distance-obstacle.distance;
  const across = dx*obstacle.cos+ds*obstacle.sin;
  const along = ds*obstacle.cos-dx*obstacle.sin;
  const gapX = Math.max(0,Math.abs(across)-obstacle.halfWidth);
  const gapS = Math.max(0,Math.abs(along)-obstacle.halfDepth);
  return gapX*gapX + gapS*gapS < radiusSquared;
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
