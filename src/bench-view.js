// The player orbits the bench independently of the seated character's heading.
export function makeBenchView(canvas,canLook) {
  const view={yaw:.96,pitch:.13};
  let desiredYaw=view.yaw,desiredPitch=view.pitch;
  let drag=null;
  function turn(dx,dy) {
    desiredYaw+=dx;
    desiredPitch=Math.max(-.20,Math.min(.95,desiredPitch+dy));
  }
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
  return Object.assign(view,{
    release,
    reset(){release();view.yaw=desiredYaw=.96;view.pitch=desiredPitch=.13;},
    update(dt,horizontal,vertical) {
      if(!canLook()){release();return;}
      turn(horizontal*1.9*dt,vertical*1.15*dt);
      const blend=1-Math.exp(-18*dt);
      view.yaw+=(desiredYaw-view.yaw)*blend;
      view.pitch+=(desiredPitch-view.pitch)*blend;
    },
  });
}
