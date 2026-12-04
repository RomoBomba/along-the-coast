import {makeResidents} from '../residents.js';
import {townResidents} from './resident-routes.js';
import * as T from 'three';
import {CityObjects} from './render.js';
import {makeStreets} from './streets.js';
import {wheel} from './wheel.js';
import {makeBus} from './bus.js';
import {makeTownBicycles} from './bicycles.js';
import {fitPackedContact,placeContact} from '../fitted-contact.js';
import {CINEMA_PERIOD,townOrigin,roadCenter} from '../coastline.js';
import {bikeContact,walkerHits,walkerSupport,walkingTop} from '../collision.js';
import {cameraSolids,townCameraShells} from '../follow-camera.js';
import {backEdge,nearZ,farZ,motelWalkwayHeight} from './layout.js';

export function makeTown(scene,renderer,models,art,[shadowGeometry,shadowMaterial],walkers,contacts,trackCityBatch){
  const group=new T.Group(),city=new CityObjects(group,models);
  const vehicleShapes={};
  for(const name of ['fire-engine','police-car','city-bus']){
    const {packed,size}=models[name];
    vehicleShapes[name]=fitPackedContact(packed,.22);
    const geo=shadowGeometry.clone().scale(size.x*1.24,1,size.z*1.10).translate(0,.022,0);
    packed.add(new T.Mesh(geo,shadowMaterial));
  }
  const vehicles=[];
  function parkVehicle(model,x,z,yaw,y,driver){
    city.place(model,x,z,yaw,1,y,{solid:false});
    city.solids.push(placeContact(vehicleShapes[model],x,-z,y,1,yaw));
    vehicles.push({model,driver,pose:new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z)});
  }
  makeStreets(group,city,renderer,art,parkVehicle,trackCityBatch);city.finish(trackCityBatch);
  const shells=townCameraShells(group);
  const cameraSweep=cameraSolids(city.solids.concat(shells));
  const bicycles=makeTownBicycles(group,models['step-through-shopping-bicycle'].packed);
  const residents=makeResidents(group,townResidents,walkers,contacts);
  const cityPose=new T.Matrix4();
  const spin=wheel(group,models['ferris-wheel']);
  const coach=models['city-bus'].packed.clone(),bus=makeBus();
  group.add(coach);scene.add(group);
  const obstacles=city.solids;
  const pedestrianObstacles=obstacles.flatMap(o=>o.walkParts??o).concat(city.walkOnly);
  const surfaces=pedestrianObstacles.filter(o=>walkingTop(o)!==undefined);
  let worldSurfaces=[];
  const viewer=new T.Vector3();
  let origin,seed;
  function prepare(distance,rideSeed){
    const sector=Math.round((distance-124)/CINEMA_PERIOD),next=townOrigin(sector);
    if(origin?.s!==next.s||seed!==rideSeed){
      origin=next;seed=rideSeed;
      bicycles.prepare(sector,rideSeed);
      worldSurfaces=surfaces.map(o=>({...o,x:origin.x+o.x,distance:origin.s+o.distance}));
      bus.reset(origin);residents.place(origin.x,origin.s);
    }
    group.visible=Math.abs(distance-origin.s)<485;
  }
  function local(x,s){return group.visible&&x>origin.x+2&&x<origin.x+backEdge+3&&s>=origin.s-farZ-3&&s<=origin.s-nearZ+3;}
  return {
    get visible(){return group.visible;},
    prepare,
    step(dt,rider,walker,cars,signal){
      if(!group.visible)return;
      const impact=bus.step(dt,origin,rider,walker,cars,signal);
      bicycles.step(dt);
      return impact;
    },
    strikeBicycles(x,s,endX,endS,yaw,profile,y){
      return group.visible && bicycles.strike(x-origin.x,s-origin.s,endX-origin.x,endS-origin.s,yaw,profile,y);
    },
    nearSpawn(x,s){return group.visible && bus.nearSpawn(x,s);},
    clearance(car){return group.visible?bus.clearance(car):Infinity;},
    update(distance,x,s,t){
      if(!group.visible)return;
      group.position.set(origin.x,0,distance-origin.s);spin(t);
      viewer.set(x-origin.x,1.6,origin.s-s);city.cull(viewer);bicycles.cull(viewer);
      const p=bus.pose;coach.position.set(p.x-origin.x,.015,origin.s-p.s);coach.rotation.y=p.yaw;
    },
    drawPeople(time,camera,frustum,drivers){
      if(!group.visible)return;
      residents.draw(time,camera,frustum);
      group.updateMatrix();
      for(const {model,driver,pose} of vehicles)drivers.put(model,driver,cityPose.multiplyMatrices(group.matrix,pose));
      coach.updateMatrix();
      drivers.put('city-bus',4,cityPose.multiplyMatrices(group.matrix,coach.matrix));
    },
    floorAt(x,s){return origin && group.visible ? motelWalkwayHeight(x-origin.x,origin.s-s) : -Infinity;},
    get coach(){return group.visible?bus.pose:null;},
    visitSolids(visit,mesh){
      if(!group.visible)return;
      for(const o of obstacles)visit(o,origin.x,origin.s);
      for(const o of city.walkOnly)visit(o,origin.x,origin.s);
      for(const o of shells)mesh(o.mesh.geometry,o.mesh.matrixWorld,origin.x,origin.s);
    },
    bikeContactAt(x,s,yaw,profile,y){
      if(!group.visible)return false;
      if(bikeContact(x,s,yaw,[bus.pose.body],profile,y))return bus.pose;
      if(!local(x,s))return false;
      const hit=bikeContact(x-origin.x,s-origin.s,yaw,obstacles,profile,y);
      return hit && {...hit,x:hit.x+origin.x,distance:hit.distance+origin.s};
    },
    jumpBoxes(){return group.visible ? worldSurfaces : [];},
    walkSupportAt(x,s,y,radius){
      return local(x,s) ? walkerSupport(x-origin.x,s-origin.s,surfaces,y,radius) : -Infinity;
    },
    cameraFraction(x,y,s,dx,dy,ds,r){
      return group.visible ? cameraSweep(x-origin.x,y,s-origin.s,dx,dy,ds,r) : 1;
    },
    blocksWalk(x,s,feetY){
      return group.visible && (walkerHits(x,s,[bus.pose.body]) ||
        (local(x,s)&&(walkerHits(x-origin.x,s-origin.s,pedestrianObstacles,.24,feetY) ||
          bicycles.blocksWalk(x-origin.x,s-origin.s,feetY))));
    },
    walkStop(x,s){
      if(!local(x,s)||x<roadCenter(s)+3.8)return null;
      const parking={left:origin.x+2,right:origin.x+backEdge,front:origin.s-farZ,back:origin.s-nearZ};
      return {parking,door:{x:origin.x+44,s},entry:{x,s}};
    }
  };
}
