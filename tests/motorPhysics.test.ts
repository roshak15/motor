import { describe, expect, it } from 'vitest';
import type { ConnectionFactor } from '../src/contracts/MotorState';
import {
  applyLowFrequencyFade,
  classifyOperatingMode,
  computeCommandedLineVoltage,
  computeOmegaLimit,
  evaluateElectricalState,
  evaluateLoadTorque,
  evaluateMechanicalLossTorque,
  findBreakdownTorque,
  loadPreset,
  MotorSimulator,
  sampleStaticCharacteristic,
  solveAcEquivalentCircuit,
  solveDcInjectionBraking,
  validateMotorPreset,
} from '../src/physics';

const SQRT3 = Math.sqrt(3);
const { preset, warnings: loadedWarnings } = loadPreset('siemens-1le1003-4kw');

function rpmToRadS(rpm: number): number {
  return (rpm * 2 * Math.PI) / 60;
}

function radSToRpm(omegaRadS: number): number {
  return (omegaRadS * 60) / (2 * Math.PI);
}

function relErr(actual: number, target: number): number {
  return Math.abs(actual - target) / Math.abs(target);
}

describe('1. Nominal point (1460 min^-1, 400 V D, 50 Hz) & Zod preset validator', () => {
  it('matches nameplate targets within 2 % at rated speed', () => {
    const sol = solveAcEquivalentCircuit(
      preset,
      1,
      400,
      50,
      1,
      preset.nameplate.ratedOmegaMechRadS,
    );
    const mLoss = evaluateMechanicalLossTorque(
      preset.nameplate.ratedOmegaMechRadS,
      preset.nameplate,
      preset.circuit,
    );
    const mShaft = sol.electromagneticTorqueNm - mLoss;
    const pMechNet = mShaft * preset.nameplate.ratedOmegaMechRadS;
    const eta = pMechNet / sol.electricalInputPowerW;

    expect(relErr(mShaft, 26.1625)).toBeLessThanOrEqual(0.02);
    expect(relErr(mShaft, 26.2)).toBeLessThanOrEqual(0.02);
    expect(relErr(sol.lineCurrentA, 7.9)).toBeLessThanOrEqual(0.02);
    expect(relErr(eta, 0.886)).toBeLessThanOrEqual(0.02);
    expect(sol.powerFactor).not.toBeNull();
    expect(relErr(sol.powerFactor!, 0.82)).toBeLessThanOrEqual(0.02);
  });

  it('validates reference preset without warnings, warns on nameplate mismatch, and rejects negative resistance', () => {
    expect(loadedWarnings).toHaveLength(0);

    const inconsistent = {
      ...preset,
      nameplate: {
        ...preset.nameplate,
        ratedPowerFactor: 0.7,
      },
    };
    const warnResult = validateMotorPreset(inconsistent);
    expect(warnResult.ok).toBe(true);
    expect(warnResult.warnings.length).toBeGreaterThanOrEqual(1);

    const withinBoundary = {
      ...preset,
      nameplate: {
        ...preset.nameplate,
        ratedPowerFactor: 0.83834,
      },
    };
    const okBoundary = validateMotorPreset(withinBoundary);
    expect(okBoundary.ok).toBe(true);
    expect(okBoundary.warnings).toHaveLength(0);

    const outsideBoundary = {
      ...preset,
      nameplate: {
        ...preset.nameplate,
        ratedPowerFactor: 0.84027,
      },
    };
    const warnBoundary = validateMotorPreset(outsideBoundary);
    expect(warnBoundary.ok).toBe(true);
    expect(warnBoundary.warnings.length).toBeGreaterThanOrEqual(1);

    const invalid = {
      ...preset,
      circuit: {
        ...preset.circuit,
        r1Ohm: -1,
      },
    };
    const errResult = validateMotorPreset(invalid);
    expect(errResult.ok).toBe(false);
    if (!errResult.ok) {
      expect(errResult.errors.length).toBeGreaterThan(0);
    }
  });
});

