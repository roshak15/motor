import type {
  CalibratedParamKey,
  ConnectionType,
  MotorNameplateSpec,
} from '../contracts/MotorState';

/**
 * Reference nameplate specifications for Siemens SIMOTICS GP 1LE1003-1BB22-2AA4
 * (4 kW, IE3, 400 V D / 690 V Y, 50 Hz, 4-pole).
 * All values are in base SI units.
 */
export const REFERENCE_NAMEPLATE: MotorNameplateSpec = {
  ratedPowerW: 4000,
  ratedLineVoltageV: 400,
  ratedFrequencyHz: 50,
  polePairs: 2,
  ratedOmegaMechRadS: (1460 * 2 * Math.PI) / 60,
  ratedLineCurrentA: 7.9,
  ratedShaftTorqueNm: 26.2,
  ratedEfficiency: 0.886,
  ratedPowerFactor: 0.82,
  startingTorqueRatio: 2.5,
  breakdownTorqueRatio: 3.1,
  startingCurrentRatio: 6.8,
  rotorInertiaKgM2: 0.011,
} as const;

export const REFERENCE_PRESET_META = {
  id: 'siemens-1le1003-4kw',
  name: 'Siemens SIMOTICS GP 4 kW (4pól, IE3)',
  manufacturer: 'Siemens',
  designation: '1LE1003-1BB22-2AA4',
  standard: 'ČSN EN IEC 60034',
  source: 'reference-dataset-spse',
  nominalConnection: 'D' as ConnectionType,
} as const;

/** Fixed nominal mechanical & ventilation loss at rated speed (1.5 % of P_N). */
export const MECH_LOSS_NOMINAL_W = 60;

/** Reference rotor frequency used in the skin-effect scaling sqrt(f_r / 50). */
export const SKIN_REF_FREQUENCY_HZ = 50;

/** Production RK4 integration step size (0.5 ms). */
export const DEFAULT_TIME_STEP_S = 0.0005;

/** Maximum VFD stator frequency (Hz). */
export const F1_MAX_HZ = 80;

/** Low-frequency scalar U/f voltage boost (V). */
export const U_BOOST_V = 12;

/** Below this frequency (Hz), AC excitation collapses to zero (de-energized). */
export const LOW_FREQ_CUTOFF_HZ = 0.05;

/** Above this frequency (Hz), AC voltage equals commanded line voltage without fading. */
export const LOW_FREQ_FADE_END_HZ = 0.5;

/** Electromagnetic holding brake engagement delay after de-energization (s). */
export const HOLDING_BRAKE_DELAY_S = 0.2;

/** Maximum holding brake torque (Nm). */
export const HOLDING_BRAKE_MAX_TORQUE_NM = 100;

/** Shaft speed threshold below which engaged holding brake locks the rotor (rad/s). */
export const HOLDING_BRAKE_LOCK_SPEED_RAD_S = 0.5;

/** Smooth regularization speed scale for tanh friction / holding brake (rad/s). */
export const TANH_REG_SPEED_RAD_S = 0.2;

/** Operating mode STOPPED hysteresis thresholds (rad/s). */
export const STOPPED_ENTER_RAD_S = 0.5;
export const STOPPED_EXIT_RAD_S = 0.8;

/** Default Y/D starter timing (s). */
export const YD_SWITCH_TIME_S = 1.5;
export const YD_DEAD_TIME_S = 0.04;

/** Default VFD scalar ramp rate (Hz/s) and DC injection braking current (A). */
export const VFD_RAMP_HZ_PER_S = 25;
export const DC_INJECTION_CURRENT_A = 12;

/** Default coupled mechanical load inertia (J_total = 0.011 + 0.089 = 0.100 kg*m^2) and nominal load torque. */
export const DEFAULT_LOAD_INERTIA_KG_M2 = 0.089;
export const NOMINAL_LOAD_TORQUE_NM = 26.2;

/** Scenario trigger timestamps (s). */
export const PLUGGING_REVERSE_AT_S = 2.0;
export const DC_INJECTION_START_AT_S = 2.0;

/** UI / config clamping ranges in base SI units. */
export const HOIST_TORQUE_RANGE_NM: readonly [number, number] = [-40, 50];
export const LOAD_INERTIA_RANGE_KG_M2: readonly [number, number] = [0.005, 0.5];
export const TIME_SCALE_RANGE: readonly [number, number] = [0.02, 1.0];

/** Nameplate implied efficiency consistency warning threshold (1.5 percentage points). */
export const ETA_CONSISTENCY_TOLERANCE = 0.015;

/** Parameter bounds used by offline preset calibration (8 free parameters). */
export const CALIBRATION_PARAM_ORDER: readonly CalibratedParamKey[] = [
  'r1Ohm',
  'l1SigmaH',
  'lMH',
  'rFeOhm',
  'r2Prime0Ohm',
  'l2SigmaPrime0H',
  'kR',
  'kX',
] as const;

export const CALIBRATION_BOUNDS: Readonly<
  Record<CalibratedParamKey, { readonly min: number; readonly max: number; readonly logScale: boolean }>
> = {
  r1Ohm: { min: 0.05, max: 5, logScale: true },
  l1SigmaH: { min: 0.5e-3, max: 50e-3, logScale: true },
  lMH: { min: 30e-3, max: 600e-3, logScale: true },
  rFeOhm: { min: 100, max: 10000, logScale: true },
  r2Prime0Ohm: { min: 0.05, max: 5, logScale: true },
  l2SigmaPrime0H: { min: 0.5e-3, max: 50e-3, logScale: true },
  kR: { min: 0, max: 5, logScale: false },
  kX: { min: 0, max: 6, logScale: false },
} as const;

/**
 * Safety overspeed limit above maximum VFD synchronous speed:
 * omega_limit = 1.25 * max(omega_syncN, 2 * pi * f1Max / p).
 */
export function computeOmegaLimit(
  polePairs: number,
  ratedFrequencyHz: number,
  f1MaxHz: number,
): number {
  const omegaSyncRated = (2 * Math.PI * ratedFrequencyHz) / polePairs;
  const omegaSyncMax = (2 * Math.PI * f1MaxHz) / polePairs;
  return 1.25 * Math.max(omegaSyncRated, omegaSyncMax);
}
