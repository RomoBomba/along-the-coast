import {saltName,saltGround} from './salt-layout.js';
import {KART_INSET} from './kart-layout.js';
import {townFirstChunk,nearZ,farZ,backEdge} from './town/layout.js';
import { detourNames, detourSection, lighthouseBank, lighthouseBankWeight, planDetours, shapeDetour } from './detour-layout.js';
export const CHUNK = 84;
export const ROAD = 3.8;
export const WATER_LEVEL = -.23;
export const SHORE_CENTER = -24.5;
export const SHORE_WAVES = [[2.65, .028], [2, .011]];

export function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const ROAD_WAVES = [[4.8, .0033], [1.42, .0107]];
const waveOffset = (waves, s) => waves[0][0] * Math.sin(s * waves[0][1]) + waves[1][0] * Math.sin(s * waves[1][1]);
export const roadCenter = (s) => waveOffset(ROAD_WAVES, s);
export const roadHeading = (s) => Math.atan2(roadCenter(s+.5)-roadCenter(s-.5),1);
const defaultBoatyardStart = 18*CHUNK;
export let boatyardStart = defaultBoatyardStart;
const yardWaterline = -39.5;
const yardShelf = [-8,21,66,94];
const yardWadingWidth = 4;
const yardApproachFade = 24;
export function shoreOffset(s) {
  const natural=SHORE_CENTER+waveOffset(SHORE_WAVES,s);
  const q=s-boatyardStart,[start,near,far,end]=yardShelf;
  if(q<=start || q>=end)return natural;
  const blend=smooth((q-start)/(near-start))*smooth((end-q)/(end-far));
  return natural+(yardWaterline-natural)*blend;
}
export function shallowWaterLimit(s) {
  const q=s-boatyardStart;
  // Follow the visible surf for one approach chunk on each side of the yard.
  const distanceToYard=Math.max(-q,q-CHUNK,0);
  const wading=yardWadingWidth*smooth((CHUNK-distanceToYard)/yardApproachFade);
  const shore=shoreOffset(s)+.85-wading;
  const fromPier=Math.abs(q-56);
  if(fromPier<3.5){
    const tip=roadCenter(boatyardStart+42)-roadCenter(s)-45.15;
    return shore+Math.min(0,tip-shore)*smooth((3.5-fromPier)/(3.5-1.76));
  }
  const section=detourAt(s);
  if(section?.route.kind!=='lighthouse')return shore;
  return shore+(lighthouseBank.waterLimit-shore)*lighthouseBankWeight(section.u);
}
export const roadGLSL = (s) => ROAD_WAVES.map(([height, frequency]) => `${height}*sin(${s}*${frequency})`).join('+');
export function shoreGLSL(s) {
  const shore=[SHORE_CENTER,...SHORE_WAVES.map(([h,f])=>`${h.toFixed(2)}*sin(${s}*${f})`)].join('+');
  const [start,near,far,end]=yardShelf.map(x=>x.toFixed(1));
  const q=`(${s}-yardStart)`;
  return `mix(${shore},${yardWaterline},smoothstep(${start},${near},${q})*(1.0-smoothstep(${far},${end},${q})))`;
}

const smooth = (t) => {
  const n = Math.max(0, Math.min(t, 1));
  return n * n * (3 - 2 * n);
};

export const hasSportsCourt=index=>((index%24)+24)%24===2;
export const hasBuildingSite=index=>((index%36)+36)%36===11;

const cycle = (position) => ((position % 12) + 12) % 12;
export const districtIndex = (chunk) => cycle(chunk);

// Periods are measured along the endless road, including travel in reverse.
const wrap = (s, period) => s - period * Math.floor(s / period);
export const LAGOON_PERIOD = 24 * CHUNK;
export const LAGOON_CENTER = 10 * CHUNK;
export const LAGOON_SHELF_END = 27;
export const CINEMA_PERIOD = 36 * CHUNK;
export const CINEMA_START = 5 * CHUNK;
export const MARKET_START = 3 * CHUNK;
export const STATION_START = 17 * CHUNK;
export const lagoonStation = s => wrap(s, LAGOON_PERIOD) - LAGOON_CENTER;


