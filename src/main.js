import {makeBeachWakeup,loadWakeupModels} from './beach-wakeup.js';
import {loadTownModels} from './town/render.js';
import { makeTraffic } from './traffic.js';
import * as T from 'three';
import { loadCoastalLight, coastalLooks, radianceScale } from './coastal-light.js';
import { bikes, makeBike, makeContactShadow } from './bike.js';
import {fallenBikeFootprint} from './bike-footprint.js';
import { loadSceneryModels, prepareSceneryGraphics } from './scenery-models.js';
import { riders, makeRiderSeat } from './riders.js';
import { makeWorld, makeSky, makeMirrorGlass, makeWater, sunset, fogColor } from './world.js';
import { ROAD, WATER_LEVEL, belowBridge, roadCenter, roadHeading, shoreOffset, townAt, districtAt, cinemaStation, cinemaLot } from './coastline.js';
import { bikeContact, edgeSpeedLimit, moveBike, ridingMargin, steeringAfterTravel, walkerHits, walkerSupport } from './collision.js';
import { turnGain, updateSteering, updateDriftSlip } from './steering.js';
import { makeSkidTrail } from './skid-trail.js';
import { makeEngine } from './engine.js';
import { makeSeatView, makeHeadView } from './look-controls.js';
import {makeCombat} from './melee/combat.js';
import { makeShoreWalk, MAX_DISMOUNT_SPEED, nearestClear, withinArea } from './shore-walk.js';
import {saltName,gate,wheelTurns} from './salt-layout.js';
import { makeSurf } from './surf.js';
import { initRadio } from './radio.js';
import { surfaceAt, surfaceHeightAt } from './road-surface.js';
import { BikeSuspension } from './bike-suspension.js';
import { RideClock } from './ride-clock.js';
import { makePostcards } from './postcards.js';
import wasmBinary from 'three/addons/libs/ammo.wasm.wasm';
import {makeCrashSystem,crashImpact,CRASH_SPEED} from './crash.js';
import {GET_UP_TIME} from './get-up.js';
import {makeBikeDismount,makeBikePickup} from './bike-pickup.js';

const byId = (id) => document.getElementById(id);
const setText = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const damp = (value,target,strength,dt) => T.MathUtils.damp(value,target,strength,dt);
const clamp = T.MathUtils.clamp;
const ROAD_TOP_SPEED = 144 / 3.6;
const SAND_TOP_SPEED = 108 / 3.6;
const ROAD_BOOST_SPEED = 170 / 3.6;
const SAND_BOOST_SPEED = 126 / 3.6;
const SPEED_LIMIT_DECELERATION = 2.5;

const music = byId('music');
const musicButton = byId('music-control');
const help = byId('help');
const helpSheet = byId('keys');

function showHelp(open) {
  helpSheet.hidden = !open;
  help.setAttribute('aria-expanded',String(open));
  if (open) {
    showMusic(false);
    helpSheet.querySelector('.close').focus();
  }
}
help.addEventListener('click',() => showHelp(helpSheet.hidden));
helpSheet.querySelector('.close').addEventListener('click',() => { showHelp(false); help.focus(); });

function showMusic(open) {
  if (open) showHelp(false);
  const closing=!open && !music.hidden;
  music.hidden = !open;
  musicButton.setAttribute('aria-expanded',String(open));
  if(closing)(document.body.dataset.state==='ride'?byId('app'):musicButton).focus({preventScroll:true});
}

musicButton.addEventListener('click',() => showMusic(music.hidden));
byId('close-music').addEventListener('click',() => showMusic(false));
const radio=initRadio(() => showMusic(true));

