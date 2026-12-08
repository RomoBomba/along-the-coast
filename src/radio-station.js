import * as T from 'three';
import { CHUNK, roadCenter, randomFor } from './coastline.js';
import { boxObstacle } from './collision.js';
import { propWalkParts } from './prop-surfaces.js';
import { parkCar } from './parking.js';

export function stationMaterials(){
  const c=document.createElement('canvas');c.width=512;c.height=100;
  const g=c.getContext('2d');
  g.fillStyle='#522d29';g.fillRect(0,0,512,100);
  g.strokeStyle='#d99c73';g.lineWidth=4;g.strokeRect(7,7,498,86);
  g.fillStyle='#ffd2ac';g.textAlign='center';g.font='bold 59px Arial';g.fillText('В ЭФИРЕ',256,71);
  const sign=new T.CanvasTexture(c);sign.colorSpace=T.SRGBColorSpace;
  const stucco=document.createElement('canvas');stucco.width=stucco.height=256;
  const paint=stucco.getContext('2d'), pixels=paint.createImageData(256,256),grain=randomFor(7109);
  for(let i=0;i<pixels.data.length;i+=4){
    const tone=223+Math.floor(grain()*31);
    pixels.data.set([tone,tone,tone,255],i);
  }
  paint.putImageData(pixels,0,0);
  const finish=new T.CanvasTexture(stucco);finish.colorSpace=T.SRGBColorSpace;
  finish.wrapS=finish.wrapT=T.RepeatWrapping;
  const plaster=new T.MeshStandardMaterial({map:finish,roughness:.96});
  // Sample the plaster at the same scale on adjoining piers and lintels.
  plaster.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #if defined(USE_INSTANCING) && defined(USE_MAP)
        vec3 p=(instanceMatrix*vec4(position,1.0)).xyz;
        vec3 face=abs(mat3(instanceMatrix)*normal);
        vMapUv=.30*(face.y>max(face.x,face.z)?p.xz:(face.x>face.z?p.zy:p.xy));
      #endif`);
  };
  return {
    studioWall:[new T.BoxGeometry(),plaster,true],
    studioFloor:[new T.BoxGeometry(),plaster,false],
    studioLamp:[new T.BoxGeometry(),new T.MeshBasicMaterial(),false],
    studioOnAir:[new T.PlaneGeometry(),new T.MeshBasicMaterial({map:sign}),false],
  };
}

