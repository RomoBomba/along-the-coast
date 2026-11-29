import * as T from 'three';
import { CHUNK, detourAt, roadCenter } from './coastline.js';
import { detourMargin } from './detour-layout.js';
import { addKeeperHouse,addHighwayCamp } from './route-stops.js';
import { rideableSurface } from './rideable-props.js';
import { boxObstacle, POST_HEIGHT, roadsidePost } from './collision.js';
import { surfaceHeightAt } from './road-surface.js';

const labels={quarry:'КАРЬЕР',highway:'СТАРОЕ ШОССЕ',lighthouse:'К МАЯКУ'};
const signKey=(kind,reverse)=>kind+(reverse?'Return':'Turn');
const boardFromTurn=16, boardOffset=-8.6;

export function detourSigns(){
  const shapes={},plane=new T.PlaneGeometry();
  for(const [kind,label] of Object.entries(labels))for(const reverse of [false,true]){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=144;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=kind==='quarry'?'#6b4935':'#254b47';ctx.fillRect(0,0,512,144);
    ctx.strokeStyle='#f4e6c3';ctx.lineWidth=5;ctx.strokeRect(7,7,498,130);
    ctx.fillStyle=ctx.strokeStyle;
    const right=(kind!=='lighthouse')!==reverse;
    ctx.font='bold 46px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(label,right?210:302,76,345);
    ctx.save();ctx.translate(right?438:74,72);ctx.scale(right?1:-1,1);
    ctx.beginPath();ctx.moveTo(-28,-5);ctx.lineTo(5,-5);ctx.lineTo(5,-18);ctx.lineTo(29,0);ctx.lineTo(5,18);ctx.lineTo(5,5);ctx.lineTo(-28,5);ctx.fill();
    ctx.restore();
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    shapes[signKey(kind,reverse)]=[plane,new T.MeshLambertMaterial({map}),false,undefined,false];
  }
  return shapes;
}

export function addDetourScenery(index,route,add,obstacles,stops){
  const start=index*CHUNK, {kind,length}=route, sign=kind==='lighthouse'?-1:1;
  const at=f=>route.start+f*length;
  const owns=s=>s>=start&&s<start+CHUNK;
  function place(key,offset,s,scale,yaw=0,sink=0){
    const x=roadCenter(s)+offset;
    add(key,x,surfaceHeightAt(x,s)-sink,start-s,scale,scale,scale,'#ffffff',yaw);
    return x;
  }
  for(const reverse of [false,true]){
    const s=route.start+(reverse?length-4:4);
    if(!owns(s))continue;
    const x=roadCenter(s)+sign*7.9, y=surfaceHeightAt(x,s),z=start-s;
    add('concrete',x,y+.91,z+(reverse?.102:-.102),.11,1.82,.11,'#81786b');
    add('concrete',x,y+1.72,z,2.65,.78,.09,'#54605b');
    add(signKey(kind,reverse),x,y+1.72,z+(reverse?-.051:.051),2.61,.74,1,'#ffffff',reverse?Math.PI:0);
    obstacles.push({x,distance:s,radius:.10});
  }
  if(kind==='highway'){
    const camp=route.camp;
    if(camp && owns(camp.s))addHighwayCamp(start,roadCenter(camp.s)+camp.offset,camp.s,add,obstacles,stops);
    // Reflector posts mark the outside edge against the sky at the two curves.
    for(let s=route.start+30;s<route.start+length-25;s+=18){
      if(!owns(s))continue;
      const x=roadCenter(s)+detourAt(s).center+4.85,z=start-s,y=surfaceHeightAt(x,s);
      add('concrete',x,y+POST_HEIGHT/2,z,.13,POST_HEIGHT,.14,'#e3d9bb');
      add('glass',x,y+.62,z,.139,.15,.15,'#d5975e');
      obstacles.push(roadsidePost(x,s,y,.139,.15));
    }
  }else if(kind==='quarry'){
    const s=at(.52);
    if(owns(s)){
      const offset=detourAt(s).bypass-6;
      const x=place('routeLoader',offset,s,1,.20,.035);
      add('boatContact',x,surfaceHeightAt(x,s)+.016,start-s,1.70,1,3.85,'#ffffff',.20);
      obstacles.push({...boxObstacle(x,s,2.85,7.65,.20),top:surfaceHeightAt(x,s)+3.5});
    }
  }else{
    const entry=route.start+boardFromTurn;
    if(owns(entry)){
      const yaw=.48, x=place('yardBoard',boardOffset,entry,.94,yaw,.035);
      obstacles.push(boxObstacle(x,entry,1.60,.16,yaw));
    }
    const s=at(.5);
    if(owns(s)){
      const offset=detourAt(s).center-11.4;
      const x=place('routeTower',offset,s,.80,0,1.08);
      addKeeperHouse(start,x,s,surfaceHeightAt(x,s)-1.08,add,obstacles,stops);
    }
  }
}

// Reserve both the painted track and space for the outside of a turning motorcycle.
export function nearDetour(route,x,s,padding){
  if(!route || s<route.start || s>=route.start+route.length)return false;
  const section=detourAt(s),lateral=x-roadCenter(s);
  if(route.camp && Math.abs(s-route.camp.s)<8+padding && Math.abs(lateral-route.camp.offset)<6+padding)return true;
  if(detourMargin(section,lateral)>-padding-1.5)return true;
  if(route.kind==='lighthouse' && Math.abs(s-route.start-boardFromTurn)<2+padding
      && Math.abs(lateral-boardOffset)<1.5+padding)return true;
  if(route.kind==='lighthouse' && Math.abs(section.u-.5)<.14 && lateral<section.center+4 && lateral> -43)return true;
  return route.kind==='quarry' && section.u>.28 && section.u<.77
    && lateral>section.bypass-8-padding && lateral<section.center+9+padding;
}

// The source is a rectangular terrain tile. Sink its perimeter into the actual hillside,
// keeping the blasted face turned toward the rider on either approach.
export function addRoadCutting(index,route,parts,group,rideables,decor){
  const s=route.start+route.length*.52;
  if(Math.floor(s/CHUNK)!==index)return;
  const lane=at=>roadCenter(at)+detourAt(at).center;
  const yaw=-Math.PI/2-Math.atan((lane(s+1)-lane(s-1))/2);
  const c=Math.cos(yaw),n=Math.sin(yaw),origin=lane(s)+15;
  const local=new T.Vector3();
  for(const [source,material,,matrix] of parts){
    const geometry=source.clone(),positions=source.getAttribute('position');
    const xyz=new Float32Array(positions.count*3);
    for(let i=0;i<positions.count;i++){
      local.fromBufferAttribute(positions,i).applyMatrix4(matrix);
      const x=origin+.82*(local.x*c+local.z*n),at=s+.82*(local.x*n-local.z*c);
      const edge=T.MathUtils.smoothstep(15-Math.abs(local.x),0,6)
        *T.MathUtils.smoothstep(local.z+6.92,0,6)*T.MathUtils.smoothstep(6.92-local.z,0,2.5);
      xyz.set([x,surfaceHeightAt(x,at)-.30+.63*local.y*edge,index*CHUNK-at],i*3);
    }
    geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
    geometry.deleteAttribute('normal');geometry.computeVertexNormals();
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const mesh=new T.Mesh(geometry,material);mesh.receiveShadow=true;group.add(mesh);
    rideables.push(rideableSurface(geometry,mesh.matrix));
    decor.push({mesh,s,range:195});
  }
}
