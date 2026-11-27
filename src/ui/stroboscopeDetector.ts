import type { MotorTelemetryState } from '../contracts/MotorState';
import { formatCz, radSToRpm } from './formatters';

export interface StroboscopeWarningState {
  readonly isAliasing: boolean;
  readonly displayFps: number;
  readonly shaftRpm: number;
  readonly message: string;
}

/**
 * Tracks actual frame rate and warns when the screen refresh sampling creates a
 * stroboscopic illusion (frozen or backwards-appearing shaft/fan near 1500 min^-1).
 */
export class StroboscopeDetector {
  private smoothedFps = 60;

  update(
    realDtS: number,
    telemetry: MotorTelemetryState,
    timeScale: number,
  ): StroboscopeWarningState {
    if (realDtS > 0.002 && realDtS < 0.25) {
      const instantFps = Math.max(24, Math.min(240, 1 / realDtS));
      this.smoothedFps = this.smoothedFps * 0.9 + instantFps * 0.1;
    }

    const shaftRpm = radSToRpm(telemetry.omegaMechRadS);
    const absRpm = Math.abs(shaftRpm);
    const visualShaftHz = (Math.abs(telemetry.omegaMechRadS) * timeScale) / (2 * Math.PI);
    const visualFanBladeHz = visualShaftHz * 10;
    const nyquistLimit = this.smoothedFps * 0.35;

    // Detect Nyquist aliasing of shaft key or 10-blade fan vs display refresh
    const shaftAliased = visualShaftHz >= nyquistLimit;
    const fanAliased = absRpm > 220 && visualFanBladeHz >= this.smoothedFps * 0.45;
    const isAliasing = absRpm > 220 && (shaftAliased || fanAliased);

    if (!isAliasing) {
      return {
        isAliasing: false,
        displayFps: this.smoothedFps,
        shaftRpm,
        message: '',
      };
    }

    const dir = shaftRpm >= 0 ? 'vpřed (+)' : 'vzad (−)';
    return {
      isAliasing: true,
      displayFps: this.smoothedFps,
      shaftRpm,
      message: `Stroboskopický aliasing displeje (~${Math.round(this.smoothedFps)} Hz): hřídel i pole mohou na obrazovce zdánlivě stát či couvat. Skutečné otáčky: ${formatCz(shaftRpm, 0)} min⁻¹ (${dir}). Pro čitelný pohyb snižte Slow-Motion na 0,05×–0,2×.`,
    };
  }
}