describe('2. Starting, breakdown, Y/D switching, and Y overload behaviors', () => {
  it('matches starting torque, starting current, and breakdown torque within 5 %', () => {
    const start = solveAcEquivalentCircuit(preset, 1, 400, 50, 1, 0);
    const breakdown = findBreakdownTorque(preset, 1, 400, 50);

    expect(relErr(start.electromagneticTorqueNm, 2.5 * 26.2)).toBeLessThanOrEqual(0.05);
    expect(relErr(start.lineCurrentA, 6.8 * 7.9)).toBeLessThanOrEqual(0.05);
    expect(relErr(breakdown.torqueNm, 3.1 * 26.2)).toBeLessThanOrEqual(0.05);
  });

  it('scales winding quantities and reduces line current, powers, losses, and torque by exact 1/3 on D -> Y', () => {
    const omegaSync = (2 * Math.PI * 50) / preset.nameplate.polePairs;
    const slips = [0.0266667, 0.3, 1.0];

    for (const s of slips) {
      const omega = omegaSync * (1 - s);
      const solD = solveAcEquivalentCircuit(preset, 1, 400, 50, 1, omega);
      const solY = solveAcEquivalentCircuit(preset, 3, 400, 50, 1, omega);

      expect(solD.voltageWindingRmsV).toBeCloseTo(400, 6);
      expect(solY.voltageWindingRmsV).toBeCloseTo(400 / SQRT3, 4);
      expect(solD.currentWindingRmsA).toBeCloseTo(solD.lineCurrentA / SQRT3, 9);
      expect(solY.currentWindingRmsA).toBeCloseTo(solY.lineCurrentA, 9);
      expect(solY.powerFactor!).toBeCloseTo(solD.powerFactor!, 9);

      expect(
        Math.abs(
          solD.electricalInputPowerW -
            SQRT3 * solD.lineVoltageV * solD.lineCurrentA * solD.powerFactor!,
        ),
      ).toBeLessThan(1e-9);
      expect(
        Math.abs(
          solY.electricalInputPowerW -
            SQRT3 * solY.lineVoltageV * solY.lineCurrentA * solY.powerFactor!,
        ),
      ).toBeLessThan(1e-9);

      expect(Math.abs(solY.lineCurrentA / solD.lineCurrentA - 1 / 3)).toBeLessThan(1e-9);
      expect(
        Math.abs(solY.electricalInputPowerW / solD.electricalInputPowerW - 1 / 3),
      ).toBeLessThan(1e-9);
      expect(
        Math.abs(solY.electromagneticTorqueNm / solD.electromagneticTorqueNm - 1 / 3),
      ).toBeLessThan(1e-9);
      expect(Math.abs(solY.statorCopperLossW / solD.statorCopperLossW - 1 / 3)).toBeLessThan(
        1e-9,
      );
      expect(Math.abs(solY.coreLossW / solD.coreLossW - 1 / 3)).toBeLessThan(1e-9);
      expect(Math.abs(solY.airGapPowerW / solD.airGapPowerW - 1 / 3)).toBeLessThan(1e-9);
      expect(Math.abs(solY.rotorCopperLossW / solD.rotorCopperLossW - 1 / 3)).toBeLessThan(1e-9);
    }
  });

  it('executes YD_START with QUADRATIC_FAN load, 40 ms dead time without engaging holding brake, and settles within ±1 % of 1460 min^-1', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('YD_START', { holdingBrakeEnabled: true });

    const totalSteps = Math.round(6.0 / sim.getConfig().timeStepS);
    const openSteps: number[] = [];

    for (let i = 0; i < totalSteps; i++) {
      sim.step();
      const t = sim.getTelemetry();
      expect(t.isHoldingBrakeEngaged).toBe(false);
      if (t.supplyMode === 'OPEN') {
        openSteps.push(i);
      }
    }

    expect(openSteps).toHaveLength(80);
    expect(openSteps[0]).toBe(3000);
    expect(openSteps[79]).toBe(3079);

    const finalTelemetry = sim.getTelemetry();
    expect(finalTelemetry.k_conn).toBe(1);
    const finalRpm = radSToRpm(finalTelemetry.omegaMechRadS);
    expect(relErr(finalRpm, 1460)).toBeLessThanOrEqual(0.01);
  });

  it('stalls in low-speed creep under CONSTANT_PASSIVE 26.2 Nm overload in Y connection', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('MANUAL', {
      supplyMode: 'AC',
      sourceProfile: 'GRID_DIRECT',
      k_conn: 3,
      frequencyHz: 50,
      configuredLineVoltageV: 400,
      loadProfile: 'CONSTANT_PASSIVE',
      loadTorqueSetpointNm: 26.2,
    });

    sim.advance(2.5);
    const omega25 = sim.getTelemetry().omegaMechRadS;
    sim.advance(0.5);
    const omega30 = sim.getTelemetry().omegaMechRadS;

    expect(omega30).toBeGreaterThan(0);
    expect(omega30).toBeLessThan(0.5);
    expect(Math.abs(omega30 - omega25)).toBeLessThan(1e-6);
  });

  it('releases holding brake under AC and runs backward to -omega_limit under ACTIVE_HOIST +26.2 Nm overload in Y', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('MANUAL', {
      supplyMode: 'AC',
      sourceProfile: 'GRID_DIRECT',
      k_conn: 3,
      frequencyHz: 50,
      configuredLineVoltageV: 400,
      loadProfile: 'ACTIVE_HOIST',
      loadTorqueSetpointNm: 26.2,
      holdingBrakeEnabled: true,
    });

    sim.step();
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(false);

    sim.advance(8.0);
    const t = sim.getTelemetry();
    const expectedLimit = computeOmegaLimit(
      preset.nameplate.polePairs,
      preset.nameplate.ratedFrequencyHz,
      80,
    );

    expect(Math.abs(t.omegaMechRadS + 100 * Math.PI)).toBeLessThan(1e-9);
    expect(Math.abs(t.omegaMechRadS + expectedLimit)).toBeLessThan(1e-9);
    expect(t.isOverspeedLimited).toBe(true);
    expect(t.operatingMode).toBe('PLUGGING_BRAKING');
    expect(t.discreteClampEnergyJ).toBeGreaterThan(0);
  });
});

