import * as T from 'three';
import {reactionClip,strikeMotion} from './motion.js';
import {fallCapture} from './recorded-motion.js';
import {chooseCounter,counterOutcome,advanceCounter} from './counterattack.js';
import {bendLimb,point} from '../rig-pose.js';
import {walkerHitsBike} from '../collision.js';

const vec=()=>new T.Vector3(),smooth=T.MathUtils.smoothstep;
function prepare(actor){
  if(actor.strikes)return;
  actor.strikes=strikeMotion(actor.body,actor.id);
  actor.capture=fallCapture(actor.body,actor.id);
  actor.chest=actor.body.getObjectByName('Bip01_Spine2');
  actor.neck=actor.body.getObjectByName('Bip01_Neck');
  actor.facingOffset=actor.person?0:Math.PI;
  actor.nextCounterHand=0;
}

// A chair holds the pelvis in place. The operator recoils at the waist and
// can reach back with the nearer hand without sliding the chair or moving his feet.
function seatedReaction(a,dir){
  const joints=['Spine','Spine2','Neck','Head'].map(n=>a.body.getObjectByName('Bip01_'+n));
  const rest=joints.map(j=>j.quaternion.clone());
  const axis=new T.Vector3(dir.z,0,-dir.x);
  const local=joints.map(j=>axis.clone().applyQuaternion(j.parent.getWorldQuaternion(new T.Quaternion()).invert()));
  const turn=new T.Quaternion();
  return {end:.78,apply(t){
    const w=smooth(t,0,.13)*(1-smooth(t,.16,.78));
    joints.forEach((j,i)=>j.quaternion.copy(rest[i]).premultiply(turn.setFromAxisAngle(local[i],w*[.15,.18,.07,.07][i])));
  }};
}

