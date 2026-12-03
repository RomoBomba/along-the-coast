import * as T from 'three';
import { propWalkParts } from './prop-surfaces.js';
import { boxObstacle } from './collision.js';
import { surfaceHeightAt } from './road-surface.js';

export const stopViewRanges={
  keeperChair:24,keeperFireplace:28,keeperTable:24,keeperBooks:17,keeperPot:17,keeperMug:17,keeperRug:24,keeperLining:40,
  keeperStand:23,keeperCandles:18,keeperBookcase:26,towerTable:24,towerChair:24,towerMoss:22,
  yardBoard:96,yardBed:66,yardCorn:66,yardThorn:72,yardBlock:42,
  shoreStoneA:65,shoreStoneB:65,shoreTomato:50,campTent:130,campRing:70,campBag:40,campTrout:40,
  campHatchet:24,campFilter:24,keeperFlame:23,campFlame:75,
};

export function stopMaterials(clock){
  // Only the small patches between the logs run the flame shader.
  const fire=new T.ShaderMaterial({
    uniforms:{fireTime:clock},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 fireUv;
      void main(){
        fireUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float fireTime;
      varying vec2 fireUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise2d(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        float h=fireUv.y,t=fireTime*1.45;
        vec2 flow=vec2(fireUv.x*6.,h*3.-t);
        float eddy=noise2d(flow)*.66+noise2d(flow*2.1)*.34;
        float x=(fireUv.x-.5)*2.+(eddy-.5)*(.24+.57*h);
        float shape=(1.-h)*.82-abs(x)-.17+(eddy-.5)*.64;
        float hot=smoothstep(.0,.63,shape);
        float alpha=smoothstep(-.14,.09,shape)*smoothstep(0.,.12,h)*(1.-smoothstep(.65,1.,h));
        vec3 rgb=mix(vec3(.98,.12,.012),vec3(1.,.51,.045),hot);
        rgb=mix(rgb,vec3(1.,.87,.38),smoothstep(.53,.95,hot));
        gl_FragColor=vec4(rgb,alpha*.87);
        #include <colorspace_fragment>
      }`,
  });
  fire.forceSinglePass=true;
  const flame=[new T.PlaneGeometry(1,1).translate(0,.5,0),fire,false,undefined,false];
  const wood=document.createElement('canvas');wood.width=256;wood.height=256;
  const ctx=wood.getContext('2d');
  for(let i=0;i<12;i++){
    const y=Math.round(i*256/12),next=Math.round((i+1)*256/12);
    ctx.fillStyle=['#aa7854','#ba8a63','#b88459','#ab7c59'][i%4];ctx.fillRect(0,y,256,next-y);
    ctx.fillStyle='rgba(68,40,28,.55)';ctx.fillRect(0,y,256,1);ctx.fillRect((i*97)%256,y,1,next-y);
    for(let j=0;j<5;j++){ctx.strokeStyle='rgba(87,51,31,.14)';ctx.beginPath();const yy=y+3+j*3;
      ctx.moveTo(0,yy);ctx.bezierCurveTo(84,yy+4,141,yy-3,256,yy);ctx.stroke();}
  }
  const floor=new T.CanvasTexture(wood);floor.colorSpace=T.SRGBColorSpace;
  const timber=new T.MeshLambertMaterial({map:floor});
  const lining=new T.BoxGeometry(),{uv,normal}=lining.attributes;
  // Run the planks along the jambs. Their narrow front edges show one board.
  for(let i=0;i<uv.count;i++){
    const across=normal.getX(i)===0?.246:.054;
    uv.setXY(i,uv.getY(i),.009+uv.getX(i)*across);
  }
  return {keeperFloor:[new T.BoxGeometry(),timber,false],keeperLining:[lining,timber,false],
    campFlame:flame,keeperFlame:flame};
}

function flames(add,key,x,y,z,w,h){
  for(const yaw of [.36,.36+Math.PI/2])add(key,x,y,z,w,h,1,'#ffffff',yaw);
}

function addKeeperYard(start,x,s,add,obstacles){
  function plant(key,dx,dz,size,yaw,lift=0){
    const px=x+dx,ps=s-dz;
    add(key,px,surfaceHeightAt(px,ps)+lift,start-ps,size,size,size,'#ffffff',yaw);
  }
  // A kitchen garden behind the house, with a walking strip between the rows.
  const yaw=-.14;
  for(const [bx,bz,crop] of [[3.8,-9.35,'tomatoes'],[3.55,-11.05,'corn']]){
    const y=surfaceHeightAt(x+bx,s-bz);
    add('yardBed',x+bx,y-.022,start-s+bz,.88,.76,.59,'#ffffff',yaw);
    if(crop==='corn')plant('yardCorn',bx,bz,.79,yaw,.035);
    else for(const [i,size] of [.72,.85,.76,.86,.70].entries()){
      const along=(i-2)*.88;
      plant('shoreTomato',bx+along*Math.cos(yaw),bz-along*Math.sin(yaw)+.07*Math.cos(i*2),
        size,i*1.78,.05);
    }
  }
  // Loose outcrops on the seaward edge and at the end of the vegetable beds.
  for(const [key,dx,dz,size,angle] of [
    ['shoreStoneB',6.68,-9.27,1.18,.7],['shoreStoneA',6.38,-10.09,.70,1.4],
    ['shoreStoneA',-1.86,14.48,1.42,-.68],['shoreStoneB',-2.75,14.75,.88,2.3],
    ['shoreStoneA',-1.31,15.01,.63,1.4],['shoreStoneB',-6.02,-8.67,1.55,.54],
    ['shoreStoneA',-5.35,-8.05,.85,-1.72],
  ])plant(key,dx,dz,size,angle,-.038*size);
  for(const [dx,dz,size,angle] of [
    [-4.86,-9.80,.89,.35],[-3.72,-10.92,.55,1.92],[-4.65,-12.02,.72,-.72],
    [1.10,14.48,.85,-.73],[2.52,15.30,.53,1.67],[-.41,16.24,.70,2.35],
    [-.91,-14.72,.88,1.23],[.74,-14.07,.57,-1.84],[6.28,-14.04,.73,2.58],
    [7.48,12.18,.64,1.80],
  ])plant('yardThorn',dx,dz,size,angle,-.035);
  plant('yardBlock',5.90,-6.30,1,.51,-.025);
  obstacles.push({x:x+5.90,distance:s+6.30,radius:.23,
    walkParts:propWalkParts('yardBlock',x+5.90,s+6.30,surfaceHeightAt(x+5.90,s+6.30)-.025,.51)});
}

// Coordinates of openings follow the rebased lighthouse mesh. +Z is the front, toward decreasing road distance.
export function addKeeperHouse(start,x,s,base,add,obstacles,stops){
  const scale=.8, X=u=>x+u*scale, Z=v=>start-s+v*scale, S=v=>s-v*scale;
  const floor=base+1.98*scale;
  function wall(x1,z1,x2,z2){
    const dx=x2-x1,dz=z2-z1;
    obstacles.push(boxObstacle(X((x1+x2)/2),S((z1+z2)/2),.14*scale,Math.hypot(dx,dz)*scale,Math.atan2(dx,dz)));
  }
  wall(-3.29,3.14,.53,3.14);wall(1.99,3.14,5.21,3.14);
  wall(-3.29,-2.86,5.21,-2.86);wall(5.21,-2.86,5.21,3.14);
  wall(-3.29,-2.86,-3.29,-.86);wall(-3.29,.86,-3.29,3.14);
  for(let i=0;i<40;i++){
    const a=i*Math.PI/20,b=(i+1)*Math.PI/20,m=(a+b)/2;
    const mx=3.10*Math.sin(m),mz=3.10*Math.cos(m);
    if((mz>2.5 && Math.abs(mx)<.8) || (mx>2.6 && Math.abs(mz-.065)<.94))continue;
    wall(-5.99+3.10*Math.sin(a),-.065+3.10*Math.cos(a),-5.99+3.10*Math.sin(b),-.065+3.10*Math.cos(b));
  }
  add('keeperFloor',X(.96),floor-.026,Z(.14),8.48*scale,.052,5.98*scale,'#ffffff');
  const rise=(1.98-1.45)*scale,run=1.45*scale;
  add('keeperFloor',X(-4.01),floor-rise/2-.023,Z(0),Math.hypot(run,rise),.046,1.90*scale,'#ffffff',0,0,Math.atan2(rise,run));
  // The round masonry and the flat cottage wall meet at different depths.
  // Carry both jambs and the soffit all the way through the two cut shells.
  const passageX=X(-3.08),depth=1.40*scale,halfOpening=.82,lining=.17;
  const sill=1.41,head=4.43;
  for(const side of [-1,1]){
    const z=side*(halfOpening+lining/2);
    add('keeperLining',passageX,base+(head+sill)*scale/2,Z(z),depth,(head-sill)*scale,lining*scale,'#c3b4a2');
    obstacles.push(boxObstacle(passageX,S(z),depth,lining*scale));
  }
  add('keeperLining',passageX,base+(head+.11)*scale,Z(0),depth,2*(halfOpening+lining)*scale,.22*scale,'#c3b4a2',0,Math.PI/2);
  // Line the exposed cut edges of both entrances.
  for(const [cx,z,bottom,top] of [[1.26,3.16,1.95,4.20],[-5.985,3.28,1.45,4.03]]){
    for(const side of [-1,1])add('concrete',X(cx+side*.747),base+(bottom+top)*scale/2,Z(z),
      .072,(top-bottom)*scale,.19,'#6f6460');
    add('concrete',X(cx),base+(top+.045)*scale,Z(z),1.59*scale,.085,.22,'#786c61');
  }
  // The cottage leaf swings out over the porch. Its knob and footprint follow the baked hinge.
  const swing=Math.PI/3,c=Math.cos(swing),n=Math.sin(swing);
  const hingeX=.615,hingeZ=3.26,width=1.40;
  add('round',X(hingeX+1.14*c-.061*n),base+3.03*scale,Z(hingeZ+1.14*n+.061*c),
    .066,.063,.066,'#bca06e',-swing,Math.PI/2);
  obstacles.push(boxObstacle(X(hingeX+width*c/2),S(hingeZ+width*n/2),width*scale,.052*scale,-swing));
  add('round',X(-7.845),base+2.53*scale,Z(3.86),.066,.063,.066,'#bca06e',0,Math.PI/2);
  function prop(key,u,v,y,sx=1,sy=sx,sz=sx,yaw=0){
    add(key,X(u),y,Z(v),sx,sy,sz,'#ffffff',yaw);
  }
  prop('keeperRug',1,.18,floor+.005,1.03);
  prop('keeperFireplace',.5,-2.15,floor,.48,.39,.52);
  obstacles.push(boxObstacle(X(.5),S(-2.15),1.87,1.01));
  flames(add,'keeperFlame',X(.5),floor+.13,Z(-2.15)+.28,.54,.48);
  const chairX=X(3.12),chairS=S(.58),chairYaw=-2.23,chairBase=floor+.008;
  const chairDepth=.86;
  add('keeperChair',chairX,chairBase,start-chairS,1,1,chairDepth,'#ffffff',chairYaw);
  obstacles.push({...boxObstacle(chairX,chairS,.72,.84*chairDepth,chairYaw),
    walkParts:propWalkParts('keeperChair',chairX,chairS,chairBase,chairYaw,1,1,chairDepth)});
  const tx=X(2.75),tz=Z(-.86),top=floor+.007+.60;
  prop('keeperTable',2.75,-.86,floor+.007);
  obstacles.push({x:tx,distance:S(-.86),radius:.36,walkParts:[boxObstacle(tx,S(-.86),.56,.56,0,top)]});
  for(const [key,dx,dz,yaw] of [['keeperBooks',-.19,.08,-.22],['keeperPot',.12,-.10,.48],['keeperMug',.16,.13,-.45]])
    add(key,tx+dx,top,tz+dz,1,1,1,'#ffffff',yaw);

  // Face the furniture into the room, leaving the window between the two pieces.
  const wallFacing=-Math.PI/2;
  prop('keeperStand',4.79,1.95,floor,1,1,1,wallFacing);
  prop('keeperCandles',4.79,1.95,floor+.52,.92,.92,.92,wallFacing+.18);
  obstacles.push(boxObstacle(X(4.79),S(1.95),.47,.39,wallFacing,floor+.52));
  prop('keeperBookcase',4.91,-1.58,floor,.78,.64,.80,wallFacing);
  obstacles.push(boxObstacle(X(4.91),S(-1.58),1.26,.38,wallFacing));

  const stoneFloor=base+1.45*scale;
  prop('towerTable',-6.33,-2.00,stoneFloor,.93,.96,.93,-.12);
  obstacles.push({...boxObstacle(X(-6.33),S(-2.00),1.66,.82,-.12),
    walkParts:propWalkParts('towerTable',X(-6.33),S(-2.00),stoneFloor,-.12,.93,.96,.93)});
  prop('towerChair',-6.91,-.86,stoneFloor,1,1,1,2.94);
  obstacles.push({...boxObstacle(X(-6.91),S(-.86),.44,.49,2.94),
    walkParts:propWalkParts('towerChair',X(-6.91),S(-.86),stoneFloor,2.94)});
  // Hang the moss along the circular masonry ledge, following its tangent.
  for(const [angle,size] of [[-1.94,.65],[-2.36,.42]]){
    const radius=3.06;
    prop('towerMoss',-5.99+radius*Math.sin(angle),-.065+radius*Math.cos(angle),
      base+3.58*scale-1.83*size,size,size,size,angle+Math.PI);
  }

  addKeeperYard(start,x,s,add,obstacles);
  stops.push({kind:'lighthouse',door:{x:X(1.26),s:S(3.14)},
    seat:{x:chairX,s:chairS,y:chairBase,yaw:chairYaw+Math.PI,
      room:{left:X(-3.29),right:X(5.21),front:S(3.14),back:S(-2.86)}},
    parking:{left:x-7.8,right:x+17,front:s-15,back:s+15},
    interior:{left:X(-9.22),right:X(5.22),front:S(3.65),back:S(-3.05)}});
}

export function addHighwayCamp(start,x,s,add,obstacles,stops){
  function place(key,dx,dz,scale,yaw){
    const px=x+dx,ps=s-dz,y=surfaceHeightAt(px,ps);
    add(key,px,y,start-ps,scale,scale,scale,'#ffffff',yaw);
    return y;
  }
  const tentFloor=place('campTent',-2,-1.6,1.15,.32);
  add('boatContact',x-2,tentFloor+.018,start-s-1.6,1.51,1,1.03,'#ffffff',.32);
  const y=place('campRing',1.35,1.1,1.08,-.26);
  add('boatContact',x+1.35,y+.014,start-s+1.1,.72,1,.70,'#ffffff');
  flames(add,'campFlame',x+1.35,y+.09,start-s+1.1,.72,.63);
  place('campBag',-1.0,-.45,1,.51);
  place('campTrout',.55,2.36,1,-.38);
  place('campFilter',.12,2.52,1,.77);
  place('campHatchet',1.92,.30,1,-.94);
  stops.push({kind:'camp',door:{x,s},parking:{left:x-7,right:x+15,front:s-12,back:s+12}});
}