describe('3. Synchronous speed, U/f law up to 80 Hz, and low-frequency fadeout', () => {
  it('evaluates s = 0 without NaN/Infinity and satisfies C^1 continuity of M_e(s) at s = 0', () => {
    const omegaSync = (2 * Math.PI * 50) / preset.nameplate.polePairs;
    const syncSol = solveAcEquivalentCircuit(preset, 1, 400, 50, 1, omegaSync);

    expect(Number.isFinite(syncSol.lineCurrentA)).toBe(true);
    expect(Number.isFinite(syncSol.electricalInputPowerW)).toBe(true);
    expect(syncSol.slip).toBe(0);
    expect(syncSol.electromagneticTorqueNm).toBe(0);

    const evalTorqueAtSlip = (s: number): number =>
      solveAcEquivalentCircuit(preset, 1, 400, 50, 1, omegaSync * (1 - s))
        .electromagneticTorqueNm;

    expect(Math.abs(evalTorqueAtSlip(1e-9))).toBeLessThan(1e-4);
    expect(Math.abs(evalTorqueAtSlip(-1e-9))).toBeLessThan(1e-4);

    const slopeDiff = (h: number): number => {
      const dPlus = (evalTorqueAtSlip(h) - evalTorqueAtSlip(0)) / h;
      const dMinus = (evalTorqueAtSlip(0) - evalTorqueAtSlip(-h)) / h;
      return Math.abs((dPlus - dMinus) / dPlus);
    };

    const diff1e6 = slopeDiff(1e-6);
    const diff1e8 = slopeDiff(1e-8);
    expect(diff1e6).toBeLessThan(1e-2);
    expect(diff1e8).toBeLessThan(diff1e6);
  });

  it('implements VFD U/f curve with U_boost = 12 V, clamping at 400 V above 50 Hz, and runs cleanly at 80 Hz', () => {
    const np = preset.nameplate;
    const vfd = (f: number): number =>
      computeCommandedLineVoltage(
        { sourceProfile: 'VFD_SCALAR_UF', configuredLineVoltageV: 400, uBoostV: 12 },
        np,
        f,
      );

    expect(Math.abs(vfd(25) - 206)).toBeLessThan(1e-9);
    expect(Math.abs(vfd(50) - 400)).toBeLessThan(1e-9);
    expect(Math.abs(vfd(60) - 400)).toBeLessThan(1e-9);
    expect(Math.abs(vfd(80) - 400)).toBeLessThan(1e-9);

    const grid50 = computeCommandedLineVoltage(
      { sourceProfile: 'GRID_DIRECT', configuredLineVoltageV: 400, uBoostV: 12 },
      np,
      50,
    );
    expect(grid50).toBe(400);

    const sim = new MotorSimulator(preset);
    sim.loadScenario('VFD_SCALAR_RAMP', {
      vfdTargetFrequencyHz: 80,
      loadProfile: 'LINEAR_VISCOUS',
      loadTorqueSetpointNm: 5,
    });

    const steps = Math.round(6.0 / sim.getConfig().timeStepS);
    for (let i = 0; i < steps; i++) {
      sim.step();
      expect(sim.getTelemetry().isOverspeedLimited).toBe(false);
    }

    const t = sim.getTelemetry();
    const rpm = radSToRpm(t.omegaMechRadS);
    expect(t.statorFrequencyHz).toBeCloseTo(80, 9);
    expect(rpm).toBeGreaterThan(2300);
    expect(rpm).toBeLessThan(2400);
    expect(t.operatingMode).toBe('MOTORING');
  });

  it('fades voltage smoothly from 0.5 Hz to 0.05 Hz and cuts off cleanly below 0.05 Hz', () => {
    const evalLow = (f1: number) =>
      evaluateElectricalState(
        preset,
        {
          supplyMode: 'AC',
          sourceProfile: 'VFD_SCALAR_UF',
          k_conn: 1,
          phaseSequence: 1,
          configuredLineVoltageV: 400,
          frequencyHz: f1,
          uBoostV: 12,
          dcInjectionCurrentA: 12,
        },
        0,
      );

    const at005 = evalLow(0.05);
    const at004 = evalLow(0.04);
    const atMid = evalLow(0.275);
    const at050 = evalLow(0.5);
    expect(at005.electromagneticTorqueNm).toBe(0);
    expect(at004.electromagneticTorqueNm).toBe(0);
    expect(at004.slip).toBeNull();
    expect(at004.syncSpeedRadS).toBeNull();
    expect(relErr(atMid.voltageLineRmsV, 0.5 * (12 + (388 * 0.275) / 50))).toBeLessThan(1e-9);
    expect(atMid.electromagneticTorqueNm).toBeGreaterThan(0);
    expect(at050.electromagneticTorqueNm).toBeGreaterThan(10);

    expect(Math.abs(evalLow(0.05 + 1e-9).electromagneticTorqueNm)).toBeLessThan(1e-5);
    expect(
      Math.abs(
        evalLow(0.5 + 1e-9).electromagneticTorqueNm -
          evalLow(0.5 - 1e-9).electromagneticTorqueNm,
      ),
    ).toBeLessThan(1e-5);
    expect(applyLowFrequencyFade(12, 0.04)).toBe(0);

    let maxDelta = 0;
    let prevTorque = evalLow(0.6).electromagneticTorqueNm;
    for (let f = 0.6 - 1e-4; f >= 0.04; f -= 1e-4) {
      const currTorque = evalLow(f).electromagneticTorqueNm;
      maxDelta = Math.max(maxDelta, Math.abs(currTorque - prevTorque));
      prevTorque = currTorque;
    }
    expect(maxDelta).toBeLessThan(0.1);
  });
});

