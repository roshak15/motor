import { version as APP_VERSION } from '../../package.json';
import {
  CONNECTION_FACTOR_BY_TYPE,
  MOTOR_PART_IDS,
  type ConnectionType,
  type LoadProfileType,
  type MotorPartId,
  type MotorTelemetryState,
  type RegenDissipationMode,
  type SimulationConfig,
  type SimulationScenarioId,
  type SourceProfile,
  type SupplyMode,
} from '../contracts/MotorState';
import { listPresetIds, loadPreset, type MotorSimulator } from '../physics';
import { MOTOR_PARTS_CATALOG, type MotorSceneController } from '../scene';
import {
  CONNECTION_LABELS_CS,
  formatConnectionSymbol,
  formatCz,
  formatPresetWarningCz,
  LOAD_PROFILE_LABELS_CS,
  NBSP,
  OPERATING_MODE_LABELS_CS,
  SCENARIO_DESCRIPTIONS_CS,
  SUPPLY_MODE_SELECT_LABELS_CS,
} from './formatters';
import { OscilloscopePanel } from './oscilloscopePanel';
import { PartInfoCard } from './partInfoCard';
import { StaticCharacteristicChart } from './staticCharacteristicChart';
import { StroboscopeDetector } from './stroboscopeDetector';
import { TelemetryTable } from './telemetryTable';

export interface DesktopUiOptions {
  readonly root: HTMLElement;
  readonly simulator: MotorSimulator;
  readonly onPresetChange: (presetId: string) => void;
  readonly onScenarioChange: (scenarioId: SimulationScenarioId) => void;
  readonly onRunningChange: (running: boolean) => void;
  readonly onReset: () => void;
}

