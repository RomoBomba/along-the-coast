// One dry contact transient, shared by all reflector posts in this audio context.
function postKnock(ctx){
  const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.060),ctx.sampleRate);
  const data=buffer.getChannelData(0);
  let state=17,low=0,body=0;
  const cutoff=1-Math.exp(-2*Math.PI*1150/ctx.sampleRate);
  const bass=1-Math.exp(-2*Math.PI*240/ctx.sampleRate);
  for(let i=0;i<data.length;i++){
    const t=i/ctx.sampleRate;
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    low+=cutoff*(state/2147483648-1-low);
    body+=bass*(low-body);
    const attack=Math.min(1,t/.0012);
    const thud=Math.sin(2*Math.PI*154*t)*Math.exp(-t/.007);
    data[i]=attack*(.69*thud+1.5*(low-body)*Math.exp(-t/.008))*Math.min(1,(data.length-1-i)/(.005*ctx.sampleRate));
  }
  return buffer;
}

// Two unevenly spaced exhaust pulses per cycle, with an independent gain from the radio.
export function makeEngine(toggle,volume) {
  let ctx, osc, filter, gain, knock, riding=false;
  try {
    toggle.checked=localStorage.getItem('coast.engine')!=='off';
    const saved=localStorage.getItem('coast.engine-level');
    if(saved!==null && Number.isFinite(+saved)) volume.value=saved;
  } catch {}
  function active(){return riding && toggle.checked && !document.hidden;}
  function wake() {
    if (!active()) return;
    const Audio=window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!ctx) {
      ctx=new Audio();
      const real=new Float32Array(26),imag=new Float32Array(26);
      for(let k=1;k<real.length;k++){
        const envelope=Math.exp(-k*.15)*Math.min(1,k*.38);
        real[k]=envelope*(1+.73*Math.cos(2*Math.PI*.4375*k));
        imag[k]=envelope*.73*Math.sin(2*Math.PI*.4375*k);
      }
      osc=ctx.createOscillator();
      osc.setPeriodicWave(ctx.createPeriodicWave(real,imag));
      osc.frequency.value=13;
      filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=350;filter.Q.value=.55;
      gain=ctx.createGain();gain.gain.value=0;
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start();
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  }
  function silence(){if(gain)gain.gain.setTargetAtTime(0,ctx.currentTime,.028);}
  function sync() {
    volume.disabled=!toggle.checked;
    if(active())wake();else silence();
  }
  toggle.addEventListener('change',()=>{
    try{localStorage.setItem('coast.engine',toggle.checked?'on':'off');}catch{}
    sync();
  });
  volume.addEventListener('input',()=>{try{localStorage.setItem('coast.engine-level',volume.value);}catch{}});
  document.addEventListener('visibilitychange',sync);
  sync();
  return {
    setRiding(value){riding=value;sync();},
    impact(kind,event){
      const level=Number(volume.value);
      if(!active() || !ctx || level<=0 || !['break','brush','land'].includes(kind))return;
      if(!event?.post?.signType){
        if(kind==='land')return;
        knock??=postKnock(ctx);
        const source=ctx.createBufferSource(),hitGain=ctx.createGain();
        source.buffer=knock;
        hitGain.gain.value=(kind==='brush'?.29:.64)*level;
        source.connect(hitGain).connect(ctx.destination);
        source.onended=()=>{source.disconnect();hitGain.disconnect();};
        source.start();
        return;
      }
      const t=ctx.currentTime, tone=ctx.createOscillator(), env=ctx.createGain(), hard=kind==='break';
      tone.type=hard?'triangle':'sine';
      tone.frequency.setValueAtTime(hard?270:kind==='brush'?510:135,t);
      tone.frequency.exponentialRampToValueAtTime(hard?64:80,t+.085);
      const peak = hard ? .67 : .32;
      env.gain.setValueAtTime(.001,t);env.gain.exponentialRampToValueAtTime(peak*level,t+.003);
      env.gain.exponentialRampToValueAtTime(.0001,t+.11);
      tone.connect(env).connect(ctx.destination);tone.start(t);tone.stop(t+.12);
      tone.onended=()=>{tone.disconnect();env.disconnect();};
    },
    update(speed,throttle){
      if(!active() || !gain)return;
      const ratios=[5.8,4.0,2.95,2.35,1.95],gear=speed<7?0:speed<14?1:speed<22?2:speed<30?3:4;
      const now=ctx.currentTime;
      osc.frequency.setTargetAtTime(11.5+speed*ratios[gear]*.36+(throttle?3:0),now,.14);
      filter.frequency.setTargetAtTime(280+speed*5+(throttle?125:0),now,.18);
      gain.gain.setTargetAtTime((.06+(throttle?.022:0)+speed*.00055)*Number(volume.value),now,.09);
    },
  };
}
