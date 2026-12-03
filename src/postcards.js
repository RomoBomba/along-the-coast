import {PerspectiveCamera, MathUtils, Vector3, Quaternion} from 'three';
import {makeAlbum,printName} from './postcard-album.js';
import {addCard} from './postcard-storage.js';

const width=1376, height=774;
const cameraSpeed=4;
const byId=id=>document.getElementById(id);

function makePrint(frame,place,light) {
  const paper=document.createElement('canvas');
  paper.width=1440;
  paper.height=960;
  const ink=paper.getContext('2d');
  ink.fillStyle='#f6efdb';
  ink.fillRect(0,0,paper.width,paper.height);
  ink.drawImage(frame,32,32,width,height);
  ink.fillStyle='#655f50';
  ink.font='600 17px "Segoe UI", sans-serif';
  ink.fillText(light.toLocaleUpperCase('ru'),46,849);
  ink.fillStyle='#233f38';
  ink.font='italic 62px Georgia, serif';
  const titleWidth=ink.measureText(place).width;
  if(titleWidth>1050)ink.font='italic '+Math.floor(62*1050/titleWidth)+'px Georgia, serif';
  ink.fillText(place,42,921);
  // The repeated waves and circular sunset form the printed postmark.
  ink.save();
  ink.translate(1225,876);
  ink.rotate(-.07);
  ink.strokeStyle=ink.fillStyle='#557269';
  ink.lineWidth=2;
  for(let i=0;i<3;i++){
    ink.beginPath();
    ink.moveTo(40,i*10-10);
    for(let j=0;j<3;j++)ink.bezierCurveTo(53+j*38,i*10-19,64+j*38,i*10,78+j*38,i*10-10);
    ink.stroke();
  }
  ink.beginPath();ink.arc(0,0,49,0,2*Math.PI);ink.stroke();
  ink.beginPath();ink.arc(0,0,44,0,2*Math.PI);ink.stroke();
  ink.textAlign='center';
  ink.font='bold 11px Georgia, serif';
  ink.fillText('ВДОЛЬ',0,-20);
  ink.fillText('БЕРЕГА',0,28);
  ink.beginPath();ink.arc(0,5,14,Math.PI,2*Math.PI);
  ink.moveTo(-25,5);ink.lineTo(25,5);ink.moveTo(-16,11);ink.lineTo(16,11);ink.stroke();
  ink.restore();
  return paper;
}

