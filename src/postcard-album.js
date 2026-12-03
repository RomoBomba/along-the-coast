import {albumLimit,listCards,readPrint,deleteCard} from './postcard-storage.js';

const byId=id=>document.getElementById(id);
const stamp=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
export const printName=(place,light)=>'Вдоль берега — '+place.replace(/[<>:"/\\|?*]/g,'-')+' — '+light+'.png';

export function makeAlbum({onOpen,onClose,onDeleted}){
  const dialog=byId('album-dialog'), grid=byId('album-grid'), message=byId('album-message');
  const page=byId('album-page'), detail=byId('album-detail');
  const print=byId('album-print'), download=byId('album-download');
  const opener=byId('album-open'), cancel=byId('album-cancel'), accept=byId('album-accept');
  const urls=[];
  let version=0, selected=null;

  function clearImages(){
    print.removeAttribute('src');download.removeAttribute('href');
    grid.replaceChildren();
    for(const url of urls)URL.revokeObjectURL(url);
    urls.length=0;
  }
  function imageURL(blob){
    const url=URL.createObjectURL(blob);
    urls.push(url);
    return url;
  }
  function error(text=''){
    byId('album-error').textContent=text;
    byId('album-error').hidden=!text;
  }
  function status(title,hint=''){
    message.firstElementChild.textContent=title;
    message.lastElementChild.textContent=hint;
    message.hidden=!title;grid.hidden=!!title;
  }
  function confirming(active){
    byId('album-confirm').hidden=!active;
    byId('album-tools').hidden=active;
    accept.disabled=cancel.disabled=false;
  }
  async function overview(focusId){
    const revision=++version;
    clearImages();selected=null;detail.hidden=true;page.hidden=false;error();
    byId('album-count').textContent='';
    status('Открываем коллекцию…');
    try{
      const cards=await listCards();
      if(version!==revision)return;
      byId('album-count').textContent=cards.length+' / '+albumLimit;
      if(!cards.length){
        status('Пока нет открыток','Сними кадр в поездке и нажми «В коллекцию».');
        return;
      }
      status('');
      for(const card of cards){
        const tile=document.createElement('button');
        tile.className='album-tile';
        const image=new Image();
        image.alt='';image.loading='lazy';image.src=imageURL(card.thumb);
        const title=document.createElement('strong');
        title.textContent=card.place;
        const date=document.createElement('time');
        date.dateTime=new Date(card.created).toISOString();
        date.textContent=stamp.format(card.created);
        tile.append(image,title,date);grid.append(tile);
        tile.onclick=()=>inspect(card);
        if(card.id===focusId)tile.focus({preventScroll:true});
      }
    }catch{
      if(version===revision)status('Коллекция недоступна','Проверь, разрешено ли этому браузеру хранить данные игры.');
    }
  }
  async function inspect(card){
    const revision=++version;
    clearImages();status('Открываем снимок…');error();
    try{
      const png=await readPrint(card.id);
      if(version!==revision)return;
      if(!png){await overview();return;}
      selected=card;
      print.src=download.href=imageURL(png);
      print.alt=card.place+' — '+card.light;
      download.download=printName(card.place,card.light);
      await print.decode();
      if(version!==revision)return;
      confirming(false);page.hidden=true;detail.hidden=false;
      byId('album-back').focus({preventScroll:true});
    }catch{
      if(version===revision){await overview();if(dialog.open)error('Не удалось открыть снимок. Попробуй ещё раз.');}
    }
  }
  async function remove(){
    if(!selected || accept.disabled)return;
    const {id}=selected, revision=version;
    accept.disabled=cancel.disabled=true;
    try{
      await deleteCard(id);
      onDeleted(id);
      if(revision!==version)return;
      await overview();
      if(dialog.open && !detail.hidden)return;
      if(dialog.open)(grid.querySelector('button') || byId('album-close')).focus();
    }catch{
      if(revision===version){accept.disabled=cancel.disabled=false;error('Не удалось удалить открытку. Попробуй ещё раз.');}
    }
  }
  function open(){
    if(dialog.open)return;
    onOpen();dialog.showModal();overview();
  }
  function close(){
    if(!dialog.open)return;
    version++;dialog.close();clearImages();selected=null;onClose();
  }
  opener.onclick=open;opener.disabled=false;
  byId('album-close').onclick=close;
  byId('album-back').onclick=()=>overview(selected?.id);
  byId('album-delete').onclick=()=>{confirming(true);cancel.focus();};
  cancel.onclick=()=>{confirming(false);byId('album-delete').focus();};
  accept.onclick=remove;
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    if(!byId('album-confirm').hidden && !detail.hidden){if(!cancel.disabled)cancel.click();}
    else if(!detail.hidden)overview(selected?.id);
    else close();
  });
  return {open,close,get active(){return dialog.open;}};
}
