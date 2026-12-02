import { boxObstacle } from './collision.js';

// Local rectangles fitted to the visible seat, back, tabletop or rim of a compound prop.
// Each row is [centre X, centre Z, width, depth, top Y] before instance scaling.
const shapes={
  'glass-bus-shelter':[[-.68,-.35,2.0,.38,.47],[-.68,-.39,.06,.36,.64],
    [.22,-.64,4.0,.08,2.08],[2.22,0,.12,1.30,2.08],[-2.08,.56,.45,.44,1.03]],
  picnicTable:[[0,-.51,1.8,.26,.45],[0,.51,1.8,.26,.45],[0,0,1.8,.70,.76]],
  lounger:[[0,.16,.66,.97,.34],[0,-.44,.60,.24,.58],[0,-.66,.60,.20,.82]],
  marketBench:[[0,.075,1.42,.39,.47],[0,-.21,1.42,.18,1.03]],
  marketChair:[[0,.04,.45,.39,.46],[0,-.22,.39,.06,.89]],
  keeperChair:[[0,.06,.56,.67,.46],[0,-.36,.74,.15,.85],
    [-.335,.06,.09,.69,.59],[.335,.06,.09,.69,.59]],
  towerChair:[[0,.05,.44,.40,.45],[0,-.215,.44,.065,.82]],
  towerTable:[[0,0,1.66,.82,.75],[0,0,.24,.24,1.39]],
  yardBlock:[[0,-.07,.38,.35,.51]],
  herbBox:[[0,0,.56,.36,.20]],onionBox:[[0,0,.56,.36,.20]],
};

export function propWalkParts(key,x,s,y,yaw=0,sx=1,sy=1,sz=1,pitch=0,roll=0){
  return shapes[key]?.map(([u,v,width,depth,top])=>{
    const dx=u*sx,dz=v*sz,c=Math.cos(yaw),n=Math.sin(yaw);
    const box=boxObstacle(x+dx*c+dz*n,s+dx*n-dz*c,width*sx,depth*sz,yaw);
    box.walkTop=y+top*sy+Math.sin(roll)*dx-Math.sin(pitch)*dz;
    return box;
  });
}
