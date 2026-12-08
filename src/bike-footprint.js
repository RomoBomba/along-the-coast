import {Vector3} from 'three';

// Project each rigid part in its resting pose so the walker can get right up
// to a fallen bike, including when its front wheel is turned against a kerb.
export function fallenBikeFootprint(bike){
  bike.fork.updateMatrix();
  const turn=(a,b,c)=>(b.x-a.x)*(c.s-a.s)-(b.s-a.s)*(c.x-a.x);
  function half(points){
    const edge=[];
    for(const p of points){
      while(edge.length>1 && turn(edge.at(-2),edge.at(-1),p)<=0)edge.pop();
      edge.push(p);
    }
    edge.pop();return edge;
  }
  const support=[];
  let reach=0;
  const outlines=bike.crashHulls.map(({points,steered})=>{
    const projected=points.map(point=>{
      const v=point.clone();
      if(steered)v.applyMatrix4(bike.fork.matrix);
      v.applyQuaternion(bike.root.quaternion);
      const p={x:v.x,s:-v.z,y:v.y};
      reach=Math.max(reach,Math.abs(p.x),Math.abs(p.s));
      support.push(p);
      return p;
    }).sort((a,b)=>a.x-b.x || a.s-b.s);
    return half(projected).concat(half(projected.reverse()));
  });
  return {outlines,reach,restHeight(x,s,floor){
    let y=-Infinity;
    for(const p of support)y=Math.max(y,floor(x+p.x,s+p.s)-p.y);
    return y;
  }};
}

// Slices are measured once per bike. A tyre, a grip and an exhaust can pass
// different parts of the same parked car at different heights.
export function bikeFootprint(model) {
  const full=new Map(), low=new Map(), body=new Map(), upper=new Map(), mirrors=new Map();
  const postLayers=new Map();
  const heightLayers=new Map();
  const point=new Vector3();
  function include(bins,bin,x,s) {
    let box=bins.get(bin);
    if (!box) bins.set(bin,box=[x,x,s,s]);
    box[0]=Math.min(box[0],x); box[1]=Math.max(box[1],x);
    box[2]=Math.min(box[2],s); box[3]=Math.max(box[3],s);
  }
  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.visible) return;
    const pos=mesh.geometry.attributes.position;
    for (let i=0;i<pos.count;i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      const s=-point.z, bin=Math.floor(s/.12);
      include(full,bin,point.x,s);
      const band=Math.floor(point.y/.10);
      if(!heightLayers.has(band))heightLayers.set(band,new Map());
      include(heightLayers.get(band),bin,point.x,s);
      if (point.y<=.76) {
        include(low,bin,point.x,s);
        const layer=Math.floor(point.y/.10);
        if(!postLayers.has(layer))postLayers.set(layer,new Map());
        include(postLayers.get(layer),bin,point.x,s);
      }
      include(point.y<1 ? body : upper,bin,point.x,s);
      if (point.y>.78 && point.y<1.10) include(mirrors,bin,point.x,s);
    }
  });
  function slices(bins) {
    // Join adjacent slices; keep the true ends at the front and rear tyres.
    return [...bins].map(([bin,[left,right,rear,front]])=>[left,right,
      bins.has(bin-1)?bin*.12:rear,bins.has(bin+1)?(bin+1)*.12:front]);
  }
  const fullParts=slices(full);
  const reach=Math.max(...fullParts.map(([left,right,rear,front])=>
    Math.hypot(Math.max(-left,right),Math.max(-rear,front))));
  const postBands=Array.from(postLayers,([layer,bins])=>({bottom:layer*.10,parts:slices(bins)}));
  const heightBands=Array.from(heightLayers,([layer,bins])=>({bottom:layer*.10,top:(layer+1)*.10,parts:slices(bins)}));
  return {reach,fullParts,postBands,heightBands,lowParts:slices(low),bodyParts:slices(body),upperParts:slices(upper),mirrorParts:slices(mirrors)};
}
