import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MeshBasicMaterial,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {bikeFootprint} from '../src/bike-footprint.js';
import {bikeHits,boxObstacle,walkerHits} from '../src/collision.js';
import {makeTrunk,palmObstacle} from '../src/vegetation.js';

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'geometry-only',loadMaterial:()=>Promise.resolve(new MeshBasicMaterial())}));
const bark=makeTrunk().attributes.position;

// Project the actual bark vertices on the passing bike's right axis at each height.
function barkOutline(width,height,relativeYaw,side){
  const rows=new Map();
  for(let i=0;i<bark.count;i++){
    const y=bark.getY(i)*height;
    const x=width*(bark.getX(i)*Math.cos(relativeYaw)+bark.getZ(i)*Math.sin(relativeYaw));
    rows.set(y,Math.max(rows.get(y)??-Infinity,-side*x));
  }
  const outline=[...rows];
  return y=>{
    const i=outline.findIndex(row=>row[0]>=y);
    const [y0,x0]=outline[i-1],[y1,x1]=outline[i];
    return x0+(x1-x0)*(y-y0)/(y1-y0);
  };
}

for(const id of ['chopper','cruiser','vintage']){
  test(id+' clears the visible bark from either side and still hits it head on',async()=>{
    const file=await readFile(new URL('../src/assets/bikes/'+id+'.glb',import.meta.url));
    const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
    scene.rotation.y=Math.PI;
    scene.getObjectByName('Side_Stand')?.removeFromParent();
    scene.updateMatrixWorld(true);
    const profile=bikeFootprint(scene),point=new Vector3();
    for(const city of [false,true])for(const side of [-1,1]){
      const height=city?7.4:10,width=city?.66+.044*height:.68+.055*height;
      const yaw=.73,c=Math.cos(yaw),n=Math.sin(yaw),relativeYaw=-side*Math.PI/2;
      const ground=city?.12:-.24,base=ground+.02;
      const palm=palmObstacle(8,145,ground,width,height,yaw+relativeYaw);
      const old=city ? boxObstacle(8,145,.46,.46) : {x:8,distance:145,radius:.24*width};
      const extent=barkOutline(width,height,relativeYaw,side);
      let separation=-Infinity;
      scene.traverse(mesh=>{
        if(!mesh.isMesh)return;
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
          separation=Math.max(separation,side*point.x+extent(point.y+base-ground));
        }
      });
      function pass(gap,obstacle){
        const x=-side*gap;
        for(let s=-2.2;s<2.2;s+=.025){
          if(bikeHits(8+x*c-s*n,145+x*n+s*c,yaw,[obstacle],profile,base))return true;
        }
        return false;
      }
      assert.equal(pass(separation+.025,old),true,'old bounds blocked a visible gap');
      assert.equal(pass(separation+.025,palm),false,'2.5 cm of visible clearance');
      assert.equal(pass(0,palm),true,'direct strike');
    }
  });
}

test('a walker meets the leaning trunk at foot and head height, including on raised ground',()=>{
  const palm=palmObstacle(0,0,1.2,1.1,7,-Math.PI/2);
  assert.equal(walkerHits(0,0,[palm],.24,1.22),true);
  assert.equal(walkerHits(-.46,0,[palm],.24,1.22),false);
  assert.equal(walkerHits(0,0,[palm],.24),true);
  const upper=palm.pieces.at(-3);
  assert.equal(walkerHits(upper.x,upper.distance,[palm],.12,upper.bottom),true);
  assert.equal(walkerHits(upper.x,upper.distance,[palm],.12,9),false);
});
