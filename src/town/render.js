import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {models as assets} from './assets.js';
import {propWalkParts} from '../prop-surfaces.js';
import {boxObstacle} from '../collision.js';
import {addBuildingFootprints} from './building-footprints.js';
import {townVehicleObstacle} from './vehicle-footprints.js';
export const pi=Math.PI, half=pi/2;
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache=new Map();
export async function raw(key){
  if(!cache.has(key))cache.set(key,loader.loadAsync(assets[key]).then(g=>g.scene));
  return cache.get(key);
}
const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.84});
const colors=new Map(), boxGeometry=new T.BoxGeometry(), dummy=new T.Object3D();
export function color(c){if(!colors.has(c))colors.set(c,new T.MeshStandardMaterial({color:c,roughness:.78}));return colors.get(c);}
export function box(parent,x,y,z,w,h,d,c){
  const mesh=new T.Mesh(boxGeometry,typeof c==='string'?color(c):c);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
}
export function rounded(w,d,h,r){
  const p=new T.Shape(),a=w/2,b=d/2;
  p.moveTo(-a+r,-b);p.lineTo(a-r,-b);p.quadraticCurveTo(a,-b,a,-b+r);p.lineTo(a,b-r);p.quadraticCurveTo(a,b,a-r,b);
  p.lineTo(-a+r,b);p.quadraticCurveTo(-a,b,-a,b-r);p.lineTo(-a,-b+r);p.quadraticCurveTo(-a,-b,-a+r,-b);
  return new T.ExtrudeGeometry(p,{bevelEnabled:false,depth:h,curveSegments:6}).rotateX(-half);
}
export function slab(parent,x,y,z,w,d,h,r,c){
  const m=new T.Mesh(rounded(w,d,h,r),color(c));parent.add(m);m.position.set(x,y,z);return m;
}
export function label(parent,text,x,y,z,w,h,{bg='#17454a',ink='#ffe2a9',font='bold 68px Georgia',yaw=0,lines=true}={}){
  const c=document.createElement('canvas');c.width=768;c.height=Math.round(768*h/w);
  const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);
  const margin=Math.min(10,c.height*.06);g.strokeStyle=ink;g.lineWidth=Math.max(1,margin*.34);
  if(lines)g.strokeRect(margin,margin,c.width-margin*2,c.height-margin*2);
  g.textAlign='center';g.textBaseline='middle';g.fillStyle=ink;
  g.font=font.replace(/\d+px/,Math.min(c.height*.67,640)+'px');g.fillText(text,384,c.height*.52,716);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture}));m.position.set(x,y,z);m.rotation.y=yaw;parent.add(m);return m;
}
// Decode normalized mesh attributes before applying transforms. Collapse flat colour pieces
// into one draw per group while retaining mapped glass, the emissive trim and the original UVs.
export function compact(root){
  root.updateMatrixWorld(true);
  const groups=new Map(), inv=root.matrixWorld.clone().invert(),matrix=new T.Matrix4(),n=new T.Vector3();
  root.traverse(o=>{
    if(!o.isMesh || Array.isArray(o.material))return;
    const source=o.geometry,mat=o.material;
    if(!source.attributes.position)return;
    const simple=mat.name!=='Enamel'&&!mat.map&&!mat.emissiveMap&&mat.metalness<.35&&!mat.transparent&&!mat.alphaTest&&!(mat.emissive?.getHex())&&mat.isMeshStandardMaterial&&mat.side===T.FrontSide;
    const dest=simple?paint:mat;
    const geom=new T.BufferGeometry(), pos=source.attributes.position;
    for(const [key,size] of [['position',3],['normal',3],['uv',2],['color',3]]){
      const src=source.attributes[key],out=new Float32Array(pos.count*size);
      for(let i=0;i<pos.count;i++){
        if(src){n.set(src.getX(i),src.getY(i),size===3?src.getZ(i):0);}
        else if(key==='color')n.set(1,1,1);else n.set(0,key==='normal'?1:0,0);
        if(key==='color'&&simple){n.x*=mat.color.r;n.y*=mat.color.g;n.z*=mat.color.b;}
        out[i*size]=n.x;out[i*size+1]=n.y;if(size===3)out[i*size+2]=n.z;
      }
      geom.setAttribute(key,new T.BufferAttribute(out,size));
    }
    geom.setIndex(source.index??new T.BufferAttribute(Uint32Array.from({length:pos.count},(_,i)=>i),1));
    geom.applyMatrix4(matrix.multiplyMatrices(inv,o.matrixWorld));
    if(!groups.has(dest))groups.set(dest,[]);groups.get(dest).push(geom);
  });
  const result=new T.Group();
  for(const [mat,list] of groups){const geo=mergeGeometries(list,false);for(const g of list)g.dispose();
    const m=new T.Mesh(geo,mat);m.castShadow=!mat.transparent;m.receiveShadow=!mat.transparent;result.add(m);}
  return result;
}
export async function loadTownModels(){
  const entries=await Promise.all(Object.keys(assets).map(async key=>{
    const model=await raw(key);
    if(key==='ferris-wheel')return [key,model];
    if(key==='glass-bus-shelter'){
      // Enclose the two acrylic covers inside the opaque face of the existing frame.
      const panel=model.getObjectByName('ad_lod2');
      panel.material=color('#141617');panel.scale.x*=1.6;
    }
    const packed=compact(model),bounds=new T.Box3().setFromObject(packed),mid=bounds.getCenter(new T.Vector3());
    for(const part of packed.children)part.geometry.translate(-mid.x,-bounds.min.y,-mid.z);
    let foot;
    if(['acacia','banana','city-street-lamp'].includes(key)){
      foot=new T.Box3();const point=new T.Vector3();
      for(const part of packed.children){
        const pos=part.geometry.attributes.position;
        for(let i=0;i<pos.count;i++)if(pos.getY(i)<.45)foot.expandByPoint(point.fromBufferAttribute(pos,i));
      }
    }
    return [key,{packed,size:bounds.getSize(new T.Vector3()),foot}];
  }));
  cache.clear();
  return Object.fromEntries(entries);
}

