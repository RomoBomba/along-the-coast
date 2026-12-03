import * as T from 'three';
import {boatyardStart,roadCenter,groundHeight,randomFor,WATER_LEVEL} from './coastline.js';
import {boxObstacle} from './collision.js';
import {surfaceHeightAt} from './road-surface.js';
import {yardBanks} from './boatyard-ground.js';
import {rideableSurface} from './rideable-props.js';

export const yardViewRange={
  yardSpeedboat:160,yardTrawler:280,yardShoreBoat:110,yardKeg:65,
  yardDrumTeal:80,yardDrumRed:80,yardDrumYellow:80,yardFishTable:85,
};

function canvasTexture(w,h,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

function deckPlank() {
  const shape=new T.BoxGeometry();
  const pos=shape.attributes.position,normal=shape.attributes.normal,uv=shape.attributes.uv;
  // Longitudinal grain runs along Z on the walking face and both long edges.
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+.5,y=pos.getY(i)+.5,z=pos.getZ(i)+.5;
    if(Math.abs(normal.getY(i))>.5)uv.setXY(i,.04+.58*x,.02+.96*z);
    else if(Math.abs(normal.getX(i))>.5)uv.setXY(i,.64+.19*y,.02+.96*z);
    else uv.setXY(i,.04+.58*x,.38+.045*y);
  }
  return shape;
}

