import type { MotorOperatingMode, SupplyMode } from '../contracts/MotorState';
import { STOPPED_ENTER_RAD_S, STOPPED_EXIT_RAD_S } from './constants';

export interface OperatingModeInput {
  readonly isEnergized: boolean;
  readonly supplyMode: SupplyMode;
  readonly slip: number | null;
  readonly omegaMechRadS: number;
  readonly electromagneticTorqueNm: number;
  readonly shaftTorqueNm: number;
  readonly syncSpeedRadS: number | null;
  readonly isHoldingBrakeEngaged: boolean;
}

export interface OperatingModeResult {
  readonly mode: MotorOperatingMode;
  readonly regenLatched: boolean;
  readonly isStarting: boolean;
}

/**
 * Deterministic priority classification of MotorOperatingMode with hysteresis:
 * 1. De-energized (OPEN or AC with f_1 < 0.05 Hz): STOPPED vs COASTING (0.5 / 0.8 rad/s hysteresis)
 * 2. DC_BRAKING (supplyMode === 'DC_INJECTION')
 * 3. PLUGGING_BRAKING (AC, s > 1.0)
 * 4. REGEN_BRAKING (AC, entry s < -0.001, exit s > -0.0003, M_e * sign(omega_sync) < -0.05 Nm)
 * 5. NO_LOAD_NEAR_SYNC (AC, |s| <= 0.003 and |M_shaft| < 0.8 Nm)
 * 6. MOTORING (with isStarting flag when s > 0.15)
 */
export function classifyOperatingMode(
  prevMode: MotorOperatingMode,
  prevRegenLatched: boolean,
  input: OperatingModeInput,
): OperatingModeResult {
  if (!input.isEnergized) {
    const absOmega = Math.abs(input.omegaMechRadS);
    let mode: MotorOperatingMode;
    if (prevMode === 'STOPPED') {
      mode = absOmega > STOPPED_EXIT_RAD_S ? 'COASTING' : 'STOPPED';
    } else {
      const stoppedCondition =
        absOmega <= STOPPED_ENTER_RAD_S ||
        (input.isHoldingBrakeEngaged && input.omegaMechRadS === 0);
      mode = stoppedCondition ? 'STOPPED' : 'COASTING';
    }
    return { mode, regenLatched: false, isStarting: false };
  }

  if (input.supplyMode === 'DC_INJECTION') {
    return { mode: 'DC_BRAKING', regenLatched: false, isStarting: false };
  }

  const slip = input.slip;
  const omegaSync = input.syncSpeedRadS;

  if (slip !== null && slip > 1.0) {
    return { mode: 'PLUGGING_BRAKING', regenLatched: false, isStarting: false };
  }

  if (slip !== null && omegaSync !== null && omegaSync !== 0) {
    const regenTorqueActive =
      input.electromagneticTorqueNm * Math.sign(omegaSync) < -0.05;
    const slipInRegen = prevRegenLatched ? slip <= -0.0003 : slip < -0.001;
    if (regenTorqueActive && slipInRegen) {
      return { mode: 'REGEN_BRAKING', regenLatched: true, isStarting: false };
    }
  }

  if (
    slip !== null &&
    Math.abs(slip) <= 0.003 &&
    Math.abs(input.shaftTorqueNm) < 0.8
  ) {
    return { mode: 'NO_LOAD_NEAR_SYNC', regenLatched: false, isStarting: false };
  }

  return {
    mode: 'MOTORING',
    regenLatched: false,
    isStarting: slip !== null && slip > 0.15,
  };
}
