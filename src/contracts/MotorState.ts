/**
 * Shared contracts for the 3-phase squirrel-cage induction motor simulation
 * (CSN EN IEC 60034).
 *
 * Zero external dependencies.
 * All physical values strictly use base SI units:
 * rad/s, rad, Nm, W, V, A, Hz, J, s, kg*m^2, Ohm, H.
 * Unit conversions (min^-1, %, kW, kJ) are performed exclusively in src/ui/.
 */

/** Physical terminal box connection: Delta ('D') or Star ('Y'). */
export type ConnectionType = 'D' | 'Y';

/**
 * Impedance scaling factor k_conn for the Y-equivalent circuit referred to nominal Delta:
 * - 1 for Delta ('D'): Z_star_D = Z_winding / 3
 * - 3 for Star  ('Y'): Z_star_Y = Z_winding = 3 * Z_star_D
 */
export type ConnectionFactor = 1 | 3;

export const CONNECTION_FACTOR_BY_TYPE: Readonly<Record<ConnectionType, ConnectionFactor>> = {
  D: 1,
  Y: 3,
} as const;

export const CONNECTION_TYPE_BY_FACTOR: Readonly<Record<ConnectionFactor, ConnectionType>> = {
  1: 'D',
  3: 'Y',
} as const;

/** Electrical supply state at the motor stator terminals. */
export type SupplyMode = 'AC' | 'DC_INJECTION' | 'OPEN';

/** Voltage-frequency profile active in AC mode. */
export type SourceProfile = 'GRID_DIRECT' | 'VFD_SCALAR_UF';

/** Stator 3-phase sequence (+1 forward L1-L2-L3, -1 reversed). */
export type PhaseSequence = 1 | -1;

/** Handling of net exported electrical power when P_1 < 0 in regeneration. */
export type RegenDissipationMode = 'AFE_REGEN' | 'BRAKE_RESISTOR';

/** Mechanical load torque profile M_load(omega_m). */
export type LoadProfileType =
  | 'CONSTANT_PASSIVE'
  | 'LINEAR_VISCOUS'
  | 'QUADRATIC_FAN'
  | 'ACTIVE_HOIST';

/** Educational simulation scenarios + free manual control. */
export type SimulationScenarioId =
  | 'DOL_START'
  | 'YD_START'
  | 'VFD_SCALAR_RAMP'
  | 'PLUGGING_REVERSE'
  | 'DC_INJECTION_STOP'
  | 'MANUAL';

/**
 * Deterministic operating mode classification in priority order (with hysteresis
 * between STOPPED and COASTING, and on REGEN_BRAKING entry/exit).
 */
export type MotorOperatingMode =
  | 'STOPPED'
  | 'COASTING'
  | 'DC_BRAKING'
  | 'PLUGGING_BRAKING'
  | 'REGEN_BRAKING'
  | 'NO_LOAD_NEAR_SYNC'
  | 'MOTORING';

/**
 * 13 inspectable 3D part identifiers covering the 12 mandatory functional assemblies
 * (rotor assembly is inspectable both as laminated stack `rotor_assembly` and
 * skewed squirrel cage `rotor_cage`).
 */
export const MOTOR_PART_IDS = [
  'stator_frame',
  'terminal_box',
  'stator_core',
  'stator_windings',
  'rotor_assembly',
  'rotor_cage',
  'shaft',
  'end_shield_front',
  'end_shield_rear',
  'bearing_front',
  'bearing_rear',
  'cooling_fan',
  'fan_cover',
] as const;

export type MotorPartId = (typeof MOTOR_PART_IDS)[number];

/** Nameplate reference targets in base SI units. */
export interface MotorNameplateSpec {
  readonly ratedPowerW: number;
  readonly ratedLineVoltageV: number;
  readonly ratedFrequencyHz: number;
  readonly polePairs: number;
  readonly ratedOmegaMechRadS: number;
  readonly ratedLineCurrentA: number;
  readonly ratedShaftTorqueNm: number;
  readonly ratedEfficiency: number;
  readonly ratedPowerFactor: number;
  readonly startingTorqueRatio: number;
  readonly breakdownTorqueRatio: number;
  readonly startingCurrentRatio: number;
  readonly rotorInertiaKgM2: number;
}

/**
 * Per-phase Y-equivalent T-circuit parameters referred to nominal Delta (k_conn = 1),
 * with R_Fe in parallel to j*X_m behind (R_1 + j*X_1sigma), plus skin-effect factors
 * and fixed nominal mechanical losses.
 */
export interface MotorEquivalentCircuitParams {
  readonly r1Ohm: number;
  readonly l1SigmaH: number;
  readonly rFeOhm: number;
  readonly lMH: number;
  readonly r2Prime0Ohm: number;
  readonly l2SigmaPrime0H: number;
  /** Skin-effect resistance factor: R_2'(f_r) = R_20' * (1 + k_R * sqrt(f_r / 50)). */
  readonly kR: number;
  /** Skin-effect leakage factor: L_2sigma'(f_r) = L_2sigma0' / (1 + k_X * sqrt(f_r / 50)). */
  readonly kX: number;
  /** Fixed nominal mechanical & ventilation loss at omega_N (60 W for reference 4 kW). */
  readonly mechLossNominalW: number;
}

