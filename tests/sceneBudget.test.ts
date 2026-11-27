import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { loadPreset, MotorSimulator } from '../src/physics';
import {
  auditSceneBudget,
  buildAuditableMotorScene,
  buildLabWorkbench,
  QUEST3_MAX_DRAW_CALLS,
  QUEST3_MAX_TRIANGLES,
} from '../src/scene';
import {
  ConsoleRedrawThrottle,
  createHandInput,
  GrabScaleController,
  PinchDetector,
  VrControlConsole,
  XR_SCALE_MAX,
  XR_SCALE_MIN,
  XrInputVisuals,
  XrSessionManager,
} from '../src/xr';

function extractPerFrameRegions(source: string): string[] {
  const beginMarker = '// @per-frame-begin';
  const endMarker = '// @per-frame-end';
  const regions: string[] = [];
  let cursor = 0;

  while (cursor < source.length) {
    const start = source.indexOf(beginMarker, cursor);
    if (start === -1) {
      break;
    }
    const end = source.indexOf(endMarker, start + beginMarker.length);
    if (end === -1) {
      throw new Error('Unbalanced @per-frame-begin / @per-frame-end markers.');
    }
    regions.push(source.slice(start + beginMarker.length, end));
    cursor = end + endMarker.length;
  }

  return regions;
}

