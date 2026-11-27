// Two unevenly spaced exhaust pulses per cycle, with an independent gain from the radio.
export function makeEngine(toggle,volume) {
  let ctx, osc, filter, gain, riding=false;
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