export function yardMaterials() {
  const wood=canvasTexture(96,256,(g,w,h)=>{
    const rand=randomFor(518);
    g.fillStyle='#eee6d4';g.fillRect(0,0,w,h);
    for(let i=0;i<450;i++){
      const x=rand()*w,y=rand()*h;
      g.strokeStyle='rgba(62,48,30,'+(.03+rand()*.16)+')';
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+2*rand()-1,y+14,x+1.6*rand()-1,y+rand()*72);g.stroke();
    }
    for(let i=0;i<25;i++){
      g.fillStyle='rgba(255,250,231,.33)';g.fillRect(rand()*w,rand()*h,1+rand()*3,rand()*36);
    }
  });
  const sign=(large)=>canvasTexture(large?768:512,large?192:208,(g,w,h)=>{
    const bg=large?'#234e50':'#eee0b9',ink=large?'#f4e3b2':'#23464b';
    g.fillStyle=bg;g.fillRect(0,0,w,h);
    g.strokeStyle=large?'#dfbc81':'#a44b32';g.lineWidth=5;g.strokeRect(9,9,w-18,h-18);
    g.textAlign='center';g.fillStyle=ink;
    g.font=large?'bold 36px Georgia':'bold 38px Georgia';
    g.fillText(large?'Л О Д О Ч Н А Я':'↖  СЪЕЗД',w/2,large?62:68);
    g.font=large?'bold 87px Georgia':'bold 56px Georgia';
    g.fillText(large?'МАСТЕРСКАЯ':'МАСТЕРСКАЯ',w/2,large?149:146,w-45);
    const rand=randomFor(250);
    for(let i=0;i<850;i++){
      g.fillStyle=i%2?'rgba(75,58,43,.13)':'rgba(242,222,174,.22)';
      g.fillRect(rand()*w,rand()*h,rand()*6+.6,.7);
    }
  });
  const roofing=canvasTexture(128,256,(g,w,h)=>{
    const rand=randomFor(3487);
    g.fillStyle='#ded9ce';g.fillRect(0,0,w,h);
    for(let i=0;i<8;i++){
      const seam=i*w/8;g.fillStyle='rgba(57,44,37,.2)';g.fillRect(seam,0,1.5,h);
      g.fillStyle='rgba(254,245,219,.4)';g.fillRect(seam+2,0,1,h);
    }
    for(let i=0;i<400;i++){
      g.fillStyle='rgba(102,61,40,'+(rand()*.16)+')';
      g.fillRect(w*rand(),h*rand(),.5+rand()*2,3+rand()*68);
    }
  });
  const net=canvasTexture(256,128,(g,w,h)=>{
    g.strokeStyle='#a59267';g.lineWidth=2;
    const pos=(x,y)=>[x,y+13*Math.sin(Math.PI*x/w)+.014*x];
    for(let row=0;row<8;row++){
      for(let x=0;x<w;x+=16){
        const y=4+row*13;
        g.beginPath();g.moveTo(...pos(x,y));g.lineTo(...pos(x+8,y+7));g.lineTo(...pos(x+16,y));g.stroke();
        g.beginPath();g.moveTo(...pos(x+8,y+7));g.lineTo(...pos(x+8,y+13));g.stroke();
      }
    }
    for(let x=8;x<w;x+=32){g.fillStyle='#be7e43';g.beginPath();g.ellipse(x,pos(x,4)[1]+2,5,3,0,0,Math.PI*2);g.fill();}
  });
  const mat=(params={})=>new T.MeshStandardMaterial({roughness:.91,...params});
  const box=new T.BoxGeometry();
  const lifering=new T.TorusGeometry(.39,.11,10,64).toNonIndexed();
  const positions=lifering.attributes.position, bands=[];
  const orange=new T.Color('#d86139'),cream=new T.Color('#eae4cb');
  for(let i=0;i<positions.count;i+=3){
    const x=positions.getX(i)+positions.getX(i+1)+positions.getX(i+2);
    const y=positions.getY(i)+positions.getY(i+1)+positions.getY(i+2);
    const paint=Math.cos(4*Math.atan2(y,x))>.70?cream:orange;
    for(let j=0;j<3;j++)bands.push(paint.r,paint.g,paint.b);
  }
  lifering.setAttribute('color',new T.Float32BufferAttribute(bands,3));
  return {
    yardTimber:[box,mat({map:wood}),true],
    yardDeckPlank:[deckPlank(),mat({map:wood}),true],
    yardSteel:[box,mat({metalness:.18,roughness:.72}),true],
    yardRoof:[box,mat({map:roofing,metalness:.13}),true],
    yardNet:[new T.PlaneGeometry(),mat({map:net,alphaTest:.28,side:T.DoubleSide}),false],
    yardTin:[new T.CylinderGeometry(.5,.5,1,12),mat({metalness:.2}),true],
    yardRope:[new T.TorusGeometry(.45,.05,6,24),mat(),false],
    yardWheel:[new T.TorusGeometry(.39,.11,8,24),mat(),true],
    yardLifering:[lifering,mat({vertexColors:true}),true],
    yardShade:[new T.ConeGeometry(.5,1,12),mat({side:T.DoubleSide}),true],
    yardLamp:[new T.SphereGeometry(.5,8,6),mat({emissive:'#ffbc63',emissiveIntensity:.75}),false],
    yardName:[new T.PlaneGeometry(),mat({map:sign(true)}),false],
    yardDirections:[new T.PlaneGeometry(),mat({map:sign(false)}),false],
  };
}

