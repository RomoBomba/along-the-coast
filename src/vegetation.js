import * as T from 'three';
import { randomFor } from './coastline.js';

export const trunkX = (t) => .68 * t ** 1.8;
export const trunkZ = (t) => -.43 * Math.sin(t * 1.57);

const levels=32, sides=14;
const rings=Array.from({length:levels+1},(_,row)=>{
  const t=row/levels;
  const flare=.092*Math.exp(-t*32),collar=.019*Math.exp(-((t-.965)**2)/.002);
  const outline=Array.from({length:sides},(_,i)=>{
    const a=i/sides*Math.PI*2;
    const radius=(.159-.066*t+flare+collar)*(1+.024*Math.sin(a*3+t*4)+.035*Math.cos(a*5-t*2));
    return [radius*Math.sin(a),radius*Math.cos(a)];
  });
  // Distance from the ring centre to its nearest bark face.
  const inside=Math.min(...outline.map(([x,z],i)=>{
    const [u,v]=outline[(i+1)%sides];
    return Math.abs(x*v-z*u)/Math.hypot(u-x,v-z);
  }));
  return {x:trunkX(t),z:trunkZ(t),y:t*1.044-.044,outline,inside};
});

export function palmObstacle(x,distance,ground,width,height,yaw){
  const c=Math.cos(yaw),n=Math.sin(yaw),pieces=[];
  let reach=0;
  for(let i=1;i<rings.length;i++){
    const a=rings[i-1],b=rings[i];
    const u=(a.x+b.x)*width/2,v=(a.z+b.z)*width/2;
    // Keep the entire collision disc inside the tapered, leaning segment.
    const radius=width*(Math.min(a.inside,b.inside)-Math.hypot(b.x-a.x,b.z-a.z)/2);
    pieces.push({x:x+u*c+v*n,distance:distance+u*n-v*c,radius,bottom:ground+a.y*height,top:ground+b.y*height});
    reach=Math.max(reach,Math.hypot(u,v)+radius);
  }
  return {x,distance,ground,reach,pieces};
}

