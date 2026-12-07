import { walkerHitsBike } from './collision.js';
import { belowBridge } from './coastline.js';
import { makeFootsteps, WALK_SPEED, JOG_SPEED } from './footsteps.js';
import { obstacleJump } from './obstacle-jump.js';
import { routeToLounger } from './lounger-approach.js';

// Coordinates use the same absolute distance along the coast as parked props.
const range = (a,b) => Math.hypot(a.x-b.x,a.s-b.s);
const nearSeat = 1.65;
const nearBike = 2.1;
export const MAX_DISMOUNT_SPEED = 1.5;

export function withinArea(x,s,area) {
  return x>=area.left && x<=area.right && s>=area.front && s<=area.back;
}

export function isAtWalkStop(park,site) {
  return !!site && (site.parking ? withinArea(park.x,park.s,site.parking) : range(park,site.entry)<=13);
}

export function canSitAt(x,s,seat) {
  return !!seat && Math.hypot(x-seat.x,s-seat.s)<=(seat.radius??nearSeat) &&
    (!seat.room || withinArea(x,s,seat.room));
}

export function beachBench(path,palms) {
  for (const side of [1,-1]) {
    const x=path.x+.87*path.dx+side*1.85*path.nx;
    const s=path.s+.87*path.ds+side*1.85*path.ns;
    if (palms.every(([px,ps])=>Math.hypot(px-x,ps-s)>1.8)) return {x,s};
  }
  return null;
}

