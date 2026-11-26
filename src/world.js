import * as T from 'three';

export const CHUNK = 84;
export const ROAD = 3.8;
const WATER_LEVEL = -.23;
const color = (hex) => new T.Color(hex);
export const sunset = new T.Vector3(-.428, .108, -.897).normalize();
export const fogColor = color('#d09480');

export function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const roadCenter = (s) => 4.8 * Math.sin(s * .0033) + 1.42 * Math.sin(s * .0107);
const shoreOffset = (s) => -24.5 + 2.65 * Math.sin(s * .028) + 2.0 * Math.sin(s * .011);
const smooth = (t) => {
  const n = Math.max(0, Math.min(t, 1));
  return n * n * (3 - 2 * n);
};
export function groundHeight(lateral, s) {
  const shore = shoreOffset(s);
  const beach = smooth((lateral - shore + 4) / 12);
  const outside = smooth((Math.abs(lateral) - ROAD - .14) / 4.9);
  const dunes = smooth((-lateral - 9) / 5.3) * smooth((lateral - shore - 4) / 6.5);
  const inland = smooth((lateral - 8) / 12) * smooth((lateral - 7) / 52);
  const ripples = .06 * Math.sin(lateral * .62 + s * .19) + .065 * Math.sin(lateral * .93 - s * .13);
  const banks = dunes * (.48 + .36 * Math.sin(s * .091 + lateral * .29) + .27 * Math.cos(s * .042 - lateral * .45));
  const farLand = inland * (1 + .75 * Math.cos(s * .019 + lateral * .044) + 1.2 * Math.sin(s * .006));
  return -.71 * (1 - beach) + outside * (.09 + ripples * beach + banks + farLand);
}

function districtIndex(chunk) {
  return ((chunk % 12) + 12) % 12;
}

export function districtAt(distance) {
  const phase = districtIndex(Math.floor(distance / CHUNK));
  if (phase <= 2 || phase >= 11) return 'Городской пляж';
  if (phase === 3 || phase === 10) return 'Пальмовая аллея';
  if (phase >= 6 && phase <= 8) return 'Дикий берег';
  return 'Прибрежные дюны';
}

const noiseGLSL = `
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
    mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
}
`;