// Each 3 km sector has four buildable stretches, clear of bridges and coastal landmarks.
const bands=[[4,5,6],[12,13,14,15,16,17],[19,20,21,22,23,24],[27,28,29,30]];
// The first sector has an extra stop. Each of its five bands has a clear road approach.
const firstSectorBands=[[5],[12,15,16],[18],[21,22,23,24],[29,30]];
const boatyardSites=firstSectorBands.flat().filter(i=>districtIndex(i)>=4 && districtIndex(i)<=9);
const pick=(list,rnd)=>list[Math.floor(rnd()*list.length)];
// Leave an approach chunk between the workshop and randomized roadside attractions.
const nearBoatyard = index => Math.abs(index*CHUNK-boatyardStart)<=CHUNK;
let routeSeed;
const sectorCache=new Map();
let lastSectionS=NaN, lastSection;

// The title scene can use the original coastal itinerary before a ride seed is chosen.
export function selectRoute(seed){
  if(seed===routeSeed)return;
  routeSeed=seed;
  boatyardStart=seed===undefined?defaultBoatyardStart:
    CHUNK*pick(boatyardSites,randomFor(Math.imul(seed,0x85ebca6b)^0x598bd1e5));
  sectorCache.clear();
  lastSectionS=NaN;
}

function sectorPlan(lap){
  let plan=sectorCache.get(lap);
  if(plan)return plan;
  if(routeSeed===undefined){
    plan={market:MARKET_START,cinema:CINEMA_START,station:STATION_START,farm:[19,28,20][wrap(lap,3)]*CHUNK};
  }else{
    const rnd=randomFor(Math.imul(lap,0x9e3779b1)^Math.imul(routeSeed,0x85ebca6b));
    const stopBands=lap===0?firstSectorBands.filter(b=>!b.includes(boatyardStart/CHUNK)):bands;
    const sites=stopBands.map(band=>{
      const candidates=band.filter(slot=>{
        const index=lap*36+slot;
        return !nearBoatyard(index) && !coastalLandmarkAt(index) && Math.abs(lagoonStation((index+.5)*CHUNK))>=1.5*CHUNK;
      });
      return pick(candidates,rnd)*CHUNK;
    });
    // Choose from all orders that leave at least 840 m between farm and market.
    const pairs=sites.flatMap(farm=>sites.filter(market=>Math.abs(farm-market)>=10*CHUNK)
      .map(market=>({farm,market})));
    const {farm,market}=pick(pairs,rnd);
    const remaining=sites.filter(site=>site!==farm && site!==market);
    if(rnd()<.5)remaining.reverse();
    const [station,cinema]=remaining;
    plan={farm,market,station,cinema};
  }
  const detourRandom=randomFor(Math.imul(lap,0x045d9f3b)^Math.imul(routeSeed??0,0x27d4eb2d)^0xb31a6d09);
  const reserved=i=>nearBoatyard(i) || townFirstChunk(i) || hasSportsCourt(i) || hasBuildingSite(i)
    || Math.abs(lagoonStation((i+.5)*CHUNK))<1.6*CHUNK;
  const detours=planDetours(lap,CHUNK,plan,detourRandom,coastalLandmarkAt,reserved);
  const stops=Object.values(plan);
  const freeSites=[];
  for(let slot=0;slot<36;slot++){
    const index=lap*36+slot;
    if(!detours[slot] && !reserved(index) && !coastalLandmarkAt(index) && !stops.includes(slot*CHUNK))
      freeSites.push(slot*CHUNK);
  }
  // Prefer a clear approach to each standalone stop.
  function pickStop(sites,neighbours){
    const spaced=sites.filter(site=>neighbours.every(stop=>Math.abs(site-stop)>CHUNK));
    return pick(spaced.length ? spaced : sites,detourRandom);
  }
  plan.radio=pickStop(freeSites,stops);
  plan.kart=pickStop(freeSites.filter(site=>site!==plan.radio),[...stops,plan.radio]) ?? Infinity;
  const saltSites=freeSites.filter(site=>site!==plan.radio && site!==plan.kart);
  // Low shoulders make for gentler approaches to the two levees.
  const levelSites=saltSites.filter(offset=>{
    const start=lap*CINEMA_PERIOD+offset;
    return Math.max(duneBlend(start),duneBlend(start+CHUNK))<.2;
  });
  const offset=pickStop(levelSites.length ? levelSites : saltSites,[...stops,plan.radio,plan.kart]);
  if(offset!==undefined){
    const start=lap*CINEMA_PERIOD+offset;
    plan.salt={start,x:roadCenter(start+CHUNK/2)};
  }
  const beachSites=freeSites.filter(site=>site!==plan.radio && site!==plan.kart && site!==offset);
  plan.boardwalk=pickStop(beachSites,[...stops,plan.radio,plan.kart,offset??Infinity])??Infinity;
  plan.detours=detours;
  if(sectorCache.size>=4)sectorCache.delete(sectorCache.keys().next().value);
  sectorCache.set(lap,plan);
  return plan;
}

