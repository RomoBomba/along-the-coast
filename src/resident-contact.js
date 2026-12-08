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
    p.originX=x;p.originS=s;p.delay=0;p.reaction=null;p.fall=null;p.stride=0;p.brace=0;
    const pose=residentPose(p.route,0,this.pose);
    p.x=x+pose.x;p.s=s-pose.z;p.yaw=pose.yaw;p.walkWeight=Number(pose.walking);
  }
  atBike(x,s,yaw,profile,y){
    const park={x,s,yaw},reach=(profile?.reach??1.7)+radius;
    for(const p of this.people){
      const seated=p.route.seatHeight!==undefined && !p.reaction;
      const px=p.x+(seated?.24*Math.sin(p.yaw):0),ps=p.s-(seated?.24*Math.cos(p.yaw):0);
      if(p.fall || Math.abs(x-p.x)>reach+.30 || Math.abs(s-p.s)>reach+.30)continue;
      const floor=p.ground(p.x,p.s);
      if(y>=floor+(seated?1.32:1.72) || y+1.65<=floor)continue;
      if(walkerHitsBike(px,ps,park,profile,radius) || (seated && walkerHitsBike(p.x,p.s,park,profile,.29)))return p;
    }
  }
  atFoot(x,s,except,reach=radius+.21){
    for(const p of this.people){
      if(p!==except && (p.x-x)**2+(p.s-s)**2<reach*reach)return p;
    }
  }

  // Test the whole escape step before committing to a direction at a kerb, wall or companion.
  bump(p,bike,dx,ds,speed,blocked){
    if(p.melee || p.fall || p.reaction?.hold>0)return false;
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
        if(!p.canStep(x,s) || blocked(x,s,p.ground(x,s),p.route.chair) || this.atFoot(x,s,p,radius*2))break;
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

  knockDown(p,impact,blocked){
    if(p.fall)return;
    const {incoming,closing}=impact;
    const yaw=Math.atan2(incoming.x,-incoming.z),reach=Math.min(5.2,1.35+.10*closing);
    let best=0,dx=0,ds=0;
    for(const angle of [0,.38,-.38,.75,-.75]){
      const fx=Math.sin(yaw+angle),fs=Math.cos(yaw+angle);
      let clear=0;
      let floor=p.ground(p.x,p.s);
      for(let d=.10;d<=reach;d+=.10){
        const x=p.x+fx*d,s=p.s+fs*d;
        const nextFloor=p.ground(x,s);
        if(!Number.isFinite(nextFloor) || Math.abs(nextFloor-floor)>.30 ||
          (p.route.floorY!==undefined && !p.canStep(x,s)) || blocked(x,s,nextFloor,p.route.chair) || this.atFoot(x,s,p,radius*2))break;
        clear=d;floor=nextFloor;
      }
      if(clear>best){best=clear;dx=fx*clear;ds=fs*clear;}
      if(clear+.10>reach)break;
    }
    const home=p.reaction??{homeX:p.x,homeS:p.s,homeYaw:p.yaw};
    p.fall={age:0,x:p.x,s:p.s,dx,ds,turn:Math.atan2(-incoming.x,-incoming.z),
      flight:Math.min(.86,.43+.009*closing),height:Math.min(.93,.22+.019*closing),
      lift:0,riseAt:1.65,riseDuration:2.55,homeX:home.homeX,homeS:home.homeS,homeYaw:home.homeYaw};
    p.reaction=null;p.brace=0;p.walkWeight=0;
  }

  step(dt,time,bike,foot,blocked){
    for(const p of this.people){
      if(p.melee){p.delay+=dt;continue;}
      if(p.fall){
        const f=p.fall;f.age+=dt;p.delay+=dt;
        const t=Math.min(1,f.age/f.flight),slide=t*(2-t);
        p.x=f.x+f.dx*slide;p.s=f.s+f.ds*slide;f.lift=4*f.height*t*(1-t);
        p.yaw=turnTowards(p.yaw,f.turn,dt*6.5);
        if(f.age>=f.riseAt+f.riseDuration){
          p.reaction={homeX:f.homeX,homeS:f.homeS,homeYaw:f.homeYaw,hold:0,strength:0,pace:1.15,fromFall:true};
          p.fall=null;
        }
        continue;
      }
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
      const stayOnRoute=r && (!r.fromFall || p.route.floorY!==undefined);
      if(occupied || (r && length>0 && ((stayOnRoute && !p.canStep(tx,ts))||blocked(tx,ts,p.ground(tx,ts),p.route.chair)||this.atFoot(tx,ts,p,radius*2)))){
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
