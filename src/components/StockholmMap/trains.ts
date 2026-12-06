import type { CityTrain } from "./cityGeometry";

/*
 * Trains on their routes (scripts/stockholm/add_rail.py). Pure data, no three.js.
 * Map meters: x = east, y = north. A train's position is the distance of its front along the route.
 * A train comes in from the map edge, slows down to its stop, waits, then either backs out the
 * way it came (a terminating train, like the Arlanda Express at Central) or carries on.
 */

export interface TrainSpec {
  cars: number;
  carLength: number;
}

export interface TrainTiming {
  speed: number;
  dwell: number;
  wait: number;
  // m/s², for both speeding up and slowing down
  accel: number;
}

const IN = 0;
const DWELL = 1;
const OUT = 2;
const ON = 3;
const WAIT = 4;

// gap between two cars, m
export const CAR_GAP = 1;

export class Train {
  xs: Float64Array;
  ys: Float64Array;
  cum: Float64Array;
  len: number;
  stop: number;
  back: boolean;
  hide: number[];
  spec: TrainSpec;
  // front distance along the route, speed (positive = towards the stop) and phase
  s = 0;
  v = 0;
  phase = IN;
  timer = 0;

  constructor(route: CityTrain, spec: TrainSpec) {
    const n = route.p.length / 2;
    this.xs = new Float64Array(n);
    this.ys = new Float64Array(n);
    this.cum = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      this.xs[i] = route.p[2 * i] / 10;
      this.ys[i] = route.p[2 * i + 1] / 10;
      if (i)
        this.cum[i] =
          this.cum[i - 1] +
          Math.hypot(this.xs[i] - this.xs[i - 1], this.ys[i] - this.ys[i - 1]);
    }
    this.len = this.cum[n - 1];
    this.stop = Math.min(route.stop, this.len);
    this.back = route.back;
    this.hide = route.hide;
    this.spec = spec;
  }

  get length() {
    return this.spec.cars * (this.spec.carLength + CAR_GAP) - CAR_GAP;
  }

  // Distance along the route of the point nearest (x, y).
  nearest(x: number, y: number) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.xs.length; i++) {
      const d = (this.xs[i] - x) ** 2 + (this.ys[i] - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = this.cum[i];
      }
    }
    return best;
  }

  // Start rolling in with the front at s.
  place(s: number, speed: number) {
    this.s = Math.min(s, this.stop);
    this.v = speed;
    this.phase = IN;
  }

  // Start waiting at the stop, with t seconds left.
  dwellAt(t: number) {
    this.s = this.stop;
    this.v = 0;
    this.phase = DWELL;
    this.timer = t;
  }

  update(dt: number, t: TrainTiming, rand: () => number) {
    // short steps, so a sped-up clock still brakes in time
    while (dt > 0) {
      const h = Math.min(dt, 0.2);
      dt -= h;
      this.step(h, t, rand);
    }
  }

  private step(h: number, t: TrainTiming, rand: () => number) {
    const a = t.accel;
    if (this.phase === IN) {
      const left = this.stop - this.s;
      const brake = Math.sqrt(Math.max(2 * a * left, 0));
      this.v = Math.min(this.v + a * h, t.speed, brake);
      this.s += Math.max(this.v, 0.3) * h;
      if (this.s >= this.stop - 0.05) {
        this.s = this.stop;
        this.v = 0;
        this.phase = DWELL;
        this.timer = t.dwell;
      }
    } else if (this.phase === DWELL) {
      this.timer -= h;
      if (this.timer <= 0) this.phase = this.back ? OUT : ON;
    } else if (this.phase === OUT) {
      this.v = Math.min(this.v + a * h, t.speed);
      this.s -= this.v * h;
      if (this.s - this.length < -20) {
        this.phase = WAIT;
        this.timer = t.wait * (0.6 + rand() * 0.8);
      }
    } else if (this.phase === ON) {
      this.v = Math.min(this.v + a * h, t.speed);
      this.s += this.v * h;
      if (this.s - this.length > this.len + 20) {
        this.phase = WAIT;
        this.timer = t.wait * (0.6 + rand() * 0.8);
      }
    } else {
      this.timer -= h;
      if (this.timer <= 0) this.place(0, t.speed);
    }
  }

  hidden(d: number) {
    if (d < 0 || d > this.len) return true;
    for (let i = 0; i < this.hide.length; i += 2)
      if (d > this.hide[i] && d < this.hide[i + 1]) return true;
    return false;
  }

  // Point at distance d along the route, written to out[0], out[1].
  at(d: number, out: Float64Array) {
    const c = this.cum;
    const dd = Math.min(Math.max(d, 0), this.len);
    let lo = 0;
    let hi = c.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (c[mid] <= dd) lo = mid;
      else hi = mid;
    }
    const seg = c[hi] - c[lo] || 1;
    const u = (dd - c[lo]) / seg;
    out[0] = this.xs[lo] + (this.xs[hi] - this.xs[lo]) * u;
    out[1] = this.ys[lo] + (this.ys[hi] - this.ys[lo]) * u;
  }
}
