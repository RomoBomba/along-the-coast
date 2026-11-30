import * as T from 'three';
import {bikeHits,walkerHits,POST_HEIGHT} from './collision.js';
import {drawSign} from './road-sign.js';
import {surfaceHeightAt} from './road-surface.js';

const h=POST_HEIGHT, radius=.068;
const bound=(n,a,b)=>Math.max(a,Math.min(b,n));

// One mesh for the reflector and its body, with rings that can flex together.
function postGeometry(){
  const ring=[[-.052,-.068],[.052,-.068],[.068,-.052],[.068,.052],[.052,.068],[-.052,.068],[-.068,.052],[-.068,-.052]];
  const positions=[],colors=[];
  const bands=[[0,.075,'#c7bfad'],[.075,.18,'#c7bfad'],[.18,.36,'#d7cdb9'],[.36,.54,'#ded4bf'],[.54,.56,'#e6dcc8'],
    [.56,.69,'#ed9848'],[.69,.706,'#e99b54'],[.706,h,'#eee4ce']];
  function triangle(a,b,c,col){positions.push(...a,...b,...c);for(let n=0;n<3;n++)colors.push(col.r,col.g,col.b);}
  for(const [low,high,tint] of bands){
    const col=new T.Color(tint);
    for(let i=0;i<8;i++){
      const [x,z]=ring[i],[u,v]=ring[(i+1)%8];
      triangle([x,low,z],[x,high,z],[u,low,v],col);triangle([u,low,v],[x,high,z],[u,high,v],col);
      if(low===0)triangle([0,0,0],[x,0,z],[u,0,v],col);
      if(high===h)triangle([0,h,0],[u,h,v],[x,h,z],col);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  return geo;
}

function grit(scene){
  const c=document.createElement('canvas');c.width=c.height=64;
  const g=c.getContext('2d'),gradient=g.createRadialGradient(32,32,1,32,32,31);
  gradient.addColorStop(0,'rgba(255,244,218,.7)');gradient.addColorStop(.4,'rgba(233,202,161,.38)');
  gradient.addColorStop(1,'rgba(214,182,156,0)');g.fillStyle=gradient;g.fillRect(0,0,64,64);
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
  const pool=Array.from({length:16},()=>{
    const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,color:'#d5b08b'}));
    sprite.visible=false;scene.add(sprite);return {sprite,life:0};
  });
  let next=0;
  return {
    burst(x,s,y,dx,ds,power){
      for(let i=0;i<6;i++){
        const p=pool[next++%pool.length],side=Math.sin(i*17+.8);
        Object.assign(p,{x,s,y:y+.035,vx:dx*(.4+i*.12)+ds*side*.48,vs:ds*(.4+i*.12)-dx*side*.48,
          vy:.17+.22*Math.abs(side),age:0,life:.27+i*.05,size:power*(.15+.035*i)});p.sprite.visible=true;
      }
    },
    step(dt){for(const p of pool)if(p.life>0){
      p.age+=dt;p.x+=p.vx*dt;p.s+=p.vs*dt;p.y+=p.vy*dt;
      if(p.age>=p.life){p.life=0;p.sprite.visible=false;}
    }},
    draw(distance){for(const p of pool)if(p.life>0){
      const t=p.age/p.life;p.sprite.position.set(p.x,p.y,distance-p.s);p.sprite.scale.setScalar(p.size*(1+2.6*t));
      p.sprite.material.opacity=.56*(1-t)**1.5;
    }},
    reset(){for(const p of pool){p.life=0;p.sprite.visible=false;}},
  };
}