export class CityObjects{
  constructor(scene,models){this.scene=scene;this.models=models;this.instances=new Map();this.solids=[];this.walkOnly=[];this.nearby=[];}
  place(key,x,z,angle=0,scale=1,y=.15,{solid=true,range=0}={}){
    const {packed,size,foot}=this.models[key];
    const cell=Math.floor(x/62)+','+Math.floor(z/62),id=key+'@'+cell;
    if(!this.instances.has(id))this.instances.set(id,{packed,poses:[],range,cell,key});
    dummy.position.set(x,y,z);dummy.rotation.set(0,angle,0);dummy.scale.setScalar(scale);dummy.updateMatrix();
    this.instances.get(id).poses.push(dummy.matrix.clone());
    if(!solid)return;
    if(addBuildingFootprints(key,{x,z,angle,scale},this.block.bind(this)))return;
    const vehicle=townVehicleObstacle(key,x,-z,angle,scale);
    if(vehicle)this.solids.push(vehicle);
    else if(foot && !foot.isEmpty()){
      const center=foot.getCenter(new T.Vector3()).applyMatrix4(dummy.matrix);
      this.block(center.x,center.z,(foot.max.x-foot.min.x)*scale,(foot.max.z-foot.min.z)*scale,angle);
    }else this.block(x,z,size.x*scale,size.z*scale,angle,y+size.y*scale,
      propWalkParts(key,x,-z,y,angle,scale,scale,scale));
  }
  block(x,z,w,d,yaw=0,walkTop,walkParts){this.solids.push({...boxObstacle(x,-z,w,d,yaw,walkTop),walkParts});}
  finish(trackCityBatch){
    for(const {packed,poses,range,key} of this.instances.values()){
      const group=new T.Group();this.scene.add(group);
      for(const p of packed.children){
        const m=new T.InstancedMesh(p.geometry,p.material,poses.length);
        poses.forEach((pose,i)=>m.setMatrixAt(i,pose));m.computeBoundingSphere();m.castShadow=p.castShadow;m.receiveShadow=p.receiveShadow;group.add(m);
        if (['police-car','fire-engine','city-bus'].includes(key)) trackCityBatch(m);
      }
      if(range){const bounds=new T.Box3().setFromObject(group),s=bounds.getBoundingSphere(new T.Sphere());this.nearby.push({group,s,range});}
    }
  }
  cull(p){for(const {group,s,range} of this.nearby)group.visible=s.center.distanceToSquared(p)<(s.radius+range)**2;}
}
