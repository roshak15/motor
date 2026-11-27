import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CalibratedParamKey,
  MotorPreset,
  ParameterBoundReport,
} from '../src/contracts/MotorState';
import {
  CALIBRATION_BOUNDS,
  CALIBRATION_PARAM_ORDER,
  MECH_LOSS_NOMINAL_W,
  REFERENCE_NAMEPLATE,
  REFERENCE_PRESET_META,
} from '../src/physics/constants';
import {
  evaluateMechanicalLossTorque,
  findBreakdownTorque,
  solveAcEquivalentCircuit,
} from '../src/physics/equivalentCircuit';
import { validateMotorPreset } from '../src/physics/presetSchema';

const SQRT3 = Math.sqrt(3);
const DIM = CALIBRATION_PARAM_ORDER.length;
const BOUND_EPS = 1e-3;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function decodeParams(u: readonly number[]): number[] {
  return CALIBRATION_PARAM_ORDER.map((key, idx) => {
    const b = CALIBRATION_BOUNDS[key];
    const t = clamp01(u[idx] ?? 0);
    return b.logScale ? b.min * Math.pow(b.max / b.min, t) : b.min + (b.max - b.min) * t;
  });
}

function buildTempPreset(x: readonly number[]): MotorPreset {
  return {
    ...REFERENCE_PRESET_META,
    nameplate: REFERENCE_NAMEPLATE,
    circuit: {
      r1Ohm: x[0]!,
      l1SigmaH: x[1]!,
      lMH: x[2]!,
      rFeOhm: x[3]!,
      r2Prime0Ohm: x[4]!,
      l2SigmaPrime0H: x[5]!,
      kR: x[6]!,
      kX: x[7]!,
      mechLossNominalW: MECH_LOSS_NOMINAL_W,
    },
  };
}

interface CalibratedMetrics {
  readonly mShaftN: number;
  readonly iLineN: number;
  readonly etaN: number;
  readonly cosPhiN: number;
  readonly mMax: number;
  readonly sMax: number;
  readonly mZ: number;
  readonly iZ: number;
  readonly i0: number;
  readonly cosPhi0: number;
}

function evaluateMetrics(x: readonly number[]): CalibratedMetrics {
  const preset = buildTempPreset(x);
  const np = preset.nameplate;
  const uLine = np.ratedLineVoltageV;
  const f1 = np.ratedFrequencyHz;

  const nominal = solveAcEquivalentCircuit(preset, 1, uLine, f1, 1, np.ratedOmegaMechRadS);
  const mLossN = evaluateMechanicalLossTorque(np.ratedOmegaMechRadS, np, preset.circuit);
  const mShaftN = nominal.electromagneticTorqueNm - mLossN;
  const etaN = (mShaftN * np.ratedOmegaMechRadS) / nominal.electricalInputPowerW;

  const start = solveAcEquivalentCircuit(preset, 1, uLine, f1, 1, 0);
  const omegaSync = (2 * Math.PI * f1) / np.polePairs;
  const noLoad = solveAcEquivalentCircuit(preset, 1, uLine, f1, 1, omegaSync);
  const breakdown = findBreakdownTorque(preset, 1, uLine, f1);

  return {
    mShaftN,
    iLineN: nominal.lineCurrentA,
    etaN,
    cosPhiN: nominal.powerFactor ?? 0,
    mMax: breakdown.torqueNm,
    sMax: breakdown.slip,
    mZ: start.electromagneticTorqueNm,
    iZ: start.lineCurrentA,
    i0: noLoad.lineCurrentA,
    cosPhi0: noLoad.powerFactor ?? 0,
  };
}

const TARGETS = {
  mShaftN: REFERENCE_NAMEPLATE.ratedPowerW / REFERENCE_NAMEPLATE.ratedOmegaMechRadS,
  iLineN: REFERENCE_NAMEPLATE.ratedLineCurrentA,
  etaN: REFERENCE_NAMEPLATE.ratedEfficiency,
  cosPhiN: REFERENCE_NAMEPLATE.ratedPowerFactor,
  mMax: REFERENCE_NAMEPLATE.breakdownTorqueRatio * REFERENCE_NAMEPLATE.ratedShaftTorqueNm,
  mZ: REFERENCE_NAMEPLATE.startingTorqueRatio * REFERENCE_NAMEPLATE.ratedShaftTorqueNm,
  iZ: REFERENCE_NAMEPLATE.startingCurrentRatio * REFERENCE_NAMEPLATE.ratedLineCurrentA,
} as const;

