import * as T from 'three';
import {boxObstacle} from './collision.js';
import {roadCenter,groundHeight} from './coastline.js';
import {makeBrine} from './salt-water.js';
import {windpump} from './salt-windpump.js';
import {saltArt} from './salt-art.js';
import {gate,deck,deckY,wheelTurns,receivingLow,fullLevel,gaugeRange,crustAt,laneDistance,ease} from './salt-layout.js';

export function paintSaltbanks(ground,beach,ox){
  const mat=beach.clone();mat.customProgramCacheKey=()=>'saltbanks-v1';
  mat.onBeforeCompile=function(shader){
    beach.onBeforeCompile.call(this,shader);
    shader.vertexShader='attribute vec3 minerals; varying vec3 saltMasks;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n saltMasks=minerals;');
    shader.fragmentShader='varying vec3 saltMasks;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      vec2 fixedGround=vec2(coastPosition.x,travel-coastPosition.z);
      float grain=noise2(fixedGround*4.6)*.6+noise2(fixedGround*18.0)*.4;
      vec3 track=mix(vec3(.32,.23,.15),vec3(.50,.40,.29),grain);
      diffuseColor.rgb=mix(diffuseColor.rgb,track,saltMasks.g*.66);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.76,.71)*(.81+.29*grain),saltMasks.b*.66);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.89,.88,.81)*(.86+.21*grain),saltMasks.r*(.66+.29*grain));
      #include <roughnessmap_fragment>`);
  };
  const pos=ground.geometry.attributes.position,arr=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)-ox,q=-pos.getZ(i),lane=laneDistance(x,q),field=ease(4.2,9,x)*ease(86,79,x)*ease(1,8,q)*ease(82,74,q);
    arr.push(crustAt(x,q)*field,(1-ease(1.7,3.8,lane))*field,field*ease(2.2,5.1,lane)*.65);
  }
  ground.geometry.setAttribute('minerals',new T.Float32BufferAttribute(arr,3));
  ground.material=mat;ground.userData.kartMaterial=mat;
}

