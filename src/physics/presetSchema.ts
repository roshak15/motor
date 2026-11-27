import { z } from 'zod';
import type { MotorPreset, PresetValidationResult } from '../contracts/MotorState';
import { ETA_CONSISTENCY_TOLERANCE } from './constants';

const SQRT3 = Math.sqrt(3);

const boundReportSchema = z.object({
  value: z.number().finite(),
  min: z.number().finite(),
  max: z.number().finite(),
  atBound: z.boolean(),
});

const calibrationMetaSchema = z.object({
  seed: z.number().int().nonnegative(),
  calibratedAtIso: z.string().min(1),
  objectiveResidual: z.number().finite().nonnegative(),
  anyAtBound: z.boolean(),
  noLoadCurrentA: z.number().finite().nonnegative(),
  noLoadCurrentRatio: z.number().finite().nonnegative(),
  noLoadPowerFactor: z.number().finite().min(0).max(1),
  breakdownSlip: z.number().finite().positive().max(1),
  bounds: z.object({
    r1Ohm: boundReportSchema,
    l1SigmaH: boundReportSchema,
    rFeOhm: boundReportSchema,
    lMH: boundReportSchema,
    r2Prime0Ohm: boundReportSchema,
    l2SigmaPrime0H: boundReportSchema,
    kR: boundReportSchema,
    kX: boundReportSchema,
  }),
});

export const motorPresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  manufacturer: z.string().min(1),
  designation: z.string().min(1),
  standard: z.string().min(1),
  source: z.string().min(1),
  nominalConnection: z.enum(['D', 'Y']),
  nameplate: z.object({
    ratedPowerW: z.number().finite().positive(),
    ratedLineVoltageV: z.number().finite().positive(),
    ratedFrequencyHz: z.number().finite().positive(),
    polePairs: z.number().int().positive(),
    ratedOmegaMechRadS: z.number().finite().positive(),
    ratedLineCurrentA: z.number().finite().positive(),
    ratedShaftTorqueNm: z.number().finite().positive(),
    ratedEfficiency: z.number().finite().gt(0).lt(1),
    ratedPowerFactor: z.number().finite().gt(0).lte(1),
    startingTorqueRatio: z.number().finite().positive(),
    breakdownTorqueRatio: z.number().finite().positive(),
    startingCurrentRatio: z.number().finite().positive(),
    rotorInertiaKgM2: z.number().finite().positive(),
  }),
  circuit: z.object({
    r1Ohm: z.number().finite().positive(),
    l1SigmaH: z.number().finite().positive(),
    rFeOhm: z.number().finite().positive(),
    lMH: z.number().finite().positive(),
    r2Prime0Ohm: z.number().finite().positive(),
    l2SigmaPrime0H: z.number().finite().positive(),
    kR: z.number().finite().nonnegative(),
    kX: z.number().finite().nonnegative(),
    mechLossNominalW: z.number().finite().nonnegative(),
  }),
  calibrationMeta: calibrationMetaSchema.optional(),
});

/**
 * Validates a motor preset JSON object with Zod and checks nameplate efficiency consistency:
 * eta_implied = P_N / (sqrt(3) * U_lineN * I_lineN * cos_phi_N) vs eta_N.
 * Deviation > 0.015 (1.5 percentage points) returns structured warnings without rejecting a physically valid preset.
 */
export function validateMotorPreset(input: unknown): PresetValidationResult {
  const parsed = motorPresetSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
      warnings: [],
    };
  }

  const preset: MotorPreset = parsed.data;
  const {
    ratedPowerW,
    ratedLineVoltageV,
    ratedLineCurrentA,
    ratedPowerFactor,
    ratedEfficiency,
  } = preset.nameplate;

  const etaImplied =
    ratedPowerW / (SQRT3 * ratedLineVoltageV * ratedLineCurrentA * ratedPowerFactor);
  const diff = Math.abs(etaImplied - ratedEfficiency);
  const warnings: string[] = [];

  if (diff > ETA_CONSISTENCY_TOLERANCE) {
    warnings.push(
      `Nekonzistence štítku: odvozená účinnost ze jmenovitých hodnot je ${(etaImplied * 100).toFixed(2)} %, zatímco štítkové eta_N je ${(ratedEfficiency * 100).toFixed(2)} % (odchylka ${(diff * 100).toFixed(2)} p. b. > 1,50 p. b.).`,
    );
  }

  return {
    ok: true,
    preset,
    warnings,
  };
}
