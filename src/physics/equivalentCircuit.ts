import type {
  ConnectionFactor,
  MotorEquivalentCircuitParams,
  MotorNameplateSpec,
  MotorPreset,
  PhaseSequence,
  SimulationConfig,
  StaticCharacteristicPoint,
} from '../contracts/MotorState';
import {
  LOW_FREQ_CUTOFF_HZ,
  LOW_FREQ_FADE_END_HZ,
  SKIN_REF_FREQUENCY_HZ,
} from './constants';
import { evaluateLoadTorque } from './loadProfiles';

const SQRT3 = Math.sqrt(3);

function cleanZero(value: number): number {
  return value === 0 ? 0 : value;
}

export interface SkinAdjustedRotorParams {
  readonly r2PrimeOhm: number;
  readonly l2SigmaPrimeH: number;
}

export interface AcCircuitSolution {
  readonly omegaSyncRadS: number;
  readonly slip: number;
  readonly rotorFrequencyHz: number;
  readonly lineVoltageV: number;
  readonly phaseVoltageV: number;
  readonly voltageWindingRmsV: number;
  readonly lineCurrentA: number;
  readonly currentWindingRmsA: number;
  readonly currentPhaseRad: number;
  readonly airGapVoltageV: number;
  readonly airGapFluxRatio: number;
  readonly electricalInputPowerW: number;
  readonly statorCopperLossW: number;
  readonly coreLossW: number;
  readonly airGapPowerW: number;
  readonly rotorCopperLossW: number;
  readonly electromagneticMechPowerW: number;
  readonly electromagneticTorqueNm: number;
  readonly powerFactor: number | null;
}

export interface DcInjectionSolution {
  readonly rotorFrequencyHz: number;
  readonly lineVoltageV: number;
  readonly voltageWindingRmsV: number;
  readonly lineCurrentA: number;
  readonly currentWindingRmsA: number;
  readonly airGapFluxRatio: number;
  readonly electricalInputPowerW: number;
  readonly statorCopperLossW: number;
  readonly coreLossW: number;
  readonly airGapPowerW: number;
  readonly rotorCopperLossW: number;
  readonly electromagneticMechPowerW: number;
  readonly electromagneticTorqueNm: number;
}

export interface EvaluatedElectricalState {
  readonly isEnergized: boolean;
  readonly statorFrequencyHz: number;
  readonly rotorFrequencyHz: number;
  readonly syncSpeedRadS: number | null;
  readonly slip: number | null;
  readonly airGapFluxRatio: number;
  readonly voltageLineRmsV: number;
  readonly voltageWindingRmsV: number;
  readonly currentLineRmsA: number;
  readonly currentWindingRmsA: number;
  readonly currentPhaseRad: number;
  readonly powerFactor: number | null;
  readonly electricalInputPowerW: number;
  readonly statorCopperLossW: number;
  readonly coreLossW: number;
  readonly rotorCopperLossW: number;
  readonly airGapPowerW: number;
  readonly electromagneticMechPowerW: number;
  readonly electromagneticTorqueNm: number;
}

export interface BreakdownResult {
  readonly torqueNm: number;
  readonly slip: number;
}

/**
 * Rotor squirrel-cage skin-effect parameterization:
 * R_2'(f_r) = R_20' * (1 + k_R * sqrt(f_r / 50))
 * L_2sigma'(f_r) = L_2sigma0' / (1 + k_X * sqrt(f_r / 50))
 */
export function computeSkinAdjustedRotorParams(
  circuit: MotorEquivalentCircuitParams,
  rotorFrequencyHz: number,
): SkinAdjustedRotorParams {
  const factor = Math.sqrt(Math.max(0, rotorFrequencyHz) / SKIN_REF_FREQUENCY_HZ);
  return {
    r2PrimeOhm: circuit.r2Prime0Ohm * (1 + circuit.kR * factor),
    l2SigmaPrimeH: circuit.l2SigmaPrime0H / (1 + circuit.kX * factor),
  };
}

/**
 * Odd mechanical & ventilation loss torque:
 * M_mech_loss(omega_m) = (P_mech_loss_nominal / omega_N) * (omega_m / omega_N)
 * Ensures P_mech_loss = M_mech_loss * omega_m >= 0 and vanishes at omega_m = 0.
 */
export function evaluateMechanicalLossTorque(
  omegaMechRadS: number,
  nameplate: MotorNameplateSpec,
  circuit: MotorEquivalentCircuitParams,
): number {
  return (
    (circuit.mechLossNominalW / nameplate.ratedOmegaMechRadS) *
    (omegaMechRadS / nameplate.ratedOmegaMechRadS)
  );
}