export function makePostField(scene,createSign){
  const geometry=postGeometry(),paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.80});
  const visible=new Map(),moving=new Map(),broken=new Map(),dust=grit(scene);
  let onEffect=()=>{};
  function drawPost(slot,state){
    const {mesh,post,start}=slot;
    if(post.signType){drawSign(slot,state);return;}
    if(mesh.geometry!==geometry && state?.kind!=='flex'){mesh.geometry.dispose();mesh.geometry=geometry;}
    mesh.position.set(post.x,post.top-h,start-post.distance);mesh.rotation.set(0,0,0);
    if(!state)return;
    const {dx,ds,angle}=state;
    if(state.kind==='flex'){
      if(mesh.geometry===geometry)mesh.geometry=geometry.clone();
      const p=mesh.geometry.attributes.position,rest=geometry.attributes.position;
      // Bend the shaft as a circular arc. The foot stays planted and each
      // cross-section rotates with the shaft, including the reflector band.
      const fixedFoot=.075, flexibleLength=h-fixedFoot;
      for(let i=0;i<p.count;i++){
        const x=rest.getX(i), y=rest.getY(i), z=rest.getZ(i);
        if(y<=fixedFoot || Math.abs(angle)<.0001){p.setXYZ(i,x,y,z);continue;}
        const tilt=angle*(y-fixedFoot)/flexibleLength;
        const sin=Math.sin(tilt), cos=Math.cos(tilt);
        const radial=x*dx-z*ds;
        const shift=(flexibleLength/angle-radial)*(1-cos);
        p.setXYZ(i,x+dx*shift,fixedFoot+flexibleLength*sin/angle-radial*sin,z-ds*shift);
      }
      p.needsUpdate=true;mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    }else{
      mesh.quaternion.setFromAxisAngle(slot.axis.set(-ds,0,-dx),angle);
      mesh.position.set(state.x,state.y,start-state.s);
    }
  }

  function contact(post,x,s,yaw,speed){
    const v=Math.abs(speed), forward=Math.sign(speed);
    const across=(post.x-x)*Math.cos(yaw)+(post.distance-s)*Math.sin(yaw);
    const centrality=1-bound((Math.abs(across)-.12)/.20,0,1);
    const hard=v*centrality>=5.2;
    const side=hard ? bound(across*2,-.4,.4) : bound(across/.14,-1,1);
    const along=forward*(hard ? 1 : 1-.93*Math.abs(side));
    const dx=side*Math.cos(yaw)-along*Math.sin(yaw), ds=side*Math.sin(yaw)+along*Math.cos(yaw);
    const length=Math.hypot(dx,ds);
    const a={kind:hard?'fall':'flex',post,x:post.x,s:post.distance,y:post.top-(post.height??h),
      dx:dx/length,ds:ds/length,angle:0,omega:0,age:0};
    if(hard){
      // The front wheel drives the tip down over about a metre of travel.
      // Only after the tip touches the verge may the base skid a short way.
      a.foldTime=post.signType ? bound(1.5/v,.040,.20) : bound(1.05/v,.025,.17);
      a.skid=bound(v*.009,.06,.24);
      a.floorAngle=groundAngle(a);
      broken.set(post.id??post.distance,a);
      dust.burst(a.x,a.s,a.y,a.dx,a.ds,.64);
    }else{
      a.bend=post.signType ? bound(.08+v*.018,.09,.22) : bound(.24+v*.085,.28,.74);
      a.releaseDelay=.045;
    }
    moving.set(post.id??post.distance,a);
    onEffect(hard?'break':'brush',a);
    return hard?.93:.985;
  }

  function groundAngle(a){
    const base=surfaceHeightAt(a.x,a.s);
    const length=a.post.height??h;
    const tip=surfaceHeightAt(a.x+length*a.dx,a.s+length*a.ds);
    return Math.PI/2-Math.atan2(tip-base,length);
  }

  function fall(a){
    const {post,dx,ds}=a, length=post.height??h;
    const t=Math.min(1,a.age/a.foldTime);
    if(a.kind==='fall'){
      a.angle=a.floorAngle*t*(1.55-.55*t);
      a.y=post.top-length+radius*Math.sin(a.angle);
      if(t<1)return;
      a.kind='slide';
      const tipX=a.x+length*Math.sin(a.angle)*dx,tipS=a.s+length*Math.sin(a.angle)*ds;
      dust.burst(tipX,tipS,surfaceHeightAt(tipX,tipS),dx,ds,.60);
      onEffect('land',a);
    }
    const slide=bound((a.age-a.foldTime)/.13,0,1);
    const shift=a.skid*slide*(2-slide);
    a.x=post.x+dx*shift;a.s=post.distance+ds*shift;
    a.angle=a.floorAngle=groundAngle(a);
    a.y=surfaceHeightAt(a.x,a.s)+radius*Math.sin(a.angle);
    if(slide===1){a.kind='rest';onEffect('rest',a);}
  }
  return {
    setListener(fn){onEffect=fn;},
    attach(group,start,posts,decor=[]){
      for(const post of posts){
        const mesh=post.signType ? createSign(post) : new T.Mesh(geometry,paint);
        if(post.signType && !post.direction)decor.push({mesh,s:post.distance,range:160});
        mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
        const slot={post,start,mesh,axis:new T.Vector3(),latched:false,shapes:post.board?[post,post.board]:[post]};
        const id=post.id??post.distance;
        visible.set(id,slot);drawPost(slot,moving.get(id)??broken.get(id));
      }
    },
    detach(posts){for(const p of posts){
      const id=p.id??p.distance,slot=visible.get(id);
      if(slot && !p.signType && slot.mesh.geometry!==geometry)slot.mesh.geometry.dispose();
      if(slot)slot.mesh.removeFromParent();visible.delete(id);
    }},
    reset(){moving.clear();broken.clear();dust.reset();for(const slot of visible.values()){slot.latched=slot.touching=false;drawPost(slot);}},
    sweep(x0,s0,x1,s1,yaw,profile,y,speed){
      let factor=1;
      for(const [id,slot] of visible){
        if(broken.has(id))continue;
        if(Math.abs(slot.post.distance-s1)>3.5 || Math.abs(slot.post.x-x1)>3.5){slot.latched=slot.touching=false;continue;}
        const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,s1-s0)/.12));
        let touched=false;
        for(let i=1;i<=n;i++){
          const x=x0+(x1-x0)*i/n,s=s0+(s1-s0)*i/n;
          if(!bikeHits(x,s,yaw,slot.shapes,profile,y))continue;
          touched=true;
          if(!slot.latched && Math.abs(speed)>.12)factor*=contact(slot.post,x,s,yaw,speed);
          break;
        }
        slot.touching=touched;
        if(touched && speed!==0)slot.latched=true;
        if(!touched && Math.hypot(slot.post.x-x1,slot.post.distance-s1)>2)slot.latched=false;
      }
      return factor;
    },
    blocksWalk(x,s){for(const [id,slot] of visible)if(Math.abs(slot.post.distance-s)<1&&!broken.has(id)&&walkerHits(x,s,slot.shapes))return true;return false;},
    step(dt){
      dust.step(dt);
      for(const [id,a] of moving){
        a.age+=dt;const slot=visible.get(id);
        if(a.kind==='flex'){
          a.releaseDelay=slot?.touching ? .045 : Math.max(0,a.releaseDelay-dt);
          if(a.releaseDelay>0){
            a.angle+=(a.bend-a.angle)*(1-Math.exp(-30*dt));
            a.omega=0;
          }else{
            // A damped spring gives a single small recoil once the bike clears.
            a.omega+=(-380*a.angle-22*a.omega)*dt;
            a.angle+=a.omega*dt;
            if(Math.abs(a.angle)+Math.abs(a.omega)*.06<.008){
              moving.delete(id);if(slot)drawPost(slot);onEffect('upright',a);continue;
            }
          }
        }else fall(a);
        if(slot)drawPost(slot,a);
        if(a.kind==='rest')moving.delete(id);
      }
    },
    draw:distance=>dust.draw(distance),
  };
}
