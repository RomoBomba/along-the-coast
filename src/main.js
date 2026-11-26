import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeBike, makeContactShadow } from './bike.js';
import { riders, makeRiderSeat } from './riders.js';
import { makeWorld, makeSky, makeWater, sunset, fogColor } from './world.js';
import { roadCenter, districtAt } from './coastline.js';
import { FRONT_AXLE, REAR_AXLE, moveBike } from './collision.js';
import { surfaceAt } from './road-surface.js';

const byId = (id) => document.getElementById(id);
const setText = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const damp = (value,target,strength,dt) => T.MathUtils.damp(value,target,strength,dt);
const clamp = T.MathUtils.clamp;

const audio = byId('audio');
const track = byId('track');
const music = byId('music');
const musicButton = byId('music-control');
const mediaInput = byId('audio-files');
const previous = byId('previous');
const next = byId('next');
const play = byId('play');
const volume = byId('volume');
let playlist = [];
let selected = 0;
let audioURL = '';
let dropDepth = 0;

function showMusic(open) {
  music.hidden = !open;
  musicButton.setAttribute('aria-expanded',String(open));
}

function playAudio() {
  audio.play().catch((error) => {
    if (error.name === 'NotAllowedError') setText(track,'Нажми ▶, чтобы включить музыку.');
  });
}

function selectTrack(index, autoplay) {
  if (!playlist.length) return;
  selected = (index + playlist.length) % playlist.length;
  if (audioURL) URL.revokeObjectURL(audioURL);
  const file = playlist[selected];
  audioURL = URL.createObjectURL(file);
  audio.src = audioURL;
  setText(track,`${selected + 1} / ${playlist.length} · ${file.name}`);
  if (autoplay) playAudio();
}

function setPlaylist(files) {
  const supported = Array.from(files).filter((file) => file.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|aiff|webm)$/i.test(file.name));
  if (!supported.length) {
    setText(track,'Выбери аудиофайл, например MP3.');
    return;
  }
  playlist = supported;
  play.disabled = false;
  previous.disabled = next.disabled = playlist.length < 2;
  selectTrack(0,true);
}

function syncAudio() {
  const playing = !audio.paused;
  setText(play,playing ? 'Ⅱ' : '▶');
  play.setAttribute('aria-label',playing ? 'Приостановить музыку' : 'Воспроизвести');
}
musicButton.addEventListener('click',() => showMusic(music.hidden));
byId('close-music').addEventListener('click',() => { showMusic(false); musicButton.focus(); });
byId('choose-music').addEventListener('click',() => mediaInput.click());
mediaInput.addEventListener('change',() => {
  if (mediaInput.files.length) setPlaylist(mediaInput.files);
  mediaInput.value = '';
});
play.addEventListener('click',() => audio.paused ? playAudio() : audio.pause());
previous.addEventListener('click',() => selectTrack(selected - 1,!audio.paused));
next.addEventListener('click',() => selectTrack(selected + 1,!audio.paused));
audio.addEventListener('ended',() => selectTrack(selected + 1,true));
audio.addEventListener('play',syncAudio);
audio.addEventListener('pause',syncAudio);
audio.addEventListener('error',() => {
  if (playlist[selected]) setText(track,`Этот файл не удалось воспроизвести · ${playlist[selected].name}`);
});
audio.volume = Number(volume.value);
volume.addEventListener('input',() => {audio.volume = Number(volume.value);});
const dropNotice = byId('drop-notice');
const hasFiles = (event) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
window.addEventListener('dragenter',(event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  dropDepth++;
  dropNotice.hidden = false;
});
window.addEventListener('dragover',(event) => { if (hasFiles(event)) event.preventDefault(); });
window.addEventListener('dragleave',() => {
  dropDepth = Math.max(0,dropDepth - 1);
  if (!dropDepth) dropNotice.hidden = true;
});
window.addEventListener('drop',(event) => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  dropDepth = 0;
  dropNotice.hidden = true;
  showMusic(true);
  setPlaylist(event.dataTransfer.files);
});