/**
 * Commanded line-to-line AC voltage U_line_cmd(f_1) before low-frequency fadeout.
 */
export function computeCommandedLineVoltage(
  config: Pick<SimulationConfig, 'sourceProfile' | 'configuredLineVoltageV' | 'uBoostV'>,
  nameplate: Pick<MotorNameplateSpec, 'ratedLineVoltageV' | 'ratedFrequencyHz'>,
  frequencyHz: number,
): number {
  if (config.sourceProfile === 'GRID_DIRECT') {
    return config.configuredLineVoltageV;
  }
  const uLineN = nameplate.ratedLineVoltageV;
  const f1N = nameplate.ratedFrequencyHz;
  const raw = config.uBoostV + (uLineN - config.uBoostV) * (frequencyHz / f1N);
  return Math.min(uLineN, Math.max(0, raw));
}

/**
 * Applies smooth linear voltage fadeout in [0.05 Hz, 0.5 Hz) and zero cutoff below 0.05 Hz
 * BEFORE converting U_line to phase voltage U_LN = U_line / sqrt(3).
 */
export function applyLowFrequencyFade(commandedLineVoltageV: number, frequencyHz: number): number {
  if (frequencyHz < LOW_FREQ_CUTOFF_HZ) {
    return 0;
  }
  if (frequencyHz < LOW_FREQ_FADE_END_HZ) {
    const alpha =
      (frequencyHz - LOW_FREQ_CUTOFF_HZ) / (LOW_FREQ_FADE_END_HZ - LOW_FREQ_CUTOFF_HZ);
    return alpha * commandedLineVoltageV;
  }
  return commandedLineVoltageV;
}

/**
 * Single-phase T-equivalent AC solver (CSN EN IEC 60034-28) using the Y-equivalent convention:
 * - R_Fe placed in parallel with j*X_m behind (R_1 + j*X_1sigma)
 * - k_conn = 1 for Delta (D), k_conn = 3 for Star (Y)
 * - Non-singular rotor admittance Y_2'(s) = s / (R_2c + j * s * X_2c) valid even at s = 0.
 */