export function addBoatyard({add,group,obstacles,buildings,rideables,stops,beach}) {
  group.name='BoatyardSection';
  const origin=roadCenter(boatyardStart+42);
  // x runs inland, q follows the highway. All proxies use the same local datum.
  const part=(key,x,y,q,w,h,d,color,yaw=0,tilt=0,roll=0)=>
    add(key,origin+x,y,-q,w,h,d,color,yaw,tilt,roll);
  const timber=(...args)=>part('yardTimber',...args);
  const steel=(...args)=>part('yardSteel',...args);
  const body=(x,q,w,d,top,yaw=0)=>obstacles.push(boxObstacle(origin+x,boatyardStart+q,w,d,yaw,top));
  const white='#fbfaf3', iron='#39494b', wood='#987555', trim='#ebe1c3', green='#49827b';
  const gravelTop=(x,q)=>groundHeight(origin+x-roadCenter(boatyardStart+q),boatyardStart+q)+.029;
  const planks=['#557f78','#467771','#69918a','#4c827f','#517771','#71938b'];
  const browns=['#9d8264','#ae9170','#997b63','#a98b6f','#aa9275'];
  buildings.push({left:origin-51,right:origin-3.1,front:boatyardStart+1,back:boatyardStart+82});

  // Gravel follows the existing sand and opens onto the highway at both ends.
  const banks=yardBanks;
  const verts=[],uv=[],colors=[],faces=[];
  for(let i=0;i<banks.length-1;i++){
    const [q0,left0,right0]=banks[i],[q1,left1,right1]=banks[i+1];
    const rows=Math.ceil((q1-q0)/1.4);
    for(let row=0;row<rows;row++){
      for(const f of [row/rows,(row+1)/rows]){
        const q=q0+(q1-q0)*f,s=boatyardStart+q;
        const left=origin+T.MathUtils.lerp(left0,left1,f);
        const right=roadCenter(s)+T.MathUtils.lerp(right0,right1,f);
        for(let j=0;j<=8;j++){
          const x=T.MathUtils.lerp(left,right,j/8);
          verts.push(x,groundHeight(x-roadCenter(s),s)+.029,-q);
          uv.push(x/2.2,q/2.2);
          const border=Math.min(x-left,right-x,q-4,80-q);
          const tone=.95+.045*Math.sin(x*3.1+q*.17);
          colors.push(tone,tone,tone,T.MathUtils.clamp(border/2.1,0,1));
        }
      }
      const k=verts.length/3-18;
      for(let j=0;j<8;j++)faces.push(k+j,k+j+1,k+j+9,k+j+1,k+j+10,k+j+9);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
  geo.setIndex(faces);geo.computeVertexNormals();
  // Blend compacted aggregate into the sand and reuse the coastal ground textures.
  const gravel=new T.MeshStandardMaterial({map:beach.map,normalMap:beach.normalMap,normalScale:new T.Vector2(.29,.29),
    vertexColors:true,color:'#aa9b85',roughness:1,transparent:true,depthWrite:false});
  const apron=new T.Mesh(geo,gravel);apron.receiveShadow=true;group.add(apron);
  apron.userData.yardMaterial=gravel;

  // Timber frame, open ends and a partially boarded road-facing wall.
  const cx=-25.6, near=38, far=55.8, side=5.75, eave=3.75, peak=5.98;
  for(const x of [cx-side,cx+side]){
    for(const q of [near,44,50,far]){
      timber(x,1.9,q,.26,3.8,.29,wood);
      body(x,q,.26,.29);
    }
    timber(x,3.66,(near+far)/2,.32,.38,far-near+.42,wood);
  }
  for(const q of [near,44,50,far]){
    timber(cx,3.7,q,side*2+.32,.26,.22,wood);
    timber(cx,(peak+eave)/2,q,.18,peak-eave,.18,wood);
    for(const sign of [-1,1]){
      const angle=Math.atan2(peak-eave,side);
      timber(cx+sign*side*.5,(peak+eave)/2,q,Math.hypot(side,peak-eave),.23,.23,wood,0,0,-sign*angle);
      const run=1.86,rise=(side-3.5)*Math.tan(angle);
      timber(cx+sign*(3.5+run/2),eave+rise/2,q,Math.hypot(run,rise),.15,.16,wood,0,0,-sign*Math.atan2(rise,run));
    }
  }
  for(const sign of [-1,1]){
    const angle=Math.atan2(peak-eave,side);
    const slope=Math.hypot(side+.52,peak-eave+.2);
    part('yardRoof',cx+sign*(side+.52)*.5,(eave+peak)/2-.02,46.9,slope,.12,19.65,'#935e4a',0,0,-sign*angle);
    for(let i=0;i<=22;i++){
      const length=(side+.46)*i/22;
      steel(cx+sign*length,peak+.07-length*Math.tan(angle),46.9,.065,.09,19.6,i%4?'#a16a51':'#af8167',0,0,-sign*angle);
    }
    for(const q of [37.17,56.63])timber(cx+sign*(side+.52)*.5,(eave+peak)/2-.04,q,slope,.23,.13,trim,0,0,-sign*angle);
  }
  for(let i=0;i<34;i++){
    const x=cx-side+(i+.5)*(side*2/34), roofY=peak-Math.abs(x-cx)*(peak-eave)/side;
    const h=Math.max(.08,roofY-eave);
    timber(x,eave+h/2,near-.08,.334,h,.14,planks[i%6]);
  }
  // Bays in the seaward wall frame strips of sky next to the workbench.
  for(let i=0;i<56;i++){
    const q=near+(i+.5)*(far-near)/56;
    if(q>53)continue;
    const window=q>41.8 && q<49.2;
    const h=window?1.35:3.47;
    timber(cx-side,h/2+.06,q,.14,h,.308,planks[i%6]);
    if(window)timber(cx-side,3.26,q,.14,.53,.308,planks[(i+2)%6]);
  }
  body(cx-side,(near+53)/2,.20,53-near);
  for(const q of [42,44.4,46.8,49.05])timber(cx-side,2.19,q,.19,1.73,.085,trim);
  for(const y of [1.43,2.97])timber(cx-side,y,45.55,.21,.10,7.53,trim);
  for(let i=0;i<17;i++)timber(cx+side,1.16,50.4+i*.308,.14,2.19,.3,planks[i%6]);
  body(cx+side,52.86,.19,5.25);
  // Seat the plaque on the header, with both upper corners inside the gable.
  const nameWidth=4.42,nameHeight=1.10,nameY=eave-.055+nameHeight/2;
  timber(cx,nameY,near-.22,nameWidth,nameHeight,.17,iron);
  part('yardName',cx,nameY,near-.31,nameWidth-.06,nameHeight-.04,1,white);
  part('yardNet',cx+side+.12,2.8,52.95,4.74,1.75,1,white,Math.PI/2);
  // A hanging lamp and a solid bench under the west windows.
  for(const q of [44,50]){
    // Suspend each shade from the underside of an actual transverse beam.
    steel(cx,3.54,q,.15,.07,.15,iron);
    steel(cx,3.32,q,.035,.43,.035,iron);
    part('yardShade',cx,2.99,q,.67,.26,.67,green);
    part('yardLamp',cx,2.85,q,.20,.16,.20,trim);
  }
  timber(-30,.98,45.5,1.25,.17,5.6,'#ac8a67');
  for(const x of [-30.47,-29.53])for(const q of [43.1,47.9])timber(x,.47,q,.15,.93,.15,wood);
  body(-30,45.5,1.26,5.6,1.07);
  for(const [x,q,h,c] of [[-30.25,43.8,.33,'#963f30'],[-30,44.23,.41,'#697c76'],[-30.26,44.53,.31,trim]]){
    part('yardTin',x,1.07+h/2,q,.24,h,.24,c);
    part('yardTin',x,1.075+h,q,.25,.025,.25,iron);
  }
  steel(-29.80,1.17,46.5,.34,.20,.27,'#385d65');
  steel(-29.80,1.30,46.5,.39,.09,.16,'#a5a9a0');
  const kegFloor=gravelTop(-30,49.25);
  part('yardKeg',-30,kegFloor,49.25,1,1,1,white,-.36);
  body(-30,49.25,.44,.44,kegFloor+.54);

  // Cradle dimensions follow transverse sections sampled from the V-shaped hull.
  const bx=-24.65,bq=30.6;
  part('yardSpeedboat',bx,1.23,bq,1,1,1,white);
  for(const [z,keel,sideHeight,angle] of [[-1.7,.73,.975,.42],[1.65,.944,1.395,.57]]){
    const q=bq-z;
    timber(bx,.52,q,2.46,.18,.32,wood);
    timber(bx,(keel+.61)/2,q,.17,keel-.61,.28,'#66513f');
    for(const side of [-1,1]){
      timber(bx+side*.86,.31,q,.18,.62,.24,wood,0,0,-side*.19);
      const h=sideHeight-.625;
      timber(bx+side*.68,.61+h/2,q,.15,h,.24,wood);
      timber(bx+side*.68,sideHeight-.012,q,.32,.06,.36,'#635749',0,0,side*angle);
    }
  }
  // Hull narrows towards +Z. The two outboards extend beyond the transom.
  for(const [z,w,d] of [[-4.02,1.78,1.32],[-2.08,2.51,2.62],[.41,2.57,2.38],[2.12,2.1,1.10],[3.07,1.65,.85],[3.78,.97,.63],[4.18,.38,.26]])
    body(bx,bq-z,w,d);

  // A staggered stack of pallets leads onto the loading platform beside the hull.
  function pallet(x,q,w,d,h) {
    for(const side of [-1,0,1])timber(x+side*(w/2-.13),h*.44,q,.21,h*.88,d,'#856c52');
    const boards=Math.ceil(d/.22);
    for(let i=0;i<boards;i++)timber(x,h-.046,q-d/2+(i+.5)*d/boards,w,.092,d/boards-.02,browns[i%5]);
    body(x,q,w,d,h);
  }
  pallet(-28.45,25.9,1.68,1.35,.27);
  pallet(-28.45,27.4,1.75,1.48,.5);
  pallet(-28.8,31.12,2.45,5.86,.71);
  for(const [x,q] of [[-18.7,59],[-17,59.15],[-18.35,60.65]])pallet(x,q,1.43,1.22,.33);

  // Walkable launch ramp and pier. The continuous collision shape bridges the plank seams.
  const pierQ=56,halfWidth=1.62,stations=[[-30.9,.066],[-34.8,.52],[-45.4,.52]];
  const deckP=[],idx=[];
  for(const [x,h] of stations){deckP.push(origin+x,h,-pierQ+halfWidth,origin+x,h,-pierQ-halfWidth);}
  const deck=new T.BufferGeometry();deck.setAttribute('position',new T.Float32BufferAttribute(deckP,3));
  for(let i=0;i<2;i++)idx.push(2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2);
  deck.setIndex(idx);deck.computeVertexNormals();rideables.push(rideableSurface(deck,new T.Matrix4()));
  for(let i=0;i<2;i++){
    const [a,ha]=stations[i],[b,hb]=stations[i+1],n=Math.ceil((a-b)/.28);
    for(let j=0;j<n;j++){
      const t=(j+.5)/n;
      part('yardDeckPlank',T.MathUtils.lerp(a,b,t),T.MathUtils.lerp(ha,hb,t)-.047,pierQ,(a-b)/n-.008,.095,halfWidth*2,browns[(j*3)%5],0,0,-Math.atan2(hb-ha,a-b));
    }
  }
  for(const q of [pierQ-1.5,pierQ+1.5]){
    timber(-39.9,.30,q,10.8,.21,.19,wood);
    for(const x of [-35.2,-39.8,-44.9]){
      // The wooden end sits inside the cap, 7 cm below its visible top.
      part('yardTin',x,-.385,q,.27,2.33,.27,wood);
      part('yardTin',x,.79,q,.32,.12,.32,iron);
      body(x,q,.32,.32,.85);
    }
  }
  part('lagoonRowboat',-40.9,WATER_LEVEL-.11,51.25,.95,.95,.95,white,-1.34);
  // The second rowboat rests on the dry sand alongside the shed.
  const shoreX=-35.6,shoreQ=40,boatYaw=-.32;
  const sand=surfaceHeightAt(origin+shoreX,boatyardStart+shoreQ)-.025;
  part('yardShoreBoat',shoreX,sand,shoreQ,1,1,1,white,boatYaw);
  for(const [z,width,depth] of [[-1.53,.81,.72],[-.65,1.31,1.07],[.48,1.36,1.20],[1.40,.85,.67],[1.79,.35,.21]]){
    body(shoreX+z*Math.sin(boatYaw),shoreQ-z*Math.cos(boatYaw),width,depth,undefined,boatYaw);
  }
  // Leave the central approach onto the pier open from both sides of the workshop.
  const fx=-28.3,fq=59.9,tableYaw=.16,tableFloor=gravelTop(fx,fq);
  part('yardFishTable',fx,tableFloor,fq,1,1,1,white,tableYaw);
  body(fx,fq,1.9,.84,tableFloor+.81,tableYaw);
  const bucketX=-29.48,bucketQ=59.0,bucketFloor=gravelTop(bucketX,bucketQ);
  part('campTrout',bucketX,bucketFloor,bucketQ,1,1,1,white,-.55);
  // add() already supplies the pedestrian proxy for this shared prop.
  obstacles.push({...boxObstacle(origin+bucketX,boatyardStart+bucketQ,.32,.30,-.55),walkParts:[]});

  part('boatContact',-68,WATER_LEVEL+.006,69.5,4.35,1,14.4,white,-.21);
  part('yardTrawler',-68,WATER_LEVEL,69.5,1,1,1,white,-.21);
  part('yardBuoy',-66,WATER_LEVEL-.13,42,.9,.9,.9,white);
  // Coiled line, tyre fenders, and a lifering on the inside of the frame.
  for(let i=0;i<4;i++)part('yardRope',-42.69,.55+i*.04,56.65,.85-i*.08,.85-i*.08,.65,'#bc9d70',0,Math.PI/2);
  // Hang all three rings over solid siding, clear of the end post and of the net above.
  const wallFace=cx+side+.14/2;
  for(const [key,q,size,hue] of [
    ['yardLifering',51.50,.95,white],['yardWheel',53.03,.88,'#373a38'],['yardWheel',54.54,.88,'#373a38'],
  ]){
    const y=1.38,tubeDepth=.11*size,x=wallFace+.035+tubeDepth;
    const hookY=y+(.39-.11)*size-.015;
    steel(wallFace+.011,hookY,q,.022,.17,.10,iron);
    const tip=x+.06;
    steel((wallFace+tip)/2,hookY,q,tip-wallFace,.036,.045,'#737b76');
    steel(tip,hookY+.042,q,.034,.115,.045,'#737b76');
    part(key,x,y,q,size,size,size,hue,Math.PI/2);
    body((wallFace+x+tubeDepth)/2,q,x+tubeDepth-wallFace,size);
  }

  // Low roadside fence defines the two gates. Its rails stop before either turning apron.
  for(let i=0;i<6;i++){
    const q=28+i*5.6;
    timber(-8.1,.55,q,.20,1.07,.20,browns[i%5]);body(-8.1,q,.2,.2,1.085);
    if(i===5)continue;
    for(const y of [.39,.80])timber(-8.1,y,q+2.8,.12,.15,5.63,i%2?'#8a8069':'#9a967b');
    body(-8.1,q+2.8,.16,5.6,.88);
  }
  for(const [key,x,q,yaw] of [
    ['yardDrumTeal',-20.8,39.4,.22],['yardDrumRed',-20.9,40.3,-1.1],['yardDrumYellow',-21.51,39.83,.78],
  ]){
    const floor=gravelTop(x,q);
    part(key,x,floor,q,1,1,1,white,yaw);
    body(x,q,.55,.55,floor+.873);
  }
  // An enamel sign is readable from the saddle, outside the entrance line.
  const sx=-9.85,sq=12.8;
  for(const x of [sx-1.15,sx+1.15]){timber(x,.83,sq,.14,1.65,.16,wood);body(x,sq,.16,.16);}
  timber(sx,1.65,sq,2.58,1.02,.16,green);
  part('yardDirections',sx,1.65,sq-.087,2.55,.99,1,white);
  body(sx,sq,2.58,.16);
  stops.push({entry:{x:origin-20,s:boatyardStart+42},parking:{left:origin-30,right:origin-12,front:boatyardStart+35,back:boatyardStart+59},
    interior:{left:origin+cx-side+.22,right:origin+cx+side-.22,front:boatyardStart+near,back:boatyardStart+far}});
}