export type CalibratedParamKey =
  | 'r1Ohm'
  | 'l1SigmaH'
  | 'rFeOhm'
  | 'lMH'
  | 'r2Prime0Ohm'
  | 'l2SigmaPrime0H'
  | 'kR'
  | 'kX';

export interface ParameterBoundReport {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly atBound: boolean;
}

export interface PresetCalibrationMeta {
  readonly seed: number;
  readonly calibratedAtIso: string;
  readonly objectiveResidual: number;
  readonly anyAtBound: boolean;
  readonly noLoadCurrentA: number;
  /** Dimensionless I_0 / I_lineN (e.g. 0.47). */
  readonly noLoadCurrentRatio: number;
  readonly noLoadPowerFactor: number;
  readonly breakdownSlip: number;
  readonly bounds: Readonly<Record<CalibratedParamKey, ParameterBoundReport>>;
}

/** Validated JSON preset structure stored in src/physics/presets/*.json. */
export interface MotorPreset {
  readonly id: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly designation: string;
  readonly standard: string;
  /** e.g. 'reference-dataset-spse' when no original PDF datasheet is attached. */
  readonly source: string;
  readonly nominalConnection: ConnectionType;
  readonly nameplate: MotorNameplateSpec;
  readonly circuit: MotorEquivalentCircuitParams;
  readonly calibrationMeta?: PresetCalibrationMeta | undefined;
}

export interface PresetValidationIssue {
  readonly path: string;
  readonly message: string;
}

/**
 * Result of Zod preset validation.
 * Nameplate consistency deviation |eta_implied - eta_N| > 0.015 yields structured
 * warnings without failing preset load when parameters are physically valid.
 */
export type PresetValidationResult =
  | {
      readonly ok: true;
      readonly preset: MotorPreset;
      readonly warnings: readonly string[];
    }
  | {
      readonly ok: false;
      readonly errors: readonly PresetValidationIssue[];
      readonly warnings: readonly string[];
    };

/** Full simulator input configuration (base SI units). */
export interface SimulationConfig {
  readonly presetId: string;
  readonly scenarioId: SimulationScenarioId;
  readonly supplyMode: SupplyMode;
  readonly sourceProfile: SourceProfile;
  /** Terminal connection factor: 1 = Delta (D), 3 = Star (Y). */
  readonly k_conn: ConnectionFactor;
  readonly phaseSequence: PhaseSequence;
  readonly regenDissipationMode: RegenDissipationMode;

  // AC & DC electrical setpoints
  readonly configuredLineVoltageV: number;
  readonly frequencyHz: number;
  readonly f1MaxHz: number;
  readonly uBoostV: number;
  readonly dcInjectionCurrentA: number;

  // Mechanical load & total inertia
  readonly loadProfile: LoadProfileType;
  readonly loadTorqueSetpointNm: number;
  readonly loadInertiaKgM2: number;

  // Electromagnetic holding brake
  readonly holdingBrakeEnabled: boolean;
  readonly holdingBrakeDelayS: number;
  readonly holdingBrakeMaxTorqueNm: number;
  readonly holdingBrakeLockSpeedRadS: number;

  // Scenario automation parameters
  readonly autoDisconnectAtZeroSpeed: boolean;
  readonly ydAutoSwitchEnabled: boolean;
  readonly ydSwitchTimeS: number;
  readonly ydDeadTimeS: number;
  readonly vfdRampRateHzPerS: number;
  readonly vfdTargetFrequencyHz: number;

  // Numerical integration & visualization time scale
  readonly timeStepS: number;
  readonly timeScale: number;
}

/** Named indices of the mandatory 9-element continuous RK4 state vector. */
export const RK4_STATE_INDEX = {
  OMEGA_M: 0,
  THETA_ROTOR: 1,
  THETA_FIELD: 2,
  E_ELEC_IN: 3,
  E_REGEN_OUT: 4,
  E_BRAKE_RESISTOR: 5,
  E_MECH: 6,
  E_MECH_LOSS: 7,
  E_MECH_LOAD: 8,
} as const;

/**
 * 9-element continuous state vector integrated inside RK4 (dt = 0.5 ms):
 * [omega_m, theta_rotor, theta_field, E_elec_in, E_regen_out, E_brake_resistor, E_mech, E_mech_loss, E_mech_load]
 */
export type Rk4StateVector = [
  omegaMechRadS: number,
  thetaRotorRad: number,
  thetaFieldRad: number,
  energyElecInJ: number,
  energyRegenOutJ: number,
  energyBrakeResistorJ: number,
  energyMechJ: number,
  energyMechLossJ: number,
  energyMechLoadJ: number,
];

/**
 * Complete physics telemetry snapshot emitted by MotorSimulator.
 * Undefined quantities in OPEN or DC_INJECTION (or AC with f_1 < 0.05 Hz)
 * are strictly `null` (never NaN or hidden 0).
 */
