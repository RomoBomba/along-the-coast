import {addSaltworks,paintSaltbanks} from './salt-scene.js';
import {Sluice} from './salt-layout.js';
import {addKartCircuit,makeKartSigns} from './kart-scene.js';
import {makePitTools} from './kart-tools.js';
import {ResidentContacts} from './resident-contact.js';
import {makeCityCulling} from './city-culling.js';
import {yardMaterials, addBoatyard, yardViewRange} from './boatyard.js';
import {makeDriverView} from './drivers.js';
import {makeResidents,promenadeResidents} from './residents.js';
import {makeTown} from './town/district.js';
import {backEdge,nearZ,farZ,streetMouth,townFirstChunk,motelSpaces,motelCarX} from './town/layout.js';
import {townOrigin,boatyardStart} from './coastline.js';
import {parkCar,carSize} from './parking.js';
import { makeTrafficView } from './traffic-view.js';
import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {addBuildingFootprints} from './town/building-footprints.js';
import { walkerHits, walkerSupport, walkingTop, bikeContact, landingHeight, boxObstacle, roadsidePost, ridingMargin } from './collision.js';
import {fitContact,placeContact,transformContact} from './fitted-contact.js';
import {cameraShell,cameraSolids} from './follow-camera.js';
import {makeSignView} from './road-sign.js';
import {makePostField} from './post-impact.js';

import goldSkyURL from './assets/gold-sky.jpg';
import arcadeSkyURL from './assets/arcade-sky.jpg';
import { coastalSkyGLSL } from './coastal-sky.js';
import ripplesURL from './assets/water-ripples.png';
import asphaltURL from './assets/asphalt.jpg';
import { makePromenadeArt } from './promenade-art.js';
import { hasSportsCourt, hasBuildingSite, radioPosterMaterial, streetBlock, streetViewRange } from './city-street.js';
import { furnishBeach, promenadeChunk, watercraftAppears } from './promenade.js';
import { canSitAt, isAtWalkStop, withinArea } from './shore-walk.js';
import { stopMaterials,stopViewRanges } from './route-stops.js';
import { addDetourScenery, addRoadCutting, detourSigns, nearDetour } from './detour-scenery.js';
import { detourHalfWidth, detourSection } from './detour-layout.js';
import { makeFarmHerd } from './livestock.js';
import { addFarm, barnApproach, farmViewRange, tintFarmGround } from './farm.js';
import { addMarket, marketSignMaterial, marketFloorMaterial } from './market.js';
import { addRadioStation, stationMaterials } from './radio-station.js';
import { addHotelParking } from './parking.js';
import sandColorURL from './assets/sand-color.jpg';
import sandNormalURL from './assets/sand-normal.jpg';
import { CHUNK, ROAD, WATER_LEVEL, randomFor, roadCenter, shoreOffset, groundHeight, roadHeight, districtIndex, landmarkAt, roadGLSL, shoreGLSL,
  LAGOON_PERIOD, LAGOON_CENTER, LAGOON_SHELF_END, selectRoute, saltSiteAt, boardwalkDistance, kartDistance, marketDistance, radioStationDistance, farmDistance, detourForChunk } from './coastline.js';
import { SALT_STRIP, sandStripFor, ROAD_STRIP, WALKWAY_STRIP, walkwaySpan, inlandEdgeSpans, surfaceHeightAt, crashGroundHeightAt } from './road-surface.js';
import { makeSurfaceProbe, planterGeometry, rideableSurface } from './rideable-props.js';
import { addLandmark, landmarkMeshes } from './landmarks.js';
import { makeTrunk, palmObstacle, trunkX, trunkZ, barkTexture, frondGeometry, grassGeometry } from './vegetation.js';

const color = (hex) => new T.Color(hex);
export const sunset = new T.Vector3(-.428, .108, -.897).normalize();
export const fogColor = color('#d39987');

const noiseGLSL = `
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise2(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
    mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x),f.y);
}
`;

const skyUvGLSL=`
  vec2 skyUv(vec3 r) {
    return vec2(atan(r.x,-r.z)/6.28318530718+.5,(asin(clamp(r.y,-1.,1.))+.08)/1.65079632679);
  }
`;

export function makeSky() {
  const loader = new T.TextureLoader();
  const maps = [goldSkyURL, arcadeSkyURL].map(src => {
    const texture = loader.load(src);
    texture.wrapS = T.RepeatWrapping;
    // A tilted ripple can reflect several panorama texels into a single pixel.
    texture.minFilter = T.LinearMipmapLinearFilter;
    return texture;
  });
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: { dome:{value:maps[0]},cloudDrift:{value:0},pinkSky:{value:0} },
    vertexShader: `
      varying vec2 domeUv;
      void main() {
        domeUv=vec2(.25-uv.x,(3.14159265*(uv.y-.5)+.08)/1.65079633);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 domeUv;
      ${coastalSkyGLSL}
      void main() {
        gl_FragColor=vec4(sampleCoastalSky(domeUv),1.);
      }
    `,
  });
  const sky = new T.Mesh(new T.SphereGeometry(1450,32,16),material);
  sky.frustumCulled = false;
  sky.renderOrder = 9;
  sky.userData.maps = maps;
  return sky;
}

// The mirrors share the active sunset panorama, with no second scene render.
export function makeMirrorGlass(sky) {
  return new T.ShaderMaterial({
    uniforms:sky.material.uniforms,toneMapped:false,side:T.BackSide,
    vertexShader:`
      varying vec3 eyeRay,glassNormal;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        glassNormal=normalMatrix*normal;
        // Both imported lenses sit just inside the rider-facing chrome shell.
        p.xyz-=normalize(glassNormal)*.0035;
        eyeRay=p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      #include <common>
      varying vec3 eyeRay,glassNormal;
      ${skyUvGLSL}
      ${coastalSkyGLSL}
      void main(){
        vec3 eye=normalize(eyeRay),n=normalize(glassNormal);
        vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
        n=normalize(faceforward(n,eye,n)+.15*up);
        vec3 r=inverseTransformDirection(reflect(eye,n),viewMatrix);
        vec3 colour=sampleCoastalSky(skyUv(r));
        float sky=smoothstep(-.15,.04,r.y);
        gl_FragColor=vec4(colour*mix(.46,.88,sky)*vec3(.91,.97,1.)+.035,1.);
      }`,
  });
}

// Both shaders follow the active route, including when a new ride starts in the same scene.
const yardStartUniform={get value(){return boatyardStart;}};