describe('4. All 3 braking modes, holding brake, and operating-mode hysteresis', () => {
  it('models regenerative braking at 1540 min^-1 and distinguishes near-sync M_e < 0 with P_1 > 0', () => {
    const regen = solveAcEquivalentCircuit(preset, 1, 400, 50, 1, rpmToRadS(1540));
    expect(regen.slip).toBeLessThan(0);
    expect(regen.electromagneticTorqueNm).toBeLessThan(0);
    expect(regen.electricalInputPowerW).toBeLessThan(0);
    expect(regen.powerFactor).not.toBeNull();
    expect(regen.powerFactor!).toBeLessThan(0);
    expect(regen.rotorCopperLossW).toBeGreaterThan(0);

    let nx = 1500.01;
    for (let rpm = 1500.01; rpm <= 1520; rpm += 0.01) {
      const p = solveAcEquivalentCircuit(preset, 1, 400, 50, 1, rpmToRadS(rpm));
      if (p.electricalInputPowerW < 0) {
        nx = rpm;
        break;
      }
    }
    const mid = solveAcEquivalentCircuit(preset, 1, 400, 50, 1, rpmToRadS(0.5 * (1500 + nx)));
    expect(mid.electromagneticTorqueNm).toBeLessThan(0);
    expect(mid.electricalInputPowerW).toBeGreaterThan(0);

    const simAfe = new MotorSimulator(preset);
    simAfe.loadScenario('MANUAL', {
      supplyMode: 'AC',
      sourceProfile: 'GRID_DIRECT',
      k_conn: 1,
      frequencyHz: 50,
      configuredLineVoltageV: 400,
      loadProfile: 'ACTIVE_HOIST',
      loadTorqueSetpointNm: -20,
      regenDissipationMode: 'AFE_REGEN',
    });
    simAfe.advance(3.0);
    const tAfe = simAfe.getTelemetry();
    expect(tAfe.operatingMode).toBe('REGEN_BRAKING');
    expect(tAfe.isNetPowerExporting).toBe(true);
    expect(tAfe.energyRegenOutJ).toBeGreaterThan(0);
    expect(tAfe.energyBrakeResistorJ).toBe(0);

    const simRes = new MotorSimulator(preset);
    simRes.loadScenario('MANUAL', {
      supplyMode: 'AC',
      sourceProfile: 'GRID_DIRECT',
      k_conn: 1,
      frequencyHz: 50,
      configuredLineVoltageV: 400,
      loadProfile: 'ACTIVE_HOIST',
      loadTorqueSetpointNm: -20,
      regenDissipationMode: 'BRAKE_RESISTOR',
    });
    simRes.advance(3.0);
    const tRes = simRes.getTelemetry();
    expect(tRes.operatingMode).toBe('REGEN_BRAKING');
    expect(tRes.energyBrakeResistorJ).toBeGreaterThan(0);
    expect(tRes.energyRegenOutJ).toBe(0);
  });

  it('executes PLUGGING_REVERSE with zero-speed auto-disconnect and QUADRATIC_FAN sign symmetry', () => {
    const omegaN = preset.nameplate.ratedOmegaMechRadS;
    const fanNeg = evaluateLoadTorque('QUADRATIC_FAN', 26.2, -100, omegaN);
    const fanPos = evaluateLoadTorque('QUADRATIC_FAN', 26.2, 100, omegaN);
    expect(fanNeg).toBeLessThan(0);
    expect(fanNeg).toBeCloseTo(-fanPos, 12);

    const sim = new MotorSimulator(preset);
    sim.loadScenario('PLUGGING_REVERSE');
    sim.advance(2.01);
    const tPlug = sim.getTelemetry();
    expect(tPlug.operatingMode).toBe('PLUGGING_BRAKING');
    expect(tPlug.statorPhaseCurrentsInstantA.every((v) => Number.isFinite(v))).toBe(true);

    let opened = false;
    const maxSteps = Math.round(5.0 / sim.getConfig().timeStepS);
    for (let i = 0; i < maxSteps; i++) {
      sim.step();
      if (sim.getTelemetry().supplyMode === 'OPEN') {
        opened = true;
        expect(Math.abs(sim.getTelemetry().omegaMechRadS)).toBeLessThanOrEqual(1.0);
        break;
      }
    }
    expect(opened).toBe(true);

    sim.step();
    expect(sim.getTelemetry().operatingMode).toBe('STOPPED');
  });

  it('verifies DC injection braking closed-form identities, 3x Y/D torque ratio, and DC_INJECTION_STOP', () => {
    const dcZero = solveDcInjectionBraking(preset, 1, 12, 0);
    expect(dcZero.electromagneticTorqueNm).toBe(0);

    for (const omega of [50, 150, -80]) {
      for (const k of [1, 3] as const satisfies readonly ConnectionFactor[]) {
        const sol = solveDcInjectionBraking(preset, k, 12, omega);
        expect(
          Math.abs(sol.electromagneticTorqueNm * omega + sol.rotorCopperLossW),
        ).toBeLessThan(1e-9);
        expect(
          relErr(sol.lineVoltageV, 2 * k * preset.circuit.r1Ohm * 12),
        ).toBeLessThan(1e-12);
        expect(sol.coreLossW).toBe(0);
        expect(sol.airGapPowerW).toBe(0);
        expect(sol.voltageWindingRmsV).toBeCloseTo(
          k === 3 ? sol.lineVoltageV / 2 : sol.lineVoltageV,
          9,
        );
        expect(sol.currentWindingRmsA).toBeCloseTo(k === 3 ? 12 : 8, 9);
      }
      const solD = solveDcInjectionBraking(preset, 1, 12, omega);
      const solY = solveDcInjectionBraking(preset, 3, 12, omega);
      expect(
        Math.abs(solY.electromagneticTorqueNm / solD.electromagneticTorqueNm - 3),
      ).toBeLessThan(1e-9);
    }

    const sim = new MotorSimulator(preset);
    sim.loadScenario('DC_INJECTION_STOP');
    sim.advance(2.01);
    const tDc = sim.getTelemetry();
    expect(tDc.operatingMode).toBe('DC_BRAKING');
    expect(tDc.slip).toBeNull();
    expect(tDc.powerFactor).toBeNull();
    expect(tDc.efficiency).toBeNull();
    expect(tDc.statorFrequencyHz).toBe(0);
    expect(tDc.statorPhaseCurrentsInstantA).toEqual([8, -4, -4]);

    sim.advance(8.0);
    const tEnd = sim.getTelemetry();
    expect(tEnd.supplyMode).toBe('OPEN');
    expect(tEnd.operatingMode).toBe('STOPPED');
    expect(Object.is(tEnd.rotorCopperLossW, -0)).toBe(false);
    expect(Object.is(tEnd.holdingBrakeTorqueNm, -0)).toBe(false);
  });

  it('models holding brake delay (200 ms), locking, release on AC/DC, and overspeed limit when disabled', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('MANUAL', {
      supplyMode: 'AC',
      sourceProfile: 'GRID_DIRECT',
      k_conn: 1,
      frequencyHz: 50,
      configuredLineVoltageV: 400,
      loadProfile: 'ACTIVE_HOIST',
      loadTorqueSetpointNm: 15,
      holdingBrakeEnabled: true,
    });
    sim.advance(2.0);
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(false);

    sim.setConfig({ supplyMode: 'OPEN' });
    sim.advance(0.1995);
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(false);

    sim.step();
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(true);

    sim.advance(1.0);
    expect(sim.getTelemetry().omegaMechRadS).toBe(0);
    expect(sim.getTelemetry().operatingMode).toBe('STOPPED');

    // Disabling holding brake while locked in OPEN releases the hoist
    sim.setConfig({ holdingBrakeEnabled: false });
    sim.advance(0.2);
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(false);
    expect(sim.getTelemetry().omegaMechRadS).toBeLessThan(0);

    sim.setConfig({ holdingBrakeEnabled: true, supplyMode: 'AC' });
    sim.step();
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(false);

    sim.setConfig({ supplyMode: 'OPEN' });
    sim.advance(1.0);
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(true);
    sim.setConfig({ supplyMode: 'DC_INJECTION' });
    sim.step();
    expect(sim.getTelemetry().isHoldingBrakeEngaged).toBe(false);

    const simNoBrake = new MotorSimulator(preset);
    simNoBrake.loadScenario('MANUAL', {
      supplyMode: 'OPEN',
      loadProfile: 'ACTIVE_HOIST',
      loadTorqueSetpointNm: 26.2,
      holdingBrakeEnabled: false,
    });
    simNoBrake.advance(6.0);
    const tNoBrake = simNoBrake.getTelemetry();
    expect(Math.abs(tNoBrake.omegaMechRadS + 100 * Math.PI)).toBeLessThan(1e-9);
    expect(Math.abs(tNoBrake.omegaMechRadS + tNoBrake.omegaLimitRadS)).toBeLessThan(1e-9);
    expect(tNoBrake.isOverspeedLimited).toBe(true);
    expect(tNoBrake.operatingMode).toBe('COASTING');

    const simRestBrake = new MotorSimulator(preset);
    simRestBrake.loadScenario('MANUAL', {
      supplyMode: 'OPEN',
      loadProfile: 'ACTIVE_HOIST',
      loadTorqueSetpointNm: 26.2,
      holdingBrakeEnabled: true,
    });
    expect(simRestBrake.getTelemetry().isHoldingBrakeEngaged).toBe(true);
    simRestBrake.advance(1.0);
    expect(simRestBrake.getTelemetry().omegaMechRadS).toBe(0);
    expect(simRestBrake.getTelemetry().operatingMode).toBe('STOPPED');
  });

  it('applies STOPPED/COASTING hysteresis at ±0.5 / ±0.8 rad/s and REGEN_BRAKING hysteresis', () => {
    const check = (prev: 'STOPPED' | 'COASTING', omega: number) =>
      classifyOperatingMode(prev, false, {
        isEnergized: false,
        supplyMode: 'OPEN',
        slip: null,
        omegaMechRadS: omega,
        electromagneticTorqueNm: 0,
        shaftTorqueNm: 0,
        syncSpeedRadS: null,
        isHoldingBrakeEngaged: false,
      }).mode;

    expect(check('STOPPED', 0.6)).toBe('STOPPED');
    expect(check('STOPPED', -0.6)).toBe('STOPPED');
    expect(check('STOPPED', 0.9)).toBe('COASTING');
    expect(check('STOPPED', -0.9)).toBe('COASTING');
    expect(check('COASTING', 0.6)).toBe('COASTING');
    expect(check('COASTING', -0.6)).toBe('COASTING');
    expect(check('COASTING', 0.4)).toBe('STOPPED');
    expect(check('COASTING', -0.4)).toBe('STOPPED');

    const regenEnter = classifyOperatingMode('MOTORING', false, {
      isEnergized: true,
      supplyMode: 'AC',
      slip: -0.0005,
      omegaMechRadS: 157.2,
      electromagneticTorqueNm: -0.35,
      shaftTorqueNm: -0.75,
      syncSpeedRadS: 157.08,
      isHoldingBrakeEngaged: false,
    });
    expect(regenEnter.mode).toBe('NO_LOAD_NEAR_SYNC');

    const regenHold = classifyOperatingMode('REGEN_BRAKING', true, {
      isEnergized: true,
      supplyMode: 'AC',
      slip: -0.0005,
      omegaMechRadS: 157.2,
      electromagneticTorqueNm: -0.35,
      shaftTorqueNm: -0.75,
      syncSpeedRadS: 157.08,
      isHoldingBrakeEngaged: false,
    });
    expect(regenHold.mode).toBe('REGEN_BRAKING');
  });
});