export function saltSiteAt(s){
  const site=sectorPlan(Math.floor(s/CINEMA_PERIOD)).salt;
  return site && s>=site.start && s<site.start+CHUNK ? site : null;
}

export function detourForChunk(index){
  const lap=Math.floor(index/36);
  return sectorPlan(lap).detours[index-36*lap];
}

export function detourAt(s){
  if(s!==lastSectionS){
    const route=detourForChunk(Math.floor(s/CHUNK));
    lastSection=route?detourSection(route,s):null;
    lastSectionS=s;
  }
  return lastSection;
}

function stopDistance(s,kind){
  const lap=Math.floor(s/CINEMA_PERIOD);
  return s-lap*CINEMA_PERIOD-sectorPlan(lap)[kind];
}
// Keep the buildings on straight streets and stitch only the shoulder to the curved highway.
const townCenterOffset=124;
const townOrigins=new Map();
export function townOrigin(sector){
  let origin=townOrigins.get(sector);
  if(!origin){
    const s=sector*CINEMA_PERIOD+townCenterOffset;
    let edge=-Infinity;
    for(let z=nearZ-1;z<=farZ+1;z++)edge=Math.max(edge,roadCenter(s-z));
    origin={s,x:edge+ROAD-5.3+.20};
    if(townOrigins.size>=8)townOrigins.delete(townOrigins.keys().next().value);
    townOrigins.set(sector,origin);
  }
  return origin;
}
export function townAt(s){
  if(!townFirstChunk(Math.floor(s/CHUNK)))return null;
  const origin=townOrigin(Math.floor(s/CINEMA_PERIOD)),z=origin.s-s;
  return z>=nearZ && z<=farZ ? origin : null;
}
export const marketDistance=s=>stopDistance(s,'market');
export const boardwalkDistance=s=>stopDistance(s,'boardwalk');
export const kartDistance=s=>stopDistance(s,'kart');
export const radioStationDistance=s=>stopDistance(s,'radio');
// Both stops use the same paved forecourt and driveway.
export function pavedLotDistance(s){
  const lap=Math.floor(s/CINEMA_PERIOD), local=s-lap*CINEMA_PERIOD, plan=sectorPlan(lap);
  const market=local-plan.market;
  return market>=0 && market<CHUNK ? market : local-plan.radio;
}
export const cinemaStation=s=>stopDistance(s,'cinema');
export const stationDistance=s=>stopDistance(s,'station');
export const farmDistance=s=>stopDistance(s,'farm');

// Four-metre corner radius where a driveway opens onto the asphalt shoulder.
function turnFlare(lateral) {
  const x=Math.max(0,Math.min(4,lateral-ROAD));
  return 4-Math.sqrt(x*(8-x));
}

export function marketLot(x,t) {
  const parking=Math.min(x-12,40-x,t-18,69-t);
  const throat=4.8+turnFlare(x);
  const driveway=Math.min(x-3,17-x,throat-Math.abs(t-18-.65*x));
  return Math.max(parking,driveway);
}

// This stretch of dunes is clear of the extended marina on all its appearances.
function hasRescueBeach(index) {
  const lap=Math.floor(index/12);
  return districtIndex(index)===4 && lap%3===0 && cycleOfFive(lap)!==2;
}
const cycleOfFive = lap => ((lap%5)+5)%5;

export function bridgeLift(s) {
  const t = lagoonStation(s);
  return Math.abs(t) < CHUNK ? 1.85 * (1 + Math.cos(Math.PI * t / CHUNK)) : 0;
}

// A height-free query (traffic, initial spawn) uses the roadway.
export function belowBridge(s,y){
  return Number.isFinite(y) && Math.abs(lagoonStation(s))<63 && y<bridgeLift(s)-.48;
}

// Signed shore distance for the tidal channel and the oval inland basin.
export function lagoonBank(x,t) {
  return Math.min(Math.max(Math.abs(t)-22, x-25),
    (Math.hypot((x-32)/35,t/59)-1)*34);
}

function roadsideLot(x,t,width,entrance,flare) {
  const left = entrance + (8.06-entrance)*smooth((t-22)/12)*(1-smooth((t-56)/12));
  return Math.min(x-left, width-x, t-5+flare, 79-t+flare);
}

