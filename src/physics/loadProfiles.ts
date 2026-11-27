import type { LoadProfileType } from '../contracts/MotorState';
import { TANH_REG_SPEED_RAD_S } from './constants';

/**
 * Evaluates mechanical load torque M_load(omega_m) with proper sign symmetry.
 * Positive M_load opposes positive rotation (except ACTIVE_HOIST where M_load = setpointNm
 * independently of rotation direction).
 */
export function evaluateLoadTorque(
  profile: LoadProfileType,
  setpointNm: number,
  omegaMechRadS: number,
  ratedOmegaMechRadS: number,
): number {
  switch (profile) {
    case 'CONSTANT_PASSIVE':
      return setpointNm * Math.tanh(omegaMechRadS / TANH_REG_SPEED_RAD_S);
    case 'LINEAR_VISCOUS':
      return setpointNm * (omegaMechRadS / ratedOmegaMechRadS);
    case 'QUADRATIC_FAN': {
      const ratio = omegaMechRadS / ratedOmegaMechRadS;
      return setpointNm * ratio * Math.abs(ratio);
    }
    case 'ACTIVE_HOIST':
      return setpointNm;
  }
}
