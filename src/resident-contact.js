import {walkerHitsBike} from './collision.js';
import {residentPose} from './town/resident-routes.js';

const radius=.235;
const turnTowards=(from,to,amount)=>from+Math.max(-amount,Math.min(amount,Math.atan2(Math.sin(to-from),Math.cos(to-from))));

// Simulation coordinates are metres along the coast, independent of the visible chunks.
export class ResidentContacts {
  people=new Set();
  targets=new Set();
  pose={};

  add(route,ground,canStep,x=0,s=0){
    const p={route,ground,canStep,kind:'resident'};
    this.people.add(p);
    this.place(p,x,s);
    return p;
  }
  place(p,x,s){
    p.originX=x;p.originS=s;p.delay=0;p.reaction=null;p.stride=0;p.brace=0;
    const pose=residentPose(p.route,0,this.pose);
    p.x=x+pose.x;p.s=s-pose.z;p.yaw=pose.yaw;p.walkWeight=Number(pose.walking);
  }
  atBike(x,s,yaw,profile,y){
    const park={x,s,yaw},reach=(profile?.reach??1.7)+radius;
    for(const p of this.people){
      if(Math.abs(x-p.x)>reach || Math.abs(s-p.s)>reach || y>=p.ground(p.x,p.s)+1.72)continue;
      if(walkerHitsBike(p.x,p.s,park,profile,radius))return p;
    }
  }
  atFoot(x,s,except,reach=radius+.21){
    for(const p of this.people){
      if(p!==except && (p.x-x)**2+(p.s-s)**2<reach*reach)return p;
    }
  }

  // Test the whole escape step before committing to a direction at a kerb, wall or companion.
  bump(p,bike,dx,ds,speed,blocked){
    if(p.melee || p.reaction?.hold>0)return false;
    const travel=Math.hypot(dx,ds);
    if(travel<.00001)return false;
    const fx=dx/travel,fs=ds/travel;
    const across=(p.x-bike.x)*fs-(p.s-bike.s)*fx;
    const side=Math.abs(across)>.035?Math.sign(across):(p.route.face%2?1:-1);
    const directness=Math.max(0,1-Math.max(0,Math.abs(across)-.14)/.34);
    const intensity=Math.min(1,speed/16)*(.40+.60*directness);
    const length=.50+.17*directness+intensity*.78;
    const count=Math.ceil(length/.10);
    let best=0,tx=p.x,ts=p.s;
    for(const angle of [1.01,-1.01,1.52,-1.52,.38,-.38,0]){
      const ax=fx*Math.cos(angle)+side*fs*Math.sin(angle);
      const as=fs*Math.cos(angle)-side*fx*Math.sin(angle);
      let clear=0;
      for(let i=1;i<=count;i++){
        const d=length*i/count,x=p.x+ax*d,s=p.s+as*d;
        if(!p.canStep(x,s) || blocked(x,s) || this.atFoot(x,s,p,radius*2))break;
        clear=d;
      }
      if(clear>best+.025){best=clear;tx=p.x+ax*clear;ts=p.s+as*clear;}
      if(best>=length-.001)break;
    }
    const last=p.reaction;
    p.reaction={homeX:last?.homeX??p.x,homeS:last?.homeS??p.s,homeYaw:last?.homeYaw??p.yaw,
      tx,ts,directness,hold:.48+intensity*.33,pace:1.65+intensity*3.5,
      strength:.18+intensity*.74};
    return true;
  }

  step(dt,time,bike,foot,blocked){
    for(const p of this.people){
      if(p.melee){p.delay+=dt;continue;}
      const pose=residentPose(p.route,Math.max(0,time-p.delay),this.pose);
      const r=p.reaction;
      let tx=p.originX+pose.x,ts=p.originS-pose.z,yaw=pose.yaw;
      if(r){
        p.delay+=dt;
        r.hold-=dt;
        const outward=r.hold>0;
        tx=outward?r.tx:r.homeX;ts=outward?r.ts:r.homeS;
        const pace=outward?r.pace:1.25;
        const gap=Math.hypot(tx-p.x,ts-p.s);
        yaw=gap>.045?Math.atan2(tx-p.x,p.s-ts):outward?p.yaw:r.homeYaw;
        if(gap>pace*dt){tx=p.x+(tx-p.x)*pace*dt/gap;ts=p.s+(ts-p.s)*pace*dt/gap;}
        const strength=outward?Math.min(1,r.hold*3.5)*r.strength:0;
        p.brace+=(strength-p.brace)*(1-Math.exp(-dt*(outward?18:8)));
      }
      const dx=tx-p.x,ds=ts-p.s,length=Math.hypot(dx,ds);
      const near=Math.abs(bike.x-tx)<2.7 && Math.abs(bike.s-ts)<2.7;
      const occupied=(near && bike.y<p.ground(tx,ts)+1.72 && walkerHitsBike(tx,ts,bike,bike.profile,radius)) ||
        (foot && (foot.x-tx)**2+(foot.s-ts)**2<(radius+.21)**2);
      let walking=false;
      if(occupied || (r && length>0 && (!p.canStep(tx,ts)||blocked(tx,ts)||this.atFoot(tx,ts,p,radius*2)))){
        if(!r)p.delay+=dt;
      }else{
        p.x=tx;p.s=ts;p.stride+=length;
        walking=r?length>.001:pose.walking;
        p.yaw=r?turnTowards(p.yaw,yaw,dt*11):yaw;
      }
      p.walkWeight+=(Number(walking)-p.walkWeight)*(1-Math.exp(-dt*16));
      if(r && r.hold<=0 && Math.hypot(p.x-r.homeX,p.s-r.homeS)<.005 &&
        Math.cos(p.yaw-r.homeYaw)>.999 && p.brace<.006){p.reaction=null;p.brace=0;}
    }
  }
}