export const cinemaLot = (x,t) => roadsideLot(x,t,43,3.66,0);
export const stationLot = (x,t) => roadsideLot(x,t,27,2.80,turnFlare(x));

// The port belongs to the town, the cape to the wild coast. Their lengths
// and the position of the lighthouse vary between twelve-chunk stretches.
export function landmarkAt(index) {
  if (cinemaStation(index*CHUNK)===0) return {kind:'cinema',part:0};
  if (stationDistance(index*CHUNK)===0) return {kind:'station',part:0};
  return coastalLandmarkAt(index);
}

function coastalLandmarkAt(index) {
  if(index*CHUNK===boatyardStart)return {kind:'boatyard',part:0};
  const lap=Math.floor(index/12), phase=districtIndex(index);
  if (lap%2===0 && (phase===9 || phase===10)) return {kind:'lagoon',part:phase-9};
  if (hasRescueBeach(index)) return {kind:'rescue',part:0};
  const pattern=cycleOfFive(lap);
  const marina=pattern%2===0?2:1;
  const cape=pattern%3===0?6:7;
  if(phase>=marina && phase<marina+2+(pattern===2?1:0))
    return {kind:'marina',part:phase-marina};
  if(phase>=cape && phase<cape+2+(pattern===0?1:0))
    return {kind:'cape',part:phase-cape,anchor:pattern%2};
  return null;
}

export function districtAt(distance,lateral=0) {
  const waterfront=boardwalkDistance(distance);
  if(waterfront>=19 && waterfront<=65 && lateral<=-ROAD && lateral>=shoreOffset(distance)-1)return 'Приморская набережная';
  const index=Math.floor(distance/CHUNK), area=landmarkAt(index);
  const town=townAt(distance);
  if(town && lateral>ROAD){
    const x=roadCenter(distance)+lateral-town.x,z=town.s-distance;
    if(x>49&&x<79&&z>26&&z<53)return 'Пожарное депо';
    if(x>49&&x<79&&z>-72&&z< -44)return 'Полицейский участок';
    if(x<39&&z>-75&&z< -38)return 'Мотель «Лагуна»';
    if(x>49&&x<75&&z>-20&&z<10)return 'Кинотеатр «Луна»';
    if(x>21&&x<40&&z>72&&z<104)return 'Автостанция';
    if(x<80)return x>37?'Садовая улица':'Приморский бульвар';
  }
  const market=marketDistance(distance);
  if(lateral>=8 && market>10 && market<74)return 'Магазин «Бриз»';
  if(lateral>4 && saltSiteAt(distance))return saltName;
  const kart=kartDistance(distance);
  if(lateral>ROAD && lateral<107 && kart>=KART_INSET && kart<KART_INSET+73)return 'Картодром «Шпилька»';
  const radio=radioStationDistance(distance);
  if(lateral>=8 && radio>10 && radio<74)return 'Радиостанция «Прибой»';
  const farm=farmDistance(distance);
  if(lateral>0 && farm>6 && farm<77)return 'Прибрежная ферма';
  const detour=detourAt(distance);
  if(detour && (detour.route.kind==='lighthouse' ? lateral< -4 : lateral>4))return detourNames[detour.route.kind];
  if(area?.kind==='cape' && detour?.route.kind!=='lighthouse')return 'Скалистый мыс';
  if(area) return districtNames[area.kind];
  const phase = districtIndex(index);
  if (phase <= 2 || phase >= 11) return 'Городской пляж';
  if (phase === 3 || phase === 10) return 'Пальмовая аллея';
  if (phase >= 6 && phase <= 8) return 'Дикий берег';
  return 'Прибрежные дюны';
}

const districtNames = {
  boatyard:'Лодочная мастерская',
  marina:'Яхтенная марина', cape:'Мыс Маячный',
  rescue:'Пляж спасателей', station:'Заправка «Волна»',
  lagoon:'Приливная лагуна', cinema:'Автокинотеатр «Последний сеанс»',
};

function duneBlend(s) {
  const phase = cycle(s / CHUNK);
  return smooth((phase - 3.48) / 1.28) * smooth((10.50 - phase) / 1.15);
}

