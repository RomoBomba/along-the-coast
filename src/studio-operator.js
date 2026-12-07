import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { point, rotation, setWorldRotation, bendLimb, basis } from './rig-pose.js';

function glance(time,start,turn,hold,back){
  return T.MathUtils.smootherstep(time,start,start+turn)-
    T.MathUtils.smootherstep(time,start+turn+hold,start+turn+hold+back);
}

export function makeStudioOperator(template,seat,start,contacts){
  const root=new T.Group();
  root.name='Studio operator';
  const body=clone(template.scene.getObjectByName('Pedestrian'));
  root.add(body);
  body.rotation.y=Math.PI;
  const joint=name=>body.getObjectByName('Bip01_'+name);
  // Calibrate in chair-local metres. The top of the cushion is .582 and the rug is .062.
  body.position.set(0,.706-point(joint('Pelvis')).y,.012);
  body.updateMatrixWorld(true);
  for(const [side,sign] of [['R',1],['L',-1]]){
    const limb=name=>joint(side+'_'+name);
    const foot=limb('Foot'),footRest=rotation(foot);
    bendLimb(limb('Thigh'),limb('Calf'),foot,new T.Vector3(sign*.136,.165,-.405),new T.Vector3(sign*.07,0,-1));
    setWorldRotation(foot,footRest);

    const hand=limb('Hand'),along=point(limb('Finger2')).sub(point(hand));
    const across=point(limb('Finger1')).sub(point(limb('Finger4')));
    const palm=basis(along.normalize(),across).invert().multiply(rotation(hand));
    // Let the palms follow the slope of the thighs, clear of the desk lip.
    bendLimb(limb('UpperArm'),limb('Forearm'),hand,new T.Vector3(sign*.145,.753,-.128),new T.Vector3(sign*.20,-.68,.64));
    const ahead=new T.Vector3(-sign*.11,-.33,-1).normalize();
    setWorldRotation(hand,basis(ahead,new T.Vector3(-sign,0,0)).multiply(palm));
  }
  const head=joint('Head'), rest=head.quaternion.clone();
  const vertical=new T.Vector3(0,1,0).applyQuaternion(rotation(head).invert());
  const turn=new T.Quaternion();
  root.position.set(seat.x,seat.y,start-seat.s);
  root.rotation.y=seat.yaw;
  const target={root,body,id:'m002',seated:true,x:seat.x,s:seat.s,occupant:seat.occupant};
  contacts.targets.add(target);
  return {
    root,
    update(time,x,s){
      root.visible=(x-seat.x)**2+(s-seat.s)**2<45**2;
      if(!root.visible || target.busy)return;
      const t=time%23;
      const angle=.29*glance(t,3.8,.85,1.35,1.1)-.37*glance(t,14.2,1.12,1.04,1.32);
      head.quaternion.copy(rest).multiply(turn.setFromAxisAngle(vertical,angle));
    },
    dispose(){
      contacts.targets.delete(target);
      root.removeFromParent();
      body.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.skeleton.dispose();});
    },
  };
}