export function addSaltworks({group,add,buildings,obstacles,sky,clock,sluice}){
  const {x:ox,start}=sluice.site;
  const art=saltArt(group,ox),{m,box,pipe,brace,heap,sign}=art;
  const ground=(x,q)=>groundHeight(ox+x-roadCenter(start+q),start+q);
  function solid(x,q,w,d,bottom,top,yaw=0){obstacles.push({...boxObstacle(ox+x,start+q,w,d,yaw,top),bottom,top});}
  const prop=(key,x,q,scale=1,yaw=0,y=ground(x,q))=>add(key,ox+x,y,-q,scale,scale,scale,'#ffffff',yaw);
  buildings.push({left:ox+4,right:ox+90,front:start+.3,back:start+83.8});
  const levels={receiver:{value:sluice.receiver},supply:{value:sluice.supply},current:{value:sluice.current}};
  const water=makeBrine(sky,clock,levels,ox);
  for(const mesh of water)group.add(mesh);

  // The concrete throat is visible under the deck and below the blade on the discharge side.
  for(const q of [39.34,42.66]){
    box(42.65,-.04,q,10.0,1.30,.30,m.stone);
    box(42.65,.62,q,10.2,.09,.38,m.stone);
  }
  for(const x of [40.0,42.55,45.05])box(x,.76,41,.19,.32,6.65,m.darkWood);
  const surface=deckY;
  // Both sets of planks land on one joist with an 8 mm expansion joint.
  box(deck.seam,surface-.22,38.78,.23,.19,2.2,m.darkWood);
  function planks(left,right,from,to,count){
    const pitch=(to-from)/count;
    for(let i=0;i<count;i++){
      const q=from+(i+.5)*pitch;
      box((left+right)/2,surface-.063,q,right-left-.008,.126,pitch-.008,i%4===0?m.board:m.wood);
      for(const x of [left+.16,right-.16])pipe(x,surface+.001,q,x,surface+.005,q,.016,m.iron,.016,8);
    }
  }
  planks(deck.seam,deck.right,deck.landingStart,deck.bridgeStart,4);
  planks(deck.left,deck.seam,deck.bridgeStart,deck.landingEnd,8);
  planks(deck.seam,deck.right,deck.bridgeStart,deck.landingEnd,8);
  planks(deck.left,deck.seam,deck.landingEnd,deck.bridgeEnd,18);

  function rail(points){
    for(const [x,q] of points){
      box(x,surface+.024,q,.16,.048,.16,m.edge);
      pipe(x,surface+.045,q,x,surface+.96,q,.039,m.blue);
    }
    for(let i=1;i<points.length;i++){
      const [x,q]=points[i-1],[X,Q]=points[i];
      for(const h of [.49,.94])pipe(x,surface+h,q,X,surface+h,Q,.038,m.blue);
      solid((x+X)/2,(q+Q)/2,Math.abs(X-x)+.078,Math.abs(Q-q)+.078,surface,surface+.98);
    }
  }
  rail([[39.8,37.84],[39.8,40.98],[39.8,44.16]]);
  // Follow the re-entrant corner above the channel and tie both returns into the gate frame.
  // The inside of the L stays open to walk from the bridge to the crank.
  rail([[45.22,44.16],[45.22,42.00],[45.22,39.71],[46.37,39.71]]);
  rail([[46.63,39.71],[47.95,39.71],[47.95,36.95],[45.42,36.95],[45.42,37.61]]);

  // Screw-driven penstock. The handwheel drives a horizontal shaft and bevel housing.
  const gx=gate.x,centre=41;
  for(const q of [39.53,42.47]){
    box(gx,.02,q,.66,1.36,.41,m.stone);
    box(gx,1.28,q,.22,1.54,.20,m.blue);
    for(const x of [gx-.105,gx+.105])box(x,.64,q,.045,2.74,.34,m.edge);
    box(gx,.71,q,.48,.12,.43,m.blue);
    for(const x of [gx-.17,gx+.17])for(const dz of [-.13,.13])
      pipe(x,.773,q+dz,x,.814,q+dz,.032,m.bolt,.032,6);
    solid(gx,q,.46,.39,-.55,2.13);
  }
  for(const x of [gx-.15,gx+.15])box(x,2.02,41,.10,.21,3.24,m.blue);
  const moving=new T.Group();moving.position.set(ox+gx,-.69,-centre);group.add(moving);
  function localBox(parent,x,y,z,w,h,d,material){art.append(new T.BoxGeometry(w,h,d),material,[x,y,z],null,null,parent);}
  localBox(moving,0,.62,0,.11,1.24,2.81,m.blue);
  for(const h of [.17,.62,1.12])localBox(moving,-.08,h,0,.08,.105,2.71,m.edge);
  for(const dz of [-1.23,-.76,0,.76,1.23])for(const y of [.17,1.12])
    art.rod([-.13,y,dz],[-.148,y,dz],.033,m.bolt,.033,6,moving);
  art.rod([0,1.19,0],[0,3.34,0],.053,m.bolt,.053,14,moving);
  for(let i=0;i<30;i++)art.rod([0,1.61+i*.054,0],[0,1.628+i*.054,0],.068,m.iron,.061,10,moving);
  box(gx,2.18,41,.37,.31,.38,m.blue);
  // The drive shaft enters the back of the hub. Only the shaft runs through the bearing.
  pipe(gx,gate.wheelY,gate.wheelQ+.14,gx,gate.wheelY,41.02,.068,m.bolt,.068,16);
  box(gx,gate.wheelY,39.69,.30,.32,.32,m.blue);
  const wheel=new T.Group();wheel.name='SluiceHandwheel';
  wheel.position.set(ox+gx,gate.wheelY,-gate.wheelQ);group.add(wheel);
  art.append(new T.TorusGeometry(.425,.039,9,48),m.red,[0,0,0],null,null,wheel);
  for(let i=0;i<5;i++){
    const a=2*Math.PI*i/5;art.rod([.065*Math.cos(a),.065*Math.sin(a),-.018],[.406*Math.cos(a+.13),.406*Math.sin(a+.13),0],.024,m.red,.016,8,wheel);
  }
  art.rod([0,0,-.17],[0,0,.052],.092,m.iron,.079,12,wheel);
  art.rod([0,0,.052],[0,0,.078],.048,m.bolt,.048,6,wheel);
  art.rod([0,0,.005],[.25,.10,.018],.037,m.red,.029,9,wheel);
  art.rod([.25,.10,0],[.25,.10,.12],.023,m.bolt,.023,8,wheel);
  art.rod([.25,.10,.10],[.25,.10,.21],.036,m.darkWood,.031,10,wheel);
  solid(gx,gate.wheelQ,.93,.08,gate.wheelY-.465,gate.wheelY+.465);
  solid(gx,gate.wheelQ-.105,.61,.21,gate.wheelY-.305,gate.wheelY+.305);
  // The float slides on a staff in the receiving pool, just beyond the bridge railing.
  const gaugeX=37.40,gaugeQ=42.04;
  const gaugeBase=receivingLow-.23;
  box(gaugeX,(gaugeBase+.83)/2,gaugeQ,.13,.83-gaugeBase,.38,m.cream);
  for(let cm=0;cm<=50;cm+=5){
    const y=receivingLow+cm/100;
    box(gaugeX+.071,y,gaugeQ,.012,.014,cm%10===0?.29:.14,m.edge);
  }
  const yellow=art.mat('#ffbd43',null,.12,.58);
  box(gaugeX,fullLevel,gaugeQ,.16,.043,.57,yellow);
  sign(gaugeX+.077,.49,gaugeQ,.56,.27,Math.PI/2,(c,W,H)=>{
    c.textAlign='center';c.fillStyle='#ffdc7f';c.font='bold 174px Arial';
    c.fillText('+'+gaugeRange+' см',W/2,H*.70,W*.86);
  });
  const float=new T.Group();float.position.set(ox+gaugeX,sluice.receiver,-gaugeQ);group.add(float);
  art.append(new T.TorusGeometry(.29,.067,10,26),m.red,[0,.037,0],[Math.PI/2,0,0],null,float);

  function board(x,q,w,h,y,angle,title,kicker){
    const base=ground(x,q);
    for(const side of [-.36,.36]){
      const px=x+w*side*Math.cos(angle)-.11*Math.sin(angle),pq=q+w*side*Math.sin(angle)+.11*Math.cos(angle);
      box(px,base+(y-base)/2,pq,.13,y-base,.13,m.darkWood);
      solid(px,pq,.14,.14,base,y);
    }
    sign(x,y,q,w,h,angle,(c,W,H)=>{
      c.fillStyle='#ddc99e';c.textAlign='center';c.font='600 '+Math.round(H*.142)+'px Georgia';c.fillText(kicker,W/2,H*.35,W*.88);
      c.fillStyle='#fbefd2';c.font='italic bold '+Math.round(H*.435)+'px Georgia';c.fillText(title,W/2,H*.78,W*.88);
    });
  }
  board(17.2,15.1,4.35,1.31,ground(17.2,15.1)+2.19,-1.23,'Белая коса','СОЛЯНЫЕ ПРОМЫСЛЫ');
  board(32.4,20.95,2.05,.73,ground(32.4,20.95)+1.21,-.72,'Шлюз ↰','ВНУТРЕННЯЯ ДАМБА');
  board(53.8,11.95,2.38,.73,ground(53.8,11.95)+1.24,-1.35,'Внешняя →','ОБЪЕЗД БАССЕЙНОВ');
  sign(47.82,1.70,38.50,.92,.50,-Math.PI/2,(c,W,H)=>{
    c.fillStyle='#f0dfa9';c.textAlign='center';c.font='bold 72px Georgia';c.fillText('ШЛЮЗ № 2',W/2,H*.29);
    const y=H*.49,r=H*.115;
    for(const [x,color] of [[W*.24,'#82c4b8'],[W*.76,'#da9a87']]){
      c.fillStyle=color;c.beginPath();c.roundRect(x-W*.105,y-r,W*.21,2*r,r*.45);c.fill();
    }
    c.strokeStyle='#e7daba';c.lineWidth=7;c.beginPath();c.moveTo(W*.61,y);c.lineTo(W*.39,y);
    c.moveTo(W*.45,y-H*.063);c.lineTo(W*.39,y);c.lineTo(W*.45,y+H*.063);c.stroke();
    c.fillStyle='#f1e4c4';c.font='46px Georgia';c.fillText('Наполнение',W*.24,H*.84);
    c.fillText('Подача',W*.76,H*.84);
  });
  box(47.82,1.39,38.50,.07,.70,.07,m.edge);

  // Open salt store, built of spaced planks with a folded corrugated roof.
  const sx=80.7,sq=25.8,base=ground(sx,sq),hw=3.0,hd=2.12;
  for(const x of [sx-hw,sx+hw])for(const q of [sq-hd,sq+hd]){
    box(x,base+1.41,q,.19,2.82,.19,m.darkWood);solid(x,q,.20,.20,base,base+2.85);
  }
  for(const q of [sq-hd,sq+hd]){
    box(sx,base+2.68,q,6.38,.17,.18,m.wood);
    for(const side of [-1,1])brace(sx+side*2.99,base+1.95,q,sx+side*2.34,base+2.65,q,.10,.12,m.board);
  }
  for(let i=0;i<33;i++)box(sx-hw+i*.187,base+1.32,sq+hd,.164,2.58,.088,i%5?m.wood:m.board);
  for(let i=0;i<22;i++)box(sx+hw,base+1.32,sq-hd+i*.20,.09,2.58,.18,i%5?m.wood:m.darkWood);
  solid(sx,sq+hd,6.1,.12,base,base+2.68);solid(sx+hw,sq,.12,4.33,base,base+2.68);
  for(const side of [-1,1]){
    const pos=[],uv=[],idx=[];
    for(let i=0;i<=174;i++){
      const X=sx-3.42+6.84*i/174,r=.035*Math.cos(i*Math.PI/2);
      pos.push(ox+X,base+3.46+r,-sq,ox+X,base+2.69+r,-sq+side*2.55);uv.push(i/48,0,i/48,1);
      if(i){const j=2*i;idx.push(j-2,j-1,j,j,j-1,j+1);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
    m.roof.side=T.DoubleSide;art.append(g,m.roof,[0,0,0]);
  }
  pipe(sx-3.45,base+3.49,sq,sx+3.45,base+3.49,sq,.079,m.edge);
  for(const [x,q,a,b,h,n] of [[81.55,25.9,1.67,1.42,.97,2],[83.3,36.8,3.4,2.62,1.92,6],[85.1,40.5,2.6,2.05,1.39,1],[84.3,44,1.85,1.44,.86,8]]){
    const y=ground(x,q)-.04;heap(x,y,q,a,b,h,n);
    obstacles.push({x:ox+x,distance:start+q,radius:Math.min(a,b)*.57,top:y+h*.65});
  }
  prop('farmWheelbarrow',79.35,24.20,1,-1.05);solid(79.35,24.20,.69,1.37,base,base+.72,-1.05);
  prop('farmBucket',81.9,23.7,.98);prop('yardDrumTeal',83.45,28.85,.94,.18);solid(83.45,28.85,.56,.56,base,base+.89);
  // Paired timber markers follow the far dam; intervals leave broad access to the pans.
  for(const [x,q] of [[72,16.3],[80,29],[80.8,38.2],[80.7,48],[79.6,56],[73.8,66.1],[24,70.2]]){
    const y=ground(x,q);box(x,y+.43,q,.105,.86,.105,m.darkWood);box(x,y+.80,q,.112,.12,.112,m.cream);
    solid(x,q,.12,.12,y,y+.88);
  }
  // Salt rakes stored under the eave, their crossbars and tines rest on the ground.
  for(const [x,q,offset] of [[82.0,24.3,.24],[82.52,24.55,.18]]){
    pipe(x,base+.14,q,x+offset,base+1.85,q+.48,.028,m.board,.022);
    box(x,base+.13,q,.64,.07,.07,m.wood);
    for(let i=0;i<8;i++)pipe(x-.27+i*.077,base+.13,q,x-.27+i*.077,base+.028,q-.04,.012,m.iron,.010,6);
  }
  // Low patches of samphire follow the drier salt crust. Build them in a single mesh.
  const sprigs=[],tints=[],UV=[],inds=[];let seed=39713;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(const [cx,cq] of [[15,31],[16,52],[22,62],[26,19.5],[58,61.6],[69,58],[71,26],
    [76.7,66],[83,31.9],[83,48],[17,58],[55,71.8],[29,72.5],[78,57.4],[37,48.5],[49.8,46]]){
    for(let i=0;i<24;i++){const x=cx+(rand()-.5)*3,q=cq+(rand()-.5)*1.6,y=ground(x,q);
      if(y<.12||laneDistance(x,q)<2.9)continue;
      for(let j=0;j<7;j++){
        const a=rand()*6.28,h=.10+rand()*.28,lean=.04+rand()*.13,width=.013+rand()*.017,dx=Math.cos(a),dz=Math.sin(a);
        const X=ox+x+dx*rand()*.12,Z=-q+dz*rand()*.12,idx=sprigs.length/3,rose=rand()>.79;
        sprigs.push(X-dz*width,y-.015,Z+dx*width,X+dz*width,y-.015,Z-dx*width,X+dx*lean,y+h,Z+dz*lean);
        tints.push(.16,.18,.10,.26,.30,.15,rose?.53:.30,rose?.25:.41,rose?.18:.22);UV.push(0,0,1,0,.5,1);inds.push(idx,idx+1,idx+2);
      }
    }
  }
  const plants=new T.BufferGeometry();plants.setAttribute('position',new T.Float32BufferAttribute(sprigs,3));
  plants.setAttribute('uv',new T.Float32BufferAttribute(UV,2));plants.setAttribute('color',new T.Float32BufferAttribute(tints,3));plants.setIndex(inds);plants.computeVertexNormals();
  const leaves=art.mat('#ffffff');leaves.vertexColors=true;leaves.side=T.DoubleSide;art.append(plants,leaves,[0,0,0]);
  const pump=windpump(art,group,obstacles,ground(82.9,53.6),sluice.site);
  art.batchMoving(moving);art.batchMoving(wheel);art.finish();
  return {update(time){
      sluice.advanceTo(time);
      pump.update(time);levels.receiver.value=float.position.y=sluice.receiver;
      levels.supply.value=sluice.supply;levels.current.value=sluice.current;
      moving.position.y=-.69+.91*sluice.value;wheel.rotation.z=-sluice.value*wheelTurns*Math.PI*2;
    },
    dispose(){pump.dispose();art.dispose();water[0].material.dispose();
      for(const root of [moving,wheel,float]){root.traverse(m=>m.geometry?.dispose());root.removeFromParent();}
    }};
}
