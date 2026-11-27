import type { MotorTelemetryState, SupplyMode } from '../contracts/MotorState';
import {
  formatCz,
  formatNullableCz,
  joulesToKj,
  OPERATING_MODE_LABELS_CS,
  POWER_P2_TOOLTIP_CS,
  POWER_PLOAD_TOOLTIP_CS,
  radSToRpm,
  ratioToPercent,
  TORQUE_M2_TOOLTIP_CS,
  wattsToKw,
} from './formatters';

export type TelemetryRowKey =
  | 'uLine'
  | 'uWinding'
  | 'f1'
  | 'n0'
  | 'n'
  | 's'
  | 'f2'
  | 'iLine'
  | 'iWinding'
  | 'mE'
  | 'mShaft'
  | 'mLoad'
  | 'p1'
  | 'pMechNet'
  | 'p2Shaft'
  | 'dpTotal'
  | 'eta'
  | 'cosPhi'
  | 'eIn'
  | 'eRegenBrake'
  | 'mode';

export interface TelemetryRowSpec {
  readonly key: TelemetryRowKey;
  readonly labelHtml: string;
  readonly dcLabelHtml?: string;
  readonly unit: string;
  readonly title?: string;
}

export const TELEMETRY_ROW_SPECS: readonly TelemetryRowSpec[] = [
  {
    key: 'uLine',
    labelHtml: 'Sdružené napětí <i>U</i>',
    dcLabelHtml: 'Svorkové napětí <i>U</i><sub>DC</sub>',
    unit: 'V',
  },
  { key: 'uWinding', labelHtml: 'Napětí vinutí <i>U</i><sub>f</sub>', unit: 'V' },
  { key: 'f1', labelHtml: 'Frekvence sítě <i>f</i><sub>1</sub>', unit: 'Hz' },
  { key: 'n0', labelHtml: 'Synchronní otáčky <i>n</i><sub>0</sub>', unit: 'min⁻¹' },
  { key: 'n', labelHtml: 'Otáčky rotoru <i>n</i>', unit: 'min⁻¹' },
  { key: 's', labelHtml: 'Skluz <i>s</i>', unit: '%' },
  { key: 'f2', labelHtml: 'Frekvence rotoru <i>f</i><sub>2</sub>', unit: 'Hz' },
  {
    key: 'iLine',
    labelHtml: 'Síťový proud <i>I</i><sub>1</sub>',
    dcLabelHtml: 'Brzdný proud <i>I</i><sub>DC</sub>',
    unit: 'A',
  },
  { key: 'iWinding', labelHtml: 'Proud vinutí <i>I</i><sub>f</sub>', unit: 'A' },
  { key: 'mE', labelHtml: 'Elektromagnetický moment <i>M</i><sub>e</sub>', unit: 'Nm' },
  {
    key: 'mShaft',
    labelHtml: 'Moment na hřídeli <i>M</i><sub>2</sub>',
    unit: 'Nm',
    title: TORQUE_M2_TOOLTIP_CS,
  },
  { key: 'mLoad', labelHtml: 'Moment zátěže <i>M</i><sub>zát</sub>', unit: 'Nm' },
  { key: 'p1', labelHtml: 'Elektrický příkon <i>P</i><sub>1</sub>', unit: 'kW' },
  {
    key: 'pMechNet',
    labelHtml: 'Mechanický výkon na hřídeli <i>P</i><sub>2</sub>',
    unit: 'kW',
    title: POWER_P2_TOOLTIP_CS,
  },
  {
    key: 'p2Shaft',
    labelHtml: 'Výkon předávaný zátěži <i>P</i><sub>zát</sub>',
    unit: 'kW',
    title: POWER_PLOAD_TOOLTIP_CS,
  },
  { key: 'dpTotal', labelHtml: 'Celkové ztráty Δ<i>P</i><sub>celk</sub>', unit: 'W' },
  { key: 'eta', labelHtml: 'Účinnost <i>η</i>', unit: '%' },
  { key: 'cosPhi', labelHtml: 'Účiník cos&nbsp;<i>φ</i>', unit: '–' },
  { key: 'eIn', labelHtml: 'Spotřebovaná el. energie <i>E</i><sub>odb</sub>', unit: 'kJ' },
  {
    key: 'eRegenBrake',
    labelHtml: 'Rekuperovaná <i>E</i><sub>rek</sub> / v rezistoru <i>E</i><sub>rez</sub>',
    unit: 'kJ',
  },
  { key: 'mode', labelHtml: 'Stav stroje', unit: '' },
];

/**
 * Returns static HTML header markup for a telemetry table row depending on supply mode.
 * All markup comes exclusively from constant templates in TELEMETRY_ROW_SPECS.
 */
export function getTelemetryRowHeaderHtml(
  spec: TelemetryRowSpec,
  supplyMode: SupplyMode,
): string {
  const base =
    supplyMode === 'DC_INJECTION' && spec.dcLabelHtml ? spec.dcLabelHtml : spec.labelHtml;
  return spec.unit ? `${base} [${spec.unit}]` : base;
}

export class TelemetryTable {
  private readonly valueCells = new Map<TelemetryRowKey, HTMLElement>();
  private readonly labelCells = new Map<TelemetryRowKey, HTMLElement>();
  private readonly badgeContainer: HTMLElement;
  private lastBadgesHtml = '';
  private lastSupplyMode: SupplyMode | null = null;

