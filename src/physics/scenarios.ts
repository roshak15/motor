import type {
  SimulationConfig,
  SimulationScenarioId,
} from '../contracts/MotorState';
import {
  DC_INJECTION_CURRENT_A,
  DC_INJECTION_START_AT_S,
  DEFAULT_LOAD_INERTIA_KG_M2,
  DEFAULT_TIME_STEP_S,
  F1_MAX_HZ,
  HOLDING_BRAKE_DELAY_S,
  HOLDING_BRAKE_LOCK_SPEED_RAD_S,
  HOLDING_BRAKE_MAX_TORQUE_NM,
  HOIST_TORQUE_RANGE_NM,
  LOAD_INERTIA_RANGE_KG_M2,
  LOW_FREQ_CUTOFF_HZ,
  NOMINAL_LOAD_TORQUE_NM,
  PLUGGING_REVERSE_AT_S,
  REFERENCE_PRESET_META,
  TIME_SCALE_RANGE,
  U_BOOST_V,
  VFD_RAMP_HZ_PER_S,
  YD_DEAD_TIME_S,
  YD_SWITCH_TIME_S,
} from './constants';

const BASE_DEFAULTS: Omit<SimulationConfig, 'holdingBrakeEnabled'> = {
  presetId: REFERENCE_PRESET_META.id,
  scenarioId: 'MANUAL',
  supplyMode: 'OPEN',
  sourceProfile: 'GRID_DIRECT',
  k_conn: 1,
  phaseSequence: 1,
  regenDissipationMode: 'AFE_REGEN',
  configuredLineVoltageV: 400,
  frequencyHz: 50,
  f1MaxHz: F1_MAX_HZ,
  uBoostV: U_BOOST_V,
  dcInjectionCurrentA: DC_INJECTION_CURRENT_A,
  loadProfile: 'LINEAR_VISCOUS',
  loadTorqueSetpointNm: NOMINAL_LOAD_TORQUE_NM,
  loadInertiaKgM2: DEFAULT_LOAD_INERTIA_KG_M2,
  holdingBrakeDelayS: HOLDING_BRAKE_DELAY_S,
  holdingBrakeMaxTorqueNm: HOLDING_BRAKE_MAX_TORQUE_NM,
  holdingBrakeLockSpeedRadS: HOLDING_BRAKE_LOCK_SPEED_RAD_S,
  autoDisconnectAtZeroSpeed: false,
  ydAutoSwitchEnabled: true,
  ydSwitchTimeS: YD_SWITCH_TIME_S,
  ydDeadTimeS: YD_DEAD_TIME_S,
  vfdRampRateHzPerS: VFD_RAMP_HZ_PER_S,
  vfdTargetFrequencyHz: 50,
  timeStepS: DEFAULT_TIME_STEP_S,
  timeScale: 1,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function sanitizeSimulationConfig(config: SimulationConfig): SimulationConfig {
  const f1Max = Math.max(1, config.f1MaxHz);
  const loadTorqueSetpointNm =
    config.loadProfile === 'ACTIVE_HOIST'
      ? clamp(config.loadTorqueSetpointNm, HOIST_TORQUE_RANGE_NM[0], HOIST_TORQUE_RANGE_NM[1])
      : clamp(config.loadTorqueSetpointNm, 0, 100);

  return {
    ...config,
    f1MaxHz: f1Max,
    frequencyHz: clamp(config.frequencyHz, 0, f1Max),
    vfdTargetFrequencyHz: clamp(config.vfdTargetFrequencyHz, 0, f1Max),
    vfdRampRateHzPerS: Math.max(0.1, config.vfdRampRateHzPerS),
    configuredLineVoltageV: Math.max(0, config.configuredLineVoltageV),
    uBoostV: Math.max(0, config.uBoostV),
    dcInjectionCurrentA: Math.max(0, config.dcInjectionCurrentA),
    loadTorqueSetpointNm,
    loadInertiaKgM2: clamp(
      config.loadInertiaKgM2,
      LOAD_INERTIA_RANGE_KG_M2[0],
      LOAD_INERTIA_RANGE_KG_M2[1],
    ),
    holdingBrakeDelayS: Math.max(0, config.holdingBrakeDelayS),
    holdingBrakeMaxTorqueNm: Math.max(0, config.holdingBrakeMaxTorqueNm),
    holdingBrakeLockSpeedRadS: Math.max(0, config.holdingBrakeLockSpeedRadS),
    ydSwitchTimeS: Math.max(0, config.ydSwitchTimeS),
    ydDeadTimeS: Math.max(0, config.ydDeadTimeS),
    timeStepS: Math.max(1e-5, config.timeStepS),
    timeScale: clamp(config.timeScale, TIME_SCALE_RANGE[0], TIME_SCALE_RANGE[1]),
  };
}

export function getScenarioInitialConfig(scenarioId: SimulationScenarioId): Partial<SimulationConfig> {
  switch (scenarioId) {
    case 'DOL_START':
      return {
        supplyMode: 'AC',
        sourceProfile: 'GRID_DIRECT',
        k_conn: 1,
        phaseSequence: 1,
        frequencyHz: 50,
        configuredLineVoltageV: 400,
        loadProfile: 'LINEAR_VISCOUS',
        loadTorqueSetpointNm: NOMINAL_LOAD_TORQUE_NM,
      };
    case 'YD_START':
      return {
        supplyMode: 'AC',
        sourceProfile: 'GRID_DIRECT',
        k_conn: 3,
        phaseSequence: 1,
        frequencyHz: 50,
        configuredLineVoltageV: 400,
        loadProfile: 'QUADRATIC_FAN',
        loadTorqueSetpointNm: NOMINAL_LOAD_TORQUE_NM,
        ydAutoSwitchEnabled: true,
      };
    case 'VFD_SCALAR_RAMP':
      return {
        supplyMode: 'AC',
        sourceProfile: 'VFD_SCALAR_UF',
        k_conn: 1,
        phaseSequence: 1,
        frequencyHz: 0,
        vfdTargetFrequencyHz: 50,
        vfdRampRateHzPerS: VFD_RAMP_HZ_PER_S,
        loadProfile: 'LINEAR_VISCOUS',
        loadTorqueSetpointNm: NOMINAL_LOAD_TORQUE_NM,
      };
    case 'PLUGGING_REVERSE':
      return {
        supplyMode: 'AC',
        sourceProfile: 'GRID_DIRECT',
        k_conn: 1,
        phaseSequence: 1,
        frequencyHz: 50,
        configuredLineVoltageV: 400,
        loadProfile: 'QUADRATIC_FAN',
        loadTorqueSetpointNm: NOMINAL_LOAD_TORQUE_NM,
        autoDisconnectAtZeroSpeed: true,
      };
    case 'DC_INJECTION_STOP':
      return {
        supplyMode: 'AC',
        sourceProfile: 'GRID_DIRECT',
        k_conn: 1,
        phaseSequence: 1,
        frequencyHz: 50,
        configuredLineVoltageV: 400,
        loadProfile: 'QUADRATIC_FAN',
        loadTorqueSetpointNm: NOMINAL_LOAD_TORQUE_NM,
      };
    case 'MANUAL':
      return {};
  }
}

export function createScenarioConfig(
  scenarioId: SimulationScenarioId,
  overrides?: Partial<SimulationConfig>,
): SimulationConfig {
  const scenarioDefaults = getScenarioInitialConfig(scenarioId);
  const merged = {
    ...BASE_DEFAULTS,
    ...scenarioDefaults,
    ...overrides,
    scenarioId,
  };
  const holdingBrakeEnabled =
    overrides?.holdingBrakeEnabled ??
    scenarioDefaults.holdingBrakeEnabled ??
    merged.loadProfile === 'ACTIVE_HOIST';

  return sanitizeSimulationConfig({
    ...merged,
    holdingBrakeEnabled,
  });
}

export function createDefaultConfig(overrides?: Partial<SimulationConfig>): SimulationConfig {
  return createScenarioConfig(overrides?.scenarioId ?? 'MANUAL', overrides);
}

/**
 * Deterministic step-count-based scenario automation controller.
 * Discrete contactor transitions (Y->D dead time, zero-speed disconnect, DC braking start/stop)
 * occur cleanly on step boundaries outside the continuous RK4 sub-steps.
 */
export class ScenarioController {
  private ydPendingSwitch = false;
  private ydDeadStepsRemaining = 0;
  private ydAutoCompleted = false;
  private pluggingReversed = false;
  private pluggingZeroArmed = false;
  private dcInjected = false;
  private dcAutoCancelled = false;

  reset(): void {
    this.ydPendingSwitch = false;
    this.ydDeadStepsRemaining = 0;
    this.ydAutoCompleted = false;
    this.pluggingReversed = false;
    this.pluggingZeroArmed = false;
    this.dcInjected = false;
    this.dcAutoCancelled = false;
  }

  /**
   * Handles external manual configuration patches from MotorSimulator.setConfig().
   * Internal step transitions inside onStepStart/onStepEnd never call this method,
   * so automatic scenarios do not cancel themselves.
   *
   * Manual interventions during the Y -> D 40 ms OPEN dead time:
   * - manual 'OPEN' (even OPEN -> OPEN during dead time) or 'DC_INJECTION' cancels the
   *   pending close into D and keeps the selected supply mode;
   * - manual 'AC' overrides the remaining dead time and immediately energizes the motor
   *   in its currently valid connection state;
   * - manual k_conn change cancels the pending Y -> D transition.
   */
  onExternalConfigPatch(
    patch: Partial<SimulationConfig>,
    nextConfig: SimulationConfig,
    omegaMechRadS: number,
  ): void {
    const manualSupplyOverride = patch.supplyMode !== undefined;
    const manualConnectionOverride = patch.k_conn !== undefined;

    if (manualSupplyOverride || manualConnectionOverride) {
      this.ydPendingSwitch = false;
      this.ydDeadStepsRemaining = 0;
      this.ydAutoCompleted = true;
    }

    if (manualSupplyOverride) {
      this.dcAutoCancelled = true;
      if (nextConfig.supplyMode !== 'AC') {
        this.pluggingZeroArmed = false;
      }
    }

    if (patch.phaseSequence !== undefined) {
      const isActivePlugging =
        nextConfig.supplyMode === 'AC' &&
        nextConfig.frequencyHz >= LOW_FREQ_CUTOFF_HZ &&
        Math.abs(omegaMechRadS) > nextConfig.holdingBrakeLockSpeedRadS &&
        omegaMechRadS * nextConfig.phaseSequence < 0;
      this.pluggingZeroArmed = isActivePlugging;
    }
  }

  requestYdSwitch(config: SimulationConfig): SimulationConfig {
    if (config.k_conn !== 3 || config.supplyMode !== 'AC' || this.ydPendingSwitch) {
      return config;
    }
    this.ydAutoCompleted = true;
    const deadSteps = Math.max(0, Math.round(config.ydDeadTimeS / config.timeStepS));
    if (deadSteps === 0) {
      return { ...config, k_conn: 1, supplyMode: 'AC' };
    }
    this.ydPendingSwitch = true;
    this.ydDeadStepsRemaining = deadSteps;
    return { ...config, supplyMode: 'OPEN' };
  }

  onStepStart(stepIndex: number, config: SimulationConfig): SimulationConfig {
    let next = config;
    const dt = next.timeStepS;

    // 1. Y -> D transition handling (dead-time countdown or automatic trigger at ydSwitchTimeS)
    if (this.ydPendingSwitch) {
      if (this.ydDeadStepsRemaining > 0) {
        if (next.supplyMode !== 'OPEN') {
          next = { ...next, supplyMode: 'OPEN' };
        }
      } else {
        this.ydPendingSwitch = false;
        next = { ...next, k_conn: 1, supplyMode: 'AC' };
      }
    } else if (
      next.scenarioId === 'YD_START' &&
      next.ydAutoSwitchEnabled &&
      !this.ydAutoCompleted &&
      next.k_conn === 3 &&
      next.supplyMode === 'AC'
    ) {
      const switchStep = Math.round(next.ydSwitchTimeS / dt);
      if (stepIndex >= switchStep) {
        next = this.requestYdSwitch(next);
      }
    }

    // 2. PLUGGING_REVERSE phase sequence reversal at t = 2.0 s
    if (next.scenarioId === 'PLUGGING_REVERSE' && !this.pluggingReversed) {
      const reverseStep = Math.round(PLUGGING_REVERSE_AT_S / dt);
      if (stepIndex >= reverseStep) {
        this.pluggingReversed = true;
        this.pluggingZeroArmed = true;
        next = {
          ...next,
          phaseSequence: next.phaseSequence === 1 ? -1 : 1,
        };
      }
    }

    // 3. DC_INJECTION_STOP activation at t = 2.0 s
    if (
      next.scenarioId === 'DC_INJECTION_STOP' &&
      !this.dcInjected &&
      !this.dcAutoCancelled &&
      next.supplyMode === 'AC'
    ) {
      const dcStep = Math.round(DC_INJECTION_START_AT_S / dt);
      if (stepIndex >= dcStep) {
        this.dcInjected = true;
        next = { ...next, supplyMode: 'DC_INJECTION' };
      }
    }

    // 4. VFD scalar ramp (zero-order hold per step)
    if (next.sourceProfile === 'VFD_SCALAR_UF' && next.supplyMode === 'AC') {
      const diff = next.vfdTargetFrequencyHz - next.frequencyHz;
      if (Math.abs(diff) > 1e-12) {
        const maxDelta = next.vfdRampRateHzPerS * dt;
        const steppedFreq =
          Math.abs(diff) <= maxDelta
            ? next.vfdTargetFrequencyHz
            : next.frequencyHz + Math.sign(diff) * maxDelta;
        next = { ...next, frequencyHz: steppedFreq };
      }
    }

    return sanitizeSimulationConfig(next);
  }

  onStepEnd(
    config: SimulationConfig,
    omegaPrevRadS: number,
    omegaCurrRadS: number,
  ): SimulationConfig {
    let next = config;

    if (this.ydPendingSwitch && this.ydDeadStepsRemaining > 0) {
      this.ydDeadStepsRemaining -= 1;
    }

    if (this.pluggingZeroArmed && next.supplyMode === 'AC') {
      const crossedZero =
        (omegaPrevRadS > 0 && omegaCurrRadS <= 0) ||
        (omegaPrevRadS < 0 && omegaCurrRadS >= 0);
      if (crossedZero || Math.abs(omegaCurrRadS) <= next.holdingBrakeLockSpeedRadS) {
        this.pluggingZeroArmed = false;
        if (next.autoDisconnectAtZeroSpeed) {
          next = { ...next, supplyMode: 'OPEN' };
        }
      }
    }

    if (
      next.scenarioId === 'DC_INJECTION_STOP' &&
      this.dcInjected &&
      !this.dcAutoCancelled &&
      next.supplyMode === 'DC_INJECTION' &&
      Math.abs(omegaCurrRadS) <= next.holdingBrakeLockSpeedRadS
    ) {
      next = { ...next, supplyMode: 'OPEN' };
    }

    return next;
  }
}
