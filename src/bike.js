import * as T from 'three';
import { randomFor } from './coastline.js';
import { FRONT_AXLE, REAR_AXLE } from './collision.js';

function shirtFabric() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rnd = randomFor(5110);
  ctx.fillStyle = '#368c80';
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

  const inks = ['#22685b','#266d65','#5da58b','#65ae94','#277468','#347969'];
  for (let i=0; i<34; i++) {
    const size = 24+rnd()*36;
    leaf(rnd()*512,rnd()*256,rnd()*6.28,size,inks[i%inks.length]);
  }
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

function clothShape(rings) {
  const p = [], uv = [], triangles = [];
  const cols = 25;
  for (let j = 0; j < rings.length; j++) {
    const [y,rx,rz,z,crease] = rings[j];
    for (let i = 0; i < cols; i++) {
      const a = (i/(cols-1)) * Math.PI * 2;
      const fold = 1 + crease * (Math.sin(a*5 + .22*j) + .34*Math.cos(a*9 + .4*j));
      p.push(Math.sin(a)*rx*fold,y+Math.cos(a*3+.2)*crease*.15,z+Math.cos(a)*rz*fold);
      uv.push(i/(cols-1),j/(rings.length-1));
    }
  }
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j*cols+i, b = a+1, c = a+cols, d = c+1;
      triangles.push(a,b,c,b,d,c);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return g;
}

