import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeBike, makeContactShadow } from './bike.js';
import { makeWorld, makeSky, makeWater, sunset, fogColor } from './world.js';
import { roadCenter, groundHeight, ROAD, districtAt } from './coastline.js';
import { moveBike } from './collision.js';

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
  const contactShadow = makeContactShadow();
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

  function setState(value) {
    state = value;
    document.body.dataset.state = state;
    intro.hidden = state !== 'intro';
    pause.hidden = state !== 'pause';
    const riding = state === 'ride';
    hud.hidden = !riding;
    district.hidden = !riding;
    pauseButton.hidden = !riding;
    rideHints.hidden = !riding || driveTime > 14;
    if (riding && !music.contains(document.activeElement)) document.activeElement?.blur();
    if (!riding) pressed.clear();
  }
  function begin() {
    speed = 6.3;
    setState('ride');
  }
  function togglePause() {
    if (state === 'ride') {
      setState('pause');
      resumeButton.focus({preventScroll:true});
    } else if (state === 'pause') setState('ride');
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
    if (event.code === 'KeyC' && !event.repeat) {
      cruise = !cruise;
      if (cruise) cruiseTarget = Math.max(9.0,speed);
      event.preventDefault();
    }
  });
  window.addEventListener('keyup',(event) => pressed.delete(event.code));

  function physics(dt) {
    const accelerate = key('KeyW','ArrowUp');
    const brake = key('KeyS','ArrowDown');
    const sand = Math.abs(lateral) > ROAD + .08;
    const maxSpeed = sand ? 16 : 30;
    const yawInput = Number(key('KeyD','ArrowRight'))-Number(key('KeyA','ArrowLeft'));
    steer = damp(steer,yawInput,sand ? 4.6 : 7.3,dt);
    if(brake){
      cruise = false;
      speed = Math.max(0,speed-dt*(sand ? 7 : 8.4));
    } else if(accelerate){
      if (speed < maxSpeed) speed = Math.min(maxSpeed,speed+dt*(sand ? 2.7 : 4.25));
      else speed = damp(speed,maxSpeed,1.6,dt);
      if(cruise) cruiseTarget=Math.min(27,Math.max(cruiseTarget,speed));
    } else if(cruise){
      speed = damp(speed,Math.min(cruiseTarget,maxSpeed),sand ? 1.22 : .68,dt);
    } else {
      speed = Math.max(0,speed-dt*(sand ? 2.2 : .68));
    }
    const backingUp = brake && obstructed && speed < .1;
    const moving = Math.min(1,speed/4.5);
    const steeringSpeed = Math.max(moving*(1.25+speed*.18),obstructed ? 1.62 : 0);
    const edge = Math.max(0,lateral-10.25)-Math.max(0,-lateral-14.55);
    let lateralGoal = steer*steeringSpeed-edge*3.9;
    if (sand) lateralGoal *= .85;
    lateralVelocity = damp(lateralVelocity,lateralGoal,sand ? 3.75 : 5.8,dt);
    const advance = (backingUp ? -1.42 : speed)*dt;
    const movement = moveBike(distance,lateral,advance,lateralVelocity*dt,bike.root.rotation.y,world.blocksBike);
    const traveled = movement.distance - distance;
    distance = movement.distance;
    lateral = movement.lateral;
    if (movement.hitSide) lateralVelocity *= .32;
    if (movement.hitFront) {
      speed=0;
      cruise=false;
      obstructed=true;
    } else if (traveled>.05) {
      obstructed=false;
    }
    wheelRotation = (wheelRotation-traveled/bike.wheelRadius) % (Math.PI*2);
    driveTime += dt;
    setText(district,districtAt(distance));
    const shownSpeed = backingUp ? -traveled/Math.max(dt,.001) : speed;
    setText(speedLabel,String(Math.round(shownSpeed*3.6)));
    const surface = Math.abs(lateral)>ROAD+.08 ? 'Песок' : 'Асфальт';
    setText(statusLabel,backingUp ? 'Назад' : obstructed ? 'Препятствие · S назад' :
      surface+(cruise ? ' · Круиз' : ''));
    if(driveTime>14) rideHints.hidden = true;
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
    const y = groundHeight(lateral,distance) + .023;
    const heading = Math.atan2(roadCenter(distance+1)-center + lateralVelocity/Math.max(speed,6),1);
    const leanDirection = clamp(-.56*steer*Math.min(speed/18,1)-.031*lateralVelocity,-.54,.54);
    bike.root.position.set(x,y,0);
    const nextYaw = damp(bike.root.rotation.y,-heading,5.1,dt);
    if (!world.blocksBike(x,distance,nextYaw)) bike.root.rotation.y = nextYaw;
    if(state!=='pause'){
      bike.lean.rotation.z = damp(bike.lean.rotation.z,leanDirection,5.3,dt);
      bike.fork.rotation.y = damp(bike.fork.rotation.y,-.17*steer,5.4,dt);
      bike.poseHands();
      bike.head.rotation.y = damp(bike.head.rotation.y,-.19*steer,3.1,dt);
      for(const tire of bike.tires)tire.rotation.x=wheelRotation;
    }
    contactShadow.position.set(x + .16,y+.015,.16);
    contactShadow.rotation.z = -heading;
    travel.value = distance;
    world.update(distance);

    framing=damp(framing,state==='intro'?1:0,2.3,dt);
    camLateral=damp(camLateral,lateral,5.0,dt);
    camHeight=damp(camHeight,2.54+ y*.55 + speed*.009,4.6,dt);
    camBehind=damp(camBehind,5.34+speed*.037+.33*framing,3.1,dt);
    camera.position.set(center+camLateral - 1.47*framing,camHeight,camBehind);
    camAim.set(roadCenter(distance+8)+camLateral*.72 - 1.31*framing,.62+speed*.011+.20*framing,-9.8);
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
  requestAnimationFrame(frame);
}

try {
  run();
} catch (error) {
  console.error(error);
  byId('start').disabled=true;
  byId('fault').hidden=false;
}
