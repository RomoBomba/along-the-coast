import * as T from 'three';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const identity=new T.Quaternion(),up=V(0,1,0);
export class Dynamics{
  constructor(A){
    this.A=A;this.owned=[];this.bodies=[];this.joints=[];
    const config=new A.btDefaultCollisionConfiguration(),dispatcher=new A.btCollisionDispatcher(config);
    this.world=new A.btDiscreteDynamicsWorld(dispatcher,new A.btDbvtBroadphase(),new A.btSequentialImpulseConstraintSolver(),config);
    this.v=new A.btVector3(0,0,0);this.q=new A.btQuaternion(0,0,0,1);this.t=new A.btTransform();
    this.world.setGravity(this.vector(V(0,-9.81,0)));
    this.world.getSolverInfo().set_m_numIterations(20);
  }
  own(value){this.owned.push(value);return value;}
  vector(v){this.v.setValue(v.x,v.y,v.z);return this.v;}
  transform(p,q,target=this.t){
    target.setIdentity();target.setOrigin(this.vector(p));
    this.q.setValue(q.x,q.y,q.z,q.w);target.setRotation(this.q);return target;
  }
  box(w,h,d){const s=this.own(new this.A.btBoxShape(this.vector(V(w/2,h/2,d/2))));s.setMargin(.012);return s;}
  capsule(radius,length){return this.own(new this.A.btCapsuleShape(radius,Math.max(.008,length-2*radius)));}
  compound(parts){
    const shape=this.own(new this.A.btCompoundShape());
    for(const [child,x,y,z] of parts)shape.addChildShape(this.transform(V(x,y,z),identity),child);
    return shape;
  }
  body(shape,mass,p,q,group,mask,kinematic=false){
    const A=this.A,motion=this.own(new A.btDefaultMotionState(this.transform(p,q)));
    this.v.setValue(0,0,0);if(mass)shape.calculateLocalInertia(mass,this.v);
    const info=new A.btRigidBodyConstructionInfo(mass,motion,shape,this.v);
    const body=this.own(new A.btRigidBody(info));A.destroy(info);
    body.setFriction(.76);body.setRestitution(.035);body.setDamping(.12,.48);
    if(kinematic){body.setCollisionFlags(body.getCollisionFlags()|2);body.setActivationState(4);}
    if(mass){body.setCcdMotionThreshold(.08);body.setCcdSweptSphereRadius(.055);}
    this.world.addRigidBody(body,group,mask);this.bodies.push(body);return body;
  }
  move(body,p,q){const t=this.transform(p,q);body.setWorldTransform(t);body.getMotionState().setWorldTransform(t);this.world.updateSingleAabb(body);}
  read(body,p,q){
    const t=body.getWorldTransform(),o=t.getOrigin(),r=t.getRotation();
    p.set(o.x(),o.y(),o.z());q.set(r.x(),r.y(),r.z(),r.w());
  }
  velocity(body,v,w){body.setLinearVelocity(this.vector(v));body.setAngularVelocity(this.vector(w));}
  joint(parent,child,pivot,axes,lo,hi){
    const A=this.A;
    const frame=seg=>{
      const inv=seg.q.clone().invert();
      const p=pivot.clone().sub(seg.p).applyQuaternion(inv);
      return this.transform(p,inv.multiply(axes),new A.btTransform());
    };
    const f=frame(parent),g=frame(child);
    const joint=this.own(new A.btGeneric6DofConstraint(parent.body,child.body,f,g,true));
    A.destroy(f);A.destroy(g);
    joint.setLinearLowerLimit(this.vector(V()));joint.setLinearUpperLimit(this.vector(V()));
    joint.setAngularLowerLimit(this.vector(lo));joint.setAngularUpperLimit(this.vector(hi));
    this.world.addConstraint(joint,true);this.joints.push(joint);
  }
  reset(){
    for(const j of this.joints)this.world.removeConstraint(j);
    for(const b of this.bodies)this.world.removeRigidBody(b);
    for(let i=this.owned.length-1;i>=0;i--)this.A.destroy(this.owned[i]);
    this.owned=[];this.bodies=[];this.joints=[];
  }
}

export function ejection(normal,incoming,closing){
  const n=normal.clone();n.y=0;n.normalize();
  const tangent=incoming.clone().addScaledVector(n,-incoming.dot(n));
  const launch=tangent.multiplyScalar(.48).addScaledVector(n,Math.min(7.7,2.4+.16*closing));
  launch.y=Math.min(4.4,2.45+.060*closing);
  return launch;
}

