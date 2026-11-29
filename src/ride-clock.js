// Allow ordinary slow frames to catch up, with a bound on work after a stall.
export const RIDE_STEP = 1/60;
const maxSteps = 12;

export class RideClock {
  remainder = 0;
  reset() {
    this.remainder = 0;
  }
  advance(seconds, step) {
    const total = this.remainder + Math.min(Math.max(0, seconds), maxSteps*RIDE_STEP);
    const count = Math.floor(total/RIDE_STEP + 1e-9);
    this.remainder = Math.max(0, total-count*RIDE_STEP);
    for (let i=0; i<count; i++) step(RIDE_STEP);
  }
}
