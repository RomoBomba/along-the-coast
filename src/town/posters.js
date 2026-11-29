import * as T from 'three';
const paper='#fadfb5',sun='#ffc578',teal='#20545b',terra='#c66a58',pink='#e89b80',navy='#20384a';
function circle(g,x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
function poly(g,c,pts){g.fillStyle=c;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();}
function text(g,str,x,y,size,c,type='Georgia'){g.fillStyle=c;g.font=size+'px '+type;g.textAlign='center';g.fillText(str,x,y);}
function frond(g,x,y,angle,length){
  g.save();g.translate(x,y);g.rotate(angle);g.strokeStyle=navy;g.lineWidth=2;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(length*.56,-length*.31,length,length*.17);g.stroke();
  for(let j=0;j<12;j++){const t=(j+1)/14,px=t*length,py=(.8*t*t-.63*t)*length,leaf=Math.sin(t*Math.PI)*length*.30;
    for(const s of [-1,1])poly(g,navy,[[px,py],[px+leaf*.52,py+s*leaf*.55],[px+leaf*.85,py+s*leaf],[px+leaf*.28,py+s*leaf*.40]]);}
  g.restore();
}
export function artwork(root,x,y,z,w,h,yaw,kind){
  const c=document.createElement('canvas');c.width=1024;c.height=Math.round(1024*h/w);const g=c.getContext('2d');
  // Nominal poster space keeps the print legible at any aspect ratio.
  g.scale(c.width/500,c.height/340);
  const seaside=kind==='riviera',moon=kind==='moon';
  g.fillStyle=seaside?pink:moon?navy:teal;g.fillRect(0,0,500,340);
  const cx=seaside?336:moon?316:180,cy=seaside?140:116;
  for(let i=0;i<18;i++){const a=-Math.PI+i*Math.PI/17,b=a+.045;
    poly(g,seaside?'#edab89':moon?'#344855':'#366569',[[cx,cy],[cx+760*Math.cos(a),cy+760*Math.sin(a)],[cx+760*Math.cos(b),cy+760*Math.sin(b)]]);}
  circle(g,cx,cy,moon?46:57,moon?paper:sun);
  if(moon)circle(g,cx-17,cy-12,40,navy);
  poly(g,seaside?'#75a5a0':'#659192',[[0,157],[500,157],[500,340],[0,340]]);
  for(let i=0;i<12;i++){const yy=161+i*3.6,hw=(14+i*2.3)*(i%2?.9:1.3);g.fillStyle=paper;g.fillRect(cx-hw,yy,hw*2,1.4);}
  poly(g,teal,[[0,179],[87,164],[152,176],[223,189],[315,197],[500,215],[500,340],[0,340]]);
  poly(g,navy,[[0,190],[80,178],[156,193],[217,211],[390,228],[500,220],[500,340],[0,340]]);
  for(const [px,py,height] of [[71,198,111],[114,182,75],[383,221,63]]){
    poly(g,navy,[[px-3,py],[px+7,py-height*.55],[px+2,py-height],[px+6,py-height],[px+11,py-height*.52],[px+5,py]]);
    for(const ang of [-3.45,-2.76,-2.2,-.83,-.26,.46])frond(g,px+4,py-height,ang,height*.36);}
  if(!moon){poly(g,paper,[[274,169],[290,137],[290,168]]);poly(g,terra,[[293,143],[303,168],[293,168]]);poly(g,navy,[[271,171],[307,170],[301,174],[279,174]]);}
  g.strokeStyle=paper;g.lineWidth=1.7;g.strokeRect(8,8,484,324);g.strokeRect(13,13,474,314);
  text(g,kind==='riviera'?'R I V I E R A':moon?'ЛУННЫЙ СВЕТ':'П Р И Л И В',250,277,seaside?54:39,paper);
  text(g,seaside?'H Ô T E L   ·   O C É A N':moon?'К И Н О Т Е А Т Р   Л У Н А':'В Е Ч Е Р Н И Й   С Е А Н С',250,303,12,sun,'sans-serif');
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.95}));
  m.position.set(x,y,z);m.rotation.y=yaw;root.add(m);
}