export interface LiveSelectControl {
  value: string;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface LiveCheckboxControl {
  checked: boolean;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface LiveControlSyncTargets {
  readonly supplySelect: LiveSelectControl;
  readonly connectionSelect: LiveSelectControl;
  readonly phaseSeqCheckbox: LiveCheckboxControl;
  readonly autoZeroDiscCheckbox: LiveCheckboxControl;
}

export interface LiveControlSyncSnapshot {
  readonly config: Pick<
    SimulationConfig,
    'supplyMode' | 'phaseSequence' | 'autoDisconnectAtZeroSpeed'
  >;
  readonly telemetry: Pick<MotorTelemetryState, 'connection'>;
}

/**
 * Keeps live electrical/scenario controls synchronized with the simulator across
 * automatic transitions (YD_START, PLUGGING_REVERSE, DC_INJECTION_STOP).
 * Select updates are deferred while the user actively interacts with a dropdown,
 * then reconciled immediately on blur (so lingering focus after a click never freezes UI).
 */
export class LiveControlSynchronizer {
  private readonly targets: LiveControlSyncTargets;
  private readonly getSnapshot: () => LiveControlSyncSnapshot;
  private readonly getActiveElement: () => unknown;
  private readonly activeSelects = new Set<LiveSelectControl>();
  private readonly settledAfterChange = new Set<LiveSelectControl>();
  private readonly cleanups: Array<() => void> = [];

  constructor(
    targets: LiveControlSyncTargets,
    getSnapshot: () => LiveControlSyncSnapshot,
    getActiveElement: () => unknown = () =>
      typeof document !== 'undefined' ? document.activeElement : null,
  ) {
    this.targets = targets;
    this.getSnapshot = getSnapshot;
    this.getActiveElement = getActiveElement;

    for (const select of [targets.supplySelect, targets.connectionSelect]) {
      this.addListener(select, 'focus', () => {
        this.settledAfterChange.delete(select);
        this.activeSelects.add(select);
      });
      this.addListener(select, 'pointerdown', () => {
        this.settledAfterChange.delete(select);
        this.activeSelects.add(select);
      });
      this.addListener(select, 'keydown', () => {
        this.settledAfterChange.delete(select);
        this.activeSelects.add(select);
      });
      this.addListener(select, 'change', () => {
        this.activeSelects.delete(select);
        this.settledAfterChange.add(select);
      });
      this.addListener(select, 'blur', () => {
        this.activeSelects.delete(select);
        this.settledAfterChange.delete(select);
        this.sync(false, select);
      });
    }

    for (const checkbox of [targets.phaseSeqCheckbox, targets.autoZeroDiscCheckbox]) {
      this.addListener(checkbox, 'blur', () => {
        this.sync();
      });
    }
  }

  private addListener(
    target: LiveSelectControl | LiveCheckboxControl,
    type: string,
    listener: () => void,
  ): void {
    target.addEventListener(type, listener);
    this.cleanups.push(() => {
      target.removeEventListener?.(type, listener);
    });
  }

  dispose(): void {
    while (this.cleanups.length > 0) {
      const cleanup = this.cleanups.pop()!;
      cleanup();
    }
    this.activeSelects.clear();
    this.settledAfterChange.clear();
  }

  private isSelectBusy(select: LiveSelectControl, forceSelects: boolean, releasedSelect?: LiveSelectControl): boolean {
    if (forceSelects || select === releasedSelect) {
      return false;
    }
    if (this.activeSelects.has(select)) {
      return true;
    }
    if (this.settledAfterChange.has(select)) {
      return false;
    }
    return this.getActiveElement() === select;
  }

  sync(forceSelects = false, releasedSelect?: LiveSelectControl): void {
    const { config, telemetry } = this.getSnapshot();
    const { supplySelect, connectionSelect, phaseSeqCheckbox, autoZeroDiscCheckbox } = this.targets;

    if (
      !this.isSelectBusy(supplySelect, forceSelects, releasedSelect) &&
      supplySelect.value !== config.supplyMode
    ) {
      supplySelect.value = config.supplyMode;
    }

    if (
      !this.isSelectBusy(connectionSelect, forceSelects, releasedSelect) &&
      connectionSelect.value !== telemetry.connection
    ) {
      connectionSelect.value = telemetry.connection;
    }

    const shouldReverse = config.phaseSequence === -1;
    if (phaseSeqCheckbox.checked !== shouldReverse) {
      phaseSeqCheckbox.checked = shouldReverse;
    }

    if (autoZeroDiscCheckbox.checked !== config.autoDisconnectAtZeroSpeed) {
      autoZeroDiscCheckbox.checked = config.autoDisconnectAtZeroSpeed;
    }
  }
}

export class DesktopUiController {
  readonly viewportEl: HTMLElement;
  private simulator: MotorSimulator;
  private sceneController: MotorSceneController | null = null;
  private isRunning = true;
  private isExploded = false;

  private readonly staticChart: StaticCharacteristicChart;
  private readonly oscilloscope: OscilloscopePanel;
  private readonly telemetryTable: TelemetryTable;
  private readonly partInfoCard: PartInfoCard;
  private readonly stroboscopeDetector = new StroboscopeDetector();

  // Cached interactive elements
  private readonly modePillEl: HTMLElement;
  private readonly runPauseBtn: HTMLButtonElement;
  private readonly explodeBtn: HTMLButtonElement;
  private readonly explodeSlider: HTMLInputElement;
  private readonly explodeLabelEl: HTMLElement;
  private readonly slowMoSlider: HTMLInputElement;
  private readonly slowMoLabelEl: HTMLElement;
  private readonly strobeBannerEl: HTMLElement;
  private readonly warningBannerEl: HTMLElement;
  private readonly scenarioDescTitleEl: HTMLElement;
  private readonly scenarioDescTextEl: HTMLElement;
  private readonly vrStatusEl: HTMLElement;
  private readonly vrButton: HTMLButtonElement;

  private readonly presetSelect: HTMLSelectElement;
  private readonly scenarioSelect: HTMLSelectElement;
  private readonly supplySelect: HTMLSelectElement;
  private readonly sourceSelect: HTMLSelectElement;
  private readonly connectionSelect: HTMLSelectElement;
  private readonly switchYdBtn: HTMLButtonElement;
  private readonly phaseSeqCheckbox: HTMLInputElement;
  private readonly autoZeroDiscCheckbox: HTMLInputElement;
  private readonly freqSlider: HTMLInputElement;
  private readonly freqLabelEl: HTMLElement;
  private readonly freqHintEl: HTMLElement;
  private readonly dcSlider: HTMLInputElement;
  private readonly dcLabelEl: HTMLElement;
  private readonly regenSelect: HTMLSelectElement;
  private readonly loadProfileSelect: HTMLSelectElement;
  private readonly loadTorqueSlider: HTMLInputElement;
  private readonly loadTorqueLabelEl: HTMLElement;
  private readonly inertiaSlider: HTMLInputElement;
  private readonly inertiaLabelEl: HTMLElement;
  private readonly brakeCheckbox: HTMLInputElement;
  private readonly partSelect: HTMLSelectElement;
  private readonly liveControlSync: LiveControlSynchronizer;
  private readonly domCleanups: Array<() => void> = [];
  private disposed = false;

  constructor(options: DesktopUiOptions) {
    this.simulator = options.simulator;
    const presetIds = listPresetIds();

    options.root.innerHTML = `
      <div class="app-shell">
        <header class="app-header">
          <div class="brand-block">
            <div class="brand-title-row">
              <h1>Trojfázový asynchronní motor s kotvou nakrátko</h1>
              <span class="version-badge" id="app-version-badge">v${APP_VERSION}</span>
            </div>
            <span class="subtitle">Výuková simulace ČSN EN IEC 60034 · Siemens SIMOTICS GP 4&nbsp;kW (SPŠE)</span>
          </div>
          <div class="header-actions">
            <span class="mode-pill" id="mode-pill">–</span>
            <button type="button" class="btn btn-primary" id="btn-run-pause">Pozastavit</button>
            <button type="button" class="btn" id="btn-reset">Reset</button>
            <button type="button" class="btn btn-accent" id="btn-explode-toggle">Rozložit motor</button>
            <button type="button" class="btn btn-vr" id="btn-vr-info">Vstoupit do VR (Quest 3)</button>
          </div>
        </header>

        <div id="warning-banner" class="warning-banner hidden"></div>

        <main class="main-grid">
          <section class="viewport-column">
            <div class="viewport-card">
              <div id="three-viewport" class="three-viewport"></div>
              <div id="strobe-banner" class="strobe-banner hidden"></div>
              <div id="part-info-card" class="part-info-card hidden"></div>
              <div class="viewport-toolbar">
                <label class="toolbar-item">
                  <span>Rozložit: <strong id="explode-val">0&nbsp;%</strong></span>
                  <input id="slider-explode" type="range" min="0" max="100" step="1" value="0" />
                </label>
                <label class="toolbar-item">
                  <span>Zpomalení času: <strong id="slowmo-val">1,00×</strong></span>
                  <input id="slider-slowmo" type="range" min="0.02" max="1" step="0.01" value="1" />
                </label>
                <div class="toolbar-pills">
                  <button type="button" class="btn-mini" data-slow="0.05">0,05×</button>
                  <button type="button" class="btn-mini" data-slow="0.2">0,20×</button>
                  <button type="button" class="btn-mini" data-slow="1">1,00×</button>
                </div>
                <label class="toolbar-check"><input id="chk-field" type="checkbox" checked /> <span>Pole <i>B</i><sub>s</sub></span></label>
                <label class="toolbar-check"><input id="chk-flow" type="checkbox" checked /> <span>Tok výkonu</span></label>
                <button type="button" class="btn-mini" id="btn-cam-terminal">Svorkovnice Y/Δ</button>
                <button type="button" class="btn-mini" id="btn-cam-reset">Reset kamery</button>
              </div>
              <div id="vr-status-note" class="vr-status-note hidden"></div>
            </div>

            <div class="charts-row">
              <div class="chart-card">
                <div class="chart-header">
                  <h3>Statická charakteristika <i>M</i><sub>e</sub>(<i>n</i>), <i>I</i><sub>1</sub>(<i>n</i>), <i>M</i><sub>zát</sub>(<i>n</i>)</h3>
                  <span class="chart-legend">
                    <span class="legend-item"><i class="dot dot-cyan"></i><span><i>M</i><sub>e</sub></span></span>
                    <span class="legend-item"><i class="dot dot-emerald"></i><span><i>M</i><sub>zát</sub></span></span>
                    <span class="legend-item"><i class="dot dot-amber"></i><span><i>I</i><sub>1</sub></span></span>
                  </span>
                </div>
                <canvas id="canvas-static-chart"></canvas>
              </div>
              <div class="chart-card">
                <div class="chart-header">
                  <h3>Osciloskop (10&nbsp;s)</h3>
                  <span class="chart-legend"><span><i>n</i>(<i>t</i>), <i>M</i><sub>e</sub>(<i>t</i>), <i>I</i><sub>1</sub>(<i>t</i>), <i>P</i><sub>1</sub>(<i>t</i>)</span></span>
                </div>
                <canvas id="canvas-oscilloscope"></canvas>
              </div>
            </div>
          </section>

          <aside class="sidebar-column">
            <section class="panel-card">
              <h3>Výukový scénář a motor</h3>
              <div class="form-grid">
                <label>Typ motoru
                  <select id="sel-preset"></select>
                </label>
                <label>Scénář
                  <select id="sel-scenario"></select>
                </label>
              </div>
              <div class="didactic-box">
                <strong id="scenario-title"></strong>
                <p id="scenario-summary"></p>
              </div>
            </section>

            <section class="panel-card">
              <h3>Elektrické řízení a svorkovnice</h3>
              <div class="form-grid">
                <label>Režim svorek
                  <select id="sel-supply">
                    <option value="AC">${SUPPLY_MODE_SELECT_LABELS_CS.AC}</option>
                    <option value="DC_INJECTION">${SUPPLY_MODE_SELECT_LABELS_CS.DC_INJECTION}</option>
                    <option value="OPEN">${SUPPLY_MODE_SELECT_LABELS_CS.OPEN}</option>
                  </select>
                </label>
                <label>Zdroj AC
                  <select id="sel-source">
                    <option value="GRID_DIRECT">Síť 400&nbsp;V / 50&nbsp;Hz</option>
                    <option value="VFD_SCALAR_UF">Měnič U/f (kompenzace U₀ = 12&nbsp;V)</option>
                  </select>
                </label>
                <label>Zapojení vinutí
                  <select id="sel-conn">
                    <option value="D">${CONNECTION_LABELS_CS.D}</option>
                    <option value="Y">${CONNECTION_LABELS_CS.Y}</option>
                  </select>
                </label>
                <div class="inline-action">
                  <button type="button" class="btn btn-yd" id="btn-switch-yd">Přepnout Y → Δ</button>
                </div>
                <div class="control-field">
                  <label class="control-label-line" for="slider-freq">
                    <span>Frekvence statoru <i>f</i><sub>1</sub>:</span>
                    <strong id="freq-val">50,0&nbsp;Hz</strong>
                  </label>
                  <input id="slider-freq" type="range" min="0" max="80" step="0.5" value="50" />
                  <div id="freq-lock-hint" class="field-hint">
                    <span>Pevná síť 50&nbsp;Hz.</span>
                    <button type="button" class="btn-link" id="btn-switch-vfd">Přepnout na Měnič U/f</button>
                  </div>
                </div>
                <label>
                  <span class="control-label-line">
                    <span>Stejnosměrný brzdný proud <i>I</i><sub>DC</sub>:</span>
                    <strong id="dc-val">12,0&nbsp;A</strong>
                  </span>
                  <input id="slider-dc" type="range" min="0" max="25" step="0.5" value="12" />
                </label>
                <label>Odvod energie při rekuperaci
                  <select id="sel-regen">
                    <option value="AFE_REGEN">Rekuperace do sítě (AFE)</option>
                    <option value="BRAKE_RESISTOR">Brzdný rezistor</option>
                  </select>
                </label>
                <div class="check-stack">
                  <label><input id="chk-reverse" type="checkbox" /> <span>Reverzace sledu fází (−1)</span></label>
                  <label><input id="chk-auto-zero" type="checkbox" /> <span>Odpojit při průchodu nulou</span></label>
                </div>
              </div>
            </section>

            <section class="panel-card">
              <h3>Mechanická zátěž, brzda a díly</h3>
              <div class="form-grid">
                <label>Typ zátěže
                  <select id="sel-load">
                    ${(Object.keys(LOAD_PROFILE_LABELS_CS) as LoadProfileType[])
                      .map((p) => `<option value="${p}">${LOAD_PROFILE_LABELS_CS[p]}</option>`)
                      .join('')}
                  </select>
                </label>
                <label>
                  <span class="control-label-line">
                    <span>Moment zátěže <i>M</i><sub>zát</sub>:</span>
                    <strong id="load-val">26,2&nbsp;Nm</strong>
                  </span>
                  <input id="slider-load" type="range" min="0" max="60" step="0.5" value="26.2" />
                </label>
                <label>
                  <span class="control-label-line">
                    <span>Moment setrvačnosti zátěže <i>J</i><sub>zát</sub>:</span>
                    <strong id="inertia-val">0,089&nbsp;kg·m²</strong>
                  </span>
                  <input id="slider-inertia" type="range" min="0.005" max="0.5" step="0.005" value="0.089" />
                </label>
                <div class="check-stack">
                  <label><input id="chk-brake" type="checkbox" /> <span>Přídržná brzda (200&nbsp;ms / 100&nbsp;Nm)</span></label>
                </div>
                <label class="full-span">Inspekce konstrukčního dílu (nebo klikněte ve 3D)
                  <select id="sel-part">
                    <option value="">– Vyberte díl –</option>
                    ${MOTOR_PART_IDS.map((id) => `<option value="${id}">${MOTOR_PARTS_CATALOG[id].czechName}</option>`).join('')}
                  </select>
                </label>
              </div>
            </section>

            <section class="panel-card">
              <h3>Měřicí přístroje a bilance veličin</h3>
              <div id="telemetry-table-root"></div>
            </section>
          </aside>
        </main>

        <footer class="app-footer">
          <div class="footer-line">
            Verze ${APP_VERSION} · © 2026 Filip Hanel · Kód: <a href="./LICENSE.txt" target="_blank" rel="noopener noreferrer">MIT</a> · Metodika: <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.cs" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> · <a href="./THIRD-PARTY-NOTICES.txt" target="_blank" rel="noopener noreferrer">Licence třetích stran</a>
          </div>
          <div class="footer-line">
            Nezávislý výukový simulátor bez spojení se Siemens AG (referenční data). Deterministický model za běhu bez AI.
          </div>
        </footer>
      </div>
    `;

    this.viewportEl = options.root.querySelector('#three-viewport') as HTMLElement;
    this.modePillEl = options.root.querySelector('#mode-pill') as HTMLElement;
    this.runPauseBtn = options.root.querySelector('#btn-run-pause') as HTMLButtonElement;
    this.explodeBtn = options.root.querySelector('#btn-explode-toggle') as HTMLButtonElement;
    this.explodeSlider = options.root.querySelector('#slider-explode') as HTMLInputElement;
    this.explodeLabelEl = options.root.querySelector('#explode-val') as HTMLElement;
    this.slowMoSlider = options.root.querySelector('#slider-slowmo') as HTMLInputElement;
    this.slowMoLabelEl = options.root.querySelector('#slowmo-val') as HTMLElement;
    this.strobeBannerEl = options.root.querySelector('#strobe-banner') as HTMLElement;
    this.warningBannerEl = options.root.querySelector('#warning-banner') as HTMLElement;
    this.scenarioDescTitleEl = options.root.querySelector('#scenario-title') as HTMLElement;
    this.scenarioDescTextEl = options.root.querySelector('#scenario-summary') as HTMLElement;
    this.vrStatusEl = options.root.querySelector('#vr-status-note') as HTMLElement;
    this.vrButton = options.root.querySelector('#btn-vr-info') as HTMLButtonElement;

    this.presetSelect = options.root.querySelector('#sel-preset') as HTMLSelectElement;
    this.scenarioSelect = options.root.querySelector('#sel-scenario') as HTMLSelectElement;

    for (const id of presetIds) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = loadPreset(id).preset.name;
      this.presetSelect.appendChild(opt);
    }

    for (const id of Object.keys(SCENARIO_DESCRIPTIONS_CS) as SimulationScenarioId[]) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = SCENARIO_DESCRIPTIONS_CS[id].title;
      this.scenarioSelect.appendChild(opt);
    }
    this.supplySelect = options.root.querySelector('#sel-supply') as HTMLSelectElement;
    this.sourceSelect = options.root.querySelector('#sel-source') as HTMLSelectElement;
    this.connectionSelect = options.root.querySelector('#sel-conn') as HTMLSelectElement;
    this.switchYdBtn = options.root.querySelector('#btn-switch-yd') as HTMLButtonElement;
    this.phaseSeqCheckbox = options.root.querySelector('#chk-reverse') as HTMLInputElement;
    this.autoZeroDiscCheckbox = options.root.querySelector('#chk-auto-zero') as HTMLInputElement;
    this.freqSlider = options.root.querySelector('#slider-freq') as HTMLInputElement;
    this.freqLabelEl = options.root.querySelector('#freq-val') as HTMLElement;
    this.freqHintEl = options.root.querySelector('#freq-lock-hint') as HTMLElement;
    this.dcSlider = options.root.querySelector('#slider-dc') as HTMLInputElement;
    this.dcLabelEl = options.root.querySelector('#dc-val') as HTMLElement;
    this.regenSelect = options.root.querySelector('#sel-regen') as HTMLSelectElement;
    this.loadProfileSelect = options.root.querySelector('#sel-load') as HTMLSelectElement;
    this.loadTorqueSlider = options.root.querySelector('#slider-load') as HTMLInputElement;
    this.loadTorqueLabelEl = options.root.querySelector('#load-val') as HTMLElement;
    this.inertiaSlider = options.root.querySelector('#slider-inertia') as HTMLInputElement;
    this.inertiaLabelEl = options.root.querySelector('#inertia-val') as HTMLElement;
    this.brakeCheckbox = options.root.querySelector('#chk-brake') as HTMLInputElement;
    this.partSelect = options.root.querySelector('#sel-part') as HTMLSelectElement;

    this.staticChart = new StaticCharacteristicChart(
      options.root.querySelector('#canvas-static-chart') as HTMLCanvasElement,
    );
    this.oscilloscope = new OscilloscopePanel(
      options.root.querySelector('#canvas-oscilloscope') as HTMLCanvasElement,
    );
    this.telemetryTable = new TelemetryTable(
      options.root.querySelector('#telemetry-table-root') as HTMLElement,
    );
    this.partInfoCard = new PartInfoCard(
      options.root.querySelector('#part-info-card') as HTMLElement,
    );
    this.partInfoCard.setOnClose(() => {
      this.sceneController?.setSelectedPart(null);
      this.partSelect.value = '';
      this.partInfoCard.setSelectedPart(null, this.simulator.getTelemetry());
    });

    this.liveControlSync = new LiveControlSynchronizer(
      {
        supplySelect: this.supplySelect,
        connectionSelect: this.connectionSelect,
        phaseSeqCheckbox: this.phaseSeqCheckbox,
        autoZeroDiscCheckbox: this.autoZeroDiscCheckbox,
      },
      () => ({
        config: this.simulator.getConfig(),
        telemetry: this.simulator.getTelemetry(),
      }),
    );

    this.bindEvents(options);
    this.syncControlsFromSimulator();
  }

