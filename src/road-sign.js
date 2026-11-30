import * as T from 'three';
import {boxObstacle} from './collision.js';
import {surfaceHeightAt} from './road-surface.js';

const directionPlate={width:2.65,bottom:1.33,top:2.11,depth:.09,offset:.102};

export function roadSign(type,x,distance,yaw,direction=false){
  const plate=direction ? directionPlate : {
    width:type==='noEntry' ? .64 : .60, top:type==='noEntry'?2.39:2.35,
    bottom:type==='noEntry'?1.75:1.73, depth:.06, offset:.023,
  };
  const floor=surfaceHeightAt(x,distance);
  const pole=boxObstacle(x,distance,direction ? .11 : .075,direction ? .11 : .055,yaw);
  const board=boxObstacle(x+plate.offset*Math.sin(yaw),distance-plate.offset*Math.cos(yaw),plate.width,plate.depth,yaw);
  return {...pole,kind:'sign-pole',id:type+':'+distance+':'+x,signType:type,direction,plate,yaw,height:plate.top,top:floor+plate.top,
    board:{...board,kind:'sign-panel',bottom:floor+plate.bottom,top:floor+plate.top,overhead:true}};
}

// The source GLBs and the two faces of a route board all keep the pole foot as their pivot.
export function makeSignView(parts){
  const prototypes=new Map();
  function box(group,color,w,h,d,y,z){
    const [geometry,source]=parts.concrete[0],material=source.clone();
    material.color.set(color);
    const mesh=new T.Mesh(geometry,material);
    mesh.scale.set(w,h,d);mesh.position.set(0,y,z);
    mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  }
  return sign=>{
    if(!prototypes.has(sign.signType)){
      const group=new T.Group();
      if(sign.direction){
        const p=directionPlate;
        box(group,'#81786b',.11,1.82,.11,.91,0);
        box(group,'#54605b',p.width,p.top-p.bottom,p.depth,1.72,p.offset);
        const [geometry,material]=parts[sign.signType][0];
        const face=new T.Mesh(geometry,material);
        face.position.set(0,1.72,.153);face.scale.set(2.61,.74,1);group.add(face);
      }else{
        for(const [geometry,material,,matrix] of parts[sign.signType]){
          const mesh=new T.Mesh(geometry,material);
          if(matrix)mesh.applyMatrix4(matrix);
          mesh.receiveShadow=true;group.add(mesh);
        }
      }
      prototypes.set(sign.signType,group);
    }
    return prototypes.get(sign.signType).clone();
  };
}

const up=new T.Vector3(0,1,0),normal=new T.Vector3(),corner=new T.Vector3();
const tilt=new T.Quaternion(),twist=new T.Quaternion();

// First match the cross-slope to the width of the plate, then tip it until
// its lowest corner touches the actual verge. The foot stays on the ground.
function settledPose(post,state,axis){
  const {x,s,dx,ds,floorAngle}=state, floor=surfaceHeightAt(x,s);
  const plate=post.plate, half=plate.width/2, mid=(plate.top+plate.bottom)/2;
  const cx=x+dx*mid, cs=s+ds*mid;
  const across=(surfaceHeightAt(cx+ds*half,cs-dx*half)-surfaceHeightAt(cx-ds*half,cs+dx*half))/(2*half);
  const along=Math.tan(Math.PI/2-floorAngle);
  normal.set(-along*dx-across*ds,1,along*ds-across*dx).normalize();
  normal.applyQuaternion(tilt.setFromAxisAngle(axis,-floorAngle));
  const delta=Math.atan2(normal.x,normal.z)-post.yaw;
  const roll=.5*Math.atan2(Math.sin(2*delta),Math.cos(2*delta));
  const lowFace=plate.offset-(Math.cos(delta-roll)>0?1:-1)*plate.depth/2;
  twist.setFromAxisAngle(up,post.yaw+roll);
  let lo=floorAngle-.65,hi=floorAngle+.65;
  // A road edge can change grade within a single plate. Bracket contact
  // instead of extrapolating the slope from the first corner sampled.
  for(let fit=0;fit<10;fit++){
    const angle=(lo+hi)/2;
    tilt.setFromAxisAngle(axis,angle).multiply(twist);
    let touch=Infinity;
    for(const edge of [-half,half])for(const y of [plate.top,plate.bottom]){
      corner.set(edge,y,lowFace).applyQuaternion(tilt);
      const ground=surfaceHeightAt(x+corner.x,s-corner.z);
      touch=Math.min(touch,floor+post.halfDepth*Math.sin(floorAngle)+corner.y-ground);
    }
    if(touch<0)hi=angle;else lo=angle;
  }
  const angle=(lo+hi)/2;
  return {x,s,floor,roll,correction:angle-floorAngle};
}

export function drawSign(slot,state){
  const {mesh,post,start,axis}=slot;
  mesh.position.set(post.x,post.top-post.height,start-post.distance);
  mesh.rotation.set(0,post.yaw,0);
  if(!state)return;
  const {dx,ds,angle}=state;
  axis.set(-ds,0,-dx);
  if(state.kind==='flex'){
    mesh.quaternion.premultiply(tilt.setFromAxisAngle(axis,angle));
    return;
  }
  let pose=state.signPose;
  if(!pose || pose.x!==state.x || pose.s!==state.s)pose=state.signPose=settledPose(post,state,axis);
  const t=T.MathUtils.smoothstep(state.age/state.foldTime,0,1);
  mesh.quaternion.setFromAxisAngle(axis,angle+t*pose.correction)
    .multiply(twist.setFromAxisAngle(up,post.yaw+t*pose.roll));
  mesh.position.set(pose.x,pose.floor+post.halfDepth*Math.sin(angle),start-pose.s);
}