export function makeWater(travel, clock, sky) {
  // RG stores the slopes of a tileable wave field. B stores broken foam ridges.
  // Mipmaps average the small waves before they reach subpixel size.
  const ripples=new T.TextureLoader().load(ripplesURL);
  ripples.wrapS=ripples.wrapT=T.RepeatWrapping;
  const material = new T.ShaderMaterial({
    toneMapped: false, transparent: true,
    uniforms: {
      travel, clock, yardStart:yardStartUniform, ripples:{value:ripples}, ...sky.material.uniforms,
      sun: { value: sunset },
      deep: { value: color('#356b76') },
      shallows: { value: color('#66877a') },
      farWater: { value: color('#9c8c99') },
      beachGlow: { value: color('#7d6b60') },
      foam: { value: color('#e2d2be') },
      gold: { value: color('#ffcf8c') },
    },
    vertexShader: `
      varying vec3 pos;
      void main(){ vec4 world=modelMatrix*vec4(position,1.); pos=world.xyz;
        gl_Position=projectionMatrix*viewMatrix*world; }
    `,
    fragmentShader: `
      uniform float travel, clock, yardStart;
      uniform sampler2D ripples;
      uniform vec3 sun, deep, shallows, farWater, beachGlow, foam, gold;
      varying vec3 pos;
      ${skyUvGLSL}
      ${coastalSkyGLSL}
      void main(){
        float s=travel-pos.z;
        float center=${roadGLSL("s")};
        float coast=center+(${shoreGLSL("s")});
        float waterline=pos.x-coast;
        float t=mod(s,${LAGOON_PERIOD.toFixed(1)})-${LAGOON_CENTER.toFixed(1)};
        float x=pos.x-center;
        float lagoon=0.;
        float shelf=0.;
        if(abs(t)<${CHUNK.toFixed(1)}){
          float bank=min(max(abs(t)-22.,x-25.),(length(vec2((x-32.)/35.,t/59.))-1.)*34.);
          shelf=smoothstep(-9.,0.,waterline)*(1.-smoothstep(${LAGOON_SHELF_END.toFixed(1)},${(LAGOON_SHELF_END+12).toFixed(1)},x))*(1.-smoothstep(0.,4.,bank));
          waterline=min(waterline,bank-3.);
          lagoon=smoothstep(-16.,6.,x);
        }
        float swash=.60*sin(clock*.66+s*.085)+.21*sin(s*.39-clock*.43);
        float edge=1.36+swash;
        if(waterline>edge)discard;

        // Across the horizon, neighbouring shader invocations can extrapolate
        // past infinity. Undo perspective division before filtering reflections.
        vec3 ray=normalize((pos-cameraPosition)*gl_FragCoord.w);
        float d=length(pos.xz-cameraPosition.xz);
        vec2 p=vec2(pos.x,s);
        mat2 crossing=mat2(.84,.54,-.54,.84);
        vec3 swell=texture2D(ripples,p/26.+clock*vec2(-.023,.004)).rgb;
        vec3 chop=texture2D(ripples,crossing*p/8.7+clock*vec2(-.034,-.014)).rgb;
        float phase=waterline*.92-clock*1.08+.76*sin(s*.19-clock*.12)+.43*sin(s*.57)+.82*(swell.r-.5);
        vec2 slope=(swell.rg-.5)*.49+transpose(crossing)*(chop.rg-.5)*.25;
        slope.x+=.048*cos(phase)*(1.-smoothstep(35.,110.,d));
        slope*=mix(1.,.43,lagoon);
        float distant=smoothstep(65.,420.,d);
        slope*=1.-.85*distant;
        vec3 normal=normalize(vec3(-slope.x,1.,slope.y));
        vec3 reflected=reflect(ray,normal);
        vec3 skySample=sampleCoastalSky(skyUv(reflected));
        vec3 skyColor=sRGBTransferEOTF(vec4(skySample,1.)).rgb;

        float shallow=max(smoothstep(-13.,1.6,waterline),.80*shelf);
        vec3 base=mix(deep,shallows,shallow);
        base=mix(base,beachGlow,smoothstep(-1.65,edge,waterline)*.68);
        base*=1.+slope.x*.92;
        float grazing=1.-clamp(dot(-ray,normal),0.,1.);
        float fresnel=.055+.79*grazing*grazing*grazing;
        base=mix(base,skyColor,fresnel*(1.-.51*shallow));

        // Broaden the low sun across unresolved wavelets towards the horizon.
        float across=dot(ray.xz,vec2(sun.z,-sun.x));
        float downSun=smoothstep(.45,.94,dot(ray.xz,sun.xz));
        float path=exp(-across*across*90.)*downSun;
        float sunGap=(reflected.y-sun.y)*11.;
        float glint=exp(-sunGap*sunGap);
        float facets=mix(smoothstep(.28,.77,swell.r*.53+chop.r*.47),.44,distant);
        vec3 light=mix(gold,vec3(1.,.91,.74),.25);
        base=mix(base,light,path*(.065+glint*(.19+.71*facets)));

        float opacity=1.;
        if(waterline>-8. && d<260.){
          float crest=smoothstep(.56,.98,cos(phase))*smoothstep(-8.,-1.1,waterline);
          float wash=edge-waterline;
          float runout=wash+.25*(swell.r-.5)+.13*(chop.g-.5);
          float rim=(1.-smoothstep(.04,.32,abs(runout-.38)))*(.30+.70*chop.b);
          float lace=clamp(.12+.84*swell.b+.35*chop.b,0.,1.);
          float surf=crest*lace+.42*lace*(1.-smoothstep(.0,1.10,wash));
          opacity=smoothstep(0.,1.48,max(0.,runout)) + .35*rim;
          opacity=mix(min(opacity,1.),1.,smoothstep(80.,260.,d));
          base=mix(base,foam,clamp((rim+surf)*(1.-.91*lagoon)*(1.-smoothstep(80.,260.,d)),0.,.93));
        }
        base=mix(base,mix(farWater,skyColor,.87),.86*smoothstep(180.,1180.,d));
        opacity*=1.-.36*shelf*(1.-grazing*grazing)*(1.-smoothstep(50.,125.,d));
        gl_FragColor=vec4(base,opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const geometry = new T.PlaneGeometry(2650, 2750);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(-1219, WATER_LEVEL, -1220);
  const water = new T.Mesh(geometry, material);
  // Draw the shallow wash over the sand, before transparent scenery.
  water.renderOrder = -1;
  water.frustumCulled = false;
  return water;
}

function beachMaterial(travel, pavement, roadTint) {
  const loader = new T.TextureLoader();
  const texture = (url, colorSpace) => {
    const image = loader.load(url);
    image.wrapS = image.wrapT = T.RepeatWrapping;
    image.colorSpace = colorSpace;
    image.anisotropy = 8;
    return image;
  };
  const material = new T.MeshStandardMaterial({
    map: texture(sandColorURL,T.SRGBColorSpace),
    normalMap: texture(sandNormalURL,T.NoColorSpace),
    normalScale: new T.Vector2(.58,.58),
    roughness: .91,
  });
  material.customProgramCacheKey = function(){return this.defines?.COAST_TRACK ? 'coastal-track' : 'coastal-sand';};
  material.onBeforeCompile = function(shader) {
    shader.uniforms.coastLotKind={value:this.userData.lotKind??0};
    shader.uniforms.travel = travel;
    shader.uniforms.yardStart = yardStartUniform;
    if(this.defines?.PAVED_TURN){
      shader.uniforms.pavement={value:pavement};
      shader.uniforms.roadTint={value:roadTint};
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 coastPosition;
        #ifdef COAST_TRACK
          attribute vec2 trackOffset;
          varying vec2 track;
        #endif`)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        #ifdef COAST_TRACK
          track=trackOffset;
        #endif
        coastPosition = (modelMatrix * vec4(transformed, 1.)).xyz;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `
        #include <common>
        uniform float travel, yardStart;
        uniform float coastLotKind;
        float turnFlare(float lateral) {
          float x=clamp(lateral-${ROAD.toFixed(1)},0.,4.);
          return 4.-sqrt(x*(8.-x));
        }
        #ifdef PAVED_TURN
          uniform sampler2D pavement;
          uniform vec3 roadTint;
        #endif
        #ifdef COAST_TRACK
          varying vec2 track;
        #endif
        varying vec3 coastPosition;
        ${noiseGLSL}
      `)
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        float distanceAlong = travel - coastPosition.z;
        vec2 coastalPoint = vec2(coastPosition.x, distanceAlong);
        float lateral = coastPosition.x - (${roadGLSL("distanceAlong")});
        #ifdef PAVED_TURN
          // Match the main road's photograph, scale, orientation and wear at the joint.
          vec2 roadUV=vec2((lateral*.93+distanceAlong*.37)/2.1+.08*sin(distanceAlong*.072),
            (distanceAlong*.93-lateral*.37)/2.1);
          float wear=.98+.037*sin(distanceAlong*.061+lateral*.63)+.024*sin(distanceAlong*.123-lateral*.83);
          vec3 asphaltColor=texture2D(pavement,roadUV).rgb*wear*roadTint;
        #endif
        float shore = ${shoreGLSL("distanceAlong")};
        float wetSand = 1. - smoothstep(1.75,5.3,lateral-shore+(noise2(coastalPoint*.57)-.5)*.56);
        float mottling = noise2(coastalPoint*.138)*.70 + noise2(coastalPoint*.46)*.30;
        float scrub = smoothstep(.45,.70,mottling) * smoothstep(.40,3.6,coastPosition.y);
        vec3 tint = mix(vec3(1.04,.90,.73),vec3(.44,.38,.33),wetSand*.77);
        tint = mix(tint,vec3(.57,.56,.33),scrub*.37);
        diffuseColor.rgb *= tint * (.87 + .24*mottling);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.205,.245),.68*smoothstep(175.,220.,lateral));
        float localLot=mod(distanceAlong,${CHUNK.toFixed(1)});
        bool atCinema=coastLotKind==1.;
        float lotWidth=atCinema?43.:27.;
        float gravel=0.;
        if((atCinema || coastLotKind==2.) && localLot>0. && localLot<84. && lateral>2. && lateral<lotWidth+2.){
          float flare=atCinema?0.:turnFlare(lateral);
          float entrance=atCinema?3.66:2.80;
          float edge=entrance+(8.06-entrance)*smoothstep(22.,34.,localLot)*(1.-smoothstep(56.,68.,localLot));
          float lot=min(min(lateral-edge,lotWidth-lateral),min(localLot-5.+flare,79.-localLot+flare));
          float footprint=max(length(dFdx(coastalPoint)),length(dFdy(coastalPoint)));
          vec2 grains=atCinema?coastalPoint:mat2(.927,.375,-.375,.927)*vec2(lateral,localLot);
          float grit=mix(noise2(grains*14.),.5,smoothstep(.03,.15,footprint));
          if(!atCinema)grit=mix(.5,grit,.55);
          gravel=smoothstep(-.48,.65,lot+(mottling-.5)*.55);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.184,.16)*(.73+.56*grit+.17*mottling),
            gravel);
          #ifdef PAVED_TURN
            float apron=gravel*(1.-smoothstep(7.,14.,lateral));
            diffuseColor.rgb=mix(diffuseColor.rgb,asphaltColor,apron);
          #endif
        }
        #ifdef COAST_TRACK
          if(coastLotKind==4. && lateral>124.){
            // The quarry track curves away from the highway between its two entrances.
            float cut=smoothstep(2.25,13.,lateral-track.x);
            float face=smoothstep(124.,142.,lateral)*(1.-smoothstep(158.,180.,lateral))*cut;
            float layers=.5+.5*sin(coastPosition.y*4.7+.6*sin(distanceAlong*.08)+mottling*1.4);
            diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.87,.74)*(.88+.22*layers),face);
          }
          float trackWidth=coastLotKind==5.?${detourHalfWidth.highway}:coastLotKind==4.?${detourHalfWidth.quarry.toFixed(1)}:${detourHalfWidth.lighthouse};
          float shoulder=trackWidth-abs(track.x);
          if(coastLotKind==4.) shoulder=max(shoulder,2.-abs(track.y));
          float mask=smoothstep(coastLotKind==5.?-.30:-.75,.24,shoulder+(mottling-.5)*.66);
          float tire=1.-smoothstep(.12,.45,abs(abs(track.x)-.9));
          if(coastLotKind==4.)tire=max(tire,1.-smoothstep(.10,.40,abs(abs(track.y)-.8)));
          vec3 aggregate=diffuseColor.rgb;
          #ifdef PAVED_TURN
            aggregate=asphaltColor;
            // The two centre lines only coexist once both roads have room for a full lane.
            float innerEdge=lateral-track.x-trackWidth;
            float separate=smoothstep(${ROAD.toFixed(1)},${(ROAD+2).toFixed(1)},innerEdge);
            float aa=max(fwidth(track.x),.025);
            float stripe=(1.-smoothstep(.03,.03+aa,abs(track.x)))*(1.-smoothstep(3.8,4.05,mod(distanceAlong,10.)));
            float edge=1.-smoothstep(.035,.035+aa,abs(abs(track.x)-3.13));
            aggregate=mix(aggregate,vec3(.53,.39,.20),stripe*.7*separate);
            aggregate=mix(aggregate,vec3(.55,.50,.40),edge*.68*(track.x<0.?separate:0.));
          #else
            aggregate*=coastLotKind==4.?vec3(1.14,.92,.68):vec3(.78,.79,.77);
            if(coastLotKind==6.)aggregate=mix(aggregate,vec3(.28,.24,.20)*(.77+.42*mottling),.42);
            aggregate*=1.-.21*tire;
          #endif
          diffuseColor.rgb=mix(diffuseColor.rgb,aggregate,mask);
          gravel=mask;
        #endif
        #ifdef PAVED_TURN
        float market=localLot;
        if(coastLotKind==3. && market>8. && market<72. && lateral>3. && lateral<41.){
          float lot=min(min(lateral-12.,40.-lateral),min(market-18.,69.-market));
          float throat=4.8+turnFlare(lateral);
          float drive=min(min(lateral-3.,17.-lateral),throat-abs(market-18.-.65*lateral));
          gravel=smoothstep(-.22,.24,max(lot,drive));
          diffuseColor.rgb=mix(diffuseColor.rgb,asphaltColor,gravel);
        }
        #endif
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 sandBaseNormal=normal;
        #include <normal_fragment_maps>
        #ifdef PAVED_TURN
          normal=normalize(mix(normal,sandBaseNormal,gravel));
        #else
          normal=normalize(mix(normal,sandBaseNormal,.80*gravel));
        #endif
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor *= 1. - .40*wetSand;
      `);
  };
  return material;
}

function walkwayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const rnd = randomFor(6513);
  ctx.fillStyle = '#9e8c7b';
  ctx.fillRect(0,0,128,128);
  for (let y = 0; y < 128; y += 32) {
    const shift = (y / 32 % 2) * 24;
    for (let x = -64; x < 128; x += 64) {
      const shade = Math.round(167 + 16*rnd());
      ctx.fillStyle = `rgb(${shade+9} ${shade} ${shade-14})`;
      ctx.fillRect(x+shift+1,y+1,63,31);
    }
  }
  for (let i = 0; i < 2800; i++) {
    ctx.fillStyle = i%2 ? '#dac9ad42' : '#77635035';
    ctx.fillRect(rnd()*128,rnd()*128,1+rnd()*2,1);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function asphaltTexture() {
  const texture = new T.TextureLoader().load(asphaltURL);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function strips(ribbons, start, length, maxStep, surface, uvFor, lateralOffset) {
  const vertices = [], indices = [], uv = [];
  for (const ribbon of ribbons) {
    const steps = Math.max(1, Math.ceil(length / maxStep));
    const base = vertices.length / 3;
    for (let row = 0; row <= steps; row++) {
      const ds = row * length / steps;
      const s = start + ds;
      const center = roadCenter(s);
      const offset=lateralOffset ? lateralOffset(s) : 0;
      for (const column of ribbon) {
        const x=column+offset;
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

function stoneGeometry(phase) {
  const shape = new T.IcosahedronGeometry(1,2);
  shape.deleteAttribute('uv');
  shape.deleteAttribute('normal');
  const mesh = mergeVertices(shape,.00007);
  shape.dispose();
  const points = mesh.getAttribute('position');
  const pigments = [];
  const pigment = new T.Color();
  for (let i=0; i<points.count; i++) {
    const x=points.getX(i), y=points.getY(i), z=points.getZ(i);
    const fracture = Math.sin(x*7+z*4.1+phase)*.13 + Math.cos(z*6.1-y*5.5+phase*.3)*.10;
    const crest = Math.max(-.60,Math.min(.69+Math.sin(z*4-x*2+phase)*.12,y*(.86+fracture)));
    points.setXYZ(i,x*(.90+fracture)+crest*.14,crest,z*(.91+fracture)+x*.16);
    const stratum = Math.sin(crest*21 + x*2.6 + z*2.2 + phase) * .053;
    const tone = .85 + fracture*.27 + stratum + crest*.07;
    pigment.setRGB(tone,tone*.94,tone*.83,T.SRGBColorSpace);
    pigments.push(pigment.r,pigment.g,pigment.b);
  }
  mesh.setAttribute('color',new T.Float32BufferAttribute(pigments,3));
  mesh.computeVertexNormals();
  return mesh;
}

export function makeWorld(scene, travel, clock, sceneryModels,renderer,townModels,sunLight,sky) {
  const chunks = new Map();
  const kartSigns=makeKartSigns(renderer);
  const visitedSluices=new Map();
  const {promenadeModels,livestock,people,carUnits,...otherModels}=sceneryModels;
  const promenadeArt=makePromenadeArt(promenadeModels);
  const roadside = new T.MeshStandardMaterial({ vertexColors: false, roughness: .91 });
  const glass = new T.MeshStandardMaterial({ roughness: .42, metalness: .09, emissive: color('#5d3231'), emissiveIntensity: .31 });
  const plant = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: .83 });
  const bark = new T.MeshStandardMaterial({ map: barkTexture(), roughness: .96 });
  const walkway = new T.MeshStandardMaterial({ map: walkwayTexture(), roughness: .95 });
  const stone = new T.MeshStandardMaterial({ vertexColors: true, roughness: .91 });
  const surfaceProbe=makeSurfaceProbe();
  const variants = {
    ...stationMaterials(),
    concrete: [new T.BoxGeometry(), roadside, true],
    marketPartition:[new T.BoxGeometry(),roadside,false],
    marketFloor:[new T.PlaneGeometry().rotateX(-Math.PI/2),marketFloorMaterial(),false],
    marketLight:[new T.BoxGeometry(),new T.MeshBasicMaterial(),false],
    marketSign:[new T.PlaneGeometry(),marketSignMaterial(),false],
    courtFoundation:[new T.BoxGeometry(),roadside,false],
    radioPoster:[new T.PlaneGeometry(),radioPosterMaterial(),false],
    planter: [planterGeometry(),roadside,true],
    planterSoil: [new T.BoxGeometry(),roadside,false],
    glass: [new T.BoxGeometry(), glass, false],
    trunk: [makeTrunk(), bark, true],
    frond: [frondGeometry(), plant, true],
    grass: [grassGeometry(), plant, false],
    rock: [stoneGeometry(.91),stone,true],
    slab: [stoneGeometry(4.68),stone,true],
    crownBase: [new T.IcosahedronGeometry(1,1),roadside,false],
  };
  Object.assign(variants,landmarkMeshes(variants.slab,clock),detourSigns(),stopMaterials(clock),yardMaterials(),makePitTools());
  variants.ridgeLedge=[variants.slab[0],stone,false];
  const contacts=new ResidentContacts();
  const cityCulling=makeCityCulling();
  const town=makeTown(scene,renderer,townModels,promenadeArt,variants.carShadow,people.walkers,contacts,cityCulling.track);
  cityCulling.install(scene,sunLight,()=>town.visible);
  const drivers=makeDriverView(scene,people.drivers,carUnits);
  variants.farmShade=variants.boatContact;
  const meshParts=Object.fromEntries(Object.entries(variants).map(([key,part])=>[key,[part]]));
  Object.assign(meshParts,otherModels);
  meshParts.yardMooredBoat=meshParts.lagoonRowboat;
  const modelBounds=new Map();
  function boundsOf(key){
    if(!modelBounds.has(key)){
      const bounds=new T.Box3();
      for(const [geometry,,,local] of meshParts[key]){
        if(!geometry.boundingBox)geometry.computeBoundingBox();
        const part=geometry.boundingBox.clone();
        bounds.union(local ? part.applyMatrix4(local) : part);
      }
      modelBounds.set(key,bounds);
    }
    return modelBounds.get(key);
  }
  const looseProps=new Set(['shoreStoneA','shoreStoneB','farmBeds','yardBed','farmBucket','farmCan','campBag']);
  const fitted={
    yardSpeedboat:fitContact(meshParts.yardSpeedboat,.18),
    yardMooredBoat:fitContact(meshParts.yardMooredBoat,.18),
    campTent:fitContact(meshParts.campTent,.10),
  };
  const parkedShapes={};
  for(const [key,dimensions] of Object.entries(carSize)){
    const scale=new T.Matrix4().makeScale(...dimensions);
    const parts=meshParts[key].map(([geo,mat,shadow,local])=>[geo,mat,shadow,scale.clone().multiply(local)]);
    parkedShapes[key]=fitContact(parts,.22);
  }
  const buildingShells=new Set(['pitGarage','kartGate','kartMarshal','studioWall','routeTower','farmBarn','marketHall','marketPartition','yardRoof','buildingSite',
    'korean-villa-block','corner-shop-block','bakery','gasKiosk','pumpRoof']);
  const posts=makePostField(scene,makeSignView(meshParts));
  for(const key of ['korean-villa-block','corner-shop-block']){
    meshParts[key]=townModels[key].packed.children.map(part=>[part.geometry,part.material,part.castShadow,part.matrix,false]);
  }
  meshParts.yardBed=otherModels.farmBeds;
  // Attach the soft water contact to the craft so the berth clears completely when vacant.
  const contactTransform=new T.Matrix4().makeScale(.80,1,1.96).setPosition(0,.040,0);
  meshParts.watercraft=[...otherModels.watercraft,[...variants.boatContact,contactTransform,false]];
  const gardenKeys=new Set(['acacia','cypress','floweringShrub']);
  const rideableKeys = new Set(['studioFloor','planter','planterSoil','rock','slab','reef','courtFloor','keeperFloor','campRing']);
  const rugSurface=new T.PlaneGeometry(2.30,1.62).rotateX(-Math.PI/2);
  const pavement=asphaltTexture();
  const roadTint=new T.Color('#dae2e8');
  const beach = beachMaterial(travel,pavement,roadTint);
  const lotMaterials={};
  for(const [kind,code] of [['cinema',1],['station',2],['market',3],['quarry',4],['highway',5],['lighthouse',6]]){
    const material=beach.clone();
    material.userData.lotKind=code;
    if(['market','station','highway'].includes(kind))material.defines={PAVED_TURN:1};
    if(code>=4)material.defines={...material.defines,COAST_TRACK:1};
    material.onBeforeCompile=beach.onBeforeCompile;
    material.customProgramCacheKey=beach.customProgramCacheKey;
    lotMaterials[kind]=material;
  }
  const farmGround=beach.clone();
  farmGround.vertexColors=true;
  farmGround.onBeforeCompile=beach.onBeforeCompile;
  farmGround.customProgramCacheKey=beach.customProgramCacheKey;
  const asphalt = new T.MeshStandardMaterial({ map: pavement, color:roadTint, vertexColors: true, roughness: .84 });
  const whitePaint = new T.MeshStandardMaterial({ color: '#d4c5ab', roughness: .98 });
  const yellowPaint = new T.MeshStandardMaterial({ color: '#cca663', roughness: .98 });

  function fillChunk(index,rideSeed) {
    const start = index * CHUNK;
    const rnd = randomFor((7477 + index * 6221)^Math.imul(rideSeed,0x27d4eb2d));
    const phase = districtIndex(index);
    const area=landmarkAt(index);
    const hasBoatyard=area?.kind==='boatyard';
    const route=detourForChunk(index);
    const inlandRoute=route && route.kind!=='lighthouse';
    const lagoon=area?.kind==='lagoon';
    const city = phase <= 2 || phase === 11;
    const transition = !lagoon && (phase === 3 || phase === 10);
    const hasFarm=farmDistance(start)===0;
    const hasMarket=marketDistance(start)===0;
    const hasBoardwalk=boardwalkDistance(start)===0;
    const hasKart=kartDistance(start)===0;
    const hasRadio=radioStationDistance(start)===0;
    const pavedLot=hasMarket || hasRadio;
    const greenery = phase === 4 || phase === 5 || phase === 9;
    const salt=saltSiteAt(start);
    const inlandStop=salt || hasKart || inlandRoute || hasFarm || pavedLot || area?.kind==='station' || area?.kind==='cinema';
    const group = new T.Group();
    const obstacles=[], markers=[];
    const shells=[];
    const urban=townFirstChunk(index),origin=urban?townOrigin(Math.floor(index/36)):null;
    const strip=salt ? SALT_STRIP : sandStripFor(route);
    const ground = new T.Mesh(strips(
      [strip.columns],start,CHUNK,strip.maxStep,strip.height??groundHeight,
      (x,s)=>[(roadCenter(s)+x)/3.4,s/3.4],
    ), hasFarm?farmGround:(lotMaterials[route?.kind??(pavedLot?'market':area?.kind)]??beach));
    if(route){
      const position=ground.geometry.getAttribute('position'),offsets=[];
      let previousS,center,section;
      for(let i=0;i<position.count;i++){
        const s=start-position.getZ(i);
        if(s!==previousS){previousS=s;center=roadCenter(s);section=detourSection(route,s);}
        const x=position.getX(i)-center;
        offsets.push(x-section.center,x-section.bypass);
      }
      ground.geometry.setAttribute('trackOffset',new T.Float32BufferAttribute(offsets,2));
    }
    if(salt)paintSaltbanks(ground,beach,salt.x);
    if(hasFarm)tintFarmGround(ground.geometry,roadCenter(start+CHUNK/2));
    ground.receiveShadow = true;
    group.add(ground);
    const surface = (x, s) => roadHeight(x,s)+ROAD_STRIP.lift;
    const roadShape = strips([ROAD_STRIP.columns],start,CHUNK,ROAD_STRIP.maxStep,surface,
      (x,s)=>[(x*.93+s*.37)/2.1+.08*Math.sin(s*.072),(s*.93-x*.37)/2.1]);
    const positions = roadShape.getAttribute('position');
    const tones = [];
    for (let i=0; i<positions.count; i++) {
      const s=start-positions.getZ(i), lateral=positions.getX(i)-roadCenter(s);
      // Slow changes in wear are independent of the repeat of the aggregate photograph.
      const wear=.98+.037*Math.sin(s*.061+lateral*.63)+.024*Math.sin(s*.123-lateral*.83);
      tones.push(wear,wear,wear);
    }
    roadShape.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    const road = new T.Mesh(roadShape,asphalt);
    road.receiveShadow = true;
    group.add(road);
    if(urban){
      const from=Math.max(start,origin.s-farZ),to=Math.min(start+CHUNK,origin.s-nearZ);
      // Match the highway mesh edge exactly, including the interpolation between its rows.
      const step=CHUNK/Math.ceil(CHUNK/ROAD_STRIP.maxStep);
      const rows=[from];
      for(let s=start+step;s<to-.0001;s+=step)if(s>from+.0001)rows.push(s);
      rows.push(to);
      const vertices=[],uv=[],shades=[],indices=[];
      for(const [i,s] of rows.entries()){
        const a=start+Math.floor((s-start)/step)*step,f=(s-a)/step;
        const edge=ROAD+(1-f)*roadCenter(a)+f*roadCenter(a+step);
        for(const x of [edge,origin.x+backEdge]){
          const lateral=x-roadCenter(s);
          vertices.push(x,ROAD_STRIP.lift,start-s);
          uv.push((lateral*.93+s*.37)/2.1+.08*Math.sin(s*.072),(s*.93-lateral*.37)/2.1);
          const wear=.98+.037*Math.sin(s*.061+lateral*.63)+.024*Math.sin(s*.123-lateral*.83);
          shades.push(wear,wear,wear);
        }
        if(i>0){const k=(i-1)*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
      }
      const patch=new T.BufferGeometry();
      for(const [key,data,size] of [['position',vertices,3],['uv',uv,2],['color',shades,3]])
        patch.setAttribute(key,new T.Float32BufferAttribute(data,size));
      patch.setIndex(indices);patch.computeVertexNormals();
      const apron=new T.Mesh(patch,asphalt);apron.receiveShadow=true;group.add(apron);
    }
    const batches = {};
    const buildings = [];
    const streetFronts = [];
    const palms = [];
    const rideables = [], walkOnly=[], terrainTargets=[];
    const promenade=promenadeChunk(index,promenadeArt,group,buildings,obstacles,rideables);
    const clearOfBuildings = (x, s, padding) => !(urban && x>roadCenter(s)+3.8) && !nearDetour(route,x,s,padding) && buildings.every(({left,right,front,back}) =>
      x + padding < left || x - padding > right || s + padding < front || s - padding > back);
    const parked=[],seatPose=new T.Object3D();
    const add = (key, x, y, z, sx, sy, sz, hue, yaw = 0, tilt = 0, curl = 0) => {
      if(key==='radioRug'){
        // A two-triangle walking surface follows the pile without testing individual strands.
        const pose=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(sx,sy,sz)).setPosition(x,y+.024*sy,z);
        rideables.push(rideableSurface(rugSurface,pose));
      }
      if(fitted[key])obstacles.push(placeContact(fitted[key],x,start-z,y,sx,yaw));
      if(key==='campTrout'){
        const {max}=boundsOf(key);
        obstacles.push({x,distance:start-z,radius:.15*sx,bottom:y,top:y+max.y*sy,
          walkParts:[boxObstacle(x,start-z,.30*sx,.30*sz,yaw,y+max.y*sy)]});
      }
      if(looseProps.has(key)){
        const {min,max}=boundsOf(key),dx=(min.x+max.x)*sx/2,dz=(min.z+max.z)*sz/2;
        const c=Math.cos(yaw),n=Math.sin(yaw);
        walkOnly.push(boxObstacle(x+dx*c+dz*n,start-z+dx*n-dz*c,(max.x-min.x)*sx,(max.z-min.z)*sz,yaw,y+max.y*sy));
      }
      if(key in carUnits){
        seatPose.position.set(x,y,z);seatPose.rotation.set(tilt,yaw,curl,'YXZ');
        seatPose.scale.set(sx,sy,sz);seatPose.updateMatrix();
        const n=people.drivers.length,driver=((index+parked.length)%n+n)%n;
        parked.push({model:key,driver,pose:seatPose.matrix.clone()});
      }
      (batches[key] ??= []).push([x,y,z,sx,sy,sz,hue,yaw,tilt,curl]);
    };
    const solidBox = (key,x,y,z,width,height,depth,hue,yaw = 0) => {
      add(key,x,y,z,width,height,depth,hue,yaw);
      const obstacle=boxObstacle(x,start-z,width,depth,yaw,y+height/2);
      if (area?.kind==='cinema' || area?.kind==='station') obstacle.top=y+height/2;
      if (height<=.9) obstacle.kind='low-wall';
      obstacles.push(obstacle);
    };
    const sluice=salt ? (visitedSluices.get(start) ?? new Sluice(salt)) : null;
    const saltworks=sluice ? addSaltworks({group,add,buildings,obstacles,sky,clock,sluice}) : null;
    const kartPopulation=hasKart ? addKartCircuit({chunkStart:start,group,add,buildings,obstacles,pavement,aggregate:beach.map,signs:kartSigns}) : null;
    if(route?.kind==='highway')addRoadCutting(index,route,otherModels.routeCutting,group,rideables,promenade.meshes);
    if(route)addDetourScenery(index,route,add,obstacles,promenade.stops,markers);
    const market=hasMarket ? addMarket(index,add,buildings,obstacles,rideSeed,key=>boundsOf(key).max.y) : null;
    const station=hasRadio ? addRadioStation(index,add,buildings,obstacles) : null;
    if(station)promenade.stops.push(station);
    if(market)promenade.stops.push(market);
    let herd,population=hasBoardwalk?promenade.boardwalk(palm,add):kartPopulation??market?.population??station?.population;
    if(hasFarm){
      const farm=addFarm(index,add,buildings,obstacles,rideSeed);
      promenade.stops.push(farm);
      population=farm.population;
      herd=makeFarmHerd(farm.animals,livestock,variants.farmShade,start);
      group.add(herd.group);
      const {deck,banks}=barnApproach(index);
      for(const [geometry,material] of [[deck,promenadeArt.material],[banks,farmGround]]){
        const mesh=new T.Mesh(geometry,material);
        mesh.receiveShadow=true;
        group.add(mesh);
        promenade.meshes.push({mesh,s:start+CHUNK/2,range:farmViewRange.farmBarn});
        rideables.push(rideableSurface(geometry,mesh.matrix));
      }
    }
    if(hasBoatyard){
      addBoatyard({add,group,obstacles,buildings,rideables,stops:promenade.stops,beach});
    }else if(area){
      const landmark=addLandmark(index,area,add,solidBox,buildings,obstacles,rideSeed);
      if(landmark?.population)population=landmark.population;
    }
    function palm(x, s, height) {
      const maxBranch = 2.15 + height * .182;
      const crownClearance = maxBranch * 1.13 + 1.2;
      if (!clearOfBuildings(x,s,crownClearance) ||
          palms.some(([px,ps])=>Math.hypot(x-px,s-ps)<2.8)) return false;
      palms.push([x,s]);
      const z = start - s;
      const y = groundHeight(x - roadCenter(s), s);
      const yaw = rnd() * 6.283;
      const width = .68 + height * .055;
      obstacles.push(palmObstacle(x,s,y,width,height,yaw));
      const barkPalette = ['#e3cec0','#e0d3b6','#d1c4b2','#ded0b8'];
      add('trunk',x,y,z,width,height,width,barkPalette[Math.floor(rnd()*barkPalette.length)],yaw);
      const dx = trunkX(1) * width, dz = trunkZ(1) * width;
      const px = x + dx * Math.cos(yaw) + dz * Math.sin(yaw);
      const pz = z - dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const hues = ['#f1edbf','#f2ecc8','#f5e8bc','#e8efd3','#e4edc2'];
      const count = 11 + Math.floor(rnd()*2);
      for (let i = 0; i < count; i++) {
        const f = maxBranch * (.58 + .39*rnd());
        const rise = i < 4 ? .28 + .22*rnd() : -.24 - .12*rnd();
        add('frond',px,y+height-.035,pz,f,f*.77,f,hues[i%hues.length],
          yaw+i*2.39996,rnd()*.22-.12,rise);
      }
      add('crownBase',px,y+height-.076,pz,.195,.27,.19,'#7e7540');
      return true;
    }

    function frontage(key,s,scale){
      // The same finished facades continue along the older stretches of promenade.
      const size=townModels[key].size,depth=size.x*scale,width=size.z*scale;
      const x=roadCenter(s)+14.6+width/2;
      const bounds={left:x-width/2,right:x+width/2,front:s-depth/2,back:s+depth/2};
      if(buildings.some(b=>bounds.left<b.right && bounds.right>b.left &&
        bounds.front<b.back && bounds.back>b.front))return;
      const base=groundHeight(x-roadCenter(s),s);
      add(key,x,base,start-s,scale,scale,scale,'#ffffff',-Math.PI/2);
      buildings.push(bounds);streetFronts.push({s,depth});
      addBuildingFootprints(key,{x,z:-s,angle:-Math.PI/2,scale},
        (px,pz,w,d,yaw)=>obstacles.push(boxObstacle(px,-pz,w,d,yaw)));
    }

    const block=streetBlock(index,add,buildings,obstacles,markers);
    if(urban){
      if(hasSportsCourt(index))block.court(origin.s+81,origin.x+86.8);
      const hues=['#b7a07a','#50766b','#698d9e','#99584c'];
      motelSpaces.forEach((z,i)=>{
        const s=origin.s-z;
        if(s>=start&&s<start+CHUNK)parkCar(add,obstacles,start,i%2?'parkedWagon':'parkedSedan',
          origin.x+motelCarX,s,i===2?-Math.PI/2:Math.PI/2,hues[i]);
      });
    }
    if (!urban && (city || transition) && !inlandStop) {
      if(hasSportsCourt(index))block.court();
      else if(hasBuildingSite(index))block.construction();
      else frontage('korean-villa-block',start+22,.88);
      if(city)frontage('corner-shop-block',start+59,.78);
      const {start:walkStart,length:walkLength} = walkwaySpan(index);
      const height = (x,s) => groundHeight(x,s)+WALKWAY_STRIP.lift;
      const street = new T.Mesh(strips([WALKWAY_STRIP.columns],walkStart,walkLength,
        WALKWAY_STRIP.maxStep,height,(x,s)=>[(x-8.7)*.50,s*.50]).translate(0,0,start-walkStart),walkway);
      street.receiveShadow = true;
      group.add(street);

      const planters = transition ? 2 : 5;
      for (let i = 0; i < planters; i++) {
        const s = walkStart + 8.3 + i * 15.1;
        if(hasSportsCourt(index) && Math.abs(s-(start+22))<5)continue;
        const lateral = 9.7;
        const x = roadCenter(s) + lateral;
        const z = start - s;
        const length = 4.4 + rnd()*1.7;
        const yaw = -Math.atan2(roadCenter(s+2)-roadCenter(s-2),4);
        const near=s-length*.46, far=s+length*.46;
        const base=Math.min(surfaceHeightAt(x,s),
          surfaceHeightAt(roadCenter(near)+lateral,near),
          surfaceHeightAt(roadCenter(far)+lateral,far))-.045;
        const rise=.35;
        add('planter',x,base,z,1.92,rise,length,'#cdbba5',yaw);
        add('planterSoil',x,base+rise+.004,z,.94,.010,length*.71,'#73624f',yaw);
        for (let j=0; j<9; j++) {
          const spread=(rnd()-.5)*length*.65;
          const size=.42+.27*rnd();
          const across=(rnd()-.5)*.62;
          add('grass',x+across*Math.cos(yaw)+spread*Math.sin(yaw),base+rise+.009,
            z-across*Math.sin(yaw)+spread*Math.cos(yaw),size,size*.79,size,'#e4dfb9',rnd()*6.28);
        }
      }
    }

    addHotelParking(index,streetFronts,add,buildings,obstacles);
    promenade.courtyard(streetFronts);
    promenade.garden(streetFronts,add);
    if(!urban && phase===1 && !inlandStop)block.bakery();
    if(!urban && !inlandStop && !hasBoatyard)block.details();
    if(!urban && (area?.kind==='station' || area?.kind==='cinema'))block.parkingSign();
    if(city)block.kitchenGarden(streetFronts);

    const leftPalms = city ? 10 : transition || greenery ? 8 : 4;
    for (let i=0; i<leftPalms; i++) {
      const s = start + 4 + i * (CHUNK-10)/leftPalms + rnd()*6;
      const left = Math.max(shoreOffset(s)+4.9,-20.1);
      const lateral = -14.4 + rnd()*(left+14.4);
      palm(roadCenter(s)+lateral,s,5.6+rnd()*5.6);
    }
    for (let i=0; i<(city || transition ? 7 : 5); i++) {
      const s = start + 5.2 + i * 11.1 + rnd()*7;
      const height = 4.9+rnd()*4.8;
      for (let attempt=0; attempt<5; attempt++) {
        const lateral = city || transition ? 15.4+rnd()*13.7 : 12.4+rnd()*13.7;
        if (palm(roadCenter(s)+lateral,s,height)) break;
      }
    }

    const entrance=hasBoatyard || hasBoardwalk?null:promenade.beach(palms);
    if(!hasBoatyard && !hasBoardwalk && route?.kind!=='lighthouse')furnishBeach(index,entrance,promenade.stops[0]?.seat,palms,buildings,obstacles,add);
    const crossing=entrance && !(urban && streetMouth(origin.s-entrance.s)) ? block.crossing(entrance.s,batches.planter??[]) : null;
    const paintHeight=(x,s)=>surface(x,s)+.008;
    const noUV=()=>[0,0];
    const edgeParts=[strips([[-3.55,-3.47]],start,CHUNK,3.5,paintHeight,noUV)];
    if(route?.kind==='highway'){
      // A single line follows the outer shoulder through both forks.
      const shoulder=s=>Math.max(3.51,detourSection(route,s).center+detourHalfWidth.highway-.29);
      const lineHeight=(x,s)=>surfaceHeightAt(roadCenter(s)+x,s)+.011;
      edgeParts.push(strips([[-.04,.04]],start,CHUNK,.65,lineHeight,noUV,shoulder));
    }
    for(const [from,to] of inlandEdgeSpans(index)){
      edgeParts.push(strips([[3.47,3.55]],from,to-from,3.5,paintHeight,noUV).translate(0,0,start-from));
    }
    if(crossing!==null){
      const bars=Array.from({length:8},(_,i)=>[-3.18+i*.85,-2.77+i*.85]);
      const zebra=strips(bars,crossing-1.45,2.90,1.5,paintHeight,noUV).translate(0,0,start-crossing+1.45);
      edgeParts.push(zebra);
    }
    const edgePaint=new T.Mesh(gather(edgeParts),whitePaint);
    edgePaint.receiveShadow=true;
    group.add(edgePaint);
    const stripes=[];
    for(let offset=2;offset<CHUNK;offset+=12){
      const near=start+offset;
      if(crossing!==null && near<crossing+1.7 && near+4>crossing-1.7)continue;
      stripes.push(strips([[-.052,.052]],near,4,3.5,paintHeight,noUV).translate(0,0,-offset));
    }
    const dashed=new T.Mesh(gather(stripes),yellowPaint);
    dashed.receiveShadow=true;
    group.add(dashed);

    const plants = ['#e5dfb0','#dfdbb1','#ced6b1','#f0dfa9','#d0dabc'];
    const anchorCount = city ? 14 : 23;
    for (let i=0; i<anchorCount; i++) {
      const anchorS = start+3+rnd()*(CHUNK-6);
      const coastal = rnd() < (city ? .82 : .42);
      const anchorX = coastal
        ? Math.max(shoreOffset(anchorS)+5.4, -7.5-rnd()*14)
        : 10+rnd()*(city ? 16 : 53);
      const spread = 1.5 + 3.2*rnd();
      for (let j=0; j<7; j++) {
        const s = anchorS + (rnd()-.5)*spread*1.35;
        const lateral = anchorX + (rnd()-.5)*spread;
        const x = roadCenter(s)+lateral;
        if (s<start || s>start+CHUNK || lateral<shoreOffset(s)+4.45 ||
            (lateral>0 && (city || transition) && lateral<13.65) ||
            !clearOfBuildings(x,s,.54)) continue;
        const size = .27 + .86*rnd()**1.4;
        add('grass',x,groundHeight(lateral,s)-.035,start-s,size,size*(.57+.54*rnd()),size,
          plants[(i+j)%plants.length],rnd()*6.28);
      }
    }
    // Keep the ridge decoration independent of the existing per-chunk placements.
    const hillside=randomFor(17081+start*11);
    for(let patch=0;patch<3;patch++){
      const station=start+6+hillside()*(CHUNK-12),offset=(urban?118:107)+39*hillside();
      for(let tuft=0;tuft<5;tuft++){
        const s=station+(hillside()-.5)*6,x=roadCenter(s)+offset+(hillside()-.5)*5;
        const size=.5+.65*hillside();
        add('grass',x,surfaceHeightAt(x,s)-.04,start-s,size,size*.76,size,'#c9d2a5',hillside()*Math.PI);
      }
      if(route?.kind==='quarry' && detourSection(route,station).envelope>.35){
        for(let slab=0;slab<3;slab++){
          const s=station+(slab-1)*2.6,x=roadCenter(s)+151+patch*2.8;
          add('ridgeLedge',x,surfaceHeightAt(x,s)-.20,start-s,1.8+hillside(),1.1+hillside()*.6,
            3.1+hillside(),'#d1b18e',hillside()*.4);
        }
      }
    }
    function rock(lateral,s,radius,large) {
      const x = roadCenter(s)+lateral;
      if (!clearOfBuildings(x,s,radius) || (city && lateral>0 && lateral<13.7)) return;
      const embed = Math.min(groundHeight(lateral,s),groundHeight(lateral-radius*.45,s),
        groundHeight(lateral+radius*.45,s),groundHeight(lateral,s-radius*.40),groundHeight(lateral,s+radius*.40));
      const hue = ['#c7a78a','#b7a28e','#b19a7d','#a78d7f'][Math.floor(rnd()*4)];
      add(large?'slab':'rock',x,embed-radius*.06,start-s,radius,radius*(.49+rnd()*.29),
        radius*(.67+rnd()*.30),hue,rnd()*6.28,rnd()*.18-.09,rnd()*.21-.105);
    }
    for (let i=0; i<(city ? 14 : 34); i++) {
      const s = start + rnd()*CHUNK;
      const lateral = rnd()<.64 ? Math.max(shoreOffset(s)+4.6,-10.2-rnd()*13) : 12+rnd()*24;
      const radius = .16+rnd()**2*(city?.62:1.19);
      rock(lateral,s,radius,radius>.62);
    }
    if (!city && !transition) {
      for (let i=0; i<3; i++) {
        const s = start+11+i*25+5*rnd();
        const lateral = i===1 ? 16+rnd()*17 : Math.max(shoreOffset(s)+5.8,-14.5-rnd()*7);
        rock(lateral,s,.70+rnd()*.85,true);
        for(let j=0;j<5;j++) rock(lateral+(rnd()-.5)*2.55,s+(rnd()-.5)*3.25,.15+rnd()*.49,j%2===0);
      }
    }
    for (let i = 0; i < 2 && !salt && !hasKart && !route && !pavedLot && !hasFarm && !lagoon && area?.kind!=='cinema' && area?.kind!=='station'; i++) {
      const s = start + 13 + i * 42;
      const x = roadCenter(s)+(city ? -4.60 : 4.64);
      if(crossing!==null && Math.abs(s-crossing)<4.2)continue;
      markers.push(roadsidePost(x,s,surfaceHeightAt(x,s)));
    }

    const carBatches = [], watercraftParts=[], interiorBatches=[];
    const dummy = new T.Object3D();
    function emitBatch(key,instances,[geometry,material,shadows,localMatrix,tinted=true]) {
      const batch = new T.InstancedMesh(geometry, material, instances.length);
      const towerBase=key==='routeTower' && material.name==='granite_l2';
      const rideable = rideableKeys.has(key) || towerBase || (key==='routeTower' && material.name==='rock_l2');
      for (let i = 0; i < instances.length; i++) {
        const [x,y,z,sx,sy,sz,hue,yaw,tilt,curl] = instances[i];
        dummy.position.set(x,y,z);
        dummy.rotation.set(tilt,yaw,curl,'YXZ');
        dummy.scale.set(sx,sy,sz);
        dummy.updateMatrix();
        if (localMatrix) dummy.matrix.multiply(localMatrix);
        if(buildingShells.has(key))shells.push(cameraShell(geometry,dummy.matrix,start));
        batch.setMatrixAt(i,dummy.matrix);
        if (tinted) batch.setColorAt(i,color(hue));
        if (rideable){
          const surface=rideableSurface(geometry,dummy.matrix,towerBase?y+2.02*sy:Infinity);
          rideables.push(surface);
          // Keep the triangle probe for the actual slope and the landing height.
          if(key==='planter' || key==='rock' || key==='slab' || key==='reef'){
            const {min,max}=geometry.boundingBox;
            const width=(max.x-min.x)*sx*.48,depth=(max.z-min.z)*sz*.48;
            const top=surfaceProbe(x,z,-Infinity,[surface]);
            if(Math.min(width,depth)>.16 && Number.isFinite(top))
              terrainTargets.push(boxObstacle(x,start-z,width,depth,yaw,top));
          }
        }
      }
      batch.castShadow = shadows && !gardenKeys.has(key) && (!(key in streetViewRange) || key==='bakery' || key==='basketHoop');
      batch.receiveShadow = key === 'concrete' || key === 'trunk' || rideable || Boolean(localMatrix);
      batch.computeBoundingSphere();
      if (['trunk','frond','parkedSedan','parkedWagon','carShadow'].includes(key)) cityCulling.track(batch);
      group.add(batch);
      if(key.startsWith('radio') && key!=='radioPoster'){
        batch.castShadow=false;
        promenade.meshes.push({mesh:batch,x:instances[0][0],s:start-instances[0][2],range:key==='radioTower'?380:66});
      }
      if(key in yardViewRange){
        const [x,,z]=instances[0];
        promenade.meshes.push({mesh:batch,x,s:start-z,range:yardViewRange[key]});
      }
      if(key==='routeTower' || key==='routeLoader'){
        batch.castShadow=false;
        promenade.meshes.push({mesh:batch,s:start-instances[0][2],range:key==='routeTower'?425:195});
      }
      if(key in stopViewRanges){
        batch.castShadow=false;
        promenade.meshes.push({mesh:batch,x:instances[0][0],s:start-instances[0][2],range:stopViewRanges[key]});
      }
      if(key in farmViewRange){
        batch.castShadow=key==='farmBarn' || key==='farmTractor';
        promenade.meshes.push({mesh:batch,s:start+CHUNK/2,range:farmViewRange[key]});
      }
      if (key.startsWith('market')) {
        if (key==='marketHall' || key==='marketSign' || key==='marketCart') {
          promenade.meshes.push({mesh:batch,s:start+44,range:key==='marketCart'?80:280});
        } else if(hasBoardwalk){
          promenade.meshes.push({mesh:batch,s:start+42,range:105});
        } else {
          batch.castShadow=false;
          interiorBatches.push(batch);
        }
      }
      if (key in streetViewRange) {
        const item={mesh:batch,s:start+CHUNK/2,range:streetViewRange[key]};
        if(key==='watercraft'){
          item.s=start-instances[0][2];
          watercraftParts.push(item);
        }
        promenade.meshes.push(item);
      }
      if (key.startsWith('yacht')) promenade.meshes.push({mesh:batch,s:start+CHUNK/2,range:360+CHUNK/2});
      if (gardenKeys.has(key)) promenade.meshes.push({mesh:batch,s:start-instances[0][2],range:185});
      if (key==='parkedSedan' || key==='parkedWagon' || key==='carShadow') carBatches.push(batch);
    }

    for (const [key,instances] of Object.entries(batches)) {
      for (const part of meshParts[key]) emitBatch(key,instances,part);
    }

    posts.attach(group,start,markers,promenade.meshes);
    scene.add(group);
    for(let i=0;i<obstacles.length;i++){
      const car=obstacles[i];
      if(car.kind!=='parked-car')continue;
      const tilt=new T.Matrix4().makeRotationFromEuler(new T.Euler(car.pitch,0,car.roll,'YXZ'));
      const cells=transformContact(parkedShapes[car.model],tilt);
      const shape=placeContact(cells,car.x,car.distance,car.ground,1,car.yaw);
      shape.top=car.ground+Math.max(...cells.map(cell=>cell.max.y));
      obstacles[i]=shape;
    }
    const pedestrianObstacles=obstacles.flatMap(o=>o.walkParts??o).concat(walkOnly);
    const walkSurfaces=pedestrianObstacles.filter(o=>walkingTop(o)!==undefined);
    const jumpTargets=walkSurfaces.concat(terrainTargets);
    const landingObstacles=obstacles.filter(o=>o.top!==undefined);
    const routes=population?.routes??(city && !urban && !inlandStop && walkwaySpan(index)?promenadeResidents(index,obstacles):[]);
    const residents=routes.length?makeResidents(group,routes,people.walkers,contacts,start,population?.canStep):null;
    const cameraSweep=cameraSolids(obstacles.concat(shells));
    const crashSurface=hasBoardwalk?ground:lagoon?road:null;
    chunks.set(index,{group,sluice,saltworks,parked,residents,markers,market,herd,station,interiorBatches,obstacles,walkOnly,shells,cameraSweep,pedestrianObstacles,walkSurfaces,jumpTargets,landingObstacles,rideables,crossing,carBatches,watercraftParts,decor:promenade.meshes,stops:promenade.stops,crashSurface});
  }

  const lamps=Object.fromEntries(otherModels.signal.map(([,mat])=>[mat.name,mat]));
  const signalLamps=['lamp_green','lamp_amber','lamp_red'].map((name,i)=>{
    const lamp=lamps[name];
    lamp.emissive.set(['#46f398','#ffbd37','#ff3929'][i]);
    lamp.color.multiplyScalar(.35);
    return lamp;
  });
  let activeLamp=-1;
  let lastChunk = Infinity, previousSeed;
  function prepareSimulation(distance,rideSeed,rideTime) {
    const t=rideTime%32, phase=t<21?0:t<24?1:2;
    town.prepare(distance,rideSeed);
    if(phase!==activeLamp){
      signalLamps.forEach((lamp,i)=>{lamp.emissiveIntensity=i===phase?1.8:.008;});
      activeLamp=phase;
    }
    const current = Math.floor(distance / CHUNK);
    if (current !== lastChunk || rideSeed !== previousSeed) {
      selectRoute(rideSeed);
      if(rideSeed!==previousSeed){posts.reset();visitedSluices.clear();}
      for (const [index, {group,sluice,saltworks,herd,markers,residents}] of chunks) {
        if (index >= current - 2 && index <= current + 6 && rideSeed===previousSeed) continue;
        // Keep only changed gates. Water catches up from ride time when the chunk returns.
        if(rideSeed===previousSeed && sluice && (sluice.value || sluice.fill || sluice.work))
          visitedSluices.set(sluice.site.start,sluice);
        saltworks?.dispose();
        posts.detach(markers);
        herd?.dispose();residents?.dispose();
        for (const mesh of group.children) {
          mesh.userData.kartMaterial?.dispose();
          mesh.userData.yardMaterial?.dispose();
          if (mesh.isInstancedMesh) mesh.dispose();
          else if (!mesh.userData.sharedGeometry) mesh.geometry.dispose();
        }
        group.removeFromParent();
        chunks.delete(index);
      }
      for (let i = current - 2; i <= current + 6; i++) if (!chunks.has(i)) fillChunk(i,rideSeed);
      for(const [index,{watercraftParts}] of chunks){
        if(!watercraftParts.length)continue;
        const range=watercraftAppears(index,rideSeed)?streetViewRange.watercraft:0;
        for(const part of watercraftParts)part.range=range;
      }
      lastChunk = current;
      previousSeed=rideSeed;
    }
  }
  function signalClearance(car) {
      if (activeLamp<=0) return Infinity;
      const index=Math.floor(car.s/CHUNK);
      for (const i of [index,index+car.direction]) {
        const at=chunks.get(i)?.crossing;
        if (at==null) continue;
        const gap=(at-car.s)*car.direction-4.7;
        // A car committed to the crossing on amber can finish clearing it.
        if (gap>=0 && (activeLamp===2 || gap>car.speed*car.speed/10)) return gap;
      }
      return Infinity;
    }
  const drawTraffic=makeTrafficView(scene,meshParts,drivers),frustum=new T.Frustum(),projectionView=new T.Matrix4();
  return {
    posts,contacts,
    sluiceAt(s){return chunks.get(Math.floor(s/CHUNK))?.sluice;},
    radioWindowDistance(x,s){
      let nearest=Infinity;
      for(const {station} of chunks.values()){
        if(station)nearest=Math.min(nearest,Math.hypot(x-station.studioWindow.x,s-station.studioWindow.s));
      }
      return nearest;
    },
    drawRoadUsers(cars,distance,time,camera){
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(projectionView.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      drivers.begin(camera,frustum);
      drawTraffic(cars,distance,frustum);
      town.drawPeople(time,camera,frustum,drivers);
      for(const {group,parked,residents} of chunks.values()){
        residents?.draw(time,camera,frustum);
        if(Math.abs(group.position.z-CHUNK/2-camera.position.z)>125+CHUNK/2)continue;
        for(const {model,driver,pose} of parked)drivers.put(model,driver,pose,group.position.z);
      }
      drivers.finish();
    },
    prepareSimulation,
    signalClearance,
    stepTown:town.step,
    strikeBicycles:town.strikeBicycles,
    trafficSpawnBlocked:town.nearSpawn,
    trafficClearance:car=>Math.min(signalClearance(car),town.clearance(car)),
    update(distance,rideSeed,viewerX=roadCenter(distance),animalTime=0,viewerS=distance) {
      prepareSimulation(distance,rideSeed,animalTime);
      posts.draw(distance);
      town.update(distance,viewerX,viewerS,animalTime);
      for (const [index,{group,saltworks,market,herd,interiorBatches,carBatches,decor}] of chunks) {
        group.position.z = distance - index*CHUNK;
        saltworks?.update(animalTime);
        if(herd)herd.update(animalTime,Math.hypot(viewerX-roadCenter(index*CHUNK+58)-25,viewerS-index*CHUNK-58));
        // Skip detailed cars in distant, fog-covered chunks in either direction.
        const near = Math.abs(viewerS-(index+.5)*CHUNK) < 320+CHUNK/2;
        if(market){
          const visible=Math.abs(viewerX-market.door.x)<17 && Math.abs(viewerS-market.door.s)<25;
          for(const mesh of interiorBatches)mesh.visible=visible;
        }
        for (const mesh of carBatches) mesh.visible=near;
        for (const {mesh,x,s,range} of decor) mesh.visible=x===undefined
          ? Math.abs(viewerS-s)<range : (viewerX-x)**2+(viewerS-s)**2<range*range;
      }
    },
    rideHeightAt(x,distance,referenceY) {
      let height=Math.max(surfaceHeightAt(x,distance,referenceY),town.floorAt(x,distance));
      const current=Math.floor(distance/CHUNK);
      for (let index=current-1; index<=current+1; index++) {
        const props=chunks.get(index)?.rideables;
        if (props?.length) height=surfaceProbe(x,index*CHUNK-distance,height,props);
      }
      return height;
    },
    walkStop(x,s) {
      const park={x,s};
      const index=Math.floor(s/CHUNK);
      for(let i=index-1;i<=index+1;i++)for(const site of chunks.get(i)?.stops??[])
        if(isAtWalkStop(park,site))return site;
      const site=town.walkStop(x,s);
      return isAtWalkStop(park,site)?site:null;
    },
    walkSiteAt(x,s) {
      const index=Math.floor(s/CHUNK);
      for(let i=index-1;i<=index+1;i++)for(const site of chunks.get(i)?.stops??[]){
        if(canSitAt(x,s,site.seat) || (site.interior && withinArea(x,s,site.interior)))return site;
      }
      return null;
    },
    nearbyJumpBoxes(s) {
      const index=Math.floor(s/CHUNK),boxes=[...town.jumpBoxes()];
      for(let i=index-1;i<=index+1;i++){
        const part=chunks.get(i);
        if(part)boxes.push(...part.jumpTargets);
      }
      return boxes;
    },
    walkSupportAt(x,s,y,radius) {
      const index=Math.floor(s/CHUNK);
      let floor=town.walkSupportAt(x,s,y,radius);
      for(let i=index-1;i<=index+1;i++){
        const part=chunks.get(i);
        if(part)floor=Math.max(floor,walkerSupport(x,s,part.walkSurfaces,y,radius));
      }
      return floor;
    },
    cameraFraction(x,y,s,dx,dy,ds,r,except){
      let limit=town.cameraFraction(x,y,s,dx,dy,ds,r);
      const current=Math.floor(s/CHUNK);
      for(let i=current-1;i<=current+1;i++){
        const chunk=chunks.get(i);
        if(chunk)limit=chunk.cameraSweep(x,y,s,dx,dy,ds,r,limit,except);
      }
      return limit;
    },
    blocksWalk(x,s,feetY,except) {
      if(ridingMargin(s,x-roadCenter(s))<0 || posts.blocksWalk(x,s) || town.blocksWalk(x,s,feetY))return true;
      const index=Math.floor(s/CHUNK);
      for(let i=index-1;i<=index+1;i++){
        const part=chunks.get(i);
        if(part && walkerHits(x,s,part.pedestrianObstacles,.24,feetY,except))return true;
      }
      return false;
    },
    lotLandingHeight(x,s,yaw,profile,fromY,floor) {
      if (fromY<=floor) return floor;
      const first=Math.floor((s-14)/CHUNK), last=Math.floor((s+14)/CHUNK);
      for (let i=first;i<=last;i++) {
        const roofs=chunks.get(i)?.landingObstacles;
        if (roofs?.length) floor=landingHeight(x,s,yaw,profile,roofs,fromY,floor);
      }
      return floor;
    },
    get coach(){return town.coach;},
    crashGroundAt(x,s){
      // Elevated surfaces get their own colliders, leaving the space below them open.
      return Math.max(crashGroundHeightAt(x,s),town.floorAt(x,s));
    },
    visitCrashSolids(s,radius,visit,mesh){
      town.visitSolids(visit,mesh);
      for(let i=Math.floor((s-radius-14)/CHUNK);i<=Math.floor((s+radius+14)/CHUNK);i++){
        const part=chunks.get(i);
        if(!part)continue;
        for(const o of part.obstacles)visit(o,0,0);
        for(const o of part.walkOnly)visit(o,0,0);
        for(const o of part.shells)mesh(o.mesh.geometry,o.mesh.matrixWorld,0,0);
        // Match the visible asphalt over the lagoon and the sand beside the boardwalk.
        if(part.crashSurface)mesh(part.crashSurface.geometry,part.crashSurface.matrix,0,i*CHUNK);
        for(const o of part.rideables){
          if(o.crashBox)visit(o.crashBox,0,0);
          else mesh(o.geometry,o.matrix,0,i*CHUNK);
        }
      }
    },
    bikeContactAt(x,distance,yaw,profile,baseY) {
      const urban=town.bikeContactAt(x,distance,yaw,profile,baseY);
      if(urban)return urban;
      const current = Math.floor(distance/CHUNK);
      const inside = chunks.get(current);
      const hit=inside && bikeContact(x,distance,yaw,inside.obstacles,profile,baseY);
      if(hit)return hit;
      const intoChunk = distance - current*CHUNK;
      const edgePadding = 14;
      if (intoChunk>edgePadding && intoChunk<CHUNK-edgePadding) return false;
      const adjacent = chunks.get(current+(intoChunk<=edgePadding ? -1 : 1));
      return adjacent && bikeContact(x,distance,yaw,adjacent.obstacles,profile,baseY);
    },
    blocksBike(...args){return Boolean(this.bikeContactAt(...args));},
  };
}
