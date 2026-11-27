import { describe, expect, it } from 'vitest';
import { loadPreset, MotorSimulator } from '../src/physics';
import {
  LiveControlSynchronizer,
  type LiveCheckboxControl,
  type LiveSelectControl,
} from '../src/ui/DesktopUiController';

class MockSelectControl implements LiveSelectControl {
  value: string;
  private readonly listeners = new Map<string, Array<() => void>>();

  constructor(initialValue: string) {
    this.value = initialValue;
  }

  addEventListener(type: string, listener: () => void): void {
    const existing = this.listeners.get(type);
    if (existing) {
      existing.push(listener);
    } else {
      this.listeners.set(type, [listener]);
    }
  }

  dispatch(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener();
    }
  }
}

class MockCheckboxControl implements LiveCheckboxControl {
  checked: boolean;
  private readonly listeners = new Map<string, Array<() => void>>();

  constructor(initialChecked: boolean) {
    this.checked = initialChecked;
  }

  addEventListener(type: string, listener: () => void): void {
    const existing = this.listeners.get(type);
    if (existing) {
      existing.push(listener);
    } else {
      this.listeners.set(type, [listener]);
    }
  }

  dispatch(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener();
    }
  }
}

const { preset } = loadPreset('siemens-1le1003-4kw');

function createHarness() {
  const sim = new MotorSimulator(preset);
  const supplySelect = new MockSelectControl('OPEN');
  const connectionSelect = new MockSelectControl('D');
  const phaseSeqCheckbox = new MockCheckboxControl(false);
  const autoZeroDiscCheckbox = new MockCheckboxControl(false);
  let activeElement: unknown = null;

  const syncer = new LiveControlSynchronizer(
    {
      supplySelect,
      connectionSelect,
      phaseSeqCheckbox,
      autoZeroDiscCheckbox,
    },
    () => ({
      config: sim.getConfig(),
      telemetry: sim.getTelemetry(),
    }),
    () => activeElement,
  );

  return {
    sim,
    supplySelect,
    connectionSelect,
    phaseSeqCheckbox,
    autoZeroDiscCheckbox,
    syncer,
    setActiveElement: (el: unknown) => {
      activeElement = el;
    },
  };
}

describe('F-03: LiveControlSynchronizer keeps desktop controls in sync across automatic transitions and focus', () => {
  it('updates connectionSelect and supplySelect during YD_START dead time and Y -> D completion', () => {
    const h = createHarness();
    h.sim.loadScenario('YD_START');
    h.syncer.sync(true);
    expect(h.connectionSelect.value).toBe('Y');
    expect(h.supplySelect.value).toBe('AC');

    // Inside 40 ms dead time (t = 1.51 s)
    h.sim.advance(1.51);
    h.syncer.sync();
    expect(h.supplySelect.value).toBe('OPEN');
    expect(h.connectionSelect.value).toBe('Y');

    // After Y -> D transition completes (t > 1.54 s)
    h.sim.advance(0.05);
    h.syncer.sync();
    expect(h.supplySelect.value).toBe('AC');
    expect(h.connectionSelect.value).toBe('D');
  });

  it('updates phaseSeqCheckbox, autoZeroDiscCheckbox, and supplySelect during PLUGGING_REVERSE', () => {
    const h = createHarness();
    h.sim.loadScenario('PLUGGING_REVERSE');
    h.syncer.sync(true);
    expect(h.phaseSeqCheckbox.checked).toBe(false);
    expect(h.autoZeroDiscCheckbox.checked).toBe(true);
    expect(h.supplySelect.value).toBe('AC');

    // After automatic reversal at t = 2.0 s
    h.sim.advance(2.05);
    h.syncer.sync();
    expect(h.phaseSeqCheckbox.checked).toBe(true);
    expect(h.supplySelect.value).toBe('AC');

    // After crossing zero speed and auto-disconnecting to OPEN
    h.sim.advance(3.0);
    h.syncer.sync();
    expect(h.sim.getTelemetry().supplyMode).toBe('OPEN');
    expect(h.supplySelect.value).toBe('OPEN');
  });

  it('updates supplySelect during DC_INJECTION_STOP from AC -> DC_INJECTION -> OPEN', () => {
    const h = createHarness();
    h.sim.loadScenario('DC_INJECTION_STOP');
    h.syncer.sync(true);
    expect(h.supplySelect.value).toBe('AC');

    h.sim.advance(2.05);
    h.syncer.sync();
    expect(h.supplySelect.value).toBe('DC_INJECTION');

    h.sim.advance(8.0);
    h.syncer.sync();
    expect(h.sim.getTelemetry().supplyMode).toBe('OPEN');
    expect(h.supplySelect.value).toBe('OPEN');
  });

  it('defers <select> overwrite while actively focused/open, reconciles immediately on blur, and syncs checkboxes even when focused', () => {
    const h = createHarness();
    h.sim.loadScenario('DC_INJECTION_STOP');
    h.syncer.sync(true);

    // User opens supplySelect while AC is active
    h.setActiveElement(h.supplySelect);
    h.supplySelect.dispatch('focus');
    h.supplySelect.dispatch('pointerdown');

    h.sim.advance(2.05);
    expect(h.sim.getConfig().supplyMode).toBe('DC_INJECTION');
    h.syncer.sync();
    // Deferred while user interacts with the select
    expect(h.supplySelect.value).toBe('AC');

    // On blur, value reconciles immediately even if simulator doesn't step again
    h.setActiveElement(null);
    h.supplySelect.dispatch('blur');
    expect(h.supplySelect.value).toBe('DC_INJECTION');

    // Test connectionSelect focus deferral & blur reconciliation in YD_START
    h.sim.loadScenario('YD_START');
    h.syncer.sync(true);
    h.setActiveElement(h.connectionSelect);
    h.connectionSelect.dispatch('focus');
    h.sim.advance(1.60);
    expect(h.sim.getTelemetry().connection).toBe('D');
    h.syncer.sync();
    expect(h.connectionSelect.value).toBe('Y');

    h.setActiveElement(null);
    h.connectionSelect.dispatch('blur');
    expect(h.connectionSelect.value).toBe('D');

    // Checkbox syncs immediately on mismatch even while focused
    h.sim.loadScenario('PLUGGING_REVERSE');
    h.syncer.sync(true);
    h.setActiveElement(h.phaseSeqCheckbox);
    h.sim.advance(2.05);
    h.syncer.sync();
    expect(h.phaseSeqCheckbox.checked).toBe(true);
  });

  it('does not freeze <select> updates when focus lingers after a change event, and re-defers on next pointerdown', () => {
    const h = createHarness();
    h.sim.loadScenario('DC_INJECTION_STOP');
    h.syncer.sync(true);

    // User clicks supplySelect, picks an option (change), and leaves focus on the select
    h.setActiveElement(h.supplySelect);
    h.supplySelect.dispatch('focus');
    h.supplySelect.dispatch('pointerdown');
    h.supplySelect.dispatch('change');

    // Simulator transitions automatically to DC_INJECTION while focus still lingers
    h.sim.advance(2.05);
    h.syncer.sync();
    expect(h.supplySelect.value).toBe('DC_INJECTION');

    // User clicks the select again -> re-defers until change or blur
    h.supplySelect.dispatch('pointerdown');
    h.sim.advance(8.0);
    expect(h.sim.getConfig().supplyMode).toBe('OPEN');
    h.syncer.sync();
    expect(h.supplySelect.value).toBe('DC_INJECTION');

    h.setActiveElement(null);
    h.supplySelect.dispatch('blur');
    expect(h.supplySelect.value).toBe('OPEN');
  });
});
