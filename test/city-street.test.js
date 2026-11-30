import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK, roadCenter } from '../src/coastline.js';
import { bikeHits } from '../src/collision.js';
import { streetBlock, hasSportsCourt, hasBuildingSite } from '../src/city-street.js';
import { surfaceHeightAt } from '../src/road-surface.js';

function fixtures(i) {
  const placed=[],reservations=[],obstacles=[],markers=[];
  const block=streetBlock(i,(...part)=>placed.push(part),reservations,obstacles,markers);
  return {block,placed,reservations,obstacles,markers};
}

test('court rails protect the sidewalk while the central gate and playing surface stay open',()=>{
  for(const i of [-22,2,26]){
    assert.ok(hasSportsCourt(i));
    const {block,placed,obstacles}=fixtures(i);block.court();
    const start=i*CHUNK,s=start+22,x=roadCenter(s)+23.4;
    assert.equal(placed.filter(p=>p[0]==='basketHoop').length,2);
    assert.equal(placed.filter(p=>p[0]==='gameBall').length,1);
    for(const [,px,,z,,,,,yaw] of placed.filter(p=>p[0]==='rail')){
      assert.ok(bikeHits(px+.96*Math.cos(yaw),start-z+.96*Math.sin(yaw),0,obstacles));
    }
    for(let dx=-17;dx<8;dx+=.25)for(const yaw of [Math.PI/2,-Math.PI/2])
      assert.equal(bikeHits(x+dx,s,yaw,obstacles),false);
    for(let ds=-16;ds<=16;ds+=1)for(let dx=-9.5;dx<=9.5;dx+=.5)
      assert.ok(surfaceHeightAt(x+dx,s+ds)<.18);
  }
});

test('the building site replaces a rare frontage and its open structural bays are traversable',()=>{
  for(const i of [-25,11,47]){
    const {block,obstacles}=fixtures(i);block.construction();
    const s=i*CHUNK+22,x=roadCenter(s)+30.5;
    assert.ok(hasBuildingSite(i));assert.ok(!hasBuildingSite(i+12));
    assert.ok(bikeHits(x-6,s-3,0,obstacles));
    assert.ok(!bikeHits(x-9,s-3,0,obstacles));
    assert.ok(!bikeHits(x-15.6,s+4.4,Math.PI/2,obstacles));
  }
});

test('the bakery respects occupied plots and roadside signs leave the parking approach open',()=>{
  const {block,placed,reservations,obstacles}=fixtures(1);
  reservations.push({left:-65,right:90,front:84,back:168});
  block.bakery();assert.equal(placed.length,0);
  reservations.length=0;block.bakery();
  assert.ok(placed.some(p=>p[0]==='bakery') && placed.some(p=>p[0]==='strelitzia'));
  assert.ok(reservations.length && obstacles.length);
  for(const i of [5,17]){
    const site=fixtures(i);site.block.parkingSign();
    assert.ok(site.markers.some(p=>p.signType==='parkingSign'));
    for(let ds=0;ds<32;ds+=.5){
      const s=i*CHUNK+ds;
      assert.ok(!bikeHits(roadCenter(s)+.8+.235*ds,s,-.23,site.markers));
    }
  }
});

test('beach crossing steers clear of sidewalk planters and parked cars',()=>{
  const {block,placed,reservations,obstacles}=fixtures(1);
  const start=CHUNK,entry=start+45;
  const planters=[[roadCenter(entry)+9.7,0,-45,1.92,.35,5,'#cdbba5']];
  const x=roadCenter(entry)+6.6;
  reservations.push({left:x-1.4,right:x+1.4,front:entry-10,back:entry-1});
  const s=block.crossing(entry,planters);
  assert.ok(s>entry+4 && s<=entry+9);
  assert.equal(placed.filter(p=>p[0]==='signal').length,2);
  for(const lateral of [-3,-1.6,0,1.6,3])for(let at=s-5;at<s+5;at+=.5)
    assert.ok(!bikeHits(roadCenter(at)+lateral,at,0,obstacles));
});
