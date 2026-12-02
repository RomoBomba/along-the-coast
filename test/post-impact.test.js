import test from 'node:test';
import assert from 'node:assert/strict';
import {roadSign,makeSignView} from '../src/road-sign.js';
import {Group,Scene,BoxGeometry,PlaneGeometry,MeshBasicMaterial,Vector3,Matrix4} from 'three';
import {makePostField} from '../src/post-impact.js';
import {roadsidePost} from '../src/collision.js';
import {CHUNK,CINEMA_PERIOD,selectRoute,roadCenter,detourForChunk} from '../src/coastline.js';
import {addDetourScenery} from '../src/detour-scenery.js';
import {surfaceHeightAt} from '../src/road-surface.js';

// Sprites only need a canvas when the field is constructed. Geometry and motion are real.
globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
function firstHighway(){
  selectRoute(187);
  return Array.from({length:CINEMA_PERIOD/CHUNK},(_,i)=>detourForChunk(i)).find(route=>route?.kind==='highway');
}
function setup(){
  const highway=firstHighway(),markers=[];
  const index=Math.floor((highway.start+highway.length/3)/CHUNK);
  addDetourScenery(index,highway,()=>{},[],[],markers);
  const post=markers.find(item=>item.kind==='roadside-post');
  const {distance:s,x}=post,floor=surfaceHeightAt(x,s);
  const posts=makePostField(new Scene()),group=new Group(),events=[];
  posts.setListener((name,a)=>events.push({name,angle:a.angle,x:a.x,s:a.s}));
  posts.attach(group,Math.floor(s/CHUNK)*CHUNK,[post]);
  function pass(speed,offset=0,height=floor){
    let factor=1;
    for(let i=0;i<80;i++){
      const before=s-3+i*.10;
      factor*=posts.sweep(x+offset,before,x+offset,before+.1,0,undefined,height,speed);
      posts.step(1/60);
    }
    for(let i=0;i<250;i++)posts.step(1/60);
    return factor;
  }
  return {pass,post,group,posts,events,floor};
}
test('a direct hit drops one post, keeps its resting pose across streaming and resets for replay',()=>{
  const {posts,post,group,pass,events}=setup();
  assert.ok(posts.blocksWalk(post.x,post.distance));
  assert.ok(pass(11.7)<1);
  assert.deepEqual(events.map(e=>e.name),['break','land','rest']);
  assert.ok(Math.abs(group.children[0].quaternion.x)>.58);
  const pose=group.children[0].position.toArray();
  assert.equal(posts.blocksWalk(post.x,post.distance),false);
  assert.equal(pass(11.7),1);
  posts.detach([post]);assert.equal(group.children.length,0);
  posts.attach(group,Math.floor(post.distance/CHUNK)*CHUNK,[post]);assert.deepEqual(group.children[0].position.toArray(),pose);
  posts.reset();assert.equal(group.children[0].quaternion.w,1);
  assert.ok(posts.blocksWalk(post.x,post.distance));
});
test('a brush recovers, while a pass alongside or above the post misses',()=>{
  const {pass,post,posts,events}=setup();
  assert.equal(pass(12,.9),1);
  assert.equal(pass(12,0,post.top+.1),1);
  assert.ok(pass(4.7,-.20)<1);
  assert.deepEqual(events.map(e=>e.name),['brush','upright']);
  assert.ok(posts.blocksWalk(post.x,post.distance));
  pass(11.7);
  assert.deepEqual(events.slice(-3).map(e=>e.name),['break','land','rest']);
});

test('a fast hit reaches the ground while the wheelbase is still over the post',()=>{
  for(const speed of [11.7,20,40,-11.7]){
    const {post,posts,floor}=setup(), times={};
    let now=0,s=post.distance-4*Math.sign(speed);
    posts.setListener(kind=>{times[kind]=now;});
    for(let i=0;i<80;i++){
      const next=s+speed/60;
      now=i/60;
      posts.sweep(post.x,s,post.x,next,0,undefined,floor,speed);
      posts.step(1/60);
      s=next;
      if(times.land===now){
        assert.ok(Math.abs(s-post.distance)<1.02,'rear wheel has already passed');
      }
    }
    assert.ok((times.land-times.break)*Math.abs(speed)<=1.30);
    assert.ok(times.rest-times.break<.25);
  }
});