export function solveAcEquivalentCircuit(
  preset: MotorPreset,
  kConn: ConnectionFactor,
  lineVoltageV: number,
  frequencyHz: number,
  phaseSequence: PhaseSequence,
  omegaMechRadS: number,
): AcCircuitSolution {
  const { nameplate, circuit } = preset;
  const omegaSyncRadS = (phaseSequence * 2 * Math.PI * frequencyHz) / nameplate.polePairs;
  const slip = cleanZero((omegaSyncRadS - omegaMechRadS) / omegaSyncRadS);
  const rotorFrequencyHz = Math.abs(slip) * frequencyHz;

  const { r2PrimeOhm, l2SigmaPrimeH } = computeSkinAdjustedRotorParams(circuit, rotorFrequencyHz);

  const omegaEl = 2 * Math.PI * frequencyHz;
  const r1c = kConn * circuit.r1Ohm;
  const x1c = omegaEl * kConn * circuit.l1SigmaH;
  const rFec = kConn * circuit.rFeOhm;
  const xmc = omegaEl * kConn * circuit.lMH;
  const r2c = kConn * r2PrimeOhm;
  const x2c = omegaEl * kConn * l2SigmaPrimeH;

  // Non-singular rotor admittance: Y_2'(s) = s / (R_2c + j * s * X_2c)
  const sX2c = slip * x2c;
  const denom2 = r2c * r2c + sX2c * sX2c;
  const y2Re = (slip * r2c) / denom2;
  const y2Im = -(slip * sX2c) / denom2;

  // Air-gap parallel branch: Y_gap = 1/R_Fec - j/X_mc + Y_2'
  const yGapRe = 1 / rFec + y2Re;
  const yGapIm = -1 / xmc + y2Im;
  const yGapMag2 = yGapRe * yGapRe + yGapIm * yGapIm;
  const zGapRe = yGapRe / yGapMag2;
  const zGapIm = -yGapIm / yGapMag2;

  // Total per-phase impedance: Z_tot = (R_1c + j*X_1c) + Z_gap
  const zTotRe = r1c + zGapRe;
  const zTotIm = x1c + zGapIm;
  const zTotMag2 = zTotRe * zTotRe + zTotIm * zTotIm;

  // Supply phase voltage U_LN = U_line / sqrt(3) on real axis
  const phaseVoltageV = lineVoltageV / SQRT3;
  const i1Re = (phaseVoltageV * zTotRe) / zTotMag2;
  const i1Im = -(phaseVoltageV * zTotIm) / zTotMag2;
  const lineCurrentA = Math.hypot(i1Re, i1Im);
  const currentPhaseRad = Math.atan2(i1Im, i1Re);

  // Air-gap voltage phasor U_gap = U_LN - I_1 * (R_1c + j*X_1c)
  const uGapRe = phaseVoltageV - (i1Re * r1c - i1Im * x1c);
  const uGapIm = -(i1Re * x1c + i1Im * r1c);
  const uGapMag2 = uGapRe * uGapRe + uGapIm * uGapIm;
  const airGapVoltageV = Math.sqrt(uGapMag2);

  // Powers & losses
  const airGapPowerW = cleanZero(3 * uGapMag2 * y2Re);
  const electromagneticTorqueNm = cleanZero(airGapPowerW / omegaSyncRadS);
  const statorCopperLossW = cleanZero(3 * r1c * lineCurrentA * lineCurrentA);
  const coreLossW = cleanZero((3 * uGapMag2) / rFec);
  const rotorCopperLossW = cleanZero(slip * airGapPowerW);
  const electromagneticMechPowerW = cleanZero((1 - slip) * airGapPowerW);

  // Exact terminal active power P_1 = 3 * Re(U_LN * conj(I_1))
  const electricalInputPowerW = cleanZero(3 * phaseVoltageV * i1Re);

  const powerFactor =
    lineCurrentA > 1e-12 && lineVoltageV > 1e-12
      ? Math.max(-1, Math.min(1, electricalInputPowerW / (SQRT3 * lineVoltageV * lineCurrentA)))
      : null;

  const voltageWindingRmsV = kConn === 1 ? lineVoltageV : lineVoltageV / SQRT3;
  const currentWindingRmsA = kConn === 1 ? lineCurrentA / SQRT3 : lineCurrentA;

  const nominalFluxProxy = nameplate.ratedLineVoltageV / nameplate.ratedFrequencyHz;
  const airGapFluxRatio =
    (airGapVoltageV * Math.sqrt(3 / kConn)) / frequencyHz / nominalFluxProxy;

  return {
    omegaSyncRadS,
    slip,
    rotorFrequencyHz,
    lineVoltageV,
    phaseVoltageV,
    voltageWindingRmsV,
    lineCurrentA,
    currentWindingRmsA,
    currentPhaseRad,
    airGapVoltageV,
    airGapFluxRatio,
    electricalInputPowerW,
    statorCopperLossW,
    coreLossW,
    airGapPowerW,
    rotorCopperLossW,
    electromagneticMechPowerW,
    electromagneticTorqueNm,
    powerFactor,
  };
}

/**
 * Finds the positive-motoring breakdown torque M_max and corresponding slip s_max
 * over s in (0, 1] using a log-spaced grid + golden-section refinement.
 */
export function findBreakdownTorque(
  preset: MotorPreset,
  kConn: ConnectionFactor,
  lineVoltageV: number,
  frequencyHz: number,
): BreakdownResult {
  const omegaSync = (2 * Math.PI * frequencyHz) / preset.nameplate.polePairs;
  const evalAtSlip = (s: number): number => {
    const omegaM = omegaSync * (1 - s);
    return solveAcEquivalentCircuit(preset, kConn, lineVoltageV, frequencyHz, 1, omegaM)
      .electromagneticTorqueNm;
  };

  const gridCount = 200;
  const slips = new Float64Array(gridCount);
  let bestIdx = 0;
  let bestTorque = -Infinity;

  for (let i = 0; i < gridCount; i++) {
    const s = Math.pow(10, -4 + (4 * i) / (gridCount - 1));
    slips[i] = s;
    const torque = evalAtSlip(s);
    if (torque > bestTorque) {
      bestTorque = torque;
      bestIdx = i;
    }
  }

  let a = slips[Math.max(0, bestIdx - 1)]!;
  let b = slips[Math.min(gridCount - 1, bestIdx + 1)]!;
  const phi = (Math.sqrt(5) - 1) / 2;

  for (let iter = 0; iter < 60; iter++) {
    const c = b - phi * (b - a);
    const d = a + phi * (b - a);
    if (evalAtSlip(c) > evalAtSlip(d)) {
      b = d;
    } else {
      a = c;
    }
  }

  const sMid = 0.5 * (a + b);
  const tMid = evalAtSlip(sMid);
  if (tMid >= bestTorque) {
    return { torqueNm: tMid, slip: sMid };
  }
  return { torqueNm: bestTorque, slip: slips[bestIdx]! };
}

