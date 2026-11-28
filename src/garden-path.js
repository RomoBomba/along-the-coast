import * as T from 'three';
import { CHUNK, roadCenter } from './coastline.js';
import { surfaceHeightAt } from './road-surface.js';
import { atlasUV } from './promenade-art.js';

export function gardenSite(index,fronts,reservations) {
  if(fronts.length<2)return null;
  const start=index*CHUNK,[a,b]=fronts;
  const gaps=[
    [a.s+a.depth/2,b.s-b.depth/2],
    [b.s+b.depth/2,start+CHUNK],
    [start,a.s-a.depth/2],
  ];
  for(const [near,far] of gaps) {
    if(far-near<10)continue;
    for(const s of [(near+far)/2,near+5,far-5]){
      const x=roadCenter(s)+13.15;
      const bounds={left:x-.15,right:x+17.4,front:s-4.1,back:s+4.1};
      if(reservations.some(r=>r.left<bounds.right && r.right>bounds.left &&
          r.front<bounds.back && r.back>bounds.front))continue;
      return {x,s,bounds,bend:index%2===0?1:-1};
    }
  }
  return null;
}

// Distances run along the island from its centre. Only woody trunks block the bike.
const plantings=[
  [['acacia',0,.63,.19],['floweringShrub',-2.1,.48,0],['floweringShrub',2.3,.55,0]],
  [['cypress',-1.45,.45,.13,-.73],['cypress',1.65,.38,.11,.69],['floweringShrub',.2,.55,0,.18]],
  [['floweringShrub',-2.15,.63,0,-.30],['floweringShrub',-.05,.85,0,.38],['floweringShrub',2.14,.58,0,-.27]],
];

export function gardenPlants(index,site) {
  const variant=index+Math.floor(index/12);
  const layout=plantings[((variant%3)+3)%3];
  return layout.map(([key,offset,scale,radius,side=0],i)=>{
    const t=(10.6+offset)/16, x=site.x+t*16;
    const s=site.s+side+site.bend*.58*Math.sin(t*Math.PI*1.72);
    return {key,x,s,scale,radius,yaw:(index*1.71+i*2.4)%(2*Math.PI)};
  });
}

// A tiled walk opens around a planted island. Individual strips share edges
// and follow the wheel surface, including the transition off the sidewalk.
export function gardenGeometry(site,start) {
  const pos=[],uv=[],colors=[],indices=[];
  const palette={tile:new T.Color('#fff2e6'),edge:new T.Color('#b88972'),soil:new T.Color('#fff8eb')};
  const rows=32,length=16;
  function section(i) {
    const t=i/rows;
    const bulb=Math.max(0,Math.sin(Math.PI*Math.max(0,(t-.31)/.69)));
    const mid=site.s+site.bend*.58*Math.sin(t*Math.PI*1.72);
    const half=1.06+2.17*bulb;
    const island=1.68*bulb;
    return [-half,-half+.14,-island,island,half-.14,half].map(offset=>{
      const x=site.x+t*length,s=mid+offset;
      return {x,y:surfaceHeightAt(x,s)+.036,z:start-s,v:(offset+3.4)/6.8};
    });
  }
  let previous=section(0);
  for(let i=0;i<rows;i++) {
    const next=section(i+1);
    for(let band=0;band<5;band++){
      const paved=band===1 || band===3;
      if(band===2 && previous[2].z===previous[3].z && next[2].z===next[3].z)continue;
      const tint=paved?palette.tile:band===2?palette.soil:palette.edge;
      const base=pos.length/3;
      for(const [row,k,u] of [[previous,band,0],[next,band,1],[next,band+1,1],[previous,band+1,0]]) {
        const p=row[k];
        pos.push(p.x,p.y,p.z);
        if(band===2)uv.push(...atlasUV('mulch',Math.max(0,((i+u)/rows-.31)/.69),(p.v-.5)*1.9+.5));
        else uv.push(...atlasUV(paved?'path':'plain',((i%8)+u)/8,p.v));
        colors.push(tint.r,tint.g,tint.b);
      }
      indices.push(base,base+1,base+2,base,base+2,base+3);
    }
    previous=next;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}