function objective(u: readonly number[]): number {
  const x = decodeParams(u);
  const l1s = x[1]!;
  const lm = x[2]!;
  const l2s0 = x[5]!;
  const minLm = 5 * Math.max(l1s, l2s0);
  if (lm < minLm) {
    return 1e6 + (minLm - lm) * 1e6;
  }

  const m = evaluateMetrics(x);
  const rel = (model: number, target: number): number => {
    const r = (model - target) / target;
    return r * r;
  };

  let loss =
    rel(m.mShaftN, TARGETS.mShaftN) +
    rel(m.iLineN, TARGETS.iLineN) +
    rel(m.etaN, TARGETS.etaN) +
    rel(m.cosPhiN, TARGETS.cosPhiN) +
    rel(m.mMax, TARGETS.mMax) +
    rel(m.mZ, TARGETS.mZ) +
    rel(m.iZ, TARGETS.iZ);

  const i0Min = 0.35 * TARGETS.iLineN;
  const i0Max = 0.55 * TARGETS.iLineN;
  if (m.i0 < i0Min) {
    const d = (i0Min - m.i0) / TARGETS.iLineN;
    loss += 10 * d * d;
  } else if (m.i0 > i0Max) {
    const d = (m.i0 - i0Max) / TARGETS.iLineN;
    loss += 10 * d * d;
  }

  if (m.cosPhi0 < 0.06) {
    const d = 0.06 - m.cosPhi0;
    loss += 10 * d * d;
  } else if (m.cosPhi0 > 0.2) {
    const d = m.cosPhi0 - 0.2;
    loss += 10 * d * d;
  }

  return loss;
}

function nelderMeadBounded(
  fn: (u: readonly number[]) => number,
  x0: readonly number[],
  stepSize: number,
  maxEval: number,
): { u: number[]; f: number } {
  const simplex: number[][] = [x0.map(clamp01)];
  for (let i = 0; i < DIM; i++) {
    const v = x0.slice();
    v[i] = v[i]! + stepSize > 1 ? v[i]! - stepSize : v[i]! + stepSize;
    simplex.push(v.map(clamp01));
  }

  const values: number[] = simplex.map((v) => fn(v));
  let evals = DIM + 1;
  const order = Array.from({ length: DIM + 1 }, (_, i) => i);

  while (evals < maxEval) {
    order.sort((a, b) => values[a]! - values[b]!);
    const bestIdx = order[0]!;
    const secondWorstIdx = order[DIM - 1]!;
    const worstIdx = order[DIM]!;

    if (Math.abs(values[worstIdx]! - values[bestIdx]!) < 1e-14) {
      break;
    }

    const centroid = new Array<number>(DIM).fill(0);
    for (let k = 0; k < DIM; k++) {
      const pt = simplex[order[k]!]!;
      for (let j = 0; j < DIM; j++) {
        centroid[j] = centroid[j]! + pt[j]! / DIM;
      }
    }

    const worstPt = simplex[worstIdx]!;
    const xr = centroid.map((c, j) => clamp01(c + (c - worstPt[j]!)));
    const fr = fn(xr);
    evals += 1;

    if (fr < values[bestIdx]!) {
      const xe = centroid.map((c, j) => clamp01(c + 2 * (c - worstPt[j]!)));
      const fe = fn(xe);
      evals += 1;
      if (fe < fr) {
        simplex[worstIdx] = xe;
        values[worstIdx] = fe;
      } else {
        simplex[worstIdx] = xr;
        values[worstIdx] = fr;
      }
    } else if (fr < values[secondWorstIdx]!) {
      simplex[worstIdx] = xr;
      values[worstIdx] = fr;
    } else {
      const xc = centroid.map((c, j) => clamp01(c + 0.5 * (worstPt[j]! - c)));
      const fc = fn(xc);
      evals += 1;
      if (fc < values[worstIdx]!) {
        simplex[worstIdx] = xc;
        values[worstIdx] = fc;
      } else {
        const bestPt = simplex[bestIdx]!;
        for (let k = 1; k <= DIM; k++) {
          const idx = order[k]!;
          const shrunk = simplex[idx]!.map((v, j) => clamp01(bestPt[j]! + 0.5 * (v - bestPt[j]!)));
          simplex[idx] = shrunk;
          values[idx] = fn(shrunk);
          evals += 1;
        }
      }
    }
  }

  let bestIdx = 0;
  for (let i = 1; i <= DIM; i++) {
    if (values[i]! < values[bestIdx]!) {
      bestIdx = i;
    }
  }
  return { u: simplex[bestIdx]!, f: values[bestIdx]! };
}

