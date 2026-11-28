import { roadCenter, shallowWaterLimit } from './coastline.js';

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

function boxHitsParts(dx,ds,cos,sin,width,depth,parts) {
  // Separating axes of the obstacle and of each bike slice, in obstacle space.
  const across = dx*cos + ds*sin;
  const along = ds*cos - dx*sin;
  const absCos = Math.abs(cos), absSin = Math.abs(sin);
  const boxAcross = width*absCos + depth*absSin;
  const boxAlong = width*absSin + depth*absCos;
  for (const [left,right,rear,front] of parts) {
    if (across+boxAcross <= left || across-boxAcross >= right ||
        along+boxAlong <= rear || along-boxAlong >= front) continue;
    const midX = (left+right)*.5, midS = (rear+front)*.5;
    const halfX = (right-left)*.5, halfS = (front-rear)*.5;
    if (Math.abs(dx-(midX*cos-midS*sin)) < width + halfX*absCos + halfS*absSin &&
        Math.abs(ds-(midX*sin+midS*cos)) < depth + halfX*absSin + halfS*absCos) return true;
  }
  return false;
}

export function boxObstacle(x,distance,width,depth,yaw = 0) {
  return {x,distance,halfWidth:width*.5,halfDepth:depth*.5,cos:Math.cos(yaw),sin:Math.sin(yaw)};
}

// Local dimensions in metres, fitted to the two parked models after scaling.
export function parkedCarObstacle(x,distance,width,length,yaw,model) {
  const shell=boxObstacle(x,distance,width,length,yaw);
  const end=length/2;
  function section(left,right,rear,front,band) {
    // Leave 1.5 cm at the sides for lean and rounded trim on sloping ground.
    return {x:(left+right)/2,s:(rear+front)/2,w:(right-left)/2-.015,d:(front-rear)/2,band};
  }
  const sections=[section(-.93,.93,-2.16,2.16,'bodyParts')];
  for (const side of [-1,1]) {
    for (const [near,far,half] of [[2.16,2.40,.87],[2.40,2.49,.76],[2.49,end-.015,.49]]) {
      sections.push(section(-half,half,side<0?-far:near,side<0?-near:far,'bodyParts'));
    }
    const mirror=side*.98;
    sections.push(section(mirror-.065,mirror+.065,.53,.81,'mirrorParts'));
  }
  sections.push(section(-.76,.76,model==='parkedWagon'?-2.35:-1.97,.74,'upperParts'));
  return {...shell,kind:'parked-car',sections};
}

const fallbackBars=[[-.37,.37,-.08,.22]];
export function carHitsBike(x,s,bikeCos,bikeSin,car,profile) {
  const dx=x-car.x, ds=s-car.distance;
  if (Math.abs(dx)>4.6 || Math.abs(ds)>4.6) return false;
  const across=dx*car.cos+ds*car.sin, along=ds*car.cos-dx*car.sin;
  const cos=bikeCos*car.cos+bikeSin*car.sin, sin=bikeSin*car.cos-bikeCos*car.sin;
  for (const part of car.sections) {
    const parts=profile?.[part.band] ?? (part.band==='bodyParts'?lowerBikeParts:fallbackBars);
    if (boxHitsParts(part.x-across,part.s-along,cos,sin,part.w,part.d,parts)) return true;
  }
  return false;
}

function diskHitsBox(x,distance,radiusSquared,obstacle) {
  const dx = x-obstacle.x;
  const ds = distance-obstacle.distance;
  const across = dx*(obstacle.cos??1)+ds*(obstacle.sin??0);
  const along = ds*(obstacle.cos??1)-dx*(obstacle.sin??0);
  const gapX = Math.max(0,Math.abs(across)-obstacle.halfWidth);
  const gapS = Math.max(0,Math.abs(along)-obstacle.halfDepth);
  return gapX*gapX + gapS*gapS < radiusSquared;
}

export function walkerHits(x,s,obstacles,radius=.24) {
  return obstacles.some(o=>o.radius!==undefined
    ? Math.hypot(x-o.x,s-o.distance)<radius+o.radius
    : diskHitsBox(x,s,radius*radius,o));
}