// Two overlapping ridges across the landward margin. Absolute station keeps
// their silhouettes continuous when a chunk unloads or the rider turns back.
function inlandHills(x,s,section,lagoonOffset) {
  const fromTown=s-townCenterOffset;
  const townDistance=fromTown-Math.round(fromTown/CINEMA_PERIOD)*CINEMA_PERIOD;
  const town=smooth((180-Math.abs(townDistance))/45);
  const foot=smooth((x-94-16*town)/18); // Leave room behind the town sports court.
  const lagoon=smooth(1-Math.abs(lagoonOffset)/170);
  const farm=smooth(1-Math.abs(farmDistance(s)-CHUNK/2)/120);
  const quarry=section?.route.kind==='quarry' ? section.envelope : 0;
  const mound=t=>Math.exp(-t*t);

  const nearCrest=158+8*Math.sin(s*.021)+6*Math.cos(s*.038);
  const saddle=smooth((.07+.45*Math.cos(s*.016+.44)+.21*Math.sin(s*.033+.12))/.55);
  const nearHeight=(10.5+3.2*Math.sin(s*.031)+2.4*Math.cos(s*.057))*(1-.64*saddle);
  const near=nearHeight*mound((x-nearCrest)/(x<nearCrest?28:20));
  const toe=(3.6+1.1*Math.sin(s*.041))*mound((x-123-4*Math.cos(s*.025))/19);
  const ledges=quarry*(3.2*smooth((x-118-4*Math.sin(s*.045))/8)
    +3*smooth((x-150-3*Math.cos(s*.031))/5))*smooth((186-x)/25);
  const farCrest=224+11*Math.sin(s*.013+1);
  const far=(16+6.2*Math.sin(s*.017+.7)+3.8*Math.cos(s*.031))*mound((x-farCrest)/37);
  return foot*smooth((270-x)/17)*((near+toe)*(1-.48*lagoon-.17*farm)+ledges+far*(1-.32*lagoon));
}