export function releaseRider(physics,scene,model,velocity,normal){
  scene.attach(model);model.updateMatrixWorld(true);
  const bone=name=>model.getObjectByName('Bip01_'+name);
  const pos=b=>b.getWorldPosition(V());
  const worldQ=b=>b.getWorldQuaternion(new T.Quaternion());
  const segments=[],pelvis=bone('Pelvis'),originalHip=pelvis.position.clone();
  const fingers=[];
  model.traverse(b=>{if(b.isBone && /_Finger/.test(b.name))fingers.push([b,b.quaternion.clone()]);});
  function segment(name,end,radius,mass,start=pos(bone(name))){
    const b=bone(name),direction=end.clone().sub(start);
    const p=start.clone().lerp(end,.5),q=new T.Quaternion().setFromUnitVectors(up,direction.clone().normalize());
    const body=physics.body(physics.capsule(radius,direction.length()+radius*.58),mass,p,q,8,1|2|8);
    const inverse=q.clone().invert();
    const seg={b,body,p,q,start,end,offset:pos(b).sub(p).applyQuaternion(inverse),
      bind:inverse.clone().multiply(worldQ(b))};
    segments.push(seg);return seg;
  }
  function link(a,b,p,lo,hi,axes=identity){physics.joint(a,b,p,axes,V(...lo),V(...hi));}
  function hinge(a,b,p,maxBend){
    const first=a.end.clone().sub(a.start).normalize(),second=b.end.clone().sub(b.start).normalize();
    const axis=first.clone().cross(second).normalize(),bend=first.angleTo(second);
    const axes=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(axis,first,axis.clone().cross(first)));
    link(a,b,p,[-Math.max(.06,bend-.05),-.13,-.11],[Math.max(.08,maxBend-bend),.13,.11],axes);
  }
  const waist=pos(bone('Spine1')),neck=pos(bone('Neck')),head=pos(bone('Head'));
  const hip=segment('Pelvis',waist,.14,13,pos(pelvis).add(V(0,-.07,0)));
  const chest=segment('Spine1',neck,.164,22);
  const skull=segment('Head',head.clone().add(V(0,.15,-.025)),.106,5);
  link(hip,chest,waist,[-.46,-.36,-.30],[.38,.36,.30]);
  link(chest,skull,head,[-.43,-.5,-.35],[.37,.5,.35]);
  for(const side of ['L_','R_']){
    const joint=name=>pos(bone(side+name));
    const arm=segment(side+'UpperArm',joint('Forearm'),.058,2.4);
    const elbow=segment(side+'Forearm',joint('Hand'),.052,1.65);
    const hand=segment(side+'Hand',joint('Finger2').lerp(joint('Finger22'),.45),.048,.48);
    link(chest,arm,arm.start,[-1.28,-.85,-1.15],[1.28,.85,1.15]);
    hinge(arm,elbow,elbow.start,2.52);
    link(elbow,hand,hand.start,[-.48,-.30,-.42],[.48,.30,.42]);
    const thigh=segment(side+'Thigh',joint('Calf'),.09,7.8);
    const shin=segment(side+'Calf',joint('Foot'),.068,3.8);
    const boot=segment(side+'Foot',joint('Toe0'),.065,1.35);
    link(hip,thigh,thigh.start,[-1.12,-.52,-.65],[.80,.52,.65]);
    hinge(thigh,shin,shin.start,2.58);
    link(shin,boot,boot.start,[-.40,-.18,-.21],[.44,.18,.21]);
  }
  const spin=up.clone().cross(normal).multiplyScalar(2.55);
  spin.y=normal.x*.65+.68;
  spin.z+=normal.z*.46;
  for(const seg of segments){
    const lever=seg.p.clone().sub(hip.p),local=spin.clone().cross(lever);
    const v=velocity.clone().add(local),w=spin.clone();
    const side=seg.b.name.includes('_L_')?'L_':'R_';
    const leading=side===(normal.x<0?'R_':'L_');
    // One arm braces first. Curl the forearm about its anatomical hinge
    // and carry the wrist with it, without pulling the elbow out of its socket.
    if(/Forearm|Hand/.test(seg.b.name)){
      const upper=segments.find(s=>s.b===bone(side+'UpperArm')),lower=segments.find(s=>s.b===bone(side+'Forearm'));
      const bend=upper.end.clone().sub(upper.start).cross(lower.end.clone().sub(lower.start))
        .normalize().multiplyScalar(leading?4.8:2.1);
      w.add(bend);v.add(bend.cross(seg.p.clone().sub(lower.start)));
    }
    if(seg.b.name.includes('Foot'))v.y+=leading?-.66:.25;
    physics.velocity(seg.body,v,w);
  }
  let clearOfBike=false;
  const rotation=new T.Quaternion(),parentRotation=new T.Quaternion(),pivot=V();
  return {
    hip:hip.p,
    speed:()=>hip.body.getLinearVelocity().length(),
    pushOff(direction){
      for(const {body} of segments){
        body.activate(true);
        const v=body.getLinearVelocity();
        body.setLinearVelocity(physics.vector(pivot.set(v.x(),v.y(),v.z()).add(direction)));
      }
    },
    allowBikeContact(bikeCenter){
      if(clearOfBike || Math.hypot(hip.p.x-bikeCenter.x,hip.p.z-bikeCenter.z)<2.05)return;
      for(const {body} of segments){
        physics.world.removeRigidBody(body);physics.world.addRigidBody(body,8,1|2|4|8);
      }
      clearOfBike=true;
    },
    update(age,rest){
      for(const seg of segments){
        physics.read(seg.body,seg.p,seg.q);
        const b=seg.b;b.parent.updateWorldMatrix(true,false);
        if(seg===hip)b.position.copy(b.parent.worldToLocal(pivot.copy(seg.offset).applyQuaternion(seg.q).add(seg.p)));
        b.parent.getWorldQuaternion(parentRotation);
        b.quaternion.copy(parentRotation.invert()).multiply(rotation.copy(seg.q).multiply(seg.bind));
        b.updateMatrix();
      }
      const open=T.MathUtils.smoothstep(age,0,.19)*.86;
      for(const [f,q] of fingers)f.quaternion.slerpQuaternions(q,rest.get(f),open);
    },
    restore(){pelvis.position.copy(originalHip);model.removeFromParent();}
  };
}
