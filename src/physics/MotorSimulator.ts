import {
  CONNECTION_TYPE_BY_FACTOR,
  RK4_STATE_INDEX,
  type MotorOperatingMode,
  type MotorPreset,
  type MotorTelemetryState,
  type SimulationConfig,
  type SimulationScenarioId,
} from '../contracts/MotorState';
import { computeOmegaLimit, TANH_REG_SPEED_RAD_S } from './constants';
import {
  evaluateElectricalState,
  evaluateMechanicalLossTorque,
  type EvaluatedElectricalState,
} from './equivalentCircuit';
import { evaluateLoadTorque } from './loadProfiles';
import { classifyOperatingMode } from './operatingMode';
import { Rk4Integrator } from './rk4Integrator';
import {
  createDefaultConfig,
  createScenarioConfig,
  sanitizeSimulationConfig,
  ScenarioController,
} from './scenarios';

const STATE_VECTOR_SIZE = 9;
const TWO_PI = 2 * Math.PI;

function wrapAnglePositive(rad: number): number {
  const wrapped = rad % TWO_PI;
  return wrapped < 0 ? wrapped + TWO_PI : wrapped;
}

function cleanZero(value: number): number {
  return value === 0 ? 0 : value;
}

export class MotorSimulator {
  private readonly preset: MotorPreset;
  private config: SimulationConfig;
  private readonly state: Float64Array;
  private readonly rk4: Rk4Integrator;
  private readonly scenarioController: ScenarioController;

  private stepIndex = 0;
  private deenergizedSteps = 0;
  private isHoldingBrakeEngaged = false;
  private isHoldingBrakeLocked = false;
  private isOverspeedLimited = false;
  private operatingMode: MotorOperatingMode = 'STOPPED';
  private regenLatched = false;
  private isStarting = false;
  private initialKineticEnergyJ = 0;
  private discreteClampEnergyJ = 0;
  private telemetry: MotorTelemetryState;

  constructor(preset: MotorPreset, initialConfig?: Partial<SimulationConfig>) {
    this.preset = preset;
    this.config = createDefaultConfig({
      presetId: preset.id,
      ...initialConfig,
    });
    this.state = new Float64Array(STATE_VECTOR_SIZE);
    this.rk4 = new Rk4Integrator(STATE_VECTOR_SIZE);
    this.scenarioController = new ScenarioController();
    this.telemetry = this.buildTelemetry();
    this.reset(0);
  }

  getPreset(): MotorPreset {
    return this.preset;
  }

  getConfig(): SimulationConfig {
    return this.config;
  }

  getState(): Readonly<Float64Array> {
    return this.state;
  }

  getTelemetry(): MotorTelemetryState {
    return this.telemetry;
  }

  loadScenario(scenarioId: SimulationScenarioId, overrides?: Partial<SimulationConfig>): void {
    this.config = createScenarioConfig(scenarioId, {
      presetId: this.preset.id,
      ...overrides,
    });
    this.reset(0);
  }

  setConfig(patch: Partial<SimulationConfig>): void {
    this.config = sanitizeSimulationConfig({
      ...this.config,
      ...patch,
    });
    this.scenarioController.onExternalConfigPatch(
      patch,
      this.config,
      this.state[RK4_STATE_INDEX.OMEGA_M]!,
    );
    if (!this.config.holdingBrakeEnabled) {
      this.isHoldingBrakeEngaged = false;
      this.isHoldingBrakeLocked = false;
      this.deenergizedSteps = 0;
    } else if (this.isHoldingBrakeLocked && !this.canBrakeHoldAtStandstill()) {
      this.isHoldingBrakeLocked = false;
    }
    this.telemetry = this.buildTelemetry();
  }

  requestYdSwitch(): void {
    this.config = this.scenarioController.requestYdSwitch(this.config);
    this.telemetry = this.buildTelemetry();
  }