/**
 * Closed-form DC injection braking solver (DC current injected into terminals U and V, W open).
 * All T-circuit parameters scale by k_conn identically to the AC solver.
 */
export function solveDcInjectionBraking(
  preset: MotorPreset,
  kConn: ConnectionFactor,
  dcInjectionCurrentA: number,
  omegaMechRadS: number,
): DcInjectionSolution {
  const { nameplate, circuit } = preset;
  const p = nameplate.polePairs;
  const omegaE = p * Math.abs(omegaMechRadS);
  const rotorFrequencyHz = omegaE / (2 * Math.PI);

  const { r2PrimeOhm, l2SigmaPrimeH } = computeSkinAdjustedRotorParams(circuit, rotorFrequencyHz);

  const r1c = kConn * circuit.r1Ohm;
  const r2c = kConn * r2PrimeOhm;
  const lmc = kConn * circuit.lMH;
  const l2c = kConn * l2SigmaPrimeH;

  const i1Eq = Math.sqrt(2 / 3) * dcInjectionCurrentA;
  const reactiveTerm = omegaE * (lmc + l2c);
  const denom = r2c * r2c + reactiveTerm * reactiveTerm;

  const rawTorque =
    omegaMechRadS === 0 || dcInjectionCurrentA === 0
      ? 0
      : -(3 * p * p * r2c * lmc * lmc * i1Eq * i1Eq * omegaMechRadS) / denom;
  const electromagneticTorqueNm = rawTorque === 0 ? 0 : rawTorque;

  const lineVoltageV = 2 * r1c * dcInjectionCurrentA;
  const lineCurrentA = dcInjectionCurrentA;
  const voltageWindingRmsV = kConn === 3 ? lineVoltageV / 2 : lineVoltageV;
  const currentWindingRmsA = kConn === 3 ? dcInjectionCurrentA : (2 / 3) * dcInjectionCurrentA;

  const statorCopperLossW = cleanZero(2 * r1c * dcInjectionCurrentA * dcInjectionCurrentA);
  const electromagneticMechPowerW = cleanZero(electromagneticTorqueNm * omegaMechRadS);
  const rotorCopperLossW = cleanZero(-electromagneticMechPowerW);

  const staticAirGapFluxRatio =
    (Math.sqrt(3 / kConn) * lmc * i1Eq * 2 * Math.PI * nameplate.ratedFrequencyHz) /
    nameplate.ratedLineVoltageV;
  const cageShieldingFactor =
    omegaE === 0 ? 1 : Math.hypot(r2c, omegaE * l2c) / Math.sqrt(denom);
  const airGapFluxRatio = staticAirGapFluxRatio * cageShieldingFactor;

  return {
    rotorFrequencyHz,
    lineVoltageV,
    voltageWindingRmsV,
    lineCurrentA,
    currentWindingRmsA,
    airGapFluxRatio,
    electricalInputPowerW: statorCopperLossW,
    statorCopperLossW,
    coreLossW: 0,
    airGapPowerW: 0,
    rotorCopperLossW,
    electromagneticMechPowerW,
    electromagneticTorqueNm,
  };
}

/**
 * Unified electrical evaluator for AC, DC_INJECTION, and OPEN / sub-0.05 Hz de-energized states.
 */
