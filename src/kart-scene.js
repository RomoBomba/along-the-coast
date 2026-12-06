import * as T from 'three';
import {boxObstacle} from './collision.js';
import {CHUNK,roadCenter} from './coastline.js';
import {surfaceHeightAt} from './road-surface.js';
import {KART_INSET,TRACK_HALF,circuit,entry,exitLane,pit,bayCenters,bayStation,bayScale,bayBase,bayFloor} from './kart-layout.js';
import {wait} from './town/resident-routes.js';

const at=(x,s)=>({x,s});
const addOffset=(p,n,d)=>at(p.x+n.x*d,p.s+n.s*d);
function normals(path,closed){
  return path.map((p,i)=>{
    const a=path[i-1]??(closed?path.at(-2):p),b=path[i+1]??(closed?path[1]:p);
    const dx=b.x-a.x,ds=b.s-a.s,l=Math.hypot(dx,ds);
    return at(-ds/l,dx/l);
  });
}
function pavementLayers(group,pavement,aggregate,X){
  const layers=new Map();
  function quad(layer,a,b,c,d,y){
    if(!layers.has(layer))layers.set(layer,{xyz:[],uv:[],indices:[]});
    const {xyz,uv,indices}=layers.get(layer),i=xyz.length/3;
    for(const p of [a,b,c,d]){
      const x=X(p.x,p.s);
      xyz.push(x,y,-KART_INSET-p.s);
      uv.push((x*.93+p.s*.37)/1.9,(p.s*.93-x*.37)/1.9);
    }
    const ccw=(b.x-a.x)*(c.s-a.s)-(b.s-a.s)*(c.x-a.x)>0;
    indices.push(...(ccw?[i,i+1,i+2,i,i+2,i+3]:[i,i+2,i+1,i,i+3,i+2]));
  }
  function rect(layer,x1,s1,x2,s2,y){
    quad(layer,at(x1,s1),at(x2,s1),at(x2,s2),at(x1,s2),y);
  }
  function ribbon(layer,path,lo,hi,y,closed=false){
    const norm=normals(path,closed);
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=norm[i-1],m=norm[i];
      quad(layer,addOffset(a,n,lo),addOffset(a,n,hi),addOffset(b,m,hi),addOffset(b,m,lo),y);
    }
  }
  const palette={asphalt:'#cec9c1',apron:'#e4ded2',runoff:'#c9ae8b',white:'#e1d7bc',red:'#a54837',black:'#393b3b',rubber:'#aaa6a0',line:'#d0b76b'};
  return {quad,rect,ribbon,finish(){
    for(const [key,{xyz,uv,indices}] of layers){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(indices);g.computeVertexNormals();
      const map=key==='runoff'?aggregate:['asphalt','rubber','apron'].includes(key)?pavement:null;
      const m=new T.MeshStandardMaterial({color:palette[key],map,roughness:.96});
      const mesh=new T.Mesh(g,m);mesh.receiveShadow=true;mesh.userData.kartMaterial=m;group.add(mesh);
    }
  }};
}
function enamel(renderer,width,height,draw){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=Math.round(1024*height/width);
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  c.fillStyle='#efe6cc';c.fillRect(0,0,w,h);
  draw(c,w,h);
  let seed=1793;
  for(let i=0;i<650;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;const xx=seed%w;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    c.fillStyle=i%2?'rgba(246,239,213,.14)':'rgba(34,24,16,.09)';
    c.fillRect(xx,seed%h,i%4+1,1);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const mat=new T.MeshStandardMaterial({map,roughness:.76});
  const mesh=new T.Mesh(new T.PlaneGeometry(width,height),mat);
  renderer.initTexture(map);
  mesh.userData.sharedGeometry=true;
  return mesh;
}
function checker(c,x,y,width,height,size){
  c.save();c.beginPath();c.rect(x,y,width,height);c.clip();c.fillStyle='#e7dcc1';c.fillRect(x,y,width,height);
  c.fillStyle='#293f3c';
  for(let i=0;i<width/size;i++)for(let j=0;j<height/size;j++)if((i+j)%2===0)c.fillRect(x+i*size,y+j*size,size,size);
  c.restore();
}
function titleBoard(c,w,h){
  c.fillStyle='#204847';c.fillRect(0,0,w,h);
  c.strokeStyle='#c9ab7f';c.lineWidth=7;c.strokeRect(12,12,w-24,h-24);
  checker(c,27,28,131,h-56,26);
  c.fillStyle='#d9bb8a';c.font='bold 34px Georgia';c.fillText('ПРИБРЕЖНЫЙ КАРТОДРОМ',190,h*.31,780);
  c.fillStyle='#fff0ce';c.font='italic bold '+Math.round(h*.46)+'px Georgia';c.fillText('Шпилька',182,h*.81,766);
}
function smallSign(text,sub){
  return (c,w,h)=>{
    c.fillStyle='#354a48';c.fillRect(0,0,w,h);c.fillStyle='#d2a266';c.fillRect(0,0,20,h);
    c.fillStyle='#efe6cb';c.font='bold '+Math.round(h*.53)+'px Arial';c.fillText(text,45,h*.68,w-90);
    if(sub){c.font='bold '+Math.round(h*.17)+'px Arial';c.fillText(sub,49,h*.91,w-80);}
    if(sub)checker(c,w-h*1.72,0,h*1.72,h,h/4);
  };
}
function courseMap(c,w,h){
  c.fillStyle='#ddd2b1';c.fillRect(0,0,w,h);c.fillStyle='#334a44';c.fillRect(0,0,w,h*.23);
  c.fillStyle='#f8edd2';c.font='bold 68px Georgia';c.fillText('СХЕМА КРУГА',45,h*.16);
  const path=(pts,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();
    pts.forEach(({x,s},i)=>c[i?'lineTo':'moveTo'](48+x*9,h-48-s*7.2));c.stroke();};
  path(entry,'#a79174',10);path(exitLane,'#a79174',10);path(circuit,'#254a46',20);
  c.fillStyle='#a94d36';c.beginPath();c.arc(48+44*9,h-48-26*7.2,14,0,Math.PI*2);c.fill();
}

export function makeKartSigns(renderer){
  // The artwork and dimensions are the same in every sector, including the two faces at the entrance.
  const plate=(w,h,draw)=>enamel(renderer,w,h,draw);
  return {
    garages:bayCenters.map((_,i)=>plate(7.15,.58,smallSign('БОКС 0'+(i+1),'СЛУЖБА ТРАССЫ'))),
    braking:{10:plate(.76,.50,smallSign('10')),25:plate(.76,.50,smallSign('25'))},
    judge:plate(4.46,.48,smallSign('СУДЕЙСКАЯ')),
    title:plate(4,1.33,titleBoard),
    course:plate(1.53,1.14,courseMap),
  };
}
export function addKartCircuit({chunkStart,group,add:addInstance,buildings,obstacles,pavement,aggregate,signs}){
  const start=chunkStart+KART_INSET;
  const X=(u,q)=>roadCenter(start+q)+u;
  const add=(key,x,y,z,...args)=>addInstance(key,x,y,z-KART_INSET,...args);
  function sign(prototype,u,q,y,yaw){
    const mesh=prototype.clone();
    mesh.position.set(X(u,q),y,-q-KART_INSET);
    mesh.rotation.y=yaw;
    group.add(mesh);
  }
  buildings.push({left:X(3,42),right:X(105,42),front:chunkStart,back:chunkStart+CHUNK});
  const {quad,rect,ribbon,finish}=pavementLayers(group,pavement,aggregate,X);
  const width=TRACK_HALF;
  const apex=circuit.slice(1,50);
  ribbon('runoff',apex,-8.7,-width+.3,.018);
  rect('apron',pit.left,pit.near,pit.right,pit.far,.021);
  ribbon('apron',entry,-3.3,3.3,.024);
  ribbon('apron',exitLane,-3.1,3.1,.024);
  ribbon('asphalt',circuit,-width,width,.030,true);
  // Paint breaks at the service junction and at both mouths on the western loop.
  ribbon('white',circuit.slice(1,88),-width+.10,-width+.21,.039);
  ribbon('white',circuit.slice(0,101),width-.21,width-.10,.039);
  for(const [from,to,inner] of [[4,47,true],[8,43,false],[89,125,true]]){
    const n=normals(circuit,true);
    for(let i=from;i<to;i+=2){
      const j=Math.min(i+2,to),side=inner?1:-1,k=side*(width-.04);
      quad(((i-from)/2)%2?'white':'red',addOffset(circuit[i],n[i],k),addOffset(circuit[j],n[j],k),
        addOffset(circuit[j],n[j],k+side*.64),addOffset(circuit[i],n[i],k+side*.64),.053);
    }
  }
  for(const r of [-.56,-.27,.28]){
    const path=apex.slice(4,-4);ribbon('rubber',path,r+.45,r+.57,.035);
  }
  for(let col=0;col<2;col++)for(let row=0;row<20;row++){
    rect((col+row)%2?'white':'black',44+col*.44,21.6+row*.44,44+(col+1)*.44,21.6+(row+1)*.44,.044);
  }
  for(let i=0;i<4;i++){
    const x=42-i*2.35,s=26+(i%2?.95:-.95);
    rect('white',x-.09,s-.65,x+.03,s+.65,.043);
    for(const y of [s-.65,s+.56])rect('white',x-.63,y,x,y+.09,.043);
  }
  for(const [x,s,angle] of [[66,26,0],[54,56.9,Math.PI-.21],[12,14.9,.37],[11,54.2,Math.PI-.15]]){
    const p=(u,v)=>at(x+u*Math.cos(angle)-v*Math.sin(angle),s+u*Math.sin(angle)+v*Math.cos(angle));
    quad('white',p(-.9,-.15),p(.05,-.15),p(.05,.15),p(-.9,.15),.041);
    quad('white',p(-.02,-.58),p(.98,0),p(-.02,.58),p(-.18,0),.041);
  }
  for(let x=36;x<67;x+=5)rect('line',x,19.5,x+2.6,19.62,.038);
  finish();

  const solid=(u,q,w,d,h,yaw=0,bottom=0)=>{
    obstacles.push({...boxObstacle(X(u,q),start+q,w,d,yaw,bottom+h),top:bottom+h,bottom});
  };
  const beam=(u,q,y,w,h,d,color,yaw=0)=>add('courtFoundation',X(u,q),y,-q,w,h,d,color,yaw);
  const model=(key,u,q,scale=1,yaw=0,y=.029)=>add(key,X(u,q),y,-q,scale,scale,scale,'#ffffff',yaw);
  // The posts alone block the start gate. Its crossbeam clears the rider.
  model('kartGate',44,26,.84,-Math.PI/2);
  for(const q of [26-8.28*.84,26+8.28*.84])solid(44,q,.46,.54,4.7);
  const bayOrigin=roadCenter(start+bayStation);
  function parkKart(key,gx,q,yaw,paint){
    const floor=Math.max(.021,bayFloor(gx-bayOrigin,q));
    add(key,gx,floor,-q,1,1,1,paint,yaw);
    add('boatContact',gx,floor+.003,-q,.89,1,1.29,'#ffffff',yaw);
    const top=floor+(key==='kartTrolley'?1.24:.68);
    obstacles.push({...boxObstacle(gx,start+q,1.24,2.04,yaw,top),bottom:floor,top});
  }
  const liveries=['#b53728','#395e68','#c18d40'];
  for(const [i,x] of bayCenters.entries()){
    const s=bayStation,scale=bayScale,gx=bayOrigin+x;
    model('pitGarage',x,s,scale,Math.PI,bayBase);
    // The rolling shutters are raised. Match walls individually to keep both bays accessible.
    for(const side of [-1,1])solid(x+side*4.52,s-.75,.20,10.8,6.65);
    solid(x,s-5.77,9.12,.25,6.65);
    sign(signs.garages[i],x,s+6.15,3.98,Math.PI);
    // Keep an aisle from the shutters to the bench and room to walk round the karts.
    const row=i===0?[[-2.65,10.05,.08],[2.5,7.1,-.15],[2.65,11,.16]]:
      [[-2.60,8,.17],[-2.42,11.8,-.16],[2.48,8.9,-.10]];
    row.forEach(([dx,q,yaw],j)=>parkKart('kartRacer',gx+dx,q,yaw,liveries[(i+j)%3]));

    // Surveyed in the garage GLB: the tabletop spans X 2.05–5.25, Z -7.25–-6.50.
    const tableX=gx-3.65*scale,tableQ=s-6.875*scale,top=bayBase+.97*scale;
    obstacles.push({...boxObstacle(tableX,start+tableQ,3.20*scale,.75*scale,0,top),top});
    add('pitSpanner',tableX+.39,top+.001,-tableQ-.055,1,1,1,'#ffffff',-.28+i*.50);
    for(const key of ['pitGrip','pitCollar','pitBlade']){
      add(key,tableX-.29,top+.001,-tableQ-.026,1,1,1,'#ffffff',.42-i*.71);
    }
  }
  parkKart('kartRacer',X(48.6,16.3),16.3,.48,liveries[0]);
  parkKart('kartTrolley',X(57.45,14.2),14.2,-.28,'#ffffff');
  model('kartSpare',54.15,15.95,.90,.2);solid(54.15,15.95,1.36,.91,1.12,.2);
  model('kartJack',56.3,15.9,.91,.7);solid(56.3,15.9,.48,.95,.25,.7);
  model('kartMarshal',82,61,.96,Math.PI,.13);solid(82,61,2.38,2.43,3.30);
  function tyreWall(u,q,angle){
    const gx=X(u,q),cx=gx-.64*Math.sin(angle),cs=start+q+.64*Math.cos(angle);
    const ground=surfaceHeightAt(cx,cs);
    const base=ground===.030 ? .021 : ground;
    add('kartTyres',gx,base-.0015,-q,1,1,1,'#ffffff',angle);
    obstacles.push({...boxObstacle(cx,cs,3.96,1.24,angle,base+.86),bottom:base,top:base+.86});
  }
  // Four-metre tyre barriers stand behind the runoff, tangent to the hairpin.
  for(let i=0;i<11;i++){
    const a=-1.03+i*.202,r=20.15,angle=a-Math.PI/2;
    const u=82+r*Math.cos(a),q=38+r*Math.sin(a);
    tyreWall(u,q,angle);
  }
  for(let i=0;i<3;i++)tyreWall(65+4*i,17.1,0);
  // A low sandy island keeps sightlines across the circuit clear.
  for(const [u,q,scale] of [[45,40,.76],[51,41.8,1.05],[56,38.7,.84],[68,40,.95],[73,39,.63],[86,39,.62],[95,63,.75]]){
    const y=surfaceHeightAt(X(u,q),start+q);
    model('shoreStoneA',u,q,scale,u*.4,y-.06);
    for(let i=0;i<5;i++){
      const x=u+Math.sin(i*2.35)*1.12,s=q+Math.cos(i*2.35)*.87;
      const ground=surfaceHeightAt(X(x,s),start+s);
      add('grass',X(x,s),ground-.03,-s,.7,.56,.7,i%2?'#b9bd8f':'#d0c293',i*1.72);
    }
  }
  for(const [u,q,scale] of [[50,40,.60],[66,41,.70],[43,67,1.1],[38,69,.81],[88,66,.85]]){
    const y=surfaceHeightAt(X(u,q),start+q);model('floweringShrub',u,q,scale,.17*u,y);
  }
  for(const [u,q,scale] of [[73,68,.70],[76,69.8,.78],[78.8,68,.57]]){
    const y=surfaceHeightAt(X(u,q),start+q);model('cypress',u,q,scale,u,y);
    obstacles.push({x:X(u,q),distance:start+q,radius:.18*scale});
  }
  // Braking references face the riders on the straight, clear of the white line.
  for(const [u,number] of [[58,'25'],[73,'10']]){
    beam(u,32,.48,.10,.95,.10,'#63716b');solid(u,32,.13,.13,.96);
    beam(u,32,.90,.10,.52,.78,'#59615b');
    sign(signs.braking[number],u-.057,32,.90,-Math.PI/2);
  }
  // Timber timing deck, twelve shallow steps, and a clear landing beside the rail.
  const deckX=17.6,q0=34.4,deckY=1.44,deckWidth=4.8,depth=4.2;
  const timber='#926c48',rail='#3f514c',trim='#d5bc8f';
  for(const x of [deckX-2.18,deckX+2.18])for(const q of [q0+.22,q0+depth-.22])beam(x,q,.72,.16,1.44,.16,rail);
  beam(deckX,q0+depth/2,1.28,deckWidth,.25,depth,rail);
  for(let i=0;i<20;i++)beam(deckX,q0+(i+.5)*depth/20,1.385,deckWidth,.11,depth/20-.012,i%3?timber:'#a17b54');
  solid(deckX,q0+depth/2,deckWidth,depth,deckY);
  for(let i=0;i<12;i++){
    const q=q0-(11.5-i)*.37,h=(i+1)*.12;
    beam(deckX,q,h/2,1.82,h,.37,i%2?timber:'#a78056');solid(deckX,q,1.82,.37,h);
  }
  function railing(u,q,w,d){
    for(const h of [.52,.99])beam(u,q,deckY+h,w,.075,d,trim);
    for(const f of [-.48,0,.48])beam(u+(w>d?w*f:0),q+(d>w?d*f:0),deckY+.50,.092,1,.092,rail);
    solid(u,q,w,d,1,0,deckY);
  }
  for(const x of [deckX-deckWidth/2,deckX+deckWidth/2])railing(x,q0+depth/2,.095,depth);
  railing(deckX,q0+depth,deckWidth,.095);
  for(const side of [-1,1])railing(deckX+side*1.72,q0,1.35,.095);
  for(const x of [deckX-2.2,deckX+2.2])for(const q of [q0+.2,q0+depth-.2]){
    beam(x,q,deckY+1.18,.11,2.36,.11,rail);solid(x,q,.11,.11,2.36,0,deckY);
  }
  beam(deckX,q0+depth/2,deckY+2.44,5.25,.17,4.75,'#617c70');
  sign(signs.judge,deckX,q0-.015,deckY+2.11,0);
  // Roadside enamel faces approaching traffic and has a finished reverse face.
  const su=8.35,sq=6.7,angle=-.31;
  for(const dx of [-1.52,1.52]){
    const x=su+dx*Math.cos(angle),q=sq+dx*Math.sin(angle);
    beam(x,q,1.12,.15,2.24,.15,rail);solid(x,q,.18,.18,2.24);
  }
  beam(su,sq,2.74,4.08,1.40,.12,rail,angle);
  const face=(offset)=>[su+Math.sin(angle)*offset,sq-Math.cos(angle)*offset];
  sign(signs.title,...face(.085),2.74,angle);
  sign(signs.title,...face(-.085),2.74,angle+Math.PI);
  // An enamel course map on the pedestrian side of the timing stand.
  beam(14.55,32.8,.87,.10,1.74,.10,rail);
  beam(14.55,32.8,1.5,1.57,1.18,.085,rail,-.7);
  sign(signs.course,14.52,32.76,1.50,-.7);
  solid(14.55,32.8,1.56,.14,2.10,-.7);
  const watchQ=q0+2.55,watchX=X(deckX+1.50,watchQ);
  return {
    routes:[wait(3,watchX,-watchQ-KART_INSET,Math.PI*.48,deckY,'watch')],
    canStep:(x,s)=>Math.abs(x-X(deckX,watchQ))<deckWidth/2-.4 && s>start+q0+.4 && s<start+q0+depth-.4,
  };
}