function run(sceneryModels,townModels,coastalMaps,ammo,wakeModels) {
  const renderer = new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.10;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const stage = byId('game');
  stage.appendChild(renderer.domElement);

  const camera = new T.PerspectiveCamera(49,1,.065,2200);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(fogColor,.00695);
  const travel = {value:0};
  const timeUniform = {value:0};
  const sky = makeSky();
  const water = makeWater(travel,timeUniform,sky);
  scene.add(sky,water);
  const sunLight = new T.DirectionalLight('#ffd3ac',2.44);
  const world = makeWorld(scene,travel,timeUniform,sceneryModels,renderer,townModels,sunLight,sky);
  const bike = makeBike(makeMirrorGlass(sky));
  const skidTrail=makeSkidTrail(scene);
  const seat = makeRiderSeat(bike);
  const traffic=makeTraffic();
  let rising=null,pickup=null;
  const walker=new T.Group();
  scene.add(walker);
  const suspension=new BikeSuspension();
  const jump=suspension.jump;
  const rideClock=new RideClock();
  let previousTime=performance.now();
  const wake=makeBeachWakeup(scene,world,renderer.domElement,wakeModels,()=>state==='ride' && music.hidden && helpSheet.hidden && !document.hidden);
  const blocksResident=(x,s,feetY,chair)=>walkerHits(x,s,wake.solids,.24,feetY) || world.blocksWalk(x,s,feetY,chair) || traffic.blocksFoot(x,s,feetY);
  const walk=makeShoreWalk((x,s,feetY)=>blocksResident(x,s,feetY) || world.contacts.atFoot(x,s),
    bike,world.rideHeightAt,
    (x,s,y,r)=>Math.max(world.walkSupportAt(x,s,y,r),walkerSupport(x,s,wake.solids,y,r)),
    s=>world.nearbyJumpBoxes(s).concat(wake.solids),
    (x,s,y)=>world.cameraFraction(x,y+.18,s,0,1.48,0,.12)===1);
  const combat=makeCombat({walker,walk,world,bike,blocked:blocksResident,basePose(){
    const airborne=walk.jump.airborne;
    seat.step(walk,airborne?world.rideHeightAt(walk.x,walk.s,walk.jump.y):walk.jump.y,
      airborne?world.rideHeightAt:walk.footGround,headView);
  }});
  const crash=makeCrashSystem(ammo,world,traffic,bike,scene,seat,
    (x,s,y)=>walk.recoverySpot(walk.park,x,s,y));
  const surf=makeSurf();
  const shoreButton=byId('shore-action');
  const beachRadioButton=byId('beach-radio');
  let seatedSince=0;
  const entryEye=new T.Vector3(),entryAim=new T.Vector3();
  let entryCameraS=0;
  const engine = makeEngine(byId('engine-switch'),byId('engine-volume'));
  world.posts.setListener(engine.impact);
  const blocked=(x,s,yaw,profile=bike.profile,y=bike.root.position.y)=>{
    const solid=bikeContact(x,s,yaw,wake.solids,profile,y) || world.bikeContactAt(x,s,yaw,profile,y) || traffic.carAtBike(x,s,yaw,profile,y);
    if(solid && !solid.visitorSeat)return solid;
    return world.contacts.atBike(x,s,yaw,profile,y) || solid;
  };
  let look = 0;
  const contactShadow = makeContactShadow();
  bike.root.rotation.order = 'YXZ';
  scene.add(bike.root,contactShadow);
  const hemisphere = new T.HemisphereLight();
  scene.add(hemisphere);

  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024,1024);
  sunLight.shadow.camera.left = -28;
  sunLight.shadow.camera.right = 28;
  sunLight.shadow.camera.top = 20;
  sunLight.shadow.camera.bottom = -19;
  sunLight.shadow.camera.near = 53;
  sunLight.shadow.camera.far = 149;
  // The city tests shadow casters before Three.js allocates the first shadow map.
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.bias = -.00018;
  sunLight.shadow.normalBias = .036;
  sunLight.shadow.radius = 1.65;
  scene.add(sunLight,sunLight.target);

  const sunVector = new T.Vector3();
  const shadowRight=new T.Vector3(),shadowUp=new T.Vector3(),absoluteTarget=new T.Vector3();
  const shadowCamera=sunLight.shadow.camera;
  const texelX=(shadowCamera.right-shadowCamera.left)/sunLight.shadow.mapSize.x;
  const texelY=(shadowCamera.top-shadowCamera.bottom)/sunLight.shadow.mapSize.y;
  function placeSun(x,z,viewerS){
    // Snap to the shadow texels in absolute coordinates as the coast scrolls past.
    absoluteTarget.set(x,0,z-viewerS);
    const u=absoluteTarget.dot(shadowRight),v=absoluteTarget.dot(shadowUp);
    const target=sunLight.target.position.set(x,0,z);
    target.addScaledVector(shadowRight,Math.round(u/texelX)*texelX-u);
    target.addScaledVector(shadowUp,Math.round(v/texelY)*texelY-v);
    sunLight.position.copy(target).add(sunVector);
  }
  const fill = new T.DirectionalLight();
  fill.position.set(-8,6,3);
  scene.add(fill);
  const lookInputs = document.querySelectorAll('input[name="sunset-look"]');
  function selectLook(id) {
    const preset = coastalLooks[id];
    sky.material.uniforms.dome.value = sky.userData.maps[preset.index];
    sky.material.uniforms.pinkSky.value = preset.index;
    sunset.set(-.46947,preset.sunY,-.88295).normalize();
    sunVector.copy(sunset).multiplyScalar(95);
    shadowRight.set(sunset.z,0,-sunset.x).normalize();
    shadowUp.crossVectors(sunset,shadowRight).normalize();
    hemisphere.color.set(preset.sky);
    hemisphere.groundColor.set(preset.ground);
    hemisphere.intensity = preset.hemiPower;
    sunLight.color.set(preset.key);
    sunLight.intensity = preset.keyPower;
    fill.color.set(preset.fill);
    fill.intensity = preset.fillPower;
    scene.fog.color.set(preset.fog);
    scene.fog.density = preset.density;
    renderer.toneMappingExposure = preset.exposure;
    scene.environment = coastalMaps[preset.index];
    scene.environmentIntensity = preset.environment*radianceScale;
    for (const [key,value] of Object.entries(preset.water)) water.material.uniforms[key].value.set(value);
    for (const input of lookInputs) input.checked = input.value === id;
    document.body.dataset.sunset = id;
    try { localStorage.setItem('coast.sunset',id); } catch {}
  }
  for (const input of lookInputs) input.addEventListener('change',() => selectLook(input.value));
  let preferredLook;
  try { preferredLook = localStorage.getItem('coast.sunset') ?? localStorage.getItem('coast.sunset-study'); } catch {}
  selectLook(preferredLook === 'arcade' ? 'arcade' : 'gold');

  const app = byId('app');
  const menu = byId('menu');
  const go = byId('go');
  const pauseButton = byId('pause');
  const district=byId('district'),roadPlace=byId('road-place');
  const hud = byId('meter');
  const needle = byId('needle');
  const cruiseButton = byId('cruise');
  const cruiseLabel = byId('cruise-label');
  const speedLabel = byId('speed');
  const statusLabel = byId('ride-status');

  let state = 'intro';
  let photo;
  const seatView=makeSeatView(renderer.domElement,()=>state==='ride' && !photo?.active && walk.mode==='seated' && music.hidden);
  const canLookOnFoot=()=>!wake.active && state==='ride' && !photo?.active && walk.mode==='foot' && music.hidden && helpSheet.hidden && !document.hidden;
  const headView=makeHeadView(renderer.domElement,canLookOnFoot);
  const headKeys=new Set(['KeyI','KeyJ','KeyK','KeyL']);
  const cameraInputs = [...document.querySelectorAll('input[name="ride-camera"]')];
  const rideViews = cameraInputs.map(input => input.value);
  let rideCamera = 'rear';
  try {
    const saved=localStorage.getItem('coast.ride-camera');
    if (rideViews.includes(saved)) rideCamera=saved;
  } catch {}
  function selectRideCamera(view) {
    rideCamera = view;
    for (const input of cameraInputs) input.checked = input.value === view;
    try { localStorage.setItem('coast.ride-camera', view); } catch {}
    updateProjection();
  }
  for (const input of cameraInputs) {
    input.checked = input.value === rideCamera;
    input.addEventListener('change', () => selectRideCamera(input.value));
  }
  const startDistance = 145;
  let rideTime=0;
  let rideSeed=Math.floor(Math.random()*0x100000000);
  let distance = startDistance;
  let speed = 0;
  let cruise = true;
  let obstructed = false;
  let brakeHeldAtRest = 0;
  let reversing = false;
  let reverseSpeed = 0;
  let camYaw = 0;
  let contactTime = 0;
  let trafficNoteTime = 0, trafficNote = '';
  let cruiseTarget = 50 / 3.6;
  let lateral = .80;
  let lateralVelocity = 0;
  let wheelTravelTotal = 0;
  let rearWheelTravel = 0;
  let driftBraking = false, driftSlip = 0;
  let steer = 0;
  let camHeight = 2.50;
  let camBehind = 5.55;
  let shownSpeed = 0, rideStatus = '';
  let landingAge = 1, landingSpeed = 0;
  let quality = Math.min(1.5,window.devicePixelRatio || 1);
  let performanceTime = 0;
  let frameCount = 0;
  const pressed = new Set();
  const drivingKeys = new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD']);
  const key = (first,second) => pressed.has(first) || pressed.has(second);
  const shiftHeld = () => key('ShiftLeft','ShiftRight');
  const bikeThrottle = () => key('KeyW','ArrowUp');
  const camAim = new T.Vector3();
  const followAnchor=new T.Vector3();
  const mountEye=new T.Vector3(),mountAim=new T.Vector3();
  let followFraction=1;

  function updateProjection(width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight)) {
    camera.clearViewOffset();
    camera.aspect = width / height;
    camera.userData.cockpit=state!=='intro' && rideCamera==='first' && walk.mode==='bike';
    if (state === 'intro') {
      // Match the crop of the 16:10 cover, including the clear view of the rider's face.
      const fullWidth = Math.max(width,height*1.6), fullHeight = fullWidth/1.6;
      camera.fov = 40;
      camera.setViewOffset(fullWidth,fullHeight,(fullWidth-width)*.64,(fullHeight-height)*.5,width,height);
    } else if(wake.active)camera.fov=72;
    else if (rideCamera==='first' && walk.mode!=='seated' && walk.mode!=='down' && !rising && (!pickup || pickup.dismounting)) {
      camera.fov=camera.aspect<1.3 ? 84 : 74;
    } else camera.fov = camera.aspect < 1.3 ? 57 : 49;
    camera.updateProjectionMatrix();
  }
  function resize() {
    const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);
    updateProjection(width,height);
    renderer.setPixelRatio(quality);
    renderer.setSize(width,height,false);
    photo?.invalidate();
  }
  window.addEventListener('resize',resize);
  new ResizeObserver(resize).observe(stage);
  resize();

  const picker=byId('rider-picker');
  const choices=picker.querySelector('.cards');
  const message=byId('rider-message');
  let request=0;
  let mounted, preferredBike, preferredRider;
  try {
    preferredBike=localStorage.getItem('coast.bike');
    preferredRider=localStorage.getItem('coast.rider');
  } catch {}
  let wantedBike=bikes.find(b=>b.id===preferredBike) ?? bikes[0];
  let wantedRider=riders.find(r=>r.id===preferredRider) ?? riders[0];
  const initial=wantedRider;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const bikeName=byId('bike-name');
  let previousFrame;

  function displayBikeName(direction=0) {
    const previous=bikeName.lastElementChild;
    const name=document.createElement('span');
    name.textContent=wantedBike.name;
    bikeName.replaceChildren(name);
    if (!direction || reducedMotion.matches) return;
    previous.setAttribute('aria-hidden','true');
    bikeName.prepend(previous);
    const timing={duration:190,easing:'ease-out'};
    const edge='translateX('+direction*24+'px)';
    previous.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateX('+(-direction*24)+'px)'}],
      {...timing,fill:'forwards'}).onfinish=()=>previous.remove();
    name.animate([{opacity:0,transform:edge},{opacity:1,transform:'none'}],timing);
  }

  // Capture once per swap. The next model fades in against the same scenery
  // without rendering two 3D rigs or allocating an extra buffer during a ride.
  function dissolveBike() {
    if (state==='ride' || reducedMotion.matches) return;
    const frame=document.createElement('canvas');
    const canvas=renderer.domElement;
    frame.width=canvas.width;
    frame.height=canvas.height;
    frame.className='bike-dissolve';
    frame.setAttribute('aria-hidden','true');
    const ctx=frame.getContext('2d',{alpha:false});
    if (!ctx) return;
    renderer.render(scene,camera);
    ctx.drawImage(canvas,0,0);
    if (previousFrame) {
      ctx.globalAlpha=Number(getComputedStyle(previousFrame).opacity);
      ctx.drawImage(previousFrame,0,0,frame.width,frame.height);
      previousFrame.remove();
    }
    stage.append(frame);
    previousFrame=frame;
    frame.animate([{opacity:1},{opacity:0}],{duration:240,easing:'ease-in-out',fill:'forwards'}).onfinish=()=>{
      frame.remove();
      if (previousFrame===frame) previousFrame=null;
    };
  }

  const sceneryReady=prepareSceneryGraphics(renderer,scene,camera,sceneryModels);
  async function chooseRide() {
    const version=++request, rider=wantedRider, spec=wantedBike;
    go.disabled=true;
    message.textContent='';
    picker.setAttribute('aria-busy','true');
    try {
      const [ready,rig]=await Promise.all([seat.prepare(rider),bike.prepare(spec),sceneryReady]);
      if(version!==request)return;
      if (mounted && mounted.spec!==spec) dissolveBike();
      const yaw=bike.fork.rotation.y;
      // A longer replacement bike may need space at a paused parking spot.
      if (mounted && mounted.spec!==spec && state==='pause' &&
          blocked(roadCenter(distance)+lateral,distance,bike.root.rotation.y,rig.profile)) returnToRoad(rig.profile);
      bike.mount(rig);
      if(state==='intro')positionBike(0);
      bike.fork.rotation.y=yaw;
      combat.reset();seat.mount(ready,yaw,look);
      if(walk.mode!=='bike'){seat.onFoot(walker);wake.transferGrip(ready);}
      mounted={rider,spec};
      document.body.dataset.rider=rider.id;
      document.body.dataset.bike=spec.id;
      try {
        localStorage.setItem('coast.rider',rider.id);
        localStorage.setItem('coast.bike',spec.id);
      } catch {}
    } catch(error) {
      if(version!==request)return;
      console.error(error);
      if(mounted){
        wantedRider=mounted.rider; wantedBike=mounted.spec;
        choices.querySelector('[value="'+wantedRider.id+'"]').checked=true;
        displayBikeName();
      }
      message.textContent='Не удалось загрузить модель. Выбери другой вариант.';
    } finally {
      if(version===request){picker.removeAttribute('aria-busy');go.disabled=!mounted;}
    }
  }
  function stepBike(direction) {
    const index=(bikes.indexOf(wantedBike)+direction+bikes.length)%bikes.length;
    wantedBike=bikes[index];
    displayBikeName(direction);
    chooseRide();
  }
  displayBikeName();
  byId('bike-prev').addEventListener('click',()=>stepBike(-1));
  byId('bike-next').addEventListener('click',()=>stepBike(1));
  byId('bike-switch').addEventListener('keydown',event=>{
    if(event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
    event.preventDefault();
    stepBike(event.key==='ArrowLeft'?-1:1);
  });
  for(const rider of riders) {
    const label=document.createElement('label');
    label.className='card';
    const input=document.createElement('input');
    input.type='radio';input.name='rider';input.value=rider.id;input.checked=rider===initial;
    const image=new Image();image.src=rider.portrait;image.alt='';
    const portrait=document.createElement('span');portrait.className='portrait';portrait.append(image);
    const name=document.createElement('span');name.className='name';name.textContent=rider.name;
    label.append(input,portrait,name);
    choices.append(label);
    input.addEventListener('change',()=>{wantedRider=rider;chooseRide();});
  }
  chooseRide();
  function resetFrameTime() {
    previousTime=performance.now();
    rideClock.reset();
    frameCount=performanceTime=0;
  }
  function setState(value) {
    if(photo?.active)photo.close();
    resetFrameTime();
    previousFrame?.remove();
    previousFrame=null;
    state = value;
    document.body.dataset.state = state;
    app.dataset.mode = state;
    const cover = state === 'intro';
    const riding = state === 'ride';
    menu.hidden = riding;
    byId('title').hidden = byId('credit').hidden = !cover;
    byId('pause-title').hidden = byId('home').hidden = state !== 'pause';
    setText(byId('go-text'),cover?'Поехать':'Продолжить');
    setText(byId('driver-label'),cover?'Кто за рулём':'Сменить водителя');
    showHelp(false);
    showMusic(false);
    hud.hidden = !riding || walk.mode!=='bike';
    updateDistrict();
    pauseButton.hidden = !riding;
    statusLabel.hidden = !riding || walk.mode!=='bike' || !statusLabel.textContent;
    syncShoreMode();
    if (riding && !music.contains(document.activeElement)) document.activeElement?.blur();
    if (!riding) pressed.clear();
  }

  function syncShoreMode(){
    const riding=state==='ride', onBike=walk.mode==='bike';
    engine.setRiding(riding && onBike);
    surf.setActive(riding && !onBike && !document.hidden);
    hud.hidden=!riding || !onBike;
    const viewing=riding && walk.mode==='seated';
    renderer.domElement.classList.toggle('look-view',riding && !onBike);
    if(!viewing)seatView.release();
    if(!riding || walk.mode!=='foot')headView.reset();
    if(!riding){shoreButton.hidden=beachRadioButton.hidden=true;radio.hearBeach(Infinity);}
    if(onBike)radio.distance(0);
    if(!onBike)statusLabel.hidden=true;
    // The falling skeleton is bound to the current rider and motorcycle.
    picker.inert=byId('bike-switch').inert=wake.active || !!crash.active || !!rising || !!pickup || !!walk.lounger;
    resize();
  }
  function remount(){
    wake.dropBottle();
    if(crash.active)crash.finish();
    if(rising){rising.pose(1);rising=null;}
    if(pickup){pickup=null;walker.rotation.set(0,0,0);}
    bike.root.rotation.set(0,walk.park?.yaw??bike.root.rotation.y,0,'YXZ');
    bike.lean.rotation.z=0;
    walk.reset();seat.remount(bike.fork.rotation.y,look);
    syncShoreMode();
  }
  function startFall(impact){
    const x=roadCenter(distance)+lateral;
    bike.root.position.set(x,bike.root.position.y,0);
    crash.start(distance,impact);
    walk.mode='down';walk.x=x;walk.s=distance;walk.jump.y=bike.root.position.y;
    walk.park={x,s:distance,y:bike.root.position.y,yaw:bike.root.rotation.y,fallen:true};
    lateralVelocity=speed=shownSpeed=reverseSpeed=steer=brakeHeldAtRest=driftSlip=0;
    cruise=reversing=driftBraking=obstructed=false;
    skidTrail.lift();pressed.clear();syncShoreMode();
  }
  function stepFall(dt){
    crash.step(dt);
    const a=crash.active,hip=a.rag.hip,p=bike.root.position;
    distance=a.originS-p.z;lateral=p.x-roadCenter(distance);
    Object.assign(walk.park,{x:p.x,s:distance,y:p.y,yaw:a.yaw});
    walk.x=hip.x;walk.s=a.originS-hip.z;walk.jump.y=hip.y;
  }
  function standAfterFall(){
    const a=crash.active;
    if(!a.settled)return;
    const park=walk.park;
    park.footprint=fallenBikeFootprint(bike);
    // On the shore or beside a wall a tipped bike can settle outside walking reach.
    // Move it only if there is no clear side to approach at the resting point.
    if(!walk.dismountSpot(park,null)){
      const reachable=(x,s)=>{
        const y=world.rideHeightAt(x,s,park.y);
        return Number.isFinite(y) && belowBridge(park.s,park.y)===belowBridge(s,y) &&
          ridingMargin(s,x-roadCenter(s))>=0 && walk.dismountSpot({...park,x,s,y},null) &&
          park.footprint.outlines.every(poly=>poly.every(p=>!blocksResident(x+p.x,s+p.s,y)));
      };
      const spot=nearestClear(park.x,park.s,reachable)??nearestClear(a.originX,a.originS,reachable);
      if(spot){
        // The rail or car supporting the bike is no longer underneath it.
        const height=park.footprint.restHeight(spot.x,spot.s,(x,s)=>world.rideHeightAt(x,s,park.y));
        Object.assign(park,spot,{y:height+.009});
        distance=spot.s;lateral=spot.x-roadCenter(distance);
        bike.root.position.set(spot.x,park.y,a.originS-distance);
      }
    }
    if(!walk.recover(park,walk.x,walk.s,walk.jump.y,{x:a.originX,s:a.originS,y:a.originY}))return;
    walker.position.set(walk.x,walk.jump.y,a.originS-walk.s);
    walker.rotation.y=walk.yaw;walker.visible=true;
    const eye=camera.position.clone(),aim=camAim.clone();
    eye.z-=walker.position.z;aim.z-=walker.position.z;
    rising={age:0,eye,aim,pose:seat.rise(walker,walk,headView,crash.finish)};
    rising.pose(0);pressed.clear();syncShoreMode();
  }
  function uprightSpot({x,s,y,yaw},floor){
    const under=belowBridge(s,y),side=-Math.sin(yaw),forward=Math.cos(yaw);
    const spot=nearestClear(x,s,(px,ps)=>{
      const base=floor(px,ps)+.017;
      const supported=axle=>{
        const ws=ps+forward*axle,h=floor(px+side*axle,ws);
        return Number.isFinite(h) && belowBridge(ws,h)===under && Math.abs(h-base)<.70;
      };
      return Number.isFinite(base) && belowBridge(ps,base)===under && ridingMargin(ps,px-roadCenter(ps))>=0 &&
        supported(bike.front) && supported(bike.rear) && !blocked(px,ps,yaw,bike.profile,base);
    });
    if(!spot)return;
    const front=floor(spot.x+side*bike.front,spot.s+forward*bike.front);
    const rear=floor(spot.x+side*bike.rear,spot.s+forward*bike.rear);
    suspension.reset();suspension.height=floor(spot.x,spot.s);
    suspension.pitch=Math.atan2(front-rear,bike.front-bike.rear);
    suspension.step(0,bike,world,spot.x,spot.s,yaw,0,0,false);
    return {...spot,pitch:suspension.pitch,y:suspension.height};
  }
  function mountParkedBike(){
    const park=walk.park;
    const floor=(px,ps)=>world.rideHeightAt(px,ps,park.y);
    const finish=park.fallen?uprightSpot(park,floor):null;
    if(park.fallen && !finish){park.pickupNotice={text:'Нет места поставить байк',until:rideTime+1.6};return;}
    walker.position.set(walk.x,walk.jump.y,0);walker.rotation.set(0,walk.yaw,0,'YXZ');
    bike.root.position.z=walk.s-distance;
    pickup=makeBikePickup(bike,seat,walker,walk,headView,finish,floor,
      (px,ps,py)=>blocksResident(px,ps,py) || world.contacts.atFoot(px,ps));
    if(!pickup){park.pickupNotice={text:'Подойди с другой стороны',until:rideTime+1.6};return;}
    delete park.pickupNotice;
    wake.dropBottle();
    pickup.eye=camera.position.clone();pickup.aim=camAim.clone();
    walk.mode='lifting';walker.visible=true;
    pressed.clear();syncShoreMode();shoreButton.blur();
  }
  function currentSluice(){return world.sluiceAt(walk.mode==='bike'?distance:walk.s);}
  function shoreAction(){
    if(state!=='ride' || photo?.active || !mounted || !music.hidden)return;
    if(wake.active){wake.stand();shoreButton.blur();return;}
    const sluice=currentSluice();
    if(rising || pickup || walk.lounger || sluice?.work || combat.busy)return;
    if(walk.mode==='foot' && (walk.action() || sluice?.near(walk.x,walk.s)))combat.leaveFoot();
    if(walk.mode==='foot' && !walk.jump.airborne && sluice?.near(walk.x,walk.s)){sluice.begin();pressed.clear();shoreButton.blur();return;}
    if(walk.mode==='down'){standAfterFall();shoreButton.blur();return;}
    if(walk.mode==='bike'){
      if(jump.airborne)return;
      const park={x:roadCenter(distance)+lateral,s:distance,yaw:bike.root.rotation.y,y:bike.root.position.y};
      if(!walk.dismount(park,world.walkStop(park.x,distance),Math.max(speed,reverseSpeed)))return;
      lateralVelocity=speed=reverseSpeed=steer=brakeHeldAtRest=0;
      driftBraking=false;
      driftSlip=0;
      skidTrail.lift();
      cruise=reversing=obstructed=false;
      pickup=makeBikeDismount(bike,seat,walker,walk,headView,(px,ps)=>world.rideHeightAt(px,ps,park.y));
      pickup.eye=camera.position.clone();pickup.aim=camAim.clone();
      walk.mode='dismounting';walker.visible=true;
    } else {
      if(walk.action()==='mount'){mountParkedBike();return;}
      const action=walk.interact();
      if(action==='sit'){
        const place=walk.site.seat;
        seatedSince=rideTime;
        seatView.reset(place.viewYaw ?? (place.room?place.yaw+Math.PI+.4:undefined),place.viewPitch);
      }
    }
    pressed.clear();
    syncShoreMode();
    shoreButton.blur();
  }
  shoreButton.addEventListener('click',shoreAction);
  function canUseBeachRadio(){
    if(state!=='ride' || photo?.active || !music.hidden || !helpSheet.hidden || pickup || rising)return false;
    if(wake.active)return wake.ready;
    const atRest=walk.mode==='seated' || (walk.mode==='foot' && !walk.jump.airborne);
    return atRest && wake.radioDistance(walk.x,walk.s)<2.6;
  }
  beachRadioButton.addEventListener('click',()=>{if(canUseBeachRadio())radio.toggleBeach();beachRadioButton.blur();});
  function updateDistrict(){
    const onBike=walk.mode==='bike';
    const s=onBike?distance:walk.s;
    const name=districtAt(s,onBike?lateral:walk.x-roadCenter(s));
    roadPlace.hidden=state!=='ride' || name===saltName;
    setText(district,name);
  }
  function updateShoreHUD(x){
    const sluice=currentSluice();
    let label='';
    if(state==='ride' && wake.active){
      if(wake.ready)label='Встать · E';
    }else if(state==='ride'){
      if(walk.mode==='bike'){
        if(mounted && Math.max(speed,reverseSpeed)<=MAX_DISMOUNT_SPEED && !jump.airborne){
          const park={x,s:distance,yaw:bike.root.rotation.y,y:bike.root.position.y};
          if(walk.dismountSpot(park,world.walkStop(x,distance)))label='Сойти с байка';
        }
      }else if(walk.mode==='down'){
        if(crash.active.settled)label='Встать · E';
      }else if(!rising){
        const action=walk.action();
        if(sluice?.work)label=sluice.work.want?'Открываем шлюз…':'Закрываем шлюз…';
        else if(walk.mode==='foot' && !walk.jump.airborne && sluice?.near(walk.x,walk.s))label=sluice.target?'Закрыть шлюз · E':'Открыть шлюз · E';
        else if(action==='sit')label=walk.site===wake.site?'Сесть на шезлонг · E':walk.site.seat.room?'Сесть в кресло':'Сесть на скамью';
        else if(action==='stand')label='Встать';
        else if(action==='mount')label=walk.park.pickupNotice?.until>rideTime?walk.park.pickupNotice.text:
          walk.park.fallen?'Поднять байк и сесть · E':'На байк';
      }
    }
    shoreButton.hidden=!label;
    setText(shoreButton,label);
    beachRadioButton.hidden=!canUseBeachRadio();
    if(!beachRadioButton.hidden)setText(beachRadioButton,radio.beachOn?'Выключить радио · F':'Включить радио · F');
  }
  function returnToRoad(profile=bike.profile) {
    combat.reset();
    currentSluice()?.cancel();
    if(walk.mode!=='bike'){
      remount();
      world.prepareSimulation(distance,rideSeed,rideTime);
    }
    suspension.reset();
    landingAge=1;
    landingSpeed=0;
    lateral=.80;
    // Each car is just over five metres long. Leave room for either bike rig.
    while (traffic.carAtBike(roadCenter(distance)+lateral,distance,-roadHeading(distance),profile)) distance-=7;
    trafficNoteTime=0;
    rideStatus='';
    speed=shownSpeed=0;
    lateralVelocity=0;
    driftBraking=false;
    driftSlip=0;
    skidTrail.lift();
    reverseSpeed=0;
    brakeHeldAtRest=0;
    reversing=false;
    cruise=false;
    obstructed=false;
    steer=0;
    camYaw=-roadHeading(distance);
    contactTime=0;
    bike.root.rotation.y=-roadHeading(distance);
    bike.lean.rotation.z=0;
    positionBike(0);
    pressed.clear();
  }

  function begin() {
    radio.startBeach();
    rideTime=0;
    const {park,foot}=wake.place(startDistance,rideSeed,0,bike);
    distance=park.s;lateral=park.x-roadCenter(distance);bike.root.rotation.y=camYaw=park.yaw;
    speed=shownSpeed=reverseSpeed=lateralVelocity=0;cruise=false;
    suspension.reset();
    const tyreHeight=axle=>world.rideHeightAt(park.x-Math.sin(park.yaw)*axle,distance+Math.cos(park.yaw)*axle);
    suspension.pitch=Math.atan2(tyreHeight(bike.front)-tyreHeight(bike.rear),bike.front-bike.rear);
    positionBike(0);park.y=bike.root.position.y;traffic.reset(distance,rideSeed);
    walk.startWalking(foot,park,null,foot.yaw,foot.y);seat.onFoot(walker);wake.lie(seat.active);
    rideStatus='';
    setState('ride');
  }
  function togglePause() {
    if (state === 'ride') {
      setState('pause');
      go.focus({preventScroll:true});
    } else if (state === 'pause' && !go.disabled) setState('ride');
  }
  go.addEventListener('click',() => state === 'intro' ? begin() : togglePause());
  pauseButton.addEventListener('click',togglePause);
  byId('home').addEventListener('click',() => {
    wake.clear();
    traffic.cars.length=0;
    distance=startDistance;
    rideSeed=Math.floor(Math.random()*0x100000000);
    world.update(distance,rideSeed);
    returnToRoad();
    cruise=true;
    cruiseTarget=50/3.6;
    wheelTravelTotal=rearWheelTravel=look=0;
    skidTrail.clear();
    bike.fork.rotation.y=bike.root.rotation.x=0;
    camHeight=2.50;
    camBehind=5.55;
    setText(statusLabel,'');
    setState('intro');
    go.focus({preventScroll:true});
  });
  function toggleCruise() {
    cruise=!cruise;
    if (cruise) cruiseTarget=clamp(speed,9.0,ROAD_TOP_SPEED);
  }
  cruiseButton.addEventListener('click',toggleCruise);
  window.addEventListener('blur',() => pressed.clear());
  document.addEventListener('visibilitychange',() => {
    resetFrameTime();
    if (document.hidden){pressed.clear();radio.hearBeach(Infinity);}
    surf.setActive(!document.hidden && state==='ride' && walk.mode!=='bike');
  });
  const canPunch=()=>canLookOnFoot() && !walk.jump.airborne && !combat.busy &&
    !walk.lounger && !rising && !pickup && !currentSluice()?.work;
  function punch(){if(canPunch()){wake.dropBottle();combat.punch();}}
  let clickStart;
  const gameCanvas=renderer.domElement;
  gameCanvas.addEventListener('pointerdown',e=>{
    if(e.button===0 && canPunch())clickStart={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  gameCanvas.addEventListener('pointermove',e=>{
    if(clickStart?.id===e.pointerId && Math.hypot(clickStart.x-e.clientX,clickStart.y-e.clientY)>5)clickStart=null;
  });
  gameCanvas.addEventListener('pointercancel',()=>{clickStart=null;});
  gameCanvas.addEventListener('pointerup',e=>{
    if(clickStart?.id===e.pointerId && e.button===0 && Math.hypot(clickStart.x-e.clientX,clickStart.y-e.clientY)<=5)punch();
    clickStart=null;
  });
  window.addEventListener('keydown',(event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if(photo.active){photo.keydown(event);return;}
    if(event.code==='KeyF' && canUseBeachRadio()){
      if(!event.repeat)radio.toggleBeach();event.preventDefault();return;
    }
    if(state==='ride' && wake.active && event.code!=='Escape'){
      if(event.code==='KeyE' && !event.repeat)wake.stand();
      else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyI','KeyJ','KeyK','KeyL'].includes(event.code))pressed.add(event.code);
      if(event.code!=='Tab' && event.code!=='Enter' && event.code!=='Space')event.preventDefault();
      return;
    }
    if(state==='ride' && event.code==='KeyP' && !event.repeat){photo.open();event.preventDefault();return;}
    if (event.code === 'Escape' && !event.repeat) {
      if (!music.hidden) {
        showMusic(false);
      } else if (!helpSheet.hidden) {
        showHelp(false);
        help.focus();
      } else if (state !== 'intro') togglePause();
      event.preventDefault();
      return;
    }
    if(event.code==='KeyM' && !event.repeat) {
      showMusic(music.hidden);
      event.preventDefault();
      return;
    }
    if (state !== 'ride' || event.target instanceof HTMLInputElement) return;
    if(event.code==='KeyF' && canPunch()){if(!event.repeat)punch();event.preventDefault();return;}
    if(event.code==='Space' && music.hidden && helpSheet.hidden && walk.mode!=='seated' &&
      (!event.target.closest?.('button') || (walk.mode==='bike' && bikeThrottle()))){
      event.preventDefault();
      if(currentSluice()?.work || combat.busy)return;
      if(walk.mode==='bike')pressed.add('Space');
      else if(!event.repeat && !rising)walk.leap(Number(key('KeyW','ArrowUp'))-Number(key('KeyS','ArrowDown')),key('ShiftLeft','ShiftRight'));
      return;
    }
    if((walk.mode==='bike' || walk.mode==='foot') && (event.code==='ShiftLeft' || event.code==='ShiftRight')){
      pressed.add(event.code);
      return;
    }

    if(event.code==='KeyE' && !event.repeat && music.hidden){shoreAction();event.preventDefault();return;}
    if (event.code === 'KeyV' && walk.mode!=='seated' && walk.mode!=='down' && !rising && !pickup && !event.repeat && music.hidden) {
      if(!walk.site?.interior || !withinArea(walk.x,walk.s,walk.site.interior))
        selectRideCamera(rideViews[(rideViews.indexOf(rideCamera)+1)%rideViews.length]);
      event.preventDefault();
      return;
    }
    if (walk.mode==='seated' && !music.hidden && drivingKeys.has(event.code))return;
    if (drivingKeys.has(event.code) || (headKeys.has(event.code) && canLookOnFoot())) {
      pressed.add(event.code);
      event.preventDefault();
    }
    if (event.code === 'KeyR' && !event.repeat) {
      returnToRoad();
      event.preventDefault();
    }
    if (event.code === 'KeyC' && walk.mode==='bike' && !event.repeat) {
      toggleCruise();
      event.preventDefault();
    }
  });
  window.addEventListener('keyup',event=>{pressed.delete(event.code);photo.keyup(event.code);});

  function physics(dt) {
    if (dt<=0) return;

    const accelerate = bikeThrottle();
    const boost = accelerate && shiftHeld();
    const brake = key('KeyS','ArrowDown');
    const surface = surfaceAt(lateral,distance,bike.root.position.y);
    const sand = surface==='Песок' || surface==='Мелководье';
    const film=cinemaStation(distance);
    const roadPace=surface==='Асфальт' || (surface==='Гравий' && cinemaLot(lateral,film)>=0);
    const roadLimit = boost ? ROAD_BOOST_SPEED : ROAD_TOP_SPEED;
    const sandLimit = boost ? SAND_BOOST_SPEED : SAND_TOP_SPEED;
    const maxSpeed = sand ? sandLimit : roadPace ? roadLimit : 16;
    const entrySpeed=speed;
    const yaw=bike.root.rotation.y,roadYaw=roadHeading(distance);
    const yawInput = Number(key('KeyD','ArrowRight'))-Number(key('KeyA','ArrowLeft'));
    steer = updateSteering(steer,yawInput,speed,dt);
    contactTime=Math.max(0,contactTime-dt);
    const wantsDrift=pressed.has('Space') && accelerate && yawInput!==0 && !brake && music.hidden;
    driftBraking=wantsDrift && !jump.airborne && !obstructed && contactTime===0 && (driftBraking || speed>=4);

    if (jump.airborne) {
      if (brake) cruise=false;
    } else if (driftBraking) {
      cruise=false;
      brakeHeldAtRest=0;
      speed=Math.max(0,speed-(4.4+.12*speed)*dt);
    } else if (brake) {
      cruise=false;
      speed=Math.max(0,speed-dt*(sand ? 7 : 8.4+Math.max(0,speed-30)*.18));
      brakeHeldAtRest = speed<.025 ? brakeHeldAtRest+dt : 0;
    } else {
      brakeHeldAtRest=0;
      if ((sand || roadPace) && speed>maxSpeed && (accelerate || cruise)) {
        speed=Math.max(maxSpeed,speed-SPEED_LIMIT_DECELERATION*dt);
      } else if (accelerate && (!obstructed || contactTime===0)) {
        const acceleration=(sand ? 3.3 : 4.25)*(boost ? 1.5 : 1);
        if (speed<maxSpeed) speed=Math.min(maxSpeed,speed+dt*acceleration);
        else speed=damp(speed,maxSpeed,1.6,dt);
        if (cruise && !boost) cruiseTarget=Math.min(ROAD_TOP_SPEED,Math.max(cruiseTarget,speed));
      } else if (cruise) {
        const cruising=damp(speed,Math.min(cruiseTarget,maxSpeed),sand ? 1.22 : .68,dt);
        speed=sand || roadPace ? Math.max(speed-SPEED_LIMIT_DECELERATION*dt,cruising) : cruising;
      } else {
        speed=Math.max(0,speed-dt*(sand ? 1.45 : .68));
      }
    }

    reversing=brake && speed<.025 && (reversing || obstructed || brakeHeldAtRest>=.25);
    reverseSpeed=reversing ? damp(reverseSpeed,1.60,5.1,dt) : 0;

    const travelYaw=yaw+driftSlip;
    const turnSpeed=accelerate && !brake && !driftBraking && yawInput!==0 && !jump.airborne ? 2.5 : 0;
    const limit=edgeSpeedLimit(distance,lateral,travelYaw,reversing?-1:1,turnSpeed);
    if(!jump.airborne){
      if(reversing)reverseSpeed=Math.min(reverseSpeed,limit);
      else if(speed>limit){
        // Turning abruptly towards the limit mustn't cut the throttle speed in one frame.
        const reduced=Math.min(speed,Math.max(limit,entrySpeed-12*dt));
        lateralVelocity*=reduced/speed;
        speed=reduced;
      }
    }
    const signedSpeed=reversing ? -reverseSpeed : speed;
    const facing=-yaw-roadYaw;
    const advance=signedSpeed*Math.cos(travelYaw)*dt;
    const centerShift=roadCenter(distance+advance)-roadCenter(distance);
    const lateralGoal=-signedSpeed*Math.sin(travelYaw);
    if (!jump.airborne) {
      const grip=10+8*(1-clamp(Math.abs(signedSpeed)/5,0,1));
      // A fresh pull-away starts in the direction of the wheels, even along a curved shore.
      lateralVelocity=signedSpeed===0 || (entrySpeed===0 && !reversing)
        ? lateralGoal : damp(lateralVelocity,lateralGoal,grip,dt);
    }
    const shift=lateralVelocity*dt-centerShift;
    const startS=distance;
    const movement=moveBike(distance,lateral,advance,shift,yaw,blocked);
    const traveled=movement.distance-distance;
    const sideTravel=movement.lateral-lateral+roadCenter(movement.distance)-roadCenter(distance);
    const x=roadCenter(distance)+lateral;
    let impact=world.posts.sweep(x,distance,x+sideTravel,movement.distance,yaw,bike.profile,bike.root.position.y,signedSpeed);
    if(world.strikeBicycles(x,distance,x+sideTravel,movement.distance,yaw,bike.profile,bike.root.position.y))impact*=.90;
    if(impact<1){
      speed*=impact;
      reverseSpeed*=impact;
      lateralVelocity*=impact;
      cruise=false;
    }
    distance=movement.distance;
    lateral=movement.lateral;
    const travel=Math.hypot(traveled,sideTravel);
    const wheelTravel=Math.sign(signedSpeed)*travel;
    // At the very end of the runout the rider can walk the bike around.
    // This steering allowance doesn't add linear speed or spin the wheels.
    const walkTurn=turnSpeed>0 && (limit<turnSpeed || movement.hitEdge) && !movement.hitFront && !movement.hitSide;
    const steeringTravel=walkTurn ? Math.max(wheelTravel,turnSpeed*dt) : wheelTravel;
    const turnInput=steer*turnGain(speed);
    if (!jump.airborne) {
      const nextSlip=updateDriftSlip(driftSlip,driftBraking ? steer : 0,speed,dt);
      // On entry the tail swings out while momentum carries the bike forward.
      // On release the tyres pull the path back towards the chassis.
      const swing=Math.abs(nextSlip)>Math.abs(driftSlip) ? 1 : .22;
      const turn=steeringAfterTravel(yaw,turnInput,steeringTravel,Math.abs(signedSpeed));
      const nextYaw=turn-(nextSlip-driftSlip)*swing*Math.min(1,travel/(4*dt));
      if (nextYaw===yaw || !blocked(roadCenter(distance)+lateral,distance,nextYaw)) {
        bike.root.rotation.y=nextYaw;
        driftSlip=nextSlip;
      } else if (!driftBraking) driftSlip=nextSlip;
    }
    // moveBike resolves along and across the road. At a driveway those axes
    // can trade places relative to the bike's actual direction of travel.
    const acrossRoad=Math.abs(shift)>Math.abs(advance);
    const hitAhead=acrossRoad ? movement.hitSide : movement.hitFront;
    const scrape=acrossRoad ? movement.hitFront : movement.hitSide;
    const aheadContact=acrossRoad ? movement.sideObstacle : movement.frontObstacle;
    const sideContact=acrossRoad ? movement.frontObstacle : movement.sideObstacle;
    const touched=aheadContact?.kind==='resident'?aheadContact:sideContact?.kind==='resident'?sideContact:null;
    const personAhead=aheadContact?.kind==='resident' && hitAhead;
    if(signedSpeed>CRASH_SPEED && (movement.hitFront || movement.hitSide)){
      const px=roadCenter(distance)+lateral,vx=(shift+centerShift)/dt,vs=advance/dt;
      for(const contact of [aheadContact,sideContact]){
        const hard=crashImpact(contact,px,distance,vx,vs,signedSpeed);
        if(!hard)continue;
        if(contact.kind==='resident'){
          combat.releaseResident(contact);
          world.contacts.knockDown(contact,hard,blocksResident);
        }
        startFall(hard);return;
      }
    }
    if(touched){
      const started=world.contacts.bump(touched,{x,s:startS},shift+centerShift,advance,Math.abs(signedSpeed),blocksResident);
      if(started){
        const drag=.95-.40*touched.reaction.directness;
        speed*=drag;reverseSpeed*=drag;lateralVelocity*=drag;cruise=false;
      }
    }
    if (movement.hitSide) lateralVelocity*=.36;
    if (scrape) contactTime=.22;
    const frontCar=aheadContact?.body ? aheadContact : null;
    const sideCar=sideContact?.body ? sideContact : null;
    const followingCar=frontCar && frontCar.direction*Math.cos(facing)>.5;
    trafficNoteTime=Math.max(0,trafficNoteTime-dt);
    if (frontCar || sideCar) {
      trafficNoteTime=.9;
      trafficNote=frontCar ? (followingCar ? 'Машина впереди' : 'Встречная машина · S назад') : 'Боковое касание';
      if (!frontCar) speed*=Math.exp(-.8*dt);
    }
    if(movement.hitEdge){
      lateralVelocity=speed=reverseSpeed=0;
      cruise=false;
      obstructed=false;
    } else if (personAhead) {
      // The solid footprint stops forward travel until the first sidestep clears the wheel.
      if(aheadContact.reaction?.directness>.65)speed=Math.min(speed,4.2);
      obstructed=travel<.001;contactTime=.14;
    } else if (hitAhead && !reversing) {
      speed=followingCar ? Math.min(speed,frontCar.speed) : 0;
      lateralVelocity=0;
      cruise=false;
      obstructed=speed<.025;
      contactTime=.25;
    } else if (travel>.00001) obstructed=false;

    wheelTravelTotal-=wheelTravel;
    rearWheelTravel-=wheelTravel*(driftBraking ? .12 : 1);
    if (movement.hitEdge || hitAhead) { driftSlip=0; driftBraking=false; }
    shownSpeed=reversing || personAhead ? Math.abs(wheelTravel)/dt : speed;
    if (reversing) rideStatus=travel>.001 || !hitAhead ? 'Назад' : 'Зажато · R на дорогу';
    else if (trafficNoteTime>0) rideStatus=trafficNote;
    else if (obstructed) rideStatus='Препятствие · S назад · R на дорогу';
    else rideStatus='';
  }

  function updateRideHUD() {
    const kmh=Math.round(shownSpeed*3.6);
    if(speedLabel.textContent!==String(kmh)) {
      setText(speedLabel,String(kmh));
      needle.setAttribute('transform',`rotate(${-135+1.5*clamp(kmh,0,180)} 88 83)`);
    }
    if(cruiseButton.getAttribute('aria-pressed')!==String(cruise)) {
      cruiseButton.setAttribute('aria-pressed',String(cruise));
      setText(cruiseLabel,cruise?'Круиз вкл':'Круиз выкл');
    }
    setText(statusLabel,rideStatus);
    statusLabel.hidden=!rideStatus;
  }

  function positionBike(dt) {
    const x=roadCenter(distance)+lateral, yaw=bike.root.rotation.y;
    const surface=surfaceAt(lateral,distance,bike.root.position.y);
    const canLaunch=dt>0 && !reversing && !obstructed && contactTime===0 && (surface==='Песок' || surface==='Гравий') && speed<edgeSpeedLimit(distance,lateral,yaw+driftSlip,1);
    const wasAirborne=jump.airborne;
    suspension.step(dt,bike,world,x,distance,yaw,bike.lean.rotation.z,speed,canLaunch);
    bike.root.rotation.x=suspension.pitch;
    bike.root.position.set(x,suspension.height,0);
    if (driftBraking && Math.abs(driftSlip)>.10 && !jump.airborne) {
      const rearX=x-Math.sin(yaw)*bike.rear,rearS=distance+Math.cos(yaw)*bike.rear;
      const ground=world.rideHeightAt(rearX,rearS,bike.root.position.y);
      const tyreHeight=suspension.height+bike.rear*Math.sin(suspension.pitch);
      if (ground>WATER_LEVEL && Math.abs(tyreHeight-ground)<.12) skidTrail.contact(rearX,ground,rearS,rideTime);
      else skidTrail.lift();
    } else skidTrail.lift();
    if (wasAirborne && !jump.airborne) {
      landingAge=0;
      landingSpeed=Math.min(3.6,jump.impactSpeed);
    }
    landingAge=Math.min(1,landingAge+dt);
  }

  function stepRide(dt) {
    rideTime+=dt;wake.settleBottle(dt);
    world.prepareSimulation(walk.mode==='bike'?distance:walk.s,rideSeed,rideTime);
    const sluice=currentSluice();
    sluice?.advanceTo(rideTime);
    const rider={s:distance,lateral,y:bike.root.position.y,yaw:bike.root.rotation.y,profile:bike.profile,speed:reversing?-reverseSpeed:speed};
    const pedestrian=walk.mode==='bike'?null:walk;
    const busHit=world.stepTown(dt,rider,pedestrian,traffic.cars,world.signalClearance);
    const carHit=traffic.step(dt,rider,pedestrian,world.trafficClearance,world.trafficSpawnBlocked);
    const bikeBody={x:roadCenter(distance)+lateral,s:distance,yaw:rider.yaw,profile:bike.profile,y:bike.root.position.y};
    if(!pedestrian && speed>CRASH_SPEED && (busHit || carHit)){
      const vs=speed*Math.cos(rider.yaw+driftSlip);
      const impact=crashImpact(busHit??carHit,bikeBody.x,distance,lateralVelocity,vs,speed);
      if(impact)startFall(impact);
    }
    world.contacts.step(dt,rideTime,bikeBody,walk.mode==='bike'?null:walk,blocksResident);
    if(crash.active){
      stepFall(dt);
    }else if(rising){
      rising.age+=dt;rising.pose(Math.min(1,rising.age/GET_UP_TIME));
      if(rising.age>=GET_UP_TIME){rising=null;syncShoreMode();}
    }else if(pickup){
      const result=pickup.step(dt);
      distance=pickup.originS-bike.root.position.z;lateral=bike.root.position.x-roadCenter(distance);
      if(result==='blocked'){
        walk.park.pickupNotice={text:'Подход занят',until:rideTime+1.6};
        pickup=null;walk.mode='foot';walk.velocity=0;walk.gait.reset(walk);syncShoreMode();
      }else if(result==='dismounted'){
        pickup=null;walker.rotation.set(0,walk.yaw,0,'YXZ');syncShoreMode();
      }else if(result==='mounted'){
        pickup=null;walk.reset();walker.rotation.set(0,0,0);
        seat.finishPickup(bike.fork.rotation.y,look);bike.root.position.z=0;
        camYaw=bike.root.rotation.y;syncShoreMode();
      }
    }else if(walk.lounger){
      const event=walk.stepLounger(dt);
      if(event==='lower'){
        entryEye.copy(camera.position);entryAim.copy(camAim);entryCameraS=walk.s;
        wake.sit(seat.active);
        seatView.reset(walk.site.seat.viewYaw,walk.site.seat.viewPitch);
      }
      if(event==='seated')seatedSince=rideTime;
      if(event)syncShoreMode();
    }else if(walk.mode==='foot' && !wake.active){
      const forward=Number(key('KeyW','ArrowUp'))-Number(key('KeyS','ArrowDown'));
      const turn=Number(key('KeyD','ArrowRight'))-Number(key('KeyA','ArrowLeft'));
      if(!combat.busy && !sluice?.operate(walk,dt))walk.move(forward,turn,dt,key('ShiftLeft','ShiftRight'));
    }else if(walk.mode==='bike'){
      physics(dt);
      if(!crash.active)positionBike(dt);
    }
    const fighting=walk.mode==='foot' && !wake.active && !walk.lounger && !rising && !pickup && !sluice?.work;
    combat.tick(dt,rideTime,fighting?seat.active?.model:null,mounted?.rider.id);
    world.posts.step(dt);
    const leanLimit=.42*Math.min(speed/18,1);
    const turnInput=steer*turnGain(speed);
    const leanDirection=contactTime>0 ? 0 : -turnInput*leanLimit;
    if(walk.mode==='bike')bike.lean.rotation.z=damp(bike.lean.rotation.z,leanDirection,6.2,dt);
    const forkLimit=.205+.120/(1+speed*.16);
    if(!crash.active && !walk.park?.fallen)bike.fork.rotation.y=damp(bike.fork.rotation.y,-forkLimit*turnInput+.70*driftSlip,6.1,dt);
    look=damp(look,-.19*steer,3.1,dt);
  }

  function ridingView(eye,aim,yaw,chaseHeight){
    const nx=Math.sin(yaw),nz=Math.cos(yaw);
    if(rideCamera==='first'){
      bike.lean.localToWorld(eye.copy(seat.cockpitEye));
      eye.y-=landingSpeed*landingAge*Math.exp(-16*landingAge);
      const pitch=bike.root.rotation.x*.48-.235;
      aim.set(eye.x-nx,eye.y+Math.tan(pitch),eye.z-nz);
      return;
    }
    const {x,z}=bike.root.position,offset=rideCamera==='offset';
    const shoulder=offset?.72:0,aimSide=offset?-1.92:0;
    eye.set(x+nx*camBehind+nz*shoulder,camHeight,z+nz*camBehind-nx*shoulder);
    aim.set(x-nx*9.8+nz*aimSide,(offset?1.93:.62)+speed*.011+chaseHeight,z-nz*9.8-nx*aimSide);
  }

  function frame(ms) {
    const frameDt=Math.max(0,(ms-previousTime)/1000);
    previousTime=Math.max(ms,previousTime);
    const dt=Math.min(frameDt,.2);
    if(photo.active){
      photo.frame(dt);
      requestAnimationFrame(frame);
      return;
    }
    timeUniform.value+=dt;
    sky.material.uniforms.cloudDrift.value=.014*Math.sin(timeUniform.value*.009);
    if(state==='ride' && !document.hidden){
      rideClock.advance(frameDt,stepRide);
      // Sample the gaze and the wake-up pose on each rendered frame, including
      // refreshes between two fixed physics steps.
      if(wake.active){
        const dx=Number(key('ArrowLeft','KeyJ'))-Number(key('ArrowRight','KeyL'));
        const dy=Number(key('ArrowUp','KeyI'))-Number(key('ArrowDown','KeyK'));
        if(wake.advance(dt,dx,dy)){seat.onFoot(walker);pressed.clear();syncShoreMode();}
      }else if(walk.mode==='seated'){
        const dx=Number(key('KeyA','ArrowLeft'))-Number(key('KeyD','ArrowRight'));
        const dy=Number(key('KeyW','ArrowUp'))-Number(key('KeyS','ArrowDown'));
        seatView.update(dt,dx,dy);
      }else if(walk.mode==='foot' && !rising && !pickup){
        headView.update(dt,Number(pressed.has('KeyJ'))-Number(pressed.has('KeyL')),Number(pressed.has('KeyI'))-Number(pressed.has('KeyK')));
      }
      if(walk.mode==='bike'){
        updateRideHUD();
        engine.update(reversing?reverseSpeed:speed,bikeThrottle());
        seat.pose(bike.fork.rotation.y,look);
      }else{
        radio.distance(Math.min(Math.hypot(walk.x-walk.park.x,walk.s-distance),world.radioWindowDistance(walk.x,walk.s)));
        const sluice=currentSluice();
        const flow=sluice?.current ? sluice.current/(1+(Math.hypot(walk.x-sluice.site.x-gate.x,walk.s-sluice.site.start-gate.q)/5)**2) : 0;
        surf.update(walk.x-roadCenter(walk.s)-shoreOffset(walk.s),flow);
      }
      updateDistrict();
      for(const {wheel,radius,axle} of bike.wheels)wheel.rotation.x=(axle===bike.rear?rearWheelTravel:wheelTravelTotal)/radius;
    }
    const center=roadCenter(distance), x=center+lateral;
    const viewerX=walk.mode==='bike'?x:walk.x, viewerS=crash.active?.originS??pickup?.originS??(walk.mode==='bike'?distance:walk.s);
    // Keep the scene centred along the coast on the player. The parked bike
    // keeps its simulation distance while scenery streams around the walker.
    travel.value=viewerS;wake.position(viewerS);
    skidTrail.draw(viewerS,rideTime);
    combat.setOrigin(viewerS);
    world.update(viewerS,rideSeed,viewerX,rideTime,walk.mode==='down'?walk.s:viewerS);
    bike.root.position.z=viewerS-distance;
    if(state==='ride' && !document.hidden)radio.hearBeach(wake.radioDistance(viewerX,viewerS));
    if(walk.mode==='foot' && !walk.lounger)walk.site=wake.seatAt(walk.x,walk.s)??world.walkSiteAt(walk.x,walk.s);
    updateShoreHUD(x);
    const y=bike.root.position.y,ground=world.rideHeightAt(x,distance,y);
    contactShadow.position.set(x+.16,world.rideHeightAt(x+.16,distance-.16,y)+.016,bike.root.position.z+.16);
    contactShadow.rotation.set(-Math.PI/2+bike.root.rotation.x,0,bike.root.rotation.y);
    contactShadow.material.opacity=.70/(1+jump.clearance);

    // Follow the full dune height but only part of the bike's airborne motion.
    const chaseHeight=ground+.55*(y-ground);
    camHeight=damp(camHeight,2.54+chaseHeight+speed*.009,4.6,dt);
    camBehind=damp(camBehind,5.34+speed*.037,3.1,dt);
    const followYaw=crash.active?.viewYaw??(bike.root.rotation.y+(camera.userData.cockpit?0:.70*driftSlip));
    camYaw=damp(camYaw,followYaw,9,dt);
    if(state==='intro') {
      camera.position.set(x+1.94,y+2.05,-3.42);
      camAim.set(x,y+.85,-.08);
    } else if(wake.active){
      walker.visible=false;wake.view(camera.position,camAim);
    } else if(crash.active){
      const hip=crash.active.rag.hip,back=4.8,side=2.2;
      const nx=Math.sin(camYaw),nz=Math.cos(camYaw);
      const cx=hip.x+back*nx+side*nz,cz=hip.z+back*nz-side*nx;
      camera.position.lerp(followAnchor.set(cx,Math.max(hip.y+1.55,world.rideHeightAt(cx,viewerS-cz,hip.y)+.65),cz),1-Math.exp(-7*dt));
      camAim.copy(hip);camAim.y+=.17;
    } else if(pickup && !pickup.dismounting){
      walker.visible=true;
      const t=T.MathUtils.smoothstep(pickup.age,0,1.10);
      const back=pickup.cameraReturn;
      const initial=Math.atan2(pickup.eye.x-x,pickup.eye.z-bike.root.position.z);
      const angle=pickup.yaw+pickup.side*.99;
      const arc=initial+Math.atan2(Math.sin(angle-initial),Math.cos(angle-initial))*t-pickup.side*.99*back;
      const radius=T.MathUtils.lerp(Math.hypot(pickup.eye.x-x,pickup.eye.z-bike.root.position.z),3.7,t);
      camera.position.set(x+Math.sin(arc)*radius,T.MathUtils.lerp(pickup.eye.y,y+1.65,t),bike.root.position.z+Math.cos(arc)*radius);
      camAim.set((walk.x+x)*.5,y+.77,(viewerS-walk.s+bike.root.position.z)*.5).lerp(pickup.aim,1-t);
      ridingView(mountEye,mountAim,pickup.yaw,chaseHeight);
      camera.position.lerp(mountEye,back);camAim.lerp(mountAim,back);
    } else if(walk.mode!=='bike'){
      const sitting=walk.mode==='seated';
      const seatPlace=walk.site?.seat;
      const floor=sitting?(walk.lounger?walk.jump.y:seatPlace.y):world.rideHeightAt(walk.x,walk.s,walk.jump.y);
      if(!pickup){
        walker.position.set(walk.x,sitting ? floor : walk.jump.y,0);
        walker.rotation.y=walk.yaw;
      }
      const standing=!sitting && !walk.jump.airborne;
      if(sitting && walk.site===wake.site)wake.rest(seat.active,walk.lounger?.phase==='lower'?0:rideTime-seatedSince,walk.lounger?.progress);
      else if(!pickup && !rising && !combat.posing)seat.step(walk,standing ? walk.jump.y : floor,standing ? walk.footGround : world.rideHeightAt,headView,wake.carrying);
      const sluice=currentSluice();
      if(sluice?.weight>0 && walk.mode==='foot')seat.crank(sluice.site.x+gate.x,gate.wheelY,walk.s-sluice.site.start-gate.wheelQ,-sluice.value*wheelTurns*Math.PI*2,sluice.weight);
      const interior=walk.site?.interior;
      const inside=interior && withinArea(walk.x,walk.s,interior);
      const eyeView=!rising && !sitting && (rideCamera==='first' || inside);
      walker.visible=!eyeView || (pickup?.handling??0)>1.65;
      const yaw=sitting?seatView.yaw:(pickup?.yaw??walk.yaw)+headView.yaw;
      const nx=Math.sin(yaw),nz=Math.cos(yaw);
      if(eyeView){
        camera.position.set(walk.x,walker.position.y+1.61,walker.position.z);
        if(pickup){
          seat.active.model.getObjectByName('Bip01_Head').getWorldPosition(followAnchor);
          followAnchor.x-=.09*nx;followAnchor.z-=.09*nz;followAnchor.y+=.08;
          camera.position.lerp(followAnchor,T.MathUtils.smoothstep(pickup.handling,1.40,1.95));
        }else if(combat.posing){
          combat.head.getWorldPosition(followAnchor);
          camera.position.lerp(followAnchor,combat.busy ? .95 : .67);
          camera.position.y=Math.max(floor+.16,camera.position.y+.043);
          camera.position.x-=.055*nx;camera.position.z-=.055*nz;
        }
        camAim.set(camera.position.x-nx,camera.position.y+Math.tan(headView.pitch-(combat.posing?.14:Math.atan(.08))),camera.position.z-nz);
      }else if(sitting && seatPlace.room){
        // Keep the entire orbit inside the cottage, clear of the wall furniture and ceiling.
        const room=seatPlace.room,back=2.25*Math.cos(seatView.pitch);
        const cx=clamp(walk.x+nx*back,room.left+.22,room.right-.63);
        const cs=clamp(walk.s-nz*back,room.front+.22,room.back-.58);
        const eye=clamp(1.17+2.25*Math.sin(seatView.pitch),.97,1.85);
        camera.position.set(cx,floor+eye,viewerS-cs);
        camAim.set(walk.x,floor+.76,walker.position.z);
      }else{
        const rear=sitting?(1+Math.cos(yaw-.96))*.5:0;
        const back=sitting?2.65*Math.cos(seatView.pitch):3.4;
        const shoulder=sitting?.16+.41*rear:(rideCamera==='offset'?.78:0);
        const aimSide=sitting?shoulder:(rideCamera==='offset'?-.24:0);
        const ahead=sitting?.72*rear:2;
        const cx=walk.x+nx*back+nz*shoulder;
        const cz=walker.position.z+nz*back-nx*shoulder;
        const eye=sitting?1.10+2.65*Math.sin(seatView.pitch):1.80-1.65*Math.sin(headView.pitch);
        const followLift=(walker.position.y-floor)*.32;
        camera.position.set(cx,Math.max(floor+eye+followLift,world.rideHeightAt(cx,viewerS-cz,walker.position.y)+.45),cz);
        const aimHeight=1.05+(sitting?0:2.6*Math.sin(headView.pitch));
        camAim.set(walk.x-nx*ahead+nz*aimSide,floor+aimHeight+followLift,walker.position.z-nz*ahead-nx*aimSide);
      }
      if(pickup){
        const leave=T.MathUtils.smoothstep(pickup.age,0,1.10);
        camera.position.lerp(pickup.eye,1-leave);
        camAim.lerp(pickup.aim,1-leave);
      }else if(rising){
        const t=T.MathUtils.smoothstep(rising.age,.25,GET_UP_TIME);
        camera.position.lerp(rising.eye,1-t);
        camAim.lerp(rising.aim,1-t);
      }
      if(sitting && walk.lounger){
        const keep=1-T.MathUtils.smoothstep(walk.lounger.progress,0,1);
        const toX=entryEye.x-walk.x,toZ=entryEye.z+walk.s-entryCameraS;
        const fromX=camera.position.x-walk.x,fromZ=camera.position.z;
        const fromYaw=Math.atan2(fromX,fromZ),arc=Math.atan2(toX,toZ)-fromYaw;
        const yaw=fromYaw+Math.atan2(Math.sin(arc),Math.cos(arc))*keep;
        const radius=T.MathUtils.lerp(Math.hypot(fromX,fromZ),Math.hypot(toX,toZ),keep);
        camera.position.set(walk.x+radius*Math.sin(yaw),T.MathUtils.lerp(camera.position.y,entryEye.y,keep),radius*Math.cos(yaw));
        camAim.lerp(entryAim,keep);camAim.z+=(walk.s-entryCameraS)*keep;
        if(rideCamera==='first' && radius<.55)walker.visible=false;
      }
    } else ridingView(camera.position,camAim,camYaw,chaseHeight);
    if(state!=='intro' && walk.mode==='bike' && !camera.userData.cockpit && Math.abs(lateral)>ROAD)
      camera.position.y=Math.max(camera.position.y,surfaceHeightAt(camera.position.x,distance-camera.position.z,y)+.85);
    const externalView=crash.active || (walk.mode==='bike' ? !camera.userData.cockpit : walker.visible);
    camera.userData.closeToRider=false;
    if(state!=='intro' && externalView && !wake.active){
      const height=walk.mode==='bike'?y+1.48:
        walker.position.y+(walk.mode==='seated'?(walk.site.seat.cameraAnchorHeight??.90):1.55);
      if(pickup)followAnchor.set((walk.x+x)*.5,y+.85,viewerS-(walk.s+distance)*.5);
      else if(crash.active)followAnchor.copy(camAim);
      else followAnchor.set(viewerX,height,0);
      const nearHalfHeight=camera.near*Math.tan(T.MathUtils.degToRad(camera.fov/2));
      const clearance=.04+Math.hypot(camera.near,nearHalfHeight,nearHalfHeight*camera.aspect);
      const limit=world.cameraFraction(followAnchor.x,followAnchor.y,viewerS-followAnchor.z,camera.position.x-followAnchor.x,camera.position.y-followAnchor.y,followAnchor.z-camera.position.z,clearance);
      followFraction=Math.min(limit,damp(followFraction,limit,7,dt));
      camera.position.lerp(followAnchor,1-followFraction);
      if(camera.position.distanceToSquared(followAnchor)<.32**2){
        if(walk.mode==='bike')camera.userData.closeToRider=true;
        else walker.visible=false;
      }
    }else followFraction=1;
    if(combat.posing && !walker.visible && walk.mode==='foot'){
      walker.visible=true;camera.userData.closeToRider=true;
    }
    if(pickup && rideCamera==='first'){
      seat.active.model.getObjectByName('Bip01_Head').getWorldPosition(followAnchor);
      camera.userData.closeToRider=pickup.dismounting || camera.position.distanceToSquared(followAnchor)<.45**2 || pickup.cameraReturn>.95;
    }
    if(wake.blending){
      wake.blend(camera.position,camAim,state==='ride'?dt:0);
      if(camera.position.distanceTo(walker.position)<1.9)walker.visible=false;
      updateProjection();camera.fov=T.MathUtils.lerp(camera.fov,72,wake.blendWeight);camera.updateProjectionMatrix();
    }
    wake.applyGrip();
    camera.lookAt(camAim);
    if(camera.userData.cockpit) camera.rotateZ(bike.lean.rotation.z*.22);
    world.drawRoadUsers(traffic.cars,viewerS,rideTime,camera);
    sky.position.copy(camera.position);
    if(walk.mode!=='bike' || (viewerX>center+ROAD && townAt(viewerS)))placeSun(viewerX,0,viewerS);
    else placeSun(center,-9,viewerS);
    renderer.render(scene,camera);

    if(state==='ride' && !document.hidden && frameDt>0 && frameDt<.25 && rideTime>2){
      performanceTime += frameDt;
      frameCount++;
      if(performanceTime>=2.5){
        if(performanceTime/frameCount>.024 && quality>.78){
          quality=Math.max(.78,quality*.84);
          resize();
        }
        performanceTime=frameCount=0;
      }
    }
    requestAnimationFrame(frame);
  }

  renderer.domElement.addEventListener('webglcontextlost',event => {
    event.preventDefault();
    setState('pause');
    byId('fault').hidden=false;
  });
  renderer.domElement.addEventListener('webglcontextrestored',() => { byId('fault').hidden=true; });
  function suspendForPhoto(){
    showMusic(false);showHelp(false);pressed.clear();seatView.release();
    engine.setRiding(false);
  }
  const photoEye=new T.Vector3();
  photo=makePostcards({
    renderer,resize,suspend:suspendForPhoto,
    prepare(view){
      if(state!=='ride' || !mounted || wake.active)return null;
      suspendForPhoto();
      view.position.copy(camera.position);
      view.quaternion.copy(camera.quaternion);
      if(pickup){
        seat.active.model.getObjectByName('Bip01_Head').getWorldPosition(photoEye);
      }else if(crash.active){
        photoEye.copy(crash.active.rag.hip);
      }else if(walk.mode==='bike'){
        bike.lean.localToWorld(photoEye.copy(seat.cockpitEye));
      }else{
        const sitting=walk.mode==='seated';
        view.position.set(walk.x,walker.position.y+(sitting?1.13:1.61),0);
        view.rotation.set(sitting?seatView.pitch:headView.pitch-.14,sitting?seatView.yaw:walk.yaw+headView.yaw,0,'YXZ');
        photoEye.copy(view.position);
      }
      const place=walk.mode==='bike'?districtAt(distance,lateral):districtAt(walk.s,walk.x-roadCenter(walk.s));
      const light=document.body.dataset.sunset==='arcade'?'Малиновый закат':'Золотой час';
      return {place,light};
    },
    moveCamera(position,offset){
      const originS=crash.active?.originS??pickup?.originS??(walk.mode==='bike'?distance:walk.s);
      const steps=Math.max(1,Math.ceil(offset.length()/.4));
      const dx=offset.x/steps,dz=offset.z/steps;
      // Short sweeps follow the terrain and catch thin walls even during a fast dolly.
      for(let i=0;i<steps;i++){
        const s=originS-position.z;
        const floor=Math.max(WATER_LEVEL,world.rideHeightAt(position.x+dx,s-dz,position.y));
        const dy=Math.max(offset.y/steps,floor+.16-position.y);
        const fraction=world.cameraFraction(position.x,position.y,s,dx,dy,-dz,.12);
        // Stop just outside the contact so the next input can slide along the wall.
        const travel=fraction===1?1:Math.max(0,fraction-.002/Math.max(.002,Math.hypot(dx,dy,dz)));
        position.x+=dx*travel;position.y+=dy*travel;position.z+=dz*travel;
        if(fraction<1)break;
      }
    },
    draw(view){
      const originS=crash.active?.originS??pickup?.originS??(walk.mode==='bike'?distance:walk.s);
      const closeToHead=view.position.distanceToSquared(photoEye)<.55**2;
      view.userData.cockpit=camera.userData.cockpit && closeToHead;
      view.userData.closeToRider=walk.mode==='bike' && closeToHead;
      if(walk.mode!=='bike')walker.visible=!closeToHead;
      world.update(originS,rideSeed,view.position.x,rideTime,originS-view.position.z);
      world.drawRoadUsers(traffic.cars,originS,rideTime,view);
      sky.position.copy(view.position);
      renderer.render(scene,view);
    },
    leave(){pressed.clear();resetFrameTime();syncShoreMode();}
  });
  camYaw=bike.root.rotation.y=-roadHeading(distance);
  setState('intro');
  world.update(distance,rideSeed);
  positionBike(0);
  requestAnimationFrame(frame);
}

Promise.all([loadSceneryModels(),loadTownModels(),loadCoastalLight(),window.Ammo({wasmBinary}),loadWakeupModels()]).then(args=>run(...args)).catch(error=>{
  console.error(error);
  byId('go').disabled=true;
  byId('fault').hidden=false;
});
