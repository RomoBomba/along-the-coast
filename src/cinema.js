import * as T from 'three';
import { CHUNK, roadCenter } from './coastline.js';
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

// Cross sections give the cars a bonnet, sloped pillars and a short boot.
function coachwork(cabin) {
  const rows=cabin ? [[-.5,.46,.05],[-.21,.395,.48],[.22,.39,.46],[.5,.44,.05]]
    : [[-.5,.44,.18],[-.39,.50,.31],[-.08,.51,.35],[.26,.50,.34],[.49,.44,.25]];
  const vertices=[],indices=[];
  for(const [z,w,h] of rows) for(const [x,y] of [[-w,-.23],[-w*.96,h],[w*.96,h],[w,-.23]]) vertices.push(x,y,z);
  for(let i=0;i<rows.length-1;i++)for(let j=0;j<4;j++){
    const a=i*4+j,b=i*4+(j+1)%4;indices.push(a,b,b+4,a,b+4,a+4);
  }
  const end=(rows.length-1)*4;
  indices.push(0,1,2,0,2,3,end,end+2,end+1,end,end+3,end+2);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);
  const flat=geo.toNonIndexed();geo.dispose();flat.computeVertexNormals();return flat;
}

export function cinemaMeshes(clock) {
  const paint=new T.MeshLambertMaterial({side:T.DoubleSide});
  const face=new T.PlaneGeometry();
  return {film:[face,filmMaterial(clock),false],marquee:[face,marqueeMaterial(),false],
    carBody:[coachwork(false),paint,true],carCab:[coachwork(true),paint,true]};
}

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

  const colors=['#749797','#a35848','#e0c395','#4d7175','#bb865e'];
  for (const [i,[dx,ds,angle]] of [[21,34,.045],[31,35,-.085],[37,52,.08],[17,53,-.055],[27,52,.04]].entries()) {
    const px=cx+dx, pz=-ds;
    const part=(key,ox,h,oz,w,sy,d,hue,roll=0)=>add(key,px+ox*Math.cos(angle)+oz*Math.sin(angle),h,
      pz-ox*Math.sin(angle)+oz*Math.cos(angle),w,sy,d,hue,angle,0,roll);
    obstacles.push(boxObstacle(px,start+ds,1.96,4.7,angle));
    part('carBody',0,.61,0,1.96,1.05,4.7,colors[i]);
    part('carCab',0,1.02,.12,1.86,.92,2.46,'#344e54');
    part('concrete',0,1.46,.15,1.44,.085,1.08,colors[i]);
    for (const side of [-1,1]) {
      part('concrete',side*.87,1.12,.15,.065,.41,.10,colors[i]);
      for (const dz of [-1.43,1.37]) {
        part('round',side*.92,.39,dz,.66,.16,.66,'#292929',Math.PI/2);
        part('round',side*1.012,.39,dz,.31,.035,.31,'#a9a897',Math.PI/2);
      }
      part('glass',side*.67,.73,2.30,.34,.14,.055,'#ad5046');
      part('concrete',0,.52,side*2.34,1.77,.105,.13,'#a8a696');
    }
  }
}