function run() {
  const renderer = new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.10;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  byId('game').appendChild(renderer.domElement);

  const camera = new T.PerspectiveCamera(49,1,.065,2200);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(fogColor,.00695);
  const travel = {value:0};
  const timeUniform = {value:0};
  const sky = makeSky();
  scene.add(sky, makeWater(travel,timeUniform));
  const world = makeWorld(scene,travel);
  const bike = makeBike();
  const seat = makeRiderSeat(bike);
  let look = 0;
  const contactShadow = makeContactShadow();
  bike.root.rotation.order = 'YXZ';
  scene.add(bike.root,contactShadow);
  scene.add(new T.HemisphereLight('#e7e6ed','#a59581',1.05));

  const envMap = new T.PMREMGenerator(renderer);
  const environment = new RoomEnvironment();
  scene.environment = envMap.fromScene(environment,.045).texture;
  scene.environmentIntensity = .31;
  environment.dispose();
  envMap.dispose();

  const sunLight = new T.DirectionalLight('#ffd3ac',2.44);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024,1024);
  sunLight.shadow.camera.left = -28;
  sunLight.shadow.camera.right = 28;
  sunLight.shadow.camera.top = 20;
  sunLight.shadow.camera.bottom = -19;
  sunLight.shadow.camera.near = 53;
  sunLight.shadow.camera.far = 149;
  sunLight.shadow.bias = -.00018;
  sunLight.shadow.normalBias = .036;
  sunLight.shadow.radius = 1.2;
  scene.add(sunLight,sunLight.target);
  const sunVector = sunset.clone().multiplyScalar(95);

  const intro = byId('intro');
  const pause = byId('pause');
  const pauseButton = byId('pause-control');
  const district = byId('district');
  const hud = byId('hud');
  const speedLabel = byId('speed');
  const rideHints = byId('ride-hints');
  const statusLabel = byId('ride-status');
  const startButton = byId('start');
  const resumeButton = byId('resume');
  let state = 'intro';
  let distance = 6.5;
  let speed = 0;
  let cruise = true;
  let obstructed = false;
  let brakeHeldAtRest = 0;
  let reversing = false;
  let reverseSpeed = 0;
  let turnHeading = 0;
  let contactTime = 0;
  let cruiseTarget = 50 / 3.6;
  let lateral = .80;
  let lateralVelocity = 0;
  let wheelRotation = 0;
  let steer = 0;
  let camLateral = 0;
  let camHeight = 2.50;
  let camBehind = 5.55;
  let framing = 1;
  let driveTime = 0;
  let quality = Math.min(1.5,window.devicePixelRatio || 1);
  let performanceTime = 0;
  let frameCount = 0;
  let renderCost = 0;
  const pressed = new Set();
  const drivingKeys = new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD']);
  const key = (first,second) => pressed.has(first) || pressed.has(second);
  const camAim = new T.Vector3();

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1.3 ? 57 : 49;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(quality);
    renderer.setSize(innerWidth,innerHeight,false);
  }
  window.addEventListener('resize',resize);
  resize();

  const picker=byId('rider-picker');
  const choices=picker.querySelector('.rider-cards');
  const message=byId('rider-message');
  let request=0;
  let mounted='';
  async function chooseRider(rider) {
    const version=++request;
    startButton.disabled=resumeButton.disabled=true;
    message.textContent='Загружаем водителя…';
    try {
      const ready=await seat.prepare(rider);
      if(version!==request)return;
      seat.mount(ready,bike.fork.rotation.y,look);
      mounted=rider.id;
      document.body.dataset.rider=rider.id;
      try {localStorage.setItem('coast.rider',rider.id);} catch {}
      message.textContent='';
    } catch(error) {
      if(version!==request)return;
      console.error(error);
      for(const input of choices.querySelectorAll('input'))input.checked=input.value===mounted;
      message.textContent='Не удалось загрузить водителя. Выбери карточку ещё раз.';
    } finally {
      if(version===request)startButton.disabled=resumeButton.disabled=!mounted;
    }
  }
  let preferred;
  try {preferred=localStorage.getItem('coast.rider');} catch {}
  const initial=riders.find(r=>r.id===preferred)??riders[0];
  for(const rider of riders) {
    const label=document.createElement('label');
    label.className='rider-card';
    const input=document.createElement('input');
    input.type='radio';input.name='rider';input.value=rider.id;input.checked=rider===initial;
    const image=new Image();image.src=rider.portrait;image.alt='';
    const name=document.createElement('span');name.textContent=rider.name;
    label.append(input,image,name);
    choices.append(label);
    input.addEventListener('change',()=>chooseRider(rider));
  }
  chooseRider(initial);
  function setState(value) {
    state = value;
    document.body.dataset.state = state;
    intro.hidden = state !== 'intro';
    pause.hidden = state !== 'pause';
    if(state!=='ride') {
      (state==='intro'?startButton:resumeButton).before(picker);
      picker.querySelector('legend').textContent=state==='intro'?'Выбери водителя':'Сменить водителя';
    }
    const riding = state === 'ride';
    hud.hidden = !riding;
    district.hidden = !riding;
    pauseButton.hidden = !riding;
    rideHints.hidden = !riding || driveTime > 14;
    if (riding && !music.contains(document.activeElement)) document.activeElement?.blur();
    if (!riding) pressed.clear();
  }
  const roadHeading = (s) => Math.atan2(roadCenter(s+.5)-roadCenter(s-.5),1);

  function returnToRoad() {
    lateral=.80;
    speed=0;
    lateralVelocity=0;
    reverseSpeed=0;
    brakeHeldAtRest=0;
    reversing=false;
    cruise=false;
    obstructed=false;
    steer=0;
    turnHeading=0;
    contactTime=0;
    bike.root.rotation.y=-roadHeading(distance);
    bike.lean.rotation.z=0;
    pressed.clear();
  }

  function begin() {
    speed = 6.3;
    setState('ride');
  }
  function togglePause() {
    if (state === 'ride') {
      setState('pause');
      resumeButton.focus({preventScroll:true});
    } else if (state === 'pause' && !resumeButton.disabled) setState('ride');
  }
  startButton.addEventListener('click',begin);
  resumeButton.addEventListener('click',togglePause);
  pauseButton.addEventListener('click',togglePause);
  window.addEventListener('blur',() => pressed.clear());
  document.addEventListener('visibilitychange',() => { if (document.hidden) pressed.clear(); });
  window.addEventListener('keydown',(event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape' && !event.repeat) {
      if (!music.hidden) {
        showMusic(false);
        musicButton.focus();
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
    if (drivingKeys.has(event.code)) {
      pressed.add(event.code);
      event.preventDefault();
    }
    if (event.code === 'KeyR' && !event.repeat) {
      returnToRoad();
      event.preventDefault();
    }
    if (event.code === 'KeyC' && !event.repeat) {
      cruise = !cruise;
      if (cruise) cruiseTarget = Math.max(9.0,speed);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup',(event) => pressed.delete(event.code));

  function physics(dt) {
    if (dt<=0) return;
    if (world.blocksBike(roadCenter(distance)+lateral,distance,bike.root.rotation.y)) returnToRoad();

    const accelerate = key('KeyW','ArrowUp');
    const brake = key('KeyS','ArrowDown');
    const surface = surfaceAt(lateral,distance);
    const sand = surface==='Песок';
    const maxSpeed = surface==='Асфальт' ? 30 : 16;
    const yawInput = Number(key('KeyD','ArrowRight'))-Number(key('KeyA','ArrowLeft'));
    steer = damp(steer,yawInput,sand ? 4.45 : 7.4,dt);
    contactTime=Math.max(0,contactTime-dt);

    if (brake) {
      cruise=false;
      speed=Math.max(0,speed-dt*(sand ? 7 : 8.4));
      brakeHeldAtRest = speed<.025 ? brakeHeldAtRest+dt : 0;
    } else {
      brakeHeldAtRest=0;
      if (accelerate && (!obstructed || contactTime===0)) {
        if (speed<maxSpeed) speed=Math.min(maxSpeed,speed+dt*(sand ? 2.7 : 4.25));
        else speed=damp(speed,maxSpeed,1.6,dt);
        if (cruise) cruiseTarget=Math.min(27,Math.max(cruiseTarget,speed));
      } else if (cruise) {
        speed=damp(speed,Math.min(cruiseTarget,maxSpeed),sand ? 1.22 : .68,dt);
      } else {
        speed=Math.max(0,speed-dt*(sand ? 2.2 : .68));
      }
    }

    const roadYaw=roadHeading(distance);
    const wasReversing=reversing;
    reversing=brake && speed<.025 && (obstructed || brakeHeldAtRest>=.25);
    if (reversing && !wasReversing) turnHeading=clamp(-bike.root.rotation.y-roadYaw,-.58,.58);
    reverseSpeed=reversing ? damp(reverseSpeed,1.60,5.1,dt) : 0;
    const turnLimit=.224+.25/(1+speed*.20);
    if (!reversing || yawInput!==0) {
      const target=steer*(reversing ? -.56 : turnLimit);
      turnHeading=damp(turnHeading,target,reversing ? 4.4 : sand ? 4.8 : 8.1,dt);
    }

    const signedSpeed=reversing ? -reverseSpeed : speed;
    const edge=Math.max(0,lateral-10.25)-Math.max(0,-lateral-14.55);
    if (Math.abs(signedSpeed)>.15) {
      const nextYaw=-roadYaw-turnHeading;
      if (!world.blocksBike(roadCenter(distance)+lateral,distance,nextYaw)) bike.root.rotation.y=nextYaw;
    }
    const facing=-bike.root.rotation.y-roadYaw;
    const edgeCorrection=edge*3.9*Math.min(1,Math.abs(signedSpeed)/3);
    const lateralGoal=signedSpeed*Math.sin(facing)*(sand ? .92 : 1)-edgeCorrection;
    lateralVelocity=signedSpeed===0 ? 0 : damp(lateralVelocity,lateralGoal,sand ? 4.5 : 8.7,dt);
    const advance=signedSpeed*Math.cos(facing)*dt;
    const movement=moveBike(distance,lateral,advance,lateralVelocity*dt,bike.root.rotation.y,world.blocksBike);
    const traveled=movement.distance-distance;
    const sideTravel=movement.lateral-lateral;
    distance=movement.distance;
    lateral=movement.lateral;
    if (movement.hitSide) {
      lateralVelocity*=.36;
      contactTime=.22;
    }
    if (movement.hitFront && !reversing) {
      speed=0;
      lateralVelocity=0;
      cruise=false;
      obstructed=true;
      contactTime=.25;
    } else if (traveled>.010) obstructed=false;

    const wheelTravel=Math.sign(traveled)*Math.hypot(traveled,sideTravel);
    wheelRotation=(wheelRotation-wheelTravel/bike.wheelRadius)%(Math.PI*2);
    driveTime+=dt;
    setText(district,districtAt(distance));
    const shownSpeed=reversing ? Math.abs(wheelTravel)/dt : speed;
    setText(speedLabel,String(Math.round(shownSpeed*3.6)));
    const currentSurface=surfaceAt(lateral,distance);
    let status=currentSurface+(cruise ? ' · Круиз' : '');
    if (reversing) status=Math.abs(traveled)>.001 || !movement.hitFront ? 'Назад' : 'Зажато · R на дорогу';
    else if (obstructed) status='Препятствие · S назад · R на дорогу';
    setText(statusLabel,status);
    if (driveTime>14) rideHints.hidden=true;
  }

  function setBikeHeight(x,dt) {
    const yaw=bike.root.rotation.y;
    const side=-Math.sin(yaw), forward=Math.cos(yaw);
    const front=world.rideHeightAt(x+side*FRONT_AXLE,distance+forward*FRONT_AXLE);
    const rear=world.rideHeightAt(x+side*REAR_AXLE,distance+forward*REAR_AXLE);
    const pitch=Math.atan2(front-rear,FRONT_AXLE-REAR_AXLE);
    bike.root.rotation.x=damp(bike.root.rotation.x,pitch,18,dt);
    const slope=Math.sin(bike.root.rotation.x);
    const pitchClearance=bike.wheelRadius*(1-Math.cos(bike.root.rotation.x));
    const rollClearance=.11*(1-Math.cos(bike.lean.rotation.z));
    // Support both wheels while the chassis pitches over a change of grade.
    const undercarriage=world.rideHeightAt(x,distance)-.23;
    return Math.max(front-FRONT_AXLE*slope,rear-REAR_AXLE*slope,undercarriage)+pitchClearance+rollClearance+.017;
  }

  let previousTime = performance.now();
  function frame(ms) {
    const frameDt = (ms-previousTime)/1000;
    const dt = clamp(frameDt,0,.045);
    previousTime = ms;
    timeUniform.value += dt;
    if(state==='ride') physics(dt);
    const center = roadCenter(distance);
    const x = center+lateral;
    travel.value = distance;
    world.update(distance);
    const y=setBikeHeight(x,dt);
    const leanLimit=.42*Math.min(speed/18,1);
    const leanDirection=contactTime>0 ? 0 : clamp(-steer*leanLimit-.011*lateralVelocity,-.45,.45);
    bike.root.position.set(x,y,0);
    if (state!=='pause') {
      bike.lean.rotation.z=damp(bike.lean.rotation.z,leanDirection,6.2,dt);
      const forkLimit=.195+.115/(1+speed*.16);
      bike.fork.rotation.y=damp(bike.fork.rotation.y,-forkLimit*steer,6.1,dt);
      look=damp(look,-.19*steer,3.1,dt);
      seat.pose(bike.fork.rotation.y,look);
      for (const tire of bike.tires) tire.rotation.x=wheelRotation;
    }
    contactShadow.position.set(x+.16,world.rideHeightAt(x+.16,distance-.16)+.016,.16);
    contactShadow.rotation.set(-Math.PI/2+bike.root.rotation.x,0,bike.root.rotation.y);

    framing=damp(framing,state==='intro'?1:0,2.3,dt);
    camLateral=damp(camLateral,lateral,5.0,dt);
    camHeight=damp(camHeight,2.54+ y*.55 + speed*.009,4.6,dt);
    camBehind=damp(camBehind,5.34+speed*.037+.33*framing,3.1,dt);
    camera.position.set(center+camLateral - 1.47*framing,camHeight,camBehind);
    camAim.set(roadCenter(distance+8)+camLateral*.72 - 1.31*framing,.62+speed*.011+.20*framing+.49*y,-9.8);
    camera.lookAt(camAim);
    sky.position.copy(camera.position);
    sunLight.target.position.set(center,0,-9);
    sunLight.position.copy(sunLight.target.position).add(sunVector);
    renderer.render(scene,camera);

    if(state==='ride' && !document.hidden && frameDt>0 && frameDt<.25 && driveTime>2){
      performanceTime += frameDt;
      frameCount++;
      renderCost += frameDt;
      if(performanceTime>=2.5){
        if(renderCost/frameCount>.024 && quality>.78){
          quality=Math.max(.78,quality*.84);
          resize();
        }
        performanceTime=frameCount=renderCost=0;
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
  camLateral=lateral;
  bike.root.rotation.y=-roadHeading(distance);
  world.update(distance);
  requestAnimationFrame(frame);
}

try {
  run();
} catch (error) {
  console.error(error);
  byId('start').disabled=true;
  byId('fault').hidden=false;
}
