import type { MotorTelemetryState } from '../contracts/MotorState';
import { drawLabelWithSubscripts, formatCz, NBSP, radSToRpm, wattsToKw } from './formatters';

interface MutableOscSample {
  simTimeS: number;
  rpm: number;
  torqueNm: number;
  currentA: number;
  powerKw: number;
}

export interface ResizeObserverLike {
  observe(target: Element): void;
  disconnect(): void;
}

export type ResizeObserverFactory = (callback: () => void) => ResizeObserverLike;

const RING_CAPACITY = 1000;
const WINDOW_SECONDS = 10;

export class OscilloscopePanel {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly buffer: MutableOscSample[];
  private resizeObserver: ResizeObserverLike | null = null;
  private writeIndex = 0;
  private count = 0;
  private lastSampleTimeS = -Infinity;
  private needsResize = true;

  constructor(canvas: HTMLCanvasElement, createResizeObserver?: ResizeObserverFactory) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context nedostupný pro osciloskop.');
    }
    this.ctx = ctx;
    this.buffer = Array.from({ length: RING_CAPACITY }, () => ({
      simTimeS: 0,
      rpm: 0,
      torqueNm: 0,
      currentA: 0,
      powerKw: 0,
    }));
    const onResize = (): void => {
      this.needsResize = true;
    };
    if (createResizeObserver) {
      this.resizeObserver = createResizeObserver(onResize);
      this.resizeObserver.observe(canvas);
    } else if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(onResize);
      this.resizeObserver.observe(canvas);
    }
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  clear(): void {
    this.writeIndex = 0;
    this.count = 0;
    this.lastSampleTimeS = -Infinity;
  }

  pushSample(t: MotorTelemetryState): void {
    if (t.simTimeS < this.lastSampleTimeS - 1e-6) {
      this.clear();
    }
    if (t.simTimeS - this.lastSampleTimeS < 0.015) {
      return;
    }
    this.lastSampleTimeS = t.simTimeS;

    const slot = this.buffer[this.writeIndex]!;
    slot.simTimeS = t.simTimeS;
    slot.rpm = radSToRpm(t.omegaMechRadS);
    slot.torqueNm = t.electromagneticTorqueNm;
    slot.currentA = t.currentLineRmsA;
    slot.powerKw = wattsToKw(t.electricalInputPowerW);

    this.writeIndex = (this.writeIndex + 1) % RING_CAPACITY;
    if (this.count < RING_CAPACITY) {
      this.count += 1;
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

  render(latest: MotorTelemetryState): void {
    if (this.needsResize) {
      this.resize();
    }
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const padL = 36 * dpr;
    const padR = 14 * dpr;
    const padT = 26 * dpr;
    const padB = 22 * dpr;
    const plotW = Math.max(10, w - padL - padR);
    const plotH = Math.max(10, h - padT - padB);

    const tMax = Math.max(WINDOW_SECONDS, latest.simTimeS);
    const tMin = tMax - WINDOW_SECONDS;

    // Grid
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (i / 4) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
    }
    const yZero = padT + 0.5 * plotH;
    ctx.strokeStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(padL, yZero);
    ctx.lineTo(padL + plotW, yZero);
    ctx.stroke();

    const oldestIdx = this.count === RING_CAPACITY ? this.writeIndex : 0;

    this.drawChannelTrace(ctx, oldestIdx, tMin, padL, plotW, yZero, plotH, dpr, '#38bdf8', 2500, 0);
    this.drawChannelTrace(ctx, oldestIdx, tMin, padL, plotW, yZero, plotH, dpr, '#10b981', 100, 1);
    this.drawChannelTrace(ctx, oldestIdx, tMin, padL, plotW, yZero, plotH, dpr, '#f59e0b', 65, 2);
    this.drawChannelTrace(ctx, oldestIdx, tMin, padL, plotW, yZero, plotH, dpr, '#f472b6', 20, 3);

    const legendPx = 10 * dpr;
    const legendY = 14 * dpr;
    const col0 = padL;
    const col1 = padL + 0.25 * plotW;
    const col2 = padL + 0.50 * plotW;
    const col3 = padL + 0.75 * plotW;

    ctx.fillStyle = '#38bdf8';
    const x0 = drawLabelWithSubscripts(ctx, 'n: ', col0, legendY, legendPx, 'system-ui, sans-serif', '');
    ctx.fillText(`${formatCz(radSToRpm(latest.omegaMechRadS), 0)}${NBSP}min⁻¹`, x0, legendY);

    ctx.fillStyle = '#10b981';
    const x1 = drawLabelWithSubscripts(ctx, 'M_e: ', col1, legendY, legendPx, 'system-ui, sans-serif', '');
    ctx.fillText(`${formatCz(latest.electromagneticTorqueNm, 1)}${NBSP}Nm`, x1, legendY);

    ctx.fillStyle = '#f59e0b';
    const x2 = drawLabelWithSubscripts(ctx, 'I_1: ', col2, legendY, legendPx, 'system-ui, sans-serif', '');
    ctx.fillText(`${formatCz(latest.currentLineRmsA, 1)}${NBSP}A`, x2, legendY);

    ctx.fillStyle = '#f472b6';
    const x3 = drawLabelWithSubscripts(ctx, 'P_1: ', col3, legendY, legendPx, 'system-ui, sans-serif', '');
    ctx.fillText(`${formatCz(wattsToKw(latest.electricalInputPowerW), 2)}${NBSP}kW`, x3, legendY);

    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText(`${formatCz(tMin, 1)}${NBSP}s`, padL, h - 6 * dpr);
    ctx.textAlign = 'right';
    ctx.fillText(`${formatCz(tMax, 1)}${NBSP}s`, padL + plotW, h - 6 * dpr);
  }

  private drawChannelTrace(
    ctx: CanvasRenderingContext2D,
    oldestIdx: number,
    tMin: number,
    padL: number,
    plotW: number,
    yZero: number,
    plotH: number,
    dpr: number,
    color: string,
    scaleMax: number,
    channel: 0 | 1 | 2 | 3,
  ): void {
    if (this.count < 2) {
      return;
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7 * dpr;
    ctx.beginPath();
    let started = false;
    for (let k = 0; k < this.count; k++) {
      const s = this.buffer[(oldestIdx + k) % RING_CAPACITY]!;
      if (s.simTimeS < tMin) {
        continue;
      }
      const val =
        channel === 0
          ? s.rpm
          : channel === 1
            ? s.torqueNm
            : channel === 2
              ? s.currentA
              : s.powerKw;
      const x = padL + ((s.simTimeS - tMin) / WINDOW_SECONDS) * plotW;
      const clampedNorm = Math.max(-1, Math.min(1, val / scaleMax));
      const y = yZero - clampedNorm * (plotH * 0.48);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }
}
