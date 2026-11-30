import {boxObstacle} from '../collision.js';

// Metres from the centre of the packed GLBs. Their noses point along local +Z,
// opposite to the collision system's longitudinal axis.
function section(left,right,backZ,frontZ,band='fullParts'){
  return {x:(left+right)/2,s:-(backZ+frontZ)/2,w:(right-left)/2,d:(frontZ-backZ)/2,band};
}

function footprint(...sections){
  const width=2*Math.max(...sections.map(p=>Math.abs(p.x)+p.w));
  const depth=2*Math.max(...sections.map(p=>Math.abs(p.s)+p.d));
  return {width,depth,sections};
}

const vehicles={
  'police-car':footprint(
    section(-.93,.93,-2.39,2.20,'bodyParts'),
    section(-.88,.88,-2.52,-2.39,'bodyParts'),
    section(-.69,.69,-2.61,-2.52,'bodyParts'),
    section(-.87,.87,2.20,2.36,'bodyParts'),
    section(-.76,.76,2.36,2.48,'bodyParts'),
    section(-.34,.34,2.48,2.61,'lowParts'), // front push bar below the handlebars
    section(-.84,.84,-2.15,.94,'upperParts'),
    section(-1.138,-.82,.57,.75,'mirrorParts'),
    section(.82,1.138,.57,.75,'mirrorParts'),
  ),
  // On both high vehicles the mirrors start above the rider and pedestrian.
  'fire-engine':footprint(
    section(-1.31,1.31,-4.98,4.84),
    section(-1.15,1.15,-5.25,-4.98),
    section(-1.27,1.27,4.84,5.24),
  ),
  'city-bus':footprint(
    section(-1.28,1.28,-6.02,5.58),
    section(-1.21,1.21,-6.17,-6.02),
    section(-1.18,1.18,5.58,5.77),
  ),
};

export function townVehicleObstacle(model,x,s,yaw,scale=1){
  const vehicle=vehicles[model];
  if(!vehicle)return null;
  const body=boxObstacle(x,s,vehicle.width*scale,vehicle.depth*scale,yaw);
  body.sections=scale===1 ? vehicle.sections : vehicle.sections.map(p=>({
    x:p.x*scale,s:p.s*scale,w:p.w*scale,d:p.d*scale,band:p.band,
  }));
  return body;
}