export function makeSky() {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      sun: { value: sunset },
      zenith: { value: color('#536881') },
      haze: { value: color('#d48882') },
      horizon: { value: color('#e8aa88') },
      cloudShadow: { value: color('#817184') },
      cloudLight: { value: color('#fac6a3') },
      sunlight: { value: color('#ffd698') },
      sunCore: { value: color('#fff3cc') },
    },
    vertexShader: `
      varying vec3 direction;
      void main(){ direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 sun, zenith, haze, horizon, cloudShadow, cloudLight, sunlight, sunCore;
      ${noiseGLSL}
      void main(){
        vec3 ray=normalize(direction);
        float h=max(ray.y,0.);
        vec3 sky=mix(horizon,haze,smoothstep(-.02,.29,h));
        sky=mix(sky,zenith,smoothstep(.035,.85,pow(h,.73)));
        float angle=max(0.,1.-dot(ray,sun));
        sky=mix(sky,sunlight,.68*exp(-10.*angle));
        float cloudPlane=max(ray.y+.23,.13);
        vec2 cloud=vec2(ray.x,-ray.z)/cloudPlane;
        float large=noise2(cloud*vec2(2.2,7.2)+vec2(.9,3.2));
        float fine=noise2(cloud*vec2(6.7,23.1)+vec2(2.,8.));
        float lace=large*.72+fine*.28;
        float layer=smoothstep(.012,.075,h)*(1.-smoothstep(.35,.62,h));
        float streaks=smoothstep(.43,.70,lace)*layer;
        float upper=noise2(cloud*vec2(1.4,9.0)+vec2(6.5,2.1));
        float wisps=smoothstep(.54,.74,upper)*smoothstep(.11,.25,h);
        vec3 clouds=mix(cloudShadow,cloudLight,clamp(.26+.53*exp(-11.*angle)+(fine-.5)*.65,0.,1.));
        sky=mix(sky,clouds,streaks*.69);
        sky=mix(sky,cloudLight,wisps*.20);
        float halo=exp(-102.*angle);
        sky=mix(sky,sunlight,halo*.68);
        float disk=1.-smoothstep(.000125,.00021,angle);
        sky=mix(sky,sunCore,disk);
        sky+=(hash21(gl_FragCoord.xy)-.5)*.004;
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new T.Mesh(new T.SphereGeometry(1450, 32, 16), material);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}

export function makeWater(travel, clock) {
  const material = new T.ShaderMaterial({
    toneMapped: false,
    uniforms: {
      travel, clock,
      sun: { value: sunset },
      deep: { value: color('#356b76') },
      shallows: { value: color('#66877a') },
      farWater: { value: color('#9c8c99') },
      beachGlow: { value: color('#7d6b60') },
      foam: { value: color('#e2d2be') },
      gold: { value: color('#ffcb8a') },
    },
    vertexShader: `
      varying vec3 pos;
      void main(){ vec4 world=modelMatrix*vec4(position,1.); pos=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world; }
    `,
    fragmentShader: `
      uniform float travel, clock;
      uniform vec3 sun, deep, shallows, farWater, beachGlow, foam, gold;
      varying vec3 pos;
      ${noiseGLSL}
      void main(){
        float s=travel-pos.z;
        float center=4.8*sin(s*.0033)+1.42*sin(s*.0107);
        float coast=center-24.5+2.65*sin(s*.028)+2.*sin(s*.011);
        float waterline=pos.x-coast;
        float swash=.53*sin(clock*.55+s*.09)+.47*noise2(vec2(s*.26,clock*.19));
        if(waterline>1.48+swash)discard;

        vec3 ray=normalize(pos-cameraPosition);
        float d=length(pos.xz-cameraPosition.xz);
        float f=1.-exp(-d*.008);
        vec3 base=mix(deep,farWater,f*.91);
        float nearShore=smoothstep(-15.,1.8,waterline);
        base=mix(base,shallows,nearShore*.83);
        base=mix(base,beachGlow,smoothstep(-1.6,1.45,waterline)*.67);

        vec2 p=vec2(pos.x,s);
        float warp=noise2(p*vec2(.35,.15)+vec2(clock*.3,0.));
        float ripple=sin(p.x*.74+p.y*.22+clock*2.4+warp*4.4)*.53
                    +sin(p.x*1.62-p.y*.46-clock*1.8+warp*3.6)*.28;
        float bright=sin(p.x*3.73+p.y*.72+clock*2.6+warp*6.2+sin(p.y*.2)*1.5)*.5+.5;
        float sampling=max(length(dFdx(p)),length(dFdy(p)));
        float fade=(1.-smoothstep(48.,185.,d))*(1.-smoothstep(.23,1.1,sampling));
        base*=1.+ripple*.16*fade;
        base=mix(base,farWater,bright*.14*fade);

        float align=dot(normalize(ray.xz),normalize(sun.xz));
        float shimmer=exp(-max(0.,1.-align)*(70.+140.*f));
        float sparkle=mix(.22,pow(max(0.,bright*.58+warp*.28+ripple*.22),2.0),fade);
        base=mix(base,gold,clamp(shimmer*(.13+sparkle*1.45)*(.76+.24*f),0.,.82));

        float phase=waterline+swash*.69;
        float breakers=sin(phase*1.22-clock*1.24+s*.035+warp*1.25);
        float outer=smoothstep(.77,1.,breakers)*smoothstep(-12.,.35,phase)*(1.-smoothstep(-.4,1.4,phase));
        float edge=1.-smoothstep(.03,.38,abs(waterline-(1.28+swash)));
        float froth=noise2(p*vec2(1.3,1.8)+vec2(clock*.52,0.));
        base=mix(base,foam,clamp((outer*.82+edge*.96)*(.58+.42*froth)*(1.-smoothstep(90.,310.,d)),0.,.9));
        base=mix(base,mix(farWater,gold,shimmer*.18),.6*smoothstep(240.,1660.,d));
        base+=(hash21(gl_FragCoord.xy)-.5)*.003;
        gl_FragColor=vec4(base,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const geometry = new T.PlaneGeometry(2650, 2750);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(-1219, WATER_LEVEL, -1220);
  const water = new T.Mesh(geometry, material);
  water.frustumCulled = false;
  return water;
}

function beachMaterial(travel) {
  return new T.ShaderMaterial({
    toneMapped: false,
    uniforms: {
      travel,
      dry: { value: color('#c59c73') },
      dune: { value: color('#9e7f61') },
      wet: { value: color('#877169') },
      scrub: { value: color('#857557') },
      fogColor: { value: fogColor },
    },
    vertexShader: `
      varying vec3 pos; varying float lateral;
      void main(){ vec4 world=modelMatrix*vec4(position,1.); pos=world.xyz; lateral=uv.x;
        gl_Position=projectionMatrix*viewMatrix*world; }
    `,
    fragmentShader: `
      uniform float travel;
      uniform vec3 dry, dune, wet, scrub, fogColor;
      varying vec3 pos; varying float lateral;
      ${noiseGLSL}
      void main(){
        float s=travel-pos.z;
        float shore=-24.5+2.65*sin(s*.028)+2.*sin(s*.011);
        vec2 p=vec2(pos.x,s);
        float mottling=noise2(p*.17)*.65+noise2(p*.51)*.35;
        float grit=noise2(p*vec2(11.,15.));
        float sandPattern=sin(p.x*4.2+s*1.8+mottling*5.);
        float detail=1.-smoothstep(.06,.23,max(length(dFdx(p)),length(dFdy(p))));
        float bank=smoothstep(.07,.65,pos.y);
        vec3 c=mix(wet,dry,smoothstep(.3,4.2,lateral-shore));
        c=mix(c,dune,bank*.48);
        c=mix(c,scrub,smoothstep(7.,36.,lateral)*(.41+mottling*.51));
        c*=.96+.16*(mottling-.5)+detail*((grit-.5)*.115+sandPattern*.045);
        float d=distance(cameraPosition,pos);
        c=mix(c,fogColor,1.-exp(-d*d*.000071));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `,
  });
}

function asphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const rnd = randomFor(911);
  const textureData = context.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const index = (y * 128 + x) * 4;
      const pebble = rnd();
      const grain = pebble * 15 + (pebble > .984 ? 25 * rnd() : 0);
      const mottled = 2 * Math.sin(x * Math.PI / 32) + 2.7 * Math.sin(y * Math.PI / 64);
      textureData.data[index] = 78 + grain + mottled;
      textureData.data[index + 1] = 70 + grain + mottled;
      textureData.data[index + 2] = 66 + grain + mottled;
      textureData.data[index + 3] = 255;
    }
  }
  context.putImageData(textureData, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function strips(ribbons, start, length, maxStep, surface, uvFor) {
  const vertices = [], indices = [], uv = [];
  for (const ribbon of ribbons) {
    const steps = Math.max(1, Math.ceil(length / maxStep));
    const base = vertices.length / 3;
    for (let row = 0; row <= steps; row++) {
      const ds = row * length / steps;
      const s = start + ds;
      const center = roadCenter(s);
      for (const x of ribbon) {
        vertices.push(center + x, surface(x, s), -ds);
        uv.push(...uvFor(x, s));
      }
    }
    const cols = ribbon.length;
    for (let row = 0; row < steps; row++) {
      for (let i = 0; i < cols - 1; i++) {
        const a = base + row * cols + i, b = a + 1, c = a + cols, d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function gather(geometries) {
  const vertices = [], normals = [];
  for (const shape of geometries) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    vertices.push(...g.getAttribute('position').array);
    normals.push(...g.getAttribute('normal').array);
    if (g !== shape) g.dispose();
    shape.dispose();
  }
  const result = new T.BufferGeometry();
  result.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  result.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  return result;
}

function makeTrunk() {
  const parts = [];
  const p = (t) => new T.Vector3(Math.pow(t, 1.7) * .62, t, Math.sin(t * 1.7) * -.38);
  for (let i = 0; i < 9; i++) {
    const a = p(i / 9), b = p((i + 1) / 9);
    const radii = (step) => .145 - .071 * (step / 9) + (step < 2 ? .05 : 0);
    const segment = new T.CylinderGeometry(radii(i + 1), radii(i), a.distanceTo(b) + .004, 7, 1, true);
    segment.applyQuaternion(new T.Quaternion().setFromUnitVectors(T.Object3D.DEFAULT_UP, b.clone().sub(a).normalize()));
    const m = a.add(b).multiplyScalar(.5);
    parts.push(segment.translate(m.x, m.y, m.z));
  }
  return gather(parts);
}

function frondGeometry() {
  const positions = [];
  const v = (x, y, z) => [x, y, z];
  const triangle = (a, b, c) => positions.push(...a, ...b, ...c);
  const y = (x) => .68 * Math.sin(x * 2.2) - .78 * x ** 2;
  for (let i = 0; i < 13; i++) {
    const t = i / 13, n = (i + 1) / 13;
    const width = .026 * (1 - t) + .004;
    triangle(v(t,y(t),-width),v(t,y(t),width),v(n,y(n),0));
    for (const side of [-1, 1]) {
      const spread = Math.sin(Math.PI * (.12 + t * .87)) * .23 + .012;
      const tips = Math.min(1.04, t + .19 - t * .10);
      const base = v(t,y(t),width * side);
      const root = v(n,y(n),width * side);
      const mid = v(t + .052,y(t) + .008,spread * .54 * side);
      const tip = v(tips,y(t) - spread * .65,spread * side);
      triangle(base, mid, tip);
      triangle(mid, root, tip);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function grassGeometry() {
  const positions = [];
  const rnd = randomFor(234);
  for (let i = 0; i < 12; i++) {
    const phase = i * 2.39996;
    const radius = .3 + rnd() * .75;
    const dx = Math.cos(phase), dz = Math.sin(phase);
    const height = .42 + rnd() * .64;
    const x = dx * radius, z = dz * radius;
    positions.push(-dz*.04,0,dx*.04, dz*.04,0,-dx*.04, x*.58,height*.68,z*.58);
    positions.push(x*.58-dz*.034,height*.66,z*.58+dx*.034, x*.58+dz*.034,height*.66,z*.58-dx*.034, x,height,z);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function makeWorld(scene, travel) {
  const meshes = new Map();
  const roadside = new T.MeshStandardMaterial({ vertexColors: false, roughness: .91 });
  const glass = new T.MeshStandardMaterial({ roughness: .42, metalness: .09, emissive: color('#5d3231'), emissiveIntensity: .31 });
  const glazing = new T.MeshLambertMaterial({ emissive: color('#312b3b'), emissiveIntensity: .19 });
  const plant = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .96 });
  const dark = new T.MeshStandardMaterial({ roughness: .94 });
  const variants = {
    concrete: [new T.BoxGeometry(), roadside, true],
    glass: [new T.BoxGeometry(), glass, false],
    panes: [new T.BoxGeometry(), glazing, false],
    trunk: [makeTrunk(), dark, true],
    frond: [frondGeometry(), plant, false],
    grass: [grassGeometry(), plant, false],
    rock: [new T.IcosahedronGeometry(1, 1), roadside, false],
  };
  const beach = beachMaterial(travel);
  const asphalt = new T.MeshStandardMaterial({ map: asphaltTexture(), roughness: .95 });
  const whitePaint = new T.MeshStandardMaterial({ color: '#d4c5ab', roughness: .98 });
  const yellowPaint = new T.MeshStandardMaterial({ color: '#cca663', roughness: .98 });

  function fillChunk(index) {
    const start = index * CHUNK;
    const rnd = randomFor(7477 + index * 6221);
    const phase = districtIndex(index);
    const city = phase <= 2 || phase === 11;
    const transition = phase === 3 || phase === 10;
    const greenery = phase === 4 || phase === 5 || phase === 9;
    const group = new T.Group();
    const ground = new T.Mesh(strips(
      [[-58,-38,-32,-28,-26,-24,-22,-20,-18,-15,-12,-9,-7,-5,-4,0,4,5,7,9,12,16,23,31,43,65,95,180,270]],
      start, CHUNK, 2.5, groundHeight, (x, s) => [x, s - start],
    ), beach);
    group.add(ground);
    const surface = (x, s) => groundHeight(x, s) + .013;
    const road = new T.Mesh(strips([[-ROAD,-1.9,0,1.9,ROAD]],start,CHUNK,3.5,surface,(x,s)=>[x * .66,s * .66]),asphalt);
    road.receiveShadow = true;
    group.add(road);
    const paintHeight = (x, s) => surface(x, s) + .008;
    const noUV = () => [0, 0];
    const edges = new T.Mesh(strips([[-3.55,-3.47],[3.47,3.55]],start,CHUNK,3.5,paintHeight,noUV),whitePaint);
    edges.receiveShadow = true;
    group.add(edges);
    const stripes = [];
    for (let offset = 0; offset < CHUNK; offset += 12) {
      stripes.push(strips([[-.052,.052]],start + offset + 2,4,4,paintHeight,noUV).translate(0,0,-offset-2));
    }
    const dashed = new T.Mesh(gather(stripes), yellowPaint);
    dashed.receiveShadow = true;
    group.add(dashed);

    const batches = {};
    const add = (key, x, y, z, sx, sy, sz, hue, yaw = 0, tilt = 0, curl = 0) => {
      (batches[key] ??= []).push([x,y,z,sx,sy,sz,hue,yaw,tilt,curl]);
    };
    function palm(x, s, height) {
      const z = start - s;
      const y = groundHeight(x - roadCenter(s), s);
      const yaw = rnd() * 6.283;
      const width = .67 + height * .065;
      add('trunk',x,y,z,width,height,width,'#806448',yaw);
      const px = x + width * (.62 * Math.cos(yaw) - .38 * Math.sin(yaw));
      const pz = z + width * (-.62 * Math.sin(yaw) - .38 * Math.cos(yaw));
      const hues = ['#52603c','#5d6740','#747247','#777f4d','#4b5a42'];
      for (let i = 0; i < 9; i++) {
        const f = 1.75 + height * .17 + rnd() * .76;
        add('frond',px,y+height,pz,f,f*.54,f,hues[i%hues.length],yaw+i*2.40,.04,(i-4)*.097);
      }
      add('rock',px,y+height-.04,pz,.24,.27,.27,'#81714b');
    }

    function hotel(lateral, s, width, depth, floors, poolside) {
      const x = roadCenter(s) + lateral, z = start - s;
      const y = groundHeight(lateral,s) - .33;
      const level = 2.63;
      const height = floors * level;
      const paint = poolside ? '#dfc6a6' : '#d3ad91';
      const rail = poolside ? '#52676b' : '#716b6e';
      const panes = ['#443e43','#62616b','#4d666e','#9d7959','#7b6a66','#52515a'];
      add('concrete',x,y+height*.5,z,width,height,depth,paint);
      add('concrete',x-width*.5-.4,y+.43,z,1.4,.87,depth+1.8,'#b0a494');
      add('concrete',x,y+height+.3,z,width+1.2,.58,depth+1.1,'#e6c9ad');
      add('concrete',x+width*.16,y+height+1.0,z,width*.31,1.2,depth*.42,paint);
      add('concrete',x-width*.52,y+height*.49,z-depth*.47,.43,height*.98,.85,'#e4c5aa');
      add('concrete',x-width*.51,y+height*.49,z+depth*.46,.4,height*.98,.79,'#ead0b3');
      for (let f = 0; f < floors; f++) {
        const deck = y + f * level + .31;
        add('concrete',x-.81,deck,z,width+1.9,.19,depth+.9,'#ead5bc');
        add('glass',x-width*.5-1.61,deck+.5,z,.048,.7,depth*.95,rail);
        add('concrete',x-width*.5-1.62,deck+.86,z,.064,.05,depth*.95,'#a4a093');
        const count = 5;
        for (let col = 0; col < count; col++) {
          const wz = z + (col - (count - 1) / 2) * depth / count;
          const tint = panes[Math.floor(rnd()*panes.length)];
          add('panes',x-width*.5-.03,deck+1.06,wz,.09,1.85,depth/count*.73,tint);
          add('concrete',x-width*.5-.10,deck+1.06,wz,.09,1.88,.085,'#bcaa94');
          if (col > 0) add('concrete',x-width*.5-1.61,deck+.49,wz-depth/count*.49,.09,.75,.07,'#d8bfa7');
        }
        for (let col = -1; col <= 1; col++) {
          const wx = x + col * width * .27;
          add('panes',wx,deck+1.17,z+depth*.5+.023,width*.158,1.37,.055,panes[Math.floor(rnd()*panes.length)]);
        }
      }
      add('concrete',x-width*.5-2.1,y+2.42,z-depth*.24,2.5,.27,depth*.43,'#b09172');
    }

    for (let i = 0; i < (city ? 10 : transition || greenery ? 11 : 5); i++) {
      const s = start + 4 + i * 7.2 + rnd() * 5;
      const x = roadCenter(s) - 14.1 - rnd() * (city ? 5.5 : 7.0);
      palm(x,s,5.1 + rnd() * 5.8);
    }
    for (let i = 0; i < (city || transition ? 6 : 4); i++) {
      const s = start + 4 + i * 12 + rnd() * 6;
      palm(roadCenter(s)+10.0+rnd()*6,s,4.4+rnd()*4.4);
    }
    if (city || transition) {
      hotel(16 + rnd()*4,start+20+rnd()*5,10+rnd()*4,15+rnd()*6,city ? 5+Math.floor(rnd()*4) : 3, true);
      if (city) {
        hotel(20+rnd()*5,start+55+rnd()*7,11+rnd()*6,17+rnd()*6,5+Math.floor(rnd()*5), false);
        hotel(43+rnd()*8,start+48+rnd()*12,13+rnd()*5,19+rnd()*8,6+Math.floor(rnd()*6), true);
      }
      for (let i = 0; i < 8; i++) {
        const s = start + 7 + i * 9.5;
        const x = roadCenter(s) + 9.45;
        const y = groundHeight(9.45,s);
        add('concrete',x,y+.30,start-s,.57,.6,4.9,'#cba88c');
        add('concrete',x,y+.61,start-s,.67,.089,5.0,'#e3c8aa');
      }
    }

    const plants = ['#8c8053','#746c45','#696a43','#9d895a','#657449'];
    for (let i = 0; i < (city ? 75 : 113); i++) {
      const s = start + rnd() * CHUNK;
      const side = rnd() < (city ? .73 : .55);
      const x = (side ? -1 : 1) * (4.6 + (side ? 16 : 24) * rnd() ** 1.5);
      const scale = .29 + rnd() * .59;
      add('grass',roadCenter(s)+x,groundHeight(x,s),start-s,scale,scale*(.45+rnd()*.62),scale,plants[i%plants.length],rnd()*6.28);
    }
    for (let i = 0; i < 20; i++) {
      const s = start + rnd()*CHUNK;
      const x = (rnd()<.67?-1:1)*(8+rnd()*22);
      const radius = .15+rnd()**2*.84;
      add('rock',roadCenter(s)+x,groundHeight(x,s)+radius*.19,start-s,radius,radius*.57,radius*.8,
        i%2?'#a88c76':'#9a806c',rnd()*6.28);
    }
    for (let i = 0; i < 2; i++) {
      const s = start + 13 + i * 42;
      const x = city ? -4.60 : 4.64;
      add('concrete',roadCenter(s)+x,groundHeight(x,s)+.38,start-s,.132,.76,.136,'#b5a491');
      add('glass',roadCenter(s)+x,groundHeight(x,s)+.69,start-s+.073,.097,.097,.028,'#ffc284');
    }

    const dummy = new T.Object3D();
    for (const [key, instances] of Object.entries(batches)) {
      const [geometry, material, shadows] = variants[key];
      const batch = new T.InstancedMesh(geometry, material, instances.length);
      for (let i = 0; i < instances.length; i++) {
        const [x,y,z,sx,sy,sz,hue,yaw,tilt,curl] = instances[i];
        dummy.position.set(x,y,z);
        dummy.rotation.set(tilt,yaw,curl,'YXZ');
        dummy.scale.set(sx,sy,sz);
        dummy.updateMatrix();
        batch.setMatrixAt(i,dummy.matrix);
        batch.setColorAt(i,color(hue));
      }
      batch.castShadow = shadows;
      batch.receiveShadow = key === 'concrete';
      batch.computeBoundingSphere();
      group.add(batch);
    }

    scene.add(group);
    meshes.set(index, group);
  }

  let lastChunk = Infinity;
  return {
    update(distance) {
      const current = Math.floor(distance / CHUNK);
      if (current !== lastChunk) {
        for (const [index, group] of meshes) {
          if (index >= current - 2 && index <= current + 6) continue;
          for (const mesh of group.children) {
            if (mesh.isInstancedMesh) mesh.dispose();
            else mesh.geometry.dispose();
          }
          group.removeFromParent();
          meshes.delete(index);
        }
        for (let i = current - 2; i <= current + 6; i++) if (!meshes.has(i)) fillChunk(i);
        lastChunk = current;
      }
      for (const [index, group] of meshes) group.position.z = distance - index * CHUNK;
    },
  };
}
