import * as T from 'three';

const replyChance=.40,fallChance=.25;
const windup=.34,lowerTime=.22;

export function chooseCounter(){
  if(Math.random()>=replyChance)return null;
  return {age:0,travel:0,armed:false};
}

export function counterOutcome(){
  return Math.random()<fallChance?'fall':'step';
}

// One short approach after recovering. From the start of the windup the NPC
// commits to a direction, so the player can step out of reach.
export function advanceCounter(a,hero,dt,clock,roomFor){
  const c=a.counter,root=a.root;
  if(!c.armed){
    c.age+=dt;
    const dx=hero.root.position.x-root.position.x,dz=hero.root.position.z-root.position.z;
    const distance=Math.hypot(dx,dz);
    if(hero.hit || distance>1.8 || c.age>1.25){
      a.counter=null;return;
    }
    const yaw=Math.atan2(dx,dz);
    const turn=Math.atan2(Math.sin(yaw-root.rotation.y),Math.cos(yaw-root.rotation.y));
    root.rotation.y+=T.MathUtils.clamp(turn,-dt*5,dt*5);
    let moving=false;
    if(distance>.76 && Math.abs(turn)<.45){
      const step=Math.min(1.35*dt,distance-.76,.80-c.travel);
      const x=root.position.x+dx/distance*step,z=root.position.z+dz/distance*step;
      if(step>0 && roomFor(a,x,z)){root.position.set(x,root.position.y,z);c.travel+=step;moving=true;}
    }
    a.stride.setEffectiveWeight(moving?1:0);a.idle.setEffectiveWeight(moving?0:1);
    a.mixer.update(dt);
    if(distance>.80 || Math.abs(turn)>.08)return;
    a.strikes.rememberBase();c.base=a.body.position.clone();
    c.armed=true;c.time=-windup;c.hand=a.nextCounterHand;a.nextCounterHand=1-c.hand;
    c.previous=new T.Vector3();c.current=new T.Vector3();
    a.strikes.armData[c.hand].knuckle.getWorldPosition(c.current);
  }
  c.time+=dt;
  const end=a.strikes.clips[c.hand].end;
  const weight=T.MathUtils.smoothstep(c.time,-windup,0)*(1-T.MathUtils.smoothstep(c.time,end,end+lowerTime));
  a.strikes.restore();a.body.position.copy(c.base);
  a.strikes.pose(c.hand,Math.max(0,c.time),1,clock,c.contactTime,weight);
  c.previous.copy(c.current);
  a.strikes.armData[c.hand].knuckle.getWorldPosition(c.current);
  if(c.time>=end+lowerTime){
    a.counter=null;
  }
}
