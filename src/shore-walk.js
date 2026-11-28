// Coordinates use the same absolute distance along the coast as parked props.
const range = (a,b) => Math.hypot(a.x-b.x,a.s-b.s);
const nearSeat = 1.65;
const nearBike = 2.1;

export function beachBench(path,palms) {
  for (const side of [1,-1]) {
    const x=path.x+.87*path.dx+side*1.85*path.nx;
    const s=path.s+.87*path.ds+side*1.85*path.ns;
    if (palms.every(([px,ps])=>Math.hypot(px-x,ps-s)>1.8)) return {x,s};
  }
  return null;
}

export function makeShoreWalk(blocked) {
  const walk={mode:'bike',x:0,s:0,yaw:0,site:null,park:null,stride:0,motion:0};
  function free(x,s) {
    const p=walk.park;
    if (Math.hypot(x-p.x,s-p.s)>38 || blocked(x,s)) return false;
    const dx=x-p.x,ds=s-p.s,c=Math.cos(p.yaw),n=Math.sin(p.yaw);
    return Math.abs(dx*c+ds*n)>.57 || Math.abs(ds*c-dx*n)>1.75;
  }
  function dismount(park,site,speed) {
    if(walk.mode!=='bike' || Math.abs(speed)>1.5 || !site || range(park,site.entry)>13)return false;
    walk.park={...park}; walk.site=site;
    for(const side of [-1,1])for(const along of [0,-.85,.85]) {
      const c=Math.cos(park.yaw),n=Math.sin(park.yaw);
      const x=park.x+side*1.05*c-along*n,s=park.s+side*1.05*n+along*c;
      if(!free(x,s)) continue;
      Object.assign(walk,{x,s,yaw:Math.atan2(x-site.bench.x,site.bench.s-s),mode:'foot',stride:0,motion:0});
      return true;
    }
    walk.park=walk.site=null;
    return false;
  }
  function move(forward,turn,dt) {
    if(walk.mode!=='foot')return;
    walk.yaw-=turn*2.15*dt;
    const step=forward*dt*(forward>0?2.12:1.45);
    const x=walk.x,s=walk.s,nx=x-step*Math.sin(walk.yaw),ns=s+step*Math.cos(walk.yaw);
    if(free(nx,ns)){walk.x=nx;walk.s=ns;}
    else if(free(nx,s))walk.x=nx;
    else if(free(x,ns))walk.s=ns;
    const travel=Math.hypot(walk.x-x,walk.s-s);
    walk.stride+=Math.sign(forward)*travel*4.7;
    walk.motion+=(Math.min(1,travel/Math.max(.001,dt)/1.3)-walk.motion)*(1-Math.exp(-13*dt));
  }
  function action() {
    if(walk.mode==='bench') return 'stand';
    if(walk.mode!=='foot') return null;
    if(range(walk,walk.site.bench)<=nearSeat) return 'sit';
    return range(walk,walk.park)<=nearBike?'mount':null;
  }
  function interact() {
    const next=action();
    if(next==='sit'){
      walk.beforeSeat={x:walk.x,s:walk.s,yaw:walk.yaw};
      Object.assign(walk,walk.site.bench,{yaw:Math.PI/2,mode:'bench',motion:0});
    } else if(next==='stand'){
      Object.assign(walk,walk.beforeSeat,{mode:'foot'});
    } else if(next==='mount')reset();
    return next;
  }
  function reset(){walk.mode='bike';walk.park=walk.site=null;walk.motion=0;}
  return Object.assign(walk,{dismount,move,action,interact,reset});
}
