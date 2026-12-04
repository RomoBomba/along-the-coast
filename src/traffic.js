import { randomFor, roadCenter, roadHeading, belowBridge } from './coastline.js';
import { carHitsBike, parkedCarObstacle, walkerHits } from './collision.js';
import { carPaint, carSize } from './parking.js';

const laneCenter = 1.92;
const behind = 200, ahead = 370;
const regular=[44,56], brisk=[60,72];
// Each pair adds one car per direction. The first is easy to catch on cruise.
const trafficSlots = [
  {offset:[28,41], pace:[40,44]}, {offset:[68,92], pace:brisk},
  {offset:[-119,-74], pace:regular}, {offset:[172,198], pace:regular},
  {offset:[135,163], pace:brisk}, {offset:[286,326], pace:regular},
];
export const trafficCapacity=trafficSlots.length;

function sample([low,high],random) {
  return low+(high-low)*random();
}

function place(car,s) {
  car.s = s;
  car.yaw = (car.direction < 0 ? Math.PI : 0) - roadHeading(s);
  car.body.x = roadCenter(s) + car.lane;
  car.body.distance = s;
  car.body.cos = Math.cos(car.yaw);
  car.body.sin = Math.sin(car.yaw);
}

export function makeTraffic() {
  const cars = [];
  let random = randomFor(0);

  function reset(s,seed) {
    cars.length = 0;
    random = randomFor(seed);
    for (let pair=0; pair<trafficCapacity; pair+=2) {
      const wagonDirection=random()<.5 ? 1 : -1;
      for (const direction of [1,-1]) {
        const slot=trafficSlots[pair+(direction<0 ? 1 : 0)];
        const model=direction===wagonDirection ? 'parkedWagon' : 'parkedSedan';
        const [width,,length]=carSize[model];
        const pace=sample(slot.pace,random)/3.6;
        const car={direction,lane:laneCenter*direction,model,paint:carPaint[Math.floor(random()*carPaint.length)],
          paceRange:slot.pace,pace,speed:pace,body:parkedCarObstacle(0,0,width,length,0,model)};
        place(car,s+sample(slot.offset,random));
        cars.push(car);
      }
    }
  }

  function carAtBike(x,s,yaw,profile,y) {
    if(belowBridge(s,y))return;
    const cos=Math.cos(yaw), sin=Math.sin(yaw);
    return cars.find(car => carHitsBike(x,s,cos,sin,car.body,profile));
  }

  function step(dt,rider,walker,stopLine,spawnBlocked) {
    if (dt<=0) return;
    const bikeX=roadCenter(rider.s)+rider.lateral;
    const cos=Math.cos(rider.yaw), sin=Math.sin(rider.yaw);
    const relativeYaw=rider.yaw+roadHeading(rider.s);
    const bikeAcross=.49+1.35*Math.abs(Math.sin(relativeYaw));
    const riderOnRoad=!belowBridge(rider.s,rider.y);
    const walkerOnRoad=walker && !belowBridge(walker.s,walker.jump?.y);
    const center=walker?.s ?? rider.s;
    let impact;
    for (const car of cars) {
      const dir=car.direction, offset=car.s-center;
      if (offset < -behind || offset > ahead) {
        const spawn=center+(offset < -behind ? ahead-1 : 1-behind);
        if (spawnBlocked?.(roadCenter(spawn)+car.lane,spawn))continue;
        if (!cars.some(other => other!==car && other.direction===dir && Math.abs(other.s-spawn)<65)) {
          place(car,spawn);
          car.pace=sample(car.paceRange,random)/3.6;
          car.speed=car.pace;
        }
        continue;
      }

      let target=car.pace, clearance=Infinity;
      function follow(gap,leaderSpeed) {
        const room=Math.max(0,gap);
        clearance=Math.min(clearance,room);
        target=Math.min(target,Math.sqrt(leaderSpeed*leaderSpeed+8*Math.max(0,room-car.speed*.72)));
      }
      for (const other of cars) {
        const gap=(other.s-car.s)*dir;
        if (other!==car && dir===other.direction && gap>0) follow(gap-7.5,other.speed);
      }
      const bikeAhead=(rider.s-car.s)*dir;
      if (riderOnRoad && bikeAhead>0 && Math.abs(rider.lateral-car.lane)<1+bikeAcross) {
        follow(bikeAhead-5,Math.max(0,dir*rider.speed*Math.cos(relativeYaw)));
      }
      if (walkerOnRoad && Math.abs(walker.x-roadCenter(walker.s)-car.lane)<1.32) {
        const gap=(walker.s-car.s)*dir;
        if (gap>0) follow(gap-3.5,0);
      }
      if (stopLine) {
        const gap=stopLine(car);
        if (Number.isFinite(gap)) follow(gap,0);
      }
      car.speed += Math.max(-5.5*dt,Math.min(2.1*dt,target-car.speed));
      const travel=Math.min(clearance,car.speed*dt);
      if (travel<car.speed*dt) car.speed=travel/dt;

      // Protect a turned bike or a pedestrian already alongside the moving car.
      const nearBike=riderOnRoad && Math.abs(rider.s-car.s)<6;
      const nearFoot=walkerOnRoad && Math.abs(walker.s-car.s)<4;
      const steps=nearBike || nearFoot ? Math.max(1,Math.ceil(travel/.17)) : 1;
      for (let i=0; i<steps && travel>0; i++) {
        const previous=car.s;
        place(car,previous+dir*travel/steps);
        const hitBike=nearBike && carHitsBike(bikeX,rider.s,cos,sin,car.body,rider.profile);
        if (hitBike || (nearFoot && walkerHits(walker.x,walker.s,[car.body]))) {
          if(hitBike && !walker)impact={body:{...car.body},speed:car.speed};
          place(car,previous);
          car.speed=0;
          break;
        }
      }
    }
    return impact;
  }
  return {cars,reset,step,carAtBike,blocksFoot:(x,s,y)=>!belowBridge(s,y) && cars.some(car=>Math.abs(car.s-s)<4 && walkerHits(x,s,[car.body]))};
}
