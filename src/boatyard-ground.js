import {boatyardStart,ROAD,roadCenter} from './coastline.js';

// Each station specifies the seaward edge in yard coordinates and the inland edge from the road.
export const yardBanks=[[4,-6,-ROAD],[7,-10,-ROAD],[14,-19,-ROAD],[22,-31,-5],[29,-34,-9.6],
  [53,-34,-9.6],[64,-33,-8],[70,-27,-4],[76,-16,-ROAD],[80,-7,-ROAD]];

export function onYardGravel(lateral,s) {
  const q=s-boatyardStart;
  if(q<yardBanks[0][0] || q>yardBanks.at(-1)[0])return false;
  const i=yardBanks.findIndex(([end],i)=>i>0 && q<=end);
  const a=yardBanks[i-1],b=yardBanks[i],t=(q-a[0])/(b[0]-a[0]);
  const coast=roadCenter(boatyardStart+42)-roadCenter(s)+a[1]+(b[1]-a[1])*t;
  return lateral>=coast && lateral<=a[2]+(b[2]-a[2])*t;
}