export const LANDING_TIME=.16;
// Search outwards from the actual resting point before using the parking side.
export function nearestClear(x,s,accept,maxRadius=5){
  if(accept(x,s))return {x,s};
  for(let r=.32;r<=maxRadius;r+=.32){
    const steps=Math.ceil(2*Math.PI*r/.38);
    for(let i=0;i<steps;i++){
      const a=i/steps*Math.PI*2,px=x+Math.cos(a)*r,ps=s+Math.sin(a)*r;
      if(accept(px,ps))return {x:px,s:ps};
    }
  }
  return null;
}
const gravity=13;
export function makeShoreWalk(blocked,bike,ground=()=>0,support=()=>-Infinity,jumpBoxes=()=>[],headroom=()=>true) {
  const jump={airborne:false,height:0,y:0,takeoffY:0,vy:0,vx:0,vs:0,lead:0,landing:0,longStride:0};
  const walk={mode:'bike',x:0,s:0,yaw:0,site:null,park:null,lounger:null,velocity:0,turnRate:0,gait:makeFootsteps(),jump};
  let onProp=false;
  let assist=null;
  function footGround(x,s){
    return Math.max(ground(x,s,jump.y),support(x,s,jump.y,.04));
  }
  function onOtherBridgeLevel(park,feetY){
    return Number.isFinite(feetY) && park.y!==undefined && belowBridge(park.s,feetY)!==belowBridge(park.s,park.y);
  }
  function free(x,s,park=walk.park,feetY=-Infinity) {
    return !blocked(x,s,feetY) && (onOtherBridgeLevel(park,feetY) || !walkerHitsBike(x,s,park,bike?.profile));
  }
  function dismountSpot(park,site) {
    const c=Math.cos(park.yaw),n=Math.sin(park.yaw);
    const door=site?.door;
    const towardsDoor=door && (door.x-park.x)*c+(door.s-park.s)*n>0;
    for(const side of (towardsDoor ? [1,-1] : [-1,1]))for(const along of [0,-.85,.85]) {
      const x=park.x+side*1.05*c-along*n,s=park.s+side*1.05*n+along*c;
      if(!free(x,s,park,park.y))continue;
      // Check the step as well as the landing spot so a thin fence cannot separate rider and bike.
      const steps=Math.ceil(Math.hypot(x-park.x,s-park.s)/.16);
      let clear=true;
      for(let i=1;i<steps && clear;i++)clear=!blocked(park.x+(x-park.x)*i/steps,park.s+(s-park.s)*i/steps,park.y);
      if(clear)return {x,s};
    }
    return null;
  }
  function dismount(park,site,speed) {
    if(walk.mode!=='bike' || Math.abs(speed)>MAX_DISMOUNT_SPEED)return false;
    const spot=dismountSpot(park,site);
    if(!spot)return false;
    startWalking(spot,park,site,park.yaw,ground(spot.x,spot.s,park.y));
    return true;
  }
  function startWalking(spot,park,site,yaw,y){
    Object.assign(walk,spot,{yaw,park:{...park},site,mode:'foot',velocity:0,turnRate:0});
    Object.assign(jump,{airborne:false,height:0,landing:0,vy:0,vx:0,vs:0,y});
    walk.lounger=null;assist=null;onProp=support(spot.x,spot.s,y,.04)>ground(spot.x,spot.s,y);
    walk.gait.reset(walk);
  }
  function recoverySpot(park,x,s,referenceY,maxRadius=5){
    function floor(px,ps){
      let base=ground(px,ps,referenceY);
      if(base>referenceY+.12)base=ground(px,ps,-Number.MAX_VALUE);
      return Math.max(base,support(px,ps,referenceY+.12,.025));
    }
    const footprint=[[.33,0],[-.33,0],[0,.33],[0,-.33]];
    const startY=floor(x,s);
    const canStart=free(x,s,park,startY) && headroom(x,s,startY) &&
      footprint.every(([dx,ds])=>Math.abs(floor(x+dx,s+ds)-startY)<=.28);
    const spot=nearestClear(x,s,(px,ps)=>{
      const y=floor(px,ps);
      if(!Number.isFinite(y) || y>referenceY+.22 || !free(px,ps,park,y) || !headroom(px,ps,y))return false;
      // The crouch and planted boot need a patch of floor, not the top edge of a fence.
      for(const [dx,ds] of footprint){
        const fx=px+dx,fs=ps+ds,h=floor(fx,fs);
        if(Math.abs(h-y)>.28 || !free(fx,fs,park,h) || !headroom(fx,fs,h))return false;
      }
      if(canStart){
        const steps=Math.ceil(Math.hypot(px-x,ps-s)/.16);
        for(let i=1;i<steps;i++){
          const fx=x+(px-x)*i/steps,fs=s+(ps-s)*i/steps,h=floor(fx,fs);
          if(!free(fx,fs,park,h) || !headroom(fx,fs,h))return false;
        }
      }
      return true;
    },maxRadius);
    return spot && {...spot,y:floor(spot.x,spot.s)};
  }
  function recover(park,x,s,referenceY,impact){
    const spot=recoverySpot(park,x,s,referenceY) ?? recoverySpot(park,park.x,park.s,park.y??referenceY,8) ??
      (impact && recoverySpot(park,impact.x,impact.s,impact.y,8));
    if(!spot)return false;
    const yaw=Math.atan2(spot.x-park.x,park.s-spot.s);
    startWalking({x:spot.x,s:spot.s},park,null,yaw,spot.y);
    return true;
  }
  function leap(forward=0,running=false) {
    if(walk.mode!=='foot' || walk.lounger || jump.airborne || jump.landing>0)return false;
    const speed=Math.abs(walk.velocity)>.15 ? walk.velocity : forward*.9;
    jump.airborne=true;
    jump.height=0;
    jump.takeoffY=jump.y;
    jump.longStride=Math.min(1,Math.max(0,speed/JOG_SPEED));
    jump.vy=4.1;
    const launchSpeed=speed*1.14+1.8*jump.longStride;
    jump.vx=-Math.sin(walk.yaw)*launchSpeed;
    jump.vs=Math.cos(walk.yaw)*launchSpeed;
    assist=obstacleJump(walk,forward,running && forward>0,jumpBoxes(walk.s),
      (x,s,y)=>free(x,s,walk.park,y),gravity);
    if(assist){
      jump.vy=assist.vy;jump.vx=assist.vx;jump.vs=assist.vs;
    }
    jump.lead=walk.gait.feet[0].lift>=walk.gait.feet[1].lift?0:1;
    return true;
  }
  function move(forward,turn,dt,jog=false) {
    if(walk.mode!=='foot' || dt<=0)return;
    const pace=jog && forward>0 ? JOG_SPEED : WALK_SPEED;
    const wantedSpeed=forward*(forward>0?pace:1.12);
    const response=forward===0?15:(pace>WALK_SPEED || walk.velocity>1.8)?4.2:8;
    if(!jump.airborne)walk.velocity+=(wantedSpeed-walk.velocity)*(1-Math.exp(-response*dt));
    const turnSpeed=jump.airborne ? .85 : 2.12;
    walk.turnRate+=(-turn*turnSpeed-walk.turnRate)*(1-Math.exp(-10*dt));
    if(!forward && Math.abs(walk.velocity)<.025)walk.velocity=0;
    if(!turn && Math.abs(walk.turnRate)<.02)walk.turnRate=0;
    walk.yaw+=walk.turnRate*dt;
    if(assist && assist.face!==null && !turn){
      const angle=assist.face-walk.yaw;
      walk.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-10*dt));
    }
    const step=walk.velocity*dt;
    const x=walk.x,s=walk.s;
    let airTime=dt;
    if(assist && !assist.vault){
      const remaining=Math.hypot(assist.x-x,assist.s-s);
      airTime=Math.min(dt,remaining/Math.hypot(assist.vx,assist.vs));
    }
    const nx=x+(jump.airborne?jump.vx*airTime:-step*Math.sin(walk.yaw));
    const ns=s+(jump.airborne?jump.vs*airTime:step*Math.cos(walk.yaw));
    const verticalStep=jump.vy*dt-.5*gravity*dt*dt;
    const clearance=jump.y+(jump.airborne ? Math.max(0,verticalStep) : .14);
    let risingBesideTarget=false;
    if(free(nx,ns,walk.park,clearance)){walk.x=nx;walk.s=ns;}
    else if(assist && jump.vy>0 && clearance<assist.top && free(nx,ns,walk.park,assist.top+.001)){
      risingBesideTarget=true;
    }else{
      assist=null;
      if(free(nx,s,walk.park,clearance))walk.x=nx;
      else if(free(x,ns,walk.park,clearance))walk.s=ns;
      else if(step && !jump.airborne && walk.site?.seat?.waypoints && !free(x,s,walk.park,clearance)){
        // A prop may already overlap the walker (for example after a landing).
        // Only recover from inside; ordinary contact from outside stays solid.
        const spot=nearestClear(x,s,(px,ps)=>clearOnSand(px,ps) && headroom(px,ps,ground(px,ps,jump.y)),1.28);
        if(spot){walk.x=spot.x;walk.s=spot.s;walk.gait.reset(walk);}
      }
    }
    const terrain=ground(walk.x,walk.s,jump.y);
    const propTop=support(walk.x,walk.s,clearance);
    const floor=Math.max(terrain,propTop);
    jump.landing=Math.max(0,jump.landing-dt);
    if(!jump.airborne && onProp && floor<jump.y-.04){
      jump.airborne=true;
      jump.takeoffY=jump.y;
      jump.vy=0;
      jump.vx=(walk.x-x)/dt;
      jump.vs=(walk.s-s)/dt;
      jump.longStride=0;
    }
    if(jump.airborne){
      if(!risingBesideTarget){
        if(walk.x!==nx)jump.vx=0;
        if(walk.s!==ns)jump.vs=0;
      }
      jump.y+=jump.vy*dt-.5*gravity*dt*dt;
      jump.vy-=gravity*dt;
      // Extend the legs towards the landing surface, including when stepping off a seat.
      const descent=Math.min(1,Math.max(0,-jump.vy/2));
      const poseFloor=jump.takeoffY+Math.max(0,floor-jump.takeoffY)*descent;
      jump.height=Math.max(0,jump.y-poseFloor);
      if(jump.y<=floor){
        jump.airborne=false;
        jump.landing=LANDING_TIME;
        walk.velocity=-jump.vx*Math.sin(walk.yaw)+jump.vs*Math.cos(walk.yaw);
        if(jump.longStride>0 || assist?.vault)walk.velocity=Math.min(JOG_SPEED,walk.velocity);
        if(assist && !assist.vault)walk.velocity=0;
        assist=null;
      }
    }
    if(!jump.airborne){
      jump.height=0;
      jump.y=floor;
      onProp=propTop>terrain;
    }
    walk.gait.update(walk,(walk.x-x)/dt,(walk.s-s)/dt,dt);
  }
  function action() {
    if(walk.lounger)return null;
    if(walk.mode==='seated') return 'stand';
    if(walk.mode!=='foot' || jump.airborne) return null;
    const seat=walk.site?.seat;
    if(canSitAt(walk.x,walk.s,seat)){
      const byBike=seat.waypoints && range(walk,walk.park)<=nearBike &&
        !onOtherBridgeLevel(walk.park,jump.y) && range(walk,walk.park)<range(walk,seat);
      if(!byBike)return 'sit';
    }
    if(range(walk,walk.park)>nearBike || onOtherBridgeLevel(walk.park,jump.y))return null;
    if(walk.park.fallen){
      for(let f=.2;f<1;f+=.2)if(blocked(walk.x+(walk.park.x-walk.x)*f,walk.s+(walk.park.s-walk.s)*f,jump.y))return null;
    }
    return 'mount';
  }
  function interact() {
    const next=action();
    const seat=walk.site?.seat;
    if(seat?.entry && seat.waypoints && (next==='sit' || next==='stand')){
      if(next==='stand'){
        const exit=clearOnSand(seat.entry.x,seat.entry.s)?seat.entry:
          nearestClear(seat.entry.x,seat.entry.s,clearOnSand,.95);
        if(!exit)return null;
        walk.lounger={phase:'rise',progress:1,entry:{...exit,y:ground(exit.x,exit.s,jump.y)}};
      }else{
        const path=routeToLounger(walk,seat,clearOnSand);
        if(!path)return null;
        walk.lounger={phase:'approach',path,progress:0};
      }
      walk.velocity=walk.turnRate=0;
      return walk.lounger.phase;
    }
    if(next==='sit'){
      walk.beforeSeat={x:walk.x,s:walk.s,yaw:walk.yaw};
      const {x,s,yaw}=walk.site.seat;
      Object.assign(walk,{x,s,yaw,mode:'seated',velocity:0,turnRate:0});
    } else if(next==='stand'){
      Object.assign(walk,walk.beforeSeat,{mode:'foot'});
      walk.gait.reset(walk);
    } else if(next==='mount')reset();
    return next;
  }
  function clearOnSand(x,s){return free(x,s,walk.park,ground(x,s,jump.y)+.02);}
  function stepLounger(dt){
    const motion=walk.lounger,seat=walk.site.seat;
    if(motion.phase==='approach'){
      const next=motion.path[0],dx=next?next.x-walk.x:0,ds=next?next.s-walk.s:0;
      const remaining=Math.hypot(dx,ds);
      const targetYaw=remaining>.015?Math.atan2(-dx,ds):seat.yaw;
      const delta=Math.atan2(Math.sin(targetYaw-walk.yaw),Math.cos(targetYaw-walk.yaw));
      const turn=Math.sign(delta)*Math.min(Math.abs(delta),3.7*dt);
      walk.yaw+=turn;walk.turnRate=turn/dt;
      const travel=Math.min(remaining,1.48*dt*Math.max(0,Math.cos(delta)));
      const vx=remaining?dx/remaining*travel/dt:0,vs=remaining?ds/remaining*travel/dt:0;
      if(!clearOnSand(walk.x+vx*dt,walk.s+vs*dt)){
        walk.lounger=null;walk.velocity=walk.turnRate=0;walk.gait.reset(walk);return 'blocked';
      }
      walk.x+=vx*dt;walk.s+=vs*dt;walk.velocity=travel/dt;
      jump.y=ground(walk.x,walk.s,jump.y);
      walk.gait.update(walk,vx,vs,dt);
      if(next && remaining-travel<.001)motion.path.shift();
      if(!next && Math.abs(delta)<.005){
        walk.mode='seated';walk.yaw=seat.yaw;walk.velocity=walk.turnRate=0;
        motion.phase='lower';return 'lower';
      }
      return;
    }
    const down=motion.phase==='lower';
    motion.progress=Math.max(0,Math.min(1,motion.progress+(down?1:-1)*dt/1.12));
    const t=motion.progress*motion.progress*(3-2*motion.progress);
    const entry=motion.entry??seat.entry;
    walk.x=entry.x+(seat.x-entry.x)*t;
    walk.s=entry.s+(seat.s-entry.s)*t;
    jump.y=entry.y+(seat.y-entry.y)*t;
    if(down && t===1){walk.lounger=null;return 'seated';}
    if(!down && t===0){
      walk.lounger=null;walk.mode='foot';onProp=false;
      walk.gait.reset(walk);return 'foot';
    }
  }
  function reset(){
    walk.mode='bike';walk.park=walk.site=walk.lounger=null;walk.velocity=walk.turnRate=0;
    jump.airborne=false;jump.height=jump.landing=0;
    assist=null;
  }
  return Object.assign(walk,{startWalking,dismountSpot,dismount,recoverySpot,recover,move,leap,action,interact,stepLounger,reset,footGround});
}
