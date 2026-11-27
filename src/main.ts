import './ui/styles.css';
import type { SimulationScenarioId } from './contracts/MotorState';
import { loadPreset, MotorSimulator } from './physics';
import { MotorSceneController } from './scene';
import { DesktopUiController } from './ui';
import { VrControlConsole, XrRigController, XrSessionManager } from './xr';

export interface PageHideEventLike {
  readonly persisted: boolean;
}

export interface PageHideEventTarget {
  addEventListener(type: 'pagehide', listener: (event: PageHideEventLike) => void): void;
  removeEventListener(type: 'pagehide', listener: (event: PageHideEventLike) => void): void;
}

export interface DisposableResource {
  dispose(): void;
}

/**
 * Registers a `pagehide` cleanup handler that disposes resources only on real page unload
 * (`!event.persisted`), preserving live state when the browser stores the page in bfcache.
 */
export function bindPageHideCleanup(
  target: PageHideEventTarget,
  resources: readonly DisposableResource[],
): () => void {
  let disposed = false;
  let bound = true;

  const handlePageHide = (event: PageHideEventLike): void => {
    if (event.persisted || disposed) {
      return;
    }
    disposed = true;
    for (let i = 0; i < resources.length; i++) {
      resources[i]!.dispose();
    }
  };

  target.addEventListener('pagehide', handlePageHide);
  return () => {
    if (!bound) {
      return;
    }
    bound = false;
    target.removeEventListener('pagehide', handlePageHide);
  };
}

function bootstrapApp(): void {
  const appRoot = document.getElementById('app');
  if (!appRoot) {
    throw new Error('Kořenový element #app nebyl nalezen.');
  }

  const initialLoaded = loadPreset('siemens-1le1003-4kw');
  let simulator = new MotorSimulator(initialLoaded.preset);
  simulator.loadScenario('DOL_START');

  let isRunning = true;
  let accumulatorS = 0;
  let lastTimestampMs = 0;
  let lastHudRefreshMs = 0;

  const ui = new DesktopUiController({
    root: appRoot,
    simulator,
    onPresetChange: (presetId) => {
      const loaded = loadPreset(presetId);
      const prevScenario = simulator.getConfig().scenarioId;
      simulator = new MotorSimulator(loaded.preset);
      simulator.loadScenario(prevScenario);
      ui.setSimulator(simulator);
      accumulatorS = 0;
    },
    onScenarioChange: (scenarioId: SimulationScenarioId) => {
      simulator.loadScenario(scenarioId);
      accumulatorS = 0;
    },
    onRunningChange: (running) => {
      isRunning = running;
    },
    onReset: () => {
      simulator.loadScenario(simulator.getConfig().scenarioId);
      accumulatorS = 0;
    },
  });

  ui.setPresetWarnings(initialLoaded.warnings);

  const sceneController = new MotorSceneController(ui.viewportEl);
  ui.attachSceneController(sceneController);

  const vrConsole = new VrControlConsole({
    getConfig: () => simulator.getConfig(),
    getTelemetry: () => simulator.getTelemetry(),
    setConfig: (patch) => simulator.setConfig(patch),
    requestYdSwitch: () => simulator.requestYdSwitch(),
    getExplode: () => sceneController.getExplodeTarget(),
    setExplode: (value01) => sceneController.setExplodeTarget(value01),
  });
  sceneController.scene.add(vrConsole.root);

  const xrRig = new XrRigController(
    sceneController.renderer,
    sceneController.scene,
    sceneController.motorRoot,
    vrConsole,
    sceneController,
  );

  const xrSession = new XrSessionManager(sceneController.renderer, ui.getVrButton(), {
    onStatus: (text) => ui.setVrStatus(text),
    onSessionStart: () => xrRig.onSessionStart(),
    onSessionEnd: () => {
      xrRig.onSessionEnd();
      ui.syncControlsFromSimulator();
      ui.setExplodeDisplay(sceneController.getExplodeTarget() * 100);
    },
  });
  void xrSession.init();

  // Zero-allocation main animation loop
  const maxSubstepsPerFrame = 200;
  const hudRefreshIntervalMs = 50; // ~20 Hz DOM updates

  sceneController.renderer.setAnimationLoop((timestampMs: number) => {
    // @per-frame-begin
    const realDtS =
      lastTimestampMs === 0
        ? 1 / 60
        : Math.min(0.05, Math.max(0.0001, (timestampMs - lastTimestampMs) / 1000));
    lastTimestampMs = timestampMs;

    if (isRunning) {
      const cfg = simulator.getConfig();
      const simDt = cfg.timeStepS;
      accumulatorS += realDtS * cfg.timeScale;

      let steps = 0;
      while (accumulatorS >= simDt && steps < maxSubstepsPerFrame) {
        simulator.step();
        accumulatorS -= simDt;
        steps += 1;
      }
      if (steps === maxSubstepsPerFrame) {
        accumulatorS = 0;
      }
    }

    const telemetry = simulator.getTelemetry();
    ui.pushOscilloscopeSample(telemetry);

    if (sceneController.renderer.xr.isPresenting) {
      xrRig.update(realDtS);
      vrConsole.update(realDtS);
    } else {
      const shouldRefreshDom = timestampMs - lastHudRefreshMs >= hudRefreshIntervalMs;
      if (shouldRefreshDom) {
        lastHudRefreshMs = timestampMs;
        ui.renderChartsAndHud(telemetry, realDtS, true);
      }
    }

    sceneController.renderFrame(telemetry, realDtS);
    // @per-frame-end
  });

  bindPageHideCleanup(window, [xrSession, xrRig, vrConsole, ui, sceneController]);
}

if (typeof document !== 'undefined') {
  bootstrapApp();
}
