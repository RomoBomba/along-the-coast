import { groundHeight, roadCenter } from './coastline.js';

const gravity = 9.81;
const minTakeoffSpeed = 62 / 3.6;
const minLedgeSpeed = 14 / 3.6;

function takeoffSpeed(x, s, yaw, speed, support, incoming) {
  const sand = groundHeight(x-roadCenter(s),s);
  if (sand < .38 || Math.abs(support-sand) > .25) return 0;

  // Read the shape over several metres so a rock or a ripple can't launch the bike.
  const span = 5;
  const dx = -Math.sin(yaw)*span, ds = Math.cos(yaw)*span;
  const back = groundHeight(x-dx-roadCenter(s-ds),s-ds);
  const front = groundHeight(x+dx-roadCenter(s+ds),s+ds);
  const up = (sand-back)/span, down = (front-sand)/span;
  if (up < .035 || down > .04 || up-down < .048) return 0;

  const approach=Math.max(incoming,speed*up);
  // Combine the uphill motion and limited suspension energy at the crest.
  // A broad crest releases less of that energy than a sharp one.
  const rebound=Math.min(2.8,(speed-minTakeoffSpeed)*.44,speed*(up-down)*2.3);
  return Math.min(5,Math.hypot(approach,rebound));
}

export class DuneJump {
  height = null;
  velocity = 0;
  clearance = 0;
  cooldown = 0;
  impactSpeed = 0;
  lastSupport = null;
  groundVelocity = 0;

  get airborne() { return this.height !== null; }

  reset() {
    this.height=this.lastSupport=null;
    this.groundVelocity=0;
    this.velocity=this.clearance=this.cooldown=this.impactSpeed=0;
  }

  update(dt, support, x, s, yaw, speed, canLaunch) {
    if (dt<=0) return this.height ?? support;
    if (!this.airborne) {
      this.cooldown=Math.max(0,this.cooldown-dt);
      const previous=this.lastSupport, incoming=this.groundVelocity;
      this.lastSupport=support;
      const descent=previous===null ? 0 : (support-previous)/dt;
      this.groundVelocity+=(descent-incoming)*(-Math.expm1(-9*dt));
      if (previous===null) return support;

      // When the lip falls away faster than gravity can bend our trajectory,
      // carry the velocity of the approach across the edge, even if it was level.
      // A roof can end between two wheel samples, including at walking pace.
      const suddenDrop=previous-support>Math.max(.45,Math.max(0,-incoming)*dt+.32);
      let ledge=canLaunch && suddenDrop;
      if (!ledge && canLaunch && speed>=minLedgeSpeed && descent<incoming-gravity*dt-.25 && descent<-.35) {
        const span=4;
        const aheadS=s+Math.cos(yaw)*span;
        const ahead=groundHeight(x-Math.sin(yaw)*span-roadCenter(aheadS),aheadS);
        const drop=support-ahead;
        ledge=drop>1.05 && drop/span+descent/speed>.12;
      }
      if (ledge) {
        this.height=previous;
        this.velocity=Math.max(-8,Math.min(5.4,incoming));
      } else {
        if (!canLaunch || speed<minTakeoffSpeed || this.cooldown>0) return support;
        const launch=takeoffSpeed(x,s,yaw,speed,support,incoming);
        // Keep both wheels supported while the face is still rising faster
        // than the flight arc. A clipped launch here would immediately re-land.
        if (launch<=0 || launch<=descent+gravity*dt) return support;
        this.velocity=launch;
        this.height=support;
      }
    }
    this.height+=this.velocity*dt-.5*gravity*dt*dt;
    this.velocity-=gravity*dt;
    this.clearance=Math.max(0,this.height-support);
    const supportVelocity=(support-this.lastSupport)/dt;
    this.lastSupport=support;
    if (this.clearance>0) return this.height;
    const impact=Math.max(0,supportVelocity-this.velocity);
    this.reset();
    this.impactSpeed=impact;
    this.lastSupport=support;
    // Allow the suspension to settle before the next lip of a short double.
    this.cooldown=.20;
    return support;
  }
}
