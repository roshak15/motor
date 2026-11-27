import type { MotorPartId, MotorTelemetryState } from '../contracts/MotorState';
import { MOTOR_PARTS_CATALOG } from '../scene/motorPartsCatalog';
import {
  CONNECTION_LABELS_CS,
  formatCz,
  formatNullableCz,
  NBSP,
  OPERATING_MODE_LABELS_CS,
  radSToRpm,
  ratioToPercent,
  wattsToKw,
} from './formatters';

export interface LiveMetricRow {
  readonly labelHtml: string;
  readonly value: string;
}

/**
 * Builds localized live metrics for a 3D motor part inspection card.
 * `labelHtml` contains only static constant HTML templates (`<i>`, `<sub>`).
 * `value` is plain formatted text with non-breaking spaces before units and `%`.
 */
export function getLiveMetricsForPart(
  partId: MotorPartId,
  t: MotorTelemetryState,
): readonly LiveMetricRow[] {
  const isDc = t.supplyMode === 'DC_INJECTION';

  switch (partId) {
    case 'stator_frame':
      return [
        {
          labelHtml: 'Celkové ztráty Δ<i>P</i><sub>celk</sub>',
          value: `${formatCz(t.totalLossW, 1)}${NBSP}W`,
        },
        {
          labelHtml: 'Moment na hřídeli <i>M</i><sub>2</sub>',
          value: `${formatCz(t.shaftTorqueNm, 2)}${NBSP}Nm`,
        },
        {
          labelHtml: 'Stav stroje',
          value: OPERATING_MODE_LABELS_CS[t.operatingMode],
        },
      ];
    case 'terminal_box':
      return [
        {
          labelHtml: 'Zapojení svorkovnice',
          value: CONNECTION_LABELS_CS[t.connection],
        },
        {
          labelHtml: isDc
            ? 'Svorkové napětí <i>U</i><sub>DC</sub>'
            : 'Sdružené napětí <i>U</i>',
          value: `${formatCz(t.voltageLineRmsV, 1)}${NBSP}V`,
        },
        {
          labelHtml: 'Napětí vinutí <i>U</i><sub>f</sub>',
          value: `${formatCz(t.voltageWindingRmsV, 1)}${NBSP}V`,
        },
        {
          labelHtml: isDc ? 'Brzdný proud <i>I</i><sub>DC</sub>' : 'Síťový proud <i>I</i><sub>1</sub>',
          value: `${formatCz(t.currentLineRmsA, 2)}${NBSP}A`,
        },
        {
          labelHtml: 'Proud vinutí <i>I</i><sub>f</sub>',
          value: `${formatCz(t.currentWindingRmsA, 2)}${NBSP}A`,
        },
        {
          labelHtml: 'Účiník cos&nbsp;<i>φ</i>',
          value: formatNullableCz(t.powerFactor, 3),
        },
      ];
    case 'stator_core':
      return [
        {
          labelHtml: 'Ztráty v železe Δ<i>P</i><sub>Fe</sub>',
          value: `${formatCz(t.coreLossW, 1)}${NBSP}W`,
        },
        {
          labelHtml: 'Frekvence statoru <i>f</i><sub>1</sub>',
          value: `${formatCz(t.statorFrequencyHz, 2)}${NBSP}Hz`,
        },
        {
          labelHtml: 'Relativní tok v mezeře <i>Φ</i>/<i>Φ</i><sub>N</sub>',
          value: `${formatCz(ratioToPercent(t.airGapFluxRatio), 1)}${NBSP}%`,
        },
      ];
    case 'stator_windings':
      return [
        {
          labelHtml: 'Proud vinutí <i>I</i><sub>f</sub>',
          value: `${formatCz(t.currentWindingRmsA, 2)}${NBSP}A`,
        },
        {
          labelHtml: 'Napětí vinutí <i>U</i><sub>f</sub>',
          value: `${formatCz(t.voltageWindingRmsV, 1)}${NBSP}V`,
        },
        {
          labelHtml: 'Joulovy ztráty statoru Δ<i>P</i><sub>Cu1</sub>',
          value: `${formatCz(t.statorCopperLossW, 1)}${NBSP}W`,
        },
        {
          labelHtml: 'Synchronní otáčky <i>n</i><sub>0</sub>',
          value:
            t.syncSpeedRadS !== null
              ? `${formatNullableCz(t.syncSpeedRadS, 1, radSToRpm)}${NBSP}min⁻¹`
              : '–',
        },
      ];
    case 'rotor_assembly':
      return [
        {
          labelHtml: 'Otáčky rotoru <i>n</i>',
          value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)}${NBSP}min⁻¹`,
        },
        {
          labelHtml: 'Výkon vzduchové mezery <i>P</i><sub>δ</sub>',
          value: `${formatCz(wattsToKw(t.airGapPowerW), 3)}${NBSP}kW`,
        },
        {
          labelHtml: 'Relativní tok v mezeře <i>Φ</i>/<i>Φ</i><sub>N</sub>',
          value: `${formatCz(ratioToPercent(t.airGapFluxRatio), 1)}${NBSP}%`,
        },
      ];
    case 'rotor_cage':
      return [
        {
          labelHtml: 'Skluz <i>s</i>',
          value:
            t.slip !== null
              ? `${formatNullableCz(t.slip, 2, ratioToPercent)}${NBSP}%`
              : '–',
        },
        {
          labelHtml: 'Frekvence proudů rotoru <i>f</i><sub>2</sub>',
          value: `${formatCz(t.rotorFrequencyHz, 2)}${NBSP}Hz`,
        },
        {
          labelHtml: 'Ztráty v kleci Δ<i>P</i><sub>Cu2</sub>',
          value: `${formatCz(t.rotorCopperLossW, 1)}${NBSP}W`,
        },
        {
          labelHtml: 'Elektromagnetický moment <i>M</i><sub>e</sub>',
          value: `${formatCz(t.electromagneticTorqueNm, 2)}${NBSP}Nm`,
        },
      ];
    case 'shaft':
      return [
        {
          labelHtml: 'Otáčky hřídele <i>n</i>',
          value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)}${NBSP}min⁻¹`,
        },
        {
          labelHtml: 'Úhlová rychlost <i>ω</i><sub>m</sub>',
          value: `${formatCz(t.omegaMechRadS, 2)}${NBSP}rad/s`,
        },
        {
          labelHtml: 'Moment na hřídeli <i>M</i><sub>2</sub>',
          value: `${formatCz(t.shaftTorqueNm, 2)}${NBSP}Nm`,
        },
        {
          labelHtml: 'Moment zátěže <i>M</i><sub>zát</sub>',
          value: `${formatCz(t.loadTorqueNm, 2)}${NBSP}Nm`,
        },
        {
          labelHtml: 'Mechanický výkon na hřídeli <i>P</i><sub>2</sub>',
          value: `${formatCz(wattsToKw(t.netMechanicalPowerW), 3)}${NBSP}kW`,
        },
        {
          labelHtml: 'Výkon předávaný zátěži <i>P</i><sub>zát</sub>',
          value: `${formatCz(wattsToKw(t.shaftLoadPowerW), 3)}${NBSP}kW`,
        },
      ];
    case 'end_shield_front':
    case 'end_shield_rear':
      return [
        {
          labelHtml: 'Otáčky hřídele <i>n</i>',
          value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)}${NBSP}min⁻¹`,
        },
        {
          labelHtml: 'Moment zátěže <i>M</i><sub>zát</sub>',
          value: `${formatCz(t.loadTorqueNm, 2)}${NBSP}Nm`,
        },
        {
          labelHtml: 'Přídržná brzda',
          value: t.isHoldingBrakeEngaged ? 'Sepnuta' : 'Uvolněna',
        },
      ];
    case 'bearing_front':
    case 'bearing_rear':
      return [
        {
          labelHtml: 'Otáčky <i>n</i>',
          value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)}${NBSP}min⁻¹`,
        },
        {
          labelHtml: 'Celkové mech. ztráty Δ<i>P</i><sub>mech</sub>',
          value: `${formatCz(t.mechanicalLossW, 1)}${NBSP}W`,
        },
        {
          labelHtml: 'Ztrátový moment <i>M</i><sub>mech</sub>',
          value: `${formatCz(t.mechanicalLossTorqueNm, 3)}${NBSP}Nm`,
        },
      ];
    case 'cooling_fan':
    case 'fan_cover':
      return [
        {
          labelHtml: 'Otáčky ventilátoru <i>n</i>',
          value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)}${NBSP}min⁻¹`,
        },
        {
          labelHtml: 'Celkové mech. ztráty Δ<i>P</i><sub>mech</sub>',
          value: `${formatCz(t.mechanicalLossW, 1)}${NBSP}W`,
        },
      ];
  }
}

export class PartInfoCard {
  private readonly container: HTMLElement;
  private selectedPartId: MotorPartId | null = null;
  private renderedPartId: MotorPartId | null = null;
  private metricLabelEls: HTMLElement[] = [];
  private metricValueEls: HTMLElement[] = [];
  private onClose: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.container.classList.add('hidden');
  }

  setOnClose(cb: () => void): void {
    this.onClose = cb;
  }

  setSelectedPart(partId: MotorPartId | null, telemetry: MotorTelemetryState): void {
    this.selectedPartId = partId;
    if (!partId) {
      this.renderedPartId = null;
      this.metricLabelEls = [];
      this.metricValueEls = [];
      this.container.classList.add('hidden');
      this.container.innerHTML = '';
      return;
    }
    this.container.classList.remove('hidden');
    this.update(telemetry);
  }

  update(telemetry: MotorTelemetryState): void {
    if (!this.selectedPartId) {
      return;
    }
    if (this.renderedPartId !== this.selectedPartId) {
      this.buildDom(this.selectedPartId, telemetry);
      return;
    }
    const metrics = getLiveMetricsForPart(this.selectedPartId, telemetry);
    for (
      let i = 0;
      i < metrics.length && i < this.metricValueEls.length && i < this.metricLabelEls.length;
      i++
    ) {
      const labelEl = this.metricLabelEls[i]!;
      const valueEl = this.metricValueEls[i]!;
      const nextLabelHtml = metrics[i]!.labelHtml;
      const nextVal = metrics[i]!.value;
      if (labelEl.innerHTML !== nextLabelHtml) {
        labelEl.innerHTML = nextLabelHtml;
      }
      if (valueEl.textContent !== nextVal) {
        valueEl.textContent = nextVal;
      }
    }
  }

  private buildDom(partId: MotorPartId, telemetry: MotorTelemetryState): void {
    this.renderedPartId = partId;
    const desc = MOTOR_PARTS_CATALOG[partId];
    const metrics = getLiveMetricsForPart(partId, telemetry);

    const metricsHtml = metrics
      .map(
        (m) =>
          `<div class="part-metric"><span>${m.labelHtml}</span><strong></strong></div>`,
      )
      .join('');

    this.container.innerHTML = `
      <div class="part-card-header">
        <div>
          <div class="part-card-assembly">${desc.assemblyLabel}</div>
          <h4>${desc.czechName}</h4>
        </div>
        <button type="button" class="part-card-close" title="Zavřít kartu">×</button>
      </div>
      <div class="part-card-material"><strong>Materiál:</strong> ${desc.material}</div>
      <p class="part-card-summary">${desc.functionSummary}</p>
      <div class="part-card-metrics">${metricsHtml}</div>
    `;

    this.metricLabelEls = Array.from(
      this.container.querySelectorAll<HTMLElement>('.part-metric span'),
    );
    this.metricValueEls = Array.from(
      this.container.querySelectorAll<HTMLElement>('.part-metric strong'),
    );

    for (let i = 0; i < metrics.length && i < this.metricValueEls.length; i++) {
      this.metricValueEls[i]!.textContent = metrics[i]!.value;
    }

    const closeBtn = this.container.querySelector('.part-card-close');
    if (closeBtn && this.onClose) {
      closeBtn.addEventListener('click', this.onClose, { once: true });
    }
  }
}
