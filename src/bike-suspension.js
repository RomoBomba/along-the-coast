import { MathUtils } from 'three';
import { DuneJump } from './dune-jump.js';

// Pitch and vertical motion belong to the simulation. The rig and camera read the result.
export class BikeSuspension {
  jump = new DuneJump();
  height = undefined;
  pitch = 0;
  pitchRate = 0;

  reset() {
    this.jump.reset();
    this.height=undefined;
    this.pitch=this.pitchRate=0;
  }

  step(dt, bike, world, x, s, yaw, roll, speed, canLaunch) {
    const side=-Math.sin(yaw), forward=Math.cos(yaw);
    const front=world.rideHeightAt(x+side*bike.front,s+forward*bike.front,this.height);
    const rear=world.rideHeightAt(x+side*bike.rear,s+forward*bike.rear,this.height);
    if (this.jump.airborne) {
      this.pitch+=this.pitchRate*dt;
      this.pitchRate=MathUtils.damp(this.pitchRate,0,1.8,dt);
    } else if (dt>0) {
      const oldPitch=this.pitch;
      const slopePitch=Math.atan2(front-rear,bike.front-bike.rear);
      this.pitch=MathUtils.damp(oldPitch,slopePitch,18,dt);
      this.pitchRate=MathUtils.clamp((this.pitch-oldPitch)/dt,-.42,.28);
    }
    const slope=Math.sin(this.pitch);
    const pitchClearance=bike.wheelRadius*(1-Math.cos(this.pitch));
    const rollClearance=.11*(1-Math.cos(roll));
    const undercarriage=world.rideHeightAt(x,s,this.height)-.23;
    const floor=Math.max(front-bike.front*slope,rear-bike.rear*slope,undercarriage)+pitchClearance+rollClearance;
    const support=world.lotLandingHeight(x,s,yaw,bike.profile,this.height??floor,floor)+.017;
    this.height=this.jump.update(dt,support,x,s,yaw,speed,canLaunch);
  }
}