export interface MotorTelemetryState {
  // Time, active configuration & classified mode
  readonly simTimeS: number;
  readonly scenarioId: SimulationScenarioId;
  readonly scenarioElapsedS: number;
  readonly operatingMode: MotorOperatingMode;
  readonly supplyMode: SupplyMode;
  readonly sourceProfile: SourceProfile;
  readonly k_conn: ConnectionFactor;
  readonly connection: ConnectionType;
  readonly phaseSequence: PhaseSequence;
  readonly regenDissipationMode: RegenDissipationMode;

  // Kinematics & rotating magnetic field
  readonly omegaMechRadS: number;
  readonly thetaRotorRad: number;
  readonly thetaFieldRad: number;
  /** Synchronous angular speed omega_sync [rad/s]; null in OPEN, DC_INJECTION, or f_1 < 0.05 Hz. */
  readonly syncSpeedRadS: number | null;
  /** Dimensionless slip s; null in OPEN, DC_INJECTION, or f_1 < 0.05 Hz. */
  readonly slip: number | null;
  readonly statorFrequencyHz: number;
  readonly rotorFrequencyHz: number;
  /** Relative air-gap flux magnitude (1 ≈ nominal D flux at 400 V / 50 Hz); unclamped in physics, the scene clamps visually. */
  readonly airGapFluxRatio: number;

  // Electrical terminal & physical winding quantities
  /** Line-to-line RMS voltage in AC; terminal U_DC in DC_INJECTION; 0 in OPEN. */
  readonly voltageLineRmsV: number;
  /** Physical winding voltage (D: U_line, Y: U_line/sqrt(3); DC: U_DC in D, U_DC/2 in Y). */
  readonly voltageWindingRmsV: number;
  /** Line RMS current in AC; injected I_DC in DC_INJECTION; 0 in OPEN. */
  readonly currentLineRmsA: number;
  /** Physical winding current (D: I_line/sqrt(3), Y: I_line; DC: 2/3*I_DC in D, I_DC in Y). */
  readonly currentWindingRmsA: number;
  /** Instantaneous phase currents [i_U, i_V, i_W] in A for 3D winding animation. */
  readonly statorPhaseCurrentsInstantA: readonly [number, number, number];
  /** Signed active power factor cos(phi) in [-1, 1]; null when undefined. */
  readonly powerFactor: number | null;
  /** Efficiency P_mech_net / P_1 when P_1 > 0 and P_mech_net > 0; otherwise null. */
  readonly efficiency: number | null;

  // Power flow & losses (W)
  readonly electricalInputPowerW: number;
  readonly statorCopperLossW: number;
  readonly coreLossW: number;
  readonly rotorCopperLossW: number;
  readonly airGapPowerW: number;
  readonly electromagneticMechPowerW: number;
  readonly mechanicalLossW: number;
  readonly netMechanicalPowerW: number;
  readonly shaftLoadPowerW: number;
  readonly totalLossW: number;

  // Torques (Nm)
  readonly electromagneticTorqueNm: number;
  readonly mechanicalLossTorqueNm: number;
  readonly shaftTorqueNm: number;
  readonly loadTorqueNm: number;
  readonly holdingBrakeTorqueNm: number;

  // Cumulative energies (J) & discrete clamping accounting
  readonly energyElecInJ: number;
  readonly energyRegenOutJ: number;
  readonly energyBrakeResistorJ: number;
  readonly energyMechJ: number;
  readonly energyMechLossJ: number;
  readonly energyMechLoadJ: number;
  readonly kineticEnergyJ: number;
  /** Cumulative Σ(E_kin_before − E_kin_after) over discrete interventions (holding-brake lock from |ω| ≤ 0.5 rad/s to 0, overspeed clamp to ±omega_limit). Exactly 0 on smooth trajectories without them. */
  readonly discreteClampEnergyJ: number;
  /** delta_E_kin − (E_mech − E_mech_loss − E_mech_load), delta_E_kin = E_kin(t) − E_kin(0) (E_kin(0) captured at reset). On smooth runs < 1e-3 J; with discrete clamps it equals ≈ −discreteClampEnergyJ. */
  readonly mechEnergyBalanceResidualJ: number;

  // Status flags & safety diagnostics
  readonly isStarting: boolean;
  readonly isNetPowerExporting: boolean;
  readonly isHoldingBrakeEngaged: boolean;
  readonly isOverspeedLimited: boolean;
  readonly deenergizedElapsedS: number;
  readonly omegaLimitRadS: number;
}

/** Sample point for steady-state 3-quadrant curves M_e(n), I_line(n), M_load(n). */
export interface StaticCharacteristicPoint {
  readonly omegaMechRadS: number;
  readonly electromagneticTorqueNm: number;
  readonly currentLineRmsA: number;
  readonly loadTorqueNm: number;
  readonly electricalInputPowerW: number;
}

/** Sample point stored in the 10 s rolling oscilloscope ring buffer. */
export interface OscilloscopeSample {
  readonly simTimeS: number;
  readonly omegaMechRadS: number;
  readonly electromagneticTorqueNm: number;
  readonly currentLineRmsA: number;
  readonly electricalInputPowerW: number;
}
