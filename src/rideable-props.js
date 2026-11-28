import * as T from 'three';

export function planterGeometry() {
  const positions = [];
  const rings = [
    { x:.50, z:.50, y:-.19 },
    { x:.50, z:.50, y:0 },
    { x:.31, z:.41, y:.91 },
    { x:.285, z:.385, y:1 },
  ];
  const indices = [];
  for (const {x,y,z} of rings) {
    positions.push(-x,y,-z,x,y,-z,x,y,z,-x,y,z);
  }
  for (let row=0; row<rings.length-1; row++) {
    for (let side=0; side<4; side++) {
      const a=row*4+side, b=row*4+(side+1)%4;
      indices.push(a,a+4,b,b,a+4,b+4);
    }
  }
  const top = (rings.length-1)*4;
  indices.push(top,top+2,top+1,top,top+3,top+2);
  const indexed = new T.BufferGeometry();
  indexed.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  indexed.setIndex(indices);
  const geometry = indexed.toNonIndexed();
  indexed.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

export function rideableSurface(geometry,matrix,ceiling=Infinity) {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const bounds=geometry.boundingBox.clone().applyMatrix4(matrix);
  bounds.max.y=Math.min(bounds.max.y,ceiling);
  return {
    geometry,
    matrix:matrix.clone(),
    bounds,
  };
}

export function makeSurfaceProbe() {
  const material=new T.MeshBasicMaterial({side:T.DoubleSide});
  const mesh=new T.Mesh(new T.BufferGeometry(),material);
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  const intersections=[];
  return (x,z,baseHeight,props) => {
    let height=baseHeight;
    for (const {bounds,geometry,matrix} of props) {
      if (bounds.max.y<=height || x<bounds.min.x || x>bounds.max.x ||
          z<bounds.min.z || z>bounds.max.z) continue;
      mesh.geometry=geometry;
      mesh.matrixWorld=matrix;
      ray.ray.origin.set(x,bounds.max.y+.025,z);
      ray.far=ray.ray.origin.y-height;
      intersections.length=0;
      mesh.raycast(ray,intersections);
      for (const hit of intersections) height=Math.max(height,hit.point.y);
    }
    return height;
  };
}
