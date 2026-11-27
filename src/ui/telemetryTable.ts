import type { MotorTelemetryState } from '../contracts/MotorState';
import {
  formatCz,
  formatNullableCz,
  joulesToKj,
  OPERATING_MODE_LABELS_CS,
  radSToRpm,
  ratioToPercent,
  wattsToKw,
} from './formatters';

type RowKey =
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

interface TableRowDef {
  readonly key: RowKey;
  readonly label: string;
  readonly unit: string;
}

const TABLE_ROWS: readonly TableRowDef[] = [
  { key: 'uLine', label: 'U_line (v DC: U_DC)', unit: 'V' },
  { key: 'uWinding', label: 'U_winding', unit: 'V' },
  { key: 'f1', label: 'f_1', unit: 'Hz' },
  { key: 'n0', label: 'n_0', unit: 'min⁻¹' },
  { key: 'n', label: 'n', unit: 'min⁻¹' },
  { key: 's', label: 's', unit: '%' },
  { key: 'f2', label: 'f_2', unit: 'Hz' },
  { key: 'iLine', label: 'I_line', unit: 'A' },
  { key: 'iWinding', label: 'I_winding', unit: 'A' },
  { key: 'mE', label: 'M_e', unit: 'Nm' },
  { key: 'mShaft', label: 'M_shaft', unit: 'Nm' },
  { key: 'mLoad', label: 'M_load', unit: 'Nm' },
  { key: 'p1', label: 'P_1', unit: 'kW' },
  { key: 'pMechNet', label: 'P_mech_net', unit: 'kW' },
  { key: 'p2Shaft', label: 'P_2_shaft', unit: 'kW' },
  { key: 'dpTotal', label: 'ΔP_celk', unit: 'W' },
  { key: 'eta', label: 'η', unit: '%' },
  { key: 'cosPhi', label: 'cos φ', unit: '–' },
  { key: 'eIn', label: 'E_spotřebovaná', unit: 'kJ' },
  { key: 'eRegenBrake', label: 'E_rekuperovaná / E_zmařená brzda', unit: 'kJ' },
  { key: 'mode', label: 'Stav stroje', unit: '' },
];

export class TelemetryTable {
  private readonly valueCells = new Map<RowKey, HTMLElement>();
  private readonly labelCells = new Map<RowKey, HTMLElement>();
  private readonly badgeContainer: HTMLElement;
  private lastBadgesHtml = '';
  private lastULineLabel = '';

  constructor(container: HTMLElement) {
    const table = document.createElement('table');
    table.className = 'telemetry-table';

    const tbody = document.createElement('tbody');
    for (const row of TABLE_ROWS) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.textContent = row.unit ? `${row.label} [${row.unit}]` : row.label;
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
    const uLineLabel = this.labelCells.get('uLine');
    const nextULineText =
      t.supplyMode === 'DC_INJECTION' ? 'U_DC [V]' : 'U_line [V]';
    if (uLineLabel && this.lastULineLabel !== nextULineText) {
      uLineLabel.textContent = nextULineText;
      this.lastULineLabel = nextULineText;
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

    // Update status badges
    const badges: string[] = [];
    if (t.isStarting) {
      badges.push('<span class="badge badge-amber">Rozběh (s &gt; 15 %)</span>');
    }
    if (t.isNetPowerExporting) {
      const target =
        t.regenDissipationMode === 'AFE_REGEN'
          ? 'Čistý export výkonu do sítě (P_1 &lt; 0)'
          : 'Maření rekuperace v brzdném rezistoru (P_1 &lt; 0)';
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
        '<span class="badge badge-slate">Nad synchronismem: krytí vlastních ztrát statoru (P_1 ≥ 0)</span>',
      );
    }
    if (t.isHoldingBrakeEngaged) {
      badges.push('<span class="badge badge-rose">Přídržná brzda sepnuta</span>');
    }
    if (t.isOverspeedLimited) {
      badges.push('<span class="badge badge-red">Zásah omezovače otáček ω_limit</span>');
    }
    const nextBadgesHtml = badges.join('');
    if (nextBadgesHtml !== this.lastBadgesHtml) {
      this.badgeContainer.innerHTML = nextBadgesHtml;
      this.lastBadgesHtml = nextBadgesHtml;
    }
  }

  private setVal(key: RowKey, text: string): void {
    const cell = this.valueCells.get(key);
    if (cell && cell.textContent !== text) {
      cell.textContent = text;
    }
  }
}