  attachSceneController(scene: MotorSceneController): void {
    this.sceneController = scene;
    scene.setOnPartSelected((partId) => {
      this.partSelect.value = partId ?? '';
      this.partInfoCard.setSelectedPart(partId, this.simulator.getTelemetry());
    });
  }

  setSimulator(simulator: MotorSimulator): void {
    this.simulator = simulator;
    this.syncControlsFromSimulator();
  }

  getVrButton(): HTMLButtonElement {
    return this.vrButton;
  }

  setVrStatus(text: string | null): void {
    if (text === null || text.length === 0) {
      this.vrStatusEl.classList.add('hidden');
      this.vrStatusEl.textContent = '';
    } else {
      this.vrStatusEl.classList.remove('hidden');
      this.vrStatusEl.textContent = text;
    }
  }

  setExplodeDisplay(pct: number): void {
    const clamped = Math.max(0, Math.min(100, pct));
    this.isExploded = clamped > 50;
    this.explodeSlider.value = String(clamped);
    this.explodeLabelEl.textContent = `${Math.round(clamped)}${NBSP}%`;
    this.explodeBtn.textContent = this.isExploded ? 'Složit motor' : 'Rozložit motor';
  }

  setPresetWarnings(warnings: readonly string[]): void {
    if (warnings.length === 0) {
      this.warningBannerEl.classList.add('hidden');
      this.warningBannerEl.textContent = '';
    } else {
      this.warningBannerEl.classList.remove('hidden');
      this.warningBannerEl.textContent = warnings.map(formatPresetWarningCz).join(' ');
    }
  }

