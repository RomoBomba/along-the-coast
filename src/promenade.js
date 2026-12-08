import * as T from 'three';
import { CHUNK, WATER_LEVEL, districtIndex, landmarkAt, randomFor, roadCenter, shoreOffset } from './coastline.js';
import { surfaceHeightAt } from './road-surface.js';
import { propWalkParts } from './prop-surfaces.js';
import { boxObstacle } from './collision.js';
import { rideableSurface } from './rideable-props.js';
import { gardenGeometry, gardenPlants, gardenSite } from './garden-path.js';
import { beachBench } from './shore-walk.js';
import {browse,stroll} from './town/resident-routes.js';
import { atlasUV } from './promenade-art.js';

const groundPlane=new T.PlaneGeometry().rotateX(-Math.PI/2);
const lapNumber=index=>Math.floor(index/12);
const mod=(n,m)=>((n%m)+m)%m;

export function courtyardSite(index,fronts,reservations) {
  if(fronts.length<2) return null;
  const phase=districtIndex(index), lap=lapNumber(index);
  const cafePhase=[2,1,0][mod(lap,3)];
  const kind=phase===cafePhase?'cafe':phase===11 || phase===(cafePhase+2)%3?'court':null;
  if(!kind)return null;
  const start=index*CHUNK,[a,b]=fronts;
  const half=kind==='cafe'?3.475:2.83;
  const candidates=[
    [a.s+a.depth/2+1.35,b.s-b.depth/2-1.35],
    [b.s+b.depth/2+1.35,start+CHUNK-2],
    [start+2,a.s-a.depth/2-1.35],
  ];
  for(const [near,far] of candidates) {
    if(far-near<2*half+.4)continue;
    const s=(near+far)/2,x=roadCenter(s)+16.66;
    const bounds={left:x-3.41,right:x+3.41,front:s-half,back:s+half};
    if(reservations.some(r=>bounds.left<r.right && bounds.right>r.left &&
      bounds.front<r.back && bounds.back>r.front))continue;
    let top=surfaceHeightAt(x,s);
    for(const px of [bounds.left,x,bounds.right])for(const at of [bounds.front,s,bounds.back])
      top=Math.max(top,surfaceHeightAt(px,at));
    return {kind,x,s,y:top+.035,bounds,half};
  }
  return null;
}

// One beach entrance per town. Pick a corridor between the actual palm trunks.
export function beachEntrance(index,palms) {
  const phase=districtIndex(index), base=index-phase;
  const selected=landmarkAt(base+1)?.kind==='marina'?0:1;
  if(phase!==selected || landmarkAt(index))return null;
  for(const local of [69,45,27,60,12]) {
    const s=index*CHUNK+local, x=roadCenter(s)-6.5;
    const endS=s+7.4, endX=roadCenter(endS)+shoreOffset(endS)+4.4;
    const dx=endX-x,ds=endS-s,length=Math.hypot(dx,ds);
    const nx=ds/length,ns=-dx/length;
    const ringX=x+dx*.07+2.25*nx, ringS=s+ds*.07+2.25*ns;
    const clear=palms.every(([px,ps])=>{
      const t=Math.max(0,Math.min(1,((px-x)*dx+(ps-s)*ds)/(length*length)));
      return Math.hypot(px-x-t*dx,ps-s-t*ds)>1.75 && Math.hypot(px-ringX,ps-ringS)>1.1;
    });
    if(clear)return {x,s,dx,ds,length,nx,ns,ringX,ringS};
  }
  return null;
}