export function bikeHits(x, distance, yaw, obstacles, profile) {
  const side = -Math.sin(yaw);
  const forward = Math.cos(yaw);
  for (const obstacle of obstacles) {
    if (obstacle.kind==='fixture') {
      const dx=obstacle.x-x,ds=obstacle.distance-distance;
      const range=obstacle.halfWidth+obstacle.halfDepth+1.7;
      if(Math.abs(dx)>range || Math.abs(ds)>range)continue;
      const cos=forward*obstacle.cos-side*obstacle.sin,sin=-side*obstacle.cos-forward*obstacle.sin;
      if(boxHitsParts(dx*(obstacle.cos??1)+ds*(obstacle.sin??0),ds*(obstacle.cos??1)-dx*(obstacle.sin??0),
        cos,sin,obstacle.halfWidth,obstacle.halfDepth,profile?.bodyParts??lowerBikeParts))return true;
      continue;
    }
    if (obstacle.kind==='parked-car') {
      if (carHitsBike(x,distance,forward,-side,obstacle,profile)) return true;
      continue;
    }
    if (obstacle.kind === 'roadside-post') {
      const dx = obstacle.x-x, ds = obstacle.distance-distance;
      if (Math.abs(dx)<1.7 && Math.abs(ds)<1.7 && boxHitsParts(dx,ds,forward,-side,obstacle.halfWidth,obstacle.halfDepth,profile?.lowParts ?? lowerBikeParts)) return true;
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

// At walking pace the same handlebar angle traces an arc in either gear.
// As speed builds, ease back into the road-following steering used at cruise.
export function steeringAfterTravel(yaw,roadYaw,steer,signedTravel,speed,dt,response) {
  if (signedTravel===0) return yaw;
  const relative=yaw+roadYaw;
  const arc=-steer*signedTravel*.38;
  const slowChange=arc<0 ? Math.max(arc,Math.min(0,-1.22-relative))
    : Math.min(arc,Math.max(0,1.22-relative));
  const t=Math.max(0,Math.min(1,(speed-3)/4));
  const assist=t*t*(3-2*t);
  const turnLimit=.224+.25/(1+speed*.20);
  const roadChange=(-steer*turnLimit-relative)*(-Math.expm1(-response*dt));
  const change=slowChange+(roadChange-slowChange)*assist;
  const limit=.64*Math.abs(signedTravel);
  return yaw+Math.max(-limit,Math.min(limit,change));
}

export function moveBike(distance, lateral, advance, shift, yaw, isBlocked) {
  // The smallest colliding props are narrower than a frame of travel at top speed.
  const steps = Math.max(1, Math.ceil(Math.hypot(advance,shift)/.20));
  const forwardStep = advance/steps;
  const sideStep = shift/steps;
  // The water limit follows the beach. Clip only the seaward motion so that
  // either gear can follow the surf; test solid obstacles at the clipped point.
  let obstacle, frontObstacle, sideObstacle;
  const tryMove = (s,offset) => {
    const nextLateral = Math.max(offset,shallowWaterLimit(s));
    obstacle = isBlocked(roadCenter(s)+nextLateral,s,yaw);
    if (obstacle) return false;
    distance = s;
    lateral = nextLateral;
    return true;
  };
  let hitFront = false, hitSide = false;

  for (let i=0; i<steps; i++) {
    const nextDistance = distance+forwardStep;
    const nextLateral = lateral+sideStep;
    if (tryMove(nextDistance,nextLateral)) continue;

    const contact = obstacle;
    const sameWorldX = lateral+roadCenter(distance)-roadCenter(nextDistance);
    if (forwardStep && (tryMove(nextDistance,lateral) || tryMove(nextDistance,sameWorldX))) {
      hitSide = true;
      sideObstacle = contact;
    } else if (sideStep && tryMove(distance,nextLateral)) {
      if (forwardStep) { hitFront = true; frontObstacle = contact; }
    } else {
      if (forwardStep) { hitFront = true; frontObstacle = contact; }
      if (sideStep) { hitSide = true; sideObstacle = contact; }
      break;
    }
  }
  return {distance,lateral,hitFront,hitSide,frontObstacle,sideObstacle};
}