  syncControlsFromSimulator(): void {
    const c = this.simulator.getConfig();
    this.presetSelect.value = c.presetId;
    this.scenarioSelect.value = c.scenarioId;
    this.supplySelect.value = c.supplyMode;
    this.sourceSelect.value = c.sourceProfile;
    this.connectionSelect.value = c.k_conn === 3 ? 'Y' : 'D';
    this.phaseSeqCheckbox.checked = c.phaseSequence === -1;
    this.autoZeroDiscCheckbox.checked = c.autoDisconnectAtZeroSpeed;
    const isVfd = c.sourceProfile === 'VFD_SCALAR_UF';
    const ratedFreqHz = this.simulator.getPreset().nameplate.ratedFrequencyHz;
    if (!isVfd && c.frequencyHz !== ratedFreqHz) {
      this.simulator.setConfig({ frequencyHz: ratedFreqHz });
    }
    const displayFreq = isVfd ? c.vfdTargetFrequencyHz : ratedFreqHz;
    this.freqSlider.disabled = !isVfd;
    this.freqSlider.value = String(displayFreq);
    this.freqLabelEl.textContent = `${formatCz(displayFreq, 1)}${NBSP}Hz`;
    this.freqHintEl.classList.toggle('hidden', isVfd);
    this.dcSlider.value = String(c.dcInjectionCurrentA);
    this.dcLabelEl.textContent = `${formatCz(c.dcInjectionCurrentA, 1)}${NBSP}A`;
    this.regenSelect.value = c.regenDissipationMode;
    this.loadProfileSelect.value = c.loadProfile;

    if (c.loadProfile === 'ACTIVE_HOIST') {
      this.loadTorqueSlider.min = '-40';
      this.loadTorqueSlider.max = '50';
    } else {
      this.loadTorqueSlider.min = '0';
      this.loadTorqueSlider.max = '60';
    }
    this.loadTorqueSlider.value = String(c.loadTorqueSetpointNm);
    this.loadTorqueLabelEl.textContent = `${formatCz(c.loadTorqueSetpointNm, 1)}${NBSP}Nm`;

    this.inertiaSlider.value = String(c.loadInertiaKgM2);
    this.inertiaLabelEl.textContent = `${formatCz(c.loadInertiaKgM2, 3)}${NBSP}kg·m²`;
    this.brakeCheckbox.checked = c.holdingBrakeEnabled;
    this.slowMoSlider.value = String(c.timeScale);
    this.slowMoLabelEl.textContent = `${formatCz(c.timeScale, 2)}×`;

    this.switchYdBtn.disabled = !(c.k_conn === 3 && c.supplyMode === 'AC');

    const desc = SCENARIO_DESCRIPTIONS_CS[c.scenarioId];
    this.scenarioDescTitleEl.textContent = desc.title;
    this.scenarioDescTextEl.innerHTML = desc.summary;
    this.liveControlSync.sync(true);
  }

