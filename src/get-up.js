import * as T from 'three';
import {aim,basis,bendLimb,point,rotation,setWorldRotation} from './rig-pose.js';

export const GET_UP_TIME=2.65;
const up=new T.Vector3(0,1,0),right=new T.Vector3(1,0,0);
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const angles=(pitch,yaw,roll)=>new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'));

// All authored distances are in the walker's frame. The first pose is the
// actual landing and the last comes from the walking rig on this ground.
export function makeGetUp({model,rest},group,walk,prepareStanding){
  const bone=name=>model.getObjectByName('Bip01_'+name);
  const hip=bone('Pelvis'),chest=bone('Spine1'),head=bone('Head');
  const joints=rest.map(([joint])=>joint);
  const capture=()=>({q:joints.map(j=>j.quaternion.clone()),p:hip.position.clone()});
  const fallen=capture(),fallHip=point(hip),fallRotation=rotation(hip);
  const local=b=>group.worldToLocal(point(b));
  const headward=local(head).sub(local(hip));
  const shoulderGap=point(bone('L_UpperArm')).y-point(bone('R_UpperArm')).y;
  const side=Math.sign(Math.abs(shoulderGap)>.09?shoulderGap:headward.x)||1;
  const contacts=['R_Foot','L_Foot','R_Hand','L_Hand'].map(bone);
  const hinges=['R_Calf','L_Calf','R_Forearm','L_Forearm'].map(bone);
  const contactPositions=()=>contacts.map((end,i)=>({tip:local(end),joint:local(hinges[i])}));
  const startContacts=contactPositions();

  prepareStanding();
  const standing=capture(),hipIndex=joints.indexOf(hip);
  fallen.p=hip.parent.worldToLocal(fallHip);
  fallen.q[hipIndex].copy(rotation(hip.parent).invert()).multiply(fallRotation);
  const frame=rotation(group),inv=frame.clone().invert();
  const upright=b=>inv.clone().multiply(rotation(b));
  const pelvisQ=upright(hip),chestQ=upright(chest),headQ=upright(head);
  const world=p=>group.localToWorld(p.clone());
  const orient=(b,q)=>setWorldRotation(b,frame.clone().multiply(q));
  const c=Math.cos(walk.yaw),n=Math.sin(walk.yaw);
  const floor=(x,z)=>walk.footGround(walk.x+x*c+z*n,walk.s+x*n-z*c)-walk.jump.y;
  const ground=(x,z,clearance)=>vec(x,floor(x,z)+clearance,z);
  const limbs=sign=>{
    const limb=name=>bone((sign>0?'R_':'L_')+name);
    const hand=limb('Hand'),foot=limb('Foot');
    const fingers=local(limb('Finger2')).sub(local(hand)).normalize();
    const across=local(limb('Finger1')).sub(local(limb('Finger4'))).normalize();
    return {hand,foot,arm:limb('UpperArm'),elbow:limb('Forearm'),thigh:limb('Thigh'),knee:limb('Calf'),
      ankle:local(foot),toe:local(limb('Toe0')).sub(local(foot)),soleQ:upright(foot),
      palmQ:basis(fingers,across).invert().multiply(upright(hand)),sign};
  };
  const brace=limbs(side),lead=limbs(-side);
  // The elbow or knee lies on a circle about the line to the planted extremity.
  // Keep the joint above the surface while retaining both measured bone lengths.
  function reach(upper,lower,end,target,pole,clearance=.055){
    const origin=local(upper),middle=local(lower),tip=local(end);
    const a=origin.distanceTo(middle),b=middle.distanceTo(tip);
    const direction=target.clone().sub(origin).normalize();
    const span=T.MathUtils.clamp(origin.distanceTo(target),Math.abs(a-b)+.0001,a+b-.0001);
    const along=(a*a-b*b+span*span)/(2*span);
    const center=origin.addScaledVector(direction,along);
    const radius=Math.sqrt(Math.max(0,a*a-along*along));
    pole=pole.clone().addScaledVector(direction,-pole.dot(direction)).normalize();
    const joint=center.clone().addScaledVector(pole,radius);
    const minY=floor(joint.x,joint.z)+clearance;
    if(joint.y<minY && Math.abs(direction.y)<.9999 && radius>.00001){
      const vertical=up.clone().addScaledVector(direction,-direction.y).normalize();
      const across=direction.clone().cross(vertical);
      const lift=T.MathUtils.clamp((minY-center.y)/(radius*vertical.y),-1,1);
      const sign=pole.dot(across)<0?-1:1;
      pole.copy(vertical).multiplyScalar(lift).addScaledVector(across,sign*Math.sqrt(1-lift*lift));
    }
    bendLimb(upper,lower,end,world(target),pole.clone().applyQuaternion(frame));
  }
  const palm=ground(side*.45,.22,.02);
  const handQ=basis(vec(-side*.16,-.16,-1).normalize(),vec(-side,0,0)).multiply(brace.palmQ);
  const handTurn=handQ.clone().multiply(upright(brace.hand).invert());
  for(const finger of brace.hand.children.filter(b=>b.isBone)){
    finger.traverse(b=>{
      if(!b.isBone)return;
      const pad=local(b).sub(local(brace.hand)).applyQuaternion(handTurn);
      palm.y=Math.max(palm.y,floor(palm.x+pad.x,palm.z+pad.z)+.008-pad.y);
    });
  }
  function handOnGround(){
    reach(brace.arm,brace.elbow,brace.hand,palm,vec(side*.65,.05,.6));
    orient(brace.hand,handQ);
  }
  function boot(leg,at,pitch,kneeling){
    reach(leg.thigh,leg.knee,leg.foot,at,vec(leg.sign*.16,kneeling?-.8:.08,-1),.081);
    orient(leg.foot,new T.Quaternion().setFromAxisAngle(right,pitch).multiply(leg.soleQ));
  }
  // With the rear heel up, pivot the boot about its toes, not its ankle.
  function rearAnkle(z,pitch,lift){
    const toe=brace.toe.clone().applyAxisAngle(right,pitch);
    const x=side*.19;
    return ground(x+brace.toe.x,z+brace.toe.z,
      brace.ankle.y+brace.toe.y-floor(brace.ankle.x,brace.ankle.z)+lift).sub(toe);
  }
  function restore(pose){
    joints.forEach((j,i)=>j.quaternion.copy(pose.q[i]));
    hip.position.copy(pose.p);
  }
  // Roll onto the lower shoulder along the direction the torso actually landed.
  const rollYaw=T.MathUtils.clamp(Math.atan2(-side*headward.z,side*headward.x),-1.25,1.25);
  function body(x,y,z,pitch,yaw,roll,chestPitch,lookPitch){
    restore(standing);
    hip.position.copy(hip.parent.worldToLocal(world(ground(side*x,z,y))));
    orient(hip,angles(pitch,yaw,-side*roll).multiply(pelvisQ));
    orient(chest,angles(chestPitch,yaw,-side*roll*.85).multiply(chestQ));
    orient(head,angles(lookPitch,yaw,-side*roll*.65).multiply(headQ));
  }
  function freeHand(arm,x,y,z){
    reach(arm.arm,arm.elbow,arm.hand,ground(arm.sign*x,z,y),vec(arm.sign*.7,-.15,.7));
  }

  // Side-sit, roll over the supporting hand, then bring the opposite boot under the hips.
  const poses=[fallen];
  body(.06,.19,.16,-.16,rollYaw,1.09,-.30,-.20);
  handOnGround();
  freeHand(lead,.09,.28,-.20);
  boot(lead,ground(-side*.24,-.17,.12),.04,false);
  boot(brace,rearAnkle(.47,-.42,0),-.42,true);
  poses.push(capture());
  const sideContacts=contactPositions();

  body(.095,.33,.31,-1.02,rollYaw*.30,.49,-1.32,-.86);
  handOnGround();
  boot(lead,lead.ankle,0,false);
  boot(brace,rearAnkle(.72,-.93,0),-.93,true);
  freeHand(lead,.19,.37,-.31);
  poses.push(capture());
  const kneelContacts=contactPositions();

  body(-.025,.50,.19,-.80,0,.12,-1.0,-.52);
  freeHand(brace,.38,.32,-.16);
  boot(lead,lead.ankle,0,false);
  boot(brace,rearAnkle(.72,-.98,0),-.98,true);
  const knee=local(lead.knee);
  reach(lead.arm,lead.elbow,lead.hand,knee.add(vec(-side*.025,.10,.045)),vec(-side*.8,0,.6));
  poses.push(capture());

  // Release the hand, extend the loaded leg and take a small step with the trailing boot.
  body(-.085,.69,.085,-.40,0,.05,-.62,-.28);
  boot(lead,lead.ankle,0,false);
  boot(brace,rearAnkle(.65,-.95,.025),-.95,false);
  freeHand(brace,.32,.54,-.22);
  freeHand(lead,.19,.54,-.20);
  poses.push(capture());

  const hipY=group.worldToLocal(hip.parent.localToWorld(standing.p.clone())).y;
  body(-.06,hipY-.075,.026,-.12,0,-.035,-.26,-.12);
  boot(lead,lead.ankle,0,false);
  boot(brace,rearAnkle(.29,-.40,.108),-.40,false);
  freeHand(brace,.30,.70,-.09);
  freeHand(lead,.24,.71,-.10);
  poses.push(capture(),standing);
  const times=[0,.23,.43,.57,.72,.86,1];
  const limbsByContact=side>0?[brace,lead,brace,lead]:[lead,brace,lead,brace];

  function swing(bone,child,target,clearance){
    const origin=local(bone),length=origin.distanceTo(local(child));
    const direction=target.clone().sub(origin).setLength(length);
    const minY=floor(origin.x+direction.x,origin.z+direction.z)+clearance-origin.y;
    if(direction.y<minY){
      direction.y=0;
      direction.setLength(Math.sqrt(Math.max(0,length*length-minY*minY)));
      direction.y=Math.min(length,minY);
    }
    aim(bone,child,world(origin.add(direction)));
  }

  function swingArcs(from,to){
    return from.map(({tip,joint},i)=>{
      const start=tip.clone().sub(joint),finish=to[i].tip.clone().sub(to[i].joint);
      const heading=Math.atan2(start.x,start.z);
      const turn=Math.atan2(finish.x,finish.z)-heading;
      const elevation=v=>Math.atan2(v.y,Math.hypot(v.x,v.z));
      return {length:start.length(),heading,turn:Math.atan2(Math.sin(turn),Math.cos(turn)),
        from:elevation(start),to:elevation(finish)};
    });
  }
  const arcs=[swingArcs(startContacts,sideContacts),swingArcs(sideContacts,kneelContacts)];

  function gather(from,to,arcSet,t){
    const arc=Math.sin(t*Math.PI);
    for(let i=0;i<contacts.length;i++){
      const limb=limbsByContact[i],foot=i<2;
      const [upper,lower,end]=foot?[limb.thigh,limb.knee,limb.foot]:[limb.arm,limb.elbow,limb.hand];
      const q=upright(end);
      const joint=from[i].joint.clone().lerp(to[i].joint,t);
      joint.x+=limb.sign*arc*(foot?.14:.08);
      swing(upper,lower,joint,foot?.081:.055);
      // Swing the shin or forearm through an arc even when its endpoints on
      // the ground are on opposite sides of the joint.
      const segment=arcSet[i];
      const azimuth=segment.heading+segment.turn*t,elevation=T.MathUtils.lerp(segment.from,segment.to,t)+arc*.13;
      const horizontal=segment.length*Math.cos(elevation);
      const target=local(lower).add(vec(Math.sin(azimuth)*horizontal,Math.sin(elevation)*segment.length,Math.cos(azimuth)*horizontal));
      let clearance=foot?.055:.045;
      if(foot){
        const toe=limb.toe.clone().applyQuaternion(limb.soleQ.clone().invert()).applyQuaternion(q);
        clearance=Math.max(clearance,floor(target.x+toe.x,target.z+toe.z)-floor(target.x,target.z)-toe.y+.003);
      }
      swing(lower,end,target,clearance);
      orient(end,q);
    }
  }

  return fraction=>{
    let i=0;
    while(i<times.length-2 && fraction>times[i+1])i++;
    const t=(fraction-times[i])/(times[i+1]-times[i]);
    // Ease entry and settling, keeping motion through the supporting poses.
    const blend=i===0?t*t*(2-t):i===times.length-2?t*(1+t-t*t):t;
    const a=poses[i],b=poses[i+1];
    for(let j=0;j<joints.length;j++)joints[j].quaternion.slerpQuaternions(a.q[j],b.q[j],blend);
    hip.position.lerpVectors(a.p,b.p,blend);
    if(i===0 && fraction>0)gather(startContacts,sideContacts,arcs[0],blend);
    if(i===1)gather(sideContacts,kneelContacts,arcs[1],blend);
    if(fraction>=times[1] && fraction<=times[2])handOnGround();
    if(fraction>=times[2] && fraction<1)boot(lead,lead.ankle,0,false);
    if(i===2){
      const pitch=T.MathUtils.lerp(-.93,-.98,blend);
      boot(brace,rearAnkle(.72,pitch,0),pitch,true);
    }
  };
}
