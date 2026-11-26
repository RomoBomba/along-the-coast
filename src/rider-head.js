import * as T from 'three';
import headData from './assets/rider-head.bin';
import faceURL from './assets/rider-head-color.jpg';
import normalURL from './assets/rider-head-normal.jpg';
import hairURL from './assets/rider-hair.png';

export function makeTexturedHead() {
  // Packed Rocketbox head: three uint32 counts, float32 P/N/UV, then uint16 triangles.
  const buffer=headData.buffer.slice(headData.byteOffset,headData.byteOffset+headData.byteLength);
  const [count,indices,faceIndices]=new Uint32Array(buffer,0,3);
  const values=new Float32Array(buffer,12,count*8);
  const triangles=new Uint16Array(buffer,12+values.byteLength,indices);
  const vertices=new T.InterleavedBuffer(values,8);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.InterleavedBufferAttribute(vertices,3,0));
  geometry.setAttribute('normal',new T.InterleavedBufferAttribute(vertices,3,3));
  geometry.setAttribute('uv',new T.InterleavedBufferAttribute(vertices,2,6));
  geometry.setIndex(new T.BufferAttribute(triangles,1));
  geometry.addGroup(0,faceIndices,0);
  geometry.addGroup(faceIndices,indices-faceIndices,1);

  const loader=new T.TextureLoader();
  const albedo=(url)=>{
    const texture=loader.load(url);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    return texture;
  };
  const face=new T.MeshPhysicalMaterial({
    map:albedo(faceURL),normalMap:loader.load(normalURL),normalScale:new T.Vector2(.61,.61),
    roughness:.87,specularIntensity:.28,
  });
  const hair=new T.MeshPhysicalMaterial({
    map:albedo(hairURL),alphaTest:.42,side:T.DoubleSide,roughness:.90,specularIntensity:.22,
  });
  const mesh=new T.Mesh(geometry,[face,hair]);
  mesh.castShadow=true;
  return mesh;
}
