import { describe, expect, it } from 'vitest';
import {
  LiveControlSynchronizer,
  type LiveCheckboxControl,
  type LiveSelectControl,
} from '../src/ui/DesktopUiController';
import { OscilloscopePanel, type ResizeObserverFactory } from '../src/ui/oscilloscopePanel';
import { StaticCharacteristicChart } from '../src/ui/staticCharacteristicChart';

function createMockCanvas(): HTMLCanvasElement {
  const ctxStub = {
    clearRect: () => undefined,
    fillRect: () => undefined,
    beginPath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    stroke: () => undefined,
    fillText: () => undefined,
    save: () => undefined,
    restore: () => undefined,
    setLineDash: () => undefined,
    arc: () => undefined,
    fill: () => undefined,
  };
  const canvasStub = {
    width: 640,
    height: 360,
    getContext: (kind: string) => (kind === '2d' ? ctxStub : null),
    getBoundingClientRect: () => ({ width: 640, height: 360 }),
  };
  return canvasStub as unknown as HTMLCanvasElement;
}

class MockControl implements LiveSelectControl, LiveCheckboxControl {
  value = 'AC';
  checked = false;
  private readonly listeners = new Map<string, Set<() => void>>();

  addEventListener(type: string, listener: () => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener();
    }
  }

  listenerCount(): number {
    let total = 0;
    for (const set of this.listeners.values()) {
      total += set.size;
    }
    return total;
  }
}

describe('Batch 2 lifecycle cleanup (F-07 & F-08)', () => {
  it('F-07: binds XR sessionend resize listener, invokes resize on sessionend, and removes listener on dispose', async () => {
    const { bindXrSessionEndResize } = await import('../src/scene/MotorSceneController');

    const listeners = new Set<() => void>();
    const xrTarget = {
      addEventListener: (type: string, listener: () => void) => {
        if (type === 'sessionend') {
          listeners.add(listener);
        }
      },
      removeEventListener: (type: string, listener: () => void) => {
        if (type === 'sessionend') {
          listeners.delete(listener);
        }
      },
    };

    let resizeCalls = 0;
    const unbind = bindXrSessionEndResize(xrTarget, () => {
      resizeCalls += 1;
    });

    expect(listeners.size).toBe(1);
    for (const fn of listeners) {
      fn();
    }
    expect(resizeCalls).toBe(1);

    unbind();
    expect(listeners.size).toBe(0);
    // Repeated unbind is idempotent and firing afterwards does not call resize
    unbind();
    for (const fn of listeners) {
      fn();
    }
    expect(resizeCalls).toBe(1);
  });

  it('F-08: disconnects ResizeObserver in OscilloscopePanel.dispose() and StaticCharacteristicChart.dispose()', () => {
    const observedTargets: Element[] = [];
    let disconnectCount = 0;

    const observerFactory: ResizeObserverFactory = (_cb) => ({
      observe: (target: Element) => {
        observedTargets.push(target);
      },
      disconnect: () => {
        disconnectCount += 1;
      },
    });

    const oscCanvas = createMockCanvas();
    const chartCanvas = createMockCanvas();
    const osc = new OscilloscopePanel(oscCanvas, observerFactory);
    const chart = new StaticCharacteristicChart(chartCanvas, observerFactory);

    expect(observedTargets).toEqual([oscCanvas, chartCanvas]);
    expect(disconnectCount).toBe(0);

    osc.dispose();
    expect(disconnectCount).toBe(1);
    osc.dispose();
    expect(disconnectCount).toBe(1);

    chart.dispose();
    expect(disconnectCount).toBe(2);
    chart.dispose();
    expect(disconnectCount).toBe(2);
  });

  it('F-08: removes all registered DOM listeners on LiveControlSynchronizer.dispose()', () => {
    const supplySelect = new MockControl();
    const connectionSelect = new MockControl();
    const phaseSeqCheckbox = new MockControl();
    const autoZeroDiscCheckbox = new MockControl();

    let snapshotReads = 0;
    const syncer = new LiveControlSynchronizer(
      {
        supplySelect,
        connectionSelect,
        phaseSeqCheckbox,
        autoZeroDiscCheckbox,
      },
      () => {
        snapshotReads += 1;
        return {
          config: {
            supplyMode: 'OPEN',
            phaseSequence: -1,
            autoDisconnectAtZeroSpeed: true,
          },
          telemetry: {
            connection: 'Y',
          },
        };
      },
      () => null,
    );

    expect(supplySelect.listenerCount()).toBe(5);
    expect(connectionSelect.listenerCount()).toBe(5);
    expect(phaseSeqCheckbox.listenerCount()).toBe(1);
    expect(autoZeroDiscCheckbox.listenerCount()).toBe(1);

    syncer.dispose();
    expect(supplySelect.listenerCount()).toBe(0);
    expect(connectionSelect.listenerCount()).toBe(0);
    expect(phaseSeqCheckbox.listenerCount()).toBe(0);
    expect(autoZeroDiscCheckbox.listenerCount()).toBe(0);

    // Idempotent second dispose & events no longer trigger sync
    syncer.dispose();
    supplySelect.dispatch('blur');
    phaseSeqCheckbox.dispatch('blur');
    expect(snapshotReads).toBe(0);
  });

  it('F-08: bindPageHideCleanup skips disposal on bfcache (persisted: true) and disposes once on persisted: false', async () => {
    const { bindPageHideCleanup } = await import('../src/main');

    const listeners = new Set<(event: { readonly persisted: boolean }) => void>();
    const target = {
      addEventListener: (
        type: string,
        listener: (event: { readonly persisted: boolean }) => void,
      ) => {
        if (type === 'pagehide') {
          listeners.add(listener);
        }
      },
      removeEventListener: (
        type: string,
        listener: (event: { readonly persisted: boolean }) => void,
      ) => {
        if (type === 'pagehide') {
          listeners.delete(listener);
        }
      },
    };

    const callOrder: string[] = [];
    const counts = { xrSession: 0, xrRig: 0, vrConsole: 0, ui: 0, sceneController: 0 };
    const resources = [
      { dispose: () => { counts.xrSession += 1; callOrder.push('xrSession'); } },
      { dispose: () => { counts.xrRig += 1; callOrder.push('xrRig'); } },
      { dispose: () => { counts.vrConsole += 1; callOrder.push('vrConsole'); } },
      { dispose: () => { counts.ui += 1; callOrder.push('ui'); } },
      { dispose: () => { counts.sceneController += 1; callOrder.push('sceneController'); } },
    ];

    const unbind = bindPageHideCleanup(target, resources);
    expect(listeners.size).toBe(1);

    // bfcache store -> MUST NOT dispose
    for (const fn of listeners) {
      fn({ persisted: true });
    }
    expect(counts).toEqual({
      xrSession: 0,
      xrRig: 0,
      vrConsole: 0,
      ui: 0,
      sceneController: 0,
    });

    // Real unload -> disposes all resources once in order
    for (const fn of listeners) {
      fn({ persisted: false });
    }
    expect(counts).toEqual({
      xrSession: 1,
      xrRig: 1,
      vrConsole: 1,
      ui: 1,
      sceneController: 1,
    });
    expect(callOrder).toEqual(['xrSession', 'xrRig', 'vrConsole', 'ui', 'sceneController']);

    // Second pagehide must not double-dispose
    for (const fn of listeners) {
      fn({ persisted: false });
    }
    expect(counts).toEqual({
      xrSession: 1,
      xrRig: 1,
      vrConsole: 1,
      ui: 1,
      sceneController: 1,
    });

    unbind();
    expect(listeners.size).toBe(0);
  });
});