describe('5. Power/energy conservation & unambiguous 4th-order RK4 convergence', () => {
  it('satisfies instantaneous AC power balance < 1e-6 W across slips, connections, and VFD frequencies', () => {
    const slips = [-0.5, -0.0267, 0, 0.0267, 0.2745, 1, 1.5, 2];
    const cases: Array<{ k: ConnectionFactor; u: number; f: number }> = [
      { k: 1, u: 400, f: 50 },
      { k: 3, u: 400, f: 50 },
      {
        k: 1,
        u: computeCommandedLineVoltage(
          { sourceProfile: 'VFD_SCALAR_UF', configuredLineVoltageV: 400, uBoostV: 12 },
          preset.nameplate,
          25,
        ),
        f: 25,
      },
      {
        k: 1,
        u: computeCommandedLineVoltage(
          { sourceProfile: 'VFD_SCALAR_UF', configuredLineVoltageV: 400, uBoostV: 12 },
          preset.nameplate,
          80,
        ),
        f: 80,
      },
    ];

    for (const c of cases) {
      const omegaSync = (2 * Math.PI * c.f) / preset.nameplate.polePairs;
      for (const s of slips) {
        const omega = omegaSync * (1 - s);
        const sol = solveAcEquivalentCircuit(preset, c.k, c.u, c.f, 1, omega);
        const sumPowers =
          sol.statorCopperLossW +
          sol.coreLossW +
          sol.rotorCopperLossW +
          sol.electromagneticMechPowerW;
        expect(Math.abs(sol.electricalInputPowerW - sumPowers)).toBeLessThan(1e-6);
      }
    }
  });

  it('conserves mechanical energy within 1e-3 J during smooth DOL_START at dt = 0.5 ms', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('DOL_START');
    const steps = Math.round(1.5 / sim.getConfig().timeStepS);

    for (let i = 0; i < steps; i++) {
      sim.step();
      const slip = sim.getTelemetry().slip;
      expect(slip).not.toBeNull();
      expect(slip!).toBeGreaterThan(0);
    }

    const t = sim.getTelemetry();
    expect(t.discreteClampEnergyJ).toBe(0);
    expect(Math.abs(t.mechEnergyBalanceResidualJ)).toBeLessThan(1e-3);

    // Non-zero initial omega reset preserves delta_E_kin balance
    sim.reset(80);
    sim.advance(0.5);
    const tInit = sim.getTelemetry();
    expect(tInit.discreteClampEnergyJ).toBe(0);
    expect(Math.abs(tInit.mechEnergyBalanceResidualJ)).toBeLessThan(1e-3);
  });

  it('exhibits true 4th-order RK4 convergence ratios in [12, 20] during acceleration', () => {
    const omegaSyncN = (2 * Math.PI * 50) / preset.nameplate.polePairs;
    const dtRef = 0.00025;

    const refFinder = new MotorSimulator(preset);
    refFinder.loadScenario('DOL_START', { timeStepS: dtRef });
    let refStepsToHalf = 0;
    while (refFinder.getTelemetry().omegaMechRadS < 0.5 * omegaSyncN) {
      refFinder.step();
      refStepsToHalf += 1;
    }

    const tHalf = refStepsToHalf * dtRef;
    const evalTimeT = Math.ceil(tHalf / 0.004) * 0.004;

    const runAtDt = (dt: number): number => {
      const sim = new MotorSimulator(preset);
      sim.loadScenario('DOL_START', { timeStepS: dt });
      const steps = Math.round(evalTimeT / dt);
      for (let i = 0; i < steps; i++) {
        sim.step();
      }
      return sim.getTelemetry().omegaMechRadS;
    };

    const omegaRef = runAtDt(dtRef);
    const e4 = runAtDt(0.004) - omegaRef;
    const e2 = runAtDt(0.002) - omegaRef;
    const e1 = runAtDt(0.001) - omegaRef;

    expect(Math.abs(e1)).toBeGreaterThan(1e-11);

    const ratio42 = Math.abs(e4 / e2);
    const ratio21 = Math.abs(e2 / e1);

    expect(ratio42).toBeGreaterThanOrEqual(12);
    expect(ratio42).toBeLessThanOrEqual(20);
    expect(ratio21).toBeGreaterThanOrEqual(12);
    expect(ratio21).toBeLessThanOrEqual(20);
  });

  it('produces clean 3-quadrant static characteristic samples', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('DOL_START');
    const pts = sampleStaticCharacteristic(preset, sim.getConfig(), -200, 200, 41);
    expect(pts).toHaveLength(41);
    expect(pts.every((p) => Number.isFinite(p.electromagneticTorqueNm))).toBe(true);
    // Plugging (omega < 0), motoring (0 < omega < 157), regeneration (omega > 157)
    expect(pts.find((p) => p.omegaMechRadS === -100)!.electromagneticTorqueNm).toBeGreaterThan(0);
    expect(pts.find((p) => p.omegaMechRadS === 100)!.electromagneticTorqueNm).toBeGreaterThan(0);
    expect(pts.find((p) => p.omegaMechRadS === 180)!.electromagneticTorqueNm).toBeLessThan(0);
    expect(pts.find((p) => p.omegaMechRadS === 180)!.electricalInputPowerW).toBeLessThan(0);
  });
});

