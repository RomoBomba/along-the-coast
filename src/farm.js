import * as T from 'three';
import { CHUNK, roadCenter, randomFor } from './coastline.js';
import { boxObstacle } from './collision.js';
import {stroll,wait} from './town/resident-routes.js';
import { atlasUV } from './promenade-art.js';

// Longitudinal visibility ranges include the half-length of the field.
export const farmViewRange = {
  farmBarn:350, farmFence:200, farmGate:170, farmTractor:185,
  farmWell:150, farmCorn:155, farmSunflowers:145, farmPotatoes:100,
  farmBeds:165, farmShade:115, farmCow:160, farmSheep:140, farmScarecrow:150,
  farmBale:115, farmWheelbarrow:95, farmBucket:70, farmCan:70,
};

// Tint the existing terrain once per farm. Keep the cart track sandy between the paddocks and crops.
export function tintFarmGround(geometry, roadX) {
  const positions=geometry.attributes.position, colors=[];
  const smooth=T.MathUtils.smoothstep;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i)-roadX, t=-positions.getZ(i);
    const edge=Math.min(x-6,47-x,t-6,77-t);
    const field=smooth(edge,0,5);
    const track=1-smooth(Math.abs(t-37.8)-.10*Math.max(0,x-10),2,5);
    const yard=smooth(x,25,31)*(1-smooth(Math.abs(t-42),9,15));
    const green=field*(1-Math.max(track,yard));
    const mottling=.94+.06*Math.sin(t*.54+x*.62)*Math.cos(x*.39);
    colors.push(1-field*.17-green*.45,1-field*.29-green*.05,1-field*.44-green*.35*mottling);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
}

const barnX=33.7, barnStation=42, yardHeight=.055;