function geometry(positions, indices, uv, colors) {
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  if (uv) mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if (colors) mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

export function makeTrunk() {
  const positions = [], faces = [], uv = [];
  const pitch = sides + 1;
  for (let row = 0; row <= levels; row++) {
    const t = row / levels;
    const ring=rings[row];
    for (let i = 0; i <= sides; i++) {
      const [x,z]=ring.outline[i%sides];
      positions.push(ring.x+x,ring.y,ring.z+z);
      uv.push(i / sides,t);
      if (row === levels || i === sides) continue;
      const v = row * pitch + i;
      faces.push(v,v+1,v+pitch, v+1,v+pitch+1,v+pitch);
    }
  }
  const mesh = geometry(positions,faces,uv);
  const normal = mesh.getAttribute('normal');
  const n = new T.Vector3(), other = new T.Vector3();
  for (let row = 0; row <= levels; row++) {
    const a = row * pitch, b = a + sides;
    n.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize();
    normal.setXYZ(a,n.x,n.y,n.z);
    normal.setXYZ(b,n.x,n.y,n.z);
  }
  return mesh;
}

export function barkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const rnd = randomFor(27402);
  const data = ctx.createImageData(canvas.width,canvas.height);
  const ringStops = [];
  for (let y = -4; y < canvas.height; y += 7 + rnd()*13) ringStops.push([y, .5 + rnd()*1.7, 6 + rnd()*24]);
  for (let x = 0; x < canvas.width; x++) {
    const a = x / canvas.width * Math.PI * 2;
    const undulation = 2.0 * Math.sin(a * 3) + 1.2 * Math.cos(a * 7);
    let band = 0;
    for (let y = 0; y < canvas.height; y++) {
      while (band + 1 < ringStops.length && Math.abs(y - ringStops[band+1][0]) < Math.abs(y - ringStops[band][0])) band++;
      const [height, width, depth] = ringStops[band];
      const d = (y - height) - undulation;
      const ring = Math.max(0,1 - Math.abs(d) / (width + .6)) * depth;
      const lip = Math.max(0,1 - Math.abs(d - 2.2) / 2.2) * 12;
      const fiber = (Math.sin(a * 18 + Math.sin(y * .018) * .35) + Math.sin(a * 51 - y * .018)) * 5;
      const grit = 13 * (rnd() - .5) + 4 * Math.sin(a * 27 - y * .073);
      const offset = (y * canvas.width + x) * 4;
      const tone = 8 + lip - ring + fiber + grit;
      data.data[offset] = 151 + tone;
      data.data[offset+1] = 126 + tone;
      data.data[offset+2] = 98 + tone;
      data.data[offset+3] = 255;
    }
  }
  ctx.putImageData(data,0,0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function frondGeometry() {
  const positions = [], indices = [], colors = [];
  const leafColor = new T.Color();
  const rnd = randomFor(981);
  const spineY = (x) => .48 * Math.sin(Math.PI * x * .94) - .57 * x ** 2.2;
  const spineZ = (x) => .046 * Math.sin(Math.PI * 1.12 * x);
  const vertex = (x,y,z,hue,saturation,brightness) => {
    positions.push(x,y,z);
    leafColor.setHSL(hue,saturation,brightness,T.SRGBColorSpace);
    colors.push(leafColor.r,leafColor.g,leafColor.b);
  };

  for (let i = 0; i <= 18; i++) {
    const t = i/18, width = .015*(1-t)+.003;
    for (const side of [-1,1]) vertex(t,spineY(t),spineZ(t)+side*width,.144,.35,.43-.053*t);
    if (i) {
      const a = i*2 - 2;
      indices.push(a,a+1,a+2, a+1,a+3,a+2);
    }
  }

  for (const side of [-1,1]) {
    for (let i = 0; i < 15; i++) {
      const start = .117 + (i+.17*rnd()) * .054;
      const span = (.084 + .174 * Math.sin(Math.PI * (start + .035)) ** .9) * (.82 + .31*rnd());
      const sway = .070 + .085 * start + .027 * rnd();
      const h = .233 + .030*rnd() - .039*start;
      const brightness = .275 + .11*rnd() + .035*(1-start);
      const base = positions.length/3;
      for (let row = 0; row <= 3; row++) {
        const t = row/3;
        const wide = (.002 + .024 * Math.sin(Math.PI * t ** .76)) * (1 - start * .31);
        const x = start + sway*t + .047*t*t;
        const z = spineZ(start) + side*(.006 + span * t);
        const y = spineY(start) + .026*Math.sin(Math.PI*t) - (.13 + start*.10)*t*t;
        vertex(x-wide,y,z,h,.42,brightness*.89);
        vertex(x,y+.012*Math.sin(t*Math.PI),z,h,.43,brightness*1.10);
        vertex(x+wide,y,z,h,.45,brightness*.96);
        if (row === 3) continue;
        const a = base + row*3;
        indices.push(a,a+3,a+1, a+1,a+3,a+4, a+1,a+4,a+2, a+2,a+4,a+5);
      }
    }
  }
  return geometry(positions,indices,null,colors);
}

export function grassGeometry() {
  const positions = [], indices = [], colors = [];
  const rnd = randomFor(234);
  const color = new T.Color();
  for (let i = 0; i < 17; i++) {
    const a = i * 2.39996;
    const cx = Math.cos(a), cz = Math.sin(a);
    const length = .15 + rnd()*.72;
    const height = .3 + rnd()*.74;
    const width = .021 + rnd()*.021;
    const brightness = .34 + .19*rnd();
    const base = positions.length/3;
    for (let row = 0; row <= 3; row++) {
      const t = row / 3;
      const bend = length * t ** 1.7;
      const w = width * (1 - .96 * t);
      color.setHSL(.14+.056*t,.35,brightness*(.57+.43*t),T.SRGBColorSpace);
      for (const side of [-1,1]) {
        positions.push(cx*bend+side*cz*w, height*t, cz*bend-side*cx*w);
        colors.push(color.r,color.g,color.b);
      }
      if (row === 3) continue;
      const at = base + row*2;
      indices.push(at,at+1,at+2, at+1,at+3,at+2);
    }
  }
  return geometry(positions,indices,null,colors);
}