export function evaluateElectricalState(
  preset: MotorPreset,
  config: Pick<
    SimulationConfig,
    | 'supplyMode'
    | 'sourceProfile'
    | 'k_conn'
    | 'phaseSequence'
    | 'configuredLineVoltageV'
    | 'frequencyHz'
    | 'uBoostV'
    | 'dcInjectionCurrentA'
  >,
  omegaMechRadS: number,
): EvaluatedElectricalState {
  if (
    config.supplyMode === 'OPEN' ||
    (config.supplyMode === 'AC' && config.frequencyHz < LOW_FREQ_CUTOFF_HZ)
  ) {
    return {
      isEnergized: false,
      statorFrequencyHz: 0,
      rotorFrequencyHz: 0,
      syncSpeedRadS: null,
      slip: null,
      airGapFluxRatio: 0,
      voltageLineRmsV: 0,
      voltageWindingRmsV: 0,
      currentLineRmsA: 0,
      currentWindingRmsA: 0,
      currentPhaseRad: 0,
      powerFactor: null,
      electricalInputPowerW: 0,
      statorCopperLossW: 0,
      coreLossW: 0,
      rotorCopperLossW: 0,
      airGapPowerW: 0,
      electromagneticMechPowerW: 0,
      electromagneticTorqueNm: 0,
    };
  }

  if (config.supplyMode === 'DC_INJECTION') {
    const dc = solveDcInjectionBraking(
      preset,
      config.k_conn,
      config.dcInjectionCurrentA,
      omegaMechRadS,
    );
    return {
      isEnergized: true,
      statorFrequencyHz: 0,
      rotorFrequencyHz: dc.rotorFrequencyHz,
      syncSpeedRadS: null,
      slip: null,
      airGapFluxRatio: dc.airGapFluxRatio,
      voltageLineRmsV: dc.lineVoltageV,
      voltageWindingRmsV: dc.voltageWindingRmsV,
      currentLineRmsA: dc.lineCurrentA,
      currentWindingRmsA: dc.currentWindingRmsA,
      currentPhaseRad: 0,
      powerFactor: null,
      electricalInputPowerW: dc.electricalInputPowerW,
      statorCopperLossW: dc.statorCopperLossW,
      coreLossW: dc.coreLossW,
      rotorCopperLossW: dc.rotorCopperLossW,
      airGapPowerW: dc.airGapPowerW,
      electromagneticMechPowerW: dc.electromagneticMechPowerW,
      electromagneticTorqueNm: dc.electromagneticTorqueNm,
    };
  }

  const commandedV = computeCommandedLineVoltage(
    config,
    preset.nameplate,
    config.frequencyHz,
  );
  const effectiveLineV = applyLowFrequencyFade(commandedV, config.frequencyHz);
  const ac = solveAcEquivalentCircuit(
    preset,
    config.k_conn,
    effectiveLineV,
    config.frequencyHz,
    config.phaseSequence,
    omegaMechRadS,
  );

  return {
    isEnergized: true,
    statorFrequencyHz: config.frequencyHz,
    rotorFrequencyHz: ac.rotorFrequencyHz,
    syncSpeedRadS: ac.omegaSyncRadS,
    slip: ac.slip,
    airGapFluxRatio: ac.airGapFluxRatio,
    voltageLineRmsV: ac.lineVoltageV,
    voltageWindingRmsV: ac.voltageWindingRmsV,
    currentLineRmsA: ac.lineCurrentA,
    currentWindingRmsA: ac.currentWindingRmsA,
    currentPhaseRad: ac.currentPhaseRad,
    powerFactor: ac.powerFactor,
    electricalInputPowerW: ac.electricalInputPowerW,
    statorCopperLossW: ac.statorCopperLossW,
    coreLossW: ac.coreLossW,
    rotorCopperLossW: ac.rotorCopperLossW,
    airGapPowerW: ac.airGapPowerW,
    electromagneticMechPowerW: ac.electromagneticMechPowerW,
    electromagneticTorqueNm: ac.electromagneticTorqueNm,
  };
}

/**
 * Generates steady-state 3-quadrant characteristic points M_e(n), I_line(n), M_load(n)
 * for UI plotting across plugging (s > 1), motoring (0 < s <= 1), and regeneration (s < 0).
 */
export function sampleStaticCharacteristic(
  preset: MotorPreset,
  config: SimulationConfig,
  omegaMinRadS: number,
  omegaMaxRadS: number,
  sampleCount: number,
): StaticCharacteristicPoint[] {
  const count = Math.max(2, sampleCount);
  const points: StaticCharacteristicPoint[] = [];
  const step = (omegaMaxRadS - omegaMinRadS) / (count - 1);

  for (let i = 0; i < count; i++) {
    const omega = omegaMinRadS + i * step;
    const elec = evaluateElectricalState(preset, config, omega);
    const loadTorqueNm = evaluateLoadTorque(
      config.loadProfile,
      config.loadTorqueSetpointNm,
      omega,
      preset.nameplate.ratedOmegaMechRadS,
    );
    points.push({
      omegaMechRadS: omega,
      electromagneticTorqueNm: elec.electromagneticTorqueNm,
      currentLineRmsA: elec.currentLineRmsA,
      loadTorqueNm,
      electricalInputPowerW: elec.electricalInputPowerW,
    });
  }

  return points;
}