export function addRadioStation(index,add,buildings,obstacles){
  const start=index*CHUNK, stationS=start+43;
  const origin=roadCenter(stationS)+28, yaw=-Math.PI/2;
  // Local u follows the frontage, and positive v faces the highway.
  const point=(u,v)=>({x:origin-v,s:stationS-u});
  const cream='#d9c5a5', teal='#365655', copper='#bb7858', timber='#a57550', metal='#63716b';
  const rect=(left,right,front,back)=>({left:origin-back,right:origin-front,front:stationS-right,back:stationS-left});
  buildings.push(rect(-18,20,-11,24));
  function part(key,u,v,y,w,h,d,hue='#ffffff',angle=0,pitch=0){
    const p=point(u,v);add(key,p.x,y,start-p.s,w,h,d,hue,yaw+angle,pitch);
  }
  function contact(u,v,w,d,top,angle=0){
    const p=point(u,v);
    const obstacle={...boxObstacle(p.x,p.s,w,d,yaw+angle,top),kind:'fixture',top};
    obstacles.push(obstacle);return obstacle;
  }
  function wall(u,v,w,d,bottom,top,hue=cream){
    part('studioWall',u,v,(bottom+top)/2,w,top-bottom,d,hue);
    if(bottom<1.85)contact(u,v,w,d,top);
  }
  function trim(u,v,y,w,h,d,hue=teal){part('concrete',u,v,y,w,h,d,hue);}

  // The sleeve of the open-front control-room model fits inside the bungalow.
  part('studioFloor',1.1,0,.084,11.02,.108,6.70,'#86715d');
  part('studioFloor',1.1,4.35,.078,11.35,.070,2.25,'#ad9c84');
  part('radioRoom',-1.52,-.82,.137,1,1,1);
  const deskU=4.26, deskV=.15, deskAngle=-.28, floorY=.138;
  const drumU=4.14, drumV=-1.85, drumY=floorY+.0091;
  part('radioDrums',drumU,drumV,drumY,1,1,1);
  // The kick, floor tom, throne and cymbal tripods leave open space between their footprints.
  for(const [u,v,w,d,h] of [
    [0,.14,.67,.54,.99],[-.58,-.16,.46,.47,.61],[.16,-.31,.41,.42,.71],
    [.04,-.72,.37,.36,.57],[-.92,.1,.38,.28,1.08],[.77,.04,.45,.28,1.26],
    [.56,-.22,.30,.34,.95],
  ])contact(drumU+u,drumV+v,w,d,drumY+h);

  // The speaker and the face of the guitar point back into the room.
  part('radioAmp',5.81,2.88,floorY,1,1,1,'#ffffff',Math.PI);
  contact(5.81,2.88,.635,.287,floorY+.544,Math.PI);
  const standU=4.96, standV=2.79, standY=floorY+.01334;
  part('radioStand',standU,standV,standY,1,1,1,'#ffffff',Math.PI);
  // In the stand's frame the body bears on the pads at x=±.10 and the neck rests in the yoke.
  part('radioGuitar',standU,standV-.103,standY+.09845,1,1,1,'#ffffff',Math.PI,-.070);
  contact(standU,standV+.081,.356,.446,standY+.15,Math.PI);
  contact(standU,standV-.045,.34,.15,standY+.55,Math.PI);
  contact(standU,standV+.09,.085,.12,standY+1.04,Math.PI);
  part('radioRug',2.43,.05,floorY+.001,1,1,1,'#ffffff',Math.PI/2);
  part('radioDesk',deskU,deskV,floorY,1,1,1,'#ffffff',deskAngle);
  // Place the front of the cushion towards the mic, with space for the seated rider's knees.
  const chairU=deskU+.98*Math.sin(deskAngle), chairV=deskV+.98*Math.cos(deskAngle);
  const chair=point(chairU,chairV), chairAngle=deskAngle+Math.PI, chairYaw=yaw+chairAngle;
  const interior=rect(-4.31,6.5,-3.18,3.20);
  // Local centre and five-degree swivel of the black console chair in the control-room GLB.
  const operatorU=-1.52, operatorV=-.82+.795, swivel=Math.PI/36;
  const operator={...point(operatorU,operatorV),y:.137,yaw:yaw+swivel};
  const operatorChair=contact(operatorU,operatorV,.62,.68,1.24,swivel);
  operatorChair.visitorSeat=true;
  part('keeperChair',chairU,chairV,floorY,1,1,.86,'#ffffff',chairAngle);
  obstacles.push({...boxObstacle(chair.x,chair.s,.76,.84*.86,chairYaw),top:floorY+.85,
    walkParts:propWalkParts('keeperChair',chair.x,chair.s,floorY,chairYaw,1,1,.86)});
  for(const [u,v,w,d,top,angle] of [
    [-1.52,-1.12,1.94,.97,1.4,0],
    [-3.68,.13,.69,.88,1.77,0],[-.18,-.67,.70,.64,1.49,0],
    [.46,.64,.20,1.14,2.05,-.46],[deskU,deskV,1.20,.70,floorY+.75,deskAngle],
  ])contact(u,v,w,d,top,angle);
  wall(1.1,-3.28,11.1,.16,.13,3.28);
  // Side walls meet the inner faces of the front and back walls at v=3.19 and -3.20.
  wall(-4.37,-.005,.16,6.39,.13,3.28);
  wall(6.57,-.005,.16,6.39,.13,1.66);
  wall(6.57,-.005,.16,6.39,2.54,3.28);
  for(const [v,d] of [[-2.8,.8],[2.695,.99]])wall(6.57,v,.16,d,1.66,2.54);
  for(const v of [-2.4,-.86,.68,2.2]){
    trim(6.57,v,2.1,.19,.88,.075);
  }
  for(const y of [1.65,2.55])trim(6.59,-.10,y,.29,.085,4.76);
  trim(6.663,0,.34,.036,.38,6.55,teal);
  // The perimeter sill and hood shade the open side windows.
  trim(6.81,-.10,2.67,.53,.075,4.99,copper);
  for(const v of [-2.17,1.96])trim(6.77,v,2.60,.36,.065,.065,teal);
  // Use the same edges for the masonry openings, their linings and jamb contacts.
  const frontV=3.27, windowLeft=-3.95, windowRight=1.30, windowSill=.97, windowHead=2.66;
  const doorLeft=2.11, doorRight=3.49, doorHead=2.34, frame=.075;
  function frontWall(left,right,bottom,top){
    wall((left+right)/2,frontV,right-left,.16,bottom,top);
  }
  frontWall(-4.45,6.65,windowHead,3.28);
  frontWall(-4.45,windowLeft,.13,windowHead);
  frontWall(windowLeft,windowRight,.13,windowSill);
  frontWall(windowRight,doorLeft,.13,windowHead);
  frontWall(doorLeft,doorRight,doorHead,windowHead);
  frontWall(doorRight,6.65,.13,windowHead);
  const windowMid=(windowLeft+windowRight)/2, windowWidth=windowRight-windowLeft;
  trim(windowMid,frontV,windowSill+frame/2,windowWidth,frame,.29,timber);
  trim(windowMid,frontV,windowHead-frame/2,windowWidth,frame,.23);
  for(const u of [windowLeft+frame/2,windowMid,windowRight-frame/2]){
    trim(u,frontV,(windowHead+windowSill)/2,frame,windowHead-windowSill-2*frame,.205);
  }
  const jambTop=doorHead-frame;
  trim((doorLeft+doorRight)/2,frontV,doorHead-frame/2,doorRight-doorLeft,frame,.23);
  for(const u of [doorLeft+frame/2,doorRight-frame/2]){
    trim(u,frontV,(floorY+jambTop)/2,frame,jambTop-floorY,.23);
    contact(u,frontV,frame,.23,jambTop);
  }
  // Fascia, flashing and a shallow cantilever over the public entrance.
  part('studioWall',1.1,-.04,3.37,11.55,.18,7.11,teal);
  trim(1.1,-.04,3.475,11.61,.045,7.16,'#a8a79a');
  part('studioWall',1.11,4.28,2.93,11.56,.14,2.13,'#c7ab85');
  trim(1.11,5.35,2.95,11.58,.20,.095,teal);
  trim(1.11,5.403,3.004,11.52,.045,.02,copper);
  for(const u of [-4.21,6.42]){
    wall(u,5.12,.105,.105,.10,2.90,teal);
    trim(u,5.12,.22,.16,.24,.16,metal);
  }
  trim(-1.4,3.53,3.67,4.04,1.15,.16,teal);
  part('radioPoster',-1.4,3.616,3.67,3.91,1.02,1);
  part('studioOnAir',4.96,3.358,2.15,1.53,.30,1);
  for(const u of [4.1,5.9])trim(u,3.363,1.35,.038,1.98,.075,timber);
  for(const u of [-1.6,4.25]){
    trim(u,.3,3.205,1.43,.15,.26,metal);
    part('studioLamp',u,.3,3.116,1.33,.034,.20,'#ffe3bd');
  }
  // Broadcast mast, four concrete pads, and the low perimeter rail.
  part('radioTower',-10.6,-4.4,.13,.105,.105,.105);
  for(const u of [-14.04,-7.16])for(const v of [-7.84,-.96]){
    part('studioFloor',u,v,.13,1.08,.18,1.08,'#a6a197');
  }
  for(const [u,v,w,d] of [[-10.6,-8.6,8.6,.09],[-10.6,-.20,8.6,.09],[-14.85,-4.4,.09,8.45],[-6.35,-4.4,.09,8.45]]){
    for(const y of [.48,.99])trim(u,v,y,w,.065,d,metal);
    contact(u,v,w,d,1.05);
  }
  for(const u of [-14.85,-10.6,-6.35])for(const v of [-8.6,-.20])trim(u,v,.57,.11,1.04,.11,teal);
  for(const u of [-14.85,-6.35])trim(u,-4.4,.57,.11,1.04,.11,teal);
  // Roadside enamel blade has artwork on both sides for the return trip.
  const blade=point(17,9.0);
  for(const dx of [-.60,.60]){
    add('concrete',blade.x+dx,1.44,start-blade.s,.11,2.78,.11,teal);
    obstacles.push({...boxObstacle(blade.x+dx,blade.s,.11,.11,0,2.83),top:2.83});
  }
  add('concrete',blade.x,2.86,start-blade.s,2.63,1.02,.14,teal);
  for(const side of [-1,1])add('radioPoster',blade.x,2.86,start-blade.s+side*.075,2.55,.95,1,'#ffffff',side>0?0:Math.PI);
  const planterU=7.85;
  part('studioFloor',planterU,-.05,.12,1.58,.15,5.08,'#9b8b74');
  part('studioFloor',planterU,-.05,.206,1.42,.035,4.91,'#6c5343');
  for(const [v,scale,angle] of [[-1.65,.52,.7],[-.10,.66,1.6],[1.53,.52,3.3]]){
    part('floweringShrub',planterU,v,.22,scale,scale,scale,'#ffffff',angle);
  }
  for(const u of [-13,-9.6,-6.2])trim(u,9.3,.069,.075,.014,5.15,'#c6bda8');
  const car=point(-11.3,9.4);
  parkCar(add,obstacles,start,'parkedWagon',car.x,car.s,yaw,'#819d99');
  return {kind:'radio',door:point(2.8,3.35),studioWindow:point(-1.3,3.35),entry:point(2.8,8),parking:rect(-16,17,5.5,24),
    interior,operator,population:{
      routes:[{face:1,x:operator.x,z:start-operator.s,yaw:operator.yaw+Math.PI,floorY:operator.y+.062,
        seatHeight:.52,chair:operatorChair,gesture:'watch'}],
      canStep:(x,s)=>x>=interior.left && x<=interior.right && s>=interior.front && s<=interior.back,
    },seat:{...chair,y:floorY,yaw:chairYaw+Math.PI,viewYaw:chairYaw-1.10,cameraAnchorHeight:1.19,room:interior}};
}
