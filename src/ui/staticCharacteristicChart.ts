import type {
  MotorPreset,
  MotorTelemetryState,
  SimulationConfig,
  StaticCharacteristicPoint,
} from '../contracts/MotorState';
import { sampleStaticCharacteristic } from '../physics';
import { formatCz, radSToRpm } from './formatters';

function buildSignature(presetId: string, c: SimulationConfig): string {
  return [
    presetId,
    c.supplyMode,
    c.sourceProfile,
    c.k_conn,
    c.phaseSequence,
    c.configuredLineVoltageV.toFixed(2),
    c.frequencyHz.toFixed(3),
    c.uBoostV.toFixed(2),
    c.dcInjectionCurrentA.toFixed(2),
    c.loadProfile,
    c.loadTorqueSetpointNm.toFixed(2),
  ].join('|');
}

export class StaticCharacteristicChart {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cachedSignature = '';
  private cachedPoints: StaticCharacteristicPoint[] = [];
  private omegaMinRadS = -220;
  private omegaMaxRadS = 220;
  private needsResize = true;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context nedostupný pro statickou charakteristiku.');
    }
    this.ctx = ctx;
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        this.needsResize = true;
      }).observe(canvas);
    }
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(200, Math.floor(rect.width * dpr));
    const h = Math.max(120, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.needsResize = false;
  }

  render(preset: MotorPreset, config: SimulationConfig, telemetry: MotorTelemetryState): void {
    if (this.needsResize) {
      this.resize();
    }
    const sig = buildSignature(preset.id, config);
    if (sig !== this.cachedSignature) {
      this.cachedSignature = sig;
      const fEff = Math.max(config.frequencyHz, preset.nameplate.ratedFrequencyHz);
      const omegaSyncRef = (2 * Math.PI * fEff) / preset.nameplate.polePairs;
      const span = Math.max(210, 1.3 * omegaSyncRef);
      this.omegaMinRadS = -span;
      this.omegaMaxRadS = span;
      this.cachedPoints = sampleStaticCharacteristic(
        preset,
        config,
        this.omegaMinRadS,
        this.omegaMaxRadS,
        240,
      );
    }

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const padL = 46 * dpr;
    const padR = 46 * dpr;
    const padT = 24 * dpr;
    const padB = 26 * dpr;
    const plotW = Math.max(10, w - padL - padR);
    const plotH = Math.max(10, h - padT - padB);

    const rpmMin = radSToRpm(this.omegaMinRadS);
    const rpmMax = radSToRpm(this.omegaMaxRadS);

    let maxAbsTorque = 95;
    let maxCurrent = 60;
    for (let i = 0; i < this.cachedPoints.length; i++) {
      const pt = this.cachedPoints[i]!;
      maxAbsTorque = Math.max(
        maxAbsTorque,
        Math.abs(pt.electromagneticTorqueNm),
        Math.abs(pt.loadTorqueNm),
      );
      maxCurrent = Math.max(maxCurrent, pt.currentLineRmsA);
    }
    const torqueLim = Math.ceil(maxAbsTorque / 10) * 10;
    const currentLim = Math.ceil(maxCurrent / 10) * 10;

    const xOfRpm = (rpm: number): number =>
      padL + ((rpm - rpmMin) / (rpmMax - rpmMin)) * plotW;
    const yOfTorque = (nm: number): number =>
      padT + ((torqueLim - nm) / (2 * torqueLim)) * plotH;
    const yOfCurrent = (a: number): number =>
      padT + plotH - (a / currentLim) * plotH;

    // Quadrant shading
    const xZero = xOfRpm(0);
    const n0Rpm = telemetry.syncSpeedRadS !== null ? radSToRpm(telemetry.syncSpeedRadS) : null;
    if (n0Rpm !== null && config.phaseSequence === 1) {
      const xSync = xOfRpm(n0Rpm);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.06)';
      ctx.fillRect(padL, padT, Math.max(0, xZero - padL), plotH);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.06)';
      ctx.fillRect(xZero, padT, Math.max(0, xSync - xZero), plotH);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.06)';
      ctx.fillRect(xSync, padT, Math.max(0, padL + plotW - xSync), plotH);
    }

    // Grid & axes
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let k = -2; k <= 2; k++) {
      const y = yOfTorque((k * torqueLim) / 2);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(padL, yOfTorque(0));
    ctx.lineTo(padL + plotW, yOfTorque(0));
    ctx.moveTo(xZero, padT);
    ctx.lineTo(xZero, padT + plotH);
    ctx.stroke();

    // Synchronous speed dashed line
    if (n0Rpm !== null) {
      const xSync = xOfRpm(n0Rpm);
      ctx.save();
      ctx.setLineDash([4 * dpr, 4 * dpr]);
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(xSync, padT);
      ctx.lineTo(xSync, padT + plotH);
      ctx.stroke();
      ctx.restore();
    }

    // I_line(n) curve (amber)
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6 * dpr;
    ctx.beginPath();
    for (let i = 0; i < this.cachedPoints.length; i++) {
      const pt = this.cachedPoints[i]!;
      const x = xOfRpm(radSToRpm(pt.omegaMechRadS));
      const y = yOfCurrent(pt.currentLineRmsA);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // M_load(n) curve (emerald dashed)
    ctx.save();
    ctx.setLineDash([5 * dpr, 4 * dpr]);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1.6 * dpr;
    ctx.beginPath();
    for (let i = 0; i < this.cachedPoints.length; i++) {
      const pt = this.cachedPoints[i]!;
      const x = xOfRpm(radSToRpm(pt.omegaMechRadS));
      const y = yOfTorque(pt.loadTorqueNm);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // M_e(n) curve (cyan)
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2 * dpr;
    ctx.beginPath();
    for (let i = 0; i < this.cachedPoints.length; i++) {
      const pt = this.cachedPoints[i]!;
      const x = xOfRpm(radSToRpm(pt.omegaMechRadS));
      const y = yOfTorque(pt.electromagneticTorqueNm);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Live operating point [n, M_e] and [n, I_line]
    const liveRpm = radSToRpm(telemetry.omegaMechRadS);
    const liveX = xOfRpm(liveRpm);
    const liveYm = yOfTorque(telemetry.electromagneticTorqueNm);
    const liveYi = yOfCurrent(telemetry.currentLineRmsA);

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(liveX, liveYm, 5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5 * dpr;
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(liveX, liveYi, 4 * dpr, 0, Math.PI * 2);
    ctx.fill();

    // Labels & axis ticks
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${10 * dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(`+${torqueLim} Nm`, padL - 5 * dpr, padT + 8 * dpr);
    ctx.fillText('0', padL - 5 * dpr, yOfTorque(0) + 3 * dpr);
    ctx.fillText(`-${torqueLim} Nm`, padL - 5 * dpr, padT + plotH);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(`${currentLim} A`, padL + plotW + 5 * dpr, padT + 8 * dpr);
    ctx.fillText('0 A', padL + plotW + 5 * dpr, padT + plotH);

    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.fillText(`${formatCz(rpmMin, 0)}`, padL + 18 * dpr, h - 7 * dpr);
    ctx.fillText('0 min⁻¹', xZero, h - 7 * dpr);
    ctx.fillText(`${formatCz(rpmMax, 0)}`, padL + plotW - 18 * dpr, h - 7 * dpr);

    // Quadrant & legend header
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(
      `M_e = ${formatCz(telemetry.electromagneticTorqueNm, 1)} Nm · I_line = ${formatCz(telemetry.currentLineRmsA, 1)} A · n = ${formatCz(liveRpm, 0)} min⁻¹`,
      padL,
      14 * dpr,
    );
  }
}
