import { MathUtils } from 'three';

// The extra steering builds from 5 to 20 km/h and fades again at highway speeds.
function speedFactor(speed, fadeEndKmh) {
  const riding = MathUtils.smoothstep(speed, 5 / 3.6, 20 / 3.6);
  const highway = MathUtils.smoothstep(speed, 65 / 3.6, fadeEndKmh / 3.6);
  return riding * (1 - highway);
}

export function turnGain(speed) {
  return 1 + 0.80 * speedFactor(speed, 125);
}

export function updateSteering(current, input, speed, dt) {
  const boost = speedFactor(speed, 105);
  const rate = input === 0 ? 6.6 + 0.85 * boost : 4.6 + 1.05 * boost;
  return MathUtils.damp(current, input, rate, dt);
}

// Signed angle between the chassis and its direction of travel under rear braking.
export function updateDriftSlip(current, steer, speed, dt) {
  const target = steer * .66 * MathUtils.smoothstep(speed, 1, 8);
  const angle = MathUtils.damp(current, target, steer ? 5.2 : 4.2, dt);
  return Math.abs(angle) < .001 ? 0 : angle;
}
