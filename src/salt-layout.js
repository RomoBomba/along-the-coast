// Coordinates are in metres from the near end of the saltworks, with q along the highway.
export const saltName='Соляные промыслы «Белая коса»';
export const gate={x:46.5,q:39.65,wheelQ:39.20,wheelY:2.16};
const clamp=t=>Math.max(0,Math.min(1,t));
export function ease(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
export const inner=q=>34+8.5*ease(18,36,q)+5.5*ease(48,65,q);
export const outer=q=>77.5-9*(1-ease(16,26,q))-8*ease(57,68,q);
const near=x=>16+.9*Math.sin(x*.068);
const far=x=>67+.7*Math.sin(x*.088);
export function pondMargin(x,q){
  const lo=17.5,mid=inner(q),right=outer(q)-3.7;
  const nearBank=near(x)+3.4,farBank=far(x)-3.4;
  function rounded(a,b){
    const dx=Math.abs(x-(a+b)/2)-(b-a)/2+3.1;
    const dy=Math.abs(q-(nearBank+farBank)/2)-(farBank-nearBank)/2+3.1;
    return 3.1-Math.hypot(Math.max(dx,0),Math.max(dy,0))-Math.min(0,Math.max(dx,dy));
  }
  return Math.max(rounded(lo,mid-2.9),rounded(mid+2.9,right))+.31*Math.sin(q*.44+x*.16)+.13*Math.sin(x*1.17-q*.62);
}
export const deck={left:39.7,seam:45.32,right:48.05,landingStart:36.85,bridgeStart:37.74,landingEnd:39.82,bridgeEnd:44.26};
export const onDeck=(x,q)=>x>=deck.left&&x<=deck.seam&&q>=deck.bridgeStart&&q<=deck.bridgeEnd ||
  x>=deck.seam&&x<=deck.right&&q>=deck.landingStart&&q<=deck.landingEnd;
export const deckY=1.04;
export function channel(x,q){return Math.min(x-35,52-x,1.43-Math.abs(q-41));}
function driveway(x,q,end){
  const f=ease(4,32,x),axis=end?74+(far(x)-74)*f:8+(near(x)-8)*f;
  return Math.abs(q-axis);
}
export function laneDistance(x,q){
  const cross=x<34 ? Math.min(driveway(x,q,false),driveway(x,q,true)):Math.min(Math.abs(q-near(x)),Math.abs(q-far(x)));
  return Math.min(x<outer(q)+1?cross:Infinity,
    q>=near(x)&&q<=far(x)?Math.abs(x-inner(q)):Infinity,
    q>=near(x)&&q<=far(x)?Math.abs(x-outer(q)):Infinity);
}
export function saltGround(x,q,original){
  const blend=ease(3.9,13,x)*ease(96,85,x)*ease(0,7,q)*ease(84,76,q);
  if(!blend)return original;
  const field=.15+.82*ease(8,22,x);
  const pits=ease(-.45,1.95,pondMargin(x,q));
  let y=field+(.023*Math.sin(x*.84+q*.17)+.015*Math.cos(q*1.12))*Math.min(1,Math.abs(q-41)/5);
  y+=( -.55-y)*pits;
  y+=( -.72-y)*ease(-.40,.63,channel(x,q));
  return original+(y-original)*blend;
}
export function crustAt(x,q){
  const m=pondMargin(x,q);
  return (1-ease(.35,2.4,Math.abs(m-.67+.24*Math.sin(x*.81-q*.67))))*ease(0,.65,Math.abs(q-41)-1.5+Math.max(0,Math.abs(x-43)-6));
}
export const wheelTurns=1.6;
export const receivingLow=-.40, supplyHigh=.52, fullLevel=.12;
export const gaugeRange=Math.round((fullLevel-receivingLow)*100);
export class Sluice{
  value=0; target=0; work=null; weight=0; fill=0;
  constructor(site){this.site=site;this.lastTime=0;}
  advanceTo(time){
    if(time>this.lastTime)this.transfer(time-this.lastTime);
    this.lastTime=time;
  }
  get receiver(){return receivingLow+(fullLevel-receivingLow)*this.fill;}
  get supply(){return supplyHigh-(supplyHigh-fullLevel)*this.fill;}
  get current(){return this.value*Math.sqrt(Math.max(0,1-this.fill));}
  transfer(dt){
    if(this.value<=0 || this.fill===1)return;
    // Flow slows as the two water surfaces approach the same elevation.
    const head=Math.max(0,Math.sqrt(1-this.fill)-this.value*dt/11);
    this.fill=1-head*head;
  }
  step(dt){const d=this.target-this.value;this.value+=Math.sign(d)*Math.min(Math.abs(d),dt/2.5);}
  near(x,s){
    const u=x-this.site.x,q=s-this.site.start;
    return q<=39.50 && onDeck(u,q) && Math.hypot(u-gate.x,q-gate.q)<1.9;
  }
  begin(){if(!this.work)this.work={phase:'approach',time:0,want:1-this.target};}
  operate(walk,dt){
    const job=this.work;if(!job)return false;
    job.time+=dt;
    if(job.phase==='approach'){
      const stanceS=this.site.start+gate.wheelQ-.62;
      const dq=stanceS-walk.s;
      // From beside the rim, clear its front edge before stepping across to the crank.
      const besideWheel=walk.s>stanceS+.12 && Math.abs(walk.x-this.site.x-gate.x)>.52;
      const dx=besideWheel?0:this.site.x+gate.x-.14-walk.x;
      const gap=Math.hypot(dx,dq);
      const approaching=gap>.085,heading=approaching?Math.atan2(-dx,dq):0;
      const delta=Math.atan2(Math.sin(heading-walk.yaw),Math.cos(heading-walk.yaw));
      walk.yaw+=Math.max(-3.3*dt,Math.min(3.3*dt,delta));
      walk.move(approaching && Math.abs(delta)<.46?Math.min(.83,gap*2.35):0,0,dt);
      if(!approaching && Math.abs(delta)<.13){job.phase='grip';job.time=0;}
      else if(job.time>4.5)this.work=null;
    }else{
      walk.move(0,0,dt);
      if(job.phase==='grip'){
        this.weight=ease(0,.35,job.time);
        if(job.time>=.35){job.phase='turn';this.target=job.want;}
      }else if(job.phase==='turn'){
        this.step(dt);
        if(this.value===this.target){job.phase='release';job.time=0;}
      }else{
        this.weight=1-ease(0,.35,job.time);
        if(job.time>=.35)this.work=null;
      }
    }
    return true;
  }
  cancel(){
    if(!this.work)return;
    this.target=this.value>.5?1:0;this.value=this.target;this.work=null;this.weight=0;
  }
}