export function makeCombat({walker,walk,world,bike,blocked,basePose}){
  let hero=null,swing=null,requested=false,queued=false,hand=0,guard=0,hold=0,origin=0;
  const active=new Set(),last=vec(),fist=vec(),chest=vec(),neck=vec(),sample=vec(),closest=vec(),line=new T.Line3();
  const targetAt=vec(),heroAt=vec();
  let lastOrigin=0;
  function ground(a,x,s){return a.person?a.person.ground(x,s):walk.footGround(x,s);}
  function room(a,x,s){
    const y=ground(a,x,s);
    return Math.abs(y-a.root.position.y)<.42 && !blocked(x,s,y) && !world.contacts.atFoot(x,s,a.person) &&
      (!a.person || a.person.canStep(x,s)) && (!walk.park || !walkerHitsBike(x,s,walk.park,bike.profile,.21));
  }
  function clearLine(from,to,occupant){
    return world.cameraFraction(from.x,from.y,origin-from.z,to.x-from.x,to.y-from.y,from.z-to.z,.025,occupant)>.985;
  }
  function chestDistance(a,previous,current){
    line.set(previous,current);
    a.chest.getWorldPosition(chest);a.neck.getWorldPosition(neck);chest.y-=.20;
    let best=Infinity;
    for(let i=0;i<5;i++){
      sample.lerpVectors(chest,neck,i/4);line.closestPointToPoint(sample,true,closest);
      best=Math.min(best,sample.distanceToSquared(closest));
    }
    return best;
  }
  function react(a,attacker,kind,side){
    const at=a.root.getWorldPosition(vec()),away=at.clone().sub(attacker.root.getWorldPosition(vec())).setY(0).normalize();
    const dir=vec();let clear=false;
    if(!a.seated){
      const extent=kind==='fall'?1.5:kind==='step'?.64:.20;
      for(const angle of [0,.38,-.38,.8,-.8]){
        dir.copy(away).applyAxisAngle(T.Object3D.DEFAULT_UP,angle);clear=true;
        for(let d=.10;d<=extent+.001;d+=.10){
          if(!room(a,at.x+dir.x*d,origin-at.z-dir.z*d)){clear=false;break;}
        }
        if(clear)break;
      }
    }
    if(!clear){kind='sway';dir.copy(away);}
    const clip=a.seated?seatedReaction(a,dir):reactionClip(a,kind,dir,side);
    a.hit={clip,time:0,origin,anchor:clear?null:a.root.position.clone()};
  }
  function finish(a){
    if(a.hit)a.hit.clip.apply(a.hit.clip.end);
    if(a.counter?.armed){a.strikes.restore();a.body.position.copy(a.counter.base);}
    const p=a.person;
    if(p){
      p.melee=false;
      p.reaction={...a.home,hold:0,strength:0,pace:1.25,tx:p.x,ts:p.s};
    }
    a.hit=null;a.counter=null;a.busy=false;active.delete(a);
  }
  function beginHit(a){
    prepare(a);
    if(!a.busy && a.person){
      const p=a.person,prior=p.reaction;
      a.home={homeX:prior?.homeX??p.x,homeS:prior?.homeS??p.s,homeYaw:prior?.homeYaw??p.yaw};
      p.melee=true;p.reaction=null;
    }
    if(a.counter?.armed){a.strikes.restore();a.body.position.copy(a.counter.base);}
    a.busy=true;active.add(a);
    const roll=Math.random();
    react(a,hero,roll<.25?'fall':roll<.625?'step':'sway',swing.hand===0?1:-1);
    a.counter=chooseCounter();
  }
  function nearbyTarget(a){
    const p=a.person??a;
    if(a.hit || p.fall || !a.root.parent.visible || Math.hypot(p.x-walk.x,p.s-walk.s)>1.45)return false;
    return -Math.sin(walk.yaw)*(p.x-walk.x)+Math.cos(walk.yaw)*(p.s-walk.s)>.12;
  }
  function beginSwing(){
    swing={hand,time:-(1-guard)*.20,connected:false};
    swing.seated=[...world.contacts.targets].find(a=>a.seated && nearbyTarget(a));
    hand=1-hand;hero.strikes.armData[swing.hand].knuckle.getWorldPosition(last);lastOrigin=origin;
  }
  function strike(dt,time){
    if(requested){
      if(!swing)beginSwing();else if(swing.time>.18)queued=true;
      requested=false;
    }
    guard=T.MathUtils.clamp(guard+(swing || time<hold?dt/.20:-dt/.36),0,1);
    const h=swing?.hand??0;
    if(swing)swing.time+=dt;
    hero.strikes.pose(h,swing?.time??0,1-smooth(Math.abs(walk.velocity)+Math.abs(walk.turnRate)*.25,.04,1.05),time,swing?.contactTime,smooth(guard,0,1));
    if(!swing)return;
    if(swing.seated && swing.time>0){
      const a=swing.seated,prefix=h===0?'R_':'L_';
      const target=a.body.getObjectByName('Bip01_Neck').getWorldPosition(targetAt);
      const arm=hero.body.getObjectByName('Bip01_'+prefix+'UpperArm');
      const elbow=hero.body.getObjectByName('Bip01_'+prefix+'Forearm'),wrist=hero.body.getObjectByName('Bip01_'+prefix+'Hand');
      const palm=point(wrist),out=point(elbow).sub(point(arm));
      const weight=smooth(swing.time,.035,.16)*(1-smooth(swing.time,.24,.43));
      // Keep the wrist behind the knuckles when reaching down towards a seated figure.
      target.sub(hero.strikes.armData[h].knuckle.getWorldPosition(fist).sub(palm));
      bendLimb(arm,elbow,wrist,palm.lerp(target,weight),out);
    }
    hero.strikes.armData[h].knuckle.getWorldPosition(fist);
    last.z+=origin-lastOrigin;
    if(!swing.connected && swing.time>=.105 && swing.time<=(h===0?.31:.35)){
      let nearest=null,best=.265**2;
      for(const a of world.contacts.targets){
        if(!nearbyTarget(a))continue;
        if(a.person && !a.busy){
          const p=a.person;
          a.root.position.set(p.x-p.originX,p.ground(p.x,p.s),p.originS-p.s);a.root.rotation.y=p.yaw;
        }
        prepare(a);
        const d=chestDistance(a,last,fist);
        if(d<best && clearLine(hero.chest.getWorldPosition(heroAt),neck,a.occupant)){nearest=a;best=d;}
      }
      if(nearest){swing.connected=true;swing.contactTime=swing.time;beginHit(nearest);}
    }
    last.copy(fist);lastOrigin=origin;
    if(swing.time>=hero.strikes.clips[h].end){
      hold=time+2;swing=null;
      if(queued){queued=false;beginSwing();}
    }
  }
  function seatedCounter(a,c,dt){
    if(!c.armed){
      a.chest.getWorldPosition(chest);hero.chest.getWorldPosition(heroAt);
      if(hero.hit || chest.distanceTo(heroAt)>1.1){a.counter=null;return;}
      const local=a.body.worldToLocal(heroAt.clone());
      if(local.z<-.16){a.counter=null;return;}
      c.hand=local.x<0?0:1;c.armed=true;c.time=-.34;c.base=a.body.position.clone();
      a.strikes.rememberBase();
      const prefix=c.hand===0?'R_':'L_';
      c.arm=['UpperArm','Forearm','Hand'].map(n=>a.body.getObjectByName('Bip01_'+prefix+n));
      c.aim=heroAt.clone();c.aim.z-=origin;
      c.previous=vec();c.current=point(c.arm[2]);c.origin=origin;
    }
    c.time+=dt;a.strikes.restore();
    const w=smooth(c.time,-.25,.18)*(1-smooth(c.time,.23,.54));
    const aim=c.aim.clone();aim.z+=origin;
    bendLimb(...c.arm,point(c.arm[2]).lerp(aim,w),new T.Vector3(0,-1,0));
    c.previous.copy(c.current);c.previous.z+=origin-c.origin;c.origin=origin;
    a.strikes.armData[c.hand].knuckle.getWorldPosition(c.current);
    if(c.time>=.54){a.strikes.restore();a.counter=null;}
  }
  function tickNPC(a,dt,time){
    if(!world.contacts.targets.has(a)){active.delete(a);return;}
    if(a.hit){
      const h=a.hit;h.time+=dt;h.clip.apply(Math.min(h.time,h.clip.end));
      if(h.anchor)a.root.position.copy(h.anchor);
      if(h.time>=h.clip.end)a.hit=null;
    }else if(a.counter){
      const c=a.counter,local=a.root.parent.worldToLocal(walker.getWorldPosition(heroAt));
      if(a.seated)seatedCounter(a,c,dt);
      else{
        const o=a.root.parent.getWorldPosition(targetAt);
        if(c.armed)c.current.z+=origin-c.origin;
        advanceCounter(a,{root:{position:local},hit:hero.hit},dt,time,
          (_,x,z)=>room(a,x+o.x,origin-z-o.z));
        c.origin=origin;
      }
      if(!hero.hit && c.armed && c.contactTime==null && c.time>=.105 && c.time<=(c.hand===0?.31:.35) &&
        chestDistance(hero,c.previous,c.current)<.265**2 && clearLine(a.neck.getWorldPosition(targetAt),neck,a.occupant)){
        c.contactTime=c.time;
        react(hero,a,counterOutcome(),c.hand===0?1:-1);
        swing=null;queued=requested=false;guard=hold=0;walk.velocity=walk.turnRate=0;
      }
    }
    if(a.person){
      const at=a.root.getWorldPosition(targetAt),p=a.person;
      p.x=at.x;p.s=origin-at.z;p.yaw=a.root.rotation.y;
      a.root.position.y=p.ground(p.x,p.s);
    }
    if(!a.hit && !a.counter)finish(a);
  }
  function leaveFoot(){
    for(const a of active)if(a.counter){
      if(a.counter.armed){a.strikes.restore();a.body.position.copy(a.counter.base);}
      a.counter=null;
    }
    if(hero?.hit){hero.hit.clip.apply(hero.hit.clip.end);hero.hit=null;}
    if(hero){hero.strikes.restore();hero=null;}
    requested=queued=false;swing=null;guard=hold=hand=0;
  }
  return {
    setOrigin(s){origin=s;},
    releaseResident(person){for(const actor of active)if(actor.person===person)finish(actor);},
    punch(){if(!hero?.hit)requested=true;},
    get busy(){return !!hero?.hit;},
    get posing(){return !!hero && (!!swing || guard>0 || !!hero.hit);},
    get head(){return hero?.head;},
    leaveFoot,
    reset(){leaveFoot();for(const a of active)finish(a);},
    tick(dt,time,model,id){
      if(!model){
        if(hero || requested)leaveFoot();
        for(const a of active)tickNPC(a,dt,time);
        return;
      }
      if(!requested && !swing && !guard && !active.size && !hero?.hit)return;
      if(hero?.body!==model){
        hero={root:walker,body:model,id,head:model.getObjectByName('Bip01_Head')};
        basePose();prepare(hero);
      }
      walker.position.set(walk.x,walk.jump.y,origin-walk.s);walker.rotation.y=walk.yaw;
      if(hero.hit){
        const h=hero.hit;h.time=Math.min(h.time+dt,h.clip.end);h.clip.apply(h.time);
        if(h.anchor)walker.position.copy(h.anchor);
        walk.x=walker.position.x;walk.s=h.origin-walker.position.z;
        walk.jump.y=walk.footGround(walk.x,walk.s);walk.yaw=walker.rotation.y;
        walker.position.set(walk.x,walk.jump.y,origin-walk.s);
        if(h.time>=h.clip.end){hero.hit=null;hero.strikes.restore();walk.gait.reset(walk);basePose();}
      }else{
        hero.strikes.restore();basePose();hero.strikes.rememberBase();strike(dt,time);
      }
      for(const a of active)tickNPC(a,dt,time);
    }
  };
}
