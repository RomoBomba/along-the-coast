import * as T from 'three';
import linenNormalURL from './assets/rider-linen-normal.jpg';
import denimNormalURL from './assets/rider-denim-normal.jpg';
import { makeTexturedHead } from './rider-head.js';
import { randomFor } from './coastline.js';
import { FRONT_AXLE, REAR_AXLE } from './collision.js';

function shirtFabric() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rnd = randomFor(5110);
  ctx.fillStyle = '#487f70';
  ctx.fillRect(0,0,512,256);
  for (let i = 0; i < 16000; i++) {
    ctx.fillStyle = i%2 ? 'rgba(230,255,239,.08)' : 'rgba(0,39,35,.12)';
    ctx.fillRect(rnd()*512,rnd()*256,1+rnd()*2,1);
  }

  function leaf(x, y, angle, length, ink) {
    for (const tx of [x - 512, x, x + 512]) {
      for (const ty of [y - 256, y, y + 256]) {
        ctx.save();
        ctx.translate(tx,ty);
        ctx.rotate(angle);
        ctx.scale(length,length);
        ctx.strokeStyle = ink;
        ctx.lineWidth = .027;
        ctx.beginPath();
        ctx.moveTo(-.11,.31);
        ctx.quadraticCurveTo(.11,-.27,.03,-.75);
        ctx.stroke();
        ctx.fillStyle = ink;
        for (let j=0; j<7; j++) {
          const y0 = .20-j*.116;
          const width = .28*Math.sin(.39+j*.37)+.06;
          for (const side of [-1,1]) {
            ctx.beginPath();
            ctx.moveTo(.03,y0);
            ctx.quadraticCurveTo(side*width*.8,y0-.19,side*width,y0-.29);
            ctx.quadraticCurveTo(side*width,y0-.066,.03,y0-.012);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  }

  const inks = ['#285e53','#2d665a','#729a84','#779e89','#386f60','#467867'];
  for (let i=0; i<41; i++) {
    const size = 37+rnd()*40;
    leaf(rnd()*512,rnd()*256,rnd()*6.28,size,inks[i%inks.length]);
  }
  // A stitched yoke follows the shoulder blades, where the fabric gets taut.
  ctx.strokeStyle='rgba(20,54,46,.33)';
  ctx.lineWidth=1.25;
  ctx.beginPath();
  ctx.moveTo(148,64);
  ctx.bezierCurveTo(215,72,292,73,365,64);
  ctx.stroke();
  ctx.strokeStyle='rgba(201,222,190,.25)';
  ctx.setLineDash([1.4,2.2]);
  ctx.beginPath();
  ctx.moveTo(148,66);
  ctx.bezierCurveTo(215,74,292,75,365,66);
  ctx.stroke();
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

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

function textileNormal(url, repeatsX, repeatsY) {
  const texture=new T.TextureLoader().load(url);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(repeatsX,repeatsY);
  texture.anisotropy=4;
  return texture;
}

function clothShape(rings) {
  const positions=[], uv=[], triangles=[], colors=[];
  const rows=36, cols=61;
  const foldDrop=.047*(rings.at(-1)[0]-rings[0][0]);
  const shape=new T.CatmullRomCurve3(
    rings.map(([,rx,rz,z])=>new T.Vector3(rx,rz,z)),false,'catmullrom',.5,
  );
  for (let row=0; row<=rows; row++) {
    const progress=row/rows, section=progress*(rings.length-1);
    const lower=Math.min(rings.length-2,Math.floor(section));
    const y=T.MathUtils.lerp(rings[lower][0],rings[lower+1][0],section-lower);
    const d=shape.getPoint(progress);
    for (let col=0; col<cols; col++) {
      const u=col/(cols-1), a=(u-.5)*Math.PI*2;
      const back=(.5+.5*Math.cos(a))**2;
      const waist=Math.exp(-((progress-.20)**2)/.030);
      const shoulder=Math.exp(-((progress-.70)**2)/.051);
      const grain=Math.sin(a*6+.92*Math.sin(progress*12));
      const diagonal=Math.sin(a*4+progress*19+.85*Math.cos(a));
      const bunch=Math.sin(a*9-progress*12+.78*Math.sin(a*2));
      const pleat=.007*grain+.011*waist*diagonal+.004*shoulder*bunch;
      const shoulderBlade=back*.013*shoulder*Math.cos(a*6-.4);
      positions.push(Math.sin(a)*(d.x+pleat),y+foldDrop*waist*diagonal,
        d.z+Math.cos(a)*(d.y+pleat+shoulderBlade));
      const shade=1.01+.095*Math.min(0,.65*grain+waist*.63*diagonal)-.075*waist*(1-back);
      colors.push(shade,shade,shade);
      uv.push(u,progress);
      if (row===rows || col===cols-1) continue;
      const p=row*cols+col;
      triangles.push(p,p+1,p+cols,p+1,p+cols+1,p+cols);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh.setIndex(triangles);
  mesh.computeVertexNormals();
  const normals=mesh.getAttribute('normal');
  const a=new T.Vector3(),b=new T.Vector3();
  for(let row=0;row<=rows;row++){
    const first=row*cols,last=first+cols-1;
    a.fromBufferAttribute(normals,first).add(b.fromBufferAttribute(normals,last)).normalize();
    normals.setXYZ(first,a.x,a.y,a.z);
    normals.setXYZ(last,a.x,a.y,a.z);
  }
  return mesh;
}

function texturedSleeve(group,shoulder,cuff,material,sign) {
  const from=vector(shoulder), to=vector(cuff);
  const axis=to.clone().sub(from);
  const length=axis.length();
  const geometry=new T.CylinderGeometry(.093,.117,length,30,9,true);
  const positions=geometry.getAttribute('position');
  const colors=[];
  for(let i=0;i<positions.count;i++){
    const phase=Math.atan2(positions.getX(i),positions.getZ(i));
    const t=.5+positions.getY(i)/length;
    const fold=1+.032*Math.sin(phase*5+sign*t*4.5)+.023*Math.cos(phase*8-t*7);
    positions.setXYZ(i,positions.getX(i)*fold*1.04,
      positions.getY(i)+t**3*.008*Math.sin(phase*3),
      positions.getZ(i)*fold*.96);
    const shade=.96+.043*Math.sin(phase*4-t*5)-.08*(1-t)**3;
    colors.push(shade,shade,shade);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const sleeve=part(group,geometry,material,from.lerp(to,.5).toArray());
  sleeve.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,axis.normalize());
  sleeve.castShadow=true;
}

const limbRings=19, limbSides=21;

function limbTopology() {
  const geometry=new T.BufferGeometry();
  const count=limbRings*limbSides;
  const faces=[], uv=[];
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3));
  geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(count*3),3));
  for (let row=0;row<limbRings;row++) {
    for (let col=0;col<limbSides;col++) {
      uv.push(col/(limbSides-1),row/(limbRings-1));
      if (row===limbRings-1 || col===limbSides-1) continue;
      const first=row*limbSides+col;
      faces.push(first,first+limbSides,first+1,first+1,first+limbSides,first+limbSides+1);
    }
  }
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(faces);
  return geometry;
}

function shapeLimb(geometry,centers,profile,foldStrength) {
  const centerline=new T.CatmullRomCurve3(centers,false,'catmullrom',.46);
  const radii=new T.CatmullRomCurve3(profile,false,'catmullrom',.5);
  const center=new T.Vector3(), tangent=new T.Vector3();
  const a=new T.Vector3(), b=new T.Vector3();
  const point=new T.Vector3(), radius=new T.Vector3();
  const position=geometry.getAttribute('position'), colors=geometry.getAttribute('color');
  for(let row=0;row<limbRings;row++){
    const t=row/(limbRings-1);
    centerline.getPoint(t,center);
    centerline.getTangent(t,tangent);
    radii.getPoint(t,radius);
    a.set(1,0,0).addScaledVector(tangent,-tangent.x).normalize();
    b.crossVectors(tangent,a);
    const flex=Math.exp(-((t-.51)**2)/.035);
    for(let col=0;col<limbSides;col++){
      const phase=col/(limbSides-1)*Math.PI*2;
      const wrinkle=Math.sin(phase*5+t*17)*.42+flex*Math.sin(phase*3-t*40)*.58;
      const fold=1+foldStrength*wrinkle;
      point.copy(center).addScaledVector(a,Math.sin(phase)*radius.x*fold)
        .addScaledVector(b,Math.cos(phase)*radius.y*fold);
      const index=row*limbSides+col;
      position.setXYZ(index,point.x,point.y,point.z);
      const shade=.97+foldStrength*(.42*wrinkle+
        .42*Math.cos(phase)*flex)-.025*Math.sin(phase)**4;
      colors.setXYZ(index,shade,shade,shade);
    }
  }
  position.needsUpdate=true;
  colors.needsUpdate=true;
  geometry.computeVertexNormals();
  const normals=geometry.getAttribute('normal');
  for(let row=0;row<limbRings;row++){
    const first=row*limbSides,last=first+limbSides-1;
    a.fromBufferAttribute(normals,first).add(b.fromBufferAttribute(normals,last)).normalize();
    normals.setXYZ(first,a.x,a.y,a.z);
    normals.setXYZ(last,a.x,a.y,a.z);
  }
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
  const boot = metal('#41352c',.89,.03);
  const bootSole = metal('#2f2927',.85,.04);
  const denim = textileNormal(denimNormalURL,2.6,2.4);
  const jeans = new T.MeshStandardMaterial({color:'#343943',roughness:.96,normalMap:denim,
    normalScale:new T.Vector2(.49,.49),vertexColors:true});
  const skin = new T.MeshPhysicalMaterial({color:'#b88a70',roughness:.87,specularIntensity:.24});
  const armSkin=skin.clone();
  armSkin.vertexColors=true;
  const linen = textileNormal(linenNormalURL,3.35,1.90);
  const fabric = new T.MeshPhysicalMaterial({map:shirtFabric(),normalMap:linen,normalScale:new T.Vector2(.46,.46),
    roughness:.96,vertexColors:true,side:T.DoubleSide,sheen:.34,sheenColor:'#506f60',sheenRoughness:.88,specularIntensity:.31});
  const collar = new T.MeshStandardMaterial({color:'#46685a',roughness:.98,normalMap:linen,
    normalScale:new T.Vector2(.30,.30)});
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
  for (const sign of [-1,1]) {
    const grip = [.442*sign,.616,-.012];
    bentTube(fork,[[.113*sign,.113,.083],[.175*sign,.271,.023],[.256*sign,.550,-.052],[.347*sign,.640,-.07],grip],.0225,chrome);
    between(fork,[.315*sign,.64,-.068],[.467*sign,.615,.004],.032,.032,rubber);
    bentTube(fork,[[.34*sign,.629,-.096],[.418*sign,.625,-.138],[.468*sign,.622,-.099]],.009,chrome,8);
    bentTube(fork,[[.322*sign,.632,-.074],[.286*sign,.50,-.14],[.184*sign,.23,-.047]],.007,frame);
  }

  const shirt = clothShape([
    [.973,.228,.139,.293,.035],
    [1.06,.208,.133,.304,.028],
    [1.19,.196,.124,.252,.029],
    [1.32,.212,.139,.190,.021],
    [1.43,.264,.147,.137,.026],
    [1.51,.245,.115,.104,.027],
    [1.567,.133,.093,.075,.016],
    [1.584,.101,.079,.073,0],
  ]);
  part(lean,shirt,fabric,[0,0,0]).castShadow = true;
  part(lean,circle(.101,.022,20),collar,[0,1.57,.068],[1,.84,1],[Math.PI/2-.21,0,0]);

  const hands=[];
  const armProfile=[[.066,.057],[.065,.055],[.053,.048],[.055,.043],[.030,.027]]
    .map(([x,y])=>new T.Vector3(x,y,0));
  const legProfile=[[.117,.106],[.118,.102],[.103,.087],[.088,.078],[.080,.077],[.064,.059]]
    .map(([x,y])=>new T.Vector3(x,y,0));
  for (const sign of [-1,1]) {
    const shoulder=[sign*.176,1.456,.150];
    const cuff=[sign*.312,1.374,.022];
    const elbow=vector([sign*.387,1.348,-.333]);
    texturedSleeve(lean,shoulder,cuff,fabric,sign);
    between(lean,[sign*.297,1.382,.041],cuff,.098,.096,collar,24);
    const sleeveInside=vector([sign*.299,1.381,.043]);
    const upperArm=sleeveInside.clone().lerp(elbow,.44);
    const forearm=elbow.clone();
    const arm=part(lean,limbTopology(),armSkin,[0,0,0]);
    arm.frustumCulled=false;
    arm.castShadow=true;

    const hand=new T.Group();
    lean.add(hand);
    part(hand,sphere,skin,[0,-.004,.003],[.040,.035,.043],[.22,sign*.19,.12*sign]);
    for(let digit=0;digit<4;digit++){
      const finger=(digit-1.5)*.015;
      bentTube(hand,[[finger,.008,-.018],[finger,-.014,-.035],
        [finger,-.038,-.022],[finger,-.036,-.004]],.0078,skin,7);
    }
    bentTube(hand,[[-sign*.028,-.008,.023],[-sign*.035,-.026,.008],
      [-sign*.020,-.037,-.002]],.011,skin,7);
    hands.push({
      elbow,sleeveInside,upperArm,forearm,arm,hand,sign,
      wristOnFork:new T.Vector3(sign*.432,.595,.003),
      grip:new T.Vector3(sign*.429,.618,-.020),
    });

    const ankle=[sign*.292,.461,.064];
    const centers=[
      [sign*.108,.940,.322],[sign*.171,.878,.199],[sign*.215,.792,.069],
      [sign*.239,.718,-.105],[sign*.267,.599,-.026],ankle,
    ].map(vector);
    const trouser=limbTopology();
    shapeLimb(trouser,centers,legProfile,.116);
    part(lean,trouser,jeans,[0,0,0]).castShadow=true;
    part(lean,sphere,boot,ankle,[.073,.084,.084],[.10,0,0]);
    part(lean,sphere,boot,[sign*.292,.424,-.006],[.083,.059,.157],[-.07,sign*.13,0]);
    part(lean,sphere,bootSole,[sign*.292,.392,-.015],[.084,.023,.164],[-.07,sign*.13,0]);
  }

  const seatOfJeans=clothShape([
    [.855,.190,.106,.308],
    [.883,.213,.135,.319],
    [.925,.223,.151,.326],
    [.964,.207,.131,.305],
    [1.014,.199,.113,.287],
  ]);
  part(lean,seatOfJeans,jeans,[0,0,0]).castShadow=true;

  const head = new T.Group();
  head.position.set(0,1.744,.064);
  head.rotation.x = -.095;
  lean.add(head);
  head.add(makeTexturedHead());
  for (const sign of [-1,1]) {
    between(head,[sign*.084,.031,-.121],[sign*.098,.025,-.033],.006,.004,frame);
    part(head,box,frame,[sign*.052,.030,-.128],[.077,.034,.014],[0,sign*.19,0]);
  }
  between(head,[-.015,.037,-.127],[.015,.037,-.127],.004,.004,frame,8);
  const wrist=new T.Vector3();
  let previousFork=Infinity;
  function poseHands() {
    if (Math.abs(previousFork-fork.rotation.y)<.00035) return;
    previousFork=fork.rotation.y;
    for (const { elbow,sleeveInside,upperArm,forearm,wristOnFork,grip,arm,hand,sign } of hands) {
      wrist.copy(wristOnFork).applyQuaternion(fork.quaternion).add(fork.position);
      forearm.copy(elbow).lerp(wrist,.43);
      shapeLimb(arm.geometry,[sleeveInside,upperArm,elbow,forearm,wrist],armProfile,.034);
      hand.position.copy(grip).applyQuaternion(fork.quaternion).add(fork.position);
      hand.rotation.y=fork.rotation.y+sign*.11;
    }
  }
  poseHands();
  return {root,lean,fork,tires,head,wheelRadius,poseHands};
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
