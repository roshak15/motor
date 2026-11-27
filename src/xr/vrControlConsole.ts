import * as THREE from 'three';
import type { MotorTelemetryState, SimulationConfig } from '../contracts/MotorState';
import {
  formatCz,
  formatNullableCz,
  OPERATING_MODE_LABELS_CS,
  radSToRpm,
  ratioToPercent,
  wattsToKw,
} from '../ui/formatters';

export const CONSOLE_REDRAW_HZ = 12;

const CANVAS_W = 1024;
const CANVAS_H = 640;

export class ConsoleRedrawThrottle {
  private readonly intervalS: number;
  private accumulatorS = 0;

  constructor(hz = CONSOLE_REDRAW_HZ) {
    this.intervalS = 1 / Math.max(1, hz);
  }

  shouldRedraw(dtS: number): boolean {
    if (!Number.isFinite(dtS) || dtS <= 0) {
      return false;
    }
    this.accumulatorS = Math.min(this.intervalS, this.accumulatorS + dtS);
    if (this.accumulatorS >= this.intervalS) {
      this.accumulatorS = Math.min(this.intervalS, this.accumulatorS - this.intervalS);
      return true;
    }
    return false;
  }

  reset(): void {
    this.accumulatorS = this.intervalS;
  }
}

export interface VrConsoleBindings {
  getConfig(): SimulationConfig;
  getTelemetry(): MotorTelemetryState;
  setConfig(patch: Partial<SimulationConfig>): void;
  requestYdSwitch(): void;
  getExplode(): number;
  setExplode(value01: number): void;
}

type ButtonId = 'start' | 'stop' | 'yd' | 'reverse' | 'dc';
type SliderId = 'freq' | 'load' | 'explode' | 'slowmo';

interface RectZone {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface ButtonDef extends RectZone {
  readonly id: ButtonId;
  readonly label: string;
}

interface SliderDef extends RectZone {
  readonly id: SliderId;
  readonly label: string;
}

const BUTTONS: readonly ButtonDef[] = [
  { id: 'start', x: 32, y: 84, w: 180, h: 64, label: 'START (AC)' },
  { id: 'stop', x: 226, y: 84, w: 180, h: 64, label: 'STOP (OPEN)' },
  { id: 'yd', x: 420, y: 84, w: 180, h: 64, label: 'Y ↔ D' },
  { id: 'reverse', x: 614, y: 84, w: 180, h: 64, label: 'Reverzace' },
  { id: 'dc', x: 808, y: 84, w: 184, h: 64, label: 'DC brzda' },
];

const SLIDERS: readonly SliderDef[] = [
  { id: 'freq', x: 32, y: 190, w: 460, h: 52, label: 'Frekvence f_1' },
  { id: 'load', x: 532, y: 190, w: 460, h: 52, label: 'Zátěž M_load' },
  { id: 'explode', x: 32, y: 282, w: 460, h: 52, label: 'Rozložit motor' },
  { id: 'slowmo', x: 532, y: 282, w: 460, h: 52, label: 'Slow-Motion' },
];

function hitTest(zone: RectZone, px: number, py: number): boolean {
  return px >= zone.x && px <= zone.x + zone.w && py >= zone.y && py <= zone.y + zone.h;
}

/**
 * Ergonomic 3D VR control console with ray interaction and 10–15 Hz throttled CanvasTexture updates.
 * Constructible in headless Node (without document) for geometry budget audits.
 */
export class VrControlConsole {
  readonly root: THREE.Group;
  readonly panelMesh: THREE.Mesh;

  private readonly bindings: VrConsoleBindings;
  private readonly throttle = new ConsoleRedrawThrottle(CONSOLE_REDRAW_HZ);
  private readonly panelGeom: THREE.PlaneGeometry;
  private readonly backplateGeom: THREE.BoxGeometry;
  private readonly panelMat: THREE.MeshBasicMaterial;
  private readonly backplateMat: THREE.MeshBasicMaterial;
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly ctx: CanvasRenderingContext2D | null = null;
  private readonly texture: THREE.CanvasTexture | null = null;

