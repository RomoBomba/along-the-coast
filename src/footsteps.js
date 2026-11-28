const mix=(a,b,t)=>a+(b-a)*t;
const sides=[1,-1];
const stance=.12;

// The support boot stays in world coordinates until its partner touches down.
// The next landing leads the body by half a step, including when turning in place.
export function makeFootsteps() {
  const goal={x:0,s:0,yaw:0};
  const feet=sides.map(()=>({x:0,s:0,yaw:0,lift:0,pitch:0}));
  const gait={feet,weight:0};
  let next=0,progress=1,duration=.4,pace=.4,resting=true,fromX=0,fromS=0,fromYaw=0;
  function landing(walk,index,vx,vs,lead) {
    const yaw=walk.yaw+walk.turnRate*lead;
    goal.x=walk.x+vx*lead+Math.cos(yaw)*sides[index]*stance;
    goal.s=walk.s+vs*lead+Math.sin(yaw)*sides[index]*stance;
    goal.yaw=yaw;
    return goal;
  }
  function reset(walk) {
    feet.forEach((foot,i)=>Object.assign(foot,landing(walk,i,0,0,0),{pitch:0,lift:0}));
    next=0;progress=1;resting=true;gait.weight=0;
  }
  function update(walk,vx,vs,dt) {
    const speed=Math.hypot(vx,vs),turn=Math.abs(walk.turnRate);
    if(progress===1){
      const active=speed>.07 || turn>.09;
      if(!active){
        next=feet.findIndex((foot,i)=>{
          const at=landing(walk,i,0,0,0);
          return Math.hypot(foot.x-at.x,foot.s-at.s)>.018 || Math.abs(foot.yaw-at.yaw)>.07;
        });
        if(next<0){next=0;resting=true;gait.weight*=Math.exp(-14*dt);return;}
      }
      const foot=feet[next];
      fromX=foot.x;fromS=foot.s;fromYaw=foot.yaw;
      const forwardSpeed=Math.max(0,walk.velocity);
      pace=active?.43-.058*Math.min(1,speed/1.8)-.045*Math.min(1,turn/2)-.009*forwardSpeed:.22;
      // From an even stance the first support foot starts under the hip.
      // Take a shorter opening step before settling into the full stride.
      duration=resting && active?pace*.62:pace;
      resting=false;
      progress=0;
    }
    progress=Math.min(1,progress+dt/duration);
    const foot=feet[next],at=landing(walk,next,vx,vs,(1-progress)*duration+.5*pace);
    const t=progress*progress*(3-2*progress);
    foot.x=mix(fromX,at.x,t);foot.s=mix(fromS,at.s,t);foot.yaw=mix(fromYaw,at.yaw,t);
    const arc=Math.sin(Math.PI*progress);
    const extent=Math.min(1,Math.hypot(at.x-fromX,at.s-fromS)/.68+Math.abs(at.yaw-fromYaw)*.55);
    foot.lift=arc*arc*(.022+.086*extent);
    foot.pitch=-Math.sin(progress*2*Math.PI)*extent*.28;
    gait.weight+=(-sides[next]*arc-gait.weight)*(1-Math.exp(-16*dt));
    if(progress===1){foot.lift=foot.pitch=0;next=1-next;}
  }
  return Object.assign(gait,{reset,update});
}
