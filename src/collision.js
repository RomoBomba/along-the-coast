import { roadCenter } from './coastline.js';

export const FRONT_AXLE = 1.13;
export const REAR_AXLE = -1.018;

const bikeDisks = [
  [REAR_AXLE, .454],
  [.06, .66],
  [FRONT_AXLE, .454],
];

// Footprint below the tops of the roadside posts, in bike-local metres.
// Each row gives [left, right, rear, front]. The exhaust is on the rider's right.
const lowerBikeParts = [
  [-.13, .13, FRONT_AXLE - .41, FRONT_AXLE + .41], // front tyre and axle
  [-.15, .15, REAR_AXLE - .41, REAR_AXLE + .41], // rear tyre and fender
  [-.17, .17, -.99, .84], // frame and fork
  [-.27, .27, -.46, .46], // engine
  [-.38, .38, -.12, .23], // boots and footrests
  [-.31, .31, -.99, -.93], // rear indicators
  [.24, .382, -1.28, -.16], // exhaust pipes
];

export function roadsidePost(x,distance) {
  return {x,distance,halfWidth:.066,halfDepth:.068,kind:'roadside-post'};
}

function postHitsBike(dx,ds,cos,sin,post,parts) {
  // The post stays aligned with the world axes. Project both footprints onto
  // those axes and the rotated bike axes so angled corner passes stay clear.
  const across = dx*cos + ds*sin;
  const along = ds*cos - dx*sin;
  const absCos = Math.abs(cos), absSin = Math.abs(sin);
  const postAcross = post.halfWidth*absCos + post.halfDepth*absSin;
  const postAlong = post.halfWidth*absSin + post.halfDepth*absCos;
  for (const [left,right,rear,front] of parts) {
    if (across+postAcross <= left || across-postAcross >= right ||
        along+postAlong <= rear || along-postAlong >= front) continue;
    const midX = (left+right)*.5, midS = (rear+front)*.5;
    const halfX = (right-left)*.5, halfS = (front-rear)*.5;
    if (Math.abs(dx-(midX*cos-midS*sin)) < post.halfWidth + halfX*absCos + halfS*absSin &&
        Math.abs(ds-(midX*sin+midS*cos)) < post.halfDepth + halfX*absSin + halfS*absCos) return true;
  }
  return false;
}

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

export function bikeHits(x, distance, yaw, obstacles, profile) {
  const side = -Math.sin(yaw);
  const forward = Math.cos(yaw);
  for (const obstacle of obstacles) {
    if (obstacle.kind === 'roadside-post') {
      const dx = obstacle.x-x, ds = obstacle.distance-distance;
      if (Math.abs(dx)<1.7 && Math.abs(ds)<1.7 && postHitsBike(dx,ds,forward,-side,obstacle,profile?.lowParts ?? lowerBikeParts)) return true;
      continue;
    }
    for (const [along,radius] of (profile?.disks ?? bikeDisks)) {
      const px = x + side*along;
      const ps = distance + forward*along;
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
