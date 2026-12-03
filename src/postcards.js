import {PerspectiveCamera, MathUtils} from 'three';
import {makeAlbum,printName} from './postcard-album.js';
import {addCard} from './postcard-storage.js';

const width=1376, height=774;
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

export function makePostcards({renderer,prepare,suspend,draw,resize,leave}){
  const app=byId('app'), dialog=byId('photo-dialog'), canvas=renderer.domElement;
  const shutter=byId('photo-shoot'), print=byId('photo-print'), save=byId('photo-save');
  const keep=byId('photo-keep');
  const zooms=[...dialog.querySelectorAll('[data-zoom]')];
  const view=new PerspectiveCamera(52,16/9,.065,2200);
  view.rotation.order='YXZ';
  const arrows=new Set();
  const arrowCodes=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  let phase='', dirty=true, busy=false, serial=0, url='', place='', light='';
  let pointer=null, pointerX=0, pointerY=0;
  let original=null, savedId=null, albumLink=false, capturedAt=0;
  const album=makeAlbum({
    onOpen(){release();if(!phase)suspend();},
    onClose(){
      if(!phase){
        leave();
        if(app.dataset.mode==='ride')app.focus({preventScroll:true});
      }
      else if(phase==='review' && savedId===null){resetKeep();notice('');}
    },
    onDeleted(id){if(savedId===id)savedId=null;}
  });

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
    arrows.clear();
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
  function open(){
    if(phase)return;
    const info=prepare(view);
    if(!info)return;
    place=info.place;light=info.light;
    byId('photo-place').textContent=place;
    zoom(1);show('compose');resize();
    shutter.focus({preventScroll:true});
  }
  function close(){
    album.close();
    if(!phase)return;
    serial++;busy=false;shutter.disabled=false;
    discard();show('');leave();app.focus({preventScroll:true});
  }
  function retake(){
    serial++;
    discard();show('compose');shutter.focus({preventScroll:true});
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
  canvas.addEventListener('pointerdown',event=>{
    if(phase!=='compose' || pointer!==null || event.button!==0)return;
    pointer=event.pointerId;pointerX=event.clientX;pointerY=event.clientY;
    canvas.setPointerCapture(pointer);event.preventDefault();
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==pointer)return;
    const scale=1.5/Math.max(1,canvas.clientHeight);
    turn((event.clientX-pointerX)*scale,(pointerY-event.clientY)*scale);
    pointerX=event.clientX;pointerY=event.clientY;
  });
  canvas.addEventListener('lostpointercapture',event=>{if(pointer===event.pointerId)pointer=null;});
  for(const name of ['pointerup','pointercancel'])canvas.addEventListener(name,event=>{if(pointer===event.pointerId)release();});
  window.addEventListener('blur',release);
  byId('photo-open').onclick=open;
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
    keyup(code){arrows.delete(code);},
    keydown(event){
      if(album.active)return;
      if(event.code==='Escape' || event.code==='KeyP'){event.preventDefault();if(!event.repeat)close();}
      else if(phase==='compose' && arrowCodes.includes(event.code)){event.preventDefault();arrows.add(event.code);}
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
      const dx=Number(arrows.has('ArrowLeft'))-Number(arrows.has('ArrowRight'));
      const dy=Number(arrows.has('ArrowUp'))-Number(arrows.has('ArrowDown'));
      if(dx || dy)turn(dx*dt*1.5,dy*dt*1.1);
      if(dirty){draw(view);dirty=false;}
    }
  };
}
