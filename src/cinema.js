import * as T from 'three';
import { CHUNK, roadCenter, groundHeight } from './coastline.js';
import { boxObstacle } from './collision.js';

function filmMaterial(clock) {
  return new T.ShaderMaterial({
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog), clock}, fog:true,
    vertexShader:`
      varying vec2 frameUV;
      #include <fog_pars_vertex>
      void main(){
        frameUV=uv;
        vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      varying vec2 frameUV;
      uniform float clock;
      #include <fog_pars_fragment>
      float hash(vec2 cell){return fract(sin(dot(cell,vec2(31.73,71.91)))*13758.3);}
      void main(){
        vec2 p=frameUV*vec2(1.96,1.);
        float t=clock*.13;
        vec3 col=mix(vec3(.84,.40,.30),vec3(.14,.12,.32),smoothstep(.08,.88,p.y));
        vec2 star=p*52.;
        float stars=step(.955,hash(floor(star)))*(1.-smoothstep(.025,.125,length(fract(star)-.5)));
        col+=vec3(.7,.79,.76)*stars*smoothstep(.28,.68,p.y);
        vec2 moon=p-vec2(1.12+.19*sin(t*.64),.60+.06*cos(t*.55));
        vec2 ring=mat2(.967,.255,-.255,.967)*moon;
        float orbit=length(ring/vec2(.43,.063));
        float band=1.-smoothstep(.05,.17,abs(orbit-1.));
        col=mix(col,vec3(.97,.75,.53),band);
        float disc=1.-smoothstep(.206,.211,length(moon));
        float cloud=sin(moon.y*83.+sin(moon.x*9.)*1.4+t*.3);
        col=mix(col,mix(vec3(.83,.46,.37),vec3(1.,.85,.61),.5+.28*cloud-.9*moon.x),disc);
        if(ring.y<0.) col=mix(col,vec3(1.,.84,.63),band);
        float ridge=.22+.073*sin(p.x*6.+.3)+.037*sin(p.x*15.4)+.018*sin(p.x*40.);
        col=mix(col,vec3(.29,.25,.40),1.-smoothstep(ridge,ridge+.006,p.y));
        float near=.11+.042*sin(p.x*7.2+2.)+.021*sin(p.x*21.);
        col=mix(col,vec3(.13,.18,.27),1.-smoothstep(near,near+.006,p.y));
        col*=.97+.025*sin(frameUV.y*465.)+.012*sin(floor(clock*9.));
        gl_FragColor=vec4(pow(col,vec3(2.2)),1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function marqueeMaterial() {
  const c=document.createElement('canvas'); c.width=512; c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#173539';g.fillRect(0,0,512,256);
  g.strokeStyle='#edab71';g.lineWidth=6;g.strokeRect(10,10,492,236);
  g.fillStyle='#ffd08d';g.textAlign='center';
  g.font='bold 42px Arial';g.fillText('ПОСЛЕДНИЙ',256,80);
  g.font='italic bold 77px Georgia';g.fillStyle='#f5ddad';g.fillText('СЕАНС',250,159);
  g.strokeStyle='#ff965e';g.lineWidth=9;g.beginPath();g.moveTo(103,203);g.lineTo(404,203);
  g.lineTo(373,182);g.moveTo(404,203);g.lineTo(373,224);g.stroke();
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map:texture});
}

export function cinemaMeshes(clock) {
  const face=new T.PlaneGeometry();
  const shadow=document.createElement('canvas');
  shadow.width=shadow.height=64;
  const ctx=shadow.getContext('2d');
  function shade(x,y,r,opacity) {
    const gradient=ctx.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,'rgba(25,20,22,'+opacity+')');
    gradient.addColorStop(.58,'rgba(25,20,22,'+opacity*.72+')');
    gradient.addColorStop(1,'rgba(25,20,22,0)');
    ctx.fillStyle=gradient;
    ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  shade(32,32,32,.43);
  for(const x of [12,52]) for(const y of [16,48]) shade(x,y,6,.61);
  const shadeMaterial=new T.MeshBasicMaterial({map:new T.CanvasTexture(shadow),transparent:true,depthWrite:false});
  return {film:[face,filmMaterial(clock),false],marquee:[face,marqueeMaterial(),false],
    carShadow:[new T.PlaneGeometry().rotateX(-Math.PI/2),shadeMaterial,false]};
}

const carSize = {parkedSedan:[2.10,1.47,5.14], parkedWagon:[2.10,1.47,5.10]};
const parking = [
  ['parkedSedan',16,37,-.12,'#62bab4'],
  ['parkedWagon',22,39,.21,'#456653'],
  ['parkedSedan',35,52,.27,'#ba6762'],
  ['parkedWagon',18,59,-.17,'#59828d'],
  ['parkedSedan',27,56,.07,'#e1b477'],
];

export function addCinema(index,add,solidBox,reservations,obstacles) {
  const start=index*CHUNK, cx=roadCenter(start+42);
  reservations.push({left:cx+1,right:cx+50,front:start-3,back:start+CHUNK+3});
  const x=cx+22,z=-73,yaw=-.18;
  for(const dx of [-8,0,8]) {
    const px=x+dx*Math.cos(yaw)-.45*Math.sin(yaw),pz=z-dx*Math.sin(yaw)-.45*Math.cos(yaw);
    solidBox('concrete',px,3.5,pz,.38,7,.48,'#58655c',yaw);
  }
  add('concrete',x,7.1,z,21,10.85,.38,'#344246',yaw);
  add('film',x+.22*Math.sin(yaw),7.1,z+.22*Math.cos(yaw),20.3,10.35,1,'#ffffff',yaw);

  const sign=cx+9.8;
  solidBox('concrete',sign,2,-13.28,.34,4,.34,'#526a65');
  add('concrete',sign,4.28,-13,5.45,2.78,.24,'#3f665f',-.15);
  add('marquee',sign-.021,4.28,-12.85,5.37,2.65,1,'#ffffff',-.15);
  const kiosk=cx+16;
  solidBox('concrete',kiosk,1.19,-14,3.3,2.3,3.1,'#c3795d');
  add('panes',kiosk,1.50,-12.43,2.63,.98,.08,'#435f64');
  add('panes',kiosk-1.67,1.5,-14,.07,.98,2.29,'#456267');
  add('concrete',kiosk,2.51,-14,4.16,.31,3.88,'#f1c18a');
  add('concrete',kiosk,.96,-12.37,3.26,.13,.35,'#e0bc94');

  for (const [model,dx,ds,angle,paint] of parking) {
    const [width,height,length]=carSize[model];
    const px=cx+dx;
    const ground=groundHeight(px-roadCenter(start+ds),start+ds);
    add('carShadow',px,ground+.009,-ds,width*1.30,1,length*1.10,'#ffffff',angle);
    add(model,px,ground,-ds,width,height,length,paint,angle);
    obstacles.push(boxObstacle(px,start+ds,width,length,angle));
  }
}
