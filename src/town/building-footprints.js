// Coordinates in metres relative to the centre of the model, with the same Y rotation as Three.js.
export function modelRects({x,z,angle,scale=1},block){
  const c=Math.cos(angle),s=Math.sin(angle);
  return (u,v,width,depth,turn=0,...surface)=>{
    block(x+scale*(u*c+v*s),z+scale*(v*c-u*s),width*scale,depth*scale,angle+turn,...surface);
  };
}

// Follow the quadratic corners of the ground-floor slabs. Four narrow strips per
// end keep the error below a pedestrian's step even on the large hotel corners.
export function roundedFootprint(rect,x,z,width,depth,radius){
  rect(x,z,width,depth-2*radius);
  for(let i=0;i<4;i++){
    const t=(i+.5)/4, inset=radius*(1-Math.sqrt(1-t))**2;
    const edge=depth/2-radius+radius*t;
    for(const side of [-1,1])rect(x,z+side*edge,width-2*inset,radius/4);
  }
}

// Cross-sections of the shipped, centred GLBs at ground and rider height.
const buildings={
  'corner-shop-block'(rect){
    const rear=-9.59,front=8.33,cut=4.41;
    rect((rear+front)/2,(rear+cut)/2,front-rear,cut-rear);
    rect((rear+cut)/2,(cut+front)/2,cut-rear,front-cut);
    // The diamond closes the diagonal doorway between the two shop fronts.
    const diagonal=(front-cut)*Math.SQRT2;
    rect(cut,cut,diagonal,diagonal,Math.PI/4);
    rect(6.64,6.64,4.46,.77,Math.PI/4); // two entrance steps
    rect(-8.34,8.48,1.20,.46);
  },
  'korean-villa-block'(rect){
    for(const u of [-5.59,.16,5.91])for(const v of [-5.25,0,5.25]){
      if(u===5.91 && v===-5.25)continue; // enclosed stairwell
      rect(u,v,.50,.50);
    }
    rect(4.36,-3.18,3.60,4.16);
    rect(-4.95,-2.80,.22,1.72); // bicycle stored under the building
  },
  'roadside-diner'(rect){
    roundedFootprint(rect,0,-1.12,18,8.05,.90);
    rect(0,3.52,2.72,1.45);   // vestibule
    rect(0,5.03,3.32,1.64);   // front steps and rails
    rect(6.90,-5.62,1.62,1.02);
  },
  'roadside-motel'(rect){
    rect(.125,-6.63,40,6);           // rooms, with a recess in the gallery
    rect(-11.73,-2.88,16.3,1.5);
    rect(9.50,-2.88,21.24,1.5);
    rect(16.125,2.87,8,10);          // reception wing
    for(let i=0;i<8;i++)rect(-19.75+4*i,-.44,.14,.14);
    for(const v of [-.44,3.76,7.77])rect(10.43,v,.15,.15);
    rect(-14.35,.27,2.75,1.23);      // lower runs of the two gallery stairs
    rect(9.71,7.00,1.32,2.90);
    rect(-9.65,.82,.14,.14);
    rect(9.16,1.75,.14,.14);
    for(const u of [12.78,18.48])rect(u,9.92,.17,.17);
    rect(-17.07,6.97,3.36,2);       // sign plinth
  },
  'fire-station'(rect){
    rect(-.04,-3,28.14,20.14);
    rect(9.86,7.60,2.61,1.20);      // entrance steps
    for(const u of [4.96,13.56])rect(u,8.0,1.60,.8);
    for(const u of [-13.82,-8.32,-2.72,2.78])rect(u,7.6,.24,.24);
    rect(-15.23,10,.30,.30);
  },
  'newsstand-kiosk'(rect){rect(0,-.02,3.02,1.53);},
};

export function addBuildingFootprints(key,pose,block){
  const add=buildings[key];
  if(!add)return false;
  add(modelRects(pose,block));
  return true;
}
