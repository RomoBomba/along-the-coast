import ghostDriver from './assets/music/John_Parr_-_Ghost_Driver_80082906.mp3';
import soleSurvivor from './assets/music/TREAT_-_Sole_Survivor_68997010.mp3';
import dangerCalling from './assets/music/Icon_-_Danger_Calling_1985_74087859.mp3';
import tooYoungToFallInLove from './assets/music/Motley_Crue_-_Too_Young_To_Fall_In_Love.mp3';

const byId = id => document.getElementById(id);
const timestamp = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0');
const acceptsAudio = file => file.type.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|aiff|webm)$/i.test(file.name);

export function initRadio(openRadio) {
  const audio = byId('audio'), play = byId('play'), song = byId('song');
  const source = byId('source'), counter = byId('counter'), message = byId('radio-message');
  const seek = byId('seek'), elapsed = byId('elapsed'), total = byId('total');
  const volume = byId('volume'), dial = byId('dial-base'), volOut = byId('vol-out');
  const input = byId('audio-files'), dropNotice = byId('drop-notice');
  const playlist = [
    {name:'John Parr — Ghost Driver', url:ghostDriver},
    {name:'Treat — Sole Survivor', url:soleSurvivor},
    {name:'Icon — Danger Calling', url:dangerCalling},
    {name:'Mötley Crüe — Too Young to Fall in Love', url:tooYoungToFallInLove},
  ];
  // The receiver on the crate has its own power switch. The bike player takes
  // precedence when the player starts a track in the music panel.
  const beach=new Audio();
  beach.preload='none';beach.loop=true;
  let beachOn=false,beachPlaying=false,beachDistance=Infinity;
  const fadeSeconds=6;
  let wakeFade=1;
  function updateBeach(){
    const audible=beachOn && beachDistance<32 && audio.paused && !document.hidden;
    // Follow playback so buffering and pauses also pause the wake-up fade.
    // Once complete, keep full gain through subsequent loops of the song.
    if(wakeFade<1)wakeFade=Math.min(1,beach.currentTime/fadeSeconds);
    const wakeGain=.08+.92*wakeFade*wakeFade*(3-2*wakeFade);
    const gain=Number(volume.value)*.76*wakeGain/(1+(beachDistance/5)**2);
    if(beach.volume!==gain)beach.volume=gain;
    if(audible===beachPlaying)return;
    beachPlaying=audible;
    if(audible)beach.play().catch(error=>{
      if(error.name!=='AbortError'){beachOn=false;beachPlaying=false;}
    });
    else beach.pause();
  }
  beach.addEventListener('timeupdate',()=>{if(wakeFade<1)updateBeach();});
  let selected = 0;
  let fileURL;
  let dropDepth = 0;

  function notice(text) {
    message.textContent = text;
    message.hidden = !text;
  }

  function playAudio() {
    const entry = playlist[selected];
    audio.play().catch(error => {
      if (entry !== playlist[selected] || error.name === 'AbortError') return;
      notice(error.name === 'NotAllowedError' ? 'Нажми ▶, чтобы включить музыку.' : 'Не удалось воспроизвести трек.');
    });
  }

  function select(index, autoplay) {
    selected = (index + playlist.length) % playlist.length;
    const entry = playlist[selected];
    const previousURL = fileURL;
    fileURL = entry.file ? URL.createObjectURL(entry.file) : null;
    audio.src = fileURL || entry.url;
    if (previousURL) URL.revokeObjectURL(previousURL);
    song.textContent = song.title = entry.name;
    source.textContent = entry.file ? 'Мои треки' : 'Фонотека';
    counter.textContent = [selected+1,playlist.length].map(n => String(n).padStart(2,'0')).join(' / ');
    notice('');
    if (autoplay) playAudio();
  }

  function addFiles(files) {
    const first = playlist.length;
    for (const file of files) {
      if (acceptsAudio(file)) playlist.push({file, name:file.name.replace(/\.[^.]+$/,'') || file.name});
    }
    if (playlist.length > first) select(first,true);
    else notice('Выбери аудиофайл, например MP3.');
  }

  function syncPlayback() {
    const playing = !audio.paused && !audio.ended && !audio.error;
    document.body.classList.toggle('is-playing',playing);
    play.setAttribute('aria-label',playing ? 'Приостановить музыку' : 'Воспроизвести');
    updateBeach();
  }

  function syncPosition() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    seek.disabled = duration <= 0;
    seek.value = duration ? Math.round(audio.currentTime/duration*1000) : 0;
    seek.parentElement.style.setProperty('--progress',Number(seek.value)/10+'%');
    elapsed.textContent = timestamp(audio.currentTime || 0);
    total.textContent = timestamp(duration);
    seek.setAttribute('aria-valuetext',elapsed.textContent+' из '+total.textContent);
  }

  byId('choose-music').addEventListener('click',() => input.click());
  input.addEventListener('change',() => {
    if (input.files.length) addFiles(input.files);
    input.value = '';
  });
  play.addEventListener('click',() => audio.paused ? playAudio() : audio.pause());
  byId('previous').addEventListener('click',() => select(selected-1,!audio.paused));
  byId('next').addEventListener('click',() => select(selected+1,!audio.paused));
  audio.addEventListener('ended',() => select(selected+1,true));
  audio.addEventListener('error',() => {
    if (audio.error) notice('Не удалось воспроизвести трек «'+playlist[selected].name+'».');
  });
  for (const event of ['play','pause','ended','emptied','error']) audio.addEventListener(event,syncPlayback);
  for (const event of ['loadedmetadata','durationchange','timeupdate','emptied']) audio.addEventListener(event,syncPosition);
  seek.addEventListener('input',() => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = audio.duration*Number(seek.value)/1000;
    syncPosition();
  });

  let proximity=1;
  function syncVolume() {
    const level=Number(volume.value);
    audio.volume = level*proximity;
    dial.style.setProperty('--angle',(level*270-135)+'deg');
    volOut.textContent = Math.round(level*100)+'%';
    volume.setAttribute('aria-valuetext',volOut.textContent);
    updateBeach();
  }
  let drag;
  volume.addEventListener('input',syncVolume);
  volume.addEventListener('pointerdown',event => {
    if (event.button !== 0) return;
    event.preventDefault();
    volume.focus();
    volume.setPointerCapture(event.pointerId);
    drag = {x:event.clientX,y:event.clientY,initial:Number(volume.value),id:event.pointerId};
  });
  volume.addEventListener('pointermove',event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX-drag.x, dy = drag.y-event.clientY;
    volume.value = String(drag.initial+(Math.abs(dx)>Math.abs(dy) ? dx : dy)/95);
    syncVolume();
  });
  volume.addEventListener('lostpointercapture',() => { drag = null; });

  const hasFiles = event => Array.from(event.dataTransfer?.types ?? []).includes('Files');
  window.addEventListener('dragenter',event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dropDepth++;
    dropNotice.hidden = false;
  });
  window.addEventListener('dragover',event => { if (hasFiles(event)) event.preventDefault(); });
  window.addEventListener('dragleave',() => {
    dropDepth = Math.max(0,dropDepth-1);
    if (!dropDepth) dropNotice.hidden = true;
  });
  window.addEventListener('drop',event => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dropDepth = 0;
    dropNotice.hidden = true;
    openRadio();
    addFiles(event.dataTransfer.files);
  });

  syncVolume();
  syncPosition();
  select(0,false);
  return {
    startBeach(){
      if(!audio.paused)audio.pause();
      if(!beach.src)beach.src=tooYoungToFallInLove;
      beach.currentTime=0;wakeFade=0;beachOn=true;beachDistance=2;updateBeach();
    },
    toggleBeach(){beachOn=!beachOn;if(beachOn && !audio.paused)audio.pause();updateBeach();},
    hearBeach(metres){beachDistance=metres;updateBeach();},
    get beachOn(){return beachOn;},
    distance(metres){
      const gain=1/(1+(metres/7)**2);
      if(gain===proximity || (gain!==1 && Math.abs(gain-proximity)<.002))return;
      proximity=gain;
      audio.volume=Number(volume.value)*gain;
    },
  };
}
