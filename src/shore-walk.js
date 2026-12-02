import { walkerHitsBike } from './collision.js';
import { makeFootsteps, WALK_SPEED, JOG_SPEED } from './footsteps.js';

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
  return !!seat && Math.hypot(x-seat.x,s-seat.s)<=nearSeat &&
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

export function makeShoreWalk(blocked,bike) {
  const walk={mode:'bike',x:0,s:0,yaw:0,site:null,park:null,velocity:0,turnRate:0,gait:makeFootsteps()};
  function free(x,s,park=walk.park) {
    return !blocked(x,s) && !walkerHitsBike(x,s,park,bike?.profile);
  }
  function dismountSpot(park,site) {
    const c=Math.cos(park.yaw),n=Math.sin(park.yaw);
    const door=site?.door;
    const towardsDoor=door && (door.x-park.x)*c+(door.s-park.s)*n>0;
    for(const side of (towardsDoor ? [1,-1] : [-1,1]))for(const along of [0,-.85,.85]) {
      const x=park.x+side*1.05*c-along*n,s=park.s+side*1.05*n+along*c;
      if(!free(x,s,park))continue;
      // Check the step as well as the landing spot so a thin fence cannot separate rider and bike.
      const steps=Math.ceil(Math.hypot(x-park.x,s-park.s)/.16);
      let clear=true;
      for(let i=1;i<steps && clear;i++)clear=!blocked(park.x+(x-park.x)*i/steps,park.s+(s-park.s)*i/steps);
      if(clear)return {x,s};
    }
    return null;
  }
  function dismount(park,site,speed) {
    if(walk.mode!=='bike' || Math.abs(speed)>MAX_DISMOUNT_SPEED)return false;
    const spot=dismountSpot(park,site);
    if(!spot)return false;
    Object.assign(walk,spot,{yaw:park.yaw,park:{...park},site,mode:'foot',velocity:0,turnRate:0});
    walk.gait.reset(walk);
    return true;
  }
  function move(forward,turn,dt,jog=false) {
    if(walk.mode!=='foot' || dt<=0)return;
    const pace=jog && forward>0 ? JOG_SPEED : WALK_SPEED;
    const wantedSpeed=forward*(forward>0?pace:1.12);
    const response=forward===0?15:(pace>WALK_SPEED || walk.velocity>1.8)?4.2:8;
    walk.velocity+=(wantedSpeed-walk.velocity)*(1-Math.exp(-response*dt));
    walk.turnRate+=(-turn*2.12-walk.turnRate)*(1-Math.exp(-10*dt));
    if(!forward && Math.abs(walk.velocity)<.025)walk.velocity=0;
    if(!turn && Math.abs(walk.turnRate)<.02)walk.turnRate=0;
    walk.yaw+=walk.turnRate*dt;
    const step=walk.velocity*dt;
    const x=walk.x,s=walk.s,nx=x-step*Math.sin(walk.yaw),ns=s+step*Math.cos(walk.yaw);
    if(free(nx,ns)){walk.x=nx;walk.s=ns;}
    else if(free(nx,s))walk.x=nx;
    else if(free(x,ns))walk.s=ns;
    walk.gait.update(walk,(walk.x-x)/dt,(walk.s-s)/dt,dt);
  }
  function action() {
    if(walk.mode==='seated') return 'stand';
    if(walk.mode!=='foot') return null;
    if(canSitAt(walk.x,walk.s,walk.site?.seat))return 'sit';
    return range(walk,walk.park)<=nearBike?'mount':null;
  }
  function interact() {
    const next=action();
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
  function reset(){walk.mode='bike';walk.park=walk.site=null;walk.velocity=walk.turnRate=0;}
  return Object.assign(walk,{dismountSpot,dismount,move,action,interact,reset});
}