export function boardwalkGeometry(path,start) {
  const vertices=[],uv=[],indices=[];
  const {x,s,dx,ds,length,nx,ns}=path;
  // Each UV island covers eight boards. Subdivide it to follow the sand and
  // sample the same surface triangles as the wheels, including both edges.
  const islands=Math.ceil(length/1.72);
  for(let k=0;k<islands;k++) {
    const base=vertices.length/3;
    for(let row=0;row<=4;row++){
      const t=(k+row/4)/islands;
      for(let col=0;col<3;col++){
        const offset=(col-1)*.70,px=x+t*dx+nx*offset,ps=s+t*ds+ns*offset;
        vertices.push(px,surfaceHeightAt(px,ps)+.032,start-ps);
        uv.push(...atlasUV('boards',col/2,1-row/4));
      }
      if(row<4)for(let col=0;col<2;col++) {
        const a=base+3*row+col;
        indices.push(a,a+1,a+3,a+1,a+4,a+3);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(vertices.length).fill(1),3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

export function watercraftAppears(index,rideSeed) {
  return randomFor(Math.imul(index,0x9e3779b1)^Math.imul(rideSeed,0x85ebca6b))()<.35;
}

export function furnishBeach(index,path,bench,palms,reservations,obstacles,add) {
  const coast=landmarkAt(index)?.kind;
  if(coast==='lagoon' || coast==='cape')return;
  const start=index*CHUNK;
  const rnd=randomFor(Math.imul(index,0x85ebca6b)^0x2c9277b5);
  function furniture(key,station,inland,width,depth,yaw) {
    for(const shift of [0,3,-3,6,-6]){
      const s=station+shift;
      if(s<start+2 || s>start+CHUNK-2)continue;
      if(key==='lounger' && bench && Math.abs(s-bench.s)<28)continue;
      const x=roadCenter(s)+shoreOffset(s)+inland;
      const c=Math.cos(yaw),n=Math.sin(yaw);
      const halfX=(Math.abs(c)*width+Math.abs(n)*depth)/2;
      const halfS=(Math.abs(n)*width+Math.abs(c)*depth)/2;
      if(palms.some(([px,ps])=>Math.hypot(px-x,ps-s)<Math.hypot(halfX,halfS)+.55))continue;
      const bounds={left:x-halfX-.33,right:x+halfX+.33,front:s-halfS-.33,back:s+halfS+.33};
      if(reservations.some(r=>bounds.left<r.right && bounds.right>r.left && bounds.front<r.back && bounds.back>r.front))continue;
      const ground=(dx,dz)=>surfaceHeightAt(x+dx*c+dz*n,s+dx*n-dz*c);
      const left=ground(-width/2,0),right=ground(width/2,0);
      const head=ground(0,-depth/2),foot=ground(0,depth/2);
      const y=(left+right+head+foot)/4, pitch=Math.atan2(head-foot,depth), roll=Math.atan2(right-left,width);
      add('boatContact',x,y+.012,start-s,width*.69,1,depth*.69,'#ffffff',yaw,pitch,roll);
      add(key,x,y-.008,start-s,1,1,1,'#ffffff',yaw,pitch,roll);
      reservations.push(bounds);
      const walkParts=propWalkParts(key,x,s,y-.008,yaw,1,1,1,pitch,roll);
      obstacles.push({...boxObstacle(x,s,width,depth,yaw),kind:'fixture',walkParts});
      return;
    }
  }
  if(path){
    const end=path.s+path.ds, side=end-start>CHUNK/2?-1:1;
    furniture('picnicTable',end+side*11.7,8.9,1.80,1.43,.22*side);
  }
  if(bench){
    // Facing the sea (-X), the seated rider's left is +Z, or decreasing road distance.
    const s=bench.s-30;
    if(s>=start+2){
      const x=roadCenter(s)+shoreOffset(s)-7;
      add('watercraft',x,WATER_LEVEL-.035,start-s,1,1,1,'#ffffff',-.48);
    }
  }

  const clusterChance=path ? .58 : .26;
  if(rnd()>clusterChance)return;
  // On other beaches the central band also protects benches in adjacent chunks.
  const station=bench ? start+(bench.s-start<CHUNK/2?65:19) : start+33+rnd()*18;
  furniture('lounger',station,3.85,.66,1.85,-1.43+rnd()*.18);
  if(rnd()<.65)furniture('lounger',station+2.3,4.2,.66,1.85,-1.76+rnd()*.19);
}

export function promenadeChunk(index,art,group,reservations,obstacles,rideables) {
  const start=index*CHUNK,meshes=[],stops=[];
  function place(kind,x,y,s,yaw) {
    const {geometry,solids}=art[kind];
    const mesh=new T.Mesh(geometry,art.material);
    mesh.position.set(x,y,start-s);
    mesh.rotation.y=yaw;
    mesh.userData.sharedGeometry=true;
    mesh.castShadow=kind!=='towel';
    mesh.receiveShadow=true;
    group.add(mesh);
    meshes.push({mesh,s,range:kind==='cafe'?260:kind==='court'?200:140});
    const c=Math.cos(yaw),n=Math.sin(yaw);
    for(const part of solids) {
      const ox=x+part.x*c+part.z*n,os=s+part.x*n-part.z*c;
      const obstacle=boxObstacle(ox,os,part.w,part.d,yaw+part.yaw);
      obstacle.kind='fixture';
      if(part.walkTop!==undefined)obstacle.walkTop=y+part.walkTop;
      obstacles.push(obstacle);
    }
  }
  return {
    meshes,stops,
    boardwalk(palm,add) {
      const s=start+36,x=roadCenter(s)+shoreOffset(s)+8;
      let y=-Infinity;
      for(let z=-22;z<=10;z+=2)for(const dx of [-5,0,5])
        y=Math.max(y,surfaceHeightAt(x+dx,s-z));
      y+=.035;
      for(const [dx,z,h] of [[-6.3,5.5,6.1],[6.8,-4,7.2],[-6.3,-13.1,6.3],[6.8,-19,8.2],[0,-27,6.7]])
        palm(x+dx,s-z,h);
      reservations.push({left:x-6,right:x+7,front:s-12,back:s+24});
      place('boardwalk',x,y,s,0);
      const deck=rideableSurface(groundPlane,new T.Matrix4().makeScale(10,1,32).setPosition(x,y,start-s-6));
      deck.crashBox={...boxObstacle(x,s+6,10,32),bottom:y-.33,top:y};
      rideables.push(deck);
      // A low timber ramp joins the road-facing edge to the actual sand.
      const pos=[],uv=[],indices=[];
      for(let i=0;i<=4;i++){
        const ps=s-5+i*.85;
        for(const [dx,py] of [[5,y],[7,surfaceHeightAt(x+7,ps)+.018]]){
          pos.push(x+dx,py,start-ps);uv.push(...atlasUV('boards',(dx-5)/2,i/4));
        }
        const a=i*2;if(i<4)indices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(pos.length).fill(1),3));
      g.setIndex(indices);g.computeVertexNormals();
      const ramp=new T.Mesh(g,art.material);ramp.receiveShadow=true;group.add(ramp);
      meshes.push({mesh:ramp,s,range:140});rideables.push(rideableSurface(g,ramp.matrix));
      stops.push({entry:{x:x+6,s:s-3},seat:{x:x-4.25,s:s-2.8,y,yaw:Math.PI/2}});
      const z=start-s;
      function put(key,dx,dz,yaw=0,dy=0){
        add(key,x+dx,y+dy,z+dz,1,1,1,'#ffffff',yaw);
      }
      function solid(dx,dz,w,d,h,yaw=0){
        const o=boxObstacle(x+dx,s-dz,w,d,yaw,y+h);
        o.top=y+h;obstacles.push(o);return o;
      }
      put('bakery',2.55,-15.0);solid(2.55,-15,2.52,1.16,1.05);
      put('marketCoffeeCounter',.45,-15);solid(.45,-15,1.20,.77,.956);
      put('marketEspresso',.45,-15,Math.PI,.956);
      const routes=[
        {...browse(3,x+.52,z-10.8,z-3.4,y),phase:1.6},
        {...stroll(2,x-.85,z+6.2,z-6.1),floorY:y},
      ];
      function guest(face,dx,dz,yaw,height,chair,gesture,table){
        chair.visitorSeat=true;
        routes.push({face,x:x+dx,z:z+dz,yaw,floorY:y,seatHeight:height,chair,gesture,table});
      }
      guest(0,-4.25,-5.7,-Math.PI/2,.45,solid(-4.25,-5.7,1.80,.63,.84,-Math.PI/2),'look');
      for(const [tx,tz,occupied] of [[-2.7,-9.1,true],[2.7,-6.8,false]]){
        put('marketTable',tx,tz);solid(tx,tz,.60,.60,.75);
        for(const side of [-1,1]){
          const dz=tz+side*.65,yaw=side===1?Math.PI:0;
          put('marketChair',tx,dz,yaw);
          const chair=solid(tx,dz,.48,.48,.89,yaw);
          if(occupied)guest(side===1?1:3,tx,dz,yaw,.46,chair,side===1?'chat':'listen',tz);
        }
      }
      return {routes,
        canStep:(px,ps)=>Math.abs(px-x)<4.8 && ps>s-9.8 && ps<s+21.8};
    },
    balcony(x,railTop,s,depth,floors,nearHotel) {
      const pattern=mod(index+(nearHotel?0:3),5);
      if(pattern!==0 && pattern!==2)return;
      const floor=Math.min(floors-1,pattern===0?1:2);
      place('towel',x,railTop+floor*2.63,s+(pattern===0?.22:-.15)*depth,-Math.PI/2);
    },
    courtyard(fronts) {
      const site=courtyardSite(index,fronts,reservations);
      if(!site)return;
      const {kind,x,y,s,bounds,half}=site;
      reservations.push(bounds);
      place(kind,x,y,s,-Math.PI/2);
      const deck=new T.Matrix4().makeScale(kind==='cafe'?6.78:6.76,1,2*half).setPosition(x,y,start-s);
      rideables.push(rideableSurface(groundPlane,deck));
    },
    garden(fronts,add) {
      const site=gardenSite(index,fronts,reservations);
      if(!site)return;
      reservations.push(site.bounds);
      const geometry=gardenGeometry(site,start);
      const path=new T.Mesh(geometry,art.material);
      path.receiveShadow=true;
      group.add(path);
      meshes.push({mesh:path,s:site.s,range:200});
      rideables.push(rideableSurface(geometry,new T.Matrix4()));
      for(const {key,x,s,scale,radius,yaw} of gardenPlants(index,site)){
        add(key,x,surfaceHeightAt(x,s)+.035,start-s,scale,scale,scale,'#ffffff',yaw);
        if(radius)obstacles.push({x,distance:s,radius});
      }
    },
    beach(palms) {
      const path=beachEntrance(index,palms);
      if(!path)return;
      const {x,s,dx,ds,ringX,ringS}=path;
      reservations.push({left:x+dx-1,right:Math.max(x,ringX)+1,front:s-1,back:s+ds+1});
      const bench=beachBench(path,palms);
      if(bench){
        bench.y=surfaceHeightAt(bench.x,bench.s);
        place('beachBench',bench.x,bench.y,bench.s,-Math.PI/2);
        reservations.push({left:bench.x-.8,right:bench.x+.8,front:bench.s-1.3,back:bench.s+1.3});
        stops.push({entry:{x,s},seat:{...bench,yaw:Math.PI/2}});
      }
      place('ring',ringX,surfaceHeightAt(ringX,ringS),ringS,.74);
      const geometry=boardwalkGeometry(path,start);
      const mesh=new T.Mesh(geometry,art.material);
      mesh.receiveShadow=true;group.add(mesh);
      meshes.push({mesh,s,range:150});
      rideables.push(rideableSurface(geometry,new T.Matrix4()));
      return path;
    },
  };
}
