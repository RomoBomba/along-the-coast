// Only six points are needed around the bed. Test the links with the same
// footprint as normal walking, including the parked bike and nearby crates.
export function routeToLounger(from,seat,free){
  const points=[from,...seat.waypoints,seat.entry],last=points.length-1;
  const distance=points.map(()=>Infinity),previous=[],visited=new Set();
  distance[0]=0;
  while(visited.size<points.length){
    let i=-1;
    for(let j=0;j<points.length;j++)
      if(!visited.has(j) && Number.isFinite(distance[j]) && (i<0 || distance[j]<distance[i]))i=j;
    if(i<0)return null;
    if(i===last)break;
    visited.add(i);
    for(let j=1;j<points.length;j++){
      if(visited.has(j))continue;
      const a=points[i],b=points[j],dx=b.x-a.x,ds=b.s-a.s,length=Math.hypot(dx,ds);
      if(distance[i]+length>=distance[j])continue;
      const steps=Math.max(1,Math.ceil(length/.12));
      let clear=true;
      for(let k=1;k<=steps;k++)if(!free(a.x+dx*k/steps,a.s+ds*k/steps)){clear=false;break;}
      if(clear){distance[j]=distance[i]+length;previous[j]=i;}
    }
  }
  const path=[];
  for(let i=last;i!==0;i=previous[i])path.unshift(points[i]);
  return path;
}