  private hoveredControl: ButtonId | SliderId | null = null;
  private activeSliderDrag: SliderId | null = null;
  private dirtyImmediate = true;
  private lastDrawnSimTimeS = -1;

  constructor(bindings: VrConsoleBindings) {
    this.bindings = bindings;
    this.root = new THREE.Group();
    this.root.name = 'vr_control_console';
    this.root.visible = false;

    this.panelGeom = new THREE.PlaneGeometry(0.56, 0.35);
    this.backplateGeom = new THREE.BoxGeometry(0.58, 0.37, 0.01);

    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = CANVAS_W;
      canvas.height = CANVAS_H;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.texture = new THREE.CanvasTexture(canvas);
        this.texture.colorSpace = THREE.SRGBColorSpace;
      }
    }

    this.panelMat = new THREE.MeshBasicMaterial({
      color: this.texture ? 0xffffff : 0x0f172a,
      map: this.texture,
    });
    this.backplateMat = new THREE.MeshBasicMaterial({
      color: 0x1e293b,
    });

    this.panelMesh = new THREE.Mesh(this.panelGeom, this.panelMat);
    this.panelMesh.name = 'vr_console_panel';

    const backplateMesh = new THREE.Mesh(this.backplateGeom, this.backplateMat);
    backplateMesh.name = 'vr_console_backplate';
    backplateMesh.position.set(0, 0, -0.006);

