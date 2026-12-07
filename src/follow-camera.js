import {Box3,DoubleSide,Matrix4,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three';

// Sweep from the character towards the desired camera, in road coordinates.
// The radius includes the corners of the near plane, including in shoulder view.
function entry(x,y,s,dx,dy,ds,o,r,limit){
  const c=o.cos??1,n=o.sin??0;
  const u=(x-o.x)*c+(s-o.distance)*n,v=(s-o.distance)*c-(x-o.x)*n;
  const du=dx*c+ds*n,dv=ds*c-dx*n;
  let first=0,last=limit;
  function slab(p,d,min,max){
    if(Math.abs(d)<1e-8)return p>=min && p<=max;
    const a=(min-p)/d,b=(max-p)/d;
    first=Math.max(first,Math.min(a,b));last=Math.min(last,Math.max(a,b));
    return first<=last;
  }
  const w=o.halfWidth??o.radius,h=o.halfDepth??o.radius;
  if(!slab(u,du,-w-r,w+r) || !slab(v,dv,-h-r,h+r) ||
     !slab(y,dy,(o.bottom??-Infinity)-r,(o.top??o.walkTop??Infinity)+r))return limit;
  // An anchor just inside the safety margin can still move away from the face.
  if(first===0 && ((Math.abs(u)>w && u*du>0) || (Math.abs(v)>h && v*dv>0) ||
     (y>(o.top??o.walkTop) && dy>0) || (y<o.bottom && dy<0)))return limit;
  return first;
}

export function cameraSolids(obstacles){
  // A camera boom is only a few metres long. Index each wall once when its
  // chunk loads, so the per-frame sweep only visits the cells around the player.
  const size=12,columns=new Map();
  for(const item of obstacles){
    if(item.mobile)continue;
    for(const o of item.pieces??item.walkParts??[item]){
      const c=Math.abs(o.cos??1),n=Math.abs(o.sin??0);
      const w=o.halfWidth??o.radius,d=o.halfDepth??o.radius;
      const ex=w*c+d*n,es=w*n+d*c;
      for(let i=Math.floor((o.x-ex)/size);i<=Math.floor((o.x+ex)/size);i++){
        if(!columns.has(i))columns.set(i,new Map());
        const col=columns.get(i);
        for(let j=Math.floor((o.distance-es)/size);j<=Math.floor((o.distance+es)/size);j++){
          if(!col.has(j))col.set(j,[]);
          col.get(j).push(o);
        }
      }
    }
  }
  const tested=new Set();
  return (x,y,s,dx,dy,ds,r,limit=1,except)=>{
    tested.clear();
    const endX=x+dx*limit,endS=s+ds*limit;
    for(let i=Math.floor((Math.min(x,endX)-r)/size);i<=Math.floor((Math.max(x,endX)+r)/size);i++){
      const col=columns.get(i);
      if(!col)continue;
      for(let j=Math.floor((Math.min(s,endS)-r)/size);j<=Math.floor((Math.max(s,endS)+r)/size);j++){
        const cell=col.get(j);
        if(cell)for(const o of cell){
          if(o===except)continue;
          const t=entry(x,y,s,dx,dy,ds,o,r,limit);
          if(!o.mesh){limit=t;continue;}
          if(t<limit && !tested.has(o)){
            tested.add(o);limit=shellFraction(o.mesh,x,y,s,dx,dy,ds,r,limit);
          }
        }
      }
    }
    return limit;
  };
}
const surface=new MeshBasicMaterial({side:DoubleSide});
const ray=new Raycaster(),eye=new Vector3(),right=new Vector3(),up=new Vector3(),hits=[];
const probes=[[0,0],[-.7,-.7],[.7,-.7],[-.7,.7],[.7,.7]];

// Ground-level walking footprints leave galleries, lintels and upper floors
// open. Keep the rendered building shell as a second, height-aware camera test.
export function cameraShell(geometry,pose,start=0){
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  const matrix=pose.clone();
  matrix.elements[14]-=start;
  const {min,max}=geometry.boundingBox.clone().applyMatrix4(matrix);
  const mesh=new Mesh(geometry,surface);
  mesh.matrixWorld.copy(matrix);
  return {x:(min.x+max.x)/2,distance:-(min.z+max.z)/2,halfWidth:(max.x-min.x)/2,
    halfDepth:(max.z-min.z)/2,bottom:min.y,top:max.y,mesh};
}

export function townCameraShells(group){
  const shells=[],pose=new Matrix4(),bounds=new Box3();
  group.updateMatrixWorld(true);
  group.traverse(mesh=>{
    if(!mesh.isMesh || mesh.material.alphaTest || mesh.material.transparent)return;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    for(let i=0;i<(mesh.isInstancedMesh?mesh.count:1);i++){
      if(mesh.isInstancedMesh){mesh.getMatrixAt(i,pose);pose.premultiply(mesh.matrixWorld);}
      else pose.copy(mesh.matrixWorld);
      bounds.copy(mesh.geometry.boundingBox).applyMatrix4(pose);
      const w=bounds.max.x-bounds.min.x,d=bounds.max.z-bounds.min.z;
      if(Math.min(w,d)>2.5 && Math.max(w,d)<65 && bounds.max.y-bounds.min.y>2.3)
        shells.push(cameraShell(mesh.geometry,pose));
    }
  });
  return shells;
}

function shellFraction(mesh,x,y,s,dx,dy,ds,r,limit){
  eye.set(x,y,-s);
  const dir=ray.ray.direction.set(dx,dy,-ds),length=dir.length();
  if(length<.0001)return limit;
  dir.multiplyScalar(1/length);
  right.set(-dir.z,0,dir.x).normalize();
  up.crossVectors(right,dir);
  for(const [a,b] of probes){
    ray.ray.origin.copy(eye).addScaledVector(right,a*r).addScaledVector(up,b*r);
    ray.far=length*limit+r;
    hits.length=0;mesh.raycast(ray,hits);
    for(const hit of hits)limit=Math.min(limit,Math.max(0,(hit.distance-r)/length));
  }
  return limit;
}