describe('6. Batch 1 regressions: manual command priority (F-01) and manual plugging zero-disconnect (F-02)', () => {
  it('F-01: keeps manual OPEN (OPEN -> OPEN) and allows immediate manual AC override during Y -> D dead time', () => {
    const simOpen = new MotorSimulator(preset);
    simOpen.loadScenario('YD_START');
    simOpen.advance(1.51);
    expect(simOpen.getTelemetry().supplyMode).toBe('OPEN');
    expect(simOpen.getTelemetry().k_conn).toBe(3);

    simOpen.setConfig({ supplyMode: 'OPEN' });
    simOpen.advance(0.10);
    expect(simOpen.getConfig().supplyMode).toBe('OPEN');
    expect(simOpen.getTelemetry().supplyMode).toBe('OPEN');
    expect(simOpen.getTelemetry().k_conn).toBe(3);

    const simAc = new MotorSimulator(preset);
    simAc.loadScenario('YD_START');
    simAc.advance(1.51);
    expect(simAc.getTelemetry().supplyMode).toBe('OPEN');
    expect(simAc.getTelemetry().k_conn).toBe(3);

    simAc.setConfig({ supplyMode: 'AC' });
    expect(simAc.getTelemetry().supplyMode).toBe('AC');
    expect(simAc.getTelemetry().k_conn).toBe(3);
    simAc.step();
    expect(simAc.getTelemetry().supplyMode).toBe('AC');
    expect(simAc.getTelemetry().k_conn).toBe(3);
    simAc.advance(0.10);
    expect(simAc.getTelemetry().supplyMode).toBe('AC');
    expect(simAc.getTelemetry().k_conn).toBe(3);
  });

  it('F-01: keeps manual DC_INJECTION during Y -> D 40 ms dead time', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('YD_START');
    sim.advance(1.51);
    expect(sim.getTelemetry().supplyMode).toBe('OPEN');

    sim.setConfig({ supplyMode: 'DC_INJECTION' });
    expect(sim.getTelemetry().supplyMode).toBe('DC_INJECTION');
    sim.step();
    expect(sim.getTelemetry().supplyMode).toBe('DC_INJECTION');
    sim.advance(0.10);
    expect(sim.getTelemetry().supplyMode).toBe('DC_INJECTION');
  });

  it('F-01: permanently cancels DC_INJECTION_STOP timer on manual supply override without resurrection on later AC', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('DC_INJECTION_STOP');
    sim.advance(1.0);
    sim.setConfig({ supplyMode: 'OPEN' });

    sim.advance(1.1);
    expect(sim.getTelemetry().simTimeS).toBeCloseTo(2.1, 9);
    expect(sim.getTelemetry().supplyMode).toBe('OPEN');

    sim.advance(0.1);
    expect(sim.getTelemetry().simTimeS).toBeCloseTo(2.2, 9);
    sim.setConfig({ supplyMode: 'AC' });
    sim.advance(0.1);
    expect(sim.getTelemetry().supplyMode).toBe('AC');
  });

  it('F-01: preserves untouched YD_START automation Y -> 40 ms OPEN -> D', () => {
    const sim = new MotorSimulator(preset);
    sim.loadScenario('YD_START');
    sim.advance(1.49);
    expect(sim.getTelemetry().k_conn).toBe(3);
    expect(sim.getTelemetry().connection).toBe('Y');
    expect(sim.getTelemetry().supplyMode).toBe('AC');

    let openSteps = 0;
    const windowSteps = Math.round((1.56 - 1.49) / sim.getConfig().timeStepS);
    expect(windowSteps).toBe(140);
    for (let i = 0; i < windowSteps; i++) {
      sim.step();
      if (sim.getTelemetry().supplyMode === 'OPEN') {
        openSteps += 1;
      }
    }

    expect(openSteps).toBe(80);
    expect(sim.getTelemetry().k_conn).toBe(1);
    expect(sim.getTelemetry().connection).toBe('D');
    expect(sim.getTelemetry().supplyMode).toBe('AC');
  });

  it('F-02: disconnects at zero speed on manual reversal in both polarities, restarts cleanly, and disarms on OPEN', () => {
    // 1) DOL_START +1 -> -1 with autoDisconnectAtZeroSpeed: true, then clean restart
    const simDol = new MotorSimulator(preset);
    simDol.loadScenario('DOL_START', { autoDisconnectAtZeroSpeed: true });
    simDol.advance(2.0);
    expect(simDol.getTelemetry().omegaMechRadS).toBeGreaterThan(140);

    simDol.setConfig({ phaseSequence: -1 });
    let openedDol = false;
    const maxSteps = Math.round(5.0 / simDol.getConfig().timeStepS);
    for (let i = 0; i < maxSteps; i++) {
      simDol.step();
      if (simDol.getTelemetry().supplyMode === 'OPEN') {
        openedDol = true;
        expect(Math.abs(simDol.getTelemetry().omegaMechRadS)).toBeLessThanOrEqual(1.0);
        break;
      }
    }
    expect(openedDol).toBe(true);
    simDol.step();
    expect(simDol.getTelemetry().operatingMode).toBe('STOPPED');

    simDol.setConfig({ supplyMode: 'AC' });
    simDol.advance(2.0);
    expect(simDol.getTelemetry().supplyMode).toBe('AC');
    expect(simDol.getTelemetry().omegaMechRadS).toBeLessThan(-140);

    // 2) MANUAL: +1 -> -1, restart, then -1 -> +1, restart
    const simManual = new MotorSimulator(preset);
    simManual.loadScenario('MANUAL', {
      supplyMode: 'AC',
      sourceProfile: 'GRID_DIRECT',
      k_conn: 1,
      frequencyHz: 50,
      configuredLineVoltageV: 400,
      phaseSequence: 1,
      loadProfile: 'QUADRATIC_FAN',
      loadTorqueSetpointNm: 26.2,
      autoDisconnectAtZeroSpeed: true,
    });
    simManual.advance(2.0);
    expect(simManual.getTelemetry().omegaMechRadS).toBeGreaterThan(140);

    simManual.setConfig({ phaseSequence: -1 });
    let openedFwdToRev = false;
    for (let i = 0; i < maxSteps; i++) {
      simManual.step();
      if (simManual.getTelemetry().supplyMode === 'OPEN') {
        openedFwdToRev = true;
        expect(Math.abs(simManual.getTelemetry().omegaMechRadS)).toBeLessThanOrEqual(1.0);
        break;
      }
    }
    expect(openedFwdToRev).toBe(true);
    simManual.step();
    expect(simManual.getTelemetry().operatingMode).toBe('STOPPED');

    simManual.setConfig({ supplyMode: 'AC' });
    simManual.advance(2.0);
    expect(simManual.getTelemetry().supplyMode).toBe('AC');
    expect(simManual.getTelemetry().omegaMechRadS).toBeLessThan(-140);

    simManual.setConfig({ phaseSequence: 1 });
    let openedRevToFwd = false;
    for (let i = 0; i < maxSteps; i++) {
      simManual.step();
      if (simManual.getTelemetry().supplyMode === 'OPEN') {
        openedRevToFwd = true;
        expect(Math.abs(simManual.getTelemetry().omegaMechRadS)).toBeLessThanOrEqual(1.0);
        break;
      }
    }
    expect(openedRevToFwd).toBe(true);
    simManual.step();
    expect(simManual.getTelemetry().operatingMode).toBe('STOPPED');

    simManual.setConfig({ supplyMode: 'AC' });
    simManual.advance(2.0);
    expect(simManual.getTelemetry().supplyMode).toBe('AC');
    expect(simManual.getTelemetry().omegaMechRadS).toBeGreaterThan(140);

    // 3) Disarm on manual supplyMode change away from AC
    const simDisarm = new MotorSimulator(preset);
    simDisarm.loadScenario('DOL_START', { autoDisconnectAtZeroSpeed: true });
    simDisarm.advance(2.0);
    simDisarm.setConfig({ phaseSequence: -1 });
    simDisarm.setConfig({ supplyMode: 'OPEN' });
    simDisarm.advance(5.0);
    expect(Math.abs(simDisarm.getTelemetry().omegaMechRadS)).toBeLessThanOrEqual(0.5);

    simDisarm.setConfig({ supplyMode: 'AC' });
    simDisarm.advance(2.0);
    expect(simDisarm.getTelemetry().supplyMode).toBe('AC');
    expect(simDisarm.getTelemetry().omegaMechRadS).toBeLessThan(-140);
  });

  it('F-02: disarms when reversal is aborted mid-braking and runs through zero to -n_N when autoDisconnectAtZeroSpeed is false', () => {
    const simAbort = new MotorSimulator(preset);
    simAbort.loadScenario('DOL_START', { autoDisconnectAtZeroSpeed: true });
    simAbort.advance(2.0);
    simAbort.setConfig({ phaseSequence: -1 });

    const maxSteps = Math.round(5.0 / simAbort.getConfig().timeStepS);
    for (let i = 0; i < maxSteps; i++) {
      simAbort.step();
      if (simAbort.getTelemetry().omegaMechRadS < 100) {
        break;
      }
    }
    expect(simAbort.getTelemetry().omegaMechRadS).toBeGreaterThan(20);
    expect(simAbort.getTelemetry().operatingMode).toBe('PLUGGING_BRAKING');

    simAbort.setConfig({ phaseSequence: 1 });
    simAbort.advance(2.0);
    expect(simAbort.getTelemetry().supplyMode).toBe('AC');
    expect(relErr(radSToRpm(simAbort.getTelemetry().omegaMechRadS), 1460)).toBeLessThanOrEqual(0.01);

    const simNoDisc = new MotorSimulator(preset);
    simNoDisc.loadScenario('DOL_START', { autoDisconnectAtZeroSpeed: false });
    simNoDisc.advance(2.0);
    simNoDisc.setConfig({ phaseSequence: -1 });
    simNoDisc.advance(3.0);
    expect(simNoDisc.getTelemetry().supplyMode).toBe('AC');
    expect(relErr(radSToRpm(simNoDisc.getTelemetry().omegaMechRadS), -1460)).toBeLessThanOrEqual(
      0.01,
    );
  });
});