export function makePostcards({renderer,prepare,suspend,draw,moveCamera,resize,leave}){
  const app=byId('app'), dialog=byId('photo-dialog'), canvas=renderer.domElement;
  const shutter=byId('photo-shoot'), print=byId('photo-print'), save=byId('photo-save');
  const keep=byId('photo-keep');
  const cameraButton=byId('photo-open');
  const zooms=[...dialog.querySelectorAll('[data-zoom]')];
  const view=new PerspectiveCamera(52,16/9,.065,2200);
  view.rotation.order='YXZ';
  const keys=new Set();
  const cameraKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE']);
  const origin=new Vector3(), initialRotation=new Quaternion(), offset=new Vector3();
  let phase='', dirty=true, busy=false, serial=0, url='', place='', light='';
  let pointer=null, pointerX=0, pointerY=0, panning=false;
  let original=null, savedId=null, albumLink=false, capturedAt=0;
  const album=makeAlbum({
    onOpen(){release();if(!phase)suspend();updateCameraButton();},
    onClose(){
      if(!phase){
        leave();
        if(app.dataset.mode==='ride')app.focus({preventScroll:true});
      }
      else if(phase==='review' && savedId===null){resetKeep();notice('');}
    },
    onDeleted(id){
      if(savedId===id){savedId=null;updateCameraButton();}
    }
  });

  function updateCameraButton(){
    let reason='';
    if(app.dataset.mode==='intro')reason='Начни поездку, чтобы снять открытку';
    else if(app.dataset.mode==='pause')reason='Продолжи поездку, чтобы снять открытку';
    else if(phase==='review' && savedId===null)reason='Закрой коллекцию, чтобы вернуться к текущему снимку';
    cameraButton.disabled=Boolean(reason);
    cameraButton.title=reason || 'Снять открытку (P)';
  }
  function resetKeep(){
    keep.disabled=false;
    albumLink=savedId!==null;
    keep.textContent=albumLink?'Открыть коллекцию':'В коллекцию';
  }
  async function keepPrint(){
    if(albumLink){album.open();return;}
    if(keep.disabled || !original || phase!=='review')return;
    const revision=serial, png=original;
    keep.disabled=true;notice('');
    try{
      const thumb=document.createElement('canvas');
      thumb.width=384;thumb.height=216;
      thumb.getContext('2d').drawImage(print,32,32,width,height,0,0,thumb.width,thumb.height);
      const metadata={place,light,created:capturedAt};
      metadata.thumb=await new Promise(resolve=>thumb.toBlob(resolve,'image/jpeg',.84));
      if(!metadata.thumb)throw new Error('Thumbnail encoding failed');
      const id=await addCard(metadata,png);
      if(revision!==serial)return;
      savedId=id;albumLink=true;keep.textContent='Открыть коллекцию';
      notice(id===null?'Коллекция полна. Удали открытку, чтобы добавить эту.':'Открытка в коллекции.');
    }catch{
      if(revision===serial)notice('Сохранить в коллекцию не удалось. Можно скачать PNG.');
    }finally{
      if(revision===serial)keep.disabled=false;
    }
  }

  function notice(message=''){
    byId('photo-notice').textContent=message;
    byId('photo-notice').hidden=!message;
  }
  function release(){
    keys.clear();
    releasePointer();
  }
  function releasePointer(){
    if(pointer!==null && canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
    pointer=null;
  }
  function discard(){
    print.removeAttribute('src');save.removeAttribute('href');
    if(url)URL.revokeObjectURL(url);
    url='';original=null;savedId=null;resetKeep();
  }
  function show(next){
    release();notice();
    phase=next;
    if(next)app.dataset.photo=next;
    else delete app.dataset.photo;
    dialog.hidden=!next;
    byId('photo-tools').hidden=next!=='compose';
    byId('photo-actions').hidden=byId('photo-review').hidden=next!=='review';
    dirty=true;
  }
  function zoom(factor){
    view.zoom=factor;view.updateProjectionMatrix();dirty=true;
    for(const button of zooms)button.setAttribute('aria-pressed',String(Number(button.dataset.zoom)===factor));
  }
  function compose(){
    show('compose');
    album.close();
    shutter.focus({preventScroll:true});
  }
  function open(){
    if(phase)return;
    const info=prepare(view);
    if(!info)return;
    origin.copy(view.position);initialRotation.copy(view.quaternion);
    place=info.place;light=info.light;
    byId('photo-place').textContent=place;
    zoom(1);compose();resize();
  }
  function close(){
    album.close();
    if(!phase)return;
    serial++;busy=false;shutter.disabled=false;
    discard();show('');leave();app.focus({preventScroll:true});
  }
  function retake(){
    serial++;
    discard();compose();
  }
  async function shoot(){
    if(phase!=='compose' || busy)return;
    const shot=++serial;
    capturedAt=Date.now();
    busy=shutter.disabled=true;
    try{
      let paper;
      try{
        renderer.setPixelRatio(1);
        renderer.setSize(width,height,false);
        draw(view);
        // Copy the WebGL framebuffer synchronously before the browser discards it.
        paper=makePrint(canvas,place,light);
      }finally{resize();dirty=true;}
      const blob=await new Promise(resolve=>paper.toBlob(resolve,'image/png'));
      if(shot!==serial)return;
      if(!blob)throw new Error('PNG encoding failed');
      url=URL.createObjectURL(blob);
      print.src=url;print.alt='Фотооткрытка — '+place+', '+light;
      await print.decode();
      if(shot!==serial)return;
      original=blob;save.href=url;save.download=printName(place,light);
      show('review');keep.focus({preventScroll:true});
    }catch{
      if(shot===serial){discard();notice('Не удалось создать открытку. Попробуй снять ещё раз.');}
    }finally{
      if(shot===serial){busy=shutter.disabled=false;}
    }
  }
  function turn(dx,dy){
    view.rotation.y+=dx/view.zoom;
    view.rotation.x=MathUtils.clamp(view.rotation.x+dy/view.zoom,-1.45,1.45);
    dirty=true;
  }
  function translate(right,up,forward){
    const yaw=view.rotation.y, sin=Math.sin(yaw), cos=Math.cos(yaw);
    offset.set(right*cos-forward*sin,up,-right*sin-forward*cos);
    // Keep the camera inside the scenery loaded around the frozen ride.
    offset.add(view.position).sub(origin).clampLength(0,100).add(origin).sub(view.position);
    moveCamera(view.position,offset);
    dirty=true;
  }
  function axis(positive,negative){return Number(keys.has(positive))-Number(keys.has(negative));}
  canvas.addEventListener('pointerdown',event=>{
    if(phase!=='compose' || pointer!==null || (event.button!==0 && event.button!==2))return;
    panning=event.button===2;
    pointer=event.pointerId;pointerX=event.clientX;pointerY=event.clientY;
    canvas.setPointerCapture(pointer);event.preventDefault();
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==pointer)return;
    const dx=(event.clientX-pointerX)/Math.max(1,canvas.clientHeight);
    const dy=(event.clientY-pointerY)/Math.max(1,canvas.clientHeight);
    if(panning)translate(-dx*6/view.zoom,dy*6/view.zoom,0);
    else turn(dx*1.5,-dy*1.5);
    pointerX=event.clientX;pointerY=event.clientY;
  });
  canvas.addEventListener('lostpointercapture',event=>{if(pointer===event.pointerId)pointer=null;});
  canvas.addEventListener('contextmenu',event=>{if(phase==='compose')event.preventDefault();});
  for(const name of ['pointerup','pointercancel'])canvas.addEventListener(name,event=>{if(pointer===event.pointerId)releasePointer();});
  canvas.addEventListener('wheel',event=>{
    if(phase!=='compose' || event.ctrlKey)return;
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
    const distance=MathUtils.clamp(-event.deltaY*unit*.018,-5,5);
    translate(0,Math.sin(view.rotation.x)*distance,Math.cos(view.rotation.x)*distance);
  },{passive:false});
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  cameraButton.onclick=()=>{if(phase==='review')retake();else open();};
  byId('photo-close').onclick=close;
  byId('photo-retake').onclick=retake;
  keep.onclick=keepPrint;
  shutter.onclick=shoot;
  for(const button of zooms)button.onclick=event=>{
    zoom(Number(button.dataset.zoom));
    if(event.detail)shutter.focus({preventScroll:true});
  };

  return {
    open,close,get active(){return !!phase || album.active;},invalidate(){dirty=true;},
    keyup(code){keys.delete(code);},
    keydown(event){
      if(album.active)return;
      if(event.code==='Escape' || event.code==='KeyP'){event.preventDefault();if(!event.repeat)close();}
      else if(phase==='compose' && cameraKeys.has(event.code)){event.preventDefault();keys.add(event.code);}
      else if(phase==='compose' && event.code==='KeyR'){
        event.preventDefault();
        if(!event.repeat){release();view.position.copy(origin);view.quaternion.copy(initialRotation);zoom(1);}
      }
      else if(phase==='compose' && event.code==='Enter' && ![byId('photo-close'),...zooms].includes(event.target)){
        event.preventDefault();if(!event.repeat)shoot();
      }else if(event.code==='Tab'){
        const items=[...dialog.querySelectorAll('button:not(:disabled),a[href]')].filter(el=>el.getClientRects().length);
        const end=event.shiftKey?0:items.length-1;
        if(document.activeElement===items[end]){
          event.preventDefault();items[items.length-1-end].focus();
        }
      }
    },
    frame(dt){
      if(phase!=='compose' || album.active)return;
      const dx=axis('ArrowLeft','ArrowRight'), dy=axis('ArrowUp','ArrowDown');
      if(dx || dy)turn(dx*dt*1.5,dy*dt*1.1);
      const right=axis('KeyD','KeyA'), up=axis('KeyE','KeyQ'), forward=axis('KeyW','KeyS');
      if(right || up || forward){
        const step=cameraSpeed*dt/Math.hypot(right,up,forward);
        translate(right*step,up*step,forward*step);
      }
      if(dirty){draw(view);dirty=false;}
    }
  };
}
