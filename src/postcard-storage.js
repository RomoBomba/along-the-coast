// Keep the full-size print out of the thumbnail query. Both stores change together.
export const albumLimit=24;
let connection;
function openAlbum(){
  if(!connection){
    connection=new Promise((resolve,reject)=>{
      const request=indexedDB.open('along-the-coast-postcards',1);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore('cards',{keyPath:'id',autoIncrement:true});
        request.result.createObjectStore('prints');
      };
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>{db.close();connection=null;};
        db.onclose=()=>{connection=null;};
        resolve(db);
      };
    }).catch(error=>{connection=null;throw error;});
  }
  return connection;
}

async function transaction(stores,mode,work){
  const db=await openAlbum();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(stores,mode);
    let result;
    tx.oncomplete=()=>resolve(result);
    tx.onabort=()=>reject(tx.error || new Error('Album transaction aborted'));
    work(tx,value=>{result=value;});
  });
}

export function listCards(){
  return transaction(['cards'],'readonly',(tx,done)=>{
    const request=tx.objectStore('cards').getAll();
    request.onsuccess=()=>done(request.result.reverse());
  });
}

export function readPrint(id){
  return transaction(['prints'],'readonly',(tx,done)=>{
    const request=tx.objectStore('prints').get(id);
    request.onsuccess=()=>done(request.result);
  });
}

export function addCard(metadata,png){
  return transaction(['cards','prints'],'readwrite',(tx,done)=>{
    const cards=tx.objectStore('cards');
    const count=cards.count();
    count.onsuccess=()=>{
      if(count.result>=albumLimit){done(null);return;}
      const inserted=cards.add(metadata);
      inserted.onsuccess=()=>{
        tx.objectStore('prints').add(png,inserted.result);
        done(inserted.result);
      };
    };
  });
}

export function deleteCard(id){
  return transaction(['cards','prints'],'readwrite',tx=>{
    tx.objectStore('cards').delete(id);
    tx.objectStore('prints').delete(id);
  });
}