describe('7. Batch 2 regression: DC injection cage-shielded airGapFluxRatio (F-06)', () => {
  // Exact float64 reference constants captured from the unpatched solver at I_DC = 12 A:
  const REF_D_OMEGA0_FLUX = 2.6032616639708577;
  const REF_D_U_DC_V = 30.55313052581153;
  const REF_D_1460_TORQUE_NM = -2.2295264692994543;
  const REF_D_1460_ROTOR_LOSS_W = 340.87418021084426;

  const REF_Y_OMEGA0_FLUX = 4.508981467393823;
  const REF_Y_U_DC_V = 91.65939157743459;
  const REF_Y_1460_TORQUE_NM = -6.688579407898362;
  const REF_Y_1460_ROTOR_LOSS_W = 1022.6225406325326;

  it('keeps M_e_DC, rotorCopperLossW, U_DC, and zero-speed airGapFluxRatio bit-identical while applying cage shielding at 1460 min^-1', () => {
    const iDc = 12;
    const omega1460 = rpmToRadS(1460);

    // 1) Zero speed: bit-exact airGapFluxRatio and U_DC for D and Y
    const solD0 = solveDcInjectionBraking(preset, 1, iDc, 0);
    const solY0 = solveDcInjectionBraking(preset, 3, iDc, 0);
    expect(Object.is(solD0.airGapFluxRatio, REF_D_OMEGA0_FLUX)).toBe(true);
    expect(Object.is(solY0.airGapFluxRatio, REF_Y_OMEGA0_FLUX)).toBe(true);
    expect(Object.is(solD0.lineVoltageV, REF_D_U_DC_V)).toBe(true);
    expect(Object.is(solY0.lineVoltageV, REF_Y_U_DC_V)).toBe(true);

    // 2) Rated speed n = 1460 min^-1: bit-exact torque, rotor losses, and U_DC
    const solD = solveDcInjectionBraking(preset, 1, iDc, omega1460);
    const solY = solveDcInjectionBraking(preset, 3, iDc, omega1460);
    expect(Object.is(solD.electromagneticTorqueNm, REF_D_1460_TORQUE_NM)).toBe(true);
    expect(Object.is(solD.rotorCopperLossW, REF_D_1460_ROTOR_LOSS_W)).toBe(true);
    expect(Object.is(solD.lineVoltageV, REF_D_U_DC_V)).toBe(true);
    expect(Object.is(solY.electromagneticTorqueNm, REF_Y_1460_TORQUE_NM)).toBe(true);
    expect(Object.is(solY.rotorCopperLossW, REF_Y_1460_ROTOR_LOSS_W)).toBe(true);
    expect(Object.is(solY.lineVoltageV, REF_Y_U_DC_V)).toBe(true);

    // Also verify through evaluateElectricalState
    const evalD = evaluateElectricalState(
      preset,
      {
        supplyMode: 'DC_INJECTION',
        sourceProfile: 'GRID_DIRECT',
        k_conn: 1,
        phaseSequence: 1,
        configuredLineVoltageV: 400,
        frequencyHz: 50,
        uBoostV: 12,
        dcInjectionCurrentA: iDc,
      },
      omega1460,
    );
    expect(Object.is(evalD.electromagneticTorqueNm, REF_D_1460_TORQUE_NM)).toBe(true);
    expect(Object.is(evalD.rotorCopperLossW, REF_D_1460_ROTOR_LOSS_W)).toBe(true);
    expect(Object.is(evalD.voltageLineRmsV, REF_D_U_DC_V)).toBe(true);

    // 3) Independent calculation from raw preset.circuit + preset.nameplate parameters
    const computeExpectedShieldedFlux = (kConn: ConnectionFactor): number => {
      const p = preset.nameplate.polePairs;
      const omegaE = p * omega1460;
      const rotorFreqHz = omegaE / (2 * Math.PI);
      const skin = Math.sqrt(rotorFreqHz / 50);

      const r2c = kConn * preset.circuit.r2Prime0Ohm * (1 + preset.circuit.kR * skin);
      const l2c = kConn * (preset.circuit.l2SigmaPrime0H / (1 + preset.circuit.kX * skin));
      const lmc = kConn * preset.circuit.lMH;
      const i1Eq = Math.sqrt(2 / 3) * iDc;

      const staticFlux =
        (Math.sqrt(3 / kConn) * lmc * i1Eq * 2 * Math.PI * preset.nameplate.ratedFrequencyHz) /
        preset.nameplate.ratedLineVoltageV;
      const shielding =
        Math.hypot(r2c, omegaE * l2c) / Math.hypot(r2c, omegaE * (lmc + l2c));
      return staticFlux * shielding;
    };

    const expectedD = computeExpectedShieldedFlux(1);
    const expectedY = computeExpectedShieldedFlux(3);
    expect(Math.abs(solD.airGapFluxRatio - expectedD)).toBeLessThan(1e-12);
    expect(Math.abs(solY.airGapFluxRatio - expectedY)).toBeLessThan(1e-12);
    expect(Math.abs(evalD.airGapFluxRatio - expectedD)).toBeLessThan(1e-12);

    // Sanity band (~0.148 for D, ~0.257 for Y)
    expect(solD.airGapFluxRatio).toBeGreaterThan(0.14);
    expect(solD.airGapFluxRatio).toBeLessThan(0.16);
    expect(solY.airGapFluxRatio).toBeGreaterThan(0.24);
    expect(solY.airGapFluxRatio).toBeLessThan(0.27);
    expect(solY.airGapFluxRatio / solD.airGapFluxRatio).toBeCloseTo(SQRT3, 12);
  });
});
