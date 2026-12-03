import * as T from 'three';

export const point = bone => bone.getWorldPosition(new T.Vector3());
export const rotation = bone => bone.getWorldQuaternion(new T.Quaternion());

export function setWorldRotation(bone,q) {
  bone.quaternion.copy(rotation(bone.parent).invert().multiply(q));
  bone.updateWorldMatrix(false,true);
}

export function aim(bone,child,target) {
  const pivot=point(bone);
  const current=point(child).sub(pivot).normalize();
  const wanted=target.clone().sub(pivot).normalize();
  const turn=new T.Quaternion().setFromUnitVectors(current,wanted);
  setWorldRotation(bone,turn.multiply(rotation(bone)));
}

// Two rigid bone lengths and a bend direction determine the elbow (or knee).
export function bendLimb(upper,lower,end,target,bend) {
  const origin=point(upper), joint=point(lower);
  const a=origin.distanceTo(joint), b=joint.distanceTo(point(end));
  const forward=target.clone().sub(origin).normalize();
  const d=T.MathUtils.clamp(target.distanceTo(origin),Math.abs(a-b)+.0001,a+b-.0001);
  const along=(a*a-b*b+d*d)/(2*d);
  const out=bend.clone().addScaledVector(forward,-forward.dot(bend)).normalize();
  const middle=origin.addScaledVector(forward,along).addScaledVector(out,Math.sqrt(Math.max(0,a*a-along*along)));
  aim(upper,lower,middle);
  aim(lower,end,target);
}

export function basis(forward,across) {
  const x=across.clone().addScaledVector(forward,-across.dot(forward)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,forward,x.clone().cross(forward)));
}
