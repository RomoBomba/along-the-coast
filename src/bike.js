import * as T from 'three';
import { FRONT_AXLE, REAR_AXLE } from './collision.js';

const sphere = new T.SphereGeometry(1, 18, 12);
const box = new T.BoxGeometry();
const vector = (xyz) => new T.Vector3(...xyz);

function part(group, geometry, material, position, scale, angles) {
  const mesh = new T.Mesh(geometry,material);
  mesh.position.set(...position);
  if (scale) mesh.scale.set(...scale);
  if (angles) mesh.rotation.set(...angles);
  group.add(mesh);
  return mesh;
}

function between(group, from, to, lowerRadius, upperRadius, material, radial = 12) {
  const a = vector(from), b = vector(to);
  const direction = b.clone().sub(a);
  const midpoint = a.addScaledVector(direction, .5);
  const segment = part(group, new T.CylinderGeometry(upperRadius,lowerRadius,direction.length(),radial),
    material,midpoint.toArray());
  segment.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,direction.normalize());
  return segment;
}

function bentTube(group, points, radius, material, segments = 16) {
  const path = new T.CatmullRomCurve3(points.map(vector),false,'centripetal');
  return part(group,new T.TubeGeometry(path,segments,radius,8,false),material,[0,0,0]);
}

export function makeBike() {
  const root = new T.Group();
  const lean = new T.Group();
  root.add(lean);
  const metal = (color, roughness, metalness) => new T.MeshStandardMaterial({color, roughness, metalness});
  const rubber = metal('#252224',.85,.02);
  const sidewall = metal('#363137',.80,.05);
  const frame = metal('#25272a',.4,.36);
  const rims = metal('#787b80',.36,.63);
  const chrome = metal('#979c9d',.2,.72);
  const fin = metal('#70747a',.56,.42);
  const paint = metal('#24232a',.32,.21);
  const pinstripe = metal('#b9a27d',.48,.34);
  const saddle = metal('#9b6c46',.78,.02);
  const seam = metal('#c29260',.79,.02);
  const taillight = new T.MeshStandardMaterial({color:'#ad302a',emissive:'#a32812',emissiveIntensity:.72,roughness:.32});
  const headlight = new T.MeshStandardMaterial({color:'#eadac0',emissive:'#dca866',emissiveIntensity:.37,roughness:.28});
  const circle = (radius, thickness, segments=34) => new T.TorusGeometry(radius,thickness,10,segments);
  const wheelRadius = .409;

  const fork = new T.Group();
  fork.position.set(0,.98,-.73);
  lean.add(fork);
  const frontZ = -FRONT_AXLE, rearZ = -REAR_AXLE;
  const tires = [];
  function wheel(parent, y, z, wide) {
    const roll = new T.Group();
    roll.position.set(0,y,z);
    parent.add(roll);
    tires.push(roll);
    part(roll,circle(.334,.075),rubber,[0,0,0],[1,1,wide?1.46:1],[0,Math.PI/2,0]).castShadow = true;
    for (const sign of [-1,1]) {
      part(roll,circle(.302,.011),sidewall,[sign*(wide?.088:.060),0,0],null,[0,Math.PI/2,0]);
      part(roll,circle(.252,.035),rims,[sign*.035,0,0],null,[0,Math.PI/2,0]);
    }
    between(roll,[-.103,0,0],[.103,0,0],.060,.060,chrome);
    between(roll,[.059,0,0],[.080,0,0],.143,.143,fin,26);
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      const a = [i%2?.039:-.039,Math.cos(angle-.23)*.074,Math.sin(angle-.23)*.074];
      const b = [0,Math.cos(angle)*.248,Math.sin(angle)*.248];
      between(roll,a,b,.024,.036,rims,6);
    }
  }
  wheel(lean,wheelRadius,rearZ,true);
  wheel(fork,wheelRadius-.98,frontZ+.73,false);

  function fender(parent, z, y, w, arc, rise, material) {
    const vertices = [], idx = [];
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps - .5) * arc + rise;
      for (let j = 0; j <= 6; j++) {
        const side = (j/6-.5)*2;
        const r = .457 - side*side*.036;
        vertices.push(side*w,y+Math.cos(a)*r,z+Math.sin(a)*r);
      }
      if(i===0)continue;
      for(let j=0;j<6;j++){
        const a0=(i-1)*7+j,b=a0+1,c=a0+7,d=c+1;
        idx.push(a0,c,b,b,c,d);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setIndex(idx);
    geometry.computeVertexNormals();
    const doubled = material.clone();
    doubled.side = T.DoubleSide;
    part(parent,geometry,doubled,[0,0,0]).castShadow = true;
  }
  fender(lean,rearZ,wheelRadius,.149,1.95,.26,paint);
  fender(fork,frontZ+.73,wheelRadius-.98,.099,1.38,.14,paint);

  for (const sign of [-1,1]) {
    const x=sign*.112;
    bentTube(lean,[[x,.83,-.68],[x,.57,-.47],[x,.32,-.37],[x,.31,.50],[x,.40,.93]],.041,frame);
    bentTube(lean,[[x,.87,-.63],[x,.96,-.31],[x,.89,.38],[x,.70,.75],[x,.43,.97]],.036,frame);
    between(fork,[x,-.58,-.40],[x,.172,.129],.043,.044,chrome);
    between(fork,[x,-.55,-.377],[x,-.31,-.22],.066,.059,rims);
    between(lean,[x,.42,.94],[x,.80,.53],.054,.052,chrome);
    part(lean,circle(.052,.011,18),frame,[x,.67,.66],[1,1,.65],[.98,0,0]);
    between(lean,[sign*.15,.43,-.105],[sign*.37,.43,-.105],.038,.039,rubber);
    between(lean,[sign*.136,.60,.93],[sign*.255,.59,.95],.014,.022,chrome);
    part(lean,sphere,taillight,[sign*.271,.588,.965],[.041,.033,.030]);
  }

  part(lean,sphere,paint,[0,.937,-.32],[.262,.205,.491],[-.065,0,0]);
  for (const sign of [-1,1]) {
    bentTube(lean,[[sign*.13,.997,-.70],[sign*.236,1.037,-.48],[sign*.237,1.029,-.247],[sign*.172,.985,-.048]],.006,pinstripe);
  }
  between(lean,[0,1.121,-.40],[0,1.147,-.40],.063,.058,chrome);
  part(lean,sphere,saddle,[0,.886,.36],[.216,.072,.365],[.08,0,0]);
  part(lean,sphere,saddle,[0,.861,.71],[.165,.047,.189],[.13,0,0]);
  bentTube(lean,[[-.145,.878,.727],[0,.901,.861],[.145,.878,.727]],.011,seam);
  part(lean,box,taillight,[0,.690,1.342],[.160,.075,.037],[.25,0,0]);
  part(lean,box,frame,[0,.590,1.369],[.172,.082,.025],[.28,0,0]);
  part(lean,box,pinstripe,[0,.589,1.385],[.133,.047,.004],[.28,0,0]);

  part(lean,sphere,frame,[0,.474,.08],[.234,.184,.270]);
  for (const angle of [-.44,.45]) {
    const piston = new T.Group();
    piston.position.set(0,.51,.012);
    piston.rotation.x=angle;
    lean.add(piston);
    part(piston,box,frame,[0,.145,0],[.195,.315,.17]);
    for(let i=0;i<7;i++)part(piston,box,fin,[0,.062+i*.033,0],[.254,.012,.217]);
    part(piston,box,chrome,[0,.307,0],[.217,.056,.206]);
  }
  between(lean,[.16,.53,.18],[.24,.53,.18],.117,.107,chrome);
  between(lean,[-.16,.51,.181],[-.237,.51,.181],.133,.124,frame);
  between(lean,[-.228,.43,.698],[-.252,.43,.698],.119,.114,chrome);
  for (let i=0;i<2;i++) {
    const y=.32+i*.114;
    bentTube(lean,[[.13,.65,-.20+i*.23],[.245,.56,-.115+i*.27],[.303,y+.028,.237],[.318,y,.58],[.327,y,.99+i*.11]],.045,chrome);
    between(lean,[.327,y,.80+i*.11],[.327,y,1.169+i*.11],.055,.054,chrome);
    between(lean,[.327,y,1.166+i*.11],[.327,y,1.170+i*.11],.040,.040,frame);
  }

  between(fork,[-.146,.075,.04],[.146,.075,.04],.068,.068,fin);
  const lamp = part(fork,sphere,chrome,[0,.107,-.084],[.149,.132,.119]);
  lamp.rotation.x = -.13;
  part(fork,sphere,headlight,[0,.104,-.162],[.107,.099,.033]);
  const grips=new Map();
  for (const sign of [-1,1]) {
    const bar=(x,y,z)=>[sign*x,y,z];
    bentTube(fork,[bar(.113,.113,.083),bar(.172,.27,.135),bar(.215,.53,.300),bar(.270,.639,.500),bar(.415,.611,.567)],.0225,chrome);
    between(fork,bar(.268,.640,.496),bar(.418,.611,.566),.028,.028,rubber);
    bentTube(fork,[bar(.283,.63,.477),bar(.360,.619,.441),bar(.420,.609,.471)],.009,chrome,8);
    bentTube(fork,[bar(.275,.63,.487),bar(.252,.50,.29),bar(.184,.23,-.047)],.007,frame);
    grips.set(sign,new T.Vector3(...bar(.355,.632,.536)));
  }
  return {root,lean,fork,tires,wheelRadius,grips};
}

export function makeContactShadow() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const glow=ctx.createRadialGradient(64,64,5,64,64,59);
  glow.addColorStop(0,'rgba(30,18,16,0.76)');
  glow.addColorStop(.40,'rgba(30,18,16,0.55)');
  glow.addColorStop(1,'rgba(30,18,16,0)');
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,128,128);
  const shadow=new T.Mesh(new T.PlaneGeometry(1.62,3.8),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false,opacity:.70}));
  shadow.rotation.x=-Math.PI/2;
  return shadow;
}
