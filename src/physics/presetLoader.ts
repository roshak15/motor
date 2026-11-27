import type { MotorPreset, PresetValidationResult } from '../contracts/MotorState';
import { validateMotorPreset } from './presetSchema';
import siemens1Le1003 from './presets/siemens-1le1003-4kw.json';

const PRESET_REGISTRY: Readonly<Record<string, unknown>> = {
  'siemens-1le1003-4kw': siemens1Le1003,
};

export interface LoadedPreset {
  readonly preset: MotorPreset;
  readonly warnings: readonly string[];
}

export function listPresetIds(): readonly string[] {
  return Object.keys(PRESET_REGISTRY);
}

export function parsePresetJson(rawJson: unknown): PresetValidationResult {
  return validateMotorPreset(rawJson);
}

export function loadPreset(presetId: string): LoadedPreset {
  const raw = PRESET_REGISTRY[presetId];
  if (raw === undefined) {
    throw new Error(`Neznámý motorový preset "${presetId}". Dostupné presety: ${listPresetIds().join(', ')}.`);
  }

  const result = validateMotorPreset(raw);
  if (!result.ok) {
    const details = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
    throw new Error(`Preset "${presetId}" neprošel validací Zod: ${details}`);
  }

  return {
    preset: result.preset,
    warnings: result.warnings,
  };
}
