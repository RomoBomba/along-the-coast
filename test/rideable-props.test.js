import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { makeSurfaceProbe, planterGeometry, rideableSurface } from '../src/rideable-props.js';

function close(actual,expected) {
  assert(Math.abs(actual-expected)<.00001,`Expected ${expected}, got ${actual}`);
}

test('the sides and ends of a planter rise continuously to the rim', () => {
  const prop=rideableSurface(planterGeometry(),new Matrix4().makeScale(1.92,.35,5.2));
  const height=makeSurfaceProbe();
  close(height(1,0,0,[prop]),0);
  close(height(0,2.7,0,[prop]),0);
  close(height(0,0,0,[prop]),.35);
  for (const ramp of [height(.78,0,0,[prop]),height(0,2.34,0,[prop])]) assert(ramp>.08 && ramp<.32);
});

test('surface sampling accounts for each prop transform and ignores buried geometry', () => {
  const matrix=new Matrix4().compose(new Vector3(3,.15,7),
    new Quaternion().setFromEuler(new Euler(0,.7,0)),new Vector3(1,.3,1.8));
  const prop=rideableSurface(new BoxGeometry(),matrix);
  const height=makeSurfaceProbe();
  close(height(3,7,.08,[prop]),.30);
  close(height(3,7,.45,[prop]),.45);
  close(height(5,7,.08,[prop]),.08);
});
