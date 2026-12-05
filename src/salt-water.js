import * as T from 'three';
import {coastalSkyGLSL} from './coastal-sky.js';

// Two different brines and the connecting throat share one sky sample per pixel.
export function makeBrine(sky,clock,levels,originX){
  const pos=[],uv=[],type=[],indices=[];
  function area(x1,x2,q1,q2,kind,level){
    const base=pos.length/3;
    for(const [x,q] of [[x1,q1],[x2,q1],[x1,q2],[x2,q2]]){
      pos.push(originX+x,level,-q);uv.push(x,q);type.push(kind);
    }
    indices.push(base,base+1,base+2,base+1,base+3,base+2);
  }
  // The terrain masks all four edges. The moving throat meets both pool levels.
  for(let q=17;q<67;q+=.5){
    const centre=34+8.5*T.MathUtils.smoothstep(q,18,36)+5.5*T.MathUtils.smoothstep(q,48,65);
    const cut=q>=39.5&&q<42.5;
    area(16,cut?35:centre,q,q+.5,0,-.17);
    area(cut?51.5:centre,79,q,q+.5,1,.17);
  }

  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('kind',new T.Float32BufferAttribute(type,1));geo.setIndex(indices);
  // Subdivide the throat at the gate so the level on each side can differ.

  const throat=new T.PlaneGeometry(16.5,3.0,42,1);throat.rotateX(-Math.PI/2);throat.translate(originX+43.25,0,-41);
  const v=throat.attributes.position;
  for(let i=0;i<v.count;i++)throat.attributes.uv.setXY(i,v.getX(i)-originX,-v.getZ(i));
  throat.setAttribute('kind',new T.Float32BufferAttribute(new Float32Array(v.count).fill(2),1));
  const mat=new T.ShaderMaterial({uniforms:{...sky.material.uniforms,clock,...levels},toneMapped:false,
    vertexShader:`attribute float kind;varying vec2 p;varying float pool;varying vec3 wp;uniform float receiver,supply;
    void main(){p=uv;pool=kind;vec3 v=position;
      v.y=kind>1.5?mix(receiver,supply,smoothstep(46.35,46.62,p.x)):mix(receiver,supply,kind);
      wp=(modelMatrix*vec4(v,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
    fragmentShader:`varying vec2 p;varying float pool;varying vec3 wp;uniform float clock,current;
    ${coastalSkyGLSL}
    float grain(vec2 xy){
      vec2 cell=floor(xy),f=fract(xy);f=f*f*(3.-2.*f);
      vec4 v=fract(sin(dot(cell,vec2(12.37,61.73))+vec4(0.,12.37,61.73,74.10))*32758.16);
      return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
    }
    void main(){vec3 ray=normalize(wp-cameraPosition);
      float downstream=46.5-p.x;
      float spread=max(0.,37.5-p.x);
      float crossStream=abs(p.y-41.)/(1.+spread*.24);
      float flow=current*smoothstep(-1.,.35,downstream)*(1.-smoothstep(10.,23.,downstream))
        *(1.-smoothstep(.62,1.45,crossStream));
      float dx=.011*sin(p.x*2.7+p.y*.85+clock*.93)+.006*sin(p.y*6.3-p.x*1.1+clock*.76);
      float dz=.013*sin(p.y*3.4+p.x*.72+clock*.68);
      dx+=.065*flow*sin(p.x*7.8+clock*5.2+sin(p.y*3.));
      vec3 n=normalize(vec3(dx,1.,dz));vec3 r=reflect(ray,n);
      vec2 uv=vec2(atan(r.x,-r.z)/6.2831853+.5,(asin(clamp(r.y,0.,1.))+.08)/1.6508);
      vec3 reflection=sampleCoastalSky(uv);
      float pink=pool>1.5?smoothstep(44.,47.,p.x):pool;
      vec3 base=mix(vec3(.32,.54,.51),vec3(.69,.46,.39),pink);
      float depth=sin(p.x*.37+p.y*.14)*.017+cos(p.y*.59)*.008;
      vec3 rgb=mix(base+depth,reflection,.19+.67*pow(1.-clamp(-dot(ray,n),0.,1.),2.));
      float eddy=.5+.5*sin(p.x*11.+clock*6.+1.8*sin(p.y*8.+clock)+sin(p.x*3.+p.y*7.));
      vec2 advected=vec2(p.x*1.22+clock*1.05,p.y*2.6);
      float patches=grain(advected)+.27*grain(advected*2.8);
      float foam=smoothstep(.46,.86,patches)*smoothstep(.46,.96,eddy);
      float arc=length((p-vec2(37.5,41.))*vec2(.75,1.));
      float ripples=smoothstep(.59,.98,sin(arc*4.8-clock*3.4+1.6*grain(p*.63)))
        *smoothstep(.1,1.8,spread)*(1.-smoothstep(3.,10.,arc))*(.2+.65*patches);
      rgb=mix(rgb,vec3(.89,.92,.82),flow*(.09+.54*foam)+.14*current*ripples);
      gl_FragColor=vec4(rgb,1.);}`});
  return [new T.Mesh(geo,mat),new T.Mesh(throat,mat)];
}
