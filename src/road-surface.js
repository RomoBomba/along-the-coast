import {onDeck,deckY,laneDistance,pondMargin} from './salt-layout.js';
import {townFirstChunk,pavedIsland,streetMouth,backEdge} from './town/layout.js';
import {KART_INSET,roadArea,bayFloor,bayStation} from './kart-layout.js';
import {onYardGravel} from './boatyard-ground.js';
import { detourHalfWidth, detourMargin, detourSection, lighthouseBank } from './detour-layout.js';
import { CHUNK, ROAD, saltSiteAt, belowBridge, kartDistance, townAt, detourAt, detourForChunk, districtIndex, groundHeight, roadCenter, roadHeight, farmDistance, marketLot, pavedLotDistance, cinemaLot, cinemaStation, stationDistance, stationLot, landmarkAt, lagoonBank, lagoonStation } from './coastline.js';

export const SAND_STRIP = {
  // Sample both asphalt edges so rising shoulder triangles stay outside the carriageway.
  columns: [-58,-38,-33,-30,-28,-26,-24,-22,-20,-18,-16,-14,-12,-10,-8,-6,-4,-ROAD,0,ROAD,4,6,8,8.7,10,10.9,12,13.3,14,16,
    18,20,22,24,27,30,33,36,40,45,50,56,64,72,82,94,99,104,108,112,118,124,130,136,140,145,
    150,155,160,166,173,182,192,204,216,228,240,253,262,270],
  maxStep: 2.1,
  lift: 0,
};
// Give the seaward slope its own triangles between the usual -58 and -38 m rows.
const lighthouseStrip={...SAND_STRIP,columns:[-58,lighthouseBank.toe,-44,...SAND_STRIP.columns.slice(1)]};
export const sandStripFor=route=>route?.kind==='lighthouse'?lighthouseStrip:SAND_STRIP;
// Salt pans need finer triangles. At each end, stitch their extra vertices to the adjacent sand strip.
const saltColumns=Array.from({length:185},(_,i)=>4+i*.5);
export const SALT_STRIP={
  columns:[...new Set([...SAND_STRIP.columns,...saltColumns])].sort((a,b)=>a-b),
  maxStep:.6,lift:0,
  height(x,s){
    if(s%CHUNK===0 && x>4 && x<=96){
      const right=SAND_STRIP.columns.findIndex(edge=>edge>=x);
      const a=SAND_STRIP.columns[right-1],b=SAND_STRIP.columns[right];
      const t=(x-a)/(b-a);
      return (1-t)*groundHeight(a,s)+t*groundHeight(b,s);
    }
    return groundHeight(x,s);
  },
};
export const ROAD_STRIP = { columns: [-ROAD,-1.9,0,1.9,ROAD], maxStep: 3.5, lift: .013, height:roadHeight };
const WALKWAY_LEFT = 8.7, WALKWAY_RIGHT = 13.3;
export const WALKWAY_STRIP = {
  columns:SAND_STRIP.columns.filter(x=>x>=WALKWAY_LEFT && x<=WALKWAY_RIGHT),
  maxStep:SAND_STRIP.maxStep,
  lift:.035,
};
const WALKWAY_TRANSITION = 15*SAND_STRIP.maxStep;

export function walkwaySpan(index) {
  if(townFirstChunk(index))return null;
  const start = index*CHUNK;
  const route=detourForChunk(index);
  if (saltSiteAt(start) || (route && route.kind!=='lighthouse') || pavedLotDistance(start)===0 || farmDistance(start)===0 || kartDistance(start)===0 ||
      ['cinema','station','lagoon'].includes(landmarkAt(index)?.kind)) return null;
  switch (districtIndex(index)) {
    case 3: return {start,length:WALKWAY_TRANSITION};
    case 10: return {start:start+CHUNK-WALKWAY_TRANSITION,length:WALKWAY_TRANSITION};
    case 11:
    case 0:
    case 1:
    case 2: return {start,length:CHUNK};
    default: return null;
  }
}

function stripHeight(worldX,s,start,length,strip) {
  if (s<start || s>start+length) return -Infinity;
  const {columns,maxStep,lift,height=groundHeight} = strip;
  const rows = Math.ceil(length/maxStep);
  const row = Math.min(rows-1,Math.floor((s-start)*rows/length));
  const near = start + row*length/rows;
  const far = start + (row+1)*length/rows;
  const v = (s-near)/(far-near);
  // Match the two triangles supporting the wheel, including the road's curve.
  const edgeX = roadCenter(near)*(1-v) + roadCenter(far)*v;
  const across = worldX-edgeX;
  if (across<columns[0] || across>columns.at(-1)) return -Infinity;
  const right = columns.findIndex((x,i)=>i>0 && across<=x);
  const a = columns[right-1], b = columns[right];
  const u = (across-a)/(b-a);
  const nearRight = height(b,near);
  const farLeft = height(a,far);
  if (u+v<=1) return lift+(1-u-v)*height(a,near)+u*nearRight+v*farLeft;
  return lift+(u+v-1)*height(b,far)+(1-v)*nearRight+(1-u)*farLeft;
}

