export type DerivativeFn = (state: Float64Array, derivativesOut: Float64Array) => void;

/**
 * Fixed-size 4th-order Runge-Kutta integrator with pre-allocated scratch buffers
 * (zero heap allocations per integration step).
 */
export class Rk4Integrator {
  private readonly size: number;
  private readonly k1: Float64Array;
  private readonly k2: Float64Array;
  private readonly k3: Float64Array;
  private readonly k4: Float64Array;
  private readonly tmp: Float64Array;

  constructor(size: number) {
    this.size = size;
    this.k1 = new Float64Array(size);
    this.k2 = new Float64Array(size);
    this.k3 = new Float64Array(size);
    this.k4 = new Float64Array(size);
    this.tmp = new Float64Array(size);
  }

  step(state: Float64Array, dtS: number, derivativeFn: DerivativeFn): void {
    const n = this.size;
    const halfDt = 0.5 * dtS;
    const sixthDt = dtS / 6;

    derivativeFn(state, this.k1);

    for (let i = 0; i < n; i++) {
      this.tmp[i] = state[i]! + halfDt * this.k1[i]!;
    }
    derivativeFn(this.tmp, this.k2);

    for (let i = 0; i < n; i++) {
      this.tmp[i] = state[i]! + halfDt * this.k2[i]!;
    }
    derivativeFn(this.tmp, this.k3);

    for (let i = 0; i < n; i++) {
      this.tmp[i] = state[i]! + dtS * this.k3[i]!;
    }
    derivativeFn(this.tmp, this.k4);

    for (let i = 0; i < n; i++) {
      state[i] =
        state[i]! +
        sixthDt * (this.k1[i]! + 2 * this.k2[i]! + 2 * this.k3[i]! + this.k4[i]!);
    }
  }
}