// The last section is level with the sill. Both shoulders taper into the yard.
export function barnApproach(index) {
  const start=index*CHUNK, roadX=roadCenter(start+CHUNK/2);
  const sections=[[-8.45,-.022],[-7.65,.045],[-5.95,.355],[-4.25,.665],
    [-2.55,.975],[-2.16,1.012],[-1.60,1.012]];
  // Each cross-section runs from soil, across the two timber edges and boards, back to soil.
  const rows=sections.map(([offset,height])=>{
    const x=roadX+barnX+offset;
    const foot=2.49+.16+1.35*Math.max(0,height);
    const corner=(side,rise)=>[x,yardHeight+rise,-barnStation+side];
    return [corner(-foot,-.032),corner(-2.49,height-.025),corner(-2.36,height),
      corner(2.36,height),corner(2.49,height-.025),corner(foot,-.032)];
  });
  const wood=new T.Color('#e3d5c4'), rim=new T.Color('#c4b29e');
  function surface(columns,soil){
    const positions=[],uv=[],colors=[],indices=[];
    for(let i=1;i<rows.length;i++){
      const near=rows[i-1],far=rows[i];
      const plankRepeat=(sections[i][0]-sections[i-1][0])/1.7;
      for(const col of columns){
        const base=positions.length/3;
        const corners=[near[col],near[col+1],far[col+1],far[col]];
        for(const [j,point] of corners.entries()){
          positions.push(...point);
          if(soil){
            uv.push(point[0]/3.4,(start-point[2])/3.4);
          }else{
            const u=Number(j===1 || j===2),v=Number(j>=2);
            // Crosswise planks on the deck, a single lengthwise board on each rim.
            const alongDeck=col===2;
            uv.push(...(alongDeck?atlasUV('boards',u,v*plankRepeat):atlasUV('boards',v,.04+.065*u)));
            const tint=alongDeck?wood:rim;
            colors.push(tint.r,tint.g,tint.b);
          }
        }
        indices.push(base,base+1,base+2,base,base+2,base+3);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    if(soil)tintFarmGround(geometry,roadX);
    else geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    return geometry;
  }
  return {deck:surface([1,2,3],false),banks:surface([0,4],true)};
}

export function addFarm(index,add,reservations,obstacles,seed=0) {
  const start=index*CHUNK, roadX=roadCenter(start+CHUNK/2), ground=yardHeight;
  const rnd=randomFor((285281+index*5741)^Math.imul(seed,0x9e3779b1));
  const animals=[];
  const halfTurn=Math.PI/2;
  reservations.push({left:roadX+4,right:roadX+47,front:start+5,back:start+78});
  function prop(key,x,t,angle=0,sx=1,sy=1,sz=1,lift=0){
    add(key,roadX+x,ground+lift,-t,sx,sy,sz,'#ffffff',angle);
  }
  function solid(x,t,width,depth,height,angle=0){
    const obstacle={...boxObstacle(roadX+x,start+t,width,depth,angle),kind:'fixture',top:ground+height};
    obstacles.push(obstacle);
    return obstacle;
  }
  // One slim collision box per straight run, regardless of the number of fence sections.
  function fence(key,x,t,endX,endT){
    const dx=endX-x,dt=endT-t,length=Math.hypot(dx,dt),angle=Math.atan2(dt,dx);
    const wood=key==='farmFence', pitch=wood?3:4.33;
    const count=Math.max(1,Math.round(length/pitch));
    for(let i=0;i<count;i++){
      const f=(i+.5)/count;
      prop(key,x+dx*f,t+dt*f,angle,length/(count*pitch),1,1,wood?-.13:-.34);
    }
    solid((x+endX)/2,(t+endT)/2,length,wood?.23:.13,wood?1.43:1.25,angle);
  }
  fence('farmFence',10,11,43,11);
  fence('farmFence',43,11,43,71);
  fence('farmFence',10,71,43,71);
  fence('farmFence',10,11,10,34);
  fence('farmFence',10,42,10,71);

  // Two adjoining paddocks share the middle gate line.
  // Keep a turning space between the pens and the outer fence at both ends of the lane.
  for(const x of [16.7,25.3,33.9])fence('farmGate',x,51,x,64.5);
  for(const t of [51,64.5])fence('farmGate',16.7,t,33.9,t);
  for(const [key,x,t,heading] of [
    ['farmCow',19.7,55,.8],['farmCow',21.7,60.7,-1.45],
    ['farmSheep',27.9,54.7,-.9],['farmSheep',31.4,58.5,1.75],['farmSheep',28.3,62.1,.22],
  ]){
    const cow=key==='farmCow', angle=heading+(rnd()-.5)*.6;
    const homeX=roadX+x+(rnd()-.5)*.35, homeZ=-t+(rnd()-.5)*.35;
    const obstacle=solid(x,t,cow?.76:.51,cow?2.48:1.20,cow?1.5:.84,angle);
    obstacle.mobile=true;
    animals.push({key,homeX,homeZ,angle,obstacle,radius:cow?1.10:.76,
      direction:rnd()<.5?-1:1,pace:(cow?.63:.52)*(.90+.20*rnd()),
      rest:12+8*rnd(),steps:3.8+2*rnd(),offset:28*rnd()});
  }

  const crops=['farmPotatoes','farmCorn','farmSunflowers'];
  const first=Math.floor(rnd()*3), direction=rnd()<.5?1:-1;
  for(let row=0;row<6;row++){
    const crop=crops[(3+first+direction*Math.floor(row/2))%3];
    const t=15.3+row*3;
    for(const x of [14.8,20,25.2]){
      prop('farmBeds',x,t);
      if(crop==='farmPotatoes'){
        for(let n=-2;n<=2;n++)prop(crop,x+n*.99,t+(rnd()-.5)*.14,rnd()*.38-.19,1,1,1,.08);
      }else if(crop==='farmCorn'){
        prop(crop,x,t,row%2*Math.PI,1.1,1,1,.06);
      }else{
        for(const offset of [-1.29,1.29])prop(crop,x+offset,t,(rnd()-.5)*.24,.86,1,.86,.065);
      }
    }
  }
  prop('farmScarecrow',11.7,25.8,-1.08);
  solid(11.7,25.8,.13,.14,1.6);

  // The barn body occupies the rear ten metres, just behind the ramp landing.
  prop('farmBarn',barnX,barnStation,-halfTurn,1,1,1,-.24);
  solid(37.05,42,10.1,18.0,8.85);
  const [tx,tt,tractorYaw]=rnd()<.5?[20.7,44.8,-.78]:[26.3,47.8,.95];
  prop('farmTractor',tx,tt,tractorYaw);
  prop('farmShade',tx,tt,tractorYaw,1.31,1,2.25,.012);
  solid(tx,tt,2.29,4.17,2.96,tractorYaw);
  prop('farmWell',30.7,29.4,.14);
  solid(30.7,29.4,1.56,1.50,1.05,.14);
  prop('farmWheelbarrow',28.7,32.2,-.83);
  solid(28.7,32.2,.64,1.42,.64,-.83);
  prop('farmCan',29.3,28.9,.72);
  prop('farmBucket',32.1,29.8,-.34);

  const baleShift=rnd()<.5?0:2.3;
  for(const [baseX,t,a] of [[32.1,32,.02],[33.2,32,-.06],[32.6,31.35,.10],[36.2,31.7,-.36],[34.7,53.3,.55],[37,56.2,-.15]]){
    const x=baseX+baleShift;
    prop('farmBale',x,t,a,1.20,1.20,1.20,-.045);
    solid(x,t,1.19,.56,.46,a);
  }
  prop('farmBale',32.65+baleShift,32,.04,1.20,1.20,1.20,.41);
  solid(32.65+baleShift,32,1.19,.56,.91,.04);
  return {
    population:{
      routes:[wait(1,roadX+19.4,-32.55,.14,undefined,'inspect'),stroll(3,roadX+15.2,-61.5,-53.5,2)],
      canStep:(px,ps)=>px>roadX+10.3 && px<roadX+42.7 && ps>start+31.7 && ps<start+70.7,
    },
    kind:'farm',animals,entry:{x:roadX+13,s:start+38},door:{x:roadX+23,s:start+38},
    parking:{left:roadX+4.9,right:roadX+46,front:start+5,back:start+77},
  };
}
