import { ROAD, belowBridge, roadCenter, shallowWaterLimit } from './coastline.js';

export const FRONT_AXLE = 1.13;
export const REAR_AXLE = -1.018;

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

export const POST_HEIGHT=.76;
export function roadsidePost(x,distance,ground=0,width=.132,depth=.136) {
  return {...boxObstacle(x,distance,width,depth),top:ground+POST_HEIGHT,kind:'roadside-post'};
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

export function boxObstacle(x,distance,width,depth,yaw = 0,walkTop) {
  return {x,distance,walkTop,halfWidth:width*.5,halfDepth:depth*.5,cos:Math.cos(yaw),sin:Math.sin(yaw)};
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

// At head height an overhanging sign meets the seated rider, behind the front tyre.
const seatedRider=[[-.23,.23,-.52,.04]];
const fallbackBars=[[-.37,.37,-.08,.22]];
const fallbackFullParts=[...lowerBikeParts,...fallbackBars];
const fallbackBands={fullParts:fallbackFullParts,lowParts:lowerBikeParts,bodyParts:lowerBikeParts,
  upperParts:fallbackBars,mirrorParts:fallbackBars};

export function carHitsBike(x,s,bikeCos,bikeSin,car,profile) {
  const dx=x-car.x, ds=s-car.distance;
  const across=dx*car.cos+ds*car.sin, along=ds*car.cos-dx*car.sin;
  const reach=profile?.reach??1.7;
  if(Math.abs(across)>car.halfWidth+reach || Math.abs(along)>car.halfDepth+reach)return false;
  const cos=bikeCos*car.cos+bikeSin*car.sin, sin=bikeSin*car.cos-bikeCos*car.sin;
  for (const part of car.sections) {
    const parts=profile?.[part.band] ?? fallbackBands[part.band];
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
  if(gapX*gapX + gapS*gapS >= radiusSquared)return false;
  if(!obstacle.sections)return true;
  return obstacle.sections.some(part=>{
    const xGap=Math.max(0,Math.abs(across-part.x)-part.w);
    const sGap=Math.max(0,Math.abs(along-part.s)-part.d);
    return xGap*xGap+sGap*sGap<radiusSquared;
  });
}

// Static boxes may already carry an absolute top for the motorcycle. An
// overhang or a car's broad bounding box does not describe a walking surface.
export function walkingTop(obstacle) {
  if(obstacle.mobile || obstacle.overhead || obstacle.sections || obstacle.halfWidth===undefined)return undefined;
  return obstacle.walkTop ?? obstacle.top;
}

export function walkerHits(x,s,obstacles,radius=.24,feetY=-Infinity,except) {
  const hits=o=>o.radius!==undefined
    ? (x-o.x)**2+(s-o.distance)**2<(radius+o.radius)**2
    : diskHitsBox(x,s,radius*radius,o);
  return obstacles.some(o=>{
    if(o===except)return false;
    if(!o.pieces){
      if(o.overhead && (o.kind!=='bridge-span' || !belowBridge(s,feetY)))return false;
      if(Number.isFinite(feetY) && (feetY+1.75<=o.bottom || feetY>=o.top))return false;
      return !(walkingTop(o)<=feetY+1e-5) && hits(o);
    }
    if(Math.abs(x-o.x)>=o.reach+radius || Math.abs(s-o.distance)>=o.reach+radius)return false;
    const base=feetY===-Infinity ? (o.ground??feetY) : feetY;
    return o.pieces.some(p=>base<p.top && (base===-Infinity || base+1.75>p.bottom) && hits(p));
  });
}

// Only finite walking surfaces can support a pedestrian. Boxes without a
// measured top keep blocking the full height of the character.
export function walkerSupport(x,s,obstacles,feetY,radius=.24) {
  let floor=-Infinity;
  for(const o of obstacles){
    const top=walkingTop(o);
    if(top>floor && top<=feetY+1e-5 && diskHitsBox(x,s,radius*radius,o))floor=top;
  }
  return floor;
}

function diskHitsBikeParts(across,along,radius,parts) {
  for (const [left,right,rear,front] of parts) {
    const gapX=Math.max(0,left-across,across-right);
    const gapS=Math.max(0,rear-along,along-front);
    if (gapX*gapX+gapS*gapS<radius*radius) return true;
  }
  return false;
}

export function walkerHitsBike(x,s,park,profile,radius=.20) {
  const dx=x-park.x, ds=s-park.s;
  if(park.footprint){
    if(Math.max(Math.abs(dx),Math.abs(ds))>park.footprint.reach+radius)return false;
    return park.footprint.outlines.some(poly=>{
      let inside=true;
      for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const a=poly[j],b=poly[i],ex=b.x-a.x,es=b.s-a.s,px=dx-a.x,ps=ds-a.s;
        if(ex*ps-es*px<0)inside=false;
        const t=Math.max(0,Math.min(1,(px*ex+ps*es)/(ex*ex+es*es || 1)));
        if((px-ex*t)**2+(ps-es*t)**2<radius*radius)return true;
      }
      return inside && poly.length>=3;
    });
  }
  const cos=Math.cos(park.yaw), sin=Math.sin(park.yaw);
  return diskHitsBikeParts(dx*cos+ds*sin,ds*cos-dx*sin,radius,profile?.fullParts??fallbackFullParts);
}

function overlapsBike(x,distance,cos,sin,obstacle,profile,baseY) {
  const reach=profile?.reach ?? 1.7;
  const full=profile?.fullParts ?? fallbackFullParts;
  if(obstacle.pieces){
    if(Math.abs(x-obstacle.x)>reach+obstacle.reach || Math.abs(distance-obstacle.distance)>reach+obstacle.reach)return false;
    baseY??=obstacle.ground;
    return obstacle.pieces.find(p=>(baseY===undefined || (baseY<p.top && baseY+1.75>p.bottom)) &&
      overlapsBike(x,distance,cos,sin,p,profile,baseY));
  }
  if (obstacle.sections) {
    return carHitsBike(x,distance,cos,sin,obstacle,profile);
  }
  const dx=obstacle.x-x, ds=obstacle.distance-distance;
  if (obstacle.radius!==undefined) {
    const radius=obstacle.radius;
    if (Math.abs(dx)>reach+radius || Math.abs(ds)>reach+radius) return false;
    const across=dx*cos+ds*sin, along=ds*cos-dx*sin;
    if(obstacle.bottom!==undefined && baseY!==undefined && profile?.heightBands)
      return profile.heightBands.some(({bottom,top,parts})=>baseY+bottom<obstacle.top && baseY+top>obstacle.bottom &&
        diskHitsBikeParts(across,along,radius,parts));
    return diskHitsBikeParts(across,along,radius,full);
  }
  const oc=obstacle.cos??1, os=obstacle.sin??0;
  const across=dx*oc+ds*os, along=ds*oc-dx*os;
  if (Math.abs(across)>obstacle.halfWidth+reach || Math.abs(along)>obstacle.halfDepth+reach) return false;
  if(obstacle.bottom!==undefined && !obstacle.overhead && baseY!==undefined && profile?.heightBands){
    const c=cos*oc+sin*os,n=sin*oc-cos*os;
    return profile.heightBands.some(({bottom,top,parts})=>baseY+bottom<obstacle.top && baseY+top>obstacle.bottom &&
      boxHitsParts(across,along,c,n,obstacle.halfWidth,obstacle.halfDepth,parts)) ||
      (baseY+1.75>obstacle.bottom && baseY+.72<obstacle.top &&
        boxHitsParts(across,along,c,n,obstacle.halfWidth,obstacle.halfDepth,seatedRider));
  }
  if(obstacle.kind==='roadside-post' && profile?.postBands && baseY!==undefined){
    return profile.postBands.some(({bottom,parts})=>baseY+bottom<obstacle.top &&
      boxHitsParts(across,along,cos*oc+sin*os,sin*oc-cos*os,obstacle.halfWidth,obstacle.halfDepth,parts));
  }
  if(obstacle.kind==='sign-panel' && baseY<obstacle.bottom){
    if(boxHitsParts(across,along,cos*oc+sin*os,sin*oc-cos*os,obstacle.halfWidth,obstacle.halfDepth,seatedRider))return true;
    if(baseY+1.15<obstacle.bottom)return false;
    return boxHitsParts(across,along,cos*oc+sin*os,sin*oc-cos*os,obstacle.halfWidth,obstacle.halfDepth,profile?.upperParts??fallbackBars);
  }
  let parts=full;
  if (obstacle.kind==='roadside-post' || obstacle.kind==='low-wall') parts=profile?.lowParts??lowerBikeParts;
  if (obstacle.kind==='fixture') parts=profile?.bodyParts??lowerBikeParts;
  return boxHitsParts(across,along,cos*oc+sin*os,sin*oc-cos*os,obstacle.halfWidth,obstacle.halfDepth,parts);
}

export function bikeContact(x,distance,yaw,obstacles,profile,baseY) {
  const cos=Math.cos(yaw), sin=Math.sin(yaw);
  for (const obstacle of obstacles) {
    if (baseY>=obstacle.top || baseY+1.75<=obstacle.bottom) continue;
    if (obstacle.kind==='bridge-span' && !belowBridge(distance,baseY)) continue;
    if (obstacle.overhead && (baseY===undefined || baseY+1.65<=obstacle.bottom)) continue;
    const hit=overlapsBike(x,distance,cos,sin,obstacle,profile,baseY);
    if(hit)return hit===true?obstacle:hit;
  }
  return false;
}

export function bikeHits(x,distance,yaw,obstacles,profile,baseY) {
  return Boolean(bikeContact(x,distance,yaw,obstacles,profile,baseY));
}

// The same footprint catches a descending bike before it can sink inside a prop.
export function landingHeight(x,s,yaw,profile,obstacles,fromY,floor) {
  const cos=Math.cos(yaw), sin=Math.sin(yaw);
  for (const o of obstacles) {
    if (o.top>floor && o.top<=fromY && overlapsBike(x,s,cos,sin,o,profile,o.top-.015)) floor=o.top;
  }
  return floor;
}

// One steering rack on every surface. Curvature falls with speed, while reverse
// uses the same wheel angle and traces the arc in the opposite direction.
export function steeringAfterTravel(yaw,steer,signedTravel,speed) {
  const curvature=Math.min(.40,1/(1.4+.80*speed+.030*speed*speed));
  return yaw-steer*signedTravel*curvature;
}

// Keep the inland boundary beyond the last dune and every drivable side route.
const inlandLimit=145;
const inlandRunout=33, shoreRunout=1;
export const ridingMargin=(s,lateral)=>lateral>=0 ? inlandLimit-lateral : lateral-shallowWaterLimit(s);

export function edgeSpeedLimit(s,lateral,yaw,direction,turnSpeed=0) {
  // Available stopping distance along the rider's heading, including coastline bends.
  if(Math.abs(lateral)<=ROAD)return Infinity;
  const ds=direction*Math.cos(yaw);
  const next=lateral-direction*Math.sin(yaw)+roadCenter(s)-roadCenter(s+ds);
  const margin=ridingMargin(s,lateral);
  const closing=margin-ridingMargin(s+ds,next);
  if(closing<=.0001)return Infinity;
  // Leave room past the soft stop to land or finish braking after a sharp turn.
  const remaining=margin-(lateral<0?shoreRunout:inlandRunout);
  const limit=Math.sqrt(2*8*Math.max(0,remaining)/closing);
  if(limit>=turnSpeed)return limit;
  // A deliberate turn can use the runout at walking pace. Keep a little room
  // at the physical edge so the tyres do not repeatedly bump the boundary.
  const available=Math.sqrt(2*8*Math.max(0,margin-.15)/closing);
  return Math.min(turnSpeed,available);
}

export function moveBike(distance, lateral, advance, shift, yaw, isBlocked) {
  // The smallest colliding props are narrower than a frame of travel at top speed.
  const steps = Math.max(1, Math.ceil(Math.hypot(advance,shift)/.20));
  const forwardStep = advance/steps;
  const sideStep = shift/steps;
  // Solids can resolve along an axis. At the world boundary both components stop together.
  let obstacle, frontObstacle, sideObstacle;
  let hitEdge=false;
  const tryMove = (s,offset) => {
    if(ridingMargin(s,offset)<0)return false;
    obstacle = isBlocked(roadCenter(s)+offset,s,yaw);
    if (obstacle) return false;
    distance = s;
    lateral = offset;
    return true;
  };
  let hitFront = false, hitSide = false;

  for (let i=0; i<steps; i++) {
    const nextDistance = distance+forwardStep;
    const nextLateral = lateral+sideStep;
    if(ridingMargin(nextDistance,nextLateral)<0){
      // Find the last playable point on this short step without moving sideways.
      let lo=0, hi=1;
      for(let j=0;j<12;j++){
        const t=(lo+hi)/2;
        if(ridingMargin(distance+t*forwardStep,lateral+t*sideStep)>=0)lo=t;
        else hi=t;
      }
      if(tryMove(distance+lo*forwardStep,lateral+lo*sideStep))hitEdge=true;
      else {
        if(forwardStep){hitFront=true;frontObstacle=obstacle;}
        if(sideStep){hitSide=true;sideObstacle=obstacle;}
      }
      break;
    }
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
  return {distance,lateral,hitEdge,hitFront,hitSide,frontObstacle,sideObstacle};
}