function sweptHair() {
  const width = 64, height = 30, stride = width + 1;
  const positions = [], colors = [], faces = [];
  const pigment = new T.Color();
  const dark = new T.Color('#39271f'), mid = new T.Color('#5a3d2b'), light = new T.Color('#79563a');
  for (let row = 0; row <= height; row++) {
    const progress = row / height;
    for (let col = 0; col <= width; col++) {
      const phi = (col / width - .5) * 2 * Math.PI;
      const back = (.5 + .5 * Math.cos(phi)) ** .74;
      const edgeWave = progress ** 4 *
        (.056*Math.sin(phi+1.12) + .035*Math.sin(phi*5+.45) + .022*Math.cos(phi*9-.7));
      const theta = .001 + progress * (1.11 + 1.48*back + edgeWave);
      const strandPhase = phi + .43*progress ** .8 + .107*Math.sin(2.0*phi+4.2*progress);
      const wave = Math.sin(strandPhase*13+.7*Math.sin(phi*3));
      const smallerWave = Math.cos(strandPhase*28+1.05*progress);
      const neck = T.MathUtils.smoothstep(progress,.50,1) * back;
      const groove = (.0023*wave + .0011*smallerWave) * Math.sin(theta);
      const lateral = .137 + .007*back + groove;
      const depth = .143 + .016*back + groove;
      const raise = .166 + .003*wave*progress + .006*back;
      const x = Math.sin(phi) * Math.sin(theta) * lateral;
      const y = .014 + Math.cos(theta)*raise - neck*.022;
      const z = .002 + Math.cos(phi)*Math.sin(theta)*depth + neck*.036;
      positions.push(x,y,z);

      const sheen = (.5+.5*wave)**1.7;
      const strandLight = (.5+.5*smallerWave)**1.3;
      const colorWeight = .22 + .19*sheen + .13*strandLight + .22*Math.sin(phi*3+.3)*Math.sin(theta);
      pigment.copy(dark).lerp(mid,Math.max(0,colorWeight));
      pigment.lerp(light,Math.max(0,.17*sheen-.07*neck));
      colors.push(pigment.r,pigment.g,pigment.b);
      if(row===height || col===width) continue;
      const v=row*stride+col;
      faces.push(v,v+stride,v+1, v+1,v+stride,v+stride+1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  const a = new T.Vector3(), b = new T.Vector3();
  for(let row=0; row<=height; row++){
    const first=row*stride, last=first+width;
    a.fromBufferAttribute(normal,first).add(b.fromBufferAttribute(normal,last)).normalize();
    normal.setXYZ(first,a.x,a.y,a.z);
    normal.setXYZ(last,a.x,a.y,a.z);
  }
  return geometry;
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
  const jeans = metal('#353238',.97,0);
  const denimHighlight = metal('#46414a',.97,0);
  const skin = metal('#b17855',.82,0);
  const hair = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .57 });
  const fabric = new T.MeshStandardMaterial({map:shirtFabric(),roughness:.91});
  const collar = metal('#3c8476',.85,0);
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
  between(lean,[0,1.478,.078],[0,1.688,.058],.09,.086,skin);
  part(lean,circle(.101,.022,20),collar,[0,1.57,.068],[1,.84,1],[Math.PI/2-.21,0,0]);

  const forearmGeometry = new T.CylinderGeometry(.034,.056,1,15);
  const hands = [];
  for (const sign of [-1,1]) {
    const shoulder = [sign*.176,1.456,.154];
    const cuff = [sign*.309,1.371,.025];
    const elbow = [sign*.389,1.339,-.151];
    between(lean,shoulder,cuff,.126,.098,fabric,20).castShadow = true;
    between(lean,[sign*.294,1.379,.039],cuff,.102,.099,collar,19);
    between(lean,cuff,elbow,.072,.057,skin,16);
    part(lean,sphere,skin,elbow,[.057,.057,.064]);
    const forearm = part(lean,forearmGeometry,skin,elbow);
    const hand = new T.Group();
    lean.add(hand);
    part(hand,sphere,skin,[0,0,0],[.046,.041,.056],[.25,sign*.26,.15*sign]);
    part(hand,sphere,skin,[-sign*.022,-.024,.016],[.023,.026,.031],[.38,sign*.23,0]);
    hands.push({
      elbow: vector(elbow),
      wristOnFork: new T.Vector3(sign*.432,.599,.003),
      grip: new T.Vector3(sign*.429,.618,-.020),
      forearm,
      hand,
      sign,
    });

    const hip = [sign*.117,.94,.302], knee = [sign*.234,.722,-.115], ankle=[sign*.292,.464,.068];
    between(lean,hip,knee,.126,.093,jeans);
    part(lean,sphere,denimHighlight,knee,[.095,.086,.094]);
    between(lean,knee,ankle,.093,.063,jeans);
    part(lean,sphere,boot,ankle,[.076,.102,.091],[.07,0,0]);
    part(lean,sphere,boot,[sign*.292,.424,-.006],[.084,.063,.160],[-.07,sign*.13,0]);
    part(lean,sphere,bootSole,[sign*.292,.392,-.015],[.085,.026,.167],[-.07,sign*.13,0]);
  }

  part(lean,sphere,jeans,[0,.937,.329],[.223,.113,.161],[-.12,0,0]);

  const head = new T.Group();
  head.position.set(0,1.736,.038);
  head.rotation.x = -.095;
  lean.add(head);
  part(head,sphere,skin,[0,.004,-.006],[.123,.159,.125]).castShadow = true;
  part(head,sphere,skin,[0,-.030,-.127],[.032,.039,.025]);
  part(head,sweptHair(),hair,[0,0,0]).castShadow = true;
  for (const sign of [-1,1]) {
    part(head,sphere,skin,[sign*.120,-.013,-.043],[.027,.045,.032]);
    between(head,[sign*.093,.029,-.134],[sign*.129,.024,-.029],.008,.006,frame);
    part(head,box,frame,[sign*.060,.028,-.137],[.091,.049,.021],[0,sign*.12,.06*sign]);
  }
  const wrist = new T.Vector3(), armVector = new T.Vector3();
  function poseHands() {
    for (const { elbow, wristOnFork, grip, forearm, hand, sign } of hands) {
      wrist.copy(wristOnFork).applyQuaternion(fork.quaternion).add(fork.position);
      armVector.subVectors(wrist,elbow);
      forearm.position.copy(elbow).addScaledVector(armVector,.5);
      forearm.scale.y = armVector.length();
      forearm.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP,armVector.normalize());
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
