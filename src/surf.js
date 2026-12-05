// A filtered noise loop with a slow, asymmetric swell. No audio download.
export function makeSurf() {
  let context,gain,sleepTimer,active=false,started=0;
  return {
    setActive(value) {
      active=value;
      clearTimeout(sleepTimer);
      if(!value){
        if(gain){
          gain.gain.setTargetAtTime(0,context.currentTime,.12);
          sleepTimer=setTimeout(()=>{if(!active)context.suspend().catch(()=>{});},650);
        }
        return;
      }
      const Audio=window.AudioContext || window.webkitAudioContext;
      if(!Audio)return;
      if(!context){
        context=new Audio();
        const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
        const samples=buffer.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
        const noise=context.createBufferSource(),filter=context.createBiquadFilter();
        noise.buffer=buffer;noise.loop=true;
        filter.type='lowpass';filter.frequency.value=1100;filter.Q.value=.4;
        gain=context.createGain();gain.gain.value=0;
        noise.connect(filter).connect(gain).connect(context.destination);
        noise.start();started=context.currentTime;
      }
      if(context.state==='suspended')context.resume().catch(()=>{});
    },
    update(distanceToWater,sluiceFlow=0) {
      if(!gain || !active)return;
      const t=context.currentTime-started;
      const swell=(.5+.5*Math.sin(t*.86+.4*Math.sin(t*.22)))**2;
      gain.gain.setTargetAtTime((.025+.09*swell)/(1+Math.max(0,distanceToWater)/13)+.18*sluiceFlow,context.currentTime,.14);
    },
  };
}