  reset(initialOmegaMechRadS = 0): void {
    this.state.fill(0);
    this.state[RK4_STATE_INDEX.OMEGA_M] = initialOmegaMechRadS;

    this.scenarioController.reset();
    this.stepIndex = 0;
    this.deenergizedSteps = 0;
    this.isOverspeedLimited = false;
    this.regenLatched = false;

    const totalInertia = this.getTotalInertiaKgM2();
    this.initialKineticEnergyJ = 0.5 * totalInertia * initialOmegaMechRadS * initialOmegaMechRadS;
    this.discreteClampEnergyJ = 0;

    const elec = evaluateElectricalState(this.preset, this.config, initialOmegaMechRadS);
    if (
      !elec.isEnergized &&
      this.config.holdingBrakeEnabled &&
      initialOmegaMechRadS === 0 &&
      this.canBrakeHoldAtStandstill()
    ) {
      this.isHoldingBrakeEngaged = true;
      this.isHoldingBrakeLocked = true;
    } else {
      this.isHoldingBrakeEngaged = false;
      this.isHoldingBrakeLocked = false;
    }

    const modePrev: MotorOperatingMode =
      Math.abs(initialOmegaMechRadS) <= 0.5 ? 'STOPPED' : 'COASTING';
    const shaftTorqueNm = elec.electromagneticTorqueNm - evaluateMechanicalLossTorque(
      initialOmegaMechRadS,
      this.preset.nameplate,
      this.preset.circuit,
    );
    const classified = classifyOperatingMode(modePrev, false, {
      isEnergized: elec.isEnergized,
      supplyMode: this.config.supplyMode,
      slip: elec.slip,
      omegaMechRadS: initialOmegaMechRadS,
      electromagneticTorqueNm: elec.electromagneticTorqueNm,
      shaftTorqueNm,
      syncSpeedRadS: elec.syncSpeedRadS,
      isHoldingBrakeEngaged: this.isHoldingBrakeEngaged,
    });
    this.operatingMode = classified.mode;
    this.regenLatched = classified.regenLatched;
    this.isStarting = classified.isStarting;

    this.telemetry = this.buildTelemetry();
  }

  step(): void {
    const dt = this.config.timeStepS;
    this.config = this.scenarioController.onStepStart(this.stepIndex, this.config);

    const omegaBefore = this.state[RK4_STATE_INDEX.OMEGA_M]!;
    const preElec = evaluateElectricalState(this.preset, this.config, omegaBefore);

    if (preElec.isEnergized) {
      this.isHoldingBrakeEngaged = false;
      this.isHoldingBrakeLocked = false;
      this.deenergizedSteps = 0;
    }

    const totalInertia = this.getTotalInertiaKgM2();
    const omegaLimit = this.getOmegaLimitRadS();

    this.rk4.step(this.state, dt, this.computeDerivatives);

    // Post-step discrete events (holding brake delay/lock, overspeed clamp, scenario transitions)
    let omegaAfter = this.state[RK4_STATE_INDEX.OMEGA_M]!;

    if (!preElec.isEnergized && this.config.holdingBrakeEnabled) {
      this.deenergizedSteps += 1;
      if (this.deenergizedSteps * dt >= this.config.holdingBrakeDelayS - 1e-12) {
        this.isHoldingBrakeEngaged = true;
      }
    }

    if (
      this.isHoldingBrakeEngaged &&
      !this.isHoldingBrakeLocked &&
      Math.abs(omegaAfter) <= this.config.holdingBrakeLockSpeedRadS &&
      this.canBrakeHoldAtStandstill()
    ) {
      const eKinBefore = 0.5 * totalInertia * omegaAfter * omegaAfter;
      omegaAfter = 0;
      this.state[RK4_STATE_INDEX.OMEGA_M] = 0;
      this.discreteClampEnergyJ += eKinBefore;
      this.isHoldingBrakeLocked = true;
    }

    if (Math.abs(omegaAfter) >= omegaLimit) {
      const eKinBefore = 0.5 * totalInertia * omegaAfter * omegaAfter;
      omegaAfter = Math.sign(omegaAfter) * omegaLimit;
      const eKinAfter = 0.5 * totalInertia * omegaAfter * omegaAfter;
      this.state[RK4_STATE_INDEX.OMEGA_M] = omegaAfter;
      this.discreteClampEnergyJ += eKinBefore - eKinAfter;
      this.isOverspeedLimited = true;
    } else {
      this.isOverspeedLimited = false;
    }

    this.config = this.scenarioController.onStepEnd(this.config, omegaBefore, omegaAfter);

    this.state[RK4_STATE_INDEX.THETA_ROTOR] = wrapAnglePositive(
      this.state[RK4_STATE_INDEX.THETA_ROTOR]!,
    );
    this.state[RK4_STATE_INDEX.THETA_FIELD] = wrapAnglePositive(
      this.state[RK4_STATE_INDEX.THETA_FIELD]!,
    );

    this.stepIndex += 1;

    const postElec = evaluateElectricalState(this.preset, this.config, omegaAfter);
    const mechLossTorqueNm = evaluateMechanicalLossTorque(
      omegaAfter,
      this.preset.nameplate,
      this.preset.circuit,
    );
    const shaftTorqueNm = postElec.electromagneticTorqueNm - mechLossTorqueNm;
    const classified = classifyOperatingMode(this.operatingMode, this.regenLatched, {
      isEnergized: postElec.isEnergized,
      supplyMode: this.config.supplyMode,
      slip: postElec.slip,
      omegaMechRadS: omegaAfter,
      electromagneticTorqueNm: postElec.electromagneticTorqueNm,
      shaftTorqueNm,
      syncSpeedRadS: postElec.syncSpeedRadS,
      isHoldingBrakeEngaged: this.isHoldingBrakeEngaged,
    });
    this.operatingMode = classified.mode;
    this.regenLatched = classified.regenLatched;
    this.isStarting = classified.isStarting;

    this.telemetry = this.buildTelemetry(postElec);
  }

