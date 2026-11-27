import type { MotorPartId, MotorTelemetryState } from '../contracts/MotorState';
import { MOTOR_PARTS_CATALOG } from '../scene/motorPartsCatalog';
import { formatCz, formatNullableCz, radSToRpm, ratioToPercent, wattsToKw } from './formatters';

interface LiveMetricRow {
  readonly label: string;
  readonly value: string;
}

function getLiveMetricsForPart(
  partId: MotorPartId,
  t: MotorTelemetryState,
): readonly LiveMetricRow[] {
  switch (partId) {
    case 'stator_frame':
      return [
        { label: 'Celkové ztráty ΔP_celk', value: `${formatCz(t.totalLossW, 1)} W` },
        { label: 'Reakční moment M_shaft', value: `${formatCz(t.shaftTorqueNm, 2)} Nm` },
        { label: 'Stav stroje', value: t.operatingMode },
      ];
    case 'terminal_box':
      return [
        { label: 'Zapojení svorkovnice', value: `${t.connection} (k_conn = ${t.k_conn})` },
        {
          label: t.supplyMode === 'DC_INJECTION' ? 'U_DC' : 'U_line',
          value: `${formatCz(t.voltageLineRmsV, 1)} V`,
        },
        { label: 'U_winding', value: `${formatCz(t.voltageWindingRmsV, 1)} V` },
        { label: 'I_line', value: `${formatCz(t.currentLineRmsA, 2)} A` },
        { label: 'I_winding', value: `${formatCz(t.currentWindingRmsA, 2)} A` },
        { label: 'cos φ', value: formatNullableCz(t.powerFactor, 3) },
      ];
    case 'stator_core':
      return [
        { label: 'Ztráty v železe ΔP_Fe', value: `${formatCz(t.coreLossW, 1)} W` },
        { label: 'Frekvence f_1', value: `${formatCz(t.statorFrequencyHz, 2)} Hz` },
        {
          label: 'Relativní tok ve mezeře',
          value: `${formatCz(ratioToPercent(t.airGapFluxRatio), 1)} %`,
        },
      ];
    case 'stator_windings':
      return [
        { label: 'Fázový proud I_winding', value: `${formatCz(t.currentWindingRmsA, 2)} A` },
        { label: 'Napětí cívky U_winding', value: `${formatCz(t.voltageWindingRmsV, 1)} V` },
        { label: 'Joulovy ztráty ΔP_Cu1', value: `${formatCz(t.statorCopperLossW, 1)} W` },
        { label: 'Synchronní otáčky n_0', value: `${formatNullableCz(t.syncSpeedRadS, 1, radSToRpm)} min⁻¹` },
      ];
    case 'rotor_assembly':
      return [
        { label: 'Otáčky rotoru n', value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)} min⁻¹` },
        { label: 'Výkon vzduchové mezery P_δ', value: `${formatCz(wattsToKw(t.airGapPowerW), 3)} kW` },
        { label: 'Relativní tok B_s', value: `${formatCz(ratioToPercent(t.airGapFluxRatio), 1)} %` },
      ];
    case 'rotor_cage':
      return [
        { label: 'Skluz s', value: `${formatNullableCz(t.slip, 2, ratioToPercent)} %` },
        { label: 'Rotorová frekvence f_2', value: `${formatCz(t.rotorFrequencyHz, 2)} Hz` },
        { label: 'Ztráty v kleci ΔP_Cu2', value: `${formatCz(t.rotorCopperLossW, 1)} W` },
        { label: 'Elektromagnetický moment M_e', value: `${formatCz(t.electromagneticTorqueNm, 2)} Nm` },
      ];
    case 'shaft':
      return [
        { label: 'Otáčky hřídele n', value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)} min⁻¹` },
        { label: 'Úhlová rychlost ω_m', value: `${formatCz(t.omegaMechRadS, 2)} rad/s` },
        { label: 'Moment na hřídeli M_shaft', value: `${formatCz(t.shaftTorqueNm, 2)} Nm` },
        { label: 'Zátěžný moment M_load', value: `${formatCz(t.loadTorqueNm, 2)} Nm` },
        { label: 'Výkon na hřídeli P_2_shaft', value: `${formatCz(wattsToKw(t.shaftLoadPowerW), 3)} kW` },
      ];
    case 'end_shield_front':
    case 'end_shield_rear':
      return [
        { label: 'Otáčky hřídele n', value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)} min⁻¹` },
        { label: 'Zátěžný moment M_load', value: `${formatCz(t.loadTorqueNm, 2)} Nm` },
        { label: 'Přídržná brzda', value: t.isHoldingBrakeEngaged ? 'Sepnuta' : 'Uvolněna' },
      ];
    case 'bearing_front':
    case 'bearing_rear':
      return [
        { label: 'Otáčky n', value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)} min⁻¹` },
        { label: 'Mechanické ztráty ΔP_mech,ztr', value: `${formatCz(t.mechanicalLossW, 1)} W` },
        { label: 'Ztrátový moment M_mech,ztr', value: `${formatCz(t.mechanicalLossTorqueNm, 3)} Nm` },
      ];
    case 'cooling_fan':
    case 'fan_cover':
      return [
        { label: 'Otáčky ventilátoru n', value: `${formatCz(radSToRpm(t.omegaMechRadS), 1)} min⁻¹` },
        { label: 'Mechanické/vent. ztráty ΔP_mech,ztr', value: `${formatCz(t.mechanicalLossW, 1)} W` },
      ];
  }
}

export class PartInfoCard {
  private readonly container: HTMLElement;
  private selectedPartId: MotorPartId | null = null;
  private renderedPartId: MotorPartId | null = null;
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
    for (let i = 0; i < metrics.length && i < this.metricValueEls.length; i++) {
      const el = this.metricValueEls[i]!;
      const nextVal = metrics[i]!.value;
      if (el.textContent !== nextVal) {
        el.textContent = nextVal;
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
          `<div class="part-metric"><span>${m.label}</span><strong>${m.value}</strong></div>`,
      )
      .join('');

    this.container.innerHTML = `
      <div class="part-card-header">
        <div>
          <div class="part-card-assembly">${desc.assemblyLabel} · <code>${desc.id}</code></div>
          <h4>${desc.czechName}</h4>
        </div>
        <button type="button" class="part-card-close" title="Zavřít kartu">×</button>
      </div>
      <div class="part-card-material"><strong>Materiál:</strong> ${desc.material}</div>
      <p class="part-card-summary">${desc.functionSummary}</p>
      <div class="part-card-metrics">${metricsHtml}</div>
    `;

    this.metricValueEls = Array.from(
      this.container.querySelectorAll<HTMLElement>('.part-metric strong'),
    );

    const closeBtn = this.container.querySelector('.part-card-close');
    if (closeBtn && this.onClose) {
      closeBtn.addEventListener('click', this.onClose, { once: true });
    }
  }
}