export function groundHeight(lateral, s) {
  const shore = shoreOffset(s);
  // Keep the wet beach below the swash plane as it curves between terrain vertices.
  const beach = smooth((lateral - shore + 2.4) / 8.2);
  const outside = smooth((Math.abs(lateral) - ROAD - .16) / 4.1);
  const ripples = .065 * Math.sin(lateral * .79 + s * .24) + .046 * Math.sin(lateral * 1.33 - s * .15);
  const blend = duneBlend(s);

  // Small foredunes stay clear of the water and the riding area.
  const beachWidth = -shore - 8.8;
  const ridgeCenter = -8.8 - beachWidth * (.40 + .13 * Math.sin(s * .066));
  const ridge = Math.exp(-((lateral - ridgeCenter) ** 2) / 14);
  const coastalDune = blend * ridge * (.73 + 1.52 * (1 + Math.sin(s * .094 + .75 * Math.sin(s * .026))) * .5);
  const higherBeach = smooth((lateral - shore - 1.4) / 6);

  // The landward side consists of overlapping ridges, with a steep slip face
  // and a gentle approach. Their crests meander across the landscape.
  const lead = 16.4 + 4.1 * Math.sin(s * .047) + 2.9 * Math.cos(s * .019);
  const trail = 33.5 + 6.6 * Math.cos(s * .036 + .8) + 3.9 * Math.sin(s * .016);
  const crest = (center, breast, back) => Math.exp(-(((lateral - center) / (lateral < center ? breast : back)) ** 2));
  const firstDune = crest(lead, 6.5, 8.1) * (3.05 + 2.12 * (.5 + .5 * Math.cos(s * .079 + Math.sin(s * .029))));
  const secondDune = crest(trail, 11.8, 15) * (5.03 + 3.06 * (.5 + .5 * Math.sin(s * .057 + 1.7)));
  const backDunes = crest(68 + 12 * Math.cos(s * .028), 23, 31) * (5.4 + 3.6 * Math.sin(s * .023) ** 2);
  const inland = smooth((lateral - 5.7) / 5.8);
  const duneHeight = (firstDune + secondDune + backDunes) * blend * inland;
  const stableBank = .21 * ridge * (1 - blend) * higherBeach;
  const base = -.78 * (1 - beach);
  let terrain = base + outside * ((.042 + ripples) * beach + stableBank + coastalDune * higherBeach + duneHeight);
  const t = lagoonStation(s);
  if (Math.abs(t) < CHUNK+32) {
    const bank = lagoonBank(lateral,t);
    const approach = (1-smooth((Math.abs(lateral)-ROAD)/4))*smooth((bank-5)/15);
    if (approach>0) terrain += Math.max(0,bridgeLift(s)-terrain)*approach;
    // A sandy shelf crosses the whole rideable channel and tapers into deeper water.
    const shelf = smooth((lateral-shore+9)/9)*(1-smooth((lateral-LAGOON_SHELF_END)/12));
    const deepBed = -1.35, shelfBed = WATER_LEVEL-.19+.22*ripples;
    const bed = deepBed+(shelfBed-deepBed)*shelf;
    const lowBank = Math.min(terrain,WATER_LEVEL+.16);
    const shallows = bed+(lowBank-bed)*smooth((bank+3)/7);
    const bankWidth = 12+16*smooth((lateral-6)/12);
    terrain = shallows+(terrain-shallows)*smooth((bank-2)/bankWidth);
  }
  if (lateral>2) {
    const farm=farmDistance(s);
    if(farm>0 && farm<CHUNK){
      const flat=smooth((lateral-4)/4)*smooth((54-lateral)/8)*smooth((farm-1)/8)*smooth((83-farm)/9);
      terrain+=(.055-terrain)*flat;
    }
    const paved=pavedLotDistance(s);
    if(paved>0 && paved<CHUNK){
      const level=smooth((lateral-3.82)/3)*smooth((48-lateral)/5)*smooth((paved-1)/9)*smooth((82-paved)/8);
      terrain+=(.045-terrain)*level;
    }
    const film=cinemaStation(s), gas=stationDistance(s);
    const local=film>=0 && film<CHUNK?film:gas;
    if(local>0 && local<CHUNK) {
      const lot=local===film?cinemaLot(lateral,local):stationLot(lateral,local);
      const shoulder=local===film?5:13;
      const level=smooth((lot+shoulder)/shoulder)*smooth(local/5)*smooth((CHUNK-local)/5)*smooth((lateral-4)/2);
      terrain+=(.045-terrain)*level;
    }
  } else if (lateral < -5 && hasRescueBeach(Math.floor(s/CHUNK))) {
    const local=wrap(s,CHUNK);
    const level=smooth((local-6)/8)*smooth((76-local)/10)
      *smooth((-5-lateral)/3)*smooth((lateral-shore-1.8)/3.2);
    terrain+=(.055-terrain)*level;
  }
  if(lateral>ROAD && townFirstChunk(Math.floor(s/CHUNK))){
    const origin=townOrigin(Math.floor(s/CINEMA_PERIOD)),z=origin.s-s;
    const flatten=smooth((z-nearZ+5)/4)*smooth((farZ-z+5)/4)
      *smooth((lateral-ROAD)/.8)*smooth((backEdge+16+origin.x-roadCenter(s)-lateral)/10);
    terrain+=(-.035-terrain)*flatten;
  }
  const section=detourAt(s);
  terrain=section?shapeDetour(section,lateral,terrain):terrain;
  if (s>boatyardStart && s<boatyardStart+CHUNK && lateral<0) {
    const apron=smooth((s-boatyardStart)/7)*smooth((boatyardStart+CHUNK-s)/7)
      *smooth((-lateral-ROAD-.16)/3)*smooth((lateral-shore-1)/5);
    terrain+=(.015-terrain)*apron;
  }
  if(lateral>94)terrain+=inlandHills(lateral,s,section,t);
  if(lateral>2 && lateral<100){
    const site=saltSiteAt(s);
    if(site)return saltGround(lateral+roadCenter(s)-site.x,s-site.start,terrain);
  }
  if(lateral>2 && lateral<134){
    const local=kartDistance(s);
    if(local>0 && local<CHUNK){
      // Grade inside this chunk only. Leave the land at both boundaries untouched.
      const level=smooth(local/(KART_INSET+2))*smooth((CHUNK-local)/12)*smooth((lateral-2)/2)*smooth((134-lateral)/30);
      const island=Math.max(0,1-((lateral-58)/22)**2-((local-KART_INSET-40.4)/6.7)**2);
      terrain+=(.002+.85*island*island-terrain)*level;
    }
  }
  if(lateral<-ROAD && lateral>shore){
    const q=boardwalkDistance(s);
    if(q>15 && q<70){
      const anchor=s-q+36;
      const dx=lateral+roadCenter(s)-(roadCenter(anchor)+shoreOffset(anchor)+8);
      const level=smooth((q-15)/9)*smooth((70-q)/10)*smooth((10-Math.abs(dx))/3);
      terrain+=(.015-terrain)*level;
    }
  }
  return terrain;
}

export function roadHeight(lateral,s) {
  const lift = bridgeLift(s);
  return lift || groundHeight(lateral,s);
}