  advance(durationS: number): void {
    const steps = Math.max(0, Math.round(durationS / this.config.timeStepS));
    for (let i = 0; i < steps; i++) {
      this.step();
    }
  }

  private canBrakeHoldAtStandstill(): boolean {
    const standstillLoadNm = evaluateLoadTorque(
      this.config.loadProfile,
      this.config.loadTorqueSetpointNm,
      0,
      this.preset.nameplate.ratedOmegaMechRadS,
    );
    return Math.abs(standstillLoadNm) <= this.config.holdingBrakeMaxTorqueNm;
  }

  private getTotalInertiaKgM2(): number {
    return this.preset.nameplate.rotorInertiaKgM2 + this.config.loadInertiaKgM2;
  }

  private getOmegaLimitRadS(): number {
    return computeOmegaLimit(
      this.preset.nameplate.polePairs,
      this.preset.nameplate.ratedFrequencyHz,
      this.config.f1MaxHz,
    );
  }

  private readonly computeDerivatives = (
    y: Float64Array,
    dy: Float64Array,
  ): void => {
    const omegaM = y[RK4_STATE_INDEX.OMEGA_M]!;
    const elec = evaluateElectricalState(this.preset, this.config, omegaM);

    const mechLossTorqueNm = evaluateMechanicalLossTorque(
      omegaM,
      this.preset.nameplate,
      this.preset.circuit,
    );
    const loadTorqueNm = evaluateLoadTorque(
      this.config.loadProfile,
      this.config.loadTorqueSetpointNm,
      omegaM,
      this.preset.nameplate.ratedOmegaMechRadS,
    );
    const brakeTorqueNm =
      this.isHoldingBrakeEngaged && !this.isHoldingBrakeLocked
        ? this.config.holdingBrakeMaxTorqueNm * Math.tanh(omegaM / TANH_REG_SPEED_RAD_S)
        : 0;

    const totalInertia = this.getTotalInertiaKgM2();
    const dOmega = this.isHoldingBrakeLocked
      ? 0
      : (elec.electromagneticTorqueNm - mechLossTorqueNm - loadTorqueNm - brakeTorqueNm) /
        totalInertia;

    dy[RK4_STATE_INDEX.OMEGA_M] = dOmega;
    dy[RK4_STATE_INDEX.THETA_ROTOR] = this.isHoldingBrakeLocked ? 0 : omegaM;
    dy[RK4_STATE_INDEX.THETA_FIELD] =
      elec.isEnergized && elec.syncSpeedRadS !== null ? elec.syncSpeedRadS : 0;

    const p1 = elec.electricalInputPowerW;
    dy[RK4_STATE_INDEX.E_ELEC_IN] = p1 > 0 ? p1 : 0;
    if (p1 < 0) {
      if (this.config.regenDissipationMode === 'AFE_REGEN') {
        dy[RK4_STATE_INDEX.E_REGEN_OUT] = -p1;
        dy[RK4_STATE_INDEX.E_BRAKE_RESISTOR] = 0;
      } else {
        dy[RK4_STATE_INDEX.E_REGEN_OUT] = 0;
        dy[RK4_STATE_INDEX.E_BRAKE_RESISTOR] = -p1;
      }
    } else {
      dy[RK4_STATE_INDEX.E_REGEN_OUT] = 0;
      dy[RK4_STATE_INDEX.E_BRAKE_RESISTOR] = 0;
    }

    dy[RK4_STATE_INDEX.E_MECH] = elec.electromagneticMechPowerW;
    dy[RK4_STATE_INDEX.E_MECH_LOSS] = mechLossTorqueNm * omegaM;
    dy[RK4_STATE_INDEX.E_MECH_LOAD] = (loadTorqueNm + brakeTorqueNm) * omegaM;
  };