export function surfaceHeightAt(x,distance,referenceY) {
  const index = Math.floor(distance/CHUNK);
  const start = index*CHUNK;
  const salt=saltSiteAt(distance);
  if(salt){
    const bed=stripHeight(x,distance,start,CHUNK,SALT_STRIP),u=x-salt.x,q=distance-salt.start;
    return Math.max(bed,onDeck(u,q)?deckY:-Infinity,stripHeight(x,distance,start,CHUNK,ROAD_STRIP));
  }
  const walk = walkwaySpan(index);
  const q=kartDistance(distance)-KART_INSET,u=x-roadCenter(distance);
  const kartSurface=u>ROAD ? roadArea(u,q) : '';
  return Math.max(
    q>=0 && q<16 ? bayFloor(x-roadCenter(start+KART_INSET+bayStation),q) : -Infinity,
    kartSurface==='Асфальт' ? .030 : kartSurface==='Гравий' ? .018 : -Infinity,
    townRoadHeight(x,distance),
    stripHeight(x,distance,start,CHUNK,sandStripFor(detourForChunk(index))),
    belowBridge(distance,referenceY) ? -Infinity : stripHeight(x,distance,start,CHUNK,ROAD_STRIP),
    walk ? stripHeight(x,distance,walk.start,walk.length,WALKWAY_STRIP) : -Infinity,
  );
}

export function townRoadHeight(x,s){
  const origin=townAt(s);
  if(!origin||x<roadCenter(s)+ROAD-.001||x>origin.x+backEdge)return -Infinity;
  return pavedIsland(x-origin.x,origin.s-s)?.15:ROAD_STRIP.lift;
}

// The crash mesh extends past the last beach triangle near the water.
export function crashGroundHeightAt(x,s) {
  const surface=surfaceHeightAt(x,s,-Number.MAX_VALUE);
  return Number.isFinite(surface) ? surface : groundHeight(x-roadCenter(s),s);
}

// Lengths of solid paint along the inland edge, clipped to the actual driveway mouths.
export function inlandEdgeSpans(index) {
  const start=index*CHUNK, end=start+CHUNK, route=detourForChunk(index);
  let margin;
  if(saltSiteAt(start))return [[start,start+4],[start+12,start+70],[start+78,end]];
  if(kartDistance(start)===0){
    const origin=start+KART_INSET;
    return [[start,origin+10.9],[origin+17.5,origin+51.9],[origin+58.1,end]];
  }
  if(townFirstChunk(index))margin=s=>{const o=townAt(s);return o && streetMouth(o.s-s)?1:-1;};
  else if (route?.kind==='highway') margin=s=>ROAD+detourHalfWidth.highway-detourSection(route,s).center;
  else if (pavedLotDistance(start)===0) margin=s=>marketLot(ROAD,s-start);
  else if (stationDistance(start)===0) margin=s=>stationLot(ROAD,s-start);
  else return [[start,end]];

  const spans=[];
  let painted=margin(start)<0, from=start;
  for(let s=start+1;s<=end;s++){
    const next=margin(s)<0;
    if(next===painted)continue;
    let lo=s-1, hi=s;
    while(hi-lo>.01){
      const mid=(lo+hi)/2;
      if((margin(mid)<0)===painted)lo=mid;
      else hi=mid;
    }
    const edge=(lo+hi)/2;
    if(painted)spans.push([from,edge]);
    from=edge;
    painted=next;
  }
  if(painted)spans.push([from,end]);
  return spans;
}

export function surfaceAt(lateral,distance,referenceY) {
  if (Math.abs(lateral)<=ROAD+.035 && !belowBridge(distance,referenceY)) return 'Асфальт';
  const salt=lateral>ROAD && saltSiteAt(distance);
  if(salt){
    const x=roadCenter(distance)+lateral-salt.x,q=distance-salt.start;
    if(onDeck(x,q) || laneDistance(x,q)<3.9)return 'Гравий';
    return pondMargin(x,q)>1?'Мелководье':'Песок';
  }
  if(lateral>ROAD){
    const kind=roadArea(lateral,kartDistance(distance)-KART_INSET);
    if(kind)return kind;
  }
  if (onYardGravel(lateral,distance)) return 'Гравий';
  const townY=townRoadHeight(roadCenter(distance)+lateral,distance);
  if(townY!==-Infinity)return townY>.1?'Тротуар':'Асфальт';
  const section=detourAt(distance);
  if(section && detourMargin(section,lateral)>=0){
    return section.route.kind==='highway'?'Асфальт':section.route.kind==='quarry'?'Песок':'Гравий';
  }
  if (marketLot(lateral,pavedLotDistance(distance))>=0) return 'Асфальт';
  const farm=farmDistance(distance);
  if(farm>32 && farm<44 && lateral<28 && Math.abs(farm-37.8)<3+.1*Math.max(0,lateral-10) && lateral>ROAD)return 'Гравий';
  const t=lagoonStation(distance);
  if (Math.abs(t)<CHUNK && lagoonBank(lateral,t)<0) return 'Мелководье';
  if (stationLot(lateral,stationDistance(distance))>=0) return lateral<8?'Асфальт':'Гравий';
  if (cinemaLot(lateral,cinemaStation(distance))>=0) return 'Гравий';
  if (lateral>=WALKWAY_LEFT && lateral<=WALKWAY_RIGHT) {
    const walk = walkwaySpan(Math.floor(distance/CHUNK));
    if (walk && distance>=walk.start && distance<=walk.start+walk.length) return 'Тротуар';
  }
  return 'Песок';
}
