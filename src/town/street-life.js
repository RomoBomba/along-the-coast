import * as T from 'three';
import {boxObstacle} from '../collision.js';
import {box,color,slab,label,half,compact} from './render.js';
function parasol(g,x,z,r,accent){
  box(g,x,1.16,z,.055,2.32,.055,'#8b705b');
  const ring=14,pts=[],tones=[];
  const p=(i,h,rad)=>[x+Math.cos(i*2*Math.PI/ring)*rad,h,z+Math.sin(i*2*Math.PI/ring)*rad];
  function tri(a,b,c,col){
    const tone=new T.Color(col);
    for(const v of [a,b,c]){pts.push(...v);tones.push(tone.r,tone.g,tone.b);}
  }
  for(let i=0;i<ring;i++){
    const col=i%2?accent:'#f6dcb4',a=p(i,2.02,r),b=p(i+1,2.02,r),d=p(i,1.92,r),e=p(i+1,1.92,r);
    tri([x,2.44,z],b,a,col);tri(a,b,d,col);tri(d,b,e,col);
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('color',new T.Float32BufferAttribute(tones,3));geo.computeVertexNormals();
  g.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1})));
}
function table(g,city,x,z,accent,angle){
  const top=new T.Mesh(new T.CylinderGeometry(.54,.53,.07,16),color('#d5aa7c'));top.position.set(x,.92,z);g.add(top);
  box(g,x,.56,z,.09,.66,.09,'#244d50');box(g,x,.19,z,.51,.07,.40,'#244d50');
  const walkParts=[boxObstacle(x,-z,.98,.98,0,.955)];
  for(const k of [0,1,2]){
    const a=k*2.094+angle,xx=x+.87*Math.sin(a),zz=z+.87*Math.cos(a),chair=new T.Group();chair.rotation.y=a;chair.position.set(xx,.15,zz);g.add(chair);
    walkParts.push(boxObstacle(xx,-zz,.46,.42,a,.15+.43+.055/2),
      boxObstacle(xx+Math.sin(a)*.19,-zz-Math.cos(a)*.19,.43,.047,a,.15+.72+.11));
    box(chair,0,.43,0,.46,.055,.42,accent);for(const j of [-1,1])for(const t of [-1,1])box(chair,j*.19,.20,t*.16,.038,.40,.038,'#42565a');
    box(chair,0,.72,.19,.43,.22,.047,accent);for(const j of [-1,1])box(chair,j*.18,.62,.17,.035,.38,.035,'#42565a');
  }
  city.solids.push({...boxObstacle(x,-z,2.3,2.3),walkParts});
}
function awning(g,x,z,yaw,w,accent){
  const root=new T.Group();root.position.set(x,0,z);root.rotation.y=yaw;g.add(root);
  const count=Math.ceil(w/.38),stripe=w/count;
  for(let j=0;j<count;j++){
    const dx=-w/2+stripe*(j+.5),c=j%2?accent:'#eddbb8';
    box(root,dx,2.98,.54,stripe+.002,.07,1.22,c).rotation.x=.24;
    box(root,dx,2.74,1.12,stripe+.002,.22,.08,c);
  }
  for(const s of [-1,1])box(root,s*(w/2-.13),2.74,.45,.04,.04,1.1,'#805e49').rotation.x=-.42;
}
export function streetLife(scene,city){
  const g=new T.Group(),P=(...a)=>city.place(...a);
  // The hotel side faces the cross street while the coffee terrace opens onto the boulevard.
  for(const z of [-15.5,3.4])awning(g,10.52,z,-half,4.8,'#497e79');
  for(const [x,z,accent,a] of [[13.4,9.2,'#be685a',.5],[19.4,9.1,'#be685a',-.1],[9.6,39,'#3a807a',.3],[10.4,34.4,'#3a807a',-.4],[54.4,8.8,'#bc6d5e',.3]]){
    table(g,city,x,z,accent,a);parasol(g,x,z,1.43,accent);
  }
  for(const [x,z,a,name] of [[8.4,7.9,-half,'ПРИМОРСКИЙ'],[50.6,5.8,-half,'КИНОТЕАТР'],[50.5,78,-half,'САДОВАЯ']]){
    const s=new T.Group();s.position.set(x,0,z);s.rotation.y=a;g.add(s);
    box(s,0,1.65,0,.066,3,.066,'#3d6666');box(s,0,2.93,0,1.65,.31,.08,'#185550');
    label(s,name,0,2.94,.046,1.58,.26,{lines:false,font:'bold 42px sans-serif'});
  }
  for(const [x,z,a] of [[10.8,10.6,0],[22,9.3,0],[55.1,6.9,0],[10,-72.8,-.15],[55,95.9,0]]){
    slab(g,x,.15,z,3.0,1.10,.38,.23,'#c79c7e');slab(g,x,.54,z,2.86,.96,.05,.20,'#634b37');
    for(const d of [-.84,0,.84])P('flowers',x+d,z,a+d*.12,.49,.59,{solid:false,range:72});
    city.block(x,z,3,1.1,0,.59);
  }
  scene.add(compact(g));
}