  private buildTelemetry(precomputedElec?: EvaluatedElectricalState): MotorTelemetryState {
    const omegaM = this.state[RK4_STATE_INDEX.OMEGA_M]!;
    const thetaRotor = this.state[RK4_STATE_INDEX.THETA_ROTOR]!;
    const thetaField = this.state[RK4_STATE_INDEX.THETA_FIELD]!;
    const elec =
      precomputedElec ?? evaluateElectricalState(this.preset, this.config, omegaM);

    const mechLossTorqueNm = evaluateMechanicalLossTorque(
      omegaM,
      this.preset.nameplate,
      this.preset.circuit,
    );
    const loadTorqueNm = evaluateLoadTorque(
      this.config.loadProfile,
      this.config.loadTorqueSetpointNm,
      omegaM,
      this.preset.nameplate.ratedOmegaMechRadS,
    );
    const holdingBrakeTorqueNm = cleanZero(
      this.isHoldingBrakeLocked
        ? -evaluateLoadTorque(
            this.config.loadProfile,
            this.config.loadTorqueSetpointNm,
            0,
            this.preset.nameplate.ratedOmegaMechRadS,
          )
        : this.isHoldingBrakeEngaged
          ? this.config.holdingBrakeMaxTorqueNm * Math.tanh(omegaM / TANH_REG_SPEED_RAD_S)
          : 0,
    );

    const shaftTorqueNm = cleanZero(elec.electromagneticTorqueNm - mechLossTorqueNm);
    const mechanicalLossW = cleanZero(mechLossTorqueNm * omegaM);
    const netMechanicalPowerW = cleanZero(elec.electromagneticMechPowerW - mechanicalLossW);
    const shaftLoadPowerW = cleanZero(loadTorqueNm * omegaM);
    const totalLossW = cleanZero(
      elec.statorCopperLossW + elec.coreLossW + elec.rotorCopperLossW + mechanicalLossW,
    );

    const efficiency =
      elec.electricalInputPowerW > 0 && netMechanicalPowerW > 0
        ? netMechanicalPowerW / elec.electricalInputPowerW
        : null;

    let statorPhaseCurrentsInstantA: readonly [number, number, number] = [0, 0, 0];
    if (elec.isEnergized) {
      if (this.config.supplyMode === 'DC_INJECTION') {
        if (this.config.k_conn === 3) {
          statorPhaseCurrentsInstantA = [
            this.config.dcInjectionCurrentA,
            cleanZero(-this.config.dcInjectionCurrentA),
            0,
          ];
        } else {
          statorPhaseCurrentsInstantA = [
            (2 / 3) * this.config.dcInjectionCurrentA,
            cleanZero(-(1 / 3) * this.config.dcInjectionCurrentA),
            cleanZero(-(1 / 3) * this.config.dcInjectionCurrentA),
          ];
        }
      } else {
        const amp = Math.SQRT2 * elec.currentWindingRmsA;
        const baseAngle =
          this.preset.nameplate.polePairs * thetaField +
          this.config.phaseSequence * elec.currentPhaseRad;
        const phaseOffset = (2 * Math.PI) / 3;
        statorPhaseCurrentsInstantA = [
          cleanZero(amp * Math.cos(baseAngle)),
          cleanZero(amp * Math.cos(baseAngle - phaseOffset)),
          cleanZero(amp * Math.cos(baseAngle - 2 * phaseOffset)),
        ];
      }
    }

    const totalInertia = this.getTotalInertiaKgM2();
    const kineticEnergyJ = cleanZero(0.5 * totalInertia * omegaM * omegaM);
    const energyMechJ = cleanZero(this.state[RK4_STATE_INDEX.E_MECH]!);
    const energyMechLossJ = cleanZero(this.state[RK4_STATE_INDEX.E_MECH_LOSS]!);
    const energyMechLoadJ = cleanZero(this.state[RK4_STATE_INDEX.E_MECH_LOAD]!);
    const mechEnergyBalanceResidualJ = cleanZero(
      kineticEnergyJ -
        this.initialKineticEnergyJ -
        (energyMechJ - energyMechLossJ - energyMechLoadJ),
    );

    const simTimeS = this.stepIndex * this.config.timeStepS;

    return {
      simTimeS,
      scenarioId: this.config.scenarioId,
      scenarioElapsedS: simTimeS,
      operatingMode: this.operatingMode,
      supplyMode: this.config.supplyMode,
      sourceProfile: this.config.sourceProfile,
      k_conn: this.config.k_conn,
      connection: CONNECTION_TYPE_BY_FACTOR[this.config.k_conn],
      phaseSequence: this.config.phaseSequence,
      regenDissipationMode: this.config.regenDissipationMode,
      omegaMechRadS: omegaM,
      thetaRotorRad: thetaRotor,
      thetaFieldRad: thetaField,
      syncSpeedRadS: elec.syncSpeedRadS,
      slip: elec.slip,
      statorFrequencyHz: elec.statorFrequencyHz,
      rotorFrequencyHz: elec.rotorFrequencyHz,
      airGapFluxRatio: elec.airGapFluxRatio,
      voltageLineRmsV: elec.voltageLineRmsV,
      voltageWindingRmsV: elec.voltageWindingRmsV,
      currentLineRmsA: elec.currentLineRmsA,
      currentWindingRmsA: elec.currentWindingRmsA,
      statorPhaseCurrentsInstantA,
      powerFactor: elec.powerFactor,
      efficiency,
      electricalInputPowerW: elec.electricalInputPowerW,
      statorCopperLossW: elec.statorCopperLossW,
      coreLossW: elec.coreLossW,
      rotorCopperLossW: elec.rotorCopperLossW,
      airGapPowerW: elec.airGapPowerW,
      electromagneticMechPowerW: elec.electromagneticMechPowerW,
      mechanicalLossW,
      netMechanicalPowerW,
      shaftLoadPowerW,
      totalLossW,
      electromagneticTorqueNm: elec.electromagneticTorqueNm,
      mechanicalLossTorqueNm: cleanZero(mechLossTorqueNm),
      shaftTorqueNm,
      loadTorqueNm: cleanZero(loadTorqueNm),
      holdingBrakeTorqueNm,
      energyElecInJ: this.state[RK4_STATE_INDEX.E_ELEC_IN]!,
      energyRegenOutJ: this.state[RK4_STATE_INDEX.E_REGEN_OUT]!,
      energyBrakeResistorJ: this.state[RK4_STATE_INDEX.E_BRAKE_RESISTOR]!,
      energyMechJ,
      energyMechLossJ,
      energyMechLoadJ,
      kineticEnergyJ,
      discreteClampEnergyJ: this.discreteClampEnergyJ,
      mechEnergyBalanceResidualJ,
      isStarting: this.isStarting,
      isNetPowerExporting: elec.electricalInputPowerW < 0,
      isHoldingBrakeEngaged: this.isHoldingBrakeEngaged,
      isOverspeedLimited: this.isOverspeedLimited,
      deenergizedElapsedS: this.deenergizedSteps * this.config.timeStepS,
      omegaLimitRadS: this.getOmegaLimitRadS(),
    };
  }
}