    this.root.add(backplateMesh, this.panelMesh);
  }

  hover(uv: THREE.Vector2 | null): void {
    let next: ButtonId | SliderId | null = null;
    if (uv) {
      const px = uv.x * CANVAS_W;
      const py = (1 - uv.y) * CANVAS_H;
      for (let i = 0; i < BUTTONS.length; i++) {
        if (hitTest(BUTTONS[i]!, px, py)) {
          next = BUTTONS[i]!.id;
          break;
        }
      }
      if (!next) {
        for (let i = 0; i < SLIDERS.length; i++) {
          if (hitTest(SLIDERS[i]!, px, py)) {
            next = SLIDERS[i]!.id;
            break;
          }
        }
      }
    }
    if (next !== this.hoveredControl) {
      this.hoveredControl = next;
      this.dirtyImmediate = true;
    }
  }

  pointerDown(uv: THREE.Vector2): boolean {
    const px = uv.x * CANVAS_W;
    const py = (1 - uv.y) * CANVAS_H;

    for (let i = 0; i < BUTTONS.length; i++) {
      const btn = BUTTONS[i]!;
      if (hitTest(btn, px, py)) {
        this.triggerButton(btn.id);
        this.dirtyImmediate = true;
        return true;
      }
    }

    for (let i = 0; i < SLIDERS.length; i++) {
      const sl = SLIDERS[i]!;
      if (hitTest(sl, px, py)) {
        this.activeSliderDrag = sl.id;
        this.applySlider(sl, px);
        this.dirtyImmediate = true;
        return true;
      }
    }
    return false;
  }

  pointerDrag(uv: THREE.Vector2): void {
    if (!this.activeSliderDrag) {
      return;
    }
    const px = uv.x * CANVAS_W;
    for (let i = 0; i < SLIDERS.length; i++) {
      if (SLIDERS[i]!.id === this.activeSliderDrag) {
        this.applySlider(SLIDERS[i]!, px);
        this.dirtyImmediate = true;
        break;
      }
    }
  }

  pointerUp(): void {
    this.activeSliderDrag = null;
  }

  resetThrottle(): void {
    this.throttle.reset();
    this.dirtyImmediate = true;
  }

  update(realDtS: number): void {
    // @per-frame-begin
    if (!this.root.visible || !this.ctx || !this.texture) {
      return;
    }
    if (!this.throttle.shouldRedraw(realDtS)) {
      return;
    }
    const simTime = this.bindings.getTelemetry().simTimeS;
    if (!this.dirtyImmediate && simTime === this.lastDrawnSimTimeS) {
      return;
    }
    this.dirtyImmediate = false;
    this.lastDrawnSimTimeS = simTime;
    this.redrawCanvas();
    this.texture.needsUpdate = true;
    // @per-frame-end
  }

  dispose(): void {
    this.panelGeom.dispose();
    this.backplateGeom.dispose();
    this.panelMat.dispose();
    this.backplateMat.dispose();
    if (this.texture) {
      this.texture.dispose();
    }
  }

  private triggerButton(id: ButtonId): void {
    const cfg = this.bindings.getConfig();
    switch (id) {
      case 'start':
        this.bindings.setConfig({ supplyMode: 'AC' });
        break;
      case 'stop':
        this.bindings.setConfig({ supplyMode: 'OPEN' });
        break;
      case 'yd':
        if (cfg.k_conn === 3 && cfg.supplyMode === 'AC') {
          this.bindings.requestYdSwitch();
        } else {
          this.bindings.setConfig({ k_conn: cfg.k_conn === 1 ? 3 : 1 });
        }
        break;
      case 'reverse':
        this.bindings.setConfig({ phaseSequence: cfg.phaseSequence === 1 ? -1 : 1 });
        break;
      case 'dc':
        this.bindings.setConfig({ supplyMode: 'DC_INJECTION' });
        break;
    }
  }

  private applySlider(sl: SliderDef, px: number): void {
    const t = Math.max(0, Math.min(1, (px - sl.x) / sl.w));
    const cfg = this.bindings.getConfig();
    switch (sl.id) {
      case 'freq': {
        if (cfg.sourceProfile !== 'VFD_SCALAR_UF') {
          return;
        }
        const f = Math.round(t * 80 * 2) / 2;
        this.bindings.setConfig({ vfdTargetFrequencyHz: f });
        break;
      }
      case 'load': {
        const minL = cfg.loadProfile === 'ACTIVE_HOIST' ? -40 : 0;
        const maxL = cfg.loadProfile === 'ACTIVE_HOIST' ? 50 : 60;
        const val = Math.round((minL + t * (maxL - minL)) * 2) / 2;
        this.bindings.setConfig({ loadTorqueSetpointNm: val });
        break;
      }
      case 'explode':
        this.bindings.setExplode(t);
        break;
      case 'slowmo': {
        const scale = Math.round((0.02 + t * 0.98) * 100) / 100;
        this.bindings.setConfig({ timeScale: scale });
        break;
      }
    }
  }

  private redrawCanvas(): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }
    const cfg = this.bindings.getConfig();
    const tel = this.bindings.getTelemetry();

    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, CANVAS_W - 12, CANVAS_H - 12);

    // Header
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Ovládací pult — 3fázový asynchronní motor (VR)', 32, 46);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${tel.connection} · ${tel.supplyMode}`, CANVAS_W - 32, 46);

    // Buttons
    for (let i = 0; i < BUTTONS.length; i++) {
      const btn = BUTTONS[i]!;
      const hovered = this.hoveredControl === btn.id;
      let fill = '#1e293b';
      if (btn.id === 'start' && cfg.supplyMode === 'AC') fill = '#047857';
      else if (btn.id === 'stop' && cfg.supplyMode === 'OPEN') fill = '#be123c';
      else if (btn.id === 'dc' && cfg.supplyMode === 'DC_INJECTION') fill = '#b45309';
      else if (btn.id === 'reverse' && cfg.phaseSequence === -1) fill = '#7c3aed';

      ctx.fillStyle = fill;
      ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
      ctx.strokeStyle = hovered ? '#38bdf8' : '#475569';
      ctx.lineWidth = hovered ? 4 : 2;
      ctx.strokeRect(btn.x, btn.y, btn.w, btn.h);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label =
        btn.id === 'yd' ? `Zapojení: ${tel.connection}` : btn.label;
      ctx.fillText(label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
    }

    ctx.textBaseline = 'alphabetic';

    // Sliders (zero array/object allocation per redraw)
    const isVfd = cfg.sourceProfile === 'VFD_SCALAR_UF';
    const freqTarget = isVfd ? cfg.vfdTargetFrequencyHz : 50;
    const minL = cfg.loadProfile === 'ACTIVE_HOIST' ? -40 : 0;
    const maxL = cfg.loadProfile === 'ACTIVE_HOIST' ? 50 : 60;
    const explode = this.bindings.getExplode();

    for (let i = 0; i < SLIDERS.length; i++) {
      const sl = SLIDERS[i]!;
      let norm = 0;
      let valText = '';
      let titleText = sl.label;
      let locked = false;
      if (sl.id === 'freq') {
        norm = freqTarget / 80;
        if (isVfd) {
          valText = `${formatCz(freqTarget, 1)} Hz`;
        } else {
          titleText = 'Frekvence f_1 (pevná síť)';
          valText = '50,0 Hz (zamčeno)';
          locked = true;
        }
      } else if (sl.id === 'load') {
        norm = (cfg.loadTorqueSetpointNm - minL) / (maxL - minL);
        valText = `${formatCz(cfg.loadTorqueSetpointNm, 1)} Nm`;
      } else if (sl.id === 'explode') {
        norm = explode;
        valText = `${Math.round(explode * 100)} %`;
      } else {
        norm = (cfg.timeScale - 0.02) / 0.98;
        valText = `${formatCz(cfg.timeScale, 2)}×`;
      }
      const hovered = !locked && this.hoveredControl === sl.id;

      ctx.fillStyle = locked ? '#94a3b8' : '#cbd5e1';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(titleText, sl.x, sl.y - 6);
      ctx.textAlign = 'right';
      ctx.fillStyle = locked ? '#94a3b8' : '#38bdf8';
      ctx.fillText(valText, sl.x + sl.w, sl.y - 6);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sl.x, sl.y + 10, sl.w, 26);
      const fillW = Math.max(0, Math.min(sl.w, norm * sl.w));
      ctx.fillStyle = locked ? '#475569' : hovered ? '#38bdf8' : '#0284c7';
      ctx.fillRect(sl.x, sl.y + 10, fillW, 26);
      ctx.strokeStyle = hovered ? '#f8fafc' : '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(sl.x, sl.y + 10, sl.w, 26);
    }

    // Telemetry box
    ctx.fillStyle = '#111827';
    ctx.fillRect(32, 368, CANVAS_W - 64, 240);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 368, CANVAS_W - 64, 240);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`Stav: ${OPERATING_MODE_LABELS_CS[tel.operatingMode]}`, 52, 404);

    ctx.font = '20px monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(
      `n   = ${formatCz(radSToRpm(tel.omegaMechRadS), 1)} min⁻¹     n_0 = ${formatNullableCz(tel.syncSpeedRadS, 1, radSToRpm)} min⁻¹     s = ${formatNullableCz(tel.slip, 2, ratioToPercent)} %`,
      52,
      446,
    );
    ctx.fillText(
      `U   = ${formatCz(tel.voltageLineRmsV, 1)} V          I_1 = ${formatCz(tel.currentLineRmsA, 2)} A          f_1 = ${formatCz(tel.statorFrequencyHz, 1)} Hz`,
      52,
      484,
    );
    ctx.fillText(
      `M_e = ${formatCz(tel.electromagneticTorqueNm, 2)} Nm        P_1 = ${formatCz(wattsToKw(tel.electricalInputPowerW), 3)} kW       η   = ${formatNullableCz(tel.efficiency, 1, ratioToPercent)} %`,
      52,
      522,
    );
    ctx.fillText(
      `M_s = ${formatCz(tel.shaftTorqueNm, 2)} Nm        cos φ = ${formatNullableCz(tel.powerFactor, 3)}`,
      52,
      560,
    );

    let statusLine = '';
    if (tel.isNetPowerExporting) statusLine += 'EXPORT VÝKONU  ';
    if (tel.isHoldingBrakeEngaged) statusLine += 'BRZDA SEPNUTA  ';
    if (tel.isOverspeedLimited) statusLine += 'OMEZOVAČ OTÁČEK  ';
    if (tel.isStarting) statusLine += 'ROZBĚH';
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(statusLine.trim(), 52, 594);
  }
}