  constructor(container: HTMLElement) {
    const table = document.createElement('table');
    table.className = 'telemetry-table';

    const tbody = document.createElement('tbody');
    for (const row of TELEMETRY_ROW_SPECS) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.innerHTML = getTelemetryRowHeaderHtml(row, 'AC');
      if (row.title) {
        th.title = row.title;
      }
      const td = document.createElement('td');
      td.textContent = '–';
      tr.append(th, td);
      tbody.appendChild(tr);
      this.labelCells.set(row.key, th);
      this.valueCells.set(row.key, td);
    }

    table.appendChild(tbody);

    this.badgeContainer = document.createElement('div');
    this.badgeContainer.className = 'telemetry-badges';

    container.replaceChildren(table, this.badgeContainer);
  }

  update(t: MotorTelemetryState): void {
    if (this.lastSupplyMode !== t.supplyMode) {
      this.lastSupplyMode = t.supplyMode;
      for (const spec of TELEMETRY_ROW_SPECS) {
        if (!spec.dcLabelHtml) {
          continue;
        }
        const cell = this.labelCells.get(spec.key);
        if (cell) {
          cell.innerHTML = getTelemetryRowHeaderHtml(spec, t.supplyMode);
        }
      }
    }

    this.setVal('uLine', formatCz(t.voltageLineRmsV, 1));
    this.setVal('uWinding', formatCz(t.voltageWindingRmsV, 1));
    this.setVal('f1', formatCz(t.statorFrequencyHz, 2));
    this.setVal('n0', formatNullableCz(t.syncSpeedRadS, 1, radSToRpm));
    this.setVal('n', formatCz(radSToRpm(t.omegaMechRadS), 1));
    this.setVal('s', formatNullableCz(t.slip, 2, ratioToPercent));
    this.setVal('f2', formatCz(t.rotorFrequencyHz, 2));
    this.setVal('iLine', formatCz(t.currentLineRmsA, 2));
    this.setVal('iWinding', formatCz(t.currentWindingRmsA, 2));
    this.setVal('mE', formatCz(t.electromagneticTorqueNm, 2));
    this.setVal('mShaft', formatCz(t.shaftTorqueNm, 2));
    this.setVal('mLoad', formatCz(t.loadTorqueNm, 2));
    this.setVal('p1', formatCz(wattsToKw(t.electricalInputPowerW), 3));
    this.setVal('pMechNet', formatCz(wattsToKw(t.netMechanicalPowerW), 3));
    this.setVal('p2Shaft', formatCz(wattsToKw(t.shaftLoadPowerW), 3));
    this.setVal('dpTotal', formatCz(t.totalLossW, 1));
    this.setVal('eta', formatNullableCz(t.efficiency, 1, ratioToPercent));
    this.setVal('cosPhi', formatNullableCz(t.powerFactor, 3));
    this.setVal('eIn', formatCz(joulesToKj(t.energyElecInJ), 3));
    this.setVal(
      'eRegenBrake',
      `${formatCz(joulesToKj(t.energyRegenOutJ), 3)} / ${formatCz(joulesToKj(t.energyBrakeResistorJ), 3)}`,
    );
    this.setVal('mode', OPERATING_MODE_LABELS_CS[t.operatingMode]);

    // Update status badges (static constant HTML templates only)
    const badges: string[] = [];
    if (t.isStarting) {
      badges.push('<span class="badge badge-amber">Rozběh (<i>s</i>&nbsp;&gt;&nbsp;15&nbsp;%)</span>');
    }
    if (t.isNetPowerExporting) {
      const target =
        t.regenDissipationMode === 'AFE_REGEN'
          ? 'Rekuperace výkonu do sítě (<i>P</i><sub>1</sub>&nbsp;&lt;&nbsp;0)'
          : 'Maření energie v brzdném rezistoru (<i>P</i><sub>1</sub>&nbsp;&lt;&nbsp;0)';
      badges.push(`<span class="badge badge-cyan">${target}</span>`);
    } else if (
      t.syncSpeedRadS !== null &&
      t.syncSpeedRadS !== 0 &&
      t.electromagneticTorqueNm * Math.sign(t.syncSpeedRadS) < -0.05 &&
      t.supplyMode === 'AC' &&
      t.slip !== null &&
      t.slip < 0
    ) {
      badges.push(
        '<span class="badge badge-slate">Nad synchronismem: krytí vlastních ztrát statoru (<i>P</i><sub>1</sub>&nbsp;≥&nbsp;0)</span>',
      );
    }
    if (t.isHoldingBrakeEngaged) {
      badges.push('<span class="badge badge-rose">Přídržná brzda sepnuta</span>');
    }
    if (t.isOverspeedLimited) {
      badges.push(
        '<span class="badge badge-red">Zásah omezovače otáček <i>ω</i><sub>lim</sub></span>',
      );
    }
    const nextBadgesHtml = badges.join('');
    if (nextBadgesHtml !== this.lastBadgesHtml) {
      this.badgeContainer.innerHTML = nextBadgesHtml;
      this.lastBadgesHtml = nextBadgesHtml;
    }
  }

  private setVal(key: TelemetryRowKey, text: string): void {
    const cell = this.valueCells.get(key);
    if (cell && cell.textContent !== text) {
      cell.textContent = text;
    }
  }
}