describe('Quest 3 Scene Budget, Zero-Allocation Audit, and WebXR Grab/Scale Controller', () => {
  it('stays well below 150 draw calls and 400 000 triangles at 100 % Exploded View including VR console and XR visuals', () => {
    const { preset } = loadPreset('siemens-1le1003-4kw');
    const sim = new MotorSimulator(preset);
    sim.loadScenario('DOL_START');

    const root = new THREE.Group();
    const motorGroup = buildAuditableMotorScene(1.0);
    const workbench = buildLabWorkbench();
    const vrConsole = new VrControlConsole({
      getConfig: () => sim.getConfig(),
      getTelemetry: () => sim.getTelemetry(),
      setConfig: (p) => sim.setConfig(p),
      requestYdSwitch: () => sim.requestYdSwitch(),
      getExplode: () => 1.0,
      setExplode: () => undefined,
    });
    vrConsole.root.visible = true;

    const xrVisuals = new XrInputVisuals();
    xrVisuals.rayLines[0].visible = true;
    xrVisuals.rayLines[1].visible = true;
    xrVisuals.gripMarkers[0].visible = true;
    xrVisuals.gripMarkers[1].visible = true;
    xrVisuals.root.add(
      xrVisuals.rayLines[0],
      xrVisuals.rayLines[1],
      xrVisuals.gripMarkers[0],
      xrVisuals.gripMarkers[1],
    );
    xrVisuals.root.traverse((obj) => {
      obj.visible = true;
    });

    root.add(motorGroup, workbench.group, vrConsole.root, xrVisuals.root);

    const report = auditSceneBudget(root);
    console.log(
      `[sceneBudget] calls=${report.totalDrawCalls} (instanced=${report.instancedDrawCalls}, regular=${report.regularDrawCalls}) triangles=${report.totalTriangles}`,
    );

    expect(report.totalDrawCalls).toBeLessThan(QUEST3_MAX_DRAW_CALLS);
    expect(report.totalTriangles).toBeLessThan(QUEST3_MAX_TRIANGLES);
    expect(report.withinDrawCallBudget).toBe(true);
    expect(report.withinTriangleBudget).toBe(true);

    vrConsole.dispose();
    xrVisuals.dispose();
    workbench.dispose();
  });

  it('has zero THREE.Vector2/Vector3/Matrix4/Quaternion/Color/Euler/Raycaster allocations inside per-frame loops', () => {
    const allocRegex =
      /new\s+(?:THREE\.)?(?:Vector2|Vector3|Matrix4|Quaternion|Color|Euler|Raycaster)\s*\(/;

    // Self-test regex so it can never be vacuously true
    expect(allocRegex.test('const v = new THREE.Vector3();')).toBe(true);
    expect(allocRegex.test('const m = new Matrix4();')).toBe(true);

    const files = [
      '../src/main.ts',
      '../src/scene/motorGeometryBuilder.ts',
      '../src/scene/magneticFieldVisual.ts',
      '../src/scene/powerFlowArrows.ts',
      '../src/scene/MotorSceneController.ts',
      '../src/xr/XrRigController.ts',
      '../src/xr/vrControlConsole.ts',
      '../src/xr/xrGrabScaleController.ts',
    ];

    for (const rel of files) {
      const absPath = fileURLToPath(new URL(rel, import.meta.url));
      const content = readFileSync(absPath, 'utf-8');
      const regions = extractPerFrameRegions(content);
      expect(regions.length).toBeGreaterThanOrEqual(1);
      for (const region of regions) {
        expect(region.trim().length).toBeGreaterThan(0);
        expect(allocRegex.test(region)).toBe(false);
      }
    }
  });

  it('clamps two-hand scaling to [0.25x, 3.5x] and prevents position jump / NaN on one-hand tracking loss', () => {
    const controller = new GrabScaleController();
    const target = new THREE.Group();
    target.position.set(0, 1.0, -0.8);
    target.scale.setScalar(1.0);

    const left = createHandInput();
    const right = createHandInput();

    // Start two-hand grab at 0.2 m span
    left.isTracked = true;
    left.isGrabbing = true;
    left.position.set(-0.1, 1.0, -0.5);

    right.isTracked = true;
    right.isGrabbing = true;
    right.position.set(0.1, 1.0, -0.5);

    controller.update(left, right, target);
    expect(controller.getMode()).toBe('TWO_HAND');
    expect(target.scale.x).toBeCloseTo(1.0, 9);

    // Unclamped intermediate 2-hand scale: 0.2 m -> 0.4 m => 2.0x + midpoint offset check
    left.position.set(-0.2, 1.0, -0.5);
    right.position.set(0.2, 1.0, -0.5);
    controller.update(left, right, target);
    expect(target.scale.x).toBeCloseTo(2.0, 9);
    expect(target.position.z).toBeCloseTo(-1.1, 9);

    // Expand to 2.0 m span -> clamped to 3.5x
    left.position.set(-1.0, 1.0, -0.5);
    right.position.set(1.0, 1.0, -0.5);
    controller.update(left, right, target);
    expect(target.scale.x).toBe(XR_SCALE_MAX);
    expect(Number.isFinite(target.position.x)).toBe(true);

    // Shrink to 0.025 m span -> clamped to 0.25x
    left.position.set(-0.0125, 1.0, -0.5);
    right.position.set(0.0125, 1.0, -0.5);
    controller.update(left, right, target);
    expect(target.scale.x).toBe(XR_SCALE_MIN);

    // Reset to 1.0x and 0.2 m span, then lose right hand tracking mid-grab
    target.position.set(0, 1.0, -0.8);
    target.quaternion.identity();
    target.scale.setScalar(1.0);
    controller.reset();

    left.position.set(-0.1, 1.0, -0.5);
    right.position.set(0.1, 1.0, -0.5);
    controller.update(left, right, target);

    const posBeforeDrop = target.position.clone();
    const scaleBeforeDrop = target.scale.x;

    right.isTracked = false;
    controller.update(left, right, target);
    expect(controller.getMode()).toBe('ONE_HAND');
    expect(controller.getActiveHand()).toBe('left');
    expect(target.position.distanceTo(posBeforeDrop)).toBeLessThan(1e-9);
    expect(target.scale.x).toBeCloseTo(scaleBeforeDrop, 9);

    // Subsequent translation by left hand moves target by exact delta
    left.position.x += 0.1;
    controller.update(left, right, target);
    expect(target.position.x - posBeforeDrop.x).toBeCloseTo(0.1, 9);

    // NaN in right hand mid-TWO_HAND -> falls back cleanly to ONE_HAND on left without NaN
    right.isTracked = true;
    right.position.set(0.1, 1.0, -0.5);
    controller.update(left, right, target);
    expect(controller.getMode()).toBe('TWO_HAND');
    right.position.set(Number.NaN, 1.0, -0.5);
    controller.update(left, right, target);
    expect(controller.getMode()).toBe('ONE_HAND');
    expect(controller.getActiveHand()).toBe('left');
    expect(Number.isFinite(target.position.x)).toBe(true);

    // NaN in left hand position -> treated as invalid, no NaN on target
    left.position.set(Number.NaN, 1.0, -0.5);
    controller.update(left, right, target);
    expect(controller.getMode()).toBe('IDLE');
    expect(Number.isFinite(target.position.x)).toBe(true);
    expect(Number.isFinite(target.scale.x)).toBe(true);
  });

  it('handles 1-hand 90-degree rotation, degenerate 2-hand start, PinchDetector hysteresis, ConsoleRedrawThrottle, and silent desktop XR fallback', async () => {
    const controller = new GrabScaleController();
    const target = new THREE.Group();
    target.position.set(0, 1.0, -1.0);

    const left = createHandInput();
    const right = createHandInput();

    left.isTracked = true;
    left.isGrabbing = true;
    left.position.set(0, 1.0, -0.5);
    left.quaternion.identity();

    controller.update(left, right, target);
    expect(controller.getMode()).toBe('ONE_HAND');

    // Rotate left hand +90 deg around Y -> target rotates around hand pivot (0, 1.0, -0.5)
    const expectedQ = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      Math.PI / 2,
    );
    left.quaternion.copy(expectedQ);
    controller.update(left, right, target);
    expect(target.position.x).toBeCloseTo(-0.5, 9);
    expect(target.position.y).toBeCloseTo(1.0, 9);
    expect(target.position.z).toBeCloseTo(-0.5, 9);
    expect(target.quaternion.angleTo(expectedQ)).toBeLessThan(1e-9);

    // Degenerate 1 mm two-hand span -> no scale change, no NaN
    controller.reset();
    target.position.set(0, 1.0, -0.8);
    target.scale.setScalar(1.0);
    left.quaternion.identity();
    left.position.set(0, 1.0, -0.5);
    right.isTracked = true;
    right.isGrabbing = true;
    right.position.set(0.001, 1.0, -0.5);
    controller.update(left, right, target);
    expect(controller.getMode()).toBe('ONE_HAND');
    expect(target.scale.x).toBe(1.0);
    expect(Number.isFinite(target.position.x)).toBe(true);

    // Pinch hysteresis + tracking loss while engaged + boundary values
    const pinch = new PinchDetector();
    expect(pinch.update(0.025)).toBe(false);
    expect(pinch.update(0.02)).toBe(false);
    expect(pinch.update(0.019)).toBe(true);
    expect(pinch.update(0.025)).toBe(true);
    expect(pinch.update(0.032)).toBe(true);
    expect(pinch.update(null)).toBe(false);
    expect(pinch.update(0.019)).toBe(true);
    expect(pinch.update(0.033)).toBe(false);
    expect(pinch.update(-0.01)).toBe(false);
    expect(pinch.update(Number.NaN)).toBe(false);

    // Console redraw throttle strictly in [10, 15] Hz at 72, 90, 120 fps + reset + non-positive dt
    for (const fps of [72, 90, 120]) {
      const throttle = new ConsoleRedrawThrottle(12);
      let count = 0;
      for (let i = 0; i < fps; i++) {
        if (throttle.shouldRedraw(1 / fps)) count += 1;
      }
      expect(count).toBeGreaterThanOrEqual(10);
      expect(count).toBeLessThanOrEqual(15);
      expect(throttle.shouldRedraw(0)).toBe(false);
      expect(throttle.shouldRedraw(-0.01)).toBe(false);
      throttle.reset();
      expect(throttle.shouldRedraw(0.001)).toBe(true);
    }

    // XrSessionManager desktop fallback emits zero console.error / console.warn
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const listeners: { click?: () => void } = {};
    const fakeBtn = {
      textContent: '',
      addEventListener: (type: string, fn: () => void) => {
        if (type === 'click') listeners.click = fn;
      },
      removeEventListener: () => undefined,
    } as unknown as HTMLButtonElement;
    let statusMsg: string | null = null;
    const fakeRenderer = {} as unknown as THREE.WebGLRenderer;
    const manager = new XrSessionManager(fakeRenderer, fakeBtn, {
      onStatus: (text) => {
        statusMsg = text;
      },
      onSessionStart: () => undefined,
      onSessionEnd: () => undefined,
    });
    await manager.init();
    listeners.click?.();
    expect(statusMsg).not.toBeNull();
    expect(errSpy).toHaveBeenCalledTimes(0);
    expect(warnSpy).toHaveBeenCalledTimes(0);
    errSpy.mockRestore();
    warnSpy.mockRestore();
    manager.dispose();
  });
});