test('both grazing sides bend outward from a fixed foot and keep the reflector near its original height',()=>{
  for(const side of [-1,1]){
    const {post,posts,group,floor}=setup(),mesh=group.children[0];
    const rest=mesh.geometry.attributes.position,root=mesh.position.clone();
    const tip=Array.from({length:rest.count},(_,i)=>i).find(i=>rest.getY(i)>.75 && rest.getX(i)===0 && rest.getZ(i)===0);
    let sweep=0, drop=0, forward=0;
    for(let i=0;i<130;i++){
      const s=post.distance-3+i*4.7/60, x=post.x-side*.25;
      posts.sweep(x,s,x,s+4.7/60,0,undefined,floor,4.7);
      posts.step(1/60);
      const p=mesh.geometry.attributes.position;
      assert.deepEqual(mesh.position.toArray(),root.toArray());
      for(let j=0;j<p.count;j++)if(rest.getY(j)<.074){
        assert.equal(p.getX(j),rest.getX(j));assert.equal(p.getY(j),rest.getY(j));assert.equal(p.getZ(j),rest.getZ(j));
      }
      sweep=Math.max(sweep,side*p.getX(tip));
      drop=Math.max(drop,rest.getY(tip)-p.getY(tip));
      forward=Math.max(forward,Math.abs(p.getZ(tip)));
    }
    assert.ok(sweep>.17 && sweep<.27);
    assert.ok(drop<.065 && forward<.035);
    assert.equal(mesh.geometry.attributes.position,rest);
  }
});

test('the highway sign falls as one piece on its shoulder, survives streaming, and resets with the next ride',()=>{
  const entry=firstHighway().start+4,s=entry+.102,x=roadCenter(entry)+7.9;
  for(const yaw of [0,Math.PI,.87,-Math.PI/2]){
    const sign=roadSign('highwayTurn',x,s,0,true), floor=surfaceHeightAt(x,s);
    const material=new MeshBasicMaterial(),box=new BoxGeometry();
    const field=makePostField(new Scene(),makeSignView({concrete:[[box,material]],highwayTurn:[[new PlaneGeometry(),material]]}));
    const group=new Group(),neighbour=roadsidePost(x+20,s,floor);
    field.attach(group,s,[sign,neighbour]);
    const mesh=group.children[0],local=mesh.children.map(m=>m.position.clone()),events=[];
    field.setListener((kind,state)=>events.push([kind,state.age]));
    let distance=-4;
    for(let i=0;i<42;i++){
      const before=distance;distance+=20/60;
      field.sweep(x-before*Math.sin(yaw),s+before*Math.cos(yaw),x-distance*Math.sin(yaw),s+distance*Math.cos(yaw),yaw,undefined,floor,20);
      field.step(1/60);
    }
    assert.deepEqual(events.map(([kind])=>kind),['break','land','rest']);
    assert.ok(events[1][1]<.105);
    assert.deepEqual(mesh.children.map(m=>m.position),local);
    const gaps=[];
    for(const edge of [-1,1])for(const height of [sign.plate.top,sign.plate.bottom])for(const face of [-1,1]){
      const corner=mesh.localToWorld(new Vector3(edge*sign.plate.width/2,height,sign.plate.offset+face*sign.plate.depth/2));
      gaps.push(corner.y-surfaceHeightAt(corner.x,s-corner.z));
    }
    const contact=Math.min(...gaps);
    assert.ok(contact>=-.015 && contact<.025,`lowest plate corner ${contact} at yaw ${yaw}`);
    const position=mesh.position.clone(),rotation=mesh.quaternion.clone();
    field.detach([sign,neighbour]);field.attach(group,s,[sign,neighbour]);
    assert.deepEqual(group.children[0].position,position);assert.ok(group.children[0].quaternion.equals(rotation));
    assert.ok(field.blocksWalk(x+20,s));assert.ok(!field.blocksWalk(x,s));
    field.reset();assert.equal(group.children[0].quaternion.w,1);assert.ok(field.blocksWalk(x,s));
  }
});

test('a rider brushing a wide plate rocks the whole sign from its foot; high signs leave room beneath them',()=>{
  const s=firstHighway().start+4;
  for(const type of ['highwayReturn','speedSign','noEntry','parkingSign']){
    const direction=type==='highwayReturn',x=roadCenter(s)+7.9,floor=surfaceHeightAt(x,s);
    const sign=roadSign(type,x,s,Math.PI,direction);
    const material=new MeshBasicMaterial(),box=new BoxGeometry(),part=[box,material,false,new Matrix4().makeTranslation(0,1.1,0)];
    const field=makePostField(new Scene(),makeSignView({concrete:[[box,material]],[type]:[part]})),group=new Group(),events=[];
    field.attach(group,s,[sign]);field.setListener(kind=>events.push(kind));
    const mesh=group.children[0],foot=mesh.position.clone(),rest=mesh.quaternion.clone();
    let swing=0;
    for(let i=0;i<120;i++){
      const from=s-3+i*.085, side=direction?1:.49;
      field.sweep(x+side,from,x+side,from+.085,0,undefined,floor,12);
      field.step(1/60);assert.deepEqual(mesh.position,foot);
      swing=Math.max(swing,mesh.quaternion.angleTo(rest));
    }
    if(direction){
      assert.deepEqual(events,['brush','upright']);assert.ok(swing>.08 && swing<.23);
      assert.ok(mesh.quaternion.angleTo(rest)<.00001);
    }else{
      assert.deepEqual(events,[]);
      field.sweep(x,s-1,x,s,0,undefined,floor,15);
      for(let i=0;i<40;i++)field.step(1/60);
      assert.deepEqual(events,['break','land','rest']);
    }
  }
});
