// A cross section is shared by the road paint, terrain, handling and scenery.
export const detourNames = {quarry:'Песчаный карьер', highway:'Старое шоссе', lighthouse:'Дорога к маяку'};
export const detourHalfWidth = {quarry:3.65, highway:3.45, lighthouse:2.35};
const ease = x => { const t=Math.max(0,Math.min(1,x)); return t*t*(3-2*t); };

// Lateral metres from the road. The tower's rock base reaches about -39 m.
export const lighthouseBank={toe:-49, crest:-33, waterLimit:-46, halfSpan:.22};
export const lighthouseBankWeight=u=>ease((lighthouseBank.halfSpan-Math.abs(u-.5))/.11);
export function nearLighthouseBank(section,lateral,padding){
  return section?.route.kind==='lighthouse' &&
    Math.abs(section.u-.5)<lighthouseBank.halfSpan+padding/section.route.length &&
    lateral>lighthouseBank.waterLimit-padding && lateral<section.center+4+padding;
}

export function planDetours(sector,chunk,stops,random,coast,inlandReserved) {
  const sections=Array(36).fill(null);
  const kinds=['lighthouse','highway','quarry'];
  for(let i=kinds.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [kinds[i],kinds[j]]=[kinds[j],kinds[i]];
  }
  const occupied=new Set(Object.values(stops).map(s=>s/chunk));
  const base=36*sector;
  const available=sections.map((_,i)=>!occupied.has(i) && !inlandReserved(base+i));
  // An inland loop needs two consecutive chunks. The lighthouse uses the cape instead.
  const narrowBand=kinds.findIndex((_,band)=>{
    const start=band*12;
    return !available.slice(start,start+11).some((free,i)=>free && available[start+i+1]);
  });
  if(narrowBand>=0){
    const lighthouse=kinds.indexOf('lighthouse');
    [kinds[narrowBand],kinds[lighthouse]]=[kinds[lighthouse],kinds[narrowBand]];
  }
  for(let band=0;band<3;band++){
    const kind=kinds[band], first=band*12;
    let slot=first, count=2;
    if(kind==='lighthouse'){
      while(coast(base+slot)?.kind!=='cape')slot++;
    }else{
      const candidates=[];
      // Prefer a long continuous stretch, clear of driveways and bridge approaches.
      for(count=kind==='highway'?5:4;count>0;count--){
        for(let i=first;i<=first+12-count;i++){
          let clear=true;
          for(let j=i;j<i+count;j++){
            if(!available[j]){clear=false;break;}
          }
          if(clear)candidates.push(i);
        }
        if(candidates.length)break;
      }
      slot=candidates[Math.floor(random()*candidates.length)];
    }
    const route={kind,start:(base+slot)*chunk,length:count*chunk,bend:random()<.5?1:-1};
    if(kind==='highway'){
      const s=route.start+route.length*.5, section=detourSection(route,s);
      route.camp={s,offset:section.center-10,grade:section.grade};
    }
    sections.fill(route,slot,slot+count);
  }
  return sections;
}

export function detourSection(route,s){
  const u=(s-route.start)/route.length;
  const envelope=Math.sin(Math.PI*u)**2;
  const {kind,bend}=route;
  let center, grade, bypass, crest=0;
  if(kind==='highway'){
    center=envelope*(40.25+8*bend*Math.sin(2*Math.PI*u)+7*Math.sin(4*Math.PI*u));
    grade=.06+envelope*(6.5+1.3*Math.sin(2*Math.PI*u));
  }else if(kind==='quarry'){
    const reach=Math.min(30,route.length*.105);
    center=2.25+envelope*(reach+1.15*bend*Math.sin(2*Math.PI*u));
    bypass=center-Math.min(11,reach*.36)*envelope;
    const mound=(at,h)=>h*Math.exp(-(((u-at)*route.length/6.9)**2));
    crest=mound(.43,2.35)+mound(.64,2.85);
    grade=.08+.12*envelope;
  }else{
    center=-2.25-envelope*(15.5+1.1*bend*Math.sin(2*Math.PI*u));
    grade=.06+1.7*envelope;
  }
  return {route,u,envelope,center,bypass:bypass??center,grade,crest};
}

export function detourMargin(section,x){
  const width=detourHalfWidth[section.route.kind];
  return Math.max(width-Math.abs(x-section.center),section.route.kind==='quarry'?2-Math.abs(x-section.bypass):-Infinity);
}

export function shapeDetour(section,x,terrain){
  const {route,center,bypass,grade,crest,envelope,u}=section;
  const coast=route.kind==='lighthouse';
  const side=coast?-x:x;
  if(side<=3.8)return terrain;
  const margin=detourMargin(section,x);
  const shoulder=route.kind==='quarry'?14:coast?6:12;
  let weight=ease((margin+shoulder)/shoulder);
  let target=grade;
  if(route.kind==='quarry'){
    // The inside line follows the bowl floor even beside the second crest.
    target+=crest*ease((x-(center+bypass)*.5)/3+.4);
    const across=x-center;
    const rim=ease((across-5)/6);
    // Two sandy benches form the outer cut. The working floor stays wide enough
    // for the loader and both riding lines, even on otherwise flat sections.
    weight=Math.max(weight,envelope*ease((across-4)/7)*ease((34-across)/12));
    target+=envelope*rim*(2.7+.55*Math.cos(u*18)+2.1*ease((across-15)/5));
  }else if(coast){
    const bank=ease((x-lighthouseBank.toe)/(lighthouseBank.crest-lighthouseBank.toe));
    weight=Math.max(weight,lighthouseBankWeight(u)*bank*ease((-x-10)/6));
  }
  const end=ease(Math.min(u,1-u)*route.length/16);
  const shaped=terrain+(target-terrain)*weight*ease((side-3.8)/3)*end;
  if(!route.camp)return shaped;
  const camp=route.camp;
  const clearing=ease((8.5-Math.abs(x-camp.offset))/3.8)
    *ease((9.5-Math.abs(route.start+u*route.length-camp.s))/4);
  return shaped+(camp.grade-shaped)*clearing;
}