  syncLiveControlsFromSimulator(): void {
    this.liveControlSync.sync();
  }

  pushOscilloscopeSample(telemetry: MotorTelemetryState): void {
    this.oscilloscope.pushSample(telemetry);
  }

  resetOscilloscope(): void {
    this.oscilloscope.clear();
  }

  renderChartsAndHud(telemetry: MotorTelemetryState, realDtS: number, refreshDom: boolean): void {
    if (!refreshDom) {
      return;
    }

    const config = this.simulator.getConfig();
    this.staticChart.render(this.simulator.getPreset(), config, telemetry);
    this.oscilloscope.render(telemetry);
    this.telemetryTable.update(telemetry);
    this.partInfoCard.update(telemetry);
    this.syncLiveControlsFromSimulator();
    this.modePillEl.textContent = `${OPERATING_MODE_LABELS_CS[telemetry.operatingMode]} (${formatConnectionSymbol(telemetry.connection)})`;
    this.switchYdBtn.disabled = !(telemetry.k_conn === 3 && telemetry.supplyMode === 'AC');

    if (config.sourceProfile === 'VFD_SCALAR_UF' && config.supplyMode === 'AC') {
      this.freqLabelEl.textContent = `${formatCz(telemetry.statorFrequencyHz, 1)} / ${formatCz(config.vfdTargetFrequencyHz, 1)}${NBSP}Hz`;
    }

    const strobe = this.stroboscopeDetector.update(realDtS, telemetry, config.timeScale);
    if (strobe.isAliasing) {
      this.strobeBannerEl.classList.remove('hidden');
      this.strobeBannerEl.textContent = strobe.message;
    } else {
      this.strobeBannerEl.classList.add('hidden');
    }
  }

