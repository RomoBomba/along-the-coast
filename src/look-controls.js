export function bindLookDrag(canvas,canLook,turn) {
  let drag=null;
  function release(){
    if(!drag)return;
    const {id}=drag;drag=null;
    if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    canvas.classList.remove('dragging');
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!canLook() || e.button!==0 || drag)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    e.preventDefault();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId)return;
    if(!canLook()){release();return;}
    const sensitivity=4/Math.max(360,canvas.clientHeight);
    turn((drag.x-e.clientX)*sensitivity,(e.clientY-drag.y)*sensitivity);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    canvas.addEventListener(type,e=>{if(e.pointerId===drag?.id)release();});
  window.addEventListener('blur',release);
  return {release,get active(){return drag!==null;}};
}

// Orbit a seated character independently of their heading.
export function makeSeatView(canvas,canLook) {
  const view={yaw:.96,pitch:.13};
  let desiredYaw=view.yaw,desiredPitch=view.pitch;
  function turn(dx,dy) {
    desiredYaw+=dx;
    desiredPitch=Math.max(-.20,Math.min(.95,desiredPitch+dy));
  }
  const {release}=bindLookDrag(canvas,canLook,turn);
  return Object.assign(view,{
    release,
    reset(yaw=.96,pitch=.13){release();view.yaw=desiredYaw=yaw;view.pitch=desiredPitch=pitch;},
    update(dt,horizontal,vertical) {
      if(!canLook()){release();return;}
      turn(horizontal*1.9*dt,vertical*1.15*dt);
      const blend=1-Math.exp(-18*dt);
      view.yaw+=(desiredYaw-view.yaw)*blend;
      view.pitch+=(desiredPitch-view.pitch)*blend;
    },
  });
}

// On foot the view follows a bounded neck rotation relative to the body.
export function makeHeadView(canvas,canLook) {
  const view={yaw:0,pitch:0},rad=Math.PI/180;
  let targetYaw=0,targetPitch=0;
  function turn(dx,dy){
    targetYaw=Math.max(-65*rad,Math.min(65*rad,targetYaw+dx));
    targetPitch=Math.max(-42*rad,Math.min(34*rad,targetPitch+dy));
  }
  const drag=bindLookDrag(canvas,canLook,(dx,dy)=>turn(dx,-dy));
  return Object.assign(view,{
    reset(){
      drag.release();
      view.yaw=view.pitch=targetYaw=targetPitch=0;
    },
    update(dt,horizontal,vertical){
      if(!canLook()){drag.release();horizontal=vertical=0;}
      const looking=drag.active || horizontal!==0 || vertical!==0;
      if(looking)turn(horizontal*1.6*dt,vertical*1.2*dt);
      else targetYaw=targetPitch=0;
      const blend=1-Math.exp(-(looking?12:5.5)*dt);
      view.yaw+=(targetYaw-view.yaw)*blend;
      view.pitch+=(targetPitch-view.pitch)*blend;
      // A second drag can start while the head is still returning to centre.
      if(!looking){targetYaw=view.yaw;targetPitch=view.pitch;}
    },
  });
}
