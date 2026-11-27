import { describe, expect, it } from 'vitest';
import {
  MOTOR_PART_IDS,
  type ConnectionType,
  type MotorOperatingMode,
  type MotorTelemetryState,
  type SupplyMode,
} from '../src/contracts/MotorState';
import { loadPreset, MotorSimulator } from '../src/physics';
import { MOTOR_PARTS_CATALOG } from '../src/scene/motorPartsCatalog';
import {
  formatCz,
  OPERATING_MODE_LABELS_CS,
  SCENARIO_DESCRIPTIONS_CS,
} from '../src/ui/formatters';
import { StroboscopeDetector } from '../src/ui/stroboscopeDetector';

const { preset } = loadPreset('siemens-1le1003-4kw');

function makeTelemetry(overrides: Partial<MotorTelemetryState> = {}): MotorTelemetryState {
  const sim = new MotorSimulator(preset);
  sim.loadScenario('DOL_START');
  sim.advance(0.3);
  return {
    ...sim.getTelemetry(),
    ...overrides,
  };
}

describe('Batch 3 SPŠE terminology, enum localization, and typography', () => {
  it('translates all 7 MotorOperatingMode values on stator_frame via OPERATING_MODE_LABELS_CS (no raw enums)', async () => {
    const { getLiveMetricsForPart } = await import('../src/ui/partInfoCard');
    const modes: readonly MotorOperatingMode[] = [
      'STOPPED',
      'COASTING',
      'DC_BRAKING',
      'PLUGGING_BRAKING',
      'REGEN_BRAKING',
      'NO_LOAD_NEAR_SYNC',
      'MOTORING',
    ];

    for (const mode of modes) {
      const rows = getLiveMetricsForPart('stator_frame', makeTelemetry({ operatingMode: mode }));
      const stateRow = rows.find((r) => r.labelHtml.includes('Stav stroje'));
      expect(stateRow).toBeDefined();
      expect(stateRow!.value).toBe(OPERATING_MODE_LABELS_CS[mode]);
      expect(modes.includes(stateRow!.value as MotorOperatingMode)).toBe(false);
    }
  });

  it('formats 3D VR console header for all ConnectionType x SupplyMode combinations in Czech with Δ/Y', async () => {
    const { formatVrConsoleHeader } = await import('../src/xr/vrControlConsole');

    const cases: ReadonlyArray<{
      readonly connection: ConnectionType;
      readonly supplyMode: SupplyMode;
      readonly expected: string;
    }> = [
      { connection: 'D', supplyMode: 'AC', expected: 'Δ · AC' },
      { connection: 'D', supplyMode: 'DC_INJECTION', expected: 'Δ · DC brzdění' },
      { connection: 'D', supplyMode: 'OPEN', expected: 'Δ · Odpojeno' },
      { connection: 'Y', supplyMode: 'AC', expected: 'Y · AC' },
      { connection: 'Y', supplyMode: 'DC_INJECTION', expected: 'Y · DC brzdění' },
      { connection: 'Y', supplyMode: 'OPEN', expected: 'Y · Odpojeno' },
    ];

    for (const c of cases) {
      const header = formatVrConsoleHeader({
        connection: c.connection,
        supplyMode: c.supplyMode,
      });
      expect(header).toBe(c.expected);
      expect(header).not.toContain('OPEN');
      expect(header).not.toContain('DC_INJECTION');
      expect(header.startsWith('D ')).toBe(false);
    }
  });

  it('distinguishes net mechanical power P_2 and shaft load power P_zát on the shaft card (F-05)', async () => {
    const { getLiveMetricsForPart } = await import('../src/ui/partInfoCard');
    const tel = makeTelemetry({
      netMechanicalPowerW: 4000,
      shaftLoadPowerW: 2500,
    });
    const rows = getLiveMetricsForPart('shaft', tel);

    const p2Row = rows.find((r) => r.labelHtml.includes('<i>P</i><sub>2</sub>'));
    const pLoadRow = rows.find((r) => r.labelHtml.includes('<i>P</i><sub>zát</sub>'));

    expect(p2Row).toBeDefined();
    expect(pLoadRow).toBeDefined();
    expect(p2Row!.labelHtml).not.toBe(pLoadRow!.labelHtml);
    expect(p2Row!.value).toBe('4,000\u00A0kW');
    expect(pLoadRow!.value).toBe('2,500\u00A0kW');
  });

  it('passes positive and negative terminology checks across rendered telemetry specs, part cards, catalog, scenarios, and warnings', async () => {
    const { TELEMETRY_ROW_SPECS, getTelemetryRowHeaderHtml } = await import(
      '../src/ui/telemetryTable'
    );
    const { getLiveMetricsForPart } = await import('../src/ui/partInfoCard');
    const { formatPresetWarningCz } = await import('../src/ui/formatters');

    const acTel = makeTelemetry({ supplyMode: 'AC', connection: 'D', k_conn: 1 });
    const dcTel = makeTelemetry({
      supplyMode: 'DC_INJECTION',
      connection: 'Y',
      k_conn: 3,
      operatingMode: 'DC_BRAKING',
    });

    const allRenderedStrings: string[] = [];

    for (const spec of TELEMETRY_ROW_SPECS) {
      allRenderedStrings.push(
        spec.labelHtml,
        getTelemetryRowHeaderHtml(spec, 'AC'),
        getTelemetryRowHeaderHtml(spec, 'DC_INJECTION'),
      );
      if (spec.dcLabelHtml) {
        allRenderedStrings.push(spec.dcLabelHtml);
      }
      if (spec.title) {
        allRenderedStrings.push(spec.title);
      }
    }

    for (const partId of MOTOR_PART_IDS) {
      for (const row of getLiveMetricsForPart(partId, acTel)) {
        allRenderedStrings.push(row.labelHtml, row.value);
      }
      for (const row of getLiveMetricsForPart(partId, dcTel)) {
        allRenderedStrings.push(row.labelHtml, row.value);
      }
      const desc = MOTOR_PARTS_CATALOG[partId];
      allRenderedStrings.push(
        desc.czechName,
        desc.assemblyLabel,
        desc.material,
        desc.functionSummary,
      );
    }

    for (const scenario of Object.values(SCENARIO_DESCRIPTIONS_CS)) {
      allRenderedStrings.push(scenario.title, scenario.summary);
    }

    const forbidden = [
      'IP20',
      've mezeře',
      'P_2_shaft',
      'E_zmařená brzda',
      'Maření rekuperace',
      'k_conn',
      'M_shaft',
      'M_load',
      'U_line',
      'U_winding',
      'I_line',
      'I_winding',
      'P_mech_net',
    ];

    const joined = allRenderedStrings.join('\n');
    for (const bad of forbidden) {
      expect(joined).not.toContain(bad);
    }

    const required = [
      '<i>P</i><sub>2</sub>',
      '<i>P</i><sub>zát</sub>',
      '<i>M</i><sub>2</sub>',
      '<i>M</i><sub>zát</sub>',
      '<i>I</i><sub>1</sub>',
      '<i>E</i><sub>odb</sub>',
      '<i>E</i><sub>rek</sub>',
      '<i>E</i><sub>rez</sub>',
      'v mezeře',
      'Ochranný a směrový kryt ventilátoru',
    ];
    for (const good of required) {
      expect(joined).toContain(good);
    }

    // Explanatory tooltips on P_2, P_zát, M_2
    const p2Spec = TELEMETRY_ROW_SPECS.find((r) => r.key === 'pMechNet');
    const pLoadSpec = TELEMETRY_ROW_SPECS.find((r) => r.key === 'p2Shaft');
    const m2Spec = TELEMETRY_ROW_SPECS.find((r) => r.key === 'mShaft');
    expect(p2Spec?.title).toContain('P₂');
    expect(p2Spec?.title).toContain('J_motor + J_zát');
    expect(pLoadSpec?.title).toContain('P_zát');
    expect(m2Spec?.title).toContain('M₂');

    // Validator warning formatting converts decimal dots and eta_N
    const formattedWarn = formatPresetWarningCz(
      'Nekonzistence štítku: odvozená účinnost je 89.12 %, zatímco štítkové eta_N je 88.60 % (odchylka 0.52 p. b. > 1,50 p. b.).',
    );
    expect(formattedWarn).toContain('89,12\u00A0%');
    expect(formattedWarn).toContain('88,60\u00A0%');
    expect(formattedWarn).toContain('η_N');
    expect(formattedWarn).not.toContain('eta_N');
    expect(formattedWarn).not.toMatch(/\d\.\d/);
  });

  it('enforces Czech typography, typographic minus without -0,0, non-breaking spaces, stroboscope text, and canvas subscripts', async () => {
    const { getLiveMetricsForPart } = await import('../src/ui/partInfoCard');
    const { drawLabelWithSubscripts } = await import('../src/ui/formatters');

    // Typographic minus U+2212 and clean zero rounding
    expect(formatCz(-26.2, 1)).toBe('−26,2');
    expect(formatCz(-0, 1)).toBe('0,0');
    expect(formatCz(-0.04, 1)).toBe('0,0');

    // Non-breaking space \u00A0 before units and %
    const tel = makeTelemetry({
      supplyMode: 'AC',
      omegaMechRadS: (1460 * 2 * Math.PI) / 60,
    });
    const unitValues: string[] = [];
    for (const partId of MOTOR_PART_IDS) {
      for (const row of getLiveMetricsForPart(partId, tel)) {
        unitValues.push(row.value);
      }
    }

    const detector = new StroboscopeDetector();
    const strobe = detector.update(1 / 60, tel, 1);
    expect(strobe.isAliasing).toBe(true);
    expect(strobe.message).toContain('Stroboskopický jev');
    expect(strobe.message).toContain('zpomalení');
    expect(strobe.message).not.toContain('Aliasing');
    expect(strobe.message).not.toContain('Slow-Motion');
    unitValues.push(strobe.message);

    const spaceBeforeUnitRegex = /\d (?:V|A|W|kW|Nm|Hz|min⁻¹|rad\/s|%)\b/;
    const spaceBeforePercentRegex = /\d %/;
    const nbspUnitRegex = /\d\u00A0(?:V|A|W|kW|Nm|Hz|min⁻¹|rad\/s|%)/;

    for (const val of unitValues) {
      expect(spaceBeforeUnitRegex.test(val)).toBe(false);
      expect(spaceBeforePercentRegex.test(val)).toBe(false);
    }
    expect(unitValues.some((v) => nbspUnitRegex.test(v))).toBe(true);

    // Canvas subscript helper renders smaller subscript shifted downward and advances X
    const fillCalls: Array<{ text: string; x: number; y: number; font: string }> = [];
    let currentFont = '';
    const mockCtx = {
      textAlign: 'left',
      get font(): string {
        return currentFont;
      },
      set font(val: string) {
        currentFont = val;
      },
      fillText: (text: string, x: number, y: number) => {
        fillCalls.push({ text, x, y, font: currentFont });
      },
      measureText: (text: string) => ({ width: text.length * 10 }),
    } as unknown as CanvasRenderingContext2D;

    const endX = drawLabelWithSubscripts(mockCtx, 'M_zát = ', 20, 100, 20);
    expect(endX).toBeGreaterThan(20);
    expect(fillCalls.length).toBeGreaterThanOrEqual(3);
    const baseCall = fillCalls.find((c) => c.text === 'M');
    const subCall = fillCalls.find((c) => c.text === 'zát');
    expect(baseCall).toBeDefined();
    expect(subCall).toBeDefined();
    expect(subCall!.y).toBeGreaterThan(baseCall!.y);
    expect(subCall!.font).not.toBe(baseCall!.font);
  });
});