  private listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement | null,
    type: K,
    listener: (event: HTMLElementEventMap[K]) => void,
  ): void {
    if (!target) {
      return;
    }
    target.addEventListener(type, listener);
    this.domCleanups.push(() => {
      target.removeEventListener(type, listener);
    });
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    while (this.domCleanups.length > 0) {
      const cleanup = this.domCleanups.pop()!;
      cleanup();
    }
    this.liveControlSync.dispose();
    this.oscilloscope.dispose();
    this.staticChart.dispose();
    this.sceneController?.setOnPartSelected(null);
    this.sceneController = null;
  }

  private bindEvents(options: DesktopUiOptions): void {
    this.listen(this.runPauseBtn, 'click', () => {
      this.isRunning = !this.isRunning;
      this.runPauseBtn.textContent = this.isRunning ? 'Pozastavit' : 'Spustit';
      options.onRunningChange(this.isRunning);
    });

    this.listen(options.root.querySelector<HTMLElement>('#btn-reset'), 'click', () => {
      this.oscilloscope.clear();
      options.onReset();
      this.syncControlsFromSimulator();
    });

    const applyExplode = (pct: number): void => {
      const clamped = Math.max(0, Math.min(100, pct));
      this.isExploded = clamped > 50;
      this.explodeSlider.value = String(clamped);
      this.explodeLabelEl.textContent = `${Math.round(clamped)}${NBSP}%`;
      this.explodeBtn.textContent = this.isExploded ? 'Složit motor' : 'Rozložit motor';
      this.sceneController?.setExplodeTarget(clamped / 100);
    };

    this.listen(this.explodeBtn, 'click', () => {
      applyExplode(this.isExploded ? 0 : 100);
    });

    this.listen(this.explodeSlider, 'input', () => {
      applyExplode(Number(this.explodeSlider.value));
    });

    const applySlowMo = (val: number): void => {
      this.simulator.setConfig({ timeScale: val });
      this.slowMoSlider.value = String(val);
      this.slowMoLabelEl.textContent = `${formatCz(val, 2)}×`;
    };

    this.listen(this.slowMoSlider, 'input', () => {
      applySlowMo(Number(this.slowMoSlider.value));
    });

    options.root.querySelectorAll<HTMLButtonElement>('[data-slow]').forEach((btn) => {
      this.listen(btn, 'click', () => {
        const val = Number(btn.dataset['slow'] ?? '1');
        applySlowMo(val);
      });
    });

    this.listen(options.root.querySelector<HTMLInputElement>('#chk-field'), 'change', (e) => {
      this.sceneController?.setShowMagneticField((e.target as HTMLInputElement).checked);
    });

    this.listen(options.root.querySelector<HTMLInputElement>('#chk-flow'), 'change', (e) => {
      this.sceneController?.setShowPowerFlow((e.target as HTMLInputElement).checked);
    });

    this.listen(options.root.querySelector<HTMLElement>('#btn-cam-terminal'), 'click', () => {
      this.sceneController?.focusTerminalBox();
    });

    this.listen(options.root.querySelector<HTMLElement>('#btn-cam-reset'), 'click', () => {
      this.sceneController?.resetCamera();
    });

    this.listen(this.presetSelect, 'change', () => {
      const { warnings } = loadPreset(this.presetSelect.value);
      this.setPresetWarnings(warnings);
      this.oscilloscope.clear();
      options.onPresetChange(this.presetSelect.value);
      this.syncControlsFromSimulator();
    });

    this.listen(this.scenarioSelect, 'change', () => {
      this.oscilloscope.clear();
      options.onScenarioChange(this.scenarioSelect.value as SimulationScenarioId);
      this.syncControlsFromSimulator();
    });

    this.listen(this.supplySelect, 'change', () => {
      this.simulator.setConfig({ supplyMode: this.supplySelect.value as SupplyMode });
      this.syncControlsFromSimulator();
    });

    this.listen(this.sourceSelect, 'change', () => {
      const profile = this.sourceSelect.value as SourceProfile;
      const curr = this.simulator.getConfig();
      if (profile === 'GRID_DIRECT') {
        this.simulator.setConfig({
          sourceProfile: profile,
          frequencyHz: this.simulator.getPreset().nameplate.ratedFrequencyHz,
        });
      } else {
        this.simulator.setConfig({
          sourceProfile: profile,
          vfdTargetFrequencyHz: curr.frequencyHz,
        });
      }
      this.syncControlsFromSimulator();
    });

    this.listen(options.root.querySelector<HTMLButtonElement>('#btn-switch-vfd'), 'click', () => {
      const curr = this.simulator.getConfig();
      this.simulator.setConfig({
        sourceProfile: 'VFD_SCALAR_UF',
        vfdTargetFrequencyHz: curr.frequencyHz,
      });
      this.syncControlsFromSimulator();
      this.freqSlider.focus();
    });

    this.listen(this.connectionSelect, 'change', () => {
      const conn = this.connectionSelect.value as ConnectionType;
      this.simulator.setConfig({ k_conn: CONNECTION_FACTOR_BY_TYPE[conn] });
      this.syncControlsFromSimulator();
    });

    this.listen(this.switchYdBtn, 'click', () => {
      this.simulator.requestYdSwitch();
      this.syncControlsFromSimulator();
    });

    this.listen(this.phaseSeqCheckbox, 'change', () => {
      this.simulator.setConfig({ phaseSequence: this.phaseSeqCheckbox.checked ? -1 : 1 });
    });

    this.listen(this.autoZeroDiscCheckbox, 'change', () => {
      this.simulator.setConfig({ autoDisconnectAtZeroSpeed: this.autoZeroDiscCheckbox.checked });
    });

    this.listen(this.freqSlider, 'input', () => {
      const curr = this.simulator.getConfig();
      if (curr.sourceProfile !== 'VFD_SCALAR_UF') {
        return;
      }
      const f = Number(this.freqSlider.value);
      this.simulator.setConfig({ vfdTargetFrequencyHz: f });
      this.freqLabelEl.textContent = `${formatCz(f, 1)}${NBSP}Hz`;
    });

    this.listen(this.dcSlider, 'input', () => {
      const iDc = Number(this.dcSlider.value);
      this.simulator.setConfig({ dcInjectionCurrentA: iDc });
      this.dcLabelEl.textContent = `${formatCz(iDc, 1)}${NBSP}A`;
    });

    this.listen(this.regenSelect, 'change', () => {
      this.simulator.setConfig({
        regenDissipationMode: this.regenSelect.value as RegenDissipationMode,
      });
    });

    this.listen(this.loadProfileSelect, 'change', () => {
      const profile = this.loadProfileSelect.value as LoadProfileType;
      this.simulator.setConfig({
        loadProfile: profile,
        holdingBrakeEnabled: profile === 'ACTIVE_HOIST',
      });
      this.syncControlsFromSimulator();
    });

    this.listen(this.loadTorqueSlider, 'input', () => {
      const val = Number(this.loadTorqueSlider.value);
      this.simulator.setConfig({ loadTorqueSetpointNm: val });
      this.loadTorqueLabelEl.textContent = `${formatCz(val, 1)}${NBSP}Nm`;
    });

    this.listen(this.inertiaSlider, 'input', () => {
      const j = Number(this.inertiaSlider.value);
      this.simulator.setConfig({ loadInertiaKgM2: j });
      this.inertiaLabelEl.textContent = `${formatCz(j, 3)}${NBSP}kg·m²`;
    });

    this.listen(this.brakeCheckbox, 'change', () => {
      this.simulator.setConfig({ holdingBrakeEnabled: this.brakeCheckbox.checked });
    });

    this.listen(this.partSelect, 'change', () => {
      const val = this.partSelect.value;
      const partId = val ? (val as MotorPartId) : null;
      this.sceneController?.setSelectedPart(partId);
      this.partInfoCard.setSelectedPart(partId, this.simulator.getTelemetry());
    });
  }
}