function halton(index: number, base: number): number {
  let result = 0;
  let f = 1 / base;
  let i = index;
  while (i > 0) {
    result += f * (i % base);
    i = Math.floor(i / base);
    f /= base;
  }
  return result;
}

const HALTON_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19] as const;

function main(): void {
  let best = { u: new Array<number>(DIM).fill(0.5), f: Number.POSITIVE_INFINITY };

  for (let k = 1; k <= 48; k++) {
    const startU = HALTON_PRIMES.map((p) => halton(k, p));
    let res = nelderMeadBounded(objective, startU, 0.1, 3000);
    for (let r = 0; r < 2; r++) {
      res = nelderMeadBounded(objective, res.u, 0.05, 3000);
    }
    if (res.f < best.f) {
      best = res;
    }
  }

  for (let polish = 0; polish < 4; polish++) {
    best = nelderMeadBounded(objective, best.u, 0.02, 4000);
  }

  const x = decodeParams(best.u);
  const m = evaluateMetrics(x);

  const boundsEntries: Partial<Record<CalibratedParamKey, ParameterBoundReport>> = {};
  let anyAtBound = false;

  console.log('\n=== KALIBROVANÉ PARAMETRY T-SCHÉMATU (Y_eq při D, 400 V / 50 Hz) ===');
  console.log('Parametr          | Hodnota [SI]      | Min          | Max          | atBound');
  console.log('------------------+-------------------+--------------+--------------+--------');
  CALIBRATION_PARAM_ORDER.forEach((key, idx) => {
    const b = CALIBRATION_BOUNDS[key];
    const uVal = clamp01(best.u[idx]!);
    const atBound = uVal <= BOUND_EPS || uVal >= 1 - BOUND_EPS;
    if (atBound) {
      anyAtBound = true;
    }
    boundsEntries[key] = {
      value: x[idx]!,
      min: b.min,
      max: b.max,
      atBound,
    };
    console.log(
      `${key.padEnd(17)} | ${x[idx]!.toPrecision(7).padEnd(17)} | ${b.min.toExponential(2).padEnd(12)} | ${b.max.toExponential(2).padEnd(12)} | ${atBound}`,
    );
  });
  console.log(`mechLossNominalW  | ${MECH_LOSS_NOMINAL_W.toFixed(1).padEnd(17)} | (pevná hodnota)`);

  const nSyncRpm = (60 * REFERENCE_NAMEPLATE.ratedFrequencyHz) / REFERENCE_NAMEPLATE.polePairs;
  const nMaxRpm = nSyncRpm * (1 - m.sMax);
  const i0Ratio = m.i0 / TARGETS.iLineN;

  console.log('\n=== ODVOZENÉ VELIČINY NAPRÁZDNO A ZVRAT ===');
  console.log(`I_0               = ${m.i0.toFixed(4)} A (${(i0Ratio * 100).toFixed(2)} % I_lineN)`);
  console.log(`cos_phi_0         = ${m.cosPhi0.toFixed(4)} [-]`);
  console.log(`s_max             = ${m.sMax.toFixed(5)} [-] (n_max = ${nMaxRpm.toFixed(2)} min^-1)`);
  console.log(`anyAtBound        = ${anyAtBound}`);
  console.log(`objectiveResidual = ${best.f.toExponential(6)}`);

  interface TargetRow {
    readonly name: string;
    readonly target: number;
    readonly model: number;
    readonly tolPct: number;
  }

  const rows: readonly TargetRow[] = [
    { name: 'M_shaft_N [Nm] (P_N/omega_N)', target: TARGETS.mShaftN, model: m.mShaftN, tolPct: 2.0 },
    { name: 'M_shaft_N [Nm] (štítek 26,2)', target: REFERENCE_NAMEPLATE.ratedShaftTorqueNm, model: m.mShaftN, tolPct: 2.0 },
    { name: 'I_lineN [A]', target: TARGETS.iLineN, model: m.iLineN, tolPct: 2.0 },
    { name: 'eta_N [-]', target: TARGETS.etaN, model: m.etaN, tolPct: 2.0 },
    { name: 'cos_phi_N [-]', target: TARGETS.cosPhiN, model: m.cosPhiN, tolPct: 2.0 },
    { name: 'M_max [Nm] (3.1 * M_N)', target: TARGETS.mMax, model: m.mMax, tolPct: 5.0 },
    { name: 'M_z [Nm] (2.5 * M_N)', target: TARGETS.mZ, model: m.mZ, tolPct: 5.0 },
    { name: 'I_z [A] (6.8 * I_lineN)', target: TARGETS.iZ, model: m.iZ, tolPct: 5.0 },
  ];

  console.log('\n=== SROVNÁVACÍ TABULKA CÍLŮ ===');
  console.log('Veličina                    | Cíl       | Model     | Odchylka [%] | Tol [%] | Výsledek');
  console.log('----------------------------+-----------+-----------+--------------+---------+---------');

  let allPassed = true;
  for (const row of rows) {
    const devPct = ((row.model - row.target) / row.target) * 100;
    const passed = Math.abs(devPct) <= row.tolPct;
    if (!passed) {
      allPassed = false;
    }
    console.log(
      `${row.name.padEnd(27)} | ${row.target.toFixed(4).padStart(9)} | ${row.model.toFixed(4).padStart(9)} | ${devPct.toFixed(3).padStart(12)} | ${row.tolPct.toFixed(1).padStart(7)} | ${passed ? 'PASS' : 'FAIL'}`,
    );
  }

  const etaImplied =
    REFERENCE_NAMEPLATE.ratedPowerW /
    (SQRT3 *
      REFERENCE_NAMEPLATE.ratedLineVoltageV *
      REFERENCE_NAMEPLATE.ratedLineCurrentA *
      REFERENCE_NAMEPLATE.ratedPowerFactor);
  console.log(
    `\nKonzistence štítku: eta_implied = ${(etaImplied * 100).toFixed(2)} % vs. cíl eta_N = ${(REFERENCE_NAMEPLATE.ratedEfficiency * 100).toFixed(2)} %`,
  );

  if (!allPassed || anyAtBound) {
    console.error('\nSTOP: kalibrace nesplnila cíle nebo dosáhla meze (atBound: true).');
    process.exit(1);
  }

  const preset: MotorPreset = {
    ...REFERENCE_PRESET_META,
    nameplate: REFERENCE_NAMEPLATE,
    circuit: {
      r1Ohm: x[0]!,
      l1SigmaH: x[1]!,
      lMH: x[2]!,
      rFeOhm: x[3]!,
      r2Prime0Ohm: x[4]!,
      l2SigmaPrime0H: x[5]!,
      kR: x[6]!,
      kX: x[7]!,
      mechLossNominalW: MECH_LOSS_NOMINAL_W,
    },
    calibrationMeta: {
      seed: 0,
      calibratedAtIso: '2026-11-27T18:55:00.000Z',
      objectiveResidual: best.f,
      anyAtBound,
      noLoadCurrentA: m.i0,
      noLoadCurrentRatio: i0Ratio,
      noLoadPowerFactor: m.cosPhi0,
      breakdownSlip: m.sMax,
      bounds: boundsEntries as Record<CalibratedParamKey, ParameterBoundReport>,
    },
  };

  const validation = validateMotorPreset(preset);
  if (!validation.ok) {
    console.error('Chyba validace presetu:', validation.errors);
    process.exit(1);
  }
  for (const w of validation.warnings) {
    console.warn('Varování validátoru:', w);
  }

  const outPath = fileURLToPath(
    new URL('../src/physics/presets/siemens-1le1003-4kw.json', import.meta.url),
  );
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(validation.preset, null, 2)}\n`, 'utf-8');
  console.log(`\nPreset uložen a validován: ${outPath}`);
}

main();
