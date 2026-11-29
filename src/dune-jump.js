import { groundHeight, roadCenter } from './coastline.js';

const gravity = 16;
const minTakeoffSpeed = 62 / 3.6;
const minLedgeSpeed = 14 / 3.6;

function takeoffSpeed(x, s, yaw, speed, support) {
  const sand = groundHeight(x-roadCenter(s),s);
  if (sand < .38 || Math.abs(support-sand) > .25) return 0;

  // Read the shape over several metres so a rock or a ripple can't launch the bike.
  const span = 5;
  const dx = -Math.sin(yaw)*span, ds = Math.cos(yaw)*span;
  const back = groundHeight(x-dx-roadCenter(s-ds),s-ds);
  const front = groundHeight(x+dx-roadCenter(s+ds),s+ds);
  const up = (sand-back)/span, down = (front-sand)/span;
  if (up < .035 || down > .04 || up-down < .048) return 0;

  const lift = Math.min(3.1,(speed-minTakeoffSpeed)*.42+(up-down)*10);
  // The rearward sample gives the uphill takeoff tangent. The falling face
  // ahead selects the crest, but shouldn't subtract momentum on approach.
  return Math.min(5.4,speed*up+lift);
}

export class DuneJump {
  height = null;
  velocity = 0;
  clearance = 0;
  cooldown = 0;
  lastSupport = null;
  groundVelocity = 0;

  get airborne() { return this.height !== null; }

  reset() {
    this.height=this.lastSupport=null;
    this.groundVelocity=0;
    this.velocity=this.clearance=this.cooldown=0;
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
        this.velocity=takeoffSpeed(x,s,yaw,speed,support);
        if (this.velocity<=0) return support;
        this.height=support;
      }
    }
    this.height+=this.velocity*dt-.5*gravity*dt*dt;
    this.velocity-=gravity*dt;
    this.clearance=Math.max(0,this.height-support);
    if (this.clearance>0) return this.height;
    this.reset();
    this.lastSupport=support;
    this.cooldown=.55;
    return support;
  }
}
