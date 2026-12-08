// Only run on interaction. Try a straight approach first, then explore short
// walking steps around the wheels and nearby furniture on the same surface.
export function pickupApproach(start,stances,free){
  const step=.32;
  const goals=stances.filter(p=>free(p.x,p.s));
  if(!goals.length)return null;
  const length=(a,b)=>Math.hypot(b.x-a.x,b.s-a.s);
  function clear(a,b){
    const n=Math.max(1,Math.ceil(length(a,b)/.12));
    for(let i=1;i<=n;i++)if(!free(a.x+(b.x-a.x)*i/n,a.s+(b.s-a.s)*i/n))return false;
    return true;
  }
  function finish(node,goal){
    const points=[goal];
    while(node.parent){
      if(!clear(node.parent,points[0]))points.unshift(node);
      node=node.parent;
    }
    return {side:goal.side,points};
  }
  for(const goal of goals)if(clear(start,goal))return finish(start,goal);

  const queue=[{...start,i:0,j:0}],visited=new Set(['0,0']);
  const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]];
  for(let k=0;k<queue.length;k++){
    const node=queue[k];
    for(const [di,dj] of directions){
      const i=node.i+di,j=node.j+dj,key=i+','+j;
      if(Math.hypot(i,j)*step>4.5 || visited.has(key))continue;
      const next={x:start.x+i*step,s:start.s+j*step,i,j,parent:node};
      if(!clear(node,next))continue;
      visited.add(key);
      for(const goal of goals)if(length(next,goal)<1.25 && clear(next,goal))return finish(next,goal);
      queue.push(next);
    }
  }
  return null;
}
