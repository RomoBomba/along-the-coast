const mix=(a,b,t)=>a+(b-a)*t;
const sides=[1,-1];
const stance=.12;
export const WALK_SPEED=1.78;
export const JOG_SPEED=3.25;

// The support boot stays planted through stance, then rolls off the toe for a jog.
// The next landing leads the body by half a step, including when turning in place.
export function makeFootsteps() {
  const goal={x:0,s:0,yaw:0};
  const feet=sides.map(()=>({x:0,s:0,yaw:0,lift:0,pitch:0}));
  const gait={feet,weight:0,jog:0,bob:0,armSwing:0};
  let next=0,progress=1,duration=.4,pace=.4,resting=true,fromX=0,fromS=0,fromYaw=0;
  let fromLift=0,fromPitch=0;
  let supportX=0,supportS=0;
  function landing(walk,index,vx,vs,lead) {
    const yaw=walk.yaw+walk.turnRate*lead;
    goal.x=walk.x+vx*lead+Math.cos(yaw)*sides[index]*stance;
    goal.s=walk.s+vs*lead+Math.sin(yaw)*sides[index]*stance;
    goal.yaw=yaw;
    return goal;
  }
  function reset(walk) {
    feet.forEach((foot,i)=>Object.assign(foot,landing(walk,i,0,0,0),{pitch:0,lift:0}));
    next=0;progress=1;resting=true;gait.weight=gait.jog=gait.bob=gait.armSwing=0;
  }
  function update(walk,vx,vs,dt) {
    const speed=Math.hypot(vx,vs),turn=Math.abs(walk.turnRate);
    const run=walk.velocity>0 ? Math.max(0,Math.min(1,(speed-WALK_SPEED)/(JOG_SPEED-WALK_SPEED))) : 0;
    gait.jog+=(run-gait.jog)*(1-Math.exp(-10*dt));
    if(progress===1){
      const active=speed>.07 || turn>.09;
      if(!active){
        next=feet.findIndex((foot,i)=>{
          const at=landing(walk,i,0,0,0);
          return Math.hypot(foot.x-at.x,foot.s-at.s)>.018 || Math.abs(foot.yaw-at.yaw)>.07 || foot.lift>.001;
        });
        if(next<0){
          next=0;resting=true;gait.weight*=Math.exp(-14*dt);
          gait.bob=gait.armSwing=0;
          for(const boot of feet)boot.lift=boot.pitch=0;
          return;
        }
      }
      const foot=feet[next];
      fromX=foot.x;fromS=foot.s;fromYaw=foot.yaw;
      fromLift=foot.lift;fromPitch=foot.pitch;
      supportX=feet[1-next].x;supportS=feet[1-next].s;
      const forwardSpeed=Math.max(0,walk.velocity);
      pace=active?.43-.058*Math.min(1,speed/1.8)-.045*Math.min(1,turn/2)-.009*forwardSpeed:.22;
      if(active)pace=mix(pace,.28,gait.jog);
      // From an even stance the first support foot starts under the hip.
      // Take a shorter opening step before settling into the full stride.
      duration=resting && active?pace*.62:pace;
      resting=false;
      progress=0;
    }
    progress=Math.min(1,progress+dt/duration);
    const foot=feet[next],at=landing(walk,next,vx,vs,(1-progress)*duration+(.5-.10*gait.jog)*pace);
    const t=progress*progress*(3-2*progress);
    foot.x=mix(fromX,at.x,t);foot.s=mix(fromS,at.s,t);foot.yaw=mix(fromYaw,at.yaw,t);
    const arc=Math.sin(Math.PI*progress);
    const extent=Math.min(1,Math.hypot(at.x-fromX,at.s-fromS)/.68+Math.abs(at.yaw-fromYaw)*.55);
    const recovery=arc*(1+Math.cos(progress*Math.PI));
    foot.lift=fromLift*(1-t)+arc*arc*(.022+.086*extent)+.064*gait.jog*recovery;
    const roll=-Math.sin(progress*2*Math.PI);
    foot.pitch=fromPitch*(1-t)+roll*extent*(.28+(roll<0?.035:-.17)*gait.jog);
    const support=feet[1-next];
    const release=Math.max(0,(progress-.69)/.31);
    const toeOff=release*release*(3-2*release)*gait.jog;
    // Let the ankle pass over the toe as the heel lifts. Otherwise the leg
    // runs out of reach behind the body and the hip drops abruptly at takeoff.
    const travel=.115*toeOff;
    support.x=supportX-Math.sin(support.yaw)*travel;
    support.s=supportS+Math.cos(support.yaw)*travel;
    support.lift=.032*toeOff;
    support.pitch=-.31*toeOff;
    gait.bob=-.020*gait.jog*Math.cos((progress-.28)*Math.PI*2);
    gait.armSwing=sides[next]*Math.cos(Math.PI*progress);
    gait.weight+=(-sides[next]*arc-gait.weight)*(1-Math.exp(-16*dt));
    if(progress===1){foot.lift=foot.pitch=0;next=1-next;}
  }
  return Object.assign(gait,{reset,update});
}
